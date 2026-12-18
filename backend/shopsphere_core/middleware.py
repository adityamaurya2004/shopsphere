from django.conf import settings


def apply_no_store_headers(response):
    response["Cache-Control"] = "no-store, no-cache, must-revalidate, private"
    response["Pragma"] = "no-cache"
    response["Expires"] = "0"
    vary = response.get("Vary")
    if vary:
        vary_items = [item.strip() for item in vary.split(",") if item.strip()]
        if not any(item.lower() == "cookie" for item in vary_items):
            response["Vary"] = f"{vary}, Cookie"
    else:
        response["Vary"] = "Cookie"
    return response


class SensitiveNoCacheMiddleware:
    SENSITIVE_PREFIXES = (
        "/api/auth/",
        "/api/customer/",
        "/api/seller/",
        "/api/support/",
        "/admin/",
    )

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        path = request.path or ""
        is_sensitive_path = any(
            path.startswith(prefix) for prefix in self.SENSITIVE_PREFIXES
        )
        has_auth_context = bool(
            request.COOKIES.get(settings.ACCESS_COOKIE_NAME)
            or request.COOKIES.get(settings.SESSION_COOKIE_NAME)
            or getattr(getattr(request, "user", None), "is_authenticated", False)
        )
        if is_sensitive_path or (path.startswith("/api/products/") and has_auth_context):
            apply_no_store_headers(response)
        return response
