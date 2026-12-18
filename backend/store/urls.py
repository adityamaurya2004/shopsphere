from django.urls import path

from .views import (
    CartAddView,
    CartItemDetailView,
    CartView,
    CategoryListView,
    CustomerCheckoutView,
    CustomerDashboardView,
    CustomerOrderListView,
    CustomerSearchHistoryDetailView,
    CustomerSearchHistoryView,
    PublicProductDetailView,
    PublicProductListView,
    SellerCategoryCreateView,
    SellerDashboardView,
    SellerOrderListView,
    SellerOrderStatusUpdateView,
    SellerProductDetailView,
    SellerProductListCreateView,
    SupportTicketListCreateView,
)

urlpatterns = [
    path("categories/", CategoryListView.as_view(), name="category-list"),
    path("products/", PublicProductListView.as_view(), name="public-product-list"),
    path(
        "products/<int:pk>/",
        PublicProductDetailView.as_view(),
        name="public-product-detail",
    ),
    path(
        "customer/dashboard/",
        CustomerDashboardView.as_view(),
        name="customer-dashboard",
    ),
    path(
        "customer/search-history/",
        CustomerSearchHistoryView.as_view(),
        name="customer-search-history",
    ),
    path(
        "customer/search-history/<int:pk>/",
        CustomerSearchHistoryDetailView.as_view(),
        name="customer-search-history-detail",
    ),
    path("customer/cart/", CartView.as_view(), name="customer-cart"),
    path("customer/cart/add/", CartAddView.as_view(), name="customer-cart-add"),
    path(
        "customer/cart/<int:pk>/",
        CartItemDetailView.as_view(),
        name="customer-cart-item",
    ),
    path(
        "customer/orders/",
        CustomerOrderListView.as_view(),
        name="customer-orders",
    ),
    path(
        "customer/orders/checkout/",
        CustomerCheckoutView.as_view(),
        name="customer-checkout",
    ),
    path("seller/dashboard/", SellerDashboardView.as_view(), name="seller-dashboard"),
    path(
        "seller/categories/",
        SellerCategoryCreateView.as_view(),
        name="seller-category-create",
    ),
    path(
        "seller/products/",
        SellerProductListCreateView.as_view(),
        name="seller-product-list-create",
    ),
    path(
        "seller/products/<int:pk>/",
        SellerProductDetailView.as_view(),
        name="seller-product-detail",
    ),
    path("seller/orders/", SellerOrderListView.as_view(), name="seller-orders"),
    path(
        "seller/orders/<int:pk>/status/",
        SellerOrderStatusUpdateView.as_view(),
        name="seller-order-status",
    ),
    path(
        "support/tickets/",
        SupportTicketListCreateView.as_view(),
        name="support-tickets",
    ),
]

def fun():
    pass