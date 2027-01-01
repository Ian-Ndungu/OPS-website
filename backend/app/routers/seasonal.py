from datetime import datetime
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile
from sqlalchemy.orm import Session
from ..db import get_db
from ..models.core import Role, User
from ..models.media import PublicImage
from ..models.seasonal import SeasonalSettings
from ..security import require_roles
from ..services.common import audit
from ..services.seasonal import Configuration, active_theme, defaults
from .media import save_public_image

router = APIRouter(tags=["seasonal"])


def read_config(db):
    row = db.get(SeasonalSettings, 1)
    return Configuration.model_validate(row.config) if row else defaults()


@router.get("/api/seasonal")
def public_config(response: Response, db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store"
    now = datetime.now(ZoneInfo("Africa/Nairobi"))
    theme = active_theme(read_config(db), now)
    return {"active": theme.model_dump(mode="json") if theme else None,
            "timezone": "Africa/Nairobi", "server_time": now.isoformat()}


@router.get("/api/admin/seasonal")
def get_config(response: Response, _: User = Depends(require_roles(Role.super_admin)), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    return read_config(db).model_dump(mode="json")


@router.put("/api/admin/seasonal")
def update_config(body: Configuration, user: User = Depends(require_roles(Role.super_admin)), db: Session = Depends(get_db)):
    for theme in body.themes:
        for path in (theme.logo, theme.background):
            if path and not db.get(PublicImage, path.removeprefix("/uploads/")):
                raise HTTPException(422, "Seasonal image was not found. Upload it again.")
    before = read_config(db).model_dump(mode="json")
    after = body.model_dump(mode="json")
    row = db.get(SeasonalSettings, 1)
    if row:
        row.config = after
    else:
        db.add(SeasonalSettings(id=1, config=after))
    audit(db, user.id, "seasonal.updated", "seasonal_settings", 1, before=before, after=after)
    db.commit()
    return after


@router.post("/api/admin/seasonal/upload")
def upload(file: UploadFile, _: User = Depends(require_roles(Role.super_admin)), db: Session = Depends(get_db)):
    return {"url": "/uploads/" + save_public_image(file, "seasonal", db)}
