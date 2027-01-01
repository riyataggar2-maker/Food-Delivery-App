# Online Food Delivery Platform

Spring Boot 3 (Java 17) + MySQL 8 + JWT security, with a plain HTML/CSS/JavaScript frontend served by the same app.

## Run it

1. Install JDK 17+, Maven 3.9+ and MySQL 8.
2. Set your database credentials (defaults are `root` / `root` on `localhost:3306`):
   ```bash
   export DB_USERNAME=root
   export DB_PASSWORD=your_password
   export JWT_SECRET="a-long-random-string-of-at-least-32-characters"
   ```
3. Start the app (the `food_delivery` database and all tables are created automatically):
   ```bash
   mvn spring-boot:run
   ```
4. Open <http://localhost:8080>.

Prefer to create the tables yourself? Run `src/main/resources/db/schema.sql`, then set
`spring.jpa.hibernate.ddl-auto=validate`.

## Demo accounts (created on first start)

| Role            | Email               | Password       | Opens            |
|-----------------|---------------------|----------------|------------------|
| Admin           | admin@food.com      | Admin@123      | /admin.html      |
| Customer        | customer@food.com   | Customer@123   | /index.html      |
| Delivery person | delivery@food.com   | Delivery@123   | /delivery.html   |

Change the admin credentials with `ADMIN_EMAIL` / `ADMIN_PASSWORD`, and set `app.seed-demo-data=false`
to skip the demo restaurants, menu, customer, rider and coupons. New customers can self-register on the login page.

## Typical flow

1. Customer registers or logs in, browses restaurants and menus, adds items to the cart (one restaurant per cart).
2. Customer applies a coupon, enters an address, chooses COD / Card / UPI and places the order.
3. Admin sees the order, moves it to CONFIRMED / PREPARING and assigns a delivery person.
4. Delivery person marks it OUT_FOR_DELIVERY, then DELIVERED (COD payment is marked PAID at this point).
5. Customer tracks the status live from "My Orders" (the tracking window refreshes every 8 seconds).

## REST API summary

| Area | Endpoints |
|------|-----------|
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` |
| Browse (public) | `GET /api/restaurants?search=`, `GET /api/restaurants/{id}`, `GET /api/restaurants/{id}/foods?categoryId=&q=`, `GET /api/categories`, `GET /api/foods?q=` |
| Cart (customer) | `GET/POST/DELETE /api/cart`, `PUT/DELETE /api/cart/{itemId}` |
| Orders (customer) | `POST /api/orders`, `GET /api/orders`, `GET /api/orders/{id}`, `POST /api/orders/{id}/cancel`, `POST /api/orders/{id}/pay`, `GET /api/coupons/validate?code=&amount=` |
| Smart features (customer) | `GET /api/recommendations/order-again`, `GET /api/recommendations/for-you`, `POST /api/recommendations/reorder/{orderId}`, `POST /api/support/chat` |
| Admin | `/api/admin/dashboard`, `/restaurants`, `/categories`, `/foods`, `/customers`, `/users/{id}/active`, `/users/{id}`, `/delivery-persons`, `/orders`, `/orders/{id}/status`, `/orders/{id}/assign`, `/coupons`, `/reports/sales?from=&to=` |
| Delivery person | `GET /api/delivery/orders`, `PUT /api/delivery/orders/{id}/status` |

Send the token from login as `Authorization: Bearer <token>`. Errors are returned as `{"error": "message"}`.

## Project structure

```
food-delivery-platform
├── pom.xml
└── src/main
    ├── java/com/fooddelivery
    │   ├── FoodDeliveryApplication.java
    │   ├── config        SecurityConfig, DataSeeder
    │   ├── security      JwtUtil, JwtAuthFilter
    │   ├── model         User, Restaurant, Category, FoodItem, CartItem, Coupon,
    │   │                 FoodOrder, OrderItem, Payment + enums
    │   ├── repository    Spring Data JPA repositories (incl. report queries)
    │   ├── dto           Dtos (request/response records with validation)
    │   ├── service       AuthService, CartService, CouponService, OrderService,
    │   │                 AdminService, ReportService
    │   ├── controller    Auth, Catalog, Cart, Order, Delivery, Admin
    │   └── exception     ApiException, GlobalExceptionHandler
    └── resources
        ├── application.properties
        ├── db/schema.sql
        └── static        index.html, login.html, admin.html, delivery.html,
                          css/style.css, js/api.js, login.js, customer.js, admin.js, delivery.js
```

## Smart features (no AI key needed)

- **Order again / You might like** on the customer home page, built from the customer's own order history and overall popularity.
- **Help chat** (floating button): answers order status, cancellation, payment/refund, coupon and delivery-fee questions from real order data, with Track / Cancel / Pay buttons.
- These are rule-based. To make the chat conversational, replace `SupportService.reply` with an LLM call (API key kept on the server).

## Notes before going live

- **Payments are simulated.** Card/UPI "payment" just records a successful transaction; no money moves and the
  browser only sends a masked reference (never the full card number). Integrate a real gateway (Razorpay, Stripe, ...)
  and confirm payments server-side via the gateway's webhook before marking an order PAID.
- Set a strong `JWT_SECRET`, change the admin password, and serve the app over HTTPS.
- Revenue and sales reports count **delivered** orders only. The delivery fee is a flat 40 (see `OrderService.DELIVERY_FEE`).
- Restaurants, categories and customers that are referenced by existing orders can't be deleted (HTTP 409);
  deactivate / block them instead.
