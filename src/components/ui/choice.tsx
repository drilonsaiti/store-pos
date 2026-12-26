import * as React from 'react';
import {cn} from '@/lib/utils/cn';

/** One option of a radio group, drawn as a button. Still a real radio input, so
 * arrow keys and screen readers work. */
export const Choice = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
    ({className, children, ...props}, ref) => (
        <label
            className={cn(
                'flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border bg-card px-4 text-sm font-medium transition-colors hover:bg-secondary',
                'has-[:checked]:border-primary has-[:checked]:bg-accent has-[:checked]:font-semibold has-[:checked]:text-accent-foreground',
                'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                className
            )}
        >
            <input ref={ref} type="radio" className="sr-only" {...props}/>
            {children}
        </label>
    )
);
Choice.displayName = 'Choice';
