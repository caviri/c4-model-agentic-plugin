-- +goose Up
-- Shop schema: customers, orders and their lines.

CREATE TYPE order_status AS ENUM ('cart', 'placed', 'paid', 'shipped', 'cancelled');

-- People who buy. maps: shop:Customer
CREATE TABLE public.customers (
    id          BIGSERIAL PRIMARY KEY,
    email       VARCHAR(320) NOT NULL,
    full_name   TEXT,                          -- as typed at sign-up. maps: shop:name
    tier        TEXT NOT NULL DEFAULT 'basic'::text,
    created_at  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    CONSTRAINT customers_email_key UNIQUE (email),
    CONSTRAINT customers_tier_check CHECK ((tier = ANY (ARRAY['basic'::text, 'gold'::text, 'platinum'::text])))
);

CREATE TABLE orders (
    id           BIGSERIAL,
    customer_id  BIGINT NOT NULL,
    status       order_status NOT NULL DEFAULT 'cart',
    tags         TEXT[] DEFAULT '{}',
    total_cents  INTEGER CHECK (total_cents >= 0),
    PRIMARY KEY (id),
    CONSTRAINT orders_customer_fk FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE RESTRICT
);
CREATE INDEX orders_customer_idx ON orders USING btree (customer_id, status DESC);
CREATE INDEX orders_open_idx ON orders (status) WHERE status <> 'cancelled';
CREATE UNIQUE INDEX customers_lower_email ON customers (lower(email));

CREATE TABLE products (
    sku    TEXT PRIMARY KEY,
    title  TEXT NOT NULL
);

-- One line per product in an order.
CREATE TABLE order_lines (
    order_id  BIGINT REFERENCES orders ON DELETE CASCADE,
    line_no   INTEGER,
    sku       TEXT NOT NULL REFERENCES products (sku),
    qty       INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (order_id, line_no)
);

COMMENT ON TABLE orders IS 'A customer''s order, from cart to delivery.';
COMMENT ON COLUMN orders.total_cents IS 'Sum of the lines, in cents.';

CREATE VIEW order_totals AS
    SELECT o.id AS order_id, c.email, o.status, count(l.line_no) AS lines
    FROM orders o JOIN customers c ON c.id = o.customer_id
    LEFT JOIN order_lines l ON l.order_id = o.id
    GROUP BY o.id, c.email, o.status;

INSERT INTO products (sku, title) VALUES ('A-1', 'Thing');
