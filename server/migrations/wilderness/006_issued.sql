-- Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
-- Operator only. The runner verifies the original migration chain and wraps
-- the entire change, version record and foreign-key check in one transaction.
-- The issued part_bytes constraint accepts only version two. Broaden that
-- constraint without ever modifying 003, its checksum or a player's bytes.
CREATE TABLE saves_next (
    account_id TEXT PRIMARY KEY NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL CHECK (revision BETWEEN 1 AND 9007199254740991),
    saved_at INTEGER NOT NULL CHECK (saved_at BETWEEN 0 AND 253402300799),
    schema_version INTEGER NOT NULL CHECK (schema_version BETWEEN 1 AND 9007199254740991),
    content_version TEXT NOT NULL CHECK (length(content_version) BETWEEN 1 AND 32 AND instr(content_version, char(0)) = 0),
    -- External UUID text follows format:uuid, including uppercase hex; payload bytes stay exact.
    adventure_id TEXT NOT NULL CHECK (length(adventure_id) = 36 AND adventure_id GLOB '????????-????-????-????-????????????'
        AND length(replace(adventure_id, '-', '')) = 32 AND replace(adventure_id, '-', '') NOT GLOB '*[^0-9a-fA-F]*'),
    payload_json TEXT NOT NULL CHECK (length(CAST(payload_json AS BLOB)) BETWEEN 2 AND 262144 AND json_valid(payload_json) AND json_type(payload_json) = 'object'),
    payload_hash TEXT NOT NULL CHECK (length(payload_hash) = 64 AND payload_hash NOT GLOB '*[^0-9a-f]*'),
    summary_json TEXT NOT NULL CHECK (length(CAST(summary_json AS BLOB)) BETWEEN 2 AND 4096 AND json_valid(summary_json) AND json_type(summary_json) = 'object'),
    part_bytes INTEGER CHECK (part_bytes IS NULL OR
        (part_bytes BETWEEN 262145 AND 9007199254740991 AND payload_json = '{}' AND
        ((schema_version = 2 AND content_version = '2.0.0') OR
         (schema_version = 3 AND content_version = '3.0.0')))),
    city_epoch INTEGER NOT NULL DEFAULT 0
) STRICT;
INSERT INTO saves_next (account_id,revision,saved_at,schema_version,content_version,adventure_id,payload_json,payload_hash,summary_json,part_bytes,city_epoch)
    SELECT account_id,revision,saved_at,schema_version,content_version,adventure_id,payload_json,payload_hash,summary_json,part_bytes,city_epoch FROM saves;
DROP TABLE saves;
ALTER TABLE saves_next RENAME TO saves;

-- Each return or replay appends a segment. Highest ordinal is the only active one.
CREATE TABLE wilderness_segments (
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    adventure_id TEXT NOT NULL COLLATE NOCASE,
    ordinal INTEGER NOT NULL CHECK(ordinal > 0),
    run_id TEXT NOT NULL COLLATE NOCASE,
    segment_id TEXT NOT NULL COLLATE NOCASE,
    origin TEXT NOT NULL CHECK(json_valid(origin)),
    replay TEXT CHECK(replay IS NULL OR json_valid(replay)),
    returned TEXT CHECK(returned IS NULL OR json_valid(returned)),
    accord TEXT CHECK(accord IS NULL OR json_valid(accord)),
    verdict TEXT CHECK(verdict IS NULL OR (accord IS NOT NULL AND json_valid(verdict))),
    PRIMARY KEY(account_id, adventure_id, ordinal),
    UNIQUE(account_id, adventure_id, segment_id)
) STRICT;

-- Retain identities and digests, never an extra notebook or selectable checkpoint.
CREATE TABLE wilderness_observations (
    account_id TEXT NOT NULL,
    adventure_id TEXT NOT NULL COLLATE NOCASE,
    segment_id TEXT NOT NULL COLLATE NOCASE,
    position INTEGER NOT NULL CHECK(position >= 0),
    observation_id TEXT NOT NULL COLLATE NOCASE,
    digest TEXT NOT NULL CHECK(length(digest)=64),
    stale TEXT,
    PRIMARY KEY(account_id, adventure_id, observation_id),
    UNIQUE(account_id, adventure_id, segment_id, position),
    FOREIGN KEY(account_id, adventure_id, segment_id)
        REFERENCES wilderness_segments(account_id, adventure_id, segment_id) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;

CREATE TABLE wilderness_operations (
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    operation_id TEXT NOT NULL COLLATE NOCASE,
    fingerprint TEXT NOT NULL CHECK(length(fingerprint)=64),
    receipt TEXT NOT NULL CHECK(json_valid(receipt)),
    PRIMARY KEY(account_id, operation_id)
) STRICT;

-- The binding records which revision and earlier realms were checked on a save.
-- A subsequent signature advances only the decision ledger.
ALTER TABLE saves ADD COLUMN wilderness_binding TEXT CHECK(wilderness_binding IS NULL OR length(wilderness_binding)=64);
ALTER TABLE saves ADD COLUMN wilderness_epoch INTEGER NOT NULL DEFAULT 0 CHECK(wilderness_epoch >= 0);
