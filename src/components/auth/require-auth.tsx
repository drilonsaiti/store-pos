'use client';

import {useEffect} from 'react';
import {useRouter} from 'next/navigation';
import {useAuth} from './auth-provider';
import {ScanBarcode, ShieldAlert} from 'lucide-react';
import {useQueryClient} from '@tanstack/react-query';
import {Button} from '@/components/ui/button';
import {useStaffRole} from '@/hooks/use-staff-role';
import {signOutUser} from '@/lib/firebase/auth/auth';
import {clearLocalAppData} from '@/lib/utils/clear-local-data';

/**
 * Gate for every authenticated screen. Renders nothing (a lightweight splash)
 * until the Firebase auth state resolves, then redirects to /login if there's
 * no signed-in user — otherwise renders the protected content.
 */
export function RequireAuth({children}: { children: React.ReactNode }) {
    const {user, loading} = useAuth();
    const {role} = useStaffRole();
    const router = useRouter();
    const queryClient = useQueryClient();

    useEffect(() => {
        if (!loading && !user) {
            router.replace('/login');
        }
    }, [loading, user, router]);

    if (loading || !user) {
        return (
            <div className="flex min-h-dvh flex-col items-center justify-center gap-3 text-muted-foreground">
                <div
                    className="flex h-10 w-10 items-center justify-center rounded-md bg-primary text-primary-foreground">
                    <ScanBarcode className="h-5 w-5"/>
                </div>
                <p className="text-sm">Loading…</p>
            </div>
        );
    }

    if (role === null) {
        // Signed in, but not on the staff list: every read would fail, so say
        // so instead of showing a broken app — and show the user ID the
        // owner needs to add.
        return (
            <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-md bg-warning/15 text-warning">
                    <ShieldAlert className="h-5 w-5" aria-hidden="true"/>
                </div>
                <div className="max-w-sm space-y-2">
                    <h1 className="text-lg font-semibold">This Account Isn’t on the Staff List</h1>
                    <p className="text-sm text-muted-foreground">
                        Ask the store owner to add this user ID under <code>staff/</code> in the database, then
                        sign in again.
                    </p>
                    <p className="break-all rounded-md bg-secondary px-3 py-2 font-mono text-xs" translate="no">
                        {user.uid}
                    </p>
                </div>
                <Button
                    variant="outline"
                    onClick={async () => {
                        await signOutUser();
                        queryClient.clear();
                        clearLocalAppData();
                        router.replace('/login');
                    }}
                >
                    Sign Out
                </Button>
            </div>
        );
    }

    return <>{children}</>;
}