<?php
declare(strict_types=1);

namespace KNM;

final class RateLimiter
{
    public static function clientIp(): string
    {
        if (Env::bool('TRUST_CF_PROXY', false) && !empty($_SERVER['HTTP_CF_CONNECTING_IP'])) {
            $ip = trim((string) $_SERVER['HTTP_CF_CONNECTING_IP']);
            if (filter_var($ip, FILTER_VALIDATE_IP) !== false) {
                return $ip;
            }
        }
        $remote = trim((string) ($_SERVER['REMOTE_ADDR'] ?? '127.0.0.1'));
        return filter_var($remote, FILTER_VALIDATE_IP) !== false ? $remote : '127.0.0.1';
    }

    public static function checkAndHit(string $scope, string $identifier, int $maxAttempts, int $windowSeconds): void
    {
        $bucketKey = substr($scope . ':' . hash('sha256', strtolower(trim($identifier))), 0, 120);
        $pdo = Database::pdo();
        $nowUtc = gmdate('Y-m-d H:i:s');
        $cutoffUtc = gmdate('Y-m-d H:i:s', time() - $windowSeconds);

        $row = Database::transaction(function (\PDO $db) use ($bucketKey, $nowUtc, $cutoffUtc): array {
            $stmt = $db->prepare('SELECT hits, window_start FROM rate_limits WHERE bucket_key = ? FOR UPDATE');
            $stmt->execute([$bucketKey]);
            $existing = $stmt->fetch();

            if (!$existing || $existing['window_start'] < $cutoffUtc) {
                $upsert = $db->prepare(
                    'INSERT INTO rate_limits (bucket_key, hits, window_start)
                     VALUES (?, 1, ?)
                     ON DUPLICATE KEY UPDATE hits = 1, window_start = VALUES(window_start)'
                );
                $upsert->execute([$bucketKey, $nowUtc]);
                return ['hits' => 1, 'window_start' => $nowUtc];
            }

            $nextHits = ((int) $existing['hits']) + 1;
            $upd = $db->prepare('UPDATE rate_limits SET hits = ? WHERE bucket_key = ?');
            $upd->execute([$nextHits, $bucketKey]);

            return ['hits' => $nextHits, 'window_start' => (string) $existing['window_start']];
        });

        if ((int) $row['hits'] > $maxAttempts) {
            $windowStartTs = strtotime($row['window_start'] . ' UTC') ?: time();
            $retryAfter = max(5, ($windowStartTs + $windowSeconds) - time());
            header("Retry-After: {$retryAfter}");
            throw new HttpException(
                'RATE_LIMITED',
                "Too many attempts. Please try again in {$retryAfter} seconds.",
                429
            );
        }
    }

    public static function clear(string $scope, string $identifier): void
    {
        $bucketKey = substr($scope . ':' . hash('sha256', strtolower(trim($identifier))), 0, 120);
        $stmt = Database::pdo()->prepare('DELETE FROM rate_limits WHERE bucket_key = ?');
        $stmt->execute([$bucketKey]);
    }
}
