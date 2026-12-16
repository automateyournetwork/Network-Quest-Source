-- Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
-- A reserved order can safely replay its sealed request after a catalog rotation.
ALTER TABLE web_orders ADD COLUMN catalog_verified INTEGER NOT NULL DEFAULT 0
    CHECK(catalog_verified IN (0,1));
