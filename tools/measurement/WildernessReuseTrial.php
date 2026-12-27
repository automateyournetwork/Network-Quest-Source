<?php

declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-T060. Disposable CLI experiment. No service bootstrap, route or account data.
if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__.'/WildernessBoundedReader.php';
require_once __DIR__.'/../MeasureCampaignLoad.php';

/**
 * The synthetic owner is fixed by the harness at construction. A command
 * can neither select an owner nor supply a history row or byte offset.
 * Only the two admitted note fields can change after a fresh import.
 */
final class WildernessReuseTrial
{
    private static array $created = [];
    private readonly PDO $db;
    private float $validationMs = 0.0;

    /** Only the provisional content check, excluding database and transfer costs. */
    public function lastValidationMs(): float
    {
        return $this->validationMs;
    }

    public static function create(): string
    {
        $dir = realpath(sys_get_temp_dir()).'/nq-reuse-'.bin2hex(random_bytes(16));
        if (!mkdir($dir, 0700)) throw new RuntimeException('Could not create trial directory.');
        self::$created[$dir] = getmypid();
        try {
            $db = new PDO('sqlite:'.$dir.'/trial.sqlite');
            $db->exec(<<<'SQL'
                CREATE TABLE slot(
                    owner INTEGER PRIMARY KEY,
                    adventure TEXT NOT NULL,
                    source TEXT NOT NULL,
                    immutable TEXT NOT NULL,
                    first_note TEXT NOT NULL CHECK(first_note IN ('shared','active')),
                    shared_allowed INTEGER NOT NULL CHECK(shared_allowed IN (0,1)),
                    shared TEXT NOT NULL,
                    active TEXT NOT NULL,
                    revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),
                    bytes INTEGER NOT NULL CHECK(bytes > 0),
                    reference TEXT NOT NULL
                ) STRICT;
                CREATE TABLE history(
                    owner INTEGER NOT NULL REFERENCES slot(owner) DEFERRABLE INITIALLY DEFERRED,
                    ordinal INTEGER NOT NULL,
                    section INTEGER NOT NULL CHECK(section BETWEEN 0 AND 2),
                    n INTEGER NOT NULL CHECK(n BETWEEN 1 AND 192000),
                    digest TEXT NOT NULL,
                    payload BLOB NOT NULL CHECK(length(payload) = n),
                    PRIMARY KEY(owner, ordinal)
                ) STRICT;
                CREATE INDEX manifest ON history(owner,ordinal,section,n,digest);
                CREATE TRIGGER forbid_append BEFORE INSERT ON history
                    WHEN EXISTS(SELECT 1 FROM slot WHERE owner = NEW.owner)
                    BEGIN SELECT RAISE(ABORT, 'sealed history'); END;
                CREATE TRIGGER forbid_update BEFORE UPDATE ON history
                    BEGIN SELECT RAISE(ABORT, 'sealed history'); END;
                CREATE TRIGGER forbid_delete BEFORE DELETE ON history
                    BEGIN SELECT RAISE(ABORT, 'sealed history'); END;
                CREATE TABLE receipt(
                    owner INTEGER NOT NULL REFERENCES slot(owner), request TEXT NOT NULL,
                    fingerprint TEXT NOT NULL, acknowledgement TEXT NOT NULL, expires INTEGER NOT NULL,
                    PRIMARY KEY(owner,request)
                ) STRICT;
                SQL);
            return $dir;
        } catch (Throwable $error) {
            unset($db);
            self::destroy($dir);
            throw $error;
        }
    }

    /** Only the creating process can remove its own temporary files. */
    public static function destroy(string $dir): void
    {
        if ((self::$created[$dir] ?? null) !== getmypid() || realpath($dir) !== $dir) {
            throw new LogicException('Unknown trial directory.');
        }
        foreach (['trial.sqlite-journal', 'trial.sqlite'] as $name) {
            if (is_file("$dir/$name")) unlink("$dir/$name");
        }
        if (!rmdir($dir)) throw new RuntimeException('Trial cleanup failed.');
        unset(self::$created[$dir]);
    }

    public function __construct(string $dir, private readonly int $owner)
    {
        if ($owner < 1 || dirname($dir) !== realpath(sys_get_temp_dir())
            || !preg_match('/^nq-reuse-[0-9a-f]{32}$/D', basename($dir))
            || realpath($dir.'/trial.sqlite') !== $dir.'/trial.sqlite') {
            throw new InvalidArgumentException('Expected an isolated trial and synthetic owner.');
        }
        $this->db = new PDO('sqlite:'.$dir.'/trial.sqlite', null, null,
            [PDO::SQLITE_ATTR_OPEN_FLAGS => PDO::SQLITE_OPEN_READWRITE, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
        $this->db->exec('PRAGMA busy_timeout=250; PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL');
        if ($this->db->query('PRAGMA journal_mode')->fetchColumn() !== 'delete') {
            throw new RuntimeException('Expected a rollback journal.');
        }
    }

    private function one(string $sql, array $params): ?array
    {
        $query = $this->db->prepare($sql);
        $query->execute($params);
        return $query->fetch() ?: null;
    }

    private function receipt(string $request, string $fingerprint): ?array
    {
        $row = $this->one('SELECT fingerprint,acknowledgement FROM receipt WHERE owner=? AND request=? AND expires>?',
            [$this->owner, $request, time()]);
        if (!$row) return null;
        if (!hash_equals($row['fingerprint'], $fingerprint)) throw new RuntimeException('request-conflict');
        $ack = json_decode($row['acknowledgement'], true, 4, JSON_THROW_ON_ERROR);
        $ack['replayed'] = true;
        return $ack;
    }

    private function write(string $request, string $fingerprint, callable $validate, callable $apply,
        ?callable $beforeCommit, ?callable $beforeRecheck): array
    {
        $this->validationMs = 0.0;
        if (!preg_match('/^[a-zA-Z0-9_-]{1,64}$/D', $request)) throw new InvalidArgumentException('request-id');
        if ($prior = $this->receipt($request, $fingerprint)) return $prior;
        $failure = null;
        $start = hrtime(true);
        try {
            $candidate = $validate();
        } catch (Throwable $error) {
            $failure = $error;
        }
        $this->validationMs = (hrtime(true) - $start) / 1e6;
        if ($beforeRecheck) $beforeRecheck();
        $this->db->exec('BEGIN IMMEDIATE');
        try {
            $ack = $this->receipt($request, $fingerprint);
            if (!$ack) {
                if ($failure) throw $failure;
                $row = $apply($candidate);
                $ack = self::summary($row);
                $now = time();
                $this->db->prepare('DELETE FROM receipt WHERE owner=? AND request=? AND expires<=?')
                    ->execute([$this->owner, $request, $now]);
                $this->db->prepare('INSERT INTO receipt VALUES(?,?,?,?,?)')->execute([
                    $this->owner, $request, $fingerprint, json_encode($ack, JSON_THROW_ON_ERROR), $now + 604800,
                ]);
                if ($beforeCommit) $beforeCommit();
            }
            $this->db->exec('COMMIT');
            return $ack;
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) $this->db->exec('ROLLBACK');
            throw $error;
        }
    }

    private static function summary(array $row): array
    {
        return ['revision'=>$row['revision'], 'adventureId'=>$row['adventure'], 'bytes'=>$row['bytes'],
            'reference'=>$row['reference'], 'replayed'=>false];
    }

    /** Ordered hashes cover all original bytes except the two editable JSON
     * tokens. The slot reference binds those tokens, the verified import,
     * owner, ordering rule, policy and revision. This is a digest, not a credential. */
    private static function reference(array $row): string
    {
        return hash('sha256', json_encode([$row['owner'], $row['adventure'], $row['source'],
            $row['immutable'], $row['first_note'], $row['shared_allowed'], $row['shared'], $row['active'],
            $row['revision'], $row['bytes']], JSON_THROW_ON_ERROR));
    }

    private static function block(HashContext $manifest, int $ordinal, int $section, int $n, string $digest): void
    {
        hash_update($manifest, "$ordinal/$section/$n/$digest\n");
    }

    /** Input is the exact received file, never a client-provided validation result. */
    public function import(string $file, string $requestId, ?callable $beforeCommit = null, ?callable $beforeRecheck = null): array
    {
        if (!stream_is_local($file) || str_contains($file, '://') || !is_file($file)) {
            throw new InvalidArgumentException('Expected a local image file.');
        }
        $hash = hash_file('sha256', $file);
        if (!$hash) throw new RuntimeException('input-file');
        return $this->write($requestId, hash('sha256', 'first/'.$hash),
            fn () => WildernessBoundedReader::inspect($file),
            function (array $checked) use ($file, $hash) {
                if ($this->one('SELECT owner FROM slot WHERE owner=?', [$this->owner])) {
                    throw new RuntimeException('occupied');
                }
                if (!hash_equals($hash, $checked['sha256'])) throw new RuntimeException('input-changed');
                $handle = fopen($file, 'rb');
                if (!$handle) throw new RuntimeException('input-file');
                try {
                    return $this->store($handle, $checked);
                } finally {
                    fclose($handle);
                }
            }, $beforeCommit, $beforeRecheck);
    }

    private function store($handle, array $checked): array
    {
        $notes = $checked['notes'];
        uasort($notes, fn ($a, $b) => $a['offset'] <=> $b['offset']);
        $first = array_key_first($notes);
        $insert = $this->db->prepare('INSERT INTO history VALUES(?,?,?,?,?,?)');
        $ordinal = $section = $offset = 0;
        $raw = hash_init('sha256');
        $manifest = hash_init('sha256');
        $tokens = [];
        foreach ($notes + ['end'=>['offset'=>$checked['bytes']]] as $name=>$span) {
            while ($offset < $span['offset']) {
                $n = min(CAMPAIGN_PART_BYTES, $span['offset'] - $offset);
                $payload = fread($handle, $n);
                if ($payload === false || strlen($payload) !== $n) throw new RuntimeException('short-input');
                hash_update($raw, $payload);
                $digest = hash('sha256', $payload);
                self::block($manifest, $ordinal, $section, $n, $digest);
                foreach ([$this->owner, $ordinal, $section, $n] as $i=>$value) $insert->bindValue($i+1, $value, PDO::PARAM_INT);
                $insert->bindValue(5, $digest);
                $insert->bindValue(6, $payload, PDO::PARAM_LOB);
                $insert->execute();
                $offset += $n;
                $ordinal++;
            }
            if ($name === 'end') break;
            $n = $span['length'];
            if ($offset !== $span['offset'] || $n < 2 || $n > CAMPAIGN_PART_BYTES) throw new RuntimeException('note-span');
            $token = fread($handle, $n);
            if ($token === false || strlen($token) !== $n) throw new RuntimeException('short-input');
            WildernessBoundedReader::note($token);
            hash_update($raw, $token);
            $tokens[$name] = $token;
            $offset += $n;
            $section++;
        }
        if ($offset !== $checked['bytes'] || fread($handle, 1) !== '' || !feof($handle)
            || !hash_equals($checked['sha256'], hash_final($raw))) throw new RuntimeException('input-changed');
        $row = ['owner'=>$this->owner, 'adventure'=>$checked['adventureId'], 'source'=>$checked['sha256'],
            'immutable'=>hash_final($manifest), 'first_note'=>$first, 'shared_allowed'=>(int)$checked['sharedAllowed'],
            'shared'=>$tokens['shared'], 'active'=>$tokens['active'], 'revision'=>1, 'bytes'=>$offset];
        $row['reference'] = self::reference($row);
        $this->db->prepare('INSERT INTO slot VALUES(?,?,?,?,?,?,?,?,?,?,?)')->execute(array_values($row));
        return $row;
    }

    /** Exactly one bounded JSON string. Its bytes are substituted verbatim.
     * All choices, references, run IDs and other journals remain sealed. */
    public function edit(array $base, string $requestId, string $field, string $token,
        ?callable $beforeCommit = null, ?callable $beforeRecheck = null): array
    {
        if (strlen($token) > CAMPAIGN_PART_BYTES || strlen($field) > 32) throw new InvalidArgumentException('body-too-large');
        $expected = [$base['revision'] ?? null, $base['adventureId'] ?? null, $base['bytes'] ?? null, $base['reference'] ?? null];
        if (array_diff(array_keys($base), ['revision','adventureId','bytes','reference','replayed'])
            || !is_int($expected[0]) || !is_string($expected[1]) || strlen($expected[1]) !== 36
            || !is_int($expected[2]) || !is_string($expected[3]) || strlen($expected[3]) !== 64
            || !is_bool($base['replayed'] ?? false)) throw new InvalidArgumentException('invalid-base');
        $fingerprint = hash('sha256', serialize(['edit', $expected, $field, $token]));
        return $this->write($requestId, $fingerprint, function () use ($field, $token) {
            if (!in_array($field, ['shared','active'], true)) throw new InvalidArgumentException('unsupported-edit');
            WildernessBoundedReader::note($token);
            return $token;
        }, function (string $value) use ($expected, $field) {
            $row = $this->head();
            if ($expected !== [$row['revision'], $row['adventure'], $row['bytes'], $row['reference']]) {
                throw new RuntimeException('base-conflict');
            }
            if ($field === 'shared' && !$row['shared_allowed']) throw new RuntimeException('direct-entry');
            $this->readHistory($row, null);
            $row['bytes'] += strlen($value) - strlen($row[$field]);
            $row[$field] = $value;
            $row['revision']++;
            $row['reference'] = self::reference($row);
            $write = $this->db->prepare('UPDATE slot SET revision=?, shared=?, active=?, bytes=?, reference=?
                WHERE owner=? AND revision=? AND reference=?');
            $write->execute([$row['revision'], $row['shared'], $row['active'], $row['bytes'], $row['reference'],
                $this->owner, $expected[0], $expected[3]]);
            if ($write->rowCount() !== 1) throw new RuntimeException('base-conflict');
            return $row;
        }, $beforeCommit, $beforeRecheck);
    }

    private function head(): array
    {
        $row = $this->one('SELECT * FROM slot WHERE owner=?', [$this->owner]);
        if (!$row) throw new RuntimeException('empty-slot');
        if (!hash_equals($row['reference'], self::reference($row))) throw new RuntimeException('changed-head');
        return $row;
    }

    /** At commit verify immutable references through the covering index. At
     * restore also check each payload against its digest before emitting it.
     * Callers stage output privately and discard it on any exception. */
    private function readHistory(array $row, ?callable $emit): void
    {
        $sql = $emit === null
            ? 'SELECT ordinal,section,n,digest FROM history INDEXED BY manifest WHERE owner=? ORDER BY ordinal'
            : 'SELECT * FROM history WHERE owner=? ORDER BY ordinal';
        $query = $this->db->prepare($sql);
        $query->execute([$this->owner]);
        $section = $ordinal = $bytes = 0;
        $manifest = hash_init('sha256');
        while ($block = $query->fetch()) {
            if ($ordinal !== $block['ordinal']) throw new RuntimeException('incomplete-history');
            if ($block['section'] !== $section) {
                if ($block['section'] !== $section + 1) throw new RuntimeException('history-order');
                $first = $row['first_note'];
                $field = $section === 0 ? $first : ($first === 'shared' ? 'active' : 'shared');
                $bytes += strlen($row[$field]);
                if ($emit) $emit($row[$field]);
                $section++;
            }
            $n = $block['n'];
            self::block($manifest, $ordinal++, $section, $n, $block['digest']);
            if ($emit) {
                if (strlen($block['payload']) !== $n || !hash_equals($block['digest'], hash('sha256', $block['payload']))) {
                    throw new RuntimeException('changed-payload');
                }
                $emit($block['payload']);
            }
            $bytes += $n;
        }
        if ($section !== 2 || $bytes !== $row['bytes'] || !hash_equals($row['immutable'], hash_final($manifest))) {
            throw new RuntimeException('changed-history');
        }
    }

    public function restore(callable $emit): array
    {
        $row = $this->head();
        $this->readHistory($row, $emit);
        // A concurrent update must not yield a mixture of two revisions.
        if ($this->head()['reference'] !== $row['reference']) throw new RuntimeException('base-conflict');
        return self::summary($row);
    }
}
