<?php

declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest\Tests;

use NetworkQuest\Catalog;
use NetworkQuest\Configuration;
use NetworkQuest\Router;
use NetworkQuest\Routes\Commerce;
use NetworkQuest\Security;
use NetworkQuest\StripeOrders;
use NetworkQuest\Tests\Support\DirectAccountAccess;
use NetworkQuest\Tests\Support\SyntheticStripeHttp;
use PDO;
use PHPUnit\Framework\TestCase;
use Stripe\ApiRequestor;
use T053ApiFixture;

require_once __DIR__.'/ApiContractTest.php';
require_once __DIR__.'/Support/DirectAccountAccess.php';
require_once __DIR__.'/Support/SyntheticStripeHttp.php';

/** Isolated checkout with the actual router, account sessions, Stripe SDK and an offline transport. */
final class Level3CommerceTest extends TestCase
{
    private const STATUS = '/commerce/episode-3';
    private const CHECKOUT = self::STATUS.'/checkout';
    private T053ApiFixture $fixture;
    private Router $router;
    private SyntheticStripeHttp $transport;
    private array $buyer;
    private array $other;
    private string $webhook;

    protected function setUp(): void
    {
        $this->fixture = new T053ApiFixture();
        $this->fixture->database->connection()->exec('PRAGMA user_version=1');
        $this->buyer = $this->fixture->account('1');
        $this->other = $this->fixture->account('2','github');
        $this->webhook = 'whsec_'.bin2hex(random_bytes(24));
        $this->configure();
    }

    protected function tearDown(): void
    {
        ApiRequestor::setHttpClient(null);
        StripeOrders::$log = null;
        $this->fixture->close();
    }

    private function configure(?string $phase = 'write', bool $price = true, bool $live = true,
        bool $localSlot = false, bool $tax = true): void
    {
        $mode = $live ? 'live' : 'test';
        $prefix = $live ? 'stripeLive' : 'stripeSandbox';
        $config = $this->fixture->config + ['episodeOneLaunchGeneration'=>1,'stripeMode'=>$mode,
            $prefix.'ApiKey'=>'rk_'.$mode.'_LocalFixture',$prefix.'WebhookSecret'=>$this->webhook,
            $prefix.'LogoFileId'=>'file_LocalWordmark','stripeEpisodeOnePriceId'=>'price_LocalExample',
            'stripeEpisodeTwoPriceId'=>'price_LocalCity','stripeEpisodeOneUpgradePriceId'=>'price_LocalUnderworldUpgrade',
            'stripeEpisodeTwoUpgradePriceId'=>'price_LocalCityUpgrade','stripeBundlePriceId'=>'price_LocalBundle'];
        if ($phase !== null) $config['wildernessRollout'] = $phase;
        if ($localSlot) $config['wildernessSlot'] = true;
        if ($price) $config['stripeEpisodeThreePriceId'] = 'price_LocalWilderness';
        if ($tax) $config['stripeEpisodeOneTaxCode'] = 'txcd_12345678';
        file_put_contents($this->fixture->configFile,json_encode($config,JSON_THROW_ON_ERROR));
        $route = Commerce::configured($this->fixture->database,$this->fixture->sessions,
            new Security($this->fixture->database,$this->fixture->origin,str_repeat('x',32)),new DirectAccountAccess(),
            Configuration::load($this->fixture->configFile,$this->fixture->roots),$live ? 'production' : 'local');
        $this->transport = new SyntheticStripeHttp();
        $this->transport->live = $live;
        ApiRequestor::setHttpClient($this->transport);
        $this->router = new Router(commerce:$route);
    }

    private function call(string $method, string $path, ?array $headers = null, string $payload = ''): array
    {
        $body = fopen('php://memory','w+b');
        fwrite($body,$payload);
        rewind($body);
        $fields = [];
        foreach ($headers ?? $this->fixture->fields($this->buyer) as $key=>$value) $fields[] = [$key,$value];
        try { return $this->router->dispatch($method,Router::API_BASE.$path,$fields,$body,'192.0.2.3'); }
        finally { fclose($body); }
    }

    private function json(string $path = '/commerce/catalog', string $method = 'GET', ?array $who = null): array
    {
        $response = $this->call($method,$path,$this->fixture->fields($who ?? $this->buyer) + ['X-Quest-Levels'=>'3']);
        self::assertSame(200,$response['status']);
        return json_decode($response['body'],true,flags:JSON_THROW_ON_ERROR);
    }

    private function event(string $type, array $object, int $when = 100): int
    {
        $data = ['created'=>$when,'object'=>'event','type'=>$type,'livemode'=>true,'data'=>['object'=>$object]];
        $data['id'] = 'evt_'.hash('sha256',json_encode($data,JSON_THROW_ON_ERROR));
        $payload = json_encode($data,JSON_THROW_ON_ERROR);
        $now = time();
        $signature = 't='.$now.',v1='.hash_hmac('sha256',$now.'.'.$payload,$this->webhook);
        return $this->call('POST','/commerce/stripe/webhook',['Stripe-Signature'=>$signature,
            'Content-Type'=>'application/json'],$payload)['status'];
    }

    private function open(string $path = self::CHECKOUT, int $subtotal = 999): array
    {
        $link = $this->json($path,'POST');
        self::assertSame('checkout',$link['status']);
        $calls = $this->transport->checkoutRequests;
        $request = end($calls);
        $id = $request['client_reference_id'];
        return ['object'=>'checkout.session','mode'=>'payment','id'=>basename($link['url']),
            'metadata'=>$request['metadata'],'client_reference_id'=>$id,'payment_intent'=>'pi_'.$id,
            'payment_status'=>'paid','livemode'=>true,'status'=>'complete','currency'=>'usd',
            'automatic_tax'=>['enabled'=>true,'status'=>'complete'],'billing_address_collection'=>'required',
            'amount_subtotal'=>$subtotal,'amount_total'=>$subtotal+130,
            'total_details'=>['amount_tax'=>130,'amount_discount'=>0,'amount_shipping'=>0]];
    }

    public function testAnAlreadyOpenOlderTabStillReceivesItsExactFiveOfferCatalog(): void
    {
        $old = $this->call('GET','/commerce/catalog');
        self::assertSame(200, $old['status']);
        $catalog = json_decode($old['body'], true, flags:JSON_THROW_ON_ERROR);
        self::assertSame(['episode1'=>false, 'episode2'=>false], $catalog['entitlements']);
        self::assertCount(5, $catalog['offers']);
        self::assertCount(6, $this->json()['offers']);
    }

    public function testAllEightCombinationsLeaveTheFiveEarlierOffersIntact(): void
    {
        self::assertSame([Catalog::EP03],Catalog::grantingEpisode(3));
        self::assertSame(1078,Catalog::bundleAmount([3,2,1]));
        self::assertNull(Catalog::bundleAmount([1,3]));
        self::assertNull(Catalog::bundleAmount([2,3]));
        self::assertFalse(Catalog::eligible(Catalog::EP03,[1=>false,2=>false]));
        for ($mask = 0; $mask < 8; ++$mask) {
            $previous = [1=>(bool)($mask & 1),2=>(bool)($mask & 2)];
            $third = (bool)($mask & 4);
            $offers = Catalog::offers($previous + [3=>$third]);
            $pair = Catalog::offers($previous);
            self::assertCount(5,$pair);
            $pair[4]['name'] = 'Levels 1 and 2';
            self::assertSame($pair,array_slice($offers,0,5));
            self::assertSame([499,699,579,379,1078,999],array_column($offers,'unitAmount'));
            self::assertSame(['sku'=>'NQ-EP03','name'=>'Level 3 · The Endless Wilderness','episodes'=>[3],
                'unitAmount'=>999,'owned'=>$third,'offered'=>!$third],$offers[5]);
        }
    }

    public function testPreRolloutReadOnlyAndMissingPriceKeepTheEarlierStore(): void
    {
        foreach ([[null,false,true],['off',true,true],['read',true,true],['write',false,true],['write',true,false]] as [$phase,$price,$tax]) {
            $this->configure($phase,$price,tax:$tax);
            $catalog = $this->json();
            self::assertCount(5,$catalog['offers']);
            self::assertSame(['episode1'=>false,'episode2'=>false],$catalog['entitlements']);
            self::assertSame(503,$this->call('POST',self::CHECKOUT)['status']);
            self::assertSame([],$this->transport->requests);
        }
        $this->configure('read');
        self::assertSame('checkout',$this->json('/commerce/bundle/checkout','POST')['status']);
        $this->configure(null,live:false,localSlot:true);
        self::assertTrue($this->json()['offers'][5]['offered']);
        self::assertSame('checkout',$this->json(self::CHECKOUT,'POST')['status']);
    }

    public function testGuestCrossSiteWrongMethodAndClientAmountsCannotStartCheckout(): void
    {
        self::assertSame(401,$this->call('GET',self::STATUS,[])['status']);
        self::assertSame(401,$this->call('POST',self::CHECKOUT,['Origin'=>$this->fixture->origin])['status']);
        self::assertSame(403,$this->call('POST',self::CHECKOUT,['Cookie'=>$this->buyer['cookie']])['status']);
        $foreign = ['Origin'=>'https://elsewhere.invalid'] + $this->fixture->fields($this->buyer);
        self::assertSame(403,$this->call('POST',self::CHECKOUT,$foreign)['status']);
        self::assertSame(405,$this->call('GET',self::CHECKOUT)['status']);
        self::assertSame(404,$this->call('POST','/commerce/episode-3-upgrade/checkout')['status']);
        self::assertSame(400,$this->call('POST',self::CHECKOUT.'?unitAmount=1')['status']);
        self::assertSame(413,$this->call('POST',self::CHECKOUT,payload:'{"unitAmount":1}')['status']);
        self::assertSame([],$this->transport->requests);
    }

    public function testProviderMustConfirmWildernessPriceBeforeAnyOrder(): void
    {
        foreach ([['unit_amount'=>998],['lookup_key'=>'nq_ep02_usd'],['product'=>['metadata'=>['sku'=>'NQ-EP02']]],
            ['currency'=>'cad'],['tax_behavior'=>'inclusive']] as $change) {
            $this->transport->priceChanges = $change;
            self::assertSame(503,$this->call('POST',self::CHECKOUT)['status']);
        }
        self::assertSame([],$this->transport->checkoutRequests);
        self::assertSame(0,$this->fixture->database->connection()->query('SELECT COUNT(*) FROM web_orders')->fetchColumn());
    }

    public function testPendingPaymentCanSettleInReadModeAndRemainsAccountScoped(): void
    {
        $before = $this->json();
        self::assertSame(['episode1'=>false,'episode2'=>false,'episode3'=>false],$before['entitlements']);
        self::assertTrue($before['offers'][5]['offered']);
        $paid = $this->open();
        $request = $this->transport->checkoutRequests[0];
        self::assertSame([['price'=>'price_LocalWilderness','quantity'=>1]],$request['line_items']);
        self::assertSame('NQ-EP03',$request['metadata']['sku']);
        self::assertSame($request['metadata'],$request['payment_intent_data']['metadata']);
        self::assertSame(['enabled'=>'true'],$request['automatic_tax']);
        self::assertSame('required',$request['billing_address_collection']);
        self::assertSame($this->fixture->origin.Router::GAME_BASE,$request['success_url']);
        self::assertSame($request['success_url'],$request['cancel_url']);
        self::assertSame($paid['id'],basename($this->json(self::CHECKOUT,'POST')['url']));
        self::assertCount(1,$this->transport->checkoutRequests);
        $pdo = $this->fixture->database->connection();
        self::assertSame(1,$pdo->query('SELECT COUNT(*) FROM web_orders WHERE launch_generation=1 AND catalog_verified=1')->fetchColumn());
        foreach ([['amount_subtotal'=>699],['metadata'=>['sku'=>'NQ-EP02']],['amount_total'=>999],
            ['automatic_tax'=>['status'=>'failed']],['currency'=>'cad'],['livemode'=>false]] as $invalid) {
            self::assertSame(400,$this->event('checkout.session.completed',array_replace_recursive($paid,$invalid)));
        }
        self::assertSame(0,$pdo->query('SELECT COUNT(*) FROM web_payment_events')->fetchColumn());
        self::assertSame(204,$this->event('checkout.session.completed',array_replace($paid,['payment_status'=>'unpaid'])));
        self::assertFalse($this->json(self::STATUS)['owned']);
        $this->configure('read');
        self::assertSame(204,$this->event('checkout.session.async_payment_succeeded',$paid));
        self::assertSame(204,$this->event('checkout.session.async_payment_succeeded',$paid));
        self::assertSame(2,$pdo->query('SELECT COUNT(*) FROM web_payment_events')->fetchColumn());
        self::assertSame(['episode1'=>false,'episode2'=>false,'episode3'=>true],$this->json()['entitlements']);
        self::assertSame(['sku'=>'NQ-EP03','storefront'=>'web','currency'=>'usd','unitAmount'=>999,'owned'=>true],
            $this->json(self::STATUS));
        self::assertFalse($this->json(self::STATUS,who:$this->other)['owned']);
        self::assertFalse(StripeOrders::ownsEpisode($pdo,$this->buyer['id'],'test',3));
        $this->configure('write',price:false);
        self::assertTrue($this->json()['offers'][5]['owned']);
        $this->configure();
        self::assertSame(['status'=>'owned'],$this->json(self::CHECKOUT,'POST'));
        self::assertSame([],$this->transport->requests);
    }

    public function testSignOutDuringProviderCallSuppressesTheLinkAndNeverGrantsAnotherAccount(): void
    {
        $this->transport->afterCreate = function(): void {
            $this->fixture->database->immediate(fn(PDO $pdo) => $this->fixture->sessions->revokeWithin($pdo,$this->buyer['context']));
        };
        $response = $this->call('POST',self::CHECKOUT);
        self::assertSame(401,$response['status']);
        self::assertStringNotContainsString('checkout.stripe.com',$response['body']);
        self::assertSame(401,$this->call('GET',self::STATUS)['status']);
        self::assertSame(401,$this->call('GET','/commerce/catalog')['status']);
        self::assertFalse($this->json(self::STATUS,who:$this->other)['owned']);
        $order = $this->fixture->database->connection()->query('SELECT * FROM web_orders')->fetch();
        self::assertSame('pending',$order['status']);
        self::assertSame($this->buyer['id'],$order['account_id']);
    }

    public function testAnExpiredOrAlreadyRefundedOrderCannotBeRevivedByOlderPaidEvents(): void
    {
        $expired = $this->open();
        self::assertSame(204,$this->event('checkout.session.expired',array_replace($expired,
            ['payment_status'=>'unpaid','status'=>'expired','payment_intent'=>null])));
        $pending = $this->open();
        self::assertNotSame($expired['id'],$pending['id']);
        self::assertSame(204,$this->event('checkout.session.completed',$expired,90));
        self::assertFalse($this->json(self::STATUS)['owned']);
        $refund = ['id'=>'ch_First','object'=>'charge','metadata'=>$pending['metadata'],'status'=>'succeeded',
            'payment_intent'=>$pending['payment_intent'],'currency'=>'usd','livemode'=>true,
            'amount'=>1129,'refunded'=>true,'amount_refunded'=>1129];
        self::assertSame(204,$this->event('charge.refunded',$refund));
        self::assertSame(204,$this->event('checkout.session.completed',$pending,91));
        self::assertFalse($this->json(self::STATUS)['owned']);
        self::assertSame(['expired','refunded'],$this->fixture->database->connection()
            ->query('SELECT status FROM web_orders ORDER BY status')->fetchAll(PDO::FETCH_COLUMN));
    }

    public function testDisputesAndRefundsChangeOnlyTheIndependentGrant(): void
    {
        $pair = $this->open('/commerce/bundle/checkout',1078);
        self::assertSame(204,$this->event('checkout.session.completed',$pair));
        self::assertSame(['episode1'=>true,'episode2'=>true,'episode3'=>false],$this->json()['entitlements']);
        $paid = $this->open();
        self::assertSame(204,$this->event('checkout.session.completed',$paid));
        self::assertSame([],StripeOrders::needsRefund($this->fixture->database->connection()));
        self::assertSame(['episode1'=>true,'episode2'=>true,'episode3'=>true],$this->json()['entitlements']);
        $this->configure('read',price:false);
        $charge = ['id'=>'ch_Synthetic','object'=>'charge','metadata'=>$paid['metadata'],'status'=>'succeeded',
            'payment_intent'=>$paid['payment_intent'],'currency'=>'usd','livemode'=>true,
            'amount'=>1129,'refunded'=>false,'amount_refunded'=>0];
        $this->transport->charges[$charge['id']] = $charge;
        $case = ['id'=>'dp_Synthetic','object'=>'dispute','charge'=>$charge['id'],'livemode'=>true];
        foreach ([['needs_response',101,false],['won',103,true],['under_review',102,true],
            ['appeal_under_review',104,false],['lost',105,false],['won',106,true]] as [$state,$when,$expected]) {
            self::assertSame(204,$this->event('charge.dispute.updated',$case+['status'=>$state],$when));
            $rights = $this->json()['entitlements'];
            self::assertSame([true,true,$expected],[$rights['episode1'],$rights['episode2'],$rights['episode3'] ?? false]);
        }
        $lines = [];
        StripeOrders::$log = static function(string $line) use (&$lines): void { $lines[] = $line; };
        self::assertSame(204,$this->event('charge.refunded',array_replace($charge,['amount_refunded'=>1])));
        self::assertCount(1,$lines);
        self::assertTrue($this->json(self::STATUS)['owned']);
        $refund = array_replace($charge,['refunded'=>true,'amount_refunded'=>1129]);
        self::assertSame(400,$this->event('charge.refunded',array_replace($refund,['amount'=>999,'amount_refunded'=>999])));
        self::assertSame(204,$this->event('charge.refunded',$refund));
        self::assertSame(204,$this->event('checkout.session.completed',$paid,200));
        $this->configure();
        self::assertSame(['episode1'=>true,'episode2'=>true,'episode3'=>false],$this->json()['entitlements']);
        self::assertTrue($this->json()['offers'][5]['offered']);
        self::assertNotSame($paid['id'],$this->open()['id']);
    }
}
