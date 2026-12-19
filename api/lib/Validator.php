<?php
declare(strict_types=1);

namespace KNM;

final class Validator
{
    public static function cleanString(mixed $value, int $maxLength = 255): string
    {
        if (!is_string($value) && !is_numeric($value)) {
            return '';
        }
        $clean = trim((string) $value);
        if (mb_strlen($clean) > $maxLength) {
            $clean = mb_substr($clean, 0, $maxLength);
        }
        return $clean;
    }

    public static function email(mixed $value): ?string
    {
        if (!is_string($value)) {
            return null;
        }
        $clean = strtolower(trim($value));
        if ($clean === '' || strlen($clean) > 190) {
            return null;
        }
        return filter_var($clean, FILTER_VALIDATE_EMAIL) !== false ? $clean : null;
    }

    public static function indianMobile(mixed $value): ?string
    {
        if (!is_string($value) && !is_numeric($value)) {
            return null;
        }
        $digits = preg_replace('/\D+/', '', (string) $value) ?? '';
        if (strlen($digits) === 12 && str_starts_with($digits, '91')) {
            $digits = substr($digits, 2);
        } elseif (strlen($digits) === 11 && str_starts_with($digits, '0')) {
            $digits = substr($digits, 1);
        }
        if (!preg_match('/^[6-9]\d{9}$/', $digits)) {
            return null;
        }
        return $digits;
    }

    public static function passwordError(string $password): ?string
    {
        if (strlen($password) < 8) {
            return 'Password must be at least 8 characters long.';
        }
        if (strlen($password) > 128) {
            return 'Password must not exceed 128 characters.';
        }
        if (!preg_match('/[A-Za-z]/', $password) || !preg_match('/\d/', $password)) {
            return 'Password must include at least one letter and one number.';
        }
        return null;
    }

    /** @param array<string, string> $errors */
    public static function assertValid(array $errors, string $summary = 'Please check the highlighted fields.'): void
    {
        if ($errors !== []) {
            throw new HttpException('VALIDATION_ERROR', $summary, 422, $errors);
        }
    }
}
