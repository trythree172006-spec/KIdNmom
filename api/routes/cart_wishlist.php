<?php
declare(strict_types=1);

use KNM\ActivityLogger;
use KNM\Auth;
use KNM\CartService;
use KNM\Csrf;
use KNM\Database;
use KNM\HttpException;
use KNM\RateLimiter;
use KNM\Response;
use KNM\Validator;

/** CSRF for storefront writes: session token when signed in, pre-auth nonce token for guests. */
function verifyStorefrontCsrf(): void
{
    $session = Auth::currentCustomerSession();
    Csrf::verify($session['csrfToken'] ?? null);
}

// ============================================================================
// CART  (/api/v1/cart*)
// ============================================================================

function handleCartRoutes(string $method, string $subPath): never
{
    $trimmed = trim($subPath, '/');
    $parts = $trimmed === '' ? [] : explode('/', $trimmed);

    // GET /cart
    if ($method === 'GET' && $trimmed === '') {
        Response::ok(['cart' => CartService::pricedCart(CartService::owner(false))]);
    }

    if ($method === 'GET') {
        Response::error('NOT_FOUND', 'Cart endpoint not found.', 404);
    }

    verifyStorefrontCsrf();
    $pdo = Database::pdo();

    // POST /cart/items  { variantSku, quantity }
    if ($method === 'POST' && $trimmed === 'items') {
        $body = Response::jsonBody();
        $sku = strtoupper(Validator::cleanString($body['variantSku'] ?? '', 100));
        $qty = (int) ($body['quantity'] ?? 1);
        if ($sku === '') {
            throw new HttpException('VALIDATION_ERROR', 'Please choose a size and colour.', 422, ['variantSku' => 'Required']);
        }
        if ($qty < 1 || $qty > 50) {
            throw new HttpException('VALIDATION_ERROR', 'Quantity must be between 1 and 50.', 422, ['quantity' => '1-50']);
        }

        $owner = CartService::owner(true);
        $capped = false;
        $maxStock = 0;

        Database::transaction(function (\PDO $db) use ($owner, $sku, $qty, &$capped, &$maxStock): void {
            $v = $db->prepare(
                'SELECT pv.id, pv.product_id, pv.stock, p.enabled AS p_enabled, c.enabled AS c_enabled
                 FROM product_variants pv
                 INNER JOIN products p ON p.id = pv.product_id
                 INNER JOIN categories c ON c.id = p.category_id
                 WHERE pv.sku = ? LIMIT 1 FOR UPDATE'
            );
            $v->execute([$sku]);
            $variant = $v->fetch();
            if (!$variant) {
                throw new HttpException('NOT_FOUND', 'That product variant does not exist.', 404);
            }
            if ((int) $variant['p_enabled'] !== 1 || (int) $variant['c_enabled'] !== 1) {
                throw new HttpException('UNAVAILABLE', 'This product is currently unavailable.', 409);
            }
            $stock = (int) $variant['stock'];
            if ($stock <= 0) {
                throw new HttpException('OUT_OF_STOCK', 'This size and colour is out of stock.', 409);
            }
            $maxStock = min($stock, 50);

            $cartId = CartService::findCartId($owner, true);
            if ($cartId === null) {
                throw new \RuntimeException('Unable to create cart.');
            }

            $ex = $db->prepare('SELECT id, quantity FROM cart_items WHERE cart_id = ? AND variant_id = ? FOR UPDATE');
            $ex->execute([$cartId, (int) $variant['id']]);
            $existing = $ex->fetch();

            $desired = $qty + ($existing ? (int) $existing['quantity'] : 0);
            $capped = $desired > $maxStock;
            $final = min($desired, $maxStock);

            if ($existing) {
                $db->prepare('UPDATE cart_items SET quantity = ? WHERE id = ?')->execute([$final, (int) $existing['id']]);
            } else {
                $db->prepare('INSERT INTO cart_items (cart_id, product_id, variant_id, quantity) VALUES (?, ?, ?, ?)')
                    ->execute([$cartId, (int) $variant['product_id'], (int) $variant['id'], $final]);
            }
        });

        Response::ok([
            'cart' => CartService::pricedCart($owner),
            'capped' => $capped,
            'maxStock' => $maxStock,
        ], 201);
    }

    // PATCH /cart/items/{id}  { quantity }
    if (($method === 'PATCH' || $method === 'PUT') && count($parts) === 2 && $parts[0] === 'items') {
        $itemId = (int) $parts[1];
        $body = Response::jsonBody();
        $qty = (int) ($body['quantity'] ?? 0);
        $owner = CartService::owner(false);
        $cartId = CartService::findCartId($owner, false);
        if ($cartId === null) {
            throw new HttpException('NOT_FOUND', 'Cart item not found.', 404);
        }

        $capped = false;
        $maxStock = 0;
        Database::transaction(function (\PDO $db) use ($cartId, $itemId, $qty, &$capped, &$maxStock): void {
            $it = $db->prepare(
                'SELECT ci.id, pv.stock, p.enabled AS p_enabled, c.enabled AS c_enabled
                 FROM cart_items ci
                 INNER JOIN product_variants pv ON pv.id = ci.variant_id
                 INNER JOIN products p ON p.id = ci.product_id
                 INNER JOIN categories c ON c.id = p.category_id
                 WHERE ci.id = ? AND ci.cart_id = ? LIMIT 1 FOR UPDATE'
            );
            $it->execute([$itemId, $cartId]);
            $row = $it->fetch();
            if (!$row) {
                throw new HttpException('NOT_FOUND', 'Cart item not found.', 404);
            }

            if ($qty <= 0) {
                $db->prepare('DELETE FROM cart_items WHERE id = ?')->execute([$itemId]);
                return;
            }
            if ((int) $row['p_enabled'] !== 1 || (int) $row['c_enabled'] !== 1) {
                throw new HttpException('UNAVAILABLE', 'This product is currently unavailable. Please remove it.', 409);
            }
            $stock = (int) $row['stock'];
            if ($stock <= 0) {
                throw new HttpException('OUT_OF_STOCK', 'This item is out of stock. Please remove it.', 409);
            }
            $maxStock = min($stock, 50);
            $capped = $qty > $maxStock;
            $db->prepare('UPDATE cart_items SET quantity = ? WHERE id = ?')->execute([min($qty, $maxStock), $itemId]);
        });

        Response::ok(['cart' => CartService::pricedCart($owner), 'capped' => $capped, 'maxStock' => $maxStock]);
    }

    // DELETE /cart/items/{id}
    if ($method === 'DELETE' && count($parts) === 2 && $parts[0] === 'items') {
        $owner = CartService::owner(false);
        $cartId = CartService::findCartId($owner, false);
        if ($cartId !== null) {
            $pdo->prepare('DELETE FROM cart_items WHERE id = ? AND cart_id = ?')->execute([(int) $parts[1], $cartId]);
        }
        Response::ok(['cart' => CartService::pricedCart($owner)]);
    }

    // DELETE /cart  (clear)
    if ($method === 'DELETE' && $trimmed === '') {
        $owner = CartService::owner(false);
        $cartId = CartService::findCartId($owner, false);
        if ($cartId !== null) {
            $pdo->prepare('DELETE FROM cart_items WHERE cart_id = ?')->execute([$cartId]);
            $pdo->prepare('UPDATE carts SET coupon_code = NULL WHERE id = ?')->execute([$cartId]);
        }
        Response::ok(['cart' => CartService::pricedCart($owner)]);
    }

    // POST /cart/coupon  { code }
    if ($method === 'POST' && $trimmed === 'coupon') {
        RateLimiter::checkAndHit('coupon_try', RateLimiter::clientIp(), 30, 600);
        $body = Response::jsonBody();
        $code = strtoupper(Validator::cleanString($body['code'] ?? '', 40));
        if ($code === '') {
            throw new HttpException('VALIDATION_ERROR', 'Enter a coupon code.', 422, ['code' => 'Required']);
        }

        $owner = CartService::owner(false);
        $cartId = CartService::findCartId($owner, false);
        if ($cartId === null) {
            throw new HttpException('COUPON_INVALID', 'Add items to your bag before applying a coupon.', 422);
        }

        $quote = \KNM\PricingService::quote(CartService::loadLines($cartId), $code, $owner['userId']);
        if ($quote['coupon'] === null) {
            throw new HttpException('COUPON_INVALID', (string) ($quote['couponError'] ?? 'Invalid coupon code.'), 422);
        }

        $pdo->prepare('UPDATE carts SET coupon_code = ? WHERE id = ?')->execute([$quote['coupon']['code'], $cartId]);
        Response::ok(['cart' => $quote, 'message' => $quote['coupon']['message']]);
    }

    // DELETE /cart/coupon
    if ($method === 'DELETE' && $trimmed === 'coupon') {
        $owner = CartService::owner(false);
        $cartId = CartService::findCartId($owner, false);
        if ($cartId !== null) {
            $pdo->prepare('UPDATE carts SET coupon_code = NULL WHERE id = ?')->execute([$cartId]);
        }
        Response::ok(['cart' => CartService::pricedCart($owner)]);
    }

    Response::error('NOT_FOUND', 'Cart endpoint not found.', 404);
}

// ============================================================================
// WISHLIST  (/api/v1/wishlist*)  logged-in = synced to account, guest = token cookie
// ============================================================================

function handleWishlistRoutes(string $method, string $subPath): never
{
    $trimmed = trim($subPath, '/');
    $pdo = Database::pdo();

    $ownerCol = static function (array $owner): array {
        return $owner['userId'] !== null
            ? ['user_id', $owner['userId']]
            : ['guest_token', $owner['guestHash']];
    };

    if ($method === 'GET' && $trimmed === '') {
        $owner = CartService::owner(false);
        if ($owner['userId'] === null && $owner['guestHash'] === null) {
            Response::ok(['productIds' => []]);
        }
        [$col, $val] = $ownerCol($owner);
        $stmt = $pdo->prepare(
            "SELECT p.public_id FROM wishlists w INNER JOIN products p ON p.id = w.product_id
             WHERE w.{$col} = ? ORDER BY w.id DESC"
        );
        $stmt->execute([$val]);
        Response::ok(['productIds' => array_map('strval', $stmt->fetchAll(\PDO::FETCH_COLUMN))]);
    }

    if (($method === 'PUT' || $method === 'POST' || $method === 'DELETE') && $trimmed !== '' && !str_contains($trimmed, '/')) {
        verifyStorefrontCsrf();
        $productPublicId = urldecode($trimmed);

        $p = $pdo->prepare('SELECT id, public_id FROM products WHERE public_id = ? LIMIT 1');
        $p->execute([$productPublicId]);
        $prod = $p->fetch();
        if (!$prod) {
            Response::error('NOT_FOUND', 'Product not found.', 404);
        }

        $owner = CartService::owner($method !== 'DELETE');
        if ($owner['userId'] === null && $owner['guestHash'] === null) {
            Response::ok(['productIds' => []]);
        }
        [$col, $val] = $ownerCol($owner);

        if ($method === 'DELETE') {
            $pdo->prepare("DELETE FROM wishlists WHERE {$col} = ? AND product_id = ?")->execute([$val, (int) $prod['id']]);
        } else {
            $pdo->prepare("INSERT IGNORE INTO wishlists ({$col}, product_id) VALUES (?, ?)")->execute([$val, (int) $prod['id']]);
        }

        $stmt = $pdo->prepare(
            "SELECT p.public_id FROM wishlists w INNER JOIN products p ON p.id = w.product_id
             WHERE w.{$col} = ? ORDER BY w.id DESC"
        );
        $stmt->execute([$val]);
        Response::ok(['productIds' => array_map('strval', $stmt->fetchAll(\PDO::FETCH_COLUMN))]);
    }

    Response::error('NOT_FOUND', 'Wishlist endpoint not found.', 404);
}

// ============================================================================
// SAVED ADDRESSES  (/api/v1/account/addresses*)  separate fields + default address
// ============================================================================

function formatAddressLine(array $a): string
{
    $parts = [
        $a['house_flat'],
        $a['street_area'],
        $a['landmark'] !== '' ? 'Landmark: ' . $a['landmark'] : '',
        $a['city'],
        $a['district'],
        $a['state'] . ' - ' . $a['pin_code'],
        $a['country'],
    ];
    return implode(', ', array_values(array_filter($parts, static fn($p) => trim((string) $p) !== '')));
}

function addressResponse(array $session): array
{
    $addresses = fetchCustomerAddresses((int) $session['user']['id']);
    return [
        'addresses' => $addresses,
        'customer' => Auth::formatCustomerResponse($session['user'], $addresses),
    ];
}

/** @return array<string, mixed> */
function validateAddressInput(array $body): array
{
    $a = [
        'label' => Validator::cleanString($body['label'] ?? '', 40),
        'full_name' => Validator::cleanString($body['fullName'] ?? '', 120),
        'mobile' => Validator::indianMobile($body['mobile'] ?? ''),
        'house_flat' => Validator::cleanString($body['houseFlat'] ?? '', 160),
        'street_area' => Validator::cleanString($body['streetArea'] ?? '', 200),
        'landmark' => Validator::cleanString($body['landmark'] ?? '', 160),
        'city' => Validator::cleanString($body['city'] ?? '', 100),
        'district' => Validator::cleanString($body['district'] ?? '', 100),
        'state' => Validator::cleanString($body['state'] ?? '', 100),
        'pin_code' => preg_replace('/\D+/', '', (string) ($body['pinCode'] ?? '')) ?? '',
        'country' => Validator::cleanString($body['country'] ?? 'India', 80) ?: 'India',
        'is_default' => !empty($body['isDefault']),
    ];

    $e = [];
    if (mb_strlen($a['full_name']) < 2) $e['fullName'] = 'Enter the recipient name.';
    if ($a['mobile'] === null) $e['mobile'] = 'Enter a valid 10-digit mobile number.';
    if ($a['house_flat'] === '') $e['houseFlat'] = 'Enter house / flat number.';
    if ($a['street_area'] === '') $e['streetArea'] = 'Enter street and area.';
    if ($a['city'] === '') $e['city'] = 'Enter city.';
    if ($a['state'] === '') $e['state'] = 'Select state.';
    if (!preg_match('/^[1-9][0-9]{5}$/', $a['pin_code'])) $e['pinCode'] = 'Enter a valid 6-digit PIN code.';
    Validator::assertValid($e, 'Please check the address fields.');

    $a['label'] = $a['label'] !== '' ? $a['label'] : null;
    return $a;
}

function handleAddressRoutes(string $method, string $subPath): never
{
    $session = Auth::requireCustomer();
    $userId = (int) $session['user']['id'];
    $pdo = Database::pdo();
    $trimmed = trim($subPath, '/');

    if ($method === 'GET' && $trimmed === '') {
        Response::ok(addressResponse($session));
    }

    Csrf::verify($session['csrfToken']);

    // POST /account/addresses
    if ($method === 'POST' && $trimmed === '') {
        $a = validateAddressInput(Response::jsonBody());
        Database::transaction(function (\PDO $db) use ($userId, $a): void {
            $cnt = $db->prepare('SELECT COUNT(*) FROM addresses WHERE user_id = ?');
            $cnt->execute([$userId]);
            $isDefault = $a['is_default'] || (int) $cnt->fetchColumn() === 0;
            if ($isDefault) {
                $db->prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?')->execute([$userId]);
            }
            $db->prepare(
                'INSERT INTO addresses (public_id, user_id, label, full_name, mobile, house_flat, street_area, landmark,
                                        city, district, state, pin_code, country, formatted_address, is_default)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute([
                Database::uuid(), $userId, $a['label'], $a['full_name'], $a['mobile'], $a['house_flat'],
                $a['street_area'], $a['landmark'], $a['city'], $a['district'], $a['state'], $a['pin_code'],
                $a['country'], formatAddressLine($a), $isDefault ? 1 : 0,
            ]);
        });
        Response::ok(addressResponse($session), 201);
    }

    // PUT /account/addresses/{id}
    if (($method === 'PUT' || $method === 'PATCH') && $trimmed !== '' && !str_contains($trimmed, '/')) {
        $publicId = urldecode($trimmed);
        $own = $pdo->prepare('SELECT id, is_default FROM addresses WHERE public_id = ? AND user_id = ? LIMIT 1');
        $own->execute([$publicId, $userId]);
        $row = $own->fetch();
        if (!$row) {
            Response::error('NOT_FOUND', 'Address not found.', 404);
        }

        $a = validateAddressInput(Response::jsonBody());
        Database::transaction(function (\PDO $db) use ($userId, $row, $a): void {
            $isDefault = $a['is_default'] || (int) $row['is_default'] === 1;
            if ($a['is_default']) {
                $db->prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?')->execute([$userId]);
            }
            $db->prepare(
                'UPDATE addresses SET label = ?, full_name = ?, mobile = ?, house_flat = ?, street_area = ?, landmark = ?,
                        city = ?, district = ?, state = ?, pin_code = ?, country = ?, formatted_address = ?, is_default = ?
                 WHERE id = ? AND user_id = ?'
            )->execute([
                $a['label'], $a['full_name'], $a['mobile'], $a['house_flat'], $a['street_area'], $a['landmark'],
                $a['city'], $a['district'], $a['state'], $a['pin_code'], $a['country'], formatAddressLine($a),
                $isDefault ? 1 : 0, (int) $row['id'], $userId,
            ]);
        });
        Response::ok(addressResponse($session));
    }

    // DELETE /account/addresses/{id}
    if ($method === 'DELETE' && $trimmed !== '' && !str_contains($trimmed, '/')) {
        $publicId = urldecode($trimmed);
        $own = $pdo->prepare('SELECT id, is_default FROM addresses WHERE public_id = ? AND user_id = ? LIMIT 1');
        $own->execute([$publicId, $userId]);
        $row = $own->fetch();
        if (!$row) {
            Response::error('NOT_FOUND', 'Address not found.', 404);
        }

        Database::transaction(function (\PDO $db) use ($userId, $row): void {
            $db->prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?')->execute([(int) $row['id'], $userId]);
            if ((int) $row['is_default'] === 1) {
                $db->prepare('UPDATE addresses SET is_default = 1 WHERE user_id = ? ORDER BY id DESC LIMIT 1')->execute([$userId]);
            }
        });
        Response::ok(addressResponse($session));
    }

    Response::error('NOT_FOUND', 'Address endpoint not found.', 404);
}
