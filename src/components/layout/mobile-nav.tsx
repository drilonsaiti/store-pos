'use client';

import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {Ellipsis} from 'lucide-react';
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger} from '@/components/ui/dropdown-menu';
import {isNavItemActive, MOBILE_MORE_ITEMS, MOBILE_NAV_ITEMS} from '@/lib/nav';
import {cn} from '@/lib/utils/cn';

const ITEM_CLASS =
    'flex h-[var(--mobile-nav-height)] flex-col items-center justify-center gap-1 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';

export function MobileNav() {
    const pathname = usePathname();
    // The order list is part of Products, which has its own button.
    const moreActive = MOBILE_MORE_ITEMS.some(
        (item) => !item.href.startsWith('/products') && isNavItemActive(pathname, item.href)
    );

    return (
        <nav
            className="safe-bottom fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-card md:hidden"
            aria-label="Primary"
        >
            {MOBILE_NAV_ITEMS.map((item) => {
                const active = isNavItemActive(pathname, item.href);
                const Icon = item.icon;
                return (
                    <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? 'page' : undefined}
                        className={cn(ITEM_CLASS, active ? 'font-semibold text-primary' : 'text-muted-foreground')}
                    >
                        <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true"/>
                        {item.label}
                    </Link>
                );
            })}
            <DropdownMenu>
                <DropdownMenuTrigger
                    className={cn(ITEM_CLASS, moreActive ? 'font-semibold text-primary' : 'text-muted-foreground')}
                >
                    <Ellipsis className="h-[22px] w-[22px]" aria-hidden="true"/>
                    More
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" side="top" sideOffset={8} className="min-w-[14rem]">
                    {MOBILE_MORE_ITEMS.map(({href, label, icon: Icon}) => (
                        <DropdownMenuItem key={href} asChild>
                            <Link href={href}>
                                <Icon className="h-5 w-5 text-muted-foreground" aria-hidden="true"/>
                                {label}
                            </Link>
                        </DropdownMenuItem>
                    ))}
                </DropdownMenuContent>
            </DropdownMenu>
        </nav>
    );
}
