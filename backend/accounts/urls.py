from django.urls import path

from .views import (
    CsrfTokenView,
    ForgotPasswordView,
    LoginChallengeView,
    LoginView,
    LogoutView,
    MeView,
    RefreshCookieView,
    RegisterView,
    ResendVerificationView,
    ResetPasswordView,
    RevokeBackView,
    SessionStatusView,
    TabClosingView,
    TabHeartbeatView,
    UsernameAvailabilityView,
    VerifyEmailView,
)

urlpatterns = [
    path("csrf/", CsrfTokenView.as_view(), name="auth-csrf"),
    path("register/", RegisterView.as_view(), name="auth-register"),
    path("verify-email/", VerifyEmailView.as_view(), name="auth-verify-email"),
    path(
        "resend-verification/",
        ResendVerificationView.as_view(),
        name="auth-resend-verification",
    ),
    path("login-challenge/", LoginChallengeView.as_view(), name="auth-login-challenge"),
    path("login/", LoginView.as_view(), name="auth-login"),
    path("forgot-password/", ForgotPasswordView.as_view(), name="auth-forgot-password"),
    path("reset-password/", ResetPasswordView.as_view(), name="auth-reset-password"),
    path("refresh/", RefreshCookieView.as_view(), name="auth-refresh"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    path("revoke-back/", RevokeBackView.as_view(), name="auth-revoke-back"),
    path("me/", MeView.as_view(), name="auth-me"),
    path("session/", SessionStatusView.as_view(), name="auth-session"),
    path("tab/heartbeat/", TabHeartbeatView.as_view(), name="auth-tab-heartbeat"),
    path("tab/closing/", TabClosingView.as_view(), name="auth-tab-closing"),
    path(
        "check-username/",
        UsernameAvailabilityView.as_view(),
        name="auth-check-username",
    ),
]
