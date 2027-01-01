-- =====================================================================
--  Online Food Delivery Platform - MySQL 8 schema
--  Optional: the app can create these tables itself (ddl-auto=update).
--  To use this script instead, run it, then set
--  spring.jpa.hibernate.ddl-auto=validate in application.properties.
--  The admin account and demo data are created by the application on first start
--  (passwords are BCrypt-hashed by Spring, so they are not inserted here).
-- =====================================================================
CREATE DATABASE IF NOT EXISTS food_delivery CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE food_delivery;

CREATE TABLE users (
    id          BIGINT AUTO_INCREMENT PRIMARY KEY,
    name        VARCHAR(255) NOT NULL,
    email       VARCHAR(255) NOT NULL UNIQUE,
    password    VARCHAR(255) NOT NULL,
    phone       VARCHAR(255),
    address     VARCHAR(255),
    role        VARCHAR(20)  NOT NULL,              -- CUSTOMER | ADMIN | DELIVERY_PERSON
    active      BIT          NOT NULL DEFAULT 1,
    created_at  DATETIME(6),
    INDEX idx_users_role (role)
) ENGINE=InnoDB;

CREATE TABLE restaurants (
    id          BIGINT AUTO_INCREMENT PRIMARY KEY,
    name        VARCHAR(255) NOT NULL,
    description VARCHAR(500),
    address     VARCHAR(255),
    cuisine     VARCHAR(255),
    image_url   VARCHAR(255),
    rating      DOUBLE       NOT NULL DEFAULT 4.0,
    active      BIT          NOT NULL DEFAULT 1
) ENGINE=InnoDB;

CREATE TABLE categories (
    id          BIGINT AUTO_INCREMENT PRIMARY KEY,
    name        VARCHAR(255) NOT NULL UNIQUE,
    description VARCHAR(255)
) ENGINE=InnoDB;

CREATE TABLE food_items (
    id            BIGINT AUTO_INCREMENT PRIMARY KEY,
    name          VARCHAR(255)  NOT NULL,
    description   VARCHAR(500),
    price         DECIMAL(10,2) NOT NULL,
    image_url     VARCHAR(255),
    veg           BIT NOT NULL DEFAULT 1,
    available     BIT NOT NULL DEFAULT 1,
    restaurant_id BIGINT NOT NULL,
    category_id   BIGINT NOT NULL,
    CONSTRAINT fk_food_restaurant FOREIGN KEY (restaurant_id) REFERENCES restaurants(id),
    CONSTRAINT fk_food_category   FOREIGN KEY (category_id)   REFERENCES categories(id),
    INDEX idx_food_restaurant (restaurant_id)
) ENGINE=InnoDB;

CREATE TABLE cart_items (
    id           BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id      BIGINT NOT NULL,
    food_item_id BIGINT NOT NULL,
    quantity     INT    NOT NULL,
    CONSTRAINT fk_cart_user FOREIGN KEY (user_id)      REFERENCES users(id),
    CONSTRAINT fk_cart_food FOREIGN KEY (food_item_id) REFERENCES food_items(id),
    CONSTRAINT uq_cart_user_food UNIQUE (user_id, food_item_id)
) ENGINE=InnoDB;

CREATE TABLE coupons (
    id               BIGINT AUTO_INCREMENT PRIMARY KEY,
    code             VARCHAR(40)   NOT NULL UNIQUE,
    discount_type    VARCHAR(10)   NOT NULL,        -- PERCENT | FLAT
    discount_value   DECIMAL(10,2) NOT NULL,
    min_order_amount DECIMAL(10,2),
    max_discount     DECIMAL(10,2),
    expiry_date      DATE,
    active           BIT NOT NULL DEFAULT 1
) ENGINE=InnoDB;

CREATE TABLE orders (
    id                 BIGINT AUTO_INCREMENT PRIMARY KEY,
    customer_id        BIGINT        NOT NULL,
    restaurant_id      BIGINT        NOT NULL,
    delivery_person_id BIGINT,
    subtotal           DECIMAL(10,2) NOT NULL,
    discount           DECIMAL(10,2) NOT NULL,
    delivery_fee       DECIMAL(10,2) NOT NULL,
    total              DECIMAL(10,2) NOT NULL,
    coupon_code        VARCHAR(255),
    status             VARCHAR(20)   NOT NULL,      -- PLACED|CONFIRMED|PREPARING|OUT_FOR_DELIVERY|DELIVERED|CANCELLED
    delivery_address   VARCHAR(500)  NOT NULL,
    payment_method     VARCHAR(10)   NOT NULL,      -- COD | CARD | UPI
    payment_status     VARCHAR(10)   NOT NULL,      -- PENDING | PAID | FAILED | REFUNDED
    created_at         DATETIME(6),
    updated_at         DATETIME(6),
    CONSTRAINT fk_order_customer   FOREIGN KEY (customer_id)        REFERENCES users(id),
    CONSTRAINT fk_order_restaurant FOREIGN KEY (restaurant_id)      REFERENCES restaurants(id),
    CONSTRAINT fk_order_delivery   FOREIGN KEY (delivery_person_id) REFERENCES users(id),
    INDEX idx_orders_customer (customer_id),
    INDEX idx_orders_status_created (status, created_at),
    INDEX idx_orders_delivery (delivery_person_id)
) ENGINE=InnoDB;

CREATE TABLE order_items (
    id           BIGINT AUTO_INCREMENT PRIMARY KEY,
    order_id     BIGINT        NOT NULL,
    food_item_id BIGINT,                             -- snapshot only, deliberately not a foreign key
    item_name    VARCHAR(255)  NOT NULL,
    price        DECIMAL(10,2) NOT NULL,
    quantity     INT           NOT NULL,
    CONSTRAINT fk_oi_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE payments (
    id             BIGINT AUTO_INCREMENT PRIMARY KEY,
    order_id       BIGINT        NOT NULL UNIQUE,
    amount         DECIMAL(10,2) NOT NULL,
    method         VARCHAR(10)   NOT NULL,
    status         VARCHAR(10)   NOT NULL,
    transaction_id VARCHAR(255),
    paid_at        DATETIME(6),
    CONSTRAINT fk_payment_order FOREIGN KEY (order_id) REFERENCES orders(id)
) ENGINE=InnoDB;
