"""Nairobi calendar selection. Religious dates are explicitly configured by admins."""
from datetime import date, datetime
from typing import Literal
from zoneinfo import ZoneInfo
from pydantic import BaseModel, ConfigDict, Field, model_validator

IDS = ("new-year", "christmas", "madaraka", "mashujaa", "jamhuri", "halloween", "valentine", "easter", "ramadan", "eid")


class Effects(BaseModel):
    model_config = ConfigDict(extra="forbid")
    particles: bool = True
    atmosphere: bool = True
    logo: bool = True
    welcome: bool = True
    fireworks: bool = True
    lights: bool = True


class Holiday(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: Literal["new-year", "christmas", "madaraka", "mashujaa", "jamhuri", "halloween", "valentine", "easter", "ramadan", "eid"]
    name: str = Field(min_length=1, max_length=80)
    greeting: str = Field(min_length=1, max_length=220)
    enabled: bool = True
    annual: bool = True
    start: date | None = None
    end: date | None = None
    priority: int = Field(default=10, ge=0, le=100)
    intensity: float = Field(default=.5, ge=0, le=1)
    colours: list[str] = Field(min_length=2, max_length=4)
    logo: str | None = None
    background: str | None = None
    effects: Effects = Field(default_factory=Effects)

    @model_validator(mode="after")
    def validate_holiday(self):
        import re
        if any(not re.fullmatch(r"#[0-9a-fA-F]{6}", c) for c in self.colours):
            raise ValueError("Use six-digit hex colours")
        if bool(self.start) != bool(self.end) or (self.enabled and not self.start):
            raise ValueError("Set both start and end dates before enabling a theme")
        if self.start and self.end and not self.annual and self.end < self.start:
            raise ValueError("End date must follow start date")
        if self.annual and any(d and (d.month, d.day) == (2, 29) for d in (self.start, self.end)):
            raise ValueError("Use a non-leap-day annual boundary")
        for path in (self.logo, self.background):
            if path and not re.fullmatch(r"/uploads/seasonal/[a-f0-9]{32}\.(png|jpg|webp)", path):
                raise ValueError("Choose an uploaded seasonal image")
        return self


class Configuration(BaseModel):
    model_config = ConfigDict(extra="forbid")
    mode: Literal["auto", "manual", "off"] = "auto"
    manual_theme: str | None = None
    themes: list[Holiday] = Field(min_length=10, max_length=10)

    @model_validator(mode="after")
    def validate_themes(self):
        if {h.id for h in self.themes} != set(IDS):
            raise ValueError("Include each supported holiday exactly once")
        if self.mode == "manual" and self.manual_theme not in IDS:
            raise ValueError("Select a theme for manual activation")
        return self


def defaults():
    rows = [
        ("new-year", "New Year", "New year. Same mission. Rise together, OPS KE.", "12-31", "01-02", ["#d9b86e", "#c6d0d5"], 30),
        ("christmas", "Christmas", "Season’s greetings, OPS KE. One clan, one community.", "12-20", "12-27", ["#c7dcdf", "#d8b879"], 20),
        ("madaraka", "Madaraka Day", "Happy Madaraka Day. Kenyan spirit. OPS KE pride.", "06-01", "06-01", ["#e8ede8", "#bd4747", "#4a9c74", "#101c19"], 40),
        ("mashujaa", "Mashujaa Day", "To Kenya’s heroes and the teammates beside us. Happy Mashujaa Day.", "10-20", "10-20", ["#e8ede8", "#bd4747", "#4a9c74", "#101c19"], 40),
        ("jamhuri", "Jamhuri Day", "One nation. One community. Happy Jamhuri Day, OPS KE.", "12-12", "12-12", ["#e8ede8", "#bd4747", "#4a9c74", "#101c19"], 40),
        ("halloween", "Halloween", "Stay sharp after dark. OPS KE enters the night.", "10-29", "10-31", ["#cf854c", "#826baf", "#a64657"], 20),
        ("valentine", "Valentine’s Day", "For the love of the game. For the clan beside you.", "02-14", "02-14", ["#cf748c", "#a44560"], 10),
        ("easter", "Easter", "A fresh season. A shared mission. Happy Easter, OPS KE.", None, None, ["#d9b86e", "#efe1bd"], 20),
        ("ramadan", "Ramadan", "Ramadan Mubarak to our OPS KE community.", None, None, ["#61aa8a", "#d9b86e"], 20),
        ("eid", "Eid", "Eid Mubarak. Wishing our OPS KE family peace and togetherness.", None, None, ["#61aa8a", "#d9b86e"], 30),
    ]
    return Configuration(themes=[Holiday(id=i, name=n, greeting=g, start=f"2026-{s}" if s else None,
        end=f"{2027 if s and e and s > e else 2026}-{e}" if e else None, enabled=bool(s), annual=bool(s), colours=c, priority=p)
        for i, n, g, s, e, c, p in rows])


def active_theme(config, now=None):
    now = now or datetime.now(ZoneInfo("Africa/Nairobi"))
    today = now.astimezone(ZoneInfo("Africa/Nairobi")).date()
    if config.mode == "off":
        return None
    if config.mode == "manual":
        return next((h for h in config.themes if h.id == config.manual_theme), None)
    def matches(h):
        if not h.enabled or not h.start or not h.end:
            return False
        if not h.annual:
            return h.start <= today <= h.end
        start, end, day = (h.start.month, h.start.day), (h.end.month, h.end.day), (today.month, today.day)
        return start <= day <= end if start <= end else day >= start or day <= end
    return next(iter(sorted((h for h in config.themes if matches(h)), key=lambda h: (-h.priority, h.id))), None)
