from decimal import Decimal
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

from store.models import Category, Product, SearchHistory

User = get_user_model()

class Command(BaseCommand):
    help = "Seeds sample categories, demo accounts, gender-targeted products with discounts, and starter data."

    def handle(self, *args, **options):
        seller, seller_created = User.objects.get_or_create(
            username="demo_seller",
            defaults={
                "email": "seller@shopsphere.local",
                "role": User.Role.SELLER,
                "is_email_verified": True,
                "store_name": "Apex Studio Goods",
                "first_name": "Aarav",
                "last_name": "Mehta",
            },
        )
        if seller_created:
            seller.set_password("SellerPass@2026")
            seller.save()
        elif not seller.is_email_verified:
            seller.is_email_verified = True
            seller.save(update_fields=["is_email_verified"])

        customer, customer_created = User.objects.get_or_create(
            username="demo_customer",
            defaults={
                "email": "customer@shopsphere.local",
                "role": User.Role.CUSTOMER,
                "gender": User.Gender.FEMALE,
                "is_email_verified": True,
                "first_name": "Priya",
                "last_name": "Sharma",
                "phone": "+91 9876543210",
                "address": "42 Residency Road, Bengaluru 560025",
            },
        )
        if customer_created:
            customer.set_password("CustomerPass@2026")
            customer.save()
        else:
            changed = False
            if not customer.is_email_verified:
                customer.is_email_verified = True
                changed = True
            if customer.gender == User.Gender.UNSPECIFIED:
                customer.gender = User.Gender.FEMALE
                changed = True
            if changed:
                customer.save()

        male_customer, male_created = User.objects.get_or_create(
            username="demo_male_customer",
            defaults={
                "email": "male.customer@shopsphere.local",
                "role": User.Role.CUSTOMER,
                "gender": User.Gender.MALE,
                "is_email_verified": True,
                "first_name": "Rohan",
                "last_name": "Verma",
                "phone": "+91 9811223344",
                "address": "18 Linking Road, Mumbai 400050",
            },
        )
        if male_created:
            male_customer.set_password("CustomerPass@2026")
            male_customer.save()

        sample_products = [
            {
                "category_slug": "fashion",
                "title": "Structured Vegan Leather Tote Handbag",
                "description": (
                    "Spacious everyday tote crafted in supple pebbled vegan leather with "
                    "zippered inner divider, gold-tone clasp, and detachable shoulder strap."
                ),
                "price": Decimal("3499.00"),
                "discount_percent": 35,
                "target_gender": Product.TargetGender.FEMALE,
                "stock": 16,
                "image_url": "https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=800&q=80",
            },
            {
                "category_slug": "accessories",
                "title": "Rose Gold Mesh Analog Dress Watch",
                "description": (
                    "Ultra-slim Milanese stainless steel mesh bracelet with mother-of-pearl "
                    "dial and scratch-resistant mineral crystal."
                ),
                "price": Decimal("3999.00"),
                "discount_percent": 25,
                "target_gender": Product.TargetGender.FEMALE,
                "stock": 14,
                "image_url": "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=800&q=80",
            },
            {
                "category_slug": "fashion",
                "title": "Tailored Linen Blend Midi Dress",
                "description": (
                    "Breathable summer-ready linen blend midi silhouette with side pockets "
                    "and subtle waist tie for effortless day-to-evening comfort."
                ),
                "price": Decimal("2499.00"),
                "discount_percent": 0,
                "target_gender": Product.TargetGender.FEMALE,
                "stock": 20,
                "image_url": "https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=800&q=80",
            },
            {
                "category_slug": "fashion",
                "title": "Men's Merino Slim-Fit Bomber Jacket",
                "description": (
                    "Lightweight breathable merino-blend bomber jacket with matte metal "
                    "zipper, ribbed cuffs, and internal passport pocket."
                ),
                "price": Decimal("4999.00"),
                "discount_percent": 40,
                "target_gender": Product.TargetGender.MALE,
                "stock": 12,
                "image_url": "https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=800&q=80",
            },
            {
                "category_slug": "accessories",
                "title": "Minimalist Chronograph Wristwatch",
                "description": (
                    "Brushed stainless steel case, sapphire crystal glass, and genuine "
                    "vegetable-tanned leather strap built for everyday precision."
                ),
                "price": Decimal("3299.00"),
                "discount_percent": 20,
                "target_gender": Product.TargetGender.MALE,
                "stock": 12,
                "image_url": "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80",
            },
            {
                "category_slug": "fashion",
                "title": "Men's Heritage Suede Chelsea Boots",
                "description": (
                    "Hand-stitched water-repellent suede Chelsea boots with cushioned "
                    "memory-foam insole and durable Goodyear-welted rubber outsole."
                ),
                "price": Decimal("4299.00"),
                "discount_percent": 0,
                "target_gender": Product.TargetGender.MALE,
                "stock": 9,
                "image_url": "https://images.unsplash.com/photo-1638247025967-b4e38f787b76?auto=format&fit=crop&w=800&q=80",
            },
            {
                "category_slug": "electronics",
                "title": "Acoustic Wireless Studio Headphones",
                "description": (
                    "Active noise-canceling over-ear Bluetooth headphones with 40-hour "
                    "battery life, plush memory foam cushions, and lossless USB-C audio."
                ),
                "price": Decimal("4499.00"),
                "discount_percent": 30,
                "target_gender": Product.TargetGender.UNISEX,
                "stock": 18,
                "image_url": "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80",
            },
            {
                "category_slug": "home-living",
                "title": "Nordic Ceramic Pour-Over Coffee Set",
                "description": (
                    "Hand-glazed stoneware dripper and carafe crafted for clean thermal "
                    "retention and balanced morning brews."
                ),
                "price": Decimal("1899.00"),
                "discount_percent": 15,
                "target_gender": Product.TargetGender.UNISEX,
                "stock": 25,
                "image_url": "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=800&q=80",
            },
            {
                "category_slug": "fashion",
                "title": "Heritage Canvas Commuter Backpack",
                "description": (
                    "Water-resistant waxed canvas backpack with padded 16-inch laptop "
                    "compartment, brass hardware, and ergonomic shoulder straps."
                ),
                "price": Decimal("2799.00"),
                "discount_percent": 0,
                "target_gender": Product.TargetGender.UNISEX,
                "stock": 14,
                "image_url": "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80",
            },
            {
                "category_slug": "electronics",
                "title": "Tactile Mechanical Keycap Keyboard",
                "description": (
                    "Compact 75% hot-swappable mechanical keyboard with anodized aluminum "
                    "frame, PBT double-shot keycaps, and tri-mode wireless connectivity."
                ),
                "price": Decimal("5999.00"),
                "discount_percent": 0,
                "target_gender": Product.TargetGender.UNISEX,
                "stock": 9,
                "image_url": "https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=800&q=80",
            },
            {
                "category_slug": "sports-fitness",
                "title": "Pro Cork & Natural Rubber Yoga Mat",
                "description": (
                    "High-grip antimicrobial cork surface bonded to 5mm natural tree "
                    "rubber base for joint stability during intense sessions."
                ),
                "price": Decimal("1599.00"),
                "discount_percent": 10,
                "target_gender": Product.TargetGender.UNISEX,
                "stock": 30,
                "image_url": "https://images.unsplash.com/photo-1592432678016-e910b452f9a2?auto=format&fit=crop&w=800&q=80",
            },
        ]

        created_count = 0
        for item in sample_products:
            category = Category.objects.filter(slug=item["category_slug"]).first()
            if not category:
                continue
            product, created = Product.objects.get_or_create(
                seller=seller,
                title=item["title"],
                defaults={
                    "category": category,
                    "description": item["description"],
                    "price": item["price"],
                    "discount_percent": item["discount_percent"],
                    "target_gender": item["target_gender"],
                    "stock": item["stock"],
                    "image_url": item["image_url"],
                    "is_active": True,
                },
            )
            if created:
                created_count += 1
            else:
                if (
                    product.discount_percent != item["discount_percent"]
                    or product.target_gender != item["target_gender"]
                ):
                    product.discount_percent = item["discount_percent"]
                    product.target_gender = item["target_gender"]
                    product.save(update_fields=["discount_percent", "target_gender"])

        SearchHistory.objects.get_or_create(
            user=customer, query="handbag", defaults={"search_count": 4}
        )
        SearchHistory.objects.get_or_create(
            user=customer, query="headphones", defaults={"search_count": 2}
        )
        SearchHistory.objects.get_or_create(
            user=male_customer, query="jacket", defaults={"search_count": 4}
        )
        SearchHistory.objects.get_or_create(
            user=male_customer, query="watch", defaults={"search_count": 3}
        )

        self.stdout.write(
            self.style.SUCCESS(
                f"Seed complete. Demo seller & customers ready, {created_count} new sample products added."
            )
        )
