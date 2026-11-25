-- Shipping, and a cleanup of customers.

CREATE TABLE shipments (
    id        SERIAL PRIMARY KEY,
    order_id  BIGINT NOT NULL,
    carrier   TEXT
);

ALTER TABLE shipments ADD CONSTRAINT shipments_order_fk FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE;
ALTER TABLE orders ADD COLUMN shipped_at TIMESTAMPTZ, ADD COLUMN note TEXT;
ALTER TABLE customers RENAME COLUMN full_name TO display_name;
ALTER TABLE customers DROP COLUMN tier;
ALTER TABLE orders ALTER COLUMN note SET NOT NULL, ALTER COLUMN note SET DEFAULT '';
ALTER TABLE orders DROP CONSTRAINT orders_customer_fk;
ALTER TABLE orders ADD CONSTRAINT orders_customer_fk FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE;
ALTER TABLE products RENAME TO catalog_items;
