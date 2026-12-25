import type {Employee} from '@/types/employee';

/**
 * Employee PINs are stored as a SHA-256 hash (salted with the employee id),
 * not as the 4 digits themselves, so they can't simply be read off the
 * database or the device's cache.
 *
 * Note: a 4-digit PIN has only 10,000 values, so anyone with read access can
 * still brute-force the hash. The PIN remains what it always was — a guard
 * against ringing sales up under the wrong name, not account security.
 */
export async function hashPin(employeeId: string, pin: string): Promise<string> {
    const data = new TextEncoder().encode(`store-console-pin:${employeeId}:${pin}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

export function employeeHasPin(employee: Pick<Employee, 'pin' | 'pinHash'>): boolean {
    return Boolean(employee.pinHash || employee.pin);
}

/** Checks a PIN against the stored hash, or against a plain-text PIN saved
 * by an older version of the app. */
export async function verifyEmployeePin(
    employee: Pick<Employee, 'id' | 'pin' | 'pinHash'>,
    pin: string
): Promise<boolean> {
    if (employee.pinHash) {
        return (await hashPin(employee.id, pin)) === employee.pinHash;
    }
    if (employee.pin) {
        return employee.pin === pin;
    }
    return true;
}
