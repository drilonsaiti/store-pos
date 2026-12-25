import type {Employee} from '@/types/employee';

/** SHA-256 of a PIN, salted with the employee id. With only 10,000 possible
 * PINs a hash alone is easy to reverse, so the real protection is that nobody
 * can read it: see lib/firebase/pins.ts. */
export async function hashPin(employeeId: string, pin: string): Promise<string> {
    const data = new TextEncoder().encode(`store-console-pin:${employeeId}:${pin}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

/** Whether this employee's PIN data still sits where every staff account can
 * read it (written by an older version of the app). */
export function hasReadablePin(employee: Pick<Employee, 'pin' | 'pinHash'>): boolean {
    return Boolean(employee.pinHash || employee.pin);
}

export function employeeHasPin(employee: Pick<Employee, 'pin' | 'pinHash' | 'hasPin'>): boolean {
    return Boolean(employee.hasPin) || hasReadablePin(employee);
}

/** Checks a PIN against data an older version left on the employee. */
export async function verifyReadablePin(
    employee: Pick<Employee, 'id' | 'pin' | 'pinHash'>,
    pin: string
): Promise<boolean> {
    if (employee.pinHash) {
        return (await hashPin(employee.id, pin)) === employee.pinHash;
    }
    return employee.pin === pin;
}
