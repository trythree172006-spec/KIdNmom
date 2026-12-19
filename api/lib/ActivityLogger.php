<?php
declare(strict_types=1);

namespace KNM;

final class ActivityLogger
{
    /** @param array<string, mixed> $admin */
    public static function log(
        array $admin,
        string $moduleKey,
        string $action,
        string $itemChanged,
        ?string $details = null
    ): void {
        $stmt = Database::pdo()->prepare(
            'INSERT INTO activity_logs
              (public_id, admin_id, user_name, user_role, module_key, action, item_changed, details, ip_address)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            Database::uuid(),
            $admin['id'] ?? null,
            (string) ($admin['name'] ?? 'Admin'),
            (string) ($admin['role'] ?? 'staff'),
            $moduleKey,
            Validator::cleanString($action, 100),
            Validator::cleanString($itemChanged, 220),
            $details !== null ? Validator::cleanString($details, 2000) : null,
            RateLimiter::clientIp(),
        ]);
    }
}
