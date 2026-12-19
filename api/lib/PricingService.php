<?php
declare(strict_types=1);

namespace KNM;

/**
 * Single authority for prices: line totals, automatic BOGO / tiered offers,
 * coupon validation, free-shipping rule and the final payable total.
 * The browser only ever sends variant SKUs, quantities and a coupon code.
 */
final class PricingService
{
    private const FALLBACK_SHIPPING_CHARGE = 99.0;
    private const FALLBACK_FREE_THRESHOLD = 1499.0;

    /** @return array{shippingCharge: float, freeShippingThreshold: float, estimatedDeliveryText: string, serviceableLocations: string, shippingRules: string} */
    public static function shippingSettings(): array
    {
        $row = Database::pdo()->query(
            'SELECT shipping_charge, free_shipping_threshold, estimated_delivery_text, serviceable_locations, shipping_rules
             FROM settings WHERE id = 1 LIMIT 1'
        )->fetch();

        if (!$row) {
            return [
                'shippingCharge' => self::FALLBACK_SHIPPING_CHARGE,
                'freeShippingThreshold' => self::FALLBACK_FREE_THRESHOLD,
                'estimatedDeliveryText' => '',
                'serviceableLocations' => '',
                'shippingRules' => '',
            ];
        }

        return [
            'shippingCharge' => (float) $row['shipping_charge'],
            'freeShippingThreshold' => (float) $row['free_shipping_threshold'],
            'estimatedDeliveryText' => (string) ($row['estimated_delivery_text'] ?? ''),
            'serviceableLocations' => (string) ($row['serviceable_locations'] ?? ''),
            'shippingRules' => (string) ($row['shipping_rules'] ?? ''),
        ];
    }

    /**
     * @param array<int, array<string, mixed>> $lines  rows from CartService::loadLines()
     * @return array<string, mixed>
     */
    public static function quote(array $lines, ?string $couponCode, ?int $userId): array
    {
        $settings = self::shippingSettings();

        $subtotal = 0.0;
        $totalQty = 0;
        $hasIssue = false;
        $items = [];

        foreach ($lines as $l) {
            $qty = (int) $l['quantity'];
            $unit = (float) $l['unit_price'];
            $stock = max(0, (int) $l['stock']);
            $lineTotal = round($unit * $qty, 2);
            $subtotal += $lineTotal;
            $totalQty += $qty;

            $issue = null;
            if (!$l['product_enabled'] || !$l['category_enabled']) {
                $issue = 'UNAVAILABLE';
            } elseif ($stock <= 0) {
                $issue = 'OUT_OF_STOCK';
            } elseif ($qty > $stock) {
                $issue = 'EXCEEDS_STOCK';
            }
            if ($issue !== null) {
                $hasIssue = true;
            }

            $items[] = [
                'id' => (string) $l['item_id'],
                'productId' => (string) $l['product_public_id'],
                'variantSku' => (string) $l['variant_sku'],
                'name' => (string) $l['name'],
                'slug' => (string) $l['slug'],
                'image' => (string) ($l['image'] ?? ''),
                'size' => (string) $l['size'],
                'colour' => (string) $l['colour'],
                'unitPrice' => $unit,
                'originalPrice' => (float) $l['original_price'],
                'quantity' => $qty,
                'lineTotal' => $lineTotal,
                'availableStock' => $stock,
                'issue' => $issue,
            ];
        }
        $subtotal = round($subtotal, 2);

        $offer = $lines !== [] ? self::bestAutomaticOffer($lines, $subtotal, $totalQty) : null;

        $coupon = null;
        $couponError = null;
        $couponDiscount = 0.0;
        $cleanCode = $couponCode !== null ? strtoupper(trim($couponCode)) : '';
        if ($cleanCode !== '' && $lines !== []) {
            $res = self::validateCoupon($cleanCode, $subtotal, $userId);
            if ($res['valid']) {
                $couponDiscount = (float) $res['discountAmount'];
                $coupon = [
                    'code' => $res['coupon']['code'],
                    'title' => $res['coupon']['title'],
                    'discountAmount' => $couponDiscount,
                    'message' => $res['message'],
                ];
            } else {
                $couponError = (string) $res['message'];
            }
        }

        $offerDiscount = $offer !== null ? (float) $offer['discountAmount'] : 0.0;
        // A valid coupon replaces the automatic offer (never stacked).
        $source = $couponDiscount > 0 ? 'coupon' : ($offerDiscount > 0 ? 'offer' : null);
        $discount = min($subtotal, $source === 'coupon' ? $couponDiscount : ($source === 'offer' ? $offerDiscount : 0.0));
        $discount = round($discount, 2);
        $discountedSubtotal = round(max(0.0, $subtotal - $discount), 2);

        $threshold = $settings['freeShippingThreshold'];
        $unlocked = $subtotal > 0 && $discountedSubtotal >= $threshold;
        $shipping = $subtotal <= 0 ? 0.0 : ($unlocked ? 0.0 : $settings['shippingCharge']);
        $progress = $threshold > 0 ? (int) min(100, round(($discountedSubtotal / $threshold) * 100)) : 100;

        return [
            'items' => $items,
            'itemCount' => $totalQty,
            'subtotal' => $subtotal,
            'offer' => $offer,
            'coupon' => $coupon,
            'couponCode' => $coupon !== null ? $coupon['code'] : null,
            'couponError' => $couponError,
            'discountSource' => $source,
            'discount' => $discount,
            'discountedSubtotal' => $discountedSubtotal,
            'shippingCharge' => $shipping,
            'freeShippingThreshold' => $threshold,
            'amountForFreeShipping' => round(max(0.0, $threshold - $discountedSubtotal), 2),
            'freeShippingUnlocked' => $unlocked,
            'freeShippingProgressPct' => $progress,
            'total' => round($discountedSubtotal + $shipping, 2),
            'hasStockIssue' => $hasIssue,
            'estimatedDeliveryText' => $settings['estimatedDeliveryText'],
        ];
    }

    /**
     * @return array{valid: bool, coupon: array<string, mixed>|null, discountAmount: float, message: string}
     */
    public static function validateCoupon(string $rawCode, float $subtotal, ?int $userId): array
    {
        $code = strtoupper(trim($rawCode));
        $fail = static fn(string $msg): array => ['valid' => false, 'coupon' => null, 'discountAmount' => 0.0, 'message' => $msg];

        if ($code === '') {
            return $fail('Enter a coupon code.');
        }

        $stmt = Database::pdo()->prepare('SELECT * FROM coupons WHERE code = ? AND enabled = 1 LIMIT 1');
        $stmt->execute([$code]);
        $c = $stmt->fetch();
        if (!$c) {
            return $fail('Invalid or inactive coupon code.');
        }

        $type = (string) $c['offer_type'];
        if ($type === 'bogo' || $type === 'tiered') {
            return $fail("{$c['code']} applies automatically in your bag when eligible items are added.");
        }

        $now = time();
        $start = strtotime((string) $c['start_date'] . ' UTC') ?: 0;
        $expiry = strtotime((string) $c['expiry_date'] . ' UTC') ?: 0;
        if ($now < $start) {
            return $fail("{$c['code']} is not active yet (starts on " . gmdate('j M Y', $start) . ').');
        }
        if ($now > $expiry) {
            return $fail('This coupon has expired.');
        }
        if ((int) $c['used_count'] >= (int) $c['usage_limit']) {
            return $fail('Coupon usage limit reached.');
        }

        if ((int) $c['first_order_only'] === 1 && $userId !== null) {
            $stmt = Database::pdo()->prepare("SELECT COUNT(*) FROM orders WHERE user_id = ? AND status <> 'Cancelled'");
            $stmt->execute([$userId]);
            if ((int) $stmt->fetchColumn() > 0) {
                return $fail("{$c['code']} is valid on first orders only.");
            }
        }

        $min = (float) $c['min_order_value'];
        if ($subtotal < $min) {
            return $fail('Minimum order of ₹' . number_format($min, 0) . " required for {$c['code']}.");
        }

        $discount = 0.0;
        if ($type === 'percentage') {
            $discount = round($subtotal * ((float) $c['value']) / 100);
            if ($c['max_discount'] !== null && (float) $c['max_discount'] > 0 && $discount > (float) $c['max_discount']) {
                $discount = (float) $c['max_discount'];
            }
        } elseif ($type === 'fixed') {
            $discount = min($subtotal, (float) $c['value']);
        }
        $discount = round(min($subtotal, $discount), 2);

        return [
            'valid' => true,
            'coupon' => ['id' => (int) $c['id'], 'code' => (string) $c['code'], 'title' => (string) $c['title']],
            'discountAmount' => $discount,
            'message' => "{$c['code']} applied — you save ₹" . number_format($discount, 0) . '!',
        ];
    }

    /**
     * Picks the best active automatic offer (tiered % or Buy-1-Get-1) for the cart.
     * @param array<int, array<string, mixed>> $lines
     * @return array{code: string, title: string, type: string, discountPercent: float, discountAmount: float}|null
     */
    private static function bestAutomaticOffer(array $lines, float $subtotal, int $totalQty): ?array
    {
        $pdo = Database::pdo();
        $nowSql = gmdate('Y-m-d H:i:s');
        $stmt = $pdo->prepare(
            "SELECT id, code, title, description, offer_type FROM coupons
             WHERE enabled = 1 AND offer_type IN ('bogo', 'tiered')
               AND start_date <= ? AND expiry_date >= ? AND used_count < usage_limit
             ORDER BY id ASC"
        );
        $stmt->execute([$nowSql, $nowSql]);
        $offers = $stmt->fetchAll();
        if ($offers === []) {
            return null;
        }

        $ids = array_map(static fn(array $o): int => (int) $o['id'], $offers);
        $ph = implode(',', array_fill(0, count($ids), '?'));

        $rules = [];
        $rStmt = $pdo->prepare("SELECT coupon_id, min_qty, discount_percent FROM coupon_tiered_rules WHERE coupon_id IN ({$ph})");
        $rStmt->execute($ids);
        foreach ($rStmt->fetchAll() as $r) {
            $rules[(int) $r['coupon_id']][] = ['minQty' => (int) $r['min_qty'], 'pct' => (float) $r['discount_percent']];
        }

        $prodTargets = [];
        $pStmt = $pdo->prepare("SELECT coupon_id, product_id FROM coupon_target_products WHERE coupon_id IN ({$ph})");
        $pStmt->execute($ids);
        foreach ($pStmt->fetchAll() as $r) {
            $prodTargets[(int) $r['coupon_id']][(int) $r['product_id']] = true;
        }

        $catTargets = [];
        $cStmt = $pdo->prepare("SELECT coupon_id, category_id FROM coupon_target_categories WHERE coupon_id IN ({$ph})");
        $cStmt->execute($ids);
        foreach ($cStmt->fetchAll() as $r) {
            $catTargets[(int) $r['coupon_id']][(int) $r['category_id']] = true;
        }

        $best = null;
        foreach ($offers as $o) {
            $oid = (int) $o['id'];
            $type = (string) $o['offer_type'];
            $candidate = null;

            if ($type === 'tiered') {
                $tiers = $rules[$oid] ?? [['minQty' => 3, 'pct' => 15.0], ['minQty' => 2, 'pct' => 10.0]];
                usort($tiers, static fn(array $a, array $b): int => $b['minQty'] <=> $a['minQty']);
                $pct = 0.0;
                foreach ($tiers as $t) {
                    if ($totalQty >= $t['minQty']) {
                        $pct = $t['pct'];
                        break;
                    }
                }
                $candidate = [
                    'code' => (string) $o['code'],
                    'title' => (string) ($o['title'] !== '' ? $o['title'] : $o['description']),
                    'type' => 'tiered',
                    'discountPercent' => $pct,
                    'discountAmount' => (float) round($subtotal * $pct / 100),
                ];
            } else {
                $hasProd = !empty($prodTargets[$oid]);
                $hasCat = !empty($catTargets[$oid]);
                $prices = [];
                foreach ($lines as $l) {
                    $matchProd = $hasProd && isset($prodTargets[$oid][(int) $l['product_db_id']]);
                    $matchCat = $hasCat && isset($catTargets[$oid][(int) $l['category_db_id']]);
                    if ((!$hasProd && !$hasCat) || $matchProd || $matchCat) {
                        for ($q = 0; $q < (int) $l['quantity']; $q++) {
                            $prices[] = (float) $l['unit_price'];
                        }
                    }
                }
                if ($prices === []) {
                    continue;
                }
                sort($prices);
                $free = intdiv(count($prices), 2);
                $amount = round(array_sum(array_slice($prices, 0, $free)), 2);
                $candidate = [
                    'code' => (string) $o['code'],
                    'title' => (string) ($o['title'] !== '' ? $o['title'] : $o['description']),
                    'type' => 'bogo',
                    'discountPercent' => $subtotal > 0 ? (float) round(($amount / $subtotal) * 100) : 0.0,
                    'discountAmount' => $amount,
                ];
            }

            if ($best === null || $candidate['discountAmount'] > $best['discountAmount']) {
                $best = $candidate;
            }
        }

        return $best;
    }
}
