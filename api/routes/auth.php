<?php
declare(strict_types=1);

use KNM\Auth;
use KNM\CartService;
use KNM\Csrf;
use KNM\Database;
use KNM\Env;
use KNM\HttpException;
use KNM\Mailer;
use KNM\RateLimiter;
use KNM\Response;
use KNM\Validator;

/**
 * Dispatches /api/v1/auth/* routes.
 */
function handleCustomerAuthRoutes(string $method, string $subPath): never
{
    // GET /api/v1/auth/csrf
    if ($method === 'GET' && $subPath === '/csrf') {
        Response::ok([
            'csrfToken' => Csrf::issueOrReadToken(null),
        ]);
    }

    // GET /api/v1/auth/me
    if ($method === 'GET' && $subPath === '/me') {
        $session = Auth::currentCustomerSession();
        if ($session === null) {
            Response::ok([
                'customer' => null,
                'csrfToken' => Csrf::issueOrReadToken(null),
            ]);
        }

        $addresses = fetchCustomerAddresses((int) $session['user']['id']);
        Response::ok([
            'customer' => Auth::formatCustomerResponse($session['user'], $addresses),
            'csrfToken' => $session['csrfToken'],
        ]);
    }

    // POST /api/v1/auth/register
    if ($method === 'POST' && $subPath === '/register') {
        Csrf::verify(null);
        $ip = RateLimiter::clientIp();
        RateLimiter::checkAndHit('cust_register_ip', $ip, 10, 900);

        $body = Response::jsonBody();
        $name = Validator::cleanString($body['name'] ?? '', 120);
        $email = Validator::email($body['email'] ?? '');
        $mobile = Validator::indianMobile($body['mobile'] ?? '');
        $password = (string) ($body['password'] ?? '');

        $errors = [];
        if (mb_strlen($name) < 2) {
            $errors['name'] = 'Please enter your full name (at least 2 characters).';
        }
        if ($email === null) {
            $errors['email'] = 'Please enter a valid email address.';
        }
        if ($mobile === null) {
            $errors['mobile'] = 'Please enter a valid 10-digit Indian mobile number.';
        }
        $pwError = Validator::passwordError($password);
        if ($pwError !== null) {
            $errors['password'] = $pwError;
        }
        Validator::assertValid($errors);

        $pdo = Database::pdo();
        $dupStmt = $pdo->prepare('SELECT id, email, mobile FROM users WHERE email = ? OR mobile = ? LIMIT 1');
        $dupStmt->execute([$email, $mobile]);
        $existing = $dupStmt->fetch();
        if ($existing) {
            throw new HttpException(
                'DUPLICATE_ACCOUNT',
                'An account with this email or mobile number already exists. Please sign in.',
                409
            );
        }

        $publicId = Database::uuid();
        $hash = Auth::hashPassword($password);

        $userId = Database::transaction(function (\PDO $db) use ($publicId, $name, $email, $mobile, $hash): int {
            $ins = $db->prepare(
                'INSERT INTO users (public_id, name, email, mobile, password_hash, active, last_login_at)
                 VALUES (?, ?, ?, ?, ?, 1, ?)'
            );
            $ins->execute([$publicId, $name, $email, $mobile, $hash, gmdate('Y-m-d H:i:s')]);
            return (int) $db->lastInsertId();
        });

        $sessionInfo = Auth::createCustomerSession($userId);
        CartService::mergeGuestIntoUser($userId);

        Mailer::queueAndTrySend(
            'customer_welcome',
            (string) $email,
            'Welcome to Kids N Mom',
            "Hi {$name},\n\nThank you for creating your Kids N Mom account. You can now manage delivery addresses and track orders anytime.\n\nWarm regards,\nKids N Mom"
        );

        $userRow = [
            'id' => $userId,
            'public_id' => $publicId,
            'name' => $name,
            'email' => $email,
            'mobile' => $mobile,
            'active' => 1,
            'created_at' => gmdate('Y-m-d H:i:s'),
        ];

        Response::ok([
            'customer' => Auth::formatCustomerResponse($userRow, []),
            'csrfToken' => $sessionInfo['csrfToken'],
        ], 201);
    }

    // POST /api/v1/auth/login
    if ($method === 'POST' && $subPath === '/login') {
        Csrf::verify(null);
        $body = Response::jsonBody();
        $identifier = Validator::cleanString($body['emailOrMobile'] ?? $body['email'] ?? '', 190);
        $password = (string) ($body['password'] ?? '');

        $errors = [];
        if ($identifier === '') {
            $errors['emailOrMobile'] = 'Enter your email address or 10-digit mobile number.';
        }
        if ($password === '') {
            $errors['password'] = 'Enter your password.';
        }
        Validator::assertValid($errors);

        $ip = RateLimiter::clientIp();
        $cleanLower = strtolower($identifier);
        RateLimiter::checkAndHit('cust_login', "{$ip}|{$cleanLower}", 5, 900);

        $emailCandidate = Validator::email($identifier);
        $mobileCandidate = Validator::indianMobile($identifier);

        $pdo = Database::pdo();
        if ($emailCandidate !== null) {
            $stmt = $pdo->prepare('SELECT * FROM users WHERE email = ? LIMIT 1');
            $stmt->execute([$emailCandidate]);
        } elseif ($mobileCandidate !== null) {
            $stmt = $pdo->prepare('SELECT * FROM users WHERE mobile = ? LIMIT 1');
            $stmt->execute([$mobileCandidate]);
        } else {
            throw new HttpException('INVALID_CREDENTIALS', 'Invalid email/mobile or password.', 401);
        }

        $user = $stmt->fetch();
        if (!$user || !Auth::verifyPassword($password, (string) ($user['password_hash'] ?? ''))) {
            throw new HttpException('INVALID_CREDENTIALS', 'Invalid email/mobile or password.', 401);
        }

        if ((int) $user['active'] !== 1) {
            throw new HttpException(
                'ACCOUNT_DISABLED',
                'This customer account has been deactivated. Please contact customer support.',
                403
            );
        }

        RateLimiter::clear('cust_login', "{$ip}|{$cleanLower}");

        if (Auth::needsRehash((string) $user['password_hash'])) {
            $rehash = $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?');
            $rehash->execute([Auth::hashPassword($password), (int) $user['id']]);
        }

        $upd = $pdo->prepare('UPDATE users SET last_login_at = ? WHERE id = ?');
        $upd->execute([gmdate('Y-m-d H:i:s'), (int) $user['id']]);

        $sessionInfo = Auth::createCustomerSession((int) $user['id']);
        CartService::mergeGuestIntoUser((int) $user['id']);
        $addresses = fetchCustomerAddresses((int) $user['id']);

        Response::ok([
            'customer' => Auth::formatCustomerResponse($user, $addresses),
            'csrfToken' => $sessionInfo['csrfToken'],
        ]);
    }

    // POST /api/v1/auth/logout
    if ($method === 'POST' && $subPath === '/logout') {
        $session = Auth::currentCustomerSession();
        Csrf::verify($session['csrfToken'] ?? null);
        Auth::destroyCustomerSession();

        Response::ok([
            'loggedOut' => true,
            'csrfToken' => Csrf::issueOrReadToken(null),
        ]);
    }

    // PATCH or PUT /api/v1/auth/profile
    if (($method === 'PATCH' || $method === 'PUT') && $subPath === '/profile') {
        $session = Auth::requireCustomer();
        Csrf::verify($session['csrfToken']);

        $body = Response::jsonBody();
        $name = Validator::cleanString($body['name'] ?? '', 120);
        $mobile = Validator::indianMobile($body['mobile'] ?? '');

        $errors = [];
        if (mb_strlen($name) < 2) {
            $errors['name'] = 'Please enter your full name (at least 2 characters).';
        }
        if ($mobile === null) {
            $errors['mobile'] = 'Please enter a valid 10-digit Indian mobile number.';
        }
        Validator::assertValid($errors);

        $userId = (int) $session['user']['id'];
        $pdo = Database::pdo();
        $dup = $pdo->prepare('SELECT id FROM users WHERE mobile = ? AND id <> ? LIMIT 1');
        $dup->execute([$mobile, $userId]);
        if ($dup->fetch()) {
            throw new HttpException(
                'MOBILE_IN_USE',
                'This mobile number is already registered with another account.',
                409
            );
        }

        $upd = $pdo->prepare('UPDATE users SET name = ?, mobile = ? WHERE id = ?');
        $upd->execute([$name, $mobile, $userId]);

        $fresh = Auth::currentCustomerSession(true);
        $addresses = fetchCustomerAddresses($userId);

        Response::ok([
            'customer' => Auth::formatCustomerResponse($fresh['user'] ?? $session['user'], $addresses),
        ]);
    }

    // POST /api/v1/auth/change-password
    if ($method === 'POST' && $subPath === '/change-password') {
        $session = Auth::requireCustomer();
        Csrf::verify($session['csrfToken']);

        $body = Response::jsonBody();
        $currentPassword = (string) ($body['currentPassword'] ?? '');
        $newPassword = (string) ($body['newPassword'] ?? '');

        $errors = [];
        if ($currentPassword === '') {
            $errors['currentPassword'] = 'Enter your current password.';
        }
        $pwError = Validator::passwordError($newPassword);
        if ($pwError !== null) {
            $errors['newPassword'] = $pwError;
        }
        Validator::assertValid($errors);

        $userId = (int) $session['user']['id'];
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT password_hash FROM users WHERE id = ? LIMIT 1');
        $stmt->execute([$userId]);
        $row = $stmt->fetch();

        if (!$row || !Auth::verifyPassword($currentPassword, (string) ($row['password_hash'] ?? ''))) {
            throw new HttpException('INVALID_CREDENTIALS', 'Current password is incorrect.', 401);
        }

        $newHash = Auth::hashPassword($newPassword);
        Database::transaction(function (\PDO $db) use ($userId, $newHash, $session): void {
            $upd = $db->prepare('UPDATE users SET password_hash = ? WHERE id = ?');
            $upd->execute([$newHash, $userId]);

            // Revoke all other customer sessions for safety
            $del = $db->prepare('DELETE FROM customer_sessions WHERE user_id = ? AND token_hash <> ?');
            $del->execute([$userId, $session['tokenHash']]);
        });

        Response::ok([
            'changed' => true,
            'message' => 'Your password has been updated.',
        ]);
    }

    // POST /api/v1/auth/forgot-password
    if ($method === 'POST' && $subPath === '/forgot-password') {
        Csrf::verify(null);
        $body = Response::jsonBody();
        $email = Validator::email($body['email'] ?? '');

        if ($email === null) {
            Validator::assertValid(['email' => 'Please enter a valid email address.']);
        }

        $ip = RateLimiter::clientIp();
        RateLimiter::checkAndHit('cust_forgot_ip', $ip, 10, 900);
        RateLimiter::checkAndHit('cust_forgot_email', $email, 5, 900);

        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT id, name, active FROM users WHERE email = ? LIMIT 1');
        $stmt->execute([$email]);
        $user = $stmt->fetch();

        if ($user && (int) $user['active'] === 1) {
            $rawToken = bin2hex(random_bytes(16));
            $pepper = Env::get('OTP_PEPPER', Csrf::appKey()) ?? Csrf::appKey();
            $tokenHash = hash('sha256', $rawToken . $pepper);
            $expiresAt = gmdate('Y-m-d H:i:s', time() + 1800); // 30 minutes

            Database::transaction(function (\PDO $db) use ($email, $tokenHash, $expiresAt): void {
                $inv = $db->prepare(
                    "UPDATE otp_tokens SET consumed_at = ?
                     WHERE email = ? AND purpose = 'reset_password' AND consumed_at IS NULL"
                );
                $inv->execute([gmdate('Y-m-d H:i:s'), $email]);

                $ins = $db->prepare(
                    "INSERT INTO otp_tokens (email, otp_hash, purpose, attempts, expires_at)
                     VALUES (?, ?, 'reset_password', 0, ?)"
                );
                $ins->execute([$email, $tokenHash, $expiresAt]);
            });

            $appUrl = rtrim((string) Env::get('APP_URL', 'https://yourdomain.com'), '/');
            $resetUrl = $appUrl . '/account?resetEmail=' . urlencode($email) . '&resetToken=' . urlencode($rawToken);
            $bodyText = "Hi {$user['name']},\n\nWe received a request to reset your Kids N Mom password.\n\n"
                . "Reset Token: {$rawToken}\n"
                . "Direct Link: {$resetUrl}\n\n"
                . "This token expires in 30 minutes. If you did not request a reset, you can safely ignore this email.";

            Mailer::queueAndTrySend(
                'password_reset',
                $email,
                'Reset Your Kids N Mom Password',
                $bodyText
            );
        }

        Response::ok([
            'sent' => true,
            'message' => 'If an active account exists for that email, password reset instructions have been sent.',
        ]);
    }

    // POST /api/v1/auth/reset-password
    if ($method === 'POST' && $subPath === '/reset-password') {
        Csrf::verify(null);
        $body = Response::jsonBody();
        $email = Validator::email($body['email'] ?? '');
        $token = trim((string) ($body['token'] ?? ''));
        $newPassword = (string) ($body['newPassword'] ?? '');

        $errors = [];
        if ($email === null) {
            $errors['email'] = 'Enter a valid email address.';
        }
        if ($token === '') {
            $errors['token'] = 'Enter the password reset token sent to your email.';
        }
        $pwError = Validator::passwordError($newPassword);
        if ($pwError !== null) {
            $errors['newPassword'] = $pwError;
        }
        Validator::assertValid($errors);

        $ip = RateLimiter::clientIp();
        RateLimiter::checkAndHit('cust_reset', "{$ip}|{$email}", 5, 900);

        $pdo = Database::pdo();
        $stmt = $pdo->prepare(
            "SELECT id, otp_hash, attempts, expires_at
             FROM otp_tokens
             WHERE email = ? AND purpose = 'reset_password' AND consumed_at IS NULL
             ORDER BY id DESC
             LIMIT 1"
        );
        $stmt->execute([$email]);
        $otpRow = $stmt->fetch();

        if (!$otpRow || $otpRow['expires_at'] <= gmdate('Y-m-d H:i:s')) {
            throw new HttpException('INVALID_TOKEN', 'Reset token is invalid or has expired.', 400);
        }

        if ((int) $otpRow['attempts'] >= 5) {
            throw new HttpException('TOKEN_LOCKED', 'Too many invalid reset attempts. Request a new token.', 429);
        }

        $pepper = Env::get('OTP_PEPPER', Csrf::appKey()) ?? Csrf::appKey();
        $submittedHash = hash('sha256', $token . $pepper);

        if (!hash_equals((string) $otpRow['otp_hash'], $submittedHash)) {
            $inc = $pdo->prepare('UPDATE otp_tokens SET attempts = attempts + 1 WHERE id = ?');
            $inc->execute([(int) $otpRow['id']]);
            throw new HttpException('INVALID_TOKEN', 'Invalid reset token.', 400);
        }

        $uStmt = $pdo->prepare('SELECT id, active FROM users WHERE email = ? LIMIT 1');
        $uStmt->execute([$email]);
        $user = $uStmt->fetch();
        if (!$user || (int) $user['active'] !== 1) {
            $consume = $pdo->prepare('UPDATE otp_tokens SET consumed_at = ? WHERE id = ?');
            $consume->execute([gmdate('Y-m-d H:i:s'), (int) $otpRow['id']]);
            throw new HttpException('ACCOUNT_DISABLED', 'This account is unavailable or deactivated.', 403);
        }

        $newHash = Auth::hashPassword($newPassword);
        $nowUtc = gmdate('Y-m-d H:i:s');

        Database::transaction(function (\PDO $db) use ($user, $otpRow, $newHash, $nowUtc): void {
            $upd = $db->prepare('UPDATE users SET password_hash = ? WHERE id = ?');
            $upd->execute([$newHash, (int) $user['id']]);

            $consume = $db->prepare('UPDATE otp_tokens SET consumed_at = ? WHERE id = ?');
            $consume->execute([$nowUtc, (int) $otpRow['id']]);

            $revoke = $db->prepare('DELETE FROM customer_sessions WHERE user_id = ?');
            $revoke->execute([(int) $user['id']]);
        });

        RateLimiter::clear('cust_reset', "{$ip}|{$email}");

        Response::ok([
            'reset' => true,
            'message' => 'Your password has been reset. You can now sign in.',
        ]);
    }

    Response::error('NOT_FOUND', 'Customer auth endpoint not found.', 404);
}

/** @return array<int, array<string, mixed>> */
function fetchCustomerAddresses(int $userId): array
{
    $stmt = Database::pdo()->prepare(
        'SELECT public_id, label, full_name, mobile, house_flat, street_area, landmark,
                city, district, state, pin_code, country, formatted_address, is_default
         FROM addresses
         WHERE user_id = ?
         ORDER BY is_default DESC, id DESC'
    );
    $stmt->execute([$userId]);

    $rows = [];
    foreach ($stmt->fetchAll() as $r) {
        $rows[] = [
            'id' => (string) $r['public_id'],
            'label' => $r['label'] !== null ? (string) $r['label'] : null,
            'fullName' => (string) $r['full_name'],
            'mobile' => (string) $r['mobile'],
            'houseFlat' => (string) $r['house_flat'],
            'streetArea' => (string) $r['street_area'],
            'landmark' => (string) $r['landmark'],
            'city' => (string) $r['city'],
            'district' => (string) $r['district'],
            'state' => (string) $r['state'],
            'pinCode' => (string) $r['pin_code'],
            'country' => (string) $r['country'],
            'formatted' => (string) $r['formatted_address'],
            'isDefault' => (bool) $r['is_default'],
        ];
    }

    return $rows;
}
