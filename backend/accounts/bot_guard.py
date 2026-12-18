import hashlib
import re
import secrets
import time

from django.conf import settings
from django.core.cache import cache
from django.core.signing import BadSignature, SignatureExpired, TimestampSigner
from rest_framework import serializers

CHALLENGE_SALT = "shopsphere.login.challenge"
CHALLENGE_TTL_SECONDS = 600
DEFAULT_MIN_HUMAN_SECONDS = 1.5
MAX_FAILED_LOGINS = 5
LOCKOUT_SECONDS = 900

BOT_UA_MARKERS = (
    "curl/",
    "wget/",
    "python-requests",
    "python-urllib",
    "aiohttp",
    "httpx",
    "scrapy",
    "go-http-client",
    "libwww-perl",
    "nikto",
    "sqlmap",
    "headlesschrome",
)

SQLI_PATTERNS = (
    re.compile(r"\bUNION\s+(?:ALL\s+)?SELECT\b", re.IGNORECASE),
    re.compile(
        r";\s*(?:DROP|DELETE|TRUNCATE|ALTER|EXEC|EXECUTE)\s+", re.IGNORECASE
    ),
    re.compile(
        r"""(?:'|")\s*(?:OR|AND)\s+['"\w]+\s*=\s*['"\w]+""",
        re.IGNORECASE,
    ),
    re.compile(r"(?:'|;)\s*--"),
    re.compile(r"/\*[\s\S]*?\*/"),
    re.compile(r"\b(?:SLEEP|BENCHMARK|WAITFOR\s+DELAY)\s*\(", re.IGNORECASE),
)


def contains_sqli_pattern(value: str) -> bool:
    if not value:
        return False
    return any(pattern.search(value) for pattern in SQLI_PATTERNS)


def assert_safe_text(value: str, field_label: str) -> str:
    if contains_sqli_pattern(value):
        raise serializers.ValidationError(
            f"Invalid or unsafe characters detected in {field_label}."
        )
    return value


def get_client_ip(request) -> str:
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
    if forwarded:
        first_hop = forwarded.split(",")[0].strip()
        if first_hop:
            return first_hop[:64]
    return (request.META.get("REMOTE_ADDR") or "0.0.0.0")[:64]


def is_bot_request(request) -> bool:
    ua = (request.META.get("HTTP_USER_AGENT") or "").strip().lower()
    if not ua or len(ua) < 8:
        return True
    return any(marker in ua for marker in BOT_UA_MARKERS)


def _challenge_answer_digest(nonce: str, answer: str) -> str:
    payload = f"{nonce}:{answer}:{settings.SECRET_KEY}".encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def create_login_challenge() -> dict:
    left = secrets.randbelow(14) + 4
    right = secrets.randbelow(9) + 2
    use_addition = secrets.randbelow(2) == 0
    if use_addition:
        operator = "+"
        answer = str(left + right)
    else:
        if left < right:
            left, right = right, left
        operator = "-"
        answer = str(left - right)

    nonce = secrets.token_urlsafe(16)
    signer = TimestampSigner(salt=CHALLENGE_SALT)
    token = signer.sign_object(
        {
            "n": nonce,
            "h": _challenge_answer_digest(nonce, answer),
            "t": round(time.time(), 3),
        }
    )
    return {
        "challenge_token": token,
        "left": left,
        "operator": operator,
        "right": right,
        "expires_seconds": CHALLENGE_TTL_SECONDS,
    }


def verify_login_challenge(
    token: str, answer: str, honeypot: str
) -> tuple[bool, str, int]:
    if (honeypot or "").strip():
        return False, "Automated submission blocked.", 403

    cleaned_token = (token or "").strip()
    cleaned_answer = (answer or "").strip()
    if not cleaned_token or not cleaned_answer:
        return False, "Please complete the human verification check.", 400

    signer = TimestampSigner(salt=CHALLENGE_SALT)
    try:
        payload = signer.unsign_object(
            cleaned_token, max_age=CHALLENGE_TTL_SECONDS
        )
    except SignatureExpired:
        return (
            False,
            "Security challenge expired. Please complete the new check.",
            400,
        )
    except BadSignature:
        return False, "Invalid security challenge token.", 400

    nonce = str(payload.get("n") or "")
    expected_hash = str(payload.get("h") or "")
    issued_at = float(payload.get("t") or 0.0)
    if not nonce or not expected_hash:
        return False, "Invalid security challenge token.", 400

    min_seconds = float(
        getattr(
            settings, "LOGIN_CHALLENGE_MIN_SECONDS", DEFAULT_MIN_HUMAN_SECONDS
        )
    )
    if min_seconds > 0 and (time.time() - issued_at) < min_seconds:
        return (
            False,
            "Submitted too quickly. Please complete the security check naturally.",
            403,
        )

    consumed = cache.add(f"ss_chal_used:{nonce}", 1, timeout=CHALLENGE_TTL_SECONDS)
    if not consumed:
        return (
            False,
            "Security challenge already used. Please solve the new check.",
            400,
        )

    candidate_hash = _challenge_answer_digest(nonce, cleaned_answer)
    if not secrets.compare_digest(expected_hash, candidate_hash):
        return (
            False,
            "Incorrect security check answer. Please try again.",
            400,
        )

    return True, "OK", 200


def _acct_key(identifier: str) -> str:
    normalized = (identifier or "").strip().lower()
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()[:32]


def is_login_locked(ip: str, identifier: str) -> bool:
    if cache.get(f"ss_lock_ip:{ip}"):
        return True
    if identifier and cache.get(f"ss_lock_acct:{_acct_key(identifier)}"):
        return True
    return False


def record_login_failure(ip: str, identifier: str) -> int:
    ip_fail_key = f"ss_fail_ip:{ip}"
    ip_count = int(cache.get(ip_fail_key) or 0) + 1
    cache.set(ip_fail_key, ip_count, timeout=LOCKOUT_SECONDS)
    if ip_count >= MAX_FAILED_LOGINS * 2:
        cache.set(f"ss_lock_ip:{ip}", 1, timeout=LOCKOUT_SECONDS)

    acct_count = 0
    if identifier:
        acct_hash = _acct_key(identifier)
        acct_fail_key = f"ss_fail_acct:{acct_hash}"
        acct_count = int(cache.get(acct_fail_key) or 0) + 1
        cache.set(acct_fail_key, acct_count, timeout=LOCKOUT_SECONDS)
        if acct_count >= MAX_FAILED_LOGINS:
            cache.set(f"ss_lock_acct:{acct_hash}", 1, timeout=LOCKOUT_SECONDS)

    return max(ip_count, acct_count)


def clear_login_failures(ip: str, identifier: str) -> None:
    cache.delete(f"ss_fail_ip:{ip}")
    cache.delete(f"ss_lock_ip:{ip}")
    if identifier:
        acct_hash = _acct_key(identifier)
        cache.delete(f"ss_fail_acct:{acct_hash}")
        cache.delete(f"ss_lock_acct:{acct_hash}")
