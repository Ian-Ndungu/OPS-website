import logging
from urllib.parse import urlsplit

import httpx

from ..config import settings
from .email_templates import clan_invite_html, password_reset_html

logger = logging.getLogger(__name__)


def account_email_origin() -> str | None:
    if not all((settings.MAILJET_API_KEY, settings.MAILJET_API_SECRET,
                settings.CLAN_INVITE_FROM_EMAIL)):
        return None
    origin = settings.CLAN_INVITE_SITE_URL.rstrip("/")
    try:
        url = urlsplit(origin)
        if (url.scheme == "https" and url.hostname and url.username is None
                and not (url.path or url.query or url.fragment)):
            return origin
    except ValueError:
        pass
    logger.warning("Clan invite site URL must be an HTTPS origin")
    return None


def send_clan_invite(email: str, invite_url: str) -> bool:
    return send_account_email(
        email,
        "Your OPS KE clan application was approved",
        "Welcome to OPS KE! Your clan application was approved.\n\n"
        "Use your private link to create your website account and set your password:\n"
        f"{invite_url}\n\n"
        "Use the same email address you applied with. Once an admin activates your "
        "website account, you can sign in with your new password. Keep this link private.",
        clan_invite_html(invite_url),
    )


def send_account_email(email: str, subject: str, text: str, html: str | None = None) -> bool:
    message = {
        "From": {"Email": settings.CLAN_INVITE_FROM_EMAIL, "Name": "OPS KE"},
        "To": [{"Email": email}],
        "Subject": subject,
        "TextPart": text,
        "TrackClicks": "disabled",
        "TrackOpens": "disabled",
    }
    if html:
        message["HTMLPart"] = html
    try:
        response = httpx.post(
            "https://api.mailjet.com/v3.1/send",
            auth=(settings.MAILJET_API_KEY, settings.MAILJET_API_SECRET),
            json={"Messages": [message]},
            timeout=8,
        )
        response.raise_for_status()
        if response.json()["Messages"][0]["Status"] == "success":
            return True
    except httpx.HTTPStatusError as error:
        logger.warning("Mailjet returned HTTP %s for an account email", error.response.status_code)
        return False
    except (httpx.RequestError, ValueError, KeyError, IndexError, TypeError):
        pass
    logger.warning("Mailjet acceptance could not be confirmed for an account email")
    return False
