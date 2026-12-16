<?php

declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest\Tests;

use NetworkQuest\Routes\Commerce;
use NetworkQuest\StripeOrders;
use PDO;
use NetworkQuest\Tests\Support\DirectAccountAccess;
use T053ApiFixture;
use PHPUnit\Framework\TestCase;

require_once __DIR__.'/ApiContractTest.php';
require_once __DIR__.'/Support/DirectAccountAccess.php';
require_once __DIR__.'/Support/SyntheticStripeHttp.php';

final class CommerceTest extends TestCase
{
    private T053ApiFixture $fixture;
    private Commerce $route;
    private array $buyer;
    private array $other;
    private array $calls = [];
    private const SESSION = 'cs_test_NQexample';
    private const WEBHOOK = 'whsec_LocalFixtureForNetworkQuestOnly';
    private const CHECKOUT = '/commerce/episode-1/checkout';
    private const STATUS = '/commerce/episode-1';

    private string|false $previousLog = false;
    private string $logFile = '';

    protected function setUp(): void
    {
        // Partial refunds are logged for support; keep that line out of the test runner output.
        $this->logFile = tempnam(sys_get_temp_dir(),'nqlog');
        $this->fixture = new T053ApiFixture();
        StripeOrders::$log = static function(string $line): void {};
        $this->buyer = $this->fixture->account('1');
        $this->other = $this->fixture->account('2');
        $this->useProvider();
    }

    private function useProvider(?\Closure $create = null, ?\Closure $retrieve = null, ?\Closure $find = null,
        ?\Closure $charge = null, ?string $logo = null, ?string $background = null): void
    {
        $this->route = new Commerce($this->fixture->database, $this->fixture->sessions,
            new \NetworkQuest\Security($this->fixture->database, $this->fixture->origin, str_repeat('x',32)),
            new DirectAccountAccess(), self::WEBHOOK,
            'price_LocalExample', $this->fixture->origin.'/game/', $create ?? function(array $params, string $key): array {
                $this->calls[] = [$params, $key];
                return ['object'=>'checkout.session','metadata'=>$params['metadata'],'client_reference_id'=>$params['client_reference_id'],
                    'id'=>self::SESSION, 'url'=>'https://checkout.stripe.com/c/pay/'.self::SESSION,
                    'livemode'=>false,'mode'=>'payment','amount_subtotal'=>499,'currency'=>'usd'];
            }, $retrieve, $logo, $background, $find, $charge);
    }

    protected function tearDown(): void
    {
        $this->fixture->close();
        StripeOrders::$log = null;
        @unlink($this->logFile);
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

    private function owned(array $player): bool
    {
        $result = $this->call('GET',self::STATUS,$this->fixture->fields($player));
        self::assertSame(200,$result['status']);
        $body=json_decode($result['body'],true,flags:JSON_THROW_ON_ERROR);
        self::assertSame(['sku'=>'NQ-EP01','storefront'=>'web','currency'=>'usd','unitAmount'=>499,'owned'=>$body['owned']],$body);
        return $body['owned'];
    }

    private function start(): array
    {
        $result = $this->call('POST',self::CHECKOUT,$this->fixture->fields($this->buyer));
        self::assertSame(200,$result['status']);
        return json_decode($result['body'],true,flags:JSON_THROW_ON_ERROR);
    }

    private function event(string $type, array $object, string $secret = self::WEBHOOK, bool $live = false, int $created = 100): int
    {
        $eventId = 'evt_'.hash('sha256',json_encode([$type,$object,$created],JSON_THROW_ON_ERROR));
        $payload=json_encode(['id'=>$eventId,'created'=>$created,'object'=>'event','type'=>$type,'livemode'=>$live,
            'data'=>['object'=>$object]],JSON_THROW_ON_ERROR);
        $now=time();
        $signature='t='.$now.',v1='.hash_hmac('sha256',$now.'.'.$payload,$secret);
        return $this->call('POST','/commerce/stripe/webhook',['Stripe-Signature'=>$signature,'Content-Type'=>'application/json'],$payload)['status'];
    }

    private function paid(): array
    {
        return ['object'=>'checkout.session','id'=>self::SESSION,'mode'=>'payment','payment_status'=>'paid',
            'client_reference_id'=>$this->calls[0][0]['client_reference_id'],'metadata'=>$this->calls[0][0]['metadata'],
            'currency'=>'usd','amount_subtotal'=>499,'payment_intent'=>'pi_Example','livemode'=>false];
    }

    public function testConfiguredApplicationAndGuestBoundaries(): void
    {
        $result=$this->fixture->request('GET',self::STATUS,$this->fixture->fields($this->buyer));
        self::assertSame(200,$result['status']);
        self::assertFalse(json_decode($result['body'],true)['owned']);
        self::assertSame(401,$this->fixture->request('GET',self::STATUS)['status']);
        self::assertSame(403,$this->call('GET',self::STATUS,['Cookie'=>$this->buyer['cookie']])['status']);
        self::assertSame(503,$this->fixture->request('POST',self::CHECKOUT,$this->fixture->fields($this->buyer))['status']);
        self::assertSame(403,$this->call('POST',self::CHECKOUT,['Cookie'=>$this->buyer['cookie']])['status']);
        self::assertSame(401,$this->call('POST',self::CHECKOUT,['Origin'=>$this->fixture->origin])['status']);
    }

    public function testOneAccountOnePurchaseDuplicateDeliveriesAndRefund(): void
    {
        self::assertFalse($this->owned($this->buyer));
        self::assertSame('checkout',$this->start()['status']);
        self::assertSame('checkout',$this->start()['status']);
        $params=$this->calls[0][0];
        self::assertSame([['price'=>'price_LocalExample','quantity'=>1]],$params['line_items']);
        self::assertSame('payment',$params['mode']);
        self::assertSame(['display_name'=>'Network Quest','background_color'=>'#FAF4E7','button_color'=>'#155E63',
            'font_family'=>'lora'],$params['branding_settings']);
        self::assertSame($this->calls[0],$this->calls[1]);
        $session=$this->paid();
        self::assertSame(400,$this->event('checkout.session.completed',$session,'untrusted'));
        self::assertSame(400,$this->event('checkout.session.completed',$session,live:true));
        self::assertSame(400,$this->event('checkout.session.completed',array_replace($session,['amount_subtotal'=>498])));
        self::assertSame(204,$this->event('checkout.session.completed',array_replace($session,['payment_status'=>'unpaid'])));
        self::assertFalse($this->owned($this->buyer));
        foreach (['checkout.session.completed','checkout.session.async_payment_succeeded'] as $type) {
            self::assertSame(204,$this->event($type,$session));
        }
        self::assertTrue($this->owned($this->buyer));
        self::assertFalse($this->owned($this->other));
        self::assertSame(['status'=>'owned'],$this->start());
        $refund=['object'=>'charge','metadata'=>$params['metadata'],'currency'=>'usd','payment_intent'=>'pi_Example',
            'refunded'=>true,'amount'=>499,'amount_refunded'=>499,'livemode'=>false];
        self::assertSame(204,$this->event('charge.refunded',array_replace($refund,['refunded'=>false,'amount_refunded'=>250])));
        self::assertTrue($this->owned($this->buyer));
        self::assertSame(204,$this->event('charge.refunded',$refund));
        self::assertSame(204,$this->event('checkout.session.completed',$session));
        self::assertFalse($this->owned($this->buyer));
        self::assertSame(0,$this->fixture->database->connection()->query('SELECT count(*) FROM saves')->fetchColumn());
    }

    public function testCustomBrandIsCapturedWithTheOrderAndStableWhenRetried(): void
    {
        $this->useProvider(logo:'file_SyntheticQuest',background:'#FFFAEE');
        $this->start();
        $this->useProvider(logo:'file_NewRevision',background:'#EEDDBB');
        $this->start();
        self::assertSame(['display_name'=>'Network Quest','background_color'=>'#FFFAEE','button_color'=>'#155E63',
            'font_family'=>'lora','logo'=>['type'=>'file','file'=>'file_SyntheticQuest']],$this->calls[0][0]['branding_settings']);
        self::assertSame($this->calls[0],$this->calls[1]);
    }

    public function testExistingUnbrandedPendingOrderKeepsItsOriginalStripeParameters(): void
    {
        $this->fixture->database->immediate(fn(PDO $db) => StripeOrders::reserve($db,$this->buyer['id'],'price_LocalExample'));
        $this->useProvider(logo:'file_SyntheticQuest');
        $this->start();
        self::assertArrayNotHasKey('branding_settings',$this->calls[0][0]);
    }

    public function testFailedDeferredPaymentRetiresOnlyThatAttempt(): void
    {
        $this->start();
        $session=array_replace($this->paid(),['payment_status'=>'unpaid']);
        self::assertSame(204,$this->event('checkout.session.completed',$session));
        self::assertFalse($this->owned($this->buyer));
        self::assertSame(204,$this->event('checkout.session.async_payment_failed',$session));
        self::assertFalse($this->owned($this->buyer));
        self::assertSame('expired',$this->fixture->database->connection()->query('SELECT status FROM web_orders')->fetchColumn());
    }

    public function testComposedStagingWebhookRequiresPrivateConfigurationAndCorrectMode(): void
    {
        $staging = new T053ApiFixture('staging');
        try {
            $staging->config += ['stripeSandboxApiKey'=>'sk_test_LocalTestFixture',
                'stripeSandboxWebhookSecret'=>self::WEBHOOK,'stripeEpisodeOnePriceId'=>'price_LocalExample'];
            file_put_contents($staging->configFile,json_encode($staging->config,JSON_THROW_ON_ERROR));
            $buyer=$staging->account('1');
            $order=$staging->database->immediate(fn(PDO $db) => StripeOrders::reserve($db,$buyer['id'],'price_LocalExample'));
            $data = ['object'=>'checkout.session','id'=>self::SESSION,'mode'=>'payment','payment_status'=>'paid',
                'client_reference_id'=>$order['id'],'metadata'=>['app'=>'network-quest','sku'=>'NQ-EP01','order'=>$order['id']],
                'currency'=>'usd','amount_subtotal'=>499,'payment_intent'=>'pi_Example','livemode'=>false];
            $raw = json_encode(['object'=>'event','id'=>'evt_Composed','type'=>'checkout.session.completed','livemode'=>false,
                'data'=>['object'=>$data]],JSON_THROW_ON_ERROR);
            $now=time();
            $headers=['Stripe-Signature'=>'t='.$now.',v1='.hash_hmac('sha256',$now.'.'.$raw,self::WEBHOOK),'Content-Type'=>'application/json'];
            self::assertSame(204,$staging->request('POST','/commerce/stripe/webhook',$headers,$raw)['status']);
            $result=$staging->request('GET',self::STATUS,$staging->fields($buyer));
            self::assertTrue(json_decode($result['body'],true,flags:JSON_THROW_ON_ERROR)['owned']);
            self::assertSame(400,$staging->request('POST','/commerce/stripe/webhook',$headers,$raw.' ')['status']);
        } finally { $staging->close(); }
    }

    private function configureCommercial(string $environment, ?string $mode, int $generation = 1,
        bool $withLogo = true, ?string $taxCode = 'txcd_12345678'): Support\SyntheticStripeHttp
    {
        $this->fixture->database->connection()->exec('PRAGMA user_version='.(int)$generation);
        $config = $this->fixture->config + ['episodeOneLaunchGeneration'=>$generation];
        if ($mode !== null) {
            $prefix = $mode === 'live' ? 'stripeLive' : 'stripeSandbox';
            if ($withLogo) $config[$prefix.'LogoFileId'] = 'file_LocalWordmark';
            if ($taxCode !== null) $config['stripeEpisodeOneTaxCode'] = $taxCode;
            $config += ['stripeMode'=>$mode,$prefix.'ApiKey'=>'sk_'.$mode.'_LocalFixture',
                $prefix.'WebhookSecret'=>self::WEBHOOK,'stripeEpisodeOnePriceId'=>'price_LocalExample'];
        }
        file_put_contents($this->fixture->configFile,json_encode($config,JSON_THROW_ON_ERROR));
        $this->route = Commerce::configured($this->fixture->database,$this->fixture->sessions,
            new \NetworkQuest\Security($this->fixture->database,$this->fixture->origin,str_repeat('x',32)),
            new DirectAccountAccess(),\NetworkQuest\Configuration::load($this->fixture->configFile,$this->fixture->roots),$environment);
        $transport = new Support\SyntheticStripeHttp();
        $transport->live = $mode === 'live';
        \Stripe\ApiRequestor::setHttpClient($transport);
        return $transport;
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('invalidPrices')]
    public function testWrongCatalogCannotReserveAnOrderOrContactCheckout(array $change): void
    {
        $transport = $this->configureCommercial('staging','test');
        $transport->priceChanges = $change;
        try {
            self::assertSame(503,$this->call('POST',self::CHECKOUT,$this->fixture->fields($this->buyer))['status']);
            self::assertSame([['get','/v1/prices/price_LocalExample']],$transport->requests);
            self::assertSame(0,$this->fixture->database->connection()->query('SELECT COUNT(*) FROM web_orders')->fetchColumn());
        } finally { \Stripe\ApiRequestor::setHttpClient(null); }
    }

    public static function invalidPrices(): iterable
    {
        foreach (['id'=>'price_Other','active'=>false,'livemode'=>true,'type'=>'recurring','billing_scheme'=>'tiered',
            'unit_amount'=>500,'unit_amount_decimal'=>'499.1','currency'=>'cad','lookup_key'=>'other',
            'transform_quantity'=>['divide_by'=>2],'custom_unit_amount'=>['enabled'=>true],'recurring'=>['interval'=>'month']] as $key=>$value) {
            yield $key => [[$key=>$value]];
        }
        yield 'secondary manual currency' => [['currency_options'=>['cad'=>['unit_amount'=>699,'unit_amount_decimal'=>'699']]]];
        yield 'different USD option' => [['currency_options'=>['usd'=>['unit_amount'=>699,'unit_amount_decimal'=>'699']]]];
        yield 'variable USD option' => [['currency_options'=>['usd'=>['unit_amount'=>499,'unit_amount_decimal'=>'499','custom_unit_amount'=>['minimum'=>100]]]]];
        yield 'inclusive base' => [['tax_behavior'=>'inclusive']];
        yield 'ambiguous base' => [['tax_behavior'=>'unspecified']];
        yield 'unset base tax behavior' => [['tax_behavior'=>null]];
        yield 'inclusive USD option' => [['currency_options'=>['usd'=>['unit_amount'=>499,'unit_amount_decimal'=>'499','tax_behavior'=>'inclusive']]]];
        yield 'incorrect tax category' => [['product'=>['tax_code'=>'txcd_98765432']]];
        yield 'missing tax category' => [['product'=>['tax_code'=>null]]];
        yield 'price sku' => [['metadata'=>['sku'=>'NQ-EP02']]];
        yield 'price storefront' => [['metadata'=>['storefront'=>'steam']]];
        foreach (['active'=>false,'livemode'=>true,'object'=>'other','id'=>'','images'=>null,'metadata'=>['sku'=>'NQ-EP02']] as $key=>$value) {
            yield 'product '.$key => [['product'=>[$key=>$value]]];
        }
        yield 'product app' => [['product'=>['metadata'=>['app'=>'elsewhere']]]];
    }

    public function testVerifiedOrderSurvivesCatalogAndLogoRotationAcrossBoundAndLostSessionRetries(): void
    {
        $transport = $this->configureCommercial('staging','test');
        try {
            $initial = $this->start();
            $db = $this->fixture->database->connection();
            self::assertSame(1,$db->query('SELECT catalog_verified FROM web_orders')->fetchColumn());
            $transport = $this->configureCommercial('staging','test',withLogo:false,taxCode:null);
            $transport->priceChanges = ['active'=>false,'product'=>['images'=>null]];
            self::assertSame($initial,$this->start());
            $db->exec('UPDATE web_orders SET session_id=NULL');
            self::assertSame($initial,$this->start());
            self::assertSame(['get','post'],array_column($transport->requests,0));
            foreach ($transport->requests as [,$path]) self::assertStringStartsWith('/v1/checkout/sessions',$path);

            $db->exec('UPDATE web_orders SET session_id=NULL,catalog_verified=0');
            self::assertSame(503,$this->call('POST',self::CHECKOUT,$this->fixture->fields($this->buyer))['status']);
            self::assertSame(0,$db->query('SELECT catalog_verified FROM web_orders')->fetchColumn());
            $transport->priceChanges = [];
            self::assertSame($initial,$this->start());
            self::assertSame(1,$db->query('SELECT catalog_verified FROM web_orders')->fetchColumn());
            self::assertSame(503,$this->call('POST',self::CHECKOUT,$this->fixture->fields($this->other))['status']);
            self::assertSame(1,$db->query('SELECT COUNT(*) FROM web_orders')->fetchColumn());
        } finally { \Stripe\ApiRequestor::setHttpClient(null); }
    }

    public function testProductionPurchaseNeedsExplicitLiveModeAndLaunchAndExistingGrantsSurviveDisabledCheckout(): void
    {
        $db = $this->fixture->database->connection();
        $db->exec('PRAGMA user_version=1');
        try {
            foreach ([['staging','live',1],['production','test',1],['production','live',0],['production',null,1]] as [$env,$mode,$generation]) {
                $transport = $this->configureCommercial($env,$mode,$generation);
                self::assertSame(503,$this->call('POST',self::CHECKOUT,$this->fixture->fields($this->buyer))['status']);
                self::assertSame([],$transport->requests);
            }
            $transport = $this->configureCommercial('production','live');
            $transport->priceChanges = ['currency_options'=>['usd'=>['unit_amount'=>499,'unit_amount_decimal'=>'499','tax_behavior'=>'exclusive']]];
            $checkout = $this->start();
            $session = basename($checkout['url']);
            $order = $db->query('SELECT * FROM web_orders')->fetch();
            self::assertSame('live',$order['provider_mode']);
            self::assertSame(1,$order['launch_generation']);
            self::assertSame([['get','/v1/prices/price_LocalExample'],['post','/v1/checkout/sessions']],$transport->requests);
            $paid = ['object'=>'checkout.session','mode'=>'payment','id'=>$session,'payment_status'=>'paid',
                'client_reference_id'=>$order['id'],'metadata'=>['order'=>$order['id'],'app'=>'network-quest','sku'=>'NQ-EP01'],
                'currency'=>'usd','amount_subtotal'=>499,'payment_intent'=>'pi_Synthetic','livemode'=>true,
                'status'=>'complete','automatic_tax'=>['enabled'=>true,'status'=>'complete'],'billing_address_collection'=>'required',
                'amount_total'=>499,'total_details'=>['amount_tax'=>0,'amount_shipping'=>0,'amount_discount'=>0]];
            self::assertSame(400,$this->event('checkout.session.completed',$paid));
            self::assertSame(204,$this->event('checkout.session.completed',$paid,live:true));
            $this->configureCommercial('production',null);
            self::assertTrue($this->owned($this->buyer));
            self::assertFalse($this->owned($this->other));
            $this->configureCommercial('staging','test');
            self::assertFalse($this->owned($this->buyer));
        } finally { \Stripe\ApiRequestor::setHttpClient(null); }
    }

    public function testPreTaxCommercialOrderKeepsItsOriginalRequestAndSettlesWithTheOldSessionShape(): void
    {
        $transport = $this->configureCommercial('staging','test',taxCode:null);
        $pdo = $this->fixture->database->connection();
        try {
            self::assertSame(503,$this->call('POST',self::CHECKOUT,$this->fixture->fields($this->buyer))['status']);
            self::assertSame([],$transport->requests);
            $order = $this->fixture->database->immediate(fn(PDO $db) =>
                StripeOrders::reserve($db,$this->buyer['id'],'price_LocalExample',catalogVerified:true));
            $link = $this->start();
            $original = $transport->checkoutRequests[0];
            self::assertArrayNotHasKey('automatic_tax',$original);
            self::assertArrayNotHasKey('billing_address_collection',$original);
            $transport = $this->configureCommercial('staging','test');
            self::assertSame($link,$this->start());
            $pdo->exec('UPDATE web_orders SET session_id=NULL');
            self::assertSame($link,$this->start());
            self::assertSame($original,$transport->checkoutRequests[0]);
            $paid = ['object'=>'checkout.session','id'=>basename($link['url']),'mode'=>'payment','livemode'=>false,
                'client_reference_id'=>$order['id'],'metadata'=>$original['metadata'],'currency'=>'usd','amount_subtotal'=>499,
                'payment_status'=>'paid','payment_intent'=>'pi_Legacy'];
            self::assertSame(204,$this->event('checkout.session.completed',$paid));
            self::assertTrue($this->owned($this->buyer));
            self::assertSame(['tax_code'=>null,'amount_total'=>null],$pdo->query('SELECT tax_code,amount_total FROM web_orders')->fetch());
        } finally { \Stripe\ApiRequestor::setHttpClient(null); }
    }

    /** The provider supplies the calculated tax. These synthetic cents exercise reconciliation only. */
    private function taxedCheckout(): array
    {
        $transport = $this->configureCommercial('staging','test');
        $link = $this->start();
        $params = $transport->checkoutRequests[0];
        self::assertSame(['enabled'=>'true'],$params['automatic_tax']);
        self::assertSame('required',$params['billing_address_collection']);
        $session = ['object'=>'checkout.session','id'=>basename($link['url']),'mode'=>'payment','livemode'=>false,
            'status'=>'complete','payment_status'=>'paid','payment_intent'=>'pi_Taxed','currency'=>'usd','amount_subtotal'=>499,
            'amount_total'=>564,'automatic_tax'=>['enabled'=>true,'status'=>'complete'],'billing_address_collection'=>'required',
            'total_details'=>['amount_tax'=>65,'amount_discount'=>0,'amount_shipping'=>0],
            'client_reference_id'=>$params['client_reference_id'],'metadata'=>$params['metadata']];
        $charge = ['object'=>'charge','id'=>'ch_Taxed','currency'=>'usd','payment_intent'=>'pi_Taxed','amount'=>564,
            'status'=>'succeeded','refunded'=>true,'amount_refunded'=>564,'livemode'=>false,'metadata'=>$params['metadata']];
        return [$session,$charge];
    }

    public function testTaxedSettlementAndRefundBindTheComputedTotalAndSuccessfulCharge(): void
    {
        try {
            [$session,$charge] = $this->taxedCheckout();
            $pdo = $this->fixture->database->connection();
            foreach ([['amount_total'=>499],['total_details'=>['amount_tax'=>-1]],['total_details'=>['amount_discount'=>1]],
                ['total_details'=>['amount_shipping'=>1]],['automatic_tax'=>['status'=>'failed']],['automatic_tax'=>['enabled'=>false]],
                ['billing_address_collection'=>'auto']] as $change) {
                self::assertSame(400,$this->event('checkout.session.completed',array_replace_recursive($session,$change)));
            }
            self::assertSame(0,$pdo->query('SELECT COUNT(*) FROM web_payment_events')->fetchColumn());
            self::assertSame(204,$this->event('checkout.session.completed',$session));
            self::assertSame(204,$this->event('charge.refunded',array_replace($charge,['refunded'=>false,'amount_refunded'=>499])));
            self::assertTrue($this->owned($this->buyer));
            self::assertFalse($this->owned($this->other));
            self::assertSame(['tax_code'=>'txcd_12345678','charge_id'=>'ch_Taxed','amount_total'=>564],
                $pdo->query('SELECT tax_code,charge_id,amount_total FROM web_orders')->fetch());
            foreach ([['amount'=>499,'amount_refunded'=>499],['id'=>'ch_Other'],['payment_intent'=>'pi_Other'],
                ['amount_refunded'=>499],['status'=>'failed']] as $change) {
                self::assertSame(400,$this->event('charge.refunded',array_replace($charge,$change)));
            }
            self::assertTrue($this->owned($this->buyer));
            self::assertSame(204,$this->event('charge.refunded',$charge));
            self::assertSame(204,$this->event('checkout.session.async_payment_succeeded',$session));
            self::assertFalse($this->owned($this->buyer));
        } finally { \Stripe\ApiRequestor::setHttpClient(null); }
    }

    public function testTaxedRefundBeforeSettlementPersistsItsGrossAmountAndCannotBeReversedByLaterPayment(): void
    {
        try {
            [$session,$charge] = $this->taxedCheckout();
            self::assertSame(204,$this->event('charge.refunded',$charge));
            self::assertSame(204,$this->event('charge.refunded',$charge));
            $wrong = array_replace_recursive($session,['amount_total'=>499,'total_details'=>['amount_tax'=>0]]);
            self::assertSame(400,$this->event('checkout.session.completed',$wrong));
            self::assertSame(400,$this->event('checkout.session.completed',array_replace($session,['payment_intent'=>'pi_Other'])));
            self::assertSame(204,$this->event('checkout.session.completed',$session));
            self::assertFalse($this->owned($this->buyer));
            self::assertSame(['status'=>'refunded','amount_total'=>564,'charge_id'=>'ch_Taxed'],
                $this->fixture->database->connection()->query('SELECT status,amount_total,charge_id FROM web_orders')->fetch());
        } finally { \Stripe\ApiRequestor::setHttpClient(null); }
    }

    public function testDeferredTaxedPaymentAndDisputeReconcileTheSameCharge(): void
    {
        try {
            [$session,$charge] = $this->taxedCheckout();
            $charge = array_replace($charge,['refunded'=>false,'amount_refunded'=>0]);
            $this->useProvider(charge:static fn() => $charge);
            $dispute = ['object'=>'dispute','id'=>'dp_Tax','charge'=>$charge['id'],'payment_intent'=>'pi_Taxed',
                'status'=>'needs_response','livemode'=>false];
            self::assertSame(204,$this->event('checkout.session.completed',array_replace($session,['payment_status'=>'unpaid'])));
            self::assertFalse($this->owned($this->buyer));
            self::assertSame(204,$this->event('charge.dispute.created',$dispute,created:100));
            self::assertSame(204,$this->event('checkout.session.async_payment_succeeded',$session));
            self::assertFalse($this->owned($this->buyer));
            self::assertSame(204,$this->event('charge.dispute.closed',array_replace($dispute,['status'=>'won']),created:200));
            self::assertTrue($this->owned($this->buyer));
            self::assertFalse($this->owned($this->other));
        } finally { \Stripe\ApiRequestor::setHttpClient(null); }
    }

    public function testReturnRejectsInconsistentExpandedChargeAndReconcilesGrossRefund(): void
    {
        try {
            [$session,$charge] = $this->taxedCheckout();
            $this->useProvider(retrieve:static fn() => $session +
                ['funding_charge'=>array_replace($charge,['amount'=>499,'amount_refunded'=>499])]);
            self::assertSame(400,$this->call('GET',self::STATUS,$this->fixture->fields($this->buyer))['status']);
            $pdo = $this->fixture->database->connection();
            self::assertSame(['status'=>'pending','amount_total'=>null,'charge_id'=>null],
                $pdo->query('SELECT status,amount_total,charge_id FROM web_orders')->fetch());
            $this->useProvider(retrieve:static fn() => $session+['funding_charge'=>$charge]);
            self::assertFalse($this->owned($this->buyer));
            self::assertSame(['status'=>'refunded','amount_total'=>564,'charge_id'=>'ch_Taxed'],
                $pdo->query('SELECT status,amount_total,charge_id FROM web_orders')->fetch());
        } finally { \Stripe\ApiRequestor::setHttpClient(null); }
    }

    public function testConfiguredSdkReconcilesAnOrphanWithAnExpandedRefundedCharge(): void
    {
        $this->start();
        $session=$this->paid()+['status'=>'complete'];
        $this->fixture->database->connection()->exec('UPDATE web_orders SET session_id=NULL,created_at=created_at-90000');
        $config = $this->fixture->config + ['stripeSandboxApiKey'=>'sk_test_LocalTestFixture',
            'stripeSandboxWebhookSecret'=>self::WEBHOOK,'stripeEpisodeOnePriceId'=>'price_LocalExample'];
        file_put_contents($this->fixture->configFile,json_encode($config,JSON_THROW_ON_ERROR));
        $this->route = Commerce::configured($this->fixture->database,$this->fixture->sessions,
            new \NetworkQuest\Security($this->fixture->database,$this->fixture->origin,str_repeat('x',32)),
            new DirectAccountAccess(), \NetworkQuest\Configuration::load($this->fixture->configFile,$this->fixture->roots),'staging');
        $transport = new class($session) implements \Stripe\HttpClient\ClientInterface {
            public array $paths = [];
            public function __construct(private readonly array $session) {}
            public function request($method,$absUrl,$headers,$params,$hasFile,$apiMode='v1',$maxNetworkRetries=null): array
            {
                $path=parse_url($absUrl,PHP_URL_PATH);
                $this->paths[]=$path;
                if ($method !== 'get') throw new \LogicException('Expected a read-only provider lookup');
                if ($path === '/v1/checkout/sessions') {
                    $data=['object'=>'list','url'=>$path,'has_more'=>false,'data'=>[$this->session]];
                } elseif ($path === '/v1/checkout/sessions/'.$this->session['id'] && $params['expand'] === ['payment_intent.latest_charge']) {
                    $charge=['object'=>'charge','id'=>'ch_Reconciled','livemode'=>false,'currency'=>'usd','amount'=>499,
                        'amount_refunded'=>499,'refunded'=>true,'disputed'=>false,'status'=>'succeeded',
                        'payment_intent'=>'pi_Example','metadata'=>$this->session['metadata']];
                    $data=array_replace($this->session,['payment_intent'=>['id'=>'pi_Example',
                        'object'=>'payment_intent','latest_charge'=>$charge]]);
                } else throw new \LogicException('Unexpected provider lookup');
                return [json_encode($data,JSON_THROW_ON_ERROR),200,[]];
            }
        };
        \Stripe\ApiRequestor::setHttpClient($transport);
        try {
            self::assertSame(503,$this->call('POST',self::CHECKOUT,$this->fixture->fields($this->buyer))['status']);
            self::assertSame(['/v1/checkout/sessions','/v1/checkout/sessions/'.self::SESSION],$transport->paths);
            self::assertSame('refunded',$this->fixture->database->connection()->query('SELECT status FROM web_orders')->fetchColumn());
        } finally {
            \Stripe\ApiRequestor::setHttpClient(null);
        }
    }

    public function testReconcileCompletedCheckoutWhenWebhookIsAbsent(): void
    {
        $this->start();
        $session = $this->paid() + ['status'=>'complete'];
        $this->route = new Commerce($this->fixture->database,$this->fixture->sessions,
            new \NetworkQuest\Security($this->fixture->database,$this->fixture->origin,str_repeat('x',32)),
            new DirectAccountAccess(),self::WEBHOOK,'price_LocalExample',$this->fixture->origin.'/game/',
            static fn() => throw new \LogicException('A second provider session was unexpectedly created.'),
            static fn(string $id) => $session);
        self::assertTrue($this->owned($this->buyer));
        self::assertSame(['status'=>'owned'],$this->start());
        self::assertFalse($this->owned($this->other));
        // A production app reading this synthetic database can never accept its sandbox grant.
        $result=$this->fixture->request('GET',self::STATUS,$this->fixture->fields($this->buyer));
        self::assertFalse(json_decode($result['body'],true,flags:JSON_THROW_ON_ERROR)['owned']);
    }

    public function testRefundDeliveredBeforePaidAndForeignOrdersIgnored(): void
    {
        $this->start();
        $session=$this->paid();
        $foreign=$session;
        $foreign['metadata']['app']='other';
        self::assertSame(204,$this->event('checkout.session.completed',$foreign));
        self::assertFalse($this->owned($this->buyer));
        self::assertSame(204,$this->event('charge.refunded',['object'=>'charge','metadata'=>$session['metadata'],
            'payment_intent'=>'pi_Example','currency'=>'usd','refunded'=>true,'amount'=>499,'amount_refunded'=>499,'livemode'=>false]));
        self::assertSame(204,$this->event('checkout.session.completed',$session));
        self::assertFalse($this->owned($this->buyer));
    }

    public function testReturnReadOverlapsWebhookAndReplayedSuccessAfterRefund(): void
    {
        $this->start();
        $session = $this->paid() + ['status'=>'complete'];
        $refund = ['object'=>'charge','refunded'=>true,'amount_refunded'=>499,'amount'=>499,
            'currency'=>'usd','payment_intent'=>'pi_Example','metadata'=>$session['metadata'],'livemode'=>false];
        $deliveries = [];
        $this->useProvider(retrieve:function() use ($session,$refund,&$deliveries) {
            $deliveries[] = $this->event('checkout.session.completed',$session);
            $deliveries[] = $this->event('charge.refunded',$refund);
            $deliveries[] = $this->event('checkout.session.completed',$session);
            return $session;
        });
        self::assertFalse($this->owned($this->buyer));
        self::assertSame([204,204,204],$deliveries);
        self::assertSame(2,$this->fixture->database->connection()->query('SELECT count(*) FROM web_payment_events')->fetchColumn());
    }

    public function testProviderLookupOfRefundedOrDisputedChargeCannotGrantFromPaidSessionAlone(): void
    {
        $this->start();
        $session = $this->paid() + ['status'=>'complete'];
        $charge = ['object'=>'charge','id'=>'ch_Funding','metadata'=>$session['metadata'],'payment_intent'=>'pi_Example',
            'currency'=>'usd','amount'=>499,'amount_refunded'=>0,'refunded'=>false,'livemode'=>false];
        $dispute = ['object'=>'dispute','id'=>'dp_Funding','charge'=>$charge['id'],'livemode'=>false,'status'=>'needs_response'];
        $this->useProvider(retrieve:static fn() => $session+['funding_charge'=>$charge,'funding_disputes'=>[$dispute]]);
        self::assertFalse($this->owned($this->buyer));
        self::assertSame('open',$this->fixture->database->connection()->query('SELECT state FROM web_disputes')->fetchColumn());
    }

    public function testMissedFullRefundIsReconciledOnReturn(): void
    {
        $this->start();
        $session = $this->paid() + ['status'=>'complete'];
        $charge = ['object'=>'charge','id'=>'ch_Funding','metadata'=>$session['metadata'],'payment_intent'=>'pi_Example',
            'currency'=>'usd','amount'=>499,'amount_refunded'=>499,'refunded'=>true,'livemode'=>false];
        $this->useProvider(retrieve:static fn() => $session+['funding_charge'=>$charge]);
        self::assertFalse($this->owned($this->buyer));
        self::assertSame('refunded',$this->fixture->database->connection()->query('SELECT status FROM web_orders')->fetchColumn());
    }

    public function testConcurrentCreationsShareAnOrderAndProviderIdempotencyKey(): void
    {
        $keys = [];
        $nested = null;
        $this->useProvider(create:function(array $params,string $key) use (&$keys,&$nested) {
            $keys[] = $key;
            if (count($keys) === 1) $nested = $this->start();
            return ['id'=>self::SESSION,'url'=>'https://checkout.stripe.com/c/pay/'.self::SESSION,
                'object'=>'checkout.session', 'client_reference_id'=>$params['client_reference_id'],'metadata'=>$params['metadata'],
                'livemode'=>false,'mode'=>'payment','currency'=>'usd','amount_subtotal'=>499];
        });
        $outer = $this->start();
        self::assertSame($outer,$nested);
        self::assertCount(2,$keys);
        self::assertCount(1,array_unique($keys));
        self::assertSame(1,$this->fixture->database->connection()->query('SELECT count(*) FROM web_orders')->fetchColumn());
    }

    public function testLostProviderResponsePastIdempotencyWindowReconcilesBeforeNewCheckout(): void
    {
        $this->start();
        $session = $this->paid() + ['status'=>'complete'];
        $pdo = $this->fixture->database->connection();
        $pdo->exec('UPDATE web_orders SET session_id=NULL,created_at=created_at-90000');
        $createCount = count($this->calls);
        $this->useProvider(find:static fn() => throw new \RuntimeException('Simulated provider outage'));
        self::assertSame(503,$this->call('POST',self::CHECKOUT,$this->fixture->fields($this->buyer))['status']);
        self::assertSame('pending',$pdo->query('SELECT status FROM web_orders')->fetchColumn());
        $this->useProvider(find:static fn() => $session);
        self::assertSame(['status'=>'owned'],$this->start());
        self::assertTrue($this->owned($this->buyer));
        self::assertCount($createCount,$this->calls);
        self::assertSame(1,$pdo->query('SELECT count(*) FROM web_orders')->fetchColumn());
    }

    public function testExhaustiveProviderAbsenceRetiresAnUnboundOrphan(): void
    {
        $this->start();
        $this->fixture->database->connection()->exec('UPDATE web_orders SET session_id=NULL,created_at=created_at-90000');
        $this->useProvider(find:static fn() => null);
        self::assertSame('checkout',$this->start()['status']);
        self::assertNotSame($this->calls[0][1],$this->calls[1][1]);
        self::assertSame(['expired','pending'],$this->fixture->database->connection()
            ->query('SELECT status FROM web_orders ORDER BY created_at')->fetchAll(PDO::FETCH_COLUMN));
    }

    public function testUnsettledSessionAndLateSuccessAfterFailureCannotFundReplacementOrder(): void
    {
        $this->start();
        $session = $this->paid() + ['status'=>'complete'];
        $unpaid = array_replace($session,['payment_status'=>'unpaid']);
        $this->useProvider(retrieve:static fn() => $unpaid);
        self::assertFalse($this->owned($this->buyer));
        self::assertSame(503,$this->call('POST',self::CHECKOUT,$this->fixture->fields($this->buyer))['status']);
        self::assertSame(204,$this->event('checkout.session.async_payment_failed',$unpaid));
        $replacement = $this->fixture->database->immediate(fn(PDO $db) => StripeOrders::reserve($db,$this->buyer['id'],'price_LocalExample'));
        $paid = $session;
        $paid['metadata']['order'] = $paid['client_reference_id'] = $replacement['id'];
        $paid['id'] = 'cs_test_Replacement';
        $paid['payment_intent'] = 'pi_Replacement';
        self::assertSame(204,$this->event('checkout.session.completed',$paid));
        self::assertSame(204,$this->event('checkout.session.completed',$session));
        self::assertTrue($this->owned($this->buyer));
        $query = $this->fixture->database->connection()->prepare('SELECT status FROM web_orders WHERE id=?');
        $query->execute([$session['client_reference_id']]);
        self::assertSame('expired',$query->fetchColumn());
        $query->execute([$replacement['id']]);
        self::assertSame('paid',$query->fetchColumn());
    }

    public function testDisputesArrivingBeforeSettlementAndIndependentSuccessfulPurchases(): void
    {
        $this->start();
        $session = $this->paid();
        $charge = ['object'=>'charge','id'=>'ch_Local','payment_intent'=>'pi_Example','livemode'=>false,
            'currency'=>'usd','metadata'=>$session['metadata']];
        $dispute = ['object'=>'dispute','id'=>'dp_Local','charge'=>$charge['id'],'payment_intent'=>'pi_Example',
            'livemode'=>false,'metadata'=>[],'status'=>'needs_response'];
        $this->useProvider(charge:static fn() => $charge);
        self::assertSame(204,$this->event('charge.dispute.created',$dispute,created:101));
        self::assertSame(204,$this->event('checkout.session.completed',$session));
        self::assertFalse($this->owned($this->buyer));
        $pdo=$this->fixture->database->connection();
        $second = $this->fixture->database->immediate(fn(PDO $db) => StripeOrders::reserve($db,$this->buyer['id'],'price_LocalExample'));
        $secondSession = $session;
        $secondSession['client_reference_id'] = $secondSession['metadata']['order'] = $second['id'];
        $secondSession['payment_intent'] = 'pi_Second';
        $secondSession['id'] = 'cs_test_Second';
        self::assertSame(204,$this->event('checkout.session.completed',$secondSession));
        self::assertTrue($this->owned($this->buyer));
        self::assertFalse($this->owned($this->other));
        $won = array_replace($dispute,['status'=>'won']);
        self::assertSame(204,$this->event('charge.dispute.closed',$won,created:105));
        self::assertSame(204,$this->event('charge.dispute.updated',array_replace($dispute,['status'=>'under_review']),created:102));
        self::assertSame('won',$pdo->query('SELECT state FROM web_disputes')->fetchColumn());
        self::assertSame(2,$pdo->query("SELECT count(*) FROM web_orders WHERE status='paid'")->fetchColumn());
        self::assertSame(204,$this->event('charge.refunded',['object'=>'charge','metadata'=>$secondSession['metadata'],'currency'=>'usd',
            'payment_intent'=>'pi_Second','refunded'=>true,'amount'=>499,'amount_refunded'=>499,'livemode'=>false]));
        self::assertTrue($this->owned($this->buyer));
        $lost = array_replace($dispute,['id'=>'dp_Another','status'=>'lost']);
        self::assertSame(204,$this->event('charge.dispute.closed',$lost,created:120));
        self::assertFalse($this->owned($this->buyer));
    }

    public function testAccountDeletionDuringReturnCannotResurrectOrTransferPurchase(): void
    {
        $this->start();
        $session = $this->paid() + ['status'=>'complete'];
        $player=$this->buyer;
        $pdo=$this->fixture->database->connection();
        $pdo->prepare('INSERT INTO delete_reauth_proofs(session_hash,account_id,confirmed_at,expires_at) VALUES(?,?,?,?)')
            ->execute([$player['context']->idHash,$player['id'],time(),time()+300]);
        $deleted = null;
        $this->useProvider(retrieve:function() use ($player,$session,&$deleted) {
            $deleted=$this->fixture->request('DELETE','/account',$this->fixture->fields($player)+
                ['X-Confirm-Account-Deletion'=>'delete-my-account','X-Deletion-Receipt'=>\NetworkQuest\Security::token()])['status'];
            return $session;
        });
        self::assertSame(401,$this->call('GET',self::STATUS,$this->fixture->fields($player))['status']);
        self::assertSame(204,$deleted);
        self::assertSame(204,$this->event('checkout.session.completed',$session));
        self::assertFalse($this->owned($this->fixture->account('3')));
        foreach (['web_orders','web_payment_events','web_disputes'] as $table) {
            self::assertSame(0,$pdo->query('SELECT count(*) FROM '.$table)->fetchColumn());
        }
    }
}
