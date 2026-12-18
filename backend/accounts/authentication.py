from datetime import timedelta
import hashlib
import hmac
import secrets

from django.conf import settings
from django.contrib.auth import login as auth_login, logout as auth_logout
from django.contrib.sessions.models import Session
from django.middleware.csrf import CsrfViewMiddleware
from django.utils import timezone
from rest_framework import exceptions
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.tokens import RefreshToken

from .models import TabSession

class _CSRFCheck(CsrfViewMiddleware):
    def _reject(self, request, reason):
        return reason

def enforce_csrf(request) -> None:
    check = _CSRFCheck(lambda req: None)
    check.process_request(request)
    reason = check.process_view(request, None, (), {})
    if reason:
        raise exceptions.PermissionDenied(f"CSRF verification failed: {reason}")

def _get_raw_request(request):
    return getattr(request, "_request", request)


def _is_matching_session_user(session, user) -> bool:
    if session is None or not getattr(session, "session_key", None):
        return False
    auth_user_id = session.get("_auth_user_id")
    if str(auth_user_id or "") != str(user.pk):
        return False
    session_hash = session.get("_auth_user_hash")
    user_hash = user.get_session_auth_hash() if hasattr(user, "get_session_auth_hash") else ""
    if not session_hash or not user_hash:
        return False
    return hmac.compare_digest(str(session_hash), str(user_hash))


def is_valid_server_session(request, user, sid: str | None) -> bool:
    if not sid:
        return False
    raw_req = _get_raw_request(request)
    req_session = getattr(raw_req, "session", None)
    if req_session is not None:
        if req_session.session_key != sid or not _is_matching_session_user(req_session, user):
            return False
    return Session.objects.filter(
        session_key=sid,
        expire_date__gt=timezone.now(),
    ).exists()


def establish_user_session(request, user, *, rotate: bool = True) -> str | None:
    raw_req = _get_raw_request(request)
    if not hasattr(raw_req, "session"):
        return None
    auth_login(raw_req, user, backend="django.contrib.auth.backends.ModelBackend")
    if rotate:
        raw_req.session.cycle_key()
    raw_req.session.set_expiry(
        0 if getattr(settings, "SESSION_EXPIRE_AT_BROWSER_CLOSE", True) else settings.SESSION_COOKIE_AGE
    )
    raw_req.session.save()
    return raw_req.session.session_key


def invalidate_user_session(request, response) -> None:
    raw_req = _get_raw_request(request)
    raw_token = get_request_tab_token(request)
    session_key = None
    if hasattr(raw_req, "session"):
        session_key = raw_req.session.session_key
        revoke_session_tabs(session_key=session_key, raw_token=raw_token)
        auth_logout(raw_req)
        if session_key:
            Session.objects.filter(session_key=session_key).delete()
    else:
        revoke_session_tabs(raw_token=raw_token)
    clear_auth_cookies(response)


def hash_tab_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def get_request_tab_token(request) -> str:
    raw_req = _get_raw_request(request)
    header_name = getattr(settings, "TAB_TOKEN_HEADER_NAME", "HTTP_X_TAB_TOKEN")
    token = str(raw_req.META.get(header_name) or "").strip()
    if not token or len(token) > 256:
        return ""
    return token


def create_tab_session(user, session_key: str) -> str:
    now = timezone.now()
    TabSession.objects.filter(expires_at__lte=now - timedelta(hours=1)).delete()
    raw_token = secrets.token_urlsafe(32)
    idle_seconds = getattr(settings, "TAB_SESSION_IDLE_SECONDS", 60)
    TabSession.objects.create(
        user=user,
        session_key=session_key,
        token_hash=hash_tab_token(raw_token),
        last_seen_at=now,
        expires_at=now + timedelta(seconds=idle_seconds),
    )
    return raw_token


def touch_tab_session(tab_session: TabSession, *, force: bool = False) -> None:
    now = timezone.now()
    idle_seconds = getattr(settings, "TAB_SESSION_IDLE_SECONDS", 60)
    if force or tab_session.closing_at is not None or (now - tab_session.last_seen_at).total_seconds() >= 5:
        tab_session.last_seen_at = now
        tab_session.closing_at = None
        tab_session.expires_at = now + timedelta(seconds=idle_seconds)
        tab_session.save(update_fields=["last_seen_at", "closing_at", "expires_at"])


def validate_tab_session(
    request, user, session_key: str | None, *, touch: bool = True
) -> TabSession | None:
    if not session_key:
        return None
    raw_token = get_request_tab_token(request)
    if not raw_token:
        return None
    now = timezone.now()
    tab_session = TabSession.objects.filter(
        token_hash=hash_tab_token(raw_token),
        user=user,
        session_key=session_key,
        revoked_at__isnull=True,
        expires_at__gt=now,
    ).first()
    if tab_session is None:
        return None
    if touch:
        touch_tab_session(tab_session)
    return tab_session


def mark_tab_closing(request, *, immediate: bool = False) -> bool:
    raw_token = get_request_tab_token(request)
    if not raw_token:
        return False
    now = timezone.now()
    qs = TabSession.objects.filter(
        token_hash=hash_tab_token(raw_token),
        revoked_at__isnull=True,
        expires_at__gt=now,
    )
    raw_req = _get_raw_request(request)
    req_session = getattr(raw_req, "session", None)
    if req_session is not None and req_session.session_key:
        qs = qs.filter(session_key=req_session.session_key)
    tab_session = qs.first()
    if tab_session is None:
        return False
    if immediate:
        tab_session.closing_at = now
        tab_session.revoked_at = now
        tab_session.expires_at = now
        tab_session.save(update_fields=["closing_at", "revoked_at", "expires_at"])
        return True
    grace_seconds = getattr(settings, "TAB_CLOSE_GRACE_SECONDS", 8)
    grace_deadline = now + timedelta(seconds=grace_seconds)
    tab_session.closing_at = now
    if grace_deadline < tab_session.expires_at:
        tab_session.expires_at = grace_deadline
    tab_session.save(update_fields=["closing_at", "expires_at"])
    return True


def revoke_session_tabs(
    session_key: str | None = None, user=None, raw_token: str | None = None
) -> None:
    now = timezone.now()
    if session_key:
        TabSession.objects.filter(
            session_key=session_key, revoked_at__isnull=True
        ).update(revoked_at=now, expires_at=now)
    if user is not None:
        TabSession.objects.filter(
            user=user, revoked_at__isnull=True
        ).update(revoked_at=now, expires_at=now)
    if raw_token:
        TabSession.objects.filter(
            token_hash=hash_tab_token(raw_token), revoked_at__isnull=True
        ).update(revoked_at=now, expires_at=now)


def has_active_tab_for_session(user, session_key: str | None) -> bool:
    if not session_key or user is None:
        return False
    return TabSession.objects.filter(
        user=user,
        session_key=session_key,
        revoked_at__isnull=True,
        expires_at__gt=timezone.now(),
    ).exists()


class CookieJWTAuthentication(JWTAuthentication):

    def authenticate(self, request):
        header = self.get_header(request)
        if header is not None:
            raw_token = self.get_raw_token(header)
            if raw_token is None:
                return None
            validated_token = self.get_validated_token(raw_token)
            user = self.get_user(validated_token)
            sid = validated_token.get("sid")
            if sid and not is_valid_server_session(request, user, sid):
                raise exceptions.AuthenticationFailed("Session has expired or been logged out.")
            return user, validated_token

        raw_token = request.COOKIES.get(settings.ACCESS_COOKIE_NAME)
        if not raw_token:
            return None

        validated_token = self.get_validated_token(raw_token)
        user = self.get_user(validated_token)

        sid = validated_token.get("sid")
        if not is_valid_server_session(request, user, sid):
            raise exceptions.AuthenticationFailed("Session has expired or been logged out.")

        tab_session = validate_tab_session(request, user, sid, touch=True)
        if tab_session is None:
            raise exceptions.AuthenticationFailed("Tab authentication is missing, invalid, or expired.")

        if request.method not in ("GET", "HEAD", "OPTIONS", "TRACE"):
            enforce_csrf(request)

        raw_req = _get_raw_request(request)
        raw_req._active_tab_session = tab_session
        return user, validated_token

class OptionalCookieJWTAuthentication(CookieJWTAuthentication):

    def authenticate(self, request):
        try:
            return super().authenticate(request)
        except exceptions.AuthenticationFailed:
            return None

def build_tokens_for_user(user, session_key: str | None = None) -> tuple[str, str]:
    refresh = RefreshToken.for_user(user)
    verified = bool(getattr(user, "is_email_verified", False))
    refresh["role"] = user.role
    refresh["username"] = user.username
    refresh["email_verified"] = verified
    if session_key:
        refresh["sid"] = session_key

    access = refresh.access_token
    access["role"] = user.role
    access["username"] = user.username
    access["email_verified"] = verified
    if session_key:
        access["sid"] = session_key
    return str(access), str(refresh)

def set_auth_cookies(response, access_token: str, refresh_token: str) -> None:
    expire_on_close = getattr(settings, "SESSION_EXPIRE_AT_BROWSER_CLOSE", True)
    access_max_age = (
        None
        if expire_on_close
        else int(settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"].total_seconds())
    )
    refresh_max_age = (
        None
        if expire_on_close
        else int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds())
    )

    response.set_cookie(
        key=settings.ACCESS_COOKIE_NAME,
        value=access_token,
        max_age=access_max_age,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        path="/",
    )
    response.set_cookie(
        key=settings.REFRESH_COOKIE_NAME,
        value=refresh_token,
        max_age=refresh_max_age,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        path="/",
    )

def clear_auth_cookies(response) -> None:
    response.delete_cookie(
        key=settings.ACCESS_COOKIE_NAME,
        path="/",
        samesite=settings.COOKIE_SAMESITE,
    )
    response.delete_cookie(
        key=settings.REFRESH_COOKIE_NAME,
        path="/",
        samesite=settings.COOKIE_SAMESITE,
    )
    response.delete_cookie(
        key=settings.SESSION_COOKIE_NAME,
        path="/",
        samesite=settings.SESSION_COOKIE_SAMESITE,
    )
