import type {
  Product,
  ProductColour,
  ProductReview,
  ProductSize,
  ProductVariant,
  SizeChartRow,
} from '@/types/store';

export const ALL_SIZES: ProductSize[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export const SIZE_DISPLAY_LABELS: Record<ProductSize, string> = {
  XS: 'XS-34',
  S: 'S-36',
  M: 'M-38',
  L: 'L-40',
  XL: 'XL-42',
  XXL: 'XXL-44',
};

const MATERNITY_SIZE_CHART: SizeChartRow[] = [
  { size: 'XS', label: 'XS-34', chestOrBust: '34"', waist: '28–34"', length: '44"', ageOrFitNote: 'Pre-pregnancy UK 6' },
  { size: 'S', label: 'S-36', chestOrBust: '36"', waist: '30–36"', length: '44.5"', ageOrFitNote: 'Pre-pregnancy UK 8' },
  { size: 'M', label: 'M-38', chestOrBust: '38"', waist: '32–38"', length: '45"', ageOrFitNote: 'Pre-pregnancy UK 10' },
  { size: 'L', label: 'L-40', chestOrBust: '40"', waist: '34–40"', length: '45.5"', ageOrFitNote: 'Pre-pregnancy UK 12' },
  { size: 'XL', label: 'XL-42', chestOrBust: '42"', waist: '36–42"', length: '46"', ageOrFitNote: 'Pre-pregnancy UK 14' },
  { size: 'XXL', label: 'XXL-44', chestOrBust: '44"', waist: '38–44"', length: '46.5"', ageOrFitNote: 'Pre-pregnancy UK 16' },
];

const BABY_SIZE_CHART: SizeChartRow[] = [
  { size: 'XS', label: 'XS (0–3M)', chestOrBust: '17"', waist: '16"', length: '19"', ageOrFitNote: 'Newborn – 3 Months' },
  { size: 'S', label: 'S (3–6M)', chestOrBust: '18"', waist: '17"', length: '21"', ageOrFitNote: '3 – 6 Months' },
  { size: 'M', label: 'M (6–12M)', chestOrBust: '19"', waist: '18"', length: '23"', ageOrFitNote: '6 – 12 Months' },
  { size: 'L', label: 'L (1–2Y)', chestOrBust: '20.5"', waist: '19"', length: '25"', ageOrFitNote: '1 – 2 Years' },
  { size: 'XL', label: 'XL (2–3Y)', chestOrBust: '21.5"', waist: '20"', length: '27"', ageOrFitNote: '2 – 3 Years' },
  { size: 'XXL', label: 'XXL (3–4Y)', chestOrBust: '22.5"', waist: '21"', length: '29"', ageOrFitNote: '3 – 4 Years' },
];

const KIDS_SIZE_CHART: SizeChartRow[] = [
  { size: 'XS', label: 'XS (3–4Y)', chestOrBust: '22"', waist: '20.5"', length: '22"', ageOrFitNote: '3 – 4 Years' },
  { size: 'S', label: 'S (5–6Y)', chestOrBust: '24"', waist: '22"', length: '25"', ageOrFitNote: '5 – 6 Years' },
  { size: 'M', label: 'M (7–8Y)', chestOrBust: '26"', waist: '23.5"', length: '28"', ageOrFitNote: '7 – 8 Years' },
  { size: 'L', label: 'L (9–10Y)', chestOrBust: '28"', waist: '25"', length: '31"', ageOrFitNote: '9 – 10 Years' },
  { size: 'XL', label: 'XL (11–12Y)', chestOrBust: '30"', waist: '26.5"', length: '34"', ageOrFitNote: '11 – 12 Years' },
  { size: 'XXL', label: 'XXL (13–14Y)', chestOrBust: '32"', waist: '28"', length: '36"', ageOrFitNote: '13 – 14 Years' },
];

interface ProductSeed {
  id: string;
  slug: string;
  sku: string;
  name: string;
  shortTagline: string;
  description: string;
  categoryId: string;
  subcategory: string;
  originalPrice: number;
  sellingPrice: number;
  fabric: string;
  fitType: string;
  careInstructions: string;
  colourDefs: { key: string; name: string; hex: string }[];
  zeroStockSizes?: ProductSize[];
  allOutOfStock?: boolean;
  isNewArrival?: boolean;
  isBestSeller?: boolean;
  isFeatured?: boolean;
  isTrending?: boolean;
  popularityScore: number;
  createdAt: string;
  reviews: Omit<ProductReview, 'productId'>[];
}

function buildColourGallery(prodId: string, colourKey: string, name: string, hex: string): ProductColour {
  return {
    name,
    hex,
    images: [
      `/placeholders/products/${prodId}-${colourKey}-1.svg`,
      `/placeholders/products/${prodId}-${colourKey}-2.svg`,
      `/placeholders/products/${prodId}-${colourKey}-3.svg`,
      `/placeholders/products/${prodId}-${colourKey}-4.svg`,
    ],
  };
}

function buildVariants(
  baseSku: string,
  colours: ProductColour[],
  zeroStockSizes: ProductSize[] = [],
  allOutOfStock = false
): ProductVariant[] {
  const variants: ProductVariant[] = [];
  colours.forEach((col, cIdx) => {
    const colCode = col.name.slice(0, 3).toUpperCase();
    ALL_SIZES.forEach((size, sIdx) => {
      let stock = allOutOfStock ? 0 : ((cIdx + sIdx) % 4) + 3;
      if (!allOutOfStock && zeroStockSizes.includes(size)) {
        stock = 0;
      }
      // Make one specific size/colour combo low stock (2) for realism
      if (!allOutOfStock && stock > 0 && sIdx === 4 && cIdx === 1) {
        stock = 2;
      }
      variants.push({
        sku: `${baseSku}-${colCode}-${size}`,
        size,
        colour: col.name,
        stock,
      });
    });
  });
  return variants;
}

function makeProduct(seed: ProductSeed): Product {
  const discountPercent = Math.round(
    ((seed.originalPrice - seed.sellingPrice) / seed.originalPrice) * 100
  );
  const colours = seed.colourDefs.map((c) => buildColourGallery(seed.id, c.key, c.name, c.hex));
  const variants = buildVariants(seed.sku, colours, seed.zeroStockSizes, seed.allOutOfStock);
  const reviews: ProductReview[] = seed.reviews.map((r) => ({ ...r, productId: seed.id }));
  const ratingAvg =
    reviews.length > 0
      ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1))
      : 4.8;

  const sizeChart =
    seed.categoryId === 'cat-baby'
      ? BABY_SIZE_CHART
      : seed.categoryId === 'cat-girls' || seed.categoryId === 'cat-boys'
      ? KIDS_SIZE_CHART
      : MATERNITY_SIZE_CHART;

  return {
    id: seed.id,
    slug: seed.slug,
    sku: seed.sku,
    name: seed.name,
    shortTagline: seed.shortTagline,
    description: seed.description,
    categoryId: seed.categoryId,
    subcategory: seed.subcategory,
    originalPrice: seed.originalPrice,
    sellingPrice: seed.sellingPrice,
    discountPercent,
    fabric: seed.fabric,
    fitType: seed.fitType,
    careInstructions: seed.careInstructions,
    specifications: [
      { label: 'Fabric', value: seed.fabric },
      { label: 'Fit', value: seed.fitType },
      { label: 'Wash Care', value: seed.careInstructions },
      { label: 'Origin', value: 'Made in India (Demo Spec)' },
    ],
    sizeChart,
    colours,
    sizes: ALL_SIZES,
    variants,
    reviews,
    ratingAvg,
    popularityScore: seed.popularityScore,
    isNewArrival: Boolean(seed.isNewArrival),
    isBestSeller: Boolean(seed.isBestSeller),
    isFeatured: Boolean(seed.isFeatured),
    isTrending: Boolean(seed.isTrending),
    enabled: true,
    createdAt: seed.createdAt,
    updatedAt: seed.createdAt,
  };
}

const SEEDS: ProductSeed[] = [
  // ── 1. MATERNITY WEAR (5 products) ───────────────────────────────────────────
  {
    id: 'prod-01',
    slug: 'aurelia-nursing-midi-dress',
    sku: 'KNM-MAT-01',
    name: 'Aurelia Nursing Midi Dress',
    shortTagline: 'Concealed dual feeding zips in airy cotton slub',
    description:
      'Designed for every trimester and postpartum nursing, the Aurelia Midi Dress features softly gathered empire pleats, deep side pockets, and two-way vertical concealed feeding zippers.',
    categoryId: 'cat-maternity',
    subcategory: 'Maternity Dresses',
    originalPrice: 2299,
    sellingPrice: 1799,
    fabric: '100% Organic Cotton Slub',
    fitType: 'Relaxed Empire Maternity Fit',
    careInstructions: 'Gentle machine wash cold, line dry in shade',
    colourDefs: [
      { key: 'ivory', name: 'Ivory', hex: '#F3EDE2' },
      { key: 'sage', name: 'Sage', hex: '#9EB09B' },
      { key: 'rose', name: 'Dusty Rose', hex: '#D4A5A5' },
    ],
    zeroStockSizes: ['XXL'],
    isNewArrival: true,
    isBestSeller: true,
    isFeatured: true,
    isTrending: true,
    popularityScore: 98,
    createdAt: '2026-12-12T10:00:00.000Z',
    reviews: [
      {
        id: 'rev-101',
        author: 'Sample Buyer N.',
        rating: 5,
        title: 'Ideal hospital-to-home dress',
        comment: 'Zippers are completely hidden and the cotton stays cool all day.',
        date: '2026-12-05',
        verified: true,
        status: 'approved',
      },
      {
        id: 'rev-102',
        author: 'Sample Buyer P.',
        rating: 5,
        title: 'Love the side pockets',
        comment: 'Flattering drape in third trimester and super soft fabric.',
        date: '2026-12-08',
        verified: true,
        status: 'approved',
      },
    ],
  },
  {
    id: 'prod-02',
    slug: 'kaveri-feeding-kurta-set',
    sku: 'KNM-MAT-02',
    name: 'Kaveri Feeding Kurta & Palazzos',
    shortTagline: 'Breathable handloom cotton kurta with adjustable waist tie',
    description:
      'An everyday ethnic two-piece set featuring concealed bust-line nursing zips, soft elasticated maternity palazzo trousers, and delicate pintuck detailing.',
    categoryId: 'cat-maternity',
    subcategory: 'Feeding Kurtas',
    originalPrice: 2799,
    sellingPrice: 2199,
    fabric: '100% Cambric Cotton',
    fitType: 'Flared A-Line Maternity Fit',
    careInstructions: 'Hand wash or gentle cycle with mild detergent',
    colourDefs: [
      { key: 'terracotta', name: 'Terracotta', hex: '#C67B63' },
      { key: 'ivory', name: 'Ivory', hex: '#F3EDE2' },
    ],
    isBestSeller: true,
    isFeatured: true,
    popularityScore: 94,
    createdAt: '2026-12-08T10:00:00.000Z',
    reviews: [
      {
        id: 'rev-103',
        author: 'Sample Buyer S.',
        rating: 5,
        title: 'Effortless ethnic wear',
        comment: 'Wore this for a naming ceremony and felt comfortable for hours.',
        date: '2026-12-02',
        verified: true,
        status: 'approved',
      },
      {
        id: 'rev-103-p',
        author: 'Sample Buyer P.',
        rating: 4,
        title: 'Soft cotton palazzo fit',
        comment: 'Pending sample review: waistband adjusts easily and pockets are deep.',
        date: '2026-12-14',
        verified: false,
        status: 'pending',
      },
    ],
  },
  {
    id: 'prod-03',
    slug: 'serene-modal-maternity-coord',
    sku: 'KNM-MAT-03',
    name: 'Serene Modal Lounge Co-ord',
    shortTagline: 'Ultra-stretchy beechwood modal top & belly-band joggers',
    description:
      'Crafted from buttery-soft modal jersey with a fold-over belly panel that adapts comfortably from month three through postpartum recovery.',
    categoryId: 'cat-maternity',
    subcategory: 'Lounge & Co-ords',
    originalPrice: 2499,
    sellingPrice: 1899,
    fabric: '95% Beechwood Modal, 5% Elastane',
    fitType: 'Soft Stretch Lounge Fit',
    careInstructions: 'Cold wash inside out, do not tumble dry',
    colourDefs: [
      { key: 'cocoa', name: 'Cocoa', hex: '#8B6F5C' },
      { key: 'blush', name: 'Blush', hex: '#E8C5C8' },
      { key: 'sage', name: 'Sage', hex: '#9EB09B' },
    ],
    zeroStockSizes: ['XS'],
    isNewArrival: true,
    isTrending: true,
    popularityScore: 91,
    createdAt: '2026-12-11T10:00:00.000Z',
    reviews: [
      {
        id: 'rev-104',
        author: 'Sample Buyer K.',
        rating: 5,
        title: 'Lives up to the softness',
        comment: 'The waistband never digs in. Bought a second colour.',
        date: '2026-12-09',
        verified: true,
        status: 'approved',
      },
    ],
  },
  {
    id: 'prod-04',
    slug: 'meadow-tiered-maternity-maxi',
    sku: 'KNM-MAT-04',
    name: 'Meadow Tiered Maternity Maxi',
    shortTagline: 'Flowy three-tier silhouette with nursing button placket',
    description:
      'A breezy ankle-length maternity dress with coconut-shell buttons down the bodice for effortless nursing access and subtle smocked cuffs.',
    categoryId: 'cat-maternity',
    subcategory: 'Maternity Dresses',
    originalPrice: 2599,
    sellingPrice: 1949,
    fabric: '100% Double-Gauze Cotton Muslin',
    fitType: 'Flowy Relaxed Fit',
    careInstructions: 'Gentle cold wash, steam iron on low',
    colourDefs: [
      { key: 'sand', name: 'Warm Sand', hex: '#D9C8B4' },
      { key: 'blue', name: 'Powder Blue', hex: '#A9BFCF' },
    ],
    isFeatured: true,
    popularityScore: 86,
    createdAt: '2026-12-03T10:00:00.000Z',
    reviews: [
      {
        id: 'rev-105',
        author: 'Sample Buyer D.',
        rating: 4,
        title: 'Lovely airy gauze',
        comment: 'Great for warm afternoons and easy to nurse in.',
        date: '2026-11-29',
        verified: true,
        status: 'approved',
      },
    ],
  },
  {
    id: 'prod-05',
    slug: 'cloud-overbelly-maternity-denim',
    sku: 'KNM-MAT-05',
    name: 'Cloud Over-Belly Stretch Trouser',
    shortTagline: 'Soft cotton-knit bump band with tailored straight leg',
    description:
      'Everyday maternity trousers built with breathable stretch twill and a supportive soft-jersey belly band that grows with you.',
    categoryId: 'cat-maternity',
    subcategory: 'Maternity Bottoms',
    originalPrice: 1899,
    sellingPrice: 1499,
    fabric: '97% Cotton Twill, 3% Elastane',
    fitType: 'Straight Tapered Maternity Fit',
    careInstructions: 'Machine wash cold with like colours',
    colourDefs: [
      { key: 'cocoa', name: 'Cocoa', hex: '#8B6F5C' },
      { key: 'sand', name: 'Warm Sand', hex: '#D9C8B4' },
    ],
    popularityScore: 79,
    createdAt: '2026-11-28T10:00:00.000Z',
    reviews: [
      {
        id: 'rev-106',
        author: 'Sample Buyer T.',
        rating: 5,
        title: 'Workwear lifesaver',
        comment: 'Looks polished with kurtas and shirts without squeezing.',
        date: '2026-12-01',
        verified: true,
        status: 'approved',
      },
    ],
  },

  // ── 2. BABY & TODDLER (5 products) ───────────────────────────────────────────
  {
    id: 'prod-06',
    slug: 'cloud-muslin-wrap-romper',
    sku: 'KNM-BAB-06',
    name: 'Cloud Muslin Wrap Romper',
    shortTagline: 'Zero-head-pull kimono tie romper for delicate newborn skin',
    description:
      'Tailored from triple-washed organic muslin with flat outer seams, nickel-free snap closures for quick diaper changes, and gentle elasticated leg cuffs.',
    categoryId: 'cat-baby',
    subcategory: 'Onesies & Rompers',
    originalPrice: 999,
    sellingPrice: 799,
    fabric: '100% GOTS Organic Cotton Muslin',
    fitType: 'Relaxed Newborn & Infant Fit',
    careInstructions: 'Gentle wash at 30°C with baby-safe detergent',
    colourDefs: [
      { key: 'sage', name: 'Sage', hex: '#9EB09B' },
      { key: 'ivory', name: 'Ivory', hex: '#F3EDE2' },
      { key: 'blush', name: 'Blush', hex: '#E8C5C8' },
    ],
    isNewArrival: true,
    isBestSeller: true,
    isFeatured: true,
    isTrending: true,
    popularityScore: 99,
    createdAt: '2026-12-13T10:00:00.000Z',
    reviews: [
      {
        id: 'rev-107',
        author: 'Sample Parent A.',
        rating: 5,
        title: 'So easy for midnight changes',
        comment: 'Wrap front means no pulling over baby’s head. Gets softer every wash.',
        date: '2026-12-10',
        verified: true,
        status: 'approved',
      },
    ],
  },
  {
    id: 'prod-07',
    slug: 'botanical-jhabla-bloomer-set',
    sku: 'KNM-BAB-07',
    name: 'Botanical Jhabla & Bloomer Set',
    shortTagline: 'Traditional airy tie-up top paired with soft diaper-cover bloomers',
    description:
      'Feather-light mulmul jhabla featuring soft fabric ties and matching elastic-free comfort bloomers designed for warm climates.',
    categoryId: 'cat-baby',
    subcategory: 'Muslin Sets',
    originalPrice: 899,
    sellingPrice: 699,
    fabric: '100% Combed Mulmul Cotton',
    fitType: 'Breezy Loose Fit',
    careInstructions: 'Hand wash or delicate cycle',
    colourDefs: [
      { key: 'ivory', name: 'Ivory', hex: '#F3EDE2' },
      { key: 'blue', name: 'Powder Blue', hex: '#A9BFCF' },
    ],
    isBestSeller: true,
    popularityScore: 92,
    createdAt: '2026-12-06T10:00:00.000Z',
    reviews: [
      {
        id: 'rev-108',
        author: 'Sample Parent V.',
        rating: 5,
        title: 'Perfect summer gift',
        comment: 'Lightweight and breathable, zero rashes.',
        date: '2026-12-04',
        verified: true,
        status: 'approved',
      },
    ],
  },
  {
    id: 'prod-08',
    slug: 'oatmeal-cotton-cable-cardigan-set',
    sku: 'KNM-BAB-08',
    name: 'Oatmeal Knit Cardigan & Legging Set',
    shortTagline: 'All-cotton breathable fine knit without itchy wool fibres',
    description:
      'Heirloom-inspired fine cotton knit cardigan with wooden buttons and matching footed-optional rib leggings for cool mornings.',
    categoryId: 'cat-baby',
    subcategory: 'Soft Knits',
    originalPrice: 1699,
    sellingPrice: 1349,
    fabric: '100% Combed Cotton Knit',
    fitType: 'Cosy Regular Fit',
    careInstructions: 'Flat dry after gentle cold wash',
    colourDefs: [
      { key: 'sand', name: 'Warm Sand', hex: '#D9C8B4' },
      { key: 'cocoa', name: 'Cocoa', hex: '#8B6F5C' },
    ],
    zeroStockSizes: ['XL'],
    isFeatured: true,
    isTrending: true,
    popularityScore: 88,
    createdAt: '2026-12-04T10:00:00.000Z',
    reviews: [
      {
        id: 'rev-109',
        author: 'Sample Parent L.',
        rating: 5,
        title: 'Zero itchiness',
        comment: '100% cotton knit is hard to find. Looks timeless in photos.',
        date: '2026-11-30',
        verified: true,
        status: 'approved',
      },
    ],
  },
  {
    id: 'prod-09',
    slug: 'starlight-two-way-zip-sleepsuit',
    sku: 'KNM-BAB-09',
    name: 'Starlight Two-Way Zip Sleepsuit',
    shortTagline: 'Fold-over mitten cuffs & protective chin tab in organic interlock',
    description:
      'Full-length baby sleepsuit with ankle-to-neck concealed zipper and protective fabric gusset for calm bedtime routines.',
    categoryId: 'cat-baby',
    subcategory: 'Sleepwear',
    originalPrice: 1099,
    sellingPrice: 849,
    fabric: '100% Organic Cotton Interlock',
    fitType: 'Snug Safe-Sleep Fit',
    careInstructions: 'Machine wash warm, tumble dry low',
    colourDefs: [
      { key: 'blue', name: 'Powder Blue', hex: '#A9BFCF' },
      { key: 'rose', name: 'Dusty Rose', hex: '#D4A5A5' },
      { key: 'ivory', name: 'Ivory', hex: '#F3EDE2' },
    ],
    isNewArrival: true,
    popularityScore: 90,
    createdAt: '2026-12-10T10:00:00.000Z',
    reviews: [
      {
        id: 'rev-110',
        author: 'Sample Parent G.',
        rating: 5,
        title: 'Best bedtime sleepsuit',
        comment: 'Two-way zip makes diaper checks effortless.',
        date: '2026-12-07',
        verified: true,
        status: 'approved',
      },
    ],
  },
  {
    id: 'prod-10',
    slug: 'honeycomb-linen-dungaree-romper',
    sku: 'KNM-BAB-10',
    name: 'Honeycomb Linen-Cotton Dungaree',
    shortTagline: 'Adjustable cross-back straps with inner cotton lining',
    description:
      'Play-ready toddler dungaree romper in textured linen-cotton blend, currently awaiting restock so visitors can test Notify Me.',
    categoryId: 'cat-baby',
    subcategory: 'Onesies & Rompers',
    originalPrice: 1399,
    sellingPrice: 1099,
    fabric: '55% Linen, 45% Organic Cotton',
    fitType: 'Relaxed Toddler Fit',
    careInstructions: 'Gentle wash cold',
    colourDefs: [
      { key: 'terracotta', name: 'Terracotta', hex: '#C67B63' },
      { key: 'sand', name: 'Warm Sand', hex: '#D9C8B4' },
    ],
    allOutOfStock: true,
    popularityScore: 76,
    createdAt: '2026-11-20T10:00:00.000Z',
    reviews: [
      {
        id: 'rev-111',
        author: 'Sample Parent M.',
        rating: 5,
        title: 'Adorable structure',
        comment: 'Waiting for the next size up to restock!',
        date: '2026-11-25',
        verified: true,
        status: 'approved',
      },
    ],
  },

  // ── 3. GIRLS COLLECTION (5 products) ─────────────────────────────────────────
  {
    id: 'prod-11',
    slug: 'petal-smocked-cotton-dress',
    sku: 'KNM-GRL-11',
    name: 'Petal Smocked Cotton Dress',
    shortTagline: 'Hand-smocked bodice with flutter sleeves & soft cotton lining',
    description:
      'A twirl-friendly A-line dress crafted in soft-washed cotton poplin with breathable full voile lining for all-day comfort.',
    categoryId: 'cat-girls',
    subcategory: 'Cotton Dresses',
    originalPrice: 1499,
    sellingPrice: 1199,
    fabric: '100% Cotton Poplin with Voile Lining',
    fitType: 'A-Line Twirl Fit',
    careInstructions: 'Machine wash cold, warm iron',
    colourDefs: [
      { key: 'blush', name: 'Blush', hex: '#E8C5C8' },
      { key: 'ivory', name: 'Ivory', hex: '#F3EDE2' },
      { key: 'sage', name: 'Sage', hex: '#9EB09B' },
    ],
    isNewArrival: true,
    isBestSeller: true,
    isFeatured: true,
    popularityScore: 95,
    createdAt: '2026-12-12T08:00:00.000Z',
    reviews: [
      {
        id: 'rev-112',
        author: 'Sample Mom H.',
        rating: 5,
        title: 'Favourite weekend dress',
        comment: 'Lining is soft and doesn’t cling at all.',
        date: '2026-12-06',
        verified: true,
        status: 'approved',
      },
    ],
  },
  {
    id: 'prod-12',
    slug: 'marigold-chanderi-festive-lehenga',
    sku: 'KNM-GRL-12',
    name: 'Marigold Cotton-Silk Festive Set',
    shortTagline: 'Tasselled sleeveless choli & flared skirt with cotton lining',
    description:
      'Lightweight festive wear designed without scratchy zari—soft cotton-silk outer with 100% mulmul inner lining and elasticated waist.',
    categoryId: 'cat-girls',
    subcategory: 'Festive Ethnic',
    originalPrice: 2499,
    sellingPrice: 1999,
    fabric: 'Cotton-Silk Blend with 100% Mulmul Lining',
    fitType: 'Flared Festive Fit',
    careInstructions: 'Dry clean or gentle hand wash separately',
    colourDefs: [
      { key: 'rose', name: 'Dusty Rose', hex: '#D4A5A5' },
      { key: 'terracotta', name: 'Terracotta', hex: '#C67B63' },
    ],
    isTrending: true,
    isFeatured: true,
    popularityScore: 89,
    createdAt: '2026-12-01T10:00:00.000Z',
    reviews: [
      {
        id: 'rev-113',
        author: 'Sample Mom R.',
        rating: 5,
        title: 'No complaints of itchiness',
        comment: 'My daughter wore it comfortably for a full wedding evening.',
        date: '2026-11-28',
        verified: true,
        status: 'approved',
      },
    ],
  },
  {
    id: 'prod-13',
    slug: 'daisy-ruffle-collar-cotton-top',
    sku: 'KNM-GRL-13',
    name: 'Daisy Ruffle Collar Cotton Top',
    shortTagline: 'Peter-pan collar top in breathable double-cloth cotton',
    description:
      'Easy pullover everyday top with delicate picot-edged collar and relaxed cuffs that pair with skirts, shorts, or denim.',
    categoryId: 'cat-girls',
    subcategory: 'Tops & Tees',
    originalPrice: 999,
    sellingPrice: 749,
    fabric: '100% Double-Cloth Cotton',
    fitType: 'Relaxed Everyday Fit',
    careInstructions: 'Machine wash cold',
    colourDefs: [
      { key: 'ivory', name: 'Ivory', hex: '#F3EDE2' },
      { key: 'blue', name: 'Powder Blue', hex: '#A9BFCF' },
    ],
    popularityScore: 82,
    createdAt: '2026-11-29T10:00:00.000Z',
    reviews: [],
  },
  {
    id: 'prod-14',
    slug: 'linen-culotte-play-coord',
    sku: 'KNM-GRL-14',
    name: 'Linen Boxy Top & Culotte Co-ord',
    shortTagline: 'Breezy two-piece linen-cotton set with deep side pockets',
    description:
      'Minimalist warm-weather co-ord with coconut button back closure and wide-leg cropped culottes built for active days.',
    categoryId: 'cat-girls',
    subcategory: 'Co-ord Sets',
    originalPrice: 1599,
    sellingPrice: 1249,
    fabric: '60% Cotton, 40% European Linen',
    fitType: 'Easy Relaxed Fit',
    careInstructions: 'Cold gentle wash, air dry',
    colourDefs: [
      { key: 'sage', name: 'Sage', hex: '#9EB09B' },
      { key: 'sand', name: 'Warm Sand', hex: '#D9C8B4' },
    ],
    zeroStockSizes: ['XXL'],
    isNewArrival: true,
    popularityScore: 87,
    createdAt: '2026-12-09T10:00:00.000Z',
    reviews: [
      {
        id: 'rev-114',
        author: 'Sample Mom K.',
        rating: 5,
        title: 'Chic and comfy',
        comment: 'Great pockets and breathable linen blend.',
        date: '2026-12-07',
        verified: true,
        status: 'approved',
      },
    ],
  },
  {
    id: 'prod-15',
    slug: 'willow-tiered-pinafore-dress',
    sku: 'KNM-GRL-15',
    name: 'Willow Tiered Pinafore Dress',
    shortTagline: 'Layer-ready corduroy-light cotton pinafore for all seasons',
    description:
      'Versatile adjustable-strap pinafore that layers cleanly over tees in winter or wears solo in summer.',
    categoryId: 'cat-girls',
    subcategory: 'Cotton Dresses',
    originalPrice: 1399,
    sellingPrice: 1099,
    fabric: '100% Fine-Wale Baby Corduroy Cotton',
    fitType: 'Regular A-Line Fit',
    careInstructions: 'Machine wash cold inside out',
    colourDefs: [
      { key: 'cocoa', name: 'Cocoa', hex: '#8B6F5C' },
      { key: 'rose', name: 'Dusty Rose', hex: '#D4A5A5' },
    ],
    isBestSeller: true,
    popularityScore: 85,
    createdAt: '2026-12-02T10:00:00.000Z',
    reviews: [],
  },

  // ── 4. BOYS COLLECTION (5 products) ──────────────────────────────────────────
  {
    id: 'prod-16',
    slug: 'breeze-mandarin-linen-shirt',
    sku: 'KNM-BOY-16',
    name: 'Breeze Mandarin Linen Shirt',
    shortTagline: 'Pre-washed linen-cotton shirt with roll-up sleeve tabs',
    description:
      'Crisp yet soft mandarin-collar shirt woven from breathable linen-cotton, perfect for birthdays, school events, and family outings.',
    categoryId: 'cat-boys',
    subcategory: 'Linen Shirts',
    originalPrice: 1299,
    sellingPrice: 999,
    fabric: '55% Linen, 45% Cotton',
    fitType: 'Tailored Comfort Fit',
    careInstructions: 'Gentle machine wash, warm steam iron',
    colourDefs: [
      { key: 'sand', name: 'Warm Sand', hex: '#D9C8B4' },
      { key: 'blue', name: 'Powder Blue', hex: '#A9BFCF' },
      { key: 'ivory', name: 'Ivory', hex: '#F3EDE2' },
    ],
    isNewArrival: true,
    isBestSeller: true,
    isFeatured: true,
    popularityScore: 93,
    createdAt: '2026-12-11T09:00:00.000Z',
    reviews: [
      {
        id: 'rev-115',
        author: 'Sample Dad S.',
        rating: 5,
        title: 'Not stiff at all',
        comment: 'Soft linen blend right out of the box.',
        date: '2026-12-08',
        verified: true,
        status: 'approved',
      },
    ],
  },
  {
    id: 'prod-17',
    slug: 'explorer-slub-pocket-tee',
    sku: 'KNM-BOY-17',
    name: 'Explorer Slub Cotton Pocket Tee',
    shortTagline: 'Tag-free neckline with chest pocket in enzyme-washed jersey',
    description:
      'Everyday breathable crew-neck t-shirt with reinforced shoulder seams and zero-itch printed inner label.',
    categoryId: 'cat-boys',
    subcategory: 'Everyday Tees',
    originalPrice: 799,
    sellingPrice: 599,
    fabric: '100% Organic Slub Jersey (180 GSM)',
    fitType: 'Relaxed Play Fit',
    careInstructions: 'Machine wash cold',
    colourDefs: [
      { key: 'sage', name: 'Sage', hex: '#9EB09B' },
      { key: 'terracotta', name: 'Terracotta', hex: '#C67B63' },
      { key: 'cocoa', name: 'Cocoa', hex: '#8B6F5C' },
    ],
    isBestSeller: true,
    popularityScore: 90,
    createdAt: '2026-12-05T10:00:00.000Z',
    reviews: [],
  },
  {
    id: 'prod-18',
    slug: 'trail-drawstring-cotton-shorts',
    sku: 'KNM-BOY-18',
    name: 'Trail Drawstring Chino Shorts',
    shortTagline: 'Soft-elastic waist with functional tie & four pockets',
    description:
      'Play-proof mid-thigh shorts in breathable stretch twill with an adjustable internal drawstring.',
    categoryId: 'cat-boys',
    subcategory: 'Shorts & Joggers',
    originalPrice: 999,
    sellingPrice: 799,
    fabric: '98% Combed Cotton Twill, 2% Elastane',
    fitType: 'Regular Active Fit',
    careInstructions: 'Machine wash cold',
    colourDefs: [
      { key: 'cocoa', name: 'Cocoa', hex: '#8B6F5C' },
      { key: 'sand', name: 'Warm Sand', hex: '#D9C8B4' },
    ],
    popularityScore: 81,
    createdAt: '2026-11-30T10:00:00.000Z',
    reviews: [],
  },
  {
    id: 'prod-19',
    slug: 'utsav-handloom-kurta-pyjama',
    sku: 'KNM-BOY-19',
    name: 'Utsav Handloom Kurta & Pyjama',
    shortTagline: 'Soft cotton kurta with wooden buttons & relaxed pyjama',
    description:
      'Festive comfort without stiff collars or synthetic lining—woven in pure breathable cotton.',
    categoryId: 'cat-boys',
    subcategory: 'Festive Kurtas',
    originalPrice: 1699,
    sellingPrice: 1349,
    fabric: '100% Handspun Cotton',
    fitType: 'Classic Straight Ethnic Fit',
    careInstructions: 'Gentle wash separately',
    colourDefs: [
      { key: 'ivory', name: 'Ivory', hex: '#F3EDE2' },
      { key: 'blue', name: 'Powder Blue', hex: '#A9BFCF' },
    ],
    isTrending: true,
    popularityScore: 88,
    createdAt: '2026-12-07T10:00:00.000Z',
    reviews: [
      {
        id: 'rev-116',
        author: 'Sample Mom A.',
        rating: 5,
        title: 'Classic festive look',
        comment: 'Easy to wear and stays neat through family functions.',
        date: '2026-12-03',
        verified: true,
        status: 'approved',
      },
    ],
  },
  {
    id: 'prod-20',
    slug: 'cloud-french-terry-joggers',
    sku: 'KNM-BOY-20',
    name: 'Cloud French Terry Joggers',
    shortTagline: 'Lightweight loopback cotton joggers for travel & play',
    description:
      'Soft unbrushed French terry joggers suited for year-round Indian weather with ribbed ankle cuffs.',
    categoryId: 'cat-boys',
    subcategory: 'Shorts & Joggers',
    originalPrice: 1099,
    sellingPrice: 849,
    fabric: '100% Loopback Cotton French Terry',
    fitType: 'Tapered Jogger Fit',
    careInstructions: 'Machine wash cold',
    colourDefs: [
      { key: 'sage', name: 'Sage', hex: '#9EB09B' },
      { key: 'cocoa', name: 'Cocoa', hex: '#8B6F5C' },
    ],
    zeroStockSizes: ['XS', 'S'],
    popularityScore: 77,
    createdAt: '2026-11-26T10:00:00.000Z',
    reviews: [],
  },

  // ── 5. MOM & ME TWINNING (5 products) ────────────────────────────────────────
  {
    id: 'prod-21',
    slug: 'meadow-mom-and-me-tiered-set',
    sku: 'KNM-TWN-21',
    name: 'Meadow Mom & Me Tiered Set',
    shortTagline: 'Includes 1 nursing-friendly mom dress & 1 matching kids dress',
    description:
      'Our signature twinning combo crafted in soft double-gauze cotton. Mom’s dress includes concealed nursing zippers; child’s dress features a soft voile lining.',
    categoryId: 'cat-twinning',
    subcategory: 'Twin Dresses',
    originalPrice: 3299,
    sellingPrice: 2699,
    fabric: '100% Cotton Double Gauze',
    fitType: 'Relaxed Tiered Twinning Fit',
    careInstructions: 'Gentle cold wash, air dry',
    colourDefs: [
      { key: 'rose', name: 'Dusty Rose', hex: '#D4A5A5' },
      { key: 'sage', name: 'Sage', hex: '#9EB09B' },
      { key: 'ivory', name: 'Ivory', hex: '#F3EDE2' },
    ],
    isNewArrival: true,
    isBestSeller: true,
    isFeatured: true,
    isTrending: true,
    popularityScore: 97,
    createdAt: '2026-12-14T10:00:00.000Z',
    reviews: [
      {
        id: 'rev-117',
        author: 'Sample Mom M.',
        rating: 5,
        title: 'Picture-perfect twinning',
        comment: 'Matching colours without feeling overly dressy. Super comfy.',
        date: '2026-12-11',
        verified: true,
        status: 'approved',
      },
    ],
  },
  {
    id: 'prod-22',
    slug: 'gulab-mom-and-baby-ethnic-combo',
    sku: 'KNM-TWN-22',
    name: 'Gulab Mom & Kid Ethnic Combo',
    shortTagline: 'Matching feeding kurta & child ethnic set in handblock cotton',
    description:
      'Coordinated festive combo featuring a nursing-ready cotton kurta for mom and matching breathable kurta/dress for your little one.',
    categoryId: 'cat-twinning',
    subcategory: 'Ethnic Combos',
    originalPrice: 3699,
    sellingPrice: 2999,
    fabric: '100% Handblock Cambric Cotton',
    fitType: 'Relaxed Festive Fit',
    careInstructions: 'Wash separately in cold water',
    colourDefs: [
      { key: 'terracotta', name: 'Terracotta', hex: '#C67B63' },
      { key: 'ivory', name: 'Ivory', hex: '#F3EDE2' },
    ],
    isFeatured: true,
    popularityScore: 91,
    createdAt: '2026-12-09T09:00:00.000Z',
    reviews: [
      {
        id: 'rev-118',
        author: 'Sample Mom J.',
        rating: 5,
        title: 'Loved by the whole family',
        comment: 'Great quality handblock cotton and convenient feeding zips.',
        date: '2026-12-04',
        verified: true,
        status: 'approved',
      },
    ],
  },
  {
    id: 'prod-23',
    slug: 'sunday-linen-mom-and-son-duo',
    sku: 'KNM-TWN-23',
    name: 'Sunday Linen Mom & Son Duo',
    shortTagline: 'Mom’s relaxed nursing shirt-dress + Boy’s mandarin linen shirt',
    description:
      'Coordinated neutral linen-cotton set designed for family brunches, travel days, and milestone photoshoots.',
    categoryId: 'cat-twinning',
    subcategory: 'Weekend Lounge',
    originalPrice: 2999,
    sellingPrice: 2399,
    fabric: '55% Linen, 45% Organic Cotton',
    fitType: 'Breezy Shirt Fit',
    careInstructions: 'Cold gentle wash, steam press',
    colourDefs: [
      { key: 'sand', name: 'Warm Sand', hex: '#D9C8B4' },
      { key: 'blue', name: 'Powder Blue', hex: '#A9BFCF' },
    ],
    isNewArrival: true,
    isTrending: true,
    popularityScore: 89,
    createdAt: '2026-12-10T11:00:00.000Z',
    reviews: [],
  },
  {
    id: 'prod-24',
    slug: 'solstice-cotton-lounge-twin-pyjamas',
    sku: 'KNM-TWN-24',
    name: 'Solstice Cotton Lounge Twin Set',
    shortTagline: 'Coordinated button-down pyjama sets for Mom & Child',
    description:
      'Soft brushed cotton-modal sleep & lounge set with maternity-friendly drawstring waist for mom and comfy elastic waist for kids.',
    categoryId: 'cat-twinning',
    subcategory: 'Weekend Lounge',
    originalPrice: 2699,
    sellingPrice: 2099,
    fabric: '60% Cotton, 40% Modal',
    fitType: 'Relaxed Sleep & Lounge Fit',
    careInstructions: 'Machine wash cold',
    colourDefs: [
      { key: 'blush', name: 'Blush', hex: '#E8C5C8' },
      { key: 'sage', name: 'Sage', hex: '#9EB09B' },
    ],
    popularityScore: 84,
    createdAt: '2026-12-03T12:00:00.000Z',
    reviews: [],
  },
  {
    id: 'prod-25',
    slug: 'iris-embroidered-mom-and-daughter-midi',
    sku: 'KNM-TWN-25',
    name: 'Iris Embroidered Twinning Midi Duo',
    shortTagline: 'Delicate tonal yoke embroidery in soft organic poplin',
    description:
      'Elegant matched midi dresses with tonal floral embroidery at the yoke, side pockets, and nursing-friendly front button placket.',
    categoryId: 'cat-twinning',
    subcategory: 'Twin Dresses',
    originalPrice: 3499,
    sellingPrice: 2799,
    fabric: '100% Organic Cotton Poplin',
    fitType: 'Flared Midi Fit',
    careInstructions: 'Gentle wash inside out',
    colourDefs: [
      { key: 'ivory', name: 'Ivory', hex: '#F3EDE2' },
      { key: 'cocoa', name: 'Cocoa', hex: '#8B6F5C' },
    ],
    zeroStockSizes: ['XL', 'XXL'],
    isBestSeller: true,
    popularityScore: 92,
    createdAt: '2026-12-06T12:00:00.000Z',
    reviews: [
      {
        id: 'rev-119',
        author: 'Sample Mom E.',
        rating: 5,
        title: 'Subtle & elegant embroidery',
        comment: 'Not loud at all—looks refined and wears comfortably.',
        date: '2026-12-01',
        verified: true,
        status: 'approved',
      },
    ],
  },
];

export const DEFAULT_PRODUCTS: Product[] = SEEDS.map(makeProduct);
