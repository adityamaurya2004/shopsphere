from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import EmailOTP, TabSession, User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = (
        "username",
        "email",
        "role",
        "gender",
        "is_email_verified",
        "store_name",
        "is_active",
        "date_joined",
    )
    list_filter = ("role", "gender", "is_email_verified", "is_active", "is_staff")
    fieldsets = BaseUserAdmin.fieldsets + (
        (
            "Shop Sphere Role & Profile",
            {
                "fields": (
                    "role",
                    "gender",
                    "is_email_verified",
                    "store_name",
                    "phone",
                    "address",
                )
            },
        ),
    )
    add_fieldsets = BaseUserAdmin.add_fieldsets + (
        (
            "Shop Sphere Role & Profile",
            {"fields": ("email", "role", "is_email_verified", "store_name")},
        ),
    )


@admin.register(EmailOTP)
class EmailOTPAdmin(admin.ModelAdmin):
    list_display = ("user", "purpose", "expires_at", "is_used", "failed_attempts", "created_at")
    list_filter = ("purpose", "is_used")
    search_fields = ("user__email", "user__username")


@admin.register(TabSession)
class TabSessionAdmin(admin.ModelAdmin):
    list_display = (
        "user",
        "session_key",
        "last_seen_at",
        "expires_at",
        "closing_at",
        "revoked_at",
        "created_at",
    )
    list_filter = ("revoked_at",)
    search_fields = ("user__email", "user__username", "session_key")
    readonly_fields = ("token_hash", "created_at", "last_seen_at")
