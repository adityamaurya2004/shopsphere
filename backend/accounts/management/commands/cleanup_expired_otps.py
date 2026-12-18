from django.core.management.base import BaseCommand
from django.db.models import Q
from django.utils import timezone

from accounts.models import EmailOTP
from accounts.otp import purge_expired_otps


class Command(BaseCommand):
    help = "Delete all expired OTP records where expires_at <= now."

    def add_arguments(self, parser):
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Show how many expired OTP records would be deleted without deleting them.",
        )

    def handle(self, *args, **options):
        now = timezone.now()
        if options["dry_run"]:
            expired_count = EmailOTP.objects.filter(
                Q(expires_at__lte=now) | Q(is_used=True)
            ).count()
            self.stdout.write(
                self.style.NOTICE(
                    f"[Dry Run] {expired_count} expired OTP record(s) found."
                )
            )
            return

        deleted_count = purge_expired_otps(now=now)
        self.stdout.write(
            self.style.SUCCESS(
                f"Deleted {deleted_count} expired OTP record(s)."
            )
        )
