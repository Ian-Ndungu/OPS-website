from datetime import datetime
from sqlalchemy import DateTime, ForeignKey, String, Boolean, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from ..db import Base
from .core import utcnow


class ScrimSignupSettings(Base):
    __tablename__ = "scrim_signup_settings"
    announcement_id: Mapped[int] = mapped_column(ForeignKey("announcements.id"), primary_key=True)
    deadline: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    capacity: Mapped[int]


class ScrimEntry(Base):
    __tablename__ = "scrim_entries"
    __table_args__ = (UniqueConstraint("announcement_id", "captain_id", name="uq_scrim_captain"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    announcement_id: Mapped[int] = mapped_column(ForeignKey("announcements.id"))
    captain_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    entry_type: Mapped[str] = mapped_column(String(12), default="squad", server_default="squad")
    squad: Mapped[str] = mapped_column(String(80))
    gamer_tags: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="pending")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class RosterProfile(Base):
    __tablename__ = "roster_profiles"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    squad: Mapped[str] = mapped_column(String(80))
    mode: Mapped[str] = mapped_column(String(10))
    captain: Mapped[bool] = mapped_column(Boolean)
    public: Mapped[bool] = mapped_column(Boolean)


class FeaturedClip(Base):
    __tablename__ = "featured_clip"
    id: Mapped[int] = mapped_column(primary_key=True)
    url: Mapped[str] = mapped_column(String(255))
    caption: Mapped[str] = mapped_column(String(300))
