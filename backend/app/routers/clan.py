import hashlib
import secrets
import re
from typing import Literal
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.orm import Session
from ..db import get_db
from ..models.clan import ClanRequest
from ..models.core import Role, User, utcnow
from ..security import require_roles
from ..services.clan_invites import invite_site_origin, send_clan_invite

router = APIRouter(prefix="/api/clan", tags=["clan"])
reviewer = require_roles(Role.clan_verifier)
MAX_IMAGE = 5 * 1024 * 1024


@router.post("/requests", status_code=201)
async def apply(gamer_tag: str = Form(..., min_length=2, max_length=64),
                player_id: str = Form(..., min_length=1, max_length=80),
                game: str = Form(..., min_length=2, max_length=80),
                clan_tag: str = Form(..., min_length=1, max_length=32),
                email: EmailStr = Form(...), whatsapp_number: str = Form(..., max_length=40),
                discord_name: str = Form(..., max_length=40),
                message: str = Form(..., min_length=20, max_length=3000),
                name_updated: bool = Form(...), screenshot: UploadFile = File(...),
                db: Session = Depends(get_db)):
    whatsapp = re.sub(r"[ ()-]", "", whatsapp_number.strip())
    discord = discord_name.strip().removeprefix("@").lower()
    if not re.fullmatch(r"\+?[0-9]{7,15}", whatsapp):
        raise HTTPException(422, "Enter a valid WhatsApp number, ideally with the country code.")
    if not re.fullmatch(r"[a-z0-9_.]{2,32}", discord) or ".." in discord:
        raise HTTPException(422, "Enter your Discord username, not your display name.")
    fields = dict(gamer_tag=gamer_tag, player_id=player_id, game=game, clan_tag=clan_tag,
                  email=str(email).lower(), whatsapp_number=whatsapp, discord_name=discord, message=message)
    fields = {k: v.strip() for k, v in fields.items()}
    if not name_updated or any(not v for v in fields.values()) or len(fields["message"]) < 20:
        raise HTTPException(422, "Complete all fields and confirm your profile name includes the clan tag.")
    if fields["clan_tag"].casefold() not in fields["gamer_tag"].casefold():
        raise HTTPException(422, "Your updated in-game name must include the clan tag.")
    data = await screenshot.read(MAX_IMAGE + 1)
    if len(data) > MAX_IMAGE:
        raise HTTPException(413, "Screenshot must be 5 MB or smaller.")
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        mime = "image/png"
    elif data.startswith(b"\xff\xd8\xff"):
        mime = "image/jpeg"
    elif data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        mime = "image/webp"
    else:
        raise HTTPException(422, "Upload a PNG, JPEG, or WebP screenshot.")
    token = secrets.token_urlsafe(32)
    row = ClanRequest(**fields, contact="", screenshot=data, screenshot_type=mime, status_hash=hashlib.sha256(token.encode()).hexdigest())
    db.add(row)
    db.commit()
    return {"id": row.id, "status": row.status, "status_token": token}


@router.get("/admin/requests")
def requests(status: Literal["pending", "needs_information", "approved", "rejected", "all"] = "pending",
             _: User = Depends(reviewer), db: Session = Depends(get_db)):
    query = select(ClanRequest).order_by(ClanRequest.created_at.desc())
    if status != "all":
        query = query.where(ClanRequest.status == status)
    return [{k: getattr(r, k) for k in ("id", "gamer_tag", "player_id", "game", "clan_tag", "email",
             "contact", "whatsapp_number", "discord_name", "message", "status", "review_note", "created_at", "reviewed_at")}
            for r in db.scalars(query).all()]


@router.get("/admin/requests/{request_id}/screenshot")
def image(request_id: int, _: User = Depends(reviewer), db: Session = Depends(get_db)):
    row = db.get(ClanRequest, request_id)
    if not row:
        raise HTTPException(404, "Request not found")
    return Response(row.screenshot, media_type=row.screenshot_type,
                    headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"})


class StatusLookup(BaseModel):
    token: str = Field(min_length=32, max_length=128)


@router.post("/application-status")
def lookup(body: StatusLookup, response: Response, db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store"
    row = db.scalar(select(ClanRequest).where(
        ClanRequest.status_hash == hashlib.sha256(body.token.encode()).hexdigest()))
    if not row:
        raise HTTPException(404, "Application link not found")
    return {"id": row.id, "status": row.status, "public_note": row.public_note}


class Review(BaseModel):
    status: Literal["approved", "rejected", "needs_information"]
    public_note: str = Field(default="", max_length=1000)
    note: str = Field(default="", max_length=2000)


@router.post("/admin/requests/{request_id}/review")
def review(request_id: int, body: Review, user: User = Depends(reviewer), db: Session = Depends(get_db)):
    row = db.scalar(select(ClanRequest).where(ClanRequest.id == request_id).with_for_update())
    if not row:
        raise HTTPException(404, "Request not found")
    if row.status not in {"pending", "needs_information"}:
        raise HTTPException(409, "This request has already been reviewed")
    if body.status == "needs_information" and not body.public_note.strip():
        raise HTTPException(422, "Tell the applicant what information is needed")
    row.public_note = body.public_note.strip() or None if body.status == "needs_information" else None
    row.status, row.review_note = body.status, body.note.strip()
    row.reviewed_by, row.reviewed_at = user.id, utcnow()
    invite_email = None
    invite_url = None
    recipient = row.email
    if body.status == "approved":
        if db.scalar(select(User.id).where(User.email == recipient)):
            invite_email = "existing_account"
        elif origin := invite_site_origin():
            invite_url = f"{origin}/register#invite={create_invite(row)}"
        else:
            invite_email = "not_configured"

    db.commit()
    if invite_url:
        invite_email = "accepted" if send_clan_invite(request_id, recipient, invite_url) else "unconfirmed"
    return {"id": request_id, "status": body.status, "invite_email": invite_email}


def create_invite(row: ClanRequest) -> str:
    token = secrets.token_urlsafe(32)
    row.invite_hash = hashlib.sha256(token.encode()).hexdigest()
    return token


@router.post("/admin/requests/{request_id}/invite")
def issue_invite(request_id: int, _: User = Depends(reviewer), db: Session = Depends(get_db)):
    row = db.scalar(select(ClanRequest).where(ClanRequest.id == request_id).with_for_update())
    if not row or row.status != "approved":
        raise HTTPException(404, "Approved clan request not found")
    if db.scalar(select(User.id).where(User.email == row.email)):
        raise HTTPException(409, "This applicant already has a website account")
    token = create_invite(row)
    db.commit()
    return {"invite_token": token}
