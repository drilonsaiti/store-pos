import type {LucideIcon} from 'lucide-react';
import {cn} from '@/lib/utils/cn';

interface Props {
    icon: LucideIcon;
    title: string;
    description: string;
    action?: React.ReactNode;
    className?: string;
}

export function EmptyState({icon: Icon, title, description, action, className}: Props) {
    return (
        <div
            className={cn('flex flex-col items-center justify-center gap-3 px-4 py-14 text-center', className)}>
            <Icon className="h-8 w-8 text-muted-foreground" strokeWidth={1.5} aria-hidden="true"/>
            <div className="max-w-xs">
                <p className="text-base font-semibold">{title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{description}</p>
            </div>
            {action}
        </div>
    );
}
