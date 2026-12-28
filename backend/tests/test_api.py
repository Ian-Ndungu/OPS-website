from datetime import date

import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.db import get_db
from app.main import app
from app.models.content import Team
from app.models.core import Role
from app.security import create_token

from .conftest import make_user


@pytest.fixture()
def client(db):
    app.dependency_overrides[get_db] = lambda: db
    yield TestClient(app)
    app.dependency_overrides.clear()


def auth(u):
    return {"Authorization": f"Bearer {create_token(u.id)}"}


def test_full_mythic_content_requires_sign_in(client, admins):
    assert client.get("/api/mythic/plans").status_code == 401
    assert client.get("/api/mythic/content").status_code == 401
    r = client.get("/api/mythic/plans", headers=auth(admins["finance1"])).json()
    codes = {p["code"]: p for p in r["plans"]}
    assert codes["A"]["monthly_kes"] == 1000 and codes["A"]["cohort_target_kes"] == 49000
    assert codes["B"]["monthly_kes"] == 700 and codes["B"]["cohort_target_kes"] == 70000
    assert r["live_payments"] is False


def test_member_endpoints_require_auth(client):
    assert client.get("/api/mythic/me").status_code == 401
    assert client.post("/api/mythic/contributions/1/pay").status_code == 401


def test_admin_endpoints_forbidden_for_members(client, db):
    m = make_user(db, "mem@x.com")
    for path in ("/api/mythic/admin/overview", "/api/mythic/admin/payout-batches", "/api/admin/results",
                 "/api/admin/announcements"):
        assert client.get(path, headers=auth(m)).status_code == 403
    assert client.post("/api/mythic/admin/payout-batches/1/execute", headers=auth(m)).status_code == 403


def test_callback_requires_secret(client):
    assert client.post("/api/mythic/callbacks/wrong/stk", json={}).status_code == 404
    ok = client.post(f"/api/mythic/callbacks/{settings.CALLBACK_SECRET}/stk", json={"junk": 1})
    assert ok.status_code == 200  # malformed bodies are acknowledged but change nothing


def test_cms_cannot_change_plan_terms(client, db):
    fin = make_user(db, "f@x.com", Role.finance_admin.value)
    h = auth(fin)
    assert client.put("/api/mythic/admin/content/landing_description",
                      json={"value": {"text": "Welcome"}}, headers=h).status_code == 200
    assert client.put("/api/mythic/admin/content/landing_description",
                      json={"value": {"monthly_kes": 5}}, headers=h).status_code == 400
    assert client.put("/api/mythic/admin/content/plans", json={"value": {"x": 1}}, headers=h).status_code == 400
    assert client.get("/api/mythic/content", headers=h).json()["landing_description"] == {"text": "Welcome"}


def test_cohort_creation_endpoint_rejects_custom_size(client, db):
    fin = make_user(db, "f2@x.com", Role.finance_admin.value)
    assert client.post("/api/mythic/admin/cohorts", json={"name": "x", "size": 9}, headers=auth(fin)).status_code == 400
    assert client.post("/api/mythic/admin/cohorts", json={"name": "x", "size": 7}, headers=auth(fin)).status_code == 200


def test_results_public_only_shows_published(client, db):
    ed = make_user(db, "ed@x.com", Role.content_admin.value)
    pub = make_user(db, "pub@x.com", Role.results_admin.value)
    ts = [Team(name=f"T{i}") for i in range(3)]
    db.add_all(ts)
    db.flush()
    r = client.post("/api/admin/results/tournaments", headers=auth(ed), json={
        "name": "Cup", "game": "CODM", "mode": "battle_royale", "starts_on": "2026-10-01"})
    tid = r.json()["id"]
    body = {"match_no": 1, "entries": [{"team_id": t.id, "placement": i + 1, "kills": 3, "placement_points": 10 - i,
                                        "kill_points": 3} for i, t in enumerate(ts)]}
    assert client.post(f"/api/admin/results/{tid}/matches", json=body, headers=auth(ed)).status_code == 200
    assert client.post(f"/api/admin/results/{tid}/matches", json=body, headers=auth(ed)).status_code == 409
    assert client.get("/api/results").json() == []
    assert client.get(f"/api/results/{tid}").status_code == 404  # draft hidden
    client.post(f"/api/admin/results/{tid}/status", json={"status": "review"}, headers=auth(ed))
    assert client.post(f"/api/admin/results/{tid}/status", json={"status": "published"},
                       headers=auth(ed)).status_code == 403
    assert client.post(f"/api/admin/results/{tid}/status", json={"status": "published"},
                       headers=auth(pub)).status_code == 200
    listing = client.get("/api/results").json()
    assert len(listing) == 1 and len(listing[0]["podium"]) == 3
    assert client.get(f"/api/results/{tid}/standings").json()[0]["total_points"] == 13
    # content admins cannot rewrite published results
    assert client.put(f"/api/admin/results/{tid}/matches/1", json=body, headers=auth(ed)).status_code == 403


def test_announcement_flow_over_http(client, db):
    ed = make_user(db, "e2@x.com", Role.content_admin.value)
    h = auth(ed)
    base = {"title": "Server maintenance", "category": "Maintenance", "summary": "Down tonight",
            "content_html": "<p>Hi</p><script>x</script>"}
    assert client.post("/api/admin/announcements", json=base | {"target": {"audience": "mythic"}},
                       headers=h).status_code == 403
    aid = client.post("/api/admin/announcements", json=base, headers=h).json()["id"]
    assert client.get("/api/announcements").json() == []  # draft not public
    assert client.post(f"/api/admin/announcements/{aid}/publish", json={}, headers=h).status_code == 200
    items = client.get("/api/announcements").json()
    assert len(items) == 1 and client.get("/api/announcements/latest").json()[0]["id"] == aid
    d = client.get(f"/api/announcements/{items[0]['slug']}").json()
    assert "<script" not in d["content_html"]
    assert client.get("/api/announcements?q=maint").json()
    assert client.get("/api/announcements?category=Scrims").json() == []
    # members cannot publish
    m = make_user(db, "plain@x.com")
    assert client.post(f"/api/admin/announcements/{aid}/publish", json={}, headers=auth(m)).status_code == 403



def test_next_scrim_uses_only_future_public_published_announcements(client, admins):
    from datetime import datetime, timedelta, timezone

    endpoint = "/api/announcements/next-scrim"
    headers = auth(admins["content"])
    now = datetime.now(timezone(timedelta(hours=3)))
    assert client.get(endpoint).json() is None

    def post(title, at, *, audience="everyone", publish=True):
        response = client.post("/api/admin/announcements", headers=headers, json={
            "title": title, "category": "Scrims", "summary": "Squad registration details",
            "content_html": "<p>Read the scrim details.</p>", "target": {"audience": audience},
            "scrim_at": at.isoformat() if at else None,
            "scrim_mode": "CODM · Battle Royale", "scrim_signup_open": False,
        })
        assert response.status_code == 200
        if publish:
            assert client.post(f"/api/admin/announcements/{response.json()['id']}/publish", headers=headers).status_code == 200
        return response.json()

    post("Old scrim", now - timedelta(days=1))
    post("Undated scrim", None)
    post("Private scrim", now + timedelta(days=1), audience="verified")
    post("Draft scrim", now + timedelta(days=1), publish=False)
    later = post("Later scrim", now + timedelta(days=4))
    first = post("Next scrim", now + timedelta(days=2))
    result = client.get(endpoint).json()
    assert result["id"] == first["id"]
    assert result["scrim"]["signup_open"] is False
    assert datetime.fromisoformat(result["scrim"]["at"]) == now + timedelta(days=2)
    assert client.patch(f"/api/admin/announcements/{first['id']}", headers=headers,
                        json={"scrim_at": None}).status_code == 200
    assert client.get(endpoint).json()["id"] == later["id"]


def test_scrim_capacity(client, admins, db):
    from datetime import datetime, timedelta, timezone
    header = auth(admins["content"])
    now = datetime.now(timezone.utc)
    a = client.post("/api/admin/announcements", headers=header, json={
        "title": "Squad scrim", "category": "Scrims", "summary": "Register a squad",
        "content_html": "", "scrim_at": (now + timedelta(days=2)).isoformat(), "scrim_signup_open": True,
    }).json()["id"]
    assert client.post(f"/api/admin/announcements/{a}/publish", headers=header).status_code == 200
    settings = f"/api/community/admin/scrims/{a}"
    assert client.put(settings, headers=header, json={"deadline": (now + timedelta(days=1)).isoformat(), "capacity": 1}).status_code == 200
    first = make_user(db, "first@example.com", is_verified_member=True)
    second = make_user(db, "second@example.com", is_verified_member=True)
    outsider = make_user(db, "outsider@example.com")
    entry_url = f"/api/community/scrims/{a}/entries"
    body = {"squad": "Alpha", "gamer_tags": "One\nTwo"}
    assert client.post(entry_url, headers=auth(outsider), json=body).status_code == 403
    assert client.post(entry_url, headers=auth(first), json={**body, "gamer_tags": "One"}).status_code == 422
    assert client.post(entry_url, headers=auth(first), json=body).json()["entry_type"] == "squad"
    individual = client.post(entry_url, headers=auth(second), json={"entry_type": "individual", **body})
    assert individual.status_code == 201
    assert individual.json() == {"status": "pending", "squad": second.gamer_tag, "entry_type": "individual"}
    assert client.post(entry_url, headers=auth(first), json=body).status_code == 409
    admin_url = settings + "/entries"
    one, two = client.get(admin_url, headers=header).json()
    assert two["gamer_tags"] == second.gamer_tag
    assert client.patch(f"{admin_url}/{one['id']}", headers=header, json={"status": "confirmed"}).status_code == 200
    assert client.patch(f"{admin_url}/{two['id']}", headers=header, json={"status": "confirmed"}).status_code == 409
    assert client.post(entry_url, json=body).status_code == 401
    preview = client.get(f"/api/community/scrims/{a}").json()
    assert set(preview) == {"deadline", "open"}
    assert client.get(f"/api/community/scrims/{a}", headers=auth(first)).json()["available"] == 0
    assert client.get("/api/community/scrims/my-entries", headers=auth(first)).json()[0]["status"] == "confirmed"
    assert client.get("/api/community/scrims/my-entries", headers=auth(second)).json()[0]["status"] == "pending"
    mine = client.get("/api/community/scrims/my-entries", headers=auth(first))
    assert mine.headers["cache-control"] == "private, no-store"
    assert len(mine.json()) == 1
    assert mine.json()[0]["starts_at"] and mine.json()[0]["id"]



def test_clan_roster_is_private_and_includes_approved_applicants_without_accounts(client, admins, db):
    from app.models.clan import ClanRequest
    verified = make_user(db, "verified@example.com", is_verified_member=True)
    outsider = make_user(db, "outsider@example.com")
    for tag, email, status in (("OPSKe New", "new@example.com", "approved"),
                              ("OPSKe Waiting", "pending@example.com", "pending")):
        db.add(ClanRequest(gamer_tag=tag, player_id="123", game="CODM", clan_tag="OPSKe",
                           email=email, contact="private", message="private", screenshot=b"private",
                           screenshot_type="image/png", status=status))
    db.commit()
    path = "/api/community/admin/roster"
    assert client.get("/api/community/roster").status_code == 404
    assert client.get(path).status_code == 401
    for user in (outsider, verified, admins["content"]):
        assert client.get(path, headers=auth(user)).status_code == 403
    response = client.get(path, headers=auth(admins["verifier"]))
    assert response.status_code == 200 and response.headers["cache-control"] == "no-store"
    rows = {row["gamer_tag"]: row for row in response.json()}
    assert rows["OPSKe New"]["account_status"] == "not_registered"
    assert rows[verified.gamer_tag]["account_status"] == "active"
    assert "OPSKe Waiting" not in rows and outsider.gamer_tag not in rows
    assert "contact" not in rows["OPSKe New"] and "email" not in rows["OPSKe New"]


    edit = f"{path}/applications/{rows['OPSKe New']['application_id']}"
    updated = {"gamer_tag": "OPSKe Updated", "player_id": "789", "game": "CODM",
               "clan_tag": "OPSKe", "discord_name": "updated_player", "whatsapp_number": "+254712345678"}
    headers = auth(admins["verifier"])
    assert client.put(edit, json=updated).status_code == 401
    assert client.put(edit, headers=auth(outsider), json=updated).status_code == 403
    assert client.put(edit, headers=headers, json={**updated, "email": "new-email@example.com"}).status_code == 422
    assert client.put(edit, headers=headers, json=updated).status_code == 204
    assert client.put(f"{path}/accounts/{verified.id}", headers=headers,
                      json={"gamer_tag": "Legacy player", "division": "BR"}).status_code == 204
    refreshed = {row["gamer_tag"]: row for row in client.get(path, headers=headers).json()}
    assert all(refreshed["OPSKe Updated"][key] == value for key, value in updated.items())
    assert refreshed["OPSKe Updated"]["account_status"] == "not_registered"
    assert refreshed["Legacy player"]["division"] == "BR"


def test_featured_clip_requires_staff_and_public_read_is_safe(client, admins):
    path = "/api/community/admin/clip"
    body = {"url": "https://www.tiktok.com/@opskegamer/video/12345", "caption": "Winning the last round"}
    assert client.put(path, json=body).status_code == 401
    assert client.put(path, headers=auth(admins["content"]), json={**body, "url": "https://evil.example/video/12345"}).status_code == 422
    assert client.put(path, headers=auth(admins["content"]), json=body).status_code == 200
    assert client.get("/api/community/clip").json() == {**body, "video_id": "12345"}


def test_tournament_bulk_release_only_exposes_links_to_approved_entries(client, admins, db):
    from datetime import datetime, timedelta, timezone

    base = "/api/tournament-registration"
    organizer = auth(admins["verifier"])
    now = datetime.now(timezone.utc)
    config = {
        "title": "OPS KE Tournament", "details": "CODM registration",
        "starts_at": (now + timedelta(days=2)).isoformat(),
        "deadline": (now + timedelta(days=1)).isoformat(),
        "discord_url": "https://discord.com/channels/123/456",
        "whatsapp_url": "https://chat.whatsapp.com/example",
    }
    assert client.post(base + "/admin/events", json=config).status_code == 401
    assert client.post(base + "/admin/events", headers=auth(admins["finance1"]), json=config).status_code == 403
    created = client.post(base + "/admin/events", headers=organizer, json=config)
    assert created.status_code == 201
    eid = created.json()["id"]
    admin = f"{base}/admin/events/{eid}"
    event = f"{base}/events/{eid}"
    preview = client.get(event)
    assert "discord_url" not in preview.json() and "details" not in preview.json()
    assert preview.headers["cache-control"] == "private, no-store"
    assert client.get(event, headers=organizer).json()["details"] == config["details"]
    assert "whatsapp_url" not in client.get(base + "/events").json()[0]
    assert client.get(admin).status_code == 401
    assert client.post(admin + "/release", headers=organizer, json={"publish": True}).status_code == 409

    first = {"ign": "One", "uid": "123456", "discord": "@One"}
    second = {"ign": "Two", "uid": "654321", "discord": "Two"}
    duplicate = {"ign": "Impersonator", "uid": "123456", "discord": "Other"}
    tokens = []
    players = [auth(make_user(db, f"tourney-player-{i}@example.com")) for i in range(3)]
    assert client.post(event + "/entries", json=first).status_code == 401
    for headers, entry in zip(players, (first, second, duplicate)):
        result = client.post(event + "/entries", headers=headers, json=entry)
        assert result.status_code == 201
        assert result.headers["cache-control"] == "no-store"
        tokens.append(result.json()["status_token"])
    assert client.post(event + "/entries", headers=players[0], json=second).status_code == 409
    queue = client.get(admin, headers=organizer).json()["entries"]
    assert queue[0]["discord"] == "one" and "token_hash" not in queue[0]
    ids = [entry["id"] for entry in queue]
    assert client.post(admin + "/review", headers=organizer,
                       json={"ids": [ids[0], ids[2]], "status": "approved"}).status_code == 409
    assert client.post(admin + "/review", headers=organizer,
                       json={"ids": ids[:2], "status": "approved"}).status_code == 200

    def lookup(index):
        return client.post(base + "/status", headers=players[index], json={"token": tokens[index]})

    assert client.post(base + "/status", json={"token": tokens[0]}).status_code == 401
    assert client.post(base + "/status", headers=players[1], json={"token": tokens[0]}).status_code == 404

    assert "links" not in lookup(0).json()
    mine = base + "/my-entries"
    assert client.get(mine).status_code == 401
    own = client.get(mine, headers=players[0])
    assert own.headers["cache-control"] == "private, no-store"
    assert len(own.json()) == 1 and own.json()[0]["ign"] == "One"
    assert own.json()[0]["status"] == "approved" and "links" not in own.json()[0]
    assert client.post(admin + "/release", headers=organizer, json={"publish": True}).status_code == 200
    own = client.get(mine, headers=players[0]).json()
    assert own[0]["links"] == {"discord": config["discord_url"], "whatsapp": config["whatsapp_url"]}
    assert "links" not in client.get(mine, headers=players[2]).json()[0]
    for i in (0, 1):
        assert lookup(i).headers["cache-control"] == "no-store"
        assert lookup(i).json()["links"] == {"discord": config["discord_url"], "whatsapp": config["whatsapp_url"]}
    assert "links" not in lookup(2).json()
    assert client.post(admin + "/review", headers=organizer,
                       json={"ids": [ids[0]], "status": "declined"}).status_code == 200
    assert "links" not in lookup(0).json()
    assert "links" not in client.get(mine, headers=players[0]).json()[0]
    assert client.put(admin, headers=organizer, json={**config, "discord_url": "https://discord.gg/new-link"}).status_code == 200
    assert "links" not in lookup(1).json()
    assert "links" not in client.get(mine, headers=players[1]).json()[0]


def test_tournament_rejects_invalid_links_and_closed_registration(client, admins):
    from datetime import datetime, timedelta, timezone

    base = "/api/tournament-registration"
    organizer = auth(admins["verifier"])
    now = datetime.now(timezone.utc)
    config = {"title": "Weekend tournament", "starts_at": (now + timedelta(days=2)).isoformat(),
              "deadline": (now + timedelta(days=1)).isoformat()}
    assert client.post(base + "/admin/events", headers=organizer,
                       json={**config, "discord_url": "https://discord.com.attacker.example/join"}).status_code == 422
    created = client.post(base + "/admin/events", headers=organizer, json=config).json()
    eid = created["id"]
    assert client.put(f"{base}/admin/events/{eid}", headers=organizer,
                      json={**config, "deadline": (now - timedelta(minutes=1)).isoformat()}).status_code == 200
    assert client.post(f"{base}/events/{eid}/entries", headers=organizer,
                       json={"ign": "One", "uid": "123456", "discord": "One"}).status_code == 409


def test_tournament_organizer_can_upload_and_attach_a_poster(client, admins):
    from datetime import datetime, timedelta, timezone

    base = "/api/tournament-registration"
    headers = auth(admins["results"])
    image = b"\x89PNG\r\n\x1a\nposter"
    files = {"file": ("poster.png", image, "image/png")}
    assert client.post(f"{base}/admin/posters", files=files).status_code == 401
    assert client.post(f"{base}/admin/posters", headers=auth(admins["content"]), files=files).status_code == 403
    assert client.post(f"{base}/admin/posters", headers=headers,
                       files={"file": ("bad.png", b"not an image", "image/png")}).status_code == 422
    upload = client.post(f"{base}/admin/posters", headers=headers, files=files)
    assert upload.status_code == 201
    poster = upload.json()
    assert client.get(poster["url"]).content == image

    now = datetime.now(timezone.utc)
    body = {"title": "Poster Cup", "starts_at": (now + timedelta(days=2)).isoformat(),
            "deadline": (now + timedelta(days=1)).isoformat()}
    unknown = "tournament-posters/" + "0" * 32 + ".png"
    assert client.post(f"{base}/admin/events", headers=headers, json=body | {"poster_path": unknown}).status_code == 422
    created = client.post(f"{base}/admin/events", headers=headers, json=body | {"poster_path": poster["path"]})
    assert created.status_code == 201
    event_id = created.json()["id"]
    assert client.get(f"{base}/events/{event_id}").json()["poster_url"] == poster["url"]
    assert client.get(f"{base}/events").json()[0]["poster_url"] == poster["url"]

    edit = f"{base}/admin/events/{event_id}"
    assert client.put(edit, headers=headers, json=body).json()["poster_url"] == poster["url"]
    assert client.put(edit, headers=headers, json=body | {"poster_path": None}).json()["poster_url"] is None


def test_announcement_saves_scrim_registration_settings_together(client, admins, db):
    from datetime import datetime, timedelta, timezone

    from app.models.community import ScrimEntry, ScrimSignupSettings
    from app.models.content import Announcement

    now = datetime.now(timezone.utc)
    header = auth(admins["content"])
    settings = {"deadline": (now + timedelta(days=1)).isoformat(), "capacity": 2}
    body = {"title": "All in one scrim", "category": "Scrims", "summary": "Register for this scrim",
            "content_html": "", "scrim_at": (now + timedelta(days=2)).isoformat(),
            "scrim_signup_open": True, "scrim_signup": settings}
    base = "/api/admin/announcements"
    invalid = body | {"scrim_signup": settings | {"deadline": (now + timedelta(days=3)).isoformat()}}
    assert client.post(base, json=invalid, headers=header).status_code == 422
    assert client.get(base, headers=header).json() == []

    created = client.post(base, json=body, headers=header)
    assert created.status_code == 200
    aid = created.json()["id"]
    listing = client.get(base, headers=header).json()[0]
    assert listing["scrim_signup"]["capacity"] == 2
    assert client.patch(f"{base}/{aid}", headers=header, json={"title": "Edited title"}).status_code == 200
    assert db.get(ScrimSignupSettings, aid).capacity == 2

    player = make_user(db, "confirmed@example.com")
    db.add(ScrimEntry(announcement_id=aid, captain_id=player.id, squad="Player",
                      gamer_tags="Player", status="confirmed"))
    db.commit()
    changed = {"title": "Should roll back", "scrim_signup": settings | {"capacity": 0}}
    assert client.patch(f"{base}/{aid}", headers=header, json=changed).status_code == 422

    more = make_user(db, "another@example.com")
    db.add(ScrimEntry(announcement_id=aid, captain_id=more.id, squad="Another",
                      gamer_tags="Another", status="confirmed"))
    db.commit()
    changed["scrim_signup"]["capacity"] = 1
    assert client.patch(f"{base}/{aid}", headers=header, json=changed).status_code == 409
    assert db.get(Announcement, aid).title == "Edited title"
    assert db.get(ScrimSignupSettings, aid).capacity == 2
    changed["scrim_signup"]["capacity"] = 3
    assert client.patch(f"{base}/{aid}", headers=header, json=changed).status_code == 200
    assert db.get(ScrimSignupSettings, aid).capacity == 3


def test_moderator_permissions(client, db, admins):
    from app.models.core import Role

    moderator = make_user(db, "moderator@example.com", Role.moderator.value)
    headers = auth(moderator)
    admin = make_user(db, "super@example.com", Role.super_admin.value)
    member = make_user(db, "candidate@example.com")
    role_path = f"/api/auth/admin/accounts/{member.id}/moderator"
    assert client.put(role_path, headers=headers, json={"role": "moderator"}).status_code == 403
    assert client.put(role_path, headers=auth(admin), json={"role": "moderator"}).status_code == 200
    assert client.put(role_path, headers=auth(admin), json={"role": "super_admin"}).status_code == 422
    assert client.put(role_path, headers=auth(admin), json={"role": "member"}).status_code == 200
    for path in ("/api/mythic/admin/overview", "/api/auth/admin/accounts", "/api/clan/admin/requests"):
        assert client.get(path, headers=headers).status_code == 403

    base = "/api/admin/announcements"
    body = {"title": "Moderator scrim", "category": "Scrims", "summary": "Competition news",
            "content_html": "", "target": {"audience": "everyone"}}
    created = client.post(base, headers=headers, json=body)
    assert created.status_code == 200
    aid = created.json()["id"]
    assert client.post(f"{base}/{aid}/publish", headers=headers, json={}).status_code == 200
    assert client.patch(f"{base}/{aid}", headers=headers, json={"category": "Mythic Circle"}).status_code == 403
    assert client.post(base, headers=headers, json=body | {"target": {"audience": "mythic"}}).status_code == 403
    finance = client.post(base, headers=auth(admin), json=body | {"category": "Mythic Circle"}).json()["id"]
    assert client.patch(f"{base}/{finance}", headers=headers, json={"title": "Changed"}).status_code == 403
    assert [row["id"] for row in client.get(base, headers=headers).json()] == [aid]
    assert client.get("/api/tournament-registration/admin/events/99999", headers=headers).status_code == 404


def test_platform_audit_private_transactional_and_sanitized(client, db, admins):
    import json
    from sqlalchemy import select
    from app.models.core import AuditLog, Role

    superuser = make_user(db, "audit-admin@example.com", Role.super_admin.value)
    member = make_user(db, "audit-member@example.com")
    path = "/api/admin/activity"
    assert client.get(path).status_code == 401
    assert client.get(path, headers=auth(admins["finance1"])).status_code == 403
    assert client.get(path, headers=auth(member)).status_code == 403
    h = auth(superuser)
    role_path = f"/api/auth/admin/accounts/{member.id}/moderator"
    assert client.put(role_path, headers=h, json={"role": "moderator"}).status_code == 200
    response = client.get(path, headers=h, params={"q": "users.updated", "actor_id": superuser.id})
    assert response.headers["cache-control"] == "private, no-store"
    rows = response.json()["items"]
    assert rows[0]["before"]["role"] == "member" and rows[0]["after"]["role"] == "moderator"
    assert "hashed_password" not in json.dumps(client.get(path, headers=h).json())
    count = len(db.scalars(select(AuditLog)).all())
    member.gamer_tag = "Rolled back"
    db.flush()
    db.rollback()
    assert len(db.scalars(select(AuditLog)).all()) == count
