'use client';

import { useState } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/ui/page-header';
import { useAuth } from '@/lib/auth/AuthContext';
import { formatRoleLabel } from '@/lib/access-control';
import { changePassword } from '@/lib/api';
import { useToast } from '@/lib/toast';

function ProfileContent() {
    const { user } = useAuth();
    const toast = useToast();
    const [passwordForm, setPasswordForm] = useState({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
    });
    const [savingPassword, setSavingPassword] = useState(false);

    if (!user) return null;

    const handleChangePassword = async (event: React.FormEvent) => {
        event.preventDefault();
        if (savingPassword) return;

        const { currentPassword, newPassword, confirmPassword } = passwordForm;
        if (!currentPassword || !newPassword || !confirmPassword) {
            toast.error('Lengkapi semua field password.');
            return;
        }
        if (newPassword.length < 6) {
            toast.error('Password baru minimal 6 karakter.');
            return;
        }
        if (newPassword !== confirmPassword) {
            toast.error('Konfirmasi password tidak sama.');
            return;
        }

        setSavingPassword(true);
        try {
            await changePassword({
                currentPassword,
                newPassword,
            });
            toast.success('Password berhasil diperbarui.');
            setPasswordForm({
                currentPassword: '',
                newPassword: '',
                confirmPassword: '',
            });
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Gagal mengubah password.');
        } finally {
            setSavingPassword(false);
        }
    };

    const details: Array<[string, string]> = [
        ['Nama', user.name],
        ['Email', user.email],
        ['Role', formatRoleLabel(user.role)],
        ['PIN Mitra', user.pin ?? '-'],
        ['Nomor WhatsApp', user.phone ?? '-'],
        ['User ID', user.id],
    ];
    const passwordFields = [
        { key: 'currentPassword', label: 'Password saat ini', autoComplete: 'current-password' },
        { key: 'newPassword', label: 'Password baru', autoComplete: 'new-password' },
        { key: 'confirmPassword', label: 'Ulangi password baru', autoComplete: 'new-password' },
    ] as const;

    return (
        <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6">
            <PageHeader title="Profil Saya" />

            <dl className="divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white text-sm">
                {details.map(([label, value]) => (
                    <div key={label} className="grid gap-1 px-4 py-3 sm:grid-cols-[10rem_1fr]">
                        <dt className="text-gray-600">{label}</dt>
                        <dd className="break-words text-gray-900">{value}</dd>
                    </div>
                ))}
            </dl>

            <form onSubmit={handleChangePassword} className="rounded-lg border border-gray-200 bg-white p-4">
                <h2 className="text-base font-semibold text-gray-900">Ganti password</h2>
                <p className="mt-1 text-sm text-gray-600">Minimal 6 karakter.</p>
                <div className="mt-4 max-w-sm space-y-4">
                    {passwordFields.map((field) => (
                        <div key={field.key}>
                            <Label htmlFor={field.key} className="mb-1.5 block">{field.label}</Label>
                            <Input
                                id={field.key}
                                type="password"
                                autoComplete={field.autoComplete}
                                value={passwordForm[field.key]}
                                onChange={(event) =>
                                    setPasswordForm((prev) => ({ ...prev, [field.key]: event.target.value }))
                                }
                            />
                        </div>
                    ))}
                    <Button type="submit" disabled={savingPassword}>
                        {savingPassword ? 'Menyimpan...' : 'Simpan password'}
                    </Button>
                </div>
            </form>
        </div>
    );
}

export default function ProfilePage() {
    return (
        <ProtectedRoute>
            <ProfileContent />
        </ProtectedRoute>
    );
}
