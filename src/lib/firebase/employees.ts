import {get, push, ref, update} from 'firebase/database';
import {FirebaseUnavailableError, getDb} from './client';
import type {Employee, EmployeeInput} from '@/types/employee';
import {hashPin} from '@/lib/utils/pin';

const PATH = 'employees';
const PINS_PATH = 'employeePins';

/** What setting, changing or removing a PIN writes. The hash goes to
 * `employeePins/`, which nobody can read; the employee only says that a PIN
 * exists. Fields from older versions are cleared at the same time. */
async function pinUpdates(id: string, pin: string | null | undefined): Promise<Record<string, unknown>> {
    if (pin === undefined) return {};
    return {
        [`${PATH}/${id}/hasPin`]: Boolean(pin),
        [`${PATH}/${id}/pin`]: null,
        [`${PATH}/${id}/pinHash`]: null,
        [`${PINS_PATH}/${id}`]: pin ? await hashPin(id, pin) : null,
    };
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
            hasPin: Boolean(employee.pin),
            createdAt: new Date().toISOString(),
        };
        await update(ref(getDb()), {
            [`${PATH}/${id}`]: payload,
            ...(employee.pin ? {[`${PINS_PATH}/${id}`]: await hashPin(id, employee.pin)} : {}),
        });
        return {id, ...payload};
    } catch (error) {
        if ((error as { code?: string })?.code) throw error;
        throw new FirebaseUnavailableError(error);
    }
}

export async function updateEmployee(id: string, employee: Partial<EmployeeInput>): Promise<void> {
    try {
        const {pin, ...rest} = employee;
        await update(ref(getDb()), {
            ...Object.fromEntries(Object.entries(rest).map(([key, value]) => [`${PATH}/${id}/${key}`, value])),
            ...(await pinUpdates(id, pin)),
        });
    } catch (error) {
        if ((error as { code?: string })?.code) throw error;
        throw new FirebaseUnavailableError(error);
    }
}

export async function deleteEmployee(id: string): Promise<void> {
    try {
        await update(ref(getDb()), {[`${PATH}/${id}`]: null, [`${PINS_PATH}/${id}`]: null});
    } catch (error) {
        if ((error as { code?: string })?.code) throw error;
        throw new FirebaseUnavailableError(error);
    }
}
