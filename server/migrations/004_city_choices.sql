-- Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
-- The highest generation is the only active run for an owning adventure.
CREATE TABLE city_runs (
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    adventure_id TEXT NOT NULL COLLATE NOCASE,
    generation INTEGER NOT NULL CHECK (generation > 0),
    run_id TEXT NOT NULL COLLATE NOCASE,
    dispatch TEXT CHECK (dispatch IS NULL OR json_valid(dispatch)),
    verdict TEXT CHECK (verdict IS NULL OR (dispatch IS NOT NULL AND json_valid(verdict))),
    PRIMARY KEY (account_id, adventure_id, generation),
    UNIQUE (account_id, adventure_id, run_id)
) STRICT;
-- Keep the run identity of committed readings, including ones a charter never cited.
CREATE TABLE city_observations (
    account_id TEXT NOT NULL,
    adventure_id TEXT NOT NULL COLLATE NOCASE,
    observation_id TEXT NOT NULL COLLATE NOCASE,
    run_id TEXT NOT NULL COLLATE NOCASE,
    PRIMARY KEY (account_id, adventure_id, observation_id, run_id),
    FOREIGN KEY (account_id, adventure_id, run_id) REFERENCES city_runs(account_id, adventure_id, run_id) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;
CREATE TABLE city_operations (
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    operation_id TEXT NOT NULL COLLATE NOCASE,
    fingerprint TEXT NOT NULL,
    receipt TEXT NOT NULL CHECK (json_valid(receipt)),
    PRIMARY KEY (account_id, operation_id)
) STRICT;
-- Number of recorded signatures plus retirements when this slot was captured.
ALTER TABLE saves ADD COLUMN city_epoch INTEGER NOT NULL DEFAULT 0;
