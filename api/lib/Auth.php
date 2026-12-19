<?php
declare(strict_types=1);

namespace KNM;

final class Auth
{
    public const CUSTOMER_COOKIE = 'knm_cust_sid';
    public const ADMIN_COOKIE = 'knm_admin_sid';

    /** @var string[] */
    public const ADMIN_MODULE_KEYS = [
        'dashboard',
        'products',
        'categories',
        'inventory',
        'offers',
        'orders',
        'customers',
        'payments',
        'shipping',
        'reviews',
        'content',
        'reports',
        'enquiries',
        'settings',
    ];

    private static ?array $customerSession = null;
    private static bool $customerLoaded = false;

    private static ?array $adminSession = null;
    private static bool $adminLoaded = false;

    public static function hashPassword(string $plain): string
    {
        $algo = defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_BCRYPT;
        $hash = password_hash($plain, $algo);
        if (!is_string($hash) || $hash === '') {
            throw new \RuntimeException('Failed to compute password hash.');
        }
        return $hash;
    }

    public static function verifyPassword(string $plain, string $hash): bool
    {
        return $hash !== '' && password_verify($plain, $hash);
    }

    public static function needsRehash(string $hash): bool
    {
        $algo = defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_BCRYPT;
        return password_needs_rehash($hash, $algo);
    }

    public static function setSessionCookie(string $name, string $rawToken, int $ttlSeconds): void
    {
        setcookie($name, $rawToken, [
            'expires' => time() + $ttlSeconds,
            'path' => '/',
            'secure' => Csrf::isHttpsRequest(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        $_COOKIE[$name] = $rawToken;
    }

    public static function clearSessionCookie(string $name): void
    {
        setcookie($name, '', [
            'expires' => time() - 3600,
            'path' => '/',
            'secure' => Csrf::isHttpsRequest(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        unset($_COOKIE[$name]);
    }

    /**
     * Loads and validates active customer session from cookie.
     * @return array{user: array<string, mixed>, csrfToken: string, tokenHash: string}|null
     */
    public static function currentCustomerSession(bool $forceReload = false): ?array
    {
        if (self::$customerLoaded && !$forceReload) {
            return self::$customerSession;
        }
        self::$customerLoaded = true;
        self::$customerSession = null;

        $raw = $_COOKIE[self::CUSTOMER_COOKIE] ?? '';
        if (!is_string($raw) || !preg_match('/^[a-f0-9]{64}$/', $raw)) {
            return null;
        }

        $tokenHash = hash('sha256', $raw);
        $pdo = Database::pdo();
        $stmt = $pdo->prepare(
            'SELECT cs.csrf_token, cs.expires_at,
                    u.id, u.public_id, u.name, u.email, u.mobile, u.active, u.created_at
             FROM customer_sessions cs
             INNER JOIN users u ON u.id = cs.user_id
             WHERE cs.token_hash = ?
             LIMIT 1'
        );
        $stmt->execute([$tokenHash]);
        $row = $stmt->fetch();

        if (!$row) {
            self::clearSessionCookie(self::CUSTOMER_COOKIE);
            return null;
        }

        if ($row['expires_at'] <= gmdate('Y-m-d H:i:s')) {
            $del = $pdo->prepare('DELETE FROM customer_sessions WHERE token_hash = ?');
            $del->execute([$tokenHash]);
            self::clearSessionCookie(self::CUSTOMER_COOKIE);
            return null;
        }

        if ((int) $row['active'] !== 1) {
            $del = $pdo->prepare('DELETE FROM customer_sessions WHERE user_id = ?');
            $del->execute([(int) $row['id']]);
            self::clearSessionCookie(self::CUSTOMER_COOKIE);
            return null;
        }

        self::$customerSession = [
            'user' => [
                'id' => (int) $row['id'],
                'public_id' => (string) $row['public_id'],
                'name' => (string) $row['name'],
                'email' => (string) $row['email'],
                'mobile' => (string) $row['mobile'],
                'active' => true,
                'created_at' => (string) $row['created_at'],
            ],
            'csrfToken' => (string) $row['csrf_token'],
            'tokenHash' => $tokenHash,
        ];

        return self::$customerSession;
    }

    /** @return array{user: array<string, mixed>, csrfToken: string, tokenHash: string} */
    public static function requireCustomer(): array
    {
        $session = self::currentCustomerSession();
        if ($session === null) {
            throw new HttpException('UNAUTHORIZED', 'Please sign in to your account.', 401);
        }
        return $session;
    }

    /** @return array{csrfToken: string} */
    public static function createCustomerSession(int $userId): array
    {
        $rawToken = bin2hex(random_bytes(32));
        $tokenHash = hash('sha256', $rawToken);
        $csrfToken = bin2hex(random_bytes(32));
        $ttlSeconds = max(3600, Env::int('SESSION_TTL_CUSTOMER_DAYS', 14) * 86400);
        $expiresAt = gmdate('Y-m-d H:i:s', time() + $ttlSeconds);

        $pdo = Database::pdo();
        $stmt = $pdo->prepare(
            'INSERT INTO customer_sessions (user_id, token_hash, csrf_token, ip_address, user_agent, expires_at)
             VALUES (?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $userId,
            $tokenHash,
            $csrfToken,
            RateLimiter::clientIp(),
            substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255),
            $expiresAt,
        ]);

        self::setSessionCookie(self::CUSTOMER_COOKIE, $rawToken, $ttlSeconds);
        self::$customerLoaded = false;

        return ['csrfToken' => $csrfToken];
    }

    public static function destroyCustomerSession(): void
    {
        $raw = $_COOKIE[self::CUSTOMER_COOKIE] ?? '';
        if (is_string($raw) && preg_match('/^[a-f0-9]{64}$/', $raw)) {
            $stmt = Database::pdo()->prepare('DELETE FROM customer_sessions WHERE token_hash = ?');
            $stmt->execute([hash('sha256', $raw)]);
        }
        self::clearSessionCookie(self::CUSTOMER_COOKIE);
        self::$customerSession = null;
        self::$customerLoaded = true;
    }

    /**
     * Loads and validates active admin session + 14-module permission matrix.
     * @return array{admin: array<string, mixed>, csrfToken: string, tokenHash: string}|null
     */
    public static function currentAdminSession(bool $forceReload = false): ?array
    {
        if (self::$adminLoaded && !$forceReload) {
            return self::$adminSession;
        }
        self::$adminLoaded = true;
        self::$adminSession = null;

        $raw = $_COOKIE[self::ADMIN_COOKIE] ?? '';
        if (!is_string($raw) || !preg_match('/^[a-f0-9]{64}$/', $raw)) {
            return null;
        }

        $tokenHash = hash('sha256', $raw);
        $pdo = Database::pdo();
        $stmt = $pdo->prepare(
            'SELECT s.csrf_token, s.expires_at,
                    a.id, a.public_id, a.name, a.email, a.role, a.active, a.created_at
             FROM admin_sessions s
             INNER JOIN admins a ON a.id = s.admin_id
             WHERE s.token_hash = ?
             LIMIT 1'
        );
        $stmt->execute([$tokenHash]);
        $row = $stmt->fetch();

        if (!$row) {
            self::clearSessionCookie(self::ADMIN_COOKIE);
            return null;
        }

        if ($row['expires_at'] <= gmdate('Y-m-d H:i:s')) {
            $del = $pdo->prepare('DELETE FROM admin_sessions WHERE token_hash = ?');
            $del->execute([$tokenHash]);
            self::clearSessionCookie(self::ADMIN_COOKIE);
            return null;
        }

        if ((int) $row['active'] !== 1) {
            $del = $pdo->prepare('DELETE FROM admin_sessions WHERE admin_id = ?');
            $del->execute([(int) $row['id']]);
            self::clearSessionCookie(self::ADMIN_COOKIE);
            return null;
        }

        $permissions = self::loadAdminPermissions((int) $row['id'], (string) $row['role']);

        self::$adminSession = [
            'admin' => [
                'id' => (int) $row['id'],
                'public_id' => (string) $row['public_id'],
                'name' => (string) $row['name'],
                'email' => (string) $row['email'],
                'role' => (string) $row['role'],
                'active' => true,
                'permissions' => $permissions,
                'created_at' => (string) $row['created_at'],
            ],
            'csrfToken' => (string) $row['csrf_token'],
            'tokenHash' => $tokenHash,
        ];

        return self::$adminSession;
    }

    /** @return array<string, string> */
    public static function loadAdminPermissions(int $adminId, string $role): array
    {
        $matrix = [];
        foreach (self::ADMIN_MODULE_KEYS as $key) {
            $matrix[$key] = $role === 'owner' ? 'edit' : 'none';
        }
        if ($role === 'owner') {
            return $matrix;
        }

        $stmt = Database::pdo()->prepare(
            'SELECT module_key, permission_level FROM admin_permissions WHERE admin_id = ?'
        );
        $stmt->execute([$adminId]);
        foreach ($stmt->fetchAll() as $permRow) {
            $m = (string) $permRow['module_key'];
            $lvl = (string) $permRow['permission_level'];
            if (array_key_exists($m, $matrix) && in_array($lvl, ['none', 'view', 'edit'], true)) {
                // Settings module is strictly owner-only even if a row exists
                $matrix[$m] = $m === 'settings' ? 'none' : $lvl;
            }
        }
        return $matrix;
    }

    /** @return array{csrfToken: string} */
    public static function createAdminSession(int $adminId): array
    {
        $rawToken = bin2hex(random_bytes(32));
        $tokenHash = hash('sha256', $rawToken);
        $csrfToken = bin2hex(random_bytes(32));
        $ttlSeconds = max(1800, Env::int('SESSION_TTL_ADMIN_HOURS', 12) * 3600);
        $expiresAt = gmdate('Y-m-d H:i:s', time() + $ttlSeconds);

        $pdo = Database::pdo();
        $stmt = $pdo->prepare(
            'INSERT INTO admin_sessions (admin_id, token_hash, csrf_token, ip_address, user_agent, expires_at)
             VALUES (?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $adminId,
            $tokenHash,
            $csrfToken,
            RateLimiter::clientIp(),
            substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255),
            $expiresAt,
        ]);

        self::setSessionCookie(self::ADMIN_COOKIE, $rawToken, $ttlSeconds);
        self::$adminLoaded = false;

        return ['csrfToken' => $csrfToken];
    }

    public static function destroyAdminSession(): void
    {
        $raw = $_COOKIE[self::ADMIN_COOKIE] ?? '';
        if (is_string($raw) && preg_match('/^[a-f0-9]{64}$/', $raw)) {
            $stmt = Database::pdo()->prepare('DELETE FROM admin_sessions WHERE token_hash = ?');
            $stmt->execute([hash('sha256', $raw)]);
        }
        self::clearSessionCookie(self::ADMIN_COOKIE);
        self::$adminSession = null;
        self::$adminLoaded = true;
    }

    /**
     * Enforces authentication, active account check, owner-only modules, and view/edit RBAC.
     * @return array<string, mixed> Admin user record
     */
    public static function requireAdmin(string $moduleKey, string $requiredLevel = 'view'): array
    {
        $session = self::currentAdminSession();
        if ($session === null) {
            throw new HttpException('ADMIN_UNAUTHORIZED', 'Admin authentication required.', 401);
        }

        $admin = $session['admin'];
        if (($admin['active'] ?? false) !== true) {
            throw new HttpException('ACCOUNT_DISABLED', 'This staff account is deactivated.', 403);
        }

        if ($admin['role'] === 'owner') {
            return $admin;
        }

        if ($moduleKey === 'settings') {
            throw new HttpException('FORBIDDEN', 'Only the store owner can access Settings.', 403);
        }

        $granted = (string) ($admin['permissions'][$moduleKey] ?? 'none');
        if ($granted === 'none') {
            throw new HttpException(
                'FORBIDDEN',
                "You do not have permission to access the '{$moduleKey}' module.",
                403
            );
        }

        if ($requiredLevel === 'edit' && $granted !== 'edit') {
            throw new HttpException(
                'FORBIDDEN',
                "View-only access: edit permission is required for '{$moduleKey}'.",
                403
            );
        }

        return $admin;
    }

    public static function formatCustomerResponse(array $user, array $addresses = []): array
    {
        return [
            'id' => (string) $user['public_id'],
            'name' => (string) $user['name'],
            'email' => (string) $user['email'],
            'mobile' => (string) $user['mobile'],
            'addresses' => $addresses,
            'active' => (bool) ($user['active'] ?? true),
            'createdAt' => gmdate('c', strtotime((string) $user['created_at'] . ' UTC') ?: time()),
        ];
    }

    public static function formatAdminResponse(array $admin): array
    {
        return [
            'id' => (string) $admin['public_id'],
            'name' => (string) $admin['name'],
            'email' => (string) $admin['email'],
            'role' => (string) $admin['role'],
            'password' => '',
            'active' => (bool) ($admin['active'] ?? true),
            'permissions' => $admin['permissions'],
            'createdAt' => gmdate('c', strtotime((string) $admin['created_at'] . ' UTC') ?: time()),
        ];
    }
}
