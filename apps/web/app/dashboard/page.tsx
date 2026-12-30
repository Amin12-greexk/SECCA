'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/lib/auth/AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import { useToast } from '@/lib/toast';
import Link from 'next/link';
import { ChevronRight, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { StatStrip } from '@/components/ui/stat-strip';
import { getWorkerWeeklyStats, type WorkerWeeklyStatsResponse } from '@/lib/api';
import ManagerAnalytics from './components/ManagerAnalytics';
import TrainerAnalytics from './components/TrainerAnalytics';

function DashboardContent() {
    const { user, hasModuleAccess } = useAuth();
    const toast = useToast();
    const [weeklyStats, setWeeklyStats] = useState<WorkerWeeklyStatsResponse | null>(null);
    const [statsLoading, setStatsLoading] = useState(false);

    const loadWeeklyStats = async (workerId: string) => {
        setStatsLoading(true);
        try {
            const data = await getWorkerWeeklyStats(workerId, 6);
            setWeeklyStats(data);
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Gagal memuat statistik.');
        } finally {
            setStatsLoading(false);
        }
    };

    const userRole = user?.role?.toLowerCase() ?? '';

    useEffect(() => {
        if (!user || userRole !== 'mitra') return;
        if (!user.workerId) return;
        loadWeeklyStats(user.workerId);
    }, [user, userRole]);

    const getRoleWelcomeMessage = (role: string) => {
        switch (role.toLowerCase()) {
            case 'baku':
                return 'Catat dan pantau penerimaan bahan baku';
            case 'mitra':
                return 'Hasil pengerjaan enam minggu terakhir';
            case 'koreksi':
                return 'Data koreksi sementara hanya menampilkan detail LP';
            case 'trainer':
                return 'Order dan capaian setoran mitra binaan';
            case 'manager':
                return 'Baku, kapasitas mitra, dan kapasitas mingguan dari data setoran';
            case 'supervisor_produksi':
                return 'Kapasitas produksi dan performa mitra lintas ruang produksi';
            default:
                return undefined;
        }
    };

    const getQuickActions = (role: string) => {
        switch (role.toLowerCase()) {
            case 'baku':
                return [
                    { name: 'Terima Baku Baru', href: '/baku/receive' },
                    { name: 'Data Stock', href: '/stock' },
                ];
            case 'mitra':
                return [];
            case 'koreksi':
                return [
                    { name: 'Data Koreksi', href: '/koreksi/data' },
                    { name: 'Barang Jadi', href: '/koreksi/barang-jadi' },
                    { name: 'Riwayat Koreksi', href: '/koreksi/history' },
                ];
            case 'manager':
                return [
                    { name: 'Lihat Laporan', href: '/reports' },
                    { name: 'Pengaturan', href: '/settings' },
                    { name: 'Terima Baku', href: '/baku/receive' },
                ];
            default:
                return [];
        }
    };

    const quickActions = user ? getQuickActions(user.role) : [];
    const formatNumber = (value: number, fractionDigits = 0) =>
        new Intl.NumberFormat('id-ID', {
            minimumFractionDigits: fractionDigits,
            maximumFractionDigits: fractionDigits,
        }).format(value);

    const formatDateLabel = (value: string) =>
        new Intl.DateTimeFormat('id-ID', {
            day: '2-digit',
            month: 'short',
        }).format(new Date(value));

    const weeklySummary = useMemo(() => {
        if (!weeklyStats?.weeks?.length) return null;
        const weeks = weeklyStats.weeks;
        const current = weeks[weeks.length - 1];
        const previous = weeks[weeks.length - 2];
        const delta = (current?.totalDryInGram ?? 0) - (previous?.totalDryInGram ?? 0);
        const deltaLabel =
            delta === 0 ? 'Stabil' : delta > 0 ? `+${formatNumber(delta)} gr` : `${formatNumber(delta)} gr`;
        return { current, previous, delta, deltaLabel };
    }, [weeklyStats]);

    const maxWeekGram = Math.max(1, ...(weeklyStats?.weeks ?? []).map((week) => week.totalDryInGram));

    if (!user) return null;

    return (
        <div className="space-y-5">
            <PageHeader
                title="Dashboard"
                description={getRoleWelcomeMessage(user.role)}
                actions={
                    userRole === 'mitra' && user.workerId ? (
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => loadWeeklyStats(user.workerId as string)}
                            disabled={statsLoading}
                        >
                            <RefreshCw className={`h-4 w-4 ${statsLoading ? 'animate-spin' : ''}`} />
                            Refresh
                        </Button>
                    ) : undefined
                }
            />

            {userRole === 'mitra' ? (
                !user.workerId ? (
                    <EmptyState
                        className="rounded-lg border border-gray-300 bg-white"
                        title="Akun belum terhubung ke data mitra"
                        description="Hubungi admin untuk menghubungkan akun ini."
                    />
                ) : statsLoading && !weeklyStats ? (
                    <p role="status" className="py-10 text-center text-sm text-gray-600">Memuat statistik...</p>
                ) : weeklyStats ? (
                    <div className="space-y-5">
                        <StatStrip
                            items={[
                                {
                                    label: 'Minggu ini',
                                    value: `${formatNumber(weeklySummary?.current?.totalDryInGram ?? 0)} gr`,
                                    hint: `${weeklySummary?.current?.items ?? 0} item selesai`,
                                },
                                {
                                    label: 'Minggu lalu',
                                    value: `${formatNumber(weeklySummary?.previous?.totalDryInGram ?? 0)} gr`,
                                    hint: `${weeklySummary?.previous?.items ?? 0} item selesai`,
                                },
                                { label: 'Perubahan', value: weeklySummary?.deltaLabel ?? 'Stabil' },
                            ]}
                        />

                        <div className="rounded-lg border border-gray-300 bg-white">
                            <h2 className="rounded-t-lg border-b border-gray-300 bg-band px-4 py-3 text-sm font-semibold text-gray-900">
                                Per minggu
                            </h2>
                            <ul className="divide-y divide-gray-200">
                                {[...weeklyStats.weeks].reverse().map((week) => (
                                    <li key={week.weekStart} className="flex items-center gap-4 px-4 py-3 text-sm">
                                        <span className="w-32 shrink-0 text-gray-600">
                                            {formatDateLabel(week.weekStart)} - {formatDateLabel(week.weekEnd)}
                                        </span>
                                        <span className="h-2 min-w-0 flex-1 bg-gray-100" aria-hidden>
                                            <span
                                                className="block h-full bg-brand-600"
                                                style={{ width: `${(week.totalDryInGram / maxWeekGram) * 100}%` }}
                                            />
                                        </span>
                                        <span className="w-20 shrink-0 text-right font-medium tabular-nums text-gray-900">
                                            {formatNumber(week.totalDryInGram)} gr
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>
                ) : (
                    <EmptyState
                        className="rounded-lg border border-gray-300 bg-white"
                        title="Belum ada data minggu ini"
                    />
                )
            ) : userRole !== 'manager' && quickActions.length > 0 ? (
                <ul className="divide-y divide-gray-200 rounded-lg border border-gray-300 bg-white sm:max-w-md">
                    {quickActions.map((action) => (
                        <li key={action.href}>
                            <Link
                                href={action.href}
                                className="flex min-h-12 items-center justify-between px-4 py-3 text-sm font-medium text-gray-900 hover:bg-gray-50"
                            >
                                {action.name}
                                <ChevronRight className="h-4 w-4 text-gray-500" aria-hidden />
                            </Link>
                        </li>
                    ))}
                </ul>
            ) : null}

            {userRole === 'trainer' && (
                <TrainerAnalytics />
            )}

            {hasModuleAccess('dashboard', 2) && (
                <ManagerAnalytics />
            )}
        </div>
    );
}

export default function DashboardPage() {
    return (
        <ProtectedRoute>
            <div className="px-4 py-6 sm:px-6">
                <DashboardContent />
            </div>
        </ProtectedRoute>
    );
}
