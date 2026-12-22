<?php
declare(strict_types=1);

use KNM\ActivityLogger;
use KNM\Auth;
use KNM\Csrf;
use KNM\HttpException;
use KNM\Response;
use KNM\Uploader;
use KNM\Validator;

/**
 * POST /api/v1/admin/upload
 * Multipart upload for jpg/png/webp images; re-encodes with GD into /uploads/<bucket>/YYYY/MM/.
 */
function handleAdminUploadRoute(): never
{
    if (Auth::currentAdminSession() === null) {
        throw new HttpException('ADMIN_UNAUTHORIZED', 'Admin authentication required.', 401);
    }

    $bucket = Validator::cleanString($_POST['bucket'] ?? 'products', 40);

    $bucketModuleMap = [
        'products' => 'products',
        'size-charts' => 'products',
        'categories' => 'categories',
        'sections' => 'categories',
        'banners' => 'content',
        'branding' => 'settings',
    ];

    if (!isset($bucketModuleMap[$bucket])) {
        throw new HttpException('INVALID_BUCKET', 'Upload bucket must be products, size-charts, categories, sections, banners, or branding.', 422);
    }

    $moduleKey = $bucketModuleMap[$bucket];
    $admin = Auth::requireAdmin($moduleKey, 'edit');

    $session = Auth::currentAdminSession();
    Csrf::verify($session['csrfToken'] ?? null);

    if (!isset($_FILES['file']) || !is_array($_FILES['file'])) {
        throw new HttpException('MISSING_FILE', 'Please select an image file to upload.', 422);
    }

    $stored = Uploader::storeUploadedImage($_FILES['file'], $bucket);

    ActivityLogger::log(
        $admin,
        $moduleKey,
        'Uploaded Image',
        "{$bucket}/{$stored['filename']}",
        "{$stored['mime']} ({$stored['width']}x{$stored['height']})"
    );

    Response::ok($stored, 201);
}
