'use client';

import {useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import {LoaderCircle} from 'lucide-react';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Button} from '@/components/ui/button';
import {useAuth} from '@/components/auth/auth-provider';
import {signIn, signUp} from '@/lib/firebase/auth/auth';
import {toast} from 'sonner';

const SIGNUP_ENABLED = process.env.NEXT_PUBLIC_ALLOW_SIGNUP === 'true';

export default function LoginPage() {
    const router = useRouter();
    const {user, loading: authLoading} = useAuth();
    const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!authLoading && user) router.replace('/');
    }, [authLoading, user, router]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            if (mode === 'sign-in') {
                await signIn(email, password);
            } else if (SIGNUP_ENABLED) {
                await signUp(email, password);
            } else {
                throw new Error('Sign-up is currently disabled.');
            }
            router.replace('/');
        } catch (error) {
            const code = (error as { code?: string })?.code ?? '';
            const message =
                code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found'
                    ? 'Incorrect email or password.'
                    : code === 'auth/email-already-in-use'
                        ? 'An account with this email already exists.'
                        : code === 'auth/weak-password'
                            ? 'Password must be at least 6 characters.'
                            : 'Could not sign in. Check your connection and try again.';
            toast.error(message);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <main className="flex min-h-dvh items-center justify-center p-4">
            <div className="w-full max-w-sm">
                {/* A shelf label, like the ones on the products in the store. */}
                <div className="flex items-end justify-between gap-4 rounded-t-lg bg-tag px-5 pb-4 pt-5 text-tag-foreground">
                    <p className="price text-[2.5rem] font-extrabold leading-[0.95]">Store<br/>Console</p>
                    <svg viewBox="0 0 62 40" className="mb-1 h-12 shrink-0" fill="currentColor" aria-hidden="true">
                        {[[0, 3], [5, 1.5], [9, 5], [16, 1.5], [20, 3], [26, 1.5], [29.5, 1.5], [33, 5], [41, 3], [46, 1.5], [50, 1.5], [54, 3], [59, 3]].map(([x, width]) => (
                            <rect key={x} x={x} width={width} height="40"/>
                        ))}
                    </svg>
                </div>
                <div className="rounded-b-lg border border-t-0 bg-card p-5">
                    <h1 className="mb-4 text-lg font-semibold">
                        {mode === 'sign-in' ? 'Sign in' : 'Create your account'}
                    </h1>
                    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor="email">Email</Label>
                            <Input
                                id="email"
                                type="email"
                                autoComplete="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                            />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor="password">Password</Label>
                            <Input
                                id="password"
                                type="password"
                                autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
                                required
                                minLength={6}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                        </div>
                        <Button type="submit" size="lg" disabled={submitting}>
                            {submitting && <LoaderCircle className="h-4 w-4 animate-spin"/>}
                            {mode === 'sign-in' ? 'Sign in' : 'Create account'}
                        </Button>
                    </form>
                    {SIGNUP_ENABLED && (
                        <button
                            type="button"
                            onClick={() => setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in')}
                            className="mt-2 min-h-11 w-full rounded-md text-center text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            {mode === 'sign-in' ? "Don't have an account? Create one" : 'Already have an account? Sign in'}
                        </button>
                    )}
                </div>
            </div>
        </main>
    );
}
