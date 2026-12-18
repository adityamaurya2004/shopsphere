import logging
import smtplib

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework import exceptions, permissions, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.token_blacklist.models import (
    BlacklistedToken,
    OutstandingToken,
)
from rest_framework_simplejwt.tokens import RefreshToken

from .authentication import (
    CookieJWTAuthentication,
    OptionalCookieJWTAuthentication,
    build_tokens_for_user,
    clear_auth_cookies,
    create_tab_session,
    establish_user_session,
    has_active_tab_for_session,
    invalidate_user_session,
    is_valid_server_session,
    mark_tab_closing,
    revoke_session_tabs,
    set_auth_cookies,
    touch_tab_session,
    validate_tab_session,
)
from .bot_guard import (
    clear_login_failures,
    create_login_challenge,
    get_client_ip,
    is_bot_request,
    is_login_locked,
    record_login_failure,
    verify_login_challenge,
)
from .emails import send_password_reset_email, send_verification_email
from .otp import OTP_EXPIRY_MINUTES
from .serializers import (
    USERNAME_PATTERN,
    ForgotPasswordSerializer,
    LoginSerializer,
    RegisterSerializer,
    ResendVerificationSerializer,
    ResetPasswordSerializer,
    UserProfileSerializer,
    VerifyEmailSerializer,
)

logger = logging.getLogger(__name__)
User = get_user_model()


def _session_policy() -> dict:
    return {
        "idle_timeout_minutes": settings.SESSION_IDLE_TIMEOUT_MINUTES,
        "access_lifetime_minutes": settings.ACCESS_TOKEN_LIFETIME_MINUTES,
        "refresh_lifetime_hours": settings.REFRESH_TOKEN_LIFETIME_HOURS,
        "expire_at_browser_close": settings.SESSION_EXPIRE_AT_BROWSER_CLOSE,
        "tab_heartbeat_interval_seconds": settings.TAB_HEARTBEAT_INTERVAL_SECONDS,
        "tab_idle_timeout_seconds": settings.TAB_SESSION_IDLE_SECONDS,
        "tab_close_grace_seconds": settings.TAB_CLOSE_GRACE_SECONDS,
    }


def _has_valid_refresh_session(request) -> bool:
    raw_refresh = request.COOKIES.get(settings.REFRESH_COOKIE_NAME)
    if not raw_refresh:
        return False
    try:
        token = RefreshToken(raw_refresh)
        user = User.objects.filter(pk=token.get("user_id"), is_active=True).first()
        if user is None:
            return False
        sid = token.get("sid")
        if not is_valid_server_session(request, user, sid):
            return False
        return validate_tab_session(request, user, sid, touch=False) is not None
    except TokenError:
        return False


@method_decorator(ensure_csrf_cookie, name="dispatch")
class CsrfTokenView(APIView):

    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()

    def get(self, request):
        return Response({"csrfToken": get_token(request)}, status=status.HTTP_200_OK)


@method_decorator(csrf_protect, name="dispatch")
class RegisterView(APIView):

    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth_register"

    def post(self, request):
        if is_bot_request(request):
            return Response(
                {
                    "detail": (
                        "Automated bot requests are blocked. Please register from "
                        "the ShopSphere web page."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            with transaction.atomic():
                user = serializer.save()
                send_verification_email(user)
        except IntegrityError:
            username = serializer.validated_data["username"]
            if User.objects.filter(username__iexact=username).exists():
                return Response(
                    {"username": ["This username is already taken."]},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            return Response(
                {"email": ["Email ID already registered."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except (smtplib.SMTPException, OSError):
            logger.exception("Failed sending verification OTP during registration")
            return Response(
                {
                    "detail": (
                        "Unable to send verification OTP email. "
                        "Please check email configuration in backend/.env."
                    )
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        return Response(
            {
                "message": (
                    "Registration successful! A 6-digit OTP valid for 5 minutes "
                    "has been sent to your email. Please enter it to verify your account."
                ),
                "requires_email_verification": True,
                "otp_expires_minutes": OTP_EXPIRY_MINUTES,
                "user": UserProfileSerializer(user).data,
            },
            status=status.HTTP_201_CREATED,
        )


@method_decorator(csrf_protect, name="dispatch")
class VerifyEmailView(APIView):

    permission_classes = (permissions.AllowAny,)
    authentication_classes = (OptionalCookieJWTAuthentication,)
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth_otp_verify"

    def post(self, request):
        serializer = VerifyEmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]

        with transaction.atomic():
            if not user.is_email_verified:
                user.is_email_verified = True
                user.save(update_fields=["is_email_verified"])

        response = Response(
            {
                "message": "Email verified successfully! You can now sign in.",
                "role": user.role,
                "user": UserProfileSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )
        same_session = bool(
            request.user
            and request.user.is_authenticated
            and request.user.id == user.id
        )
        if not same_session:
            raw_refresh = request.COOKIES.get(settings.REFRESH_COOKIE_NAME)
            if raw_refresh:
                try:
                    refresh_token_obj = RefreshToken(raw_refresh)
                    sid = refresh_token_obj.get("sid")
                    same_session = (
                        refresh_token_obj.get("user_id") == user.id
                        and is_valid_server_session(request, user, sid)
                        and validate_tab_session(request, user, sid, touch=False) is not None
                    )
                except TokenError:
                    same_session = False
        if same_session:
            raw_req = getattr(request, "_request", request)
            old_sid = getattr(getattr(raw_req, "session", None), "session_key", None)
            if old_sid:
                revoke_session_tabs(session_key=old_sid, user=user)
            session_key = establish_user_session(request, user, rotate=True)
            tab_token = create_tab_session(user, session_key or "")
            access_token, refresh_token = build_tokens_for_user(
                user, session_key=session_key
            )
            payload = dict(response.data)
            payload["tab_token"] = tab_token
            response.data = payload
            set_auth_cookies(response, access_token, refresh_token)
        return response


@method_decorator(csrf_protect, name="dispatch")
class ResendVerificationView(APIView):

    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth_email"

    def post(self, request):
        serializer = ResendVerificationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        identifier = serializer.validated_data["identifier"].strip()

        user = User.objects.filter(
            Q(username__iexact=identifier) | Q(email__iexact=identifier),
            is_active=True,
            is_email_verified=False,
        ).first()

        if user is not None:
            try:
                send_verification_email(user)
            except (smtplib.SMTPException, OSError):
                logger.exception("Failed resending verification OTP email")
                return Response(
                    {"detail": "Unable to send verification OTP right now."},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )

        return Response(
            {
                "message": (
                    "If an unverified account matches those details, "
                    "a new 6-digit OTP valid for 5 minutes has been sent."
                ),
                "otp_expires_minutes": OTP_EXPIRY_MINUTES,
            },
            status=status.HTTP_200_OK,
        )


class LoginChallengeView(APIView):

    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth_email"

    def get(self, request):
        if is_bot_request(request):
            return Response(
                {
                    "detail": (
                        "Automated bot requests are blocked. Please open ShopSphere "
                        "in a browser."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )
        response = Response(create_login_challenge(), status=status.HTTP_200_OK)
        response["Cache-Control"] = "no-store, no-cache, must-revalidate"
        return response


@method_decorator(csrf_protect, name="dispatch")
class LoginView(APIView):

    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth_login"

    def post(self, request):
        if is_bot_request(request):
            return Response(
                {
                    "detail": (
                        "Automated bot login is blocked. Please sign in using "
                        "the ShopSphere web page."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        client_ip = get_client_ip(request)
        raw_identifier = str(request.data.get("identifier") or "").strip()

        if is_login_locked(client_ip, raw_identifier):
            logger.warning("Blocked locked login attempt from IP %s", client_ip)
            return Response(
                {
                    "detail": (
                        "Too many failed sign-in attempts. Please wait 15 minutes "
                        "before trying again."
                    )
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        challenge_ok, challenge_msg, challenge_status = verify_login_challenge(
            str(request.data.get("challenge_token") or ""),
            str(request.data.get("challenge_answer") or ""),
            str(request.data.get("bot_trap") or ""),
        )
        if not challenge_ok:
            record_login_failure(client_ip, raw_identifier)
            logger.warning(
                "Blocked login challenge failure from IP %s: %s",
                client_ip,
                challenge_msg,
            )
            return Response(
                {"detail": challenge_msg},
                status=challenge_status,
            )

        serializer = LoginSerializer(
            data=request.data, context={"request": request}
        )
        try:
            serializer.is_valid(raise_exception=True)
        except exceptions.ValidationError:
            record_login_failure(client_ip, raw_identifier)
            raise

        user = serializer.validated_data["user"]
        clear_login_failures(client_ip, raw_identifier)

        session_key = establish_user_session(request, user, rotate=True)
        tab_token = create_tab_session(user, session_key or "")
        access_token, refresh_token = build_tokens_for_user(
            user, session_key=session_key
        )
        response = Response(
            {
                "message": (
                    "Login successful."
                    if user.is_email_verified
                    else "Please verify your email ID."
                ),
                "requires_email_verification": not user.is_email_verified,
                "user": UserProfileSerializer(user).data,
                "tab_token": tab_token,
                "session_policy": _session_policy(),
            },
            status=status.HTTP_200_OK,
        )
        set_auth_cookies(response, access_token, refresh_token)
        return response


@method_decorator(csrf_protect, name="dispatch")
class ForgotPasswordView(APIView):

    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth_email"

    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"]

        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if user is not None:
            try:
                send_password_reset_email(user)
            except (smtplib.SMTPException, OSError):
                logger.exception("Failed sending password reset OTP email")
                return Response(
                    {"detail": "Unable to send password reset OTP right now."},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )

        return Response(
            {
                "message": (
                    "If an account with that email address exists, "
                    "a 6-digit OTP valid for 5 minutes has been sent."
                ),
                "otp_expires_minutes": OTP_EXPIRY_MINUTES,
            },
            status=status.HTTP_200_OK,
        )


@method_decorator(csrf_protect, name="dispatch")
class ResetPasswordView(APIView):

    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth_otp_verify"

    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        new_password = serializer.validated_data["new_password"]

        with transaction.atomic():
            user.set_password(new_password)
            user.is_email_verified = True
            user.save(update_fields=["password", "is_email_verified"])

            for token_obj in OutstandingToken.objects.filter(user=user):
                BlacklistedToken.objects.get_or_create(token=token_obj)
            revoke_session_tabs(user=user)

        response = Response(
            {"message": "Password reset successful! You can now sign in."},
            status=status.HTTP_200_OK,
        )
        invalidate_user_session(request, response)
        return response


@method_decorator(csrf_protect, name="dispatch")
class RefreshCookieView(APIView):

    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()

    def post(self, request):
        raw_refresh = request.COOKIES.get(settings.REFRESH_COOKIE_NAME)
        if not raw_refresh:
            response = Response(
                {"detail": "Session expired. Please sign in again."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            invalidate_user_session(request, response)
            return response

        try:
            old_refresh = RefreshToken(raw_refresh)
            user = User.objects.filter(
                pk=old_refresh.get("user_id"), is_active=True
            ).first()
            if user is None:
                raise TokenError("Account no longer active.")
            sid = old_refresh.get("sid")
            if not is_valid_server_session(request, user, sid):
                raise TokenError("Session expired or has been logged out.")
            if validate_tab_session(request, user, sid, touch=True) is None:
                raise TokenError("Tab authentication missing or expired.")
            if settings.SIMPLE_JWT.get(
                "ROTATE_REFRESH_TOKENS", False
            ) and settings.SIMPLE_JWT.get("BLACKLIST_AFTER_ROTATION", False):
                old_refresh.blacklist()
        except TokenError:
            response = Response(
                {"detail": "Invalid or expired refresh session."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            invalidate_user_session(request, response)
            return response

        raw_req = getattr(request, "_request", request)
        if hasattr(raw_req, "session"):
            raw_req.session.set_expiry(
                0
                if getattr(settings, "SESSION_EXPIRE_AT_BROWSER_CLOSE", True)
                else settings.SESSION_COOKIE_AGE
            )
            raw_req.session.save()
            session_key = raw_req.session.session_key
        else:
            session_key = sid

        access_token, new_refresh_token = build_tokens_for_user(
            user, session_key=session_key
        )
        response = Response(
            {
                "message": "Session refreshed.",
                "session_policy": _session_policy(),
            },
            status=status.HTTP_200_OK,
        )
        set_auth_cookies(response, access_token, new_refresh_token)
        return response


def _revoke_current_auth(
    request, message: str, *, reason: str | None = None
) -> Response:
    raw_refresh = request.COOKIES.get(settings.REFRESH_COOKIE_NAME)
    if raw_refresh:
        try:
            token = RefreshToken(raw_refresh)
            token.blacklist()
        except TokenError:
            pass

    payload: dict[str, object] = {"message": message, "revoked": True}
    if reason:
        payload["reason"] = reason
    response = Response(payload, status=status.HTTP_200_OK)
    invalidate_user_session(request, response)
    return response


@method_decorator(csrf_protect, name="dispatch")
class LogoutView(APIView):

    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()

    def post(self, request):
        return _revoke_current_auth(request, "Logged out successfully.")


@method_decorator(csrf_protect, name="dispatch")
class RevokeBackView(APIView):

    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()

    def post(self, request):
        return _revoke_current_auth(
            request,
            "Authentication revoked due to backward browser navigation.",
            reason="browser_back",
        )


class MeView(APIView):

    permission_classes = (permissions.IsAuthenticated,)

    def get(self, request):
        return Response(
            {
                "user": UserProfileSerializer(request.user).data,
                "session_policy": _session_policy(),
            },
            status=status.HTTP_200_OK,
        )

    def patch(self, request):
        if not request.user.is_email_verified:
            return Response(
                {
                    "detail": "Please verify your email ID.",
                    "requires_email_verification": True,
                },
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = UserProfileSerializer(
            request.user, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(
            {"user": serializer.data},
            status=status.HTTP_200_OK,
        )


class SessionStatusView(APIView):

    permission_classes = (permissions.AllowAny,)
    authentication_classes = (OptionalCookieJWTAuthentication,)

    def get(self, request):
        if request.query_params.get("scope") == "nav":
            raw_access = request.COOKIES.get(settings.ACCESS_COOKIE_NAME)
            session_active = False
            if raw_access:
                jwt_auth = CookieJWTAuthentication()
                try:
                    validated = jwt_auth.get_validated_token(raw_access)
                    nav_user = jwt_auth.get_user(validated)
                    sid = validated.get("sid")
                    if is_valid_server_session(request, nav_user, sid):
                        session_active = has_active_tab_for_session(nav_user, sid)
                except (exceptions.AuthenticationFailed, TokenError):
                    session_active = False
            return Response(
                {"session_active": session_active},
                status=status.HTTP_200_OK,
            )

        user = request.user
        if user and user.is_authenticated:
            return Response(
                {
                    "authenticated": True,
                    "user": UserProfileSerializer(user).data,
                    "session_policy": _session_policy(),
                    "can_refresh": False,
                },
                status=status.HTTP_200_OK,
            )
        return Response(
            {
                "authenticated": False,
                "user": None,
                "can_refresh": _has_valid_refresh_session(request),
            },
            status=status.HTTP_200_OK,
        )


class TabHeartbeatView(APIView):

    permission_classes = (permissions.IsAuthenticated,)

    def post(self, request):
        raw_req = getattr(request, "_request", request)
        tab_session = getattr(raw_req, "_active_tab_session", None)
        if tab_session is None:
            return Response(
                {"detail": "Tab authentication is missing, invalid, or expired."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        touch_tab_session(tab_session, force=True)
        if hasattr(raw_req, "session"):
            raw_req.session.save()
        return Response(
            {
                "status": "active",
                "session_policy": _session_policy(),
            },
            status=status.HTTP_200_OK,
        )


@method_decorator(csrf_protect, name="dispatch")
class TabClosingView(APIView):

    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()

    def post(self, request):
        immediate = bool(isinstance(request.data, dict) and request.data.get("immediate"))
        acknowledged = mark_tab_closing(request, immediate=immediate)
        return Response(
            {"acknowledged": acknowledged},
            status=status.HTTP_200_OK,
        )


class UsernameAvailabilityView(APIView):

    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()

    def get(self, request):
        raw_username = (request.query_params.get("username") or "").strip()
        if not USERNAME_PATTERN.fullmatch(raw_username):
            return Response(
                {
                    "available": False,
                    "valid": False,
                    "message": "Username must be 3-30 characters using letters, numbers, '.', '_' or '-'.",
                },
                status=status.HTTP_200_OK,
            )

        exists = User.objects.filter(username__iexact=raw_username).exists()
        return Response(
            {
                "available": not exists,
                "valid": True,
                "message": (
                    "This username is already taken."
                    if exists
                    else "Username is available."
                ),
            },
            status=status.HTTP_200_OK,
        )
