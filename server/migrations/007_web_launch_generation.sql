-- Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
-- Prelaunch orders keep their history. Only an order bought in the active
-- launch generation can fund that edition or reserve its pending checkout.
ALTER TABLE web_orders ADD COLUMN launch_generation INTEGER NOT NULL DEFAULT 0
    CHECK(launch_generation IN (0,1));
DROP INDEX web_order_open;
CREATE UNIQUE INDEX web_order_open ON web_orders(account_id,sku,provider_mode,launch_generation) WHERE status='pending';
