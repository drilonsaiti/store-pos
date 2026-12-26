'use client';

import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {isNavItemActive, NAV_ITEMS} from '@/lib/nav';
import {cn} from '@/lib/utils/cn';
import {BrandMark} from './brand-mark';

/** Tablets get a narrow column with the label under each icon, so the register
 * keeps its width. Wide screens get the full list. */
export function Sidebar() {
    const pathname = usePathname();

    return (
        <aside className="sticky top-0 hidden h-dvh w-[5.5rem] shrink-0 flex-col overflow-y-auto border-r bg-card md:flex xl:w-56">
            <Link
                href="/"
                aria-label="Store Console, go to dashboard"
                className="flex h-16 shrink-0 items-center justify-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring xl:justify-start xl:px-4"
            >
                <BrandMark/>
                <span className="hidden text-base font-bold xl:inline">Store Console</span>
            </Link>
            <nav className="flex flex-1 flex-col gap-1 p-2 xl:px-3" aria-label="Primary">
                {NAV_ITEMS.map((item) => {
                    const active = isNavItemActive(pathname, item.href);
                    const Icon = item.icon;
                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            aria-current={active ? 'page' : undefined}
                            className={cn(
                                'flex min-h-[3.75rem] flex-col items-center justify-center gap-1 rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                'xl:min-h-11 xl:flex-row xl:justify-start xl:gap-3 xl:px-3 xl:text-sm',
                                active
                                    ? 'bg-accent font-semibold text-accent-foreground'
                                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                            )}
                        >
                            <Icon className="h-5 w-5 shrink-0" aria-hidden="true"/>
                            {item.label}
                        </Link>
                    );
                })}
            </nav>
        </aside>
    );
}
