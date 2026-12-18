from django.contrib import admin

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

@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "slug")
    prepopulated_fields = {"slug": ("name",)}

@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "seller",
        "category",
        "target_gender",
        "price",
        "discount_percent",
        "stock",
        "is_active",
        "created_at",
    )
    list_filter = ("is_active", "target_gender", "category")
    search_fields = ("title", "description", "seller__username", "seller__store_name")

@admin.register(CartItem)
class CartItemAdmin(admin.ModelAdmin):
    list_display = ("customer", "product", "quantity", "added_at")

class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0
    readonly_fields = ("product", "seller", "product_title", "unit_price", "quantity")

@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ("order_number", "customer", "total_amount", "status", "created_at")
    list_filter = ("status",)
    inlines = [OrderItemInline]

@admin.register(OrderTrackingEvent)
class OrderTrackingEventAdmin(admin.ModelAdmin):
    list_display = ("order_item", "status", "title", "location", "created_at")
    list_filter = ("status",)

@admin.register(SearchHistory)
class SearchHistoryAdmin(admin.ModelAdmin):
    list_display = ("user", "query", "search_count", "last_searched_at")
    search_fields = ("user__username", "query")

@admin.register(SupportTicket)
class SupportTicketAdmin(admin.ModelAdmin):
    list_display = ("ticket_number", "contact_email", "category", "status", "created_at")
    list_filter = ("status", "category")
    search_fields = ("ticket_number", "contact_email", "subject")
