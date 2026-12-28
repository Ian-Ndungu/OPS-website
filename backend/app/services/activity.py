"""Record committed data changes without copying credentials or uploaded content."""
from datetime import date, datetime
from decimal import Decimal
from enum import Enum

from sqlalchemy import event, inspect
from sqlalchemy.orm import Session

from ..models.core import AuditLog

# Limit generic snapshots to operational fields. Detailed finance actions already
# have their own explicit audit records.
FIELDS = {
    "id", "user_id", "event_id", "announcement_id", "captain_id", "title", "category",
    "status", "account_status", "role", "gamer_tag", "ign", "game", "game_division",
    "clan_tag", "squad", "entry_type", "capacity", "deadline", "starts_at", "scrim_at",
    "scrim_mode", "scrim_signup_open", "is_verified_member", "pinned", "featured",
    "pub_status", "released_at", "reviewed_by", "reviewed_at", "image_path", "poster_path",
}
EXCLUDED = {"audit_logs", "notifications", "public_images"}


def value(item):
    if isinstance(item, (datetime, date)):
        return item.isoformat()
    if isinstance(item, (Decimal, Enum)):
        return str(item.value if isinstance(item, Enum) else item)
    return item


@event.listens_for(Session, "before_flush")
def capture_changes(session, flush_context, instances):
    changes = session.info.setdefault("activity_changes", [])
    for obj in set(session.new) | set(session.dirty) | set(session.deleted):
        table = getattr(obj, "__tablename__", None)
        if not table or table in EXCLUDED:
            continue
        state = inspect(obj)
        operation = "deleted" if obj in session.deleted else "created" if obj in session.new else "updated"
        before, after = {}, {}
        for column in state.mapper.column_attrs:
            key = column.key
            if key not in FIELDS:
                continue
            history = state.attrs[key].history
            if operation == "updated" and not history.has_changes():
                continue
            if operation != "created":
                before[key] = value(history.deleted[0] if history.deleted else getattr(obj, key))
            if operation != "deleted":
                after[key] = value(getattr(obj, key))
        if operation != "updated" or before or after:
            changes.append((obj, table, operation, before, after))


@event.listens_for(Session, "after_flush")
def write_changes(session, flush_context):
    for obj, table, operation, before, after in session.info.pop("activity_changes", []):
        actor = session.info.get("activity_actor")
        identity = inspect(obj).mapper.primary_key
        entity_id = "/".join(str(getattr(obj, column.key)) for column in identity)
        session.add(AuditLog(actor_id=actor, action=f"{table}.{operation}",
                             entity_type=table, entity_id=entity_id,
                             before=before or None, after=after or None))


@event.listens_for(Session, "after_rollback")
def clear_changes(session):
    session.info.pop("activity_changes", None)
