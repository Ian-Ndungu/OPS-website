from datetime import datetime, timezone
import base64
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from app.db import get_db
from app.main import app
from app.models.core import AuditLog, Role
from app.security import create_token
from app.services.seasonal import Configuration, active_theme, defaults
from .conftest import make_user


def test_nairobi_boundaries_and_year_wrap():
    config = defaults()
    # Nairobi reaches Dec 31 three hours before UTC.
    assert active_theme(config, datetime(2026, 12, 30, 20, 59, tzinfo=timezone.utc)) is None
    assert active_theme(config, datetime(2026, 12, 30, 21, tzinfo=timezone.utc)).id == "new-year"
    assert active_theme(config, datetime(2027, 1, 2, 20, 59, tzinfo=timezone.utc)).id == "new-year"
    assert active_theme(config, datetime(2027, 1, 2, 21, tzinfo=timezone.utc)) is None
    assert active_theme(config, datetime(2029, 6, 1, 12, tzinfo=timezone.utc)).id == "madaraka"


def test_priority_disabled_manual_and_off():
    config = defaults()
    xmas = next(h for h in config.themes if h.id == "christmas")
    xmas.end = datetime(2026, 12, 31).date()
    now = datetime(2026, 12, 31, 12, tzinfo=timezone.utc)
    assert active_theme(config, now).id == "new-year"
    next(h for h in config.themes if h.id == "new-year").enabled = False
    assert active_theme(config, now).id == "christmas"
    config.mode, config.manual_theme = "manual", "eid"
    assert active_theme(config, now).id == "eid"
    config.mode = "off"
    assert active_theme(config, now) is None


def test_religious_dates_do_not_guess_or_repeat():
    config = defaults()
    assert all(not h.enabled and not h.annual and h.start is None for h in config.themes if h.id in ("eid", "ramadan", "easter"))
    payload = config.model_dump(mode="json")
    eid = next(h for h in payload["themes"] if h["id"] == "eid")
    eid.update(enabled=True, start="2027-03-10", end="2027-03-12")
    config = Configuration.model_validate(payload)
    assert active_theme(config, datetime(2027, 3, 11, tzinfo=timezone.utc)).id == "eid"
    assert active_theme(config, datetime(2028, 3, 11, tzinfo=timezone.utc)) is None


@pytest.mark.parametrize("change", ["missing", "duplicate", "colour", "unsafe_asset", "dates", "manual"])
def test_invalid_configuration(change):
    payload = defaults().model_dump(mode="json")
    if change == "missing": payload["themes"].pop()
    if change == "duplicate": payload["themes"][0] = payload["themes"][1]
    if change == "colour": payload["themes"][0]["colours"][0] = "url(evil)"
    if change == "unsafe_asset": payload["themes"][0]["logo"] = "https://example.com/pixel.svg"
    if change == "dates": payload["themes"][-1]["enabled"] = True
    if change == "manual": payload.update(mode="manual", manual_theme="unknown")
    with pytest.raises(ValidationError): Configuration.model_validate(payload)


@pytest.fixture()
def client(db):
    app.dependency_overrides[get_db] = lambda: db
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_management_auth_persistence_audit_and_uploads(client, db):
    assert client.get("/api/seasonal").status_code == 200
    assert client.get("/api/admin/seasonal").status_code == 401
    for role in (Role.member, Role.moderator, Role.content_admin, Role.finance_admin):
        user = make_user(db, f"{role.value}@season.test", role.value)
        headers = {"Authorization": f"Bearer {create_token(user.id)}"}
        assert client.get("/api/admin/seasonal", headers=headers).status_code == 403
        assert client.put("/api/admin/seasonal", headers=headers, json=defaults().model_dump(mode="json")).status_code == 403
        assert client.post("/api/admin/seasonal/upload", headers=headers, files={"file": ("x.png", b"x", "image/png")}).status_code == 403
    admin = make_user(db, "super@season.test", Role.super_admin.value)
    headers = {"Authorization": f"Bearer {create_token(admin.id)}"}
    config = client.get("/api/admin/seasonal", headers=headers).json()
    png = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jGZkAAAAASUVORK5CYII=")
    image = client.post("/api/admin/seasonal/upload", headers=headers, files={"file": ("logo.png", png, "image/png")})
    assert image.status_code == 200
    url = image.json()["url"]
    assert client.get(url).content == png
    assert client.post("/api/admin/seasonal/upload", headers=headers, files={"file": ("x.svg", b"<svg/>", "image/svg+xml")}).status_code == 422
    config["themes"][0]["logo"] = url
    config.update(mode="manual", manual_theme="new-year")
    assert client.put("/api/admin/seasonal", headers=headers, json=config).status_code == 200
    assert client.get("/api/seasonal").json()["active"]["logo"] == url
    assert db.query(AuditLog).filter_by(action="seasonal.updated", actor_id=admin.id).count() == 1
    config["mode"] = "off"
    assert client.put("/api/admin/seasonal", headers=headers, json=config).status_code == 200
    assert client.get("/api/seasonal").json()["active"] is None
    config["themes"][0]["logo"] = "/uploads/seasonal/" + "a" * 32 + ".png"
    assert client.put("/api/admin/seasonal", headers=headers, json=config).status_code == 422
