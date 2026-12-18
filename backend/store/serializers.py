import os
import re
from decimal import Decimal
from urllib.parse import urlparse

from PIL import Image, UnidentifiedImageError
from rest_framework import serializers

from accounts.bot_guard import assert_safe_text

from .models import (
    CartItem,
    Category,
    Order,
    OrderItem,
    OrderTrackingEvent,
    Product,
    SearchHistory,
    SupportTicket,
)

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024

def _resolve_display_image(obj: Product, request=None) -> str:
    if obj.image:
        url = obj.image.url
        return request.build_absolute_uri(url) if request else url
    return obj.image_url or ""

class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ("id", "name", "slug", "description")
        read_only_fields = ("id", "slug")

    def validate_name(self, value: str) -> str:
        cleaned = assert_safe_text(" ".join(value.strip().split()), "category name")
        if len(cleaned) < 2 or len(cleaned) > 60:
            raise serializers.ValidationError(
                "Category name must be between 2 and 60 characters."
            )
        return cleaned

class PublicProductSerializer(serializers.ModelSerializer):

    category_name = serializers.CharField(source="category.name", read_only=True)
    category_slug = serializers.CharField(source="category.slug", read_only=True)
    seller_name = serializers.SerializerMethodField()
    display_image = serializers.SerializerMethodField()
    effective_price = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = (
            "id",
            "title",
            "slug",
            "description",
            "price",
            "discount_percent",
            "effective_price",
            "target_gender",
            "stock",
            "category",
            "category_name",
            "category_slug",
            "seller_name",
            "display_image",
            "is_active",
            "created_at",
        )

    def get_seller_name(self, obj: Product) -> str:
        return obj.seller.store_name or obj.seller.username

    def get_display_image(self, obj: Product) -> str:
        return _resolve_display_image(obj, self.context.get("request"))

    def get_effective_price(self, obj: Product) -> str:
        return f"{obj.effective_price:.2f}"

class SellerProductSerializer(serializers.ModelSerializer):

    category_name = serializers.CharField(source="category.name", read_only=True)
    display_image = serializers.SerializerMethodField(read_only=True)
    effective_price = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = Product
        fields = (
            "id",
            "title",
            "slug",
            "description",
            "price",
            "discount_percent",
            "effective_price",
            "target_gender",
            "stock",
            "category",
            "category_name",
            "image",
            "image_url",
            "display_image",
            "is_active",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "slug", "created_at", "updated_at")

    def get_display_image(self, obj: Product) -> str:
        return _resolve_display_image(obj, self.context.get("request"))

    def get_effective_price(self, obj: Product) -> str:
        return f"{obj.effective_price:.2f}"

    def validate_title(self, value: str) -> str:
        cleaned = assert_safe_text(value.strip(), "product title")
        if len(cleaned) < 3:
            raise serializers.ValidationError("Product title must be at least 3 characters.")
        return cleaned

    def validate_description(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 10:
            raise serializers.ValidationError(
                "Description must be at least 10 characters long."
            )
        return cleaned

    def validate_price(self, value: Decimal) -> Decimal:
        if value <= Decimal("0.00"):
            raise serializers.ValidationError("Price must be greater than zero.")
        if value > Decimal("9999999.99"):
            raise serializers.ValidationError("Price exceeds maximum allowed limit.")
        return value

    def validate_discount_percent(self, value: int) -> int:
        if value < 0 or value > 90:
            raise serializers.ValidationError("Discount must be between 0% and 90%.")
        return value

    def validate_stock(self, value: int) -> int:
        if value < 0 or value > 1_000_000:
            raise serializers.ValidationError("Stock must be between 0 and 1,000,000.")
        return value

    def validate_image_url(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            return ""
        parsed = urlparse(cleaned)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise serializers.ValidationError(
                "Image URL must be a valid http:// or https:// URL."
            )
        return cleaned

    def validate_image(self, uploaded_file):
        if uploaded_file is None:
            return None
        if uploaded_file.size > MAX_IMAGE_BYTES:
            raise serializers.ValidationError("Image file size cannot exceed 5 MB.")
        _, ext = os.path.splitext(uploaded_file.name.lower())
        if ext not in ALLOWED_IMAGE_EXTENSIONS:
            raise serializers.ValidationError(
                "Unsupported image extension. Allowed: .jpg, .jpeg, .png, .webp"
            )
        try:
            uploaded_file.seek(0)
            with Image.open(uploaded_file) as img:
                img.verify()
            uploaded_file.seek(0)
        except (UnidentifiedImageError, OSError, ValueError):
            raise serializers.ValidationError("Uploaded file is not a valid image.")
        return uploaded_file

class CartItemSerializer(serializers.ModelSerializer):
    product_id = serializers.IntegerField(source="product.id", read_only=True)
    title = serializers.CharField(source="product.title", read_only=True)
    original_price = serializers.DecimalField(
        source="product.price", max_digits=10, decimal_places=2, read_only=True
    )
    discount_percent = serializers.IntegerField(
        source="product.discount_percent", read_only=True
    )
    price = serializers.SerializerMethodField()
    stock = serializers.IntegerField(source="product.stock", read_only=True)
    seller_name = serializers.SerializerMethodField()
    display_image = serializers.SerializerMethodField()
    line_total = serializers.SerializerMethodField()

    class Meta:
        model = CartItem
        fields = (
            "id",
            "product_id",
            "title",
            "original_price",
            "discount_percent",
            "price",
            "stock",
            "quantity",
            "seller_name",
            "display_image",
            "line_total",
            "added_at",
        )

    def get_price(self, obj: CartItem) -> str:
        return f"{obj.product.effective_price:.2f}"

    def get_seller_name(self, obj: CartItem) -> str:
        return obj.product.seller.store_name or obj.product.seller.username

    def get_display_image(self, obj: CartItem) -> str:
        return _resolve_display_image(obj.product, self.context.get("request"))

    def get_line_total(self, obj: CartItem) -> str:
        return f"{(obj.product.effective_price * obj.quantity):.2f}"

class AddToCartSerializer(serializers.Serializer):
    product_id = serializers.IntegerField(min_value=1)
    quantity = serializers.IntegerField(min_value=1, max_value=99, default=1)

class UpdateCartItemSerializer(serializers.Serializer):
    quantity = serializers.IntegerField(min_value=0, max_value=99)

class CheckoutSerializer(serializers.Serializer):
    shipping_name = serializers.CharField(min_length=2, max_length=150)
    shipping_address = serializers.CharField(min_length=8, max_length=1000)
    shipping_phone = serializers.CharField(min_length=7, max_length=20)

    def validate_shipping_phone(self, value: str) -> str:
        cleaned = value.strip()
        if not re.fullmatch(r"[0-9+\-\s()]{7,20}", cleaned):
            raise serializers.ValidationError("Enter a valid contact phone number.")
        return cleaned

class OrderTrackingEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderTrackingEvent
        fields = ("id", "status", "title", "location", "note", "created_at")

class OrderItemCustomerSerializer(serializers.ModelSerializer):
    seller_name = serializers.SerializerMethodField()
    subtotal = serializers.SerializerMethodField()
    tracking_events = OrderTrackingEventSerializer(many=True, read_only=True)

    class Meta:
        model = OrderItem
        fields = (
            "id",
            "product_id",
            "product_title",
            "unit_price",
            "quantity",
            "subtotal",
            "item_status",
            "courier_name",
            "tracking_number",
            "current_location",
            "estimated_delivery",
            "updated_at",
            "seller_name",
            "tracking_events",
        )

    def get_seller_name(self, obj: OrderItem) -> str:
        return obj.seller.store_name or obj.seller.username

    def get_subtotal(self, obj: OrderItem) -> str:
        return f"{obj.subtotal:.2f}"

class OrderCustomerSerializer(serializers.ModelSerializer):
    items = OrderItemCustomerSerializer(many=True, read_only=True)

    class Meta:
        model = Order
        fields = (
            "id",
            "order_number",
            "shipping_name",
            "shipping_address",
            "shipping_phone",
            "total_amount",
            "status",
            "created_at",
            "items",
        )

class SellerOrderItemSerializer(serializers.ModelSerializer):

    order_number = serializers.CharField(source="order.order_number", read_only=True)
    order_created_at = serializers.DateTimeField(
        source="order.created_at", read_only=True
    )
    shipping_name = serializers.CharField(source="order.shipping_name", read_only=True)
    shipping_address = serializers.CharField(
        source="order.shipping_address", read_only=True
    )
    shipping_phone = serializers.CharField(
        source="order.shipping_phone", read_only=True
    )
    subtotal = serializers.SerializerMethodField()
    tracking_events = OrderTrackingEventSerializer(many=True, read_only=True)

    class Meta:
        model = OrderItem
        fields = (
            "id",
            "order_number",
            "order_created_at",
            "product_id",
            "product_title",
            "unit_price",
            "quantity",
            "subtotal",
            "item_status",
            "courier_name",
            "tracking_number",
            "current_location",
            "estimated_delivery",
            "updated_at",
            "shipping_name",
            "shipping_address",
            "shipping_phone",
            "tracking_events",
        )

    def get_subtotal(self, obj: OrderItem) -> str:
        return f"{obj.subtotal:.2f}"

class SellerOrderStatusSerializer(serializers.Serializer):
    item_status = serializers.ChoiceField(choices=OrderItem.ItemStatus.choices)
    courier_name = serializers.CharField(
        required=False, allow_blank=True, max_length=80, default=""
    )
    tracking_number = serializers.CharField(
        required=False, allow_blank=True, max_length=64, default=""
    )
    current_location = serializers.CharField(
        required=False, allow_blank=True, max_length=140, default=""
    )
    tracking_note = serializers.CharField(
        required=False, allow_blank=True, max_length=250, default=""
    )
    estimated_delivery = serializers.DateField(required=False, allow_null=True)

class SearchHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = SearchHistory
        fields = ("id", "query", "search_count", "last_searched_at")

class RecordSearchSerializer(serializers.Serializer):
    query = serializers.CharField(min_length=2, max_length=100)

    def validate_query(self, value: str) -> str:
        cleaned = assert_safe_text(" ".join(value.strip().split()), "search query")
        if len(cleaned) < 2:
            raise serializers.ValidationError("Search query must be at least 2 characters.")
        return cleaned

class SupportTicketCreateSerializer(serializers.ModelSerializer):
    contact_email = serializers.EmailField(required=False, allow_blank=True, max_length=254)
    order_number = serializers.CharField(required=False, allow_blank=True, max_length=32)

    class Meta:
        model = SupportTicket
        fields = (
            "contact_email",
            "category",
            "order_number",
            "subject",
            "message",
        )

    def validate_order_number(self, value: str) -> str:
        return assert_safe_text(value.strip(), "order number")

    def validate_subject(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 4:
            raise serializers.ValidationError("Subject must be at least 4 characters.")
        return cleaned

    def validate_message(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 10:
            raise serializers.ValidationError("Please provide at least 10 characters of detail.")
        return cleaned

class SupportTicketSerializer(serializers.ModelSerializer):
    class Meta:
        model = SupportTicket
        fields = (
            "id",
            "ticket_number",
            "contact_email",
            "category",
            "order_number",
            "subject",
            "message",
            "status",
            "created_at",
        )
