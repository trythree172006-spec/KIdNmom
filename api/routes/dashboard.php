<?php
declare(strict_types=1);

use KNM\Database;
use KNM\HttpException;
use KNM\Response;

/**
 * Validates YYYY-MM-DD date string strictly.
 */
function parseDashboardDate(mixed $raw): ?string
{
    if (!is_string($raw)) {
        return null;
    }
    $clean = trim($raw);
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $clean)) {
        return null;
    }
    $dt = \DateTimeImmutable::createFromFormat('!Y-m-d', $clean, new \DateTimeZone('UTC'));
    if ($dt === false || $dt->format('Y-m-d') !== $clean) {
        return null;
    }
    return $clean;
}

/**
 * GET /api/v1/admin/dashboard?period=daily|weekly|monthly&from=YYYY-MM-DD&to=YYYY-MM-DD
 * Computes all sales, orders, counts, recent orders, and low-stock alerts directly in MySQL.
 */
function handleAdminDashboardRoutes(string $method, string $subPath, array $admin): never
{
    unset($admin);
    $trimmed = trim($subPath, '/');
    if ($trimmed !== '') {
        Response::error('NOT_FOUND', 'Dashboard endpoint not found.', 404);
    }
    if ($method !== 'GET') {
        Response::error('METHOD_NOT_ALLOWED', 'Only GET is supported on dashboard.', 405);
    }

    $rawPeriod = strtolower(trim((string) ($_GET['period'] ?? 'daily')));
    $period = in_array($rawPeriod, ['daily', 'weekly', 'monthly'], true) ? $rawPeriod : 'daily';

    $utc = new \DateTimeZone('UTC');
    $today = new \DateTimeImmutable('today', $utc);

    $defaultFrom = match ($period) {
        'monthly' => $today->modify('first day of -5 months'),
        'weekly' => $today->modify('monday this week')->modify('-11 weeks'),
        default => $today->modify('-13 days'),
    };

    $fromParam = parseDashboardDate($_GET['from'] ?? null);
    $toParam = parseDashboardDate($_GET['to'] ?? null);
    if (isset($_GET['from']) && $_GET['from'] !== '' && $fromParam === null) {
        throw new HttpException('VALIDATION_ERROR', 'Invalid start date format. Use YYYY-MM-DD.', 422, ['from' => 'Use YYYY-MM-DD']);
    }
    if (isset($_GET['to']) && $_GET['to'] !== '' && $toParam === null) {
        throw new HttpException('VALIDATION_ERROR', 'Invalid end date format. Use YYYY-MM-DD.', 422, ['to' => 'Use YYYY-MM-DD']);
    }

    $fromDate = $fromParam !== null ? new \DateTimeImmutable($fromParam, $utc) : $defaultFrom;
    $toDate = $toParam !== null ? new \DateTimeImmutable($toParam, $utc) : $today;
    if ($fromDate > $toDate) {
        [$fromDate, $toDate] = [$toDate, $fromDate];
    }

    $fromSql = $fromDate->format('Y-m-d') . ' 00:00:00';
    $toSql = $toDate->format('Y-m-d') . ' 23:59:59';

    $pdo = Database::pdo();

    // Shared payment aggregation join (prevents duplicate rows if an order has >1 payment row)
    $paySubquery = "
        LEFT JOIN (
            SELECT
                order_id,
                SUM(CASE WHEN status IN ('captured', 'cod_collected', 'refunded') THEN amount ELSE 0 END) AS paid_amount,
                SUM(COALESCE(refund_amount, 0)) AS refunded_amount
            FROM payments
            GROUP BY order_id
        ) pay ON pay.order_id = o.id
    ";

    // Collected condition: non-COD paid/refunded OR COD delivered/paid/cod_collected.
    // Pending COD orders are NEVER counted as collected revenue.
    $collectedExpr = "(
        (o.payment_method <> 'COD' AND (o.payment_status IN ('Paid', 'Partially Refunded', 'Refunded') OR COALESCE(pay.paid_amount, 0) > 0))
        OR
        (o.payment_method = 'COD' AND (o.status = 'Delivered' OR o.payment_status = 'Paid' OR COALESCE(pay.paid_amount, 0) > 0))
    )";

    $grossExpr = "CASE WHEN o.status <> 'Cancelled' AND {$collectedExpr} THEN o.total_amount ELSE 0 END";
    $refundExpr = "CASE
        WHEN o.status = 'Refunded' OR o.payment_status = 'Refunded' THEN GREATEST(COALESCE(pay.refunded_amount, 0), o.total_amount)
        WHEN o.status <> 'Cancelled' AND (o.payment_status = 'Partially Refunded' OR COALESCE(pay.refunded_amount, 0) > 0) THEN COALESCE(pay.refunded_amount, 0)
        ELSE 0
    END";
    $netExpr = "CASE WHEN o.status NOT IN ('Cancelled', 'Refunded') AND {$collectedExpr} THEN GREATEST(0, o.total_amount - COALESCE(pay.refunded_amount, 0)) ELSE 0 END";
    $pendingCodCond = "o.payment_method = 'COD' AND o.status NOT IN ('Delivered', 'Cancelled', 'Returned', 'Refunded') AND o.payment_status <> 'Paid' AND COALESCE(pay.paid_amount, 0) <= 0";

    // 1. Fixed period KPIs: Today, This Week (ISO Mon-Sun), This Month
    $todayStart = $today->format('Y-m-d') . ' 00:00:00';
    $weekStart = $today->modify('monday this week')->format('Y-m-d') . ' 00:00:00';
    $monthStart = $today->format('Y-m-01') . ' 00:00:00';

    $kpiStmt = $pdo->prepare(
        "SELECT
            COALESCE(SUM(CASE WHEN o.created_at >= ? THEN ({$grossExpr}) ELSE 0 END), 0) AS today_gross,
            COALESCE(SUM(CASE WHEN o.created_at >= ? THEN ({$refundExpr}) ELSE 0 END), 0) AS today_refunds,
            COALESCE(SUM(CASE WHEN o.created_at >= ? THEN ({$netExpr}) ELSE 0 END), 0) AS today_net,
            COALESCE(SUM(CASE WHEN o.created_at >= ? THEN ({$grossExpr}) ELSE 0 END), 0) AS week_gross,
            COALESCE(SUM(CASE WHEN o.created_at >= ? THEN ({$refundExpr}) ELSE 0 END), 0) AS week_refunds,
            COALESCE(SUM(CASE WHEN o.created_at >= ? THEN ({$netExpr}) ELSE 0 END), 0) AS week_net,
            COALESCE(SUM(CASE WHEN o.created_at >= ? THEN ({$grossExpr}) ELSE 0 END), 0) AS month_gross,
            COALESCE(SUM(CASE WHEN o.created_at >= ? THEN ({$refundExpr}) ELSE 0 END), 0) AS month_refunds,
            COALESCE(SUM(CASE WHEN o.created_at >= ? THEN ({$netExpr}) ELSE 0 END), 0) AS month_net
         FROM orders o {$paySubquery}
         WHERE o.created_at >= ?"
    );
    $earliestStart = min($weekStart, $monthStart, $todayStart);
    $kpiStmt->execute([
        $todayStart, $todayStart, $todayStart,
        $weekStart, $weekStart, $weekStart,
        $monthStart, $monthStart, $monthStart,
        $earliestStart,
    ]);
    $kpiRow = $kpiStmt->fetch() ?: [];

    // 2. Selected date range summary
    $rangeStmt = $pdo->prepare(
        "SELECT
            COUNT(*) AS orders_in_range,
            COALESCE(SUM({$grossExpr}), 0) AS gross_sales,
            COALESCE(SUM({$refundExpr}), 0) AS refunds,
            COALESCE(SUM({$netExpr}), 0) AS net_sales,
            COALESCE(SUM(CASE WHEN {$pendingCodCond} THEN o.total_amount ELSE 0 END), 0) AS pending_cod_amount,
            COALESCE(SUM(CASE WHEN {$pendingCodCond} THEN 1 ELSE 0 END), 0) AS pending_cod_orders
         FROM orders o {$paySubquery}
         WHERE o.created_at BETWEEN ? AND ?"
    );
    $rangeStmt->execute([$fromSql, $toSql]);
    $rangeRow = $rangeStmt->fetch() ?: [];

    // 3. Storewide counts
    $orderCounts = $pdo->query(
        "SELECT
            COUNT(*) AS total_orders,
            COALESCE(SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END), 0) AS pending_orders,
            COALESCE(SUM(CASE WHEN status = 'Delivered' THEN 1 ELSE 0 END), 0) AS delivered_orders,
            COALESCE(SUM(CASE WHEN status = 'Cancelled' THEN 1 ELSE 0 END), 0) AS cancelled_orders
         FROM orders"
    )->fetch() ?: [];
    $totalCustomers = (int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
    $totalProducts = (int) $pdo->query('SELECT COUNT(*) FROM products')->fetchColumn();

    // 4. Sales trend series grouped by period over [from..to]
    if ($period === 'monthly') {
        $bucketExpr = "DATE_FORMAT(o.created_at, '%Y-%m')";
    } elseif ($period === 'weekly') {
        // ISO Monday start date of the week
        $bucketExpr = "DATE_FORMAT(DATE_SUB(DATE(o.created_at), INTERVAL WEEKDAY(o.created_at) DAY), '%Y-%m-%d')";
    } else {
        $bucketExpr = "DATE_FORMAT(o.created_at, '%Y-%m-%d')";
    }

    $seriesStmt = $pdo->prepare(
        "SELECT
            {$bucketExpr} AS bucket_key,
            COUNT(*) AS orders_count,
            COALESCE(SUM({$grossExpr}), 0) AS gross_sales,
            COALESCE(SUM({$refundExpr}), 0) AS refunds,
            COALESCE(SUM({$netExpr}), 0) AS net_sales
         FROM orders o {$paySubquery}
         WHERE o.created_at BETWEEN ? AND ?
         GROUP BY bucket_key
         ORDER BY bucket_key ASC"
    );
    $seriesStmt->execute([$fromSql, $toSql]);
    $seriesMap = [];
    foreach ($seriesStmt->fetchAll() as $sr) {
        $seriesMap[(string) $sr['bucket_key']] = [
            'grossSales' => round((float) $sr['gross_sales'], 2),
            'refunds' => round((float) $sr['refunds'], 2),
            'netSales' => round((float) $sr['net_sales'], 2),
            'orders' => (int) $sr['orders_count'],
        ];
    }

    // Zero-fill buckets cleanly so trends are continuous (cap at 120 points)
    $series = [];
    $maxBuckets = 120;
    if ($period === 'monthly') {
        $cursor = $fromDate->modify('first day of this month');
        $end = $toDate->modify('first day of this month');
        while ($cursor <= $end && count($series) < $maxBuckets) {
            $k = $cursor->format('Y-m');
            $v = $seriesMap[$k] ?? ['grossSales' => 0.0, 'refunds' => 0.0, 'netSales' => 0.0, 'orders' => 0];
            $series[] = [
                'key' => $k,
                'label' => $cursor->format('M Y'),
                ...$v,
            ];
            $cursor = $cursor->modify('+1 month');
        }
    } elseif ($period === 'weekly') {
        $cursor = $fromDate->modify('monday this week');
        $end = $toDate->modify('monday this week');
        while ($cursor <= $end && count($series) < $maxBuckets) {
            $k = $cursor->format('Y-m-d');
            $v = $seriesMap[$k] ?? ['grossSales' => 0.0, 'refunds' => 0.0, 'netSales' => 0.0, 'orders' => 0];
            $series[] = [
                'key' => $k,
                'label' => 'Wk ' . $cursor->format('j M'),
                ...$v,
            ];
            $cursor = $cursor->modify('+1 week');
        }
    } else {
        $cursor = $fromDate;
        while ($cursor <= $toDate && count($series) < $maxBuckets) {
            $k = $cursor->format('Y-m-d');
            $v = $seriesMap[$k] ?? ['grossSales' => 0.0, 'refunds' => 0.0, 'netSales' => 0.0, 'orders' => 0];
            $series[] = [
                'key' => $k,
                'label' => $cursor->format('j M'),
                ...$v,
            ];
            $cursor = $cursor->modify('+1 day');
        }
    }

    // 5. Recent 10 orders
    $recentRows = $pdo->query(
        'SELECT public_id, order_number, customer_name, customer_mobile,
                payment_method, payment_status, status, total_amount, created_at
         FROM orders
         ORDER BY created_at DESC, id DESC
         LIMIT 10'
    )->fetchAll();
    $recentOrders = array_map(static fn(array $r): array => [
        'id' => (string) $r['public_id'],
        'orderNumber' => (string) $r['order_number'],
        'customerName' => (string) $r['customer_name'],
        'customerMobile' => (string) $r['customer_mobile'],
        'paymentMethod' => (string) $r['payment_method'],
        'paymentStatus' => (string) $r['payment_status'],
        'status' => (string) $r['status'],
        'total' => round((float) $r['total_amount'], 2),
        'createdAt' => gmdate('c', strtotime((string) $r['created_at'] . ' UTC') ?: time()),
    ], $recentRows);

    // 6. Low-stock products (any variant with stock <= 5)
    $lowStockCount = (int) $pdo->query(
        'SELECT COUNT(DISTINCT product_id) FROM product_variants WHERE stock <= 5'
    )->fetchColumn();

    $lowRows = $pdo->query(
        'SELECT p.public_id, p.name, p.sku,
                COUNT(pv.id) AS low_variant_count,
                SUM(CASE WHEN pv.stock = 0 THEN 1 ELSE 0 END) AS oos_variant_count,
                MIN(pv.stock) AS min_variant_stock
         FROM products p
         INNER JOIN product_variants pv ON pv.product_id = p.id
         WHERE pv.stock <= 5
         GROUP BY p.id, p.public_id, p.name, p.sku
         ORDER BY min_variant_stock ASC, low_variant_count DESC, p.name ASC
         LIMIT 25'
    )->fetchAll();
    $lowStockProducts = array_map(static fn(array $r): array => [
        'productId' => (string) $r['public_id'],
        'productName' => (string) $r['name'],
        'sku' => (string) $r['sku'],
        'lowVariantCount' => (int) $r['low_variant_count'],
        'outOfStockVariantCount' => (int) $r['oos_variant_count'],
        'minVariantStock' => (int) $r['min_variant_stock'],
    ], $lowRows);

    Response::ok([
        'period' => $period,
        'range' => [
            'from' => $fromDate->format('Y-m-d'),
            'to' => $toDate->format('Y-m-d'),
        ],
        'kpis' => [
            'today' => [
                'grossSales' => round((float) ($kpiRow['today_gross'] ?? 0), 2),
                'refunds' => round((float) ($kpiRow['today_refunds'] ?? 0), 2),
                'netSales' => round((float) ($kpiRow['today_net'] ?? 0), 2),
            ],
            'week' => [
                'grossSales' => round((float) ($kpiRow['week_gross'] ?? 0), 2),
                'refunds' => round((float) ($kpiRow['week_refunds'] ?? 0), 2),
                'netSales' => round((float) ($kpiRow['week_net'] ?? 0), 2),
            ],
            'month' => [
                'grossSales' => round((float) ($kpiRow['month_gross'] ?? 0), 2),
                'refunds' => round((float) ($kpiRow['month_refunds'] ?? 0), 2),
                'netSales' => round((float) ($kpiRow['month_net'] ?? 0), 2),
            ],
        ],
        'summary' => [
            'grossSales' => round((float) ($rangeRow['gross_sales'] ?? 0), 2),
            'refunds' => round((float) ($rangeRow['refunds'] ?? 0), 2),
            'netSales' => round((float) ($rangeRow['net_sales'] ?? 0), 2),
            'pendingCodAmount' => round((float) ($rangeRow['pending_cod_amount'] ?? 0), 2),
            'pendingCodOrders' => (int) ($rangeRow['pending_cod_orders'] ?? 0),
            'ordersInRange' => (int) ($rangeRow['orders_in_range'] ?? 0),
        ],
        'counts' => [
            'totalOrders' => (int) ($orderCounts['total_orders'] ?? 0),
            'pendingOrders' => (int) ($orderCounts['pending_orders'] ?? 0),
            'deliveredOrders' => (int) ($orderCounts['delivered_orders'] ?? 0),
            'cancelledOrders' => (int) ($orderCounts['cancelled_orders'] ?? 0),
            'totalCustomers' => $totalCustomers,
            'totalProducts' => $totalProducts,
            'lowStockProductsCount' => $lowStockCount,
        ],
        'series' => $series,
        'recentOrders' => $recentOrders,
        'lowStockProducts' => $lowStockProducts,
    ]);
}
