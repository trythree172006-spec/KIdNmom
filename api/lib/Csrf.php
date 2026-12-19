<?php
declare(strict_types=1);

namespace KNM;

final class Csrf
{
    public const PRE_COOKIE_NAME = 'knm_csrf_nonce';

    public static function isHttpsRequest(): bool
    {
        if (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off') {
            return true;
        }
        if (isset($_SERVER['SERVER_PORT']) && (int) $_SERVER['SERVER_PORT'] === 443) {
            return true;
        }
        if (
            Env::bool('TRUST_CF_PROXY', false) &&
            strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https'
        ) {
            return true;
        }
        return false;
    }

    public static function appKey(): string
    {
        $key = Env::get('APP_KEY');
        if ($key !== null && $key !== '') {
            return $key;
        }
        if (Env::get('APP_ENV', 'development') === 'production') {
            throw new \RuntimeException('APP_KEY must be set in production .env');
        }
        return 'dev-only-change-before-production-knm-app-key';
    }

    public static function issueOrReadToken(?string $sessionCsrfToken = null): string
    {
        if ($sessionCsrfToken !== null && $sessionCsrfToken !== '') {
            return $sessionCsrfToken;
        }

        $nonce = $_COOKIE[self::PRE_COOKIE_NAME] ?? '';
        if (!is_string($nonce) || !preg_match('/^[a-f0-9]{32}$/', $nonce)) {
            $nonce = bin2hex(random_bytes(16));
            setcookie(self::PRE_COOKIE_NAME, $nonce, [
                'expires' => time() + 86400,
                'path' => '/',
                'secure' => self::isHttpsRequest(),
                'httponly' => true,
                'samesite' => 'Lax',
            ]);
            $_COOKIE[self::PRE_COOKIE_NAME] = $nonce;
        }

        return hash_hmac('sha256', $nonce, self::appKey());
    }

    public static function verify(?string $sessionCsrfToken = null): void
    {
        $headerToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
        if (!is_string($headerToken) || $headerToken === '') {
            throw new HttpException('CSRF_INVALID', 'Missing security CSRF token.', 403);
        }

        if ($sessionCsrfToken !== null && $sessionCsrfToken !== '') {
            if (!hash_equals($sessionCsrfToken, $headerToken)) {
                throw new HttpException('CSRF_INVALID', 'Invalid or expired CSRF token.', 403);
            }
            return;
        }

        $nonce = $_COOKIE[self::PRE_COOKIE_NAME] ?? '';
        if (!is_string($nonce) || !preg_match('/^[a-f0-9]{32}$/', $nonce)) {
            throw new HttpException('CSRF_INVALID', 'Security cookie expired. Please refresh.', 403);
        }
        $expected = hash_hmac('sha256', $nonce, self::appKey());
        if (!hash_equals($expected, $headerToken)) {
            throw new HttpException('CSRF_INVALID', 'Invalid CSRF token.', 403);
        }
    }
}
