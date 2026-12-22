from datetime import date, datetime, timezone
from typing import Annotated, Literal
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session
from ..db import get_db
from ..models.clan import ClanRequest
from ..models.community import FeaturedClip, ScrimEntry, ScrimSignupSettings
from ..models.content import Announcement, Tournament
from ..models.core import Role, User, utcnow
from ..security import current_user, optional_user, require_roles
from ..services import results

router = APIRouter(prefix="/api/community", tags=["community"])
staff = require_roles(Role.clan_verifier, Role.content_admin, Role.results_admin)
editor = require_roles(Role.content_admin)


def eligible():
    return or_(User.role != Role.member.value, User.is_verified_member.is_(True),
               select(ClanRequest.id).where(ClanRequest.email == User.email,
                                            ClanRequest.status == "approved").exists())


def member(user=Depends(current_user), db: Session = Depends(get_db)):
    if not db.scalar(select(User.id).where(User.id == user.id, eligible())):
        raise HTTPException(403, "Approved clan membership is required")
    return user


def utc(value):
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def scrim(db, aid, *, lock=False, public=True):
    q = select(Announcement).where(Announcement.id == aid, Announcement.category == "Scrims")
    if public:
        q = q.where(Announcement.status == "published", Announcement.target["audience"].as_string() == "everyone")
    item = db.scalar(q.with_for_update() if lock else q)
    if not item:
        raise HTTPException(404, "Scrim not found")
    return item


def slots(db, settings):
    used = db.scalar(select(func.count()).select_from(ScrimEntry).where(
        ScrimEntry.announcement_id == settings.announcement_id, ScrimEntry.status == "confirmed"))
    return max(0, settings.capacity - used)


@router.get("/scrims/{aid:int}")
def scrim_details(aid: int, response: Response, user: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    event = scrim(db, aid)
    cfg = db.get(ScrimSignupSettings, aid)
    if not cfg:
        return None
    return {"deadline": utc(cfg.deadline),
            **({"capacity": cfg.capacity, "available": slots(db, cfg)} if user else {}),
            "open": bool(event.scrim_signup_open and event.scrim_at and utcnow() < min(utc(cfg.deadline), utc(event.scrim_at)))}


class SignupSettings(BaseModel):
    deadline: AwareDatetime
    capacity: int = Field(ge=1, le=100)


@router.put("/admin/scrims/{aid}")
def configure(aid: int, body: SignupSettings, _: User = Depends(staff), db: Session = Depends(get_db)):
    event = scrim(db, aid, lock=True, public=False)
    if not event.scrim_at or body.deadline > utc(event.scrim_at):
        raise HTTPException(422, "Set a scrim start first; the deadline cannot be after it")
    row = db.get(ScrimSignupSettings, aid)
    confirmed = db.scalar(select(func.count()).select_from(ScrimEntry).where(
        ScrimEntry.announcement_id == aid, ScrimEntry.status == "confirmed"))
    if body.capacity < confirmed:
        raise HTTPException(409, "Capacity cannot be lower than the number of confirmed entries")
    if not row:
        row = ScrimSignupSettings(announcement_id=aid)
        db.add(row)
    row.deadline, row.capacity = body.deadline.astimezone(timezone.utc), body.capacity
    db.commit()
    return {"ok": True}


class ScrimEntryIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    entry_type: Literal["individual", "squad"] = "squad"
    squad: str = Field(default="", max_length=80)
    gamer_tags: str = Field(default="", max_length=800)


@router.post("/scrims/{aid}/entries", status_code=201)
def enter(aid: int, body: ScrimEntryIn, user: User = Depends(member), db: Session = Depends(get_db)):
    event = scrim(db, aid, lock=True)
    cfg = db.get(ScrimSignupSettings, aid)
    if not cfg or not event.scrim_signup_open or not event.scrim_at or utcnow() >= min(utc(cfg.deadline), utc(event.scrim_at)):
        raise HTTPException(409, "Scrim sign-ups are closed")
    if not slots(db, cfg):
        raise HTTPException(409, "All registration slots are confirmed")
    if db.scalar(select(ScrimEntry.id).where(ScrimEntry.announcement_id == aid, ScrimEntry.captain_id == user.id)):
        raise HTTPException(409, "You have already registered for this scrim")
    if body.entry_type == "squad":
        tags = [tag.strip() for tag in body.gamer_tags.splitlines() if tag.strip()]
        if len(body.squad) < 2 or len({tag.casefold() for tag in tags}) < 2:
            raise HTTPException(422, "Provide a squad name and at least two distinct gamer tags")
        name, gamer_tags = body.squad, "\n".join(tags)
    else:
        name, gamer_tags = user.gamer_tag, user.gamer_tag
    row = ScrimEntry(announcement_id=aid, captain_id=user.id, entry_type=body.entry_type,
                     squad=name, gamer_tags=gamer_tags)
    db.add(row)
    db.commit()
    return {"status": row.status, "squad": row.squad, "entry_type": row.entry_type}


@router.get("/scrims/my-entries")
def my_entries(user: User = Depends(member), db: Session = Depends(get_db)):
    rows = db.execute(select(ScrimEntry, Announcement).join(Announcement).where(
        ScrimEntry.captain_id == user.id).order_by(ScrimEntry.id.desc()))
    return [{"title": a.title, "slug": a.slug, "squad": e.squad, "entry_type": e.entry_type, "status": e.status} for e, a in rows]


@router.get("/admin/scrims/{aid}/entries")
def entries(aid: int, _: User = Depends(staff), db: Session = Depends(get_db)):
    scrim(db, aid, public=False)
    rows = db.execute(select(ScrimEntry, User.gamer_tag).join(User).where(ScrimEntry.announcement_id == aid).order_by(ScrimEntry.id))
    return [{"id": e.id, "squad": e.squad, "entry_type": e.entry_type, "gamer_tags": e.gamer_tags, "captain": captain, "status": e.status} for e, captain in rows]


class EntryReview(BaseModel):
    status: Literal["confirmed", "declined"]


@router.patch("/admin/scrims/{aid}/entries/{entry_id}")
def review(aid: int, entry_id: int, body: EntryReview, _: User = Depends(staff), db: Session = Depends(get_db)):
    scrim(db, aid, lock=True, public=False)
    entry = db.get(ScrimEntry, entry_id)
    if not entry or entry.announcement_id != aid:
        raise HTTPException(404, "Squad entry not found")
    cfg = db.get(ScrimSignupSettings, aid)
    if body.status == "confirmed" and entry.status != "confirmed" and (not cfg or not slots(db, cfg)):
        raise HTTPException(409, "No available registration slots")
    entry.status = body.status
    db.commit()
    return {"status": entry.status}


@router.get("/admin/roster")
def roster(response: Response, _: User = Depends(require_roles(Role.clan_verifier)), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store"
    # Keep only the latest approved application per email. An account can be
    # absent while the player is already an approved clan member.
    applications = db.execute(select(ClanRequest, User).outerjoin(User, User.email == ClanRequest.email)
        .where(ClanRequest.status == "approved")
        .order_by(ClanRequest.reviewed_at.desc().nulls_last(), ClanRequest.id.desc()))
    rows, seen = [], set()
    for request, user in applications:
        if request.email in seen:
            continue
        seen.add(request.email)
        rows.append({
            "application_id": request.id, "account_id": user.id if user else None,
            "whatsapp_number": request.whatsapp_number, "discord_name": request.discord_name,
            "gamer_tag": request.gamer_tag, "player_id": request.player_id, "game": request.game,
            "clan_tag": request.clan_tag, "approved_at": request.reviewed_at,
            "account_status": user.account_status if user else "not_registered",
            "division": user.game_division if user else None,
            "role": user.role if user else None,
        })

    # Include existing verified members and clan leaders who predate clan applications.
    legacy = db.scalars(select(User).where(or_(User.is_verified_member.is_(True),
        User.role.in_([Role.clan_verifier.value, Role.super_admin.value]))))
    for user in legacy:
        if user.email not in seen:
            rows.append({
                "application_id": None, "account_id": user.id,
                "gamer_tag": user.gamer_tag, "player_id": None, "game": None, "clan_tag": None,
                "approved_at": None, "account_status": user.account_status,
                "division": user.game_division, "role": user.role,
            })
    return sorted(rows, key=lambda row: row["gamer_tag"].casefold())


class RosterEdit(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    gamer_tag: str = Field(min_length=2, max_length=64)
    division: str | None = Field(default=None, max_length=64)


class ApplicationRosterEdit(RosterEdit):
    player_id: str = Field(min_length=1, max_length=80)
    game: str = Field(min_length=2, max_length=80)
    clan_tag: str = Field(min_length=1, max_length=32)
    whatsapp_number: Annotated[str, StringConstraints(pattern=r"^\+?[0-9]{7,15}$")] | None = None
    discord_name: Annotated[str, StringConstraints(pattern=r"^[a-z0-9_.]{2,32}$")] | None = None


@router.put("/admin/roster/applications/{application_id}", status_code=204)
def edit_application_member(application_id: int, body: ApplicationRosterEdit,
                            _: User = Depends(require_roles(Role.clan_verifier)), db: Session = Depends(get_db)):
    application = db.scalar(select(ClanRequest).where(
        ClanRequest.id == application_id, ClanRequest.status == "approved").with_for_update())
    if not application:
        raise HTTPException(404, "Approved clan member not found")
    if body.discord_name and ".." in body.discord_name:
        raise HTTPException(422, "Enter a valid Discord username.")
    user = db.scalar(select(User).where(User.email == application.email).with_for_update())
    if not user and body.division:
        raise HTTPException(422, "A website account is required to assign a division.")
    for field, value in body.model_dump(exclude={"division"}).items():
        setattr(application, field, value)
    if user:
        user.gamer_tag = body.gamer_tag
        if "division" in body.model_fields_set:
            user.game_division = body.division or None
    db.commit()


@router.put("/admin/roster/accounts/{user_id}", status_code=204)
def edit_roster_account(user_id: int, body: RosterEdit,
                        _: User = Depends(require_roles(Role.clan_verifier)), db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.id == user_id, or_(User.is_verified_member.is_(True),
        User.role.in_([Role.clan_verifier.value, Role.super_admin.value]))).with_for_update())
    if not user:
        raise HTTPException(404, "Clan roster account not found")
    if db.scalar(select(ClanRequest.id).where(
        ClanRequest.email == user.email, ClanRequest.status == "approved").limit(1)):
        raise HTTPException(409, "This member has an approved application. Refresh the roster and edit that entry.")
    user.gamer_tag = body.gamer_tag
    user.game_division = body.division or None
    db.commit()


class ClipIn(BaseModel):
    url: str = Field(max_length=255, pattern=r"^https://www\.tiktok\.com/@[A-Za-z0-9_.]+/video/[0-9]+$")
    caption: str = Field(min_length=3, max_length=300)


@router.get("/clip")
def clip(db: Session = Depends(get_db)):
    row = db.get(FeaturedClip, 1)
    return {"url": row.url, "caption": row.caption, "video_id": row.url.rsplit("/", 1)[-1]} if row else None


@router.put("/admin/clip")
def set_clip(body: ClipIn, _: User = Depends(editor), db: Session = Depends(get_db)):
    row = db.get(FeaturedClip, 1)
    if not row:
        row = FeaturedClip(id=1)
        db.add(row)
    row.url, row.caption = body.url, body.caption.strip()
    db.commit()
    return {"ok": True}


@router.get("/season")
def season(year: int = date.today().year, db: Session = Depends(get_db)):
    if not 2000 <= year <= 2100:
        raise HTTPException(422, "Invalid season year")
    tournaments = db.scalars(select(Tournament).where(
        Tournament.pub_status == "published", Tournament.event_status == "completed",
        Tournament.starts_on >= date(year, 1, 1), Tournament.starts_on < date(year + 1, 1, 1))
        .order_by(Tournament.starts_on.desc(), Tournament.id.desc()))
    groups, mvp = {}, None
    for t in tournaments:
        if not mvp and t.mvp_player:
            mvp = {"name": t.mvp_player, "tournament": t.name, "id": t.id}
        group = groups.setdefault((t.game, t.mode), {})
        for item in results.standings(db, t):
            row = group.setdefault(item["team_id"], {"team": item["team"], "team_id": item["team_id"], "points": 0, "wins": 0, "matches": 0})
            for key, source in (("points", "total_points"), ("wins", "wins"), ("matches", "matches")):
                row[key] += item[source]
    return {"year": year, "mvp": mvp, "groups": [
        {"game": game, "mode": mode, "teams": sorted(rows.values(), key=lambda row: (-row["points"], -row["wins"], row["team"].casefold()))}
        for (game, mode), rows in groups.items() if rows]}
