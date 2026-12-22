<?php
declare(strict_types=1);

use KNM\ActivityLogger;
use KNM\Database;
use KNM\Env;
use KNM\Response;

function paymentIso(?string $dt): string
{
    if ($dt === null || trim($dt) === '') {
        return gmdate('Y-m-d\TH:i:s\Z');
    }
    $ts = strtotime($dt . ' UTC');
    return $ts === false ? $dt : gmdate('Y-m-d\TH:i:s\Z', $ts);
}

function paymentCsvCell(mixed $value): string
{
    $str = (string) $value;
    if ($str !== '' && in_array($str[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
        return "'" . $str;
    }
    return $str;
}

/**
 * Classifies a DB payment row joined with its order using strict verification rules:
 * - Gateway payments are Successful ONLY when status='captured', razorpay_payment_id is present,
 *   AND either razorpay_signature or webhook_event_id is present.
 * - COD payments are Successful ONLY when status='cod_collected' AND order status is 'Delivered'.
 * - Unverified gateway payments (e.g. Razorpay not connected) and undelivered COD stay 'Pending'.
 *
 * @param array<string, mixed> $row
 * @return array<string, mixed>
 */
function classifyPaymentRow(array $row): array
{
    $method = (string) ($row['method'] ?? 'COD');
    $gateway = (string) ($row['gateway'] ?? 'cod');
    $rawStatus = (string) ($row['status'] ?? 'created');
    $orderStatus = (string) ($row['order_status'] ?? 'Pending');
    $amount = round((float) ($row['amount'] ?? 0.0), 2);

    $rzpOrderId = trim((string) ($row['razorpay_order_id'] ?? ''));
    $rzpPaymentId = trim((string) ($row['razorpay_payment_id'] ?? ''));
    $rzpSignature = trim((string) ($row['razorpay_signature'] ?? ''));
    $webhookEventId = trim((string) ($row['webhook_event_id'] ?? ''));
    $refundId = trim((string) ($row['refund_id'] ?? ''));
    $refundAmountRaw = $row['refund_amount'] !== null ? round((float) $row['refund_amount'], 2) : null;

    $isCod = ($method === 'COD' || $gateway === 'cod');
    $isGatewayVerified = !$isCod
        && $rawStatus === 'captured'
        && $rzpPaymentId !== ''
        && ($rzpSignature !== '' || $webhookEventId !== '');
    $isCodCollected = $isCod
        && $rawStatus === 'cod_collected'
        && $orderStatus === 'Delivered';
    $verified = $isGatewayVerified || $isCodCollected;

    if ($rawStatus === 'refunded' || $orderStatus === 'Refunded') {
        $displayStatus = 'Refunded';
    } elseif ($rawStatus === 'failed') {
        $displayStatus = 'Failed';
    } elseif ($verified) {
        $displayStatus = 'Successful';
    } elseif ($orderStatus === 'Cancelled') {
        $displayStatus = 'Cancelled';
    } else {
        $displayStatus = 'Pending';
    }

    $transactionId = $rzpPaymentId !== '' ? $rzpPaymentId : $rzpOrderId;
    $refundAmount = $displayStatus === 'Refunded'
        ? ($refundAmountRaw ?? $amount)
        : ($refundAmountRaw ?? 0.0);

    $wasCollected = $verified || (
        $displayStatus === 'Refunded' && (
            $isGatewayVerified
            || $rzpPaymentId !== ''
            || $rawStatus === 'cod_collected'
            || $refundId !== ''
            || ($refundAmountRaw !== null && $refundAmountRaw > 0.0)
        )
    );

    if ($isGatewayVerified) {
        $statusNote = 'Verified via Razorpay';
    } elseif ($isCodCollected) {
        $statusNote = 'COD collected on delivery';
    } elseif ($displayStatus === 'Refunded') {
        $statusNote = $wasCollected ? 'Refund recorded' : 'Order marked refunded';
    } elseif ($displayStatus === 'Failed') {
        $statusNote = 'Payment attempt failed';
    } elseif ($displayStatus === 'Cancelled') {
        $statusNote = 'Order cancelled before collection';
    } elseif ($isCod) {
        $statusNote = 'COD — Pending delivery collection';
    } else {
        $statusNote = 'Awaiting Razorpay verification';
    }

    return [
        'id' => (string) $row['public_id'],
        'transactionId' => $transactionId,
        'orderNumber' => (string) $row['order_number'],
        'customerName' => (string) $row['customer_name'],
        'customerMobile' => (string) $row['customer_mobile'],
        'customerEmail' => (string) $row['customer_email'],
        'gateway' => $gateway,
        'method' => $method,
        'amount' => $amount,
        'currency' => (string) ($row['currency'] ?? 'INR'),
        'rawStatus' => $rawStatus,
        'displayStatus' => $displayStatus,
        'statusNote' => $statusNote,
        'verified' => $verified,
        'wasCollected' => $wasCollected,
        'orderStatus' => $orderStatus,
        'orderPaymentStatus' => (string) ($row['order_payment_status'] ?? 'Pending'),
        'refundId' => $refundId !== '' ? $refundId : null,
        'refundAmount' => $refundAmount,
        'refundReason' => $row['refund_reason'] !== null ? (string) $row['refund_reason'] : null,
        'refundedAt' => $row['refunded_at'] !== null ? paymentIso((string) $row['refunded_at']) : null,
        'createdAt' => paymentIso($row['created_at'] !== null ? (string) $row['created_at'] : null),
    ];
}

/**
 * Loads date-scoped payment records and computes verified summary totals.
 *
 * @return array{records: array<int, array<string, mixed>>, summary: array<string, mixed>}
 */
function loadPaymentsDataset(string $dateFrom, string $dateTo): array
{
    $where = [];
    $params = [];
    if ($dateFrom !== '') {
        $where[] = 'DATE(p.created_at) >= ?';
        $params[] = $dateFrom;
    }
    if ($dateTo !== '') {
        $where[] = 'DATE(p.created_at) <= ?';
        $params[] = $dateTo;
    }
    $whereSql = $where !== [] ? 'WHERE ' . implode(' AND ', $where) : '';

    $stmt = Database::pdo()->prepare(
        "SELECT p.id, p.public_id, p.gateway, p.razorpay_order_id, p.razorpay_payment_id,
                p.razorpay_signature, p.webhook_event_id, p.method, p.amount, p.currency,
                p.status, p.refund_id, p.refund_amount, p.refund_reason, p.refunded_at,
                p.created_at,
                o.order_number, o.customer_name, o.customer_mobile, o.customer_email,
                o.status AS order_status, o.payment_status AS order_payment_status
         FROM payments p
         INNER JOIN orders o ON o.id = p.order_id
         {$whereSql}
         ORDER BY p.id DESC"
    );
    $stmt->execute($params);

    $records = [];
    $totalReceived = 0.0;
    $successfulCount = 0;
    $successfulAmount = 0.0;
    $pendingCount = 0;
    $pendingAmount = 0.0;
    $failedCount = 0;
    $failedAmount = 0.0;
    $refundedCount = 0;
    $refundsAmount = 0.0;
    $cancelledCount = 0;
    $cancelledAmount = 0.0;

    $methods = ['COD', 'UPI', 'Card', 'Net Banking'];
    $breakdown = [];
    foreach ($methods as $m) {
        $breakdown[$m] = [
            'method' => $m,
            'totalCount' => 0,
            'totalAmount' => 0.0,
            'collectedCount' => 0,
            'collectedAmount' => 0.0,
            'pendingCount' => 0,
            'pendingAmount' => 0.0,
        ];
    }

    foreach ($stmt->fetchAll() as $row) {
        $rec = classifyPaymentRow($row);
        $records[] = $rec;

        $amt = (float) $rec['amount'];
        $ds = (string) $rec['displayStatus'];
        $m = (string) $rec['method'];

        if (!isset($breakdown[$m])) {
            $breakdown[$m] = [
                'method' => $m,
                'totalCount' => 0,
                'totalAmount' => 0.0,
                'collectedCount' => 0,
                'collectedAmount' => 0.0,
                'pendingCount' => 0,
                'pendingAmount' => 0.0,
            ];
        }
        $breakdown[$m]['totalCount'] += 1;
        $breakdown[$m]['totalAmount'] = round($breakdown[$m]['totalAmount'] + $amt, 2);

        if ($ds === 'Successful') {
            $successfulCount += 1;
            $successfulAmount = round($successfulAmount + $amt, 2);
            $totalReceived = round($totalReceived + $amt, 2);
            $breakdown[$m]['collectedCount'] += 1;
            $breakdown[$m]['collectedAmount'] = round($breakdown[$m]['collectedAmount'] + $amt, 2);
        } elseif ($ds === 'Refunded') {
            $refundedCount += 1;
            $refundAmt = (float) $rec['refundAmount'];
            $refundsAmount = round($refundsAmount + $refundAmt, 2);
            if ($rec['wasCollected']) {
                $totalReceived = round($totalReceived + $amt, 2);
                $breakdown[$m]['collectedCount'] += 1;
                $breakdown[$m]['collectedAmount'] = round($breakdown[$m]['collectedAmount'] + $amt, 2);
            }
        } elseif ($ds === 'Failed') {
            $failedCount += 1;
            $failedAmount = round($failedAmount + $amt, 2);
        } elseif ($ds === 'Cancelled') {
            $cancelledCount += 1;
            $cancelledAmount = round($cancelledAmount + $amt, 2);
        } else {
            // Pending (includes unverified gateway and undelivered COD)
            $pendingCount += 1;
            $pendingAmount = round($pendingAmount + $amt, 2);
            $breakdown[$m]['pendingCount'] += 1;
            $breakdown[$m]['pendingAmount'] = round($breakdown[$m]['pendingAmount'] + $amt, 2);
            if ((float) $rec['refundAmount'] > 0.0) {
                $refundsAmount = round($refundsAmount + (float) $rec['refundAmount'], 2);
            }
        }
    }

    $netCollectedRevenue = round(max(0.0, $totalReceived - $refundsAmount), 2);

    return [
        'records' => $records,
        'summary' => [
            'totalRecords' => count($records),
            'totalReceived' => $totalReceived,
            'pendingCount' => $pendingCount,
            'pendingAmount' => $pendingAmount,
            'successfulCount' => $successfulCount,
            'successfulAmount' => $successfulAmount,
            'failedCount' => $failedCount,
            'failedAmount' => $failedAmount,
            'refundedCount' => $refundedCount,
            'refundsAmount' => $refundsAmount,
            'cancelledCount' => $cancelledCount,
            'cancelledAmount' => $cancelledAmount,
            'netCollectedRevenue' => $netCollectedRevenue,
            'breakdown' => $breakdown,
        ],
    ];
}

/**
 * Filters classified payment records by status, method, and search term.
 *
 * @param array<int, array<string, mixed>> $records
 * @return array<int, array<string, mixed>>
 */
function filterPaymentRecords(array $records, string $status, string $method, string $search): array
{
    $statusKey = strtolower(trim($status));
    $methodKey = strtolower(trim($method));
    $q = strtolower(trim($search));

    return array_values(array_filter($records, static function (array $rec) use ($statusKey, $methodKey, $q): bool {
        if ($statusKey !== '' && $statusKey !== 'all') {
            if (strtolower((string) $rec['displayStatus']) !== $statusKey) {
                return false;
            }
        }
        if ($methodKey !== '' && $methodKey !== 'all') {
            if (strtolower((string) $rec['method']) !== $methodKey) {
                return false;
            }
        }
        if ($q !== '') {
            $match = str_contains(strtolower((string) $rec['transactionId']), $q)
                || str_contains(strtolower((string) $rec['orderNumber']), $q)
                || str_contains(strtolower((string) $rec['customerName']), $q)
                || str_contains(strtolower((string) $rec['customerMobile']), $q)
                || str_contains(strtolower((string) $rec['id']), $q);
            if (!$match) {
                return false;
            }
        }
        return true;
    }));
}

function handleAdminPaymentRoutes(string $method, string $subPath, array $admin): never
{
    $trimmed = trim($subPath, '/');
    $dateFrom = trim((string) ($_GET['dateFrom'] ?? ''));
    $dateTo = trim((string) ($_GET['dateTo'] ?? ''));
    $statusFilter = trim((string) ($_GET['status'] ?? 'all'));
    $methodFilter = trim((string) ($_GET['method'] ?? 'all'));
    $search = trim((string) ($_GET['search'] ?? ''));

    $razorpayConnected = trim(Env::get('RAZORPAY_KEY_ID', '')) !== ''
        && trim(Env::get('RAZORPAY_KEY_SECRET', '')) !== '';

    // GET /api/v1/admin/payments/export.csv
    if ($method === 'GET' && $trimmed === 'export.csv') {
        $dataset = loadPaymentsDataset($dateFrom, $dateTo);
        $filtered = filterPaymentRecords($dataset['records'], $statusFilter, $methodFilter, $search);

        ActivityLogger::log($admin, 'payments', 'Exported Payments CSV', count($filtered) . ' payment records');

        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="kids-n-mom-payments-' . gmdate('Y-m-d') . '.csv"');
        $out = fopen('php://output', 'w');
        if ($out !== false) {
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, [
                'Transaction ID',
                'Order ID',
                'Date',
                'Customer Name',
                'Mobile',
                'Method',
                'Gateway',
                'Amount',
                'Status',
                'Verified',
                'Refund Amount',
                'Refund Reason',
                'Order Status',
            ]);
            foreach ($filtered as $rec) {
                fputcsv($out, [
                    paymentCsvCell($rec['transactionId'] !== '' ? $rec['transactionId'] : 'Not yet verified'),
                    paymentCsvCell($rec['orderNumber']),
                    substr((string) $rec['createdAt'], 0, 10),
                    paymentCsvCell($rec['customerName']),
                    paymentCsvCell($rec['customerMobile']),
                    paymentCsvCell($rec['method']),
                    paymentCsvCell($rec['gateway']),
                    $rec['amount'],
                    paymentCsvCell($rec['displayStatus']),
                    $rec['verified'] ? 'Yes' : 'No',
                    $rec['refundAmount'],
                    paymentCsvCell($rec['refundReason'] ?? ''),
                    paymentCsvCell($rec['orderStatus']),
                ]);
            }
            fclose($out);
        }
        exit;
    }

    // GET /api/v1/admin/payments
    if ($method === 'GET' && $trimmed === '') {
        $dataset = loadPaymentsDataset($dateFrom, $dateTo);
        $filtered = filterPaymentRecords($dataset['records'], $statusFilter, $methodFilter, $search);

        Response::ok([
            'razorpayConnected' => $razorpayConnected,
            'summary' => $dataset['summary'],
            'payments' => $filtered,
        ]);
    }

    Response::error('NOT_FOUND', 'Payments endpoint not found.', 404);
}
