<?php
declare(strict_types=1);

use KNM\ActivityLogger;
use KNM\Auth;
use KNM\CartService;
use KNM\Csrf;
use KNM\Database;
use KNM\HttpException;
use KNM\Mailer;
use KNM\PricingService;
use KNM\RateLimiter;
use KNM\Response;
use KNM\Validator;

const RECENT_ORDER_COOKIE = 'knm_recent_order';

const ORDER_TRANSITIONS = [
    'Pending' => ['Confirmed', 'Cancelled'],
    'Confirmed' => ['Processing', 'Packed', 'Cancelled'],
    'Processing' => ['Packed', 'Cancelled'],
    'Packed' => ['Shipped', 'Cancelled'],
    'Shipped' => ['Out for Delivery', 'Delivered'],
    'Out for Delivery' => ['Delivered'],
    'Delivered' => ['Returned', 'Refunded'],
    'Returned' => ['Refunded'],
    'Cancelled' => [],
    'Refunded' => [],
];

const RETURN_TRANSITIONS = [
    'Requested' => ['Approved', 'Rejected'],
    'Approved' => ['Pickup Scheduled', 'Received', 'Rejected'],
    'Pickup Scheduled' => ['Received'],
    'Received' => ['Refunded', 'Exchanged'],
    'Rejected' => [],
    'Refunded' => [],
    'Exchanged' => [],
];

function setRecentOrderCookie(string $orderNumber): void
{
    $sig = hash_hmac('sha256', $orderNumber, Csrf::appKey());
    setcookie(RECENT_ORDER_COOKIE, $orderNumber . '.' . $sig, [
        'expires' => time() + 3600,
        'path' => '/',
        'secure' => Csrf::isHttpsRequest(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function hasRecentOrderAccess(string $orderNumber): bool
{
    $raw = $_COOKIE[RECENT_ORDER_COOKIE] ?? '';
    if (!is_string($raw) || !str_contains($raw, '.')) {
        return false;
    }
    [$num, $sig] = explode('.', $raw, 2);
    if ($num !== $orderNumber) {
        return false;
    }
    return hash_equals(hash_hmac('sha256', $orderNumber, Csrf::appKey()), $sig);
}

/**
 * Hydrates DB order rows with items, status timeline, shipment, payment, and return request.
 * @param array<int, array<string, mixed>> $rows
 * @return array<int, array<string, mixed>>
 */
function hydrateOrderRows(array $rows): array
{
    if ($rows === []) {
        return [];
    }
    $pdo = Database::pdo();
    $ids = array_map(static fn(array $r): int => (int) $r['id'], $rows);
    $ph = implode(',', array_fill(0, count($ids), '?'));

    // Items
    $itemStmt = $pdo->prepare(
        "SELECT oi.order_id, COALESCE(p.public_id, '') AS product_public_id,
                oi.variant_sku, oi.product_name, oi.image_url, oi.size, oi.colour,
                oi.unit_price, oi.original_price, oi.quantity, oi.line_total
         FROM order_items oi
         LEFT JOIN products p ON p.id = oi.product_id
         WHERE oi.order_id IN ({$ph})
         ORDER BY oi.id ASC"
    );
    $itemStmt->execute($ids);
    $itemsMap = [];
    foreach ($itemStmt->fetchAll() as $it) {
        $itemsMap[(int) $it['order_id']][] = [
            'productId' => (string) $it['product_public_id'],
            'variantSku' => (string) $it['variant_sku'],
            'name' => (string) $it['product_name'],
            'image' => (string) $it['image_url'],
            'size' => (string) $it['size'],
            'colour' => (string) $it['colour'],
            'unitPrice' => (float) $it['unit_price'],
            'originalPrice' => (float) $it['original_price'],
            'quantity' => (int) $it['quantity'],
            'lineTotal' => (float) $it['line_total'],
        ];
    }

    // Status History
    $histStmt = $pdo->prepare(
        "SELECT order_id, status, title, description, created_at
         FROM order_status_history
         WHERE order_id IN ({$ph})
         ORDER BY id ASC"
    );
    $histStmt->execute($ids);
    $histMap = [];
    foreach ($histStmt->fetchAll() as $h) {
        $histMap[(int) $h['order_id']][] = [
            'status' => (string) $h['status'],
            'title' => (string) $h['title'],
            'description' => (string) $h['description'],
            'timestamp' => toIsoUtc((string) $h['created_at']),
            'completed' => true,
        ];
    }

    // Shipments
    $shipStmt = $pdo->prepare("SELECT * FROM shipments WHERE order_id IN ({$ph})");
    $shipStmt->execute($ids);
    $shipMap = [];
    foreach ($shipStmt->fetchAll() as $s) {
        $shipMap[(int) $s['order_id']] = $s;
    }

    // Latest Payment
    $payStmt = $pdo->prepare("SELECT * FROM payments WHERE order_id IN ({$ph}) ORDER BY id DESC");
    $payStmt->execute($ids);
    $payMap = [];
    foreach ($payStmt->fetchAll() as $p) {
        $oid = (int) $p['order_id'];
        if (!isset($payMap[$oid])) {
            $payMap[$oid] = $p;
        }
    }

    // Latest Return Request + History
    $retStmt = $pdo->prepare("SELECT * FROM returns WHERE order_id IN ({$ph}) ORDER BY id DESC");
    $retStmt->execute($ids);
    $retMap = [];
    $retIds = [];
    foreach ($retStmt->fetchAll() as $r) {
        $oid = (int) $r['order_id'];
        if (!isset($retMap[$oid])) {
            $retMap[$oid] = $r;
            $retIds[] = (int) $r['id'];
        }
    }

    $retHistMap = [];
    if ($retIds !== []) {
        $rPh = implode(',', array_fill(0, count($retIds), '?'));
        $rhStmt = $pdo->prepare(
            "SELECT return_id, status, note, created_at FROM return_status_history
             WHERE return_id IN ({$rPh}) ORDER BY id ASC"
        );
        $rhStmt->execute($retIds);
        foreach ($rhStmt->fetchAll() as $rh) {
            $retHistMap[(int) $rh['return_id']][] = [
                'status' => (string) $rh['status'],
                'note' => $rh['note'] !== null ? (string) $rh['note'] : null,
                'timestamp' => toIsoUtc((string) $rh['created_at']),
            ];
        }
    }

    // Resolve user public_ids
    $userIds = array_values(array_unique(array_filter(array_map(static fn(array $r): int => (int) ($r['user_id'] ?? 0), $rows))));
    $userPubMap = [];
    if ($userIds !== []) {
        $uPh = implode(',', array_fill(0, count($userIds), '?'));
        $uStmt = $pdo->prepare("SELECT id, public_id FROM users WHERE id IN ({$uPh})");
        $uStmt->execute($userIds);
        foreach ($uStmt->fetchAll() as $u) {
            $userPubMap[(int) $u['id']] = (string) $u['public_id'];
        }
    }

    $out = [];
    foreach ($rows as $r) {
        $oid = (int) $r['id'];
        $ship = $shipMap[$oid] ?? null;
        $pay = $payMap[$oid] ?? null;
        $ret = $retMap[$oid] ?? null;

        $orderObj = [
            'id' => (string) $r['public_id'],
            'orderNumber' => (string) $r['order_number'],
            'createdAt' => toIsoUtc((string) $r['created_at']),
            'updatedAt' => toIsoUtc((string) $r['updated_at']),
            'customer' => [
                'name' => (string) $r['customer_name'],
                'mobile' => (string) $r['customer_mobile'],
                'email' => (string) $r['customer_email'],
            ],
            'shippingAddress' => [
                'fullName' => (string) $r['ship_full_name'],
                'mobile' => (string) $r['ship_mobile'],
                'houseFlat' => (string) $r['ship_house_flat'],
                'streetArea' => (string) $r['ship_street_area'],
                'landmark' => (string) $r['ship_landmark'],
                'city' => (string) $r['ship_city'],
                'district' => (string) $r['ship_district'],
                'state' => (string) $r['ship_state'],
                'pinCode' => (string) $r['ship_pin_code'],
                'country' => (string) $r['ship_country'],
                'formatted' => (string) $r['ship_formatted'],
            ],
            'items' => $itemsMap[$oid] ?? [],
            'subtotal' => (float) $r['subtotal'],
            'discount' => (float) $r['discount_amount'],
            'shippingCharge' => (float) $r['shipping_charge'],
            'total' => (float) $r['total_amount'],
            'paymentMethod' => (string) $r['payment_method'],
            'paymentStatus' => (string) $r['payment_status'],
            'status' => (string) $r['status'],
            'isSimulated' => false,
            'tracking' => [
                'courierName' => (string) ($ship['courier_name'] ?? 'Pending Assignment'),
                'awbNumber' => (string) ($ship['awb_number'] ?? ''),
                'pickupStatus' => (string) ($ship['pickup_status'] ?? 'Pending Dispatch'),
                'estimatedDelivery' => (string) ($ship['estimated_delivery'] ?? ''),
                'timeline' => $histMap[$oid] ?? [],
            ],
        ];

        if (!empty($r['user_id']) && isset($userPubMap[(int) $r['user_id']])) {
            $orderObj['customerId'] = $userPubMap[(int) $r['user_id']];
        }
        if (!empty($r['coupon_code'])) {
            $orderObj['couponCode'] = (string) $r['coupon_code'];
        } elseif (!empty($r['automatic_offer_code'])) {
            $orderObj['couponCode'] = (string) $r['automatic_offer_code'];
        }
        if (!empty($r['cancellation_reason'])) {
            $orderObj['cancellationReason'] = (string) $r['cancellation_reason'];
        }
        if (!empty($r['rejection_reason'])) {
            $orderObj['rejectionReason'] = (string) $r['rejection_reason'];
        }
        if ($ship) {
            if (!empty($ship['pickup_scheduled_at'])) {
                $orderObj['tracking']['pickupScheduledAt'] = toIsoUtc((string) $ship['pickup_scheduled_at']);
            }
            if (!empty($ship['label_generated_at'])) {
                $orderObj['tracking']['labelGeneratedAt'] = toIsoUtc((string) $ship['label_generated_at']);
            }
        }
        if ($pay) {
            if (!empty($pay['razorpay_payment_id'])) {
                $orderObj['transactionId'] = (string) $pay['razorpay_payment_id'];
            } elseif (!empty($pay['public_id'])) {
                $orderObj['transactionId'] = (string) $pay['public_id'];
            }
            if ($pay['refund_amount'] !== null && (float) $pay['refund_amount'] > 0) {
                $orderObj['refundDetails'] = [
                    'amount' => (float) $pay['refund_amount'],
                    'reason' => (string) ($pay['refund_reason'] ?? ''),
                    'refundedAt' => !empty($pay['refunded_at']) ? toIsoUtc((string) $pay['refunded_at']) : toIsoUtc((string) $pay['updated_at']),
                ];
            }
        }
        if ($ret) {
            $retId = (int) $ret['id'];
            $retObj = [
                'id' => (string) $ret['public_id'],
                'type' => (string) $ret['request_type'],
                'reason' => (string) $ret['reason'],
                'status' => (string) $ret['status'],
                'requestedAt' => toIsoUtc((string) $ret['requested_at']),
                'updatedAt' => toIsoUtc((string) $ret['updated_at']),
                'history' => $retHistMap[$retId] ?? [],
            ];
            if (!empty($ret['customer_notes'])) $retObj['notes'] = (string) $ret['customer_notes'];
            if (!empty($ret['admin_note'])) $retObj['adminNote'] = (string) $ret['admin_note'];
            if (!empty($ret['reverse_pickup_courier'])) $retObj['reversePickupCourier'] = (string) $ret['reverse_pickup_courier'];
            if (!empty($ret['reverse_pickup_awb'])) $retObj['reversePickupAwb'] = (string) $ret['reverse_pickup_awb'];
            if ($ret['refund_amount'] !== null) $retObj['refundAmount'] = (float) $ret['refund_amount'];
            $orderObj['returnRequest'] = $retObj;
        }

        $out[] = $orderObj;
    }
    return $out;
}

function findOrderByNumber(string $orderNumber): ?array
{
    $stmt = Database::pdo()->prepare('SELECT * FROM orders WHERE order_number = ? LIMIT 1');
    $stmt->execute([strtoupper(trim($orderNumber))]);
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }
    return hydrateOrderRows([$row])[0] ?? null;
}

function generateOrderNumber(\PDO $db): string
{
    $year = gmdate('Y');
    for ($attempt = 0; $attempt < 6; $attempt++) {
        $seq = str_pad((string) random_int(100000, 999999), 6, '0', STR_PAD_LEFT);
        $candidate = "KNM-{$year}-{$seq}";
        $chk = $db->prepare('SELECT 1 FROM orders WHERE order_number = ? LIMIT 1');
        $chk->execute([$candidate]);
        if (!$chk->fetch()) {
            return $candidate;
        }
    }
    return "KNM-{$year}-" . strtoupper(bin2hex(random_bytes(4)));
}

/**
 * Atomically transitions an order status, restoring variant stock on cancellation.
 */
function transitionOrderStatusTx(
    string $orderNumber,
    string $nextStatus,
    ?string $reason,
    bool $isRejection,
    ?array $admin
): array {
    $cleanNum = strtoupper(trim($orderNumber));

    $updatedNum = Database::transaction(function (\PDO $db) use ($cleanNum, $nextStatus, $reason, $isRejection, $admin): string {
        $stmt = $db->prepare('SELECT * FROM orders WHERE order_number = ? LIMIT 1 FOR UPDATE');
        $stmt->execute([$cleanNum]);
        $order = $stmt->fetch();
        if (!$order) {
            throw new HttpException('NOT_FOUND', 'Order not found.', 404);
        }

        $current = (string) $order['status'];
        $allowed = ORDER_TRANSITIONS[$current] ?? [];
        if ($nextStatus !== $current && !in_array($nextStatus, $allowed, true)) {
            throw new HttpException(
                'INVALID_TRANSITION',
                "Cannot change order status from {$current} to {$nextStatus}.",
                409
            );
        }

        $cleanReason = trim((string) ($reason ?? ''));
        if (($nextStatus === 'Cancelled' || $isRejection) && mb_strlen($cleanReason) < 4) {
            throw new HttpException(
                'REASON_REQUIRED',
                'A mandatory reason (at least 4 characters) is required to reject or cancel an order.',
                422,
                ['reason' => 'Mandatory reason required']
            );
        }

        $orderDbId = (int) $order['id'];
        $stockDeducted = (int) $order['stock_deducted'];

        // Restore variant stock atomically when cancelling an order whose stock was deducted
        if ($nextStatus === 'Cancelled' && $current !== 'Cancelled' && $stockDeducted === 1) {
            $oiStmt = $db->prepare('SELECT variant_id, variant_sku, quantity FROM order_items WHERE order_id = ?');
            $oiStmt->execute([$orderDbId]);
            $restoreById = $db->prepare('UPDATE product_variants SET stock = stock + ? WHERE id = ?');
            $restoreBySku = $db->prepare('UPDATE product_variants SET stock = stock + ? WHERE sku = ?');
            foreach ($oiStmt->fetchAll() as $it) {
                $qty = max(0, (int) $it['quantity']);
                if ($qty <= 0) continue;
                if (!empty($it['variant_id'])) {
                    $restoreById->execute([$qty, (int) $it['variant_id']]);
                } else {
                    $restoreBySku->execute([$qty, (string) $it['variant_sku']]);
                }
            }
            $stockDeducted = 0;
        }

        $cancelReason = $order['cancellation_reason'];
        $rejectReason = $order['rejection_reason'];
        if ($nextStatus === 'Cancelled') {
            $cancelReason = $cleanReason;
            if ($isRejection) {
                $rejectReason = $cleanReason;
            }
        }

        $paymentStatus = (string) $order['payment_status'];
        if ($nextStatus === 'Delivered' && $order['payment_method'] === 'COD') {
            $paymentStatus = 'Paid';
            $db->prepare("UPDATE payments SET status = 'cod_collected' WHERE order_id = ? AND gateway = 'cod'")
                ->execute([$orderDbId]);
        } elseif ($nextStatus === 'Refunded') {
            $paymentStatus = 'Refunded';
        }

        $db->prepare(
            'UPDATE orders SET status = ?, payment_status = ?, cancellation_reason = ?, rejection_reason = ?, stock_deducted = ?
             WHERE id = ?'
        )->execute([$nextStatus, $paymentStatus, $cancelReason, $rejectReason, $stockDeducted, $orderDbId]);

        $title = $isRejection
            ? 'Order Rejected'
            : match ($nextStatus) {
                'Confirmed' => 'Order Confirmed',
                'Processing' => 'Order in Processing',
                'Packed' => 'Order Packed',
                'Shipped' => 'Order Shipped',
                'Out for Delivery' => 'Out for Delivery',
                'Delivered' => 'Order Delivered',
                'Cancelled' => 'Order Cancelled',
                'Returned' => 'Order Returned',
                'Refunded' => 'Order Refunded',
                default => "Status: {$nextStatus}",
            };
        $desc = $cleanReason !== ''
            ? ($isRejection ? "Rejected: {$cleanReason}" : ($nextStatus === 'Cancelled' ? "Cancelled: {$cleanReason}. Stock restored." : $cleanReason))
            : "Order moved to {$nextStatus}.";

        $db->prepare(
            'INSERT INTO order_status_history (order_id, status, title, description, changed_by_admin_id)
             VALUES (?, ?, ?, ?, ?)'
        )->execute([$orderDbId, $nextStatus, $title, $desc, $admin['id'] ?? null]);

        if ($nextStatus === 'Shipped' || $nextStatus === 'Out for Delivery' || $nextStatus === 'Delivered') {
            $db->prepare('UPDATE shipments SET current_tracking_status = ? WHERE order_id = ?')
                ->execute([$nextStatus, $orderDbId]);
        }

        return $cleanNum;
    });

    if ($admin !== null) {
        ActivityLogger::log(
            $admin,
            'orders',
            $isRejection ? 'Rejected Order' : ($nextStatus === 'Cancelled' ? 'Cancelled Order' : 'Updated Order Status'),
            "{$updatedNum} -> {$nextStatus}" . ($reason ? " ({$reason})" : '')
        );
    }

    $fresh = findOrderByNumber($updatedNum);
    if (!$fresh) {
        throw new \RuntimeException('Failed to reload updated order.');
    }

    Mailer::queueAndTrySend(
        'order_status_' . strtolower(str_replace(' ', '_', $nextStatus)),
        (string) $fresh['customer']['email'],
        "Order {$updatedNum} — {$nextStatus}",
        "Hi {$fresh['customer']['name']},\n\nYour order {$updatedNum} is now {$nextStatus}." . ($reason ? "\nNote: {$reason}" : '') . "\n\nKids N Mom"
    );

    return $fresh;
}

// ============================================================================
// STOREFRONT & CUSTOMER ORDER ENDPOINTS (/api/v1/orders*)
// ============================================================================

function handlePublicOrderRoutes(string $method, string $subPath): never
{
    $trimmed = trim($subPath, '/');
    $parts = $trimmed === '' ? [] : explode('/', $trimmed);

    // GET /api/v1/orders/my  (signed-in customer's own orders ONLY)
    if ($method === 'GET' && $trimmed === 'my') {
        $session = Auth::requireCustomer();
        $stmt = Database::pdo()->prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC');
        $stmt->execute([(int) $session['user']['id']]);
        Response::ok(['orders' => hydrateOrderRows($stmt->fetchAll())]);
    }

    // POST /api/v1/orders/track  (orderNumber + mobile or email, rate-limited)
    if ($method === 'POST' && $trimmed === 'track') {
        verifyStorefrontCsrf();
        RateLimiter::checkAndHit('order_track', RateLimiter::clientIp(), 15, 600);

        $body = Response::jsonBody();
        $ordNum = strtoupper(Validator::cleanString($body['orderNumber'] ?? '', 40));
        $contact = trim((string) ($body['contact'] ?? ''));

        if ($ordNum === '' || $contact === '') {
            Validator::assertValid(['orderNumber' => 'Enter both your Order Number and Mobile/Email.']);
        }

        $stmt = Database::pdo()->prepare('SELECT * FROM orders WHERE order_number = ? LIMIT 1');
        $stmt->execute([$ordNum]);
        $row = $stmt->fetch();
        if (!$row) {
            Response::error('NOT_FOUND', 'No order matches that order number and contact.', 404);
        }

        $contactLower = strtolower($contact);
        $contactDigits = preg_replace('/\D+/', '', $contact) ?? '';
        $custMobileDigits = preg_replace('/\D+/', '', (string) $row['customer_mobile']) ?? '';
        $shipMobileDigits = preg_replace('/\D+/', '', (string) $row['ship_mobile']) ?? '';

        $emailMatch = strtolower((string) $row['customer_email']) === $contactLower;
        $mobileMatch = strlen($contactDigits) >= 10 && (
            str_ends_with($custMobileDigits, substr($contactDigits, -10)) ||
            str_ends_with($shipMobileDigits, substr($contactDigits, -10))
        );

        if (!$emailMatch && !$mobileMatch) {
            Response::error('NOT_FOUND', 'No order matches that order number and contact.', 404);
        }

        Response::ok(['order' => hydrateOrderRows([$row])[0]]);
    }

    // POST /api/v1/orders  (create real order inside transaction with row locks)
    if ($method === 'POST' && $trimmed === '') {
        verifyStorefrontCsrf();
        RateLimiter::checkAndHit('order_create', RateLimiter::clientIp(), 15, 900);

        $body = Response::jsonBody();
        $cust = is_array($body['customer'] ?? null) ? $body['customer'] : [];
        $addrIn = is_array($body['shippingAddress'] ?? null) ? $body['shippingAddress'] : [];
        $paymentMethod = (string) ($body['paymentMethod'] ?? '');

        $custName = Validator::cleanString($cust['name'] ?? $addrIn['fullName'] ?? '', 120);
        $custEmail = Validator::email($cust['email'] ?? '');
        $custMobile = Validator::indianMobile($cust['mobile'] ?? $addrIn['mobile'] ?? '');

        $addr = validateAddressInput(array_merge($addrIn, [
            'fullName' => $addrIn['fullName'] ?? $custName,
            'mobile' => $addrIn['mobile'] ?? ($custMobile ?? ''),
        ]));

        $e = [];
        if (mb_strlen($custName) < 2) $e['customer.name'] = 'Enter your full name.';
        if ($custEmail === null) $e['customer.email'] = 'Enter a valid email address.';
        if ($custMobile === null) $e['customer.mobile'] = 'Enter a valid 10-digit mobile number.';
        if (!in_array($paymentMethod, ['UPI', 'Card', 'Net Banking', 'COD'], true)) {
            $e['paymentMethod'] = 'Select a valid payment method.';
        }
        Validator::assertValid($e, 'Please check your checkout details.');

        // Check payment method enabled in settings
        $setRow = Database::pdo()->query(
            'SELECT cod_enabled, online_payments_enabled, payment_methods_json, gst_rate_percent, estimated_delivery_text
             FROM settings WHERE id = 1 LIMIT 1'
        )->fetch();
        if ($setRow) {
            $pmFlags = json_decode((string) ($setRow['payment_methods_json'] ?? 'null'), true);
            $methodMap = ['UPI' => 'upi', 'Card' => 'card', 'Net Banking' => 'netBanking', 'COD' => 'cod'];
            $k = $methodMap[$paymentMethod];
            $enabled = is_array($pmFlags) && array_key_exists($k, $pmFlags)
                ? (bool) $pmFlags[$k]
                : ($paymentMethod === 'COD' ? (bool) $setRow['cod_enabled'] : (bool) $setRow['online_payments_enabled']);
            if (!$enabled) {
                throw new HttpException('PAYMENT_METHOD_DISABLED', "{$paymentMethod} is currently unavailable.", 422);
            }
        }
        $gstRate = (float) ($setRow['gst_rate_percent'] ?? 5.0);
        $estDelivery = (string) ($setRow['estimated_delivery_text'] ?? '3-6 business days');

        $owner = CartService::owner(false);
        $cartId = CartService::findCartId($owner, false);
        if ($cartId === null) {
            throw new HttpException('EMPTY_CART', 'Your shopping bag is empty.', 422);
        }

        $orderNumber = Database::transaction(function (\PDO $db) use (
            $cartId,
            $owner,
            $body,
            $custName,
            $custEmail,
            $custMobile,
            $addr,
            $paymentMethod,
            $gstRate,
            $estDelivery
        ): string {
            $lines = CartService::loadLines($cartId);
            if ($lines === []) {
                throw new HttpException('EMPTY_CART', 'Your shopping bag is empty.', 422);
            }

            $cStmt = $db->prepare('SELECT coupon_code FROM carts WHERE id = ? FOR UPDATE');
            $cStmt->execute([$cartId]);
            $storedCoupon = $cStmt->fetchColumn();
            $couponCode = isset($body['couponCode']) && is_string($body['couponCode']) && trim($body['couponCode']) !== ''
                ? strtoupper(trim($body['couponCode']))
                : (($storedCoupon && is_string($storedCoupon)) ? $storedCoupon : null);

            $quote = PricingService::quote($lines, $couponCode, $owner['userId']);
            if ($quote['hasStockIssue']) {
                throw new HttpException('STOCK_ISSUE', 'One or more items in your bag are out of stock or exceed available stock.', 409);
            }
            if ($couponCode !== null && $quote['coupon'] === null) {
                throw new HttpException('COUPON_INVALID', (string) ($quote['couponError'] ?? 'Coupon is no longer valid.'), 422);
            }

            $lockVar = $db->prepare(
                'SELECT pv.id, pv.product_id, pv.stock, p.enabled AS p_enabled, c.enabled AS c_enabled
                 FROM product_variants pv
                 INNER JOIN products p ON p.id = pv.product_id
                 INNER JOIN categories c ON c.id = p.category_id
                 WHERE pv.sku = ? LIMIT 1 FOR UPDATE'
            );
            $decVar = $db->prepare('UPDATE product_variants SET stock = stock - ? WHERE id = ?');

            $lockedItems = [];
            foreach ($quote['items'] as $it) {
                $lockVar->execute([$it['variantSku']]);
                $vRow = $lockVar->fetch();
                if (!$vRow || (int) $vRow['p_enabled'] !== 1 || (int) $vRow['c_enabled'] !== 1) {
                    throw new HttpException('UNAVAILABLE', "{$it['name']} is no longer available.", 409);
                }
                if ((int) $vRow['stock'] < (int) $it['quantity']) {
                    throw new HttpException(
                        'INSUFFICIENT_STOCK',
                        "Only {$vRow['stock']} left in stock for {$it['name']} ({$it['colour']}, {$it['size']}).",
                        409
                    );
                }
                $decVar->execute([(int) $it['quantity'], (int) $vRow['id']]);
                $lockedItems[] = array_merge($it, [
                    'product_db_id' => (int) $vRow['product_id'],
                    'variant_db_id' => (int) $vRow['id'],
                ]);
            }

            $ordNum = generateOrderNumber($db);
            $ordPubId = Database::uuid();
            $formattedAddr = formatAddressLine($addr);
            $taxable = $gstRate > 0 ? round($quote['discountedSubtotal'] / (1 + $gstRate / 100), 2) : $quote['discountedSubtotal'];
            $taxAmount = round(max(0.0, $quote['discountedSubtotal'] - $taxable), 2);

            $paymentStatus = $paymentMethod === 'COD' ? 'COD - Payable on Delivery' : 'Pending';
            $appliedCouponCode = $quote['discountSource'] === 'coupon' ? $quote['couponCode'] : null;
            $autoOfferCode = $quote['discountSource'] === 'offer' && $quote['offer'] ? (string) $quote['offer']['code'] : null;

            $db->prepare(
                'INSERT INTO orders (
                    public_id, order_number, user_id, customer_name, customer_mobile, customer_email,
                    ship_full_name, ship_mobile, ship_house_flat, ship_street_area, ship_landmark,
                    ship_city, ship_district, ship_state, ship_pin_code, ship_country, ship_formatted,
                    subtotal, discount_amount, coupon_code, automatic_offer_code, shipping_charge, tax_amount, total_amount,
                    payment_method, payment_status, status, stock_deducted
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)'
            )->execute([
                $ordPubId, $ordNum, $owner['userId'], $custName, $custMobile, $custEmail,
                $addr['full_name'], $addr['mobile'], $addr['house_flat'], $addr['street_area'], $addr['landmark'],
                $addr['city'], $addr['district'], $addr['state'], $addr['pin_code'], $addr['country'], $formattedAddr,
                $quote['subtotal'], $quote['discount'], $appliedCouponCode, $autoOfferCode, $quote['shippingCharge'],
                $taxAmount, $quote['total'], $paymentMethod, $paymentStatus, 'Pending',
            ]);
            $orderDbId = (int) $db->lastInsertId();

            $insItem = $db->prepare(
                'INSERT INTO order_items (order_id, product_id, variant_id, variant_sku, product_name, image_url,
                                          size, colour, unit_price, original_price, quantity, line_total)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            foreach ($lockedItems as $li) {
                $insItem->execute([
                    $orderDbId, $li['product_db_id'], $li['variant_db_id'], $li['variantSku'], $li['name'],
                    $li['image'], $li['size'], $li['colour'], $li['unitPrice'], $li['originalPrice'],
                    $li['quantity'], $li['lineTotal'],
                ]);
            }

            $codeToCredit = $appliedCouponCode ?? $autoOfferCode;
            if ($codeToCredit !== null && $quote['discount'] > 0) {
                $cLookup = $db->prepare('SELECT id FROM coupons WHERE code = ? LIMIT 1 FOR UPDATE');
                $cLookup->execute([$codeToCredit]);
                $cid = $cLookup->fetchColumn();
                if ($cid !== false) {
                    $db->prepare('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?')->execute([(int) $cid]);
                    $db->prepare(
                        'INSERT IGNORE INTO coupon_redemptions (coupon_id, order_id, user_id, customer_email, discount_amount)
                         VALUES (?, ?, ?, ?, ?)'
                    )->execute([(int) $cid, $orderDbId, $owner['userId'], $custEmail, $quote['discount']]);
                }
            }

            $histDesc = $paymentMethod === 'COD'
                ? 'Cash on Delivery order placed — pending confirmation.'
                : 'Order placed — payment pending verification.';
            $db->prepare(
                'INSERT INTO order_status_history (order_id, status, title, description) VALUES (?, ?, ?, ?)'
            )->execute([$orderDbId, 'Pending', 'Order Placed', $histDesc]);

            $db->prepare(
                'INSERT INTO payments (public_id, order_id, gateway, method, amount, currency, status)
                 VALUES (?, ?, ?, ?, ?, ?, ?)'
            )->execute([
                Database::uuid(),
                $orderDbId,
                $paymentMethod === 'COD' ? 'cod' : 'razorpay',
                $paymentMethod,
                $quote['total'],
                'INR',
                $paymentMethod === 'COD' ? 'cod_pending' : 'created',
            ]);

            $db->prepare(
                'INSERT INTO shipments (public_id, order_id, courier_name, awb_number, pickup_status, estimated_delivery)
                 VALUES (?, ?, ?, ?, ?, ?)'
            )->execute([Database::uuid(), $orderDbId, 'Pending Assignment', '', 'Pending Dispatch', $estDelivery]);

            $db->prepare('DELETE FROM cart_items WHERE cart_id = ?')->execute([$cartId]);
            $db->prepare('UPDATE carts SET coupon_code = NULL WHERE id = ?')->execute([$cartId]);

            return $ordNum;
        });

        setRecentOrderCookie($orderNumber);
        $created = findOrderByNumber($orderNumber);

        if ($created) {
            Mailer::queueAndTrySend(
                'order_placed',
                (string) $created['customer']['email'],
                "Order Received — {$orderNumber}",
                "Hi {$created['customer']['name']},\n\nThank you for shopping with Kids N Mom! Your order {$orderNumber} for ₹{$created['total']} has been placed.\nStatus: {$created['status']} ({$created['paymentStatus']}).\n\nKids N Mom"
            );
        }

        Response::ok(['order' => $created], 201);
    }

    // POST /api/v1/orders/{orderNumber}/cancel  (customer self-cancellation)
    if ($method === 'POST' && count($parts) === 2 && $parts[1] === 'cancel') {
        $session = Auth::requireCustomer();
        Csrf::verify($session['csrfToken']);
        $ordNum = strtoupper(urldecode($parts[0]));

        $own = Database::pdo()->prepare('SELECT user_id, status FROM orders WHERE order_number = ? LIMIT 1');
        $own->execute([$ordNum]);
        $row = $own->fetch();
        if (!$row || (int) ($row['user_id'] ?? 0) !== (int) $session['user']['id']) {
            Response::error('NOT_FOUND', 'Order not found.', 404);
        }
        if (!in_array((string) $row['status'], ['Pending', 'Confirmed', 'Processing', 'Packed'], true)) {
            throw new HttpException('CANNOT_CANCEL', 'This order has already been dispatched and cannot be cancelled.', 409);
        }

        $body = Response::jsonBody();
        $reason = Validator::cleanString($body['reason'] ?? '', 400);
        $updated = transitionOrderStatusTx($ordNum, 'Cancelled', $reason, false, null);
        Response::ok(['order' => $updated]);
    }

    // POST /api/v1/orders/{orderNumber}/returns  (customer return / exchange request)
    if ($method === 'POST' && count($parts) === 2 && $parts[1] === 'returns') {
        $session = Auth::requireCustomer();
        Csrf::verify($session['csrfToken']);
        $ordNum = strtoupper(urldecode($parts[0]));

        $pdo = Database::pdo();
        $own = $pdo->prepare('SELECT id, user_id, status FROM orders WHERE order_number = ? LIMIT 1');
        $own->execute([$ordNum]);
        $orderRow = $own->fetch();
        if (!$orderRow || (int) ($orderRow['user_id'] ?? 0) !== (int) $session['user']['id']) {
            Response::error('NOT_FOUND', 'Order not found.', 404);
        }
        if ((string) $orderRow['status'] !== 'Delivered') {
            throw new HttpException('NOT_ELIGIBLE', 'Returns and exchanges can only be requested for delivered orders.', 409);
        }

        $exists = $pdo->prepare('SELECT id FROM returns WHERE order_id = ? LIMIT 1');
        $exists->execute([(int) $orderRow['id']]);
        if ($exists->fetch()) {
            throw new HttpException('DUPLICATE_RETURN', 'A return or exchange request already exists for this order.', 409);
        }

        $body = Response::jsonBody();
        $type = (string) ($body['type'] ?? '');
        $reason = Validator::cleanString($body['reason'] ?? '', 300);
        $notes = Validator::cleanString($body['notes'] ?? '', 1000);

        $e = [];
        if (!in_array($type, ['Return', 'Size Exchange', 'Product Exchange'], true)) {
            $e['type'] = 'Choose Return, Size Exchange, or Product Exchange.';
        }
        if (mb_strlen($reason) < 4) {
            $e['reason'] = 'Please enter a brief reason (at least 4 characters).';
        }
        Validator::assertValid($e);

        Database::transaction(function (\PDO $db) use ($orderRow, $type, $reason, $notes): void {
            $db->prepare(
                "INSERT INTO returns (public_id, order_id, request_type, reason, customer_notes, status)
                 VALUES (?, ?, ?, ?, ?, 'Requested')"
            )->execute([Database::uuid(), (int) $orderRow['id'], $type, $reason, $notes !== '' ? $notes : null]);
            $retId = (int) $db->lastInsertId();

            $db->prepare(
                "INSERT INTO return_status_history (return_id, status, note) VALUES (?, 'Requested', ?)"
            )->execute([$retId, $reason]);
        });

        Response::ok(['order' => findOrderByNumber($ordNum)], 201);
    }

    // GET /api/v1/orders/{orderNumber}  (owner or signed recent-order guest cookie ONLY)
    if ($method === 'GET' && count($parts) === 1 && $parts[0] !== '') {
        $ordNum = strtoupper(urldecode($parts[0]));
        $stmt = Database::pdo()->prepare('SELECT * FROM orders WHERE order_number = ? LIMIT 1');
        $stmt->execute([$ordNum]);
        $row = $stmt->fetch();
        if (!$row) {
            Response::error('NOT_FOUND', 'Order not found.', 404);
        }

        $session = Auth::currentCustomerSession();
        $isOwner = $session !== null && (int) ($row['user_id'] ?? 0) === (int) $session['user']['id'];
        if (!$isOwner && !hasRecentOrderAccess($ordNum)) {
            Response::error('FORBIDDEN', 'You do not have access to view this order.', 403);
        }

        Response::ok(['order' => hydrateOrderRows([$row])[0]]);
    }

    Response::error('NOT_FOUND', 'Order endpoint not found.', 404);
}

// ============================================================================
// ADMIN ORDERS & RETURNS ENDPOINTS (/api/v1/admin/orders*, /api/v1/admin/returns*)
// ============================================================================

function queryFilteredAdminOrders(): array
{
    $where = [];
    $params = [];

    if (!empty($_GET['search'])) {
        $q = '%' . strtolower(trim((string) $_GET['search'])) . '%';
        $where[] = '(LOWER(order_number) LIKE ? OR LOWER(customer_name) LIKE ? OR LOWER(customer_mobile) LIKE ? OR LOWER(customer_email) LIKE ?)';
        array_push($params, $q, $q, $q, $q);
    }
    if (!empty($_GET['status']) && $_GET['status'] !== 'all') {
        $where[] = 'status = ?';
        $params[] = (string) $_GET['status'];
    }
    if (!empty($_GET['paymentMethod']) && $_GET['paymentMethod'] !== 'all') {
        $where[] = 'payment_method = ?';
        $params[] = (string) $_GET['paymentMethod'];
    }
    if (!empty($_GET['dateFrom'])) {
        $where[] = 'DATE(created_at) >= ?';
        $params[] = (string) $_GET['dateFrom'];
    }
    if (!empty($_GET['dateTo'])) {
        $where[] = 'DATE(created_at) <= ?';
        $params[] = (string) $_GET['dateTo'];
    }

    $whereSql = $where !== [] ? 'WHERE ' . implode(' AND ', $where) : '';
    $limit = max(1, min(500, (int) ($_GET['limit'] ?? 200)));
    $stmt = Database::pdo()->prepare("SELECT * FROM orders {$whereSql} ORDER BY id DESC LIMIT {$limit}");
    $stmt->execute($params);
    return hydrateOrderRows($stmt->fetchAll());
}

function handleAdminOrderRoutes(string $method, string $subPath, array $admin): never
{
    $trimmed = trim($subPath, '/');
    $parts = $trimmed === '' ? [] : explode('/', $trimmed);

    // GET /api/v1/admin/orders/export.csv
    if ($method === 'GET' && $trimmed === 'export.csv') {
        $orders = queryFilteredAdminOrders();
        ActivityLogger::log($admin, 'orders', 'Exported Orders CSV', count($orders) . ' orders');

        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="kids-n-mom-orders-' . gmdate('Y-m-d') . '.csv"');
        $out = fopen('php://output', 'w');
        if ($out !== false) {
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, [
                'Order Number', 'Date', 'Status', 'Customer Name', 'Mobile', 'Email',
                'Complete Address', 'Payment Method', 'Payment Status', 'Subtotal', 'Discount', 'Shipping', 'Total', 'AWB',
            ]);
            foreach ($orders as $o) {
                fputcsv($out, [
                    sanitizeCsvCell($o['orderNumber']),
                    substr((string) $o['createdAt'], 0, 10),
                    $o['status'],
                    sanitizeCsvCell($o['customer']['name']),
                    sanitizeCsvCell($o['customer']['mobile']),
                    sanitizeCsvCell($o['customer']['email']),
                    sanitizeCsvCell($o['shippingAddress']['formatted']),
                    $o['paymentMethod'],
                    $o['paymentStatus'],
                    $o['subtotal'],
                    $o['discount'],
                    $o['shippingCharge'],
                    $o['total'],
                    sanitizeCsvCell($o['tracking']['awbNumber']),
                ]);
            }
            fclose($out);
        }
        exit;
    }

    // GET /api/v1/admin/orders
    if ($method === 'GET' && $trimmed === '') {
        Response::ok(['orders' => queryFilteredAdminOrders()]);
    }

    // GET /api/v1/admin/orders/{orderNumber}/documents  (invoice, packing slip, shipping label)
    if ($method === 'GET' && count($parts) === 2 && $parts[1] === 'documents') {
        $ordNum = strtoupper(urldecode($parts[0]));
        $order = findOrderByNumber($ordNum);
        if (!$order) {
            Response::error('NOT_FOUND', 'Order not found.', 404);
        }

        $s = Database::pdo()->query(
            'SELECT brand_name, address, contact_phone, contact_email, gstin, gst_rate_percent, hsn_code, currency_symbol
             FROM settings WHERE id = 1 LIMIT 1'
        )->fetch() ?: [];

        $gstRate = (float) ($s['gst_rate_percent'] ?? 5.0);
        $taxBase = max(0.0, (float) $order['subtotal'] - (float) $order['discount']);
        $taxable = $gstRate > 0 ? round($taxBase / (1 + $gstRate / 100), 2) : $taxBase;
        $gstTotal = round(max(0.0, $taxBase - $taxable), 2);
        $cgst = round($gstTotal / 2, 2);
        $sgst = round($gstTotal - $cgst, 2);

        Response::ok([
            'order' => $order,
            'seller' => [
                'brandName' => (string) ($s['brand_name'] ?? 'Kids N Mom'),
                'address' => (string) ($s['address'] ?? ''),
                'contactPhone' => (string) ($s['contact_phone'] ?? ''),
                'contactEmail' => (string) ($s['contact_email'] ?? ''),
                'gstin' => (string) ($s['gstin'] ?? ''),
                'gstRatePercent' => $gstRate,
                'hsnCode' => (string) ($s['hsn_code'] ?? ''),
                'currencySymbol' => (string) ($s['currency_symbol'] ?? '₹'),
            ],
            'taxBreakup' => [
                'gstRatePercent' => $gstRate,
                'halfGstRatePercent' => round($gstRate / 2, 2),
                'taxableValue' => $taxable,
                'cgst' => $cgst,
                'sgst' => $sgst,
                'gstTotal' => $gstTotal,
            ],
        ]);
    }

    // PATCH /api/v1/admin/orders/{orderNumber}/status
    if (($method === 'PATCH' || $method === 'PUT') && count($parts) === 2 && $parts[1] === 'status') {
        $ordNum = strtoupper(urldecode($parts[0]));
        $body = Response::jsonBody();
        $nextStatus = (string) ($body['status'] ?? '');
        $reason = isset($body['reason']) ? (string) $body['reason'] : (isset($body['rejectionReason']) ? (string) $body['rejectionReason'] : null);
        $isRejection = !empty($body['isRejection']) || !empty($body['rejectionReason']);

        if (!array_key_exists($nextStatus, ORDER_TRANSITIONS)) {
            throw new HttpException('VALIDATION_ERROR', 'Invalid order status.', 422);
        }

        $updated = transitionOrderStatusTx($ordNum, $nextStatus, $reason, $isRejection, $admin);
        Response::ok(['order' => $updated]);
    }

    // GET /api/v1/admin/orders/{orderNumber}
    if ($method === 'GET' && count($parts) === 1 && $parts[0] !== '') {
        $order = findOrderByNumber(urldecode($parts[0]));
        if (!$order) {
            Response::error('NOT_FOUND', 'Order not found.', 404);
        }
        Response::ok(['order' => $order]);
    }

    Response::error('NOT_FOUND', 'Admin order endpoint not found.', 404);
}

function handleAdminReturnRoutes(string $method, string $subPath, array $admin): never
{
    $trimmed = trim($subPath, '/');
    $pdo = Database::pdo();

    // GET /api/v1/admin/returns
    if ($method === 'GET' && $trimmed === '') {
        $stmt = $pdo->query(
            "SELECT DISTINCT o.* FROM orders o
             LEFT JOIN returns r ON r.order_id = o.id
             WHERE r.id IS NOT NULL OR o.status = 'Cancelled'
             ORDER BY o.id DESC LIMIT 200"
        );
        Response::ok(['orders' => hydrateOrderRows($stmt->fetchAll())]);
    }

    // PATCH /api/v1/admin/returns/{orderNumber}
    if (($method === 'PATCH' || $method === 'PUT') && $trimmed !== '' && !str_contains($trimmed, '/')) {
        $ordNum = strtoupper(urldecode($trimmed));
        $body = Response::jsonBody();
        $nextStatus = (string) ($body['status'] ?? '');
        $adminNote = Validator::cleanString($body['adminNote'] ?? '', 500);
        $courier = Validator::cleanString($body['reversePickupCourier'] ?? '', 120);
        $awb = Validator::cleanString($body['reversePickupAwb'] ?? '', 80);
        $refundRaw = $body['refundAmount'] ?? null;

        if (!array_key_exists($nextStatus, RETURN_TRANSITIONS)) {
            throw new HttpException('VALIDATION_ERROR', 'Invalid return status.', 422);
        }

        Database::transaction(function (\PDO $db) use ($ordNum, $nextStatus, $adminNote, $courier, $awb, $refundRaw, $admin): void {
            $stmt = $db->prepare(
                'SELECT r.*, o.id AS ord_id, o.total_amount, o.status AS ord_status
                 FROM returns r
                 INNER JOIN orders o ON o.id = r.order_id
                 WHERE o.order_number = ?
                 ORDER BY r.id DESC LIMIT 1 FOR UPDATE'
            );
            $stmt->execute([$ordNum]);
            $ret = $stmt->fetch();
            if (!$ret) {
                throw new HttpException('NOT_FOUND', 'Return request not found for this order.', 404);
            }

            $current = (string) $ret['status'];
            $allowed = RETURN_TRANSITIONS[$current] ?? [];
            if ($nextStatus !== $current && !in_array($nextStatus, $allowed, true)) {
                throw new HttpException('INVALID_TRANSITION', "Cannot transition return from {$current} to {$nextStatus}.", 409);
            }

            $nextCourier = $courier !== '' ? $courier : ($ret['reverse_pickup_courier'] ?? ($nextStatus === 'Pickup Scheduled' ? 'Pending Courier' : null));
            $nextAwb = $awb !== '' ? $awb : ($ret['reverse_pickup_awb'] ?? null);
            $refundAmt = ($nextStatus === 'Refunded' && is_numeric($refundRaw))
                ? min((float) $ret['total_amount'], max(0.0, round((float) $refundRaw, 2)))
                : ($ret['refund_amount'] !== null ? (float) $ret['refund_amount'] : null);

            $db->prepare(
                'UPDATE returns SET status = ?, admin_note = ?, reverse_pickup_courier = ?, reverse_pickup_awb = ?, refund_amount = ?
                 WHERE id = ?'
            )->execute([
                $nextStatus,
                $adminNote !== '' ? $adminNote : $ret['admin_note'],
                $nextCourier,
                $nextAwb,
                $refundAmt,
                (int) $ret['id'],
            ]);

            $db->prepare(
                'INSERT INTO return_status_history (return_id, status, note, changed_by_admin_id) VALUES (?, ?, ?, ?)'
            )->execute([(int) $ret['id'], $nextStatus, $adminNote !== '' ? $adminNote : null, $admin['id'] ?? null]);

            $orderDbId = (int) $ret['ord_id'];
            if ($nextStatus === 'Received' && $ret['ord_status'] === 'Delivered') {
                $db->prepare("UPDATE orders SET status = 'Returned' WHERE id = ?")->execute([$orderDbId]);
                $db->prepare(
                    "INSERT INTO order_status_history (order_id, status, title, description, changed_by_admin_id)
                     VALUES (?, 'Returned', 'Return Received', ?, ?)"
                )->execute([$orderDbId, $adminNote !== '' ? $adminNote : 'Returned item received at warehouse.', $admin['id'] ?? null]);
            } elseif ($nextStatus === 'Refunded') {
                $db->prepare("UPDATE orders SET status = 'Refunded', payment_status = 'Refunded' WHERE id = ?")->execute([$orderDbId]);
                $db->prepare(
                    "UPDATE payments SET status = 'refunded', refund_amount = ?, refund_reason = ?, refunded_at = ? WHERE order_id = ?"
                )->execute([$refundAmt ?? (float) $ret['total_amount'], $adminNote !== '' ? $adminNote : 'Return refunded', gmdate('Y-m-d H:i:s'), $orderDbId]);
                $db->prepare(
                    "INSERT INTO order_status_history (order_id, status, title, description, changed_by_admin_id)
                     VALUES (?, 'Refunded', 'Refund Processed', ?, ?)"
                )->execute([$orderDbId, $adminNote !== '' ? $adminNote : 'Refund completed for return.', $admin['id'] ?? null]);
            }
        });

        ActivityLogger::log($admin, 'orders', "Return/Exchange -> {$nextStatus}", $ordNum . ($adminNote ? " ({$adminNote})" : ''));

        $updated = findOrderByNumber($ordNum);
        if ($updated) {
            Mailer::queueAndTrySend(
                'return_' . strtolower(str_replace(' ', '_', $nextStatus)),
                (string) $updated['customer']['email'],
                "Return Update for {$ordNum} — {$nextStatus}",
                "Hi {$updated['customer']['name']},\n\nYour return/exchange request for order {$ordNum} is now {$nextStatus}." . ($adminNote ? "\nNote: {$adminNote}" : '') . "\n\nKids N Mom"
            );
        }

        Response::ok(['order' => $updated]);
    }

    Response::error('NOT_FOUND', 'Admin returns endpoint not found.', 404);
}
