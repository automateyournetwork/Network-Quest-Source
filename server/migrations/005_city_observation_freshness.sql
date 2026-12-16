-- Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
-- Version 4 indexed IDs, including readings no longer in the slot, without their freshness.
-- Keep those IDs. Recover usable readings from the confirmed active journal only.
ALTER TABLE city_observations ADD COLUMN invalidated INTEGER NOT NULL DEFAULT 1 CHECK (invalidated IN (0,1));

WITH committed AS (
    SELECT s.account_id, s.adventure_id,
        iif(s.part_bytes IS NULL, s.payload_json, (
            SELECT group_concat(p.payload, '' ORDER BY p.part_index)
            FROM campaign_save_parts AS p
            WHERE p.account_id=s.account_id AND p.revision=s.revision AND p.sha256=s.payload_hash
        )) AS image
    FROM saves AS s WHERE s.schema_version=2
), active AS MATERIALIZED (
    SELECT account_id, adventure_id, json_extract(image, '$.episodes.spec002.activeRun') AS run
    FROM committed
)
UPDATE city_observations AS o SET invalidated=0
FROM active AS a, json_each(a.run, '$.journal.evidence') AS reading
WHERE o.account_id=a.account_id AND o.adventure_id=a.adventure_id
    AND o.run_id=json_extract(a.run, '$.runId') AND o.observation_id=json_extract(reading.value, '$.id')
    AND json_type(reading.value, '$.stale')='false' AND json_type(reading.value, '$.staleReason')='null';
