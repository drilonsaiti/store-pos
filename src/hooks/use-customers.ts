'use client';

import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {toast} from 'sonner';
import * as api from '@/lib/firebase/customers';
import type {CustomerInput, TabEntry} from '@/types/customer';
import {startOfDay} from '@/lib/utils/dates';
import {CUSTOMERS_KEY} from './query-keys';

export function useCustomers({enabled = true}: {enabled?: boolean} = {}) {
    return useQuery({queryKey: CUSTOMERS_KEY, queryFn: api.getCustomers, staleTime: 15_000, enabled});
}

export function useCustomer(id: string) {
    return useQuery({queryKey: [...CUSTOMERS_KEY, id], queryFn: () => api.getCustomer(id)});
}

export function useTabEntries(customerId: string) {
    return useQuery({
        queryKey: [...CUSTOMERS_KEY, customerId, 'entries'],
        queryFn: () => api.getTabEntries(customerId),
    });
}

/** Payments and purchases on customers' balances on one local calendar day. */
export function useTabEntriesOnDay(day: Date) {
    const startIso = startOfDay(day).toISOString();
    const endIso = new Date(startOfDay(day, 1).getTime() - 1).toISOString();
    return useQuery({
        queryKey: [...CUSTOMERS_KEY, 'entries-on-day', startIso],
        queryFn: () => api.getTabEntriesBetween(startIso, endIso),
        staleTime: 15_000,
    });
}

const isRefused = (error: unknown) => (error as {code?: string})?.code === 'PERMISSION_DENIED';

export function useCreateCustomer() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (input: CustomerInput) => api.createCustomer(input),
        onSuccess: () => queryClient.invalidateQueries({queryKey: CUSTOMERS_KEY}),
        onError: () => toast.error('Could not add the customer. Check the connection and try again.'),
    });
}

export function useUpdateCustomer(id: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (input: CustomerInput) => api.updateCustomer(id, input),
        onSuccess: () => {
            queryClient.invalidateQueries({queryKey: CUSTOMERS_KEY});
            toast.success('Customer saved');
        },
        onError: () => toast.error('Could not save the customer. Check the connection and try again.'),
    });
}

export function useDeleteCustomer() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => api.deleteCustomer(id),
        onSuccess: () => {
            queryClient.invalidateQueries({queryKey: CUSTOMERS_KEY});
            toast.success('Customer deleted');
        },
        onError: (error) =>
            toast.error(
                isRefused(error)
                    ? 'Only the store owner can delete a customer, and only when nothing is owed.'
                    : 'Could not delete the customer. Try again.'
            ),
    });
}

/** Payments and corrections. */
export function useAddTabEntry() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({entryId, entry}: {entryId: string; entry: Omit<TabEntry, 'id'>}) =>
            api.addTabEntry(entryId, entry),
        onSuccess: (_data, {entry}) => {
            queryClient.invalidateQueries({queryKey: CUSTOMERS_KEY});
            toast.success(entry.type === 'payment' ? 'Payment saved' : 'Balance corrected');
        },
        onError: (error) =>
            toast.error(
                isRefused(error)
                    ? 'The database refused this change. The balance has not moved.'
                    : 'Could not save this. Check the connection and try again.'
            ),
    });
}
