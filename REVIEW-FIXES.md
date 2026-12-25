# Review fixes

Changes from the security / performance / UI review. Typecheck, lint, the
unit tests (175) and `next build` all pass.

## Before you deploy

1. **Deploy the new database rules**: `firebase deploy --only database`.
   The app works with the old rules too, but roles, the "not on the staff list"
   screen and the date index need the new ones.
2. **Roles are opt-in.** Existing `staff/<uid>: true` entries stay full owners.
   To restrict someone, set their entry to `"cashier"` (see README → Roles).
3. **Run the emulator tests** (`npm run test:emulator`). They were updated for
   the new rules but could not be run in the environment these changes were
   made in.
4. Smoke-test a real sale, an offline sale, a refund and sign-out on a test
   project, and check the browser console for Content-Security-Policy errors.
   If a custom Firebase setup is blocked, build with `CSP_REPORT_ONLY=true`.

## Offline sales (data-loss bugs)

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

## Stock and refunds

- Stock may go below zero: a sale is never refused because recorded stock is
  short (the checkout still warns). Matches what the code comments intended.
- Package lines record their pack size, so stock and later refunds use the
  size actually sold, not today's.
- Refunds: if putting stock back fails after the refund is saved, the refund is
  marked "not restocked" and the sale page offers **Restock Now** (guarded so
  two devices can't both apply it). Refund caps now count every sale line for a
  product, not just the first.

## Security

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

## Performance

- Sales history is no longer saved to localStorage (it would fill the ~5 MB
  quota the offline queue shares). Only products, employees and the role are.
- The dashboard loads only the last 30 days of sales via an indexed query
  (top-products chart now says "30 days").
- Products stay live via a Realtime Database listener, so a register open all
  day sees products and prices added or changed elsewhere.

## UI / accessibility

- Pinch-zoom re-enabled (removed `maximum-scale=1`).
- POS search is a proper combobox: ↑/↓ to move, Enter to add the highlighted
  product, Esc to close, `aria-activedescendant` / `aria-selected`.
- The search box only auto-focuses on devices with a mouse/keyboard, so phones
  don't pop the keyboard over the cart after every sale.
- Barcode field uses a text keyboard (barcodes can contain letters/hyphens).
- Dialogs scroll inside themselves on small screens instead of pushing their
  buttons off-screen; close button uses `focus-visible`.
- `transition-all` removed from tabs.

## Housekeeping

- README updated (Next 16 / React 19, roles, offline behavior, security).
- `firebase.json` no longer points at a `functions/` folder that doesn't exist.
- New tests: offline-queue sync/refusal/idempotency, sign-out cleanup,
  createSale duplicate protection, POS search keyboard, PIN hashing, roles,
  pack-size stock math.
