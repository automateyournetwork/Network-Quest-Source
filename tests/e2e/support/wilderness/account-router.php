<?php
declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Disposable HTTPS bridge. The installed application does not accept the T068 migration.

use Firebase\JWT\JWT;
use GuzzleHttp\Promise\Create;
use GuzzleHttp\Psr7\Response;
use NetworkQuest\{AccountDeletion, Configuration, Database, DeletionLedger, DeletionRetentionPolicy, HttpRequest,
    RecoveryAccountAccess, Router, SaveRepository, SaveValidator, Security, Sessions};
use NetworkQuest\Identity\{AuthTransactions, GitHub, Google};
use NetworkQuest\Routes\{Account, Auth, Save};

$token = getenv('NQ_DEV_PROXY_TOKEN');
if (PHP_SAPI !== 'cli-server' || !isset($directory) || !is_string($token) || $token === ''
    || !hash_equals($token, $_SERVER['HTTP_X_NQ_DEV_PROXY'] ?? '') || $_SERVER['REMOTE_ADDR'] !== '127.0.0.1') {
    http_response_code(404);
    exit;
}
if ($_SERVER['REQUEST_URI'] === '/__nq_dev_ready') {
    header('X-NQ-Dev-Ready: '.$token);
    http_response_code(204);
    exit;
}
$root = dirname(__DIR__, 4);
require_once $root.'/server/src/Application.php';
require_once $root.'/server/src/CityRuns.php';
require_once $root.'/server/src/CampaignSaveParts.php';
require_once $root.'/server/src/CampaignChoicePolicy.php';

try {
    $roots = [$root, $root.'/server/public'];
    $config = Configuration::load($directory.'/configuration.json', $roots);
    if (!preg_match('#^https://127\.0\.0\.1:[1-9][0-9]{0,4}$#D', $config->origin)
        || $config->databasePath !== $directory.'/synthetic.sqlite') throw new LogicException('Local fixture only.');
    $fields = (new HttpRequest($config->origin, $token))->fields($_SERVER, getallheaders());
    $database = Database::open($config->databasePath, $roots);
    $ledger = DeletionLedger::open($config->ledgerFile, $roots, $config->rollbackRoots,
        new DeletionRetentionPolicy($config->backupSeconds, $config->restorationSeconds, $config->retentionEvidence));
    $access = new RecoveryAccountAccess($database, $ledger);
    $sessions = new Sessions($database);
    $security = new Security($database, $config->origin, $config->rateKey);
    $transactions = new AuthTransactions($database, $sessions, $access);

    // Mirror AuthRoutesTest with a unique in-memory key per Google exchange. The intercepted
    // synthetic provider echoes the OIDC nonce as its local code. No provider HTTP is possible.
    $handler = static function ($request) use ($config) {
        static $jwk = null;
        $url = (string)$request->getUri();
        if ($url === 'https://oauth2.googleapis.com/token') {
            parse_str((string)$request->getBody(), $form);
            $key = openssl_pkey_new(['private_key_bits'=>2048, 'private_key_type'=>OPENSSL_KEYTYPE_RSA]);
            $rsa = openssl_pkey_get_details($key)['rsa'];
            $jwk = ['kty'=>'RSA', 'kid'=>'disposable', 'alg'=>'RS256', 'use'=>'sig',
                'n'=>JWT::urlsafeB64Encode($rsa['n']), 'e'=>JWT::urlsafeB64Encode($rsa['e'])];
            $body = ['access_token'=>'synthetic', 'id_token'=>JWT::encode([
                'iss'=>'https://accounts.google.com', 'aud'=>$config->googleClientId, 'sub'=>'synthetic-T053-subject-73',
                'iat'=>time(), 'exp'=>time()+300, 'nonce'=>$form['code'], 'name'=>'Google traveler'],
                $key, 'RS256', 'disposable')];
        } else {
            $body = match ($url) {
                'https://www.googleapis.com/oauth2/v3/certs'=>['keys'=>[$jwk]],
                'https://github.com/login/oauth/access_token'=>['access_token'=>'synthetic', 'token_type'=>'bearer', 'scope'=>''],
                'https://api.github.com/user'=>['id'=>5300074, 'name'=>'GitHub traveler'],
                default=>throw new LogicException('No external connections.'),
            };
        }
        return Create::promiseFor(new Response(200, ['Content-Type'=>'application/json'], json_encode($body, JSON_THROW_ON_ERROR)));
    };
    $episodePolicy = new NetworkQuest\EpisodeOneSavePolicy(($extension ?? null) === __DIR__.'/account-transfer.php' ? 1 : 0);
    $auth = new Auth($database, $sessions, $security,
        new Google($transactions, $config->googleClientId, $config->googleClientSecret, $config->googleCallback, httpHandler:$handler),
        new GitHub($transactions, $config->githubClientId, $config->githubClientSecret, $config->githubCallback, httpHandler:$handler),
        $access, $config->origin, episodePolicy:$episodePolicy);
    $policy = json_decode(file_get_contents($root.'/server/content/save-policy.generated.json'), flags:JSON_THROW_ON_ERROR);
    $repository = new SaveRepository($database, $sessions, $security, new SaveValidator($policy->policies),
        [], $access, campaignWrites:true, episodePolicy:$episodePolicy);
    $router = new Router(['environment'=>'local', 'proxy_token'=>$token],
        $auth, new Save($database, $sessions, $security, $repository, $access),
        account:new Account($database, $sessions, $security, $access,
            new AccountDeletion($database, $sessions, $security, $access, $ledger)));
    $path = explode('?', $_SERVER['REQUEST_URI'], 2)[0];
    $allowed = ['GET'=>['/session','/save','/auth/github/callback','/auth/google/callback'],
        'POST'=>['/logout','/auth/github/start','/auth/google/start']];
    if (str_starts_with($path, Router::API_BASE.'/')
        && in_array(substr($path, strlen(Router::API_BASE)), $allowed[$_SERVER['REQUEST_METHOD']] ?? [], true)) {
        $result = $router->handleServer($_SERVER, $fields, fopen('php://input', 'rb'));
    } elseif (isset($extension) && str_starts_with($path, Router::API_BASE.'/')
        && in_array($_SERVER['REQUEST_METHOD'], ['GET','POST','PUT'], true)) {
        // T076/T077 own their extra routes. Each sibling must allowlist its
        // exact method and target and enforce normal session, CSRF and rights.
        $result = require $extension;
    } else {
        http_response_code(405);
        exit;
    }
} catch (Throwable $error) {
    $result = Security::problem($error);
}
http_response_code($result['status']);
foreach ($result['headers'] as $name=>$value) header($name.': '.$value);
echo $result['body'];
