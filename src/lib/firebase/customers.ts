import {child, endAt, equalTo, get, increment, orderByChild, push, query, ref, startAt, update} from 'firebase/database';
import {FirebaseUnavailableError, getDb} from './client';
import type {Customer, CustomerInput, TabEntry} from '@/types/customer';

const PATH = 'customers';
const ENTRIES_PATH = 'tabEntries';

function rethrow(error: unknown): never {
    if ((error as {code?: string})?.code) throw error;
    throw new FirebaseUnavailableError(error);
}

/** What one change to a customer's balance writes. The entry, the new balance
 * and `lastEntryId` always go together: the database rules check that the
 * balance moves by exactly the amount of a new entry. */
export function tabUpdates(entryId: string, entry: Omit<TabEntry, 'id'>): Record<string, unknown> {
    return {
        [`${ENTRIES_PATH}/${entryId}`]: entry,
        [`${PATH}/${entry.customerId}/balance`]: increment(entry.amount),
        [`${PATH}/${entry.customerId}/lastEntryId`]: entryId,
    };
}

export async function getCustomers(): Promise<Customer[]> {
    try {
        const value = (await get(ref(getDb(), PATH))).val() as Record<string, Omit<Customer, 'id'>> | null;
        return Object.entries(value ?? {})
            .map(([id, raw]) => ({id, ...raw}))
            .sort((a, b) => a.name.localeCompare(b.name));
    } catch (error) {
        rethrow(error);
    }
}

export async function getCustomer(id: string): Promise<Customer | null> {
    try {
        const snapshot = await get(ref(getDb(), `${PATH}/${id}`));
        return snapshot.exists() ? {id, ...(snapshot.val() as Omit<Customer, 'id'>)} : null;
    } catch (error) {
        rethrow(error);
    }
}

export async function customerExists(id: string): Promise<boolean> {
    return (await get(ref(getDb(), `${PATH}/${id}/name`))).exists();
}

function toEntries(value: Record<string, Omit<TabEntry, 'id'>> | null): TabEntry[] {
    return Object.entries(value ?? {})
        .map(([id, raw]) => ({id, ...raw}))
        .sort((a, b) => b.date.localeCompare(a.date));
}

/** One customer's history, newest first. */
export async function getTabEntries(customerId: string): Promise<TabEntry[]> {
    try {
        const own = query(ref(getDb(), ENTRIES_PATH), orderByChild('customerId'), equalTo(customerId));
        return toEntries((await get(own)).val() as Record<string, Omit<TabEntry, 'id'>> | null);
    } catch (error) {
        rethrow(error);
    }
}

/** Every customer's entries between two moments, newest first. */
export async function getTabEntriesBetween(startIso: string, endIso: string): Promise<TabEntry[]> {
    try {
        const range = query(ref(getDb(), ENTRIES_PATH), orderByChild('date'), startAt(startIso), endAt(endIso));
        return toEntries((await get(range)).val() as Record<string, Omit<TabEntry, 'id'>> | null);
    } catch (error) {
        rethrow(error);
    }
}

function clean(input: CustomerInput) {
    return {name: input.name.trim(), phone: input.phone?.trim() || null, note: input.note?.trim() || null};
}

export async function createCustomer(input: CustomerInput): Promise<Customer> {
    try {
        const id = push(ref(getDb(), PATH)).key as string;
        const {name, phone, note} = clean(input);
        const record = {
            name,
            ...(phone ? {phone} : {}),
            ...(note ? {note} : {}),
            balance: 0,
            createdAt: new Date().toISOString(),
        };
        await update(ref(getDb()), {[`${PATH}/${id}`]: record});
        return {id, ...record};
    } catch (error) {
        rethrow(error);
    }
}

export async function updateCustomer(id: string, input: CustomerInput): Promise<void> {
    try {
        await update(child(ref(getDb(), PATH), id), clean(input));
    } catch (error) {
        rethrow(error);
    }
}

/** Owners only, and only while nothing is owed either way (database rules). */
export async function deleteCustomer(id: string): Promise<void> {
    try {
        await update(ref(getDb()), {[`${PATH}/${id}`]: null});
    } catch (error) {
        rethrow(error);
    }
}

export function newTabEntryId(): string {
    return push(ref(getDb(), ENTRIES_PATH)).key as string;
}

/** Records a payment or a correction. Pass the same `entryId` when trying
 * again: an entry can only be created once, so money that already got through
 * is never counted twice. */
export async function addTabEntry(entryId: string, entry: Omit<TabEntry, 'id'>): Promise<void> {
    try {
        try {
            await update(ref(getDb()), tabUpdates(entryId, entry));
        } catch (error) {
            const saved = await get(ref(getDb(), `${ENTRIES_PATH}/${entryId}/amount`)).catch(() => null);
            if (!saved?.exists()) throw error;
        }
    } catch (error) {
        rethrow(error);
    }
}
