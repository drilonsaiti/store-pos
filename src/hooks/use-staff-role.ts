'use client';

import {useQuery} from '@tanstack/react-query';
import {useAuth} from '@/components/auth/auth-provider';
import {getStaffRole, type StaffRole} from '@/lib/firebase/staff';

/**
 * The signed-in account's role from `staff/{uid}`:
 * - 'owner'   — full access (also any legacy `true` entry)
 * - 'cashier' — sells, refunds and edits stock, but can't delete sales or
 *               products or manage employees
 * - null      — signed in but not on the staff list
 * - 'unknown' — couldn't be read (offline, or database rules from before roles
 *               existed). The UI then shows everything and lets the database
 *               rules decide.
 */
export function useStaffRole(): {role: StaffRole | null | 'unknown'; isLoading: boolean} {
    const {user} = useAuth();
    const uid = user?.uid;

    const query = useQuery({
        queryKey: ['staff-role', uid],
        queryFn: () => getStaffRole(uid as string),
        enabled: Boolean(uid),
        staleTime: 5 * 60_000,
        retry: false,
    });

    if (!uid) return {role: null, isLoading: false};
    if (query.isPending) return {role: 'unknown', isLoading: true};
    if (query.isError) return {role: 'unknown', isLoading: false};
    return {role: query.data, isLoading: false};
}

/** Owners (or an unknown role — the rules still enforce it) see owner-only
 * actions such as deleting sales and products and managing employees. */
export function useCanManage(): boolean {
    const {role} = useStaffRole();
    return role === 'owner' || role === 'unknown';
}
