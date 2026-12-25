import {get, ref} from 'firebase/database';
import {getDb} from './client';

export type StaffRole = 'owner' | 'cashier';

/** Interprets a `staff/{uid}` entry. `true` (the original format) and
 * `"owner"` mean full access; `"cashier"` or `{role: "cashier"}` mean the
 * restricted role; no entry means not staff. Mirrors database.rules.json. */
export function roleFromStaffEntry(value: unknown): StaffRole | null {
    if (value === null || value === undefined || value === false) return null;
    if (value === true || value === 'owner') return 'owner';
    if (typeof value === 'object' && (value as {role?: unknown}).role === 'owner') return 'owner';
    return 'cashier';
}

export async function getStaffRole(uid: string): Promise<StaffRole | null> {
    const snapshot = await get(ref(getDb(), `staff/${uid}`));
    return roleFromStaffEntry(snapshot.val());
}
