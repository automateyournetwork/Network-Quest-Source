-- Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
-- Existing inline slots retain their exact bytes and NULL part_bytes.
ALTER TABLE saves ADD COLUMN part_bytes INTEGER CHECK (part_bytes IS NULL OR
    (part_bytes BETWEEN 262145 AND 9007199254740991 AND schema_version = 2
        AND content_version = '2.0.0' AND payload_json = '{}'));

-- At most one candidate at current revision + 1. Only the saves row publishes it.
CREATE TABLE campaign_save_parts (
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL CHECK (revision BETWEEN 1 AND 9007199254740991),
    part_index INTEGER NOT NULL CHECK (part_index >= 0),
    sha256 TEXT NOT NULL CHECK (length(sha256) = 64 AND sha256 NOT GLOB '*[^0-9a-f]*'),
    payload BLOB NOT NULL CHECK (length(payload) BETWEEN 1 AND 192000),
    PRIMARY KEY (account_id, revision, part_index)
) STRICT;
