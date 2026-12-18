from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.db import models
from django.db.models.functions import Lower


class User(AbstractUser):

    class Role(models.TextChoices):
        CUSTOMER = "customer", "Customer"
        SELLER = "seller", "Seller"

    class Gender(models.TextChoices):
        UNSPECIFIED = "unspecified", "Prefer not to say"
        MALE = "male", "Male"
        FEMALE = "female", "Female"

    email = models.EmailField(unique=True)
    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.CUSTOMER,
        db_index=True,
    )
    gender = models.CharField(
        max_length=20,
        choices=Gender.choices,
        default=Gender.UNSPECIFIED,
        db_index=True,
    )
    is_email_verified = models.BooleanField(default=False, db_index=True)
    store_name = models.CharField(max_length=120, blank=True, default="")
    phone = models.CharField(max_length=20, blank=True, default="")
    address = models.TextField(max_length=500, blank=True, default="")

    class Meta:
        ordering = ["-date_joined"]
        constraints = [
            models.UniqueConstraint(
                Lower("username"),
                name="accounts_user_username_ci_uniq",
            ),
        ]

    @property
    def is_customer(self) -> bool:
        return self.role == self.Role.CUSTOMER

    @property
    def is_seller(self) -> bool:
        return self.role == self.Role.SELLER

    def save(self, *args, **kwargs):
        if self.email:
            self.email = self.email.strip().lower()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.username} ({self.role})"


class EmailOTP(models.Model):

    class Purpose(models.TextChoices):
        EMAIL_VERIFY = "email_verify", "Email Verification"
        PASSWORD_RESET = "password_reset", "Password Reset"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="otps",
    )
    purpose = models.CharField(
        max_length=32,
        choices=Purpose.choices,
        db_index=True,
    )
    code_hash = models.CharField(max_length=255)
    expires_at = models.DateTimeField(db_index=True)
    is_used = models.BooleanField(default=False, db_index=True)
    failed_attempts = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["user", "purpose", "is_used"]),
            models.Index(fields=["user", "purpose", "expires_at"]),
        ]

    def __str__(self) -> str:
        return f"OTP({self.user_id}, {self.purpose}, used={self.is_used})"


class TabSession(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="tab_sessions",
    )
    session_key = models.CharField(max_length=64, db_index=True)
    token_hash = models.CharField(max_length=64, unique=True, db_index=True)
    last_seen_at = models.DateTimeField(db_index=True)
    expires_at = models.DateTimeField(db_index=True)
    closing_at = models.DateTimeField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["session_key", "revoked_at", "expires_at"]),
            models.Index(fields=["user", "revoked_at", "expires_at"]),
        ]

    def __str__(self) -> str:
        return f"TabSession({self.user_id}, active={self.revoked_at is None})"
