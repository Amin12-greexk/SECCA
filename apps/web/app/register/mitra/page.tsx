'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { registerMitra } from '@/lib/api';
import { useAuth } from '@/lib/auth/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/lib/toast';

type FormState = {
    pinKaryawan: string;
    name: string;
    email: string;
    phone: string;
    password: string;
};

const initialForm: FormState = {
    pinKaryawan: '',
    name: '',
    email: '',
    phone: '',
    password: '',
};

export default function RegisterMitraPage() {
    const router = useRouter();
    const toast = useToast();
    const { isAuthenticated } = useAuth();
    const [submitting, setSubmitting] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [form, setForm] = useState<FormState>(initialForm);

    useEffect(() => {
        if (isAuthenticated) {
            router.replace('/mitra/board');
        }
    }, [isAuthenticated, router]);

    const updateField = (key: keyof FormState, value: string) => {
        setForm((prev) => ({ ...prev, [key]: value }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (submitting) return;

        const pinKaryawan = form.pinKaryawan.replace(/\D/g, '').slice(0, 6);
        const name = form.name.trim();
        const email = form.email.trim().toLowerCase();
        const phone = form.phone.trim();
        const password = form.password;

        if (!pinKaryawan || !name || !email || !phone || !password) {
            toast.error('Lengkapi semua field pendaftaran.');
            return;
        }
        if (pinKaryawan.length < 3 || pinKaryawan.length > 6) {
            toast.error('PIN harus 3-6 digit angka.');
            return;
        }

        setSubmitting(true);
        try {
            const result = await registerMitra({
                pinKaryawan,
                name,
                email,
                phone,
                password,
            });

            localStorage.setItem('token', result.token);
            localStorage.setItem('user', JSON.stringify(result.user));
            sessionStorage.removeItem('token');
            sessionStorage.removeItem('user');

            toast.success('Pendaftaran berhasil. Mengarahkan ke dashboard mitra...');
            window.location.assign('/mitra/board');
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Pendaftaran gagal.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="flex min-h-[100dvh] items-center justify-center bg-gray-50 px-4 py-10">
            <div className="w-full max-w-sm animate-fade-in rounded-lg border border-gray-200 bg-white p-5">
                <h1 className="text-xl font-semibold text-gray-900">Pendaftaran Mitra</h1>
                <p className="mt-1 text-sm text-gray-600">
                    Pakai PIN yang sama dengan mesin finger (3-6 digit).
                </p>

                <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
                    <div className="space-y-2">
                        <Label htmlFor="pin">
                            PIN Karyawan / Mitra
                        </Label>
                        <Input
                            id="pin"
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={form.pinKaryawan}
                            onChange={(e) =>
                                updateField('pinKaryawan', e.target.value.replace(/\D/g, '').slice(0, 6))
                            }
                            className="h-11 text-base"
                            disabled={submitting}
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="name">
                            Nama Lengkap
                        </Label>
                        <Input
                            id="name"
                            type="text"
                            value={form.name}
                            onChange={(e) => updateField('name', e.target.value)}
                            className="h-11 text-base"
                            disabled={submitting}
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="email">
                            Email
                        </Label>
                        <Input
                            id="email"
                            type="email"
                            value={form.email}
                            onChange={(e) => updateField('email', e.target.value)}
                            className="h-11 text-base"
                            disabled={submitting}
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="phone">
                            Nomor WhatsApp
                        </Label>
                        <Input
                            id="phone"
                            type="tel"
                            value={form.phone}
                            onChange={(e) => updateField('phone', e.target.value)}
                            className="h-11 text-base"
                            disabled={submitting}
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="password">
                            Password
                        </Label>
                        <div className="relative">
                            <Input
                                id="password"
                                type={showPassword ? 'text' : 'password'}
                                value={form.password}
                                onChange={(e) => updateField('password', e.target.value)}
                                className="h-11 pr-28 text-base"
                                disabled={submitting}
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword((prev) => !prev)}
                                className="absolute inset-y-0 right-0 px-3 text-sm font-medium text-gray-600 hover:text-gray-900"
                                disabled={submitting}
                            >
                                {showPassword ? 'Sembunyikan' : 'Lihat'}
                            </button>
                        </div>
                    </div>

                    <Button
                        type="submit"
                        disabled={submitting}
                        className="h-11 w-full text-base"
                    >
                        {submitting ? 'Memproses...' : 'Daftar & Masuk'}
                    </Button>
                </form>

                <p className="mt-5 text-center text-sm text-gray-600">
                    Sudah punya akun?{' '}
                    <Link href="/login" className="font-semibold text-brand-700 hover:text-brand-800">
                        Masuk di sini
                    </Link>
                </p>
            </div>
        </div>
    );
}
