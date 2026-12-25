'use client';

import {useEffect} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {subscribeToProducts} from '@/lib/firebase/products';

/**
 * Keeps the cached product list in step with the database in real time, so a
 * register left open all day sees products, prices and stock changed on
 * other devices — instead of scanning a product added elsewhere and getting
 * "not found". Mounted once, in AppShell.
 */
export function ProductsLiveSync() {
    const queryClient = useQueryClient();

    useEffect(() => {
        let unsubscribe: (() => void) | undefined;
        try {
            unsubscribe = subscribeToProducts(
                (products) => {
                    queryClient.setQueryData(['products'], products);
                },
                () => {
                    // Permission or connection problem — the regular query
                    // keeps working and reports its own errors.
                }
            );
        } catch {
            // Firebase not configured.
        }
        return () => unsubscribe?.();
    }, [queryClient]);

    return null;
}
