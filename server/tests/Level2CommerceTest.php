<?php

declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest\Tests;

use NetworkQuest\Catalog;
use NetworkQuest\Routes\Commerce;
use NetworkQuest\StripeOrders;
use NetworkQuest\Tests\Support\DirectAccountAccess;
use PDO;
use PHPUnit\Framework\TestCase;
use T053ApiFixture;

require_once __DIR__.'/ApiContractTest.php';
require_once __DIR__.'/Support/DirectAccountAccess.php';
require_once __DIR__.'/Support/SyntheticStripeHttp.php';

/** Spec005: Level 2 SKU, the 10% bundle, per-SKU orders and grants, reversals, idempotency and the Level 2 save boundary. */
final class Level2CommerceTest extends TestCase
{
    private T053ApiFixture $fixture;
    private Commerce $route;
    private array $buyer;
    private array $other;
    private array $calls = [];
    private const WEBHOOK = 'whsec_LocalFixtureForNetworkQuestOnly';

    protected function setUp(): void
    {
        $this->fixture = new T053ApiFixture();
        $this->buyer = $this->fixture->account('1');
        $this->other = $this->fixture->account('2');
        $this->provider();
    }

    protected function tearDown(): void { $this->fixture->close(); }

    /** @param array<string,string> $prices */
    private function provider(array $prices = ['NQ-EP02'=>'price_LocalLevelTwo','NQ-EP02-UPGRADE'=>'price_LocalUpgrade','NQ-EP01-UPGRADE'=>'price_LocalReverse','NQ-BUNDLE-EP01-EP02'=>'price_LocalBundle'],
        ?\Closure $checkPrice = null, ?\Closure $onCreate = null, ?\Closure $retrieve = null): void
    {
        $this->route = new Commerce($this->fixture->database, $this->fixture->sessions,
            new \NetworkQuest\Security($this->fixture->database, $this->fixture->origin, str_repeat('x',32)),
            new DirectAccountAccess(), self::WEBHOOK, 'price_LocalExample', $this->fixture->origin.'/game/',
            function(array $params, string $key) use ($onCreate): array {
                $this->calls[] = [$params, $key];
                if ($onCreate !== null) $onCreate();
                $sku = $params['metadata']['sku'];
                $id = 'cs_test_'.str_replace('-','',$sku).$params['client_reference_id'];
                return ['object'=>'checkout.session','metadata'=>$params['metadata'],'client_reference_id'=>$params['client_reference_id'],
                    'id'=>$id,'url'=>'https://checkout.stripe.com/c/pay/'.$id,'livemode'=>false,'mode'=>'payment',
                    'amount_subtotal'=>Catalog::amount($sku),'currency'=>'usd'];
            }, $retrieve, null, null, null, null, 'test', $checkPrice, false, null, $prices);
    }

    private function call(string $method, string $path, array $headers = [], string $payload = ''): array
    {
        $body = fopen('php://memory','w+b');
        fwrite($body,$payload);
        rewind($body);
        $fields = [];
        foreach ($headers as $key=>$value) $fields[] = [$key,$value];
        try { return $this->route->handle($method,$path,'',$fields,$body,'192.0.2.1'); }
        finally { fclose($body); }
    }

    private function get(string $path, ?array $who = null): array
    {
        $result = $this->call('GET',$path,$this->fixture->fields($who ?? $this->buyer));
        self::assertSame(200,$result['status']);
        return json_decode($result['body'],true,flags:JSON_THROW_ON_ERROR);
    }

    private function checkout(string $route, ?array $who = null): array
    {
        return $this->call('POST','/commerce/'.$route.'/checkout',$this->fixture->fields($who ?? $this->buyer));
    }

    private function start(string $route): array
    {
        $result = $this->checkout($route);
        self::assertSame(200,$result['status']);
        return json_decode($result['body'],true,flags:JSON_THROW_ON_ERROR);
    }

    private function event(string $type, array $object, int $created = 100, ?string $id = null): int
    {
        $eventId = $id ?? 'evt_'.hash('sha256',json_encode([$type,$object,$created],JSON_THROW_ON_ERROR));
        $payload = json_encode(['id'=>$eventId,'created'=>$created,'object'=>'event','type'=>$type,'livemode'=>false,
            'data'=>['object'=>$object]],JSON_THROW_ON_ERROR);
        $now = time();
        $signature = 't='.$now.',v1='.hash_hmac('sha256',$now.'.'.$payload,self::WEBHOOK);
        return $this->call('POST','/commerce/stripe/webhook',['Stripe-Signature'=>$signature,'Content-Type'=>'application/json'],$payload)['status'];
    }

    private function paid(int $call = 0, string $intent = 'pi_Example'): array
    {
        $params = $this->calls[$call][0];
        return ['object'=>'checkout.session','id'=>'cs_test_'.str_replace('-','',$params['metadata']['sku']).$params['client_reference_id'],'mode'=>'payment',
            'payment_status'=>'paid','client_reference_id'=>$params['client_reference_id'],'metadata'=>$params['metadata'],
            'currency'=>'usd','amount_subtotal'=>Catalog::amount($params['metadata']['sku']),'payment_intent'=>$intent,'livemode'=>false];
    }

    private function refund(int $call, string $intent = 'pi_Example'): array
    {
        $params = $this->calls[$call][0];
        $amount = Catalog::amount($params['metadata']['sku']);
        return ['object'=>'charge','metadata'=>$params['metadata'],'currency'=>'usd','payment_intent'=>$intent,
            'refunded'=>true,'amount'=>$amount,'amount_refunded'=>$amount,'livemode'=>false];
    }

    private function entitlements(?array $who = null): array
    {
        return $this->get('/commerce/catalog',$who)['entitlements'];
    }

    private function offer(array $catalog, string $sku): array
    {
        foreach ($catalog['offers'] as $offer) if ($offer['sku'] === $sku) return $offer;
        self::fail('Offer missing: '.$sku);
    }

    // ---- Catalog and the bundle rule -------------------------------------------------------------

    public function testBundleIsExactlyNinetyPercentOfTheLackedSumInIntegerCents(): void
    {
        Catalog::assertConsistent();
        self::assertSame(499,Catalog::amount(Catalog::EP01));
        self::assertSame(699,Catalog::amount(Catalog::EP02));
        self::assertSame(1198,Catalog::amount(Catalog::EP01) + Catalog::amount(Catalog::EP02));
        self::assertSame(1078,Catalog::bundleAmount([1,2]));
        self::assertSame(1078 - 499,Catalog::UPGRADE_AMOUNT);
        self::assertSame(1078,Catalog::BUNDLE_AMOUNT);
        self::assertSame(1078,Catalog::amount(Catalog::BUNDLE));
        self::assertSame(120,1198 - 1078);
        self::assertNull(Catalog::bundleAmount([2]));
        self::assertNull(Catalog::bundleAmount([]));
        self::assertSame(1078,Catalog::bundleAmount([2,1,2]));
    }

    public function testOffersForEveryOwnershipState(): void
    {
        $all = ['NQ-EP01','NQ-EP02','NQ-EP02-UPGRADE','NQ-EP01-UPGRADE','NQ-BUNDLE-EP01-EP02'];
        $rows = [
            [[false,false],['NQ-EP01'=>true,'NQ-EP02'=>true,'NQ-EP02-UPGRADE'=>false,'NQ-EP01-UPGRADE'=>false,'NQ-BUNDLE-EP01-EP02'=>true],[]],
            [[true,false],['NQ-EP01'=>false,'NQ-EP02'=>false,'NQ-EP02-UPGRADE'=>true,'NQ-EP01-UPGRADE'=>false,'NQ-BUNDLE-EP01-EP02'=>false],['NQ-EP01','NQ-EP01-UPGRADE']],
            [[false,true],['NQ-EP01'=>false,'NQ-EP02'=>false,'NQ-EP02-UPGRADE'=>false,'NQ-EP01-UPGRADE'=>true,'NQ-BUNDLE-EP01-EP02'=>false],['NQ-EP02','NQ-EP02-UPGRADE']],
            [[true,true],['NQ-EP01'=>false,'NQ-EP02'=>false,'NQ-EP02-UPGRADE'=>false,'NQ-EP01-UPGRADE'=>false,'NQ-BUNDLE-EP01-EP02'=>false],$all],
        ];
        foreach ($rows as [$have,$offered,$owned]) {
            $offers = Catalog::offers([1=>$have[0],2=>$have[1]]);
            self::assertSame($offered,array_column($offers,'offered','sku'));
            self::assertSame($owned,array_keys(array_filter(array_column($offers,'owned','sku'))));
        }
        self::assertSame(579,Catalog::UPGRADE_AMOUNT);
        self::assertSame(1078 - 499,Catalog::amount('NQ-EP02-UPGRADE'));
        $bundle = Catalog::offers([1=>false,2=>false])[4];
        self::assertSame(['unitAmount'=>1078,'listAmount'=>1198,'savingsAmount'=>120,'savingsPercent'=>10],
            array_intersect_key($bundle,array_flip(['listAmount','savingsAmount','savingsPercent','unitAmount'])));
    }

    public function testCatalogRouteIsAccountScopedAndAuthenticated(): void
    {
        self::assertSame(401,$this->fixture->request('GET','/commerce/catalog')['status']);
        self::assertSame(403,$this->call('GET','/commerce/catalog',['Cookie'=>$this->buyer['cookie']])['status']);
        $catalog = $this->get('/commerce/catalog');
        self::assertSame(['currency','pricesIncludeTax','supportContact','entitlements','offers'],array_keys($catalog));
        self::assertSame('usd',$catalog['currency']);
        self::assertFalse($catalog['pricesIncludeTax']);
        self::assertSame(['episode1'=>false,'episode2'=>false],$catalog['entitlements']);
        self::assertSame('ptcapo@gmail.com',$catalog['supportContact']);
        self::assertSame(['NQ-EP01','NQ-EP02','NQ-EP02-UPGRADE','NQ-EP01-UPGRADE','NQ-BUNDLE-EP01-EP02'],array_column($catalog['offers'],'sku'));
        self::assertSame([499,699,579,379,1078],array_column($catalog['offers'],'unitAmount'));
        self::assertSame([[1],[2],[2],[1],[1,2]],array_column($catalog['offers'],'episodes'));
        self::assertSame(['sku'=>'NQ-EP02','storefront'=>'web','currency'=>'usd','unitAmount'=>699,'owned'=>false],$this->get('/commerce/episode-2'));
        self::assertSame(['sku'=>'NQ-BUNDLE-EP01-EP02','storefront'=>'web','currency'=>'usd','unitAmount'=>1078,'owned'=>false],$this->get('/commerce/bundle'));
        self::assertSame(['sku'=>'NQ-EP01','storefront'=>'web','currency'=>'usd','unitAmount'=>499,'owned'=>false],$this->get('/commerce/episode-1'));
    }

    // ---- Level 2 alone -----------------------------------------------------------------------------

    public function testLevelTwoPurchaseGrantsOnlyLevelTwoToTheBuyer(): void
    {
        self::assertSame('checkout',$this->start('episode-2')['status']);
        [$params,$key] = $this->calls[0];
        self::assertSame([['price'=>'price_LocalLevelTwo','quantity'=>1]],$params['line_items']);
        self::assertSame('NQ-EP02',$params['metadata']['sku']);
        self::assertStringStartsWith('nq-ep02-',$key);
        self::assertSame('checkout',$this->start('episode-2')['status']);
        self::assertCount(2,$this->calls); // The replayed request keeps the same sealed order and provider key.
        self::assertSame($this->calls[0],$this->calls[1]);
        $session = $this->paid();
        self::assertSame(400,$this->event('checkout.session.completed',array_replace($session,['amount_subtotal'=>499])));
        self::assertSame(400,$this->event('checkout.session.completed',array_replace($session,['amount_subtotal'=>1078])));
        self::assertFalse($this->get('/commerce/episode-2')['owned']);
        self::assertSame(204,$this->event('checkout.session.completed',$session));
        self::assertSame(['episode1'=>false,'episode2'=>true],$this->entitlements());
        self::assertTrue($this->get('/commerce/episode-2')['owned']);
        self::assertFalse($this->get('/commerce/episode-1')['owned']);
        self::assertSame(['episode1'=>false,'episode2'=>false],$this->entitlements($this->other));
        self::assertSame(['status'=>'owned'],$this->start('episode-2'));
        $catalog = $this->get('/commerce/catalog');
        self::assertFalse($this->offer($catalog,'NQ-EP01')['offered']);
        self::assertTrue($this->offer($catalog,'NQ-EP01-UPGRADE')['offered']);
        self::assertFalse($this->offer($catalog,'NQ-EP02')['offered']);
        self::assertFalse($this->offer($catalog,'NQ-BUNDLE-EP01-EP02')['offered'], 'one level lacked: no bundle');
        self::assertSame(503,$this->checkout('bundle')['status']);
    }

    public function testLevelOneOwnerPaysTheOwnerPriceAndCannotStartTheFullPriceOrBundle(): void
    {
        $pdo = $this->fixture->database->connection();
        $this->insertOrder($pdo,'a','NQ-EP01',$this->buyer['id']);
        self::assertSame(['episode1'=>true,'episode2'=>false],$this->entitlements());
        $catalog = $this->get('/commerce/catalog');
        self::assertSame(['NQ-EP01'=>false,'NQ-EP02'=>false,'NQ-EP02-UPGRADE'=>true,'NQ-EP01-UPGRADE'=>false,'NQ-BUNDLE-EP01-EP02'=>false],array_column($catalog['offers'],'offered','sku'));
        self::assertSame(579,$this->offer($catalog,'NQ-EP02-UPGRADE')['unitAmount']);
        // Price tampering: the server, not the client, picks the price from the buyer's entitlements.
        self::assertSame(503,$this->checkout('episode-2')['status']);
        self::assertSame(503,$this->checkout('bundle')['status']);
        self::assertSame([],$this->calls,'a refused SKU never reaches the provider');
        self::assertSame(0,(int)$pdo->query("SELECT count(*) FROM web_orders WHERE status='pending'")->fetchColumn());
        self::assertSame('checkout',$this->start('episode-2-upgrade')['status']);
        [$params,$key] = $this->calls[0];
        self::assertSame('NQ-EP02-UPGRADE',$params['metadata']['sku']);
        self::assertSame([['price'=>'price_LocalUpgrade','quantity'=>1]],$params['line_items']);
        self::assertStringStartsWith('nq-ep02u-',$key);
        $session = $this->paid();
        self::assertSame(579,$session['amount_subtotal']);
        foreach ([699,1078,499,578,580] as $wrong) self::assertSame(400,$this->event('checkout.session.completed',array_replace($session,['amount_subtotal'=>$wrong])),(string)$wrong);
        self::assertSame(204,$this->event('checkout.session.completed',$session));
        self::assertSame(['episode1'=>true,'episode2'=>true],$this->entitlements());
        self::assertSame(['status'=>'owned'],$this->start('episode-2-upgrade'));
        self::assertSame([false,false,false,false,false],array_column($this->get('/commerce/catalog')['offers'],'offered'));
        // Refunding the upgrade order revokes Level 2 only.
        self::assertSame(204,$this->event('charge.refunded',$this->refund(0)));
        self::assertSame(['episode1'=>true,'episode2'=>false],$this->entitlements());
    }

    public static function changedBeforeCheckout(): iterable
    {
        yield 'Level 2 paid, lower Level 1 price due' => ['episode-2','episode-1',false];
        yield 'Level 1 paid, lower Level 2 price due' => ['episode-1','episode-2',false];
        yield 'Level 2 paid, bundle no longer available' => ['episode-2','bundle',false];
        yield 'Level 1 paid, bundle no longer available' => ['episode-1','bundle',false];
        yield 'Level 2 refunded, Level 1 owner price withdrawn' => ['episode-2','episode-1-upgrade',true];
        yield 'Level 1 refunded, Level 2 owner price withdrawn' => ['episode-1','episode-2-upgrade',true];
    }

    /** Settle or reverse a different order while the price lookup is outside the account lock. */
    #[\PHPUnit\Framework\Attributes\DataProvider('changedBeforeCheckout')]
    public function testEligibilityCheckedAgainWhenReserving(string $first, string $next, bool $refund): void
    {
        $this->start($first);
        if ($refund) self::assertSame(204,$this->event('checkout.session.completed',$this->paid()));
        $responses = [];
        $this->provider(checkPrice:function() use (&$responses,$refund): void {
            $responses[] = $refund ? $this->event('charge.refunded',$this->refund(0))
                : $this->event('checkout.session.completed',$this->paid());
        });
        $result = $this->checkout($next);
        self::assertSame([204],$responses);
        self::assertSame(503,$result['status']);
        self::assertStringNotContainsString('url',$result['body']);
        self::assertCount(1,$this->calls,'No new session at the stale price');
        $pdo = $this->fixture->database->connection();
        self::assertSame([$refund ? 'refunded' : 'paid'],$pdo->query('SELECT status FROM web_orders')->fetchAll(PDO::FETCH_COLUMN));
    }

    /** A remote session can exist already when the prerequisite changes. Keep its binding, withhold the link. */
    #[\PHPUnit\Framework\Attributes\DataProvider('changedBeforeCheckout')]
    public function testEligibilityCheckedAgainBeforeReturningLink(string $first, string $next, bool $refund): void
    {
        $this->start($first);
        if ($refund) self::assertSame(204,$this->event('checkout.session.completed',$this->paid()));
        $responses = [];
        $this->provider(onCreate:function() use (&$responses,$refund): void {
            $responses[] = $refund ? $this->event('charge.refunded',$this->refund(0))
                : $this->event('checkout.session.completed',$this->paid());
        });
        $result = $this->checkout($next);
        self::assertSame([204],$responses);
        self::assertSame(503,$result['status']);
        self::assertStringNotContainsString('url',$result['body']);
        self::assertCount(2,$this->calls);
        $pdo = $this->fixture->database->connection();
        $pending = $pdo->query("SELECT session_id FROM web_orders WHERE status='pending'")->fetchAll(PDO::FETCH_COLUMN);
        self::assertSame([$this->paid(1)['id']],$pending);
        self::assertSame(503,$this->checkout($next)['status']);
        self::assertCount(2,$this->calls);
        self::assertSame(204,$this->event('checkout.session.expired',array_replace($this->paid(1),['payment_status'=>'unpaid'])));
        self::assertSame(0,$pdo->query("SELECT count(*) FROM web_orders WHERE status='pending'")->fetchColumn());
    }

    public function testGrantingBundleDuringPriceReadReturnsOwnedWithoutReservingAnotherOrder(): void
    {
        $this->start('bundle');
        $responses = [];
        $this->provider(checkPrice:function() use (&$responses): void {
            $responses[] = $this->event('checkout.session.completed',$this->paid());
        });
        self::assertSame(['status'=>'owned'],$this->start('episode-1'));
        self::assertSame([204],$responses);
        self::assertCount(1,$this->calls);
        self::assertSame(['episode1'=>true,'episode2'=>true],$this->entitlements());
        self::assertSame(1,$this->fixture->database->connection()->query('SELECT count(*) FROM web_orders')->fetchColumn());
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('changedBeforeCheckout')]
    public function testOpenSessionCannotReturnAnObsoleteOfferAfterRetrieval(string $first, string $next, bool $refund): void
    {
        $this->start($first);
        if ($refund) self::assertSame(204,$this->event('checkout.session.completed',$this->paid()));
        $this->start($next);
        $responses = [];
        $this->provider(retrieve:function(string $id) use (&$responses,$refund): array {
            $responses[] = $refund ? $this->event('charge.refunded',$this->refund(0))
                : $this->event('checkout.session.completed',$this->paid());
            $session = $this->paid(1);
            unset($session['payment_intent']);
            return array_replace($session,['id'=>$id,'status'=>'open','payment_status'=>'unpaid',
                'url'=>'https://checkout.stripe.com/c/pay/'.$id]);
        });
        $result = $this->checkout($next);
        self::assertSame([204],$responses);
        self::assertSame(503,$result['status']);
        self::assertStringNotContainsString('url',$result['body']);
        self::assertCount(2,$this->calls);
        // The resumed session may already be open elsewhere. Its actual settlement still counts.
        $alerts = [];
        $original = StripeOrders::$log;
        StripeOrders::$log = static function(string $line) use (&$alerts): void { $alerts[] = $line; };
        try { self::assertSame(204,$this->event('checkout.session.completed',$this->paid(1,'pi_AfterChange'))); }
        finally { StripeOrders::$log = $original; }
        self::assertCount($next === 'bundle' ? 1 : 0, $alerts);
        self::assertCount($next === 'bundle' ? 1 : 0, StripeOrders::needsRefund($this->fixture->database->connection()));
        self::assertSame(1,$this->fixture->database->connection()->query(
            "SELECT count(*) FROM web_orders WHERE status='paid' AND payment_intent='pi_AfterChange'")->fetchColumn());
    }

    public function testLegacyReservationCannotCreateAfterAnOfferChanges(): void
    {
        $this->start('episode-2');
        $db = $this->fixture->database;
        $db->immediate(fn(PDO $pdo) => StripeOrders::reserve($pdo,$this->buyer['id'],'price_LocalExample'));
        $responses = [];
        $this->provider(checkPrice:function() use (&$responses): void {
            $responses[] = $this->event('checkout.session.completed',$this->paid());
        });
        self::assertSame(503,$this->checkout('episode-1')['status']);
        self::assertSame([204],$responses);
        self::assertCount(1,$this->calls);
        self::assertSame(1,$db->connection()->query("SELECT count(*) FROM web_orders
            WHERE status='pending' AND session_id IS NULL AND catalog_verified=0")->fetchColumn());
    }

    public function testOtherAccountPaymentDoesNotChangeAnEligibleCheckout(): void
    {
        $this->start('episode-2');
        $responses = [];
        $this->provider(checkPrice:function() use (&$responses): void {
            $responses[] = $this->event('checkout.session.completed',$this->paid());
        });
        $result = $this->checkout('episode-1',$this->other);
        self::assertSame([204],$responses);
        self::assertSame(200,$result['status']);
        self::assertSame('checkout',json_decode($result['body'],true,flags:JSON_THROW_ON_ERROR)['status']);
        self::assertCount(2,$this->calls);
        self::assertSame(['episode1'=>false,'episode2'=>true],$this->entitlements());
        self::assertSame(['episode1'=>false,'episode2'=>false],$this->entitlements($this->other));
    }

    public function testNonOwnerCannotUseTheOwnerPrice(): void
    {
        self::assertSame(503,$this->checkout('episode-2-upgrade')['status']);
        self::assertSame([],$this->calls);
        self::assertSame(0,(int)$this->fixture->database->connection()->query('SELECT count(*) FROM web_orders')->fetchColumn());
        self::assertSame(503,$this->checkout('episode-1-upgrade')['status']);
        self::assertSame([],$this->calls);
        $pdo = $this->fixture->database->connection();
        $this->insertOrder($pdo,'b','NQ-EP02',$this->buyer['id']);
        $catalog = $this->get('/commerce/catalog');
        self::assertSame(['NQ-EP01'=>false,'NQ-EP02'=>false,'NQ-EP02-UPGRADE'=>false,'NQ-EP01-UPGRADE'=>true,'NQ-BUNDLE-EP01-EP02'=>false],array_column($catalog['offers'],'offered','sku'));
        self::assertSame(379,$this->offer($catalog,'NQ-EP01-UPGRADE')['unitAmount']);
        self::assertSame(503,$this->checkout('episode-1')['status']);
        self::assertSame(503,$this->checkout('bundle')['status']);
        self::assertSame(['status'=>'owned'],$this->start('episode-2'));
        self::assertSame(['status'=>'owned'],$this->start('episode-2-upgrade'));
    }

    public function testLevelTwoOwnerCanAddAndRefundOnlyLevelOne(): void
    {
        $this->insertOrder($this->fixture->database->connection(),'b','NQ-EP02',$this->buyer['id']);
        self::assertSame('checkout',$this->start('episode-1-upgrade')['status']);
        [$params,$key] = $this->calls[0];
        self::assertSame('NQ-EP01-UPGRADE',$params['metadata']['sku']);
        self::assertSame([['price'=>'price_LocalReverse','quantity'=>1]],$params['line_items']);
        self::assertStringStartsWith('nq-ep01u-',$key);
        $session = $this->paid();
        self::assertSame(1078 - 699,$session['amount_subtotal']);
        foreach ([378,380,499,579] as $wrong) {
            self::assertSame(400,$this->event('checkout.session.completed',array_replace($session,['amount_subtotal'=>$wrong])));
        }
        self::assertSame(204,$this->event('checkout.session.completed',$session));
        self::assertSame(['episode1'=>true,'episode2'=>true],$this->entitlements());
        self::assertSame(204,$this->event('charge.refunded',$this->refund(0)));
        self::assertSame(['episode1'=>false,'episode2'=>true],$this->entitlements());
    }

    public function testLevelTwoOwnershipDoesNotRequireLevelOneAndNeverUnlocksIt(): void
    {
        $pdo = $this->fixture->database->connection();
        $this->insertOrder($pdo,'b','NQ-EP02',$this->buyer['id']);
        self::assertTrue(StripeOrders::ownsEpisode($pdo,$this->buyer['id'],'test',2));
        self::assertFalse(StripeOrders::ownsEpisode($pdo,$this->buyer['id'],'test',1));
        self::assertFalse(StripeOrders::owned($pdo,$this->buyer['id'],'test'));
    }

    // ---- Bundle ------------------------------------------------------------------------------------

    public function testBundleGrantsBothLevelsOnceAndSurvivesDuplicateDeliveries(): void
    {
        self::assertSame('checkout',$this->start('bundle')['status']);
        [$params,$key] = $this->calls[0];
        self::assertSame([['price'=>'price_LocalBundle','quantity'=>1]],$params['line_items']);
        self::assertSame('NQ-BUNDLE-EP01-EP02',$params['metadata']['sku']);
        self::assertStringStartsWith('nq-bundle-',$key);
        $session = $this->paid();
        self::assertSame(1078,$session['amount_subtotal']);
        self::assertSame(400,$this->event('checkout.session.completed',array_replace($session,['amount_subtotal'=>1198])));
        self::assertSame(400,$this->event('checkout.session.completed',array_replace($session,['amount_subtotal'=>699])));
        self::assertSame(['episode1'=>false,'episode2'=>false],$this->entitlements());
        foreach (['evt_one','evt_one','evt_two'] as $id) self::assertSame(204,$this->event('checkout.session.completed',$session,100,$id));
        self::assertSame(204,$this->event('checkout.session.async_payment_succeeded',$session));
        self::assertSame(['episode1'=>true,'episode2'=>true],$this->entitlements());
        self::assertSame(1,(int)$this->fixture->database->connection()->query("SELECT count(*) FROM web_orders WHERE status='paid'")->fetchColumn());
        self::assertTrue($this->get('/commerce/bundle')['owned']);
        self::assertTrue($this->get('/commerce/episode-1')['owned']);
        self::assertTrue($this->get('/commerce/episode-2')['owned']);
        self::assertSame(['episode1'=>false,'episode2'=>false],$this->entitlements($this->other));
        // Every SKU now reports owned and nothing is purchasable.
        $catalog = $this->get('/commerce/catalog');
        self::assertSame([false,false,false,false,false],array_column($catalog['offers'],'offered'));
        self::assertSame([true,true,true,true,true],array_column($catalog['offers'],'owned'));
        foreach (['episode-1','episode-2','episode-2-upgrade','bundle'] as $route) self::assertSame(['status'=>'owned'],$this->start($route));
        self::assertCount(1,$this->calls);
    }

    public function testBundleRefundRevokesExactlyWhatItGrantedAndRepurchaseIsOffered(): void
    {
        $this->start('bundle');
        self::assertSame(204,$this->event('checkout.session.completed',$this->paid()));
        self::assertSame(['episode1'=>true,'episode2'=>true],$this->entitlements());
        $refund = $this->refund(0);
        $lines = [];
        StripeOrders::$log = static function(string $line) use (&$lines): void { $lines[] = $line; };
        self::assertSame(204,$this->event('charge.refunded',array_replace($refund,['refunded'=>false,'amount_refunded'=>500])));
        StripeOrders::$log = null;
        self::assertCount(1,$lines);
        self::assertStringContainsString('partial-refund',$lines[0]);
        self::assertStringContainsString('refunded=500 of=1078',$lines[0]);
        self::assertSame(['episode1'=>true,'episode2'=>true],$this->entitlements(),'a partial refund does not revoke');
        self::assertSame(400,$this->event('charge.refunded',array_replace($refund,['amount'=>499,'amount_refunded'=>499])));
        self::assertSame(204,$this->event('charge.refunded',$refund));
        self::assertSame(['episode1'=>false,'episode2'=>false],$this->entitlements());
        self::assertSame(204,$this->event('checkout.session.completed',$this->paid()),'a replayed success cannot revive a refunded order');
        self::assertSame(['episode1'=>false,'episode2'=>false],$this->entitlements());
        self::assertSame([true,true,false,false,true],array_column($this->get('/commerce/catalog')['offers'],'offered'));
    }

    public function testBundleRefundKeepsALevelFundedByAnIndependentOrder(): void
    {
        $pdo = $this->fixture->database->connection();
        $this->insertOrder($pdo,'c','NQ-EP01',$this->buyer['id'],'pi_one','cs_test_one');
        $this->insertOrder($pdo,'d','NQ-BUNDLE-EP01-EP02',$this->buyer['id'],'pi_two','cs_test_two');
        self::assertSame([1=>true,2=>true],StripeOrders::entitlements($pdo,$this->buyer['id'],'test'));
        $pdo->exec("UPDATE web_orders SET status='refunded' WHERE sku='NQ-BUNDLE-EP01-EP02'");
        self::assertSame([1=>true,2=>false],StripeOrders::entitlements($pdo,$this->buyer['id'],'test'));
        $pdo->exec("UPDATE web_orders SET status='paid'");
        $pdo->exec("UPDATE web_orders SET status='refunded' WHERE sku='NQ-EP01'");
        self::assertSame([1=>true,2=>true],StripeOrders::entitlements($pdo,$this->buyer['id'],'test'),'the bundle still funds Level 1');
    }

    public function testLostBundleDisputeRevokesBothAndWonDisputeRestoresThem(): void
    {
        $pdo = $this->fixture->database->connection();
        $this->insertOrder($pdo,'e','NQ-BUNDLE-EP01-EP02',$this->buyer['id']);
        $id = str_repeat('e',32);
        $pdo->prepare("INSERT INTO web_disputes(id,order_id,state,event_time) VALUES('dp_one',?,'open',1)")->execute([$id]);
        self::assertSame([1=>false,2=>false],StripeOrders::entitlements($pdo,$this->buyer['id'],'test'));
        $pdo->exec("UPDATE web_disputes SET state='won'");
        self::assertSame([1=>true,2=>true],StripeOrders::entitlements($pdo,$this->buyer['id'],'test'));
        $pdo->exec("UPDATE web_disputes SET state='lost'");
        self::assertSame([1=>false,2=>false],StripeOrders::entitlements($pdo,$this->buyer['id'],'test'));
    }

    public function testExpiredOrFailedBundleNeverGrantsAndAnotherSkuEventCannotActOnTheOrder(): void
    {
        $this->start('episode-2');
        $session = $this->paid();
        $forged = array_replace($session,['metadata'=>array_replace($session['metadata'],['sku'=>'NQ-EP01'])]);
        self::assertSame(400,$this->event('checkout.session.completed',$forged));
        self::assertSame(400,$this->event('checkout.session.completed',array_replace($session,['metadata'=>array_replace($session['metadata'],['sku'=>'NQ-BUNDLE-EP01-EP02'])])));
        self::assertSame(204,$this->event('checkout.session.expired',array_replace($session,['payment_status'=>'unpaid','status'=>'expired'])));
        self::assertSame(['episode1'=>false,'episode2'=>false],$this->entitlements());
        self::assertSame(204,$this->event('checkout.session.completed',$session));
        self::assertSame(['episode1'=>false,'episode2'=>false],$this->entitlements(),'an expired order cannot be revived');
        self::assertSame(204,$this->event('checkout.session.completed',array_replace($session,['metadata'=>array_replace($session['metadata'],['sku'=>'NQ-UNKNOWN'])])),
            'an unknown SKU is another application and is ignored');
    }

    public function testEachSkuHasItsOwnPendingOrder(): void
    {
        $this->start('episode-1');
        $this->start('episode-2');
        $skus = $this->fixture->database->connection()->query('SELECT sku FROM web_orders ORDER BY sku')->fetchAll(PDO::FETCH_COLUMN);
        self::assertSame(['NQ-EP01','NQ-EP02'],$skus);
        $this->start('episode-2');
        self::assertSame(2,(int)$this->fixture->database->connection()->query('SELECT count(*) FROM web_orders')->fetchColumn());
    }

    public function testMissingLevelTwoPriceDisablesOnlyThatSku(): void
    {
        $this->provider(['NQ-BUNDLE-EP01-EP02'=>'price_LocalBundle']);
        self::assertSame(503,$this->checkout('episode-2')['status']);
        self::assertSame('checkout',$this->start('episode-1')['status']);
        self::assertSame('checkout',$this->start('bundle')['status']);
        $this->provider([]);
        self::assertSame(503,$this->checkout('bundle')['status']);
    }

    public function testRouteGrammarRejectsUnknownSegments(): void
    {
        foreach (['/commerce/episode-4','/commerce/episode-3-upgrade','/commerce/episode-2/extra','/commerce/bundle/extra','/commerce/catalog/x'] as $path) {
            self::assertSame(400,$this->call('GET',$path,$this->fixture->fields($this->buyer))['status'],$path);
        }
        self::assertSame(400,$this->call('POST','/commerce/catalog',$this->fixture->fields($this->buyer))['status']);
        self::assertSame(400,$this->call('GET','/commerce/bundle/checkout',$this->fixture->fields($this->buyer))['status']);
    }

    // ---- Provider catalog and tax verification per SKU --------------------------------------------------

    private static function price(string $sku, array $change = []): array
    {
        $amount = Catalog::amount($sku);
        return array_replace_recursive(['object'=>'price','id'=>'price_X','livemode'=>false,'currency_options'=>null,'tax_behavior'=>'exclusive',
            'active'=>true,'type'=>'one_time','billing_scheme'=>'per_unit','currency'=>'usd','unit_amount'=>$amount,'unit_amount_decimal'=>(string)$amount,
            'lookup_key'=>Catalog::lookupKey($sku),'metadata'=>['sku'=>$sku,'storefront'=>'web'],
            'product'=>['object'=>'product','id'=>'prod_X','tax_code'=>'txcd_12345678','images'=>['https://assets.invalid/a.webp'],'active'=>true,
                'livemode'=>false,'metadata'=>['app'=>'network-quest','sku'=>$sku]]],$change);
    }

    public function testEachProviderPriceMustMatchItsOwnSkuAndAmount(): void
    {
        foreach (array_keys(Catalog::SKUS) as $sku) {
            self::assertTrue(StripeOrders::priceMatches(self::price($sku),'price_X',false,true,'txcd_12345678',$sku),$sku);
            foreach (array_diff(array_keys(Catalog::SKUS),[$sku]) as $wrong) {
                self::assertFalse(StripeOrders::priceMatches(self::price($wrong),'price_X',false,true,'txcd_12345678',$sku),$wrong.' offered as '.$sku);
            }
            self::assertFalse(StripeOrders::priceMatches(self::price($sku,['unit_amount'=>Catalog::amount($sku) + 1,'unit_amount_decimal'=>(string)(Catalog::amount($sku) + 1)]),'price_X',false,true,'txcd_12345678',$sku));
            self::assertFalse(StripeOrders::priceMatches(self::price($sku,['tax_behavior'=>'inclusive']),'price_X',false,true,'txcd_12345678',$sku));
        }
        self::assertTrue(StripeOrders::priceMatches(self::price('NQ-EP01'),'price_X',false,true,'txcd_12345678'),'the default SKU is Level 1');
        self::assertFalse(StripeOrders::priceMatches(self::price('NQ-BUNDLE-EP01-EP02',['unit_amount'=>1198,'unit_amount_decimal'=>'1198']),'price_X',false,true,'txcd_12345678','NQ-BUNDLE-EP01-EP02'),
            'a bundle priced at the undiscounted sum is a catalog error');
    }

    public function testTaxedBundleSessionMustCarryItsOwnSubtotalAndTheTaxExactly(): void
    {
        $order = ['sku'=>'NQ-BUNDLE-EP01-EP02','provider_mode'=>'test','tax_code'=>'txcd_12345678','id'=>str_repeat('f',32),'session_id'=>null,'amount_total'=>null];
        $session = ['object'=>'checkout.session','id'=>'cs_test_X','mode'=>'payment','livemode'=>false,'status'=>'complete','payment_status'=>'paid',
            'currency'=>'usd','amount_subtotal'=>1078,'amount_total'=>1218,'automatic_tax'=>['enabled'=>true,'status'=>'complete'],
            'billing_address_collection'=>'required','total_details'=>['amount_tax'=>140,'amount_discount'=>0,'amount_shipping'=>0],
            'client_reference_id'=>$order['id'],'metadata'=>['app'=>'network-quest','sku'=>'NQ-BUNDLE-EP01-EP02','order'=>$order['id']]];
        self::assertTrue(StripeOrders::sessionMatches($session,$order));
        self::assertFalse(StripeOrders::sessionMatches(array_replace($session,['amount_subtotal'=>1198]),$order));
        self::assertFalse(StripeOrders::sessionMatches(array_replace($session,['amount_total'=>1198]),$order));
        self::assertFalse(StripeOrders::sessionMatches(array_replace_recursive($session,['metadata'=>['sku'=>'NQ-EP02']]),$order));
        self::assertFalse(StripeOrders::sessionMatches($session,array_replace($order,['sku'=>'NQ-EP02'])));
    }

    public function testRefundingLevelTwoRevokesLevelTwoOnlyAndPartialRefundsNeverRevoke(): void
    {
        $pdo = $this->fixture->database->connection();
        $this->insertOrder($pdo,'a','NQ-EP01',$this->buyer['id']);
        $this->start('episode-2-upgrade');
        $this->event('checkout.session.completed',$this->paid());
        self::assertSame(['episode1'=>true,'episode2'=>true],$this->entitlements());
        $partial = array_replace($this->refund(0),['refunded'=>false,'amount_refunded'=>100]);
        $lines = []; StripeOrders::$log = static function(string $line) use (&$lines): void { $lines[] = $line; };
        self::assertSame(204,$this->event('charge.refunded',$partial));
        StripeOrders::$log = null;
        self::assertStringContainsString('sku=NQ-EP02-UPGRADE',implode("\n",$lines));
        self::assertSame(['episode1'=>true,'episode2'=>true],$this->entitlements());
        self::assertSame(204,$this->event('charge.refunded',$this->refund(0)));
        self::assertSame(['episode1'=>true,'episode2'=>false],$this->entitlements());
        // Plain Level 2 (bought with neither level) behaves the same: refund removes Level 2 only.
        $other = $this->other;
        $this->calls = [];
        $call = fn(string $route) => json_decode($this->checkout($route,$other)['body'],true);
        self::assertSame('checkout',$call('episode-2')['status']);
        $session = $this->paid(0,'pi_Other');
        self::assertSame(204,$this->event('checkout.session.completed',$session));
        self::assertSame(['episode1'=>false,'episode2'=>true],$this->entitlements($other));
        self::assertSame(204,$this->event('charge.refunded',$this->refund(0,'pi_Other')));
        self::assertSame(['episode1'=>false,'episode2'=>false],$this->entitlements($other));
    }

    public function testDisputesFollowTheSameGrantRules(): void
    {
        $pdo = $this->fixture->database->connection();
        $this->insertOrder($pdo,'a','NQ-EP01',$this->buyer['id']);
        $this->insertOrder($pdo,'b','NQ-EP02-UPGRADE',$this->buyer['id']);
        $pdo->prepare("INSERT INTO web_disputes(id,order_id,state,event_time) VALUES('dp_u',?,'lost',1)")->execute([str_repeat('b',32)]);
        self::assertSame([1=>true,2=>false],StripeOrders::entitlements($pdo,$this->buyer['id'],'test'),'a lost upgrade dispute removes Level 2 only');
        $pdo->exec('DELETE FROM web_disputes');
        $pdo->prepare("INSERT INTO web_disputes(id,order_id,state,event_time) VALUES('dp_l',?,'open',1)")->execute([str_repeat('a',32)]);
        self::assertSame([1=>false,2=>true],StripeOrders::entitlements($pdo,$this->buyer['id'],'test'),'a Level 1 dispute does not touch Level 2');
    }

    public function testGrantThatDuplicatesAnExistingEntitlementSettlesAndIsFlaggedNeedsRefund(): void
    {
        $pdo = $this->fixture->database->connection();
        // A 6.99 Checkout is opened while the buyer owns nothing...
        $this->start('episode-2');
        // ...then the buyer buys Level 1 elsewhere, which makes the open Checkout stale (Level 2 should be 5.79).
        $this->insertOrder($pdo,'a','NQ-EP01',$this->buyer['id']);
        $lines = [];
        StripeOrders::$log = static function(string $line) use (&$lines): void { $lines[] = $line; };
        // The stale Checkout is paid. The order settles (money was taken) and grants Level 2 idempotently.
        self::assertSame(204,$this->event('checkout.session.completed',$this->paid()));
        self::assertSame(204,$this->event('checkout.session.completed',$this->paid(),100,'evt_replay'));
        StripeOrders::$log = null;
        self::assertSame(['episode1'=>true,'episode2'=>true],$this->entitlements());
        // Level 2 itself was not a duplicate, so this overpayment is a price difference, not a double grant.
        self::assertSame([],StripeOrders::needsRefund($pdo));
        self::assertSame([],$lines);
        $this->fixture->database->connection()->exec('DELETE FROM web_orders');
        // A bundle Checkout opened while nothing was owned, paid after Level 1 was bought: Level 1 is granted twice.
        $this->calls = [];
        $this->start('bundle');
        $this->insertOrder($pdo,'b','NQ-EP01',$this->buyer['id'],'pi_two','cs_test_two');
        $lines = [];
        StripeOrders::$log = static function(string $line) use (&$lines): void { $lines[] = $line; };
        self::assertSame(204,$this->event('checkout.session.completed',$this->paid(0,'pi_Bundle')));
        self::assertSame(204,$this->event('checkout.session.completed',$this->paid(0,'pi_Bundle'),100,'evt_again'));
        StripeOrders::$log = null;
        self::assertSame(['episode1'=>true,'episode2'=>true],$this->entitlements());
        $flagged = StripeOrders::needsRefund($pdo);
        self::assertCount(1,$flagged);
        self::assertSame('NQ-BUNDLE-EP01-EP02',$flagged[0]['sku']);
        self::assertSame($this->buyer['id'],$flagged[0]['account_id']);
        self::assertCount(1,$lines,'logged once, not on the replayed delivery');
        self::assertStringContainsString('needs-refund',$lines[0]);
        self::assertStringContainsString('duplicates=episode:1',$lines[0]);
        // Full refund of the flagged order withdraws only what it alone granted (Level 2), keeping the Level 1 order.
        self::assertSame(204,$this->event('charge.refunded',$this->refund(0,'pi_Bundle')));
        self::assertSame(['episode1'=>true,'episode2'=>false],$this->entitlements());
    }

    public function testOrdinaryPurchasesAreNeverFlagged(): void
    {
        $pdo = $this->fixture->database->connection();
        $this->start('bundle');
        self::assertSame(204,$this->event('checkout.session.completed',$this->paid()));
        self::assertSame([],StripeOrders::needsRefund($pdo));
    }

    private function insertOrder(PDO $pdo, string $char, string $sku, string $account, string $intent = 'pi_fixture', string $session = 'cs_test_fixture'): void
    {
        $pdo->prepare("INSERT INTO web_orders(id,account_id,sku,provider_mode,price_id,launch_generation,created_at,status,session_id,payment_intent)
            VALUES(?,?,?,'test','price_fixture',(SELECT user_version FROM pragma_user_version),1,'paid',?,?)")
            ->execute([str_repeat($char,32),$account,$sku,$session.$char,$intent.$char]);
    }
}
