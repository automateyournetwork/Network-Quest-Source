-- Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
-- Explicit local migration only. Never enrolled by the shipped service.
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
