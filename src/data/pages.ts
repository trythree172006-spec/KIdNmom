import type { FaqItem, PolicyPage } from '@/types/store';

export const DEFAULT_FAQS: FaqItem[] = [
  {
    id: 'faq-1',
    category: 'Sizing & Fit',
    question: 'How do I choose the right maternity size?',
    answer:
      'Placeholder answer: We recommend ordering your pre-pregnancy size. Our maternity silhouettes are graded with extra room around the bust, bump, and hip along with discreet feeding zippers.',
    displayOrder: 1,
  },
  {
    id: 'faq-2',
    category: 'Fabrics & Care',
    question: 'Are your baby and kids garments pre-washed and soft?',
    answer:
      'Placeholder answer: Yes, our muslin, organic cotton, and modal blends undergo a gentle enzyme wash without harsh optical brighteners so they feel soft right out of the package.',
    displayOrder: 2,
  },
  {
    id: 'faq-3',
    category: 'Shipping & Delivery',
    question: 'How long does delivery take and is Cash on Delivery available?',
    answer:
      'Placeholder answer: Orders typically ship within 24–48 business hours and arrive in 3–6 business days. Free shipping applies on orders of ₹1,499 or more, and COD is available across serviceable PIN codes.',
    displayOrder: 3,
  },
  {
    id: 'faq-4',
    category: 'Returns & Exchanges',
    question: 'Can I exchange a size or return an item?',
    answer:
      'Placeholder answer: Unused, unwashed garments with original tags intact are eligible for size exchange or return within 7 days of delivery. You can submit a request directly from My Account.',
    displayOrder: 4,
  },
  {
    id: 'faq-5',
    category: 'Orders & Payments',
    question: 'Is this storefront connected to live payments right now?',
    answer:
      'No — this is the Phase 1 interactive storefront demo. Orders, coupons, payments, and courier tracking are simulated using local sample data.',
    displayOrder: 5,
  },
];

export const DEFAULT_POLICY_PAGES: Record<string, PolicyPage> = {
  about: {
    slug: 'about',
    title: 'About Us',
    lastUpdated: 'December 2026 (Placeholder)',
    sections: [
      {
        heading: 'Our Story (Placeholder)',
        body: 'Kids N Mom was envisioned to bring calm, breathable, thoughtfully tailored clothing to both expectant or nursing mothers and growing children. Replace this copy with the client’s authentic founder story and studio journey.',
      },
      {
        heading: 'Thoughtful Fabrics & Nursing Ease',
        body: 'From concealed two-way nursing zippers on maternity kurtas and dresses to tag-free organic muslin rompers for newborns, every garment balances comfort, durability, and timeless style.',
      },
      {
        heading: 'Quality & Care Standards',
        body: 'All garments in our catalogue highlight exact fabric composition, fit notes, and clear size charts so families can shop confidently online.',
      },
    ],
  },
  privacy: {
    slug: 'privacy',
    title: 'Privacy Policy',
    lastUpdated: 'December 2026 (Placeholder)',
    sections: [
      {
        heading: 'Information We Collect',
        body: 'Placeholder policy: When you place an order or create an account, we collect your name, mobile number, email address, and delivery address solely to process orders, arrange courier delivery, and send status updates.',
      },
      {
        heading: 'Payment Security',
        body: 'We never store card numbers or UPI PINs on our servers. Live payments in Phase 5 will be processed securely through PCI-DSS compliant payment gateways.',
      },
      {
        heading: 'Data Protection (DPDP Act Alignment)',
        body: 'Customer personal data is accessible only to authorised order-processing staff and is never sold or rented to third parties. Contact our support email to request data updates or deletion.',
      },
    ],
  },
  terms: {
    slug: 'terms',
    title: 'Terms & Conditions',
    lastUpdated: 'December 2026 (Placeholder)',
    sections: [
      {
        heading: 'General Store Terms',
        body: 'Placeholder terms: By accessing or placing an order on this website, you agree to the pricing, shipping, return, and usage terms published here. Product colours may vary slightly due to screen calibration.',
      },
      {
        heading: 'Pricing & Taxes',
        body: 'All prices are listed in Indian Rupees (INR). Applicable GST details and invoices are issued alongside confirmed orders.',
      },
      {
        heading: 'Demo Notice',
        body: 'During Phase 1 demonstration, all prices, stock counts, orders, and payment confirmations are simulated and carry no financial obligation.',
      },
    ],
  },
  shipping: {
    slug: 'shipping',
    title: 'Shipping Policy',
    lastUpdated: 'December 2026 (Placeholder)',
    sections: [
      {
        heading: 'Shipping Charges & Free Shipping',
        body: 'Orders of ₹1,499 or above qualify for Free Standard Shipping. Orders below ₹1,499 carry a flat ₹99 shipping fee.',
      },
      {
        heading: 'Dispatch & Delivery Timelines',
        body: 'Confirmed orders are packed and handed to our courier partner within 1–2 business days. Estimated delivery is 3–6 business days depending on your PIN code.',
      },
      {
        heading: 'Order Tracking',
        body: 'Once dispatched, an AWB tracking number is shared via email and is visible on the Order Tracking and My Account pages.',
      },
    ],
  },
  'return-refund': {
    slug: 'return-refund',
    title: 'Return & Refund Policy',
    lastUpdated: 'December 2026 (Placeholder)',
    sections: [
      {
        heading: 'Return Eligibility',
        body: 'Placeholder policy: Items may be returned within 7 days of delivery provided they are unworn, unwashed, and include original tags and packaging.',
      },
      {
        heading: 'Reverse Pickup & Inspection',
        body: 'Reverse pickup is scheduled via our courier partner subject to PIN code serviceability. Refunds are initiated after the returned item passes quality check.',
      },
      {
        heading: 'Refund Timeline',
        body: 'For prepaid orders, refunds are processed back to the original payment method within 5–7 business days. COD refunds are processed via UPI/bank transfer after verification.',
      },
    ],
  },
  exchange: {
    slug: 'exchange',
    title: 'Exchange Policy',
    lastUpdated: 'December 2026 (Placeholder)',
    sections: [
      {
        heading: 'Size & Product Exchanges',
        body: 'Need a different size? Request a size exchange within 7 days of delivery from My Account or by contacting customer support with your order number.',
      },
      {
        heading: 'Availability & Dispatch',
        body: 'Replacement sizes are dispatched once the original garment is picked up or verified by the courier, subject to variant stock availability.',
      },
    ],
  },
  cancellation: {
    slug: 'cancellation',
    title: 'Cancellation Policy',
    lastUpdated: 'December 2026 (Placeholder)',
    sections: [
      {
        heading: 'Before Dispatch',
        body: 'Orders can be cancelled before they are marked Shipped. When an order is cancelled, reserved inventory is immediately restored and any prepaid amount is refunded.',
      },
      {
        heading: 'After Dispatch',
        body: 'Once an order is handed over to the courier, it cannot be cancelled directly; you may decline delivery or raise a return request after delivery.',
      },
    ],
  },
};
