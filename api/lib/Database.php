<?php
declare(strict_types=1);

namespace KNM;

use PDO;

final class Database
{
    private static ?PDO $pdo = null;
    private static ?string $lastErrorClass = null;

    public static function lastErrorClass(): ?string
    {
        return self::$lastErrorClass;
    }

    public static function sanitizeErrorText(string $text, string $password = ''): string
    {
        $sanitized = preg_replace('/(password|pwd|pass)\s*=\s*[^;\s&]+/i', '$1=[REDACTED]', $text) ?? $text;
        $sanitized = preg_replace('/(mysql:\/\/[^:\/\s]+:)[^@\s]+(@)/i', '$1[REDACTED]$2', $sanitized) ?? $sanitized;
        if ($password !== '') {
            $sanitized = str_replace([$password, rawurlencode($password)], '[REDACTED]', $sanitized);
        }
        return $sanitized;
    }

    public static function classifyError(\Throwable $e): string
    {
        $msg = $e->getMessage();
        if (!extension_loaded('pdo_mysql') || stripos($msg, 'could not find driver') !== false) {
            return 'driver_missing';
        }
        if (stripos($msg, 'Missing required') !== false || stripos($msg, 'Missing DB_') !== false || stripos($msg, '.env') !== false) {
            return 'config_missing';
        }

        $code = (string) $e->getCode();
        $driverCode = ($e instanceof \PDOException && isset($e->errorInfo[1])) ? (int) $e->errorInfo[1] : null;

        if ($driverCode === 1049 || $code === '1049' || stripos($msg, 'Unknown database') !== false) {
            return 'unknown_database';
        }
        if (in_array($driverCode, [1044, 1045, 1698], true) || in_array($code, ['1044', '1045', '1698'], true) || stripos($msg, 'Access denied') !== false) {
            return 'access_denied';
        }
        if (
            in_array($driverCode, [2002, 2003], true) ||
            in_array($code, ['2002', '2003'], true) ||
            stripos($msg, 'Connection refused') !== false ||
            stripos($msg, 'actively refused') !== false ||
            stripos($msg, 'No such file or directory') !== false
        ) {
            return 'connection_refused';
        }
        if (
            in_array($driverCode, [2005, 2006, 2013], true) ||
            in_array($code, ['2005', '2006', '2013'], true) ||
            stripos($msg, 'getaddrinfo') !== false ||
            stripos($msg, 'Unknown MySQL server host') !== false ||
            stripos($msg, 'timed out') !== false ||
            stripos($msg, 'gone away') !== false
        ) {
            return 'host_unreachable';
        }
        if (
            in_array($driverCode, [1115, 1273], true) ||
            in_array($code, ['1115', '1273'], true) ||
            stripos($msg, 'Unknown character set') !== false ||
            stripos($msg, 'Unknown collation') !== false ||
            stripos($msg, 'charset') !== false
        ) {
            return 'bad_charset';
        }
        if (
            $driverCode === 1064 ||
            $code === '42000' ||
            stripos($msg, 'MYSQL_ATTR') !== false ||
            stripos($msg, 'ATTR_INIT_COMMAND') !== false ||
            stripos($msg, 'SQL syntax') !== false ||
            stripos($msg, 'Invalid attribute') !== false ||
            stripos($msg, 'attribute') !== false ||
            stripos($msg, 'deprecated') !== false
        ) {
            return 'driver_option_error';
        }

        return 'other';
    }

    /** @return array<string, bool> */
    public static function diagnostics(): array
    {
        return [
            'db_host_set' => Env::has('DB_HOST'),
            'db_port_set' => Env::has('DB_PORT'),
            'db_name_set' => Env::anySet(['DB_NAME', 'DB_DATABASE']),
            'db_user_set' => Env::anySet(['DB_USER', 'DB_USERNAME']),
            'db_pass_set' => Env::anySet(['DB_PASS', 'DB_PASSWORD']),
            'pdo_mysql_loaded' => extension_loaded('pdo_mysql'),
        ];
    }

    public static function pdo(): PDO
    {
        if (self::$pdo instanceof PDO) {
            return self::$pdo;
        }

        self::$lastErrorClass = null;

        if (!extension_loaded('pdo_mysql')) {
            self::$lastErrorClass = 'driver_missing';
            Response::logError('Database connection failed [class=driver_missing]: Missing required PHP extension: pdo_mysql');
            throw new HttpException('DB_CONNECT_FAILED', 'Database connection failed.', 500);
        }

        $rawHost = trim((string) (Env::get('DB_HOST') ?? ''));
        $host = ($rawHost === '' || strtolower($rawHost) === 'localhost') ? '127.0.0.1' : $rawHost;
        $rawPort = trim((string) (Env::get('DB_PORT') ?? ''));
        $port = $rawPort !== '' ? $rawPort : '3306';
        $name = trim((string) (Env::firstValue(['DB_NAME', 'DB_DATABASE']) ?? ''));
        $user = trim((string) (Env::firstValue(['DB_USER', 'DB_USERNAME']) ?? ''));
        $pass = Env::firstValue(['DB_PASS', 'DB_PASSWORD'], '') ?? '';

        if ($name === '' || $user === '') {
            self::$lastErrorClass = 'config_missing';
            Response::logError('Database connection failed [class=config_missing]: Missing DB_NAME/DB_DATABASE or DB_USER/DB_USERNAME in .env');
            throw new HttpException('DB_CONNECT_FAILED', 'Database connection failed.', 500);
        }

        $dsn = "mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4";
        try {
            $pdo = new PDO($dsn, $user, $pass, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
            ]);
            $pdo->exec('SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci');
            $pdo->exec("SET time_zone = '+00:00'");
        } catch (\Throwable $e) {
            $class = self::classifyError($e);
            self::$lastErrorClass = $class;
            $sqlState = (string) $e->getCode();
            $driverCode = ($e instanceof \PDOException && isset($e->errorInfo[1])) ? (string) $e->errorInfo[1] : 'none';
            $safeMsg = self::sanitizeErrorText($e->getMessage(), $pass);
            $logLine = 'Database connection failed [exception=' . get_class($e) . '] [sqlstate=' . $sqlState . '] [driver=' . $driverCode . '] [class=' . $class . ']: ' . $safeMsg;
            Response::logError($logLine);
            if (Env::isLocalContext()) {
                Response::writeLocalStderr('[KNM DB] ' . $logLine);
            }
            throw new HttpException('DB_CONNECT_FAILED', 'Database connection failed.', 500);
        }

        self::$pdo = $pdo;
        return $pdo;
    }

    public static function uuid(): string
    {
        $bytes = random_bytes(16);
        $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
        $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
    }

    /**
     * @template T
     * @param callable(PDO): T $callback
     * @return T
     */
    public static function transaction(callable $callback): mixed
    {
        $pdo = self::pdo();
        $started = !$pdo->inTransaction();
        if ($started) {
            $pdo->beginTransaction();
        }
        try {
            $result = $callback($pdo);
            if ($started && $pdo->inTransaction()) {
                $pdo->commit();
            }
            return $result;
        } catch (\Throwable $e) {
            if ($started && $pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    }
}
