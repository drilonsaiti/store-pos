'use client';

import {useCallback} from 'react';
import {useQuery} from '@tanstack/react-query';
import {getProductCosts} from '@/lib/firebase/product-costs';
import {useStaffRole} from './use-staff-role';
import type {Product} from '@/types/product';

export const PRODUCT_COSTS_KEY = ['product-costs'] as const;

/** Cost prices, for owners only. `canSeeCosts` is false for cashiers: hide
 * every cost field then, because the database refuses to send or save them. */
export function useProductCosts() {
    const {role} = useStaffRole();
    const canSeeCosts = role === 'owner';
    const {data: costs, isLoading} = useQuery({
        queryKey: PRODUCT_COSTS_KEY,
        queryFn: getProductCosts,
        enabled: canSeeCosts,
        staleTime: 60_000,
    });

    const costOf = useCallback(
        (product: Pick<Product, 'id' | 'purchasePrice'>): number | undefined =>
            canSeeCosts ? (costs?.[product.id] ?? product.purchasePrice) : undefined,
        [canSeeCosts, costs]
    );

    return {canSeeCosts, costOf, isLoading};
}
