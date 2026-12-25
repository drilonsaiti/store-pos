'use client';

import {useCallback} from 'react';
import {useRouter} from 'next/navigation';
import {useQueryClient} from '@tanstack/react-query';
import {signOutUser} from '@/lib/firebase/auth/auth';
import {stopLiveProducts} from '@/lib/firebase/products-live';
import {clearQueryCache} from '@/lib/offline/query-cache';
import {clearAppShellCache, clearLocalAppData} from '@/lib/utils/clear-local-data';
import {useCartStore} from '@/stores/cart-store';

/** Signs out and removes this account's business data from the device. Sales
 * that haven't synced yet are kept (see clearLocalAppData). */
export function useSignOut() {
    const router = useRouter();
    const queryClient = useQueryClient();

    return useCallback(async () => {
        stopLiveProducts();
        await signOutUser();
        // Memory first, or the cache would be written straight back to disk.
        queryClient.clear();
        // The open cart belongs to this session, not the next person's.
        useCartStore.getState().clear();
        clearLocalAppData();
        await Promise.all([clearQueryCache(), clearAppShellCache()]);
        router.replace('/login');
    }, [queryClient, router]);
}
