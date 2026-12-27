-- Standalone Level 3. Rebuild the SKU constraint within the web migration transaction.
-- Preserve all historical payment bindings, events, disputes and duplicate flags.
CREATE TABLE web_orders_next (
    id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=32 AND id NOT GLOB '*[^0-9a-f]*'),
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    sku TEXT NOT NULL CHECK(sku IN ('NQ-EP01','NQ-EP02','NQ-EP02-UPGRADE','NQ-EP01-UPGRADE','NQ-BUNDLE-EP01-EP02','NQ-EP03')),
    provider_mode TEXT NOT NULL CHECK(provider_mode IN ('test','live')),
    price_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('pending','paid','refunded','expired')),
    session_id TEXT UNIQUE,
    payment_intent TEXT UNIQUE,
    branding_json TEXT CHECK(branding_json IS NULL OR (length(branding_json) <= 1024 AND json_valid(branding_json) AND json_type(branding_json)='object')),
    launch_generation INTEGER NOT NULL DEFAULT 0 CHECK(launch_generation IN (0,1)),
    catalog_verified INTEGER NOT NULL DEFAULT 0 CHECK(catalog_verified IN (0,1)),
    tax_code TEXT CHECK(tax_code IS NULL OR tax_code GLOB 'txcd_[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'),
    amount_total INTEGER CHECK(amount_total IS NULL OR amount_total >= CASE sku WHEN 'NQ-EP03' THEN 999 WHEN 'NQ-EP01-UPGRADE' THEN 379 ELSE 499 END),
    charge_id TEXT,
    needs_refund INTEGER NOT NULL DEFAULT 0 CHECK(needs_refund IN (0,1)),
    CHECK(status <> 'paid' OR (session_id IS NOT NULL AND payment_intent IS NOT NULL))
) STRICT;
INSERT INTO web_orders_next(id,account_id,sku,provider_mode,price_id,created_at,status,session_id,payment_intent,
    branding_json,launch_generation,catalog_verified,tax_code,amount_total,charge_id,needs_refund)
    SELECT id,account_id,sku,provider_mode,price_id,created_at,status,session_id,payment_intent,
    branding_json,launch_generation,catalog_verified,tax_code,amount_total,charge_id,needs_refund FROM web_orders;
CREATE TABLE web_events_hold AS SELECT event_id,order_id FROM web_payment_events;
CREATE TABLE web_disputes_hold AS SELECT id,order_id,state,event_time FROM web_disputes;
DROP TABLE web_payment_events;
DROP TABLE web_disputes;
DROP TABLE web_orders;
ALTER TABLE web_orders_next RENAME TO web_orders;
CREATE UNIQUE INDEX web_order_open ON web_orders(account_id,sku,provider_mode,launch_generation) WHERE status='pending';
CREATE INDEX web_order_owner ON web_orders(account_id,sku,provider_mode,status);
CREATE TABLE web_payment_events (
    event_id TEXT PRIMARY KEY NOT NULL,
    order_id TEXT NOT NULL REFERENCES web_orders(id) ON DELETE CASCADE
) STRICT;
CREATE INDEX web_events_order ON web_payment_events(order_id);
CREATE TABLE web_disputes (
    id TEXT PRIMARY KEY NOT NULL,
    order_id TEXT NOT NULL REFERENCES web_orders(id) ON DELETE CASCADE,
    state TEXT NOT NULL CHECK(state IN ('open','lost','won')),
    event_time INTEGER NOT NULL CHECK(event_time >= 0)
) STRICT;
CREATE INDEX web_disputes_order ON web_disputes(order_id);
INSERT INTO web_payment_events(event_id,order_id) SELECT event_id,order_id FROM web_events_hold;
INSERT INTO web_disputes(id,order_id,state,event_time) SELECT id,order_id,state,event_time FROM web_disputes_hold;
DROP TABLE web_events_hold;
DROP TABLE web_disputes_hold;
