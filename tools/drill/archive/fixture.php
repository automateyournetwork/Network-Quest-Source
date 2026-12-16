<?php
declare(strict_types=1);
// LOCAL ISOLATED site fixture for T164/T169/T170. Serves an extracted release package at its registered base
// behind a loopback-only TLS proxy (disposable CA). Not a live host: Apache/LiteSpeed rules are EMULATED by router.php.
// Usage: php fixture.php PKG ROOT(new dir) REPO
if (PHP_SAPI !== 'cli' || $argc < 4) exit(2);
[$self, $pkg, $root, $repo] = $argv;
// Optional fifth argument 'commerce': a sandbox-mode synthetic Stripe configuration, launch generation 1 and local Price placeholders.
// No Stripe API client call is ever made: orders are reserved by the archive's own StripeOrders code and events are signed locally.
$commerce = ($argv[4] ?? '') === 'commerce';
$pkg = realpath($pkg); if (!$pkg || file_exists($root)) { fwrite(STDERR, "bad args\n"); exit(2); }
// A source checkout does not contain the ignored development runtime. Check
// the launcher binary before creating even a disposable stage or PHP worker.
$node = getenv('NQ_TEST_NODE_BIN') ?: $repo . '/.runtime/node-v26.13.1-darwin-arm64/bin/node';
$runtimeError = "Pinned Node 26.13.1 executable required (NQ_TEST_NODE_BIN).\n";
if (!str_starts_with($node, '/') || !is_file($node) || !is_executable($node)) {
    fwrite(STDERR, $runtimeError); exit(2);
}
$probe = proc_open([$node, '--version'], [0 => ['file', '/dev/null', 'r'], 1 => ['pipe', 'w'],
    2 => ['file', '/dev/null', 'w']], $output, null, ['LANG' => 'C']);
if (!is_resource($probe)) { fwrite(STDERR, $runtimeError); exit(2); }
$version = stream_get_contents($output[1]); fclose($output[1]);
if (proc_close($probe) !== 0 || trim((string)$version) !== 'v26.13.1') {
    fwrite(STDERR, $runtimeError); exit(2);
}
mkdir($root, 0700, true); $root = realpath($root);
$manifest = json_decode(file_get_contents($pkg . '/public/arcade/play/network-quest/release.json'), true, 512, JSON_THROW_ON_ERROR);
$base = $manifest['gamePath'];
$pub = $pkg . '/public';
foreach (['game', 'ledger', 'work', 'site'] as $d) mkdir("$root/$d", 0700);
file_put_contents("$root/site/index.html", "<!doctype html><title>Fixture arcade</title><h1>Fixture arcade home</h1><a href=\"/arcade/\">Arcade</a>");
file_put_contents("$root/site/arcade.html", "<!doctype html><title>Fixture arcade</title><h1>Fixture arcade listing</h1><a href=\"{$base}\">Network Quest</a>");
$l = stream_socket_server('tcp://127.0.0.1:0'); $phpPort = (int)substr(stream_socket_get_name($l, false), strrpos(stream_socket_get_name($l, false), ':') + 1); fclose($l);
if (in_array($phpPort, [4173, 5173], true)) { fwrite(STDERR, "reserved port\n"); exit(2); }
$token = bin2hex(random_bytes(32));
$cfgFile = "$root/work/configuration.json";
$dummy = 'https://127.0.0.1:9';
$conf = ['origin' => $dummy, 'gamePath' => $base, 'databasePath' => "$root/game/data.sqlite", 'ledgerFile' => "$root/ledger/deletions.sqlite",
  'rateKey' => rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '='), 'googleClientId' => 'synthetic-local', 'googleClientSecret' => 'synthetic-local',
  'githubClientId' => 'synthetic-local', 'githubClientSecret' => 'synthetic-local',
  'googleCallback' => $dummy . $manifest['api']['path'] . '/auth/google/callback', 'githubCallback' => $dummy . $manifest['api']['path'] . '/auth/github/callback',
  'rollbackRoots' => ["$root/game"], 'backupSeconds' => 604800, 'restorationSeconds' => 86400, 'retentionEvidence' => 'local-disposable-fixture'];
if ($commerce) $conf += ['episodeOneLaunchGeneration' => 1, 'stripeMode' => 'test', 'stripeSandboxApiKey' => 'sk_test_LocalFixtureNeverUsed01', 'stripeSandboxWebhookSecret' => 'whsec_LocalFixtureForNetworkQuestOnly',
  'stripeEpisodeOnePriceId' => 'price_LocalLevelOne', 'stripeEpisodeTwoPriceId' => 'price_LocalLevelTwo', 'stripeEpisodeTwoUpgradePriceId' => 'price_LocalUpgrade', 'stripeBundlePriceId' => 'price_LocalBundle'];
file_put_contents($cfgFile, json_encode($conf)); chmod($cfgFile, 0600);
foreach (["$root/ledger/deletions.sqlite", "$root/ledger/deletions.sqlite.lock"] as $f) { touch($f); chmod($f, 0600); }
putenv('NQ_DOCUMENT_ROOTS_JSON=' . json_encode([$pub]));
require $pkg . '/private/server/src/Application.php';
$roots = [$pub];
$cfg = NetworkQuest\Configuration::load($cfgFile, $roots);
$db = NetworkQuest\Database::open($cfg->databasePath, $roots);
$db->migrate();
// The archive is a campaign archive: it ships game migrations 3 to 5 beside 1 and 2. They are installed by the operator, in order, after the packaged step.
$campaignSql = [];
foreach (['001_game', '002_delete_reauth', '003_campaign_parts', '004_city_choices', '005_city_observation_freshness'] as $i => $name) $campaignSql[$i + 1] = file_get_contents($pkg . '/private/server/migrations/' . $name . '.sql');
$db->migrate($campaignSql);
if ($commerce) $db->connection()->exec('PRAGMA user_version=1');
NetworkQuest\DeletionLedger::initialize($cfg->ledgerFile, $roots, $cfg->rollbackRoots, new NetworkQuest\DeletionRetentionPolicy($cfg->backupSeconds, $cfg->restorationSeconds, $cfg->retentionEvidence));
$pdo = $db->connection(); $id = '70000000-0000-4000-8000-000000000001';
$pdo->prepare('INSERT INTO accounts(id,created_at) VALUES(?,?)')->execute([$id, time()]);
$pdo->prepare('INSERT INTO identities(account_id,provider,subject,display_name) VALUES(?,?,?,?)')->execute([$id, 'github', '70001', 'Synthetic staged player']);
$pdo->prepare('INSERT INTO preferences(account_id) VALUES(?)')->execute([$id]);
$sessions = new NetworkQuest\Sessions($db);
$guest = $sessions->bootstrap(null);
$auth = $db->immediate(fn(PDO $p) => $sessions->rotateWithin($p, $guest['context'], $id));
$cookie = explode(';', $auth['setCookie'], 2)[0]; $csrf = $auth['csrfToken'];
$migrations = count($db->readMigrationChecksums());
unset($pdo, $sessions, $guest, $auth, $db); gc_collect_cycles();
// TLS cert
$cnf = "$root/work/openssl.cnf";
file_put_contents($cnf, "[req]\ndistinguished_name=dn\nx509_extensions=server\nprompt=no\n[dn]\nCN=127.0.0.1\n[server]\nsubjectAltName=IP:127.0.0.1\nbasicConstraints=critical,CA:TRUE\nkeyUsage=critical,digitalSignature,keyEncipherment,keyCertSign\nextendedKeyUsage=serverAuth\n");
$o = ['config' => $cnf, 'digest_alg' => 'sha256', 'private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA, 'x509_extensions' => 'server'];
$key = openssl_pkey_new($o); $csr = openssl_csr_new(['commonName' => '127.0.0.1'], $key, $o);
$crt = openssl_csr_sign($csr, null, $key, 1, $o, random_int(1, PHP_INT_MAX));
openssl_pkey_export($key, $keyPem, null, $o); openssl_x509_export($crt, $crtPem);
file_put_contents("$root/work/ca.pem", $crtPem); file_put_contents("$root/work/key.pem", $keyPem); chmod("$root/work/key.pem", 0600);
$php = proc_open([PHP_BINARY, '-d', 'display_errors=0', '-d', 'log_errors=0', '-d', 'auto_prepend_file=', '-d', 'auto_append_file=', '-d', 'expose_php=0',
  '-S', "127.0.0.1:$phpPort", '-t', $pub, __DIR__ . '/router.php'],
  [0 => ['file', '/dev/null', 'r'], 1 => ['file', '/dev/null', 'w'], 2 => ['file', "$root/work/php.err", 'w']], $u, "$root/work",
  ['LANG' => 'C', 'LC_ALL' => 'C', 'TMPDIR' => "$root/work", 'PHP_CLI_SERVER_WORKERS' => '16', 'NQ_ENVIRONMENT' => 'local', 'NQ_DEV_PROXY_TOKEN' => $token,
   'NQ_CONFIG_FILE' => $cfgFile, 'NQ_DOCUMENT_ROOTS_JSON' => json_encode($roots), 'NQ_GAME_BASE' => $base, 'NQ_API_BASE' => $manifest['api']['path'],
   'SITE_DIR' => "$root/site", 'SITE_PKG' => $pkg]);
if (!is_resource($php)) { fwrite(STDERR, "php failed\n"); exit(1); }
$proxy = null;
// Include early exits. Only terminate workers of this running test process.
register_shutdown_function(static function () use ($php, &$proxy): void {
    foreach ([$proxy, $php] as $process) {
        if (!is_resource($process)) continue;
        $status = proc_get_status($process);
        if ($status['running']) {
            if ($process === $php) exec('pkill -9 -P ' . (int)$status['pid'] . ' 2>/dev/null');
            proc_terminate($process); usleep(100000);
            if (proc_get_status($process)['running']) proc_terminate($process, 9);
        }
        proc_close($process);
    }
});
for ($i = 0, $ok = false; $i < 150; $i++) { $s = @stream_socket_client("tcp://127.0.0.1:$phpPort", $e, $m, 0.05); if ($s) { fclose($s); $ok = true; break; } usleep(20000); }
if (!$ok) { fwrite(STDERR, "php did not start\n"); exit(1); }
// A separate large-campaign measurement can use the API's per-request deadline.
// Keep the normal drill transport (including strict recovery faults) at two seconds.
$profile = ($argv[5] ?? '') === 'profile';
if ($profile && (!$commerce || PHP_SAPI !== 'cli' || dirname($root,2)!==realpath('/tmp')
    || !preg_match('~^nq-measure-[A-Za-z0-9]{6}$~D',basename(dirname($root))))) exit(2);
$proxy = proc_open([$node, __DIR__ . '/proxy.mjs', "$root/work/ca.pem", "$root/work/key.pem", (string)$phpPort, $profile ? 'profile' : 'drill'],
  [0 => ['file', '/dev/null', 'r'], 1 => ['pipe', 'w'], 2 => ['file', "$root/work/proxy.err", 'w']], $pipes, "$root/work", ['LANG' => 'C', 'LC_ALL' => 'C', 'NQ_PROXY_TOKEN' => $token]);
if (!is_resource($proxy) || !isset($pipes[1]) || !is_resource($pipes[1])) { fwrite(STDERR, "proxy did not start\n"); exit(1); }
stream_set_timeout($pipes[1], 8);
$line = fgets($pipes[1]); $info = json_decode((string)$line, true);
if (!preg_match('~^https://127\.0\.0\.1:[1-9][0-9]{0,4}$~D', $info['origin'] ?? '')) { fwrite(STDERR, "proxy failed\n"); exit(1); }
$conf['origin'] = $info['origin']; foreach (['google', 'github'] as $p) $conf[$p . 'Callback'] = $info['origin'] . $manifest['api']['path'] . "/auth/$p/callback";
file_put_contents($cfgFile, json_encode($conf));
$proxyPort = (int)substr($info['origin'], strrpos($info['origin'], ':') + 1);
if (in_array($proxyPort, [4173, 5173], true)) { fwrite(STDERR, "reserved port\n"); exit(1); }
echo json_encode(['origin' => $info['origin'], 'base' => $base, 'ca' => "$root/work/ca.pem", 'cookie' => $cookie, 'csrf' => $csrf, 'accountId' => $id,
  'migrations' => $migrations, 'phpPort' => $phpPort, 'phpVersion' => PHP_VERSION, 'root' => $root, 'dbPath' => $conf['databasePath']], JSON_UNESCAPED_SLASHES) . "\n";
fflush(STDOUT);
// Run until stdin closes or a "stop" line arrives. A "db" line returns a query result for audits (read only).
$stdin = fopen('php://stdin', 'r');
// An idle parent can spend several minutes running the browser matrix.
// Wait for a control command or EOF rather than interpreting a platform
// socket read timeout as a shutdown request. No HTTP timeout is changed.
while (true) {
  $read = [$stdin]; $write = $except = null;
  if (stream_select($read, $write, $except, null) !== 1) break;
  $cmd = fgets($stdin);
  if ($cmd === false) break;
  $c = json_decode($cmd, true);
  if (($c['kind'] ?? '') === 'stop') break;
  if (($c['kind'] ?? '') === 'order') {
    // Reserve a pending order through the archive's own StripeOrders (what POST /commerce/<sku>/checkout does before it calls Stripe).
    $d3 = NetworkQuest\Database::open($conf['databasePath'], $roots);
    $o = $d3->immediate(fn(PDO $p) => NetworkQuest\StripeOrders::reserve($p, $id, $c['price'], null, 'test', false, null, $c['sku']));
    unset($d3); echo json_encode(['order' => $o['id'], 'sku' => $o['sku'], 'status' => $o['status']]) . "\n"; fflush(STDOUT);
  }
  if (($c['kind'] ?? '') === 'save') {
    $d2 = NetworkQuest\Database::open($conf['databasePath'], $roots); $r = $d2->connection()->query('SELECT revision,schema_version,adventure_id,payload_hash FROM saves')->fetchAll(PDO::FETCH_ASSOC);
    unset($d2); echo json_encode(['saves' => $r]) . "\n"; fflush(STDOUT);
  }
}
