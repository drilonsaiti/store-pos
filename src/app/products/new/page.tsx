'use client';

import {Suspense} from 'react';
import {useRouter, useSearchParams} from 'next/navigation';
import {AppShell} from '@/components/layout/app-shell';
import {ProductForm} from '@/components/products/product-form';
import {useCreateProduct} from '@/hooks/use-products';
import {useProductCosts} from '@/hooks/use-product-costs';
import {useStaffRole} from '@/hooks/use-staff-role';
import {Skeleton} from '@/components/ui/skeleton';
import type {Product, ProductInput} from '@/types/product';

function NewProductForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const createProduct = useCreateProduct();
    const {isLoading: roleLoading} = useStaffRole();
    const {canSeeCosts} = useProductCosts();
    const prefillBarcode = searchParams.get('barcode') ?? undefined;

    const handleSubmit = async (values: ProductInput) => {
        await createProduct.mutateAsync(values);
        router.push('/products');
    };

    const prefillProduct = prefillBarcode ? ({barCode: prefillBarcode} as Product) : undefined;

    if (roleLoading) return <Skeleton className="mx-auto h-96 w-full max-w-xl"/>;

    return (
        <ProductForm
            {...(prefillProduct ? {product: prefillProduct} : {})}
            showCost={canSeeCosts}
            onSubmit={handleSubmit}
            submitLabel="Add product"
        />
    );
}

export default function NewProductPage() {
    return (
        <AppShell title="Add product">
            <div className="p-4 md:p-6">
                <Suspense fallback={null}>
                    <NewProductForm/>
                </Suspense>
            </div>
        </AppShell>
    );
}