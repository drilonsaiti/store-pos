'use client';

import {useEffect} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {useAuth} from '@/components/auth/auth-provider';
import {onLiveProducts, stopLiveProducts} from '@/lib/firebase/products-live';

/**
 * Passes live product changes on to the query cache, so a register left open all
 * day sees products, prices and stock changed on other devices. Mounted once, in
 * Providers — above the pages, so changing page doesn't restart the listener.
 * AppShell and useProducts() start it when products are first needed.
 */
export function ProductsLiveSync() {
    const queryClient = useQueryClient();
    const {user, loading} = useAuth();
    const signedOut = !loading && !user;

    useEffect(() => onLiveProducts((products) => queryClient.setQueryData(['products'], products)), [queryClient]);

    useEffect(() => {
        if (signedOut) stopLiveProducts();
    }, [signedOut]);

    return null;
}
