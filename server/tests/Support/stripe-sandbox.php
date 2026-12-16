<?php

declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

// Explicit operator-run sandbox smoke test. PHPUnit discovery and production routing exclude it.
use Stripe\StripeClient;

if (PHP_SAPI !== 'cli' || !in_array($argv[1] ?? null,['--create-and-expire','--interactive','--preview'],true)) {
    fwrite(STDERR,"Usage: php stripe-sandbox.php --create-and-expire | --preview | --interactive\n");
    exit(2);
}
$key = getenv('NQ_STRIPE_SANDBOX_KEY');
$price = getenv('NQ_STRIPE_SANDBOX_PRICE');
if (!is_string($key) || !preg_match('/^(sk|rk)_test_[A-Za-z0-9]{8,240}$/D',$key)
    || !is_string($price) || !preg_match('/^price_[A-Za-z0-9]{4,240}$/D',$price)) {
    fwrite(STDERR,"Supply a Stripe sandbox key and an Episode 1 sandbox Price in NQ_STRIPE_SANDBOX_KEY and NQ_STRIPE_SANDBOX_PRICE.\n");
    exit(2);
}

require_once __DIR__.'/../../vendor/autoload.php';
require_once __DIR__.'/../ApiContractTest.php';

$fixture = new T053ApiFixture('staging');
$status = 1;
$client = new StripeClient($key);
$sessionId = null;
$stage = 'configuration';
try {
    $fixture->config += ['stripeSandboxApiKey'=>$key,'stripeEpisodeOnePriceId'=>$price,
        'stripeSandboxWebhookSecret'=>'whsec_'.bin2hex(random_bytes(30))];
    foreach (['NQ_STRIPE_SANDBOX_LOGO'=>'stripeSandboxLogoFileId','NQ_STRIPE_CHECKOUT_BACKGROUND'=>'stripeCheckoutBackgroundColor'] as $env => $field) {
        $value = getenv($env);
        if ($value !== false && $value !== '') $fixture->config[$field] = $value;
    }
    file_put_contents($fixture->configFile,json_encode($fixture->config,JSON_THROW_ON_ERROR));
    $buyer = $fixture->account('1');
    $other = $fixture->account('2');
    $checkout = fn() => $fixture->request('POST','/commerce/episode-1/checkout',$fixture->fields($buyer));
    $owned = function(array $player) use ($fixture): bool {
        $res = $fixture->request('GET','/commerce/episode-1',$fixture->fields($player));
        if ($res['status'] !== 200) throw new RuntimeException();
        return json_decode($res['body'],true,flags:JSON_THROW_ON_ERROR)['owned'];
    };
    $stage = 'account-read';
    if ($owned($buyer) || $owned($other)) throw new RuntimeException();
    $stage = 'checkout';
    $open = $checkout();
    $stage .= '-'.$open['status'];
    if ($open['status'] !== 200) throw new RuntimeException();
    $link = json_decode($open['body'],true,flags:JSON_THROW_ON_ERROR);
    $sessionId = $fixture->database->connection()->query('SELECT session_id FROM web_orders')->fetchColumn();
    $stage = 'local-session-binding';
    if ($link['status'] !== 'checkout' || !is_string($sessionId)) throw new RuntimeException();
    fwrite(STDOUT,"Stripe created a sandbox Checkout Session for the synthetic account at USD 4.99.\n");
    if (in_array($argv[1],['--interactive','--preview'],true)) {
        $privateLink = $fixture->environment->writeFile('checkout-url.txt',$link['url']);
        fwrite(STDOUT,"The hosted link is in the temporary owner-only file ".$privateLink.". ");
        if ($argv[1] === '--preview') {
            fwrite(STDOUT,"Open the preview, then press Return to expire it.\n");
        } else {
            fwrite(STDOUT,"Complete a sandbox payment, then press Return here. The return page uses game.invalid.\n");
        }
        // EOF also ends an unattended review and proceeds to provider expiry in finally.
        if (fgets(STDIN) === false && $argv[1] !== '--preview') throw new RuntimeException();
    }
    if ($argv[1] === '--interactive') {
        $confirmed = $checkout();
        if ($confirmed['status'] !== 200 || json_decode($confirmed['body'],true)['status'] !== 'owned'
            || !$owned($buyer) || $owned($other)) throw new RuntimeException();
        fwrite(STDOUT,"Provider reconciliation granted only the synthetic buyer access.\n");
    }
    $status = 0;
} catch (Throwable) {
    fwrite(STDERR,"The sandbox smoke check failed at ".$stage.".\n");
} finally {
    try {
        if (is_string($sessionId)) {
            $currentState = $client->checkout->sessions->retrieve($sessionId)->status;
            if ($currentState === 'open') {
                if ($client->checkout->sessions->expire($sessionId)->status !== 'expired') throw new RuntimeException();
                fwrite(STDOUT,"The open sandbox session was expired.\n");
            } elseif ($argv[1] !== '--interactive' && $currentState !== 'expired') {
                throw new RuntimeException();
            }
        }
    } catch (Throwable) { $status = 1; fwrite(STDERR,"Sandbox expiry could not be confirmed.\n"); }
    $fixture->close();
}
exit($status);
