<?php
declare(strict_types=1);

use KNM\ActivityLogger;
use KNM\Auth;
use KNM\Csrf;
use KNM\Database;
use KNM\HttpException;
use KNM\RateLimiter;
use KNM\Response;
use KNM\Validator;

/**
 * Dispatches /api/v1/admin/auth/* endpoints.
 */
function handleAdminAuthRoutes(string $method, string $subPath): never
{
    // GET /api/v1/admin/auth/me
    if ($method === 'GET' && $subPath === '/me') {
        $session = Auth::currentAdminSession();
        if ($session === null) {
            Response::ok([
                'admin' => null,
                'csrfToken' => Csrf::issueOrReadToken(null),
            ]);
        }

        Response::ok([
            'admin' => Auth::formatAdminResponse($session['admin']),
            'csrfToken' => $session['csrfToken'],
        ]);
    }

    // POST /api/v1/admin/auth/login
    if ($method === 'POST' && $subPath === '/login') {
        Csrf::verify(null);
        $body = Response::jsonBody();
        $email = Validator::email($body['email'] ?? '');
        $password = (string) ($body['password'] ?? '');

        $errors = [];
        if ($email === null) {
            $errors['email'] = 'Please enter a valid admin email address.';
        }
        if ($password === '') {
            $errors['password'] = 'Please enter your password.';
        }
        Validator::assertValid($errors);

        $ip = RateLimiter::clientIp();
        RateLimiter::checkAndHit('admin_login', "{$ip}|{$email}", 5, 900);

        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT * FROM admins WHERE email = ? LIMIT 1');
        $stmt->execute([$email]);
        $adminRow = $stmt->fetch();

        if (!$adminRow || !Auth::verifyPassword($password, (string) ($adminRow['password_hash'] ?? ''))) {
            throw new HttpException('INVALID_CREDENTIALS', 'Incorrect admin email or password.', 401);
        }

        if ((int) $adminRow['active'] !== 1) {
            throw new HttpException(
                'ACCOUNT_DISABLED',
                'This admin/staff account has been deactivated by the store owner.',
                403
            );
        }

        RateLimiter::clear('admin_login', "{$ip}|{$email}");

        if (Auth::needsRehash((string) $adminRow['password_hash'])) {
            $rehash = $pdo->prepare('UPDATE admins SET password_hash = ? WHERE id = ?');
            $rehash->execute([Auth::hashPassword($password), (int) $adminRow['id']]);
        }

        $upd = $pdo->prepare('UPDATE admins SET last_login_at = ? WHERE id = ?');
        $upd->execute([gmdate('Y-m-d H:i:s'), (int) $adminRow['id']]);

        $sessionInfo = Auth::createAdminSession((int) $adminRow['id']);
        $permissions = Auth::loadAdminPermissions((int) $adminRow['id'], (string) $adminRow['role']);

        $formattedAdmin = [
            'id' => (int) $adminRow['id'],
            'public_id' => (string) $adminRow['public_id'],
            'name' => (string) $adminRow['name'],
            'email' => (string) $adminRow['email'],
            'role' => (string) $adminRow['role'],
            'active' => true,
            'permissions' => $permissions,
            'created_at' => (string) $adminRow['created_at'],
        ];

        ActivityLogger::log(
            $formattedAdmin,
            'dashboard',
            'Admin Sign In',
            "{$formattedAdmin['name']} ({$formattedAdmin['role']})"
        );

        Response::ok([
            'admin' => Auth::formatAdminResponse($formattedAdmin),
            'csrfToken' => $sessionInfo['csrfToken'],
        ]);
    }

    // POST /api/v1/admin/auth/logout
    if ($method === 'POST' && $subPath === '/logout') {
        $session = Auth::currentAdminSession();
        Csrf::verify($session['csrfToken'] ?? null);

        if ($session !== null) {
            ActivityLogger::log(
                $session['admin'],
                'dashboard',
                'Admin Sign Out',
                "{$session['admin']['name']} ({$session['admin']['role']})"
            );
        }

        Auth::destroyAdminSession();
        Response::ok([
            'loggedOut' => true,
            'csrfToken' => Csrf::issueOrReadToken(null),
        ]);
    }

    Response::error('NOT_FOUND', 'Admin auth endpoint not found.', 404);
}
