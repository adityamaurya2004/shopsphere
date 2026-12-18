from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.utils.html import escape

from .models import EmailOTP
from .otp import OTP_EXPIRY_MINUTES, create_fresh_otp


def _send_otp_email(user, subject: str, heading: str, intro: str, otp_code: str) -> None:
    safe_username = escape(user.username)
    safe_otp = escape(otp_code)

    text_body = (
        f"Hello {user.username},\n\n"
        f"{intro}\n\n"
        f"Your ShopSphere OTP: {otp_code}\n\n"
        f"This OTP is valid for {OTP_EXPIRY_MINUTES} minutes only. "
        f"If you request a new OTP, this code stops working immediately.\n"
        f"If you did not make this request, please ignore this email.\n"
    )
    html_body = (
        f"<div style=\"font-family:Segoe UI,Arial,sans-serif;max-width:480px;margin:0 auto;padding:20px;color:#0f172a;\">"
        f"<h2 style=\"margin:0 0 12px;font-size:20px;\">{escape(heading)}</h2>"
        f"<p>Hello <strong>{safe_username}</strong>,</p>"
        f"<p>{escape(intro)}</p>"
        f"<div style=\"margin:20px 0;padding:16px;background:#eef2ff;border:1px solid #c7d2fe;border-radius:12px;text-align:center;\">"
        f"<span style=\"font-size:28px;font-weight:800;letter-spacing:8px;color:#3730a3;\">{safe_otp}</span>"
        f"</div>"
        f"<p style=\"font-size:13px;color:#475569;\">This OTP expires in <strong>{OTP_EXPIRY_MINUTES} minutes</strong>. "
        f"Resending generates a new OTP and invalidates any previous code.</p>"
        f"<p style=\"font-size:12px;color:#64748b;\">If you did not request this, you can safely ignore this email.</p>"
        f"</div>"
    )

    msg = EmailMultiAlternatives(
        subject=subject,
        body=text_body,
        from_email=settings.DEFAULT_FROM_EMAIL,
        to=[user.email],
    )
    msg.attach_alternative(html_body, "text/html")
    msg.send(fail_silently=False)


def send_verification_email(user) -> str:
    otp_code = create_fresh_otp(user, EmailOTP.Purpose.EMAIL_VERIFY)
    role_label = "Seller" if user.role == "seller" else "Customer"
    _send_otp_email(
        user=user,
        subject="Your ShopSphere email verification OTP",
        heading="Verify your ShopSphere email",
        intro=f"Welcome to ShopSphere ({role_label} account). Enter the 6-digit OTP below to verify your email address:",
        otp_code=otp_code,
    )
    return otp_code


def send_password_reset_email(user) -> str:
    otp_code = create_fresh_otp(user, EmailOTP.Purpose.PASSWORD_RESET)
    _send_otp_email(
        user=user,
        subject="Your ShopSphere password reset OTP",
        heading="Reset your ShopSphere password",
        intro="Use the 6-digit OTP below to reset your ShopSphere account password:",
        otp_code=otp_code,
    )
    return otp_code
