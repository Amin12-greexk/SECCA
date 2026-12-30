'use client';

import {
    AlertTriangle,
    Calendar,
    Layers,
    RefreshCw,
    Scale,
    User,
    Wallet,
    X,
} from 'lucide-react';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogTitle,
} from '@/components/ui/dialog';
import { fmtBpsId, fmtId } from '@/components/charts/chart-theme';
import type { PerformaRow } from '@/lib/api';
import { classifyCapacity, getMitraCapacityColor } from './capacityBand';
import { describeTenure } from './tenure';

const fmtRp = (value: number | null | undefined) =>
    value === null || value === undefined
        ? '–'
        : new Intl.NumberFormat('id-ID', {
              style: 'currency',
              currency: 'IDR',
              maximumFractionDigits: 0,
          }).format(value);

export interface WarningInfo {
    hasWarning: boolean;
    isRedMonth: boolean;
    isUnder13TwoWeeks: boolean;
    reasons: string[];
}

interface MitraPayrollModalProps {
    isOpen: boolean;
    onClose: () => void;
    row: PerformaRow | null;
    periodLabel?: string;
    warningInfo?: WarningInfo;
}

export default function MitraPayrollModal({
    isOpen,
    onClose,
    row,
    periodLabel,
    warningInfo,
}: MitraPayrollModalProps) {
    if (!row) return null;

    const isBulanan = /bulanan/i.test(row.normalizedLevel ?? row.rawUserLevel ?? '');
    // Cabut bulu di rumah, di luar pabrik — dibayar per unit (tarif × jumlah), tidak
    // ada Baku Basah/BJD/Rendemen/target kapasitas sama sekali. upahBorongRp/subsidyRp
    // bawaan untuk kategori ini sudah dikoreksi di backend (lihat isCabutRumah di
    // parser), jadi di sini cukup tampilkan rincian tarif×jumlah-nya secara terpisah.
    const isCabutRumah = /cabut rumah/i.test(row.rawUserLevel ?? '');
    const hk = row.hk ?? null;
    const bjd = row.totalBjd ?? null;
    const bakuBasah = row.totalBakuBasah ?? null;
    const bjdPerHk = hk && hk > 0 && bjd != null ? bjd / hk : null;
    const bakuPerHk = hk && hk > 0 && bakuBasah != null ? bakuBasah / hk : null;
    const band = isBulanan ? null : classifyCapacity(bjdPerHk);

    // Total BJD yang ditampilkan ke user = produksi + reprocess digabung (angka barang
    // jadi seutuhnya). Rendemen & band kapasitas tetap pakai `bjd` murni produksi di atas
    // (tidak boleh ikut reprocess karena reprocess tidak punya baku basah baru).
    const combinedBjd =
        bjd != null || row.reprocessBjd != null ? (bjd ?? 0) + (row.reprocessBjd ?? 0) : null;
    const combinedBjdPerHk = hk && hk > 0 && combinedBjd != null ? combinedBjd / hk : null;
    const tenure = describeTenure(row.rawUserLevel, row.levelNumber);

    const hasPayrollData =
        row.netWageRp != null ||
        row.pieceworkWageRp != null ||
        row.subsidyRp != null ||
        row.premiumRp != null ||
        row.mealAllowanceRp != null ||
        row.deductionRp != null;

    const prodLpRows = (row.lpRows ?? []).filter(
        (lp) => lp.transactionType !== 'REPROCESS' && lp.transactionType !== 'UNKNOWN'
    );
    const uniqueLpNumbers = Array.from(
        new Set(
            prodLpRows
                .map((lp) => lp.lpNumber)
                .filter((n): n is string => typeof n === 'string' && n.trim() !== '')
        )
    );
    const lpCount =
        row.lpCount ??
        (uniqueLpNumbers.length > 0
            ? uniqueLpNumbers.length
            : prodLpRows.length > 0
              ? prodLpRows.length
              : (bakuBasah || bjd ? 1 : 0));

    const reprocessRows = row.reprocessRows ?? [];
    const reprocessBjd = row.reprocessBjd ?? null;

    const isOver100Pct =
        row.rendemenPctBps != null &&
        row.susutProsesPctBps != null &&
        row.rendemenPctBps + row.susutProsesPctBps > 10_000;

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-3xl max-h-[90vh] gap-0 overflow-hidden p-0 border border-gray-200">
                {/* Header Modal */}
                <div className="relative shrink-0 border-b border-gray-300 bg-band px-6 py-4">
                    <DialogClose
                        onClick={onClose}
                        className="absolute right-4 top-4 rounded-full p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-900 transition-colors cursor-pointer"
                    >
                        <X className="h-5 w-5" />
                        <span className="sr-only">Tutup</span>
                    </DialogClose>

                    <div className="flex items-center gap-3 pr-8">
                        <span
                            className="h-10 w-10 shrink-0 rounded-full flex items-center justify-center font-bold text-white"
                            style={{ backgroundColor: getMitraCapacityColor(row) }}
                        >
                            {row.name.charAt(0).toUpperCase()}
                        </span>
                        <div>
                            <DialogTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
                                {row.name}
                                {isBulanan ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-700 border border-purple-200">
                                        Bulanan (Rp 60.000/hari)
                                    </span>
                                ) : isCabutRumah ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 border border-amber-200">
                                        Cabut Rumah (di luar pabrik)
                                    </span>
                                ) : band ? (
                                    <span
                                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-white"
                                        style={{ backgroundColor: band.color }}
                                    >
                                        <span className="h-1.5 w-1.5 rounded-full bg-white" />
                                        {band.label}
                                    </span>
                                ) : null}
                            </DialogTitle>
                            <p className="text-xs text-gray-600 mt-0.5 flex flex-wrap items-center gap-2">
                                <span className="flex items-center gap-1">
                                    <User className="h-3 w-3 text-gray-400" />
                                    {row.pin ? `PIN: ${row.pin} · ` : ''}
                                    {row.rawUserLevel ?? 'Mitra'}
                                    {tenure && tenure.label !== row.rawUserLevel ? ` (${tenure.label})` : ''}
                                </span>
                                {periodLabel ? (
                                    <span className="flex items-center gap-1 border-l border-gray-300 pl-2">
                                        <Calendar className="h-3 w-3 text-gray-400" />
                                        {periodLabel}
                                    </span>
                                ) : null}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Body Content */}
                <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-6 bg-gray-50/50">
                    {/* Status Warning Alert (jika ada) */}
                    {warningInfo?.hasWarning ? (
                        <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
                            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                            <div>
                                <p className="font-semibold text-amber-900">Perhatian Performa Mitra:</p>
                                <ul className="mt-1 list-disc list-inside space-y-0.5 text-amber-800">
                                    {warningInfo.reasons.map((reason, idx) => (
                                        <li key={idx}>{reason}</li>
                                    ))}
                                </ul>
                            </div>
                        </div>
                    ) : null}

                    {/* Section 1: Detail Rincian Pembayaran / Payroll */}
                    <div>
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="flex items-center gap-2 text-xs font-bold text-gray-700">
                                <Wallet className="h-4 w-4 text-gray-500" />
                                Rincian Upah &amp; Pembayaran Mitra
                            </h3>
                            {!hasPayrollData ? (
                                <span className="text-xs font-medium text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                                    Data Payroll Belum Diunggah
                                </span>
                            ) : null}
                        </div>

                        {/* Banner Total Upah Bersih */}
                        <div className="mb-4 rounded-xl border border-brand-700 bg-brand-700 p-4 text-white">
                            <div>
                                <p className="text-xs font-medium text-white/90">
                                    Total Upah Bersih {isBulanan ? '(Gaji Bulanan)' : '(Take Home Pay)'}
                                </p>
                                <p className="text-2xl font-bold mt-0.5">
                                    {fmtRp(row.netWageRp)}
                                </p>
                                {isBulanan && hk ? (
                                    <p className="text-xs text-white/90 mt-1">
                                        Skema Bulanan: {fmtId(hk, 0)} HK × Rp 60.000 / hari
                                    </p>
                                ) : null}
                            </div>
                        </div>

                        {/* Breakdown Komponen Upah */}
                        {isCabutRumah ? (
                            <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3">
                                <span className="text-[11px] font-semibold text-amber-700 block">
                                    Rincian Cabut Rumah
                                </span>
                                <span className="mt-1 flex flex-wrap items-baseline gap-1.5 text-sm font-bold text-gray-800">
                                    {fmtRp(row.cabutRumahRatePerUnitRp)}
                                    <span className="text-xs font-normal text-gray-500">/ unit</span>
                                    <span className="text-gray-600">×</span>
                                    {row.cabutRumahQty == null ? '–' : fmtId(row.cabutRumahQty, 0)}
                                    <span className="text-xs font-normal text-gray-500">unit</span>
                                    <span className="text-gray-600">=</span>
                                    <span className="text-brand-700">{fmtRp(row.netWageRp)}</span>
                                </span>
                                <p className="mt-1.5 text-[11px] text-gray-500">
                                    Pekerjaan di luar pabrik (di rumah) — tidak ada Baku Basah/BJD/target kapasitas.
                                </p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                                <div className="rounded-lg border border-gray-200 bg-white p-3">
                                    <span className="text-[11px] font-semibold text-gray-600 block">
                                        {isBulanan ? 'Tarif Harian' : 'Upah Borong'}
                                    </span>
                                    <span className="text-sm font-bold text-gray-800 mt-1 block">
                                        {isBulanan ? 'Rp 60.000 / hari' : fmtRp(row.pieceworkWageRp ?? row.upahBorongRp)}
                                    </span>
                                </div>

                                <div className="rounded-lg border border-gray-200 bg-white p-3">
                                    <span className="text-[11px] font-semibold text-gray-600 block">
                                        Subsidi Mingguan
                                    </span>
                                    <span className="text-sm font-bold text-gray-800 mt-1 block">
                                        {fmtRp(row.subsidyRp)}
                                    </span>
                                </div>

                                <div className="rounded-lg border border-gray-200 bg-white p-3">
                                    <span className="text-[11px] font-semibold text-gray-600 block">
                                        Premi / Bonus
                                    </span>
                                    <span className="text-sm font-bold text-gray-800 mt-1 block">
                                        {fmtRp(row.premiumRp)}
                                    </span>
                                </div>

                                <div className="rounded-lg border border-gray-200 bg-white p-3">
                                    <span className="text-[11px] font-semibold text-gray-600 block">
                                        Uang Makan
                                    </span>
                                    <span className="text-sm font-bold text-gray-800 mt-1 block">
                                        {fmtRp(row.mealAllowanceRp)}
                                    </span>
                                </div>

                                <div className="rounded-lg border border-gray-200 bg-white p-3">
                                    <span className="text-[11px] font-semibold text-gray-600 block">
                                        Potongan
                                    </span>
                                    <span className={`text-sm font-bold mt-1 block ${row.deductionRp ? 'text-red-700' : 'text-gray-800'}`}>
                                        {fmtRp(row.deductionRp)}
                                    </span>
                                </div>

                                <div className="rounded-lg border border-gray-200 bg-white p-3">
                                    <span className="text-[11px] font-semibold text-gray-600 block">
                                        Hari Kerja (HK)
                                    </span>
                                    <span className="text-sm font-bold text-gray-800 mt-1 block">
                                        {hk == null ? '–' : `${fmtId(hk, 0)} hari`}
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Section 2: Ringkasan Hasil Kerja & Kapasitas Produksi — dilewati untuk
                        Cabut Rumah karena tidak punya Baku Basah/BJD/Rendemen sama sekali. */}
                    {!isCabutRumah ? (
                    <div className="space-y-3">
                        <h3 className="flex items-center gap-2 text-xs font-bold text-gray-700">
                            <Scale className="h-4 w-4 text-gray-500" />
                            Hasil Produksi &amp; Efisiensi
                        </h3>

                        {isOver100Pct ? (
                            <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900 flex items-start gap-2">
                                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                                <div>
                                    <span className="font-semibold">Perhatian Data Efisiensi:</span> Total Rendemen ({fmtBpsId(row.rendemenPctBps)}) + SP ({fmtBpsId(row.susutProsesPctBps)}) = {fmtBpsId((row.rendemenPctBps ?? 0) + (row.susutProsesPctBps ?? 0))} (melebihi 100%). Susut Hilang (SH) tercatat {fmtBpsId(row.susutHilangPctBps)}.
                                </div>
                            </div>
                        ) : null}

                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                            <div className="rounded-lg border border-gray-200 bg-white p-3">
                                <span className="text-[11px] font-semibold text-gray-600 block">
                                    Jumlah LP
                                </span>
                                <span className="text-sm font-bold text-gray-900 mt-1 block">
                                    {lpCount} LP
                                </span>
                                {uniqueLpNumbers.length > 0 ? (
                                    <span className="text-[11px] text-gray-500 mt-0.5 block truncate" title={uniqueLpNumbers.join(', ')}>
                                        {uniqueLpNumbers.slice(0, 3).join(', ')}{uniqueLpNumbers.length > 3 ? ` +${uniqueLpNumbers.length - 3}` : ''}
                                    </span>
                                ) : (
                                    <span className="text-[11px] text-gray-600 mt-0.5 block">
                                        Unit produksi
                                    </span>
                                )}
                            </div>

                            <div className="rounded-lg border border-gray-200 bg-white p-3">
                                <span className="text-[11px] font-semibold text-gray-600 block">
                                    Total BJD
                                </span>
                                <span className="text-sm font-bold text-gray-900 mt-1 block">
                                    {combinedBjd == null ? '–' : `${fmtId(combinedBjd, 1)} g`}
                                </span>
                                <span className="text-[11px] text-gray-600 mt-0.5 block">
                                    {combinedBjdPerHk == null ? '–' : `${fmtId(combinedBjdPerHk, 1)} g / HK`}
                                </span>
                                {reprocessBjd != null && reprocessBjd > 0 ? (
                                    <div className="mt-1.5 flex items-center gap-2.5 border-t border-gray-200 pt-1.5 text-[11px]">
                                        <span className="text-gray-600">
                                            Produksi <b className="text-gray-800">{fmtId(bjd ?? 0, 1)} g</b>
                                        </span>
                                        <span className="text-gray-600">
                                            Reprocess <b>{fmtId(reprocessBjd, 1)} g</b>
                                        </span>
                                    </div>
                                ) : null}
                            </div>

                            <div className="rounded-lg border border-gray-200 bg-white p-3">
                                <span className="text-[11px] font-semibold text-gray-600 block">
                                    Total Baku Basah
                                </span>
                                <span className="text-sm font-bold text-gray-900 mt-1 block">
                                    {bakuBasah == null ? '–' : `${fmtId(bakuBasah, 1)} g`}
                                </span>
                                <span className="text-[11px] text-gray-600 mt-0.5 block">
                                    {bakuPerHk == null ? '–' : `${fmtId(bakuPerHk, 1)} g / HK`}
                                </span>
                            </div>

                            <div className="rounded-lg border border-gray-200 bg-white p-3">
                                <span className="text-[11px] font-semibold text-gray-600 block">
                                    Rendemen (%)
                                </span>
                                <span className="text-sm font-bold text-gray-900 mt-1 block">
                                    {fmtBpsId(row.rendemenPctBps)}
                                </span>
                                <span className="text-[11px] text-gray-600 mt-0.5 block">
                                    SP: {fmtBpsId(row.susutProsesPctBps)} · SH: {fmtBpsId(row.susutHilangPctBps)}
                                </span>
                                {reprocessBjd != null && reprocessBjd > 0 ? (
                                    <span className="text-[11px] text-gray-600 mt-1 block">
                                        Dari BJD produksi saja (reprocess tidak ikut, tidak punya baku basah baru)
                                    </span>
                                ) : null}
                            </div>
                        </div>
                    </div>
                    ) : null}

                    {/* Section 3: Detail LP (Tabel LP) */}
                    {prodLpRows && prodLpRows.length > 0 ? (
                        <div>
                            <h3 className="flex items-center gap-2 text-xs font-bold text-gray-700 mb-3">
                                <Layers className="h-4 w-4 text-gray-500" />
                                Rincian Lot Produksi ({prodLpRows.length} LP)
                            </h3>
                            <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
                                <table className="w-full text-xs">
                                    <thead>
                                        <tr className="border-b border-gray-300 bg-thead text-left text-[11px] font-semibold text-gray-500">
                                            <th className="px-3 py-2">NO. LP</th>
                                            <th className="px-3 py-2">Pekerja</th>
                                            <th className="px-3 py-2">Grade Baku</th>
                                            <th className="px-3 py-2 text-right">Baku Basah</th>
                                            <th className="px-3 py-2 text-right">BJD</th>
                                            <th className="px-3 py-2 text-right">Tarif BM/gr</th>
                                            <th className="px-3 py-2 text-right">Upah Mentah</th>
                                            <th className="px-3 py-2 text-right">Upah BJ</th>
                                            <th className="px-3 py-2 text-right">Upah Borong</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {prodLpRows.map((lp, idx) => (
                                            <tr key={idx} className="hover:bg-gray-50">
                                                <td className="px-3 py-2 font-mono font-bold text-gray-800">
                                                    {lp.lpNumber ?? `LP-${idx + 1}`}
                                                </td>
                                                <td className="px-3 py-2 text-gray-700">
                                                    {lp.workerNames && lp.workerNames.length > 0 ? (
                                                        <div className="flex flex-wrap gap-1">
                                                            {lp.workerNames.map((w, wIdx) => (
                                                                <span
                                                                    key={wIdx}
                                                                    className="inline-block rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium text-gray-700"
                                                                >
                                                                    {w}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    ) : (
                                                        row.name
                                                    )}
                                                </td>
                                                <td className="px-3 py-2 text-gray-600">{lp.gradeBaku ?? '–'}</td>
                                                <td className="whitespace-nowrap px-3 py-2 text-right font-medium text-gray-800">
                                                    {lp.totalBakuBasah != null ? `${fmtId(lp.totalBakuBasah, 1)} g` : '–'}
                                                </td>
                                                <td className="whitespace-nowrap px-3 py-2 text-right font-medium text-gray-800">
                                                    {lp.totalBjd != null ? `${fmtId(lp.totalBjd, 1)} g` : '–'}
                                                </td>
                                                <td className="whitespace-nowrap px-3 py-2 text-right text-gray-600">
                                                    {lp.tarifBakuPerGramRp != null ? fmtRp(lp.tarifBakuPerGramRp) : '–'}
                                                </td>
                                                <td className="whitespace-nowrap px-3 py-2 text-right text-gray-600">
                                                    {lp.upahMentahRp != null ? fmtRp(lp.upahMentahRp) : '–'}
                                                </td>
                                                <td className="whitespace-nowrap px-3 py-2 text-right text-gray-600">
                                                    {lp.upahBarangJadiRp != null ? fmtRp(lp.upahBarangJadiRp) : '–'}
                                                </td>
                                                <td className="whitespace-nowrap px-3 py-2 text-right font-semibold text-brand-700">
                                                    {lp.upahBorongRp != null ? fmtRp(lp.upahBorongRp) : '–'}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    ) : null}

                    {/* Section 4: Detail Reprocess / Barang Jadi (anak bulanan, pola LP "764/5") */}
                    {reprocessRows.length > 0 ? (
                        <div>
                            <h3 className="flex items-center gap-2 text-xs font-bold text-gray-700 mb-2">
                                <RefreshCw className="h-4 w-4 text-gray-500" />
                                Rincian Reprocess / Barang Jadi ({reprocessRows.length})
                            </h3>
                            <p className="text-xs text-gray-500 mb-3">
                                Pengerjaan barang jadi tanpa baku basah baru (biasanya anak bulanan) — sudah
                                dijumlah ke Total BJD di atas, tapi sengaja tidak ikut Rendemen (tidak ada baku
                                basah baru untuk dibandingkan).
                            </p>
                            <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
                                <table className="w-full text-xs">
                                    <thead>
                                        <tr className="border-b border-gray-300 bg-thead text-left text-[11px] font-semibold text-gray-700">
                                            <th className="px-3 py-2">ID Reprocess</th>
                                            <th className="px-3 py-2 text-right">BJD</th>
                                            <th className="px-3 py-2 text-right">Rendemen</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {reprocessRows.map((rp, idx) => (
                                            <tr key={idx} className="hover:bg-gray-50">
                                                <td className="px-3 py-2 font-mono font-bold text-gray-800">
                                                    {rp.reprocessId ?? `RP-${idx + 1}`}
                                                </td>
                                                <td className="whitespace-nowrap px-3 py-2 text-right font-medium text-gray-800">
                                                    {rp.totalBjd != null ? `${fmtId(rp.totalBjd, 1)} g` : '–'}
                                                </td>
                                                <td className="whitespace-nowrap px-3 py-2 text-right text-gray-900">
                                                    {fmtBpsId(rp.rendemenPctBps)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    ) : null}
                </div>

                {/* Footer Modal. Tautan "Lihat Grafik Tren" dihapus: pilihan grafik
                    vs pembayaran sekarang ditanyakan di depan lewat MitraActionChooser
                    saat kartu di grid diklik. */}
                <div className="shrink-0 bg-band px-6 py-3 border-t border-gray-200 flex items-center justify-end">
                    <DialogClose
                        onClick={onClose}
                        className="rounded-lg border border-gray-300 bg-white px-4 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
                    >
                        Tutup
                    </DialogClose>
                </div>
            </DialogContent>
        </Dialog>
    );
}
