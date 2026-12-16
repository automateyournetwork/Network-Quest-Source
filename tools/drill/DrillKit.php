<?php
declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
//
// LOCAL ISOLATED release drills (IC-T165, IC-T167, IC-T168). Not live-host staging.
// Every listener is a random ephemeral 127.0.0.1 port. Every database, ledger, key and
// archive is created exclusively inside a caller-supplied new directory. No provider traffic.

namespace NetworkQuest\Drill;

use CurlHandle;
use NetworkQuest\Application;
use NetworkQuest\Database;
use NetworkQuest\DeletionLedger;
use NetworkQuest\DeletionRetentionPolicy;
use NetworkQuest\Router;
use NetworkQuest\Sessions;
use PDO;
use RuntimeException;
use stdClass;

// NQ_DRILL_PACKAGE names an EXTRACTED release archive. When set, every drill runs the archive's own private service
// (private/server: source, migrations, content, bin and vendor), never the checkout's. Unset, the drills use the source tree.
$nqDrillPackage = getenv('NQ_DRILL_PACKAGE');
if ($nqDrillPackage !== false && $nqDrillPackage !== '' && (!str_starts_with($nqDrillPackage, '/') || !is_file($nqDrillPackage . '/private/server/src/Application.php'))) {
    fwrite(STDERR, "NQ_DRILL_PACKAGE must be an absolute extracted archive directory.\n"); exit(2);
}
require_once (($nqDrillPackage !== false && $nqDrillPackage !== '') ? $nqDrillPackage . '/private/server' : dirname(__DIR__, 2) . '/server') . '/src/Application.php';

final class Report
{
    public array $checks = [];
    public array $facts = [];
    public function __construct(public readonly string $drill, public readonly string $task) {}

    public function check(string $id, string $claim, bool $ok, mixed $observed = null): bool
    {
        $this->checks[] = ['id' => $id, 'claim' => $claim, 'pass' => $ok, 'observed' => $observed];
        fwrite(STDERR, ($ok ? 'PASS ' : 'FAIL ') . $id . ' ' . $claim . "\n");
        if (!$ok && $observed !== null) fwrite(STDERR, '     observed: ' . json_encode($observed, JSON_UNESCAPED_SLASHES) . "\n");
        return $ok;
    }

    public function passed(): bool { return $this->checks !== [] && !array_filter($this->checks, fn ($c) => !$c['pass']); }

    public function toArray(): array
    {
        return ['scope' => 'LOCAL ISOLATED on this Mac; not live-host staging; live host and real providers are PENDING-OWNER',
            'drill' => $this->drill, 'task' => $this->task, 'passed' => $this->passed(),
            'counts' => ['checks' => count($this->checks), 'failed' => count(array_filter($this->checks, fn ($c) => !$c['pass']))],
            'facts' => $this->facts, 'checks' => $this->checks];
    }
}

final class Kit
{
    public static function repo(): string { return dirname(__DIR__, 2); }

    /** The service under drill: the extracted archive's private service when NQ_DRILL_PACKAGE is set, else the checkout's server tree. */
    public static function service(): string
    {
        $package = getenv('NQ_DRILL_PACKAGE');
        return ($package !== false && $package !== '') ? rtrim($package, '/') . '/private/server' : self::repo() . '/server';
    }

    public static function node(): string
    {
        $node = getenv('NQ_TEST_NODE_BIN') ?: self::repo() . '/.runtime/node-v26.13.1-darwin-arm64/bin/node';
        if (!str_starts_with($node, '/') || !is_executable($node)) throw new RuntimeException('Pinned Node 26.13.1 binary required (NQ_TEST_NODE_BIN).');
        return $node;
    }

    public static function uuid(int $n, int $ns = 1650): string { return sprintf('%08x-0000-4000-8000-%012x', $ns, $n); }

    public static function migrations(int $count): array
    {
        $files = ['001_game', '002_delete_reauth', '003_campaign_parts', '004_city_choices', '005_city_observation_freshness'];
        $out = [];
        foreach (array_slice($files, 0, $count) as $i => $file) $out[$i + 1] = file_get_contents(self::service() . '/migrations/' . $file . '.sql');
        return $out;
    }

    public static function rmTree(string $root): void
    {
        // Only a directory this process created and marked is ever removed. Links are unlinked, never followed.
        if (!is_file($root . '/.nq-drill-root') || realpath($root) !== $root) throw new RuntimeException('Refusing to remove an unmarked directory.');
        $it = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($root, \FilesystemIterator::SKIP_DOTS), \RecursiveIteratorIterator::CHILD_FIRST);
        foreach ($it as $entry) {
            $p = $entry->getPathname();
            ($entry->isDir() && !$entry->isLink()) ? rmdir($p) : unlink($p);
        }
        rmdir($root);
    }

    public static function exportOldRelease(string $into): string
    {
        // The live Spec001 release (tag spec001-1.0.0), exported byte-for-byte from git. Vendor is the same locked tree.
        mkdir($into, 0700);
        $cmd = 'git -C ' . escapeshellarg(self::repo()) . ' archive e49701530f15171b20125071c2ae69ca1d212401:tests/prior-services/spec001 server specs/001-physical-layer-underworld/contracts | tar -x -C ' . escapeshellarg($into);
        exec($cmd . ' 2>&1', $out, $code);
        if ($code !== 0 || !is_file($into . '/server/public/index.php')) throw new RuntimeException('Could not export the spec001-1.0.0 release.');
        symlink(self::repo() . '/server/vendor', $into . '/server/vendor');
        return $into . '/server';
    }

    /** Original service revision. The distribution fixture is pinned separately above. */
    public static function tagCommit(): string { return 'a6e610ec021c39ba17ddd9547d93aa5cf974066e'; }

    public static function treeDigest(string $dir, array $subs): string
    {
        $h = [];
        foreach ($subs as $sub) {
            $base = $dir . '/' . $sub;
            foreach (new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($base, \FilesystemIterator::SKIP_DOTS)) as $f) {
                if ($f->isFile()) $h[substr($f->getPathname(), strlen($dir) + 1)] = hash_file('sha256', $f->getPathname());
            }
        }
        ksort($h);
        return hash('sha256', json_encode($h));
    }
}

/** One new private tree: web, game, ledger, archive, keys, isolated, logs, work. */
final class Env
{
    public string $root;
    public array $v;
    public ?Database $game = null;
    public ?DeletionLedger $ledger = null;
    private int $keyN = 0;
    private array $servers = [];

    public function __construct(string $root, bool $init = true)
    {
        if (!str_starts_with($root, '/') || file_exists($root)) throw new RuntimeException('The drill root must be a new absolute path.');
        $repo = Kit::repo();
        if (str_starts_with($root, $repo . '/') || $root === $repo) throw new RuntimeException('The drill root must be outside the repository.');
        mkdir($root, 0700, true);
        $this->root = realpath($root);
        file_put_contents($this->root . '/.nq-drill-root', "marker\n");
        chmod($this->root . '/.nq-drill-root', 0600);
        foreach (['web', 'config', 'game', 'ledger', 'archive', 'ledgerarchive', 'keys', 'isolated', 'logs', 'work'] as $d) mkdir($this->p($d), 0700);
        $this->v = ['databasePath' => $this->p('game/save.sqlite'), 'ledgerFile' => $this->p('ledger/marks.sqlite'),
            'rollbackRoots' => [$this->p('game'), $this->p('archive')], 'backupSeconds' => 2592000, 'restorationSeconds' => 86400,
            'retentionEvidence' => 'synthetic LOCAL ISOLATED drill only', 'archiveDir' => $this->p('archive'),
            'ledgerArchiveDir' => $this->p('ledgerarchive'), 'keyFile' => $this->p('keys/game'), 'ledgerKeyFile' => $this->p('keys/ledger'),
            'restoreDir' => $this->p('isolated'), 'logDir' => $this->p('logs')];
        foreach (['keyFile', 'ledgerKeyFile'] as $k) { file_put_contents($this->v[$k], random_bytes(32)); chmod($this->v[$k], 0600); }
        file_put_contents($this->p('config/jobs.json'), json_encode($this->v, JSON_THROW_ON_ERROR)); chmod($this->p('config/jobs.json'), 0600);
        foreach ([$this->v['ledgerFile'], $this->v['ledgerFile'] . '.lock'] as $f) { touch($f); chmod($f, 0600); }
        if (!$init) return;
        $this->ledger = DeletionLedger::initialize($this->v['ledgerFile'], [$this->p('web')], $this->v['rollbackRoots'],
            new DeletionRetentionPolicy(2592000, 86400, $this->v['retentionEvidence']));
        $this->game = Database::open($this->v['databasePath'], [$this->p('web')]);
    }

    public function p(string $rel): string { return $this->root . '/' . $rel; }

    public function migrate(int $upTo): void
    {
        $this->game->migrate(Kit::migrations($upTo));
    }

    public function installedMigrations(): int { return count($this->game->readMigrationChecksums()); }

    public function pdo(): PDO { return $this->game->connection(); }

    /** Run the real backup.php / restore.php in a child process. Returns [exit, decoded stdout, decoded stderr]. */
    public function cli(string $action, array $args = [], ?string $configFile = null): array
    {
        $bin = in_array($action, ['disaster', 'rollback', 'ledger-inspect'], true) ? 'restore' : 'backup';
        $p = proc_open([PHP_BINARY, Kit::service() . '/bin/' . $bin . '.php', $configFile ?? $this->p('config/jobs.json'), $action, ...$args],
            [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, null, ['NQ_DOCUMENT_ROOTS_JSON' => json_encode([$this->p('web')])]);
        $out = stream_get_contents($pipes[1]); $err = stream_get_contents($pipes[2]);
        foreach ($pipes as $pipe) fclose($pipe);
        $exit = proc_close($p);
        return ['exit' => $exit, 'out' => json_decode($out, true), 'err' => json_decode($err, true)];
    }

    /** A second complete operations tree whose game database is the supplied copy. Used only for tamper controls. */
    public static function controlCopy(Env $from, string $root): Env
    {
        $c = new Env($root, false);
        copy($from->v['databasePath'], $c->v['databasePath']); chmod($c->v['databasePath'], 0600);
        copy($from->v['ledgerFile'], $c->v['ledgerFile']); chmod($c->v['ledgerFile'], 0600);
        $c->game = Database::open($c->v['databasePath'], [$c->p('web')]);
        $c->ledger = DeletionLedger::open($c->v['ledgerFile'], [$c->p('web')], $c->v['rollbackRoots'], new DeletionRetentionPolicy(2592000, 86400, $c->v['retentionEvidence']));
        return $c;
    }

    public function actor(int $n, string $provider = 'google', ?Database $database = null): Actor
    {
        $db = $database ?? $this->game;
        $id = Kit::uuid($n, 16500);
        $pdo = $db->connection();
        $pdo->prepare('INSERT INTO accounts(id,created_at) VALUES(?,?)')->execute([$id, time() - 5]);
        $pdo->prepare('INSERT INTO identities(account_id,provider,subject,display_name) VALUES(?,?,?,?)')->execute([$id, $provider, $provider === 'github' ? (string)(16500000 + $n) : 'drill-' . $n, 'Drill player ' . $n]);
        $pdo->prepare('INSERT INTO preferences(account_id) VALUES(?)')->execute([$id]);
        return $this->session($id, $db, 'player ' . $n);
    }

    /** A fresh signed-in session for an existing account (e.g. after restore wiped sessions). */
    public function session(string $accountId, ?Database $database = null, string $label = ''): Actor
    {
        $db = $database ?? $this->game;
        $sessions = new Sessions($db);
        $guest = $sessions->bootstrap(null);
        $auth = $db->immediate(fn (PDO $p) => $sessions->rotateWithin($p, $guest['context'], $accountId));
        return new Actor($accountId, explode(';', $auth['setCookie'], 2)[0], $auth['csrfToken'], $label);
    }

    /** Start the given server code root against a database file and ledger. Returns the live origin. */
    public function serve(string $name, string $codeServerDir, string $databasePath, int $workers = 6): Server
    {
        $s = new Server($this, $name, $codeServerDir, $databasePath, $workers);
        $this->servers[$name] = $s;
        return $s;
    }

    public function stopAll(): void
    {
        foreach ($this->servers as $s) $s->stop();
        $this->servers = [];
    }

    public function close(bool $keep): void
    {
        $this->stopAll();
        $this->game = null; $this->ledger = null;
        if (!$keep) Kit::rmTree($this->root);
    }
}

final class Server
{
    public string $origin = '';
    public string $ca;
    private mixed $php = null;
    private mixed $proxy = null;
    private array $pipes = [];
    public string $configFile;
    public int $port = 0;

    public function __construct(Env $env, public readonly string $name, public readonly string $codeServer, string $databasePath, int $workers)
    {
        $work = $env->p('work/' . $name);
        mkdir($work, 0700);
        $roots = [realpath(dirname($codeServer)), realpath($codeServer . '/public')];
        $dummy = 'https://127.0.0.1:9';
        $config = ['origin' => $dummy, 'gamePath' => Router::GAME_BASE, 'databasePath' => $databasePath,
            'ledgerFile' => $env->v['ledgerFile'], 'rollbackRoots' => [dirname($databasePath)], 'backupSeconds' => 2592000,
            'restorationSeconds' => 86400, 'retentionEvidence' => $env->v['retentionEvidence'],
            'rateKey' => rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '='),
            'googleClientId' => 'drill-google', 'googleClientSecret' => 'drill-google-secret',
            'githubClientId' => 'drill-github', 'githubClientSecret' => 'drill-github-secret',
            'googleCallback' => $dummy . Router::API_BASE . '/auth/google/callback', 'githubCallback' => $dummy . Router::API_BASE . '/auth/github/callback'];
        $this->configFile = $work . '/configuration.json';
        file_put_contents($this->configFile, json_encode($config, JSON_THROW_ON_ERROR)); chmod($this->configFile, 0600);
        $opts = ['config' => ($c = $this->write($work . '/openssl.cnf', "[req]\ndistinguished_name=dn\nx509_extensions=server\nprompt=no\n[dn]\nCN=127.0.0.1\n[server]\nsubjectAltName=IP:127.0.0.1\nbasicConstraints=critical,CA:TRUE\nkeyUsage=critical,digitalSignature,keyEncipherment,keyCertSign\nextendedKeyUsage=serverAuth\n")),
            'digest_alg' => 'sha256', 'private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA, 'x509_extensions' => 'server'];
        $key = openssl_pkey_new($opts);
        $csr = openssl_csr_new(['commonName' => '127.0.0.1'], $key, $opts);
        $crt = openssl_csr_sign($csr, null, $key, 1, $opts, random_int(1, PHP_INT_MAX));
        openssl_pkey_export($key, $keyPem, null, $opts); openssl_x509_export($crt, $crtPem);
        $this->ca = $this->write($work . '/certificate.pem', $crtPem);
        $keyFile = $this->write($work . '/key.pem', $keyPem);
        $l = stream_socket_server('tcp://127.0.0.1:0');
        $addr = stream_socket_get_name($l, false); fclose($l);
        $this->port = (int)substr($addr, strrpos($addr, ':') + 1);
        if (in_array($this->port, [4173, 5173], true)) throw new RuntimeException('Reserved port drawn; retry.');
        $token = bin2hex(random_bytes(32));
        $this->php = proc_open([PHP_BINARY, '-d', 'display_errors=0', '-d', 'log_errors=0', '-d', 'auto_prepend_file=', '-d', 'auto_append_file=',
            '-d', 'expose_php=0', '-d', 'session.auto_start=0', '-S', '127.0.0.1:' . $this->port, '-t', $codeServer . '/public', $codeServer . '/public/index.php'],
            [0 => ['file', '/dev/null', 'r'], 1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $unused, $work,
            ['LANG' => 'C', 'LC_ALL' => 'C', 'TMPDIR' => $work, 'PHP_CLI_SERVER_WORKERS' => (string)$workers, 'NQ_ENVIRONMENT' => 'local',
                'NQ_DEV_PROXY_TOKEN' => $token, 'NQ_CONFIG_FILE' => $this->configFile, 'NQ_DOCUMENT_ROOTS_JSON' => json_encode($roots)]);
        for ($i = 0, $ready = false; $i < 150; $i++) {
            $s = @stream_socket_client('tcp://127.0.0.1:' . $this->port, $e, $m, 0.05);
            if ($s) { fclose($s); $ready = true; break; }
            usleep(20000);
        }
        if (!$ready) throw new RuntimeException('PHP listener did not start.');
        $this->proxy = proc_open([Kit::node(), Kit::repo() . '/server/tests/Support/https-proxy.mjs', $this->ca, $keyFile, (string)$this->port],
            [0 => ['file', '/dev/null', 'r'], 1 => ['pipe', 'w'], 2 => ['file', '/dev/null', 'w']], $this->pipes, $work, ['LANG' => 'C', 'LC_ALL' => 'C', 'NQ_PROXY_TOKEN' => $token]);
        stream_set_timeout($this->pipes[1], 8);
        $line = fgets($this->pipes[1]);
        $origin = is_string($line) ? json_decode($line, true) : null;
        if (!preg_match('~^https://127\.0\.0\.1:[1-9][0-9]{0,4}$~D', $origin['origin'] ?? '')) throw new RuntimeException('TLS transport did not start.');
        $this->origin = $origin['origin'];
        $config['origin'] = $this->origin;
        foreach (['google', 'github'] as $p) $config[$p . 'Callback'] = $this->origin . Router::API_BASE . '/auth/' . $p . '/callback';
        file_put_contents($this->configFile, json_encode($config, JSON_THROW_ON_ERROR));
    }

    private function write(string $path, string $data): string { file_put_contents($path, $data); chmod($path, 0600); return $path; }

    public function stop(): void
    {
        if (is_resource($this->proxy)) { proc_terminate($this->proxy); usleep(100000); @proc_terminate($this->proxy, 9); proc_close($this->proxy); $this->proxy = null; }
        foreach ($this->pipes as $p) if (is_resource($p)) fclose($p);
        $this->pipes = [];
        if (is_resource($this->php)) {
            $pid = (int)proc_get_status($this->php)['pid'];
            // The CLI server forks workers that would be reparented and survive their master: end them first.
            exec('pkill -9 -P ' . $pid . ' 2>/dev/null');
            proc_terminate($this->php);
            for ($i = 0; $i < 50 && proc_get_status($this->php)['running']; $i++) usleep(20000);
            if (proc_get_status($this->php)['running']) proc_terminate($this->php, 9);
            proc_close($this->php); $this->php = null;
        }
    }

    public function __destruct() { $this->stop(); }

    public function request(string $method, string $path, array $headers = [], string $body = ''): array
    {
        return Http::one($this, $method, $path, $headers, $body);
    }

    public function build(string $method, string $path, array $headers = [], string $body = ''): array
    {
        return ['method' => $method, 'path' => $path, 'headers' => $headers, 'body' => $body];
    }
}

final class Http
{
    public static function one(Server $s, string $method, string $path, array $headers, string $body): array
    {
        return self::multi($s, [['method' => $method, 'path' => $path, 'headers' => $headers, 'body' => $body]])[0];
    }

    /** Requests run concurrently on separate connections; results keep request order. */
    public static function multi(Server $s, array $requests): array
    {
        $mh = curl_multi_init();
        $handles = []; $heads = [];
        foreach ($requests as $i => $r) {
            $h = curl_init();
            $lines = [];
            foreach ($r['headers'] as $k => $v) $lines[] = $k . ': ' . $v;
            $heads[$i] = [];
            curl_setopt_array($h, [CURLOPT_URL => $s->origin . Router::API_BASE . $r['path'], CURLOPT_CUSTOMREQUEST => $r['method'], CURLOPT_HTTPHEADER => $lines,
                CURLOPT_POSTFIELDS => $r['body'], CURLOPT_RETURNTRANSFER => true, CURLOPT_CAINFO => $s->ca, CURLOPT_SSL_VERIFYPEER => true,
                CURLOPT_SSL_VERIFYHOST => 2, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_TIMEOUT => 25, CURLOPT_PROXY => '', CURLOPT_FOLLOWLOCATION => false,
                CURLOPT_FORBID_REUSE => true, CURLOPT_FRESH_CONNECT => true,
                CURLOPT_HEADERFUNCTION => function ($c, string $line) use (&$heads, $i): int {
                    if (str_contains($line, ':')) { [$n, $v] = explode(':', $line, 2); $heads[$i][strtolower(trim($n))] = trim($v); }
                    return strlen($line);
                }]);
            curl_multi_add_handle($mh, $h);
            $handles[$i] = $h;
        }
        do { $status = curl_multi_exec($mh, $running); if ($running) curl_multi_select($mh, 0.05); } while ($running && $status === CURLM_OK);
        $out = [];
        foreach ($handles as $i => $h) {
            $raw = curl_multi_getcontent($h);
            $res = ['status' => curl_getinfo($h, CURLINFO_RESPONSE_CODE), 'headers' => $heads[$i], 'body' => is_string($raw) ? $raw : '', 'curl' => curl_errno($h)];
            $j = json_decode($res['body'], true);
            $res['json'] = is_array($j) ? $j : null;
            $res['code'] = $res['json']['code'] ?? null;
            $out[$i] = $res;
            curl_multi_remove_handle($mh, $h);
        }
        curl_multi_close($mh);
        return $out;
    }
}

final class Actor
{
    private int $n = 0;
    public function __construct(public readonly string $id, public string $cookie, public string $csrf, public readonly string $label = '') {}

    public function fields(array $extra = []): array
    {
        return ['Cookie' => $this->cookie, 'X-CSRF-Token' => $this->csrf, 'Content-Type' => 'application/json'] + $extra;
    }

    public function key(): string { return sprintf('%08x-0000-4000-8000-%012x', abs(crc32($this->id)), ++$this->n + mt_rand(1, 1 << 30) * 4096); }

    private function withOrigin(Server $s, array $h): array { return ['Origin' => $s->origin] + $h; }

    public function get(Server $s, string $path = '/save', array $extra = []): array
    {
        return $s->request('GET', $path, $this->withOrigin($s, $this->fields($extra)));
    }

    public function putSpec(Server $s, string $raw, ?int $revision, array $o = []): array
    {
        $h = $this->fields(['Idempotency-Key' => $o['key'] ?? $this->key(), 'X-Save-Mode' => $o['mode'] ?? 'manual']
            + ($revision ? ['If-Match' => '"save-' . $revision . '"'] : ['If-None-Match' => '*']));
        if (!empty($o['replace'])) $h['X-Confirm-Adventure-Replacement'] = 'true';
        return $s->build('PUT', '/save', $this->withOrigin($s, $h), $raw);
    }

    public function put(Server $s, string $raw, ?int $revision, array $o = []): array
    {
        $r = $this->putSpec($s, $raw, $revision, $o);
        return $s->request($r['method'], $r['path'], $r['headers'], $r['body']);
    }

    public function choiceSpec(Server $s, array $command, ?string $key = null): array
    {
        return $s->build('POST', '/city/choice', $this->withOrigin($s, $this->fields(['Idempotency-Key' => $key ?? $this->key()])), json_encode($command, JSON_THROW_ON_ERROR));
    }

    public function choice(Server $s, array $command, ?string $key = null): array
    {
        $r = $this->choiceSpec($s, $command, $key);
        return $s->request($r['method'], $r['path'], $r['headers'], $r['body']);
    }

    /** Stage bounded parts and commit the manifest, the way the shipped client does. */
    public function putParts(Server $s, string $raw, ?int $revision, int $size = 192000): array
    {
        $sha = hash('sha256', $raw);
        $cond = $revision ? ['If-Match' => '"save-' . $revision . '"'] : ['If-None-Match' => '*'];
        foreach (str_split($raw, $size) as $i => $slice) {
            $r = $s->request('PUT', '/save/part', $this->withOrigin($s, $this->fields($cond + ['X-Save-Part' => (string)$i, 'X-Save-Bytes' => (string)strlen($raw), 'X-Save-Sha256' => $sha])),
                '{"data":"' . base64_encode($slice) . '"}');
            if ($r['status'] !== 204) return ['stage' => $i] + $r;
        }
        return $this->put($s, '{"parts":{"bytes":' . strlen($raw) . ',"sha256":"' . $sha . '"}}', $revision);
    }

    /** What a restoring client holds: exact snapshot bytes, verified against the manifest digest for parts. */
    public function restore(Server $s): array
    {
        $r = $this->get($s);
        $o = ['status' => $r['status'], 'campaignWrites' => $r['headers']['x-campaign-writes'] ?? null, 'etag' => $r['headers']['etag'] ?? null,
            'reconcile' => $r['headers']['x-city-reconciliation'] ?? null, 'epoch' => isset($r['headers']['x-city-epoch']) ? (int)$r['headers']['x-city-epoch'] : null,
            'code' => $r['code'], 'summary' => $r['json']['summary'] ?? null, 'bytes' => null, 'parts' => false, 'digestOk' => null];
        if ($r['status'] !== 200) return $o;
        if (isset($r['json']['parts'])) {
            $o['parts'] = true; $image = '';
            $n = intdiv($r['json']['parts']['bytes'] - 1, 192000) + 1;
            for ($i = 0; $i < 400; $i++) {
                $p = $this->get($s, '/save/part', ['If-Match' => $o['etag'], 'X-Save-Part' => (string)$i]);
                if ($p['status'] !== 200) break;
                $image .= base64_decode($p['json']['data'], true);
                if (strlen($image) >= $r['json']['parts']['bytes']) break;
            }
            $o['bytes'] = $image; $o['digestOk'] = strlen($image) === $r['json']['parts']['bytes'] && hash('sha256', $image) === $r['json']['parts']['sha256'];
        } else {
            $a = strpos($r['body'], ',"snapshot":');
            $o['bytes'] = substr($r['body'], $a + 12, -1);
        }
        $o['sha'] = $o['bytes'] === null ? null : hash('sha256', $o['bytes']);
        return $o;
    }

    /** Same-origin DELETE /account with the purpose-bound reauthentication proof inserted for this session (no provider traffic). */
    public function deleteAccount(Server $s, PDO $db, string $token): array
    {
        $hash = $db->prepare('SELECT id_hash FROM sessions WHERE account_id=? ORDER BY created_at DESC, generation DESC LIMIT 1');
        $hash->execute([$this->id]);
        $sessionHash = $hash->fetchColumn();
        $hash->closeCursor(); // an unfinished SELECT would hold a read lock against the server's write
        $now = time();
        $db->prepare('INSERT OR REPLACE INTO delete_reauth_proofs VALUES(?,?,?,?)')->execute([$sessionHash, $this->id, $now, $now + 300]);
        return $s->request('DELETE', '/account', ['Origin' => $s->origin, 'Cookie' => $this->cookie, 'X-CSRF-Token' => $this->csrf,
            'X-Confirm-Account-Deletion' => 'delete-my-account', 'X-Deletion-Receipt' => $token]);
    }

    public static function status(Server $s, string $token): array
    {
        return $s->request('POST', '/account/deletion-status', ['Origin' => $s->origin, 'X-Deletion-Receipt' => $token]);
    }

    public static function token(): string { return rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '='); }

    public function decision(Server $s, string $etag, int $epoch, int $generation, string $point, ?string $savedOperation = null): array
    {
        $x = $epoch . '/' . $generation . '/' . $point . ($savedOperation ? '/' . $savedOperation : '');
        return $this->get($s, '/save', ['If-Match' => $etag, 'X-City-Read' => $x]);
    }
}

final class Bodies
{
    private static function ex(string $f): string { return Kit::repo() . '/specs/' . $f; }

    public static function v1(string $notes = '', ?string $adventure = null): string
    {
        $d = json_decode(file_get_contents(self::ex('001-physical-layer-underworld/contracts/examples/save-v1.json')));
        $d->notebook->personalNotes = $notes;
        if ($adventure !== null) $d->adventureId = $adventure;
        return json_encode($d, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    }

    public static function maximum(): stdClass { return json_decode(file_get_contents(self::ex('002-data-link-iron-city/contracts/examples/save-v2-maximum.json')), false, 512, JSON_THROW_ON_ERROR); }
    public static function minimum(): stdClass { return json_decode(file_get_contents(self::ex('002-data-link-iron-city/contracts/examples/save-v2-minimum.json')), false, 512, JSON_THROW_ON_ERROR); }

    /** The unvisited-city first run for an account-backed v1 adventure (run id equals the adventure id). */
    public static function firstCityRun(string $adventure, string $notes = ''): stdClass
    {
        $b = self::minimum();
        $b->adventureId = $adventure;
        $b->episodes->spec002->activeRun->runId = strtolower($adventure);
        $b->notebook->personalNotes = $notes;
        return $b;
    }

    public static function json(stdClass $b): string { return json_encode($b, JSON_THROW_ON_ERROR); }

    /** The maximum campaign with enough journal hypotheses to need bounded parts. */
    public static function large(string $notes = ''): stdClass
    {
        $b = self::maximum();
        $run = $b->episodes->spec002->activeRun;
        $h = $run->journal->hypotheses[0];
        for ($n = 1; $n < 64; $n++) { $c = clone $h; $c->id = sprintf('00700000-0000-4000-8000-%012d', $n); $c->text = str_repeat('🚦', 512); $c->assessment = null; $run->journal->hypotheses[] = $c; }
        if ($notes !== '') $b->notebook->personalNotes = $notes;
        return $b;
    }

    /** What a compatible client would hold after confirming Replay Iron City: the retired run joins history, a fresh C01 run is active. */
    public static function afterReplay(stdClass $signed, string $nextRunId): stdClass
    {
        $b = json_decode(json_encode($signed));
        $city = $b->episodes->spec002;
        $retired = $city->activeRun;
        $fresh = self::minimum()->episodes->spec002->activeRun;
        $fresh->runId = $nextRunId;
        $fresh->journal->mapRoomIds = [$fresh->roomId];
        $city->archivedRuns[] = (object)['runId' => $retired->runId, 'achievementIds' => $retired->achievementIds, 'choices' => $retired->choices, 'journal' => $retired->journal];
        $city->activeRun = $fresh;
        $b->episodeId = 'spec002';
        return $b;
    }

    public static function replayCommand(stdClass $snapshot): array
    {
        $run = $snapshot->episodes->spec002->activeRun;
        return ['action' => 'replay', 'episodeId' => 'spec002', 'adventureId' => $snapshot->adventureId, 'runId' => $run->runId,
            'roomId' => $run->roomId, 'safeState' => $run->safeState, 'dispatchId' => $run->choices->{'IC-B1'}->operationId,
            'verdictId' => $run->choices->{'IC-B2'}?->operationId];
    }
}

/** Independent reading of a game database: no service code decides whether the records agree. */
final class Reconcile
{
    private static function image(PDO $db, array $slot): ?string
    {
        if ($slot['part_bytes'] === null) return $slot['payload_json'];
        $q = $db->prepare('SELECT payload FROM campaign_save_parts WHERE account_id=? AND revision=? AND sha256=? ORDER BY part_index');
        $q->execute([$slot['account_id'], $slot['revision'], $slot['payload_hash']]);
        $image = implode('', $q->fetchAll(PDO::FETCH_COLUMN));
        return strlen($image) === $slot['part_bytes'] && hash('sha256', $image) === $slot['payload_hash'] ? $image : null;
    }

    /** Returns a list of defect strings. Empty means the run/choice records, snapshots and owners all agree. */
    public static function problems(PDO $db): array
    {
        $bad = [];
        $accounts = array_flip($db->query('SELECT id FROM accounts')->fetchAll(PDO::FETCH_COLUMN));
        foreach (['saves', 'write_receipts', 'city_runs', 'city_operations', 'city_observations', 'campaign_save_parts', 'preferences', 'identities'] as $t) {
            foreach ($db->query("SELECT DISTINCT account_id FROM $t") as $row) if (!isset($accounts[$row['account_id']])) $bad[] = "$t row owned by missing account";
        }
        foreach ($db->query('SELECT * FROM saves') as $slot) {
            $raw = self::image($db, $slot);
            if ($raw === null) { $bad[] = 'slot image missing or digest mismatch for ' . substr($slot['account_id'], -4); continue; }
            if (!hash_equals($slot['payload_hash'], hash('sha256', $raw))) $bad[] = 'payload hash mismatch ' . substr($slot['account_id'], -4);
            if ($slot['schema_version'] !== 2 || $slot['content_version'] !== '2.0.0') continue;
            $snap = json_decode($raw);
            $city = $snap->episodes->spec002 ?? null;
            $runs = $db->prepare('SELECT * FROM city_runs WHERE account_id=? AND adventure_id=? ORDER BY generation');
            $runs->execute([$slot['account_id'], $slot['adventure_id']]);
            $recs = $runs->fetchAll();
            $claimed = array_merge($city->archivedRuns ?? [], $city ? [$city->activeRun] : []);
            if (count($recs) < count($claimed)) $bad[] = 'fewer recorded runs than the snapshot claims ' . substr($slot['account_id'], -4);
            $epoch = 0;
            foreach ($claimed as $i => $run) {
                $rec = $recs[$i] ?? null;
                if (!$rec || strcasecmp($rec['run_id'], $run->runId) !== 0) { $bad[] = 'run order/identity differs at generation ' . ($i + 1); continue; }
                foreach (['IC-B1' => 'dispatch', 'IC-B2' => 'verdict'] as $fork => $col) {
                    $saved = $run->choices->{$fork} ?? null;
                    if ($saved !== null) {
                        $epoch++;
                        $stored = json_decode($rec[$col] ?? 'null');
                        if (!$stored || $stored->operationId !== $saved->operationId || $stored->option !== $saved->option) $bad[] = "$fork signature differs in generation " . ($i + 1);
                    } elseif ($i < count($claimed) - 1 && $rec[$col] !== null) $bad[] = "retired run has a recorded $fork the snapshot lacks";
                }
                if ($i < count($claimed) - 1) $epoch++; // retirement
            }
            $live = (int)$db->query("SELECT COALESCE(MAX(generation)-1,0)+COUNT(dispatch)+COUNT(verdict) FROM city_runs WHERE account_id='" . $slot['account_id'] . "' AND adventure_id='" . $slot['adventure_id'] . "'")->fetchColumn();
            if ($slot['city_epoch'] > $live) $bad[] = 'slot epoch exceeds recorded decisions ' . substr($slot['account_id'], -4);
            if (count($recs) === count($claimed) && $slot['city_epoch'] !== $epoch) $bad[] = 'slot epoch is not the snapshot decision count ' . substr($slot['account_id'], -4) . " ($epoch vs {$slot['city_epoch']})";
        }
        foreach ($db->query('SELECT * FROM city_operations') as $op) {
            $rc = json_decode($op['receipt'], true);
            $q = $db->prepare('SELECT * FROM city_runs WHERE account_id=? AND adventure_id=? AND run_id=?');
            $q->execute([$op['account_id'], $rc['adventureId'] ?? '', $rc['runId'] ?? '']);
            $run = $q->fetch();
            if (!$run) { $bad[] = 'operation receipt names a run this owner does not have'; continue; }
            if (($rc['action'] ?? '') === 'replay') {
                $n = $db->prepare('SELECT run_id FROM city_runs WHERE account_id=? AND adventure_id=? AND generation=?');
                $n->execute([$op['account_id'], $rc['adventureId'], $run['generation'] + 1]);
                if (strcasecmp((string)$n->fetchColumn(), (string)$rc['nextRunId']) !== 0) $bad[] = 'replay receipt successor does not exist';
            } else {
                $sig = json_decode($run[$rc['action'] === 'IC-B1' ? 'dispatch' : 'verdict'] ?? 'null');
                if (!$sig || strcasecmp($sig->operationId, $op['operation_id']) !== 0) $bad[] = 'choice receipt has no matching signature';
            }
        }
        foreach ($db->query('SELECT o.* FROM city_observations o LEFT JOIN city_runs r ON r.account_id=o.account_id AND r.adventure_id=o.adventure_id AND r.run_id=o.run_id WHERE r.run_id IS NULL') as $_) $bad[] = 'observation index names an unknown run';
        foreach ($db->query('SELECT r.account_id FROM write_receipts r LEFT JOIN saves s USING(account_id) WHERE s.account_id IS NULL OR r.committed_revision>s.revision') as $_) $bad[] = 'receipt is newer than its slot';
        return $bad;
    }

    /** Stable per-table fingerprints for before/after comparison. $exclude lists tables to skip. */
    public static function tables(PDO $db, ?array $only = null): array
    {
        $out = [];
        $names = $db->query("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")->fetchAll(PDO::FETCH_COLUMN);
        foreach ($names as $t) {
            if ($only !== null && !in_array($t, $only, true)) continue;
            if (in_array($t, ['sessions', 'auth_transactions', 'delete_reauth_proofs', 'operational_counters', 'schema_migrations'], true)) continue;
            $cols = implode(',', array_column($db->query("PRAGMA table_info($t)")->fetchAll(), 'name'));
            $rows = $db->query("SELECT * FROM $t ORDER BY $cols")->fetchAll(PDO::FETCH_ASSOC);
            $out[$t] = ['rows' => count($rows), 'sha256' => hash('sha256', json_encode($rows))];
        }
        return $out;
    }

    public static function open(string $file): PDO
    {
        $p = new PDO('sqlite:' . $file, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
        $p->exec('PRAGMA foreign_keys=ON');
        return $p;
    }
}
