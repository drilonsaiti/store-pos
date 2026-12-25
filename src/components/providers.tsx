'use client';

import * as React from 'react';
import {type Query, QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {PersistQueryClientProvider} from '@tanstack/react-query-persist-client';
import {ThemeProvider} from 'next-themes';
import {Toaster} from 'sonner';
import {AuthProvider} from '@/components/auth/auth-provider';
import {ProductsLiveSync} from '@/components/products/products-live-sync';
import {createQueryCachePersister} from '@/lib/offline/query-cache';
import {hasReadablePin} from '@/lib/utils/pin';
import type {Employee} from '@/types/employee';

/** Only what the register needs to work offline after a reload. Sales history
 * and cost prices are never written to the device. */
const KEPT_ON_DEVICE = new Set(['products', 'employees', 'staff-role']);

function isSafeToKeep({queryKey, state}: Query): boolean {
    if (!KEPT_ON_DEVICE.has(String(queryKey[0]))) return false;
    // Employees saved by an older version can still carry their PIN.
    if (queryKey[0] === 'employees') return !(state.data as Employee[]).some(hasReadablePin);
    return true;
}

export function Providers({children}: { children: React.ReactNode }) {
    const [queryClient] = React.useState(
        () =>
            new QueryClient({
                defaultOptions: {
                    queries: {retry: 1, refetchOnWindowFocus: false, gcTime: 1000 * 60 * 60 * 24},
                },
            })
    );

    // Only available client-side — the server render always falls back to a
    // plain QueryClientProvider.
    const [persister] = React.useState(() => (typeof window !== 'undefined' ? createQueryCachePersister() : null));

    const content = (
        <AuthProvider>
            <ProductsLiveSync/>
            {children}
            <Toaster position="top-center" richColors closeButton/>
        </AuthProvider>
    );

    return (
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
            {persister ? (
                <PersistQueryClientProvider
                    client={queryClient}
                    persistOptions={{
                        persister,
                        maxAge: 1000 * 60 * 60 * 24,
                        dehydrateOptions: {
                            shouldDehydrateQuery: (q) => q.state.status === 'success' && isSafeToKeep(q),
                            shouldDehydrateMutation: () => false,
                        },
                    }}
                >
                    {content}
                </PersistQueryClientProvider>
            ) : (
                <QueryClientProvider client={queryClient}>{content}</QueryClientProvider>
            )}
        </ThemeProvider>
    );
}