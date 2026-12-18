from rest_framework.permissions import BasePermission

class IsCustomer(BasePermission):

    message = "Access denied. Only verified customer accounts can access this resource."

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and getattr(user, "is_email_verified", False)
            and getattr(user, "role", None) == "customer"
        )

class IsSeller(BasePermission):

    message = "Access denied. Only verified seller accounts can access this resource."

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and getattr(user, "is_email_verified", False)
            and getattr(user, "role", None) == "seller"
        )

class IsProductOwner(BasePermission):

    message = "Access denied. You do not own this product."

    def has_object_permission(self, request, view, obj) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and getattr(request.user, "is_email_verified", False)
            and getattr(request.user, "role", None) == "seller"
            and obj.seller_id == request.user.id
        )
