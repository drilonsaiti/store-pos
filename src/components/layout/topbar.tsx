'use client';

import {useTheme} from 'next-themes';
import {CircleUserRound, LogOut, Moon, Sun} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {useAuth} from '@/components/auth/auth-provider';
import {EmployeePicker} from '@/components/settings/employee-picker';
import {useState} from 'react';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {useOfflineSaleQueue} from '@/hooks/use-offline-sale-queue';
import {useSignOut} from '@/hooks/use-sign-out';

export function Topbar({title}: {title: string}) {
    const {resolvedTheme, setTheme} = useTheme();
    const {user} = useAuth();
    const signOut = useSignOut();
    const {pendingCount, failedCount} = useOfflineSaleQueue();
    const unsyncedCount = pendingCount + failedCount;
    const [confirmSignOut, setConfirmSignOut] = useState(false);

    const handleSignOut = () => {
        if (unsyncedCount > 0) {
            setConfirmSignOut(true);
            return;
        }
        void signOut();
    };

    return (
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-card px-4 md:h-16 md:px-6">
            <h1 className="truncate text-lg font-bold md:text-xl">{title}</h1>

            <div className="flex shrink-0 items-center gap-1">
                <EmployeePicker />

                <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Toggle theme"
                    // On a phone this is in Settings, to leave room for the title.
                    className="hidden sm:inline-flex"
                    onClick={() =>
                        setTheme(
                            resolvedTheme === 'dark' ? 'light' : 'dark'
                        )
                    }
                >
                    <Sun className="hidden h-5 w-5 dark:block" />
                    <Moon className="h-5 w-5 dark:hidden" />
                </Button>

                {user && (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Account menu"
                            >
                                <CircleUserRound className="h-5 w-5" />
                            </Button>
                        </DropdownMenuTrigger>

                        <DropdownMenuContent align="end">
                            <div className="truncate px-3 py-1.5 text-xs text-muted-foreground">
                                {user.email}
                            </div>

                            <DropdownMenuItem
                                onClick={handleSignOut}
                                className="text-destructive"
                            >
                                <LogOut className="h-4 w-4" />
                                Sign out
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                )}
            </div>

            <ConfirmDialog
                open={confirmSignOut}
                onOpenChange={setConfirmSignOut}
                title="Sign out with unsynced sales?"
                description={`${unsyncedCount} sale${unsyncedCount === 1 ? ' has' : 's have'} not reached the database yet. They stay on this device and sync after the next sign-in here — don't clear this browser's data until then.`}
                confirmLabel="Sign out"
                destructive={false}
                onConfirm={() => void signOut()}
            />
        </header>
    );
}
