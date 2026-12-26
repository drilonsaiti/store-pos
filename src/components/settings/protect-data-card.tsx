'use client';

import {useMutation, useQueryClient} from '@tanstack/react-query';
import {ShieldAlert} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {useProducts} from '@/hooks/use-products';
import {useEmployees} from '@/hooks/use-employees';
import {useStaffRole} from '@/hooks/use-staff-role';
import {protectSensitiveData} from '@/lib/firebase/protect-data';
import {hasReadablePin} from '@/lib/utils/pin';

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

/** One-time step after updating from an older version. Shown to owners only,
 * and only while there is still something to move. */
export function ProtectDataCard() {
    const {role} = useStaffRole();
    const {data: products = []} = useProducts();
    const {data: employees = []} = useEmployees();
    const queryClient = useQueryClient();

    const costs = products.filter((p) => p.purchasePrice !== undefined).length;
    const pins = employees.filter(hasReadablePin).length;

    const protect = useMutation({
        mutationFn: protectSensitiveData,
        onSuccess: () => toast.success('Cost prices and PINs are now protected'),
        onError: (error) =>
            toast.error(
                (error as {code?: string})?.code === 'PERMISSION_DENIED'
                    ? 'The database refused this. Deploy the new database rules first.'
                    : 'Could not finish. Nothing was lost; check your connection and try again.'
            ),
        onSettled: () => {
            queryClient.invalidateQueries({queryKey: ['product-costs']});
            queryClient.invalidateQueries({queryKey: ['employees']});
        },
    });

    if (role !== 'owner' || costs + pins === 0) return null;

    const found = [costs && count(costs, 'cost price'), pins && count(pins, 'employee PIN')].filter(Boolean);

    return (
        <Card className="border-warning">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-warning" aria-hidden="true"/>
                    Protect cost prices and PINs
                </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-start gap-3 pt-0 text-sm">
                <p className="max-w-prose text-muted-foreground">
                    An earlier version saved {found.join(' and ')} where every staff account can read them. Move
                    them so only owners see costs and nobody can read PINs. Update the app on every register
                    first.
                </p>
                <Button onClick={() => protect.mutate()} disabled={protect.isPending}>
                    {protect.isPending ? 'Moving…' : 'Move them now'}
                </Button>
            </CardContent>
        </Card>
    );
}
