'use client';

import ProtectedRoute from '@/components/ProtectedRoute';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';

export default function TemporaryPage() {
    return (
        <ProtectedRoute>
            <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
                <PageHeader title="Rak Penempatan Sementara" />
                <EmptyState
                    className="rounded-lg border border-gray-200 bg-white"
                    title="Halaman ini belum tersedia"
                    description="Isi rak bisa dilihat di menu Stock, bagian Rak."
                />
            </div>
        </ProtectedRoute>
    );
}
