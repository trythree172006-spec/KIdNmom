<?php
declare(strict_types=1);

use KNM\ActivityLogger;
use KNM\Database;
use KNM\HttpException;
use KNM\Response;
use KNM\Validator;

/**
 * Reads settings row id=1 with clean defaults matching src/data/settings.ts.
 * @return array<string, mixed>
 */
function fetchStoreSettingsFromDb(): array
{
    $defaults = [
        'brandName' => 'Kids N Mom',
        'tagline' => 'Gentle Fabrics for Little Ones & Thoughtful Maternity Wear',
        'logoText' => 'Kids N Mom',
        'logoUrl' => null,
        'faviconUrl' => null,
        'description' => 'Comfort-first organic cotton clothing for babies, kids, and expectant or nursing mothers.',
        'contactPhone' => '+91 00000 00000',
        'whatsappNumber' => '910000000000',
        'contactEmail' => 'care@kidsnmom-demo.example',
        'address' => '',
        'gstinPlaceholder' => '',
        'gstRatePercent' => 5.0,
        'hsnPlaceholder' => '6204 / 6111',
        'currencySymbol' => '₹',
        'shippingCharge' => 99.0,
        'freeShippingThreshold' => 1499.0,
        'estimatedDeliveryText' => '3–6 business days',
        'serviceableLocations' => 'All serviceable Indian PIN codes',
        'shippingRules' => '',
        'returnWindowDays' => 7,
        'codEnabled' => true,
        'onlinePaymentsEnabled' => true,
        'paymentMethods' => ['upi' => true, 'card' => true, 'netBanking' => true, 'cod' => true],
        'storeAvailable' => true,
        'maintenanceMode' => false,
        'maintenanceMessage' => 'We are refreshing our collection and preparing new arrivals. Please check back shortly.',
        'seoTitle' => 'Kids N Mom',
        'seoDescription' => '',
        'socialLinks' => ['instagram' => '', 'facebook' => '', 'pinterest' => ''],
        'footerNote' => '© Kids N Mom. All rights reserved.',
        'announcements' => [],
        'colors' => [
            'bg' => '#FAF7F5',
            'primary' => '#D81B60',
            'deep' => '#2B2D42',
            'accent' => '#B3144F',
            'card' => '#FFFFFF',
            'soft' => '#F3E8EE',
            'gold' => '#F4B400',
        ],
        'lowStockMessageThreshold' => 10,
        'freeShippingLabel' => 'All India Free Shipping',
        'taxNote' => 'Taxes included.',
        'introEnabled' => true,
        'updatedAt' => gmdate('c'),
    ];

    $row = Database::pdo()->query('SELECT * FROM settings WHERE id = 1 LIMIT 1')->fetch();
    if (!$row) {
        return $defaults;
    }

    $pm = json_decode((string) ($row['payment_methods_json'] ?? 'null'), true);
    $social = json_decode((string) ($row['social_links_json'] ?? 'null'), true);
    $announcements = json_decode((string) ($row['announcements_json'] ?? '[]'), true);
    $colors = json_decode((string) ($row['theme_colors_json'] ?? 'null'), true);

    return [
        'brandName' => (string) $row['brand_name'],
        'tagline' => (string) $row['tagline'],
        'logoText' => (string) $row['logo_text'],
        'logoUrl' => !empty($row['logo_url']) ? (string) $row['logo_url'] : null,
        'faviconUrl' => !empty($row['favicon_url']) ? (string) $row['favicon_url'] : null,
        'description' => (string) $row['description'],
        'contactPhone' => (string) $row['contact_phone'],
        'whatsappNumber' => (string) $row['whatsapp_number'],
        'contactEmail' => (string) $row['contact_email'],
        'address' => (string) $row['address'],
        'gstinPlaceholder' => (string) $row['gstin'],
        'gstRatePercent' => (float) $row['gst_rate_percent'],
        'hsnPlaceholder' => (string) $row['hsn_code'],
        'currencySymbol' => (string) $row['currency_symbol'],
        'shippingCharge' => (float) $row['shipping_charge'],
        'freeShippingThreshold' => (float) $row['free_shipping_threshold'],
        'estimatedDeliveryText' => (string) $row['estimated_delivery_text'],
        'serviceableLocations' => (string) ($row['serviceable_locations'] ?? ''),
        'shippingRules' => (string) ($row['shipping_rules'] ?? ''),
        'returnWindowDays' => (int) $row['return_window_days'],
        'codEnabled' => (bool) $row['cod_enabled'],
        'onlinePaymentsEnabled' => (bool) $row['online_payments_enabled'],
        'paymentMethods' => is_array($pm) ? array_merge($defaults['paymentMethods'], $pm) : $defaults['paymentMethods'],
        'storeAvailable' => (bool) $row['store_available'],
        'maintenanceMode' => (bool) $row['maintenance_mode'],
        'maintenanceMessage' => (string) ($row['maintenance_message'] ?? ''),
        'seoTitle' => (string) ($row['seo_title'] ?? ''),
        'seoDescription' => (string) ($row['seo_description'] ?? ''),
        'socialLinks' => is_array($social) ? array_merge($defaults['socialLinks'], $social) : $defaults['socialLinks'],
        'footerNote' => (string) ($row['footer_note'] ?? ''),
        'announcements' => is_array($announcements) ? $announcements : [],
        'colors' => is_array($colors) ? array_merge($defaults['colors'], $colors) : $defaults['colors'],
        'lowStockMessageThreshold' => isset($row['low_stock_message_threshold']) ? (int) $row['low_stock_message_threshold'] : 10,
        'freeShippingLabel' => (isset($row['free_shipping_label']) && $row['free_shipping_label'] !== '')
            ? (string) $row['free_shipping_label']
            : 'All India Free Shipping',
        'taxNote' => (isset($row['tax_note']) && $row['tax_note'] !== '')
            ? (string) $row['tax_note']
            : 'Taxes included.',
        'introEnabled' => array_key_exists('intro_enabled', $row) ? (bool) $row['intro_enabled'] : true,
        'updatedAt' => toIsoUtc((string) $row['updated_at']),
    ];
}

/**
 * GET /api/v1/settings (public storefront settings)
 */
function handlePublicSettingsRoutes(string $method): never
{
    if ($method !== 'GET') {
        Response::error('METHOD_NOT_ALLOWED', 'Only GET is supported on public settings.', 405);
    }
    Response::ok(['settings' => fetchStoreSettingsFromDb()]);
}

/**
 * GET / PUT / PATCH /api/v1/admin/settings (owner-only enforced by api/index.php RBAC)
 */
function handleAdminSettingsRoutes(string $method, string $subPath, array $admin): never
{
    $trimmed = trim($subPath, '/');
    if ($trimmed !== '') {
        Response::error('NOT_FOUND', 'Admin settings endpoint not found.', 404);
    }

    if ($method === 'GET') {
        Response::ok(['settings' => fetchStoreSettingsFromDb()]);
    }

    if ($method === 'PUT' || $method === 'PATCH') {
        $body = Response::jsonBody();
        $cur = fetchStoreSettingsFromDb();

        $pick = static function (string $camel, string $snake, mixed $fallback) use ($body): mixed {
            if (array_key_exists($camel, $body)) return $body[$camel];
            if (array_key_exists($snake, $body)) return $body[$snake];
            return $fallback;
        };

        $gstRate = $pick('gstRatePercent', 'gst_rate_percent', $cur['gstRatePercent']);
        $shippingCharge = $pick('shippingCharge', 'shipping_charge', $cur['shippingCharge']);
        $freeThreshold = $pick('freeShippingThreshold', 'free_shipping_threshold', $cur['freeShippingThreshold']);
        $returnDays = $pick('returnWindowDays', 'return_window_days', $cur['returnWindowDays']);
        $lowStockThreshold = $pick('lowStockMessageThreshold', 'low_stock_message_threshold', $cur['lowStockMessageThreshold']);

        $errors = [];
        if (!is_numeric($gstRate) || (float) $gstRate < 0 || (float) $gstRate > 28) {
            $errors['gstRatePercent'] = 'GST rate must be between 0 and 28.';
        }
        if (!is_numeric($shippingCharge) || (float) $shippingCharge < 0) {
            $errors['shippingCharge'] = 'Shipping charge must be 0 or greater.';
        }
        if (!is_numeric($freeThreshold) || (float) $freeThreshold < 0) {
            $errors['freeShippingThreshold'] = 'Free-shipping threshold must be 0 or greater.';
        }
        if (!is_numeric($returnDays) || (int) $returnDays < 0 || (int) $returnDays > 365) {
            $errors['returnWindowDays'] = 'Return window must be between 0 and 365 days.';
        }
        if (!is_numeric($lowStockThreshold) || (int) $lowStockThreshold < 0 || (int) $lowStockThreshold > 9999) {
            $errors['lowStockMessageThreshold'] = 'Low-stock threshold must be between 0 and 9999.';
        }
        Validator::assertValid($errors);

        $brandName = Validator::cleanString($pick('brandName', 'brand_name', $cur['brandName']), 140) ?: 'Kids N Mom';
        $tagline = Validator::cleanString($pick('tagline', 'tagline', $cur['tagline']), 255);
        $logoText = Validator::cleanString($pick('logoText', 'logo_text', $cur['logoText']), 140) ?: $brandName;
        $logoUrlRaw = $pick('logoUrl', 'logo_url', $cur['logoUrl']);
        $logoUrl = ($logoUrlRaw !== null && trim((string) $logoUrlRaw) !== '') ? Validator::cleanString($logoUrlRaw, 500) : null;
        $faviconRaw = $pick('faviconUrl', 'favicon_url', $cur['faviconUrl']);
        $faviconUrl = ($faviconRaw !== null && trim((string) $faviconRaw) !== '') ? Validator::cleanString($faviconRaw, 500) : null;
        $description = Validator::cleanString($pick('description', 'description', $cur['description']), 4000);
        $contactPhone = Validator::cleanString($pick('contactPhone', 'contact_phone', $cur['contactPhone']), 30);
        $whatsapp = Validator::cleanString($pick('whatsappNumber', 'whatsapp_number', $cur['whatsappNumber']), 30);
        $contactEmail = Validator::cleanString($pick('contactEmail', 'contact_email', $cur['contactEmail']), 190);
        $address = Validator::cleanString($pick('address', 'address', $cur['address']), 400);
        $gstin = Validator::cleanString($pick('gstinPlaceholder', 'gstin', $cur['gstinPlaceholder']), 40);
        $hsn = Validator::cleanString($pick('hsnPlaceholder', 'hsn_code', $cur['hsnPlaceholder']), 30);
        $currency = Validator::cleanString($pick('currencySymbol', 'currency_symbol', $cur['currencySymbol']), 10) ?: '₹';
        $estDelivery = Validator::cleanString($pick('estimatedDeliveryText', 'estimated_delivery_text', $cur['estimatedDeliveryText']), 160);
        $locations = Validator::cleanString($pick('serviceableLocations', 'serviceable_locations', $cur['serviceableLocations']), 4000);
        $shippingRules = Validator::cleanString($pick('shippingRules', 'shipping_rules', $cur['shippingRules']), 4000);

        $freeShippingLabel = Validator::cleanString($pick('freeShippingLabel', 'free_shipping_label', $cur['freeShippingLabel']), 160);
        if ($freeShippingLabel === '') {
            $freeShippingLabel = 'All India Free Shipping';
        }
        $taxNote = Validator::cleanString($pick('taxNote', 'tax_note', $cur['taxNote']), 160);
        if ($taxNote === '') {
            $taxNote = 'Taxes included.';
        }
        $introEnabled = (bool) $pick('introEnabled', 'intro_enabled', $cur['introEnabled']);

        $pmInput = $pick('paymentMethods', 'payment_methods', $cur['paymentMethods']);
        $pm = is_array($pmInput) ? array_merge($cur['paymentMethods'], $pmInput) : $cur['paymentMethods'];
        $pmClean = [
            'upi' => !empty($pm['upi']),
            'card' => !empty($pm['card']),
            'netBanking' => !empty($pm['netBanking']),
            'cod' => !empty($pm['cod']),
        ];
        $codEnabled = array_key_exists('codEnabled', $body)
            ? (bool) $body['codEnabled']
            : $pmClean['cod'];
        $onlineEnabled = array_key_exists('onlinePaymentsEnabled', $body)
            ? (bool) $body['onlinePaymentsEnabled']
            : ($pmClean['upi'] || $pmClean['card'] || $pmClean['netBanking']);

        $storeAvailable = (bool) $pick('storeAvailable', 'store_available', $cur['storeAvailable']);
        $maintenanceMode = (bool) $pick('maintenanceMode', 'maintenance_mode', $cur['maintenanceMode']);
        $maintenanceMsg = Validator::cleanString($pick('maintenanceMessage', 'maintenance_message', $cur['maintenanceMessage']), 400);
        $seoTitle = Validator::cleanString($pick('seoTitle', 'seo_title', $cur['seoTitle']), 200);
        $seoDesc = Validator::cleanString($pick('seoDescription', 'seo_description', $cur['seoDescription']), 400);
        $footerNote = Validator::cleanString($pick('footerNote', 'footer_note', $cur['footerNote']), 300);

        $socialInput = $pick('socialLinks', 'social_links', $cur['socialLinks']);
        $socialClean = is_array($socialInput) ? array_merge($cur['socialLinks'], $socialInput) : $cur['socialLinks'];
        $announcementsInput = $pick('announcements', 'announcements', $cur['announcements']);
        $announcementsClean = is_array($announcementsInput) ? array_values($announcementsInput) : $cur['announcements'];
        $colorsInput = $pick('colors', 'colors', $cur['colors']);
        $colorsClean = is_array($colorsInput) ? array_merge($cur['colors'], $colorsInput) : $cur['colors'];

        $stmt = Database::pdo()->prepare(
            'INSERT INTO settings (
                id, brand_name, tagline, logo_text, logo_url, favicon_url, description,
                contact_phone, whatsapp_number, contact_email, address,
                gstin, gst_rate_percent, hsn_code, currency_symbol,
                shipping_charge, free_shipping_threshold, estimated_delivery_text,
                serviceable_locations, shipping_rules, return_window_days,
                cod_enabled, online_payments_enabled, payment_methods_json,
                store_available, maintenance_mode, maintenance_message,
                seo_title, seo_description, social_links_json, footer_note,
                announcements_json, theme_colors_json,
                low_stock_message_threshold, free_shipping_label, tax_note, intro_enabled
             ) VALUES (
                1, ?, ?, ?, ?, ?, ?,
                ?, ?, ?, ?,
                ?, ?, ?, ?,
                ?, ?, ?,
                ?, ?, ?,
                ?, ?, ?,
                ?, ?, ?,
                ?, ?, ?, ?,
                ?, ?,
                ?, ?, ?, ?
             )
             ON DUPLICATE KEY UPDATE
                brand_name = VALUES(brand_name),
                tagline = VALUES(tagline),
                logo_text = VALUES(logo_text),
                logo_url = VALUES(logo_url),
                favicon_url = VALUES(favicon_url),
                description = VALUES(description),
                contact_phone = VALUES(contact_phone),
                whatsapp_number = VALUES(whatsapp_number),
                contact_email = VALUES(contact_email),
                address = VALUES(address),
                gstin = VALUES(gstin),
                gst_rate_percent = VALUES(gst_rate_percent),
                hsn_code = VALUES(hsn_code),
                currency_symbol = VALUES(currency_symbol),
                shipping_charge = VALUES(shipping_charge),
                free_shipping_threshold = VALUES(free_shipping_threshold),
                estimated_delivery_text = VALUES(estimated_delivery_text),
                serviceable_locations = VALUES(serviceable_locations),
                shipping_rules = VALUES(shipping_rules),
                return_window_days = VALUES(return_window_days),
                cod_enabled = VALUES(cod_enabled),
                online_payments_enabled = VALUES(online_payments_enabled),
                payment_methods_json = VALUES(payment_methods_json),
                store_available = VALUES(store_available),
                maintenance_mode = VALUES(maintenance_mode),
                maintenance_message = VALUES(maintenance_message),
                seo_title = VALUES(seo_title),
                seo_description = VALUES(seo_description),
                social_links_json = VALUES(social_links_json),
                footer_note = VALUES(footer_note),
                announcements_json = VALUES(announcements_json),
                theme_colors_json = VALUES(theme_colors_json),
                low_stock_message_threshold = VALUES(low_stock_message_threshold),
                free_shipping_label = VALUES(free_shipping_label),
                tax_note = VALUES(tax_note),
                intro_enabled = VALUES(intro_enabled)'
        );
        $stmt->execute([
            $brandName,
            $tagline,
            $logoText,
            $logoUrl,
            $faviconUrl,
            $description,
            $contactPhone,
            $whatsapp,
            $contactEmail,
            $address,
            $gstin,
            round((float) $gstRate, 2),
            $hsn,
            $currency,
            round((float) $shippingCharge, 2),
            round((float) $freeThreshold, 2),
            $estDelivery,
            $locations,
            $shippingRules,
            (int) $returnDays,
            $codEnabled ? 1 : 0,
            $onlineEnabled ? 1 : 0,
            json_encode($pmClean, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            $storeAvailable ? 1 : 0,
            $maintenanceMode ? 1 : 0,
            $maintenanceMsg,
            $seoTitle,
            $seoDesc,
            json_encode($socialClean, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            $footerNote,
            json_encode($announcementsClean, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            json_encode($colorsClean, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            (int) $lowStockThreshold,
            $freeShippingLabel,
            $taxNote,
            $introEnabled ? 1 : 0,
        ]);

        ActivityLogger::log($admin, 'settings', 'Updated Store Settings', $brandName);
        Response::ok(['settings' => fetchStoreSettingsFromDb()]);
    }

    Response::error('METHOD_NOT_ALLOWED', 'Unsupported method on admin settings.', 405);
}
