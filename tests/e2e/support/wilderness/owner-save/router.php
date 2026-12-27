<?php
declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Disposable loopback HTTPS bridge for the owner's three-realm save trial. It composes the REAL
// Auth, Save, Preferences, Account, CityChoice and Wilderness route classes. Only the two provider
// HTTP calls are replaced, by an in-process handler that cannot reach any network.

use Firebase\JWT\JWT;
use GuzzleHttp\Promise\Create;
use GuzzleHttp\Psr7\Response;
use NetworkQuest\{AccountDeletion, Configuration, Database, DeletionLedger, DeletionRetentionPolicy, EpisodeOneSavePolicy,
    HttpRequest, RecoveryAccountAccess, RequestRejected, Router, SaveRepository, SaveValidator, Security, Sessions};
use NetworkQuest\Identity\{AuthTransactions, GitHub, Google};
use NetworkQuest\Routes\{Account, Auth, CityChoice, Preferences, Save, Wilderness};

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
$root = dirname(__DIR__, 5);
require_once $root.'/server/src/Application.php';
require_once $root.'/server/src/CityRuns.php';
require_once $root.'/server/src/CampaignSaveParts.php';
require_once $root.'/server/src/CampaignChoicePolicy.php';
require_once $root.'/server/src/Routes/CityChoice.php';
require_once $root.'/server/src/Routes/Wilderness.php';

try {
    $roots = [$root, $root.'/server/public'];
    $config = Configuration::load($directory.'/configuration.json', $roots);
    if (!preg_match('#^https://127\.0\.0\.1:[1-9][0-9]{0,4}$#D', $config->origin)
        || $config->databasePath !== $directory.'/synthetic.sqlite') throw new LogicException('Local fixture only.');
    $fields = (new HttpRequest($config->origin, $token))->fields($_SERVER, getallheaders());
    $path = explode('?', $_SERVER['REQUEST_URI'], 2)[0];
    // A simulated outage: the account service answers 503 for saves and Wilderness decisions.
    $target = substr($path, strlen(Router::API_BASE));
    if (str_starts_with($path, Router::API_BASE.'/') && (str_starts_with($target, '/save') || str_starts_with($target, '/wilderness/'))
        && @file_get_contents($directory.'/outage.flag') === 'on') {
        $result = Security::problem(new RequestRejected('unavailable'));
        http_response_code($result['status']);
        foreach ($result['headers'] as $name=>$value) header($name.': '.$value);
        echo $result['body'];
        exit;
    }
    $database = Database::open($config->databasePath, $roots);
    $ledger = DeletionLedger::open($config->ledgerFile, $roots, $config->rollbackRoots,
        new DeletionRetentionPolicy($config->backupSeconds, $config->restorationSeconds, $config->retentionEvidence));
    $access = new RecoveryAccountAccess($database, $ledger);
    $sessions = new Sessions($database);
    $security = new Security($database, $config->origin, $config->rateKey);
    $transactions = new AuthTransactions($database, $sessions, $access);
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
    $episodePolicy = new EpisodeOneSavePolicy(0);
    $auth = new Auth($database, $sessions, $security,
        new Google($transactions, $config->googleClientId, $config->googleClientSecret, $config->googleCallback, httpHandler:$handler),
        new GitHub($transactions, $config->githubClientId, $config->githubClientSecret, $config->githubCallback, httpHandler:$handler),
        $access, $config->origin, episodePolicy:$episodePolicy);
    $policy = json_decode(file_get_contents($root.'/server/content/save-policy.generated.json'), flags:JSON_THROW_ON_ERROR);
    $validator = new SaveValidator($policy->policies);
    $repository = new SaveRepository($database, $sessions, $security, $validator,
        [['saveSchemaVersion'=>1, 'contentVersion'=>'0.9.1'], ['saveSchemaVersion'=>1, 'contentVersion'=>'1.0.0'],
         ['saveSchemaVersion'=>2, 'contentVersion'=>'2.0.0']],
        $access, route:$config->apiPath.'/save', campaignWrites:true, episodePolicy:$episodePolicy, wildernessWrites:true);
    $router = new Router(['environment'=>'local', 'proxy_token'=>$token],
        $auth, new Save($database, $sessions, $security, $repository, $access),
        preferences:new Preferences($database, $sessions, $security, $access),
        account:new Account($database, $sessions, $security, $access, new AccountDeletion($database, $sessions, $security, $access, $ledger)),
        cityChoice:new CityChoice($database, $sessions, $security, $access, $validator, $repository),
        wilderness:new Wilderness($database, $sessions, $security, $access,
            $repository->episodePolicy, $repository->wildernessWrites));
    if (str_starts_with($path, Router::API_BASE.'/')) {
        $result = $router->handleServer($_SERVER, $fields, fopen('php://input', 'rb'));
    } else {
        http_response_code(404);
        exit;
    }
} catch (Throwable $error) {
    $result = Security::problem($error);
}
http_response_code($result['status']);
foreach ($result['headers'] as $name=>$value) header($name.': '.$value);
echo $result['body'];
