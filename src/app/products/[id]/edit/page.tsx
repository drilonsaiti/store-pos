'use client';

import {useParams, useRouter} from 'next/navigation';
import {AppShell} from '@/components/layout/app-shell';
import {ProductForm} from '@/components/products/product-form';
import {Skeleton} from '@/components/ui/skeleton';
import {useProduct, useUpdateProduct} from '@/hooks/use-products';
import {useProductCosts} from '@/hooks/use-product-costs';
import {useStaffRole} from '@/hooks/use-staff-role';
import {buildProductUpdate} from '@/lib/utils/product-update';
import type {Product, ProductInput} from '@/types/product';

export default function EditProductPage() {
    const {id} = useParams<{ id: string }>();
    const router = useRouter();
    const {data: product, isLoading: productLoading} = useProduct(id);
    const {isLoading: roleLoading} = useStaffRole();
    const {canSeeCosts, costOf, isLoading: costsLoading} = useProductCosts();
    const updateProduct = useUpdateProduct();
    // The form reads its starting values once, so wait until they are all known.
    const isLoading = productLoading || roleLoading || costsLoading;

    const handleSubmit = async (values: ProductInput, initial: Product | undefined) => {
        const changes = initial ? buildProductUpdate(initial, values) : {};
        if (Object.keys(changes).length > 0) {
            await updateProduct.mutateAsync({id, changes});
        }
        router.push(`/products/${id}`);
    };

    const cost = product ? costOf(product) : undefined;

    return (
        <AppShell title="Edit product">
            <div className="p-4 md:p-6">
                {isLoading && <Skeleton className="mx-auto h-96 w-full max-w-xl"/>}
                {!isLoading && product && (
                    <ProductForm
                        product={{...product, ...(cost === undefined ? {} : {purchasePrice: cost})}}
                        showCost={canSeeCosts}
                        onSubmit={handleSubmit}
                        submitLabel="Save changes"
                    />
                )}
            </div>
        </AppShell>
    );
}
