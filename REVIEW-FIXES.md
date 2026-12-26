# Review fixes

Security, stock and speed in two rounds (18 and 25 December), then a new design
on top. Where the rounds differ, the later one is right.

## Before you deploy

1. **Deploy the database rules, then the app right after**
   (`firebase deploy --only database`). In between, old versions can sell but
   not refund or edit products.
2. **Reload the app on every register.**
3. **Move old data**: sign in as an owner, open Settings and press "Move them
   now" under *Protect cost prices and PINs*.
4. **Set roles.** Every existing `staff/<uid>: true` entry is an owner. The
   cashier limits only apply to entries set to `"cashier"`.
5. Run `npm run test:emulator` once against the official Firebase emulator, and
   try a sale, an offline sale, a refund and a PIN on a test project.

## New features — 25 December

- **Cash, card or pay later.** A sale without a method is cash, which is also
  what every older sale counts as. A plain cash sale is saved exactly as before.
- **Discounts** in percent or money. Percentages in denars and lek end on a whole
  amount. Refunds give back each item's share of what was paid.
- **Customers** (`customers/`, `tabEntries/`). A balance is always the sum of its
  entries. The database refuses a balance change without a matching new entry,
  and entries can't be edited or removed. Cashiers sell and take payments; only
  owners correct a balance or delete a customer, and only once nothing is owed.
  Pay later also works offline once the customers are loaded; adding a customer
  or taking a payment needs a connection.
- **Cash count** (`cashCounts/`) in the end of day report. Saved counts can't be
  changed, only removed by an owner.
- **Order list** (`/products/order`) from the last 30 days of sales, in whole
  packages where a product has them. Nothing new is stored.
- **Profit** (`/reports/profit`), owners only, using the cost history. Products
  without a purchase price are listed instead of being counted as pure profit.
- **Search across alphabets** for products and customers.
- The sales CSV has three new columns at the end: `saleDiscount`, `paidWith` and
  `customer`.

Works in either order: the old app sells and refunds with the new rules, and the
new app sells and refunds in cash with the old rules. Card, pay later, discounts,
customers and the cash count need the new rules, so deploy those first.

Bug fixed on the way: a refund with one valid and one too large quantity gave back
money for both, but only recorded and restocked the valid one.

## New design — 25 December

- **Register.** Products to tap on the left, the sale on the right, the total
  and "Take payment" always on screen. On a phone the sale comes first and the
  total sits above the menu. New lines light up and scroll into view.
- **Tiles** show what this register sells most (counted on the device, nothing
  downloaded), then goods sold by weight, then the rest by name.
- **The total looks like a yellow shelf label.** Nothing else on those pages is
  yellow.
- **Dashboard** compares today with the same weekday last week at the same time.
- **Phones:** lists instead of squeezed tables, amounts never break in the
  middle, Reports, Employees and Settings are under "More". Editing or deleting
  a product, and deleting a sale, is on its own page.
- **Tablets** get a narrow menu, and the installed app may now rotate.
- **Text contrast** is at least 4.5:1 in light and dark. Grey text was 3.1:1 and
  the amber warnings 1.8:1.
- **Colors and sizes** live in `src/app/globals.css` and `tailwind.config.ts`.
- Recharts is gone; the two charts are plain HTML.

Bugs fixed on the way:

- Clearing a quantity in the sale to type a new one removed the line. So did
  typing the 0 of 0.5.
- In "Add inventory", typing 24 could add 124, because the box starts with a 1.
- The payment window printed three stray backticks next to the stock warning.

## Second round — 25 December

### Security (enforced by the database rules)

- Sales can be created but never changed. Before, a cashier couldn't delete a
  sale but could overwrite it, backdate it or change who made it.
- Refunds are capped at what the customer paid, using a running total the rules
  check on every refund.
- `staff/<uid>: false` now means no access. It used to give full cashier access.
- Cashiers can't change prices, barcodes or packages of existing products, or
  free a barcode.
- Cost prices moved to `productCosts/` (owners only) and are no longer stored
  on sales or on the device. Each change is kept in a history.
- PIN hashes moved to `employeePins/`, which nobody can read. The rules check a
  PIN and allow one try per second, so no Cloud Function is needed.
- Unknown fields, oversized text and barcodes that aren't plain codes are
  refused.
- `papaparse`, `es-toolkit` and `parse5` updated; `npm audit`: 0.

### Stock

- Editing a product sends only what changed, and stock as a difference. Saving
  the form no longer undoes sales made while it was open.
- A refund and its restock are one atomic write. "Restock Now" remains only for
  refunds saved by the previous version, and can't run twice.
- Products with negative stock can be edited.
- An emptied price or quantity, and a blank CSV cell, is an error, not 0. One bad
  barcode no longer makes a whole CSV import fail.
- A sale is still saved if one of its products was deleted meanwhile.

### Performance

- One live product listener for the whole app. Changing page downloads nothing
  (was the full catalog), and first load downloads it once (was twice).
- Sales page: Today / 7 days / 30 days / All time, default 7 days. A complete
  sale ID is found in all sales. End-of-day reports load one day.
- Search normalizes each product name once.
- The on-device product list moved from localStorage to IndexedDB, so a large
  catalog can't crowd out offline sales.
- Bursts of product changes are grouped.

### Offline

- **The service worker was never registered**, so reloading without a connection
  showed the browser's error page. It is now, with build files served from the
  device and a 4-second limit on pages.
- The security policy allows the hidden frame Firebase uses for long-polling.

---

## First round — 18 December

### Offline sales (data-loss bugs)

- Queued sales now sync on app load, when the database connection returns, and
  every 30 s while any are waiting — not only on the browser's `online` event.
  The banner has a **Sync Now** button.
- A queued sale the server refuses is set aside instead of blocking every sale
  after it, and shown in a red banner with **Retry** / **Discard**.
- Signing out no longer deletes unsynced sales, held sales or device settings
  (currency, low-stock threshold, scanner engine); it warns if sales are
  waiting, and clears the in-memory query cache and open cart.
- "Online" now means the database connection is really up (`.info/connected`),
  so Wi-Fi without internet counts as offline.
- Checkout no longer hangs: if the server hasn't confirmed within 8 s the sale
  is also kept on the device and the cashier moves on.
- Every sale gets its database key before the first attempt; retries reuse it,
  check whether it already landed, and never run alongside a still-pending
  write for the same key — so a slow write can't be recorded twice.
- The open cart survives a page reload.

### Stock and refunds

- Stock may go below zero: a sale is never refused because recorded stock is
  short (the checkout still warns). Matches what the code comments intended.
- Package lines record their pack size, so stock and later refunds use the
  size actually sold, not today's.
- Refunds: if putting stock back fails after the refund is saved, the refund is
  marked "not restocked" and the sale page offers **Restock Now** (guarded so
  two devices can't both apply it). Refund caps now count every sale line for a
  product, not just the first.

### Security

- Database rules: owner / cashier roles; cashiers can't delete sales or
  products or manage employees; no single write can wipe a whole collection;
  users can read only their own `staff/` entry; `.indexOn` on sale dates.
- Signed-in accounts that aren't staff see a clear screen with their UID
  instead of a broken app. Owner-only buttons are hidden from cashiers.
- Employee PINs are stored as salted SHA-256 hashes (old plain-text PINs keep
  working and are replaced on the next save). Still only a deterrent.
- Security headers: CSP (built from your Firebase env vars), `X-Frame-Options`,
  `frame-ancestors 'none'`, `Permissions-Policy` (camera only for this site),
  HSTS, `nosniff`, `Referrer-Policy`; `X-Powered-By` removed.
- Service worker caches only this app's own successful responses; never
  Firebase or third-party traffic, never error pages.
- Refused product writes are no longer all reported as "duplicate barcode";
  permission errors say so.
- Dependencies: Next.js 16.5.3, React 19.3, Firebase 13.5, Zod 4,
  @hookform/resolvers 7, Vitest 4.1.12, plus `overrides` for patched
  transitive packages. `npm audit`: 0 vulnerabilities.

### Performance

- Sales history is no longer saved to localStorage (it would fill the ~5 MB
  quota the offline queue shares). Only products, employees and the role are.
- The dashboard loads only the last 30 days of sales via an indexed query
  (top-products chart now says "30 days").
- Products stay live via a Realtime Database listener, so a register open all
  day sees products and prices added or changed elsewhere.

### UI / accessibility

- Pinch-zoom re-enabled (removed `maximum-scale=1`).
- POS search is a proper combobox: ↑/↓ to move, Enter to add the highlighted
  product, Esc to close, `aria-activedescendant` / `aria-selected`.
- The search box only auto-focuses on devices with a mouse/keyboard, so phones
  don't pop the keyboard over the cart after every sale.
- Barcode field uses a text keyboard (barcodes can contain letters/hyphens).
- Dialogs scroll inside themselves on small screens instead of pushing their
  buttons off-screen; close button uses `focus-visible`.
- `transition-all` removed from tabs.

### Housekeeping

- README updated (Next 16 / React 19, roles, offline behavior, security).
- `firebase.json` no longer points at a `functions/` folder that doesn't exist.
- New tests: offline-queue sync/refusal/idempotency, sign-out cleanup,
  createSale duplicate protection, POS search keyboard, PIN hashing, roles,
  pack-size stock math.
