'use client';

import Link from 'next/link';
import ProtectedRoute from '@/components/ProtectedRoute';
import { PageHeader } from '@/components/ui/page-header';
import { useAuth } from '@/lib/auth/AuthContext';
import { formatRoleLabel } from '@/lib/access-control';

function SettingsContent() {
    const { user } = useAuth();

    if (!user) return null;

    return (
        <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6">
            <PageHeader title="Pengaturan" />

            <dl className="divide-y divide-gray-200 rounded-lg border border-gray-300 bg-white text-sm">
                <div className="grid gap-1 px-4 py-3 sm:grid-cols-[10rem_1fr]">
                    <dt className="text-gray-600">Akun</dt>
                    <dd className="text-gray-900">
                        {user.name} ({formatRoleLabel(user.role)}){' '}
                        <Link href="/profile" className="font-medium text-brand-700 hover:underline">
                            Lihat profil
                        </Link>
                    </dd>
                </div>
                <div className="grid gap-1 px-4 py-3 sm:grid-cols-[10rem_1fr]">
                    <dt className="text-gray-600">Sesi masuk</dt>
                    <dd className="text-gray-900">
                        Centang &ldquo;Ingat saya&rdquo; saat masuk supaya sesi tersimpan di perangkat ini.
                    </dd>
                </div>
            </dl>

            <p className="text-sm text-gray-600">
                Pengaturan lanjutan akan ditambahkan sesuai kebutuhan operasional.
            </p>
        </div>
    );
}

export default function SettingsPage() {
    return (
        <ProtectedRoute>
            <SettingsContent />
        </ProtectedRoute>
    );
}
