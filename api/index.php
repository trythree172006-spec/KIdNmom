<?php
declare(strict_types=1);

use KNM\Auth;
use KNM\Csrf;
use KNM\Database;
use KNM\Env;
use KNM\HttpException;
use KNM\Response;

ini_set('display_errors', '0');
error_reporting(E_ALL);
ob_start();

require_once __DIR__ . '/lib/Env.php';
require_once __DIR__ . '/lib/Response.php';

$emitFatalJson = static function (string $code, string $message, int $status = 500): void {
    while (ob_get_level() > 0) {
        @ob_end_clean();
    }
    if (!headers_sent()) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: no-store, no-cache, must-revalidate');
    }
    echo json_encode(
        ['ok' => false, 'error' => ['code' => $code, 'message' => $message]],
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
    );
};

$diagnoseThrowable = static function (\Throwable $e): string {
    $msg = $e->getMessage();
    if (
        str_contains($msg, 'Missing required PHP extension') ||
        str_contains($msg, 'Missing required environment configuration') ||
        str_contains($msg, 'Missing server configuration') ||
        str_contains($msg, 'Database connection failed') ||
        str_contains($msg, 'Refused to load') ||
        str_contains($msg, 'unreadable') ||
        str_contains($msg, '.env')
    ) {
        return $msg;
    }
    if ($e instanceof \PDOException) {
        return 'Database connection or query failed. Check MySQL credentials and schema.';
    }
    return Env::get('APP_ENV', 'production') !== 'production'
        ? 'Server error: ' . $msg
        : 'An unexpected server error occurred. Check the private php_errors.log for details.';
};

set_error_handler(static function (int $severity, string $message, string $file, int $line): bool {
    if (!(error_reporting() & $severity)) {
        return false;
    }
    if ($severity === E_DEPRECATED || $severity === E_USER_DEPRECATED) {
        Response::logError("PHP deprecated notice: {$message} in {$file}:{$line}");
        return true;
    }
    throw new \ErrorException($message, 0, $severity, $file, $line);
});

set_exception_handler(static function (\Throwable $e) use ($emitFatalJson, $diagnoseThrowable): void {
    Response::logError('Uncaught API exception', $e);
    if ($e instanceof HttpException) {
        $emitFatalJson($e->errorCode, $e->getMessage(), $e->statusCode);
        return;
    }
    $emitFatalJson('SERVER_ERROR', $diagnoseThrowable($e), 500);
});

register_shutdown_function(static function () use ($emitFatalJson): void {
    $err = error_get_last();
    if ($err === null) {
        return;
    }
    $fatalTypes = [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR, E_USER_ERROR, E_RECOVERABLE_ERROR];
    if (!in_array($err['type'], $fatalTypes, true)) {
        return;
    }
    Response::logError("Fatal PHP error: {$err['message']} in {$err['file']}:{$err['line']}");
    $msg = $err['message'];
    $clientMsg = (str_contains($msg, 'finfo') || str_contains($msg, 'fileinfo'))
        ? 'Missing required PHP extension: fileinfo.'
        : (str_contains($msg, 'imagecreate') || str_contains($msg, 'gd')
            ? 'Missing required PHP extension: gd.'
            : (str_contains($msg, 'PDO')
                ? 'Database error or missing PHP extension: pdo_mysql.'
                : 'A fatal server error occurred. Check the private php_errors.log for details.'));
    $emitFatalJson('SERVER_ERROR', $clientMsg, 500);
});

require_once __DIR__ . '/lib/Database.php';
require_once __DIR__ . '/lib/Validator.php';
require_once __DIR__ . '/lib/RateLimiter.php';
require_once __DIR__ . '/lib/Csrf.php';
require_once __DIR__ . '/lib/ActivityLogger.php';
require_once __DIR__ . '/lib/Auth.php';
require_once __DIR__ . '/lib/Mailer.php';
require_once __DIR__ . '/lib/Uploader.php';
require_once __DIR__ . '/lib/PricingService.php';
require_once __DIR__ . '/lib/CartService.php';

require_once __DIR__ . '/routes/health.php';
require_once __DIR__ . '/routes/auth.php';
require_once __DIR__ . '/routes/admin_auth.php';
require_once __DIR__ . '/routes/uploads.php';
require_once __DIR__ . '/routes/catalog.php';
require_once __DIR__ . '/routes/dashboard.php';
require_once __DIR__ . '/routes/settings.php';
require_once __DIR__ . '/routes/cart_wishlist.php';
require_once __DIR__ . '/routes/offers.php';
require_once __DIR__ . '/routes/orders.php';
require_once __DIR__ . '/routes/customers.php';
require_once __DIR__ . '/routes/payments.php';

date_default_timezone_set('UTC');

$rawRequestPath = parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH) ?: '/';
if (preg_match('#(^|/)(config(/|$)|storage(/|$)|kidsnmom-private(/|$)|\.env|\.git|\.htaccess)#i', $rawRequestPath)) {
    Response::error('FORBIDDEN', 'Access denied.', 403);
}

Env::load();

// Apply strict API security & CORS headers
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store, no-cache, must-revalidate');

$allowedOrigin = Env::get('CORS_ORIGIN', '');
$requestOrigin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($allowedOrigin !== '' && $requestOrigin === $allowedOrigin) {
    header("Access-Control-Allow-Origin: {$allowedOrigin}");
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Allow-Headers: Content-Type, X-CSRF-Token');
    header('Access-Control-Allow-Methods: GET, POST, PATCH, PUT, DELETE, OPTIONS');
    header('Vary: Origin');
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$uriPath = parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH) ?: '/';

// Strip optional /api/v1 prefix (works both via Apache RewriteRule and php -S built-in router)
if (preg_match('#^/api/v1(.*)$#', $uriPath, $matches)) {
    $route = $matches[1] === '' ? '/' : $matches[1];
} elseif (preg_match('#^/api(.*)$#', $uriPath, $matches)) {
    $route = $matches[1] === '' ? '/' : $matches[1];
} else {
    $route = $uriPath;
}

if ($route !== '/' && str_ends_with($route, '/')) {
    $route = rtrim($route, '/');
}

$isHealthRequest = ($method === 'GET' && ($route === '/health' || $route === '/'));

$envErr = Env::loadError();
if ($envErr !== null && str_contains($envErr, 'Refused to load')) {
    Response::logError($envErr);
    Response::error('SERVER_ERROR', $envErr, 500);
}

if (!$isHealthRequest && !Env::hasFile() && !Env::anySet(['DB_NAME', 'DB_DATABASE'])) {
    $msg = $envErr ?? 'Missing or unreadable .env configuration file.';
    Response::logError($msg);
    Response::error('SERVER_ERROR', $msg, 500);
}

if (!$isHealthRequest && !extension_loaded('pdo_mysql')) {
    $msg = 'Missing required PHP extension: pdo_mysql.';
    Response::logError($msg);
    Response::error('DB_CONNECT_FAILED', 'Database connection failed.', 500);
}

try {
    // 1. Health endpoint
    if ($isHealthRequest) {
        handleHealthRoute();
    }

    // 2. Customer Auth endpoints (/api/v1/auth/*)
    if (str_starts_with($route, '/auth')) {
        $subPath = substr($route, 5);
        $subPath = $subPath === '' ? '/' : $subPath;
        handleCustomerAuthRoutes($method, $subPath);
    }

    // 3. Public Catalog & Settings endpoints (/api/v1/sections*, /api/v1/categories*, /api/v1/products*, /api/v1/settings)
    if ($route === '/sections' || str_starts_with($route, '/sections/')) {
        $subPath = substr($route, 9);
        handlePublicSectionRoutes($method, $subPath === '' ? '/' : $subPath);
    }

    if ($route === '/categories' || str_starts_with($route, '/categories/')) {
        $subPath = substr($route, 11);
        handlePublicCategoryRoutes($method, $subPath === '' ? '/' : $subPath);
    }

    if ($route === '/products' || str_starts_with($route, '/products/')) {
        $subPath = substr($route, 9);
        handlePublicProductRoutes($method, $subPath === '' ? '/' : $subPath);
    }

    if ($route === '/settings') {
        handlePublicSettingsRoutes($method);
    }

    // 3b. Cart, wishlist, saved addresses, public offers & shipping settings
    if ($route === '/cart' || str_starts_with($route, '/cart/')) {
        $subPath = substr($route, 5);
        handleCartRoutes($method, $subPath === '' ? '/' : $subPath);
    }
    if ($route === '/wishlist' || str_starts_with($route, '/wishlist/')) {
        $subPath = substr($route, 9);
        handleWishlistRoutes($method, $subPath === '' ? '/' : $subPath);
    }
    if ($route === '/account/addresses' || str_starts_with($route, '/account/addresses/')) {
        $subPath = substr($route, 18);
        handleAddressRoutes($method, $subPath === '' ? '/' : $subPath);
    }
    if ($route === '/offers' || $route === '/offers/validate' || $route === '/shipping-settings') {
        handlePublicOfferRoutes($method, $route);
    }
    if ($route === '/orders' || str_starts_with($route, '/orders/')) {
        $subPath = substr($route, 7);
        handlePublicOrderRoutes($method, $subPath === '' ? '/' : $subPath);
    }

    // 4. Admin Auth endpoints (/api/v1/admin/auth/*)
    if (str_starts_with($route, '/admin/auth')) {
        $subPath = substr($route, 11);
        $subPath = $subPath === '' ? '/' : $subPath;
        handleAdminAuthRoutes($method, $subPath);
    }

    // 5. Admin Image Upload endpoint (/api/v1/admin/upload) — bucket determines required module RBAC
    if ($method === 'POST' && $route === '/admin/upload') {
        handleAdminUploadRoute();
    }

    // 6. All other /api/v1/admin/* routes pass through central Role & Permission Middleware
    if (str_starts_with($route, '/admin/')) {
        $segments = explode('/', ltrim(substr($route, 7), '/'));
        $moduleSegment = $segments[0] ?? '';

        // Map route prefix -> AdminModuleKey
        $moduleMap = [
            'dashboard' => 'dashboard',
            'products' => 'products',
            'sections' => 'categories',
            'categories' => 'categories',
            'inventory' => 'inventory',
            'offers' => 'offers',
            'orders' => 'orders',
            'returns' => 'orders',
            'customers' => 'customers',
            'payments' => 'payments',
            'shipping' => 'shipping',
            'reviews' => 'reviews',
            'content' => 'content',
            'reports' => 'reports',
            'enquiries' => 'enquiries',
            'settings' => 'settings',
            'activity-logs' => 'settings',
        ];

        $requiredLevel = in_array($method, ['GET', 'HEAD'], true) ? 'view' : 'edit';

        // RBAC permission test probe: GET /api/v1/admin/rbac/{module}?level=view|edit
        if ($moduleSegment === 'rbac' && isset($segments[1]) && in_array($segments[1], Auth::ADMIN_MODULE_KEYS, true)) {
            $levelParam = ($_GET['level'] ?? 'view') === 'edit' ? 'edit' : 'view';
            $admin = Auth::requireAdmin($segments[1], $levelParam);
            Response::ok([
                'allowed' => true,
                'module' => $segments[1],
                'levelChecked' => $levelParam,
                'role' => $admin['role'],
            ]);
        }

        if (!isset($moduleMap[$moduleSegment])) {
            Auth::requireAdmin('dashboard', 'view');
            Response::error('NOT_FOUND', 'Unknown admin API endpoint.', 404);
        }

        $moduleKey = $moduleMap[$moduleSegment];
        $admin = Auth::requireAdmin($moduleKey, $requiredLevel);

        if (!in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
            $session = Auth::currentAdminSession();
            Csrf::verify($session['csrfToken'] ?? null);
        }

        if ($moduleSegment === 'dashboard') {
            $subPath = substr($route, 16);
            handleAdminDashboardRoutes($method, $subPath === '' ? '/' : $subPath, $admin);
        }

        if ($moduleSegment === 'sections') {
            $subPath = substr($route, 15);
            handleAdminSectionRoutes($method, $subPath === '' ? '/' : $subPath, $admin);
        }

        if ($moduleSegment === 'categories') {
            $subPath = substr($route, 17);
            handleAdminCategoryRoutes($method, $subPath === '' ? '/' : $subPath, $admin);
        }

        if ($moduleSegment === 'products') {
            $subPath = substr($route, 15);
            handleAdminProductRoutes($method, $subPath === '' ? '/' : $subPath, $admin);
        }

        if ($moduleSegment === 'inventory') {
            $subPath = substr($route, 16);
            handleAdminInventoryRoutes($method, $subPath === '' ? '/' : $subPath, $admin);
        }

        if ($moduleSegment === 'reviews') {
            $subPath = substr($route, 14);
            handleAdminReviewRoutes($method, $subPath === '' ? '/' : $subPath, $admin);
        }

        if ($moduleSegment === 'offers') {
            $subPath = substr($route, 13);
            handleAdminOfferRoutes($method, $subPath === '' ? '/' : $subPath, $admin);
        }

        if ($moduleSegment === 'shipping') {
            $subPath = substr($route, 15);
            handleAdminShippingRoutes($method, $subPath === '' ? '/' : $subPath, $admin);
        }

        if ($moduleSegment === 'orders') {
            $subPath = substr($route, 13);
            handleAdminOrderRoutes($method, $subPath === '' ? '/' : $subPath, $admin);
        }

        if ($moduleSegment === 'returns') {
            $subPath = substr($route, 14);
            handleAdminReturnRoutes($method, $subPath === '' ? '/' : $subPath, $admin);
        }

        if ($moduleSegment === 'customers') {
            $subPath = substr($route, 16);
            handleAdminCustomerRoutes($method, $subPath === '' ? '/' : $subPath, $admin);
        }

        if ($moduleSegment === 'payments') {
            $subPath = substr($route, 15);
            handleAdminPaymentRoutes($method, $subPath === '' ? '/' : $subPath, $admin);
        }

        if ($moduleSegment === 'settings') {
            $subPath = substr($route, 15);
            handleAdminSettingsRoutes($method, $subPath === '' ? '/' : $subPath, $admin);
        }

        // Live Settings Activity Logs read route (owner-only verified)
        if ($method === 'GET' && $route === '/admin/activity-logs') {
            $limit = max(1, min(200, (int) ($_GET['limit'] ?? 50)));
            $stmt = Database::pdo()->prepare(
                'SELECT public_id AS id, user_name AS userName, user_role AS userRole,
                        module_key AS module, action, item_changed AS itemChanged, details, created_at AS timestamp
                 FROM activity_logs
                 ORDER BY id DESC
                 LIMIT ?'
            );
            $stmt->bindValue(1, $limit, \PDO::PARAM_INT);
            $stmt->execute();
            Response::ok(['logs' => $stmt->fetchAll()]);
        }

        Response::error(
            'NOT_IMPLEMENTED',
            "Admin '{$moduleKey}' endpoint is protected by RBAC and queued for the next backend step.",
            501
        );
    }

    Response::error('NOT_FOUND', 'API route not found.', 404);
} catch (HttpException $e) {
    Response::error($e->errorCode, $e->getMessage(), $e->statusCode, $e->fields);
} catch (\Throwable $e) {
    Response::logError('Unhandled API exception', $e);
    if (Env::isLocalContext()) {
        Response::writeLocalStderr('[KNM API] ' . get_class($e) . ': ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
    }
    Response::error('SERVER_ERROR', $diagnoseThrowable($e), 500);
}
