import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const publicDir = path.join(root, 'public', 'placeholders');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeSvg(relPath, svg) {
  const full = path.join(publicDir, relPath);
  ensureDir(path.dirname(full));
  fs.writeFileSync(full, svg.trim() + '\n', 'utf8');
}

function makeProductSvg({ name, colourName, hex, viewLabel, viewIndex, categoryId }) {
  const silhouettes = {
    'cat-maternity': `<path d="M165 135 Q200 155 235 135 L258 185 L235 198 L226 175 L248 395 Q200 412 152 395 L174 175 L165 198 L142 185 Z" fill="${hex}" stroke="#5E4538" stroke-opacity="0.35" stroke-width="2"/>`,
    'cat-baby': `<path d="M168 150 Q200 165 232 150 L262 185 L245 208 L228 190 L228 310 L248 365 L215 375 L200 325 L185 375 L152 365 L172 310 L172 190 L155 208 L138 185 Z" fill="${hex}" stroke="#5E4538" stroke-opacity="0.35" stroke-width="2"/>`,
    'cat-girls': `<path d="M170 140 Q200 155 230 140 L252 178 L232 190 L224 172 L255 375 Q200 392 145 375 L176 172 L168 190 L148 178 Z" fill="${hex}" stroke="#5E4538" stroke-opacity="0.35" stroke-width="2"/>`,
    'cat-boys': `<path d="M165 142 Q200 156 235 142 L266 184 L244 205 L228 186 L228 355 L172 355 L172 186 L156 205 L134 184 Z" fill="${hex}" stroke="#5E4538" stroke-opacity="0.35" stroke-width="2"/>`,
    'cat-twinning': `<g>
      <path d="M130 145 Q158 160 186 145 L206 184 L186 196 L180 180 L198 380 Q158 394 118 380 L136 180 L130 196 L110 184 Z" fill="${hex}" stroke="#5E4538" stroke-opacity="0.35" stroke-width="2"/>
      <path d="M235 205 Q255 216 275 205 L292 235 L277 244 L272 232 L288 375 Q255 386 222 375 L238 232 L233 244 L218 235 Z" fill="${hex}" fill-opacity="0.88" stroke="#5E4538" stroke-opacity="0.35" stroke-width="2"/>
    </g>`,
  };

  const detailPattern =
    viewIndex === 3
      ? `<circle cx="200" cy="260" r="88" fill="${hex}" stroke="#5E4538" stroke-opacity="0.25" stroke-width="2"/>
         <path d="M135 235 H265 M135 255 H265 M135 275 H265 M135 295 H265" stroke="#5E4538" stroke-opacity="0.14" stroke-width="1.5"/>
         <path d="M165 195 V325 M185 195 V325 M205 195 V325 M225 195 V325" stroke="#5E4538" stroke-opacity="0.14" stroke-width="1.5"/>`
      : silhouettes[categoryId] || silhouettes['cat-maternity'];

  const backLine =
    viewIndex === 2
      ? `<line x1="200" y1="152" x2="200" y2="275" stroke="#5E4538" stroke-opacity="0.28" stroke-dasharray="4 4" stroke-width="1.5"/>`
      : '';

  const safeName = name.replace(/&/g, '&amp;');
  const safeColour = colourName.replace(/&/g, '&amp;');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 520" width="400" height="520">
  <defs>
    <linearGradient id="bg-${viewIndex}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#F2F2F4"/>
      <stop offset="100%" stop-color="#E7E3E2"/>
    </linearGradient>
  </defs>
  <rect width="400" height="520" fill="url(#bg-${viewIndex})"/>
  <rect x="18" y="18" width="364" height="484" rx="14" fill="none" stroke="#5E4538" stroke-opacity="0.09" stroke-width="1"/>
  <circle cx="200" cy="252" r="126" fill="#FFFFFF" fill-opacity="0.68"/>
  ${detailPattern}
  ${backLine}
  <g transform="translate(32, 34)">
    <rect x="0" y="0" width="98" height="24" rx="12" fill="#FFFFFF" fill-opacity="0.92"/>
    <text x="49" y="16" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="600" letter-spacing="1.1" fill="#5E4538">${viewLabel}</text>
  </g>
  <g transform="translate(200, 448)">
    <circle cx="-46" cy="-4" r="7" fill="${hex}" stroke="#5E4538" stroke-opacity="0.35" stroke-width="1"/>
    <text x="-32" y="0" font-family="sans-serif" font-size="11" fill="#5E4538" fill-opacity="0.78">${safeColour}</text>
    <text x="0" y="24" text-anchor="middle" font-family="Georgia, serif" font-size="14" fill="#5E4538">${safeName}</text>
  </g>
</svg>`;
}

function makeBannerSvg({ width, height, bg1, bg2, accent, label, title }) {
  const safeTitle = title.replace(/&/g, '&amp;');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bg1}"/>
      <stop offset="100%" stop-color="${bg2}"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#g)"/>
  <circle cx="${Math.round(width * 0.78)}" cy="${Math.round(height * 0.38)}" r="${Math.round(height * 0.42)}" fill="${accent}" fill-opacity="0.22"/>
  <circle cx="${Math.round(width * 0.86)}" cy="${Math.round(height * 0.68)}" r="${Math.round(height * 0.28)}" fill="#FFFFFF" fill-opacity="0.45"/>
  <rect x="28" y="28" width="${width - 56}" height="${height - 56}" rx="18" fill="none" stroke="#5E4538" stroke-opacity="0.1" stroke-width="1.5"/>
  <text x="${Math.round(width * 0.78)}" y="${Math.round(height * 0.47)}" text-anchor="middle" font-family="sans-serif" font-size="13" letter-spacing="2.5" fill="#5E4538" fill-opacity="0.72">${label}</text>
  <text x="${Math.round(width * 0.78)}" y="${Math.round(height * 0.56)}" text-anchor="middle" font-family="Georgia, serif" font-size="22" font-style="italic" fill="#5E4538">${safeTitle}</text>
</svg>`;
}

const productsSrc = fs.readFileSync(path.join(root, 'src', 'data', 'products.ts'), 'utf8');
const prodBlocks = productsSrc.split("id: 'prod-").slice(1);
const viewLabels = ['FRONT VIEW', 'BACK VIEW', 'FABRIC DETAIL', 'STUDIO FIT'];

let generatedCount = 0;
for (const block of prodBlocks) {
  const idMatch = block.match(/^(\d+)'/);
  const nameMatch = block.match(/name:\s*'([^']+)'/);
  const catMatch = block.match(/categoryId:\s*'([^']+)'/);
  const colourMatches = [
    ...block.matchAll(/\{\s*key:\s*'([^']+)',\s*name:\s*'([^']+)',\s*hex:\s*'([^']+)'\s*\}/g),
  ];

  if (!idMatch || !nameMatch || !catMatch) continue;
  const prodId = `prod-${idMatch[1]}`;
  const name = nameMatch[1];
  const categoryId = catMatch[1];

  for (const [, key, colourName, hex] of colourMatches) {
    for (let i = 1; i <= 4; i++) {
      writeSvg(
        `products/${prodId}-${key}-${i}.svg`,
        makeProductSvg({
          name,
          colourName,
          hex,
          viewLabel: viewLabels[i - 1],
          viewIndex: i,
          categoryId,
        })
      );
      generatedCount++;
    }
  }
}

// Soft cool-neutral & warm-taupe palette banners
const banners = [
  ['banners/hero-1.svg', 1440, 620, '#F2F2F4', '#E7DFDA', '#B39180', 'KIDS N MOM STUDIO', 'Soft Organic Muslin'],
  ['banners/hero-2.svg', 1440, 620, '#F2F2F4', '#E5E3E6', '#B39180', 'MOM & ME CAPSULE', 'Coordinated Cotton Sets'],
  ['banners/hero-3.svg', 1440, 620, '#F2F2F4', '#EAE2DF', '#B39180', 'BABY ESSENTIALS', 'Zero-Itch Gentle Wear'],
  ['banners/cat-maternity.svg', 1440, 380, '#F2F2F4', '#E8DFDA', '#B39180', 'COLLECTION', 'Maternity Wear'],
  ['banners/cat-baby.svg', 1440, 380, '#F2F2F4', '#E5E7E6', '#B39180', 'COLLECTION', 'Baby & Toddler'],
  ['banners/cat-girls.svg', 1440, 380, '#F2F2F4', '#EAE1E3', '#B39180', 'COLLECTION', 'Girls Collection'],
  ['banners/cat-boys.svg', 1440, 380, '#F2F2F4', '#E3E5E9', '#B39180', 'COLLECTION', 'Boys Collection'],
  ['banners/cat-twinning.svg', 1440, 380, '#F2F2F4', '#E7DDD8', '#B39180', 'COLLECTION', 'Mom & Me Twinning'],
  ['banners/lifestyle-strip.svg', 1440, 440, '#EAE5E3', '#DFD5CF', '#B39180', 'NATURAL FIBRES', 'Crafted for Everyday Comfort'],
];

for (const [rel, w, h, bg1, bg2, acc, lbl, ttl] of banners) {
  writeSvg(rel, makeBannerSvg({ width: w, height: h, bg1, bg2, accent: acc, label: lbl, title: ttl }));
  generatedCount++;
}

const tiles = [
  ['tiles/tile-maternity.svg', 800, 640, '#F2F2F4', '#E8DFDA', '#B39180', 'CAPSULE 01', 'Maternity & Nursing'],
  ['tiles/tile-baby.svg', 800, 640, '#F2F2F4', '#E5E7E6', '#B39180', 'CAPSULE 02', 'Baby & Toddler'],
  ['tiles/tile-girls.svg', 800, 640, '#F2F2F4', '#EAE1E3', '#B39180', 'CAPSULE 03', 'Girls Collection'],
  ['tiles/tile-boys.svg', 800, 640, '#F2F2F4', '#E3E5E9', '#B39180', 'CAPSULE 04', 'Boys Collection'],
  ['tiles/tile-twinning.svg', 800, 640, '#F2F2F4', '#E7DDD8', '#B39180', 'CAPSULE 05', 'Mom & Me Twinning'],
];

for (const [rel, w, h, bg1, bg2, acc, lbl, ttl] of tiles) {
  writeSvg(rel, makeBannerSvg({ width: w, height: h, bg1, bg2, accent: acc, label: lbl, title: ttl }));
  generatedCount++;
}

const igs = [
  ['ig/ig-1.svg', 500, 500, '#F2F2F4', '#E8DFDA', '#B39180', '@kidsnmom', 'Organic Muslin'],
  ['ig/ig-2.svg', 500, 500, '#F2F2F4', '#EAE1E3', '#B39180', '@kidsnmom', 'Nursing Ease'],
  ['ig/ig-3.svg', 500, 500, '#F2F2F4', '#E5E7E6', '#B39180', '@kidsnmom', 'Mom & Me'],
  ['ig/ig-4.svg', 500, 500, '#F2F2F4', '#E3E5E9', '#B39180', '@kidsnmom', 'Linen Playwear'],
];

for (const [rel, w, h, bg1, bg2, acc, lbl, ttl] of igs) {
  writeSvg(rel, makeBannerSvg({ width: w, height: h, bg1, bg2, accent: acc, label: lbl, title: ttl }));
  generatedCount++;
}

console.log(`Regenerated ${generatedCount} palette-matched local SVG assets.`);
