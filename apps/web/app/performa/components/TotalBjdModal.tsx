'use client';

import { useState } from 'react';
import { CalendarDays, RefreshCw, Scale, TrendingUp, X } from 'lucide-react';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogTitle,
} from '@/components/ui/dialog';
import { fmtBpsId, fmtId } from '@/components/charts/chart-theme';
import type { PerformaRow, PerformaSummaryResponse } from '@/lib/api';

interface TotalBjdModalProps {
    isOpen: boolean;
    onClose: () => void;
    summary: PerformaSummaryResponse['summary'];
    periodLabel?: string;
    rows?: PerformaRow[];
}

/**
 * Pilihan pembagi hari kerja. Ada pecahan 0,5 karena Sabtu cuma setengah hari:
 * minggu normal = 5 hari penuh + Sabtu setengah = 5,5; kalau kena satu hari
 * libur jadi 4,5. Angka bulat tetap disediakan untuk yang menghitung Sabtu
 * sebagai hari penuh.
 */
const WORK_DAY_OPTIONS = [1, 2, 3, 4, 4.5, 5, 5.5, 6, 7];

/** "4,5" untuk pecahan, "6" untuk bulat — bukan "6,0". */
const fmtDays = (days: number) => (Number.isInteger(days) ? String(days) : fmtId(days, 1));

/** Detail Total BJD sekantor: pisahkan kapasitas produksi (yang menentukan Rendemen)
 * dari reprocess/barang-jadi (yang cuma ikut ke total, bukan Rendemen), serta rata-rata kapasitas harian. */
export default function TotalBjdModal({
    isOpen,
    onClose,
    summary,
    periodLabel,
}: TotalBjdModalProps) {
    /** Pembagi rata-rata harian. Default 6 (jadwal normal), tapi bisa diganti:
     * minggu yang kena libur cuma jalan 5 hari, dan membaginya tetap dengan 6
     * membuat kapasitas harian terlihat lebih rendah dari yang sebenarnya.
     * Hook ditaruh sebelum guard `!summary` supaya urutan hook tidak berubah
     * saat modal dibuka tanpa data. */
    const [workDays, setWorkDays] = useState(6);

    if (!summary) return null;

    const totalProduksi = summary.totalBjd;
    const totalReprocess = summary.totalReprocessBjd ?? 0;
    const totalGabungan = summary.totalBjdWithReprocess ?? totalProduksi;
    const avgKapasitasHarian = totalGabungan / workDays;
    const avgProduksiHarian = totalProduksi / workDays;

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-xl max-h-[85vh] gap-0 overflow-hidden p-0 border border-gray-200">
                <div className="relative shrink-0 border-b border-gray-300 bg-band px-6 py-4">
                    <DialogClose
                        onClick={onClose}
                        className="absolute right-4 top-4 rounded-full p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-900 transition-colors cursor-pointer"
                    >
                        <X className="h-5 w-5" />
                        <span className="sr-only">Tutup</span>
                    </DialogClose>
                    <DialogTitle className="text-lg font-bold text-gray-900">Total BJD & Kapasitas</DialogTitle>
                    <p className="text-xs text-gray-600 mt-0.5">
                        Gabungan produksi + reprocess, seluruh mitra
                        {periodLabel ? ` · ${periodLabel}` : ''}
                    </p>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-5 bg-gray-50/50">
                    {/* Highlighted Top Cards Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* Card 1: Total BJD Gabungan */}
                        <div className="rounded-xl border border-brand-700 bg-brand-700 p-4 text-white">
                            <p className="text-xs font-medium text-white/90">
                                Total BJD Gabungan
                            </p>
                            <p className="mt-1 text-2xl sm:text-3xl font-bold">
                                {fmtId(totalGabungan, 1)} g
                            </p>
                            <p className="mt-1 text-xs text-white/90">
                                Produksi + Reprocess
                            </p>
                        </div>

                        {/* Card 2: Rata-rata Kapasitas Harian — pembaginya bisa diganti
                            karena jumlah hari kerja tidak selalu 6 (minggu berlibur). */}
                        <div className="rounded-xl border border-gray-300 bg-white p-4 text-gray-900">
                            <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-medium text-gray-600 flex items-center gap-1.5">
                                    <TrendingUp className="h-3.5 w-3.5 text-gray-500" />
                                    Rata-rata Kapasitas
                                </p>
                                <label className="inline-flex shrink-0 items-center gap-1 rounded-md border border-gray-300 bg-white px-2 py-1 text-xs font-medium text-gray-800">
                                    <CalendarDays className="h-3 w-3" />
                                    <select
                                        value={workDays}
                                        onChange={(event) => setWorkDays(Number(event.target.value))}
                                        className="cursor-pointer bg-transparent pr-0.5 text-xs font-medium text-gray-800 focus:outline-none"
                                        aria-label="Jumlah hari kerja sebagai pembagi"
                                    >
                                        {WORK_DAY_OPTIONS.map((days) => (
                                            <option key={days} value={days} className="text-gray-900">
                                                {fmtDays(days)} hari kerja
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            </div>
                            <p className="mt-1 text-2xl sm:text-3xl font-bold">
                                {fmtId(avgKapasitasHarian, 1)} g <span className="text-xs font-normal text-gray-500">/ hari</span>
                            </p>
                            <p className="mt-1 text-xs text-gray-600">
                                Total BJD ÷ {fmtDays(workDays)} hari kerja
                            </p>
                        </div>
                    </div>

                    {/* Breakdown 2 Cards */}
                    <div className="grid grid-cols-2 gap-3">
                        <div className="rounded-lg border border-gray-200 bg-white p-4">
                            <p className="flex items-center gap-1.5 text-[11px] font-bold text-gray-500">
                                <Scale className="h-3.5 w-3.5 text-gray-500" />
                                Kapasitas Produksi
                            </p>
                            <p className="mt-1 text-xl font-bold text-gray-900">
                                {fmtId(totalProduksi, 1)} g
                            </p>
                            <p className="mt-0.5 text-xs text-gray-600">
                                Baku Basah {fmtId(summary.totalBakuBasah, 1)} g
                            </p>
                            <div className="mt-2 pt-2 border-t border-gray-100 flex items-center justify-between text-xs">
                                <span className="font-semibold text-gray-900">
                                    Rendemen {fmtBpsId(summary.weightedRendemenPctBps)}
                                </span>
                                <span className="text-xs text-gray-500 font-medium">
                                    ~{fmtId(avgProduksiHarian, 1)} g/hr
                                </span>
                            </div>
                        </div>

                        <div className="rounded-lg border border-gray-300 bg-white p-4">
                            <p className="flex items-center gap-1.5 text-[11px] font-bold text-gray-500">
                                <RefreshCw className="h-3.5 w-3.5 text-gray-500" />
                                Reprocess / Barang Jadi
                            </p>
                            <p className="mt-1 text-xl font-bold text-gray-900">
                                {fmtId(totalReprocess, 1)} g
                            </p>
                            <p className="mt-0.5 text-xs text-gray-600">
                                Tidak ikut Rendemen
                            </p>
                            <div className="mt-2 pt-2 border-t border-gray-200 text-[11px] text-gray-600 font-medium">
                                Tambahan output non-basah
                            </div>
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
