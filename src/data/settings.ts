import type { StoreSettings, ThemeColors } from '@/types/store';

export const DEFAULT_THEME_COLORS: Required<ThemeColors> = {
  bg: '#FAF7F5',
  primary: '#D81B60',
  deep: '#2B2D42',
  accent: '#B3144F',
  card: '#FFFFFF',
  soft: '#F3E8EE',
  gold: '#F4B400',
};

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function normalizeThemeColors(
  raw?: Partial<Record<keyof ThemeColors, unknown>> | null
): Required<ThemeColors> {
  const pick = (key: keyof ThemeColors): string => {
    const val = raw?.[key];
    return typeof val === 'string' && HEX_COLOR_RE.test(val.trim())
      ? val.trim()
      : DEFAULT_THEME_COLORS[key];
  };
  return {
    bg: pick('bg'),
    primary: pick('primary'),
    deep: pick('deep'),
    accent: pick('accent'),
    card: pick('card'),
    soft: pick('soft'),
    gold: pick('gold'),
  };
}

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  brandName: 'Kids N Mom',
  tagline: 'Gentle Fabrics for Little Ones & Thoughtful Maternity Wear',
  logoText: 'Kids N Mom',
  description:
    'Placeholder brand description: Comfort-first organic cotton clothing for babies, kids, and expectant or nursing mothers.',
  contactPhone: '+91 00000 00000',
  whatsappNumber: '910000000000',
  contactEmail: 'care@kidsnmom-demo.example',
  address: '123 Placeholder Studio Lane, Sample City, State 400001, India',
  gstinPlaceholder: '27XXXXX0000X1Z5 (Demo Placeholder)',
  gstRatePercent: 5,
  hsnPlaceholder: '6204 / 6111 (Placeholder)',
  currencySymbol: '₹',
  shippingCharge: 99,
  freeShippingThreshold: 1499,
  lowStockMessageThreshold: 10,
  freeShippingLabel: 'All India Free Shipping',
  taxNote: 'Taxes included.',
  introEnabled: true,
  estimatedDeliveryText: '3–6 business days (Simulated)',
  serviceableLocations: 'All serviceable Indian PIN codes (Demo)',
  shippingRules:
    'Orders dispatch within 24–48 business hours. Free standard shipping applies automatically above the configured threshold.',
  returnWindowDays: 7,
  codEnabled: true,
  onlinePaymentsEnabled: true,
  paymentMethods: {
    upi: true,
    card: true,
    netBanking: true,
    cod: true,
  },
  storeAvailable: true,
  maintenanceMode: false,
  maintenanceMessage:
    'We are refreshing our collection and preparing new arrivals. Please check back shortly.',
  seoTitle: 'Kids N Mom — Thoughtful Clothing for Little Ones & Mothers',
  seoDescription:
    'Boutique maternity wear, organic baby & kids clothing, and Mom & Me twinning collections.',
  socialLinks: {
    instagram: 'https://instagram.com',
    facebook: 'https://facebook.com',
    pinterest: 'https://pinterest.com',
  },
  announcements: [
    {
      id: 'ann-1',
      text: 'Free Shipping on orders above ₹1,499 | COD Available',
      link: '/shop',
    },
    {
      id: 'ann-2',
      text: 'Demo Offer: Use code MOM10 for 10% OFF | TWIN15 for 15% OFF on ₹2,499+',
      link: '/shop?tag=sale',
    },
    {
      id: 'ann-3',
      text: 'New Mom & Me Organic Muslin Collection is Live',
      link: '/collections/mom-and-me',
    },
  ],
  colors: { ...DEFAULT_THEME_COLORS },
  updatedAt: '2026-12-01T00:00:00.000Z',
};
