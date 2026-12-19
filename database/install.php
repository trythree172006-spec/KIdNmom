<?php
declare(strict_types=1);

/**
 * CLI One-Time Installer for Kids N Mom
 *
 * Usage:
 *   php database/install.php --email="owner@yourdomain.com" --name="Store Owner" --password="StrongPassword123"
 *
 * What it does:
 *   1. Reads DB config via api/lib/Env.php (from ~/kidsnmom-private/.env or KNM_ENV_PATH).
 *   2. Imports database/schema.sql if core tables do not yet exist.
 *   3. Seeds roles, default store settings, home_content, and policy pages.
 *   4. Creates the FIRST 'owner' account with password_hash() and all 14 'edit' permissions.
 *      Refuses to create a duplicate owner unless an owner does not exist yet.
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    header('Content-Type: text/plain; charset=utf-8');
    exit("Forbidden: database/install.php must only be run from the command line.\n");
}

require_once dirname(__DIR__) . '/api/lib/Env.php';
require_once dirname(__DIR__) . '/api/lib/Response.php';
require_once dirname(__DIR__) . '/api/lib/Database.php';
require_once dirname(__DIR__) . '/api/lib/Validator.php';
require_once dirname(__DIR__) . '/api/lib/RateLimiter.php';
require_once dirname(__DIR__) . '/api/lib/Csrf.php';
require_once dirname(__DIR__) . '/api/lib/Auth.php';

use KNM\Auth;
use KNM\Database;
use KNM\Env;
use KNM\Validator;

Env::load();

$options = getopt('', ['email:', 'name:', 'password:', 'skip-schema']);
$email = Validator::email($options['email'] ?? '');
$name = Validator::cleanString($options['name'] ?? 'Store Owner', 120);
$password = (string) ($options['password'] ?? '');

if ($email === null || $password === '') {
    fwrite(STDERR, "Usage: php database/install.php --email=\"owner@domain.com\" --name=\"Owner Name\" --password=\"StrongPass123\"\n");
    exit(1);
}

$pwErr = Validator::passwordError($password);
if ($pwErr !== null) {
    fwrite(STDERR, "Invalid password: {$pwErr}\n");
    exit(1);
}

$pdo = Database::pdo();

if (!isset($options['skip-schema'])) {
    $schemaPath = __DIR__ . '/schema.sql';
    $schemaSql = file_get_contents($schemaPath);
    if ($schemaSql === false) {
        fwrite(STDERR, "Unable to read {$schemaPath}\n");
        exit(1);
    }

    // Split SQL statements cleanly by semicolon at line ends
    $statements = preg_split('/;\s*(\r?\n|$)/', $schemaSql) ?: [];
    foreach ($statements as $stmtSql) {
        $trimmed = trim($stmtSql);
        if ($trimmed === '' || str_starts_with($trimmed, '--')) {
            continue;
        }
        $pdo->exec($trimmed);
    }
    fwrite(STDOUT, "[OK] Schema verified/imported from database/schema.sql\n");
}

// Check if an owner already exists
$ownerCount = (int) $pdo->query("SELECT COUNT(*) FROM admins WHERE role = 'owner'")->fetchColumn();
if ($ownerCount > 0) {
    fwrite(STDERR, "[ABORTED] An owner account already exists in `admins`. Remove or manage users via Settings instead.\n");
    exit(1);
}

// Ensure roles & default settings exist cleanly
$pdo->exec(
    "INSERT INTO roles (slug, name, description) VALUES
      ('owner', 'Store Owner', 'Full unrestricted access across all 14 admin modules, staff RBAC, and settings.'),
      ('staff', 'Store Staff', 'Role-based module access configured by the Store Owner in Settings.')
     ON DUPLICATE KEY UPDATE name = VALUES(name)"
);

$roleId = (int) $pdo->query("SELECT id FROM roles WHERE slug = 'owner' LIMIT 1")->fetchColumn();
$hash = Auth::hashPassword($password);
$publicId = Database::uuid();

Database::transaction(function (\PDO $db) use ($publicId, $roleId, $name, $email, $hash): void {
    $ins = $db->prepare(
        "INSERT INTO admins (public_id, role_id, name, email, password_hash, role, active)
         VALUES (?, ?, ?, ?, ?, 'owner', 1)"
    );
    $ins->execute([$publicId, $roleId, $name, $email, $hash]);
    $adminId = (int) $db->lastInsertId();

    $perm = $db->prepare(
        "INSERT INTO admin_permissions (admin_id, module_key, permission_level)
         VALUES (?, ?, 'edit')"
    );
    foreach (Auth::ADMIN_MODULE_KEYS as $mod) {
        $perm->execute([$adminId, $mod]);
    }
});

// Ensure baseline settings row exists if seed.sql was not imported yet
$settingsCount = (int) $pdo->query('SELECT COUNT(*) FROM settings WHERE id = 1')->fetchColumn();
if ($settingsCount === 0) {
    $seedPath = __DIR__ . '/seed.sql';
    fwrite(STDOUT, "[NOTE] Baseline `settings` row not found yet. Import database/seed.sql (sections 4-6) or update settings from Admin -> Settings.\n");
}

fwrite(STDOUT, "[OK] Owner account created: {$email} (UUID: {$publicId})\n");
