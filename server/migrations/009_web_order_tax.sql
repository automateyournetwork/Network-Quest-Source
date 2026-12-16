-- Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
-- Existing orders replay their pre-tax request. Tax-enabled orders retain the
-- operator's catalog selection and the gross amount supplied by Stripe.
ALTER TABLE web_orders ADD COLUMN tax_code TEXT
    CHECK(tax_code IS NULL OR tax_code GLOB 'txcd_[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]');
ALTER TABLE web_orders ADD COLUMN amount_total INTEGER CHECK(amount_total IS NULL OR amount_total >= 499);
ALTER TABLE web_orders ADD COLUMN charge_id TEXT;
