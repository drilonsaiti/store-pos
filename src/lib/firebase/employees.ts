import {child, get, push, ref, remove, set, update} from 'firebase/database';
import {FirebaseUnavailableError, getDb} from './client';
import type {Employee, EmployeeInput} from '@/types/employee';
import {hashPin} from '@/lib/utils/pin';

const PATH = 'employees';

/** Turns the form's plain `pin` into what gets stored: only the hash, and the
 * legacy plain-text field cleared. */
async function pinFields(id: string, pin: string | null | undefined): Promise<Record<string, string | null>> {
    if (pin === undefined) return {};
    if (pin === null || pin === '') return {pin: null, pinHash: null};
    return {pin: null, pinHash: await hashPin(id, pin)};
}

export async function getEmployees(): Promise<Employee[]> {
    try {
        const snapshot = await get(ref(getDb(), PATH));
        const value = snapshot.val() as Record<string, Omit<Employee, 'id'>> | null;
        if (!value) return [];
        return Object.entries(value)
            .map(([id, raw]) => ({id, ...raw}))
            .sort((a, b) => a.name.localeCompare(b.name));
    } catch (error) {
        throw new FirebaseUnavailableError(error);
    }
}

export async function createEmployee(employee: EmployeeInput): Promise<Employee> {
    try {
        const newRef = push(ref(getDb(), PATH));
        const id = newRef.key as string;
        const payload = {
            name: employee.name,
            active: employee.active,
            ...(await pinFields(id, employee.pin)),
            createdAt: new Date().toISOString(),
        };
        await set(newRef, payload);
        return {id, ...payload};
    } catch (error) {
        if ((error as { code?: string })?.code) throw error;
        throw new FirebaseUnavailableError(error);
    }
}

export async function updateEmployee(id: string, employee: Partial<EmployeeInput>): Promise<void> {
    try {
        const {pin, ...rest} = employee;
        await update(child(ref(getDb(), PATH), id), {...rest, ...(await pinFields(id, pin))});
    } catch (error) {
        if ((error as { code?: string })?.code) throw error;
        throw new FirebaseUnavailableError(error);
    }
}

export async function deleteEmployee(id: string): Promise<void> {
    try {
        await remove(child(ref(getDb(), PATH), id));
    } catch (error) {
        if ((error as { code?: string })?.code) throw error;
        throw new FirebaseUnavailableError(error);
    }
}
