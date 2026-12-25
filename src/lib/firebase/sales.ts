import {
    child,
    endAt,
    get,
    increment,
    orderByChild,
    push,
    query,
    ref,
    remove,
    runTransaction,
    set,
    startAt,
    update,
} from 'firebase/database';
import {FirebaseUnavailableError, getDb} from './client';
import type {RawSale, Refund, Sale, SaleInput} from '@/types/sale';
import {normalizeSale} from "@/lib/utils/refund";
import type {StockDelta} from '@/lib/utils/stock';

const PATH = 'sale';

export class SaleNotFoundError extends Error {
    constructor(saleId: string) {
        super(`Sale "${saleId}" was not found.`);
        this.name = 'SaleNotFoundError';
    }
}

export async function getSales(): Promise<Sale[]> {
    try {
        const snapshot = await get(ref(getDb(), PATH));
        const value = snapshot.val() as Record<string, RawSale> | null;
        if (!value) return [];
        return Object.entries(value)
            .map(([id, raw]) => normalizeSale(id, raw))
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    } catch (error) {
        throw new FirebaseUnavailableError(error);
    }
}

/** Sales whose ISO `date` is within [startIso, endIso], newest first. Uses
 * the `.indexOn: ["date"]` rule so only that slice is downloaded, instead of
 * the whole sales history like getSales(). */
export async function getSalesBetween(startIso: string, endIso?: string): Promise<Sale[]> {
    try {
        const constraints = [orderByChild('date'), startAt(startIso), ...(endIso ? [endAt(endIso)] : [])];
        const snapshot = await get(query(ref(getDb(), PATH), ...constraints));
        const value = snapshot.val() as Record<string, RawSale> | null;
        if (!value) return [];
        return Object.entries(value)
            .map(([id, raw]) => normalizeSale(id, raw))
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    } catch (error) {
        throw new FirebaseUnavailableError(error);
    }
}

export async function getSale(id: string): Promise<Sale | null> {
    try {
        const snapshot = await get(child(ref(getDb(), PATH), id));
        if (!snapshot.exists()) return null;
        return normalizeSale(id, snapshot.val() as RawSale);
    } catch (error) {
        throw new FirebaseUnavailableError(error);
    }
}

export interface CreateSaleOptions {
    /** Write under this key instead of a fresh push() key. Pass the same key
     * on every retry of the same sale. */
    saleId?: string;
    /** Before writing, check whether a sale already exists under `saleId`
     * (an earlier attempt that reached the server even though the client
     * never heard back) and, if so, don't write it — or its stock change —
     * a second time. */
    skipIfExists?: boolean;
}

/** A new database key for a sale. push() keys are generated on the client,
 * so this works offline too. */
export function newSaleId(): string {
    return push(ref(getDb(), PATH)).key as string;
}

/** Writes that have been sent but not yet confirmed by the server, by sale
 * key. The Realtime Database SDK keeps unconfirmed writes in memory and
 * delivers them once the connection is back, so a second attempt for the same
 * key while the first is still pending would apply the stock change twice. */
const inFlightSales = new Map<string, Promise<Sale>>();

export function isSaleInFlight(saleId: string): boolean {
    return inFlightSales.has(saleId);
}

function rethrowSaleError(error: unknown): never {
    if (error instanceof Error && /undefined in property/.test(error.message)) {
        throw error;
    }
    // Any error carrying a recognizable Firebase error code (e.g.
    // PERMISSION_DENIED) is a real server-side rejection, not a
    // connectivity problem — rethrow it as-is so callers can inspect
    // .code and the real message, instead of masking it behind the
    // generic "unreachable" wrapper below, which has no .code at all.
    if ((error as { code?: string })?.code) {
        throw error;
    }
    throw new FirebaseUnavailableError(error);
}

export function createSale(
    sale: SaleInput,
    stockDeltas: StockDelta[] = [],
    options: CreateSaleOptions = {}
): Promise<Sale> {
    if (options.saleId) {
        const pending = inFlightSales.get(options.saleId);
        if (pending) return pending;
    }

    let saleId: string;
    try {
        saleId = options.saleId ?? newSaleId();
    } catch (error) {
        return Promise.reject(new FirebaseUnavailableError(error));
    }

    // Deferred by a microtask so the entry is registered in inFlightSales
    // before the body (and its finally-cleanup) can run.
    const write = Promise.resolve().then(async (): Promise<Sale> => {
        try {
            if (options.skipIfExists) {
                const existing = await get(child(ref(getDb(), PATH), saleId));
                if (existing.exists()) {
                    return normalizeSale(saleId, existing.val() as RawSale);
                }
            }

            const updates: Record<string, unknown> = {
                [`${PATH}/${saleId}`]: sale,
            };

            for (const {productId, delta} of stockDeltas) {
                if (delta === 0) continue;
                updates[`products/${productId}/quantity`] = increment(delta);
            }

            await update(ref(getDb()), updates);

            return {id: saleId, ...sale};
        } catch (error) {
            rethrowSaleError(error);
        } finally {
            inFlightSales.delete(saleId);
        }
    });

    inFlightSales.set(saleId, write);
    return write;
}

export async function deleteSale(id: string): Promise<void> {
    try {
        await remove(child(ref(getDb(), PATH), id));
    } catch (error) {
        if ((error as { code?: string })?.code) throw error;
        throw new FirebaseUnavailableError(error);
    }
}

const QUANTITY_EPSILON = 1e-6;

/** How much of a given sale line is already refunded, read straight off the
 * server's current (not the client's cached) sale record. Mirrors
 * getRefundedQuantity() in lib/utils/refund.ts, but works against the raw
 * transaction snapshot instead of the normalized Sale type. */
function refundedQuantityFromRaw(
    current: RawSale,
    idProduct: string,
    mode: string | undefined
): number {
    const refunds = current.refunds ? Object.values(current.refunds) : [];
    return refunds.reduce((sum, r) => {
        const matching = (r.lines ?? []).filter(
            (l) => l.idProduct === idProduct && (l.mode ?? 'piece') === (mode ?? 'piece')
        );
        return sum + matching.reduce((s, l) => s + l.quantity, 0);
    }, 0);
}

export class RefundExceedsAvailableError extends Error {
    constructor() {
        super('This refund exceeds what is still refundable on this sale — it may have just been refunded elsewhere.');
        this.name = 'RefundExceedsAvailableError';
    }
}

/**
 * Writes the refund record inside a transaction on the sale node itself, so
 * the "how much is left to refund" check is re-validated against the
 * server's live data (and retried by the SDK on conflict) instead of the
 * client's possibly-stale snapshot — closing the race where two concurrent
 * refunds could both pass a client-side cap check and jointly over-refund
 * a sale. Stock is restocked in a separate update only after the refund
 * transaction actually commits.
 */
export class RefundStockNotAppliedError extends Error {
    constructor(public saleId: string, public refundId: string, cause?: unknown) {
        super('The refund was recorded, but the stock could not be put back. Open the sale and use "Restock now" to retry.');
        this.name = 'RefundStockNotAppliedError';
        this.cause = cause;
    }
}

/** Drops deltas for products that no longer exist: writing quantity alone to
 * a deleted product would create a broken product node, which the rules
 * reject — and that would fail the whole stock update. */
async function existingProductDeltas(stockDeltas: StockDelta[]): Promise<StockDelta[]> {
    const nonZero = stockDeltas.filter((d) => d.delta !== 0);
    const exists = await Promise.all(
        nonZero.map(async (d) => (await get(ref(getDb(), `products/${d.productId}/barCode`))).exists())
    );
    return nonZero.filter((_, i) => exists[i]);
}

function stockUpdates(stockDeltas: StockDelta[]): Record<string, unknown> {
    const updates: Record<string, unknown> = {};
    for (const {productId, delta} of stockDeltas) {
        if (delta === 0) continue;
        updates[`products/${productId}/quantity`] = increment(delta);
    }
    return updates;
}

/**
 * Writes the refund record inside a transaction on the sale node itself, so
 * the "how much is left to refund" check is re-validated against the
 * server's live data (and retried by the SDK on conflict) instead of the
 * client's possibly-stale snapshot — closing the race where two concurrent
 * refunds could both pass a client-side cap check and jointly over-refund
 * a sale.
 *
 * A transaction can only cover one location, so stock is put back in a second
 * write. The refund is saved with `stockApplied: false` and its stock deltas,
 * and the second write flips that flag in the same atomic update as the stock
 * change — if it fails, the sale shows the refund as "not restocked" and
 * applyRefundStock() can finish the job, instead of the stock silently never
 * coming back.
 */
export async function refundSale(
    saleId: string,
    refund: Omit<Refund, 'id'>,
    stockDeltas: StockDelta[] = []
): Promise<Refund> {
    const deltas = stockDeltas.filter((d) => d.delta !== 0);
    const record: Omit<Refund, 'id'> =
        deltas.length > 0 ? {...refund, stockDeltas: deltas, stockApplied: false} : refund;
    let id: string;

    try {
        const saleRef = ref(getDb(), `${PATH}/${saleId}`);
        const newRefundRef = push(ref(getDb(), `${PATH}/${saleId}/refunds`));
        id = newRefundRef.key as string;

        const result = await runTransaction(saleRef, (current: RawSale | null) => {
            if (current === null) {
                // Firebase transactions must tolerate being invoked with
                // null even when real data exists server-side — the first
                // call may just be an uncached local guess. Proposing "no
                // change" here is always safe: if real data exists, the
                // server rejects this proposal and the SDK automatically
                // retries us with the real value; if the sale truly doesn't
                // exist, this is a harmless null-over-null no-op, detected
                // afterwards via result.snapshot.exists().
                return current;
            }

            for (const line of refund.lines) {
                const soldQuantity = (current.products ?? [])
                    .filter((p) => p.idProduct === line.idProduct && (p.mode ?? 'piece') === (line.mode ?? 'piece'))
                    .reduce((sum, p) => sum + p.quantity, 0);
                const alreadyRefunded = refundedQuantityFromRaw(current, line.idProduct, line.mode);

                if (alreadyRefunded + line.quantity > soldQuantity + QUANTITY_EPSILON) {
                    return; // exceeds what's left — abort the whole transaction
                }
            }

            return {
                ...current,
                refunds: {
                    ...(current.refunds ?? {}),
                    [id]: record,
                },
            };
        });

        if (!result.committed) {
            throw new RefundExceedsAvailableError();
        }

        if (!result.snapshot.exists()) {
            throw new SaleNotFoundError(saleId);
        }
    } catch (error) {
        if (error instanceof RefundExceedsAvailableError || error instanceof SaleNotFoundError) {
            throw error;
        }
        if ((error as { code?: string })?.code) {
            throw error;
        }
        throw new FirebaseUnavailableError(error);
    }

    if (deltas.length > 0) {
        try {
            const applicable = await existingProductDeltas(deltas);
            await update(ref(getDb()), {
                ...stockUpdates(applicable),
                [`${PATH}/${saleId}/refunds/${id}/stockApplied`]: true,
            });
        } catch (error) {
            throw new RefundStockNotAppliedError(saleId, id, error);
        }
    }

    return {id, ...record, ...(deltas.length > 0 ? {stockApplied: true} : {})};
}

/** Finishes a refund whose stock was never put back (see refundSale). Claims
 * the refund first with a transaction, so two devices retrying at once can't
 * both restock it. */
export async function applyRefundStock(saleId: string, refundId: string): Promise<void> {
    const refundPath = `${PATH}/${saleId}/refunds/${refundId}`;
    try {
        const claim = await runTransaction(ref(getDb(), `${refundPath}/stockApplied`), (current) => {
            if (current === false) return true;
            // null may just be the SDK's uncached first guess — propose "no
            // change" so the server answers with the real value.
            if (current === null) return null;
            return; // already applied — abort
        });
        if (!claim.committed || claim.snapshot.val() !== true) return;

        try {
            const snapshot = await get(ref(getDb(), `${refundPath}/stockDeltas`));
            const deltas = (snapshot.val() as StockDelta[] | null) ?? [];
            const applicable = await existingProductDeltas(deltas);
            if (applicable.length > 0) {
                await update(ref(getDb()), stockUpdates(applicable));
            }
        } catch (error) {
            // Release the claim so it can be retried.
            await set(ref(getDb(), `${refundPath}/stockApplied`), false).catch(() => {});
            throw error;
        }
    } catch (error) {
        if ((error as { code?: string })?.code) throw error;
        throw new FirebaseUnavailableError(error);
    }
}
