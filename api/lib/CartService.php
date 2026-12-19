<?php
declare(strict_types=1);

namespace KNM;

/**
 * Guest (secure token cookie) and logged-in carts/wishlists, with merge-on-login.
 * Only the SHA-256 hash of the guest token is stored in the database.
 */
final class CartService
{
    public const GUEST_COOKIE = 'knm_guest_token';
    private const GUEST_TTL = 60 * 60 * 24 * 30;

    public static function guestHash(): ?string
    {
        $raw = $_COOKIE[self::GUEST_COOKIE] ?? '';
        return (is_string($raw) && preg_match('/^[a-f0-9]{64}$/', $raw)) ? hash('sha256', $raw) : null;
    }

    public static function ensureGuestHash(): string
    {
        $existing = self::guestHash();
        if ($existing !== null) {
            return $existing;
        }
        $raw = bin2hex(random_bytes(32));
        setcookie(self::GUEST_COOKIE, $raw, [
            'expires' => time() + self::GUEST_TTL,
            'path' => '/',
            'secure' => Csrf::isHttpsRequest(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        $_COOKIE[self::GUEST_COOKIE] = $raw;
        return hash('sha256', $raw);
    }

    public static function clearGuestCookie(): void
    {
        setcookie(self::GUEST_COOKIE, '', [
            'expires' => time() - 3600,
            'path' => '/',
            'secure' => Csrf::isHttpsRequest(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        unset($_COOKIE[self::GUEST_COOKIE]);
    }

    /** @return array{userId: ?int, guestHash: ?string} */
    public static function owner(bool $createGuest): array
    {
        $session = Auth::currentCustomerSession();
        if ($session !== null) {
            return ['userId' => (int) $session['user']['id'], 'guestHash' => null];
        }
        return ['userId' => null, 'guestHash' => $createGuest ? self::ensureGuestHash() : self::guestHash()];
    }

    /** @param array{userId: ?int, guestHash: ?string} $owner */
    public static function findCartId(array $owner, bool $create): ?int
    {
        $pdo = Database::pdo();
        if ($owner['userId'] !== null) {
            $col = 'user_id';
            $val = $owner['userId'];
        } elseif ($owner['guestHash'] !== null) {
            $col = 'guest_token';
            $val = $owner['guestHash'];
        } else {
            return null;
        }

        $sel = $pdo->prepare("SELECT id FROM carts WHERE {$col} = ? LIMIT 1");
        $sel->execute([$val]);
        $id = $sel->fetchColumn();
        if ($id !== false) {
            return (int) $id;
        }
        if (!$create) {
            return null;
        }

        $pdo->prepare("INSERT IGNORE INTO carts ({$col}) VALUES (?)")->execute([$val]);
        $sel->execute([$val]);
        $id = $sel->fetchColumn();
        return $id !== false ? (int) $id : null;
    }

    /** @return array<int, array<string, mixed>> */
    public static function loadLines(int $cartId): array
    {
        $stmt = Database::pdo()->prepare(
            'SELECT ci.id AS item_id, ci.quantity,
                    pv.sku AS variant_sku, pv.size, pv.colour, pv.stock,
                    p.id AS product_db_id, p.public_id AS product_public_id, p.slug, p.name,
                    p.selling_price AS unit_price, p.original_price,
                    p.enabled AS product_enabled,
                    c.id AS category_db_id, c.enabled AS category_enabled,
                    (SELECT pi.image_url FROM product_images pi
                      WHERE pi.product_id = p.id AND pi.colour_name = pv.colour
                      ORDER BY pi.display_order ASC, pi.id ASC LIMIT 1) AS image
             FROM cart_items ci
             INNER JOIN product_variants pv ON pv.id = ci.variant_id
             INNER JOIN products p ON p.id = ci.product_id
             INNER JOIN categories c ON c.id = p.category_id
             WHERE ci.cart_id = ?
             ORDER BY ci.id ASC'
        );
        $stmt->execute([$cartId]);

        $lines = [];
        foreach ($stmt->fetchAll() as $r) {
            $r['product_enabled'] = (bool) $r['product_enabled'];
            $r['category_enabled'] = (bool) $r['category_enabled'];
            $lines[] = $r;
        }
        return $lines;
    }

    /**
     * Full server-priced cart. A coupon that is no longer valid is removed from the cart.
     * @param array{userId: ?int, guestHash: ?string} $owner
     * @return array<string, mixed>
     */
    public static function pricedCart(array $owner): array
    {
        $cartId = self::findCartId($owner, false);
        if ($cartId === null) {
            return PricingService::quote([], null, $owner['userId']);
        }

        $pdo = Database::pdo();
        $couponStmt = $pdo->prepare('SELECT coupon_code FROM carts WHERE id = ?');
        $couponStmt->execute([$cartId]);
        $coupon = $couponStmt->fetchColumn();
        $coupon = ($coupon === false || $coupon === null || $coupon === '') ? null : (string) $coupon;

        $quote = PricingService::quote(self::loadLines($cartId), $coupon, $owner['userId']);

        if ($coupon !== null && $quote['couponError'] !== null) {
            $pdo->prepare('UPDATE carts SET coupon_code = NULL WHERE id = ?')->execute([$cartId]);
            $quote['couponRemoved'] = true;
        }
        return $quote;
    }

    /** Merge guest cart + wishlist into the user account right after login/registration. */
    public static function mergeGuestIntoUser(int $userId): void
    {
        $guest = self::guestHash();
        if ($guest === null) {
            return;
        }

        Database::transaction(function (\PDO $db) use ($userId, $guest): void {
            $g = $db->prepare('SELECT id, coupon_code FROM carts WHERE guest_token = ? LIMIT 1');
            $g->execute([$guest]);
            $guestCart = $g->fetch();

            if ($guestCart) {
                $db->prepare('INSERT IGNORE INTO carts (user_id) VALUES (?)')->execute([$userId]);
                $u = $db->prepare('SELECT id, coupon_code FROM carts WHERE user_id = ? LIMIT 1');
                $u->execute([$userId]);
                $userCart = $u->fetch();

                $items = $db->prepare('SELECT product_id, variant_id, quantity FROM cart_items WHERE cart_id = ?');
                $items->execute([(int) $guestCart['id']]);

                $stockStmt = $db->prepare('SELECT stock FROM product_variants WHERE id = ?');
                $upsert = $db->prepare(
                    'INSERT INTO cart_items (cart_id, product_id, variant_id, quantity) VALUES (?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE quantity = LEAST(quantity + VALUES(quantity), ?)'
                );
                foreach ($items->fetchAll() as $it) {
                    $stockStmt->execute([(int) $it['variant_id']]);
                    $stock = (int) $stockStmt->fetchColumn();
                    $cap = $stock > 0 ? min($stock, 50) : 50;
                    $qty = max(1, min((int) $it['quantity'], $cap));
                    $upsert->execute([(int) $userCart['id'], (int) $it['product_id'], (int) $it['variant_id'], $qty, $cap]);
                }

                if (($userCart['coupon_code'] ?? null) === null && !empty($guestCart['coupon_code'])) {
                    $db->prepare('UPDATE carts SET coupon_code = ? WHERE id = ?')
                        ->execute([(string) $guestCart['coupon_code'], (int) $userCart['id']]);
                }
                $db->prepare('DELETE FROM carts WHERE id = ?')->execute([(int) $guestCart['id']]);
            }

            $db->prepare(
                'INSERT IGNORE INTO wishlists (user_id, guest_token, product_id)
                 SELECT ?, NULL, product_id FROM wishlists WHERE guest_token = ?'
            )->execute([$userId, $guest]);
            $db->prepare('DELETE FROM wishlists WHERE guest_token = ?')->execute([$guest]);
        });

        self::clearGuestCookie();
    }
}
