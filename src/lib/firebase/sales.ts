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

const PERMISSION_DENIED = 'PERMISSION_DENIED';

function isRejection(error: unknown): boolean {
    return (error as { code?: string })?.code === PERMISSION_DENIED;
}

/** Cost prices are owner-only. Carts and offline sales saved by an older
 * version may still carry them, so drop them before the sale is written. */
function withoutCosts(sale: SaleInput): SaleInput {
    return {
        ...sale,
        products: sale.products.map(({purchasePrice: _cost, ...line}) => line),
    };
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

    const record = withoutCosts(sale);
    const readSaved = async (): Promise<Sale | null> => {
        const existing = await get(child(ref(getDb(), PATH), saleId));
        return existing.exists() ? normalizeSale(saleId, existing.val() as RawSale) : null;
    };
    const send = (deltas: StockDelta[]) =>
        update(ref(getDb()), {[`${PATH}/${saleId}`]: record, ...stockUpdates(deltas)});

    // Deferred by a microtask so the entry is registered in inFlightSales
    // before the body (and its finally-cleanup) can run.
    const write = Promise.resolve().then(async (): Promise<Sale> => {
        try {
            if (options.skipIfExists) {
                const saved = await readSaved();
                if (saved) return saved;
            }

            try {
                await send(stockDeltas);
            } catch (error) {
                if (!isRejection(error)) throw error;

                // Sales can only be created, never overwritten. So a refusal can
                // simply mean this sale already got through (another tab, or an
                // earlier attempt), with its stock change counted once.
                const saved = await readSaved().catch(() => null);
                if (saved) return saved;

                // Or a product in the sale was deleted meanwhile, which leaves no
                // stock to change. The money was still taken, so keep the sale.
                const applicable = await existingProductDeltas(stockDeltas).catch(() => stockDeltas);
                if (applicable.length === stockDeltas.filter((d) => d.delta !== 0).length) throw error;
                await send(applicable);
            }

            return {id: saleId, ...record};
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

/** Drops deltas for products that no longer exist: writing quantity alone to
 * a deleted product would create a broken product node, which the rules
 * reject — and that would fail the whole write. */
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

function assertRefundable(current: RawSale, refund: Omit<Refund, 'id'>): void {
    for (const line of refund.lines) {
        const sold = (current.products ?? [])
            .filter((p) => p.idProduct === line.idProduct && (p.mode ?? 'piece') === (line.mode ?? 'piece'))
            .reduce((sum, p) => sum + p.quantity, 0);
        const alreadyRefunded = refundedQuantityFromRaw(current, line.idProduct, line.mode);
        if (alreadyRefunded + line.quantity > sold + QUANTITY_EPSILON) {
            throw new RefundExceedsAvailableError();
        }
    }
}

/** How often to start over when another refund on the same sale got in first. */
const REFUND_ATTEMPTS = 4;

/**
 * Records a refund and puts its stock back in one atomic write, so there is
 * never a refund without its restock or a restock counted twice.
 *
 * Two devices refunding the same sale can't both win: the refund names the one
 * before it (`prevRefundId`), and the database rules refuse it if that is no
 * longer the latest. The loser re-reads the sale, checks again what is left to
 * refund, and tries again. The rules also cap the running `refundedTotal` at
 * what the customer paid, whatever the client sends.
 */
export async function refundSale(
    saleId: string,
    refund: Omit<Refund, 'id'>,
    stockDeltas: StockDelta[] = []
): Promise<Refund> {
    try {
        const saleRef = ref(getDb(), `${PATH}/${saleId}`);
        const id = push(child(saleRef, 'refunds')).key as string;

        for (let attempt = 1; ; attempt++) {
            const snapshot = await get(saleRef);
            if (!snapshot.exists()) throw new SaleNotFoundError(saleId);

            const current = snapshot.val() as RawSale;
            assertRefundable(current, refund);

            const refundedSoFar =
                current.refundedTotal ??
                Object.values(current.refunds ?? {}).reduce((sum, r) => sum + r.amount, 0);
            const record: Omit<Refund, 'id'> = {
                ...refund,
                ...(current.lastRefundId ? {prevRefundId: current.lastRefundId} : {}),
            };

            try {
                await update(ref(getDb()), {
                    [`${PATH}/${saleId}/refunds/${id}`]: record,
                    [`${PATH}/${saleId}/refundedTotal`]: refundedSoFar + refund.amount,
                    [`${PATH}/${saleId}/lastRefundId`]: id,
                    ...stockUpdates(await existingProductDeltas(stockDeltas)),
                });
                return {id, ...record};
            } catch (error) {
                if (!isRejection(error) || attempt >= REFUND_ATTEMPTS) throw error;

                const latest = (await get(saleRef)).val() as RawSale | null;
                if (latest?.refunds?.[id]) return {id, ...record};
                // Refused, and nobody else refunded meanwhile: trying again
                // would fail the same way.
                if (latest && latest.lastRefundId === current.lastRefundId) throw error;
            }
        }
    } catch (error) {
        if (error instanceof RefundExceedsAvailableError || error instanceof SaleNotFoundError) throw error;
        if ((error as { code?: string })?.code) throw error;
        throw new FirebaseUnavailableError(error);
    }
}

/** Finishes a refund saved by an earlier version whose stock was never put
 * back. The stock change and the `stockApplied` flag are one atomic write, and
 * the rules only let the flag go from false to true — so two devices pressing
 * the button at once can't both restock it. */
export async function applyRefundStock(saleId: string, refundId: string): Promise<void> {
    const refundPath = `${PATH}/${saleId}/refunds/${refundId}`;
    try {
        const deltas = ((await get(ref(getDb(), `${refundPath}/stockDeltas`))).val() as StockDelta[] | null) ?? [];
        try {
            await update(ref(getDb()), {
                ...stockUpdates(await existingProductDeltas(deltas)),
                [`${refundPath}/stockApplied`]: true,
            });
        } catch (error) {
            const applied = isRejection(error) && (await get(ref(getDb(), `${refundPath}/stockApplied`))).val() === true;
            if (!applied) throw error;
        }
    } catch (error) {
        if ((error as { code?: string })?.code) throw error;
        throw new FirebaseUnavailableError(error);
    }
}
