'use client';

import {PackageSearch, X} from 'lucide-react';
import {Button} from '@/components/ui/button';

interface Props {
    barcode: string;
    onCreateProduct: () => void;
    onSearchManually: () => void;
    onScanAgain: () => void;
    onClose: () => void;
}

export function BarcodeNotFound({barcode, onCreateProduct, onSearchManually, onScanAgain, onClose}: Props) {
    return (
        <div role="alert" className="relative rounded-lg border border-warning/40 bg-card p-4 pr-12">
            <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-1 top-1"
                onClick={onClose}
                aria-label="Dismiss"
            >
                <X className="h-4 w-4"/>
            </Button>
            <p className="flex items-center gap-2 font-semibold">
                <PackageSearch className="h-5 w-5 shrink-0 text-warning" aria-hidden="true"/>
                No product with this barcode
            </p>
            <p className="tabular mt-1 break-all text-sm text-muted-foreground">{barcode}</p>
            <div className="mt-3 flex flex-wrap gap-2">
                <Button onClick={onCreateProduct}>Add product</Button>
                <Button variant="outline" onClick={onSearchManually}>Search by name</Button>
                <Button variant="outline" onClick={onScanAgain}>Scan again</Button>
            </div>
        </div>
    );
}
