'use client';

import { useEffect, useState } from 'react';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Loader2, Pencil, Trash2 } from 'lucide-react';
import ProtectedRoute from '@/components/ProtectedRoute';
import Alert from '@/components/Alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/lib/toast';
import {
    createGrade,
    deleteGrade,
    getGrades,
    updateGrade,
    type Grade,
} from '@/lib/api';

const formSchema = z.object({
    code: z.string().min(1, 'Kode grading wajib diisi'),
    name: z.string().min(1, 'Nama grading wajib diisi'),
    type: z.enum(['BULU', 'WARNA', 'BENTUK']),
});

type FormValues = z.infer<typeof formSchema>;

const defaultValues: FormValues = {
    code: '',
    name: '',
    type: 'BULU',
};

function GradingContent() {
    const toast = useToast();
    const [grades, setGrades] = useState<Grade[]>([]);
    const [loading, setLoading] = useState(true);
    const [listError, setListError] = useState<string | null>(null);
    const [editingGrade, setEditingGrade] = useState<Grade | null>(null);

    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        mode: 'onSubmit',
        defaultValues,
    });


    const loadGrades = async () => {
        setLoading(true);
        setListError(null);

        try {
            const data = await getGrades();
            setGrades(data);
        } catch (err) {
            console.error('Failed to load grades:', err);
            setListError('Gagal memuat data grading. Coba lagi.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadGrades();
    }, []);

    const handleSubmit = async (values: FormValues) => {
        try {
            const payload = {
                code: values.code.trim(),
                name: values.name.trim(),
                type: values.type,
            };

            if (editingGrade) {
                await updateGrade(editingGrade.id, payload);
                toast.success('Grading berhasil diperbarui.');
            } else {
                await createGrade(payload);
                toast.success('Grading berhasil ditambahkan.');
            }

            setEditingGrade(null);
            form.reset(defaultValues);
            await loadGrades();
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Gagal menyimpan grading.';
            toast.error(message);
        }
    };

    const startEdit = (grade: Grade) => {
        setEditingGrade(grade);
        form.reset({
            code: grade.code,
            name: grade.name,
            type: (grade.type ?? 'BULU') as FormValues['type'],
        });
    };

    const cancelEdit = () => {
        setEditingGrade(null);
        form.reset(defaultValues);
    };

    const handleDelete = async (grade: Grade) => {
        const confirmed = window.confirm(`Hapus grading "${grade.code}"?`);
        if (!confirmed) {
            return;
        }

        try {
            await deleteGrade(grade.id);
            toast.success('Grading berhasil dihapus.');
            await loadGrades();
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Gagal menghapus grading.';
            toast.error(message);
        }
    };

    const groupedGrades = [
        {
            label: 'Grade Bulu',
            type: 'BULU',
            items: grades.filter((grade) => grade.type === 'BULU' || !grade.type),
        },
        {
            label: 'Grade Warna',
            type: 'WARNA',
            items: grades.filter((grade) => grade.type === 'WARNA'),
        },
        {
            label: 'Grade Bentuk',
            type: 'BENTUK',
            items: grades.filter((grade) => grade.type === 'BENTUK'),
        },
    ];

    return (
        <div className="px-4 py-6 sm:px-6">
            <div className="mx-auto max-w-5xl space-y-5">
                <div>
                    <h1 className="text-xl font-semibold text-gray-900">
                        {editingGrade ? 'Edit Grading' : 'Tambah Grading'}
                    </h1>
                    <p className="mt-1 max-w-2xl text-sm text-gray-700">
                        Daftar grade yang dipakai di pecah bon dan tarif.
                    </p>
                </div>

                <div className="rounded-lg border border-gray-300 bg-white p-4">
                    <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
                        <div className="grid gap-4 md:grid-cols-3">
                            <div className="space-y-2">
                                <Label>Kode Grading</Label>
                                <Input {...form.register('code')} />
                                {form.formState.errors.code && (
                                    <p className="text-xs text-red-600">{form.formState.errors.code.message}</p>
                                )}
                            </div>
                            <div className="space-y-2">
                                <Label>Nama Grading</Label>
                                <Input {...form.register('name')} />
                                {form.formState.errors.name && (
                                    <p className="text-xs text-red-600">{form.formState.errors.name.message}</p>
                                )}
                            </div>
                            <div className="space-y-2">
                                <Label>Jenis Grading</Label>
                                <Select
                                    value={form.watch('type')}
                                    onValueChange={(value) => form.setValue('type', value as FormValues['type'], { shouldValidate: true })}
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="BULU">Bulu</SelectItem>
                                        <SelectItem value="WARNA">Warna</SelectItem>
                                        <SelectItem value="BENTUK">Bentuk</SelectItem>
                                    </SelectContent>
                                </Select>
                                {form.formState.errors.type && (
                                    <p className="text-xs text-red-600">{form.formState.errors.type.message}</p>
                                )}
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            <Button type="submit" disabled={form.formState.isSubmitting}>
                                {form.formState.isSubmitting ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        Menyimpan...
                                    </>
                                ) : editingGrade ? (
                                    'Simpan Perubahan'
                                ) : (
                                    'Tambah Grading'
                                )}
                            </Button>
                            {editingGrade && (
                                <Button type="button" variant="outline" onClick={cancelEdit}>
                                    Batal
                                </Button>
                            )}
                        </div>
                    </form>
                </div>

                <div className="rounded-lg border border-gray-300 bg-white p-4">
                    <div className="flex items-center justify-between">
                        <h2 className="text-base font-semibold text-gray-900">Daftar Grading</h2>
                        <Button type="button" variant="outline" size="sm" onClick={loadGrades}>
                            Refresh
                        </Button>
                    </div>

                    {listError && (
                        <div className="mt-4">
                            <Alert variant="error">{listError}</Alert>
                        </div>
                    )}

                    {loading ? (
                        <div className="flex items-center gap-2 py-6 text-sm text-gray-600">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Memuat grading...
                        </div>
                    ) : grades.length === 0 ? (
                        <p className="py-6 text-sm text-gray-500">Belum ada data grading.</p>
                    ) : (
                        <div className="mt-4 grid items-start gap-6 lg:grid-cols-3">
                            {groupedGrades.map((group) =>
                                group.items.length === 0 ? null : (
                                    <div key={group.type} className="min-w-0">
                                        <h3 className="border-b border-gray-200 pb-2 text-sm font-semibold text-gray-900">
                                            {group.label}{' '}
                                            <span className="font-normal text-gray-600">({group.items.length})</span>
                                        </h3>
                                        <div className="max-h-[480px] overflow-auto">
                                            <table className="w-full text-sm">
                                                <thead className="sticky top-0 z-10 bg-thead">
                                                    <tr className="border-b border-gray-200 text-left text-gray-700">
                                                        <th className="py-2 pr-3 text-xs font-medium">Kode</th>
                                                        <th className="py-2 pr-3 text-xs font-medium">Nama</th>
                                                        <th className="py-2 text-right text-xs font-medium">Aksi</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {group.items.map((grade) => (
                                                        <tr
                                                            key={grade.id}
                                                            className="border-b border-gray-200 hover:bg-brand-50"
                                                        >
                                                            <td className="py-1 pr-3 font-medium text-gray-900">{grade.code}</td>
                                                            <td className="py-1 pr-3 text-gray-700">{grade.name}</td>
                                                            <td className="py-1 text-right">
                                                                <div className="flex justify-end gap-1">
                                                                    <Button
                                                                        type="button"
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        onClick={() => startEdit(grade)}
                                                                        className="h-9 w-9 p-0"
                                                                        title="Edit"
                                                                        aria-label={`Edit ${grade.code}`}
                                                                    >
                                                                        <Pencil className="h-4 w-4" />
                                                                    </Button>
                                                                    <Button
                                                                        type="button"
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        onClick={() => handleDelete(grade)}
                                                                        className="h-9 w-9 p-0 text-red-700 hover:bg-red-50"
                                                                        title="Hapus"
                                                                        aria-label={`Hapus ${grade.code}`}
                                                                    >
                                                                        <Trash2 className="h-4 w-4" />
                                                                    </Button>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

export default function GradingPage() {
    return (
        <ProtectedRoute>
            <GradingContent />
        </ProtectedRoute>
    );
}
