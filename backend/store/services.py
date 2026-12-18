from datetime import timedelta
from decimal import Decimal, InvalidOperation
import re
import uuid

from django.db import transaction
from django.db.models import Case, F, IntegerField, Q, Value, When
from django.utils import timezone

from .models import CartItem, Order, OrderItem, OrderTrackingEvent, Product

ALLOWED_PRODUCT_SORTS = {
    "recommended": "-created_at",
    "newest": "-created_at",
    "price_asc": "price",
    "price_desc": "-price",
    "title": "title",
}

TRACKING_STAGE_TITLES = {
    OrderItem.ItemStatus.PENDING: "Order Placed & Confirmed",
    OrderItem.ItemStatus.PROCESSING: "Order Being Prepared",
    OrderItem.ItemStatus.PACKED: "Packed & Ready for Pickup",
    OrderItem.ItemStatus.SHIPPED: "Shipped & In Transit",
    OrderItem.ItemStatus.OUT_FOR_DELIVERY: "Out for Delivery",
    OrderItem.ItemStatus.DELIVERED: "Delivered Successfully",
    OrderItem.ItemStatus.CANCELLED: "Order Item Cancelled",
}

class StoreServiceError(Exception):
    def __init__(self, detail: str):
        super().__init__(detail)
        self.detail = detail

def apply_discount_and_gender_priority(
    queryset, preferred_gender: str | None, secondary_sort: str
):
    annotations = {
        "has_discount": Case(
            When(discount_percent__gt=0, then=Value(1)),
            default=Value(0),
            output_field=IntegerField(),
        )
    }
    order_fields = ["-has_discount", "-discount_percent"]

    if preferred_gender in ("male", "female"):
        annotations["gender_match"] = Case(
            When(target_gender=preferred_gender, then=Value(1)),
            default=Value(0),
            output_field=IntegerField(),
        )
        order_fields.append("-gender_match")

    order_fields.append(secondary_sort)
    return queryset.annotate(**annotations).order_by(*order_fields)

def _parse_price_bound(raw: str, label: str) -> Decimal | None:
    if not raw:
        return None
    try:
        parsed = Decimal(raw)
    except InvalidOperation:
        raise StoreServiceError(f"Invalid {label} value.")
    if parsed < 0:
        raise StoreServiceError(f"{label} cannot be negative.")
    return parsed

def build_public_product_feed(query_params, user):
    queryset = Product.objects.select_related("category", "seller").filter(is_active=True)

    gender_param = query_params.get("gender", "").strip().lower()
    if gender_param and gender_param not in ("male", "female", "unisex", "all"):
        raise StoreServiceError("Invalid gender filter value.")
    customer_gender = (
        getattr(user, "gender", "unspecified")
        if (user and user.is_authenticated and getattr(user, "role", None) == "customer")
        else "unspecified"
    )

    preferred_gender = None
    if gender_param in ("male", "female"):
        preferred_gender = gender_param
        queryset = queryset.filter(
            Q(target_gender=gender_param) | Q(target_gender=Product.TargetGender.UNISEX)
        )
    elif gender_param == "unisex":
        queryset = queryset.filter(target_gender=Product.TargetGender.UNISEX)
    elif gender_param == "all":
        if customer_gender in ("male", "female"):
            preferred_gender = customer_gender
    elif customer_gender in ("male", "female"):
        preferred_gender = customer_gender
        queryset = queryset.filter(
            Q(target_gender=customer_gender) | Q(target_gender=Product.TargetGender.UNISEX)
        )

    search = query_params.get("search", "").strip()[:100]
    if search:
        queryset = queryset.filter(
            Q(title__icontains=search)
            | Q(description__icontains=search)
            | Q(category__name__icontains=search)
            | Q(seller__store_name__icontains=search)
        )

    category_slug = query_params.get("category", "").strip()[:100]
    if category_slug:
        if not re.fullmatch(r"[a-zA-Z0-9_-]{1,100}", category_slug):
            raise StoreServiceError("Invalid category filter value.")
        queryset = queryset.filter(category__slug=category_slug)

    if query_params.get("discounted_only") == "true":
        queryset = queryset.filter(discount_percent__gt=0)

    min_price = _parse_price_bound(query_params.get("min_price", "").strip(), "min_price")
    if min_price is not None:
        queryset = queryset.filter(price__gte=min_price)

    max_price = _parse_price_bound(query_params.get("max_price", "").strip(), "max_price")
    if max_price is not None:
        queryset = queryset.filter(price__lte=max_price)

    if query_params.get("in_stock") == "true":
        queryset = queryset.filter(stock__gt=0)

    sort_key = query_params.get("sort", "recommended").strip()
    secondary_sort = ALLOWED_PRODUCT_SORTS.get(sort_key, "-created_at")
    ranked = apply_discount_and_gender_priority(queryset, preferred_gender, secondary_sort)
    return ranked[:100], preferred_gender

@transaction.atomic
def place_customer_order(customer, validated_data: dict) -> Order:
    cart_items = list(
        CartItem.objects.select_related("product", "product__seller").filter(customer=customer)
    )
    if not cart_items:
        raise StoreServiceError("Your cart is empty.")

    product_ids = [item.product_id for item in cart_items]
    locked_products = {
        p.id: p for p in Product.objects.select_for_update().filter(id__in=product_ids)
    }

    total_amount = Decimal("0.00")
    order_items_to_create = []

    for item in cart_items:
        product = locked_products.get(item.product_id)
        if product is None or not product.is_active:
            raise StoreServiceError(f"'{item.product.title}' is no longer available.")
        if item.quantity > product.stock:
            raise StoreServiceError(
                f"Insufficient stock for '{product.title}'. Available: {product.stock}."
            )

        unit_price = product.effective_price
        total_amount += unit_price * item.quantity
        order_items_to_create.append((product, item.quantity, unit_price))

    order = Order.objects.create(
        customer=customer,
        shipping_name=validated_data["shipping_name"].strip(),
        shipping_address=validated_data["shipping_address"].strip(),
        shipping_phone=validated_data["shipping_phone"].strip(),
        total_amount=total_amount,
        status=Order.Status.CONFIRMED,
    )

    default_eta = timezone.localdate() + timedelta(days=4)
    for product, qty, unit_price in order_items_to_create:
        Product.objects.filter(pk=product.pk).update(stock=F("stock") - qty)
        created_item = OrderItem.objects.create(
            order=order,
            product=product,
            seller=product.seller,
            product_title=product.title,
            unit_price=unit_price,
            quantity=qty,
            item_status=OrderItem.ItemStatus.PENDING,
            current_location="Seller Processing Center",
            estimated_delivery=default_eta,
        )
        seller_label = product.seller.store_name or product.seller.username
        OrderTrackingEvent.objects.create(
            order_item=created_item,
            status=OrderItem.ItemStatus.PENDING,
            title="Order Placed & Confirmed",
            location="Seller Processing Center",
            note=f"Order confirmed with {seller_label}. Preparing for dispatch.",
        )

    CartItem.objects.filter(customer=customer).delete()
    order.refresh_from_db()
    return order

@transaction.atomic
def update_order_item_tracking(item: OrderItem, data: dict, raw_data: dict) -> OrderItem:
    new_status = data["item_status"]
    item.item_status = new_status

    if "courier_name" in raw_data:
        item.courier_name = data["courier_name"].strip()
    if "tracking_number" in raw_data:
        item.tracking_number = data["tracking_number"].strip()
    if "current_location" in raw_data:
        item.current_location = data["current_location"].strip()
    if "estimated_delivery" in raw_data:
        item.estimated_delivery = data["estimated_delivery"]

    if new_status in (
        OrderItem.ItemStatus.PACKED,
        OrderItem.ItemStatus.SHIPPED,
        OrderItem.ItemStatus.OUT_FOR_DELIVERY,
        OrderItem.ItemStatus.DELIVERED,
    ):
        if not item.tracking_number:
            item.tracking_number = f"TRK-{uuid.uuid4().hex[:8].upper()}"
        if not item.courier_name:
            item.courier_name = "ShopSphere Express"

    if new_status == OrderItem.ItemStatus.DELIVERED and not item.current_location:
        item.current_location = "Delivered to Customer Address"

    item.save()

    custom_note = data.get("tracking_note", "").strip()
    if not custom_note:
        if item.courier_name and new_status == OrderItem.ItemStatus.SHIPPED:
            custom_note = (
                f"Dispatched with {item.courier_name} (Tracking: {item.tracking_number})."
            )
        elif new_status == OrderItem.ItemStatus.OUT_FOR_DELIVERY:
            custom_note = "Delivery partner is on the way to your address today."
        elif new_status == OrderItem.ItemStatus.DELIVERED:
            custom_note = "Package delivered and handed over."

    OrderTrackingEvent.objects.create(
        order_item=item,
        status=new_status,
        title=TRACKING_STAGE_TITLES.get(new_status, new_status),
        location=item.current_location,
        note=custom_note,
    )

    sibling_statuses = list(item.order.items.values_list("item_status", flat=True))
    if all(s == OrderItem.ItemStatus.DELIVERED for s in sibling_statuses):
        item.order.status = Order.Status.DELIVERED
    elif any(s == OrderItem.ItemStatus.OUT_FOR_DELIVERY for s in sibling_statuses):
        item.order.status = Order.Status.OUT_FOR_DELIVERY
    elif any(s == OrderItem.ItemStatus.SHIPPED for s in sibling_statuses):
        item.order.status = Order.Status.SHIPPED
    elif all(s == OrderItem.ItemStatus.CANCELLED for s in sibling_statuses):
        item.order.status = Order.Status.CANCELLED
    else:
        item.order.status = Order.Status.CONFIRMED
    item.order.save(update_fields=["status", "updated_at"])
    return item
