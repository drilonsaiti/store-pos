import {describe, expect, it} from 'vitest';
import {roleFromStaffEntry} from '../../firebase/staff';

describe('roleFromStaffEntry (mirrors database.rules.json)', () => {
    it('treats the original `true` entry and "owner" as owner', () => {
        expect(roleFromStaffEntry(true)).toBe('owner');
        expect(roleFromStaffEntry('owner')).toBe('owner');
        expect(roleFromStaffEntry({role: 'owner'})).toBe('owner');
    });

    it('treats "cashier" as the restricted role', () => {
        expect(roleFromStaffEntry('cashier')).toBe('cashier');
        expect(roleFromStaffEntry({role: 'cashier'})).toBe('cashier');
    });

    it('treats a missing entry as not staff', () => {
        expect(roleFromStaffEntry(null)).toBeNull();
        expect(roleFromStaffEntry(undefined)).toBeNull();
    });
});
