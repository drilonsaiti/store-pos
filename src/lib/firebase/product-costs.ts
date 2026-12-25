import {get, ref} from 'firebase/database';
import {FirebaseUnavailableError, getDb} from './client';

const PATH = 'productCosts';

/** Cost price by product id. */
export type ProductCosts = Record<string, number>;

/** What a cost price change writes. Every change is also kept under `history`
 * (keyed by time), because sales no longer record the cost: this is how the
 * cost at the time of a past sale can still be worked out. For the same reason
 * it is not removed when the product is deleted. */
export function costUpdates(productId: string, cost: number | undefined): Record<string, unknown> {
    if (cost === undefined) return {};
    return {
        [`${PATH}/${productId}/current`]: cost,
        [`${PATH}/${productId}/history/${Date.now()}`]: cost,
    };
}

/** Owners only — the database rules refuse this read for cashiers. */
export async function getProductCosts(): Promise<ProductCosts> {
    try {
        const snapshot = await get(ref(getDb(), PATH));
        const value = snapshot.val() as Record<string, {current: number}> | null;
        return Object.fromEntries(Object.entries(value ?? {}).map(([id, entry]) => [id, entry.current]));
    } catch (error) {
        throw new FirebaseUnavailableError(error);
    }
}
