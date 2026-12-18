# ShopSphere — Secure Full-Stack E-Commerce Platform

ShopSphere is a full-stack e-commerce marketplace built with **Python / Django + Django REST Framework** (using Django's default **SQLite** database inside a Python **virtualenv**) and a **Next.js (App Router + TypeScript + Tailwind CSS)** frontend.

Security and strict role isolation are first-class priorities across every layer.

---

## Key Features & Security Architecture

1. **Strict Role-Based Access Control (RBAC) & Isolation**
   - **Unauthenticated Users:** Cannot access `/customer/dashboard`, `/seller/dashboard`, or any private API endpoints (Next.js middleware redirects to `/login`; Django returns `401 Unauthorized`).
   - **Sellers Cannot View Customer Dashboard:** Seller accounts attempting to open `/customer/dashboard` or call customer cart/order APIs are blocked (`/forbidden` + `403 Forbidden`).
   - **Customers Cannot View Seller Dashboard:** Customer accounts attempting to open `/seller/dashboard` or call seller product/order management APIs are blocked (`/forbidden` + `403 Forbidden`).
   - **Object-Level Ownership (`IsProductOwner`):** Sellers can edit or delete only the products they own.

2. **Single Unified Login, Dual Registration & Email Flows**
   - **Single Login (`/login`):** One login screen accepts username or email + password for both Customers and Sellers, verifies the hashed password and email verification status, and routes each user to `/customer/dashboard` or `/seller/dashboard`.
   - **Role-Choice Registration + Email Verification (`/register` & `/verify-email`):** Users explicitly choose **"Register as a Customer"** or **"Register as a Seller"**. Upon registration, ShopSphere dispatches a single-use HMAC-signed verification link to the user's email; accounts cannot sign in until email verification completes (with a resend option).
   - **Forgot & Reset Password (`/forgot-password` & `/reset-password`):** Both Customers and Sellers can request a single-use password reset email (with anti-enumeration neutral response), validate the cryptographic token, hash and save their new password, and automatically revoke prior sessions.

3. **Environment Configuration (`backend/.env`) & Password/Token Security**
   - `backend/.env` stores `DJANGO_SECRET_KEY`, `JWT_SIGNING_KEY`, `FRONTEND_URL`, and SMTP configuration (`python-dotenv`).
   - When `EMAIL_HOST_USER` and `EMAIL_HOST_PASSWORD` are blank in local development, Django automatically falls back to `console.EmailBackend` (printing verification and password-reset emails in the Django terminal). Filling SMTP credentials in `backend/.env` enables live SMTP email delivery automatically.
   - Passwords are never stored in plaintext. Django hashes every password with `PBKDF2PasswordHasher` (per-user salt + PBKDF2-HMAC-SHA256) and enforces `AUTH_PASSWORD_VALIDATORS` (minimum length 8, similarity, common password, and numeric checks).
   - Authentication uses **HttpOnly, SameSite=Lax JWT cookies** (`access_token` and `refresh_token`) via `djangorestframework-simplejwt` with **refresh token rotation and blacklisting on logout**.
   - Unsafe HTTP methods (`POST`, `PUT`, `PATCH`, `DELETE`) enforce **CSRF validation** (`X-CSRFToken` matched against `csrftoken` cookie).
   - Login (`15/minute`) and registration (`10/minute`) endpoints are rate-limited to mitigate brute-force attacks.

4. **Personalization, Discounts First, Search History & Support**
   - **Gender-Based Feed:** Customers choose their preference (`male`, `female`, or `unspecified`) at registration or in their dashboard profile. Logged-in customers automatically see products tailored to them (plus Unisex items) while remaining free to filter anytime.
   - **Discounts Always On Top:** Sellers can set `0% - 90%` discounts on listings; discounted items are always ranked at the top of the storefront, and cart/checkout automatically apply the discounted price.
   - **Frequent Searches:** Customer search queries are tracked in `SearchHistory` and surfaced as quick search chips + personalized product recommendations.
   - **Delivery Tracking (Flipkart / Meesho Style):** Sellers update delivery milestones (`Pending`, `Processing`, `Packed`, `Shipped`, `Out for Delivery`, `Delivered`), courier partner, AWB tracking number, hub location, and notes; Customers see a live 5-step progress tracker and chronological checkpoint timeline in My Orders.
   - **Help & Support (`/support`):** Integrated FAQ center and support ticket system (`POST/GET /api/support/tickets/`).

5. **SQL Injection, XSS & Upload Hardening**
   - **Zero raw SQL:** All database reads and writes use parameterized Django ORM queries (`Q`, `F`, `select_for_update()`, `get_object_or_404`).
   - **Allowlisted Sorting & Typed Validation:** Catalog sorting uses a strict allowlist map (`ALLOWED_PRODUCT_SORTS`), and prices/quantities are validated via DRF serializers (`DecimalField` / `IntegerField`).
   - **Atomic Checkout:** Stock verification and decrements run inside `@transaction.atomic` with `select_for_update()` row locks, and order totals are calculated exclusively server-side from database prices.
   - **Safe Image Uploads & URLs:** Product image uploads validate file extensions (`.jpg`, `.jpeg`, `.png`, `.webp`), size (`<= 5 MB`), verify image headers via Pillow, and store files under randomized UUID filenames. Optional external image URLs allow `http://` and `https://` schemes only.

---

## Tech Stack & Project Structure

```text
shop sphere/
├── backend/
│   ├── accounts/              # Custom User model, CookieJWTAuthentication, RBAC permissions, auth APIs
│   ├── store/                 # Category, Product, CartItem, Order, OrderItem, storefront/customer/seller APIs
│   ├── shopsphere_core/       # Django project settings, root URLs, safe exception handler
│   ├── venv/                  # Python virtualenv environment
│   ├── db.sqlite3             # Django default SQLite database
│   ├── requirements.txt       # Exact pip dependencies used by the backend
│   ├── .env                   # Local backend secrets & email configuration
│   ├── .env.example           # Environment configuration template
│   └── manage.py
├── frontend/
│   ├── app/
│   │   ├── page.tsx                 # Public marketplace storefront with search & filters
│   │   ├── login/page.tsx           # Single unified login page
│   │   ├── register/page.tsx        # Register as Customer or Register as Seller
│   │   ├── verify-email/page.tsx    # Email verification confirmation screen
│   │   ├── forgot-password/page.tsx # Request password reset email
│   │   ├── reset-password/page.tsx  # Reset password using signed token
│   │   ├── customer/dashboard/      # Protected Customer Dashboard (Cart, Checkout, Orders, Profile)
│   │   ├── seller/dashboard/        # Protected Seller Dashboard (List/Edit/Delete Products, Fulfillment)
│   │   └── forbidden/page.tsx       # 403 Role Isolation screen
│   ├── components/            # Navbar
│   ├── context/               # AuthContext
│   ├── lib/                   # CSRF-aware API client & TypeScript types
│   ├── middleware.ts          # Edge/Node JWT signature verification & route RBAC guard
│   ├── next.config.ts         # /api and /media proxy rewrites + HTTP security headers
│   └── package.json
└── README.md
```

---

## Backend Setup (Python + Django + Virtualenv + SQLite)

> **Note for Windows PowerShell:** If running `pip.exe` directly is blocked by Windows Application Control, always invoke pip via `python -m pip` inside the virtual environment as shown below.

1. **Navigate to `backend` and create/activate `virtualenv`:**
   ```powershell
   cd backend
   python -m virtualenv venv
   .\venv\Scripts\Activate.ps1
   ```
   *(On macOS/Linux: `python3 -m virtualenv venv && source venv/bin/activate`)*

2. **Install all dependencies from `requirements.txt`:**
   ```powershell
   python -m pip install -r requirements.txt
   ```

   **Included in `backend/requirements.txt`:**
   - `Django==6.1.4`
   - `djangorestframework==3.18.3`
   - `djangorestframework_simplejwt==5.5.1`
   - `django-cors-headers==4.9.0`
   - `pillow==13.0.0`
   - `PyJWT==2.15.1`
   - `python-dotenv==1.2.4`
   - `asgiref==3.14.0`, `sqlparse==0.6.1`, `tzdata==2026.6`

3. **Apply migrations (creates SQLite `db.sqlite3` & default categories):**
   ```powershell
   python manage.py migrate
   ```

4. **(Optional) Seed starter products and demo accounts:**
   ```powershell
   python manage.py seed_data
   ```

5. **Run backend tests (security, RBAC isolation, SQLi resistance, e-commerce flow):**
   ```powershell
   python manage.py test --verbosity=2
   ```

6. **Start the Django development server (`http://127.0.0.1:8000`):**
   ```powershell
   python manage.py runserver 8000
   ```

---

## Frontend Setup (Next.js)

1. **Open a second terminal and navigate to `frontend`:**
   ```powershell
   cd frontend
   npm install
   ```
   *(The `postinstall` script configures `@next/swc-wasm-nodejs` alongside pure-JS Tailwind CSS v3 so builds succeed cleanly even when Windows Application Control blocks native `.node` addons.)*

2. **Start the Next.js server:**
   - **Recommended (Fastest on Windows — precompiled pages load in <50ms):**
     ```powershell
     cd frontend
     npm install
     npm run build
     npm start
     ```
   - **Development mode (hot reload):**
     ```powershell
     npm run dev
     ```

Next.js proxies `/api/*` and `/media/*` directly to `http://127.0.0.1:8000` via native `rewrites()` in `next.config.ts`, keeping `HttpOnly` JWT and CSRF cookies same-origin on `http://localhost:3000`. Session expiration is enforced via `ACCESS_TOKEN_LIFETIME_MINUTES=30`, `REFRESH_TOKEN_LIFETIME_HOURS=24`, and `SESSION_IDLE_TIMEOUT_MINUTES=30` in `backend/.env`.

---

## API Overview

| Scope | Method & Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| Auth | `GET /api/auth/csrf/` | Public | Issues CSRF cookie & token |
| Auth | `POST /api/auth/register/` | Public | Register strictly as `customer` or `seller` & send verification email |
| Auth | `POST /api/auth/verify-email/` | Public | Validate single-use email verification token |
| Auth | `POST /api/auth/resend-verification/` | Public | Resend verification email (anti-enumeration) |
| Auth | `POST /api/auth/login/` | Public | Single login for verified users; sets HttpOnly cookies |
| Auth | `POST /api/auth/forgot-password/` | Public | Dispatch single-use password reset link |
| Auth | `POST /api/auth/reset-password/` | Public | Verify reset token, hash new password & revoke old sessions |
| Auth | `POST /api/auth/refresh/` | Public | Rotates & blacklists refresh JWT cookie |
| Auth | `POST /api/auth/logout/` | Public | Blacklists refresh token & clears cookies |
| Auth | `GET, PATCH /api/auth/me/` | Authenticated | Read or update safe profile fields |
| Storefront | `GET /api/categories/` | Public | List product categories |
| Storefront | `GET /api/products/` | Public | Search, filter, and sort active products |
| Storefront | `GET /api/products/<id>/` | Public | View active product details |
| Customer | `GET /api/customer/dashboard/` | **Customer Only** | Customer KPIs & recent orders (`403` for sellers) |
| Customer | `GET, POST /api/customer/search-history/` | **Customer Only** | Frequent searches & search-based recommendations |
| Customer | `DELETE /api/customer/search-history/<id>/` | **Customer Only** | Remove a saved search term |
| Customer | `GET /api/customer/cart/` | **Customer Only** | View cart & discounted subtotal |
| Customer | `POST /api/customer/cart/add/` | **Customer Only** | Add product to cart |
| Customer | `PATCH, DELETE /api/customer/cart/<id>/` | **Customer Only** | Update quantity or remove item |
| Customer | `GET /api/customer/orders/` | **Customer Only** | View customer order history |
| Customer | `POST /api/customer/orders/checkout/` | **Customer Only** | Atomic checkout with stock locking |
| Seller | `GET /api/seller/dashboard/` | **Seller Only** | Seller revenue, units sold, low-stock KPIs (`403` for customers) |
| Seller | `POST /api/seller/categories/` | **Seller Only** | Create a new product category |
| Seller | `GET, POST /api/seller/products/` | **Seller Only** | List own products or publish a new listing |
| Seller | `GET, PATCH, DELETE /api/seller/products/<id>/` | **Seller Owner Only** | Edit or delete/archive own product |
| Seller | `GET /api/seller/orders/` | **Seller Only** | View incoming orders for own products |
| Seller | `PATCH /api/seller/orders/<id>/status/` | **Seller Owner Only** | Update fulfillment status |
| Support | `GET, POST /api/support/tickets/` | Public `POST` / Auth `GET` | Submit Help & Support request or view own tickets |

---

## Optional Demo Accounts (created by `seed_data`)

You can register brand-new Seller and Customer accounts from `/register`, or test immediately with these seeded accounts:

| Role | Username | Email | Password |
| :--- | :--- | :--- | :--- |
| **Seller** | `demo_seller` | `seller@shopsphere.local` | `SellerPass@2026` |
| **Customer (Female)** | `demo_customer` | `customer@shopsphere.local` | `CustomerPass@2026` |
| **Customer (Male)** | `demo_male_customer` | `male.customer@shopsphere.local` | `CustomerPass@2026` |
# shopsphere
# shopsphere
# shopsphere
