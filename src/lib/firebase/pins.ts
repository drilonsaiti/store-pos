import {get, ref, serverTimestamp, set} from 'firebase/database';
import {getDb} from './client';
import {hashPin, hasReadablePin, verifyReadablePin} from '@/lib/utils/pin';
import type {Employee} from '@/types/employee';

export type PinCheck = 'correct' | 'wrong' | 'unavailable';

/** The rules accept one attempt per second per account. */
const RETRY_AFTER_MS = 1_100;
const TIMEOUT_MS = 8_000;

function isDenied(error: unknown): boolean {
    return (
        (error as {code?: string})?.code === 'PERMISSION_DENIED' ||
        (error instanceof Error && /permission.?denied/i.test(error.message))
    );
}

/**
 * Checks an employee PIN without anyone being able to read the stored hash.
 *
 * `employeePins/` is unreadable, even for owners. Instead the client writes its
 * guess to `pinAttempts/{uid}` and tries to read it back: the rules only allow
 * that read when the guess matches the stored hash. They also accept just one
 * guess per second, so trying all 10,000 PINs takes hours instead of
 * milliseconds. The check runs in the database, so it needs a connection.
 */
export async function checkEmployeePin(employee: Employee, pin: string, uid: string): Promise<PinCheck> {
    if (hasReadablePin(employee)) {
        return (await verifyReadablePin(employee, pin)) ? 'correct' : 'wrong';
    }

    const check = async (): Promise<PinCheck> => {
        const attemptRef = ref(getDb(), `pinAttempts/${uid}`);
        const hash = await hashPin(employee.id, pin);
        const send = () => set(attemptRef, {employeeId: employee.id, hash, at: serverTimestamp()});

        try {
            await send();
        } catch (error) {
            if (!isDenied(error)) throw error;
            await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
            await send();
        }

        try {
            return (await get(attemptRef)).exists() ? 'correct' : 'wrong';
        } catch (error) {
            if (isDenied(error)) return 'wrong';
            throw error;
        }
    };

    try {
        return await Promise.race([
            check(),
            new Promise<PinCheck>((resolve) => setTimeout(() => resolve('unavailable'), TIMEOUT_MS)),
        ]);
    } catch {
        return 'unavailable';
    }
}
