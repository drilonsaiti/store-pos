import {child, type DataSnapshot, get, increment, onValue, push, ref, runTransaction, update} from 'firebase/database';
import {FirebaseUnavailableError, getDb} from './client';
import {costUpdates} from './product-costs';
import type {PackageOption, Product, ProductInput, ProductUpdate, SaleUnit, WeightUnit} from '@/types/product';

const PATH = 'products';
const BARCODE_PATH = 'barcodes';

export class DuplicateBarcodeError extends Error {
    constructor(public barcode: string) {
        super(`Barcode "${barcode}" is already used by another product.`);
        this.name = 'DuplicateBarcodeError';
    }
}

/** The server refused a product write for a reason other than a barcode
 * clash — usually a permissions rule (e.g. a cashier deleting a product). */
export class ProductWriteRejectedError extends Error {
    constructor(cause?: unknown) {
        super('The server refused this change. Your account may not be allowed to do this.');
        this.name = 'ProductWriteRejectedError';
        this.cause = cause;
    }
}

/** A refused write used to be reported as "duplicate barcode" every time.
 * Look the barcode(s) up instead, and only say so when one really is taken
 * by another product. */
async function explainRejectedWrite(
    error: unknown,
    barcodes: string[],
    productIds: string[] = []
): Promise<never> {
    if ((error as { code?: string })?.code !== 'PERMISSION_DENIED') {
        throw new FirebaseUnavailableError(error);
    }
    for (const barCode of barcodes) {
        let owner: unknown = null;
        try {
            owner = (await get(ref(getDb(), `${BARCODE_PATH}/${barCode}`))).val();
        } catch {
            // Can't check — fall through to the generic message.
        }
        if (typeof owner === 'string' && !productIds.includes(owner)) {
            throw new DuplicateBarcodeError(barCode);
        }
    }
    throw new ProductWriteRejectedError(error);
}

type RawProduct = Omit<Product, 'id' | 'barCode' | 'saleUnit'> & {
    barCode: string | number;
    saleUnit?: SaleUnit;
    weightUnit?: WeightUnit;
    packageOption?: PackageOption | null;
};

function normalizeProduct(id: string, raw: RawProduct): Product {
    return {
        id,
        name: raw.name,
        price: Number(raw.price) || 0,
        quantity: Number(raw.quantity) || 0,
        barCode: String(raw.barCode ?? '').trim(),
        // Legacy records predate saleUnit entirely — default them to plain pieces.
        saleUnit: raw.saleUnit === 'weight' ? 'weight' : 'piece',
        weightUnit: raw.weightUnit === 'g' ? 'g' : 'kg',
        packageOption: raw.packageOption ?? null,
        // Not moved to productCosts/ yet (see Product.purchasePrice).
        ...(raw.purchasePrice === undefined ? {} : {purchasePrice: Number(raw.purchasePrice) || 0}),
        createdAt: raw.createdAt ?? new Date(0).toISOString(),
        updatedAt: raw.updatedAt ?? new Date(0).toISOString(),
    };
}

/** Always writes a concrete saleUnit/weightUnit/packageOption — never `undefined`,
 * which the Realtime Database SDK rejects outright inside set()/update(). */
function buildPayload(product: ProductInput, now: string) {
    return {
        name: product.name,
        barCode: String(product.barCode).trim(),
        price: product.price,
        quantity: product.quantity,
        saleUnit: product.saleUnit ?? 'piece',
        weightUnit: product.weightUnit ?? 'kg',
        packageOption: product.packageOption ?? null,
        updatedAt: now,
    };
}

export async function getProducts(): Promise<Product[]> {
    try {
        const snapshot = await get(ref(getDb(), PATH));
        const value = snapshot.val() as Record<string, RawProduct> | null;
        if (!value) return [];
        return Object.entries(value).map(([id, raw]) => normalizeProduct(id, raw));
    } catch (error) {
        throw new FirebaseUnavailableError(error);
    }
}

/** Changes that arrive in a burst (a bulk import, several busy registers) are
 * passed on together: rebuilding the list for each one would freeze the screen
 * on a large catalog. */
const LIVE_UPDATE_INTERVAL_MS = 100;

/** Live product list: called with the full list now and after changes anywhere.
 * Returns the unsubscribe function. */
export function subscribeToProducts(
    onChange: (products: Product[]) => void,
    onError: (error: Error) => void
): () => void {
    let waiting: DataSnapshot | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const deliver = (snapshot: DataSnapshot) => {
        const value = snapshot.val() as Record<string, RawProduct> | null;
        onChange(value ? Object.entries(value).map(([id, raw]) => normalizeProduct(id, raw)) : []);
    };
    // The first change goes out at once; the rest wait for the interval.
    const startInterval = () => {
        timer = setTimeout(() => {
            timer = undefined;
            if (!waiting) return;
            const latest = waiting;
            waiting = null;
            deliver(latest);
            startInterval();
        }, LIVE_UPDATE_INTERVAL_MS);
    };

    const unsubscribe = onValue(
        ref(getDb(), PATH),
        (snapshot) => {
            if (timer !== undefined) {
                waiting = snapshot;
                return;
            }
            deliver(snapshot);
            startInterval();
        },
        onError
    );

    return () => {
        clearTimeout(timer);
        waiting = null;
        unsubscribe();
    };
}

export async function getProduct(id: string): Promise<Product | null> {
    try {
        const snapshot = await get(child(ref(getDb(), PATH), id));
        if (!snapshot.exists()) return null;
        return normalizeProduct(id, snapshot.val() as RawProduct);
    } catch (error) {
        throw new FirebaseUnavailableError(error);
    }
}

export async function createProduct(product: ProductInput): Promise<Product> {
    try {
        const newRef = push(ref(getDb(), PATH));
        const now = new Date().toISOString();
        const payload = {...buildPayload(product, now), createdAt: now};

        await update(ref(getDb()), {
            [`${PATH}/${newRef.key}`]: payload,
            [`${BARCODE_PATH}/${payload.barCode}`]: newRef.key,
            ...costUpdates(newRef.key as string, product.purchasePrice),
        });

        return {id: newRef.key as string, ...payload} as Product;
    } catch (error) {
        return explainRejectedWrite(error, [String(product.barCode).trim()]);
    }
}

/** Writes many products (and claims their barcodes) in a single multi-path
 * update instead of one request per row. If any barcode collides — either
 * with another product already in the catalog, or with another row in this
 * same import — the entire batch is rejected atomically rather than
 * partially importing. */
export async function bulkCreateProducts(products: ProductInput[]): Promise<Product[]> {
    try {
        const now = new Date().toISOString();
        const updates: Record<string, unknown> = {};
        const created: Product[] = [];
        const seenInThisBatch = new Set<string>();

        for (const product of products) {
            const newRef = push(ref(getDb(), PATH));
            const payload = {...buildPayload(product, now), createdAt: now};

            if (seenInThisBatch.has(payload.barCode)) {
                throw new DuplicateBarcodeError(payload.barCode);
            }
            seenInThisBatch.add(payload.barCode);

            updates[`${PATH}/${newRef.key}`] = payload;
            updates[`${BARCODE_PATH}/${payload.barCode}`] = newRef.key;
            Object.assign(updates, costUpdates(newRef.key as string, product.purchasePrice));
            created.push({id: newRef.key as string, ...payload} as Product);
        }

        await update(ref(getDb()), updates);
        return created;
    } catch (error) {
        if (error instanceof DuplicateBarcodeError) throw error;
        return explainRejectedWrite(
            error,
            products.map((p) => String(p.barCode).trim()),
            []
        );
    }
}

/** Saves the changed fields of a product. Stock is applied as a difference
 * (`increment`), so sales made while the edit form was open are kept. */
export async function updateProduct(id: string, changes: ProductUpdate): Promise<void> {
    const {quantityDelta, purchasePrice, ...fields} = changes;
    const barCode = fields.barCode === undefined ? undefined : String(fields.barCode).trim();

    const updates: Record<string, unknown> = {
        [`${PATH}/${id}/updatedAt`]: new Date().toISOString(),
    };
    for (const [key, value] of Object.entries({...fields, ...(barCode === undefined ? {} : {barCode})})) {
        updates[`${PATH}/${id}/${key}`] = value ?? null;
    }
    if (quantityDelta) {
        updates[`${PATH}/${id}/quantity`] = increment(quantityDelta);
    }
    if (purchasePrice !== undefined) {
        Object.assign(updates, costUpdates(id, purchasePrice));
        updates[`${PATH}/${id}/purchasePrice`] = null; // where older versions kept it
    }

    try {
        // Only a barcode change needs the extra read: the old claim is released
        // and the new one taken in the same atomic write as the product.
        if (barCode !== undefined) {
            const currentSnapshot = await get(child(ref(getDb(), PATH), `${id}/barCode`));
            const oldBarCode = currentSnapshot.exists() ? String(currentSnapshot.val()) : null;

            if (oldBarCode !== barCode) {
                if (oldBarCode) updates[`${BARCODE_PATH}/${oldBarCode}`] = null;
                updates[`${BARCODE_PATH}/${barCode}`] = id;
            }
        }

        await update(ref(getDb()), updates);
    } catch (error) {
        return explainRejectedWrite(error, barCode === undefined ? [] : [barCode], [id]);
    }
}

export async function deleteProduct(id: string): Promise<void> {
    try {
        const barCodeSnapshot = await get(child(ref(getDb(), PATH), `${id}/barCode`));
        const barCode = barCodeSnapshot.exists() ? String(barCodeSnapshot.val()) : null;

        const updates: Record<string, unknown> = {
            [`${PATH}/${id}`]: null,
        };
        if (barCode) {
            updates[`${BARCODE_PATH}/${barCode}`] = null; // release the claim so it can be reused
        }

        await update(ref(getDb()), updates);
    } catch (error) {
        if ((error as { code?: string })?.code) throw new ProductWriteRejectedError(error);
        throw new FirebaseUnavailableError(error);
    }
}

export async function incrementProductQuantity(id: string, delta: number): Promise<number> {
    try {
        const result = await runTransaction(ref(getDb(), `${PATH}/${id}/quantity`), (current) => (current ?? 0) + delta);
        if (!result.committed) throw new Error('Transaction did not commit');
        return (result.snapshot.val() as number) ?? 0;
    } catch (error) {
        throw new FirebaseUnavailableError(error);
    }
}