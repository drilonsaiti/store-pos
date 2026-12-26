import type {Product} from '@/types/product';

/** How many times this register sold each product. Kept on the device, so the
 * register's quick buttons work offline and cost no downloads. */
const STORAGE_KEY = 'store-console:often-sold';
const MAX_REMEMBERED = 300;

type Counts = Record<string, number>;

export function readOftenSold(): Counts {
    try {
        const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Counts) : {};
    } catch {
        return {};
    }
}

/** Counts one sale per product, however many pieces were in it. */
export function rememberSold(productIds: string[]) {
    const counts = readOftenSold();
    for (const id of new Set(productIds)) counts[id] = (counts[id] ?? 0) + 1;

    const kept = Object.entries(counts)
        .sort(([, a], [, b]) => b - a)
        .slice(0, MAX_REMEMBERED);
    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(kept)));
    } catch {
        // Storage is full or blocked. The quick buttons are only a convenience.
    }
}

const byName = new Intl.Collator(undefined, {numeric: true});

/** The `count` first items in order. Sorting a whole catalog for 40 buttons
 * would be felt on a slow register after every sale. */
function firstBy(products: Product[], count: number, compare: (a: Product, b: Product) => number): Product[] {
    const first: Product[] = [];
    for (const product of products) {
        const last = first[first.length - 1];
        if (first.length === count && last && compare(product, last) >= 0) continue;
        const at = first.findIndex((other) => compare(product, other) < 0);
        first.splice(at === -1 ? first.length : at, 0, product);
        if (first.length > count) first.pop();
    }
    return first;
}

/** Products for the quick buttons: what this register sells most, then goods
 * sold by weight (they have no barcode to scan), then the rest by name. */
export function pickQuickProducts(products: Product[], counts: Counts, limit: number): Product[] {
    const rank = (p: Product) => (p.saleUnit === 'weight' ? 0 : 1);
    return firstBy(
        products,
        limit,
        (a, b) => (counts[b.id] ?? 0) - (counts[a.id] ?? 0) || rank(a) - rank(b) || byName.compare(a.name, b.name)
    );
}
