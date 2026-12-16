-- Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
-- Existing orders retain their original unbranded Stripe request when retried.
ALTER TABLE web_orders ADD COLUMN branding_json TEXT
    CHECK(branding_json IS NULL OR (length(branding_json) <= 1024 AND json_valid(branding_json) AND json_type(branding_json)='object'));
