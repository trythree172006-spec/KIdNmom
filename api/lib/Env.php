<?php
declare(strict_types=1);

namespace KNM;

final class Env
{
    /** @var array<string, string> */
    private static array $vars = [];
    private static bool $loaded = false;
    private static ?string $loadedFile = null;
    private static ?string $envSource = null;
    private static ?string $loadError = null;

    public static function isLocalContext(): bool
    {
        if (PHP_SAPI === 'cli') {
            return true;
        }

        $appEnv = strtolower(trim((string) (
            self::$vars['APP_ENV']
            ?? $_ENV['APP_ENV']
            ?? (getenv('APP_ENV') ?: ($_SERVER['APP_ENV'] ?? ''))
        )));
        if ($appEnv === 'local') {
            return true;
        }

        $rawHost = (string) ($_SERVER['HTTP_HOST'] ?? $_SERVER['SERVER_NAME'] ?? '');
        $host = strtolower(trim($rawHost));
        if (str_starts_with($host, '[')) {
            $end = strpos($host, ']');
            $host = $end !== false ? substr($host, 1, $end - 1) : trim($host, '[]');
        } else {
            $colon = strpos($host, ':');
            if ($colon !== false) {
                $host = substr($host, 0, $colon);
            }
        }

        return in_array($host, ['127.0.0.1', 'localhost', '::1'], true);
    }

    public static function load(?string $explicitPath = null): void
    {
        if (self::$loaded && $explicitPath === null) {
            return;
        }

        self::$loadedFile = null;
        self::$envSource = null;
        self::$loadError = null;

        // 1. KNM_ENV_PATH environment variable (or explicit override)
        $envPath = $explicitPath ?? (getenv('KNM_ENV_PATH') ?: ($_SERVER['KNM_ENV_PATH'] ?? null));
        if (is_string($envPath) && trim($envPath) !== '') {
            $trimmedPath = trim($envPath);
            if (!is_file($trimmedPath)) {
                self::$loadError = 'Configured KNM_ENV_PATH file was not found.';
                self::$loaded = true;
                return;
            }
            if (!is_readable($trimmedPath)) {
                self::$loadError = 'Configured KNM_ENV_PATH file is unreadable.';
                self::$loaded = true;
                return;
            }
            self::parseFile($trimmedPath);
            self::$loadedFile = $trimmedPath;
            self::$envSource = 'env-var';
            self::$loaded = true;
            return;
        }

        // 2. ~/kidsnmom-private/.env (production location outside public_html)
        $homeDir = getenv('HOME') ?: ($_SERVER['HOME'] ?? '');
        $privateCandidates = array_filter([
            dirname(__DIR__, 3) . DIRECTORY_SEPARATOR . 'kidsnmom-private' . DIRECTORY_SEPARATOR . '.env',
            is_string($homeDir) && $homeDir !== '' ? rtrim($homeDir, '/\\') . DIRECTORY_SEPARATOR . 'kidsnmom-private' . DIRECTORY_SEPARATOR . '.env' : null,
            dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'kidsnmom-private' . DIRECTORY_SEPARATOR . '.env',
        ]);

        foreach ($privateCandidates as $path) {
            if (is_file($path)) {
                if (!is_readable($path)) {
                    self::$loadError = 'Private environment file is unreadable.';
                    self::$loaded = true;
                    return;
                }
                self::parseFile($path);
                self::$loadedFile = $path;
                self::$envSource = 'private-dir';
                self::$loaded = true;
                return;
            }
        }

        // 3. config/.env inside the project — allowed ONLY for local development / CLI
        $localConfig = dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'config' . DIRECTORY_SEPARATOR . '.env';
        if (is_file($localConfig)) {
            if (!self::isLocalContext()) {
                self::$loadError = 'Refused to load .env from inside the web root on a non-local host. Place configuration in ~/kidsnmom-private/.env outside public_html.';
                self::$loaded = true;
                return;
            }
            if (!is_readable($localConfig)) {
                self::$loadError = 'Local config/.env file is unreadable.';
                self::$loaded = true;
                return;
            }
            self::parseFile($localConfig);
            self::$loadedFile = $localConfig;
            self::$envSource = 'local-project';
            self::$loaded = true;
            return;
        }

        self::$loadError = 'Missing server configuration: .env file not found (checked KNM_ENV_PATH and ~/kidsnmom-private/.env).';
        self::$loaded = true;
    }

    public static function loadedFile(): ?string
    {
        self::load();
        return self::$loadedFile;
    }

    public static function hasFile(): bool
    {
        return self::loadedFile() !== null;
    }

    public static function source(): ?string
    {
        self::load();
        return self::$envSource;
    }

    public static function loadError(): ?string
    {
        self::load();
        return self::$loadError;
    }

    private static function parseFile(string $path): void
    {
        $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if ($lines === false) {
            return;
        }

        foreach ($lines as $index => $line) {
            if ($index === 0 && str_starts_with($line, "\xEF\xBB\xBF")) {
                $line = substr($line, 3);
            }
            $trimmed = trim($line);
            if ($trimmed === '' || str_starts_with($trimmed, '#') || str_starts_with($trimmed, ';')) {
                continue;
            }
            if (str_starts_with($trimmed, 'export ')) {
                $trimmed = trim(substr($trimmed, 7));
            }
            $eqPos = strpos($trimmed, '=');
            if ($eqPos === false) {
                continue;
            }

            $key = trim(substr($trimmed, 0, $eqPos));
            $value = trim(substr($trimmed, $eqPos + 1));

            if ($key === '') {
                continue;
            }

            // Strip surrounding quotes (with optional trailing comment) or inline comments on unquoted values
            if (preg_match('/^"([^"]*)"(?:\s+#.*)?$/', $value, $m)) {
                $value = $m[1];
            } elseif (preg_match("/^'([^']*)'(?:\\s+#.*)?$/", $value, $m)) {
                $value = $m[1];
            } elseif (preg_match('/^(.*?)\s+#.*$/', $value, $m)) {
                $value = trim($m[1]);
            } else {
                $value = trim($value);
            }

            self::$vars[$key] = $value;
            if (!array_key_exists($key, $_ENV)) {
                $_ENV[$key] = $value;
            }
        }
    }

    public static function get(string $key, ?string $default = null): ?string
    {
        self::load();
        if (array_key_exists($key, self::$vars)) {
            return self::$vars[$key];
        }
        if (array_key_exists($key, $_ENV)) {
            return (string) $_ENV[$key];
        }
        if (array_key_exists($key, $_SERVER)) {
            return (string) $_SERVER[$key];
        }
        $envVal = getenv($key);
        if ($envVal !== false) {
            return (string) $envVal;
        }
        return $default;
    }

    public static function has(string $key): bool
    {
        self::load();
        if (array_key_exists($key, self::$vars)) {
            return true;
        }
        if (array_key_exists($key, $_ENV) || array_key_exists($key, $_SERVER)) {
            return true;
        }
        return getenv($key) !== false;
    }

    /** @param list<string> $keys */
    public static function anySet(array $keys): bool
    {
        foreach ($keys as $key) {
            if (self::has($key)) {
                return true;
            }
        }
        return false;
    }

    /** @param list<string> $keys */
    public static function firstValue(array $keys, ?string $default = null): ?string
    {
        self::load();
        foreach ($keys as $key) {
            if (self::has($key)) {
                return self::get($key, $default);
            }
        }
        return $default;
    }

    public static function require(string $key): string
    {
        $val = self::get($key);
        if ($val === null || $val === '') {
            throw new \RuntimeException("Missing required environment configuration: {$key}");
        }
        return $val;
    }

    public static function bool(string $key, bool $default = false): bool
    {
        $val = self::get($key);
        if ($val === null) {
            return $default;
        }
        return in_array(strtolower(trim($val)), ['1', 'true', 'yes', 'on'], true);
    }

    public static function int(string $key, int $default = 0): int
    {
        $val = self::get($key);
        if ($val === null || !is_numeric($val)) {
            return $default;
        }
        return (int) $val;
    }

    public static function privateDir(): string
    {
        $custom = self::get('PRIVATE_DIR');
        if ($custom !== null && $custom !== '') {
            return rtrim($custom, '/\\');
        }
        $prodCandidate = dirname(__DIR__, 3) . DIRECTORY_SEPARATOR . 'kidsnmom-private';
        if (is_dir($prodCandidate)) {
            return $prodCandidate;
        }
        return dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'kidsnmom-private';
    }

    /** @return list<string> */
    public static function logDirectories(): array
    {
        $dirs = [];
        $custom = self::get('PRIVATE_DIR');
        if ($custom !== null && $custom !== '') {
            $dirs[] = rtrim($custom, '/\\') . DIRECTORY_SEPARATOR . 'logs';
        } else {
            $prodCandidate = dirname(__DIR__, 3) . DIRECTORY_SEPARATOR . 'kidsnmom-private';
            if (is_dir($prodCandidate)) {
                $dirs[] = $prodCandidate . DIRECTORY_SEPARATOR . 'logs';
            }

            $homeDir = getenv('HOME') ?: ($_SERVER['HOME'] ?? getenv('USERPROFILE') ?: '');
            if (is_string($homeDir) && $homeDir !== '') {
                $dirs[] = rtrim($homeDir, '/\\') . DIRECTORY_SEPARATOR . 'kidsnmom-private' . DIRECTORY_SEPARATOR . 'logs';
            }

            $dirs[] = dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'kidsnmom-private' . DIRECTORY_SEPARATOR . 'logs';
        }

        $dirs[] = dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR . 'logs';

        return array_values(array_unique($dirs));
    }
}
