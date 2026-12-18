from decimal import Decimal
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient

from .models import Category, Product, SearchHistory, SupportTicket

User = get_user_model()
BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) ShopSphereTest/1.0"

@override_settings(LOGIN_CHALLENGE_MIN_SECONDS=0)
class StoreRBACAndSecurityTests(TestCase):
    def setUp(self):
        cache.clear()
        self.category = Category.objects.first() or Category.objects.create(
            name="Gadgets", slug="gadgets"
        )
        self.seller_a = User.objects.create_user(
            username="seller_a",
            email="sellera@example.com",
            password="SellerPass!123",
            role=User.Role.SELLER,
            is_email_verified=True,
            store_name="Seller A Store",
        )
        self.seller_b = User.objects.create_user(
            username="seller_b",
            email="sellerb@example.com",
            password="SellerPass!123",
            role=User.Role.SELLER,
            is_email_verified=True,
            store_name="Seller B Store",
        )
        self.customer = User.objects.create_user(
            username="customer_a",
            email="customera@example.com",
            password="CustomerPass!123",
            role=User.Role.CUSTOMER,
            is_email_verified=True,
        )
        self.product_a = Product.objects.create(
            seller=self.seller_a,
            category=self.category,
            title="Wireless Earbuds Pro",
            description="Noise canceling wireless earbuds with USB-C charging case.",
            price=Decimal("1999.00"),
            stock=10,
        )

    def _login(self, identifier: str, password: str) -> APIClient:
        client = APIClient()
        chal_res = client.get("/api/auth/login-challenge/", HTTP_USER_AGENT=BROWSER_UA)
        self.assertEqual(chal_res.status_code, status.HTTP_200_OK)
        c = chal_res.json()
        ans = (
            c["left"] + c["right"]
            if c["operator"] == "+"
            else c["left"] - c["right"]
        )
        res = client.post(
            "/api/auth/login/",
            {
                "identifier": identifier,
                "password": password,
                "challenge_token": c["challenge_token"],
                "challenge_answer": str(ans),
                "bot_trap": "",
            },
            format="json",
            HTTP_USER_AGENT=BROWSER_UA,
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        client.defaults["HTTP_X_TAB_TOKEN"] = res.json()["tab_token"]
        return client

    def test_unauthenticated_cannot_access_dashboards_or_private_endpoints(self):
        anon = APIClient()
        for url in [
            "/api/customer/dashboard/",
            "/api/customer/cart/",
            "/api/customer/orders/",
            "/api/seller/dashboard/",
            "/api/seller/products/",
            "/api/seller/orders/",
        ]:
            res = anon.get(url)
            self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED, url)

    def test_seller_cannot_access_customer_dashboard_or_cart(self):
        seller_client = self._login("seller_a", "SellerPass!123")

        self.assertEqual(
            seller_client.get("/api/customer/dashboard/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            seller_client.get("/api/customer/cart/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            seller_client.post(
                "/api/customer/cart/add/",
                {"product_id": self.product_a.id, "quantity": 1},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_customer_cannot_access_seller_dashboard_or_product_management(self):
        customer_client = self._login("customer_a", "CustomerPass!123")

        self.assertEqual(
            customer_client.get("/api/seller/dashboard/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            customer_client.get("/api/seller/products/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            customer_client.post(
                "/api/seller/products/",
                {
                    "title": "Blocked Product",
                    "description": "Should never be created by a customer.",
                    "price": "100.00",
                    "stock": 5,
                    "category": self.category.id,
                },
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_seller_cannot_modify_another_sellers_product(self):
        seller_b_client = self._login("seller_b", "SellerPass!123")
        res = seller_b_client.patch(
            f"/api/seller/products/{self.product_a.id}/",
            {"price": "1.00"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        self.product_a.refresh_from_db()
        self.assertEqual(self.product_a.price, Decimal("1999.00"))

    def test_sql_injection_and_xss_url_rejection(self):
        anon = APIClient()
        sqli_res = anon.get(
            "/api/products/?search=' OR '1'='1'; DROP TABLE store_product;--"
            "&sort=price;DROP TABLE auth_user"
        )
        self.assertEqual(sqli_res.status_code, status.HTTP_200_OK)
        self.assertTrue(Product.objects.filter(id=self.product_a.id).exists())

        bad_price = anon.get("/api/products/?min_price=1 OR 1=1")
        self.assertEqual(bad_price.status_code, status.HTTP_400_BAD_REQUEST)

        bad_cat = anon.get("/api/products/?category=gadgets';DROP TABLE store_product;--")
        self.assertEqual(bad_cat.status_code, status.HTTP_400_BAD_REQUEST)

        seller_client = self._login("seller_a", "SellerPass!123")
        xss_url = seller_client.post(
            "/api/seller/products/",
            {
                "title": "XSS URL Test Product",
                "description": "Testing rejection of javascript protocol in image URL.",
                "price": "499.00",
                "stock": 3,
                "category": self.category.id,
                "image_url": "javascript:alert(1)",
            },
            format="json",
        )
        self.assertEqual(xss_url.status_code, status.HTTP_400_BAD_REQUEST)

    def test_full_seller_and_customer_ecommerce_flow(self):
        seller_client = self._login("seller_a", "SellerPass!123")
        create_res = seller_client.post(
            "/api/seller/products/",
            {
                "title": "Studio Desk Lamp",
                "description": "Warm dimmable LED aluminum desk lamp for work setups.",
                "price": "1250.00",
                "stock": 5,
                "category": self.category.id,
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        lamp_id = create_res.json()["product"]["id"]

        customer_client = self._login("customer_a", "CustomerPass!123")
        add_res = customer_client.post(
            "/api/customer/cart/add/",
            {"product_id": lamp_id, "quantity": 2},
            format="json",
        )
        self.assertEqual(add_res.status_code, status.HTTP_200_OK)

        checkout_res = customer_client.post(
            "/api/customer/orders/checkout/",
            {
                "shipping_name": "Customer A",
                "shipping_address": "123 MG Road, Bengaluru",
                "shipping_phone": "+91 9998887776",
            },
            format="json",
        )
        self.assertEqual(checkout_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(checkout_res.json()["order"]["total_amount"], "2500.00")

        lamp = Product.objects.get(id=lamp_id)
        self.assertEqual(lamp.stock, 3)

        seller_orders = seller_client.get("/api/seller/orders/")
        self.assertEqual(seller_orders.status_code, status.HTTP_200_OK)
        item_id = seller_orders.json()["order_items"][0]["id"]

        update_res = seller_client.patch(
            f"/api/seller/orders/{item_id}/status/",
            {
                "item_status": "Shipped",
                "courier_name": "Delhivery",
                "current_location": "Bengaluru Sortation Hub",
                "tracking_note": "Picked up by courier partner.",
            },
            format="json",
        )
        self.assertEqual(update_res.status_code, status.HTTP_200_OK)
        self.assertEqual(update_res.json()["order_item"]["courier_name"], "Delhivery")
        self.assertTrue(
            update_res.json()["order_item"]["tracking_number"].startswith("TRK-")
        )

        ofd_res = seller_client.patch(
            f"/api/seller/orders/{item_id}/status/",
            {
                "item_status": "Out for Delivery",
                "current_location": "Indiranagar Delivery Center",
            },
            format="json",
        )
        self.assertEqual(ofd_res.status_code, status.HTTP_200_OK)

        cust_orders = customer_client.get("/api/customer/orders/")
        self.assertEqual(cust_orders.status_code, status.HTTP_200_OK)
        order_data = cust_orders.json()["orders"][0]
        self.assertEqual(order_data["status"], "Out for Delivery")
        item_data = order_data["items"][0]
        self.assertEqual(item_data["courier_name"], "Delhivery")
        self.assertEqual(
            item_data["current_location"], "Indiranagar Delivery Center"
        )
        self.assertEqual(len(item_data["tracking_events"]), 3)
        self.assertEqual(
            [e["status"] for e in item_data["tracking_events"]],
            ["Pending", "Shipped", "Out for Delivery"],
        )

    def test_gender_personalization_discounts_first_search_history_and_support(self):
        male_user = User.objects.create_user(
            username="male_shopper",
            email="male@example.com",
            password="CustomerPass!123",
            role=User.Role.CUSTOMER,
            gender=User.Gender.MALE,
            is_email_verified=True,
        )
        female_user = User.objects.create_user(
            username="female_shopper",
            email="female@example.com",
            password="CustomerPass!123",
            role=User.Role.CUSTOMER,
            gender=User.Gender.FEMALE,
            is_email_verified=True,
        )

        Product.objects.create(
            seller=self.seller_a,
            category=self.category,
            title="Men Regular Shirt",
            description="Classic cotton regular shirt for men.",
            price=Decimal("1000.00"),
            discount_percent=0,
            target_gender=Product.TargetGender.MALE,
            stock=10,
        )
        male_deal = Product.objects.create(
            seller=self.seller_a,
            category=self.category,
            title="Men Discount Jacket",
            description="Warm discounted bomber jacket for men.",
            price=Decimal("2000.00"),
            discount_percent=40,
            target_gender=Product.TargetGender.MALE,
            stock=10,
        )
        female_deal = Product.objects.create(
            seller=self.seller_a,
            category=self.category,
            title="Women Discount Tote",
            description="Chic discounted handbag for women.",
            price=Decimal("3000.00"),
            discount_percent=30,
            target_gender=Product.TargetGender.FEMALE,
            stock=10,
        )

        male_client = self._login("male_shopper", "CustomerPass!123")
        male_feed = male_client.get("/api/products/?sort=price_asc")
        self.assertEqual(male_feed.status_code, status.HTTP_200_OK)
        male_products = male_feed.json()["products"]
        male_titles = [p["title"] for p in male_products]
        self.assertIn("Men Discount Jacket", male_titles)
        self.assertIn("Men Regular Shirt", male_titles)
        self.assertNotIn("Women Discount Tote", male_titles)
        self.assertEqual(male_products[0]["id"], male_deal.id)
        self.assertEqual(male_products[0]["effective_price"], "1200.00")

        female_client = self._login("female_shopper", "CustomerPass!123")
        female_feed = female_client.get("/api/products/")
        self.assertEqual(female_feed.status_code, status.HTTP_200_OK)
        female_products = female_feed.json()["products"]
        female_titles = [p["title"] for p in female_products]
        self.assertIn("Women Discount Tote", female_titles)
        self.assertNotIn("Men Discount Jacket", female_titles)
        self.assertEqual(female_products[0]["id"], female_deal.id)
        self.assertEqual(female_products[0]["effective_price"], "2100.00")

        male_client.post(
            "/api/customer/cart/add/",
            {"product_id": male_deal.id, "quantity": 1},
            format="json",
        )
        checkout_res = male_client.post(
            "/api/customer/orders/checkout/",
            {
                "shipping_name": "Male Buyer",
                "shipping_address": "10 Park Street, Kolkata",
                "shipping_phone": "+91 9876543210",
            },
            format="json",
        )
        self.assertEqual(checkout_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(checkout_res.json()["order"]["total_amount"], "1200.00")

        male_client.post(
            "/api/customer/search-history/", {"query": "Jacket"}, format="json"
        )
        male_client.post(
            "/api/customer/search-history/", {"query": "Jacket"}, format="json"
        )
        hist_res = male_client.get("/api/customer/search-history/")
        self.assertEqual(hist_res.status_code, status.HTTP_200_OK)
        self.assertEqual(hist_res.json()["frequent_searches"][0]["query"], "jacket")
        self.assertEqual(hist_res.json()["frequent_searches"][0]["search_count"], 2)
        rec_titles = [p["title"] for p in hist_res.json()["recommended_products"]]
        self.assertIn("Men Discount Jacket", rec_titles)

        ticket_res = male_client.post(
            "/api/support/tickets/",
            {
                "category": "Order & Delivery",
                "subject": "Need delivery update",
                "message": "Please share the tracking ETA for my jacket order.",
            },
            format="json",
        )
        self.assertEqual(ticket_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(SupportTicket.objects.filter(user=male_user).count(), 1)
        self.assertEqual(
            len(female_client.get("/api/support/tickets/").json()["tickets"]), 0
        )
        self.assertEqual(
            len(male_client.get("/api/support/tickets/").json()["tickets"]), 1
        )

    def test_categories_work_with_stale_cookie_and_seller_can_create_category(self):
        stale_client = APIClient()
        stale_client.cookies["access_token"] = "expired.invalid.token"
        self.assertEqual(stale_client.get("/api/categories/").status_code, status.HTTP_200_OK)
        self.assertEqual(stale_client.get("/api/products/").status_code, status.HTTP_200_OK)

        customer_client = self._login("customer_a", "CustomerPass!123")
        self.assertEqual(
            customer_client.post(
                "/api/seller/categories/", {"name": "Blocked Cat"}, format="json"
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        seller_client = self._login("seller_a", "SellerPass!123")
        cat_res = seller_client.post(
            "/api/seller/categories/", {"name": "Smart Wearables"}, format="json"
        )
        self.assertEqual(cat_res.status_code, status.HTTP_201_CREATED)
        cat_id = cat_res.json()["category"]["id"]

        prod_res = seller_client.post(
            "/api/seller/products/",
            {
                "title": "Fitness Tracker Band",
                "description": "Lightweight OLED activity tracker with sleep monitoring.",
                "price": "1999.00",
                "discount_percent": "15",
                "target_gender": "unisex",
                "stock": "8",
                "category": str(cat_id),
            },
            format="multipart",
        )
        self.assertEqual(prod_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(prod_res.json()["product"]["category_name"], "Smart Wearables")
