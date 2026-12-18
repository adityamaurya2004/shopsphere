import re
from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from rest_framework import serializers

from .bot_guard import assert_safe_text
from .models import EmailOTP
from .otp import verify_user_otp

User = get_user_model()

USERNAME_PATTERN = re.compile(r"^[a-zA-Z0-9_.-]{3,30}$")


class UserProfileSerializer(serializers.ModelSerializer):

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "role",
            "gender",
            "is_email_verified",
            "store_name",
            "phone",
            "address",
            "date_joined",
        )
        read_only_fields = (
            "id",
            "username",
            "email",
            "role",
            "is_email_verified",
            "date_joined",
        )

    def validate_phone(self, value: str) -> str:
        cleaned = value.strip()
        if cleaned and not re.fullmatch(r"[0-9+\-\s()]{7,20}", cleaned):
            raise serializers.ValidationError("Enter a valid phone number.")
        return cleaned

    def validate_first_name(self, value: str) -> str:
        return assert_safe_text(value.strip(), "first name")

    def validate_last_name(self, value: str) -> str:
        return assert_safe_text(value.strip(), "last name")

    def validate_store_name(self, value: str) -> str:
        return assert_safe_text(value.strip(), "store name")

    def validate_address(self, value: str) -> str:
        return assert_safe_text(value.strip(), "address")


class RegisterSerializer(serializers.Serializer):

    username = serializers.CharField(min_length=3, max_length=30)
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(write_only=True, min_length=8, max_length=128)
    confirm_password = serializers.CharField(
        write_only=True, min_length=8, max_length=128
    )
    role = serializers.ChoiceField(choices=User.Role.choices)
    gender = serializers.ChoiceField(
        choices=User.Gender.choices,
        required=False,
        default=User.Gender.UNSPECIFIED,
    )
    store_name = serializers.CharField(
        required=False, allow_blank=True, max_length=120, default=""
    )
    first_name = serializers.CharField(
        required=False, allow_blank=True, max_length=80, default=""
    )
    last_name = serializers.CharField(
        required=False, allow_blank=True, max_length=80, default=""
    )

    def validate_username(self, value: str) -> str:
        cleaned = value.strip()
        if not USERNAME_PATTERN.fullmatch(cleaned):
            raise serializers.ValidationError(
                "Username must be 3-30 characters using letters, numbers, '.', '_' or '-'."
            )
        if User.objects.filter(username__iexact=cleaned).exists():
            raise serializers.ValidationError("This username is already taken.")
        return cleaned

    def validate_store_name(self, value: str) -> str:
        return assert_safe_text(value.strip(), "store name")

    def validate_first_name(self, value: str) -> str:
        return assert_safe_text(value.strip(), "first name")

    def validate_last_name(self, value: str) -> str:
        return assert_safe_text(value.strip(), "last name")

    def validate_email(self, value: str) -> str:
        cleaned = assert_safe_text(value.strip().lower(), "email")
        if User.objects.filter(email__iexact=cleaned).exists():
            raise serializers.ValidationError("Email ID already registered.")
        return cleaned

    def validate(self, attrs: dict) -> dict:
        if attrs["password"] != attrs["confirm_password"]:
            raise serializers.ValidationError(
                {"confirm_password": "Passwords do not match."}
            )

        if attrs["role"] == User.Role.SELLER:
            store_name = attrs.get("store_name", "").strip()
            if not store_name:
                raise serializers.ValidationError(
                    {
                        "store_name": "Store name is required when registering as a seller."
                    }
                )
            attrs["store_name"] = store_name
        else:
            attrs["store_name"] = ""

        candidate = User(
            username=attrs["username"],
            email=attrs["email"],
            first_name=attrs.get("first_name", "").strip(),
            last_name=attrs.get("last_name", "").strip(),
            role=attrs["role"],
        )
        try:
            validate_password(attrs["password"], user=candidate)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": list(exc.messages)})

        return attrs

    def create(self, validated_data: dict) -> User:
        validated_data.pop("confirm_password", None)
        password = validated_data.pop("password")
        return User.objects.create_user(
            username=validated_data["username"],
            email=validated_data["email"],
            password=password,
            role=validated_data["role"],
            gender=validated_data.get("gender", User.Gender.UNSPECIFIED),
            is_email_verified=False,
            store_name=validated_data.get("store_name", ""),
            first_name=validated_data.get("first_name", "").strip(),
            last_name=validated_data.get("last_name", "").strip(),
        )


class LoginSerializer(serializers.Serializer):

    identifier = serializers.CharField(max_length=254)
    password = serializers.CharField(write_only=True, max_length=128)
    challenge_token = serializers.CharField(required=False, allow_blank=True, default="")
    challenge_answer = serializers.CharField(required=False, allow_blank=True, default="", max_length=20)
    bot_trap = serializers.CharField(required=False, allow_blank=True, default="", max_length=200)

    def validate_identifier(self, value: str) -> str:
        return assert_safe_text(value.strip(), "username or email")

    def validate(self, attrs: dict) -> dict:
        identifier = attrs["identifier"]
        password = attrs["password"]

        user_obj = (
            User.objects.filter(
                Q(username__iexact=identifier) | Q(email__iexact=identifier)
            )
            .only("id", "username", "is_active")
            .first()
        )

        authenticated_user = None
        if user_obj is not None:
            authenticated_user = authenticate(
                request=self.context.get("request"),
                username=user_obj.username,
                password=password,
            )

        if authenticated_user is None or not authenticated_user.is_active:
            raise serializers.ValidationError(
                {"detail": "Invalid username/email or password."}
            )

        attrs["user"] = authenticated_user
        return attrs


class VerifyEmailSerializer(serializers.Serializer):

    identifier = serializers.CharField(max_length=254)
    otp = serializers.RegexField(
        r"^\d{6}$",
        error_messages={"invalid": "OTP must be a 6-digit code."},
    )

    def validate_identifier(self, value: str) -> str:
        return assert_safe_text(value.strip(), "username or email")

    def validate(self, attrs: dict) -> dict:
        identifier = attrs["identifier"]
        user = User.objects.filter(
            Q(username__iexact=identifier) | Q(email__iexact=identifier),
            is_active=True,
        ).first()
        if user is None:
            raise serializers.ValidationError(
                "Invalid or expired OTP. Please request a new OTP."
            )

        ok, msg = verify_user_otp(user, EmailOTP.Purpose.EMAIL_VERIFY, attrs["otp"])
        if not ok:
            raise serializers.ValidationError(msg)

        attrs["user"] = user
        return attrs


class ResendVerificationSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=254)

    def validate_identifier(self, value: str) -> str:
        return assert_safe_text(value.strip(), "username or email")


class ForgotPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)

    def validate_email(self, value: str) -> str:
        return assert_safe_text(value.strip().lower(), "email")


class ResetPasswordSerializer(serializers.Serializer):

    email = serializers.EmailField(max_length=254)
    otp = serializers.RegexField(
        r"^\d{6}$",
        error_messages={"invalid": "OTP must be a 6-digit code."},
    )
    new_password = serializers.CharField(write_only=True, min_length=8, max_length=128)
    confirm_password = serializers.CharField(
        write_only=True, min_length=8, max_length=128
    )

    def validate_email(self, value: str) -> str:
        return value.strip().lower()

    def validate(self, attrs: dict) -> dict:
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError(
                {"confirm_password": "Passwords do not match."}
            )

        user = User.objects.filter(email__iexact=attrs["email"], is_active=True).first()
        if user is None:
            raise serializers.ValidationError(
                "Invalid or expired OTP. Please request a new OTP."
            )

        try:
            validate_password(attrs["new_password"], user=user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"new_password": list(exc.messages)})

        ok, msg = verify_user_otp(user, EmailOTP.Purpose.PASSWORD_RESET, attrs["otp"])
        if not ok:
            raise serializers.ValidationError(msg)

        attrs["user"] = user
        return attrs
