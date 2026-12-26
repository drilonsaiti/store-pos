<div align="center">

# 🛒 Store Console

**A modern, offline-capable point-of-sale and inventory system for small retail.**

Built with Next.js, TypeScript, and Firebase — a complete rewrite of a legacy CRA/Redux/Quagga POS into a fast, mobile-first, installable web app.

[![CI](https://github.com/drilonsaiti/store-pos/actions/workflows/ci.yml/badge.svg)](https://github.com/drilonsaiti/store-pos/actions/workflows/ci.yml) 
[![CodeQL](https://github.com/drilonsaiti/store-pos/actions/workflows/codeql.yml/badge.svg)](https://github.com/drilonsaiti/store-pos/actions/workflows/codeql.yml)
[![Next.js](https://img.shields.io/badge/Next.js-16.3.0-black?logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue?logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-CSS-38bdf8?logo=tailwindcss)](https://tailwindcss.com/)
[![Firebase](https://img.shields.io/badge/Firebase-Realtime%20Database-ffca28?logo=firebase)](https://firebase.google.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

[Features](#-features) • [Getting started](#-getting-started) • [Architecture](#-architecture) • [Contributing](#-contributing) • [Roadmap](#-roadmap)

</div>

---

## Why Store Console

Most small-store POS tools are either expensive SaaS subscriptions or clunky legacy software. Store Console is neither: it's a self-hostable, open-source point-of-sale you run on your own Firebase project, with the barcode-scanning speed, offline resilience, and receipt printing a real cashier needs — and none of the enterprise-retail bloat you don't.

> **Note on data layer:** this app uses Firebase **Realtime Database**, not Firestore. If you're evaluating it for your stack, that distinction matters — see [Firebase setup](#firebase-setup) below.

---

## ✨ Features

### Point of sale
- 📷 **Camera barcode scanning** — native `BarcodeDetector` API with a lazy-loaded [ZXing](https://github.com/zxing-js/library) fallback for Safari/iOS, plus a selectable [zbar-wasm](https://github.com/undecaf/zbar-wasm) engine for barcodes other engines struggle with. Frame cropping, digital zoom, and continuous autofocus specifically target small, worn, or curved-surface barcodes.
- ⌨️ **Hardware USB/Bluetooth scanner support**, detected automatically via keystroke timing — no drivers, no configuration.
- 🔄 **Scan-and-keep-scanning UX** — the camera stays open across an entire basket instead of closing after every item.
- ⚖️ **Sell by piece, weight (kg/g), or package** — the same product can be priced per unit and per bulk package independently.
- ⏸️ **Held / parked sales** — suspend a cart to serve another customer, resume it later.
- 💵 **Cash received / change due**, calculated and printed on the receipt.
- ❓ **Unknown barcode?** Add the product on the spot without leaving the sale.
- 📴 **Offline-safe checkout** — a sale placed with no connection queues locally and syncs automatically, with no duplicate writes, the moment connectivity returns.
- 🧾 **Receipt printing**, formatted for thermal-printer-width paper.
- 🔍 **Fuzzy, accent- and script-insensitive search** — `pjeshke` finds `Pjeshkë`, and look-alike Cyrillic characters normalize to Latin.

### Inventory
- Full product CRUD, with barcodes always stored as text — leading zeroes are never silently dropped.
- **Restock by scan** — scan a product, enter how much arrived, it's added on top of current stock (never overwritten), with an undo log.
- CSV import/export, including weight and package pricing columns.
- Configurable low-stock threshold, reflected consistently everywhere stock status is shown.
- Infinite-scroll product/sales lists with debounced search.

### Sales & reporting
- Full sales history with search, date filtering, and CSV export.
- **Refunds** — full or partial, per line item, with automatic stock restocking via atomic transactions.
- **End-of-day report**, broken down by employee, with a printable summary.

### Team
- Manage employees, and select who's currently on the register from the top bar.
- Optional 4-digit PIN per employee — a lightweight deterrent against attributing a sale to the wrong person (not intended as real account security; see [Security](#-security)).

### Platform
- 🔐 Authentication via Firebase Auth, gating every screen.
- 💱 **Multi-currency** — pick a currency once in Settings, every displayed amount follows it.
- 📊 Dashboard with today's revenue against the same weekday last week, a 14-day revenue chart, best sellers and products running low.
- 💳 **Cash, card or pay later**, and **discounts** on a sale. Refunds give back only what was really paid.
- 📒 **Customers with a balance**: who owes what, payments, and the full history.
- 🧮 **Cash count** at closing: what should be in the drawer against what is.
- 📦 **Order list** worked out from how fast each product sells, ready to send to a supplier.
- 📈 **Profit report** for owners, with the cost price from the day each item was sold.
- 🔎 Search works **across alphabets**: "mleko" finds "млеко", "чоколино" finds "Čokolino".
- 🖐️ **Tap-to-add products** on the register: what it sells most, then goods sold by weight, which have no barcode.
- 📱 Made for **phone, tablet and desktop**, in light and dark.
- 📲 Installable PWA with offline shell caching.
- 🌗 Dark mode, full keyboard shortcuts, and accessibility basics (skip link, live regions, reduced-motion support).

---

## 🧱 Tech stack

| Layer | Choice |
|---|---|
| Framework | [Next.js 16](https://nextjs.org/) (App Router) + React 19 + TypeScript (strict) |
| Styling | [Tailwind CSS](https://tailwindcss.com/) + local shadcn/ui-style primitives |
| Server state | [TanStack Query](https://tanstack.com/query); products/employees kept in IndexedDB for offline use, products live via one app-wide Realtime Database listener |
| Client state | [Zustand](https://github.com/pmndrs/zustand) (cart), React Context (auth) |
| Forms & validation | [React Hook Form](https://react-hook-form.com/) + [Zod](https://zod.dev/) |
| Data & auth | [Firebase Realtime Database](https://firebase.google.com/docs/database) + Firebase Authentication |
| Barcode scanning | Native `BarcodeDetector`, [ZXing](https://github.com/zxing-js/library), [zbar-wasm](https://github.com/undecaf/zbar-wasm) |
| Charts | Plain HTML and CSS, no chart library |
| Type | [Golos Text](https://fonts.google.com/specimen/Golos+Text) for text, [Sofia Sans Condensed](https://fonts.google.com/specimen/Sofia+Sans+Condensed) for prices |
| Testing | [Vitest](https://vitest.dev/) + [Testing Library](https://testing-library.com/) |

---

## 🚀 Getting started

### Prerequisites
- Node.js 18+
- A [Firebase](https://console.firebase.google.com/) project with **Realtime Database** and **Authentication** (Email/Password) enabled

### Install

```bash
git clone https://github.com/drilonsaiti/store-pos
cd store-console
npm install
cp .env.local.example .env.local   # fill in your Firebase config — see below
npm run dev                        # http://localhost:3000
```

### Firebase setup

1. Firebase Console → Build → **Realtime Database** → Create Database (not Firestore).
2. Firebase Console → Build → **Authentication** → enable the Email/Password provider.
3. Copy your web app config into `.env.local`:

   ```env
   NEXT_PUBLIC_FIREBASE_API_KEY=
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
   NEXT_PUBLIC_FIREBASE_DATABASE_URL=
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=
   NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
   NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
   NEXT_PUBLIC_FIREBASE_APP_ID=
   ```

4. Use the "Create one" link on `/login` to make your first account, then **lock down public sign-up** and apply the security rules below before going live.

### Security rules (required before production use)

Firebase's client API key is not a secret, which means anyone can call the sign-up API directly against your project. Don't rely on `auth != null` alone — the rules in [`database.rules.json`](database.rules.json) allowlist by UID under `staff/`. Deploy them with:

```bash
firebase deploy --only database
```

After someone signs up, they have **zero** access until you add their UID under `staff/` in the Firebase Console. A signed-in account that isn't on the list sees a screen showing its UID, so it's easy to copy.

#### Roles

The value you store under `staff/<uid>` sets the role:

| `staff/<uid>` value | Role | Can |
|---|---|---|
| `true` or `"owner"` | Owner | Everything |
| `"cashier"` | Cashier | Sell, refund, add products, rename them and correct stock — but **not** change prices or barcodes of existing products, see cost prices, delete sales or products, or manage employees |
| *(no entry)* or `false` | None | Nothing |

Existing `true` entries keep full access, so **everyone is an owner until you set them to `"cashier"`**. The UI hides owner-only actions from cashiers, and the database rules enforce it either way. No single write can wipe a whole collection (`products`, `sale`, `employees`).

#### What the rules guarantee

- **Sales can't be changed after they are saved**, by anyone. A refund is added next to the sale; an owner can delete a sale. Writing the same sale twice is refused, so its stock is never counted twice.
- **Refunds can't add up to more than the customer paid.** Each refund updates a running total on the sale (`refundedTotal`) and names the refund before it, so two devices can't both refund the same thing.
- **Cost prices** live in `productCosts/`, which only owners can read. Sales don't include them. Every change is kept under `history`, so past margins can still be worked out.
- **Employee PINs** are stored as hashes in `employeePins/`, which nobody can read, not even owners. The app writes a guess to `pinAttempts/{uid}`, and the rules only let it read that back if the guess is right, once per second at most.
- **Sizes and fields are limited**: unknown fields and oversized text are refused.

What rules can't check: that a sale's prices match the catalog (offline sales may legitimately use an older price).

#### Updating from an older version

1. Deploy the rules, then the app right after. Old versions can still sell with the new rules, but not refund or edit products.
2. Reload the app on every register.
3. As an owner, open **Settings** and press **Move them now** under *Protect cost prices and PINs*. It is only shown while there is something to move.
4. Set cashiers to `"cashier"` under `staff/`.

Sales made before the update still contain the cost price of each line.

#### Stock can go below zero

A sale is never refused because recorded stock is lower than what's being sold (stock counts lag reality in small retail). The checkout shows an "oversold" warning instead, and the product's stock simply goes negative until you restock or correct it.

### Scripts

```bash
npm run dev         # start the dev server
npm run build        # production build
npm run typecheck    # tsc --noEmit
npm run lint          # eslint .
npm test              # vitest run
npm run test:emulator # database rules + data layer (needs Java and the Firebase CLI)
```

---

## 🗂️ Architecture

```
src/
  app/                  routes: dashboard, products, sale (POS), sales,
                         settings, reports, print views, login
  components/
    ui/                 local button/card/input/dialog/table primitives,
                          price label, stat row
    layout/              sidebar, mobile nav, topbar, offline banner
    pos/                  cart, product tiles, payment, held sales, quick-add,
                          weight/package picker
    scanner/              camera scanner dialog + engine switching
    products/             table, phone list, form, import dialog, restock
    sales/                sales table, refund dialog
    dashboard/            revenue chart, best sellers
    customers/            balance, customer form and picker, payments
    reports/              cash count, report switch
    settings/             employee management, PIN entry
    auth/                 auth provider + route guard
  hooks/                 one hook per concern (products, sales, employees,
                         currency, low-stock threshold, offline queue,
                         debouncing, infinite scroll, camera permission)
  lib/
    firebase/             client.ts, products.ts, sales.ts, employees.ts,
                          product-costs.ts, pins.ts, products-live.ts,
                          customers.ts, cash-counts.ts,
                          auth.ts — the ONLY place Firebase is ever called
    scanner/               pluggable barcode-decode engines
    utils/                  currency, dates, barcode, fuzzy search,
                          analytics, csv, sound/vibration feedback,
                          discount, refund, profit, order list, cash drawer
    offline/               offline sale queue, on-device query cache
    pos/                   held-sales storage
    validation/             Zod schemas
  stores/                 cart-store.ts (Zustand)
  types/                  Product, Sale, CartItem, Employee, ...
```

**Design principle:** components never call Firebase directly. Every read/write goes through `lib/firebase/*`, accessed via the hooks in `hooks/`. If you're looking for where a piece of data actually gets fetched or saved, start there.

---

## 🧪 Testing

```bash
npm test
```

Coverage focuses on the logic most worth protecting from regressions: cart math (increment-on-rescan, weight amounts, package lines), barcode normalization (the classic leading-zero bug, specifically), currency arithmetic, CSV round-tripping, the offline sale queue, the low-stock threshold hook, and hardware-scanner keystroke-timing detection.

---

## 📴 Offline behavior

- "Online" means the Realtime Database connection is actually up (`.info/connected`), not just that the browser has a network — so Wi-Fi with no internet counts as offline.
- A sale completed with no connection is saved to `localStorage` and synced automatically: on reconnect, when the app loads, and every 30 seconds while sales are waiting (there's also a **Sync Now** button).
- If the server doesn't confirm a sale within 8 seconds, it's kept on the device too and the cashier can move on. Every sale gets its database key before the first attempt, and the database refuses to write the same sale twice.
- A queued sale the server refuses is set aside (it no longer blocks the sales behind it) and shown in a red banner with **Retry** / **Discard**.
- Signing out never deletes unsynced sales; you're warned if any are waiting.
- The open cart survives a page reload.
- The product list (not sales history or cost prices) is kept in IndexedDB, and a service worker keeps the app itself, so the POS opens and sells after a reload with no connection. On Wi-Fi that never answers, the saved copy is used after 4 seconds.
- Refunds and employee PIN checks need a connection.

---

## 🔒 Security

- **Employee PIN selection is attribution, not authentication.** It tags a sale with whoever's picked in the top bar for reporting — the PIN discourages picking the wrong name, it does not protect against a determined bad actor with access to the browser. See [What the rules guarantee](#what-the-rules-guarantee) for how PINs are kept.
- **Security headers** (CSP, `frame-ancestors 'none'`, `Permissions-Policy`, HSTS…) are set in [`next.config.mjs`](next.config.mjs). The CSP allows your Firebase database and auth domain from the env vars. If you use a custom setup and something is blocked, set `CSP_REPORT_ONLY=true` at build time, check the browser console, and adjust.
- **The service worker only caches this app's own successful responses** — never Firebase or other third-party traffic.
- **Camera permission persistence is entirely the browser's job**, scoped per fixed, secure origin — deploy behind one stable HTTPS domain, or Chrome/Firefox will treat every changed address as a new site and re-prompt.
- Found a real vulnerability? Please open a private security advisory rather than a public issue — see [SECURITY.md](SECURITY.md).

---

## 🗺️ Roadmap

- [ ] Server-side pagination for very large catalogs (current implementation fetches the full product/sale list once, which is fine at small-to-medium store scale)
- [ ] Cross-device held sales (currently device-local by design)
- [ ] Full screen-reader audit (current coverage is markup-level: landmarks, live regions, focus management)
- [ ] Invoice-photo-to-inventory import (OCR/vision-based line-item extraction) — designed, not yet implemented

Have an idea? [Open an issue](../../issues) or start a [discussion](../../discussions).

---

## 🤝 Contributing

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) for setup, coding conventions, and how to submit a pull request. Please run `npm run typecheck`, `npm run lint`, and `npm test` before opening a PR.

---

## 📄 License

Licensed under the [MIT License](LICENSE).

---

## 🙏 Acknowledgments

Built as an iterative rewrite of a legacy Create React App + Redux + Quagga point-of-sale system, preserving the original Firebase data model throughout the migration.
