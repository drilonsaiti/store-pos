'use client';

import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useStaffRole} from '@/hooks/use-staff-role';

const REPORTS = [
    {href: '/reports/end-of-day', label: 'End of day'},
    {href: '/reports/profit', label: 'Profit'},
];

/** Profit needs cost prices, so only owners get to choose. */
export function ReportTabs() {
    const pathname = usePathname();
    const {role} = useStaffRole();
    if (role !== 'owner') return null;

    return (
        <nav aria-label="Reports" className="flex h-11 w-full rounded-md bg-secondary p-1 sm:w-fit">
            {REPORTS.map(({href, label}) => (
                <Link
                    key={href}
                    href={href}
                    aria-current={pathname === href ? 'page' : undefined}
                    className="flex flex-1 items-center justify-center whitespace-nowrap rounded-sm px-4 text-sm font-medium text-muted-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-[current=page]:bg-card aria-[current=page]:text-foreground aria-[current=page]:shadow-sm"
                >
                    {label}
                </Link>
            ))}
        </nav>
    );
}
