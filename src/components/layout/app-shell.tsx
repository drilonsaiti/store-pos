'use client';

import {useEffect} from 'react';
import {Sidebar} from './sidebar';
import {MobileNav} from './mobile-nav';
import {Topbar} from './topbar';
import {OfflineBanner} from './offline-banner';
import {RequireAuth} from '@/components/auth/require-auth';
import {startLiveProducts} from '@/lib/firebase/products-live';

/** Rendered inside RequireAuth, so it only runs for a signed-in user. Does
 * nothing if the listener is already on, and deliberately doesn't stop it when
 * the page changes. */
function StartLiveProducts() {
    useEffect(() => {
        try {
            startLiveProducts();
        } catch {
            // Firebase not configured — the pages' own queries report it.
        }
    }, []);
    return null;
}

export function AppShell({title, children}: { title: string; children: React.ReactNode }) {
    return (
        <RequireAuth>
            <StartLiveProducts/>
            <a href="#main-content" className="skip-link">
                Skip to content
            </a>
            <div className="flex min-h-dvh">
                <Sidebar/>
                <div className="flex min-w-0 flex-1 flex-col">
                    <Topbar title={title}/>
                    <OfflineBanner/>
                    <main id="main-content" tabIndex={-1} className="flex-1 pb-20 focus:outline-none md:pb-6">
                        {children}
                    </main>
                    <MobileNav/>
                </div>
            </div>
        </RequireAuth>
    );
}