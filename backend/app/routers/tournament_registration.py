import hashlib
import secrets
from datetime import timezone
from typing import Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models.core import Role, User, utcnow
from ..models.media import PublicImage
from ..models.tournament_registration import TournamentEntrant, TournamentEvent
from ..security import current_user, optional_user, require_roles
from .media import save_public_image

router = APIRouter(prefix="/api/tournament-registration", tags=["tournament registration"])
organizer = require_roles(Role.clan_verifier, Role.results_admin, Role.moderator)


def as_utc(value):
    return value.astimezone(timezone.utc) if value.tzinfo else value.replace(tzinfo=timezone.utc)


def public_event(row, *, details=True):
    return {"id": row.id, "title": row.title, **({"details": row.details} if details else {}),
            "poster_url": f"/uploads/{row.poster_path}" if row.poster_path else None,
            "starts_at": as_utc(row.starts_at), "deadline": as_utc(row.deadline),
            "registration_open": utcnow() < as_utc(row.deadline)}


def find_event(db, event_id, lock=False):
    query = select(TournamentEvent).where(TournamentEvent.id == event_id)
    row = db.scalar(query.with_for_update() if lock else query)
    if not row:
        raise HTTPException(404, "Tournament not found")
    return row


def verify_link(url, allowed):
    if not url:
        return None
    try:
        u = urlsplit(url)
        valid = (u.scheme == "https" and u.hostname in allowed and not u.username
                 and not u.password and u.port is None and u.path.strip("/"))
    except ValueError:
        valid = False
    if not valid:
        raise ValueError("Enter a valid HTTPS Discord or WhatsApp link")
    return url


class EventIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    title: str = Field(min_length=3, max_length=120)
    details: str = Field(default="", max_length=3000)
    poster_path: str | None = Field(default=None, pattern=r"^tournament-posters/[0-9a-f]{32}\.(png|jpg|webp)$")
    starts_at: AwareDatetime
    deadline: AwareDatetime
    discord_url: str | None = Field(default=None, max_length=255)
    whatsapp_url: str | None = Field(default=None, max_length=255)

    @model_validator(mode="after")
    def validate_event(self):
        if self.deadline > self.starts_at:
            raise ValueError("Registration must close by the tournament start")
        self.discord_url = verify_link(self.discord_url, {"discord.com", "discord.gg"})
        self.whatsapp_url = verify_link(self.whatsapp_url, {"chat.whatsapp.com"})
        return self


class EntryIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    ign: str = Field(min_length=2, max_length=64)
    uid: str = Field(pattern=r"^[0-9]{5,24}$")
    discord: str = Field(min_length=2, max_length=64)


class Lookup(BaseModel):
    token: str = Field(min_length=32, max_length=128)


class LinkRelease(BaseModel):
    publish: bool


class Review(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=200)
    status: Literal["approved", "declined", "pending"]


@router.get("/events")
def events(db: Session = Depends(get_db)):
    return [public_event(row, details=False) for row in db.scalars(select(TournamentEvent).order_by(TournamentEvent.starts_at.desc()))]


@router.get("/events/{event_id}")
def event(event_id: int, response: Response, user: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    return public_event(find_event(db, event_id), details=user is not None)


@router.post("/events/{event_id}/entries", status_code=201)
def register(event_id: int, body: EntryIn, response: Response, user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = find_event(db, event_id, lock=True)
    if utcnow() >= as_utc(row.deadline):
        raise HTTPException(409, "Registration has closed")
    if db.scalar(select(TournamentEntrant.id).where(
            TournamentEntrant.event_id == event_id, TournamentEntrant.user_id == user.id)):
        raise HTTPException(409, "You have already registered. Check your member dashboard for the latest status.")
    discord = body.discord.removeprefix("@").strip().lower()
    if len(discord) < 2:
        raise HTTPException(422, "Enter your Discord username")
    duplicate = db.scalar(select(TournamentEntrant.id).where(
        TournamentEntrant.event_id == event_id, TournamentEntrant.uid == body.uid,
        TournamentEntrant.discord == discord, TournamentEntrant.status != "declined").limit(1))
    if duplicate:
        raise HTTPException(409, "This UID and Discord username already have an entry. Use your private link or contact an organizer.")
    token = secrets.token_urlsafe(32)
    entry = TournamentEntrant(event_id=event_id, user_id=user.id, ign=body.ign, uid=body.uid, discord=discord,
                              token_hash=hashlib.sha256(token.encode()).hexdigest())
    db.add(entry)
    db.commit()
    response.headers["Cache-Control"] = "no-store"
    return {"status_token": token, "status": entry.status}


@router.post("/status")
def status(body: Lookup, response: Response, user: User = Depends(current_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store"
    entry = db.scalar(select(TournamentEntrant).where(
        TournamentEntrant.token_hash == hashlib.sha256(body.token.encode()).hexdigest()))
    if not entry or (entry.user_id is not None and entry.user_id != user.id):
        raise HTTPException(404, "Registration link not found")
    row = find_event(db, entry.event_id)
    return registration_status(entry, row)


def registration_status(entry, row):
    result = {"event": public_event(row), "ign": entry.ign, "status": entry.status}
    if entry.status == "approved" and row.released_at:
        result["links"] = {"discord": row.discord_url, "whatsapp": row.whatsapp_url}
    return result


@router.get("/my-entries")
def my_entries(response: Response, user: User = Depends(current_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    rows = db.execute(select(TournamentEntrant, TournamentEvent).join(
        TournamentEvent, TournamentEvent.id == TournamentEntrant.event_id).where(
        TournamentEntrant.user_id == user.id).order_by(TournamentEntrant.created_at.desc(), TournamentEntrant.id.desc()))
    return [registration_status(entry, event) | {"id": entry.id, "created_at": entry.created_at}
            for entry, event in rows]


@router.post("/admin/posters", status_code=201)
def upload_poster(file: UploadFile = File(...), _: User = Depends(organizer), db: Session = Depends(get_db)):
    path = save_public_image(file, "tournament-posters", db)
    return {"path": path, "url": f"/uploads/{path}"}


def check_poster(path: str | None, db: Session) -> None:
    if path and db.get(PublicImage, path) is None:
        raise HTTPException(422, "Upload a tournament poster before saving.")


@router.post("/admin/events", status_code=201)
def create(body: EventIn, _: User = Depends(organizer), db: Session = Depends(get_db)):
    if body.deadline <= utcnow():
        raise HTTPException(422, "Set a future registration deadline")
    check_poster(body.poster_path, db)
    row = TournamentEvent(**body.model_dump())
    db.add(row)
    db.commit()
    return public_event(row)


@router.put("/admin/events/{event_id}")
def update(event_id: int, body: EventIn, _: User = Depends(organizer), db: Session = Depends(get_db)):
    row = find_event(db, event_id, lock=True)
    if (row.discord_url, row.whatsapp_url) != (body.discord_url, body.whatsapp_url):
        row.released_at = None
    changes = body.model_dump()
    if "poster_path" in body.model_fields_set:
        check_poster(body.poster_path, db)
    else:
        changes.pop("poster_path")
    for key, value in changes.items():
        setattr(row, key, value)
    db.commit()
    return public_event(row)


@router.get("/admin/events/{event_id}")
def review_queue(event_id: int, response: Response, _: User = Depends(organizer), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store"
    row = find_event(db, event_id)
    entries = db.scalars(select(TournamentEntrant).where(TournamentEntrant.event_id == event_id)
                         .order_by(TournamentEntrant.id))
    return public_event(row) | {"poster_path": row.poster_path, "released": bool(row.released_at), "discord_url": row.discord_url,
                                "whatsapp_url": row.whatsapp_url,
                                "entries": [{"id": p.id, "ign": p.ign, "uid": p.uid, "discord": p.discord,
                                             "status": p.status} for p in entries]}


@router.post("/admin/events/{event_id}/review")
def review(event_id: int, body: Review, user: User = Depends(organizer), db: Session = Depends(get_db)):
    find_event(db, event_id, lock=True)
    entries = list(db.scalars(select(TournamentEntrant).where(TournamentEntrant.event_id == event_id)))
    selected = {p.id: p for p in entries if p.id in body.ids}
    if set(selected) != set(body.ids):
        raise HTTPException(404, "One or more entries are not in this tournament")
    if body.status == "approved":
        approved = [p for p in entries if p.id in selected or p.status == "approved"]
        if len({p.uid for p in approved}) != len(approved) or len({p.discord for p in approved}) != len(approved):
            raise HTTPException(409, "Two approved entries cannot share a UID or Discord username. Review the duplicates first.")
    for p in selected.values():
        p.status, p.reviewed_by, p.reviewed_at = body.status, user.id, utcnow()
    db.commit()
    return {"updated": len(selected)}


@router.post("/admin/events/{event_id}/release")
def release(event_id: int, body: LinkRelease, _: User = Depends(organizer), db: Session = Depends(get_db)):
    row = find_event(db, event_id, lock=True)
    publish = body.publish
    if publish and not (row.discord_url or row.whatsapp_url):
        raise HTTPException(422, "Save at least one private community link first")
    if publish and not db.scalar(select(TournamentEntrant.id).where(
            TournamentEntrant.event_id == event_id, TournamentEntrant.status == "approved").limit(1)):
        raise HTTPException(409, "Approve at least one entry first")
    row.released_at = utcnow() if publish else None
    db.commit()
    return {"released": publish}
