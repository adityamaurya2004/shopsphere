from datetime import timedelta
import logging
import os
import secrets
import sys
import threading

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.db import DatabaseError, close_old_connections, transaction
from django.db.models import Q
from django.utils import timezone

from .models import EmailOTP

logger = logging.getLogger(__name__)

OTP_EXPIRY_MINUTES = getattr(settings, "OTP_EXPIRY_MINUTES", 5)
MAX_OTP_ATTEMPTS = getattr(settings, "OTP_MAX_ATTEMPTS", 5)

_CLEANUP_LOCK = threading.Lock()
_CLEANUP_STOP_EVENT = threading.Event()
_CLEANUP_THREAD: threading.Thread | None = None


def _get_expiry_minutes() -> int:
    return max(1, int(getattr(settings, "OTP_EXPIRY_MINUTES", OTP_EXPIRY_MINUTES)))


def _get_max_attempts() -> int:
    return max(1, int(getattr(settings, "OTP_MAX_ATTEMPTS", MAX_OTP_ATTEMPTS)))


def purge_expired_otps(now=None) -> int:
    cutoff = now or timezone.now()
    deleted_count, _ = EmailOTP.objects.filter(
        Q(expires_at__lte=cutoff) | Q(is_used=True)
    ).delete()
    return deleted_count


def _should_start_cleanup_scheduler() -> bool:
    if not getattr(settings, "OTP_AUTO_CLEANUP_ENABLED", True):
        return False
    if sys.argv and sys.argv[0] == "-c":
        return False
    blocked_commands = {
        "test",
        "makemigrations",
        "migrate",
        "collectstatic",
        "check",
        "shell",
        "dbshell",
        "cleanup_expired_otps",
        "seed_data",
    }
    if any(arg in blocked_commands for arg in sys.argv[1:]):
        return False
    if "runserver" in sys.argv:
        return os.environ.get("RUN_MAIN") == "true" or "--noreload" in sys.argv
    return True


def _cleanup_worker(interval_seconds: int) -> None:
    while not _CLEANUP_STOP_EVENT.is_set():
        try:
            close_old_connections()
            purge_expired_otps()
        except DatabaseError:
            logger.debug("Skipped OTP background cleanup during database state change.")
        finally:
            close_old_connections()
        _CLEANUP_STOP_EVENT.wait(interval_seconds)


def start_otp_cleanup_scheduler() -> bool:
    global _CLEANUP_THREAD
    if not _should_start_cleanup_scheduler():
        return False
    with _CLEANUP_LOCK:
        if _CLEANUP_THREAD is not None and _CLEANUP_THREAD.is_alive():
            return False
        _CLEANUP_STOP_EVENT.clear()
        interval = max(
            15,
            int(getattr(settings, "OTP_CLEANUP_INTERVAL_SECONDS", 60)),
        )
        _CLEANUP_THREAD = threading.Thread(
            target=_cleanup_worker,
            args=(interval,),
            name="shopsphere-otp-cleanup",
            daemon=True,
        )
        _CLEANUP_THREAD.start()
        return True


def _generate_distinct_six_digit_code(previous_hashes: list[str]) -> str:
    for _ in range(25):
        candidate = f"{secrets.randbelow(900000) + 100000}"
        if not any(check_password(candidate, prev_hash) for prev_hash in previous_hashes):
            return candidate
    return f"{secrets.randbelow(900000) + 100000}"


@transaction.atomic
def create_fresh_otp(user, purpose: str) -> str:
    previous_hashes = list(
        EmailOTP.objects.filter(
            user=user,
            purpose=purpose,
        )
        .order_by("-created_at", "-id")
        .values_list("code_hash", flat=True)[:3]
    )

    EmailOTP.objects.filter(
        user=user,
        purpose=purpose,
    ).delete()

    code = _generate_distinct_six_digit_code(previous_hashes)
    expiry_minutes = _get_expiry_minutes()
    EmailOTP.objects.create(
        user=user,
        purpose=purpose,
        code_hash=make_password(code),
        expires_at=timezone.now() + timedelta(minutes=expiry_minutes),
    )
    return code


@transaction.atomic
def verify_user_otp(user, purpose: str, raw_code: str) -> tuple[bool, str]:
    code = raw_code.strip()
    now = timezone.now()
    otp = (
        EmailOTP.objects.filter(user=user, purpose=purpose, is_used=False)
        .order_by("-created_at", "-id")
        .first()
    )
    if otp is None:
        EmailOTP.objects.filter(
            user=user, purpose=purpose, expires_at__lte=now
        ).delete()
        return False, "Invalid or expired OTP. Please request a new OTP."

    expiry_minutes = _get_expiry_minutes()
    if otp.expires_at <= now:
        EmailOTP.objects.filter(
            user=user, purpose=purpose, expires_at__lte=now
        ).delete()
        return (
            False,
            f"OTP expired after {expiry_minutes} minutes. Please resend a new OTP.",
        )

    max_attempts = _get_max_attempts()
    if otp.failed_attempts >= max_attempts:
        EmailOTP.objects.filter(pk=otp.pk).delete()
        return False, "Too many wrong OTP attempts. Please resend a new OTP."

    if not check_password(code, otp.code_hash):
        otp.failed_attempts += 1
        if otp.failed_attempts >= max_attempts:
            EmailOTP.objects.filter(pk=otp.pk).delete()
            return False, "Too many wrong OTP attempts. Please resend a new OTP."
        otp.save(update_fields=["failed_attempts"])
        return False, "Invalid OTP code. Please check and try again."

    deleted_count, _ = EmailOTP.objects.filter(
        pk=otp.pk,
        is_used=False,
        expires_at__gt=timezone.now(),
    ).delete()
    if deleted_count == 0:
        return False, "Invalid or expired OTP. Please request a new OTP."

    EmailOTP.objects.filter(user=user, purpose=purpose).delete()
    return True, "OTP verified."
