<?php
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
declare(strict_types=1);

require 'server/vendor/autoload.php';
require 'server/tests/ApiContractTest.php';
require_once 'server/src/CampaignSaveParts.php';

$commercialGuide = in_array('--commercial-guide', $argv, true);
$fixture = new T053ApiFixture($commercialGuide ? 'staging' : 'production');
try {
    $migrations = [];
    foreach (['001_game', '002_delete_reauth', '003_campaign_parts'] as $i => $name) {
        $migrations[$i + 1] = file_get_contents("server/migrations/$name.sql");
    }
    $migrations[4] = file_get_contents('server/migrations/004_city_choices.sql');
    $migrations[5] = file_get_contents('server/migrations/005_city_observation_freshness.sql');
    $fixture->database->migrate($migrations);
    $owner = $fixture->account('41');
    if ($commercialGuide) {
        // The Exchange fixture includes paid Level 1 history in the same slot.
        $fixture->config += ['episodeOneLaunchGeneration'=>1, 'stripeMode'=>'test',
            'stripeSandboxApiKey'=>'sk_test_LocalFixtureNeverUsed01', 'stripeSandboxWebhookSecret'=>'whsec_LocalFixtureForNetworkQuestOnly',
            'stripeEpisodeOnePriceId'=>'price_LocalLevelOne'];
        file_put_contents($fixture->configFile, json_encode($fixture->config, JSON_THROW_ON_ERROR));
        $pdo = $fixture->database->connection();
        $pdo->exec('PRAGMA user_version=1');
        $pdo->prepare("INSERT INTO web_orders(id,account_id,sku,provider_mode,price_id,created_at,status,session_id,payment_intent,launch_generation)
            VALUES(?,?,'NQ-EP01','test','price_LocalLevelOne',?,'paid','cs_test_guide','pi_guide',1)")
            ->execute([bin2hex(random_bytes(16)), $owner['id'], time()]);
    }
    while (($line = fgets(STDIN)) !== false) {
        $call = json_decode($line, flags: JSON_THROW_ON_ERROR);
        $headers = ['Cookie'=>$owner['cookie'], 'Origin'=>$fixture->origin] + (array)$call->headers;
        $response = $fixture->request($call->method, $call->path, $headers, $call->body);
        unset($response['headers']['set-cookie']);
        echo json_encode($response, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES) . "\n";
    }
} finally { $fixture->close(); }
