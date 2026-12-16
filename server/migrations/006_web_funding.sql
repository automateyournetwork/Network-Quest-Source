-- Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
-- Only one Checkout may be open. Historical payments fund independent grants.
DROP INDEX web_order_open;
CREATE UNIQUE INDEX web_order_open ON web_orders(account_id,sku,provider_mode) WHERE status='pending';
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
