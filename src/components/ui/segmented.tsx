import {cn} from '@/lib/utils/cn';

export interface Segment<T extends string> {
    value: T;
    label: string;
    /** Shorter text for phones. Screen readers always get the full label. */
    short?: string;
    count?: number;
}

interface Props<T extends string> {
    label: string;
    segments: Segment<T>[];
    value: T;
    onChange: (value: T) => void;
    className?: string;
}

/** A row of buttons that filters the list below it. */
export function Segmented<T extends string>({label, segments, value, onChange, className}: Props<T>) {
    return (
        <div
            role="group"
            aria-label={label}
            className={cn('no-scrollbar flex h-11 max-w-full overflow-x-auto rounded-md bg-secondary p-1', className)}
        >
            {segments.map((segment) => (
                <button
                    key={segment.value}
                    type="button"
                    aria-pressed={value === segment.value}
                    onClick={() => onChange(segment.value)}
                    className="flex flex-1 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-sm px-3 text-sm font-medium text-muted-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm"
                >
                    {segment.short ? (
                        <>
                            <span className="sm:hidden" aria-hidden="true">{segment.short}</span>
                            <span className="max-sm:sr-only">{segment.label}</span>
                        </>
                    ) : (
                        segment.label
                    )}
                    {segment.count !== undefined && (
                        <span className="tabular text-xs text-muted-foreground">{segment.count}</span>
                    )}
                </button>
            ))}
        </div>
    );
}
