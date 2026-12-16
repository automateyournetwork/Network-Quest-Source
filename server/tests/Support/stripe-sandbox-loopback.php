<?php

declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

// Explicit operator-run acceptance on newly allocated accounts. No input selects an existing order.
use NetworkQuest\Router;
use NetworkQuest\StripeOrders;
use NetworkQuest\Tests\Support\TestEnvironment;
use Stripe\StripeClient;

require_once __DIR__.'/../../vendor/autoload.php';
require_once __DIR__.'/../ApiContractTest.php';

final class SandboxCheckFailed extends RuntimeException {}

function check(bool $value, string $description): void
{
    if (!$value) throw new SandboxCheckFailed($description);
}

function sandboxTaxScenario(): array
{
    $taxCode = getenv('NQ_STRIPE_SANDBOX_TAX_CODE');
    $tax = getenv('NQ_STRIPE_SANDBOX_EXPECTED_TAX_CENTS');
    $address = json_decode((string)getenv('NQ_STRIPE_SANDBOX_CA_ADDRESS'), true);
    check(is_string($taxCode) && preg_match('/^txcd_[0-9]{8}$/D', $taxCode) === 1, 'Supply the approved sandbox product tax code.');
    check(is_string($tax) && preg_match('/^[1-9][0-9]{0,3}$/D', $tax) === 1, 'Supply the expected positive test tax in USD cents.');
    check(is_array($address) && ($address['country'] ?? '') === 'CA'
        && in_array($address['state'] ?? '', ['AB','BC','MB','NB','NL','NS','NT','NU','ON','PE','QC','SK','YT'], true)
        && is_string($address['postal_code'] ?? null) && preg_match('/^[A-Z][0-9][A-Z] ?[0-9][A-Z][0-9]$/D', $address['postal_code']) === 1,
        'Supply a Canadian test country, province and postal code.');
    foreach (['line1','city'] as $field) {
        check(is_string($address[$field] ?? null) && trim($address[$field]) !== '' && mb_strlen($address[$field]) <= 120
            && preg_match('/\p{C}/u', $address[$field]) === 0, 'Supply a Canadian test street and city.');
    }
    $required = ['country','state','postal_code','line1','city'];
    return ['taxCode'=>$taxCode, 'expectedTax'=>(int)$tax, 'address'=>array_intersect_key($address, array_flip($required))];
}

function checkSettledSandboxTax(array $session, array $scenario): int
{
    $address = $session['customer_details']['address'] ?? [];
    $details = $session['total_details'] ?? [];
    $expected = $scenario['address'];
    check(($session['livemode'] ?? null) === false && ($session['currency'] ?? null) === 'usd'
        && ($session['status'] ?? null) === 'complete' && ($session['payment_status'] ?? null) === 'paid'
        && ($session['automatic_tax']['enabled'] ?? null) === true && ($session['automatic_tax']['status'] ?? null) === 'complete'
        && ($session['billing_address_collection'] ?? null) === 'required', 'Automatic tax was not completed on the paid sandbox Checkout.');
    check(($address['country'] ?? null) === 'CA' && ($address['state'] ?? null) === $expected['state']
        && is_string($address['postal_code'] ?? null)
        && str_replace(' ', '', strtoupper($address['postal_code'])) === str_replace(' ', '', $expected['postal_code']),
        'Settled Canadian tax location differs from the supplied fixture.');
    $total = 499 + $scenario['expectedTax'];
    check(($session['amount_subtotal'] ?? null) === 499 && ($details['amount_tax'] ?? null) === $scenario['expectedTax']
        && ($details['amount_discount'] ?? null) === 0 && ($details['amount_shipping'] ?? 0) === 0
        && ($session['amount_total'] ?? null) === $total, 'Paid Checkout disagrees with the exclusive subtotal, tax or gross total.');
    return $total;
}

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') !== __FILE__) return;
if (PHP_SAPI !== 'cli' || !in_array($argv[1] ?? '', ['--check-tax-inputs','--new-checkout-refund-and-expiry'], true)) exit(2);
try {
    $scenario = sandboxTaxScenario();
} catch (SandboxCheckFailed $error) {
    fwrite(STDERR, $error->getMessage()."\n");
    exit(2);
}
if ($argv[1] === '--check-tax-inputs') {
    fwrite(STDOUT, "PASS Canadian sandbox tax scenario inputs.\n");
    exit(0);
}
$key = getenv('NQ_STRIPE_SANDBOX_KEY');
$price = getenv('NQ_STRIPE_SANDBOX_PRICE');
$cli = getenv('NQ_STRIPE_CLI_BIN');
$cliConfig = getenv('NQ_STRIPE_CLI_CONFIG_HOME');
check(is_string($key) && preg_match('/^(sk|rk)_test_[a-zA-Z0-9]+$/D', $key) && getenv('STRIPE_API_KEY') === $key,
    'The sandbox wrapper must supply matching test keys.');
check(is_string($price) && is_string($cli) && is_executable($cli) && is_string($cliConfig) && is_dir($cliConfig),
    'Supply the test Price, Stripe CLI binary and private isolated CLI configuration directory.');
check((fileperms($cliConfig) & 0077) === 0, 'Expected a private CLI configuration directory.');
umask(0077);
$client = new StripeClient($key);
$fixture = new T053ApiFixture('local');
$pdo = $fixture->database->connection();
$listener = null;
$orders = [];
$status = 1;
try {
    $pdo->exec('PRAGMA user_version=1');
    $fixture->startWire();
    $webhookPath = Router::API_BASE.'/commerce/stripe/webhook';
    $listenerLog = $fixture->environment->writeFile('listener.log', '');
    $listener = proc_open([$cli, 'listen', '--events',
        'checkout.session.completed,checkout.session.expired,charge.refunded', '--events-from', '@self',
        '--forward-to', $fixture->origin.$webhookPath, '--skip-verify'],
        [0=>['file','/dev/null','r'], 1=>['file',$listenerLog,'a'], 2=>['file',$listenerLog,'a']], $unused,
        $cliConfig, ['STRIPE_API_KEY'=>$key, 'STRIPE_NO_AUTO_UPDATE'=>'1', 'XDG_CONFIG_HOME'=>$cliConfig,
            'HOME'=>$cliConfig, 'LANG'=>'C', 'PATH'=>'/usr/bin:/bin']);
    check(is_resource($listener), 'Listener launch failed.');
    $secret = null;
    for ($i = 0; $i < 160 && proc_get_status($listener)['running']; $i++) {
        if (preg_match('/whsec_[a-zA-Z0-9]+/', file_get_contents($listenerLog), $match)) { $secret = $match[0]; break; }
        usleep(200000);
    }
    check(is_string($secret), 'Listener did not become ready.');
    $fixture->config += ['stripeMode'=>'test', 'stripeEpisodeOnePriceId'=>$price, 'stripeSandboxApiKey'=>$key,
        'stripeSandboxWebhookSecret'=>$secret, 'stripeSandboxLogoFileId'=>getenv('NQ_STRIPE_SANDBOX_LOGO'),
        'stripeEpisodeOneTaxCode'=>$scenario['taxCode'], 'episodeOneLaunchGeneration'=>1];
    file_put_contents($fixture->configFile, json_encode($fixture->config, JSON_THROW_ON_ERROR));
    $buyer = $fixture->account('1', 'google');
    $other = $fixture->account('2', 'github');
    $request = static function (array $account, string $method, string $path, int $status, array $headers = [], string $body = '') use ($fixture): array {
        $res = $fixture->request($method, $path, $fixture->fields($account)+$headers, $body, true);
        check($res['status'] === $status, "Game $method $path returned ".$res['status']." (expected $status).");
        return json_decode($res['body'], true, flags:JSON_THROW_ON_ERROR);
    };
    $owned = static fn(array $account): bool => $request($account, 'GET', '/commerce/episode-1', 200)['owned'];
    check(!$owned($buyer) && !$owned($other), 'Both accounts must start free.');
    $newOrder = static function (array $account) use ($request, $client, $price, $pdo, $scenario): array {
        $catalog = $client->prices->retrieve($price, ['expand'=>['product','currency_options']]);
        check($catalog->tax_behavior === 'exclusive' && $catalog->product->tax_code === $scenario['taxCode']
            && StripeOrders::priceMatches($catalog->toArray(), $price, false, true, $scenario['taxCode']),
            'Sandbox catalog must identify the approved tax code and exclusive USD 4.99 price.');
        $result = $request($account, 'POST', '/commerce/episode-1/checkout', 200);
        $q = $pdo->prepare('SELECT * FROM web_orders WHERE account_id=?');
        $q->execute([$account['id']]);
        $rows = $q->fetchAll();
        check(count($rows) === 1 && $rows[0]['status'] === 'pending' && $rows[0]['provider_mode'] === 'test'
            && $rows[0]['launch_generation'] === 1 && $rows[0]['tax_code'] === $scenario['taxCode'], 'New tax-configured test order required.');
        $order = $rows[0];
        $session = $client->checkout->sessions->retrieve($order['session_id']);
        check(StripeOrders::sessionMatches($session->toArray(), $order) && $session->status === 'open'
            && $session->payment_status === 'unpaid' && $result['status'] === 'checkout'
            && $session->url === $result['url'] && $session->automatic_tax->enabled === true
            && $session->billing_address_collection === 'required' && $session->amount_subtotal === 499,
            'Fresh test Checkout must preserve the exclusive USD 4.99 subtotal and collect an address for automatic tax.');
        return $order;
    };
    $sessionForOrder = static function(array $order) use ($client): \Stripe\Checkout\Session {
        $session = $client->checkout->sessions->retrieve($order['session_id'], ['expand'=>['payment_intent.latest_charge']]);
        check(StripeOrders::sessionMatches($session->toArray(), $order) && $session->livemode === false,
            'Test session must still match the original order.');
        return $session;
    };
    $eventFor = static function(array $order, string $status, string $type) use ($pdo, $client, $listenerLog): \Stripe\Event {
        // Poll SQLite only. An ownership GET would itself reconcile the provider session.
        $query = $pdo->prepare('SELECT e.event_id FROM web_payment_events e JOIN web_orders o ON o.id=e.order_id WHERE o.id=? AND o.status=?');
        for ($attempt=0; $attempt < 100; $attempt++) {
            $query->execute([$order['id'], $status]);
            foreach ($query->fetchAll(PDO::FETCH_COLUMN) as $id) {
                $event = $client->events->retrieve($id);
                check($event->livemode === false && $event->data->object->metadata->order === $order['id'],
                    'Event disagrees with the new sandbox order.');
                if ($event->type === $type && preg_match('/\[204\].*'.preg_quote($id,'/').'/', file_get_contents($listenerLog))) return $event;
            }
            usleep(300000);
        }
        throw new SandboxCheckFailed("No acknowledged $type receipt in expected state.");
    };
    $refund = static function(array $order) use ($client, $sessionForOrder, $scenario): void {
        $session = $sessionForOrder($order);
        $total = checkSettledSandboxTax($session->toArray(), $scenario);
        $intent = $session->payment_intent;
        $charge = $intent->latest_charge;
        check($session->payment_status === 'paid' && $intent->livemode === false && $charge->livemode === false
            && $charge->metadata->order === $order['id'] && $charge->metadata->sku === StripeOrders::SKU
            && $charge->metadata->app === 'network-quest' && $charge->payment_intent === $intent->id
            && $intent->currency === 'usd' && $intent->amount_received === $total && $charge->currency === 'usd'
            && $charge->amount === $total && $charge->amount_captured === $total && $charge->paid === true,
            'Refund target must be the one charge from this new paid sandbox session.');
        $result = $client->refunds->create(['charge'=>$charge->id, 'amount'=>$charge->amount], ['idempotency_key'=>'nq-t010-refund-'.$order['id']]);
        check($result->charge === $charge->id && $result->payment_intent === $intent->id
            && $result->currency === 'usd' && $result->amount === $total && $result->status === 'succeeded', 'Full test refund not confirmed.');
    };
    $expire = static function(array $order) use ($sessionForOrder, $client): void {
        $session = $sessionForOrder($order);
        check($session->status === 'open' && $session->payment_status === 'unpaid' && $session->payment_intent === null,
            'Only this new unpaid sandbox checkout can expire.');
        $result = $client->checkout->sessions->expire($session->id);
        check($result->livemode === false && $result->status === 'expired', 'Unpaid sandbox expiry failed.');
    };
    $generation = ['X-Save-Launch-Generation'=>'1'];
    $paidSave = json_decode(T053ApiFixture::payload('sandbox refund preservation'), flags:JSON_THROW_ON_ERROR);
    $paidSave->world->roomId = 'spec001:R05';
    $paidSave->world->position->safePositionId = 'spec001:R05.entry';
    $payload = json_encode($paidSave, JSON_THROW_ON_ERROR);
    $saveHeaders = $generation + ['If-None-Match'=>'*','X-Save-Mode'=>'manual','Idempotency-Key'=>'53000000-0000-4000-8000-000000000151'];
    $saved = null;
    $settled = null;

    $steps = [
        'create buyer order' => function() use (&$orders,$buyer,$newOrder) { $orders['buyer'] = $newOrder($buyer); },
        'submit hosted sandbox card' => function() use (&$orders,$sessionForOrder,$scenario) {
            $session = $sessionForOrder($orders['buyer']);
            if ($session->status === 'complete' && $session->payment_status === 'paid') return;
            check($session->status === 'open' && $session->payment_status === 'unpaid', 'Hosted form requires an open test session.');
            check(is_string($session->url) && basename((string)parse_url($session->url, PHP_URL_PATH)) === $session->id,
                'Hosted Checkout URL must identify the exact newly verified test session.');
            $browser = proc_open([TestEnvironment::nodeBinary(), __DIR__.'/stripe-hosted-test-card.mjs'],
                [0=>['pipe','r'], 1=>['file','/dev/null','w'], 2=>STDERR], $pipes, __DIR__,
                ['HOME'=>getenv('HOME'), 'PATH'=>'/usr/bin:/bin', 'LANG'=>'en_US.UTF-8',
                    'NQ_STRIPE_SANDBOX_CA_ADDRESS'=>json_encode($scenario['address'], JSON_THROW_ON_ERROR),
                    'NQ_STRIPE_SANDBOX_EXPECTED_TAX_CENTS'=>(string)$scenario['expectedTax']]);
            fwrite($pipes[0], $session->url); fclose($pipes[0]);
            check(proc_close($browser) === 0, 'Hosted sandbox form did not finish.');
        },
        'verify buyer-only signed settlement' => function() use (&$orders,&$settled,$eventFor,$owned,$buyer,$other,$scenario,$pdo) {
            $settled = $eventFor($orders['buyer'], 'paid', 'checkout.session.completed');
            $total = checkSettledSandboxTax($settled->data->object->toArray(), $scenario);
            $q = $pdo->prepare('SELECT amount_total FROM web_orders WHERE id=?');
            $q->execute([$orders['buyer']['id']]);
            check($q->fetchColumn() === $total, 'Stored funding amount must include the tax in the verified paid event.');
            $q->closeCursor();
            check($owned($buyer) && !$owned($other), 'Only the buying account should own the episode.');
            fwrite(STDOUT, sprintf("Canadian sandbox receipt (%s): USD cents subtotal 499, tax %d, total %d.\n",
                $scenario['address']['state'], $scenario['expectedTax'], $total));
        },
        'save the paid room' => function() use ($request,$buyer,$other,$payload,$saveHeaders,$generation,&$saved) {
            $request($buyer, 'PUT','/save',201,$saveHeaders,$payload);
            $saved = $request($buyer,'GET','/save',200,$generation);
            check($saved['snapshot']['world']['roomId'] === 'spec001:R05', 'Paid room save missing.');
            $request($other,'GET','/save',404,$generation);
        },
        'refund the exact new charge' => function() use ($refund,&$orders) { $refund($orders['buyer']); },
        'verify signed revocation and retained save' => function() use (&$orders,$eventFor,$owned,$buyer,$other,$request,$generation,&$saved,$scenario) {
            $reversed = $eventFor($orders['buyer'], 'refunded', 'charge.refunded')->data->object;
            check($reversed->refunded === true && $reversed->currency === 'usd'
                && $reversed->amount_refunded === $reversed->amount && $reversed->amount === 499 + $scenario['expectedTax'],
                'The signed refund must reverse the gross taxed amount.');
            check(!$owned($buyer) && !$owned($other) && $request($buyer,'GET','/save',200,$generation) === $saved,
                'Refund must preserve the complete saved slot and remove funding.');
        },
        'replay the old paid event locally' => function() use ($fixture,$secret,&$settled,$pdo,$owned,$buyer,$webhookPath) {
            // New local signature on the actual provider event. This is a deterministic redelivery.
            $body = $settled->toJSON();
            $now = time();
            $sig = hash_hmac('sha256', $now.'.'.$body, $secret);
            for ($i=0; $i<2; $i++) {
                $res = $fixture->environment->request('POST', $webhookPath,
                    ['Content-Type: application/json', 'Stripe-Signature: t='.$now.',v1='.$sig], $body);
                check($res['status'] === 204, 'Replayed receipt was not acknowledged.');
            }
            check((int)$pdo->query('SELECT COUNT(*) FROM web_payment_events')->fetchColumn() === 2 && !$owned($buyer),
                'Duplicate or late paid receipt must not reinstate refunded access.');
        },
        'create separate unpaid session' => function() use (&$orders,$other,$newOrder) { $orders['other'] = $newOrder($other); },
        'expire only the new unpaid session' => function() use (&$orders,$expire) { $expire($orders['other']); },
        'verify signed expiry and final account state' => function() use (&$orders,$eventFor,$owned,$buyer,$other,$pdo,$request,$generation,&$saved) {
            $eventFor($orders['other'], 'expired', 'checkout.session.expired');
            check(!$owned($buyer) && !$owned($other) && (int)$pdo->query('SELECT COUNT(*) FROM web_payment_events')->fetchColumn() === 3
                && $request($buyer,'GET','/save',200,$generation) === $saved, 'Final account or receipt state changed.');
        },
    ];
    foreach ($steps as $name=>$run) {
        do {
            try { $run(); fwrite(STDOUT, "PASS $name.\n"); break; }
            catch (Throwable $e) {
                // Provider and browser exceptions can contain private URLs, credentials or IDs.
                fwrite(STDERR, "FAIL $name. ".($e instanceof SandboxCheckFailed ? $e->getMessage() : get_class($e))."\n");
                if (($argv[2] ?? '') !== '--retry-same-fixture') throw new RuntimeException('Scenario stopped.');
                fwrite(STDOUT, "Enter retry to continue this same step on the same new order, or stop to end.\n");
                if (trim((string)fgets(STDIN)) !== 'retry') throw new RuntimeException('Scenario stopped.');
            }
        } while (true);
    }
    $status = 0;
} catch (Throwable $e) {
    fwrite(STDERR, 'Sandbox acceptance stopped. '.($e instanceof SandboxCheckFailed ? $e->getMessage() : get_class($e))."\n");
} finally {
    if (is_resource($listener)) { proc_terminate($listener); proc_close($listener); }
    $fixture->close();
}
exit($status);
