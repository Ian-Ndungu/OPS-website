from datetime import datetime

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models.core import AuditLog, Role, User
from ..security import require_roles

router = APIRouter(prefix="/api/admin/activity", tags=["audit"])


@router.get("")
def activity(response: Response, q: str = Query("", max_length=100),
             actor_id: int | None = None, start: datetime | None = None,
             end: datetime | None = None, offset: int = Query(0, ge=0),
             limit: int = Query(30, ge=1, le=100),
             _: User = Depends(require_roles(Role.super_admin)), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    query = select(AuditLog, User.gamer_tag).outerjoin(User, User.id == AuditLog.actor_id)
    if q.strip():
        query = query.where(AuditLog.action.contains(q.strip(), autoescape=True))
    if actor_id is not None:
        query = query.where(AuditLog.actor_id == actor_id)
    if start:
        query = query.where(AuditLog.created_at >= start)
    if end:
        query = query.where(AuditLog.created_at <= end)
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    rows = db.execute(query.order_by(AuditLog.id.desc()).offset(offset).limit(limit))
    return {"total": total, "items": [
        {"id": row.id, "actor_id": row.actor_id, "actor": name or ("System / guest" if row.actor_id is None else "Former account"),
         "action": row.action, "entity_type": row.entity_type, "entity_id": row.entity_id,
         "before": row.before, "after": row.after, "created_at": row.created_at}
        for row, name in rows]}
