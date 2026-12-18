from decimal import Decimal

from django.db.models import F, ProtectedError, Q
from django.shortcuts import get_object_or_404
from django.utils.text import slugify
from rest_framework import permissions, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from accounts.authentication import OptionalCookieJWTAuthentication
from accounts.permissions import IsCustomer, IsProductOwner, IsSeller
from accounts.serializers import UserProfileSerializer

from .models import (
    CartItem,
    Category,
    Order,
    OrderItem,
    Product,
    SearchHistory,
    SupportTicket,
)
from .serializers import (
    AddToCartSerializer,
    CartItemSerializer,
    CategorySerializer,
    CheckoutSerializer,
    OrderCustomerSerializer,
    PublicProductSerializer,
    RecordSearchSerializer,
    SearchHistorySerializer,
    SellerOrderItemSerializer,
    SellerOrderStatusSerializer,
    SellerProductSerializer,
    SupportTicketCreateSerializer,
    SupportTicketSerializer,
    UpdateCartItemSerializer,
)
from .services import (
    StoreServiceError,
    apply_discount_and_gender_priority,
    build_public_product_feed,
    place_customer_order,
    update_order_item_tracking,
)

class CategoryListView(APIView):
    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()

    def get(self, request):
        categories = Category.objects.all()
        return Response(
            {"categories": CategorySerializer(categories, many=True).data},
            status=status.HTTP_200_OK,
        )

class SellerCategoryCreateView(APIView):
    permission_classes = (permissions.IsAuthenticated, IsSeller)

    def post(self, request):
        serializer = CategorySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        name = serializer.validated_data["name"]
        slug = slugify(name) or "category"

        existing = Category.objects.filter(
            Q(name__iexact=name) | Q(slug__iexact=slug)
        ).first()
        if existing is not None:
            return Response(
                {
                    "message": "Category selected.",
                    "category": CategorySerializer(existing).data,
                },
                status=status.HTTP_200_OK,
            )

        category = Category.objects.create(
            name=name,
            slug=slug,
            description=serializer.validated_data.get("description", ""),
        )
        return Response(
            {
                "message": "Category created.",
                "category": CategorySerializer(category).data,
            },
            status=status.HTTP_201_CREATED,
        )

class PublicProductListView(APIView):
    permission_classes = (permissions.AllowAny,)
    authentication_classes = (OptionalCookieJWTAuthentication,)

    def get(self, request):
        if (
            request.user
            and request.user.is_authenticated
            and not request.user.is_email_verified
        ):
            return Response(
                {
                    "detail": "Please verify your email ID.",
                    "requires_email_verification": True,
                },
                status=status.HTTP_403_FORBIDDEN,
            )
        try:
            products, preferred_gender = build_public_product_feed(
                request.query_params, request.user
            )
        except StoreServiceError as exc:
            return Response({"detail": exc.detail}, status=status.HTTP_400_BAD_REQUEST)

        serializer = PublicProductSerializer(
            products, many=True, context={"request": request}
        )
        return Response(
            {
                "products": serializer.data,
                "personalized_gender": preferred_gender,
            },
            status=status.HTTP_200_OK,
        )

class PublicProductDetailView(APIView):
    permission_classes = (permissions.AllowAny,)
    authentication_classes = (OptionalCookieJWTAuthentication,)

    def get(self, request, pk: int):
        if (
            request.user
            and request.user.is_authenticated
            and not request.user.is_email_verified
        ):
            return Response(
                {
                    "detail": "Please verify your email ID.",
                    "requires_email_verification": True,
                },
                status=status.HTTP_403_FORBIDDEN,
            )
        product = get_object_or_404(
            Product.objects.select_related("category", "seller"),
            pk=pk,
            is_active=True,
        )
        return Response(
            {
                "product": PublicProductSerializer(
                    product, context={"request": request}
                ).data
            },
            status=status.HTTP_200_OK,
        )

class CustomerSearchHistoryView(APIView):
    permission_classes = (permissions.IsAuthenticated, IsCustomer)

    def get(self, request):
        frequent = SearchHistory.objects.filter(user=request.user).order_by(
            "-search_count", "-last_searched_at"
        )[:8]
        recent = SearchHistory.objects.filter(user=request.user).order_by(
            "-last_searched_at"
        )[:6]

        top_terms = [item.query for item in frequent[:4]]
        recommended = []
        if top_terms:
            query_filter = Q()
            for term in top_terms:
                query_filter |= (
                    Q(title__icontains=term)
                    | Q(description__icontains=term)
                    | Q(category__name__icontains=term)
                )
            qs = (
                Product.objects.select_related("category", "seller")
                .filter(is_active=True)
                .filter(query_filter)
            )
            cust_gender = getattr(request.user, "gender", "unspecified")
            if cust_gender in ("male", "female"):
                qs = qs.filter(
                    Q(target_gender=cust_gender)
                    | Q(target_gender=Product.TargetGender.UNISEX)
                )
            qs = apply_discount_and_gender_priority(
                qs, cust_gender if cust_gender in ("male", "female") else None, "-created_at"
            )
            recommended = PublicProductSerializer(
                qs[:8], many=True, context={"request": request}
            ).data

        return Response(
            {
                "frequent_searches": SearchHistorySerializer(frequent, many=True).data,
                "recent_searches": SearchHistorySerializer(recent, many=True).data,
                "recommended_products": recommended,
            },
            status=status.HTTP_200_OK,
        )

    def post(self, request):
        serializer = RecordSearchSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        normalized = serializer.validated_data["query"].lower()

        entry, created = SearchHistory.objects.get_or_create(
            user=request.user,
            query=normalized,
            defaults={"search_count": 1},
        )
        if not created:
            SearchHistory.objects.filter(pk=entry.pk).update(
                search_count=F("search_count") + 1
            )
            entry.refresh_from_db()

        return Response(
            {"search": SearchHistorySerializer(entry).data},
            status=status.HTTP_200_OK,
        )

class CustomerSearchHistoryDetailView(APIView):
    permission_classes = (permissions.IsAuthenticated, IsCustomer)

    def delete(self, request, pk: int):
        entry = get_object_or_404(SearchHistory, pk=pk, user=request.user)
        entry.delete()
        return Response({"message": "Search term removed."}, status=status.HTTP_200_OK)

class CustomerDashboardView(APIView):
    permission_classes = (permissions.IsAuthenticated, IsCustomer)

    def get(self, request):
        orders = list(
            Order.objects.filter(customer=request.user).prefetch_related(
                "items__seller", "items__tracking_events"
            )
        )
        cart_items = list(
            CartItem.objects.filter(customer=request.user).select_related(
                "product", "product__seller"
            )
        )
        total_spent = sum(
            (o.total_amount for o in orders if o.status != Order.Status.CANCELLED),
            Decimal("0.00"),
        )
        cart_count = sum(item.quantity for item in cart_items)
        cart_subtotal = sum(
            (item.product.effective_price * item.quantity for item in cart_items),
            Decimal("0.00"),
        )
        pending_orders = sum(
            1
            for o in orders
            if o.status in (Order.Status.PENDING, Order.Status.CONFIRMED)
        )

        return Response(
            {
                "user": UserProfileSerializer(request.user).data,
                "stats": {
                    "total_orders": len(orders),
                    "total_spent": f"{total_spent:.2f}",
                    "cart_items_count": cart_count,
                    "pending_orders": pending_orders,
                },
                "cart_items": CartItemSerializer(
                    cart_items, many=True, context={"request": request}
                ).data,
                "cart_subtotal": f"{cart_subtotal:.2f}",
                "recent_orders": OrderCustomerSerializer(orders[:10], many=True).data,
                "orders": OrderCustomerSerializer(orders, many=True).data,
            },
            status=status.HTTP_200_OK,
        )

class CartView(APIView):
    permission_classes = (permissions.IsAuthenticated, IsCustomer)

    def get(self, request):
        items = CartItem.objects.filter(customer=request.user).select_related(
            "product__seller"
        )
        subtotal = sum(
            (item.product.effective_price * item.quantity for item in items),
            Decimal("0.00"),
        )
        return Response(
            {
                "items": CartItemSerializer(
                    items, many=True, context={"request": request}
                ).data,
                "subtotal": f"{subtotal:.2f}",
                "total_quantity": sum(item.quantity for item in items),
            },
            status=status.HTTP_200_OK,
        )

class CartAddView(APIView):
    permission_classes = (permissions.IsAuthenticated, IsCustomer)

    def post(self, request):
        serializer = AddToCartSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        product_id = serializer.validated_data["product_id"]
        quantity = serializer.validated_data["quantity"]

        product = get_object_or_404(Product, pk=product_id, is_active=True)
        if product.stock < 1:
            return Response(
                {"detail": "This product is currently out of stock."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        cart_item, created = CartItem.objects.get_or_create(
            customer=request.user,
            product=product,
            defaults={"quantity": quantity},
        )
        new_quantity = quantity if created else cart_item.quantity + quantity
        if new_quantity > product.stock:
            return Response(
                {
                    "detail": f"Only {product.stock} unit(s) available in stock for this product."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        if new_quantity > 99:
            return Response(
                {"detail": "Maximum 99 units per item allowed in cart."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not created:
            cart_item.quantity = new_quantity
            cart_item.save(update_fields=["quantity"])

        return Response(
            {
                "message": "Added to cart.",
                "item": CartItemSerializer(cart_item, context={"request": request}).data,
            },
            status=status.HTTP_200_OK,
        )

class CartItemDetailView(APIView):
    permission_classes = (permissions.IsAuthenticated, IsCustomer)

    def patch(self, request, pk: int):
        cart_item = get_object_or_404(
            CartItem.objects.select_related("product"),
            pk=pk,
            customer=request.user,
        )
        serializer = UpdateCartItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        qty = serializer.validated_data["quantity"]

        if qty == 0:
            cart_item.delete()
            return Response({"message": "Item removed from cart."}, status=status.HTTP_200_OK)

        if qty > cart_item.product.stock:
            return Response(
                {"detail": f"Only {cart_item.product.stock} unit(s) available."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        cart_item.quantity = qty
        cart_item.save(update_fields=["quantity"])
        return Response(
            {"item": CartItemSerializer(cart_item, context={"request": request}).data},
            status=status.HTTP_200_OK,
        )

    def delete(self, request, pk: int):
        cart_item = get_object_or_404(CartItem, pk=pk, customer=request.user)
        cart_item.delete()
        return Response({"message": "Item removed from cart."}, status=status.HTTP_200_OK)

class CustomerOrderListView(APIView):
    permission_classes = (permissions.IsAuthenticated, IsCustomer)

    def get(self, request):
        orders = Order.objects.filter(customer=request.user).prefetch_related(
            "items__seller", "items__tracking_events"
        )
        return Response(
            {"orders": OrderCustomerSerializer(orders, many=True).data},
            status=status.HTTP_200_OK,
        )

class CustomerCheckoutView(APIView):
    permission_classes = (permissions.IsAuthenticated, IsCustomer)

    def post(self, request):
        serializer = CheckoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            order = place_customer_order(request.user, serializer.validated_data)
        except StoreServiceError as exc:
            return Response({"detail": exc.detail}, status=status.HTTP_400_BAD_REQUEST)

        return Response(
            {
                "message": "Order placed successfully.",
                "order": OrderCustomerSerializer(order).data,
            },
            status=status.HTTP_201_CREATED,
        )

class SellerDashboardView(APIView):
    permission_classes = (permissions.IsAuthenticated, IsSeller)

    def get(self, request):
        products = list(
            Product.objects.filter(seller=request.user).select_related("category")
        )
        sold_items = list(
            OrderItem.objects.filter(seller=request.user)
            .select_related("order")
            .prefetch_related("tracking_events")
            .order_by("-order__created_at", "-id")
        )
        categories = list(Category.objects.all())

        total_revenue = Decimal("0.00")
        total_units_sold = 0
        pending_fulfillments = 0
        for item in sold_items:
            if item.item_status != OrderItem.ItemStatus.CANCELLED:
                total_revenue += item.unit_price * item.quantity
                total_units_sold += item.quantity
            if item.item_status in (
                OrderItem.ItemStatus.PENDING,
                OrderItem.ItemStatus.PROCESSING,
            ):
                pending_fulfillments += 1

        active_products = sum(1 for p in products if p.is_active)
        low_stock_products = sum(1 for p in products if p.is_active and p.stock <= 5)

        return Response(
            {
                "user": UserProfileSerializer(request.user).data,
                "stats": {
                    "total_products": len(products),
                    "active_products": active_products,
                    "low_stock_products": low_stock_products,
                    "total_units_sold": total_units_sold,
                    "total_revenue": f"{total_revenue:.2f}",
                    "pending_fulfillments": pending_fulfillments,
                },
                "categories": CategorySerializer(categories, many=True).data,
                "products": SellerProductSerializer(
                    products, many=True, context={"request": request}
                ).data,
                "order_items": SellerOrderItemSerializer(sold_items, many=True).data,
                "recent_orders": SellerOrderItemSerializer(
                    sold_items[:10], many=True
                ).data,
            },
            status=status.HTTP_200_OK,
        )

class SellerProductListCreateView(APIView):
    permission_classes = (permissions.IsAuthenticated, IsSeller)
    parser_classes = (MultiPartParser, FormParser, JSONParser)

    def get(self, request):
        products = Product.objects.filter(seller=request.user).select_related("category")
        return Response(
            {
                "products": SellerProductSerializer(
                    products, many=True, context={"request": request}
                ).data
            },
            status=status.HTTP_200_OK,
        )

    def post(self, request):
        serializer = SellerProductSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        product = serializer.save(seller=request.user)
        return Response(
            {
                "message": "Product listed successfully.",
                "product": SellerProductSerializer(
                    product, context={"request": request}
                ).data,
            },
            status=status.HTTP_201_CREATED,
        )

class SellerProductDetailView(APIView):
    permission_classes = (permissions.IsAuthenticated, IsSeller, IsProductOwner)
    parser_classes = (MultiPartParser, FormParser, JSONParser)

    def get_object(self, request, pk: int) -> Product:
        product = get_object_or_404(Product, pk=pk)
        self.check_object_permissions(request, product)
        return product

    def get(self, request, pk: int):
        product = self.get_object(request, pk)
        return Response(
            {
                "product": SellerProductSerializer(
                    product, context={"request": request}
                ).data
            },
            status=status.HTTP_200_OK,
        )

    def patch(self, request, pk: int):
        product = self.get_object(request, pk)
        serializer = SellerProductSerializer(
            product, data=request.data, partial=True, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(
            {
                "message": "Product updated successfully.",
                "product": serializer.data,
            },
            status=status.HTTP_200_OK,
        )

    def delete(self, request, pk: int):
        product = self.get_object(request, pk)
        try:
            product.delete()
            return Response(
                {"message": "Product deleted permanently."},
                status=status.HTTP_200_OK,
            )
        except ProtectedError:
            product.is_active = False
            product.save(update_fields=["is_active"])
            return Response(
                {
                    "message": (
                        "Product has existing order history, so it was deactivated "
                        "and hidden from the storefront."
                    ),
                    "archived": True,
                },
                status=status.HTTP_200_OK,
            )

class SellerOrderListView(APIView):
    permission_classes = (permissions.IsAuthenticated, IsSeller)

    def get(self, request):
        items = (
            OrderItem.objects.filter(seller=request.user)
            .select_related("order")
            .prefetch_related("tracking_events")
            .order_by("-order__created_at", "-id")
        )
        return Response(
            {"order_items": SellerOrderItemSerializer(items, many=True).data},
            status=status.HTTP_200_OK,
        )

class SellerOrderStatusUpdateView(APIView):
    permission_classes = (permissions.IsAuthenticated, IsSeller)

    def patch(self, request, pk: int):
        item = get_object_or_404(
            OrderItem.objects.select_related("order"), pk=pk, seller=request.user
        )
        serializer = SellerOrderStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        updated_item = update_order_item_tracking(
            item, serializer.validated_data, request.data
        )
        return Response(
            {
                "message": "Delivery tracking updated.",
                "order_item": SellerOrderItemSerializer(updated_item).data,
            },
            status=status.HTTP_200_OK,
        )

class SupportTicketListCreateView(APIView):
    authentication_classes = (OptionalCookieJWTAuthentication,)
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth_email"

    def get_permissions(self):
        if self.request.method == "POST":
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def get(self, request):
        if not request.user.is_email_verified:
            return Response(
                {
                    "detail": "Please verify your email ID.",
                    "requires_email_verification": True,
                },
                status=status.HTTP_403_FORBIDDEN,
            )
        tickets = SupportTicket.objects.filter(user=request.user)
        return Response(
            {"tickets": SupportTicketSerializer(tickets, many=True).data},
            status=status.HTTP_200_OK,
        )

    def post(self, request):
        serializer = SupportTicketCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = request.user if (request.user and request.user.is_authenticated) else None
        contact_email = serializer.validated_data.get("contact_email", "").strip()
        if not contact_email and user is not None:
            contact_email = user.email
        if not contact_email:
            return Response(
                {"contact_email": ["Please provide an email address so we can reply."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        ticket = SupportTicket.objects.create(
            user=user,
            contact_email=contact_email.lower(),
            category=serializer.validated_data["category"],
            order_number=serializer.validated_data.get("order_number", "").strip(),
            subject=serializer.validated_data["subject"],
            message=serializer.validated_data["message"],
        )
        return Response(
            {
                "message": f"Support request {ticket.ticket_number} submitted. Our team will respond shortly.",
                "ticket": SupportTicketSerializer(ticket).data,
            },
            status=status.HTTP_201_CREATED,
        )
