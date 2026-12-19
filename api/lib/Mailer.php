<?php
declare(strict_types=1);

namespace KNM;

final class Mailer
{
    /**
     * Queues a transactional email in `notifications` and attempts immediate PHPMailer SMTP
     * delivery when PHPMailer + SMTP credentials are installed. Never throws on mail transport
     * failures so auth flows keep working smoothly and cron can retry queued rows.
     */
    public static function queueAndTrySend(
        string $eventType,
        string $recipientEmail,
        string $subject,
        string $bodyText,
        ?string $bodyHtml = null,
        ?int $relatedOrderId = null
    ): void {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare(
            'INSERT INTO notifications
              (channel, event_type, recipient, subject, body_text, body_html, related_order_id, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            'email',
            Validator::cleanString($eventType, 80),
            Validator::cleanString($recipientEmail, 190),
            Validator::cleanString($subject, 255),
            $bodyText,
            $bodyHtml,
            $relatedOrderId,
            'queued',
        ]);
        $notificationId = (int) $pdo->lastInsertId();

        self::trySendQueuedRow($notificationId, $recipientEmail, $subject, $bodyText, $bodyHtml);
    }

    private static function trySendQueuedRow(
        int $id,
        string $to,
        string $subject,
        string $text,
        ?string $html
    ): void {
        $phpmailerBase = __DIR__ . '/vendor/phpmailer/src';
        $smtpHost = Env::get('SMTP_HOST');
        $smtpUser = Env::get('SMTP_USER');
        $smtpPass = Env::get('SMTP_PASS');

        // Also log dev reset/OTP messages outside public_html when APP_ENV !== production and SMTP is not set
        if ($smtpHost === null || $smtpHost === '' || !is_file($phpmailerBase . '/PHPMailer.php')) {
            if (Env::get('APP_ENV', 'development') !== 'production') {
                Response::logError("DEV MAIL QUEUED [#{$id}] To: {$to} | Subject: {$subject} | Body: {$text}");
            }
            return;
        }

        try {
            require_once $phpmailerBase . '/Exception.php';
            require_once $phpmailerBase . '/PHPMailer.php';
            require_once $phpmailerBase . '/SMTP.php';

            $mail = new \PHPMailer\PHPMailer\PHPMailer(true);
            $mail->isSMTP();
            $mail->Host = $smtpHost;
            $mail->Port = Env::int('SMTP_PORT', 587);
            $mail->Timeout = 5;

            $enc = strtolower((string) Env::get('SMTP_ENCRYPTION', 'tls'));
            if ($enc === 'ssl') {
                $mail->SMTPSecure = \PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_SMTPS;
            } elseif ($enc === 'tls') {
                $mail->SMTPSecure = \PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_STARTTLS;
            }

            if ($smtpUser !== null && $smtpUser !== '') {
                $mail->SMTPAuth = true;
                $mail->Username = $smtpUser;
                $mail->Password = $smtpPass ?? '';
            }

            $fromEmail = Env::get('SMTP_FROM_EMAIL', $smtpUser ?? 'no-reply@example.com') ?? 'no-reply@example.com';
            $fromName = Env::get('SMTP_FROM_NAME', 'Kids N Mom') ?? 'Kids N Mom';
            $mail->CharSet = 'UTF-8';
            $mail->setFrom($fromEmail, $fromName);
            $mail->addAddress($to);
            $mail->Subject = $subject;
            if ($html !== null && $html !== '') {
                $mail->isHTML(true);
                $mail->Body = $html;
                $mail->AltBody = $text;
            } else {
                $mail->Body = $text;
            }

            $mail->send();
            $upd = Database::pdo()->prepare(
                "UPDATE notifications SET status = 'sent', attempts = attempts + 1, sent_at = ? WHERE id = ?"
            );
            $upd->execute([gmdate('Y-m-d H:i:s'), $id]);
        } catch (\Throwable $e) {
            Response::logError("SMTP immediate send failed for notification #{$id}", $e);
            $upd = Database::pdo()->prepare(
                'UPDATE notifications SET attempts = attempts + 1, last_error = ? WHERE id = ?'
            );
            $upd->execute([substr($e->getMessage(), 0, 500), $id]);
        }
    }
}
