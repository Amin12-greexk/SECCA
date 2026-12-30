'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { useAuth } from '@/lib/auth/AuthContext';
import { Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Alert from '@/components/Alert';
import { getDefaultAuthorizedPath } from '@/lib/access-control';

export default function LoginPage() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [rememberMe, setRememberMe] = useState(true);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const { login, isAuthenticated, user } = useAuth();
    const router = useRouter();

    // Redirect if already authenticated
    useEffect(() => {
        if (isAuthenticated) {
            router.push(getDefaultAuthorizedPath(user));
        }
    }, [isAuthenticated, router, user]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        // Validation
        if (!email.trim() || !password.trim()) {
            setError('Email dan password harus diisi');
            return;
        }

        setLoading(true);

        try {
            await login(email, password, rememberMe);
            // Redirect handled by AuthContext
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Login gagal';
            setError(errorMessage);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="flex min-h-[100dvh] items-center justify-center bg-gray-50 px-4 py-10">
            <div className="w-full max-w-sm animate-fade-in">
                <div className="mb-6 flex items-center gap-3">
                    <Image
                        src="/Assets/Logo-secca.png"
                        alt=""
                        width={44}
                        height={44}
                        className="h-11 w-11 object-contain"
                        priority
                    />
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900">Masuk ke SECCA</h1>
                        <p className="text-sm text-gray-600">Untuk staf dan mitra terdaftar</p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-gray-200 bg-white p-5">
                    <div>
                        <Label htmlFor="email" className="mb-1.5 block">Email</Label>
                        <Input
                            type="email"
                            id="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            autoComplete="username"
                            className="h-11 text-base"
                            required
                            disabled={loading}
                        />
                    </div>

                    <div>
                        <Label htmlFor="password" className="mb-1.5 block">Password</Label>
                        <div className="relative">
                            <Input
                                type={showPassword ? 'text' : 'password'}
                                id="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                autoComplete="current-password"
                                className="h-11 pr-12 text-base"
                                required
                                disabled={loading}
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-md text-gray-500 hover:text-gray-800"
                                disabled={loading}
                            >
                                {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                            </button>
                        </div>
                    </div>

                    <label className="flex min-h-6 cursor-pointer items-center gap-2 text-sm text-gray-700">
                        <input
                            type="checkbox"
                            checked={rememberMe}
                            onChange={(e) => setRememberMe(e.target.checked)}
                            disabled={loading}
                            className="h-4 w-4 accent-brand-700"
                        />
                        Ingat saya
                    </label>

                    {error && (
                        <Alert variant="error" dismissible onDismiss={() => setError(null)}>
                            {error}
                        </Alert>
                    )}

                    <Button type="submit" disabled={loading} className="h-11 w-full text-base">
                        {loading ? 'Memproses...' : 'Masuk'}
                    </Button>
                </form>

                <div className="mt-4 space-y-1.5 text-sm text-gray-600">
                    <p>
                        Belum punya akun mitra?{' '}
                        <Link href="/register/mitra" className="font-medium text-brand-700 hover:underline">
                            Daftar di sini
                        </Link>
                    </p>
                    <p>Lupa password? Minta admin mereset.</p>
                </div>
            </div>
        </div>
    );
}
