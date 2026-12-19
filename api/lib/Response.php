<?php
declare(strict_types=1);

namespace KNM;

final class HttpException extends \RuntimeException
{
    /** @param array<string, string>|null $fields */
    public function __construct(
        public readonly string $errorCode,
        string $message,
        public readonly int $statusCode = 400,
        public readonly ?array $fields = null
    ) {
        parent::__construct($message, $statusCode);
    }
}

final class Response
{
    public static function ok(mixed $data = null, int $status = 200, ?array $meta = null): never
    {
        while (ob_get_level() > 0) {
            @ob_end_clean();
        }
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        $payload = ['ok' => true, 'data' => $data];
        if ($meta !== null) {
            $payload['meta'] = $meta;
        }
        echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        exit;
    }

    /** @param array<string, string>|null $fields */
    public static function error(
        string $code,
        string $message,
        int $status = 400,
        ?array $fields = null
    ): never {
        while (ob_get_level() > 0) {
            @ob_end_clean();
        }
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        $err = [
            'code' => $code,
            'message' => $message,
        ];
        if ($fields !== null && $fields !== []) {
            $err['fields'] = $fields;
        }
        echo json_encode(['ok' => false, 'error' => $err], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    /** @return array<string, mixed> */
    public static function jsonBody(): array
    {
        $raw = file_get_contents('php://input');
        if ($raw === false || trim($raw) === '') {
            return [];
        }
        if (strlen($raw) > 2 * 1024 * 1024) {
            throw new HttpException('PAYLOAD_TOO_LARGE', 'Request payload exceeds maximum limit.', 413);
        }
        try {
            $decoded = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            throw new HttpException('INVALID_JSON', 'Malformed JSON request body.', 400);
        }
        if (!is_array($decoded)) {
            throw new HttpException('INVALID_JSON', 'JSON payload must decode to an object.', 400);
        }
        return $decoded;
    }

    public static function logError(string $message, ?\Throwable $e = null): void
    {
        $line = '[' . gmdate('Y-m-d\TH:i:s\Z') . '] ' . $message;
        if ($e !== null) {
            $line .= ' | ' . get_class($e) . ': ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine();
        }
        $line .= PHP_EOL;

        $errors = [];
        foreach (Env::logDirectories() as $logDir) {
            if (!is_dir($logDir)) {
                if (!@mkdir($logDir, 0750, true) && !is_dir($logDir)) {
                    $lastErr = error_get_last();
                    $errors[] = $logDir . ': mkdir failed (' . ($lastErr['message'] ?? 'permission denied') . ')';
                    continue;
                }
            }
            if (!is_writable($logDir)) {
                $errors[] = $logDir . ': directory not writable';
                continue;
            }
            $file = $logDir . DIRECTORY_SEPARATOR . 'php_errors.log';
            if (@file_put_contents($file, $line, FILE_APPEND | LOCK_EX) !== false) {
                return;
            }
            $lastErr = error_get_last();
            $errors[] = $file . ': write failed (' . ($lastErr['message'] ?? 'unknown error') . ')';
        }

        $fallbackMsg = '[KNM LOG WRITE FAILED: ' . implode('; ', $errors) . '] ' . trim($line);
        error_log($fallbackMsg);
        $stderr = @fopen('php://stderr', 'ab');
        if ($stderr !== false) {
            @fwrite($stderr, $fallbackMsg . PHP_EOL);
            @fclose($stderr);
        }
    }

    public static function writeLocalStderr(string $message): void
    {
        if (!Env::isLocalContext()) {
            return;
        }
        $line = '[' . gmdate('Y-m-d\TH:i:s\Z') . '] ' . $message . PHP_EOL;
        $stderr = @fopen('php://stderr', 'ab');
        if ($stderr !== false) {
            @fwrite($stderr, $line);
            @fclose($stderr);
            return;
        }
        error_log(trim($line));
    }
}
