-- Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
-- Only web Checkout can issue these grants. An account can repurchase after a full refund.
CREATE TABLE web_commerce_migrations (
    version INTEGER PRIMARY KEY CHECK(version > 0),
    checksum TEXT NOT NULL CHECK(length(checksum)=64 AND checksum NOT GLOB '*[^0-9a-f]*')
) STRICT;

CREATE TABLE web_orders (
    id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=32 AND id NOT GLOB '*[^0-9a-f]*'),
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    sku TEXT NOT NULL CHECK(sku='NQ-EP01'),
    provider_mode TEXT NOT NULL CHECK(provider_mode IN ('test','live')),
    price_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('pending','paid','refunded','expired')),
    session_id TEXT UNIQUE,
    payment_intent TEXT UNIQUE,
    CHECK(status <> 'paid' OR (session_id IS NOT NULL AND payment_intent IS NOT NULL))
) STRICT;
CREATE UNIQUE INDEX web_order_open ON web_orders(account_id,sku,provider_mode) WHERE status IN ('pending','paid');
