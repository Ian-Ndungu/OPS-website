from datetime import date, datetime, timezone
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session
from ..db import get_db
from ..models.clan import ClanRequest
from ..models.community import FeaturedClip, RosterProfile, ScrimEntry, ScrimSignupSettings
from ..models.content import Announcement, Tournament
from ..models.core import Role, User, utcnow
from ..security import current_user, require_roles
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
def scrim_details(aid: int, db: Session = Depends(get_db)):
    event = scrim(db, aid)
    cfg = db.get(ScrimSignupSettings, aid)
    if not cfg:
        return None
    return {"deadline": utc(cfg.deadline), "capacity": cfg.capacity, "available": slots(db, cfg),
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
        raise HTTPException(409, "Capacity cannot be lower than the number of confirmed squads")
    if not row:
        row = ScrimSignupSettings(announcement_id=aid)
        db.add(row)
    row.deadline, row.capacity = body.deadline.astimezone(timezone.utc), body.capacity
    db.commit()
    return {"ok": True}


class SquadIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    squad: str = Field(min_length=2, max_length=80)
    gamer_tags: str = Field(min_length=2, max_length=800)


@router.post("/scrims/{aid}/entries", status_code=201)
def enter(aid: int, body: SquadIn, user: User = Depends(member), db: Session = Depends(get_db)):
    event = scrim(db, aid, lock=True)
    cfg = db.get(ScrimSignupSettings, aid)
    if not cfg or not event.scrim_signup_open or not event.scrim_at or utcnow() >= min(utc(cfg.deadline), utc(event.scrim_at)):
        raise HTTPException(409, "Scrim sign-ups are closed")
    if not slots(db, cfg):
        raise HTTPException(409, "All squad slots are confirmed")
    if db.scalar(select(ScrimEntry.id).where(ScrimEntry.announcement_id == aid, ScrimEntry.captain_id == user.id)):
        raise HTTPException(409, "You have already registered a squad for this scrim")
    row = ScrimEntry(announcement_id=aid, captain_id=user.id, **body.model_dump())
    db.add(row)
    db.commit()
    return {"status": row.status, "squad": row.squad}


@router.get("/scrims/my-entries")
def my_entries(user: User = Depends(member), db: Session = Depends(get_db)):
    rows = db.execute(select(ScrimEntry, Announcement).join(Announcement).where(
        ScrimEntry.captain_id == user.id).order_by(ScrimEntry.id.desc()))
    return [{"title": a.title, "slug": a.slug, "squad": e.squad, "status": e.status} for e, a in rows]


@router.get("/admin/scrims/{aid}/entries")
def entries(aid: int, _: User = Depends(staff), db: Session = Depends(get_db)):
    scrim(db, aid, public=False)
    rows = db.execute(select(ScrimEntry, User.gamer_tag).join(User).where(ScrimEntry.announcement_id == aid).order_by(ScrimEntry.id))
    return [{"id": e.id, "squad": e.squad, "gamer_tags": e.gamer_tags, "captain": captain, "status": e.status} for e, captain in rows]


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
        raise HTTPException(409, "No available squad slots")
    entry.status = body.status
    db.commit()
    return {"status": entry.status}


class RosterIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    squad: str = Field(min_length=2, max_length=80)
    mode: Literal["MP", "BR", "Both"]
    captain: bool = False
    public: bool = False


@router.get("/roster")
def roster(db: Session = Depends(get_db)):
    rows = db.execute(select(RosterProfile, User.gamer_tag).join(User).where(
        RosterProfile.public.is_(True), User.account_status == "active", eligible())
        .order_by(RosterProfile.squad, RosterProfile.captain.desc(), User.gamer_tag))
    return [{"squad": p.squad, "mode": p.mode, "captain": p.captain, "gamer_tag": tag} for p, tag in rows]


@router.get("/roster/me")
def profile(user: User = Depends(member), db: Session = Depends(get_db)):
    p = db.get(RosterProfile, user.id)
    return {k: getattr(p, k) for k in ("squad", "mode", "captain", "public")} if p else None


@router.put("/roster/me")
def save_profile(body: RosterIn, user: User = Depends(member), db: Session = Depends(get_db)):
    p = db.get(RosterProfile, user.id)
    if not p:
        p = RosterProfile(user_id=user.id)
        db.add(p)
    for key, value in body.model_dump().items():
        setattr(p, key, value)
    db.commit()
    return {"ok": True}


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
