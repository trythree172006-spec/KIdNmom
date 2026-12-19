<?php
declare(strict_types=1);

use KNM\Database;
use KNM\Env;
use KNM\HttpException;
use KNM\Response;

/**
 * GET /api/v1/health
 */
function handleHealthRoute(): never
{
    $diag = Database::diagnostics();
    $dbConnected = false;
    $dbErrorClass = null;

    try {
        Database::pdo()->query('SELECT 1')->fetchColumn();
        $dbConnected = true;
    } catch (\Throwable $e) {
        $dbConnected = false;
        $dbErrorClass = Database::lastErrorClass() ?? Database::classifyError($e);
        if (!($e instanceof HttpException && $e->errorCode === 'DB_CONNECT_FAILED')) {
            Response::logError(
                'Health DB ping failed [code=' . $e->getCode() . '] [class=' . $dbErrorClass . ']: ' . Database::sanitizeErrorText($e->getMessage())
            );
        }
    }

    $payload = [
        'env_loaded' => Env::hasFile(),
        'env_source' => Env::source() ?? 'none',
        'db_connected' => $dbConnected,
        'db_host_set' => $diag['db_host_set'],
        'db_port_set' => $diag['db_port_set'],
        'db_name_set' => $diag['db_name_set'],
        'db_user_set' => $diag['db_user_set'],
        'db_pass_set' => $diag['db_pass_set'],
        'pdo_mysql_loaded' => $diag['pdo_mysql_loaded'],
        'db_error_class' => $dbConnected ? null : ($dbErrorClass ?? 'other'),
        'php_version' => PHP_MAJOR_VERSION . '.' . PHP_MINOR_VERSION,
        'extensions' => [
            'pdo_mysql' => extension_loaded('pdo_mysql'),
            'gd' => extension_loaded('gd'),
            'fileinfo' => extension_loaded('fileinfo'),
            'curl' => extension_loaded('curl'),
            'mbstring' => extension_loaded('mbstring'),
            'openssl' => extension_loaded('openssl'),
            'json' => extension_loaded('json'),
            'zlib' => extension_loaded('zlib'),
        ],
    ];

    if ($dbConnected) {
        Response::ok($payload, 200);
    }

    while (ob_get_level() > 0) {
        @ob_end_clean();
    }
    http_response_code(503);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(
        [
            'ok' => false,
            'error' => [
                'code' => 'DB_CONNECT_FAILED',
                'message' => 'Database connection failed.',
            ],
            'data' => $payload,
        ],
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
    );
    exit;
}
