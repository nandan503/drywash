import smtplib
from email.message import EmailMessage
from flask import current_app


def smtp_configured() -> bool:
    return bool(
        current_app.config.get("SMTP_HOST")
        and current_app.config.get("SMTP_USER")
        and current_app.config.get("SMTP_PASSWORD")
    )


def whatsapp_api_configured() -> bool:
    return bool(
        current_app.config.get("WHATSAPP_API_TOKEN")
        and current_app.config.get("WHATSAPP_PHONE_NUMBER_ID")
    )


def send_email_notification(to_email: str, subject: str, body: str) -> str:
    """Send email only when SMTP credentials are configured; never logs secrets."""
    if not smtp_configured():
        return "provider_not_configured"
    try:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = current_app.config["SMTP_FROM"]
        msg["To"] = to_email
        msg.set_content(body)

        with smtplib.SMTP(current_app.config["SMTP_HOST"], current_app.config["SMTP_PORT"], timeout=8) as server:
            server.starttls()
            server.login(current_app.config["SMTP_USER"], current_app.config["SMTP_PASSWORD"])
            server.send_message(msg)
        return "sent_smtp"
    except Exception:
        current_app.logger.warning("SMTP dispatch failed for recipient %s", to_email)
        return "smtp_failed"
