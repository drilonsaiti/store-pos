'use client';

import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {toast} from 'sonner';
import * as api from '@/lib/firebase/cash-counts';
import type {CashCountInput} from '@/types/cash-count';

const CASH_COUNTS_KEY = ['cash-counts'] as const;

export function useCashCountsUntil(day: string) {
    return useQuery({queryKey: [...CASH_COUNTS_KEY, day], queryFn: () => api.getCashCountsUntil(day)});
}

export function useSaveCashCount() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (input: CashCountInput) => api.saveCashCount(input),
        onSuccess: () => {
            queryClient.invalidateQueries({queryKey: CASH_COUNTS_KEY});
            toast.success('Cash count saved');
        },
        onError: () => toast.error('Could not save the cash count. Check the connection and try again.'),
    });
}
