import {describe, expect, it} from 'vitest';
import {employeeHasPin, hashPin, verifyEmployeePin} from '../pin';

describe('employee PIN hashing', () => {
    it('produces a 64-char hex hash that depends on the employee', async () => {
        const a = await hashPin('e1', '1234');
        const b = await hashPin('e2', '1234');
        expect(a).toMatch(/^[0-9a-f]{64}$/);
        expect(a).not.toBe(b);
    });

    it('verifies against the hash', async () => {
        const pinHash = await hashPin('e1', '1234');
        expect(await verifyEmployeePin({id: 'e1', pinHash}, '1234')).toBe(true);
        expect(await verifyEmployeePin({id: 'e1', pinHash}, '4321')).toBe(false);
    });

    it('still accepts a legacy plain-text PIN', async () => {
        expect(await verifyEmployeePin({id: 'e1', pin: '1111'}, '1111')).toBe(true);
        expect(await verifyEmployeePin({id: 'e1', pin: '1111'}, '2222')).toBe(false);
    });

    it('knows whether an employee has a PIN', () => {
        expect(employeeHasPin({pin: null, pinHash: null})).toBe(false);
        expect(employeeHasPin({pinHash: 'x'})).toBe(true);
        expect(employeeHasPin({pin: '1234'})).toBe(true);
    });
});
