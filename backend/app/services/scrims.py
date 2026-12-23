from datetime import timezone

from fastapi import HTTPException
from pydantic import AwareDatetime, BaseModel, Field
from sqlalchemy import func, select

from ..models.community import ScrimEntry, ScrimSignupSettings


class SignupSettings(BaseModel):
    deadline: AwareDatetime
    capacity: int = Field(ge=1, le=100)


def save_signup_settings(db, event, settings):
    start = event.scrim_at
    if start and not start.tzinfo:
        start = start.replace(tzinfo=timezone.utc)
    if not start or settings.deadline > start:
        raise HTTPException(422, "Set a scrim start first; the deadline cannot be after it")
    confirmed = db.scalar(select(func.count()).select_from(ScrimEntry).where(
        ScrimEntry.announcement_id == event.id, ScrimEntry.status == "confirmed"))
    if settings.capacity < confirmed:
        raise HTTPException(409, "Capacity cannot be lower than the number of confirmed entries")
    row = db.get(ScrimSignupSettings, event.id)
    if not row:
        row = ScrimSignupSettings(announcement_id=event.id)
        db.add(row)
    row.deadline = settings.deadline.astimezone(timezone.utc)
    row.capacity = settings.capacity
