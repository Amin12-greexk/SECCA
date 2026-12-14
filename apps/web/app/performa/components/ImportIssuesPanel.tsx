'use client';

import type { PerformaImportResponse } from '@/lib/api';

export type ImportReport = {
    issues: NonNullable<PerformaImportResponse['formulaIssues']>;
    uncached: number;
    others: number;
};

/** `null` kalau tidak ada yang perlu diberitahukan. */
export function toImportReport(result: PerformaImportResponse): ImportReport | null {
    const warnings = result.warnings ?? [];
    const issues = result.formulaIssues ?? [];
    const uncached = warnings.filter((warning) => warning.kind === 'uncachedFormula').length;
    // Tanpa `kind` = catatan isi baris (NO. LP tidak lazim, berat basah kosong).
    const others = warnings.filter((warning) => !warning.kind).length;
    return issues.length || uncached || others ? { issues, uncached, others } : null;
}

export default function ImportIssuesPanel({
    report,
    onClose,
}: {
    report: ImportReport;
    onClose: () => void;
}) {
    const serious = report.issues.length > 0;

    return (
        <div
            role={serious ? 'alert' : 'status'}
            className={`rounded-xl border p-4 text-sm ${
                serious
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : 'border-gray-200 bg-gray-50 text-gray-700'
            }`}
        >
            <div className="flex items-start justify-between gap-3">
                <p className="font-semibold">
                    {serious
                        ? '⚠️ Ada rumus error di file — data di sel tersebut tidak terbaca'
                        : 'Catatan upload'}
                </p>
                <button type="button" onClick={onClose} className="shrink-0 text-xs font-medium underline">
                    Tutup
                </button>
            </div>

            {serious ? (
                <>
                    <ul className="mt-2 max-h-72 space-y-2 overflow-y-auto text-xs">
                        {report.issues.map((issue) => (
                            <li key={issue.sheetName} className="rounded-lg bg-white/70 px-3 py-2">
                                <p className="font-semibold">
                                    Sheet “{issue.sheetName}”
                                    {issue.rows > 0 ? ` — ${issue.rows} baris` : ''}
                                </p>
                                {issue.columns.length > 0 ? (
                                    <p className="mt-0.5">
                                        {issue.columns.map((column) => `${column.label} (${column.rows})`).join(', ')}
                                    </p>
                                ) : null}
                                {issue.unnamedRows > 0 ? (
                                    <p className="mt-0.5">
                                        {issue.unnamedRows} baris berisi angka tapi kolom Nama-nya error, jadi tidak masuk
                                        ke mitra yang benar.
                                    </p>
                                ) : null}
                            </li>
                        ))}
                    </ul>
                    <p className="mt-2 text-xs font-semibold">
                        Cara memperbaiki: buka file di Excel bersama file sumber yang dipakai rumusnya, perbarui link
                        (Data → Edit Links / Workbook Links) sampai angkanya muncul, simpan, lalu upload lagi. Periode
                        yang sama otomatis diganti.
                    </p>
                </>
            ) : null}

            {report.uncached > 0 ? (
                <p className="mt-2 text-xs">
                    {report.uncached} sel berumus tidak punya nilai tersimpan. Kalau ada angka yang kosong di dashboard,
                    tekan Ctrl+Alt+F9 di Excel, simpan, lalu upload lagi.
                </p>
            ) : null}
            {report.others > 0 ? (
                <p className="mt-2 text-xs">
                    {report.others} baris punya NO. LP tidak lazim atau berat basah kosong.
                </p>
            ) : null}
        </div>
    );
}
