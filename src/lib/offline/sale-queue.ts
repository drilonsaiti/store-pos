import type {SaleInput} from '@/types/sale';
import type {StockDelta} from '@/lib/utils/stock';

export const OFFLINE_QUEUE_STORAGE_KEY = 'store-console:offline-sale-queue';
export const OFFLINE_QUEUE_CHANGED_EVENT = 'store-console:offline-queue-changed';

export interface QueuedSaleFailure {
    message: string;
    code?: string;
    at: string;
}

export interface QueuedSale {
    localId: string;
    /** Database key the sale will be written under. Generated once, before the
     * first attempt, so every retry writes the same record — a retry after a
     * write that actually reached the server can be detected and skipped
     * instead of creating a duplicate sale. Missing on entries queued by
     * older versions of the app. */
    saleId?: string;
    sale: SaleInput;
    stockDeltas: StockDelta[];
    queuedAt: string;
    /** Set when the server refused this sale outright (not a connectivity
     * problem). Failed entries are skipped by automatic sync so they can't
     * block the sales queued after them, and are shown to the user instead. */
    failed?: QueuedSaleFailure;
}

function read(): QueuedSale[] {
    if (typeof window === 'undefined') return [];
    try {
        const raw = window.localStorage.getItem(OFFLINE_QUEUE_STORAGE_KEY);
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? (parsed as QueuedSale[]) : [];
    } catch {
        return [];
    }
}

/** Throws if the browser refuses the write (e.g. storage quota exceeded), so
 * callers never report a sale as "saved on this device" when it wasn't. */
function write(queue: QueuedSale[]) {
    window.localStorage.setItem(OFFLINE_QUEUE_STORAGE_KEY, JSON.stringify(queue));
    window.dispatchEvent(new Event(OFFLINE_QUEUE_CHANGED_EVENT));
}

function newLocalId(): string {
    return typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function getQueuedSales(): QueuedSale[] {
    return read();
}

/** Saves a completed-but-unsynced sale locally. Called when the network is
 * down or a save attempt fails, so a cashier never loses a rung-up sale. */
export function enqueueSale(sale: SaleInput, stockDeltas: StockDelta[] = [], saleId?: string): QueuedSale {
    const entry: QueuedSale = {
        localId: newLocalId(),
        ...(saleId ? {saleId} : {}),
        sale,
        stockDeltas,
        queuedAt: new Date().toISOString(),
    };
    const queue = read();
    queue.push(entry);
    write(queue);
    return entry;
}

/** Removes a queued sale once it's confirmed written to Firebase. */
export function dequeueSale(localId: string) {
    write(read().filter((q) => q.localId !== localId));
}

/** Removes the queued copy of a sale by its database key — used when a slow
 * original write finally lands after the sale was already queued as a
 * fallback. */
export function dequeueSaleBySaleId(saleId: string) {
    const queue = read();
    const next = queue.filter((q) => q.saleId !== saleId);
    if (next.length !== queue.length) write(next);
}

/** Gives a legacy entry (queued before sale ids existed) a stable id. */
export function assignSaleId(localId: string, saleId: string) {
    write(read().map((q) => (q.localId === localId && !q.saleId ? {...q, saleId} : q)));
}

export function markSaleFailed(localId: string, failure: QueuedSaleFailure) {
    write(read().map((q) => (q.localId === localId ? {...q, failed: failure} : q)));
}

/** Puts a failed entry back in line for the next sync. */
export function retryFailedSale(localId: string) {
    write(
        read().map((q) => {
            if (q.localId !== localId) return q;
            const {failed: _failed, ...rest} = q;
            return rest;
        })
    );
}
