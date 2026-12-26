import type {LucideIcon} from 'lucide-react';
import {BookUser, ClipboardList, FileBarChart, LayoutDashboard, Package, Receipt, ScanBarcode, Settings, UsersRound} from 'lucide-react';

export interface NavItem {
    href: string;
    label: string;
    icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
    {href: '/', label: 'Dashboard', icon: LayoutDashboard},
    {href: '/sale', label: 'POS', icon: ScanBarcode},
    {href: '/products', label: 'Products', icon: Package},
    {href: '/sales', label: 'Sales', icon: Receipt},
    {href: '/customers', label: 'Customers', icon: BookUser},
    {href: '/reports/end-of-day', label: 'Reports', icon: FileBarChart},
    {href: '/settings', label: 'Settings', icon: Settings},
];

/** Phone menu: four pages plus a "More" button, so every target stays wide
 * enough for a thumb. */
export const MOBILE_NAV_ITEMS: NavItem[] = [
    {href: '/', label: 'Home', icon: LayoutDashboard},
    {href: '/products', label: 'Products', icon: Package},
    {href: '/sale', label: 'POS', icon: ScanBarcode},
    {href: '/sales', label: 'Sales', icon: Receipt},
];

/** What "More" opens. */
export const MOBILE_MORE_ITEMS: NavItem[] = [
    {href: '/customers', label: 'Customers', icon: BookUser},
    {href: '/products/order', label: 'Order list', icon: ClipboardList},
    {href: '/reports/end-of-day', label: 'Reports', icon: FileBarChart},
    {href: '/settings/employees', label: 'Employees', icon: UsersRound},
    {href: '/settings', label: 'Settings', icon: Settings},
];

/**
 * Exact-segment route matching — plain `pathname.startsWith(href)` wrongly
 * marks "/sale" (POS) as active while on "/sales", since "/sales" starts
 * with "/sale". A match only counts if the pathname is the href exactly, or
 * continues with a "/" (a real sub-route), never mid-word.
 */
export function isNavItemActive(pathname: string, href: string): boolean {
    if (href === '/') return pathname === '/';
    // One menu entry stands for every report.
    if (href === '/reports/end-of-day') return pathname.startsWith('/reports/');
    return pathname === href || pathname.startsWith(`${href}/`);
}
