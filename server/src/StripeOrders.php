<?php

declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use LogicException;
use PDO;

/** All reads and transitions run inside the caller's account barrier and transaction. */
final class StripeOrders
{
    /** Support log sink (defaults to error_log). Tests replace it to capture lines. */
    public static ?\Closure $log = null;
    public const SKU = 'NQ-EP01';
    public const UNIT_AMOUNT = 499;
    public const DISPUTE_EVENTS = ['charge.dispute.created', 'charge.dispute.updated', 'charge.dispute.closed'];

    /** An expanded provider Price and Product must identify exactly this catalog entry. */
    public static function priceMatches(array $price, string $id, bool $live, bool $commercial, ?string $taxCode = null, string $sku = self::SKU): bool
    {
        $unit = Catalog::amount($sku);
        $product = $price['product'] ?? null;
        if ($taxCode !== null && (($price['tax_behavior'] ?? null) !== 'exclusive'
            || ($product['tax_code'] ?? null) !== $taxCode)) return false;
        // Manual secondary currencies can localize hosted Checkout independently of adaptive pricing.
        if (!array_key_exists('currency_options',$price)) return false;
        $options = $price['currency_options'];
        if ($options !== null && (!is_array($options) || array_diff(array_keys($options),['usd']))) return false;
        if (is_array($options) && array_key_exists('usd',$options)) {
            $usd = $options['usd'];
            if (($usd['unit_amount'] ?? null) !== $unit || ($usd['unit_amount_decimal'] ?? null) !== (string) $unit
                || ($taxCode !== null && ($usd['tax_behavior'] ?? null) !== 'exclusive')
                || isset($usd['custom_unit_amount']) || isset($usd['tiers'])) return false;
        }
        return ($price['object'] ?? null) === 'price' && ($price['id'] ?? null) === $id
            && ($price['active'] ?? null) === true && ($price['livemode'] ?? null) === $live
            && ($price['type'] ?? null) === 'one_time' && ($price['billing_scheme'] ?? null) === 'per_unit'
            && ($price['currency'] ?? null) === 'usd' && ($price['unit_amount'] ?? null) === $unit
            && ($price['unit_amount_decimal'] ?? null) === (string) $unit
            && ($price['lookup_key'] ?? null) === Catalog::lookupKey($sku)
            && !isset($price['transform_quantity']) && !isset($price['custom_unit_amount']) && !isset($price['recurring'])
            && ($price['metadata']['sku'] ?? null) === $sku && ($price['metadata']['storefront'] ?? null) === 'web'
            && ($product['object'] ?? null) === 'product' && is_string($product['id'] ?? null)
            && $product['id'] !== '' && (!$commercial || (is_string($product['images'][0] ?? null) && $product['images'][0] !== ''))
            && ($product['active'] ?? null) === true && ($product['livemode'] ?? null) === $live
            && ($product['metadata']['app'] ?? null) === 'network-quest' && ($product['metadata']['sku'] ?? null) === $sku;
    }

    public static function active(PDO $pdo, string $accountId, string $mode = 'test', string $sku = self::SKU): ?array
    {
        $query = $pdo->prepare("SELECT o.* FROM web_orders o WHERE account_id=? AND sku=? AND provider_mode=?
            AND launch_generation=(SELECT user_version FROM pragma_user_version)
            AND (status='pending' OR (status='paid' AND NOT EXISTS (
                SELECT 1 FROM web_disputes d WHERE d.order_id=o.id AND d.state IN ('open','lost')
            ))) ORDER BY (status='paid') DESC, o.id LIMIT 1");
        $query->execute([$accountId, $sku, $mode]);
        return $query->fetch() ?: null;
    }

    /** Level 1 entitlement. Any paid, undisputed order whose SKU grants Level 1 counts (EP01, its owner price or the bundle). */
    public static function owned(PDO $pdo, string $accountId, string $mode = 'test'): bool
    {
        return self::ownsEpisode($pdo, $accountId, $mode, 1);
    }

    /**
     * Entitlements are derived from live orders, never stored: a refund, lost dispute or other
     * reversal of an order withdraws exactly the episodes that order granted, and an episode
     * also funded by another independent paid order stays unlocked.
     */
    public static function ownsEpisode(PDO $pdo, string $accountId, string $mode, int $episode): bool
    {
        $skus = Catalog::grantingEpisode($episode);
        $marks = implode(',', array_fill(0, count($skus), '?'));
        $query = $pdo->prepare("SELECT 1 FROM web_orders o WHERE account_id=? AND provider_mode=? AND sku IN ($marks)
            AND launch_generation=(SELECT user_version FROM pragma_user_version) AND status='paid'
            AND NOT EXISTS (SELECT 1 FROM web_disputes d WHERE d.order_id=o.id AND d.state IN ('open','lost')) LIMIT 1");
        $query->execute([$accountId, $mode, ...$skus]);
        return $query->fetchColumn() !== false;
    }

    /**
     * The two-level recovery readers rely on the original pair of grants.
     * @return array{1:bool,2:bool,3?:bool}
     */
    public static function entitlements(PDO $pdo, string $accountId, string $mode = 'test', bool $includeWilderness = false): array
    {
        $grants = [1=>self::ownsEpisode($pdo,$accountId,$mode,1), 2=>self::ownsEpisode($pdo,$accountId,$mode,2)];
        if ($includeWilderness) $grants[3] = self::ownsEpisode($pdo,$accountId,$mode,3);
        return $grants;
    }

    /** A SKU is owned when every episode it grants is currently unlocked. */
    public static function skuOwned(PDO $pdo, string $accountId, string $mode, string $sku): bool
    {
        foreach (Catalog::episodes($sku) as $episode) if (!self::ownsEpisode($pdo,$accountId,$mode,$episode)) return false;
        return true;
    }

    public static function reserve(PDO $pdo, string $accountId, string $priceId, ?array $branding = null,
        string $mode = 'test', bool $catalogVerified = false, ?string $taxCode = null, string $sku = self::SKU): array
    {
        $order = self::active($pdo, $accountId, $mode, $sku);
        if ($order !== null) return $order;
        $insert = $pdo->prepare("INSERT INTO web_orders(id,account_id,sku,price_id,created_at,provider_mode,status,branding_json,launch_generation,catalog_verified,tax_code)
            VALUES(?,?,?,?,?,?,'pending',?,(SELECT user_version FROM pragma_user_version),?,?)");
        $insert->execute([bin2hex(random_bytes(16)), $accountId, $sku, $priceId, time(), $mode,
            $branding === null ? null : json_encode($branding,JSON_THROW_ON_ERROR),(int)$catalogVerified,$taxCode]);
        return self::active($pdo, $accountId, $mode, $sku);
    }

    /** Admin-visible list: paid orders that duplicated an existing grant and should be refunded in full. */
    public static function needsRefund(PDO $pdo): array
    {
        return $pdo->query("SELECT id,account_id,sku,provider_mode,status FROM web_orders WHERE needs_refund=1 ORDER BY created_at,id")->fetchAll();
    }

    public static function bindSession(PDO $pdo, string $id, string $sessionId): void
    {
        $query = $pdo->prepare('UPDATE web_orders SET session_id=? WHERE id=? AND (session_id IS NULL OR session_id=?)');
        $query->execute([$sessionId, $id, $sessionId]);
        if ($query->rowCount() !== 1) throw new RequestRejected('invalid-request');
    }

    public static function sessionMatches(array $session, array $order): bool
    {
        $live = $order['provider_mode'] === 'live';
        $unit = Catalog::amount($order['sku']);
        if ($order['tax_code'] !== null) {
            if (($session['automatic_tax']['enabled'] ?? null) !== true
                || ($session['billing_address_collection'] ?? null) !== 'required') return false;
            if (($session['payment_status'] ?? null) === 'paid') {
                $tax = $session['total_details']['amount_tax'] ?? null;
                $total = $session['amount_total'] ?? null;
                if (($session['status'] ?? null) !== 'complete' || ($session['automatic_tax']['status'] ?? null) !== 'complete'
                    || ($session['total_details']['amount_discount'] ?? null) !== 0
                    || ($session['total_details']['amount_shipping'] ?? 0) !== 0
                    || !is_int($tax) || $tax < 0 || !is_int($total) || $total - $unit !== $tax
                    || ($order['amount_total'] !== null && $order['amount_total'] !== $total)) return false;
            }
        }
        return ($session['object'] ?? null) === 'checkout.session'
            && ($session['mode'] ?? null) === 'payment' && ($session['livemode'] ?? null) === $live
            && is_string($session['id'] ?? null)
            && preg_match($live ? '/^cs_live_[A-Za-z0-9]{1,230}$/D' : '/^cs_test_[A-Za-z0-9]{1,230}$/D', $session['id'])
            && ($order['session_id'] === null || $session['id'] === $order['session_id'])
            && ($session['client_reference_id'] ?? null) === $order['id']
            && ($session['metadata']['order'] ?? null) === $order['id']
            && ($session['metadata']['app'] ?? null) === 'network-quest'
            && ($session['metadata']['sku'] ?? null) === $order['sku']
            && ($session['currency'] ?? null) === 'usd' && ($session['amount_subtotal'] ?? null) === $unit;
    }

    /** The signed event ID is recorded atomically with its order transition. A provider read has no event ID. */
    public static function apply(PDO $pdo, string $type, array $object, string $mode = 'test', ?string $eventId = null,
        int $eventTime = 0, ?array $charge = null): void
    {
        $dispute = in_array($type, self::DISPUTE_EVENTS, true);
        if (!$dispute && !in_array($type, ['checkout.session.completed', 'checkout.session.async_payment_succeeded',
            'checkout.session.expired', 'checkout.session.async_payment_failed', 'charge.refunded'], true)) return;
        $meta = ($dispute ? $charge : $object)['metadata'] ?? [];
        if (($meta['app'] ?? null) !== 'network-quest' || !Catalog::known($meta['sku'] ?? null)) return;
        $id = $meta['order'] ?? null;
        if (!is_string($id) || !preg_match('/^[a-f0-9]{32}$/D', $id) || ($object['livemode'] ?? null) !== ($mode === 'live')) {
            throw new RequestRejected('invalid-request');
        }
        $query = $pdo->prepare('SELECT * FROM web_orders WHERE id=? AND provider_mode=?');
        $query->execute([$id, $mode]);
        $order = $query->fetch();
        if ($order === false) return; // A deleted buyer and a later account never share this order.
        // A signed event may only act on the SKU its own order was reserved for.
        if ($order['sku'] !== $meta['sku']) throw new RequestRejected('invalid-request');
        if ($eventId !== null) {
            $receipt = $pdo->prepare('INSERT INTO web_payment_events(event_id,order_id) VALUES(?,?) ON CONFLICT(event_id) DO NOTHING');
            $receipt->execute([$eventId, $id]);
            if ($receipt->rowCount() === 0) return;
        }
        if ($dispute) {
            self::dispute($pdo, $order, $object, $charge, $eventTime);
        } elseif ($type === 'charge.refunded') {
            if (($object['object'] ?? null) !== 'charge') throw new RequestRejected('invalid-request');
            if ($order['tax_code'] !== null) self::bindCharge($pdo,$order,$object);
            if (($object['refunded'] ?? null) !== true) {
                // Full refunds only: a partial refund never changes entitlements, but support must see it.
                $line = 'nq-commerce partial-refund order='.$id.' sku='.$order['sku'].' refunded='.(int)($object['amount_refunded'] ?? 0)
                    .' of='.(int)($object['amount'] ?? 0);
                if (self::$log !== null) (self::$log)($line); else error_log($line);
                return;
            }
            $amount = $object['amount'] ?? null;
            if (!is_int($amount) || $amount < Catalog::amount($order['sku']) || ($object['amount_refunded'] ?? null) !== $amount
                || ($object['currency'] ?? null) !== 'usd') throw new RequestRejected('invalid-request');
            self::bindPayment($pdo, $order, $object['payment_intent'] ?? null);
            $pdo->prepare("UPDATE web_orders SET status='refunded' WHERE id=?")->execute([$id]);
        } else {
            if (!self::sessionMatches($object, $order)) throw new RequestRejected('invalid-request');
            self::bindSession($pdo, $id, $object['id']);
            if ($order['tax_code'] !== null && ($object['payment_status'] ?? null) === 'paid') {
                self::bindPayment($pdo,$order,$object['payment_intent'] ?? null);
                $pdo->prepare('UPDATE web_orders SET amount_total=? WHERE id=?')->execute([$object['amount_total'],$id]);
                if (isset($object['funding_charge'])) self::bindCharge($pdo,$order,$object['funding_charge']);
            }
            // Expired, failed or refunded sources cannot be revived by an older paid snapshot.
            if ($order['status'] !== 'pending') return;
            if ($type === 'checkout.session.expired' || $type === 'checkout.session.async_payment_failed') {
                $pdo->prepare("UPDATE web_orders SET status='expired' WHERE id=?")->execute([$id]);
            } elseif (($object['payment_status'] ?? null) === 'paid') {
                if ($order['tax_code'] === null) self::bindPayment($pdo, $order, $object['payment_intent'] ?? null);
                // Eligibility can change while a Checkout is open. The payment still settles and the grant is
                // idempotent (derived), but a grant that duplicates an entitlement already held is flagged for a
                // support refund instead of silently taking money twice.
                $duplicates = array_values(array_filter(Catalog::episodes($order['sku']),
                    static fn(int $episode): bool => self::ownsEpisode($pdo, $order['account_id'], $order['provider_mode'], $episode)));
                if ($duplicates !== []) {
                    $pdo->prepare('UPDATE web_orders SET needs_refund=1 WHERE id=?')->execute([$id]);
                    $line = 'nq-commerce needs-refund order='.$id.' sku='.$order['sku'].' duplicates=episode:'.implode(',episode:',$duplicates);
                    if (self::$log !== null) (self::$log)($line); else error_log($line);
                }
                $pdo->prepare("UPDATE web_orders SET status='paid' WHERE id=?")->execute([$id]);
            }
        }
    }

    private static function bindPayment(PDO $pdo, array $order, mixed $intent): void
    {
        if (!is_string($intent) || !preg_match('/^pi_[A-Za-z0-9]{1,230}$/D', $intent)
            || ($order['payment_intent'] !== null && $order['payment_intent'] !== $intent)) {
            throw new RequestRejected('invalid-request');
        }
        $update = $pdo->prepare('UPDATE web_orders SET payment_intent=? WHERE id=? AND (payment_intent IS NULL OR payment_intent=?)');
        $update->execute([$intent, $order['id'], $intent]);
        if ($update->rowCount() !== 1) throw new RequestRejected('invalid-request');
    }

    /** Either order of signed Charge and Session delivery must identify the same gross payment. */
    private static function bindCharge(PDO $pdo, array $order, array $charge): void
    {
        $id = $charge['id'] ?? null;
        $amount = $charge['amount'] ?? null;
        $refunded = $charge['amount_refunded'] ?? null;
        if (!is_string($id) || !preg_match('/^(?:ch|py)_[A-Za-z0-9]{1,230}$/D',$id)
            || ($charge['object'] ?? null) !== 'charge' || ($charge['status'] ?? null) !== 'succeeded'
            || ($charge['livemode'] ?? null) !== ($order['provider_mode'] === 'live') || ($charge['currency'] ?? null) !== 'usd'
            || !is_int($amount) || $amount < Catalog::amount($order['sku']) || !is_int($refunded) || $refunded < 0 || $refunded > $amount
            || ($charge['refunded'] ?? null) !== ($refunded === $amount)) throw new RequestRejected('invalid-request');
        self::bindPayment($pdo,$order,$charge['payment_intent'] ?? null);
        $update = $pdo->prepare('UPDATE web_orders SET charge_id=?, amount_total=? WHERE id=?
            AND (charge_id IS NULL OR charge_id=?) AND (amount_total IS NULL OR amount_total=?)');
        $update->execute([$id,$amount,$order['id'],$id,$amount]);
        if ($update->rowCount() !== 1) throw new RequestRejected('invalid-request');
    }

    private static function dispute(PDO $pdo, array $order, array $object, array $charge, int $eventTime): void
    {
        $id = $object['id'] ?? null;
        $intent = $charge['payment_intent'] ?? null;
        if (!is_string($id) || !preg_match('/^(?:dp|du)_[A-Za-z0-9]{1,230}$/D', $id)
            || ($object['object'] ?? null) !== 'dispute' || ($charge['object'] ?? null) !== 'charge'
            || ($object['charge'] ?? null) !== ($charge['id'] ?? null)
            || ($object['payment_intent'] ?? $intent) !== $intent || ($charge['currency'] ?? null) !== 'usd'
            || ($charge['livemode'] ?? null) !== ($order['provider_mode'] === 'live')) throw new RequestRejected('invalid-request');
        if ($order['tax_code'] !== null) self::bindCharge($pdo,$order,$charge);
        else self::bindPayment($pdo, $order, $intent);
        $state = match ($object['status'] ?? null) {
            'needs_response', 'under_review', 'appeal_needs_response', 'appeal_under_review' => 'open',
            'lost' => 'lost',
            'won', 'prevented' => 'won',
            'warning_needs_response', 'warning_under_review', 'warning_closed' => null,
            default => throw new RequestRejected('invalid-request')
        };
        if ($state === null) return; // An inquiry without a formal dispute has not reversed funding.
        $update = $pdo->prepare("INSERT INTO web_disputes(id,order_id,state,event_time) VALUES(?,?,?,?)
            ON CONFLICT(id) DO UPDATE SET state=excluded.state,event_time=excluded.event_time
            WHERE web_disputes.order_id=excluded.order_id AND
            (web_disputes.event_time<excluded.event_time OR
            (web_disputes.event_time=excluded.event_time AND web_disputes.state='open' AND excluded.state<>'open'))");
        $update->execute([$id, $order['id'], $state, $eventTime]);
    }
}


/**
 * The web storefront catalog. Server-side only: clients never choose an amount, price or grant.
 * All amounts are integer USD cents, before tax. Each SKU grants a fixed set of episodes.
 */
final class Catalog
{
    public const EP01 = 'NQ-EP01';
    public const EP02 = 'NQ-EP02';
    public const EP03 = 'NQ-EP03';
    public const BUNDLE = 'NQ-BUNDLE-EP01-EP02';
    /** Each owner price is the bundle minus the other level’s list price. */
    public const EP01_UPGRADE = 'NQ-EP01-UPGRADE';
    public const EP02_UPGRADE = 'NQ-EP02-UPGRADE';
    public const UPGRADE_AMOUNT = 579;
    public const BUNDLE_PERCENT_OFF = 10;
    /** 90% of 499 + 699 = 1078.2 cents, rounded to the nearest cent. */
    public const BUNDLE_AMOUNT = 1078;
    public const SKUS = [
        self::EP01 => ['amount'=>499, 'lookup'=>'nq_ep01_usd', 'episodes'=>[1], 'prefix'=>'nq-ep01-', 'name'=>'Level 1 · The Underworld'],
        self::EP02 => ['amount'=>699, 'lookup'=>'nq_ep02_usd', 'episodes'=>[2], 'prefix'=>'nq-ep02-', 'name'=>'Level 2 · Iron City'],
        self::EP02_UPGRADE => ['amount'=>579, 'lookup'=>'nq_ep02_upgrade_usd', 'episodes'=>[2], 'prefix'=>'nq-ep02u-', 'name'=>'Level 2 · Iron City (Level 1 owner price)'],
        self::EP01_UPGRADE => ['amount'=>379, 'lookup'=>'nq_ep01_upgrade_usd', 'episodes'=>[1], 'prefix'=>'nq-ep01u-', 'name'=>'Level 1 · The Underworld (Level 2 owner price)'],
        self::BUNDLE => ['amount'=>1078, 'lookup'=>'nq_bundle_ep01_ep02_usd', 'episodes'=>[1,2], 'prefix'=>'nq-bundle-', 'name'=>'Both levels'],
        self::EP03 => ['amount'=>999, 'lookup'=>'nq_ep03_usd', 'episodes'=>[3], 'prefix'=>'nq-ep03-', 'name'=>'Level 3 · The Endless Wilderness'],
    ];
    /** Episode number to its single-episode SKU. */
    public const EPISODE_SKU = [1=>self::EP01, 2=>self::EP02, 3=>self::EP03];

    public static function known(mixed $sku): bool { return is_string($sku) && isset(self::SKUS[$sku]); }
    public static function amount(string $sku): int { return self::SKUS[$sku]['amount'] ?? throw new LogicException('Unknown SKU.'); }
    public static function episodes(string $sku): array { return self::SKUS[$sku]['episodes'] ?? throw new LogicException('Unknown SKU.'); }
    public static function lookupKey(string $sku): string { return self::SKUS[$sku]['lookup'] ?? throw new LogicException('Unknown SKU.'); }
    public static function keyPrefix(string $sku): string { return self::SKUS[$sku]['prefix'] ?? throw new LogicException('Unknown SKU.'); }
    public static function name(string $sku): string { return self::SKUS[$sku]['name'] ?? throw new LogicException('Unknown SKU.'); }

    /** The SKUs whose grant includes the episode (a bundle grants every episode it lists). */
    public static function grantingEpisode(int $episode): array
    {
        return array_keys(array_filter(self::SKUS, static fn(array $row): bool => in_array($episode, $row['episodes'], true)));
    }

    /**
     * The bundle requires both of its levels to be missing. Level 3 stays independent.
     * Apply the discount in integer cents, rounded half up.
     */
    public static function bundleAmount(array $lackedEpisodes): ?int
    {
        $sum = 0;
        foreach (self::episodes(self::BUNDLE) as $episode) {
            if (!in_array($episode,$lackedEpisodes,true)) return null;
            $sum += self::amount(self::EPISODE_SKU[$episode]);
        }
        return intdiv($sum * (100 - self::BUNDLE_PERCENT_OFF) + 50, 100);
    }

    /** Refuse to run with a catalog whose bundle constant drifts from the rule. */
    public static function assertConsistent(): void
    {
        if (self::amount(self::EP03) !== 999 || self::episodes(self::EP03) !== [3] || self::grantingEpisode(3) !== [self::EP03]) {
            throw new LogicException('Level 3 must be a standalone purchase.');
        }
        if (self::bundleAmount([1,2]) !== self::BUNDLE_AMOUNT || self::amount(self::BUNDLE) !== self::BUNDLE_AMOUNT
            || self::amount(self::EP01) + self::amount(self::EP02) !== 1198
            || self::amount(self::EP01_UPGRADE) !== self::BUNDLE_AMOUNT - self::amount(self::EP02)
            || self::UPGRADE_AMOUNT !== self::BUNDLE_AMOUNT - self::amount(self::EP01) || self::amount(self::EP02_UPGRADE) !== 579) throw new LogicException('Catalog bundle price is inconsistent.');
    }

    /**
     * Whether the buyer may start a checkout for the SKU. The server alone decides the price from this:
     * Level 2 costs 6.99 with neither level, 5.79 (the upgrade SKU) for a Level 1 owner; the bundle needs both lacked.
     * @param array{1:bool,2:bool,3?:bool} $entitlements
     */
    public static function eligible(string $sku, array $entitlements): bool
    {
        return match ($sku) {
            self::EP01 => !$entitlements[1] && !$entitlements[2],
            self::EP01_UPGRADE => !$entitlements[1] && $entitlements[2],
            self::EP02 => !$entitlements[1] && !$entitlements[2],
            self::EP02_UPGRADE => $entitlements[1] && !$entitlements[2],
            self::BUNDLE => !$entitlements[1] && !$entitlements[2],
            self::EP03 => ($entitlements[3] ?? null) === false,
            default => false,
        };
    }

    /**
     * @param array{1:bool,2:bool,3?:bool} $entitlements
     * @return list<array<string,mixed>>
     */
    public static function offers(array $entitlements): array
    {
        $rows = [];
        foreach (self::SKUS as $sku => $row) {
            if ($sku === self::EP03 && !isset($entitlements[3])) continue;
            $owned = !array_diff($row['episodes'], array_keys(array_filter($entitlements)));
            $offer = ['sku'=>$sku, 'name'=>$row['name'], 'episodes'=>$row['episodes'], 'unitAmount'=>$row['amount'],
                'owned'=>$owned, 'offered'=>!$owned && self::eligible($sku, $entitlements)];
            if ($sku === self::BUNDLE) {
                if (isset($entitlements[3])) $offer['name'] = 'Levels 1 and 2';
                $offer['listAmount'] = self::amount(self::EP01) + self::amount(self::EP02);
                $offer['savingsAmount'] = $offer['listAmount'] - $row['amount'];
                $offer['savingsPercent'] = self::BUNDLE_PERCENT_OFF;
            }
            if ($sku === self::EP02_UPGRADE || $sku === self::EP01_UPGRADE) {
                $offer['listAmount'] = self::amount(self::EPISODE_SKU[$row['episodes'][0]]);
                $offer['savingsAmount'] = $offer['listAmount'] - $row['amount'];
            }
            $rows[] = $offer;
        }
        return $rows;
    }
}
