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
import { useToast } from '@/lib/toast';
import {
    createSupplier,
    deleteSupplier,
    getSuppliers,
    updateSupplier,
    type Supplier,
} from '@/lib/api';

const formSchema = z.object({
    name: z.string().min(1, 'Nama supplier wajib diisi'),
    code: z.string().optional(),
    phone: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

const defaultValues: FormValues = {
    name: '',
    code: '',
    phone: '',
};

const normalizeOptional = (value?: string) => {
    const trimmed = value?.trim();
    return trimmed ? trimmed : null;
};

function SupplierContent() {
    const toast = useToast();
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [loading, setLoading] = useState(true);
    const [listError, setListError] = useState<string | null>(null);
    const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);

    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        mode: 'onSubmit',
        defaultValues,
    });


    const loadSuppliers = async () => {
        setLoading(true);
        setListError(null);

        try {
            const data = await getSuppliers();
            setSuppliers(data);
        } catch (err) {
            console.error('Failed to load suppliers:', err);
            setListError('Gagal memuat supplier. Coba lagi.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadSuppliers();
    }, []);

    const handleSubmit = async (values: FormValues) => {
        try {
            const payload = {
                name: values.name.trim(),
                code: normalizeOptional(values.code),
                phone: normalizeOptional(values.phone),
            };

            if (editingSupplier) {
                await updateSupplier(editingSupplier.id, payload);
                toast.success('Supplier berhasil diperbarui.');
            } else {
                await createSupplier(payload);
                toast.success('Supplier berhasil ditambahkan.');
            }

            setEditingSupplier(null);
            form.reset(defaultValues);
            await loadSuppliers();
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Gagal menyimpan supplier.';
            toast.error(message);
        }
    };

    const startEdit = (supplier: Supplier) => {
        setEditingSupplier(supplier);
        form.reset({
            name: supplier.name,
            code: supplier.code ?? '',
            phone: supplier.phone ?? '',
        });
    };

    const cancelEdit = () => {
        setEditingSupplier(null);
        form.reset(defaultValues);
    };

    const handleDelete = async (supplier: Supplier) => {
        const confirmed = window.confirm(`Hapus supplier "${supplier.name}"?`);
        if (!confirmed) {
            return;
        }

        try {
            await deleteSupplier(supplier.id);
            toast.success('Supplier berhasil dihapus.');
            await loadSuppliers();
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Gagal menghapus supplier.';
            toast.error(message);
        }
    };

    return (
        <div className="px-4 py-6 sm:px-6">
            <div className="mx-auto max-w-5xl space-y-5">
                <div>
                    <h1 className="text-xl font-semibold text-gray-900">
                        {editingSupplier ? 'Edit Supplier' : 'Tambah Supplier'}
                    </h1>
                    <p className="mt-1 max-w-2xl text-sm text-gray-700">
                        Supplier yang bisa dipilih saat terima baku.
                    </p>
                </div>

                <div className="rounded-lg border border-gray-300 bg-white p-4">
                    <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
                        <div className="grid gap-4 md:grid-cols-3">
                            <div className="space-y-2">
                                <Label>Nama Supplier</Label>
                                <Input {...form.register('name')} />
                                {form.formState.errors.name && (
                                    <p className="text-xs text-red-600">{form.formState.errors.name.message}</p>
                                )}
                            </div>
                            <div className="space-y-2">
                                <Label>Kode (opsional)</Label>
                                <Input {...form.register('code')} />
                            </div>
                            <div className="space-y-2">
                                <Label>Telepon (opsional)</Label>
                                <Input {...form.register('phone')} />
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            <Button type="submit" disabled={form.formState.isSubmitting}>
                                {form.formState.isSubmitting ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        Menyimpan...
                                    </>
                                ) : editingSupplier ? (
                                    'Simpan Perubahan'
                                ) : (
                                    'Tambah Supplier'
                                )}
                            </Button>
                            {editingSupplier && (
                                <Button type="button" variant="outline" onClick={cancelEdit}>
                                    Batal
                                </Button>
                            )}
                        </div>
                    </form>
                </div>

                <div className="rounded-lg border border-gray-300 bg-white p-4">
                    <div className="flex items-center justify-between">
                        <h2 className="text-base font-semibold text-gray-900">Daftar Supplier</h2>
                        <Button type="button" variant="outline" size="sm" onClick={loadSuppliers}>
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
                            Memuat supplier...
                        </div>
                    ) : suppliers.length === 0 ? (
                        <p className="py-6 text-sm text-gray-500">Belum ada data supplier.</p>
                    ) : (
                        <div className="mt-4 overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-gray-200 text-left text-xs text-gray-700">
                                        <th className="py-3 pr-4 font-medium">Nama</th>
                                        <th className="py-3 pr-4 font-medium">Kode</th>
                                        <th className="hidden py-3 pr-4 font-medium sm:table-cell">Telepon</th>
                                        <th className="py-3 text-right font-medium">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {suppliers.map((supplier) => {
                                        return (
                                            <tr key={supplier.id} className="border-b border-gray-200">
                                                <td className="py-3 pr-4 font-medium text-gray-900">
                                                    {supplier.name}
                                                    <span className="block text-xs font-normal text-gray-600 sm:hidden">
                                                        {supplier.phone ?? '-'}
                                                    </span>
                                                </td>
                                                <td className="py-3 pr-4 text-gray-700">{supplier.code ?? '-'}</td>
                                                <td className="hidden py-3 pr-4 text-gray-700 sm:table-cell">{supplier.phone ?? '-'}</td>
                                                <td className="py-3 text-right">
                                                    <div className="flex justify-end gap-2">
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            aria-label={`Edit ${supplier.name}`}
                                                            onClick={() => startEdit(supplier)}
                                                        >
                                                            <Pencil className="h-4 w-4" />
                                                            <span className="hidden sm:inline">Edit</span>
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            variant="destructive-outline"
                                                            aria-label={`Hapus ${supplier.name}`}
                                                            size="sm"
                                                            onClick={() => handleDelete(supplier)}
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                            <span className="hidden sm:inline">Hapus</span>
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

export default function SupplierPage() {
    return (
        <ProtectedRoute>
            <SupplierContent />
        </ProtectedRoute>
    );
}

