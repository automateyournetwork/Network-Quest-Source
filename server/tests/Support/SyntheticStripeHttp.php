<?php

declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest\Tests\Support;

use Stripe\HttpClient\ClientInterface;

/** Private, offline SDK transport for an isolated commercial fixture. No sockets or credentials. */
final class SyntheticStripeHttp implements ClientInterface
{
    /** Price fixtures independent of the service catalog. Preserve historical Level 1 session IDs. */
    private const OFFERS = [
        'price_LocalExample'=>['NQ-EP01',499,'nq_ep01_usd',''],
        'price_LocalCity'=>['NQ-EP02',699,'nq_ep02_usd','City'],
        'price_LocalCityUpgrade'=>['NQ-EP02-UPGRADE',579,'nq_ep02_upgrade_usd','CityUpgrade'],
        'price_LocalUnderworldUpgrade'=>['NQ-EP01-UPGRADE',379,'nq_ep01_upgrade_usd','UnderworldUpgrade'],
        'price_LocalBundle'=>['NQ-BUNDLE-EP01-EP02',1078,'nq_bundle_ep01_ep02_usd','Bundle'],
        'price_LocalWilderness'=>['NQ-EP03',999,'nq_ep03_usd','Wilderness'],
    ];
    public array $requests = [];
    public array $checkoutRequests = [];
    public array $priceChanges = [];
    public array $charges = [];
    public ?\Closure $afterCreate = null;
    public bool $live = false;

    public function setTimeout($seconds): void {}
    public function setConnectTimeout($seconds): void {}

    public function request($method,$absUrl,$headers,$params,$hasFile,$apiMode='v1',$maxNetworkRetries=null): array
    {
        $path = parse_url($absUrl,PHP_URL_PATH);
        $this->requests[] = [$method,$path];
        $prefix = $this->live ? 'cs_live_' : 'cs_test_';
        if ($method === 'get' && str_starts_with($path,'/v1/prices/') && $params === ['expand'=>['product','currency_options']]) {
            $price = substr($path,strlen('/v1/prices/'));
            [$sku,$amount,$lookup,$tag] = self::OFFERS[$price] ?? throw new \LogicException('Unexpected synthetic Price');
            $result = array_replace_recursive(['object'=>'price','id'=>$price,'livemode'=>$this->live,
                'currency_options'=>null,'tax_behavior'=>'exclusive','active'=>true,'type'=>'one_time','billing_scheme'=>'per_unit','currency'=>'usd','unit_amount'=>$amount,
                'unit_amount_decimal'=>(string)$amount,'lookup_key'=>$lookup,'metadata'=>['sku'=>$sku,'storefront'=>'web'],
                'product'=>['object'=>'product','id'=>'prod_LocalExample'.$tag,'tax_code'=>'txcd_12345678','images'=>['https://assets.invalid/episode.webp'],'active'=>true,'livemode'=>$this->live,
                    'metadata'=>['app'=>'network-quest','sku'=>$sku]]],$this->priceChanges);
        } elseif ($method === 'post' && $path === '/v1/checkout/sessions') {
            $price = $params['line_items'][0]['price'] ?? '';
            [$sku,$amount,,$tag] = self::OFFERS[$price] ?? throw new \LogicException('Unexpected synthetic checkout');
            if ($params['line_items'] !== [['price'=>$price,'quantity'=>1]] || $params['metadata']['sku'] !== $sku) {
                throw new \LogicException('Synthetic SKU mismatch');
            }
            $this->checkoutRequests[] = $params;
            $order = $params['client_reference_id'];
            if ($this->afterCreate !== null) ($this->afterCreate)();
        } elseif ($method === 'get' && str_starts_with($path,'/v1/charges/')) {
            $result = $this->charges[basename($path)] ?? throw new \LogicException('Unexpected synthetic charge');
        } elseif ($method === 'get' && str_starts_with($path,'/v1/checkout/sessions/'.$prefix)) {
            $session = substr($path,strlen('/v1/checkout/sessions/'.$prefix));
            $tag = substr($session,0,-32);
            $order = substr($session,-32);
            [$sku,$amount] = array_column(self::OFFERS,null,3)[$tag] ?? throw new \LogicException('Unknown synthetic session');
        } else throw new \LogicException('Unexpected synthetic Stripe request');
        if (isset($order)) {
            if (!preg_match('/^[0-9a-f]{32}$/D',$order)) throw new \LogicException('Unexpected order');
            $prefix .= $tag;
            $result = ['object'=>'checkout.session','id'=>$prefix.$order,'mode'=>'payment','livemode'=>$this->live,
                'status'=>'open','payment_status'=>'unpaid','currency'=>'usd','amount_subtotal'=>$amount,
                'automatic_tax'=>['enabled'=>true,'status'=>'requires_location_inputs'],'billing_address_collection'=>'required',
                'client_reference_id'=>$order,'metadata'=>['app'=>'network-quest','sku'=>$sku,'order'=>$order],
                'url'=>'https://checkout.stripe.com/g/pay/'.$prefix.$order];
        }
        return [json_encode($result,JSON_THROW_ON_ERROR),200,[]];
    }
}
