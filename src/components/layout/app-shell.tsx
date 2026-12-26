'use client';

import {useEffect} from 'react';
import {Sidebar} from './sidebar';
import {MobileNav} from './mobile-nav';
import {Topbar} from './topbar';
import {OfflineBanner} from './offline-banner';
import {RequireAuth} from '@/components/auth/require-auth';
import {cn} from '@/lib/utils/cn';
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

interface Props {
    title: string;
    children: React.ReactNode;
    /** From tablet width, keep the page exactly as tall as the screen and let
     * its panels scroll instead (the register). */
    fitScreen?: boolean;
}

export function AppShell({title, children, fitScreen = false}: Props) {
    return (
        <RequireAuth>
            <StartLiveProducts/>
            <a href="#main-content" className="skip-link">
                Skip to content
            </a>
            <div className="flex min-h-dvh">
                <Sidebar/>
                <div className={cn('flex min-w-0 flex-1 flex-col', fitScreen && 'md:h-dvh')}>
                    <Topbar title={title}/>
                    <OfflineBanner/>
                    <main
                        id="main-content"
                        tabIndex={-1}
                        className={cn(
                            'flex-1 pb-[calc(var(--mobile-nav-height)+env(safe-area-inset-bottom)+1rem)] focus:outline-none',
                            fitScreen ? 'md:min-h-0 md:pb-0' : 'md:pb-6'
                        )}
                    >
                        {children}
                    </main>
                    <MobileNav/>
                </div>
            </div>
        </RequireAuth>
    );
}