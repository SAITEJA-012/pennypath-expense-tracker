import html
import logging
import smtplib
from email.message import EmailMessage
import httpx
from app.config import settings

logger = logging.getLogger(__name__)


def _build_welcome_bodies(full_name: str) -> tuple[str, str]:
    safe_name = html.escape(full_name.strip() or "there")
    app_url = settings.APP_URL.rstrip("/")

    text_body = (
        f"Hi {full_name.strip() or 'there'},\n\n"
        "Welcome to PennyPath — your personal and shared expense partner!\n\n"
        "Here is what you can do right away:\n"
        "- Track personal expenses and monthly budgets\n"
        "- Split room and group bills fairly with instant balances\n"
        "- Log transactions in plain English with AI Magic Entry or receipt scanning\n"
        "- Export custom date-range CSV and PDF reports\n\n"
        f"Open PennyPath: {app_url}\n\n"
        "Best regards,\n"
        "The PennyPath Team\n"
    )

    html_body = f"""<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background:linear-gradient(135deg,#041510 0%,#064e3b 100%);padding:28px 32px;color:#ffffff;">
              <div style="font-size:22px;font-weight:800;letter-spacing:-0.02em;">
                Penny<span style="color:#34d399;">Path</span>
              </div>
              <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#a7f3d0;margin-top:4px;">
                Your Financial Partner
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px;">
              <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#0f172a;">
                Welcome to PennyPath, {safe_name}!
              </h1>
              <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#475569;">
                Your account is ready. PennyPath helps you see what is left before you spend it — across both your personal budget and shared room bills.
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#ecfdf5;border:1px solid #a7f3d0;border-radius:12px;margin-bottom:22px;">
                <tr>
                  <td style="padding:16px 20px;font-size:14px;line-height:1.7;color:#065f46;">
                    <strong>Quick ways to get started:</strong><br/>
                    &bull; Add personal expenses or scan receipts in one click<br/>
                    &bull; Create or join a Sharing room to split bills fairly<br/>
                    &bull; Set monthly category budgets and track insights<br/>
                    &bull; Export custom date-range CSV &amp; PDF reports
                  </td>
                </tr>
              </table>
              <a href="{html.escape(app_url)}" style="display:inline-block;background:#10b981;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:10px;">
                Open PennyPath Dashboard
              </a>
              <p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:#64748b;">
                You received this email because an account was registered on PennyPath using your registered email address.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""
    return text_body, html_body


def send_welcome_email(to_email: str, full_name: str) -> bool:
    """Send a welcome email to a newly registered user via Resend or SMTP.

    Returns True when delivered, or False if unconfigured or delivery fails.
    Registration is never blocked on email delivery failures.
    """
    if not to_email:
        return False

    subject = "Welcome to PennyPath — Your account is ready"
    text_body, html_body = _build_welcome_bodies(full_name)

    # 1. Prefer Resend HTTP API when configured (ideal for Vercel serverless)
    if settings.RESEND_API_KEY:
        sender = settings.EMAIL_FROM or "PennyPath <onboarding@resend.dev>"
        try:
            with httpx.Client(timeout=5.0) as client:
                resp = client.post(
                    "https://api.resend.com/emails",
                    headers={
                        "Authorization": f"Bearer {settings.RESEND_API_KEY}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "from": sender,
                        "to": [to_email],
                        "subject": subject,
                        "html": html_body,
                        "text": text_body,
                    },
                )
            if 200 <= resp.status_code < 300:
                return True
            logger.warning("Resend welcome email returned %s: %s", resp.status_code, resp.text)
            return False
        except Exception as exc:
            logger.warning("Resend welcome email failed: %s", exc)
            return False

    # 2. Fallback to SMTP when configured (e.g., Gmail SMTP with App Password)
    if settings.SMTP_USER and settings.SMTP_PASSWORD:
        sender = settings.EMAIL_FROM or settings.SMTP_USER
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = sender
        msg["To"] = to_email
        msg.set_content(text_body)
        msg.add_alternative(html_body, subtype="html")

        try:
            if settings.SMTP_PORT == 465:
                with smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=5) as server:
                    server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                    server.send_message(msg)
            else:
                with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=5) as server:
                    server.starttls()
                    server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                    server.send_message(msg)
            return True
        except Exception as exc:
            logger.warning("SMTP welcome email failed: %s", exc)
            return False

    logger.info("Welcome email skipped: neither RESEND_API_KEY nor SMTP credentials are configured.")
    return False
