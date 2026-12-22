<?php
declare(strict_types=1);

use KNM\ActivityLogger;
use KNM\Database;
use KNM\Response;

function customerIso(?string $dt): string
{
    if ($dt === null || trim($dt) === '') {
        return gmdate('Y-m-d\TH:i:s\Z');
    }
    $ts = strtotime($dt . ' UTC');
    return $ts === false ? $dt : gmdate('Y-m-d\TH:i:s\Z', $ts);
}

/**
 * Builds combined summaries for registered users and guest checkout buyers
 * directly from MySQL tables (users, addresses, orders).
 *
 * @return array<int, array<string, mixed>>
 */
function buildAdminCustomerSummaries(): array
{
    $pdo = Database::pdo();

    // 1. Registered users
    $userRows = $pdo->query(
        'SELECT id, public_id, name, email, mobile, active, created_at, last_login_at
         FROM users
         ORDER BY id DESC'
    )->fetchAll();

    // 2. Saved addresses for registered users
    $addrRows = $pdo->query(
        'SELECT public_id, user_id, label, full_name, mobile, house_flat, street_area,
                landmark, city, district, state, pin_code, country, formatted_address, is_default
         FROM addresses
         ORDER BY is_default DESC, id DESC'
    )->fetchAll();

    $addressesByUserId = [];
    foreach ($addrRows as $a) {
        $uid = (int) $a['user_id'];
        $addressesByUserId[$uid][] = [
            'id' => (string) $a['public_id'],
            'label' => $a['label'] !== null ? (string) $a['label'] : '',
            'fullName' => (string) $a['full_name'],
            'mobile' => (string) $a['mobile'],
            'houseFlat' => (string) $a['house_flat'],
            'streetArea' => (string) $a['street_area'],
            'landmark' => (string) $a['landmark'],
            'city' => (string) $a['city'],
            'district' => (string) $a['district'],
            'state' => (string) $a['state'],
            'pinCode' => (string) $a['pin_code'],
            'country' => (string) $a['country'],
            'formatted' => (string) $a['formatted_address'],
            'isDefault' => ((int) $a['is_default']) === 1,
        ];
    }

    // 3. Build registered summaries indexed by internal user id and lowercase email
    $summaries = [];
    $keyByUserId = [];
    $keyByEmail = [];

    foreach ($userRows as $u) {
        $uid = (int) $u['id'];
        $pubId = (string) $u['public_id'];
        $email = (string) $u['email'];
        $emailKey = strtolower(trim($email));
        $savedAddrs = $addressesByUserId[$uid] ?? [];
        $primaryAddr = $savedAddrs[0]['formatted'] ?? '';

        $summaries[$pubId] = [
            'id' => $pubId,
            'name' => (string) $u['name'],
            'email' => $email,
            'mobile' => (string) $u['mobile'],
            'isRegistered' => true,
            'active' => ((int) $u['active']) === 1,
            'orderCount' => 0,
            'totalSpent' => 0.0,
            'primaryAddress' => $primaryAddr,
            'addresses' => $savedAddrs,
            'orders' => [],
            'createdAt' => customerIso($u['created_at'] !== null ? (string) $u['created_at'] : null),
            'lastLoginAt' => $u['last_login_at'] !== null ? customerIso((string) $u['last_login_at']) : null,
        ];

        $keyByUserId[$uid] = $pubId;
        if ($emailKey !== '') {
            $keyByEmail[$emailKey] = $pubId;
        }
    }

    // 4. Orders hydrated via existing orders.php helper
    $orderRows = $pdo->query('SELECT * FROM orders ORDER BY id DESC')->fetchAll();
    $hydratedOrders = hydrateOrderRows($orderRows);

    foreach ($orderRows as $idx => $row) {
        $ord = $hydratedOrders[$idx] ?? null;
        if ($ord === null) {
            continue;
        }

        $orderUserId = (int) ($row['user_id'] ?? 0);
        $custEmail = strtolower(trim((string) ($ord['customer']['email'] ?? '')));
        $custMobile = preg_replace('/\s+/', '', (string) ($ord['customer']['mobile'] ?? '')) ?? '';

        $targetKey = null;
        if ($orderUserId > 0 && isset($keyByUserId[$orderUserId])) {
            $targetKey = $keyByUserId[$orderUserId];
        } elseif ($custEmail !== '' && isset($keyByEmail[$custEmail])) {
            $targetKey = $keyByEmail[$custEmail];
        }

        $shipAddr = $ord['shippingAddress'];
        $shipFormatted = trim((string) ($shipAddr['formatted'] ?? ''));
        $status = (string) ($ord['status'] ?? '');
        $isCountable = ($status !== 'Cancelled' && $status !== 'Refunded');
        $ordTotal = (float) ($ord['total'] ?? 0.0);

        if ($targetKey !== null) {
            $summaries[$targetKey]['orders'][] = $ord;
            $summaries[$targetKey]['orderCount'] += 1;
            if ($isCountable) {
                $summaries[$targetKey]['totalSpent'] += $ordTotal;
            }
            if ($shipFormatted !== '') {
                $exists = false;
                foreach ($summaries[$targetKey]['addresses'] as $existingAddr) {
                    if (trim((string) ($existingAddr['formatted'] ?? '')) === $shipFormatted) {
                        $exists = true;
                        break;
                    }
                }
                if (!$exists) {
                    $summaries[$targetKey]['addresses'][] = $shipAddr;
                }
                if ($summaries[$targetKey]['primaryAddress'] === '') {
                    $summaries[$targetKey]['primaryAddress'] = $shipFormatted;
                }
            }
        } else {
            $guestGroupSeed = $custEmail !== '' ? $custEmail : ($custMobile !== '' ? $custMobile : ('ord-' . $ord['orderNumber']));
            $guestId = 'guest-' . substr(sha1($guestGroupSeed), 0, 12);

            if (!isset($summaries[$guestId])) {
                $summaries[$guestId] = [
                    'id' => $guestId,
                    'name' => (string) ($ord['customer']['name'] ?? 'Guest Customer'),
                    'email' => (string) ($ord['customer']['email'] ?? ''),
                    'mobile' => (string) ($ord['customer']['mobile'] ?? ''),
                    'isRegistered' => false,
                    'active' => true,
                    'orderCount' => 0,
                    'totalSpent' => 0.0,
                    'primaryAddress' => $shipFormatted,
                    'addresses' => $shipFormatted !== '' ? [$shipAddr] : [],
                    'orders' => [],
                    'createdAt' => (string) ($ord['createdAt'] ?? gmdate('Y-m-d\TH:i:s\Z')),
                    'lastLoginAt' => null,
                ];
            }

            $summaries[$guestId]['orders'][] = $ord;
            $summaries[$guestId]['orderCount'] += 1;
            if ($isCountable) {
                $summaries[$guestId]['totalSpent'] += $ordTotal;
            }
            if ($shipFormatted !== '') {
                $exists = false;
                foreach ($summaries[$guestId]['addresses'] as $existingAddr) {
                    if (trim((string) ($existingAddr['formatted'] ?? '')) === $shipFormatted) {
                        $exists = true;
                        break;
                    }
                }
                if (!$exists) {
                    $summaries[$guestId]['addresses'][] = $shipAddr;
                }
                if ($summaries[$guestId]['primaryAddress'] === '') {
                    $summaries[$guestId]['primaryAddress'] = $shipFormatted;
                }
            }

            // Track earliest order date as guest createdAt
            $ordTs = strtotime((string) ($ord['createdAt'] ?? ''));
            $curTs = strtotime((string) $summaries[$guestId]['createdAt']);
            if ($ordTs !== false && $curTs !== false && $ordTs < $curTs) {
                $summaries[$guestId]['createdAt'] = (string) $ord['createdAt'];
            }
        }
    }

    $list = array_values($summaries);
    foreach ($list as &$item) {
        $item['totalSpent'] = round((float) $item['totalSpent'], 2);
    }
    unset($item);

    usort($list, static function (array $a, array $b): int {
        $spentCmp = ($b['totalSpent'] <=> $a['totalSpent']);
        if ($spentCmp !== 0) {
            return $spentCmp;
        }
        $ordCmp = ($b['orderCount'] <=> $a['orderCount']);
        if ($ordCmp !== 0) {
            return $ordCmp;
        }
        return strcmp((string) $b['createdAt'], (string) $a['createdAt']);
    });

    return $list;
}

function handleAdminCustomerRoutes(string $method, string $subPath, array $admin): never
{
    $trimmed = trim($subPath, '/');
    $parts = $trimmed === '' ? [] : explode('/', $trimmed);

    // GET /api/v1/admin/customers
    if ($method === 'GET' && $trimmed === '') {
        $list = buildAdminCustomerSummaries();

        $typeFilter = strtolower(trim((string) ($_GET['type'] ?? 'all')));
        if ($typeFilter === 'registered') {
            $list = array_values(array_filter($list, static fn(array $c): bool => (bool) $c['isRegistered']));
        } elseif ($typeFilter === 'guest') {
            $list = array_values(array_filter($list, static fn(array $c): bool => !(bool) $c['isRegistered']));
        }

        $search = strtolower(trim((string) ($_GET['search'] ?? '')));
        if ($search !== '') {
            $list = array_values(array_filter($list, static function (array $c) use ($search): bool {
                return str_contains(strtolower((string) $c['name']), $search)
                    || str_contains(strtolower((string) $c['email']), $search)
                    || str_contains(strtolower((string) $c['mobile']), $search)
                    || str_contains(strtolower((string) $c['primaryAddress']), $search);
            }));
        }

        Response::ok(['customers' => $list]);
    }

    // GET /api/v1/admin/customers/{id}
    if ($method === 'GET' && count($parts) === 1 && $parts[0] !== '') {
        $lookup = urldecode($parts[0]);
        $lookupLower = strtolower(trim($lookup));
        $list = buildAdminCustomerSummaries();
        foreach ($list as $c) {
            if ($c['id'] === $lookup || strtolower((string) $c['email']) === $lookupLower) {
                Response::ok(['customer' => $c]);
            }
        }
        Response::error('NOT_FOUND', 'Customer not found.', 404);
    }

    // PATCH /api/v1/admin/customers/{id}/status  or  PATCH /api/v1/admin/customers/{id}
    if (
        ($method === 'PATCH' || $method === 'PUT')
        && (
            (count($parts) === 2 && $parts[1] === 'status')
            || (count($parts) === 1 && $parts[0] !== '')
        )
    ) {
        if (($admin['role'] ?? 'staff') !== 'owner') {
            Response::error('FORBIDDEN', 'Only the store owner can activate or deactivate customer accounts.', 403);
        }

        $publicId = urldecode($parts[0]);
        $pdo = Database::pdo();
        $stmt = $pdo->prepare(
            'SELECT id, public_id, name, email, mobile, active, created_at
             FROM users
             WHERE public_id = ?
             LIMIT 1'
        );
        $stmt->execute([$publicId]);
        $user = $stmt->fetch();

        if (!$user) {
            Response::error('NOT_FOUND', 'Only registered customer accounts can be activated or deactivated.', 404);
        }

        $body = Response::jsonBody();
        $currentActive = ((int) $user['active']) === 1;
        $nextActive = array_key_exists('active', $body) ? (bool) $body['active'] : !$currentActive;

        Database::transaction(static function (\PDO $db) use ($user, $nextActive): void {
            $upd = $db->prepare('UPDATE users SET active = ? WHERE id = ?');
            $upd->execute([$nextActive ? 1 : 0, (int) $user['id']]);
            if (!$nextActive) {
                $db->prepare('DELETE FROM customer_sessions WHERE user_id = ?')->execute([(int) $user['id']]);
            }
        });

        ActivityLogger::log(
            $admin,
            'customers',
            $nextActive ? 'Reactivated Customer' : 'Deactivated Customer',
            (string) $user['name'] . ' (' . (string) $user['email'] . ')'
        );

        $addrStmt = $pdo->prepare(
            'SELECT public_id, label, full_name, mobile, house_flat, street_area,
                    landmark, city, district, state, pin_code, country, formatted_address, is_default
             FROM addresses
             WHERE user_id = ?
             ORDER BY is_default DESC, id DESC'
        );
        $addrStmt->execute([(int) $user['id']]);
        $addresses = [];
        foreach ($addrStmt->fetchAll() as $a) {
            $addresses[] = [
                'id' => (string) $a['public_id'],
                'label' => $a['label'] !== null ? (string) $a['label'] : '',
                'fullName' => (string) $a['full_name'],
                'mobile' => (string) $a['mobile'],
                'houseFlat' => (string) $a['house_flat'],
                'streetArea' => (string) $a['street_area'],
                'landmark' => (string) $a['landmark'],
                'city' => (string) $a['city'],
                'district' => (string) $a['district'],
                'state' => (string) $a['state'],
                'pinCode' => (string) $a['pin_code'],
                'country' => (string) $a['country'],
                'formatted' => (string) $a['formatted_address'],
                'isDefault' => ((int) $a['is_default']) === 1,
            ];
        }

        Response::ok([
            'customer' => [
                'id' => (string) $user['public_id'],
                'name' => (string) $user['name'],
                'email' => (string) $user['email'],
                'mobile' => (string) $user['mobile'],
                'active' => $nextActive,
                'addresses' => $addresses,
                'createdAt' => customerIso($user['created_at'] !== null ? (string) $user['created_at'] : null),
            ],
        ]);
    }

    Response::error('NOT_FOUND', 'Customer endpoint not found.', 404);
}
