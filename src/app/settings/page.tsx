'use client';

import {useState, useSyncExternalStore} from 'react';
import Link from 'next/link';
import {useTheme} from 'next-themes';
import {ChevronRight, FileBarChart, UsersRound} from 'lucide-react';
import {AppShell} from '@/components/layout/app-shell';
import {ProtectDataCard} from '@/components/settings/protect-data-card';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Choice} from '@/components/ui/choice';
import {Input} from '@/components/ui/input';
import {useCameraPermission} from '@/hooks/use-camera-permission';
import {useCurrency} from '@/hooks/use-currency';
import {useLowStockThreshold} from '@/hooks/use-low-stock-threshold';
import {useScannerEnginePreference} from '@/hooks/use-scanner-engine-preference';
import {SCANNER_ENGINE_OPTIONS} from '@/lib/scanner/registry';
import {SUPPORTED_CURRENCIES} from '@/lib/utils/currency';

const THEMES = [
    {value: 'light', label: 'Light'},
    {value: 'dark', label: 'Dark'},
    {value: 'system', label: 'System'},
] as const;

const CAMERA_STATUS: Record<string, {label: string; help: string; variant: 'success' | 'destructive' | 'secondary'}> = {
    granted: {label: 'Allowed', help: 'Scanning with the camera won’t ask again on this device.', variant: 'success'},
    denied: {label: 'Blocked', help: 'Allow the camera for this site in the browser’s settings.', variant: 'destructive'},
    prompt: {label: 'Not asked yet', help: 'The browser asks the first time you scan.', variant: 'secondary'},
    unknown: {label: 'Unknown', help: 'This browser, usually Safari, doesn’t say in advance.', variant: 'secondary'},
};

export default function SettingsPage() {
    const {theme, setTheme} = useTheme();
    const mounted = useSyncExternalStore(
        () => () => {},
        () => true,
        () => false,
    );
    const {threshold, setThreshold} = useLowStockThreshold();
    const [draft, setDraft] = useState(() => String(threshold));
    const {currency, setCurrency} = useCurrency();
    const cameraPermission = useCameraPermission();
    const camera = CAMERA_STATUS[cameraPermission];
    const {engine: scannerEngine, setEngine: setScannerEngine} = useScannerEnginePreference();

    return (
        <AppShell title="Settings">
            <div className="mx-auto flex max-w-4xl flex-col gap-4 p-4 md:p-6">
                <ProtectDataCard/>

                <nav aria-label="Store" className="grid gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2">
                    <SettingsLink href="/settings/employees" icon={UsersRound} title="Employees"
                                  description="Who can be picked as cashier, and their PINs"/>
                    <SettingsLink href="/reports/end-of-day" icon={FileBarChart} title="End of day report"
                                  description="Revenue and sales per employee for a day"/>
                </nav>

                <div className="divide-y rounded-lg border bg-card">
                    <Setting title="Appearance" description="For this device only.">
                        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Appearance">
                            {THEMES.map((t) => (
                                <Choice key={t.value} name="theme" value={t.value} className="px-2"
                                        checked={mounted && theme === t.value} onChange={() => setTheme(t.value)}>
                                    {t.label}
                                </Choice>
                            ))}
                        </div>
                    </Setting>

                    <Setting title="Currency" description="Changes how prices are shown. It doesn’t convert them.">
                        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Currency">
                            {SUPPORTED_CURRENCIES.map((code) => (
                                <Choice key={code} name="currency" value={code} className="px-2"
                                        checked={currency === code} onChange={() => setCurrency(code)}>
                                    {code}
                                </Choice>
                            ))}
                        </div>
                    </Setting>

                    <Setting
                        title="Low stock"
                        description="Products with this many units or fewer are marked as low stock."
                    >
                        <form
                            className="flex gap-2"
                            onSubmit={(e) => {
                                e.preventDefault();
                                if (draft.trim() !== '') setThreshold(Number(draft));
                            }}
                        >
                            <Input
                                type="number"
                                inputMode="numeric"
                                min={0}
                                step={1}
                                value={draft}
                                onChange={(e) => setDraft(e.target.value)}
                                aria-label="Low stock limit, in units"
                                className="tabular max-w-28"
                            />
                            <Button type="submit" variant="outline"
                                    disabled={Number(draft) === threshold || draft.trim() === ''}>
                                Save
                            </Button>
                        </form>
                    </Setting>

                    <Setting
                        title="Camera"
                        description="The browser remembers this per web address, so always open the store at the same one."
                    >
                        <p className="text-sm">
                            {camera && <Badge variant={camera.variant} className="mr-2">{camera.label}</Badge>}
                            {camera?.help}
                        </p>
                    </Setting>

                    <Setting
                        title="Barcode reader"
                        description="Try another one if the camera often misses the barcodes on your products."
                    >
                        <div className="flex flex-col gap-2" role="radiogroup" aria-label="Barcode reader">
                            {SCANNER_ENGINE_OPTIONS.map((opt) => (
                                <Choice key={opt.id} name="scanner-engine" value={opt.id}
                                        className="h-auto min-h-11 justify-start py-2 text-left"
                                        checked={scannerEngine === opt.id} onChange={() => setScannerEngine(opt.id)}>
                                    {opt.label}
                                </Choice>
                            ))}
                        </div>
                    </Setting>
                </div>
            </div>
        </AppShell>
    );
}

function Setting({title, description, children}: {title: string; description: string; children: React.ReactNode}) {
    return (
        <section className="grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:gap-8 md:p-5">
            <div>
                <h2 className="font-semibold">{title}</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
            </div>
            <div className="min-w-0 md:self-center">{children}</div>
        </section>
    );
}

function SettingsLink({href, icon: Icon, title, description}: {
    href: string;
    icon: typeof UsersRound;
    title: string;
    description: string;
}) {
    return (
        <Link href={href} className="flex items-center gap-3 bg-card p-4 transition-colors hover:bg-secondary md:px-5">
            <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true"/>
            <span className="min-w-0 flex-1">
                <span className="block font-semibold">{title}</span>
                <span className="block text-sm text-muted-foreground">{description}</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true"/>
        </Link>
    );
}
