import {get, ref, update} from 'firebase/database';
import {FirebaseUnavailableError, getDb} from './client';
import {costUpdates, getProductCosts} from './product-costs';
import {hashPin, hasReadablePin} from '@/lib/utils/pin';
import type {Employee} from '@/types/employee';

/** Entries per write. Keeps each write small on a large catalog; every write is
 * atomic, and running this again picks up whatever is left. */
const BATCH_SIZE = 200;

export interface ProtectResult {
    costs: number;
    pins: number;
}

/**
 * Moves cost prices and employee PINs that older versions saved where every
 * staff account can read them. Costs go to `productCosts/` (owners only), PIN
 * hashes to `employeePins/` (nobody). Owner only; safe to run more than once.
 */
export async function protectSensitiveData(): Promise<ProtectResult> {
    try {
        const [productsSnapshot, employeesSnapshot, knownCosts] = await Promise.all([
            get(ref(getDb(), 'products')),
            get(ref(getDb(), 'employees')),
            getProductCosts(),
        ]);
        const products = (productsSnapshot.val() ?? {}) as Record<string, {purchasePrice?: unknown}>;
        const employees = (employeesSnapshot.val() ?? {}) as Record<string, Omit<Employee, 'id'>>;

        const costEntries = Object.entries(products)
            .filter(([, p]) => p.purchasePrice !== undefined)
            .map(([id, p]) => ({
                [`products/${id}/purchasePrice`]: null,
                // A cost already saved in the new place is newer than this one.
                ...(id in knownCosts ? {} : costUpdates(id, Number(p.purchasePrice) || 0)),
            }));

        const pinEntries = await Promise.all(
            Object.entries(employees)
                .filter(([, e]) => hasReadablePin(e))
                .map(async ([id, e]) => ({
                    [`employees/${id}/pin`]: null,
                    [`employees/${id}/pinHash`]: null,
                    [`employees/${id}/hasPin`]: true,
                    [`employeePins/${id}`]: e.pinHash ?? (await hashPin(id, String(e.pin))),
                }))
        );

        const entries: Record<string, unknown>[] = [...pinEntries, ...costEntries];
        for (let i = 0; i < entries.length; i += BATCH_SIZE) {
            await update(ref(getDb()), Object.assign({}, ...entries.slice(i, i + BATCH_SIZE)));
        }

        return {costs: costEntries.length, pins: pinEntries.length};
    } catch (error) {
        if ((error as {code?: string})?.code) throw error;
        throw new FirebaseUnavailableError(error);
    }
}
