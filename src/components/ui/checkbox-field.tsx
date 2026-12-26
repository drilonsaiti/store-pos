import * as React from 'react';
import {cn} from '@/lib/utils/cn';

/** A checkbox whose whole row can be tapped. */
export const CheckboxField = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
    ({className, children, ...props}, ref) => (
        <label className={cn('flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium', className)}>
            <input ref={ref} type="checkbox" className="h-5 w-5 shrink-0 accent-primary" {...props}/>
            {children}
        </label>
    )
);
CheckboxField.displayName = 'CheckboxField';
