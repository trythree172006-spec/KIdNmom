<?php
declare(strict_types=1);

use KNM\ActivityLogger;
use KNM\Database;
use KNM\HttpException;
use KNM\Response;
use KNM\Validator;

function mysqlUtcFromInput(mixed $value): ?string
{
    if (!is_string($value) || trim($value) === '') {
        return null;
    }
    $ts = strtotime($value);
    return $ts === false ? null : gmdate('Y-m-d H:i:s', $ts);
}

/**
 * @param array<int, array<string, mixed>> $rows coupons rows
 * @return array<int, array<string, mixed>>
 */
function hydrateOffers(array $rows): array
{
    if ($rows === []) {
        return [];
    }
    $pdo = Database::pdo();
    $ids = array_map(static fn(array $r): int => (int) $r['id'], $rows);
    $ph = implode(',', array_fill(0, count($ids), '?'));

    $rules = [];
    $s = $pdo->prepare("SELECT coupon_id, min_qty, discount_percent FROM coupon_tiered_rules WHERE coupon_id IN ({$ph}) ORDER BY min_qty ASC");
    $s->execute($ids);
    foreach ($s->fetchAll() as $r) {
        $rules[(int) $r['coupon_id']][] = ['minQty' => (int) $r['min_qty'], 'discountPercent' => (float) $r['discount_percent']];
    }

    $prods = [];
    $s = $pdo->prepare(
        "SELECT t.coupon_id, p.public_id FROM coupon_target_products t INNER JOIN products p ON p.id = t.product_id WHERE t.coupon_id IN ({$ph})"
    );
    $s->execute($ids);
    foreach ($s->fetchAll() as $r) {
        $prods[(int) $r['coupon_id']][] = (string) $r['public_id'];
    }

    $cats = [];
    $s = $pdo->prepare(
        "SELECT t.coupon_id, c.public_id FROM coupon_target_categories t INNER JOIN categories c ON c.id = t.category_id WHERE t.coupon_id IN ({$ph})"
    );
    $s->execute($ids);
    foreach ($s->fetchAll() as $r) {
        $cats[(int) $r['coupon_id']][] = (string) $r['public_id'];
    }

    $out = [];
    foreach ($rows as $r) {
        $id = (int) $r['id'];
        $o = [
            'id' => (string) $r['public_id'],
            'code' => (string) $r['code'],
            'title' => (string) $r['title'],
            'description' => (string) $r['description'],
            'type' => (string) $r['offer_type'],
            'value' => (float) $r['value'],
            'minOrderValue' => (float) $r['min_order_value'],
            'usageLimit' => (int) $r['usage_limit'],
            'usedCount' => (int) $r['used_count'],
            'startDate' => toIsoUtc((string) $r['start_date']),
            'expiryDate' => toIsoUtc((string) $r['expiry_date']),
            'firstOrderOnly' => (bool) $r['first_order_only'],
            'showOnProductPage' => (bool) $r['show_on_product_page'],
            'showInAnnouncementBar' => (bool) $r['show_in_announcement_bar'],
            'enabled' => (bool) $r['enabled'],
        ];
        if ($r['max_discount'] !== null) {
            $o['maxDiscount'] = (float) $r['max_discount'];
        }
        if (!empty($prods[$id])) {
            $o['applicableProductIds'] = $prods[$id];
        }
        if (!empty($cats[$id])) {
            $o['applicableCategoryIds'] = $cats[$id];
        }
        if (!empty($rules[$id])) {
            $o['tieredRules'] = $rules[$id];
        }
        $out[] = $o;
    }
    return $out;
}

/** @return array<int, array<string, mixed>> */
function fetchOffers(bool $publicOnly): array
{
    $pdo = Database::pdo();
    if ($publicOnly) {
        $stmt = $pdo->prepare('SELECT * FROM coupons WHERE enabled = 1 AND expiry_date >= ? ORDER BY id DESC');
        $stmt->execute([gmdate('Y-m-d H:i:s')]);
    } else {
        $stmt = $pdo->query('SELECT * FROM coupons ORDER BY id DESC');
    }
    return hydrateOffers($stmt->fetchAll());
}

/** GET /api/v1/offers, POST /api/v1/offers/validate, GET /api/v1/shipping-settings */
function handlePublicOfferRoutes(string $method, string $route): never
{
    if ($route === '/offers/validate' && $method === 'POST') {
        verifyStorefrontCsrf();
        \KNM\RateLimiter::checkAndHit('coupon_try', \KNM\RateLimiter::clientIp(), 30, 600);
        $body = Response::jsonBody();
        $code = (string) ($body['code'] ?? '');
        $owner = \KNM\CartService::owner(false);
        $cart = \KNM\CartService::pricedCart($owner);
        $subtotal = (float) $cart['subtotal'];
        $res = \KNM\PricingService::validateCoupon($code, $subtotal, $owner['userId']);
        Response::ok($res);
    }
    if ($method !== 'GET') {
        Response::error('METHOD_NOT_ALLOWED', 'Only GET is supported.', 405);
    }
    if ($route === '/offers') {
        Response::ok(['offers' => fetchOffers(true)]);
    }
    Response::ok(['shipping' => \KNM\PricingService::shippingSettings()]);
}

/**
 * Validates + normalizes an offer payload.
 * @param array<string, mixed> $in  merged (existing + patch) camelCase data
 * @return array<string, mixed>
 */
function validateOfferInput(array $in, ?int $selfId): array
{
    $pdo = Database::pdo();
    $code = strtoupper(preg_replace('/[^A-Za-z0-9_-]/', '', (string) ($in['code'] ?? '')) ?? '');
    $title = Validator::cleanString($in['title'] ?? '', 160);
    $type = (string) ($in['type'] ?? '');
    $value = is_numeric($in['value'] ?? null) ? round((float) $in['value'], 2) : 0.0;
    $min = is_numeric($in['minOrderValue'] ?? null) ? round((float) $in['minOrderValue'], 2) : 0.0;
    $max = (isset($in['maxDiscount']) && is_numeric($in['maxDiscount']) && (float) $in['maxDiscount'] > 0)
        ? round((float) $in['maxDiscount'], 2) : null;
    $limit = (int) ($in['usageLimit'] ?? 0);
    $start = mysqlUtcFromInput($in['startDate'] ?? null);
    $expiry = mysqlUtcFromInput($in['expiryDate'] ?? null);

    $e = [];
    if ($code === '') $e['code'] = 'Offer / coupon code is required.';
    if ($title === '') $e['title'] = 'Offer title is required.';
    if (!in_array($type, ['percentage', 'fixed', 'bogo', 'tiered'], true)) $e['type'] = 'Invalid offer type.';
    if ($start === null || $expiry === null) {
        $e['startDate'] = 'Valid start and expiry dates are required.';
    } elseif (strtotime($expiry . ' UTC') <= strtotime($start . ' UTC')) {
        $e['expiryDate'] = 'Expiry date must be after the start date.';
    }
    if ($type === 'percentage' && ($value < 1 || $value > 100)) $e['value'] = 'Percentage discount must be between 1 and 100.';
    if ($type === 'fixed' && $value < 1) $e['value'] = 'Fixed discount amount must be at least 1.';
    if (!in_array($type, ['percentage', 'fixed'], true)) $value = 0.0;
    if ($min < 0) $e['minOrderValue'] = 'Minimum order value cannot be negative.';
    if ($limit < 1) $e['usageLimit'] = 'Usage limit must be at least 1.';

    $rules = [];
    if ($type === 'tiered') {
        $seen = [];
        foreach (is_array($in['tieredRules'] ?? null) ? $in['tieredRules'] : [] as $r) {
            $q = (int) ($r['minQty'] ?? 0);
            $p = is_numeric($r['discountPercent'] ?? null) ? round((float) $r['discountPercent'], 2) : 0.0;
            if ($q < 1 || $p <= 0 || $p > 100) {
                $e['tieredRules'] = 'Each tier needs a quantity of 1+ and a discount between 1 and 100%.';
                break;
            }
            if (isset($seen[$q])) {
                $e['tieredRules'] = 'Duplicate tier quantity.';
                break;
            }
            $seen[$q] = true;
            $rules[] = ['minQty' => $q, 'pct' => $p];
        }
    }
    Validator::assertValid($e, 'Please fix the highlighted offer fields.');

    $dup = $pdo->prepare('SELECT id FROM coupons WHERE code = ?' . ($selfId !== null ? ' AND id <> ?' : '') . ' LIMIT 1');
    $dup->execute($selfId !== null ? [$code, $selfId] : [$code]);
    if ($dup->fetch()) {
        throw new HttpException('DUPLICATE_CODE', "Code \"{$code}\" already exists.", 409, ['code' => 'Code already exists']);
    }

    $resolve = static function (string $table, array $publicIds): array {
        $clean = array_values(array_unique(array_filter(array_map('strval', $publicIds))));
        if ($clean === []) return [];
        $ph = implode(',', array_fill(0, count($clean), '?'));
        $s = Database::pdo()->prepare("SELECT id FROM {$table} WHERE public_id IN ({$ph})");
        $s->execute($clean);
        return array_map('intval', $s->fetchAll(\PDO::FETCH_COLUMN));
    };

    return [
        'code' => $code,
        'title' => $title,
        'description' => Validator::cleanString($in['description'] ?? '', 400),
        'type' => $type,
        'value' => $value,
        'min' => $min,
        'max' => $max,
        'limit' => $limit,
        'start' => $start,
        'expiry' => $expiry,
        'firstOrderOnly' => !empty($in['firstOrderOnly']) ? 1 : 0,
        'showOnProduct' => !empty($in['showOnProductPage']) ? 1 : 0,
        'showInBar' => !empty($in['showInAnnouncementBar']) ? 1 : 0,
        'enabled' => array_key_exists('enabled', $in) ? (!empty($in['enabled']) ? 1 : 0) : 1,
        'rules' => $rules,
        'productIds' => $resolve('products', is_array($in['applicableProductIds'] ?? null) ? $in['applicableProductIds'] : []),
        'categoryIds' => $resolve('categories', is_array($in['applicableCategoryIds'] ?? null) ? $in['applicableCategoryIds'] : []),
    ];
}

function saveOfferChildren(\PDO $db, int $couponId, array $c): void
{
    $db->prepare('DELETE FROM coupon_tiered_rules WHERE coupon_id = ?')->execute([$couponId]);
    $db->prepare('DELETE FROM coupon_target_products WHERE coupon_id = ?')->execute([$couponId]);
    $db->prepare('DELETE FROM coupon_target_categories WHERE coupon_id = ?')->execute([$couponId]);

    $ins = $db->prepare('INSERT INTO coupon_tiered_rules (coupon_id, min_qty, discount_percent) VALUES (?, ?, ?)');
    foreach ($c['rules'] as $r) {
        $ins->execute([$couponId, $r['minQty'], $r['pct']]);
    }
    $ins = $db->prepare('INSERT INTO coupon_target_products (coupon_id, product_id) VALUES (?, ?)');
    foreach ($c['productIds'] as $pid) {
        $ins->execute([$couponId, $pid]);
    }
    $ins = $db->prepare('INSERT INTO coupon_target_categories (coupon_id, category_id) VALUES (?, ?)');
    foreach ($c['categoryIds'] as $cid) {
        $ins->execute([$couponId, $cid]);
    }
}

// ============================================================================
// ADMIN OFFERS  (/api/v1/admin/offers*)   module: offers
// ============================================================================

function handleAdminOfferRoutes(string $method, string $subPath, array $admin): never
{
    $trimmed = trim($subPath, '/');
    $pdo = Database::pdo();

    if ($method === 'GET' && $trimmed === '') {
        Response::ok(['offers' => fetchOffers(false)]);
    }

    if ($method === 'POST' && $trimmed === '') {
        $c = validateOfferInput(Response::jsonBody(), null);
        $publicId = Database::uuid();
        Database::transaction(function (\PDO $db) use ($publicId, $c): void {
            $db->prepare(
                'INSERT INTO coupons (public_id, code, title, description, offer_type, value, min_order_value, max_discount,
                                      usage_limit, used_count, start_date, expiry_date, first_order_only,
                                      show_on_product_page, show_in_announcement_bar, enabled)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)'
            )->execute([
                $publicId, $c['code'], $c['title'], $c['description'], $c['type'], $c['value'], $c['min'], $c['max'],
                $c['limit'], $c['start'], $c['expiry'], $c['firstOrderOnly'], $c['showOnProduct'], $c['showInBar'], $c['enabled'],
            ]);
            saveOfferChildren($db, (int) $db->lastInsertId(), $c);
        });
        ActivityLogger::log($admin, 'offers', 'Created Offer', "{$c['code']} ({$c['type']})");
        $created = array_values(array_filter(fetchOffers(false), static fn(array $o): bool => $o['id'] === $publicId))[0] ?? null;
        Response::ok(['offer' => $created], 201);
    }

    if (($method === 'PUT' || $method === 'PATCH') && $trimmed !== '' && !str_contains($trimmed, '/')) {
        $publicId = urldecode($trimmed);
        $existing = array_values(array_filter(fetchOffers(false), static fn(array $o): bool => $o['id'] === $publicId))[0] ?? null;
        if ($existing === null) {
            Response::error('NOT_FOUND', 'Offer not found.', 404);
        }
        $idStmt = $pdo->prepare('SELECT id FROM coupons WHERE public_id = ? LIMIT 1');
        $idStmt->execute([$publicId]);
        $dbId = (int) $idStmt->fetchColumn();

        $body = Response::jsonBody();
        $merged = $method === 'PUT' ? $body : array_merge($existing, $body);
        $c = validateOfferInput($merged, $dbId);

        Database::transaction(function (\PDO $db) use ($dbId, $c): void {
            $db->prepare(
                'UPDATE coupons SET code = ?, title = ?, description = ?, offer_type = ?, value = ?, min_order_value = ?,
                        max_discount = ?, usage_limit = ?, start_date = ?, expiry_date = ?, first_order_only = ?,
                        show_on_product_page = ?, show_in_announcement_bar = ?, enabled = ?
                 WHERE id = ?'
            )->execute([
                $c['code'], $c['title'], $c['description'], $c['type'], $c['value'], $c['min'], $c['max'], $c['limit'],
                $c['start'], $c['expiry'], $c['firstOrderOnly'], $c['showOnProduct'], $c['showInBar'], $c['enabled'], $dbId,
            ]);
            saveOfferChildren($db, $dbId, $c);
        });

        $toggle = count($body) === 1 && array_key_exists('enabled', $body);
        ActivityLogger::log(
            $admin,
            'offers',
            $toggle ? ($c['enabled'] ? 'Enabled Offer' : 'Disabled Offer') : 'Updated Offer',
            "{$c['code']} ({$c['type']})"
        );
        $updated = array_values(array_filter(fetchOffers(false), static fn(array $o): bool => $o['id'] === $publicId))[0] ?? null;
        Response::ok(['offer' => $updated]);
    }

    if ($method === 'DELETE' && $trimmed !== '' && !str_contains($trimmed, '/')) {
        $stmt = $pdo->prepare('SELECT id, code FROM coupons WHERE public_id = ? LIMIT 1');
        $stmt->execute([urldecode($trimmed)]);
        $row = $stmt->fetch();
        if (!$row) {
            Response::error('NOT_FOUND', 'Offer not found.', 404);
        }
        $pdo->prepare('DELETE FROM coupons WHERE id = ?')->execute([(int) $row['id']]);
        ActivityLogger::log($admin, 'offers', 'Deleted Offer', (string) $row['code']);
        Response::ok(['deleted' => true]);
    }

    Response::error('NOT_FOUND', 'Admin offers endpoint not found.', 404);
}

// ============================================================================
// ADMIN SHIPPING SETTINGS  (/api/v1/admin/shipping/settings)   module: shipping
// ============================================================================

function handleAdminShippingRoutes(string $method, string $subPath, array $admin): never
{
    $trimmed = trim($subPath, '/');
    if ($trimmed !== 'settings') {
        Response::error('NOT_IMPLEMENTED', 'Shipment dispatch endpoints arrive with the Shiprocket step.', 501);
    }

    if ($method === 'GET') {
        Response::ok(['shipping' => \KNM\PricingService::shippingSettings()]);
    }

    if ($method === 'PUT' || $method === 'PATCH') {
        $body = Response::jsonBody();
        $current = \KNM\PricingService::shippingSettings();

        $charge = array_key_exists('shippingCharge', $body) ? $body['shippingCharge'] : $current['shippingCharge'];
        $threshold = array_key_exists('freeShippingThreshold', $body) ? $body['freeShippingThreshold'] : $current['freeShippingThreshold'];

        $e = [];
        if (!is_numeric($charge) || (float) $charge < 0) $e['shippingCharge'] = 'Shipping charge must be 0 or more.';
        if (!is_numeric($threshold) || (float) $threshold < 0) $e['freeShippingThreshold'] = 'Free-shipping threshold must be 0 or more.';
        Validator::assertValid($e);

        $est = Validator::cleanString($body['estimatedDeliveryText'] ?? $current['estimatedDeliveryText'], 160);
        $loc = Validator::cleanString($body['serviceableLocations'] ?? $current['serviceableLocations'], 4000);
        $rules = Validator::cleanString($body['shippingRules'] ?? $current['shippingRules'], 4000);

        Database::pdo()->prepare(
            "INSERT INTO settings (id, description, shipping_charge, free_shipping_threshold, estimated_delivery_text,
                                   serviceable_locations, shipping_rules)
             VALUES (1, '', ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE shipping_charge = VALUES(shipping_charge),
                free_shipping_threshold = VALUES(free_shipping_threshold),
                estimated_delivery_text = VALUES(estimated_delivery_text),
                serviceable_locations = VALUES(serviceable_locations),
                shipping_rules = VALUES(shipping_rules)"
        )->execute([round((float) $charge, 2), round((float) $threshold, 2), $est, $loc, $rules]);

        ActivityLogger::log(
            $admin,
            'shipping',
            'Updated Shipping Rules',
            'Charge ' . round((float) $charge) . ', Free >= ' . round((float) $threshold)
        );
        Response::ok(['shipping' => \KNM\PricingService::shippingSettings()]);
    }

    Response::error('METHOD_NOT_ALLOWED', 'Unsupported method.', 405);
}
