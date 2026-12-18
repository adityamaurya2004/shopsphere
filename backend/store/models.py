import os
import uuid
from decimal import Decimal, ROUND_HALF_UP
from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils.text import slugify

def product_image_upload_path(instance, filename: str) -> str:
    _, ext = os.path.splitext(filename.lower())
    safe_ext = ext if ext in {".jpg", ".jpeg", ".png", ".webp"} else ".jpg"
    return f"products/{uuid.uuid4().hex}{safe_ext}"

class Category(models.Model):
    name = models.CharField(max_length=80, unique=True)
    slug = models.SlugField(max_length=100, unique=True)
    description = models.CharField(max_length=250, blank=True, default="")

    class Meta:
        verbose_name_plural = "Categories"
        ordering = ["name"]

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.name

class Product(models.Model):
    class TargetGender(models.TextChoices):
        UNISEX = "unisex", "All / Unisex"
        MALE = "male", "Men / Male"
        FEMALE = "female", "Women / Female"

    seller = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="products",
    )
    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name="products",
    )
    title = models.CharField(max_length=180)
    slug = models.SlugField(max_length=220, unique=True, blank=True)
    description = models.TextField(max_length=4000)
    price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.01"))],
    )
    discount_percent = models.PositiveSmallIntegerField(
        default=0,
        validators=[MaxValueValidator(90)],
        db_index=True,
    )
    target_gender = models.CharField(
        max_length=20,
        choices=TargetGender.choices,
        default=TargetGender.UNISEX,
        db_index=True,
    )
    stock = models.PositiveIntegerField(default=0)
    image = models.ImageField(
        upload_to=product_image_upload_path, blank=True, null=True
    )
    image_url = models.URLField(max_length=500, blank=True, default="")
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-discount_percent", "-created_at"]
        indexes = [
            models.Index(fields=["is_active", "-discount_percent", "-created_at"]),
            models.Index(fields=["target_gender", "is_active"]),
            models.Index(fields=["seller", "-created_at"]),
        ]

    @property
    def effective_price(self) -> Decimal:
        if self.discount_percent <= 0:
            return self.price
        factor = (Decimal("100") - Decimal(self.discount_percent)) / Decimal("100")
        return (self.price * factor).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.title)[:180] or "product"
            self.slug = f"{base}-{uuid.uuid4().hex[:8]}"
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.title

class CartItem(models.Model):
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="cart_items",
    )
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="cart_items",
    )
    quantity = models.PositiveIntegerField(default=1, validators=[MinValueValidator(1)])
    added_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["customer", "product"],
                name="unique_customer_product_cart",
            )
        ]
        ordering = ["-added_at"]

    def __str__(self) -> str:
        return f"{self.customer.username} - {self.product.title} x{self.quantity}"

class Order(models.Model):
    class Status(models.TextChoices):
        PENDING = "Pending", "Pending"
        CONFIRMED = "Confirmed", "Confirmed"
        SHIPPED = "Shipped", "Shipped"
        OUT_FOR_DELIVERY = "Out for Delivery", "Out for Delivery"
        DELIVERED = "Delivered", "Delivered"
        CANCELLED = "Cancelled", "Cancelled"

    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="orders",
    )
    order_number = models.CharField(max_length=32, unique=True, blank=True)
    shipping_name = models.CharField(max_length=150)
    shipping_address = models.TextField(max_length=1000)
    shipping_phone = models.CharField(max_length=20)
    total_amount = models.DecimalField(max_digits=12, decimal_places=2)
    status = models.CharField(
        max_length=24, choices=Status.choices, default=Status.PENDING
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if not self.order_number:
            self.order_number = f"SS-{uuid.uuid4().hex[:10].upper()}"
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.order_number} ({self.customer.username})"

class OrderItem(models.Model):
    class ItemStatus(models.TextChoices):
        PENDING = "Pending", "Order Placed"
        PROCESSING = "Processing", "Processing"
        PACKED = "Packed", "Packed"
        SHIPPED = "Shipped", "Shipped"
        OUT_FOR_DELIVERY = "Out for Delivery", "Out for Delivery"
        DELIVERED = "Delivered", "Delivered"
        CANCELLED = "Cancelled", "Cancelled"

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(
        Product, on_delete=models.PROTECT, related_name="order_items"
    )
    seller = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="sold_items",
    )
    product_title = models.CharField(max_length=180)
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    quantity = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    item_status = models.CharField(
        max_length=24, choices=ItemStatus.choices, default=ItemStatus.PENDING
    )
    courier_name = models.CharField(max_length=80, blank=True, default="")
    tracking_number = models.CharField(max_length=64, blank=True, default="")
    current_location = models.CharField(max_length=140, blank=True, default="")
    estimated_delivery = models.DateField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["id"]

    @property
    def subtotal(self) -> Decimal:
        return self.unit_price * self.quantity

    def __str__(self) -> str:
        return f"{self.order.order_number}: {self.product_title} x{self.quantity}"

class OrderTrackingEvent(models.Model):

    order_item = models.ForeignKey(
        OrderItem, on_delete=models.CASCADE, related_name="tracking_events"
    )
    status = models.CharField(max_length=30)
    title = models.CharField(max_length=120)
    location = models.CharField(max_length=140, blank=True, default="")
    note = models.CharField(max_length=250, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self) -> str:
        return f"{self.order_item_id} - {self.status}: {self.title}"

class SearchHistory(models.Model):

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="search_history",
    )
    query = models.CharField(max_length=100)
    search_count = models.PositiveIntegerField(default=1)
    last_searched_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user", "query"],
                name="unique_user_search_query",
            )
        ]
        ordering = ["-search_count", "-last_searched_at"]

    def __str__(self) -> str:
        return f"{self.user.username}: {self.query} ({self.search_count})"

class SupportTicket(models.Model):

    class TicketCategory(models.TextChoices):
        ORDER = "Order & Delivery", "Order & Delivery"
        RETURN = "Returns & Refunds", "Returns & Refunds"
        ACCOUNT = "Account & Login", "Account & Login"
        PRODUCT = "Product Inquiry", "Product Inquiry"
        SELLER = "Seller Support", "Seller Support"
        OTHER = "Other", "Other"

    class Status(models.TextChoices):
        OPEN = "Open", "Open"
        IN_PROGRESS = "In Progress", "In Progress"
        RESOLVED = "Resolved", "Resolved"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="support_tickets",
    )
    ticket_number = models.CharField(max_length=24, unique=True, blank=True)
    contact_email = models.EmailField(max_length=254)
    category = models.CharField(
        max_length=40,
        choices=TicketCategory.choices,
        default=TicketCategory.ORDER,
    )
    order_number = models.CharField(max_length=32, blank=True, default="")
    subject = models.CharField(max_length=160)
    message = models.TextField(max_length=3000)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.OPEN,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if not self.ticket_number:
            self.ticket_number = f"SUP-{uuid.uuid4().hex[:8].upper()}"
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.ticket_number} - {self.subject}"
