"""Data migration to seed default e-commerce product categories."""

from django.db import migrations


DEFAULT_CATEGORIES = [
    ("Electronics", "electronics", "Gadgets, audio, laptops, and smart devices."),
    ("Fashion", "fashion", "Apparel, footwear, and everyday essentials."),
    ("Home & Living", "home-living", "Decor, kitchenware, lighting, and furniture."),
    ("Books", "books", "Fiction, technical books, and stationery."),
    ("Accessories", "accessories", "Bags, watches, eyewear, and everyday carry."),
    ("Sports & Fitness", "sports-fitness", "Training gear, yoga mats, and outdoor kit."),
]


def seed_categories(apps, schema_editor):
    Category = apps.get_model("store", "Category")
    for name, slug, description in DEFAULT_CATEGORIES:
        Category.objects.get_or_create(
            slug=slug,
            defaults={"name": name, "description": description},
        )


def unseed_categories(apps, schema_editor):
    Category = apps.get_model("store", "Category")
    slugs = [slug for _, slug, _ in DEFAULT_CATEGORIES]
    Category.objects.filter(slug__in=slugs).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("store", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(seed_categories, reverse_code=unseed_categories),
    ]
