'use client';

import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import * as api from '@/lib/firebase/sales';
import type {Refund, Sale, SaleInput} from '@/types/sale';
import {toast} from 'sonner';
import type {StockDelta} from '@/lib/utils/stock';
import {startOfDay} from '@/lib/utils/dates';
import {getPaymentMethod} from '@/lib/utils/refund';
import {CUSTOMERS_KEY} from './query-keys';

const SALES_KEY = ['sales'] as const;

/** Every sale ever made. This downloads the full history, so only use it when
 * the user explicitly asks for "all time". */
export function useSales({enabled = true}: {enabled?: boolean} = {}) {
    return useQuery({queryKey: SALES_KEY, queryFn: api.getSales, staleTime: 15_000, enabled});
}

/** Sales between two moments. Only that slice is downloaded. */
export function useSalesBetween(start: Date, end?: Date, {enabled = true}: {enabled?: boolean} = {}) {
    const startIso = start.toISOString();
    const endIso = end?.toISOString();
    return useQuery({
        queryKey: ['sales', 'between', startIso, endIso ?? null],
        queryFn: () => api.getSalesBetween(startIso, endIso),
        staleTime: 15_000,
        enabled,
    });
}

/** Sales from the last `days` local days, today included. */
export function useRecentSales(days: number, options: {enabled?: boolean} = {}) {
    return useSalesBetween(startOfDay(new Date(), 1 - days), undefined, options);
}

/** Sales of one local calendar day. */
export function useSalesOnDay(day: Date) {
    const start = startOfDay(day);
    return useSalesBetween(start, new Date(startOfDay(day, 1).getTime() - 1));
}

/** Everything given back on one local calendar day, whenever it was sold. */
export function useRefundsOnDay(day: Date) {
    const start = startOfDay(day);
    const startIso = start.toISOString();
    const endIso = new Date(startOfDay(day, 1).getTime() - 1).toISOString();
    return useQuery({
        queryKey: ['sales', 'refunded', startIso],
        queryFn: () => api.getSalesRefundedSince(startIso),
        staleTime: 15_000,
        select: (sales: Sale[]) =>
            sales.flatMap((sale) =>
                (sale.refunds ?? [])
                    .filter((refund) => refund.date >= startIso && refund.date <= endIso)
                    .map((refund) => ({refund, method: getPaymentMethod(sale)}))
            ),
    });
}

export function useSale(id: string | undefined) {
    return useQuery({
        queryKey: ['sales', id],
        queryFn: () => api.getSale(id as string),
        enabled: Boolean(id),
    });
}

export function useCreateSale() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({sale, stockDeltas, saleId}: {sale: SaleInput; stockDeltas: StockDelta[]; saleId?: string | undefined}) =>
            api.createSale(sale, stockDeltas, saleId ? {saleId} : {}),
        onSuccess: () => {
            queryClient.invalidateQueries({queryKey: SALES_KEY});
            queryClient.invalidateQueries({queryKey: ['products']});
            queryClient.invalidateQueries({queryKey: CUSTOMERS_KEY});
        },
        // No onError toast here — PosScreen owns user-facing messaging for a
        // failed save, since it falls back to the offline queue instead of
        // just failing.
    });
}

export function useDeleteSale() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (sale: Pick<Sale, 'id' | 'paymentMethod'>) => api.deleteSale(sale),
        onMutate: async ({id}) => {
            await queryClient.cancelQueries({queryKey: SALES_KEY});
            // Every cached list (today, last 7 days, all time, ...) starts with
            // this key. Single sales do too, but those aren't arrays.
            const previous = queryClient.getQueriesData<unknown>({queryKey: SALES_KEY});
            queryClient.setQueriesData<unknown>({queryKey: SALES_KEY}, (old: unknown) =>
                Array.isArray(old) ? (old as Sale[]).filter((s) => s.id !== id) : old
            );
            return {previous};
        },
        onError: (err, _sale, context) => {
            context?.previous.forEach(([key, data]) => queryClient.setQueryData(key, data));
            toast.error(
                (err as { code?: string })?.code === 'PERMISSION_DENIED'
                    ? 'Only the store owner can delete sales.'
                    : 'Could not delete the sale. Try again.'
            );
        },
        onSuccess: () => toast.success('Sale deleted'),
        onSettled: () => {
            queryClient.invalidateQueries({queryKey: SALES_KEY});
            queryClient.invalidateQueries({queryKey: CUSTOMERS_KEY});
        },
    });
}

export function useRefundSale() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({
                         saleId,
                         refund,
                         stockDeltas,
                     }: {
            saleId: string;
            refund: Omit<Refund, 'id'>;
            stockDeltas: StockDelta[];
        }) => api.refundSale(saleId, refund, stockDeltas),
        onSuccess: () => {
            queryClient.invalidateQueries({queryKey: SALES_KEY});
            queryClient.invalidateQueries({queryKey: ['products']});
            queryClient.invalidateQueries({queryKey: CUSTOMERS_KEY});
            toast.success('Refund recorded');
        },
        onError: (error) => {
            // The sale on screen may be out of date (refunded elsewhere).
            queryClient.invalidateQueries({queryKey: SALES_KEY});
            toast.error(
                error instanceof api.RefundExceedsAvailableError
                    ? error.message
                    : 'Could not process the refund. Try again.'
            );
        },
    });
}

export function useApplyRefundStock() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({saleId, refundId}: {saleId: string; refundId: string}) =>
            api.applyRefundStock(saleId, refundId),
        onSuccess: () => {
            queryClient.invalidateQueries({queryKey: SALES_KEY});
            queryClient.invalidateQueries({queryKey: ['products']});
            toast.success('Stock restocked');
        },
        onError: () => toast.error('Could not update the stock. Check the connection and try again.'),
    });
}
