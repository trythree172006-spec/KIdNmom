# Kids N Mom — Store Owner Admin Guide (Demo)

Welcome to the **Kids N Mom** Store Admin Dashboard (`/admin`). Everything you update here updates the customer storefront immediately inside your browser demo (no rebuild required).

> **Demo Notice:** In Phases 1 & 2, data is stored locally in your browser (`localStorage`), and payments, Shiprocket dispatches, and email replies run in **Demo Mode**. Real Supabase authentication, PostgreSQL storage, Razorpay/Cashfree, and Shiprocket connect in Phases 4 & 5.

---

## 1. Signing In & Staff Roles (`/admin/login`)

1. Visit `/admin` or `/admin/login`.
2. Sign in with one of the seeded demo accounts:
   - **Store Owner (Full Access):** `owner@kidsnmom-demo.example` / `owner123`
   - **Staff Account (Limited Access):** `staff@kidsnmom-demo.example` / `staff123`
3. **Permissions:**
   - **Owner** can access and edit all 14 modules, including **Settings**.
   - **Staff** only sees modules granted `View` or `Edit` permission. `View`-only screens hide save/delete actions, and **Settings** is always Owner-only.

---

## 2. Dashboard Overview (`/admin/dashboard`)

- Review total revenue, total orders, total products, registered customers, pending/delivered/cancelled order counts, low-stock alerts (5 or fewer units), recent orders, best-selling products, and sales charts (last 7 days & last 6 months).

---

## 3. Managing Products, Photos & Stock (`/admin/products`)

1. Click **Add Product** (or **Edit** / **Duplicate** on an existing item).
2. Fill in **Name**, **SKU**, **Category** / **Subcategory**, **Fabric**, **Fit Type**, **Specifications**, and flags (**New Arrival**, **Best Seller**, **Featured**, **Trending**).
3. Set **Original Price**, **Selling Price**, or **Discount %** (updating either field auto-calculates the other; selling price cannot exceed original price).
4. Add **Colours** and upload multiple product photos per colour (images are compressed automatically for browser storage).
5. Add **Sizes** (`XS` to `XXL` or custom labels like `S-36`) and enter exact stock quantities in the **Size × Colour stock grid**. Setting all variants to `0` automatically marks the product **Out of Stock** on the storefront.
6. Upload a **Size Chart** image if needed and click **Save**.
7. To remove a product, click **Delete** and confirm inside the on-page dialog.

---

## 4. Managing Categories (`/admin/categories`)

1. Open **Categories** to create, edit, disable, reorder (`Display Order`), or delete categories and subcategories.
2. Upload category card images and collection banners—changes update the storefront navigation bar, homepage tiles, and `/collections/:slug` banners immediately.

---

## 5. Inventory & CSV Export (`/admin/inventory`)

1. View stock across every **Product × Size × Colour** variant.
2. Filter by **Low Stock** (5 or fewer) or **Out of Stock**.
3. Update stock counts inline—changes save to the storefront immediately and record an entry in the Activity Log.
4. Click **Export CSV** to download an inventory sheet.

---

## 6. Offers, Coupons & Automatic Discounts (`/admin/offers`)

1. **Coupons:** Create percentage (`1%–100%`) or fixed-amount coupons with a unique code, start date, expiry date, minimum order value, maximum discount cap, usage limit, first-order-only rule, and active toggle. Coupons with a future start date will stay inactive on `/checkout` until that date.
2. **Tiered Offers & Buy 1 Get 1 (BOGO):** Configure tiered cart offers (e.g. *Buy 2 get 10% off*, *Buy 3 get 15% off*) or product/category **Buy 1 Get 1** rules. Active offers apply automatically in the storefront cart and checkout and can be shown on product pages or the announcement bar.

---

## 7. Orders, Printing & Courier Dispatch (`/admin/orders` & `/admin/shipping`)

1. **Order Processing:**
   - Filter orders by status, date range, payment method, or search by order number/customer name/mobile.
   - Open an order to inspect full customer contact details, complete multi-field delivery address, line items, demo payment info, and status history.
   - Follow the allowed workflow: **Accept** / **Reject** (reason required) → **Confirmed** → **Processing** → **Packed** → **Shipped** → **Out for Delivery** → **Delivered**, or **Cancel** (mandatory reason; automatically restores product variant stock).
2. **A4 Printing & CSV:** Use the order detail actions to print a **Packing Slip**, **Demo GST Invoice** (uses your GSTIN, GST %, and HSN settings), or **Shipping Label**, or export order details to CSV.
3. **Demo Shiprocket Dispatch:** Inside an order, select a demo courier, **Generate AWB**, **Schedule Pickup**, and **Mark Shipped**—the customer sees the tracking updates live on `/track-order` and `/account`.
4. **Shipping Rules (`/admin/shipping`):** Adjust the flat shipping charge, free-shipping threshold, delivery regions, and review all shipments. Storefront cart and checkout totals recalculate immediately.

---

## 8. Returns, Exchanges & Payments (`/admin/orders` & `/admin/payments`)

1. **Returns & Exchanges (Returns tab in Orders):** Review customer return/exchange/cancellation requests submitted from `/account`. Approve or reject with a note, **Arrange Reverse Pickup** (demo), mark **Received**, and complete **Refunded / Exchanged**.
2. **Payments (`/admin/payments`):** Filter successful, pending, failed, and Cash on Delivery orders, trigger demo refunds with a reason, and export payment CSVs.

---

## 9. Website Content, Reviews & Enquiries

- **Website Content (`/admin/content`):** Manage hero banners (upload images, reorder, enable/disable), paired collection tiles, rotating announcement bar messages, homepage section titles & featured/new-arrival/best-seller picks, About Us/brand story/footer details, policy pages, and FAQs.
- **Reviews (`/admin/reviews`):** Approve, reject, or delete customer reviews. Only **Approved** reviews appear on product pages and count toward product ratings.
- **Customers (`/admin/customers`):** Search registered customers, inspect saved addresses and order history, and activate/deactivate customer accounts.
- **Enquiries (`/admin/enquiries`):** Manage Contact Us messages and "Notify me when back in stock" requests (`New` / `Replied` / `Closed`), record internal notes, and reply via email.

---

## 10. Reports & Analytics (`/admin/reports`)

1. Select a date preset (**Today**, **7 Days**, **30 Days**, **This Month**, **All Time**, or **Custom**).
2. Switch across the 9 reports (**Sales**, **Products**, **Categories**, **Best vs Slow Movers**, **Customers**, **Inventory**, **Orders**, **Payments**, **Coupons**). Cancelled, returned, and refunded orders are excluded from net revenue and shown separately.
3. Click **Export CSV** on any report to download the filtered dataset.

---

## 11. Settings, Branding, Staff & Backups (`/admin/settings`, Owner Only)

- **Brand & Theme:** Update Brand Name, Tagline, compressed Logo & Favicon uploads, and the 5 live theme colours (`--color-bg`, `--color-primary`, `--color-deep`, `--color-accent`, `--color-card`) with live preview and **Reset to Default**.
- **Business & Tax:** Set phone, WhatsApp, email, studio address, currency, GSTIN, GST tax rate (%), HSN code placeholder, and social URLs.
- **Maintenance, SEO & Payments:** Toggle **Store Availability** or **Maintenance Mode** (displays a clean maintenance page to shoppers while `/admin` keeps working), configure default SEO title/meta description, and toggle checkout payment methods (**UPI**, **Card**, **Net Banking**, **COD**).
- **Staff & Permissions:** Add staff accounts, activate/deactivate staff access, and configure `None` / `View` / `Edit` permissions across modules.
- **Activity Log & Demo Tools:** Filter admin audit logs by user, module, or date, export logs to CSV, **Export Demo Backup (JSON)**, **Import Demo Backup (JSON)**, or **Reset Demo Data** to restore the original sample catalogue.
