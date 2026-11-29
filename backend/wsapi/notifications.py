import json
import logging
import os
import threading
import urllib.error
import urllib.request

from django.conf import settings

logger = logging.getLogger(__name__)


def _notifications_disabled() -> bool:
    return bool(getattr(settings, "TESTING", False))


def _post_json(url: str, payload: dict, headers: dict | None = None, timeout: int = 8) -> bool:
    req_headers = {"Content-Type": "application/json", "User-Agent": "TaskForceBruno/1.0"}
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        method="POST",
        headers=req_headers,
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return 200 <= resp.status < 300
    except urllib.error.HTTPError as exc:
        logger.warning("Notification HTTP error (%s) posting to %s", exc.code, url)
    except Exception as exc:
        logger.warning("Notification dispatch error for %s: %s", url, exc)
    return False


def _send_webhook(title: str, body: str, level: str = "info") -> None:
    webhook_url = (os.getenv("MDC_ALERT_WEBHOOK_URL") or "").strip()
    if not webhook_url:
        return
    color_map = {"urgent": 0xE11D48, "success": 0x10B981, "info": 0x5C0612}
    # Works cleanly with Discord webhooks (`content` + `embeds`) and Slack/generic (`text`)
    payload = {
        "text": f"[{title}] {body}",
        "content": f"**{title}**\n{body}",
        "embeds": [
            {
                "title": title,
                "description": body[:2000],
                "color": color_map.get(level, 0x5C0612),
            }
        ],
    }
    _post_json(webhook_url, payload)


def _send_email(to_emails: list[str], subject: str, text_body: str) -> None:
    recipients = [e.strip() for e in (to_emails or []) if e and "@" in e]
    if not recipients:
        return

    resend_key = (os.getenv("RESEND_API_KEY") or "").strip()
    from_email = (os.getenv("NOTIFICATION_FROM_EMAIL") or "Task Force Bruno <onboarding@resend.dev>").strip()
    if resend_key:
        _post_json(
            "https://api.resend.com/emails",
            {
                "from": from_email,
                "to": recipients,
                "subject": subject,
                "text": text_body,
            },
            headers={"Authorization": f"Bearer {resend_key}"},
        )
        return

    # Optional Django SMTP fallback if EMAIL_HOST is configured
    if getattr(settings, "EMAIL_HOST", ""):
        try:
            from django.core.mail import send_mail

            send_mail(
                subject=subject,
                message=text_body,
                from_email=getattr(settings, "DEFAULT_FROM_EMAIL", from_email),
                recipient_list=recipients,
                fail_silently=True,
            )
        except Exception as exc:
            logger.warning("SMTP notification failed: %s", exc)


def _dispatch_async(fn, *args, **kwargs) -> None:
    if _notifications_disabled():
        return
    thread = threading.Thread(target=fn, args=args, kwargs=kwargs, daemon=True)
    thread.start()


def notify_urgent_sighting(sighting: dict, reporter_email: str = "") -> None:
    """
    Dispatch non-blocking alerts to MDC staff when a student submits an urgent rescue sighting.
    Gracefully no-ops if no webhook or email transport is configured.
    """
    if _notifications_disabled():
        return

    def _run():
        animal_type = sighting.get("animal_type") or "Animal"
        location = sighting.get("location_details") or sighting.get("campus_zone") or "CIT-U Campus"
        features = sighting.get("distinct_features") or "Urgent assistance requested"
        title = f"URGENT CIT-U Rescue Alert: {animal_type}"
        body = (
            f"Location: {location}\n"
            f"Details: {features}\n"
            f"Reported by: {reporter_email or 'Campus Community Member'}\n"
            "Action: Open the MDC Staff Portal -> Sighting Reports to triage."
        )
        _send_webhook(title, body, level="urgent")

        alert_emails = [
            e.strip()
            for e in (os.getenv("MDC_ALERT_EMAILS") or "").split(",")
            if e.strip()
        ]
        if alert_emails:
            _send_email(alert_emails, f"[URGENT] {title}", body)

    _dispatch_async(_run)


def notify_adoption_status(applicant_email: str, applicant_name: str, pet_id: str, new_status: str) -> None:
    """
    Notify an adoption applicant (and optional MDC webhook) when staff approves or denies an application.
    """
    if _notifications_disabled():
        return

    status_l = (new_status or "").strip().lower()
    if status_l not in ("approved", "denied", "declined", "rejected"):
        return

    def _run():
        is_approved = status_l == "approved"
        subject = (
            f"Adoption Application Approved ({pet_id}) — Task Force Bruno"
            if is_approved
            else f"Adoption Application Update ({pet_id}) — Task Force Bruno"
        )
        greeting = f"Hi {applicant_name}," if applicant_name else "Hello,"
        if is_approved:
            body = (
                f"{greeting}\n\n"
                f"Great news! Your adoption application for companion #{pet_id} has been APPROVED by CIT-U MDC Staff.\n"
                "Please visit the MDC Office (GLE Building) with your CIT-U ID to coordinate pickup and handoff.\n\n"
                "— Task Force Bruno / Wildcat Welfare Portal"
            )
            _send_webhook(
                f"Adoption Approved: {pet_id}",
                f"Applicant {applicant_name or applicant_email} was approved for companion {pet_id}.",
                level="success",
            )
        else:
            body = (
                f"{greeting}\n\n"
                f"Your adoption application for companion #{pet_id} was marked as {new_status}.\n"
                "Thank you for caring about our campus companions — feel free to check the Adoption Portal for other pets.\n\n"
                "— Task Force Bruno / Wildcat Welfare Portal"
            )
        if applicant_email:
            _send_email([applicant_email], subject, body)

    _dispatch_async(_run)
