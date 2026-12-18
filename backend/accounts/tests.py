from datetime import timedelta
from io import StringIO
import re

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.sessions.models import Session
from django.core import mail
from django.core.cache import cache
from django.core.management import call_command
from django.db import IntegrityError
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from .authentication import hash_tab_token
from .models import EmailOTP, TabSession
from .otp import OTP_EXPIRY_MINUTES, create_fresh_otp, purge_expired_otps

User = get_user_model()
BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) ShopSphereTest/1.0"


def _extract_otp(email_body: str) -> str:
    match = re.search(r"Your ShopSphere OTP:\s*(\d{6})", email_body)
    assert match is not None, f"Could not find 6-digit OTP in email body: {email_body}"
    assert "http://" not in email_body and "https://" not in email_body, (
        "Verification/reset emails must send a 6-digit OTP only, never a link"
    )
    return match.group(1)


class AuthenticationSecurityTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.csrf_client = APIClient(enforce_csrf_checks=True)

    def _get_csrf_token(self, client: APIClient) -> str:
        res = client.get("/api/auth/csrf/", HTTP_USER_AGENT=BROWSER_UA)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        return res.json()["csrfToken"]

    def _solve_challenge(self, client: APIClient) -> dict:
        res = client.get("/api/auth/login-challenge/", HTTP_USER_AGENT=BROWSER_UA)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        c = res.json()
        ans = (
            c["left"] + c["right"]
            if c["operator"] == "+"
            else c["left"] - c["right"]
        )
        return {
            "challenge_token": c["challenge_token"],
            "challenge_answer": str(ans),
            "bot_trap": "",
        }

    def test_register_customer_hashes_password_and_sends_verification_otp(self):
        mail.outbox.clear()
        csrf_token = self._get_csrf_token(self.csrf_client)
        payload = {
            "username": "alice_buyer",
            "email": "Alice@Example.com",
            "password": "StrongPassword!99",
            "confirm_password": "StrongPassword!99",
            "role": "customer",
            "is_superuser": True,
            "is_staff": True,
        }
        res = self.csrf_client.post(
            "/api/auth/register/",
            payload,
            format="json",
            HTTP_X_CSRFTOKEN=csrf_token,
            HTTP_USER_AGENT=BROWSER_UA,
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(res.json()["requires_email_verification"])
        self.assertEqual(res.json()["otp_expires_minutes"], 5)
        self.assertNotIn("access_token", res.cookies)

        user = User.objects.get(username="alice_buyer")
        self.assertEqual(user.email, "alice@example.com")
        self.assertEqual(user.role, User.Role.CUSTOMER)
        self.assertFalse(user.is_email_verified)
        self.assertFalse(user.is_superuser)
        self.assertFalse(user.is_staff)
        self.assertNotEqual(user.password, "StrongPassword!99")
        self.assertTrue(user.password.startswith("pbkdf2_sha256$"))
        self.assertTrue(user.check_password("StrongPassword!99"))

        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["alice@example.com"])
        self.assertIn("5 minutes", mail.outbox[0].body)
        otp = _extract_otp(mail.outbox[0].body)

        with override_settings(LOGIN_CHALLENGE_MIN_SECONDS=0):
            unverified_login = self.csrf_client.post(
                "/api/auth/login/",
                {
                    "identifier": "alice_buyer",
                    "password": "StrongPassword!99",
                    **self._solve_challenge(self.csrf_client),
                },
                format="json",
                HTTP_X_CSRFTOKEN=csrf_token,
                HTTP_USER_AGENT=BROWSER_UA,
            )
        self.assertEqual(unverified_login.status_code, status.HTTP_200_OK)
        self.assertIn("tab_token", unverified_login.json())
        self.assertNotIn("tab_token", unverified_login.cookies)
        self.csrf_client.defaults["HTTP_X_TAB_TOKEN"] = unverified_login.json()["tab_token"]
        self.assertTrue(unverified_login.json()["requires_email_verification"])
        self.assertFalse(unverified_login.json()["user"]["is_email_verified"])

        active_csrf = (
            self.csrf_client.cookies["csrftoken"].value
            if "csrftoken" in self.csrf_client.cookies
            else csrf_token
        )
        self.assertEqual(
            self.csrf_client.get("/api/customer/dashboard/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.csrf_client.get("/api/products/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.csrf_client.patch(
                "/api/auth/me/",
                {"gender": "male"},
                format="json",
                HTTP_X_CSRFTOKEN=active_csrf,
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        verify_res = self.csrf_client.post(
            "/api/auth/verify-email/",
            {"identifier": "alice@example.com", "otp": otp},
            format="json",
            HTTP_X_CSRFTOKEN=active_csrf,
        )
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)
        self.csrf_client.defaults["HTTP_X_TAB_TOKEN"] = verify_res.json()["tab_token"]
        user.refresh_from_db()
        self.assertTrue(user.is_email_verified)
        self.assertEqual(
            self.csrf_client.get("/api/customer/dashboard/").status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.csrf_client.get("/api/products/").status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.csrf_client.get("/api/auth/me/").status_code,
            status.HTTP_200_OK,
        )

        post_verify_csrf = (
            self.csrf_client.cookies["csrftoken"].value
            if "csrftoken" in self.csrf_client.cookies
            else active_csrf
        )
        replay_res = self.csrf_client.post(
            "/api/auth/verify-email/",
            {"identifier": "alice@example.com", "otp": otp},
            format="json",
            HTTP_X_CSRFTOKEN=post_verify_csrf,
        )
        self.assertEqual(replay_res.status_code, status.HTTP_400_BAD_REQUEST)

        cache.clear()
        with override_settings(LOGIN_CHALLENGE_MIN_SECONDS=0):
            ok_login = self.csrf_client.post(
                "/api/auth/login/",
                {
                    "identifier": "alice_buyer",
                    "password": "StrongPassword!99",
                    **self._solve_challenge(self.csrf_client),
                },
                format="json",
                HTTP_X_CSRFTOKEN=post_verify_csrf,
                HTTP_USER_AGENT=BROWSER_UA,
            )
        self.assertEqual(ok_login.status_code, status.HTTP_200_OK)
        self.assertIn("access_token", ok_login.cookies)
        self.assertTrue(ok_login.cookies["access_token"]["httponly"])
        self.assertIn("refresh_token", ok_login.cookies)
        self.assertTrue(ok_login.cookies["refresh_token"]["httponly"])

    def test_register_seller_sends_otp_and_blocks_invalid_role(self):
        mail.outbox.clear()
        res_bad_role = self.client.post(
            "/api/auth/register/",
            {
                "username": "bad_actor",
                "email": "bad@example.com",
                "password": "StrongPassword!99",
                "confirm_password": "StrongPassword!99",
                "role": "admin",
            },
            format="json",
            HTTP_USER_AGENT=BROWSER_UA,
        )
        self.assertEqual(res_bad_role.status_code, status.HTTP_400_BAD_REQUEST)

        res_missing_store = self.client.post(
            "/api/auth/register/",
            {
                "username": "seller_no_store",
                "email": "seller1@example.com",
                "password": "StrongPassword!99",
                "confirm_password": "StrongPassword!99",
                "role": "seller",
            },
            format="json",
            HTTP_USER_AGENT=BROWSER_UA,
        )
        self.assertEqual(res_missing_store.status_code, status.HTTP_400_BAD_REQUEST)

        res_ok = self.client.post(
            "/api/auth/register/",
            {
                "username": "seller_one",
                "email": "seller1@example.com",
                "password": "StrongPassword!99",
                "confirm_password": "StrongPassword!99",
                "role": "seller",
                "store_name": "Craft Hub",
            },
            format="json",
            HTTP_USER_AGENT=BROWSER_UA,
        )
        self.assertEqual(res_ok.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_ok.json()["user"]["role"], "seller")
        self.assertEqual(res_ok.json()["user"]["store_name"], "Craft Hub")
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["seller1@example.com"])
        _extract_otp(mail.outbox[0].body)

    def test_resend_otp_generates_different_code_and_invalidates_previous(self):
        mail.outbox.clear()
        reg_res = self.client.post(
            "/api/auth/register/",
            {
                "username": "pending_user",
                "email": "pending@example.com",
                "password": "StrongPassword!99",
                "confirm_password": "StrongPassword!99",
                "role": "customer",
            },
            format="json",
            HTTP_USER_AGENT=BROWSER_UA,
        )
        self.assertEqual(reg_res.status_code, status.HTTP_201_CREATED)
        otp1 = _extract_otp(mail.outbox[0].body)

        res_unknown = self.client.post(
            "/api/auth/resend-verification/",
            {"identifier": "missing@example.com"},
            format="json",
        )
        self.assertEqual(res_unknown.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)

        res_valid = self.client.post(
            "/api/auth/resend-verification/",
            {"identifier": "pending@example.com"},
            format="json",
        )
        self.assertEqual(res_valid.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 2)
        otp2 = _extract_otp(mail.outbox[1].body)
        self.assertNotEqual(otp1, otp2)

        old_try = self.client.post(
            "/api/auth/verify-email/",
            {"identifier": "pending@example.com", "otp": otp1},
            format="json",
        )
        self.assertEqual(old_try.status_code, status.HTTP_400_BAD_REQUEST)

        new_try = self.client.post(
            "/api/auth/verify-email/",
            {"identifier": "pending@example.com", "otp": otp2},
            format="json",
        )
        self.assertEqual(new_try.status_code, status.HTTP_200_OK)

    def test_otp_expires_after_five_minutes_and_locks_after_failed_attempts(self):
        mail.outbox.clear()
        self.client.post(
            "/api/auth/register/",
            {
                "username": "expiry_user",
                "email": "expiry@example.com",
                "password": "StrongPassword!99",
                "confirm_password": "StrongPassword!99",
                "role": "customer",
            },
            format="json",
            HTTP_USER_AGENT=BROWSER_UA,
        )
        otp = _extract_otp(mail.outbox[0].body)
        otp_obj = EmailOTP.objects.get(user__username="expiry_user")
        otp_obj.expires_at = timezone.now() - timedelta(minutes=5, seconds=1)
        otp_obj.save(update_fields=["expires_at"])

        expired_res = self.client.post(
            "/api/auth/verify-email/",
            {"identifier": "expiry@example.com", "otp": otp},
            format="json",
        )
        self.assertEqual(expired_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("expired", str(expired_res.json()).lower())

        self.client.post(
            "/api/auth/resend-verification/",
            {"identifier": "expiry@example.com"},
            format="json",
        )
        fresh_otp = _extract_otp(mail.outbox[1].body)
        wrong_otp = "111111" if fresh_otp != "111111" else "222222"
        for _ in range(5):
            fail_res = self.client.post(
                "/api/auth/verify-email/",
                {"identifier": "expiry@example.com", "otp": wrong_otp},
                format="json",
            )
            self.assertEqual(fail_res.status_code, status.HTTP_400_BAD_REQUEST)

        locked_res = self.client.post(
            "/api/auth/verify-email/",
            {"identifier": "expiry@example.com", "otp": fresh_otp},
            format="json",
        )
        self.assertEqual(locked_res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_forgot_and_reset_password_with_otp_and_resend(self):
        mail.outbox.clear()
        user = User.objects.create_user(
            username="reset_seller",
            email="resetseller@example.com",
            password="OldPassword!2026",
            role=User.Role.SELLER,
            is_email_verified=True,
            store_name="Reset Store",
        )

        res_unknown = self.client.post(
            "/api/auth/forgot-password/",
            {"email": "nobody@example.com"},
            format="json",
        )
        self.assertEqual(res_unknown.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 0)

        res_ok1 = self.client.post(
            "/api/auth/forgot-password/",
            {"email": "ResetSeller@Example.com"},
            format="json",
        )
        self.assertEqual(res_ok1.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)
        otp1 = _extract_otp(mail.outbox[0].body)

        res_ok2 = self.client.post(
            "/api/auth/forgot-password/",
            {"email": "resetseller@example.com"},
            format="json",
        )
        self.assertEqual(res_ok2.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 2)
        otp2 = _extract_otp(mail.outbox[1].body)
        self.assertNotEqual(otp1, otp2)

        old_reset = self.client.post(
            "/api/auth/reset-password/",
            {
                "email": "resetseller@example.com",
                "otp": otp1,
                "new_password": "NewStrongPassword!2026",
                "confirm_password": "NewStrongPassword!2026",
            },
            format="json",
        )
        self.assertEqual(old_reset.status_code, status.HTTP_400_BAD_REQUEST)

        reset_res = self.client.post(
            "/api/auth/reset-password/",
            {
                "email": "resetseller@example.com",
                "otp": otp2,
                "new_password": "NewStrongPassword!2026",
                "confirm_password": "NewStrongPassword!2026",
            },
            format="json",
        )
        self.assertEqual(reset_res.status_code, status.HTTP_200_OK)
        user.refresh_from_db()
        self.assertTrue(user.password.startswith("pbkdf2_sha256$"))
        self.assertTrue(user.check_password("NewStrongPassword!2026"))
        self.assertFalse(user.check_password("OldPassword!2026"))

        replay = self.client.post(
            "/api/auth/reset-password/",
            {
                "email": "resetseller@example.com",
                "otp": otp2,
                "new_password": "AnotherPassword!2026",
                "confirm_password": "AnotherPassword!2026",
            },
            format="json",
        )
        self.assertEqual(replay.status_code, status.HTTP_400_BAD_REQUEST)

    def test_single_login_and_sqli_resistance(self):
        User.objects.create_user(
            username="shop_seller",
            email="shop@example.com",
            password="SellerSecret!2026",
            role=User.Role.SELLER,
            is_email_verified=True,
            store_name="Shop Corner",
        )

        with override_settings(LOGIN_CHALLENGE_MIN_SECONDS=0):
            sqli_res = self.client.post(
                "/api/auth/login/",
                {
                    "identifier": "' OR 1=1 --",
                    "password": "anything",
                    **self._solve_challenge(self.client),
                },
                format="json",
                HTTP_USER_AGENT=BROWSER_UA,
            )
            self.assertEqual(sqli_res.status_code, status.HTTP_400_BAD_REQUEST)

            sqli_union = self.client.post(
                "/api/auth/login/",
                {
                    "identifier": "admin UNION SELECT 1,2,3--",
                    "password": "anything",
                    **self._solve_challenge(self.client),
                },
                format="json",
                HTTP_USER_AGENT=BROWSER_UA,
            )
            self.assertEqual(sqli_union.status_code, status.HTTP_400_BAD_REQUEST)

            ok_res = self.client.post(
                "/api/auth/login/",
                {
                    "identifier": "shop@example.com",
                    "password": "SellerSecret!2026",
                    **self._solve_challenge(self.client),
                },
                format="json",
                HTTP_USER_AGENT=BROWSER_UA,
            )
        self.assertEqual(ok_res.status_code, status.HTTP_200_OK)
        self.assertEqual(ok_res.json()["user"]["role"], "seller")

    def test_csrf_enforced_on_cookie_authenticated_mutations(self):
        User.objects.create_user(
            username="csrf_seller",
            email="csrfseller@example.com",
            password="SellerSecret!2026",
            role=User.Role.SELLER,
            is_email_verified=True,
            store_name="CSRF Safe Shop",
        )
        csrf_token = self._get_csrf_token(self.csrf_client)
        with override_settings(LOGIN_CHALLENGE_MIN_SECONDS=0):
            login_res = self.csrf_client.post(
                "/api/auth/login/",
                {
                    "identifier": "csrf_seller",
                    "password": "SellerSecret!2026",
                    **self._solve_challenge(self.csrf_client),
                },
                format="json",
                HTTP_X_CSRFTOKEN=csrf_token,
                HTTP_USER_AGENT=BROWSER_UA,
            )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        self.csrf_client.defaults["HTTP_X_TAB_TOKEN"] = login_res.json()["tab_token"]

        no_csrf_res = self.csrf_client.patch(
            "/api/auth/me/", {"phone": "9876543210"}, format="json"
        )
        self.assertEqual(no_csrf_res.status_code, status.HTTP_403_FORBIDDEN)

        rotated_csrf = self.csrf_client.cookies["csrftoken"].value
        self.assertNotEqual(rotated_csrf, csrf_token)

        stale_csrf_res = self.csrf_client.patch(
            "/api/auth/me/",
            {"phone": "9876543210"},
            format="json",
            HTTP_X_CSRFTOKEN=csrf_token,
        )
        self.assertEqual(stale_csrf_res.status_code, status.HTTP_403_FORBIDDEN)

        with_csrf_res = self.csrf_client.patch(
            "/api/auth/me/",
            {"phone": "9876543210"},
            format="json",
            HTTP_X_CSRFTOKEN=rotated_csrf,
        )
        self.assertEqual(with_csrf_res.status_code, status.HTTP_200_OK)
        self.assertEqual(with_csrf_res.json()["user"]["phone"], "9876543210")

    def test_duplicate_email_case_insensitive_shows_warning_across_roles(self):
        csrf_token = self._get_csrf_token(self.csrf_client)
        User.objects.create_user(
            username="existing_buyer",
            email="UniqueBuyer@Example.com",
            password="StrongPassword!99",
            role=User.Role.CUSTOMER,
            is_email_verified=True,
        )

        dup_res = self.csrf_client.post(
            "/api/auth/register/",
            {
                "username": "second_seller",
                "email": "  uniquebuyer@example.com  ",
                "password": "StrongPassword!99",
                "confirm_password": "StrongPassword!99",
                "role": "seller",
                "store_name": "Duplicate Email Shop",
            },
            format="json",
            HTTP_X_CSRFTOKEN=csrf_token,
            HTTP_USER_AGENT=BROWSER_UA,
        )
        self.assertEqual(dup_res.status_code, status.HTTP_400_BAD_REQUEST)
        data = dup_res.json()
        self.assertIn("email", data)
        self.assertEqual(data["email"][0], "Email ID already registered.")

    def test_duplicate_username_case_insensitive_blocked_for_customer_register(self):
        csrf_token = self._get_csrf_token(self.csrf_client)
        User.objects.create_user(
            username="CustomerOne",
            email="customer_one@example.com",
            password="StrongPassword!99",
            role=User.Role.CUSTOMER,
            is_email_verified=True,
        )

        check_taken = self.csrf_client.get(
            "/api/auth/check-username/?username=customerone"
        )
        self.assertEqual(check_taken.status_code, status.HTTP_200_OK)
        self.assertFalse(check_taken.json()["available"])

        check_free = self.csrf_client.get(
            "/api/auth/check-username/?username=brand_new_customer"
        )
        self.assertEqual(check_free.status_code, status.HTTP_200_OK)
        self.assertTrue(check_free.json()["available"])

        dup_user_res = self.csrf_client.post(
            "/api/auth/register/",
            {
                "username": "  customerone  ",
                "email": "brand_new_email@example.com",
                "password": "StrongPassword!99",
                "confirm_password": "StrongPassword!99",
                "role": "customer",
            },
            format="json",
            HTTP_X_CSRFTOKEN=csrf_token,
            HTTP_USER_AGENT=BROWSER_UA,
        )
        self.assertEqual(dup_user_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            dup_user_res.json()["username"][0],
            "This username is already taken.",
        )

        with self.assertRaises(IntegrityError):
            User.objects.create_user(
                username="CUSTOMERONE",
                email="db_guard@example.com",
                password="StrongPassword!99",
                role=User.Role.CUSTOMER,
            )

    def test_anti_bot_login_blocks_automated_clients_fast_submits_honeypot_and_brute_force(self):
        import time

        User.objects.create_user(
            username="human_buyer",
            email="humanbuyer@example.com",
            password="HumanPassword!99",
            role=User.Role.CUSTOMER,
            is_email_verified=True,
        )

        for bot_ua in ("curl/8.4.0", "python-requests/2.31.0", "Python-urllib/3.12", ""):
            bot_res = self.client.post(
                "/api/auth/login/",
                {"identifier": "human_buyer", "password": "HumanPassword!99"},
                format="json",
                HTTP_USER_AGENT=bot_ua,
            )
            self.assertEqual(bot_res.status_code, status.HTTP_403_FORBIDDEN)

        fast_chal = self._solve_challenge(self.client)
        fast_res = self.client.post(
            "/api/auth/login/",
            {
                "identifier": "human_buyer",
                "password": "HumanPassword!99",
                **fast_chal,
            },
            format="json",
            HTTP_USER_AGENT=BROWSER_UA,
        )
        self.assertEqual(fast_res.status_code, status.HTTP_403_FORBIDDEN)

        trap_chal = self._solve_challenge(self.client)
        trap_chal["bot_trap"] = "http://bot-spam.example"
        trap_res = self.client.post(
            "/api/auth/login/",
            {
                "identifier": "human_buyer",
                "password": "HumanPassword!99",
                **trap_chal,
            },
            format="json",
            HTTP_USER_AGENT=BROWSER_UA,
        )
        self.assertEqual(trap_res.status_code, status.HTTP_403_FORBIDDEN)

        human_chal = self._solve_challenge(self.client)
        time.sleep(1.6)
        ok_res = self.client.post(
            "/api/auth/login/",
            {
                "identifier": "human_buyer",
                "password": "HumanPassword!99",
                **human_chal,
            },
            format="json",
            HTTP_USER_AGENT=BROWSER_UA,
        )
        self.assertEqual(ok_res.status_code, status.HTTP_200_OK)

        replay_res = self.client.post(
            "/api/auth/login/",
            {
                "identifier": "human_buyer",
                "password": "HumanPassword!99",
                **human_chal,
            },
            format="json",
            HTTP_USER_AGENT=BROWSER_UA,
        )
        self.assertEqual(replay_res.status_code, status.HTTP_400_BAD_REQUEST)

        cache.clear()
        with override_settings(LOGIN_CHALLENGE_MIN_SECONDS=0):
            for _ in range(5):
                chal = self._solve_challenge(self.client)
                bad_pw = self.client.post(
                    "/api/auth/login/",
                    {
                        "identifier": "human_buyer",
                        "password": "WrongPassword!00",
                        **chal,
                    },
                    format="json",
                    HTTP_USER_AGENT=BROWSER_UA,
                )
                self.assertEqual(bad_pw.status_code, status.HTTP_400_BAD_REQUEST)

            locked_chal = self._solve_challenge(self.client)
            locked_res = self.client.post(
                "/api/auth/login/",
                {
                    "identifier": "human_buyer",
                    "password": "HumanPassword!99",
                    **locked_chal,
                },
                format="json",
                HTTP_USER_AGENT=BROWSER_UA,
            )
            self.assertEqual(locked_res.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_session_security_rotation_no_store_headers_expiry_and_logout_invalidation(self):
        customer = User.objects.create_user(
            username="session_buyer",
            email="session_buyer@example.com",
            password="SessionPass!2026",
            role=User.Role.CUSTOMER,
            is_email_verified=True,
        )

        self.assertTrue(settings.SESSION_COOKIE_HTTPONLY)
        self.assertEqual(settings.SESSION_COOKIE_SAMESITE, "Lax")
        self.assertTrue(settings.SESSION_EXPIRE_AT_BROWSER_CLOSE)
        self.assertTrue(settings.SESSION_SAVE_EVERY_REQUEST)

        session = self.client.session
        session["prefill_marker"] = "pre_login_fixation_probe"
        session.save()
        pre_login_sid = session.session_key

        csrf_token = self._get_csrf_token(self.client)
        with override_settings(LOGIN_CHALLENGE_MIN_SECONDS=0):
            login_res = self.client.post(
                "/api/auth/login/",
                {
                    "identifier": "session_buyer",
                    "password": "SessionPass!2026",
                    **self._solve_challenge(self.client),
                },
                format="json",
                HTTP_X_CSRFTOKEN=csrf_token,
                HTTP_USER_AGENT=BROWSER_UA,
            )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        tab_token = login_res.json()["tab_token"]
        self.client.defaults["HTTP_X_TAB_TOKEN"] = tab_token
        self.assertIn("sessionid", login_res.cookies)
        post_login_sid = login_res.cookies["sessionid"].value
        self.assertNotEqual(post_login_sid, pre_login_sid)
        self.assertFalse(Session.objects.filter(session_key=pre_login_sid).exists())
        self.assertTrue(Session.objects.filter(session_key=post_login_sid).exists())

        for cookie_name in ("sessionid", "access_token", "refresh_token"):
            cookie_obj = login_res.cookies[cookie_name]
            self.assertTrue(cookie_obj["httponly"], cookie_name)
            self.assertEqual(cookie_obj["samesite"], "Lax", cookie_name)
            self.assertEqual(cookie_obj["max-age"], "", cookie_name)

        dash_res = self.client.get("/api/customer/dashboard/")
        self.assertEqual(dash_res.status_code, status.HTTP_200_OK)
        self.assertEqual(
            dash_res.headers.get("Cache-Control"),
            "no-store, no-cache, must-revalidate, private",
        )
        self.assertEqual(dash_res.headers.get("Pragma"), "no-cache")
        self.assertEqual(dash_res.headers.get("Expires"), "0")

        captured_cookies = {
            "sessionid": login_res.cookies["sessionid"].value,
            "access_token": login_res.cookies["access_token"].value,
            "refresh_token": login_res.cookies["refresh_token"].value,
        }
        captured_tab_token = tab_token

        logout_csrf = self.client.cookies["csrftoken"].value
        logout_res = self.client.post(
            "/api/auth/logout/",
            {},
            format="json",
            HTTP_X_CSRFTOKEN=logout_csrf,
            HTTP_USER_AGENT=BROWSER_UA,
        )
        self.assertEqual(logout_res.status_code, status.HTTP_200_OK)
        self.assertFalse(Session.objects.filter(session_key=post_login_sid).exists())

        self.assertEqual(
            self.client.get("/api/customer/dashboard/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        replay_client = APIClient()
        for k, v in captured_cookies.items():
            replay_client.cookies[k] = v
        replay_client.defaults["HTTP_X_TAB_TOKEN"] = captured_tab_token
        self.assertEqual(
            replay_client.get("/api/customer/dashboard/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.assertEqual(
            replay_client.get("/api/auth/me/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.assertEqual(
            replay_client.post("/api/auth/refresh/", {}, format="json").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        with override_settings(LOGIN_CHALLENGE_MIN_SECONDS=0):
            relogin_res = self.client.post(
                "/api/auth/login/",
                {
                    "identifier": "session_buyer",
                    "password": "SessionPass!2026",
                    **self._solve_challenge(self.client),
                },
                format="json",
                HTTP_X_CSRFTOKEN=self.client.cookies["csrftoken"].value,
                HTTP_USER_AGENT=BROWSER_UA,
            )
        self.assertEqual(relogin_res.status_code, status.HTTP_200_OK)
        self.client.defaults["HTTP_X_TAB_TOKEN"] = relogin_res.json()["tab_token"]
        active_sid = relogin_res.cookies["sessionid"].value
        Session.objects.filter(session_key=active_sid).update(
            expire_date=timezone.now() - timedelta(minutes=1)
        )
        self.assertEqual(
            self.client.get("/api/customer/dashboard/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.assertEqual(
            self.client.post(
                "/api/auth/refresh/",
                {},
                format="json",
                HTTP_X_CSRFTOKEN=self.client.cookies["csrftoken"].value,
            ).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        with override_settings(LOGIN_CHALLENGE_MIN_SECONDS=0):
            hash_login = self.client.post(
                "/api/auth/login/",
                {
                    "identifier": "session_buyer",
                    "password": "SessionPass!2026",
                    **self._solve_challenge(self.client),
                },
                format="json",
                HTTP_X_CSRFTOKEN=self.client.cookies["csrftoken"].value,
                HTTP_USER_AGENT=BROWSER_UA,
            )
        self.assertEqual(hash_login.status_code, status.HTTP_200_OK)
        self.client.defaults["HTTP_X_TAB_TOKEN"] = hash_login.json()["tab_token"]
        customer.set_password("RotatedPass!2026")
        customer.save(update_fields=["password"])
        self.assertEqual(
            self.client.get("/api/customer/dashboard/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

    def test_tab_specific_authentication_isolation_refresh_closing_expiry_and_revocation(self):
        mail.outbox.clear()
        tab_user = User.objects.create_user(
            username="tab_buyer",
            email="tab_buyer@example.com",
            password="TabPass!2026",
            role=User.Role.CUSTOMER,
            is_email_verified=True,
        )
        User.objects.create_user(
            username="other_tab_seller",
            email="other_tab_seller@example.com",
            password="TabPass!2026",
            role=User.Role.SELLER,
            is_email_verified=True,
            store_name="Other Seller",
        )

        tab1 = APIClient()
        csrf_1 = self._get_csrf_token(tab1)
        with override_settings(LOGIN_CHALLENGE_MIN_SECONDS=0):
            login1 = tab1.post(
                "/api/auth/login/",
                {
                    "identifier": "tab_buyer",
                    "password": "TabPass!2026",
                    **self._solve_challenge(tab1),
                },
                format="json",
                HTTP_X_CSRFTOKEN=csrf_1,
                HTTP_USER_AGENT=BROWSER_UA,
            )
        self.assertEqual(login1.status_code, status.HTTP_200_OK)
        tab1_token = login1.json()["tab_token"]
        self.assertGreaterEqual(len(tab1_token), 32)
        self.assertNotIn("tab_token", login1.cookies)

        tab1_sid = login1.cookies["sessionid"].value
        tab_record = TabSession.objects.get(
            user=tab_user, session_key=tab1_sid, revoked_at__isnull=True
        )
        self.assertNotEqual(tab_record.token_hash, tab1_token)
        self.assertEqual(tab_record.token_hash, hash_tab_token(tab1_token))

        tab1.defaults["HTTP_X_TAB_TOKEN"] = tab1_token
        self.assertEqual(
            tab1.get("/api/customer/dashboard/").status_code,
            status.HTTP_200_OK,
        )

        closing_res = tab1.post(
            "/api/auth/tab/closing/",
            {},
            format="json",
            HTTP_X_CSRFTOKEN=tab1.cookies["csrftoken"].value,
        )
        self.assertEqual(closing_res.status_code, status.HTTP_200_OK)
        self.assertTrue(closing_res.json()["acknowledged"])
        tab_record.refresh_from_db()
        self.assertIsNotNone(tab_record.closing_at)

        hb_res = tab1.post(
            "/api/auth/tab/heartbeat/",
            {},
            format="json",
            HTTP_X_CSRFTOKEN=tab1.cookies["csrftoken"].value,
        )
        self.assertEqual(hb_res.status_code, status.HTTP_200_OK)
        tab_record.refresh_from_db()
        self.assertIsNone(tab_record.closing_at)
        self.assertEqual(
            tab1.get("/api/customer/dashboard/").status_code,
            status.HTTP_200_OK,
        )

        tab2_shared_cookies = APIClient()
        for cookie_name in ("sessionid", "access_token", "refresh_token", "csrftoken"):
            tab2_shared_cookies.cookies[cookie_name] = tab1.cookies[cookie_name].value

        self.assertEqual(
            tab2_shared_cookies.get("/api/customer/dashboard/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.assertEqual(
            tab2_shared_cookies.get("/api/auth/me/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        sess2 = tab2_shared_cookies.get("/api/auth/session/")
        self.assertEqual(sess2.status_code, status.HTTP_200_OK)
        self.assertFalse(sess2.json()["authenticated"])
        self.assertFalse(sess2.json()["can_refresh"])
        self.assertEqual(
            tab2_shared_cookies.post(
                "/api/auth/refresh/",
                {},
                format="json",
                HTTP_X_CSRFTOKEN=tab1.cookies["csrftoken"].value,
            ).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        other_tab = APIClient()
        other_csrf = self._get_csrf_token(other_tab)
        with override_settings(LOGIN_CHALLENGE_MIN_SECONDS=0):
            other_login = other_tab.post(
                "/api/auth/login/",
                {
                    "identifier": "other_tab_seller",
                    "password": "TabPass!2026",
                    **self._solve_challenge(other_tab),
                },
                format="json",
                HTTP_X_CSRFTOKEN=other_csrf,
                HTTP_USER_AGENT=BROWSER_UA,
            )
        self.assertEqual(other_login.status_code, status.HTTP_200_OK)
        other_tab_token = other_login.json()["tab_token"]

        tab2_shared_cookies.defaults["HTTP_X_TAB_TOKEN"] = "tampered-invalid-tab-token"
        self.assertEqual(
            tab2_shared_cookies.get("/api/customer/dashboard/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        tab2_shared_cookies.defaults["HTTP_X_TAB_TOKEN"] = other_tab_token
        self.assertEqual(
            tab2_shared_cookies.get("/api/customer/dashboard/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        tab1.post(
            "/api/auth/tab/closing/",
            {},
            format="json",
            HTTP_X_CSRFTOKEN=tab1.cookies["csrftoken"].value,
        )
        TabSession.objects.filter(pk=tab_record.pk).update(
            expires_at=timezone.now() - timedelta(seconds=1)
        )
        self.assertEqual(
            tab1.get("/api/customer/dashboard/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        nav_after_close = tab2_shared_cookies.get("/api/auth/session/?scope=nav")
        self.assertEqual(nav_after_close.status_code, status.HTTP_200_OK)
        self.assertFalse(nav_after_close.json()["session_active"])

        with override_settings(LOGIN_CHALLENGE_MIN_SECONDS=0):
            relogin_res = tab1.post(
                "/api/auth/login/",
                {
                    "identifier": "tab_buyer",
                    "password": "TabPass!2026",
                    **self._solve_challenge(tab1),
                },
                format="json",
                HTTP_X_CSRFTOKEN=tab1.cookies["csrftoken"].value,
                HTTP_USER_AGENT=BROWSER_UA,
            )
        self.assertEqual(relogin_res.status_code, status.HTTP_200_OK)
        relogin_token = relogin_res.json()["tab_token"]
        tab1.defaults["HTTP_X_TAB_TOKEN"] = relogin_token
        self.assertEqual(
            tab1.get("/api/customer/dashboard/").status_code,
            status.HTTP_200_OK,
        )

        TabSession.objects.filter(token_hash=hash_tab_token(relogin_token)).update(
            expires_at=timezone.now() - timedelta(seconds=5)
        )
        self.assertEqual(
            tab1.get("/api/customer/dashboard/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        with override_settings(LOGIN_CHALLENGE_MIN_SECONDS=0):
            final_login = tab1.post(
                "/api/auth/login/",
                {
                    "identifier": "tab_buyer",
                    "password": "TabPass!2026",
                    **self._solve_challenge(tab1),
                },
                format="json",
                HTTP_X_CSRFTOKEN=tab1.cookies["csrftoken"].value,
                HTTP_USER_AGENT=BROWSER_UA,
            )
        self.assertEqual(final_login.status_code, status.HTTP_200_OK)
        final_token = final_login.json()["tab_token"]
        tab1.defaults["HTTP_X_TAB_TOKEN"] = final_token
        tab1.post(
            "/api/auth/logout/",
            {},
            format="json",
            HTTP_X_CSRFTOKEN=tab1.cookies["csrftoken"].value,
        )
        final_rec = TabSession.objects.get(token_hash=hash_tab_token(final_token))
        self.assertIsNotNone(final_rec.revoked_at)
        self.assertEqual(
            tab1.get("/api/customer/dashboard/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

    def test_revoke_on_browser_back_invalidates_session_and_blocks_forward_or_reuse(self):
        User.objects.create_user(
            username="back_nav_buyer",
            email="back_nav_buyer@example.com",
            password="BackNavPass!2026",
            role=User.Role.CUSTOMER,
            is_email_verified=True,
        )

        csrf_client = APIClient(enforce_csrf_checks=True)
        csrf_token = self._get_csrf_token(csrf_client)
        with override_settings(LOGIN_CHALLENGE_MIN_SECONDS=0):
            login_res = csrf_client.post(
                "/api/auth/login/",
                {
                    "identifier": "back_nav_buyer",
                    "password": "BackNavPass!2026",
                    **self._solve_challenge(csrf_client),
                },
                format="json",
                HTTP_X_CSRFTOKEN=csrf_token,
                HTTP_USER_AGENT=BROWSER_UA,
            )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        tab_token = login_res.json()["tab_token"]
        sid = login_res.cookies["sessionid"].value
        active_csrf = csrf_client.cookies["csrftoken"].value
        csrf_client.defaults["HTTP_X_TAB_TOKEN"] = tab_token

        self.assertEqual(
            csrf_client.get("/api/customer/dashboard/").status_code,
            status.HTTP_200_OK,
        )

        self.assertEqual(
            csrf_client.post(
                "/api/auth/tab/closing/",
                {},
                format="json",
                HTTP_X_CSRFTOKEN=active_csrf,
            ).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            csrf_client.post(
                "/api/auth/tab/heartbeat/",
                {},
                format="json",
                HTTP_X_CSRFTOKEN=active_csrf,
            ).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            csrf_client.get("/api/customer/dashboard/").status_code,
            status.HTTP_200_OK,
        )

        captured_cookies = {
            name: login_res.cookies[name].value
            for name in ("sessionid", "access_token", "refresh_token")
        }

        no_csrf_back = csrf_client.post(
            "/api/auth/revoke-back/",
            {"reason": "browser_back"},
            format="json",
        )
        self.assertEqual(no_csrf_back.status_code, status.HTTP_403_FORBIDDEN)

        revoke_res = csrf_client.post(
            "/api/auth/revoke-back/",
            {"reason": "browser_back"},
            format="json",
            HTTP_X_CSRFTOKEN=active_csrf,
        )
        self.assertEqual(revoke_res.status_code, status.HTTP_200_OK)
        self.assertTrue(revoke_res.json()["revoked"])
        self.assertFalse(Session.objects.filter(session_key=sid).exists())
        revoked_tab = TabSession.objects.get(token_hash=hash_tab_token(tab_token))
        self.assertIsNotNone(revoked_tab.revoked_at)

        self.assertEqual(
            csrf_client.get("/api/customer/dashboard/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.assertEqual(
            csrf_client.get("/api/auth/me/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        forward_replay = APIClient()
        for cookie_name, cookie_val in captured_cookies.items():
            forward_replay.cookies[cookie_name] = cookie_val
        forward_replay.defaults["HTTP_X_TAB_TOKEN"] = tab_token
        self.assertEqual(
            forward_replay.get("/api/customer/dashboard/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.assertEqual(
            forward_replay.post("/api/auth/refresh/", {}, format="json").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        nav_check = forward_replay.get("/api/auth/session/?scope=nav")
        self.assertEqual(nav_check.status_code, status.HTTP_200_OK)
        self.assertFalse(nav_check.json()["session_active"])

    def test_password_hashing_work_factor_unique_salts_validators_and_non_exposure(self):
        mail.outbox.clear()
        shared_pw = "UltraSafePass!2026#"

        for idx, (uname, mail_addr, role, extra) in enumerate(
            [
                ("hash_alpha", "hash_alpha@example.com", "customer", {}),
                (
                    "hash_beta",
                    "hash_beta@example.com",
                    "seller",
                    {"store_name": "Hash Beta Store"},
                ),
            ]
        ):
            reg = self.client.post(
                "/api/auth/register/",
                {
                    "username": uname,
                    "email": mail_addr,
                    "password": shared_pw,
                    "confirm_password": shared_pw,
                    "role": role,
                    **extra,
                },
                format="json",
                HTTP_USER_AGENT=BROWSER_UA,
            )
            self.assertEqual(reg.status_code, status.HTTP_201_CREATED, reg.json())
            reg_dump = str(reg.json())
            self.assertNotIn("pbkdf2_sha256$", reg_dump)
            self.assertNotIn(shared_pw, reg_dump)
            self.assertNotIn("password", reg.json()["user"])
            self.assertNotIn("code_hash", reg_dump)

        user_a = User.objects.get(username="hash_alpha")
        user_b = User.objects.get(username="hash_beta")
        self.assertNotEqual(user_a.password, user_b.password)

        for u in (user_a, user_b):
            algo, iters, salt, digest = u.password.split("$", 3)
            self.assertEqual(algo, "pbkdf2_sha256")
            self.assertGreaterEqual(int(iters), 1000000)
            self.assertGreaterEqual(len(salt), 16)
            self.assertGreaterEqual(len(digest), 32)
            self.assertTrue(u.check_password(shared_pw))
            self.assertFalse(u.check_password(f"{shared_pw}x"))

        otp_a = EmailOTP.objects.get(user=user_a)
        self.assertTrue(otp_a.code_hash.startswith("pbkdf2_sha256$"))

        for weak_pw in ("Short!1", "1234567890", "password123", "hash_alpha_99"):
            bad_reg = self.client.post(
                "/api/auth/register/",
                {
                    "username": "hash_gamma" if weak_pw != "hash_alpha_99" else "hash_alpha_test",
                    "email": "weakcheck@example.com",
                    "password": weak_pw,
                    "confirm_password": weak_pw,
                    "role": "customer",
                },
                format="json",
                HTTP_USER_AGENT=BROWSER_UA,
            )
            if weak_pw == "hash_alpha_99":
                bad_reg = self.client.post(
                    "/api/auth/register/",
                    {
                        "username": "hash_alpha_test",
                        "email": "weakcheck2@example.com",
                        "password": "hash_alpha_test_99",
                        "confirm_password": "hash_alpha_test_99",
                        "role": "customer",
                    },
                    format="json",
                    HTTP_USER_AGENT=BROWSER_UA,
                )
            self.assertEqual(bad_reg.status_code, status.HTTP_400_BAD_REQUEST, weak_pw)

        user_a.is_email_verified = True
        user_a.save(update_fields=["is_email_verified"])
        with override_settings(LOGIN_CHALLENGE_MIN_SECONDS=0):
            wrong_login = self.client.post(
                "/api/auth/login/",
                {
                    "identifier": "hash_alpha",
                    "password": "WrongPassword!999",
                    **self._solve_challenge(self.client),
                },
                format="json",
                HTTP_USER_AGENT=BROWSER_UA,
            )
            self.assertEqual(wrong_login.status_code, status.HTTP_400_BAD_REQUEST)

            ok_login = self.client.post(
                "/api/auth/login/",
                {
                    "identifier": "hash_alpha",
                    "password": shared_pw,
                    **self._solve_challenge(self.client),
                },
                format="json",
                HTTP_USER_AGENT=BROWSER_UA,
            )
        self.assertEqual(ok_login.status_code, status.HTTP_200_OK)
        login_dump = str(ok_login.json())
        self.assertNotIn("pbkdf2_sha256$", login_dump)
        self.assertNotIn("password", ok_login.json()["user"])
        self.assertNotIn("token_hash", login_dump)

    def test_otp_lifecycle_expiration_bulk_cleanup_deletion_and_multiuser_isolation(self):
        mail.outbox.clear()
        user_valid = User.objects.create_user(
            username="otp_valid_user",
            email="otp_valid@example.com",
            password="OtpPass!2026",
            role=User.Role.CUSTOMER,
            is_email_verified=False,
        )
        user_expired = User.objects.create_user(
            username="otp_expired_user",
            email="otp_expired@example.com",
            password="OtpPass!2026",
            role=User.Role.CUSTOMER,
            is_email_verified=False,
        )
        user_reset_exp = User.objects.create_user(
            username="otp_reset_exp_user",
            email="otp_reset_exp@example.com",
            password="OtpPass!2026",
            role=User.Role.SELLER,
            is_email_verified=True,
            store_name="Reset OTP Store",
        )
        user_reset_ok = User.objects.create_user(
            username="otp_reset_ok_user",
            email="otp_reset_ok@example.com",
            password="OtpPass!2026",
            role=User.Role.SELLER,
            is_email_verified=True,
            store_name="Valid Reset Store",
        )

        raw_valid = create_fresh_otp(user_valid, EmailOTP.Purpose.EMAIL_VERIFY)
        rec_valid = EmailOTP.objects.get(user=user_valid, purpose=EmailOTP.Purpose.EMAIL_VERIFY)
        self.assertNotEqual(rec_valid.code_hash, raw_valid)
        self.assertTrue(rec_valid.code_hash.startswith("pbkdf2_sha256$"))
        delta_seconds = (rec_valid.expires_at - timezone.now()).total_seconds()
        self.assertGreater(delta_seconds, (OTP_EXPIRY_MINUTES - 1) * 60)
        self.assertLessEqual(delta_seconds, OTP_EXPIRY_MINUTES * 60 + 2)

        raw_expired = create_fresh_otp(user_expired, EmailOTP.Purpose.EMAIL_VERIFY)
        rec_expired = EmailOTP.objects.get(user=user_expired)
        rec_expired.expires_at = timezone.now() - timedelta(seconds=1)
        rec_expired.save(update_fields=["expires_at"])

        fail_expired = self.client.post(
            "/api/auth/verify-email/",
            {"identifier": "otp_expired@example.com", "otp": raw_expired},
            format="json",
        )
        self.assertEqual(fail_expired.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(EmailOTP.objects.filter(pk=rec_expired.pk).exists())

        raw_expired_bg = create_fresh_otp(user_expired, EmailOTP.Purpose.EMAIL_VERIFY)
        rec_expired_bg = EmailOTP.objects.get(user=user_expired)
        rec_expired_bg.expires_at = timezone.now() - timedelta(seconds=5)
        rec_expired_bg.save(update_fields=["expires_at"])

        create_fresh_otp(user_reset_exp, EmailOTP.Purpose.PASSWORD_RESET)
        rec_reset_exp = EmailOTP.objects.get(user=user_reset_exp)
        rec_reset_exp.expires_at = timezone.now()
        rec_reset_exp.save(update_fields=["expires_at"])

        raw_reset_ok = create_fresh_otp(user_reset_ok, EmailOTP.Purpose.PASSWORD_RESET)
        rec_reset_ok = EmailOTP.objects.get(user=user_reset_ok)

        dry_out = StringIO()
        call_command("cleanup_expired_otps", dry_run=True, stdout=dry_out)
        self.assertIn("2 expired OTP record(s) found", dry_out.getvalue())
        self.assertTrue(EmailOTP.objects.filter(pk=rec_expired_bg.pk).exists())

        clean_out = StringIO()
        call_command("cleanup_expired_otps", stdout=clean_out)
        self.assertIn("Deleted 2 expired OTP record(s)", clean_out.getvalue())

        self.assertFalse(EmailOTP.objects.filter(pk=rec_expired_bg.pk).exists())
        self.assertFalse(EmailOTP.objects.filter(pk=rec_reset_exp.pk).exists())
        self.assertTrue(EmailOTP.objects.filter(pk=rec_valid.pk).exists())
        self.assertTrue(EmailOTP.objects.filter(pk=rec_reset_ok.pk).exists())
        self.assertEqual(purge_expired_otps(), 0)

        self.assertEqual(
            self.client.post(
                "/api/auth/verify-email/",
                {"identifier": "otp_expired@example.com", "otp": raw_expired_bg},
                format="json",
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        verify_ok = self.client.post(
            "/api/auth/verify-email/",
            {"identifier": "otp_valid@example.com", "otp": raw_valid},
            format="json",
        )
        self.assertEqual(verify_ok.status_code, status.HTTP_200_OK)
        self.assertFalse(EmailOTP.objects.filter(user=user_valid).exists())

        replay_verified = self.client.post(
            "/api/auth/verify-email/",
            {"identifier": "otp_valid@example.com", "otp": raw_valid},
            format="json",
        )
        self.assertEqual(replay_verified.status_code, status.HTTP_400_BAD_REQUEST)

        old_reset_code = raw_reset_ok
        new_reset_code = create_fresh_otp(user_reset_ok, EmailOTP.Purpose.PASSWORD_RESET)
        self.assertNotEqual(old_reset_code, new_reset_code)
        self.assertEqual(EmailOTP.objects.filter(user=user_reset_ok).count(), 1)

        old_reset_try = self.client.post(
            "/api/auth/reset-password/",
            {
                "email": "otp_reset_ok@example.com",
                "otp": old_reset_code,
                "new_password": "BrandNewPass!2026",
                "confirm_password": "BrandNewPass!2026",
            },
            format="json",
        )
        self.assertEqual(old_reset_try.status_code, status.HTTP_400_BAD_REQUEST)

        new_reset_ok = self.client.post(
            "/api/auth/reset-password/",
            {
                "email": "otp_reset_ok@example.com",
                "otp": new_reset_code,
                "new_password": "BrandNewPass!2026",
                "confirm_password": "BrandNewPass!2026",
            },
            format="json",
        )
        self.assertEqual(new_reset_ok.status_code, status.HTTP_200_OK)
        self.assertFalse(EmailOTP.objects.filter(user=user_reset_ok).exists())
