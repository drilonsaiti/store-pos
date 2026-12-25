'use client';

import {useTheme} from 'next-themes';
import {LogOut, Moon, ScanBarcode, Sun, User} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import Link from 'next/link';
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
        <header
            className="sticky top-0 z-30 flex h-16 items-center justify-between border-b bg-background/95 px-4 backdrop-blur md:px-6"
        >
            <div className="flex items-center gap-2 md:hidden">
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
                    <ScanBarcode className="h-3.5 w-3.5" />
                </div>
            </div>

            <h1 className="text-lg font-semibold tracking-tight">{title}</h1>

            <div className="flex items-center gap-2">
                <EmployeePicker />

                <Button
                    variant="ghost"
                    size="icon"
                    asChild
                    className="hidden sm:inline-flex"
                >
                    <Link href="/sale" aria-label="New sale">
                        <ScanBarcode className="h-[18px] w-[18px]" />
                    </Link>
                </Button>

                <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Toggle theme"
                    onClick={() =>
                        setTheme(
                            resolvedTheme === 'dark' ? 'light' : 'dark'
                        )
                    }
                >
                    <Sun className="hidden h-[18px] w-[18px] dark:block" />
                    <Moon className="h-[18px] w-[18px] dark:hidden" />
                </Button>

                {user && (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Account menu"
                            >
                                <User className="h-[18px] w-[18px]" />
                            </Button>
                        </DropdownMenuTrigger>

                        <DropdownMenuContent align="end">
                            <div className="truncate px-2 py-1.5 text-xs text-muted-foreground">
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
                confirmLabel="Sign Out"
                destructive={false}
                onConfirm={() => void signOut()}
            />
        </header>
    );
}
