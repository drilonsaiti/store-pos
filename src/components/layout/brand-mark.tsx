import {cn} from '@/lib/utils/cn';

/** The barcode from the app icon. */
export function BrandMark({className}: {className?: string}) {
    return (
        <svg viewBox="0 0 32 32" className={cn('h-9 w-9 shrink-0', className)} aria-hidden="true">
            <rect width="32" height="32" rx="7" className="fill-primary"/>
            <g className="fill-primary-foreground">
                <rect x="7" y="9" width="2.5" height="14"/>
                <rect x="11" y="9" width="1.25" height="14"/>
                <rect x="13.75" y="9" width="3.5" height="14"/>
                <rect x="18.75" y="9" width="1.25" height="14"/>
                <rect x="21.5" y="9" width="3.5" height="14"/>
            </g>
        </svg>
    );
}
