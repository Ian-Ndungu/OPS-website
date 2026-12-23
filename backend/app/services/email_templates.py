from html import escape


def email_layout(heading: str, paragraphs: list[str], url: str, button: str, note: str) -> str:
    title, link, action = escape(heading), escape(url, quote=True), escape(button)
    intro = "".join(
        f'<p style="margin:0 0 18px;font-size:16px;line-height:25px;">{escape(text)}</p>'
        for text in paragraphs
    )
    return f"""<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{title}</title></head>
<body style="margin:0;padding:0;background-color:#ffffff;font-family:Arial,Helvetica,sans-serif;color:#c4d6d2;">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">{title}. {escape(paragraphs[0])}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#ffffff;">
    <tr><td align="center" style="padding:32px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#0f2429;border:1px solid #24444b;border-radius:16px;">
        <tr><td style="padding:24px 28px;background-color:#173339;border-radius:16px 16px 0 0;">
          <p style="margin:0;font-size:20px;line-height:28px;font-weight:bold;letter-spacing:3px;color:#e9f2ef;">OPS KE</p>
          <p style="margin:6px 0 0;font-size:12px;line-height:18px;color:#ffb534;">ONE TEAM. ONE MISSION.</p>
        </td></tr>
        <tr><td style="padding:30px 28px;">
          <h1 style="margin:0 0 18px;font-size:26px;line-height:34px;color:#e9f2ef;">{title}</h1>
          {intro}
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td bgcolor="#ffb534" style="border-radius:8px;">
              <a href="{link}" style="display:inline-block;padding:15px 24px;border:1px solid #ffb534;border-radius:8px;font-size:16px;font-weight:bold;line-height:22px;color:#1c1200;text-decoration:none;">{action}</a>
            </td>
          </tr></table>
          <p style="margin:22px 0 0;font-size:14px;line-height:22px;color:#87a39f;">{escape(note)}</p>
          <div style="margin-top:26px;padding-top:20px;border-top:1px solid #24444b;">
            <p style="margin:0 0 8px;font-size:12px;line-height:19px;color:#87a39f;">Button not opening? Copy this link into your browser.</p>
            <a href="{link}" style="font-size:12px;line-height:20px;color:#ffbe50;word-break:break-all;overflow-wrap:anywhere;">{link}</a>
          </div>
        </td></tr>
        <tr><td style="padding:18px 28px;border-top:1px solid #24444b;font-size:12px;line-height:19px;color:#87a39f;">OPS KE · Clan updates and member services</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>"""


def password_reset_html(reset_url: str) -> str:
    return email_layout(
        "Reset your password",
        [
            "We received a request to reset the password for your OPS KE account.",
            "Use the button below to choose a new password and get back to your member area.",
        ],
        reset_url,
        "Reset password",
        "This private link expires in 30 minutes and can be used once. "
        "If you didn’t request this, you can ignore this email. Your current password will keep working.",
    )


def clan_invite_html(invite_url: str) -> str:
    return email_layout(
        "Welcome to the clan",
        [
            "Your OPS KE clan application has been approved. Welcome to the team.",
            "Create your website account and set your password using the private invitation below. "
            "Use the same email address you provided in your clan application.",
            "After you create your account, an admin will activate your website access. "
            "You can then sign in to register for matches and follow clan updates.",
        ],
        invite_url,
        "Create my account",
        "This invitation is for you. Keep it private. It works once and is replaced "
        "if an admin sends you a new invitation.",
    )


def announcement_html(title: str, summary: str, url: str) -> str:
    return email_layout(
        title,
        ["A new update from the OPS KE clan team.", summary],
        url,
        "Read clan update",
        "You’re receiving this update as part of the announcement’s selected OPS KE audience. "
        "Sign in with your member account to read updates intended for members.",
    )
