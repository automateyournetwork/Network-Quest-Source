<?php

declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest\Routes;

use Closure;
use NetworkQuest\AccountAccess;
use NetworkQuest\Catalog;
use NetworkQuest\Configuration;
use NetworkQuest\Database;
use NetworkQuest\RequestRejected;
use NetworkQuest\Security;
use NetworkQuest\SessionContext;
use NetworkQuest\Sessions;
use NetworkQuest\StripeOrders;
use PDO;
use Stripe\StripeClient;
use Stripe\Webhook;
use Throwable;

final class Commerce
{
    public function __construct(private readonly Database $db, private readonly Sessions $sessions,
        private readonly Security $security, private readonly AccountAccess $accounts,
        #[\SensitiveParameter] private readonly ?string $webhookSecret, private readonly ?string $price,
        private readonly string $returnUrl, private readonly ?Closure $createSession, private readonly ?Closure $retrieveSession = null,
        private readonly ?string $logoFile = null, private readonly ?string $background = null,
        private readonly ?Closure $findSession = null, private readonly ?Closure $retrieveCharge = null,
        private readonly string $mode = 'test', private readonly ?Closure $checkPrice = null,
        private readonly bool $commercial = false, private readonly ?string $taxCode = null,
        /** @var array<string,string> Additional Stripe Price IDs by SKU (NQ-EP01 uses $price). */
        private readonly array $prices = []) {
        Catalog::assertConsistent();
    }

    /** Route segment to SKU. */
    private const ROUTES = ['episode-1'=>Catalog::EP01, 'episode-2'=>Catalog::EP02, 'episode-3'=>Catalog::EP03,
        'episode-1-upgrade'=>Catalog::EP01_UPGRADE, 'episode-2-upgrade'=>Catalog::EP02_UPGRADE, 'bundle'=>Catalog::BUNDLE];
    public const SUPPORT_CONTACT = 'ptcapo@gmail.com';

    private function priceFor(string $sku): ?string
    {
        return $sku === Catalog::EP01 ? $this->price : ($this->prices[$sku] ?? null);
    }

    public static function configured(Database $db, Sessions $sessions, Security $security, AccountAccess $accounts,
        Configuration $config, string $environment): self
    {
        $create = $retrieve = $find = $charge = $checkPrice = null;
        $live = $environment === 'production';
        $mode = $live ? 'live' : 'test';
        $commercial = $config->episodeOneLaunchGeneration === 1;
        $apiKey = $live ? $config->stripeLiveApiKey : $config->stripeSandboxApiKey;
        $webhook = $live ? $config->stripeLiveWebhookSecret : $config->stripeSandboxWebhookSecret;
        $logo = $live ? $config->stripeLiveLogoFileId : $config->stripeSandboxLogoFileId;
        if ($config->stripeMode === $mode && $apiKey !== null && (!$live || $commercial)) {
            $http = new \Stripe\HttpClient\CurlClient([CURLOPT_PROXY=>'']);
            $http->setConnectTimeout(3);
            $http->setTimeout(12);
            \Stripe\ApiRequestor::setHttpClient($http);
            $client = new StripeClient(['api_key'=>$apiKey,'max_network_retries'=>0]);
            $checkPrice = static function(string $id, ?string $taxCode, string $sku = Catalog::EP01) use ($client,$live,$commercial): void {
                $price = $client->prices->retrieve($id,['expand'=>['product','currency_options']])->toArray();
                if (!StripeOrders::priceMatches($price,$id,$live,$commercial,$taxCode,$sku)) throw new RequestRejected('unavailable');
            };
            $retrieve = static function(string $id) use ($client): array {
                $session = $client->checkout->sessions->retrieve($id, ['expand'=>['payment_intent.latest_charge']])->toArray();
                $intent = $session['payment_intent'] ?? null;
                if (is_array($intent)) $session['payment_intent'] = $intent['id'];
                if (($session['payment_status'] ?? null) === 'paid') {
                    // Checkout stays paid after a refund. A missed callback cannot make
                    // an old session alone sufficient evidence of current funding.
                    $charge = $intent['latest_charge'] ?? null;
                    if (!is_array($charge) || ($charge['object'] ?? null) !== 'charge'
                        || ($charge['payment_intent'] ?? null) !== $session['payment_intent']
                        || ($charge['status'] ?? null) !== 'succeeded' || !is_bool($charge['refunded'] ?? null)
                        || !is_bool($charge['disputed'] ?? null)) throw new RequestRejected('unavailable');
                    $session['funding_charge'] = $charge;
                    if ($charge['disputed'] === true) {
                        $disputes = $client->disputes->all(['charge'=>$charge['id'], 'limit'=>100]);
                        foreach ($disputes->autoPagingIterator() as $dispute) $session['funding_disputes'][] = $dispute->toArray();
                        if (empty($session['funding_disputes'])) throw new RequestRejected('unavailable');
                    }
                }
                return $session;
            };
            $charge = static fn(string $id): array => $client->charges->retrieve($id)->toArray();
            $find = static function(array $order) use ($client,$retrieve): ?array {
                // A request for this order always sets the same expiry inside this fixed window.
                // Allow for clock skew. Only a full traversal may certify that no session exists.
                $page = $client->checkout->sessions->all(['created'=>['gte'=>$order['created_at']-300,
                    'lte'=>$order['created_at']+86400+300], 'limit'=>100]);
                foreach ($page->autoPagingIterator() as $session) {
                    if ($session->client_reference_id === $order['id']) return $retrieve($session->id);
                }
                return null;
            };
            $create = static fn(array $params,string $key): array =>
                $client->checkout->sessions->create($params,['idempotency_key'=>$key])->toArray();
        }
        // A read-only deployment can still settle previously opened sessions and apply reversals.
        // Withhold just the new Price until the service accepts three-realm writes.
        $sellWilderness = $create !== null && ($config->wildernessRollout === 'write' || (!$live && $config->wildernessSlot))
            && (!$commercial || ($logo !== null && $config->stripeEpisodeOneTaxCode !== null));
        return new self($db,$sessions,$security,$accounts,$create === null ? null : $webhook,
            $config->stripeEpisodeOnePriceId,$config->origin.$config->gamePath,$create,$retrieve,
            $logo,$config->stripeCheckoutBackgroundColor,$find,$charge,$mode,$checkPrice,$commercial,$config->stripeEpisodeOneTaxCode,
            array_filter([Catalog::EP01_UPGRADE=>$config->stripeEpisodeOneUpgradePriceId,
                Catalog::EP02=>$config->stripeEpisodeTwoPriceId, Catalog::EP02_UPGRADE=>$config->stripeEpisodeTwoUpgradePriceId,
                Catalog::EP03=>$sellWilderness ? $config->stripeEpisodeThreePriceId : null,
                Catalog::BUNDLE=>$config->stripeBundlePriceId]));
    }

    public function handle(string $method, string $route, string $query, array $fields, mixed $body, string $peer): array
    {
        try {
            $headers = Security::headers($fields);
            if ($query !== '') throw new RequestRejected('invalid-request');
            if ($method === 'POST' && $route === '/commerce/stripe/webhook') return $this->webhook($headers,$body);
            Security::readBody($body,$headers,0);
            if ($method === 'GET' && $route === '/commerce/catalog') {
                if (isset($headers['origin'])) $this->security->exactOrigin($headers);
                return $this->catalog($headers,$peer);
            }
            if (preg_match('~^/commerce/([^/]+)(/checkout)?$~D',$route,$match) && isset(self::ROUTES[$match[1]])) {
                $sku = self::ROUTES[$match[1]];
                if ($method === 'GET' && !isset($match[2])) {
                    if (isset($headers['origin'])) $this->security->exactOrigin($headers);
                    return $this->ownership($headers,$peer,$sku);
                }
                if ($method === 'POST' && isset($match[2])) return $this->checkout($headers,$peer,$sku);
            }
            throw new RequestRejected('invalid-request');
        } catch (Throwable $error) { return Security::problem($error); }
    }

    private function accountOperation(array $headers, string $peer, bool $mutation, callable $operation, bool $limit = false): mixed
    {
        return $this->accounts->run(function() use ($headers,$peer,$mutation,$operation,$limit) {
            $context = $mutation ? $this->security->mutation($headers,$this->sessions)
                : $this->sessions->require($headers['cookie'] ?? null,true,$headers['x-csrf-token'] ?? '');
            if ($limit) $this->security->limit('checkout',$context,$peer);
            return $this->db->immediate(fn(PDO $pdo) => $this->sessions->within($pdo,$context,
                fn(SessionContext $current) => $operation($pdo,$current)));
        });
    }

    /** Reconcile this SKU's pending order with the provider when a return was missed, then report whether it is unlocked. */
    private function skuOwned(array $headers, string $peer, string $sku): bool
    {
        [$order,$owned] = $this->accountOperation($headers,$peer,false,function(PDO $pdo, SessionContext $current) use ($sku): array {
            if (!$this->commercial && $this->createSession === null) return [null,false];
            return [StripeOrders::active($pdo,$current->accountId,$this->mode,$sku),
                StripeOrders::skuOwned($pdo,$current->accountId,$this->mode,$sku)];
        });
        if (!$owned && $order !== null && $order['session_id'] !== null && $this->retrieveSession !== null) {
            $session = ($this->retrieveSession)($order['session_id']);
            if (!StripeOrders::sessionMatches($session,$order)) throw new RequestRejected('unavailable');
            $owned = $this->recheck($headers,$peer,false,$order,$session);
        }
        return $owned;
    }

    private function ownership(array $headers, string $peer, string $sku = Catalog::EP01): array
    {
        $owned = $this->skuOwned($headers,$peer,$sku);
        return self::json(['sku'=>$sku,'storefront'=>'web','currency'=>'usd','unitAmount'=>Catalog::amount($sku),'owned'=>$owned]);
    }

    /** One account-scoped read of the whole storefront: entitlements and which SKUs can be bought right now. */
    private function catalog(array $headers, string $peer): array
    {
        foreach (array_keys(Catalog::SKUS) as $sku) $this->skuOwned($headers,$peer,$sku);
        $entitlements = $this->accountOperation($headers,$peer,false,fn(PDO $pdo, SessionContext $current): array =>
            ($this->commercial || $this->createSession !== null)
                ? StripeOrders::entitlements($pdo,$current->accountId,$this->mode,includeWilderness:true) : [1=>false,2=>false,3=>false]);
        // Already-open two-world clients validate exactly five offers. This hint
        // selects response shape only. No header can supply a price or grant.
        if (($headers['x-quest-levels'] ?? null) !== '3'
            || (!$entitlements[3] && $this->priceFor(Catalog::EP03) === null)) unset($entitlements[3]);
        $ownership = ['episode1'=>$entitlements[1],'episode2'=>$entitlements[2]];
        if (isset($entitlements[3])) $ownership['episode3'] = $entitlements[3];
        return self::json(['currency'=>'usd','pricesIncludeTax'=>false,'supportContact'=>self::SUPPORT_CONTACT,
            'entitlements'=>$ownership,'offers'=>Catalog::offers($entitlements)]);
    }

    private function recheck(array $headers, string $peer, bool $mutation, array $order, array $session): bool
    {
        return $this->accountOperation($headers,$peer,$mutation,function(PDO $pdo, SessionContext $current) use ($order,$session): bool {
            if ($current->accountId !== $order['account_id']) throw new RequestRejected('unauthorized');
            $type = match ($session['status'] ?? null) {
                'expired' => 'checkout.session.expired',
                'complete' => 'checkout.session.completed',
                'open' => null,
                default => throw new RequestRejected('unavailable')
            };
            if ($type !== null) StripeOrders::apply($pdo,$type,$session,$this->mode);
            $charge = $session['funding_charge'] ?? null;
            if ($charge !== null) {
                if (($charge['metadata']['order'] ?? null) !== $order['id'] || ($charge['metadata']['sku'] ?? null) !== $order['sku']
                    || ($charge['metadata']['app'] ?? null) !== 'network-quest') throw new RequestRejected('unavailable');
                if ($charge['refunded'] === true) StripeOrders::apply($pdo,'charge.refunded',$charge,$this->mode);
                // A provider read can establish a missing reversal. Dated, signed events
                // already applied locally take precedence over this concurrent read.
                foreach ($session['funding_disputes'] ?? [] as $dispute) {
                    StripeOrders::apply($pdo,'charge.dispute.updated',$dispute,$this->mode,charge:$charge);
                }
            }
            return StripeOrders::skuOwned($pdo,$current->accountId,$this->mode,$order['sku']);
        });
    }

    /** Inside the account transaction. Only a currently eligible offer may proceed to Checkout. */
    private function eligibilityResponse(PDO $pdo, SessionContext $current, string $sku): ?array
    {
        $grants = StripeOrders::entitlements($pdo,$current->accountId,$this->mode,includeWilderness:true);
        if (Catalog::eligible($sku,$grants)) return null;
        if (array_all(Catalog::episodes($sku),static fn(int $episode): bool => $grants[$episode])) {
            return self::json(['status'=>'owned']);
        }
        // A session created during a change of ownership must retain its binding for reconciliation.
        return Security::problem(new RequestRejected('unavailable'));
    }

    private function checkout(array $headers, string $peer, string $sku = Catalog::EP01, bool $renewExpired = true): array
    {
        $price = $this->priceFor($sku);
        [$order,$response] = $this->accountOperation($headers,$peer,true,function(PDO $pdo, SessionContext $current) use ($sku,$price): array {
            if ($this->createSession === null || $price === null) throw new RequestRejected('unavailable');
            $response = $this->eligibilityResponse($pdo,$current,$sku);
            if ($response !== null) return [null,$response];
            return [StripeOrders::active($pdo,$current->accountId,$this->mode,$sku),null];
        },true);
        if ($response !== null) return $response;
        if ($order === null) {
            $taxCode = $this->commercial ? $this->taxCode : null;
            if ($this->commercial && ($this->logoFile === null || $taxCode === null)) throw new RequestRejected('unavailable');
            if ($this->checkPrice !== null) ($this->checkPrice)($price,$taxCode,$sku);
            $branding = ['display_name'=>'Network Quest','background_color'=>$this->background ?? '#FAF4E7',
                'button_color'=>'#155E63','font_family'=>'lora'];
            if ($this->logoFile !== null) $branding['logo'] = ['type'=>'file','file'=>$this->logoFile];
            // A separate payment or reversal may have completed during the price lookup.
            [$order,$response] = $this->accountOperation($headers,$peer,true,
                function(PDO $pdo, SessionContext $current) use ($sku,$price,$branding,$taxCode): array {
                    $response = $this->eligibilityResponse($pdo,$current,$sku);
                    if ($response !== null) return [null,$response];
                    return [StripeOrders::reserve($pdo,$current->accountId,$price,$branding,$this->mode,
                        $this->checkPrice !== null,$taxCode,$sku),null];
                });
            if ($response !== null) return $response;
        }
        if ($order['status'] === 'paid') return self::json(['status'=>'owned']);
        $session = null;
        if ($order['session_id'] !== null && $this->retrieveSession !== null) {
            $session = ($this->retrieveSession)($order['session_id']);
        } elseif ($order['session_id'] === null && time() >= $order['created_at'] + 86400) {
            // Stripe may have discarded its idempotency key. Never repeat this create.
            if ($this->findSession === null || !$renewExpired) throw new RequestRejected('unavailable');
            $session = ($this->findSession)($order);
            if ($session === null) {
                $this->accountOperation($headers,$peer,true,function(PDO $pdo, SessionContext $current) use ($order): void {
                    if ($current->accountId !== $order['account_id']) throw new RequestRejected('unauthorized');
                    $pdo->prepare("UPDATE web_orders SET status='expired' WHERE id=? AND session_id IS NULL AND status='pending'")
                        ->execute([$order['id']]);
                });
                return $this->checkout($headers,$peer,$sku,false);
            }
        }
        if ($session !== null) {
            if (!StripeOrders::sessionMatches($session,$order)) throw new RequestRejected('unavailable');
            if (($session['status'] ?? null) === 'open') return $this->checkoutLink($headers,$peer,$order,$session);
            if ($this->recheck($headers,$peer,true,$order,$session)) return self::json(['status'=>'owned']);
            if ($session['status'] === 'expired' && $renewExpired) return $this->checkout($headers,$peer,$sku,false);
            throw new RequestRejected('unavailable');
        }
        if (time() >= $order['created_at'] + 86400) throw new RequestRejected('unavailable');
        if ($this->checkPrice !== null && $order['catalog_verified'] !== 1) {
            // Only a legacy unbound reservation lacks proof of the catalog check. A
            // verified reservation must replay its original parameters across rotations.
            ($this->checkPrice)($order['price_id'],$order['tax_code'],$order['sku']);
            $response = $this->accountOperation($headers,$peer,true,function(PDO $pdo, SessionContext $current) use ($order): ?array {
                $response = $this->eligibilityResponse($pdo,$current,$order['sku']);
                if ($response !== null) return $response;
                $verified = $pdo->prepare("UPDATE web_orders SET catalog_verified=1 WHERE id=? AND account_id=? AND status='pending'");
                $verified->execute([$order['id'],$current->accountId]);
                if ($verified->rowCount() !== 1) throw new RequestRejected('unavailable');
                return null;
            });
            if ($response !== null) return $response;
        }
        $meta = ['app'=>'network-quest','sku'=>$order['sku'],'order'=>$order['id']];
        $params = ['mode'=>'payment','client_reference_id'=>$order['id'],
            'adaptive_pricing'=>['enabled'=>false],'line_items'=>[['price'=>$order['price_id'],'quantity'=>1]],'metadata'=>$meta,
            'payment_intent_data'=>['metadata'=>$meta],'expires_at'=>$order['created_at']+82800,
            'success_url'=>$this->returnUrl,'cancel_url'=>$this->returnUrl];
        // Retry the original request even after a brand revision or a lost provider response.
        if ($order['branding_json'] !== null) $params['branding_settings'] = json_decode($order['branding_json'],true,flags:JSON_THROW_ON_ERROR);
        if ($order['tax_code'] !== null) {
            $params['automatic_tax'] = ['enabled'=>true];
            $params['billing_address_collection'] = 'required';
        }
        // External I/O happens with both the account lock and the SQLite transaction released.
        $session = ($this->createSession)($params,Catalog::keyPrefix($order['sku']).$order['id']);
        return $this->checkoutLink($headers,$peer,$order,$session);
    }

    private function checkoutLink(array $headers, string $peer, array $order, array $session): array
    {
        $sessionId = $session['id'] ?? null;
        $url = $session['url'] ?? null;
        if (!is_string($url) || !preg_match('~^https://checkout\.stripe\.com/[^\s\\\\]+$~D',$url)
            || !StripeOrders::sessionMatches($session,$order)) throw new RequestRejected('unavailable');
        return $this->accountOperation($headers,$peer,true,function(PDO $pdo, SessionContext $current) use ($order,$sessionId,$url): array {
            $active = StripeOrders::active($pdo,$current->accountId,$this->mode,$order['sku']);
            if (($active['id'] ?? null) !== $order['id']) throw new RequestRejected('unavailable');
            StripeOrders::bindSession($pdo,$order['id'],$sessionId);
            // Re-evaluate after both new session creation and retrieval of an open session.
            return $this->eligibilityResponse($pdo,$current,$order['sku']) ?? self::json(['status'=>'checkout','url'=>$url]);
        });
    }

    private function webhook(array $headers, mixed $body): array
    {
        if ($this->webhookSecret === null) throw new RequestRejected('unavailable');
        $raw = Security::readBody($body,$headers,262144);
        try {
            $event = Webhook::constructEvent($raw,$headers['stripe-signature'] ?? '',$this->webhookSecret);
        } catch (\UnexpectedValueException | \Stripe\Exception\SignatureVerificationException) {
            throw new RequestRejected('invalid-request');
        }
        if ($event->livemode !== ($this->mode === 'live') || $event->object !== 'event' || !is_string($event->type)
            || !is_string($event->id) || !preg_match('/^evt_[A-Za-z0-9]{1,230}$/D',$event->id)) throw new RequestRejected('invalid-request');
        $object = $event->data->object?->toArray();
        if (!is_array($object)) throw new RequestRejected('invalid-request');
        $charge = null;
        $created = $event->created ?? 0;
        if (in_array($event->type,StripeOrders::DISPUTE_EVENTS,true)) {
            if (!is_int($created) || $created <= 0 || !is_string($object['charge'] ?? null)
                || !preg_match('/^ch_[A-Za-z0-9]{1,230}$/D',$object['charge'])) throw new RequestRejected('invalid-request');
            if ($this->retrieveCharge === null) throw new RequestRejected('unavailable');
            $charge = ($this->retrieveCharge)($object['charge']);
            if (($charge['id'] ?? null) !== $object['charge']) throw new RequestRejected('unavailable');
        }
        $this->accounts->run(fn() => $this->db->immediate(fn(PDO $pdo) => StripeOrders::apply($pdo,
            $event->type,$object,$this->mode,$event->id,$created,$charge)));
        $response = self::json([]);
        $response['status'] = 204;
        $response['body'] = '';
        return $response;
    }

    private static function json(array $data): array
    {
        $response = Security::problem(new RequestRejected('invalid-request'));
        $response['status'] = 200;
        $response['body'] = json_encode($data,JSON_THROW_ON_ERROR);
        return $response;
    }
}
