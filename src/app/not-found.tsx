import Link from 'next/link';
import {PackageSearch} from 'lucide-react';
import {Button} from '@/components/ui/button';

export default function NotFound() {
    return (
        <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
            <PackageSearch className="h-9 w-9 text-muted-foreground" strokeWidth={1.5} aria-hidden="true"/>
            <div>
                <h1 className="text-lg font-semibold">Page not found</h1>
                <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                    That page doesn&apos;t exist or may have moved.
                </p>
            </div>
            <Button asChild>
                <Link href="/">Go to dashboard</Link>
            </Button>
        </div>
    );
}
