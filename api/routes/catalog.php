<?php
declare(strict_types=1);

use KNM\ActivityLogger;
use KNM\Auth;
use KNM\Csrf;
use KNM\Database;
use KNM\HttpException;
use KNM\RateLimiter;
use KNM\Response;
use KNM\Validator;

const VALID_PRODUCT_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

/**
 * Formats MySQL UTC DATETIME to ISO-8601 UTC string for TypeScript Date parsing.
 */
function toIsoUtc(string $mysqlDatetime): string
{
    $ts = strtotime($mysqlDatetime . ' UTC');
    return gmdate('c', $ts !== false ? $ts : time());
}

/**
 * Generates clean URL-safe lowercase slug.
 */
function slugifyCatalogText(string $input): string
{
    $s = strtolower(trim($input));
    $s = preg_replace('/[^a-z0-9\s-]/', '', $s) ?? '';
    $s = preg_replace('/[\s-]+/', '-', $s) ?? '';
    return trim($s, '-');
}

/**
 * Neutralizes CSV formula-injection characters (=, +, -, @, tab, cr) before writing CSV output.
 */
function sanitizeCsvCell(mixed $value): string
{
    $str = (string) ($value ?? '');
    if ($str !== '' && preg_match('/^[=+\-@\t\r]/', $str)) {
        $str = "'" . $str;
    }
    return $str;
}

/**
 * Checks once per request if a table exists in the current MySQL database.
 */
function catalogTableExists(string $table): bool
{
    static $cache = [];
    if (array_key_exists($table, $cache)) {
        return $cache[$table];
    }
    $stmt = Database::pdo()->prepare(
        'SELECT 1 FROM INFORMATION_SCHEMA.TABLES
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? LIMIT 1'
    );
    $stmt->execute([$table]);
    $cache[$table] = $stmt->fetchColumn() !== false;
    return $cache[$table];
}

/**
 * Checks once per request if a column exists on a table in the current MySQL database.
 */
function catalogColumnExists(string $table, string $column): bool
{
    static $cache = [];
    $key = "{$table}.{$column}";
    if (array_key_exists($key, $cache)) {
        return $cache[$key];
    }
    $stmt = Database::pdo()->prepare(
        'SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1'
    );
    $stmt->execute([$table, $column]);
    $cache[$key] = $stmt->fetchColumn() !== false;
    return $cache[$key];
}

/**
 * Canonical 4 default sections and their default "All ..." collections.
 * @return array<int, array<string, mixed>>
 */
function defaultSectionDefinitions(): array
{
    return [
        [
            'publicId' => 'sec-newborn-baby-clothes',
            'name' => 'Newborn Baby Clothes',
            'slug' => 'newborn-baby-clothes',
            'description' => 'Cloud-soft organic muslin rompers, jhablas, and gentle essentials for newborns and infants.',
            'image' => '/placeholders/tiles/tile-baby.svg',
            'banner' => '/placeholders/banners/cat-baby.svg',
            'displayOrder' => 1,
            'collection' => [
                'publicId' => 'cat-all-newborn-baby-clothes',
                'name' => 'All Newborn Baby Clothes',
                'slug' => 'all-newborn-baby-clothes',
                'tagline' => 'Every newborn essential in one collection',
                'description' => 'All products in Newborn Baby Clothes.',
            ],
        ],
        [
            'publicId' => 'sec-kids-clothing',
            'name' => "Kids' Clothing (Boys & Girls)",
            'slug' => 'kids-clothing',
            'description' => 'Play-ready cotton dresses, linen shirts, co-ords, and breathable festive wear for boys and girls.',
            'image' => '/placeholders/tiles/tile-girls.svg',
            'banner' => '/placeholders/banners/cat-girls.svg',
            'displayOrder' => 2,
            'collection' => [
                'publicId' => 'cat-all-kids-clothing',
                'name' => "All Kids' Clothing",
                'slug' => 'all-kids-clothing',
                'tagline' => 'Every kids style for boys and girls',
                'description' => "All products in Kids' Clothing (Boys & Girls).",
            ],
        ],
        [
            'publicId' => 'sec-maternity-wear',
            'name' => 'Maternity Wear (Pregnancy Clothing)',
            'slug' => 'maternity-wear',
            'description' => 'Breathable, nursing-friendly silhouettes crafted for every trimester and postpartum comfort.',
            'image' => '/placeholders/tiles/tile-maternity.svg',
            'banner' => '/placeholders/banners/cat-maternity.svg',
            'displayOrder' => 3,
            'collection' => [
                'publicId' => 'cat-all-maternity-wear',
                'name' => 'All Maternity Wear',
                'slug' => 'all-maternity-wear',
                'tagline' => 'Every pregnancy and nursing silhouette',
                'description' => 'All products in Maternity Wear (Pregnancy Clothing).',
            ],
        ],
        [
            'publicId' => 'sec-ladies-clothing',
            'name' => "Ladies' Clothing (Women's Wear)",
            'slug' => 'ladies-clothing',
            'description' => 'Effortless everyday silhouettes, lounge coordinates, and coordinated Mom & Me styles.',
            'image' => '/placeholders/tiles/tile-twinning.svg',
            'banner' => '/placeholders/banners/cat-twinning.svg',
            'displayOrder' => 4,
            'collection' => [
                'publicId' => 'cat-all-ladies-clothing',
                'name' => "All Ladies' Clothing",
                'slug' => 'all-ladies-clothing',
                'tagline' => "Every women's wear style in one collection",
                'description' => "All products in Ladies' Clothing (Women's Wear).",
            ],
        ],
    ];
}

/**
 * Self-healing guard: if the sections table is completely empty, idempotently insert
 * the 4 default sections and their default "All ..." collections inside a transaction.
 */
function ensureDefaultSectionsSeeded(): void
{
    if (!catalogTableExists('sections')) {
        return;
    }

    $pdo = Database::pdo();
    $count = (int) $pdo->query('SELECT COUNT(*) FROM sections')->fetchColumn();
    if ($count > 0) {
        return;
    }

    $canSeedCollections = catalogTableExists('categories') && catalogColumnExists('categories', 'section_id');

    Database::transaction(static function (\PDO $db) use ($canSeedCollections): void {
        if ((int) $db->query('SELECT COUNT(*) FROM sections')->fetchColumn() > 0) {
            return;
        }

        $insSec = $db->prepare(
            'INSERT IGNORE INTO sections (public_id, name, slug, description, image, banner, display_order, enabled)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1)'
        );
        $findSec = $db->prepare('SELECT id FROM sections WHERE slug = ? LIMIT 1');
        $insCat = $canSeedCollections
            ? $db->prepare(
                'INSERT IGNORE INTO categories
                 (public_id, section_id, name, slug, tagline, description, tile_image, banner_image, display_order, enabled)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1)'
            )
            : null;

        foreach (defaultSectionDefinitions() as $def) {
            $insSec->execute([
                $def['publicId'],
                $def['name'],
                $def['slug'],
                $def['description'],
                $def['image'],
                $def['banner'],
                $def['displayOrder'],
            ]);

            if ($insCat !== null) {
                $findSec->execute([$def['slug']]);
                $secId = $findSec->fetchColumn();
                if ($secId !== false) {
                    $col = $def['collection'];
                    $insCat->execute([
                        $col['publicId'],
                        (int) $secId,
                        $col['name'],
                        $col['slug'],
                        $col['tagline'],
                        $col['description'],
                        $def['image'],
                        $def['banner'],
                    ]);
                }
            }
        }
    });
}

/**
 * Hydrates section rows with ordered collections matching TS Section interface.
 * @return array<int, array<string, mixed>>
 */
function fetchHydratedSections(bool $includeDisabled): array
{
    if (!catalogTableExists('sections')) {
        throw new HttpException(
            'MIGRATION_REQUIRED',
            'Missing sections table. Import database/migrations/002_sections.sql into MySQL.',
            500
        );
    }

    ensureDefaultSectionsSeeded();

    $pdo = Database::pdo();
    $sql = 'SELECT id, public_id, name, slug, description, image, banner,
                   display_order, enabled, created_at, updated_at
            FROM sections';
    if (!$includeDisabled) {
        $sql .= ' WHERE enabled = 1';
    }
    $sql .= ' ORDER BY display_order ASC, id ASC';

    $secRows = $pdo->query($sql)->fetchAll();
    if ($secRows === []) {
        return [];
    }

    $collections = fetchHydratedCategories($includeDisabled);
    $bySectionId = [];
    foreach ($collections as $col) {
        $secPub = $col['sectionId'] ?? null;
        if (is_string($secPub) && $secPub !== '') {
            $bySectionId[$secPub][] = $col;
        }
    }

    $result = [];
    foreach ($secRows as $r) {
        $pubId = (string) $r['public_id'];
        $secCols = $bySectionId[$pubId] ?? [];
        $result[] = [
            'id' => $pubId,
            'name' => (string) $r['name'],
            'slug' => (string) $r['slug'],
            'description' => (string) $r['description'],
            'image' => (string) $r['image'],
            'banner' => (string) $r['banner'],
            'displayOrder' => (int) $r['display_order'],
            'enabled' => (bool) $r['enabled'],
            'collectionCount' => count($secCols),
            'collections' => $secCols,
            'createdAt' => toIsoUtc((string) $r['created_at']),
            'updatedAt' => toIsoUtc((string) $r['updated_at']),
        ];
    }

    return $result;
}

/**
 * Resolves an optional section identifier (public_id or slug) to its DB id.
 * Throws 422 if a non-empty identifier does not match any section.
 */
function resolveSectionDbId(mixed $rawValue): ?int
{
    if ($rawValue === null) {
        return null;
    }
    $clean = trim((string) $rawValue);
    if ($clean === '' || strtolower($clean) === 'none' || strtolower($clean) === 'null') {
        return null;
    }
    $stmt = Database::pdo()->prepare('SELECT id FROM sections WHERE public_id = ? OR slug = ? LIMIT 1');
    $stmt->execute([$clean, strtolower($clean)]);
    $found = $stmt->fetchColumn();
    if ($found === false) {
        throw new HttpException('VALIDATION_ERROR', 'Selected section does not exist.', 422, ['sectionId' => 'Invalid section']);
    }
    return (int) $found;
}

/**
 * Hydrates category (Collection) rows with ordered subcategories and section metadata.
 * @return array<int, array<string, mixed>>
 */
function fetchHydratedCategories(bool $includeDisabled): array
{
    $pdo = Database::pdo();
    $hasSections = catalogTableExists('sections') && catalogColumnExists('categories', 'section_id');

    if ($hasSections) {
        $sql = 'SELECT c.id, c.public_id, c.section_id, c.name, c.slug, c.tagline, c.description,
                       c.tile_image, c.banner_image, c.display_order, c.enabled, c.created_at, c.updated_at,
                       s.public_id AS section_public_id, s.slug AS section_slug, s.name AS section_name
                FROM categories c
                LEFT JOIN sections s ON s.id = c.section_id';
        if (!$includeDisabled) {
            $sql .= ' WHERE c.enabled = 1';
        }
        $sql .= ' ORDER BY COALESCE(s.display_order, 9999) ASC, c.display_order ASC, c.id ASC';
    } else {
        $sql = 'SELECT c.id, c.public_id, NULL AS section_id, c.name, c.slug, c.tagline, c.description,
                       c.tile_image, c.banner_image, c.display_order, c.enabled, c.created_at, c.updated_at,
                       NULL AS section_public_id, NULL AS section_slug, NULL AS section_name
                FROM categories c';
        if (!$includeDisabled) {
            $sql .= ' WHERE c.enabled = 1';
        }
        $sql .= ' ORDER BY c.display_order ASC, c.id ASC';
    }

    $catRows = $pdo->query($sql)->fetchAll();
    if ($catRows === []) {
        return [];
    }

    $catIds = array_map(static fn(array $r): int => (int) $r['id'], $catRows);
    $placeholders = implode(',', array_fill(0, count($catIds), '?'));
    $subStmt = $pdo->prepare(
        "SELECT category_id, name FROM subcategories
         WHERE category_id IN ({$placeholders})
         ORDER BY display_order ASC, id ASC"
    );
    $subStmt->execute($catIds);

    $subMap = [];
    foreach ($subStmt->fetchAll() as $sub) {
        $cid = (int) $sub['category_id'];
        $subMap[$cid][] = (string) $sub['name'];
    }

    $result = [];
    foreach ($catRows as $r) {
        $cid = (int) $r['id'];
        $result[] = [
            'id' => (string) $r['public_id'],
            'sectionId' => !empty($r['section_public_id']) ? (string) $r['section_public_id'] : null,
            'sectionSlug' => !empty($r['section_slug']) ? (string) $r['section_slug'] : null,
            'sectionName' => !empty($r['section_name']) ? (string) $r['section_name'] : null,
            'name' => (string) $r['name'],
            'slug' => (string) $r['slug'],
            'tagline' => (string) $r['tagline'],
            'description' => (string) $r['description'],
            'tileImage' => (string) $r['tile_image'],
            'bannerImage' => (string) $r['banner_image'],
            'displayOrder' => (int) $r['display_order'],
            'subcategories' => $subMap[$cid] ?? [],
            'enabled' => (bool) $r['enabled'],
            'createdAt' => toIsoUtc((string) $r['created_at']),
            'updatedAt' => toIsoUtc((string) $r['updated_at']),
        ];
    }

    return $result;
}

/**
 * Hydrates matching products with colours, images, variants, and reviews matching TS Product interface.
 *
 * @param array<string, mixed> $filters
 * @return array{products: array<int, array<string, mixed>>, total: int, page: int, limit: int, totalPages: int}
 */
function queryHydratedProducts(array $filters, bool $includeDisabled, bool $includeAllReviews): array
{
    $pdo = Database::pdo();
    $hasSections = catalogTableExists('sections') && catalogColumnExists('categories', 'section_id');
    $hasProductCode = catalogColumnExists('products', 'product_code');
    $where = [];
    $params = [];

    if (!$includeDisabled) {
        $where[] = 'p.enabled = 1';
        $where[] = 'c.enabled = 1';
    }

    if ($hasSections && !empty($filters['sectionSlug']) && $filters['sectionSlug'] !== 'all') {
        $where[] = 's.slug = ?';
        $params[] = (string) $filters['sectionSlug'];
    }

    if (!empty($filters['categorySlug']) && $filters['categorySlug'] !== 'all') {
        $where[] = 'c.slug = ?';
        $params[] = (string) $filters['categorySlug'];
    }

    if (!empty($filters['categoryId']) && $filters['categoryId'] !== 'all') {
        $where[] = 'c.public_id = ?';
        $params[] = (string) $filters['categoryId'];
    }

    if (!empty($filters['subcategory'])) {
        $where[] = 'LOWER(p.subcategory) = LOWER(?)';
        $params[] = (string) $filters['subcategory'];
    }

    if (!empty($filters['tag'])) {
        switch ($filters['tag']) {
            case 'new':
                $where[] = 'p.is_new_arrival = 1';
                break;
            case 'bestseller':
                $where[] = 'p.is_best_seller = 1';
                break;
            case 'featured':
                $where[] = 'p.is_featured = 1';
                break;
            case 'trending':
                $where[] = 'p.is_trending = 1';
                break;
            case 'sale':
                $where[] = 'p.discount_percent > 0';
                break;
        }
    }

    if (!empty($filters['search'])) {
        $q = '%' . strtolower(trim((string) $filters['search'])) . '%';
        if ($hasProductCode) {
            $where[] = "(LOWER(p.name) LIKE ? OR LOWER(p.short_tagline) LIKE ? OR LOWER(p.description) LIKE ? OR LOWER(p.sku) LIKE ? OR LOWER(COALESCE(p.product_code, '')) LIKE ? OR LOWER(p.fabric) LIKE ? OR LOWER(p.subcategory) LIKE ?)";
            array_push($params, $q, $q, $q, $q, $q, $q, $q);
        } else {
            $where[] = '(LOWER(p.name) LIKE ? OR LOWER(p.short_tagline) LIKE ? OR LOWER(p.description) LIKE ? OR LOWER(p.sku) LIKE ? OR LOWER(p.fabric) LIKE ? OR LOWER(p.subcategory) LIKE ?)';
            array_push($params, $q, $q, $q, $q, $q, $q);
        }
    }

    if (isset($filters['minPrice']) && is_numeric($filters['minPrice'])) {
        $where[] = 'p.selling_price >= ?';
        $params[] = (float) $filters['minPrice'];
    }
    if (isset($filters['maxPrice']) && is_numeric($filters['maxPrice'])) {
        $where[] = 'p.selling_price <= ?';
        $params[] = (float) $filters['maxPrice'];
    }

    $inStockOnly = !empty($filters['inStockOnly']);
    $outOfStockOnly = !empty($filters['outOfStockOnly']);
    if ($inStockOnly && !$outOfStockOnly) {
        $where[] = 'EXISTS (SELECT 1 FROM product_variants pv WHERE pv.product_id = p.id AND pv.stock > 0)';
    } elseif ($outOfStockOnly && !$inStockOnly) {
        $where[] = 'NOT EXISTS (SELECT 1 FROM product_variants pv WHERE pv.product_id = p.id AND pv.stock > 0)';
    }

    if (!empty($filters['sizes']) && is_array($filters['sizes'])) {
        $cleanSizes = array_values(array_intersect(VALID_PRODUCT_SIZES, array_map('strval', $filters['sizes'])));
        if ($cleanSizes !== []) {
            $ph = implode(',', array_fill(0, count($cleanSizes), '?'));
            $where[] = "EXISTS (SELECT 1 FROM product_variants pv WHERE pv.product_id = p.id AND pv.size IN ({$ph}) AND pv.stock > 0)";
            array_push($params, ...$cleanSizes);
        }
    }

    if (!empty($filters['colours']) && is_array($filters['colours'])) {
        $cleanCols = array_values(array_filter(array_map(static fn($c) => strtolower(trim((string) $c)), $filters['colours'])));
        if ($cleanCols !== []) {
            $ph = implode(',', array_fill(0, count($cleanCols), '?'));
            $where[] = "EXISTS (SELECT 1 FROM product_colours pc WHERE pc.product_id = p.id AND LOWER(pc.name) IN ({$ph}))";
            array_push($params, ...$cleanCols);
        }
    }

    if (!empty($filters['status']) && $includeDisabled) {
        switch ($filters['status']) {
            case 'enabled':
                $where[] = 'p.enabled = 1';
                break;
            case 'disabled':
                $where[] = 'p.enabled = 0';
                break;
            case 'out-of-stock':
                $where[] = 'NOT EXISTS (SELECT 1 FROM product_variants pv WHERE pv.product_id = p.id AND pv.stock > 0)';
                break;
            case 'low-stock':
                $where[] = 'EXISTS (SELECT 1 FROM product_variants pv WHERE pv.product_id = p.id AND pv.stock <= 5)';
                break;
        }
    }

    $whereSql = $where !== [] ? 'WHERE ' . implode(' AND ', $where) : '';

    $orderSql = match ($filters['sortBy'] ?? 'featured') {
        'newest' => 'ORDER BY p.created_at DESC, p.id DESC',
        'price-asc' => 'ORDER BY p.selling_price ASC, p.id DESC',
        'price-desc' => 'ORDER BY p.selling_price DESC, p.id DESC',
        'popularity' => 'ORDER BY p.popularity_score DESC, p.id DESC',
        'name-asc' => 'ORDER BY p.name ASC, p.id DESC',
        default => 'ORDER BY p.is_featured DESC, p.popularity_score DESC, p.id DESC',
    };

    $sectionJoin = $hasSections ? ' LEFT JOIN sections s ON s.id = c.section_id' : '';
    $sectionCols = $hasSections
        ? 's.public_id AS section_public_id, s.slug AS section_slug, s.name AS section_name'
        : 'NULL AS section_public_id, NULL AS section_slug, NULL AS section_name';

    $countStmt = $pdo->prepare(
        "SELECT COUNT(*) FROM products p INNER JOIN categories c ON c.id = p.category_id{$sectionJoin} {$whereSql}"
    );
    $countStmt->execute($params);
    $total = (int) $countStmt->fetchColumn();

    $page = max(1, (int) ($filters['page'] ?? 1));
    $limit = max(1, min(200, (int) ($filters['limit'] ?? 100)));
    $offset = ($page - 1) * $limit;
    $totalPages = max(1, (int) ceil($total / $limit));

    $sql = "SELECT p.*, c.public_id AS category_public_id, c.slug AS category_slug, c.name AS category_name,
                   {$sectionCols}
            FROM products p
            INNER JOIN categories c ON c.id = p.category_id{$sectionJoin}
            {$whereSql}
            {$orderSql}
            LIMIT {$limit} OFFSET {$offset}";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    return [
        'products' => hydrateProductRows($rows, $includeAllReviews),
        'total' => $total,
        'page' => $page,
        'limit' => $limit,
        'totalPages' => $totalPages,
    ];
}

/**
 * Hydrates fetched product DB rows with batch queries (zero N+1 queries).
 * @param array<int, array<string, mixed>> $rows
 * @return array<int, array<string, mixed>>
 */
function hydrateProductRows(array $rows, bool $includeAllReviews): array
{
    if ($rows === []) {
        return [];
    }

    $pdo = Database::pdo();
    $prodIds = array_map(static fn(array $r): int => (int) $r['id'], $rows);
    $ph = implode(',', array_fill(0, count($prodIds), '?'));

    // 1. Colours
    $colStmt = $pdo->prepare(
        "SELECT product_id, name, hex FROM product_colours
         WHERE product_id IN ({$ph}) ORDER BY display_order ASC, id ASC"
    );
    $colStmt->execute($prodIds);
    $colMap = [];
    foreach ($colStmt->fetchAll() as $c) {
        $colMap[(int) $c['product_id']][] = [
            'name' => (string) $c['name'],
            'hex' => (string) $c['hex'],
            'images' => [],
        ];
    }

    // 2. Images grouped by product + colour_name
    $imgStmt = $pdo->prepare(
        "SELECT product_id, colour_name, image_url FROM product_images
         WHERE product_id IN ({$ph}) ORDER BY display_order ASC, id ASC"
    );
    $imgStmt->execute($prodIds);
    $imgMap = [];
    foreach ($imgStmt->fetchAll() as $img) {
        $pid = (int) $img['product_id'];
        $cname = (string) $img['colour_name'];
        $imgMap[$pid][$cname][] = (string) $img['image_url'];
    }

    // 3. Variants
    $varStmt = $pdo->prepare(
        "SELECT product_id, sku, size, colour, stock FROM product_variants
         WHERE product_id IN ({$ph}) ORDER BY FIELD(size, 'XS','S','M','L','XL','XXL'), id ASC"
    );
    $varStmt->execute($prodIds);
    $varMap = [];
    $sizeSetMap = [];
    foreach ($varStmt->fetchAll() as $v) {
        $pid = (int) $v['product_id'];
        $sz = (string) $v['size'];
        $varMap[$pid][] = [
            'sku' => (string) $v['sku'],
            'size' => $sz,
            'colour' => (string) $v['colour'],
            'stock' => max(0, (int) $v['stock']),
        ];
        $sizeSetMap[$pid][$sz] = true;
    }

    // 4. Reviews
    $revSql = "SELECT product_id, public_id, author_name, rating, title, comment, verified_purchase, status, created_at
               FROM reviews WHERE product_id IN ({$ph})";
    if (!$includeAllReviews) {
        $revSql .= " AND status = 'approved'";
    }
    $revSql .= ' ORDER BY created_at DESC, id DESC';
    $revStmt = $pdo->prepare($revSql);
    $revStmt->execute($prodIds);
    $revMap = [];
    foreach ($revStmt->fetchAll() as $rev) {
        $pid = (int) $rev['product_id'];
        $revMap[$pid][] = [
            'id' => (string) $rev['public_id'],
            'productId' => '', // filled cleanly below with public_id
            'author' => (string) $rev['author_name'],
            'rating' => (int) $rev['rating'],
            'title' => (string) $rev['title'],
            'comment' => (string) $rev['comment'],
            'date' => substr((string) $rev['created_at'], 0, 10),
            'verified' => (bool) $rev['verified_purchase'],
            'status' => (string) $rev['status'],
        ];
    }

    $hydrated = [];
    foreach ($rows as $r) {
        $pid = (int) $r['id'];
        $pubId = (string) $r['public_id'];

        $colours = $colMap[$pid] ?? [];
        foreach ($colours as &$colEntry) {
            $colEntry['images'] = $imgMap[$pid][$colEntry['name']] ?? [];
        }
        unset($colEntry);

        $sizes = [];
        foreach (VALID_PRODUCT_SIZES as $sz) {
            if (isset($sizeSetMap[$pid][$sz])) {
                $sizes[] = $sz;
            }
        }

        $reviews = $revMap[$pid] ?? [];
        foreach ($reviews as &$revItem) {
            $revItem['productId'] = $pubId;
        }
        unset($revItem);

        $specs = json_decode((string) ($r['specifications_json'] ?? '[]'), true);
        $sizeChart = json_decode((string) ($r['size_chart_json'] ?? '[]'), true);
        $sizeLabels = json_decode((string) ($r['size_labels_json'] ?? 'null'), true);

        $variantsList = $varMap[$pid] ?? [];
        $totalStock = array_sum(array_map(static fn(array $v): int => (int) $v['stock'], $variantsList));
        $productCode = (isset($r['product_code']) && trim((string) $r['product_code']) !== '')
            ? (string) $r['product_code']
            : null;

        $out = [
            'id' => $pubId,
            'slug' => (string) $r['slug'],
            'sku' => (string) $r['sku'],
            'productCode' => $productCode,
            'product_code' => $productCode,
            'totalStock' => $totalStock,
            'total_stock' => $totalStock,
            'name' => (string) $r['name'],
            'shortTagline' => (string) $r['short_tagline'],
            'description' => (string) $r['description'],
            'categoryId' => (string) $r['category_public_id'],
            'categorySlug' => !empty($r['category_slug']) ? (string) $r['category_slug'] : null,
            'categoryName' => !empty($r['category_name']) ? (string) $r['category_name'] : null,
            'sectionId' => !empty($r['section_public_id']) ? (string) $r['section_public_id'] : null,
            'sectionSlug' => !empty($r['section_slug']) ? (string) $r['section_slug'] : null,
            'sectionName' => !empty($r['section_name']) ? (string) $r['section_name'] : null,
            'subcategory' => (string) $r['subcategory'],
            'originalPrice' => (float) $r['original_price'],
            'sellingPrice' => (float) $r['selling_price'],
            'discountPercent' => (int) $r['discount_percent'],
            'fabric' => (string) $r['fabric'],
            'fitType' => (string) $r['fit_type'],
            'careInstructions' => (string) $r['care_instructions'],
            'specifications' => is_array($specs) ? $specs : [],
            'sizeChart' => is_array($sizeChart) ? $sizeChart : [],
            'colours' => $colours,
            'sizes' => $sizes,
            'variants' => $variantsList,
            'reviews' => $reviews,
            'ratingAvg' => (float) $r['rating_avg'],
            'popularityScore' => (int) $r['popularity_score'],
            'isNewArrival' => (bool) $r['is_new_arrival'],
            'isBestSeller' => (bool) $r['is_best_seller'],
            'isFeatured' => (bool) $r['is_featured'],
            'isTrending' => (bool) $r['is_trending'],
            'enabled' => (bool) $r['enabled'],
            'createdAt' => toIsoUtc((string) $r['created_at']),
            'updatedAt' => toIsoUtc((string) $r['updated_at']),
        ];

        if (!empty($r['size_chart_image'])) {
            $out['sizeChartImage'] = (string) $r['size_chart_image'];
        }
        if (is_array($sizeLabels) && $sizeLabels !== []) {
            $out['sizeLabels'] = $sizeLabels;
        }

        $hydrated[] = $out;
    }

    return $hydrated;
}

function findSingleProduct(string $idOrSlug, bool $includeDisabled, bool $includeAllReviews): ?array
{
    $pdo = Database::pdo();
    $hasSections = catalogTableExists('sections') && catalogColumnExists('categories', 'section_id');
    $sectionJoin = $hasSections ? ' LEFT JOIN sections s ON s.id = c.section_id' : '';
    $sectionCols = $hasSections
        ? 's.public_id AS section_public_id, s.slug AS section_slug, s.name AS section_name'
        : 'NULL AS section_public_id, NULL AS section_slug, NULL AS section_name';

    $sql = "SELECT p.*, c.public_id AS category_public_id, c.slug AS category_slug, c.name AS category_name,
                   {$sectionCols}
            FROM products p
            INNER JOIN categories c ON c.id = p.category_id{$sectionJoin}
            WHERE (p.public_id = ? OR p.slug = ?)";
    if (!$includeDisabled) {
        $sql .= ' AND p.enabled = 1 AND c.enabled = 1';
    }
    $sql .= ' LIMIT 1';

    $stmt = $pdo->prepare($sql);
    $stmt->execute([$idOrSlug, $idOrSlug]);
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }
    $list = hydrateProductRows([$row], $includeAllReviews);
    return $list[0] ?? null;
}

/**
 * Recomputes rating_avg & review_count on `products` from approved reviews only.
 */
function recalculateProductRating(\PDO $db, int $productDbId): void
{
    $agg = $db->prepare(
        "SELECT COUNT(*) AS cnt, COALESCE(ROUND(AVG(rating), 2), 0.00) AS avg_rating
         FROM reviews WHERE product_id = ? AND status = 'approved'"
    );
    $agg->execute([$productDbId]);
    $stats = $agg->fetch();

    $upd = $db->prepare('UPDATE products SET rating_avg = ?, review_count = ? WHERE id = ?');
    $upd->execute([
        (float) ($stats['avg_rating'] ?? 0),
        (int) ($stats['cnt'] ?? 0),
        $productDbId,
    ]);
}

// ============================================================================
// PUBLIC CATALOG ENDPOINTS (/api/v1/sections*, /api/v1/categories*, /api/v1/products*)
// ============================================================================

function handlePublicSectionRoutes(string $method, string $subPath): never
{
    if ($method !== 'GET') {
        Response::error('METHOD_NOT_ALLOWED', 'Only GET is supported on public sections.', 405);
    }

    if ($subPath === '/' || $subPath === '') {
        $sections = fetchHydratedSections(false);
        Response::ok(['sections' => $sections]);
    }

    $slug = trim($subPath, '/');
    if ($slug !== '' && !str_contains($slug, '/')) {
        $sections = fetchHydratedSections(false);
        foreach ($sections as $sec) {
            if ($sec['slug'] === $slug || $sec['id'] === $slug) {
                Response::ok(['section' => $sec]);
            }
        }
        Response::error('NOT_FOUND', 'Section not found.', 404);
    }

    Response::error('NOT_FOUND', 'Section endpoint not found.', 404);
}

function handlePublicCategoryRoutes(string $method, string $subPath): never
{
    if ($method !== 'GET') {
        Response::error('METHOD_NOT_ALLOWED', 'Only GET is supported on public categories.', 405);
    }

    if ($subPath === '/' || $subPath === '') {
        $categories = fetchHydratedCategories(false);
        Response::ok(['categories' => $categories]);
    }

    $slug = trim($subPath, '/');
    if ($slug !== '' && !str_contains($slug, '/')) {
        $categories = fetchHydratedCategories(false);
        foreach ($categories as $cat) {
            if ($cat['slug'] === $slug || $cat['id'] === $slug) {
                Response::ok(['category' => $cat]);
            }
        }
        Response::error('NOT_FOUND', 'Category not found.', 404);
    }

    Response::error('NOT_FOUND', 'Category endpoint not found.', 404);
}

function handlePublicProductRoutes(string $method, string $subPath): never
{
    $trimmed = trim($subPath, '/');

    // GET /api/v1/products
    if ($method === 'GET' && $trimmed === '') {
        $filters = [
            'sectionSlug' => $_GET['sectionSlug'] ?? null,
            'categorySlug' => $_GET['categorySlug'] ?? null,
            'subcategory' => $_GET['subcategory'] ?? null,
            'search' => $_GET['search'] ?? null,
            'inStockOnly' => ($_GET['inStockOnly'] ?? '') === '1' || ($_GET['inStockOnly'] ?? '') === 'true',
            'outOfStockOnly' => ($_GET['outOfStockOnly'] ?? '') === '1' || ($_GET['outOfStockOnly'] ?? '') === 'true',
            'minPrice' => $_GET['minPrice'] ?? null,
            'maxPrice' => $_GET['maxPrice'] ?? null,
            'sizes' => !empty($_GET['sizes']) ? explode(',', (string) $_GET['sizes']) : [],
            'colours' => !empty($_GET['colours']) ? explode(',', (string) $_GET['colours']) : [],
            'tag' => $_GET['tag'] ?? null,
            'sortBy' => $_GET['sortBy'] ?? 'featured',
            'page' => $_GET['page'] ?? 1,
            'limit' => $_GET['limit'] ?? 100,
        ];

        $result = queryHydratedProducts($filters, false, false);
        Response::ok(
            ['products' => $result['products']],
            200,
            [
                'page' => $result['page'],
                'limit' => $result['limit'],
                'total' => $result['total'],
                'totalPages' => $result['totalPages'],
            ]
        );
    }

    $parts = $trimmed === '' ? [] : explode('/', $trimmed);

    // GET /api/v1/products/{slug}/related
    if ($method === 'GET' && count($parts) === 2 && $parts[1] === 'related') {
        $target = findSingleProduct(urldecode($parts[0]), false, false);
        if (!$target) {
            Response::error('NOT_FOUND', 'Product not found.', 404);
        }
        $limit = max(1, min(20, (int) ($_GET['limit'] ?? 8)));
        $all = queryHydratedProducts(['limit' => 200, 'sortBy' => 'featured'], false, false)['products'];
        $sameCat = [];
        $others = [];
        foreach ($all as $item) {
            if ($item['id'] === $target['id']) {
                continue;
            }
            if ($item['categoryId'] === $target['categoryId']) {
                $sameCat[] = $item;
            } else {
                $others[] = $item;
            }
        }
        $related = array_slice([...$sameCat, ...$others], 0, $limit);
        Response::ok(['products' => $related]);
    }

    // GET /api/v1/products/{slug}/reviews
    if ($method === 'GET' && count($parts) === 2 && $parts[1] === 'reviews') {
        $target = findSingleProduct(urldecode($parts[0]), false, false);
        if (!$target) {
            Response::error('NOT_FOUND', 'Product not found.', 404);
        }
        Response::ok([
            'reviews' => $target['reviews'],
            'ratingAvg' => $target['ratingAvg'],
            'reviewCount' => count($target['reviews']),
        ]);
    }

    // POST /api/v1/products/{slug}/reviews
    if ($method === 'POST' && count($parts) === 2 && $parts[1] === 'reviews') {
        $custSession = Auth::currentCustomerSession();
        Csrf::verify($custSession['csrfToken'] ?? null);
        RateLimiter::checkAndHit('submit_review', RateLimiter::clientIp(), 10, 900);

        $idOrSlug = urldecode($parts[0]);
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT id, public_id FROM products WHERE (public_id = ? OR slug = ?) AND enabled = 1 LIMIT 1');
        $stmt->execute([$idOrSlug, $idOrSlug]);
        $prodRow = $stmt->fetch();
        if (!$prodRow) {
            Response::error('NOT_FOUND', 'Product not found.', 404);
        }

        $body = Response::jsonBody();
        $author = Validator::cleanString($body['author'] ?? '', 120);
        $title = Validator::cleanString($body['title'] ?? '', 180);
        $comment = Validator::cleanString($body['comment'] ?? '', 2000);
        $rating = (int) ($body['rating'] ?? 0);

        $errors = [];
        if (mb_strlen($author) < 2) $errors['author'] = 'Please enter your name.';
        if ($rating < 1 || $rating > 5) $errors['rating'] = 'Rating must be between 1 and 5 stars.';
        if (mb_strlen($title) < 2) $errors['title'] = 'Please enter a review headline.';
        if (mb_strlen($comment) < 5) $errors['comment'] = 'Please enter a review comment.';
        Validator::assertValid($errors);

        $revId = Database::uuid();
        $ins = $pdo->prepare(
            "INSERT INTO reviews (public_id, product_id, user_id, author_name, rating, title, comment, verified_purchase, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')"
        );
        $ins->execute([
            $revId,
            (int) $prodRow['id'],
            $custSession['user']['id'] ?? null,
            $author,
            $rating,
            $title,
            $comment,
            $custSession !== null ? 1 : 0,
        ]);

        $updated = findSingleProduct((string) $prodRow['public_id'], false, false);
        Response::ok(['product' => $updated, 'reviewId' => $revId], 201);
    }

    // GET /api/v1/products/{idOrSlug}
    if ($method === 'GET' && count($parts) === 1 && $parts[0] !== '') {
        $product = findSingleProduct(urldecode($parts[0]), false, false);
        if (!$product) {
            Response::error('NOT_FOUND', 'Product not found.', 404);
        }
        Response::ok(['product' => $product]);
    }

    Response::error('NOT_FOUND', 'Product endpoint not found.', 404);
}

// ============================================================================
// ADMIN SECTIONS ENDPOINTS (/api/v1/admin/sections*)
// ============================================================================

function handleAdminSectionRoutes(string $method, string $subPath, array $admin): never
{
    $trimmed = trim($subPath, '/');
    $pdo = Database::pdo();

    // GET /api/v1/admin/sections
    if ($method === 'GET' && $trimmed === '') {
        Response::ok(['sections' => fetchHydratedSections(true)]);
    }

    // PUT / PATCH /api/v1/admin/sections/reorder
    if (($method === 'PUT' || $method === 'PATCH') && $trimmed === 'reorder') {
        $body = Response::jsonBody();
        $ids = array_values(array_filter(array_map('strval', is_array($body['ids'] ?? null) ? $body['ids'] : [])));
        if ($ids === []) {
            throw new HttpException('VALIDATION_ERROR', 'Provide an ordered list of section IDs.', 422);
        }

        Database::transaction(function (\PDO $db) use ($ids): void {
            $upd = $db->prepare('UPDATE sections SET display_order = ? WHERE public_id = ?');
            $order = 1;
            foreach ($ids as $secId) {
                $upd->execute([$order++, $secId]);
            }
        });

        ActivityLogger::log($admin, 'categories', 'Reordered Sections', count($ids) . ' sections');
        Response::ok(['sections' => fetchHydratedSections(true)]);
    }

    // POST /api/v1/admin/sections
    if ($method === 'POST' && $trimmed === '') {
        $body = Response::jsonBody();
        $name = Validator::cleanString($body['name'] ?? '', 120);
        $slug = slugifyCatalogText((string) ($body['slug'] ?? $name));
        $description = Validator::cleanString($body['description'] ?? '', 2000);
        $image = Validator::cleanString($body['image'] ?? '', 500);
        $banner = Validator::cleanString($body['banner'] ?? '', 500);
        $displayOrder = array_key_exists('displayOrder', $body)
            ? max(1, (int) $body['displayOrder'])
            : ((int) $pdo->query('SELECT COALESCE(MAX(display_order), 0) FROM sections')->fetchColumn() + 1);
        $enabled = array_key_exists('enabled', $body) ? (bool) $body['enabled'] : true;

        $errors = [];
        if ($name === '') $errors['name'] = 'Section name is required.';
        if ($slug === '') $errors['slug'] = 'Section slug is required.';
        Validator::assertValid($errors);

        $dup = $pdo->prepare('SELECT id FROM sections WHERE slug = ? LIMIT 1');
        $dup->execute([$slug]);
        if ($dup->fetch()) {
            throw new HttpException('DUPLICATE_SLUG', "Section slug \"{$slug}\" already exists.", 409);
        }

        $publicId = Database::uuid();
        $ins = $pdo->prepare(
            'INSERT INTO sections (public_id, name, slug, description, image, banner, display_order, enabled)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $ins->execute([$publicId, $name, $slug, $description, $image, $banner, $displayOrder, $enabled ? 1 : 0]);

        ActivityLogger::log($admin, 'categories', 'Created Section', "{$name} ({$slug})");

        $created = array_values(array_filter(fetchHydratedSections(true), static fn(array $s): bool => $s['id'] === $publicId))[0] ?? null;
        Response::ok(['section' => $created], 201);
    }

    // PUT / PATCH /api/v1/admin/sections/{id}
    if (($method === 'PUT' || $method === 'PATCH') && $trimmed !== '' && !str_contains($trimmed, '/')) {
        $targetId = urldecode($trimmed);
        $stmt = $pdo->prepare('SELECT * FROM sections WHERE public_id = ? LIMIT 1');
        $stmt->execute([$targetId]);
        $existing = $stmt->fetch();
        if (!$existing) {
            Response::error('NOT_FOUND', 'Section not found.', 404);
        }

        $body = Response::jsonBody();
        $name = array_key_exists('name', $body) ? Validator::cleanString($body['name'], 120) : (string) $existing['name'];
        $slug = array_key_exists('slug', $body) ? slugifyCatalogText((string) $body['slug']) : (string) $existing['slug'];
        $description = array_key_exists('description', $body) ? Validator::cleanString($body['description'], 2000) : (string) $existing['description'];
        $image = array_key_exists('image', $body) ? Validator::cleanString($body['image'], 500) : (string) $existing['image'];
        $banner = array_key_exists('banner', $body) ? Validator::cleanString($body['banner'], 500) : (string) $existing['banner'];
        $displayOrder = array_key_exists('displayOrder', $body) ? max(1, (int) $body['displayOrder']) : (int) $existing['display_order'];
        $enabled = array_key_exists('enabled', $body) ? (bool) $body['enabled'] : (bool) $existing['enabled'];

        $errors = [];
        if ($name === '') $errors['name'] = 'Section name is required.';
        if ($slug === '') $errors['slug'] = 'Section slug is required.';
        Validator::assertValid($errors);

        $dup = $pdo->prepare('SELECT id FROM sections WHERE slug = ? AND id <> ? LIMIT 1');
        $dup->execute([$slug, (int) $existing['id']]);
        if ($dup->fetch()) {
            throw new HttpException('DUPLICATE_SLUG', "Section slug \"{$slug}\" is already in use.", 409);
        }

        $upd = $pdo->prepare(
            'UPDATE sections
             SET name = ?, slug = ?, description = ?, image = ?, banner = ?, display_order = ?, enabled = ?
             WHERE id = ?'
        );
        $upd->execute([$name, $slug, $description, $image, $banner, $displayOrder, $enabled ? 1 : 0, (int) $existing['id']]);

        $action = (count($body) === 1 && array_key_exists('enabled', $body))
            ? ($enabled ? 'Enabled Section' : 'Disabled Section')
            : 'Updated Section';
        ActivityLogger::log($admin, 'categories', $action, "{$name} ({$slug})");

        $updated = array_values(array_filter(fetchHydratedSections(true), static fn(array $s): bool => $s['id'] === $targetId))[0] ?? null;
        Response::ok(['section' => $updated]);
    }

    // DELETE /api/v1/admin/sections/{id}
    if ($method === 'DELETE' && $trimmed !== '' && !str_contains($trimmed, '/')) {
        $targetId = urldecode($trimmed);
        $stmt = $pdo->prepare('SELECT id, name, slug FROM sections WHERE public_id = ? LIMIT 1');
        $stmt->execute([$targetId]);
        $existing = $stmt->fetch();
        if (!$existing) {
            Response::error('NOT_FOUND', 'Section not found.', 404);
        }

        $colCountStmt = $pdo->prepare('SELECT COUNT(*) FROM categories WHERE section_id = ?');
        $colCountStmt->execute([(int) $existing['id']]);
        $colCount = (int) $colCountStmt->fetchColumn();

        $prodCountStmt = $pdo->prepare(
            'SELECT COUNT(*) FROM products p
             INNER JOIN categories c ON c.id = p.category_id
             WHERE c.section_id = ?'
        );
        $prodCountStmt->execute([(int) $existing['id']]);
        $prodCount = (int) $prodCountStmt->fetchColumn();

        if ($colCount > 0 || $prodCount > 0) {
            $parts = [];
            if ($colCount > 0) {
                $parts[] = "{$colCount} collection" . ($colCount === 1 ? '' : 's');
            }
            if ($prodCount > 0) {
                $parts[] = "{$prodCount} product" . ($prodCount === 1 ? '' : 's');
            }
            throw new HttpException(
                'SECTION_IN_USE',
                "Cannot delete section \"{$existing['name']}\" because it still has " . implode(' and ', $parts) . '. Move or delete them first.',
                409
            );
        }

        $pdo->prepare('DELETE FROM sections WHERE id = ?')->execute([(int) $existing['id']]);
        ActivityLogger::log($admin, 'categories', 'Deleted Section', "{$existing['name']} ({$existing['slug']})");

        Response::ok(['deleted' => true]);
    }

    Response::error('NOT_FOUND', 'Admin section endpoint not found.', 404);
}

// ============================================================================
// ADMIN CATEGORIES (COLLECTIONS) ENDPOINTS (/api/v1/admin/categories*)
// ============================================================================

function handleAdminCategoryRoutes(string $method, string $subPath, array $admin): never
{
    $trimmed = trim($subPath, '/');
    $pdo = Database::pdo();

    // GET /api/v1/admin/categories
    if ($method === 'GET' && $trimmed === '') {
        $categories = fetchHydratedCategories(true);
        Response::ok(['categories' => $categories]);
    }

    // POST /api/v1/admin/categories
    if ($method === 'POST' && $trimmed === '') {
        $body = Response::jsonBody();
        $name = Validator::cleanString($body['name'] ?? '', 120);
        $slug = slugifyCatalogText((string) ($body['slug'] ?? $name));
        $tagline = Validator::cleanString($body['tagline'] ?? '', 255);
        $description = Validator::cleanString($body['description'] ?? $name, 2000);
        $tileImage = Validator::cleanString($body['tileImage'] ?? '', 500);
        $bannerImage = Validator::cleanString($body['bannerImage'] ?? '', 500);
        $displayOrder = max(1, (int) ($body['displayOrder'] ?? 1));
        $enabled = array_key_exists('enabled', $body) ? (bool) $body['enabled'] : true;
        $subcategories = is_array($body['subcategories'] ?? null) ? $body['subcategories'] : [];
        $sectionDbId = resolveSectionDbId($body['sectionId'] ?? $body['sectionSlug'] ?? null);

        $errors = [];
        if ($name === '') $errors['name'] = 'Category name is required.';
        if ($slug === '') $errors['slug'] = 'Category slug is required.';
        Validator::assertValid($errors);

        $dup = $pdo->prepare('SELECT id FROM categories WHERE slug = ? LIMIT 1');
        $dup->execute([$slug]);
        if ($dup->fetch()) {
            throw new HttpException('DUPLICATE_SLUG', "Category slug \"{$slug}\" already exists.", 409);
        }

        $publicId = Database::uuid();
        Database::transaction(function (\PDO $db) use (
            $publicId,
            $sectionDbId,
            $name,
            $slug,
            $tagline,
            $description,
            $tileImage,
            $bannerImage,
            $displayOrder,
            $enabled,
            $subcategories
        ): void {
            $ins = $db->prepare(
                'INSERT INTO categories (public_id, section_id, name, slug, tagline, description, tile_image, banner_image, display_order, enabled)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $ins->execute([
                $publicId,
                $sectionDbId,
                $name,
                $slug,
                $tagline,
                $description,
                $tileImage,
                $bannerImage,
                $displayOrder,
                $enabled ? 1 : 0,
            ]);
            $catDbId = (int) $db->lastInsertId();
            syncCategorySubcategories($db, $catDbId, $subcategories);
        });

        ActivityLogger::log($admin, 'categories', 'Created Category', "{$name} ({$slug})");

        $created = array_values(array_filter(fetchHydratedCategories(true), static fn(array $c): bool => $c['id'] === $publicId))[0] ?? null;
        Response::ok(['category' => $created], 201);
    }

    // PUT / PATCH /api/v1/admin/categories/{id}
    if (($method === 'PUT' || $method === 'PATCH') && $trimmed !== '' && !str_contains($trimmed, '/')) {
        $targetId = urldecode($trimmed);
        $stmt = $pdo->prepare('SELECT * FROM categories WHERE public_id = ? LIMIT 1');
        $stmt->execute([$targetId]);
        $existing = $stmt->fetch();
        if (!$existing) {
            Response::error('NOT_FOUND', 'Category not found.', 404);
        }

        $body = Response::jsonBody();
        $name = array_key_exists('name', $body) ? Validator::cleanString($body['name'], 120) : (string) $existing['name'];
        $slug = array_key_exists('slug', $body)
            ? slugifyCatalogText((string) $body['slug'])
            : (string) $existing['slug'];
        $tagline = array_key_exists('tagline', $body) ? Validator::cleanString($body['tagline'], 255) : (string) $existing['tagline'];
        $description = array_key_exists('description', $body) ? Validator::cleanString($body['description'], 2000) : (string) $existing['description'];
        $tileImage = array_key_exists('tileImage', $body) ? Validator::cleanString($body['tileImage'], 500) : (string) $existing['tile_image'];
        $bannerImage = array_key_exists('bannerImage', $body) ? Validator::cleanString($body['bannerImage'], 500) : (string) $existing['banner_image'];
        $displayOrder = array_key_exists('displayOrder', $body) ? max(1, (int) $body['displayOrder']) : (int) $existing['display_order'];
        $enabled = array_key_exists('enabled', $body) ? (bool) $body['enabled'] : (bool) $existing['enabled'];
        $sectionDbId = (array_key_exists('sectionId', $body) || array_key_exists('sectionSlug', $body))
            ? resolveSectionDbId($body['sectionId'] ?? $body['sectionSlug'] ?? null)
            : ($existing['section_id'] !== null ? (int) $existing['section_id'] : null);

        $errors = [];
        if ($name === '') $errors['name'] = 'Category name is required.';
        if ($slug === '') $errors['slug'] = 'Category slug is required.';
        Validator::assertValid($errors);

        $dup = $pdo->prepare('SELECT id FROM categories WHERE slug = ? AND id <> ? LIMIT 1');
        $dup->execute([$slug, (int) $existing['id']]);
        if ($dup->fetch()) {
            throw new HttpException('DUPLICATE_SLUG', "Category slug \"{$slug}\" is already in use.", 409);
        }

        Database::transaction(function (\PDO $db) use (
            $existing,
            $sectionDbId,
            $name,
            $slug,
            $tagline,
            $description,
            $tileImage,
            $bannerImage,
            $displayOrder,
            $enabled,
            $body
        ): void {
            $upd = $db->prepare(
                'UPDATE categories
                 SET section_id = ?, name = ?, slug = ?, tagline = ?, description = ?, tile_image = ?, banner_image = ?, display_order = ?, enabled = ?
                 WHERE id = ?'
            );
            $upd->execute([
                $sectionDbId,
                $name,
                $slug,
                $tagline,
                $description,
                $tileImage,
                $bannerImage,
                $displayOrder,
                $enabled ? 1 : 0,
                (int) $existing['id'],
            ]);

            if (array_key_exists('subcategories', $body) && is_array($body['subcategories'])) {
                syncCategorySubcategories($db, (int) $existing['id'], $body['subcategories']);
            }
        });

        $action = (count($body) === 1 && array_key_exists('enabled', $body))
            ? ($enabled ? 'Enabled Category' : 'Disabled Category')
            : 'Updated Category';
        ActivityLogger::log($admin, 'categories', $action, "{$name} ({$slug})");

        $updated = array_values(array_filter(fetchHydratedCategories(true), static fn(array $c): bool => $c['id'] === $targetId))[0] ?? null;
        Response::ok(['category' => $updated]);
    }

    // DELETE /api/v1/admin/categories/{id}
    if ($method === 'DELETE' && $trimmed !== '' && !str_contains($trimmed, '/')) {
        $targetId = urldecode($trimmed);
        $stmt = $pdo->prepare('SELECT id, name, slug FROM categories WHERE public_id = ? LIMIT 1');
        $stmt->execute([$targetId]);
        $existing = $stmt->fetch();
        if (!$existing) {
            Response::error('NOT_FOUND', 'Category not found.', 404);
        }

        $prodCountStmt = $pdo->prepare('SELECT COUNT(*) FROM products WHERE category_id = ?');
        $prodCountStmt->execute([(int) $existing['id']]);
        if ((int) $prodCountStmt->fetchColumn() > 0) {
            throw new HttpException(
                'CATEGORY_IN_USE',
                'Cannot delete a category that still has products. Move or delete those products first.',
                409
            );
        }

        $del = $pdo->prepare('DELETE FROM categories WHERE id = ?');
        $del->execute([(int) $existing['id']]);
        ActivityLogger::log($admin, 'categories', 'Deleted Category', "{$existing['name']} ({$existing['slug']})");

        Response::ok(['deleted' => true]);
    }

    Response::error('NOT_FOUND', 'Admin category endpoint not found.', 404);
}

/** @param array<int, mixed> $subcategories */
function syncCategorySubcategories(\PDO $db, int $categoryDbId, array $subcategories): void
{
    $del = $db->prepare('DELETE FROM subcategories WHERE category_id = ?');
    $del->execute([$categoryDbId]);

    $seen = [];
    $order = 1;
    $ins = $db->prepare('INSERT INTO subcategories (category_id, name, slug, display_order) VALUES (?, ?, ?, ?)');
    foreach ($subcategories as $rawName) {
        $cleanName = Validator::cleanString($rawName, 120);
        if ($cleanName === '') {
            continue;
        }
        $lower = strtolower($cleanName);
        if (isset($seen[$lower])) {
            continue;
        }
        $seen[$lower] = true;
        $subSlug = slugifyCatalogText($cleanName) ?: ('sub-' . $order);
        $ins->execute([$categoryDbId, $cleanName, $subSlug, $order++]);
    }
}

// ============================================================================
// ADMIN PRODUCTS ENDPOINTS (/api/v1/admin/products*)
// ============================================================================

function handleAdminProductRoutes(string $method, string $subPath, array $admin): never
{
    $trimmed = trim($subPath, '/');
    $pdo = Database::pdo();

    // GET /api/v1/admin/products/export.csv
    if ($method === 'GET' && $trimmed === 'export.csv') {
        $result = queryHydratedProducts(['limit' => 200, 'sortBy' => $_GET['sortBy'] ?? 'newest'], true, false);
        ActivityLogger::log($admin, 'products', 'Exported Products CSV', count($result['products']) . ' products');

        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="kids-n-mom-products-' . gmdate('Y-m-d') . '.csv"');
        $out = fopen('php://output', 'w');
        if ($out !== false) {
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['SKU', 'Name', 'Slug', 'Category ID', 'Subcategory', 'Original Price', 'Selling Price', 'Discount %', 'Total Stock', 'Status']);
            foreach ($result['products'] as $p) {
                $totalStock = array_sum(array_map(static fn(array $v): int => (int) $v['stock'], $p['variants']));
                fputcsv($out, [
                    sanitizeCsvCell($p['sku']),
                    sanitizeCsvCell($p['name']),
                    sanitizeCsvCell($p['slug']),
                    sanitizeCsvCell($p['categoryId']),
                    sanitizeCsvCell($p['subcategory']),
                    $p['originalPrice'],
                    $p['sellingPrice'],
                    $p['discountPercent'],
                    $totalStock,
                    $p['enabled'] ? 'Enabled' : 'Disabled',
                ]);
            }
            fclose($out);
        }
        exit;
    }

    // GET /api/v1/admin/products
    if ($method === 'GET' && $trimmed === '') {
        $filters = [
            'sectionSlug' => $_GET['sectionSlug'] ?? null,
            'categorySlug' => $_GET['categorySlug'] ?? null,
            'categoryId' => $_GET['categoryId'] ?? null,
            'subcategory' => $_GET['subcategory'] ?? null,
            'search' => $_GET['search'] ?? null,
            'status' => $_GET['status'] ?? null,
            'sortBy' => $_GET['sortBy'] ?? 'newest',
            'page' => $_GET['page'] ?? 1,
            'limit' => $_GET['limit'] ?? 200,
        ];
        $result = queryHydratedProducts($filters, true, true);
        Response::ok(
            ['products' => $result['products']],
            200,
            [
                'page' => $result['page'],
                'limit' => $result['limit'],
                'total' => $result['total'],
                'totalPages' => $result['totalPages'],
            ]
        );
    }

    // POST /api/v1/admin/products/bulk-enabled
    if ($method === 'POST' && $trimmed === 'bulk-enabled') {
        $body = Response::jsonBody();
        $ids = array_values(array_filter(array_map('strval', is_array($body['ids'] ?? null) ? $body['ids'] : [])));
        $enabled = (bool) ($body['enabled'] ?? false);

        if ($ids === []) {
            throw new HttpException('VALIDATION_ERROR', 'Select at least one product.', 422);
        }

        $ph = implode(',', array_fill(0, count($ids), '?'));
        $stmt = $pdo->prepare("UPDATE products SET enabled = ? WHERE public_id IN ({$ph})");
        $stmt->execute(array_merge([$enabled ? 1 : 0], $ids));

        ActivityLogger::log(
            $admin,
            'products',
            $enabled ? 'Bulk Enabled Products' : 'Bulk Disabled Products',
            count($ids) . ' products'
        );

        Response::ok(['updatedCount' => $stmt->rowCount()]);
    }

    // POST /api/v1/admin/products/{id}/duplicate
    $parts = $trimmed === '' ? [] : explode('/', $trimmed);
    if ($method === 'POST' && count($parts) === 2 && $parts[1] === 'duplicate') {
        $sourceId = urldecode($parts[0]);
        $source = findSingleProduct($sourceId, true, false);
        if (!$source) {
            Response::error('NOT_FOUND', 'Source product not found.', 404);
        }

        $stamp = substr((string) time(), -4) . random_int(10, 99);
        $copyPayload = $source;
        $copyPayload['name'] = $source['name'] . ' (Copy)';
        $copyPayload['slug'] = $source['slug'] . '-copy-' . $stamp;
        $copyPayload['sku'] = $source['sku'] . '-CPY-' . $stamp;
        $copyPayload['enabled'] = false;
        $copyPayload['variants'] = array_map(
            static fn(array $v): array => [...$v, 'sku' => $v['sku'] . '-' . $stamp],
            $source['variants']
        );

        $created = persistNewProduct($copyPayload);
        ActivityLogger::log($admin, 'products', 'Duplicated Product', "{$source['name']} -> {$created['name']}");
        Response::ok(['product' => $created], 201);
    }

    // POST /api/v1/admin/products
    if ($method === 'POST' && $trimmed === '') {
        $body = Response::jsonBody();
        $created = persistNewProduct($body);
        ActivityLogger::log($admin, 'products', 'Created Product', "{$created['name']} ({$created['sku']})");
        Response::ok(['product' => $created], 201);
    }

    // PUT / PATCH /api/v1/admin/products/{id}
    if (($method === 'PUT' || $method === 'PATCH') && count($parts) === 1 && $parts[0] !== '') {
        $targetId = urldecode($parts[0]);
        $body = Response::jsonBody();
        $updated = persistProductUpdate($targetId, $body);

        $action = (count($body) === 1 && array_key_exists('enabled', $body))
            ? ($updated['enabled'] ? 'Enabled Product' : 'Disabled Product')
            : 'Updated Product';
        ActivityLogger::log($admin, 'products', $action, "{$updated['name']} ({$updated['sku']})");

        Response::ok(['product' => $updated]);
    }

    // DELETE /api/v1/admin/products/{id}
    if ($method === 'DELETE' && count($parts) === 1 && $parts[0] !== '') {
        $targetId = urldecode($parts[0]);
        $stmt = $pdo->prepare('SELECT id, name, sku FROM products WHERE public_id = ? LIMIT 1');
        $stmt->execute([$targetId]);
        $existing = $stmt->fetch();
        if (!$existing) {
            Response::error('NOT_FOUND', 'Product not found.', 404);
        }

        $del = $pdo->prepare('DELETE FROM products WHERE id = ?');
        $del->execute([(int) $existing['id']]);
        ActivityLogger::log($admin, 'products', 'Deleted Product', "{$existing['name']} ({$existing['sku']})");
        Response::ok(['deleted' => true]);
    }

    Response::error('NOT_FOUND', 'Admin product endpoint not found.', 404);
}

/**
 * Validates and normalizes full or partial product input before SQL write.
 * @param array<string, mixed> $input
 * @return array<string, mixed>
 */
function validateAndNormalizeProduct(array $input, ?int $selfDbId = null): array
{
    $pdo = Database::pdo();
    $name = Validator::cleanString($input['name'] ?? '', 180);
    $slug = slugifyCatalogText((string) ($input['slug'] ?? $name));
    $sku = strtoupper(Validator::cleanString($input['sku'] ?? '', 80));
    $rawProductCode = $input['productCode'] ?? $input['product_code'] ?? null;
    $productCodeClean = ($rawProductCode !== null && trim((string) $rawProductCode) !== '')
        ? Validator::cleanString($rawProductCode, 40)
        : null;
    $categoryPublicId = Validator::cleanString($input['categoryId'] ?? '', 36);

    $origRaw = $input['originalPrice'] ?? null;
    $sellRaw = $input['sellingPrice'] ?? null;
    $originalPrice = is_numeric($origRaw) ? round((float) $origRaw, 2) : -1.0;
    $sellingPrice = is_numeric($sellRaw) ? round((float) $sellRaw, 2) : -1.0;

    $errors = [];
    if ($name === '') $errors['name'] = 'Product name is required.';
    if ($slug === '') $errors['slug'] = 'Product slug is required.';
    if ($sku === '') $errors['sku'] = 'Product SKU is required.';
    if ($categoryPublicId === '') $errors['categoryId'] = 'Category is required.';
    if ($originalPrice < 0) $errors['originalPrice'] = 'Original price must be 0 or greater.';
    if ($sellingPrice < 0) $errors['sellingPrice'] = 'Selling price must be 0 or greater.';
    if ($originalPrice >= 0 && $sellingPrice > $originalPrice) {
        $errors['sellingPrice'] = 'Selling price cannot be above original price.';
    }
    Validator::assertValid($errors);

    // Resolve Category ID
    $catStmt = $pdo->prepare('SELECT id FROM categories WHERE public_id = ? LIMIT 1');
    $catStmt->execute([$categoryPublicId]);
    $catRow = $catStmt->fetch();
    if (!$catRow) {
        throw new HttpException('VALIDATION_ERROR', 'Selected category does not exist.', 422, ['categoryId' => 'Invalid category']);
    }
    $categoryDbId = (int) $catRow['id'];

    // Unique slug & SKU checks
    $slugSql = 'SELECT id FROM products WHERE slug = ?' . ($selfDbId !== null ? ' AND id <> ?' : '') . ' LIMIT 1';
    $slugStmt = $pdo->prepare($slugSql);
    $slugStmt->execute($selfDbId !== null ? [$slug, $selfDbId] : [$slug]);
    if ($slugStmt->fetch()) {
        throw new HttpException('DUPLICATE_SLUG', "Slug \"{$slug}\" is already used by another product.", 409, ['slug' => 'Slug already exists']);
    }

    $skuSql = 'SELECT id FROM products WHERE sku = ?' . ($selfDbId !== null ? ' AND id <> ?' : '') . ' LIMIT 1';
    $skuStmt = $pdo->prepare($skuSql);
    $skuStmt->execute($selfDbId !== null ? [$sku, $selfDbId] : [$sku]);
    if ($skuStmt->fetch()) {
        throw new HttpException('DUPLICATE_SKU', "SKU \"{$sku}\" is already used by another product.", 409, ['sku' => 'SKU already exists']);
    }

    // Colours & images
    $rawColours = is_array($input['colours'] ?? null) ? $input['colours'] : [];
    if ($rawColours === []) {
        throw new HttpException('VALIDATION_ERROR', 'At least one colour with an image is required.', 422);
    }

    $cleanColours = [];
    $seenColNames = [];
    foreach ($rawColours as $col) {
        if (!is_array($col)) continue;
        $cName = Validator::cleanString($col['name'] ?? '', 80);
        $cHex = strtoupper(Validator::cleanString($col['hex'] ?? '#D81B60', 7));
        if (!preg_match('/^#[0-9A-F]{6}$/', $cHex)) {
            $cHex = '#D81B60';
        }
        $imgs = is_array($col['images'] ?? null)
            ? array_values(array_filter(array_map(static fn($u) => Validator::cleanString($u, 500), $col['images'])))
            : [];
        if ($cName === '' || $imgs === []) {
            throw new HttpException('VALIDATION_ERROR', 'Every colour must have a name and at least one image.', 422);
        }
        $cKey = strtolower($cName);
        if (isset($seenColNames[$cKey])) {
            throw new HttpException('VALIDATION_ERROR', "Duplicate colour \"{$cName}\".", 422);
        }
        $seenColNames[$cKey] = true;
        $cleanColours[] = ['name' => $cName, 'hex' => $cHex, 'images' => $imgs];
    }

    // Variants (no negative stock, valid sizes, unique variant SKUs)
    $rawVariants = is_array($input['variants'] ?? null) ? $input['variants'] : [];
    if ($rawVariants === []) {
        throw new HttpException('VALIDATION_ERROR', 'At least one size/colour variant is required.', 422);
    }

    $cleanVariants = [];
    $seenVariantSkus = [];
    $seenCombo = [];
    foreach ($rawVariants as $v) {
        if (!is_array($v)) continue;
        $vSku = strtoupper(Validator::cleanString($v['sku'] ?? '', 100));
        $vSize = strtoupper(Validator::cleanString($v['size'] ?? '', 10));
        $vColour = Validator::cleanString($v['colour'] ?? '', 80);
        $stockRaw = $v['stock'] ?? 0;

        if (!in_array($vSize, VALID_PRODUCT_SIZES, true)) {
            throw new HttpException('VALIDATION_ERROR', "Invalid size \"{$vSize}\".", 422);
        }
        if ($vSku === '' || $vColour === '') {
            throw new HttpException('VALIDATION_ERROR', 'Every variant requires a SKU and colour.', 422);
        }
        if (!is_numeric($stockRaw) || (int) $stockRaw < 0) {
            throw new HttpException('VALIDATION_ERROR', "Stock cannot be negative ({$vColour} / {$vSize}).", 422);
        }
        if (isset($seenVariantSkus[$vSku])) {
            throw new HttpException('DUPLICATE_SKU', "Duplicate variant SKU \"{$vSku}\" inside payload.", 409);
        }
        $comboKey = strtolower($vColour) . '::' . $vSize;
        if (isset($seenCombo[$comboKey])) {
            throw new HttpException('VALIDATION_ERROR', "Duplicate variant for {$vColour} · {$vSize}.", 422);
        }
        $seenVariantSkus[$vSku] = true;
        $seenCombo[$comboKey] = true;
        $cleanVariants[] = [
            'sku' => $vSku,
            'size' => $vSize,
            'colour' => $vColour,
            'stock' => (int) $stockRaw,
        ];
    }

    // Check variant SKU uniqueness in DB excluding this product
    $vSkus = array_keys($seenVariantSkus);
    $vPh = implode(',', array_fill(0, count($vSkus), '?'));
    $vCheckSql = "SELECT sku FROM product_variants WHERE sku IN ({$vPh})" . ($selfDbId !== null ? ' AND product_id <> ?' : '') . ' LIMIT 1';
    $vCheckStmt = $pdo->prepare($vCheckSql);
    $vCheckStmt->execute($selfDbId !== null ? [...$vSkus, $selfDbId] : $vSkus);
    $dupVarSku = $vCheckStmt->fetchColumn();
    if ($dupVarSku !== false) {
        throw new HttpException('DUPLICATE_SKU', "Variant SKU \"{$dupVarSku}\" already belongs to another product.", 409);
    }

    $discountPercent = $originalPrice > 0
        ? (int) max(0, min(99, round((($originalPrice - $sellingPrice) / $originalPrice) * 100)))
        : 0;

    return [
        'name' => $name,
        'slug' => $slug,
        'sku' => $sku,
        'productCode' => $productCodeClean,
        'shortTagline' => Validator::cleanString($input['shortTagline'] ?? '', 255),
        'description' => Validator::cleanString($input['description'] ?? $name, 8000),
        'categoryDbId' => $categoryDbId,
        'subcategory' => Validator::cleanString($input['subcategory'] ?? 'General', 120),
        'originalPrice' => $originalPrice,
        'sellingPrice' => $sellingPrice,
        'discountPercent' => $discountPercent,
        'fabric' => Validator::cleanString($input['fabric'] ?? '100% Cotton', 180),
        'fitType' => Validator::cleanString($input['fitType'] ?? 'Comfort Fit', 120),
        'careInstructions' => Validator::cleanString($input['careInstructions'] ?? 'Gentle wash', 1000),
        'specifications' => is_array($input['specifications'] ?? null) ? $input['specifications'] : [],
        'sizeChart' => is_array($input['sizeChart'] ?? null) ? $input['sizeChart'] : [],
        'sizeChartImage' => !empty($input['sizeChartImage']) ? Validator::cleanString($input['sizeChartImage'], 500) : null,
        'sizeLabels' => is_array($input['sizeLabels'] ?? null) ? $input['sizeLabels'] : null,
        'popularityScore' => max(0, (int) ($input['popularityScore'] ?? 75)),
        'isNewArrival' => !empty($input['isNewArrival']) ? 1 : 0,
        'isBestSeller' => !empty($input['isBestSeller']) ? 1 : 0,
        'isFeatured' => !empty($input['isFeatured']) ? 1 : 0,
        'isTrending' => !empty($input['isTrending']) ? 1 : 0,
        'enabled' => array_key_exists('enabled', $input) ? (!empty($input['enabled']) ? 1 : 0) : 1,
        'colours' => $cleanColours,
        'variants' => $cleanVariants,
    ];
}

/** @param array<string, mixed> $input */
function persistNewProduct(array $input): array
{
    $clean = validateAndNormalizeProduct($input, null);
    $publicId = Database::uuid();
    $hasProductCode = catalogColumnExists('products', 'product_code');

    Database::transaction(function (\PDO $db) use ($publicId, $clean, $hasProductCode): void {
        if ($hasProductCode) {
            $ins = $db->prepare(
                'INSERT INTO products (
                    public_id, slug, sku, product_code, name, short_tagline, description, category_id, subcategory,
                    original_price, selling_price, discount_percent, fabric, fit_type, care_instructions,
                    specifications_json, size_chart_json, size_chart_image, size_labels_json,
                    popularity_score, is_new_arrival, is_best_seller, is_featured, is_trending, enabled
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $ins->execute([
                $publicId,
                $clean['slug'],
                $clean['sku'],
                $clean['productCode'],
                $clean['name'],
                $clean['shortTagline'],
                $clean['description'],
                $clean['categoryDbId'],
                $clean['subcategory'],
                $clean['originalPrice'],
                $clean['sellingPrice'],
                $clean['discountPercent'],
                $clean['fabric'],
                $clean['fitType'],
                $clean['careInstructions'],
                json_encode($clean['specifications'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                json_encode($clean['sizeChart'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                $clean['sizeChartImage'],
                $clean['sizeLabels'] !== null ? json_encode($clean['sizeLabels'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : null,
                $clean['popularityScore'],
                $clean['isNewArrival'],
                $clean['isBestSeller'],
                $clean['isFeatured'],
                $clean['isTrending'],
                $clean['enabled'],
            ]);
        } else {
            $ins = $db->prepare(
                'INSERT INTO products (
                    public_id, slug, sku, name, short_tagline, description, category_id, subcategory,
                    original_price, selling_price, discount_percent, fabric, fit_type, care_instructions,
                    specifications_json, size_chart_json, size_chart_image, size_labels_json,
                    popularity_score, is_new_arrival, is_best_seller, is_featured, is_trending, enabled
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $ins->execute([
                $publicId,
                $clean['slug'],
                $clean['sku'],
                $clean['name'],
                $clean['shortTagline'],
                $clean['description'],
                $clean['categoryDbId'],
                $clean['subcategory'],
                $clean['originalPrice'],
                $clean['sellingPrice'],
                $clean['discountPercent'],
                $clean['fabric'],
                $clean['fitType'],
                $clean['careInstructions'],
                json_encode($clean['specifications'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                json_encode($clean['sizeChart'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                $clean['sizeChartImage'],
                $clean['sizeLabels'] !== null ? json_encode($clean['sizeLabels'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : null,
                $clean['popularityScore'],
                $clean['isNewArrival'],
                $clean['isBestSeller'],
                $clean['isFeatured'],
                $clean['isTrending'],
                $clean['enabled'],
            ]);
        }

        $prodDbId = (int) $db->lastInsertId();
        replaceProductChildren($db, $prodDbId, $clean['name'], $clean['colours'], $clean['variants']);
    });

    $created = findSingleProduct($publicId, true, true);
    if (!$created) {
        throw new \RuntimeException('Created product could not be reloaded.');
    }
    return $created;
}

/** @param array<string, mixed> $patch */
function persistProductUpdate(string $publicId, array $patch): array
{
    $existing = findSingleProduct($publicId, true, true);
    if (!$existing) {
        Response::error('NOT_FOUND', 'Product not found.', 404);
    }

    $pdo = Database::pdo();
    $rowStmt = $pdo->prepare('SELECT id FROM products WHERE public_id = ? LIMIT 1');
    $rowStmt->execute([$publicId]);
    $prodDbId = (int) $rowStmt->fetchColumn();

    // Fast path for status toggle ({ enabled })
    if (count($patch) === 1 && array_key_exists('enabled', $patch)) {
        $upd = $pdo->prepare('UPDATE products SET enabled = ? WHERE id = ?');
        $upd->execute([!empty($patch['enabled']) ? 1 : 0, $prodDbId]);
        return findSingleProduct($publicId, true, true) ?? $existing;
    }

    $merged = array_merge($existing, $patch);
    $clean = validateAndNormalizeProduct($merged, $prodDbId);
    $hasProductCode = catalogColumnExists('products', 'product_code');

    Database::transaction(function (\PDO $db) use ($prodDbId, $clean, $hasProductCode): void {
        if ($hasProductCode) {
            $upd = $db->prepare(
                'UPDATE products SET
                    slug = ?, sku = ?, product_code = ?, name = ?, short_tagline = ?, description = ?, category_id = ?, subcategory = ?,
                    original_price = ?, selling_price = ?, discount_percent = ?, fabric = ?, fit_type = ?, care_instructions = ?,
                    specifications_json = ?, size_chart_json = ?, size_chart_image = ?, size_labels_json = ?,
                    popularity_score = ?, is_new_arrival = ?, is_best_seller = ?, is_featured = ?, is_trending = ?, enabled = ?
                 WHERE id = ?'
            );
            $upd->execute([
                $clean['slug'],
                $clean['sku'],
                $clean['productCode'],
                $clean['name'],
                $clean['shortTagline'],
                $clean['description'],
                $clean['categoryDbId'],
                $clean['subcategory'],
                $clean['originalPrice'],
                $clean['sellingPrice'],
                $clean['discountPercent'],
                $clean['fabric'],
                $clean['fitType'],
                $clean['careInstructions'],
                json_encode($clean['specifications'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                json_encode($clean['sizeChart'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                $clean['sizeChartImage'],
                $clean['sizeLabels'] !== null ? json_encode($clean['sizeLabels'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : null,
                $clean['popularityScore'],
                $clean['isNewArrival'],
                $clean['isBestSeller'],
                $clean['isFeatured'],
                $clean['isTrending'],
                $clean['enabled'],
                $prodDbId,
            ]);
        } else {
            $upd = $db->prepare(
                'UPDATE products SET
                    slug = ?, sku = ?, name = ?, short_tagline = ?, description = ?, category_id = ?, subcategory = ?,
                    original_price = ?, selling_price = ?, discount_percent = ?, fabric = ?, fit_type = ?, care_instructions = ?,
                    specifications_json = ?, size_chart_json = ?, size_chart_image = ?, size_labels_json = ?,
                    popularity_score = ?, is_new_arrival = ?, is_best_seller = ?, is_featured = ?, is_trending = ?, enabled = ?
                 WHERE id = ?'
            );
            $upd->execute([
                $clean['slug'],
                $clean['sku'],
                $clean['name'],
                $clean['shortTagline'],
                $clean['description'],
                $clean['categoryDbId'],
                $clean['subcategory'],
                $clean['originalPrice'],
                $clean['sellingPrice'],
                $clean['discountPercent'],
                $clean['fabric'],
                $clean['fitType'],
                $clean['careInstructions'],
                json_encode($clean['specifications'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                json_encode($clean['sizeChart'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                $clean['sizeChartImage'],
                $clean['sizeLabels'] !== null ? json_encode($clean['sizeLabels'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : null,
                $clean['popularityScore'],
                $clean['isNewArrival'],
                $clean['isBestSeller'],
                $clean['isFeatured'],
                $clean['isTrending'],
                $clean['enabled'],
                $prodDbId,
            ]);
        }

        replaceProductChildren($db, $prodDbId, $clean['name'], $clean['colours'], $clean['variants']);
    });

    return findSingleProduct($publicId, true, true) ?? $existing;
}

/**
 * Replaces colours, images, and size x colour variants cleanly inside a transaction.
 * @param array<int, array<string, mixed>> $colours
 * @param array<int, array<string, mixed>> $variants
 */
function replaceProductChildren(\PDO $db, int $prodDbId, string $productName, array $colours, array $variants): void
{
    $db->prepare('DELETE FROM product_colours WHERE product_id = ?')->execute([$prodDbId]);
    $db->prepare('DELETE FROM product_images WHERE product_id = ?')->execute([$prodDbId]);
    $db->prepare('DELETE FROM product_variants WHERE product_id = ?')->execute([$prodDbId]);

    $colIns = $db->prepare('INSERT INTO product_colours (product_id, name, hex, display_order) VALUES (?, ?, ?, ?)');
    $imgIns = $db->prepare(
        'INSERT INTO product_images (product_id, colour_name, image_url, alt_text, display_order, is_primary)
         VALUES (?, ?, ?, ?, ?, ?)'
    );

    $colOrder = 1;
    foreach ($colours as $col) {
        $colIns->execute([$prodDbId, $col['name'], $col['hex'], $colOrder++]);
        $imgOrder = 1;
        foreach ($col['images'] as $imgUrl) {
            $imgIns->execute([
                $prodDbId,
                $col['name'],
                $imgUrl,
                Validator::cleanString("{$productName} - {$col['name']}", 220),
                $imgOrder,
                $imgOrder === 1 ? 1 : 0,
            ]);
            $imgOrder++;
        }
    }

    $varIns = $db->prepare('INSERT INTO product_variants (product_id, sku, size, colour, stock) VALUES (?, ?, ?, ?, ?)');
    foreach ($variants as $v) {
        $varIns->execute([$prodDbId, $v['sku'], $v['size'], $v['colour'], $v['stock']]);
    }
}

// ============================================================================
// ADMIN INVENTORY & REVIEWS ENDPOINTS (/api/v1/admin/inventory*, /admin/reviews*)
// ============================================================================

function handleAdminInventoryRoutes(string $method, string $subPath, array $admin): never
{
    $trimmed = trim($subPath, '/');
    $pdo = Database::pdo();

    // GET /api/v1/admin/inventory/export.csv
    if ($method === 'GET' && $trimmed === 'export.csv') {
        $result = queryHydratedProducts(['limit' => 200, 'sortBy' => 'newest'], true, false);
        $cats = fetchHydratedCategories(true);
        $catMap = [];
        foreach ($cats as $c) {
            $catMap[$c['id']] = $c['name'];
        }

        $search = strtolower(trim((string) ($_GET['search'] ?? '')));
        $catFilter = (string) ($_GET['categoryId'] ?? 'all');
        $stockFilter = (string) ($_GET['stockFilter'] ?? 'all');

        $csvRows = [];
        foreach ($result['products'] as $p) {
            if ($catFilter !== 'all' && $p['categoryId'] !== $catFilter) {
                continue;
            }
            $catName = $catMap[$p['categoryId']] ?? 'Category';
            foreach ($p['variants'] as $v) {
                $stock = (int) $v['stock'];
                if ($stockFilter === 'low' && $stock > 5) continue;
                if ($stockFilter === 'oos' && $stock > 0) continue;
                if ($stockFilter === 'healthy' && $stock <= 5) continue;
                if ($search !== '') {
                    $haystack = strtolower("{$p['name']} {$p['sku']} {$v['sku']} {$v['colour']}");
                    if (!str_contains($haystack, $search)) continue;
                }
                $sizeLabel = $p['sizeLabels'][$v['size']] ?? $v['size'];
                $status = $stock <= 0 ? 'Out of Stock' : ($stock <= 5 ? 'Low Stock' : 'In Stock');
                $csvRows[] = [
                    sanitizeCsvCell($p['name']),
                    sanitizeCsvCell($p['sku']),
                    sanitizeCsvCell($catName),
                    sanitizeCsvCell($v['sku']),
                    sanitizeCsvCell($v['colour']),
                    sanitizeCsvCell($sizeLabel),
                    $stock,
                    $status,
                ];
            }
        }

        ActivityLogger::log($admin, 'inventory', 'Exported Inventory Report CSV', count($csvRows) . ' variants exported');

        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="kids-n-mom-inventory-' . gmdate('Y-m-d') . '.csv"');
        $out = fopen('php://output', 'w');
        if ($out !== false) {
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Product Name', 'Product SKU', 'Category', 'Variant SKU', 'Colour', 'Size', 'Stock', 'Status']);
            foreach ($csvRows as $r) {
                fputcsv($out, $r);
            }
            fclose($out);
        }
        exit;
    }

    // GET /api/v1/admin/inventory
    if ($method === 'GET' && $trimmed === '') {
        $result = queryHydratedProducts(['limit' => 200, 'sortBy' => 'newest'], true, false);
        Response::ok(['products' => $result['products']]);
    }

    // PATCH /api/v1/admin/inventory/variant
    if ($method === 'PATCH' && $trimmed === 'variant') {
        $body = Response::jsonBody();
        $productId = Validator::cleanString($body['productId'] ?? '', 36);
        $variantSku = strtoupper(Validator::cleanString($body['variantSku'] ?? '', 100));
        $stockRaw = $body['stock'] ?? null;

        if ($productId === '' || $variantSku === '') {
            throw new HttpException('VALIDATION_ERROR', 'productId and variantSku are required.', 422);
        }
        if (!is_numeric($stockRaw) || (int) $stockRaw < 0) {
            throw new HttpException('VALIDATION_ERROR', 'Stock cannot be negative.', 422, ['stock' => 'Must be >= 0']);
        }
        $stock = (int) $stockRaw;

        $pStmt = $pdo->prepare('SELECT id, name FROM products WHERE public_id = ? LIMIT 1');
        $pStmt->execute([$productId]);
        $pRow = $pStmt->fetch();
        if (!$pRow) {
            Response::error('NOT_FOUND', 'Product not found.', 404);
        }

        $upd = $pdo->prepare('UPDATE product_variants SET stock = ? WHERE product_id = ? AND sku = ?');
        $upd->execute([$stock, (int) $pRow['id'], $variantSku]);
        if ($upd->rowCount() === 0) {
            $exists = $pdo->prepare('SELECT id FROM product_variants WHERE product_id = ? AND sku = ? LIMIT 1');
            $exists->execute([(int) $pRow['id'], $variantSku]);
            if (!$exists->fetch()) {
                Response::error('NOT_FOUND', 'Variant SKU not found for this product.', 404);
            }
        }

        $pdo->prepare('UPDATE products SET updated_at = ? WHERE id = ?')->execute([gmdate('Y-m-d H:i:s'), (int) $pRow['id']]);
        ActivityLogger::log($admin, 'inventory', 'Updated Variant Stock', "{$pRow['name']} ({$variantSku}) -> {$stock}");

        $updatedProduct = findSingleProduct($productId, true, true);
        Response::ok(['product' => $updatedProduct]);
    }

    Response::error('NOT_FOUND', 'Admin inventory endpoint not found.', 404);
}

function handleAdminReviewRoutes(string $method, string $subPath, array $admin): never
{
    $trimmed = trim($subPath, '/');
    $parts = $trimmed === '' ? [] : explode('/', $trimmed);
    $pdo = Database::pdo();

    // GET /api/v1/admin/reviews
    if ($method === 'GET' && $trimmed === '') {
        $result = queryHydratedProducts(['limit' => 200, 'sortBy' => 'newest'], true, true);
        Response::ok(['products' => $result['products']]);
    }

    // PATCH /api/v1/admin/reviews/{reviewId}/status
    if ($method === 'PATCH' && count($parts) === 2 && $parts[1] === 'status') {
        $reviewPublicId = urldecode($parts[0]);
        $body = Response::jsonBody();
        $status = (string) ($body['status'] ?? '');
        if (!in_array($status, ['approved', 'rejected', 'pending'], true)) {
            throw new HttpException('VALIDATION_ERROR', 'Invalid review status.', 422);
        }

        $stmt = $pdo->prepare(
            'SELECT r.id, r.product_id, r.title, r.author_name, p.public_id AS product_public_id, p.name AS product_name
             FROM reviews r INNER JOIN products p ON p.id = r.product_id
             WHERE r.public_id = ? LIMIT 1'
        );
        $stmt->execute([$reviewPublicId]);
        $row = $stmt->fetch();
        if (!$row) {
            Response::error('NOT_FOUND', 'Review not found.', 404);
        }

        Database::transaction(function (\PDO $db) use ($row, $status): void {
            $db->prepare('UPDATE reviews SET status = ? WHERE id = ?')->execute([$status, (int) $row['id']]);
            recalculateProductRating($db, (int) $row['product_id']);
        });

        ActivityLogger::log(
            $admin,
            'reviews',
            ucfirst($status) . ' Review',
            "{$row['product_name']} — \"{$row['title']}\" by {$row['author_name']}"
        );

        $updatedProduct = findSingleProduct((string) $row['product_public_id'], true, true);
        Response::ok(['product' => $updatedProduct]);
    }

    // DELETE /api/v1/admin/reviews/{reviewId}
    if ($method === 'DELETE' && count($parts) === 1 && $parts[0] !== '') {
        $reviewPublicId = urldecode($parts[0]);
        $stmt = $pdo->prepare(
            'SELECT r.id, r.product_id, r.title, r.author_name, p.public_id AS product_public_id, p.name AS product_name
             FROM reviews r INNER JOIN products p ON p.id = r.product_id
             WHERE r.public_id = ? LIMIT 1'
        );
        $stmt->execute([$reviewPublicId]);
        $row = $stmt->fetch();
        if (!$row) {
            Response::error('NOT_FOUND', 'Review not found.', 404);
        }

        Database::transaction(function (\PDO $db) use ($row): void {
            $db->prepare('DELETE FROM reviews WHERE id = ?')->execute([(int) $row['id']]);
            recalculateProductRating($db, (int) $row['product_id']);
        });

        ActivityLogger::log(
            $admin,
            'reviews',
            'Deleted Review',
            "{$row['product_name']} — \"{$row['title']}\" by {$row['author_name']}"
        );

        $updatedProduct = findSingleProduct((string) $row['product_public_id'], true, true);
        Response::ok(['deleted' => true, 'product' => $updatedProduct]);
    }

    Response::error('NOT_FOUND', 'Admin review endpoint not found.', 404);
}
