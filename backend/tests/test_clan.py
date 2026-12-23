import pytest
from fastapi.testclient import TestClient
from app.db import get_db
from app.main import app
from app.models.clan import ClanRequest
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


def submit(client, **overrides):
    data = dict(gamer_tag="OPSKe Player", player_id="12345", game="PUBG Mobile", clan_tag="OPSKe",
                email="player@example.com", whatsapp_number="+254 712 345 678", discord_name="@discord_player", message="I would love to join and play with the clan.",
                name_updated="true")
    data.update(overrides)
    return client.post("/api/clan/requests", data=data,
                       files={"screenshot": ("profile.png", b"\x89PNG\r\n\x1a\n" + b"test", "image/png")})


def test_guest_application_private_review(client, db):
    response = submit(client)
    assert response.status_code == 201
    rid = response.json()["id"]
    assert db.get(ClanRequest, rid).status == "pending"
    base = "/api/clan/admin/requests"
    assert client.get(base).status_code == 401
    assert client.get(f"{base}/{rid}/screenshot").status_code == 401
    member = make_user(db, "member@example.com")
    assert client.get(base, headers=auth(member)).status_code == 403
    assert client.post(f"{base}/{rid}/review", json={"status": "approved"}, headers=auth(member)).status_code == 403
    reviewer = make_user(db, "review@example.com", Role.clan_verifier.value)
    h = auth(reviewer)
    listing = client.get(base, headers=h).json()
    assert listing[0]["email"] == "player@example.com"
    assert listing[0]["whatsapp_number"] == "+254712345678"
    assert listing[0]["discord_name"] == "discord_player"
    assert "screenshot" not in listing[0]
    image = client.get(f"{base}/{rid}/screenshot", headers=h)
    assert image.status_code == 200 and image.headers["content-type"] == "image/png"
    assert image.headers["cache-control"] == "no-store"
    assert client.post(f"{base}/{rid}/review", json={"status": "approved", "note": "Tag checked"}, headers=h).status_code == 200
    assert db.get(ClanRequest, rid).reviewed_by == reviewer.id
    assert client.get(base, headers=h).json() == []
    assert len(client.get(base + "?status=approved", headers=h).json()) == 1
    assert client.post(f"{base}/{rid}/review", json={"status": "rejected"}, headers=h).status_code == 409


def test_application_validation(client):
    assert submit(client, name_updated="false").status_code == 422
    assert submit(client, whatsapp_number="not a number").status_code == 422
    assert submit(client, discord_name="Display Name").status_code == 422
    assert submit(client, whatsapp_number="").status_code == 422
    assert submit(client, discord_name="").status_code == 422
    assert submit(client, gamer_tag="No tag").status_code == 422
    assert submit(client, email="invalid").status_code == 422
    assert submit(client, message="short").status_code == 422
    data = dict(gamer_tag="OPSKe Player", player_id="1", game="PUBG", clan_tag="OPSKe",
                email="x@example.com", whatsapp_number="0712345678", discord_name="discord_player", message="I want to join this clan.", name_updated="true")
    assert client.post("/api/clan/requests", data=data).status_code == 422
    for content, expected in [(b"<svg>bad</svg>", 422), (b"x" * (5 * 1024 * 1024 + 1), 413)]:
        response = client.post("/api/clan/requests", data=data, files={"screenshot": ("image.png", content, "image/png")})
        assert response.status_code == expected


def approved_invite(client, db, email):
    admin = make_user(db, "invite-review@example.com", Role.clan_verifier.value)
    rid = submit(client, email=email).json()["id"]
    path = f"/api/clan/admin/requests/{rid}"
    assert client.post(f"{path}/invite", headers=auth(admin)).status_code == 404
    assert client.post(f"{path}/review", headers=auth(admin), json={"status": "approved"}).status_code == 200
    assert client.post(f"{path}/invite").status_code == 401
    return client.post(f"{path}/invite", headers=auth(admin)).json()["invite_token"]


def test_account_pending_until_admin_approval(client, db):
    credentials = {"email": "new@example.com", "password": "password123", "gamer_tag": "Player"}
    assert client.post("/api/auth/register", json=credentials).status_code == 403
    credentials["invite_token"] = approved_invite(client, db, credentials["email"])
    assert client.post("/api/auth/register", json={**credentials, "email": "other@example.com"}).status_code == 403
    registered = client.post("/api/auth/register", json=credentials)
    assert registered.status_code == 200 and registered.json()["status"] == "pending"
    assert "token" not in registered.json()
    assert client.post("/api/auth/register", json=credentials).status_code == 403
    login = {"username": credentials["email"], "password": credentials["password"]}
    assert client.post("/api/auth/login", data=login).status_code == 403
    from sqlalchemy import select
    from app.models.core import User
    pending = db.scalar(select(User).where(User.email == credentials["email"]))
    assert client.get("/api/auth/me", headers=auth(pending)).status_code == 401
    reviewer = make_user(db, "admin@example.com", Role.super_admin.value)
    h = auth(reviewer)
    base = "/api/auth/admin/accounts"
    assert client.get(base).status_code == 401
    member = make_user(db, "existing@example.com")
    assert client.get(base, headers=auth(member)).status_code == 403
    assert client.post(f"{base}/{pending.id}/review", json={"approved": True}, headers=auth(member)).status_code == 403
    assert client.get(base, headers=h).json()[0]["id"] == pending.id
    assert client.post(f"{base}/{pending.id}/review", json={"approved": True}, headers=h).status_code == 200
    result = client.post("/api/auth/login", data=login)
    assert result.status_code == 200
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer " + result.json()["access_token"]}).status_code == 200
    assert client.get(base, headers=h).json() == []
    assert client.post(f"{base}/{pending.id}/review", json={"approved": True}, headers=h).status_code == 409
    assert client.post("/api/auth/login", data={"username": "existing@example.com", "password": "password123"}).status_code == 200


def test_rejected_account_cannot_login(client, db):
    token = approved_invite(client, db, "reject@example.com")
    assert client.post("/api/auth/register", json={"email": "reject@example.com", "password": "password123", "gamer_tag": "Player", "invite_token": token}).status_code == 200
    reviewer = make_user(db, "reviewer@example.com", Role.clan_verifier.value)
    h = auth(reviewer)
    base = "/api/auth/admin/accounts"
    uid = client.get(base, headers=h).json()[0]["id"]
    assert client.post(f"{base}/{uid}/review", json={"approved": False}, headers=h).status_code == 200
    assert client.post("/api/auth/login", data={"username": "reject@example.com", "password": "password123"}).status_code == 403


def test_private_status_link_shows_only_intended_information(client, admins):
    submitted = submit(client).json()
    lookup = "/api/clan/application-status"
    proof = {"token": submitted["status_token"]}
    assert client.post(lookup, json={"token": "z" * 43}).status_code == 404
    assert client.post(lookup, json=proof).json() == {"id": submitted["id"], "status": "pending", "public_note": None}
    review = f"/api/clan/admin/requests/{submitted['id']}/review"
    status = {"status": "needs_information", "note": "Internal reviewer note", "public_note": "Please provide a clearer screenshot."}
    assert client.post(review, headers=auth(admins["verifier"]), json=status).status_code == 200
    result = client.post(lookup, json=proof)
    assert result.headers["cache-control"] == "no-store"
    assert result.json() == {"id": submitted["id"], "status": "needs_information", "public_note": status["public_note"]}


@pytest.mark.parametrize("mailjet_status,expected", [(200, "accepted"), (503, "unconfirmed")])
def test_approval_emails_registration_invite(client, db, admins, monkeypatch, mailjet_status, expected):
    import httpx

    from app.services import account_email

    monkeypatch.setattr(account_email.settings, "MAILJET_API_KEY", "test-key")
    monkeypatch.setattr(account_email.settings, "MAILJET_API_SECRET", "test-secret")
    monkeypatch.setattr(account_email.settings, "CLAN_INVITE_FROM_EMAIL", "admin@example.com")
    monkeypatch.setattr(account_email.settings, "CLAN_INVITE_SITE_URL", "https://clan.example.com")

    rid = submit(client).json()["id"]
    path = f"/api/clan/admin/requests/{rid}"
    headers = auth(admins["verifier"])
    messages = []

    def fake_send(url, *, auth, json, timeout):
        assert db.get(ClanRequest, rid).status == "approved"
        assert url == "https://api.mailjet.com/v3.1/send"
        assert auth == ("test-key", "test-secret")
        messages.extend(json["Messages"])
        return httpx.Response(mailjet_status, request=httpx.Request("POST", url),
                              json={"Messages": [{"Status": "success"}]})

    monkeypatch.setattr(account_email.httpx, "post", fake_send)
    response = client.post(f"{path}/review", headers=headers, json={"status": "approved"})
    assert response.json() == {"id": rid, "status": "approved", "invite_email": expected}
    assert client.post(f"{path}/review", headers=headers, json={"status": "approved"}).status_code == 409

    message, = messages
    assert message["To"] == [{"Email": "player@example.com"}]
    assert message["TrackClicks"] == message["TrackOpens"] == "disabled"
    invite_line, = [line for line in message["TextPart"].splitlines() if "#invite=" in line]
    assert invite_line.startswith("https://clan.example.com/register#invite=")
    assert "Create my account" in message["HTMLPart"]
    assert invite_line in message["HTMLPart"]
    token = invite_line.split("#invite=")[1]
    if expected == "unconfirmed":
        token = client.post(f"{path}/invite", headers=headers).json()["invite_token"]
    credentials = {"email": "player@example.com", "password": "password123", "gamer_tag": "Player",
                   "invite_token": token}
    registered = client.post("/api/auth/register", json=credentials)
    assert registered.status_code == 200 and registered.json()["status"] == "pending"


def test_admin_account_list_and_delete(client, db):
    from sqlalchemy import text

    from app.models.core import Notification

    db.execute(text("PRAGMA foreign_keys=ON"))
    admin = make_user(db, "admin@example.com", Role.super_admin.value)
    reviewer = make_user(db, "reviewer@example.com", Role.clan_verifier.value)
    member = make_user(db, "member@example.com")
    linked = make_user(db, "linked@example.com")
    db.add(Notification(user_id=linked.id, kind="test", title="Linked record"))
    db.commit()

    base = "/api/auth/admin/accounts"
    headers = auth(admin)
    member_path = f"{base}/{member.id}"
    active = client.get(f"{base}?status=active", headers=headers).json()
    assert any(row["id"] == member.id and row["status"] == "active" for row in active)
    assert client.delete(member_path, headers=auth(reviewer)).status_code == 403
    assert client.delete(f"{base}/{admin.id}", headers=headers).status_code == 403
    assert client.delete(f"{base}/{reviewer.id}", headers=headers).status_code == 403
    assert client.delete(f"{base}/{linked.id}", headers=headers).status_code == 409
    assert client.get("/api/auth/me", headers=auth(linked)).status_code == 200
    member_headers = auth(member)
    assert client.delete(member_path, headers=headers).status_code == 204
    assert client.get("/api/auth/me", headers=member_headers).status_code == 401


def test_password_reset(client, db, monkeypatch):
    from app.routers import auth as auth_routes

    user = make_user(db, "recover@example.com")
    make_user(db, "pending@example.com", account_status="pending")
    sent = []
    monkeypatch.setattr(auth_routes, "account_email_origin", lambda: "https://clan.example.com")
    monkeypatch.setattr(auth_routes, "send_account_email", lambda *args: sent.append(args))
    now = 2_000_000
    monkeypatch.setattr(auth_routes, "time", lambda: now)

    def request(email):
        return client.post("/api/auth/forgot-password", json={"email": email})

    first = request(user.email)
    assert first.status_code == 202
    for address in ("missing@example.com", "pending@example.com", user.email):
        assert request(address).json() == first.json()
    assert len(sent) == 1 and sent[0][0] == user.email
    expired = sent[0][2].split("#token=")[1].splitlines()[0]
    now += auth_routes.RESET_LIFETIME
    reset_path = "/api/auth/reset-password"
    assert client.post(reset_path, json={"token": expired, "password": "replacement123"}).status_code == 400

    assert request(user.email).status_code == 202
    token = sent[-1][2].split("#token=")[1].splitlines()[0]
    assert f'href="https://clan.example.com/reset-password#token={token}"' in sent[-1][3]
    assert "30 minutes" in sent[-1][3]
    body = {"token": token, "password": "replacement123"}
    assert client.post(reset_path, json=body).status_code == 204
    assert client.post(reset_path, json=body).status_code == 400

    login = "/api/auth/login"
    assert client.post(login, data={"username": user.email, "password": "password123"}).status_code == 401
    assert client.post(login, data={"username": user.email, "password": body["password"]}).status_code == 200
