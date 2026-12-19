<?php
declare(strict_types=1);

namespace KNM;

final class Uploader
{
    public const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
    public const MAX_DIMENSION_PX = 8000;

    /** @var array<string, int> */
    private const BUCKET_MAX_WIDTH = [
        'products' => 1000,
        'categories' => 1200,
        'size-charts' => 1000,
        'banners' => 1600,
        'branding' => 600,
        'returns' => 1000,
    ];

    public static function isAllowedBucket(string $bucket): bool
    {
        return array_key_exists($bucket, self::BUCKET_MAX_WIDTH);
    }

    /**
     * Validates real MIME bytes + image dimensions, strips EXIF/payloads by re-encoding
     * via GD, resizes proportionally, and stores under /uploads/<bucket>/YYYY/MM/<rand>.<ext>.
     *
     * @param array<string, mixed> $file $_FILES['file'] entry
     * @return array{url: string, filename: string, mime: string, sizeBytes: int, width: int, height: int}
     */
    public static function storeUploadedImage(array $file, string $bucket): array
    {
        if (!extension_loaded('fileinfo') || !class_exists(\finfo::class)) {
            throw new \RuntimeException('Missing required PHP extension: fileinfo.');
        }
        if (!extension_loaded('gd') || !function_exists('imagecreatetruecolor')) {
            throw new \RuntimeException('Missing required PHP extension: gd.');
        }

        if (!self::isAllowedBucket($bucket)) {
            throw new HttpException('INVALID_BUCKET', 'Unsupported upload bucket.', 422);
        }

        $uploadErr = (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE);
        if ($uploadErr !== UPLOAD_ERR_OK) {
            $message = match ($uploadErr) {
                UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => 'Uploaded file exceeds maximum allowed size (5 MB).',
                UPLOAD_ERR_NO_FILE => 'No file was uploaded.',
                default => 'File upload failed during transfer.',
            };
            throw new HttpException('UPLOAD_FAILED', $message, 422);
        }

        $tmpPath = (string) ($file['tmp_name'] ?? '');
        if ($tmpPath === '' || !is_file($tmpPath) || !is_uploaded_file($tmpPath)) {
            throw new HttpException('UPLOAD_FAILED', 'Invalid uploaded file reference.', 400);
        }

        $sizeBytes = (int) ($file['size'] ?? filesize($tmpPath) ?: 0);
        if ($sizeBytes <= 0 || $sizeBytes > self::MAX_FILE_BYTES) {
            throw new HttpException('FILE_TOO_LARGE', 'Image file must be between 1 byte and 5 MB.', 422);
        }

        // Strict magic-byte MIME detection (ignore untrusted client extension & Content-Type)
        if (!class_exists(\finfo::class)) {
            throw new \RuntimeException('PHP fileinfo extension is required for secure uploads.');
        }
        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $detectedMime = (string) $finfo->file($tmpPath);

        $allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
        if (!in_array($detectedMime, $allowedMimes, true)) {
            throw new HttpException(
                'INVALID_FILE_TYPE',
                'Only JPG, PNG, and WebP images are permitted.',
                422
            );
        }

        $imgInfo = @getimagesize($tmpPath);
        if ($imgInfo === false || empty($imgInfo[0]) || empty($imgInfo[1])) {
            throw new HttpException('CORRUPT_IMAGE', 'Uploaded file is not a valid readable image.', 422);
        }

        $srcW = (int) $imgInfo[0];
        $srcH = (int) $imgInfo[1];
        $imgType = (int) $imgInfo[2];

        if ($srcW > self::MAX_DIMENSION_PX || $srcH > self::MAX_DIMENSION_PX) {
            throw new HttpException(
                'IMAGE_TOO_LARGE',
                'Image dimensions exceed 8000x8000 pixels.',
                422
            );
        }

        $allowedImageTypes = [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP];
        if (!in_array($imgType, $allowedImageTypes, true)) {
            throw new HttpException('INVALID_FILE_TYPE', 'Unsupported internal image format.', 422);
        }

        $srcImg = self::loadGdImage($tmpPath, $imgType);
        if ($srcImg === null) {
            throw new HttpException('DECODE_FAILED', 'Unable to decode image pixels safely.', 422);
        }

        $maxWidth = self::BUCKET_MAX_WIDTH[$bucket];
        $scale = $srcW > $maxWidth ? ($maxWidth / $srcW) : 1.0;
        $dstW = max(1, (int) round($srcW * $scale));
        $dstH = max(1, (int) round($srcH * $scale));

        $dstImg = imagecreatetruecolor($dstW, $dstH);
        if ($dstImg === false) {
            imagedestroy($srcImg);
            throw new \RuntimeException('Failed to allocate GD image buffer.');
        }

        $useWebp = function_exists('imagewebp');
        if ($useWebp) {
            imagealphablending($dstImg, false);
            imagesavealpha($dstImg, true);
            $transparent = imagecolorallocatealpha($dstImg, 255, 255, 255, 127);
            imagefilledrectangle($dstImg, 0, 0, $dstW, $dstH, $transparent);
        } else {
            // Paint crisp light surface background if encoding fallback JPEG
            $white = imagecolorallocate($dstImg, 255, 255, 255);
            imagefilledrectangle($dstImg, 0, 0, $dstW, $dstH, $white);
        }

        imagecopyresampled($dstImg, $srcImg, 0, 0, 0, 0, $dstW, $dstH, $srcW, $srcH);
        imagedestroy($srcImg);

        $publicRoot = dirname(__DIR__, 2); // public_html (or workspace root locally)
        $subDir = $bucket . '/' . gmdate('Y/m');
        $targetDir = $publicRoot . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $subDir);

        if (!is_dir($targetDir) && !@mkdir($targetDir, 0755, true) && !is_dir($targetDir)) {
            imagedestroy($dstImg);
            throw new \RuntimeException('Unable to create upload destination folder.');
        }

        $ext = $useWebp ? 'webp' : 'jpg';
        $filename = bin2hex(random_bytes(16)) . '.' . $ext;
        $targetPath = $targetDir . DIRECTORY_SEPARATOR . $filename;

        $saved = $useWebp ? @imagewebp($dstImg, $targetPath, 82) : @imagejpeg($dstImg, $targetPath, 82);
        imagedestroy($dstImg);

        if (!$saved || !is_file($targetPath)) {
            throw new \RuntimeException('Failed to save re-encoded image file.');
        }

        @chmod($targetPath, 0644);
        $finalSize = (int) (filesize($targetPath) ?: 0);

        return [
            'url' => "/uploads/{$subDir}/{$filename}",
            'filename' => $filename,
            'mime' => $useWebp ? 'image/webp' : 'image/jpeg',
            'sizeBytes' => $finalSize,
            'width' => $dstW,
            'height' => $dstH,
        ];
    }

    private static function loadGdImage(string $path, int $imgType): ?\GdImage
    {
        $img = match ($imgType) {
            IMAGETYPE_JPEG => function_exists('imagecreatefromjpeg') ? @imagecreatefromjpeg($path) : false,
            IMAGETYPE_PNG => function_exists('imagecreatefrompng') ? @imagecreatefrompng($path) : false,
            IMAGETYPE_WEBP => function_exists('imagecreatefromwebp') ? @imagecreatefromwebp($path) : false,
            default => false,
        };
        if (!$img instanceof \GdImage) {
            return null;
        }
        imagepalettetotruecolor($img);
        imagealphablending($img, true);
        imagesavealpha($img, true);
        return $img;
    }
}
