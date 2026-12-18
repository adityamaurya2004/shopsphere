from django.apps import AppConfig


class AccountsConfig(AppConfig):
    name = "accounts"

    def ready(self):
        from .otp import start_otp_cleanup_scheduler

        start_otp_cleanup_scheduler()
