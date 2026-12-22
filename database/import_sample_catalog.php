<?php
declare(strict_types=1);

/**
 * CLI Importer for Existing Sample Catalog (Categories, 24 Products, Variants, Reviews)
 *
 * Usage:
 *   php database/import_sample_catalog.php
 *
 * Reads database/sample_catalog.json and idempotently upserts all sample
 * categories, subcategories, products, colour swatches, images, variants, and
 * reviews into MySQL inside a transaction.
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    header('Content-Type: text/plain; charset=utf-8');
    exit("Forbidden: run database/import_sample_catalog.php from CLI only.\n");
}

require_once dirname(__DIR__) . '/api/lib/Env.php';
require_once dirname(__DIR__) . '/api/lib/Response.php';
require_once dirname(__DIR__) . '/api/lib/Database.php';
require_once dirname(__DIR__) . '/api/lib/Validator.php';

use KNM\Database;
use KNM\Env;
use KNM\Validator;

Env::load();

$jsonPath = __DIR__ . '/sample_catalog.json';
if (!is_file($jsonPath)) {
    fwrite(STDERR, "Missing {$jsonPath}. Ensure sample_catalog.json is present.\n");
    exit(1);
}

$raw = file_get_contents($jsonPath);
$payload = $raw !== false ? json_decode($raw, true) : null;
if (!is_array($payload) || empty($payload['categories']) || empty($payload['products'])) {
    fwrite(STDERR, "Invalid format in database/sample_catalog.json\n");
    exit(1);
}

$pdo = Database::pdo();
$secCount = 0;
$catCount = 0;
$prodCount = 0;
$varCount = 0;
$revCount = 0;

Database::transaction(function (\PDO $db) use ($payload, &$secCount, &$catCount, &$prodCount, &$varCount, &$revCount): void {
    $secIdMap = [];
    $catIdMap = [];

    // 0. Sections
    $secUpsert = $db->prepare(
        'INSERT INTO sections (public_id, name, slug, description, image, banner, display_order, enabled)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           name = VALUES(name),
           description = VALUES(description),
           image = VALUES(image),
           banner = VALUES(banner),
           display_order = VALUES(display_order),
           enabled = VALUES(enabled)'
    );
    $secLookup = $db->prepare('SELECT id FROM sections WHERE slug = ? OR public_id = ? LIMIT 1');

    foreach (($payload['sections'] ?? []) as $sec) {
        $secSlug = strtolower((string) $sec['slug']);
        $secPubId = (string) ($sec['id'] ?? ('sec-' . $secSlug));
        $secUpsert->execute([
            $secPubId,
            (string) $sec['name'],
            $secSlug,
            (string) ($sec['description'] ?? ''),
            (string) ($sec['image'] ?? ''),
            (string) ($sec['banner'] ?? ''),
            (int) ($sec['displayOrder'] ?? 1),
            array_key_exists('enabled', $sec) ? (!empty($sec['enabled']) ? 1 : 0) : 1,
        ]);
        $secLookup->execute([$secSlug, $secPubId]);
        $secDbId = (int) $secLookup->fetchColumn();
        $secIdMap[$secSlug] = $secDbId;
        $secIdMap[$secPubId] = $secDbId;
        $secCount++;
    }

    // 1. Categories (Collections) & Subcategories
    $catUpsert = $db->prepare(
        'INSERT INTO categories (public_id, section_id, name, slug, tagline, description, tile_image, banner_image, display_order, enabled)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           section_id = VALUES(section_id),
           name = VALUES(name),
           tagline = VALUES(tagline),
           description = VALUES(description),
           tile_image = VALUES(tile_image),
           banner_image = VALUES(banner_image),
           display_order = VALUES(display_order),
           enabled = VALUES(enabled)'
    );
    $catLookup = $db->prepare('SELECT id FROM categories WHERE slug = ? OR public_id = ? LIMIT 1');
    $subDel = $db->prepare('DELETE FROM subcategories WHERE category_id = ?');
    $subIns = $db->prepare('INSERT INTO subcategories (category_id, name, slug, display_order) VALUES (?, ?, ?, ?)');

    foreach ($payload['categories'] as $cat) {
        $secKey = strtolower((string) ($cat['sectionSlug'] ?? $cat['sectionId'] ?? ''));
        $sectionDbId = $secKey !== '' ? ($secIdMap[$secKey] ?? null) : null;
        if ($sectionDbId === null && $secKey !== '') {
            $secLookup->execute([$secKey, $secKey]);
            $found = $secLookup->fetchColumn();
            $sectionDbId = $found !== false ? (int) $found : null;
        }

        $catUpsert->execute([
            (string) $cat['id'],
            $sectionDbId,
            (string) $cat['name'],
            strtolower((string) $cat['slug']),
            (string) ($cat['tagline'] ?? ''),
            (string) ($cat['description'] ?? ''),
            (string) ($cat['tileImage'] ?? ''),
            (string) ($cat['bannerImage'] ?? ''),
            (int) ($cat['displayOrder'] ?? 1),
            !empty($cat['enabled']) ? 1 : 0,
        ]);

        $catLookup->execute([strtolower((string) $cat['slug']), (string) $cat['id']]);
        $catDbId = (int) $catLookup->fetchColumn();
        $catIdMap[(string) $cat['id']] = $catDbId;

        $subDel->execute([$catDbId]);
        $ord = 1;
        foreach (($cat['subcategories'] ?? []) as $subName) {
            $cleanSub = Validator::cleanString($subName, 120);
            if ($cleanSub === '') continue;
            $subSlug = trim(preg_replace('/[^a-z0-9]+/', '-', strtolower($cleanSub)) ?? '', '-') ?: ('sub-' . $ord);
            $subIns->execute([$catDbId, $cleanSub, $subSlug, $ord++]);
        }
        $catCount++;
    }

    // 2. Products, Colours, Images, Variants & Seeded Reviews
    $prodUpsert = $db->prepare(
        'INSERT INTO products (
            public_id, slug, sku, product_code, name, short_tagline, description, category_id, subcategory,
            original_price, selling_price, discount_percent, fabric, fit_type, care_instructions,
            specifications_json, size_chart_json, size_chart_image, size_labels_json,
            popularity_score, is_new_arrival, is_best_seller, is_featured, is_trending, enabled
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
            product_code = VALUES(product_code),
            name = VALUES(name),
            short_tagline = VALUES(short_tagline),
            description = VALUES(description),
            category_id = VALUES(category_id),
            subcategory = VALUES(subcategory),
            original_price = VALUES(original_price),
            selling_price = VALUES(selling_price),
            discount_percent = VALUES(discount_percent),
            fabric = VALUES(fabric),
            fit_type = VALUES(fit_type),
            care_instructions = VALUES(care_instructions),
            specifications_json = VALUES(specifications_json),
            size_chart_json = VALUES(size_chart_json),
            size_labels_json = VALUES(size_labels_json),
            popularity_score = VALUES(popularity_score),
            is_new_arrival = VALUES(is_new_arrival),
            is_best_seller = VALUES(is_best_seller),
            is_featured = VALUES(is_featured),
            is_trending = VALUES(is_trending),
            enabled = VALUES(enabled)'
    );
    $prodLookup = $db->prepare('SELECT id FROM products WHERE slug = ? LIMIT 1');

    foreach ($payload['products'] as $p) {
        $catDbId = $catIdMap[(string) $p['categoryId']] ?? null;
        if ($catDbId === null) {
            throw new \RuntimeException("Unknown categoryId '{$p['categoryId']}' for product '{$p['name']}'.");
        }

        $orig = (float) $p['originalPrice'];
        $sell = (float) $p['sellingPrice'];
        if ($sell > $orig) {
            throw new \RuntimeException("Invalid prices for '{$p['name']}': sellingPrice > originalPrice.");
        }
        $disc = $orig > 0 ? (int) max(0, min(99, round((($orig - $sell) / $orig) * 100))) : 0;

        $productCode = isset($p['productCode']) && trim((string) $p['productCode']) !== ''
            ? Validator::cleanString($p['productCode'], 40)
            : null;

        $prodUpsert->execute([
            (string) $p['id'],
            strtolower((string) $p['slug']),
            strtoupper((string) $p['sku']),
            $productCode,
            (string) $p['name'],
            (string) ($p['shortTagline'] ?? ''),
            (string) ($p['description'] ?? ''),
            $catDbId,
            (string) ($p['subcategory'] ?? ''),
            $orig,
            $sell,
            $disc,
            (string) ($p['fabric'] ?? ''),
            (string) ($p['fitType'] ?? ''),
            (string) ($p['careInstructions'] ?? ''),
            json_encode($p['specifications'] ?? [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            json_encode($p['sizeChart'] ?? [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            $p['sizeChartImage'] ?? null,
            !empty($p['sizeLabels']) ? json_encode($p['sizeLabels'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : null,
            (int) ($p['popularityScore'] ?? 80),
            !empty($p['isNewArrival']) ? 1 : 0,
            !empty($p['isBestSeller']) ? 1 : 0,
            !empty($p['isFeatured']) ? 1 : 0,
            !empty($p['isTrending']) ? 1 : 0,
            !empty($p['enabled']) ? 1 : 0,
        ]);

        $prodLookup->execute([strtolower((string) $p['slug'])]);
        $prodDbId = (int) $prodLookup->fetchColumn();

        $db->prepare('DELETE FROM product_colours WHERE product_id = ?')->execute([$prodDbId]);
        $db->prepare('DELETE FROM product_images WHERE product_id = ?')->execute([$prodDbId]);
        $db->prepare('DELETE FROM product_variants WHERE product_id = ?')->execute([$prodDbId]);

        $colIns = $db->prepare('INSERT INTO product_colours (product_id, name, hex, display_order) VALUES (?, ?, ?, ?)');
        $imgIns = $db->prepare('INSERT INTO product_images (product_id, colour_name, image_url, alt_text, display_order, is_primary) VALUES (?, ?, ?, ?, ?, ?)');
        $colOrd = 1;
        foreach (($p['colours'] ?? []) as $col) {
            $colIns->execute([$prodDbId, (string) $col['name'], (string) $col['hex'], $colOrd++]);
            $imgOrd = 1;
            foreach (($col['images'] ?? []) as $imgUrl) {
                $imgIns->execute([
                    $prodDbId,
                    (string) $col['name'],
                    (string) $imgUrl,
                    Validator::cleanString("{$p['name']} - {$col['name']}", 220),
                    $imgOrd,
                    $imgOrd === 1 ? 1 : 0,
                ]);
                $imgOrd++;
            }
        }

        $varIns = $db->prepare('INSERT INTO product_variants (product_id, sku, size, colour, stock) VALUES (?, ?, ?, ?, ?)');
        foreach (($p['variants'] ?? []) as $v) {
            $stock = max(0, (int) $v['stock']);
            $varIns->execute([
                $prodDbId,
                strtoupper((string) $v['sku']),
                strtoupper((string) $v['size']),
                (string) $v['colour'],
                $stock,
            ]);
            $varCount++;
        }

        $revUpsert = $db->prepare(
            'INSERT INTO reviews (public_id, product_id, user_id, author_name, rating, title, comment, verified_purchase, status)
             VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               rating = VALUES(rating),
               title = VALUES(title),
               comment = VALUES(comment),
               status = VALUES(status)'
        );
        foreach (($p['reviews'] ?? []) as $rev) {
            $revUpsert->execute([
                (string) $rev['id'],
                $prodDbId,
                (string) $rev['author'],
                max(1, min(5, (int) $rev['rating'])),
                (string) $rev['title'],
                (string) $rev['comment'],
                !empty($rev['verified']) ? 1 : 0,
                (string) ($rev['status'] ?? 'approved'),
            ]);
            $revCount++;
        }

        // Recalculate rating_avg & review_count
        $agg = $db->prepare("SELECT COUNT(*) AS cnt, COALESCE(ROUND(AVG(rating), 2), 0.00) AS avg_r FROM reviews WHERE product_id = ? AND status = 'approved'");
        $agg->execute([$prodDbId]);
        $rStats = $agg->fetch();
        $db->prepare('UPDATE products SET rating_avg = ?, review_count = ? WHERE id = ?')->execute([
            (float) ($rStats['avg_r'] ?? 0),
            (int) ($rStats['cnt'] ?? 0),
            $prodDbId,
        ]);

        $prodCount++;
    }
});

fwrite(STDOUT, "[OK] Imported {$secCount} sections, {$catCount} collections, {$prodCount} products, {$varCount} variants, {$revCount} reviews.\n");
