"""Minimal auth so the project runs standalone. When merging into the real OPS
app, delete this router and make `security.current_user` use your own auth."""
import hashlib
import secrets
from time import time
from typing import Literal
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from ..db import get_db
from ..services.common import audit
from ..models.clan import ClanRequest
from ..models.core import Role, User
from ..security import require_roles
from ..security import create_token, current_user, hash_password, verify_password
from ..services.account_email import account_email_origin, password_reset_html, send_account_email

router = APIRouter(prefix="/api/auth", tags=["auth"])


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    gamer_tag: str = Field(min_length=2, max_length=64)
    invite_token: str = Field(default="", max_length=128)


@router.post("/register")
def register(body: RegisterIn, db: Session = Depends(get_db)):
    digest = hashlib.sha256(body.invite_token.encode()).hexdigest()
    invite = db.scalar(select(ClanRequest).where(ClanRequest.invite_hash == digest,
                                               ClanRequest.status == "approved").with_for_update())
    if not invite or invite.email != body.email.lower():
        raise HTTPException(403, "Use an invite from your approved clan application and the same email address.")
    if db.scalar(select(User).where(User.email == body.email.lower())):
        raise HTTPException(409, "Email already registered")
    u = User(email=body.email.lower(), hashed_password=hash_password(body.password), gamer_tag=body.gamer_tag, account_status="pending")
    invite.invite_hash = None
    db.add(u)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Email already registered")
    return {"status": "pending", "message": "Account created. An admin must approve your account before you can log in."}


@router.post("/login")
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    u = db.scalar(select(User).where(User.email == form.username.lower()))
    if not u or not verify_password(form.password, u.hashed_password):
        raise HTTPException(401, "Invalid credentials")
    if u.account_status != "active":
        raise HTTPException(403, "Your account is pending admin approval." if u.account_status == "pending" else "Your account has not been approved.")
    audit(db, u.id, "account.login", "users", u.id)
    db.commit()
    return {"access_token": create_token(u.id), "token_type": "bearer"}


RESET_LIFETIME = 30 * 60
RESET_COOLDOWN = 5 * 60


class ForgotPasswordIn(BaseModel):
    email: EmailStr


@router.post("/forgot-password", status_code=202)
def forgot_password(body: ForgotPasswordIn, background: BackgroundTasks, db: Session = Depends(get_db)):
    origin = account_email_origin()
    if not origin:
        raise HTTPException(503, "Password reset email is currently unavailable. Contact an OPS KE admin.")

    user = db.scalar(select(User).where(User.email == body.email.lower(),
                                         User.account_status == "active").with_for_update())
    now = int(time())
    if user and (user.password_reset_expires or 0) <= now + RESET_LIFETIME - RESET_COOLDOWN:
        token = secrets.token_urlsafe(32)
        user.password_reset_hash = hashlib.sha256(token.encode()).hexdigest()
        user.password_reset_expires = now + RESET_LIFETIME
        email = user.email
        db.commit()
        reset_url = f"{origin}/reset-password#token={token}"
        background.add_task(
            send_account_email, email, "Reset your OPS KE password",
            "Reset your OPS KE password\n\n"
            "We received a request to reset the password for your OPS KE account.\n"
            "Use this private link to choose a new password:\n"
            f"{reset_url}\n\n"
            "This link expires in 30 minutes and can be used once. "
            "If you didn’t request this, you can ignore this email. Your current password will keep working.",
            password_reset_html(reset_url),
        )
    return {"message": "If an active account matches that email, we’ll send a password reset link."}


class ResetPasswordIn(BaseModel):
    token: str = Field(min_length=32, max_length=128)
    password: str = Field(min_length=8, max_length=72)


@router.post("/reset-password", status_code=204)
def reset_password(body: ResetPasswordIn, db: Session = Depends(get_db)):
    if len(body.password.encode("utf-8")) > 72:
        raise HTTPException(422, "Use a password that fits within 72 bytes.")
    digest = hashlib.sha256(body.token.encode()).hexdigest()
    user = db.scalar(select(User).where(User.password_reset_hash == digest,
                                        User.account_status == "active").with_for_update())
    if not user or (user.password_reset_expires or 0) <= int(time()):
        raise HTTPException(400, "This reset link is invalid or expired. Request a new one.")
    audit(db, user.id, "account.password_reset", "users", user.id)
    user.hashed_password = hash_password(body.password)
    user.password_reset_hash = None
    user.password_reset_expires = None
    db.commit()


@router.get("/me")
def me(u: User = Depends(current_user)):
    return {"id": u.id, "email": u.email, "gamer_tag": u.gamer_tag, "role": u.role,
            "is_verified_member": u.is_verified_member, "game_division": u.game_division}


@router.get("/admin/accounts")
def accounts(status: Literal["pending", "active", "rejected", "all"] = "pending",
             _: User = Depends(require_roles(Role.clan_verifier)), db: Session = Depends(get_db)):
    query = select(User).order_by(User.created_at)
    if status != "all":
        query = query.where(User.account_status == status)
    return [{"id": u.id, "email": u.email, "gamer_tag": u.gamer_tag, "created_at": u.created_at,
             "status": u.account_status, "role": u.role} for u in db.scalars(query)]


@router.delete("/admin/accounts/{user_id}", status_code=204)
def delete_account(user_id: int, admin: User = Depends(require_roles(Role.super_admin)),
                   db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.id == user_id).with_for_update())
    if not user:
        raise HTTPException(404, "Account not found")
    if user.id == admin.id or user.role != Role.member.value:
        raise HTTPException(403, "Only member accounts can be deleted here")
    db.delete(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, "This account has linked records and cannot be deleted.") from exc


class AccountReview(BaseModel):
    approved: bool


@router.post("/admin/accounts/{user_id}/review")
def review_account(user_id: int, body: AccountReview,
                   _: User = Depends(require_roles(Role.clan_verifier)), db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.id == user_id).with_for_update())
    if not user:
        raise HTTPException(404, "Account not found")
    if user.account_status != "pending":
        raise HTTPException(409, "Account has already been reviewed")
    user.account_status = "active" if body.approved else "rejected"
    db.commit()
    return {"id": user.id, "status": user.account_status}


class ModeratorRoleIn(BaseModel):
    role: Literal["member", "moderator"]


@router.put("/admin/accounts/{user_id}/moderator")
def set_moderator(user_id: int, body: ModeratorRoleIn,
                  admin: User = Depends(require_roles(Role.super_admin)), db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.id == user_id).with_for_update())
    if not user:
        raise HTTPException(404, "Account not found")
    if user.id == admin.id or user.role not in {Role.member.value, Role.moderator.value}:
        raise HTTPException(403, "This control manages member and moderator roles only.")
    if user.account_status != "active":
        raise HTTPException(409, "Approve the account before assigning a moderator role.")
    user.role = body.role
    db.commit()
    return {"id": user.id, "role": user.role}
