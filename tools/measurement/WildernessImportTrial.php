<?php

declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-T060. Disposable CLI first-import experiment. No route, account or service configuration.
use NetworkQuest\Database;
use NetworkQuest\RequestRejected;
use NetworkQuest\Security;
use NetworkQuest\SessionContext;

if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__.'/WildernessReuseTrial.php';
require_once __DIR__.'/../../server/src/Database.php';
require_once __DIR__.'/../../server/src/Sessions.php';
require_once __DIR__.'/../../server/src/Security.php';

final class WildernessImportWait extends RuntimeException
{
    public function __construct(public readonly int $retryAfter)
    {
        parent::__construct('rate-limited', 429);
    }
}

/**
 * One explicit first import per synthetic owner. The ticket identifies the
 * reviewed manifest and the empty base (revision zero). A different owner
 * cannot use it. Read-only progress never acts as a write or acknowledgement.
 */
final class WildernessImportTrial
{
    private readonly WildernessReuseTrial $slot;
    private readonly Database $db;
    private readonly Security $security;
    private readonly SessionContext $session;
    private float $validationMs = 0.0;

    private static function open(string $dir): Database
    {
        return Database::open($dir.'/trial.sqlite', [dirname(__DIR__, 2).'/public']);
    }

    public static function create(): string
    {
        $mask = umask(0077);
        try {
            $dir = WildernessReuseTrial::create();
        } finally {
            umask($mask);
        }
        try {
            $db = self::open($dir)->connection();
            $db->exec(<<<'SQL'
                CREATE TABLE trial_key(value TEXT NOT NULL) STRICT;
                INSERT INTO trial_key VALUES(lower(hex(randomblob(32))));
                CREATE TABLE operational_counters(
                    bucket_key TEXT NOT NULL CHECK(length(bucket_key)=64 AND bucket_key NOT GLOB '*[^0-9a-f]*'),
                    period INTEGER NOT NULL CHECK(period BETWEEN 0 AND 253402300798),
                    count INTEGER NOT NULL CHECK(count BETWEEN 0 AND 9007199254740991),
                    expires_at INTEGER NOT NULL CHECK(expires_at>period AND expires_at<=253402300799),
                    PRIMARY KEY(bucket_key,period)
                ) STRICT;
                CREATE INDEX operational_counters_expiry ON operational_counters(expires_at);
                CREATE TABLE transfer(
                    owner INTEGER PRIMARY KEY, request TEXT NOT NULL, ticket TEXT NOT NULL UNIQUE,
                    bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1 AND 9007199254740991),
                    sha256 TEXT NOT NULL CHECK(length(sha256)=64),
                    base INTEGER NOT NULL DEFAULT 0 CHECK(base=0),
                    parts INTEGER AS ((bytes-1)/192000+1) STORED,
                    next INTEGER NOT NULL DEFAULT 0 CHECK(next BETWEEN 0 AND parts),
                    finished INTEGER NOT NULL DEFAULT 0 CHECK(finished IN (0,1))
                ) STRICT;
                CREATE TABLE transfer_part(
                    ticket TEXT NOT NULL REFERENCES transfer(ticket) ON DELETE CASCADE,
                    ordinal INTEGER NOT NULL CHECK(ordinal>=0),
                    payload BLOB NOT NULL CHECK(length(payload) BETWEEN 1 AND 192000),
                    PRIMARY KEY(ticket,ordinal)
                ) STRICT;
                CREATE TRIGGER fixed_manifest BEFORE UPDATE OF owner,request,ticket,bytes,sha256,base ON transfer
                    BEGIN SELECT RAISE(ABORT,'fixed-manifest'); END;
                CREATE TRIGGER fixed_part BEFORE UPDATE ON transfer_part
                    BEGIN SELECT RAISE(ABORT,'fixed-part'); END;
                CREATE TRIGGER retain_part BEFORE DELETE ON transfer_part
                    WHEN EXISTS(SELECT 1 FROM transfer WHERE ticket=OLD.ticket AND finished=0)
                    BEGIN SELECT RAISE(ABORT,'active-part'); END;
                -- The issuing trial writes its receipt last inside BEGIN IMMEDIATE.
                -- Check the same ticket, empty base, complete draft and verified slot
                -- inside that transaction. Reclaim staging only with the publication.
                CREATE TRIGGER finish_transfer AFTER INSERT ON receipt WHEN substr(NEW.request,1,7)='import_'
                BEGIN
                    SELECT CASE WHEN NOT EXISTS(
                        SELECT 1 FROM transfer t JOIN slot s ON s.owner=t.owner
                        WHERE t.owner=NEW.owner AND t.ticket=substr(NEW.request,8) AND t.finished=0
                        AND t.sha256=s.source AND t.bytes=s.bytes AND s.revision=t.base+1 AND t.next=t.parts
                        AND t.parts=(SELECT count(*) FROM transfer_part WHERE ticket=t.ticket)
                    ) THEN RAISE(ABORT,'stale-import') END;
                    UPDATE transfer SET finished=1 WHERE owner=NEW.owner;
                    DELETE FROM transfer_part WHERE ticket=substr(NEW.request,8);
                END;
                SQL);
            return $dir;
        } catch (Throwable $error) {
            unset($db);
            self::destroy($dir);
            throw $error;
        }
    }

    public static function destroy(string $dir): void
    {
        WildernessReuseTrial::destroy($dir);
    }

    public function __construct(string $dir, private readonly int $owner)
    {
        // The 075 constructor restricts the path to its disposable directory.
        $this->slot = new WildernessReuseTrial($dir, $owner);
        $this->db = self::open($dir);
        $key = $this->db->connection()->query('SELECT value FROM trial_key')->fetchColumn();
        $this->security = new Security($this->db, 'https://trial.invalid', $key);
        $this->session = new SessionContext('', 'synthetic-'.$owner, '', 1, PHP_INT_MAX, null);
    }

    private function admit(string $body): string
    {
        try {
            $this->security->limit('save', $this->session, '127.0.0.1');
            if (strlen($body) > CAMPAIGN_INLINE_LIMIT) throw new RequestRejected('body-too-large');
            $input = fopen('php://memory', 'w+b');
            try {
                if (fwrite($input, $body) !== strlen($body) || !rewind($input)) throw new RuntimeException('body-read');
                return Security::readBody($input, ['content-length'=>(string)strlen($body)]);
            } finally {
                fclose($input);
            }
        } catch (RequestRejected $e) {
            if ($e->status === 429) throw new WildernessImportWait($e->retryAfter);
            throw new InvalidArgumentException($e->reason, $e->status, $e);
        }
    }

    private function one(string $sql, array $params): ?array
    {
        $query = $this->db->connection()->prepare($sql);
        $query->execute($params);
        return $query->fetch() ?: null;
    }

    private function emptyBase(): void
    {
        if ($this->one('SELECT revision FROM slot WHERE owner=?', [$this->owner])) throw new RuntimeException('occupied');
    }

    private function transfer(string $ticket): array
    {
        $row = $this->one('SELECT * FROM transfer WHERE owner=? AND ticket=?', [$this->owner, $ticket]);
        if (!$row) throw new RuntimeException('unknown-ticket');
        return $row;
    }

    /** Repeating an exact manifest after a lost reply returns its original ticket. */
    public function begin(string $requestId, int $bytes, string $sha256): array
    {
        $this->admit(json_encode(['request'=>$requestId, 'bytes'=>$bytes, 'sha256'=>$sha256, 'base'=>0], JSON_THROW_ON_ERROR));
        if (!preg_match('/^[a-zA-Z0-9_-]{1,64}$/D', $requestId) || $bytes < 1 || $bytes > 9007199254740991
            || !preg_match('/^[a-f0-9]{64}$/D', $sha256)) throw new InvalidArgumentException('invalid-manifest');
        return $this->db->immediate(function (PDO $db) use ($requestId, $bytes, $sha256) {
            $this->emptyBase();
            if ($row = $this->one('SELECT * FROM transfer WHERE owner=?', [$this->owner])) {
                if ($row['request'] !== $requestId || $row['bytes'] !== $bytes || $row['sha256'] !== $sha256) {
                    throw new RuntimeException('manifest-conflict');
                }
                return $row;
            }
            $ticket = bin2hex(random_bytes(24));
            $db->prepare('INSERT INTO transfer(owner,request,ticket,bytes,sha256) VALUES(?,?,?,?,?)')
                ->execute([$this->owner, $requestId, $ticket, $bytes, $sha256]);
            return $this->transfer($ticket);
        });
    }

    public function resume(string $ticket): array
    {
        $row = $this->transfer($ticket);
        if (!$row['finished']) $this->emptyBase();
        return $row;
    }

    /** Stop only this incomplete transfer. No slot or receipt is deleted. */
    public function cancel(string $ticket): void
    {
        $this->admit(json_encode(['cancel'=>$ticket], JSON_THROW_ON_ERROR));
        $this->db->immediate(function (PDO $db) use ($ticket) {
            $this->transfer($ticket);
            $this->emptyBase();
            $db->prepare('DELETE FROM transfer WHERE owner=? AND ticket=? AND finished=0')->execute([$this->owner, $ticket]);
        });
    }

    /** Same exact JSON and raw chunk bounds as CampaignSaveParts::stage. */
    public function put(string $ticket, int $index, string $body): array
    {
        $body = $this->admit($body);
        $part = json_decode($body, false, 3);
        if (!$part instanceof stdClass || !is_string($part->data ?? null) || $body !== '{"data":"'.$part->data.'"}'
            || strlen($part->data) > 256000 || ($raw = base64_decode($part->data, true)) === false
            || base64_encode($raw) !== $part->data) throw new InvalidArgumentException('invalid-body');
        return $this->db->immediate(function (PDO $db) use ($ticket, $index, $raw) {
            $row = $this->transfer($ticket);
            $this->emptyBase();
            if ($index < 0 || $index >= $row['parts'] || $index > $row['next']) throw new RuntimeException('part-order');
            if (strlen($raw) !== min(CAMPAIGN_PART_BYTES, $row['bytes'] - $index * CAMPAIGN_PART_BYTES)) {
                throw new InvalidArgumentException('part-length');
            }
            if ($index < $row['next']) {
                $prior = $this->one('SELECT payload FROM transfer_part WHERE ticket=? AND ordinal=?', [$ticket, $index]);
                if (!$prior || $prior['payload'] !== $raw) throw new RuntimeException('part-conflict');
                return $row;
            }
            $db->prepare('INSERT INTO transfer_part VALUES(?,?,CAST(? AS BLOB))')->execute([$ticket, $index, $raw]);
            $db->prepare('UPDATE transfer SET next=next+1 WHERE ticket=?')->execute([$ticket]);
            return $this->transfer($ticket);
        });
    }

    private function receipt(array $row): ?array
    {
        $receipt = $this->one('SELECT fingerprint,acknowledgement FROM receipt WHERE owner=? AND request=? AND expires>?',
            [$this->owner, 'import_'.$row['ticket'], time()]);
        if (!$receipt) return null;
        if (!hash_equals(hash('sha256', 'first/'.$row['sha256']), $receipt['fingerprint'])) {
            throw new RuntimeException('request-conflict');
        }
        return ['replayed'=>true] + json_decode($receipt['acknowledgement'], true, 4, JSON_THROW_ON_ERROR);
    }

    /** A private bounded reconstruction. Verify each ordinal and the entire byte digest. */
    private function assemble(array $row, $file): void
    {
        if ($row['next'] !== $row['parts']) throw new RuntimeException('incomplete');
        $query = $this->db->connection()->prepare('SELECT ordinal,payload FROM transfer_part WHERE ticket=? ORDER BY ordinal');
        $query->execute([$row['ticket']]);
        $hash = hash_init('sha256');
        $index = $bytes = 0;
        while ($part = $query->fetch()) {
            $length = min(CAMPAIGN_PART_BYTES, $row['bytes'] - $bytes);
            if ($index++ !== $part['ordinal'] || $length !== strlen($part['payload'])) throw new RuntimeException('incomplete');
            if (fwrite($file, $part['payload']) !== $length) throw new RuntimeException('short-write');
            $bytes += $length;
            hash_update($hash, $part['payload']);
        }
        if ($bytes !== $row['bytes'] || !fflush($file)) throw new RuntimeException('incomplete');
        if (!hash_equals($row['sha256'], hash_final($hash))) throw new RuntimeException('digest-mismatch');
    }

    public function commit(string $ticket, ?callable $beforeCommit = null, ?callable $beforeRecheck = null): array
    {
        $this->validationMs = 0.0;
        $this->admit(json_encode(['commit'=>$ticket], JSON_THROW_ON_ERROR));
        $row = $this->transfer($ticket);
        if ($ack = $this->receipt($row)) return $ack;
        $file = tmpfile();
        if (!$file) throw new RuntimeException('temporary-file');
        try {
            try {
                $this->emptyBase();
                $this->assemble($row, $file);
            } catch (Throwable $error) {
                // A concurrent committer may already have reclaimed the draft.
                return $this->db->immediate(fn () => $this->receipt($row) ?? throw $error);
            }
            $result = $this->slot->import(stream_get_meta_data($file)['uri'], 'import_'.$ticket, $beforeCommit, $beforeRecheck);
            $this->validationMs = $this->slot->lastValidationMs();
            return $result;
        } finally {
            fclose($file);
        }
    }

    public function lastValidationMs(): float
    {
        return $this->validationMs;
    }

    public function restore(callable $emit): array
    {
        return $this->slot->restore($emit);
    }
}
