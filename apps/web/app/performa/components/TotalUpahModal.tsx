'use client';

import { HardHat, Package, Wallet, X } from 'lucide-react';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogTitle,
} from '@/components/ui/dialog';
import { fmtId } from '@/components/charts/chart-theme';
import type { PerformaExpenseSummary, PerformaHarianSummary, PerformaSummaryResponse } from '@/lib/api';

const fmtRp = (value: number | null | undefined) =>
    value === null || value === undefined
        ? '–'
        : new Intl.NumberFormat('id-ID', {
              style: 'currency',
              currency: 'IDR',
              maximumFractionDigits: 0,
          }).format(value);

interface TotalUpahModalProps {
    isOpen: boolean;
    onClose: () => void;
    expenseSummary: PerformaExpenseSummary | null;
    harianSummary?: PerformaHarianSummary | null;
    performaSummary: PerformaSummaryResponse['summary'];
    periodLabel?: string;
}

/**
 * Detail Total Upah: metrik utamanya "Upah per Kg" — akumulasi upah bersih
 * (borong + bulanan + tunjangan − potongan + anak harian) dibagi total Barang
 * Jadi (kg), jadi kelihatan biaya tenaga kerja per kg output seutuhnya, bukan
 * cuma mitra bulu. Breakdown borong/bulanan/tunjangan/anak harian disamakan
 * dengan halaman Payroll & Biaya supaya angkanya konsisten di seluruh app.
 */
export default function TotalUpahModal({
    isOpen,
    onClose,
    expenseSummary,
    harianSummary,
    performaSummary,
    periodLabel,
}: TotalUpahModalProps) {
    if (!expenseSummary || !performaSummary) return null;

    const totalUpahHarian = harianSummary?.totalUpahBersihRp ?? 0;
    const totalUpah = expenseSummary.totalNetWageRp + totalUpahHarian;
    const totalBjdGram = performaSummary.totalBjdWithReprocess ?? performaSummary.totalBjd;
    const totalBjdKg = totalBjdGram / 1000;
    const upahPerKg = totalBjdKg > 0 ? totalUpah / totalBjdKg : null;
    // totalDeductionRp bisa datang negatif dari sumbernya (kolom "Potongan" di Excel
    // memang diisi minus) — dibikin absolut dulu supaya potongan selalu MENGURANGI
    // total, bukan malah menambah kalau kebetulan sudah negatif duluan.
    const deductionAbs = Math.abs(expenseSummary.totalDeductionRp);
    const tunjanganBersih =
        expenseSummary.totalSubsidyRp +
        expenseSummary.totalPremiumRp +
        expenseSummary.totalMealAllowanceRp -
        deductionAbs;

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
                    <DialogTitle className="text-lg font-bold text-gray-900">Total Upah &amp; Biaya per Kg</DialogTitle>
                    <p className="text-xs text-gray-600 mt-0.5">
                        Akumulasi upah bersih seluruh mitra
                        {periodLabel ? ` · ${periodLabel}` : ''}
                    </p>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-5 bg-gray-50/50">
                    {/* Highlighted Top Cards Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="rounded-xl border border-brand-700 bg-brand-700 p-4 text-white">
                            <p className="flex items-center gap-1.5 text-xs font-medium text-white/90">
                                <Wallet className="h-3.5 w-3.5 text-white/90" />
                                Total Upah (Akumulasi)
                            </p>
                            <p className="mt-1 text-2xl sm:text-3xl font-bold">
                                {fmtRp(totalUpah)}
                            </p>
                            <p className="mt-1 text-xs text-white/90">
                                Borong + Bulanan + Tunjangan − Potongan
                                {harianSummary ? ' + Anak Harian' : ''}
                            </p>
                        </div>

                        <div className="rounded-xl border border-gray-300 bg-white p-4 text-gray-900">
                            <p className="flex items-center gap-1.5 text-xs font-medium text-gray-600">
                                <Package className="h-3.5 w-3.5 text-gray-500" />
                                Upah per Kg
                            </p>
                            <p className="mt-1 text-2xl sm:text-3xl font-bold">
                                {upahPerKg == null ? '–' : fmtRp(upahPerKg)}
                                {upahPerKg != null ? (
                                    <span className="text-xs font-normal text-gray-500"> / kg</span>
                                ) : null}
                            </p>
                            <p className="mt-1 text-xs text-gray-600">
                                Total Upah ÷ {fmtId(totalBjdKg, 2)} kg Barang Jadi
                            </p>
                        </div>
                    </div>

                    {/* Breakdown — satu kolom penuh & teks diperbesar supaya lebih jelas dibaca,
                        terutama rincian Tunjangan & Potongan yang isinya 4 komponen sekaligus. */}
                    <div className="space-y-2.5">
                        <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-white p-4">
                            <div>
                                <p className="text-xs font-bold text-gray-500">
                                    Upah Bersih
                                </p>
                                {expenseSummary.totalBorongCount ? (
                                    <p className="mt-0.5 text-xs text-gray-600">
                                        {expenseSummary.totalBorongCount} mitra
                                    </p>
                                ) : null}
                            </div>
                            <p className="text-xl font-bold text-gray-900">
                                {fmtRp(expenseSummary.totalBorongWageRp ?? expenseSummary.totalPieceworkWageRp)}
                            </p>
                        </div>

                        <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-white p-4">
                            <div>
                                <p className="text-xs font-bold text-gray-500">
                                    Gaji Bulanan
                                </p>
                                {expenseSummary.totalBulananCount ? (
                                    <p className="mt-0.5 text-xs text-gray-600">
                                        {expenseSummary.totalBulananCount} mitra
                                    </p>
                                ) : null}
                            </div>
                            <p className="text-xl font-bold text-gray-900">
                                {fmtRp(expenseSummary.totalBulananWageRp ?? 0)}
                            </p>
                        </div>

                        <div className="rounded-lg border border-gray-200 bg-white p-4">
                            <div className="flex items-center justify-between">
                                <p className="text-xs font-bold text-gray-500">
                                    Tunjangan &amp; Potongan
                                </p>
                                <p className="text-xl font-bold text-gray-900">{fmtRp(tunjanganBersih)}</p>
                            </div>
                            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-gray-100 pt-3 text-sm">
                                <div className="flex items-center justify-between">
                                    <span className="text-gray-500">Subsidi</span>
                                    <span className="font-semibold text-gray-700">
                                        {fmtRp(expenseSummary.totalSubsidyRp)}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-gray-500">Premi</span>
                                    <span className="font-semibold text-gray-700">
                                        {fmtRp(expenseSummary.totalPremiumRp)}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-gray-500">Uang Makan</span>
                                    <span className="font-semibold text-gray-700">
                                        {fmtRp(expenseSummary.totalMealAllowanceRp)}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-gray-500">Potongan</span>
                                    <span className="font-semibold text-red-600">-{fmtRp(deductionAbs)}</span>
                                </div>
                            </div>
                        </div>

                        {harianSummary ? (
                            <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-white p-4">
                                <div>
                                    <p className="flex items-center gap-1.5 text-xs font-bold text-gray-500">
                                        <HardHat className="h-3.5 w-3.5 text-gray-500" />
                                        Anak Harian
                                    </p>
                                    <p className="mt-0.5 text-xs text-gray-600">
                                        {fmtId(harianSummary.totalPeople, 0)} anak harian
                                    </p>
                                </div>
                                <p className="text-xl font-bold text-gray-900">
                                    {fmtRp(harianSummary.totalUpahBersihRp)}
                                </p>
                            </div>
                        ) : null}
                    </div>

                    <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-white p-4 text-xs text-gray-500">
                        <span className="flex items-center gap-1.5">
                            <Package className="h-3.5 w-3.5 text-gray-400" />
                            Total Barang Jadi
                        </span>
                        <span className="font-semibold text-gray-700">
                            {fmtId(totalBjdGram, 1)} g ({fmtId(totalBjdKg, 2)} kg)
                        </span>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
