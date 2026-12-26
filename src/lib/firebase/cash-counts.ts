import {endAt, get, limitToLast, orderByChild, push, query, ref, set, startAt} from 'firebase/database';
import {FirebaseUnavailableError, getDb} from './client';
import type {CashCount, CashCountInput} from '@/types/cash-count';

const PATH = 'cashCounts';

/** Counts up to and including `day`, newest first. A handful is enough to find
 * this day's counts and what was left in the drawer the time before. */
export async function getCashCountsUntil(day: string, limit = 10): Promise<CashCount[]> {
    try {
        const recent = query(ref(getDb(), PATH), orderByChild('day'), startAt('0'), endAt(day), limitToLast(limit));
        const value = (await get(recent)).val() as Record<string, CashCountInput> | null;
        return Object.entries(value ?? {})
            .map(([id, raw]) => ({id, ...raw}))
            .sort((a, b) => b.at.localeCompare(a.at));
    } catch (error) {
        throw new FirebaseUnavailableError(error);
    }
}

export async function saveCashCount(input: CashCountInput): Promise<void> {
    try {
        await set(push(ref(getDb(), PATH)), input);
    } catch (error) {
        if ((error as {code?: string})?.code) throw error;
        throw new FirebaseUnavailableError(error);
    }
}
