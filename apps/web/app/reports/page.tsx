'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { FileDown, Printer, RefreshCw } from 'lucide-react';
import type { EChartsOption } from 'echarts';
import ProtectedRoute from '@/components/ProtectedRoute';
import LazyEChart from '@/components/charts/LazyEChart';
import {
  getPerformaExpenseSummary,
  getPerformaHarianSummary,
  getMonthlyPayroll,
  getMonthlyPayrollMonths,
  getPerformaExpenseTrend,
  getPerformaPeriods,
  type MonthlyPayrollMonth,
  type PerformaExpenseSummaryResponse,
  type PerformaHarianSummaryResponse,
  type PerformaExpenseTrendPoint,
  type PerformaPeriod,
} from '@/lib/api';
import { useToast } from '@/lib/toast';
import { Segmented } from '@/components/ui/segmented';
import { StatStrip } from '@/components/ui/stat-strip';
import StickyPeriodPicker from '../performa/components/StickyPeriodPicker';
import { formatPeriodLabel } from '../performa/components/periodLabel';
import { downloadPayrollExcel } from '../performa/components/payrollExport';

const fmtRp = (value: number | null | undefined) =>
  value === null || value === undefined
    ? '–'
    : new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
      }).format(value);

const fmtNum = (value: number | null | undefined) =>
  value === null || value === undefined ? '–' : Math.round(value).toLocaleString('id-ID');

const fmtBps = (bps: number | null | undefined) =>
  bps === null || bps === undefined ? '–' : `${(bps / 100).toFixed(2)}%`;

/**
 * Laporan Keuangan & Payroll — seluruh angkanya dari data dashboard Performa
 * (file Pak Anton), bukan dari data pembayaran mitra (/cek) dan bukan dari
 * alur setoran harian. Satu periode = satu minggu gaji.
 */
function ReportsContent() {
  const toast = useToast();
  const [periods, setPeriods] = useState<PerformaPeriod[]>([]);
  const [periodId, setPeriodId] = useState('');
  const [expense, setExpense] = useState<PerformaExpenseSummaryResponse | null>(null);
  const [harian, setHarian] = useState<PerformaHarianSummaryResponse | null>(null);
  const [trend, setTrend] = useState<PerformaExpenseTrendPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  // Sumber data: mingguan (Performa) atau bulanan (file Data Penggajian).
  const [source, setSource] = useState<'mingguan' | 'bulanan'>('mingguan');
  const [monthList, setMonthList] = useState<MonthlyPayrollMonth[]>([]);
  const [month, setMonth] = useState('');

  const loadForPeriod = useCallback(
    async (id: string) => {
      setLoading(true);
      try {
        const [expenseData, harianData] = await Promise.all([
          getPerformaExpenseSummary(id || undefined).catch(() => null),
          getPerformaHarianSummary(id || undefined).catch(() => null),
        ]);
        setExpense(expenseData);
        setHarian(harianData);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Gagal memuat laporan.');
      } finally {
        setLoading(false);
      }
    },
    [toast],
  );

  const loadForMonth = useCallback(
    async (value: string) => {
      setLoading(true);
      try {
        const result = await getMonthlyPayroll(value || undefined);
        setExpense(result.expense);
        setHarian(result.harian);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Gagal memuat penggajian bulanan.');
      } finally {
        setLoading(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    getMonthlyPayrollMonths()
      .then((list) => {
        setMonthList(list);
        setMonth(list[list.length - 1]?.month ?? '');
      })
      .catch(() => {});
  }, []);

  const switchSource = (next: 'mingguan' | 'bulanan') => {
    setSource(next);
    setSearch('');
    if (next === 'bulanan') loadForMonth(month);
    else loadForPeriod(periodId);
  };

  const refresh = () => (source === 'bulanan' ? loadForMonth(month) : loadForPeriod(periodId));

  useEffect(() => {
    (async () => {
      try {
        const [periodList, trendData] = await Promise.all([
          getPerformaPeriods(),
          getPerformaExpenseTrend().catch(() => [] as PerformaExpenseTrendPoint[]),
        ]);
        setPeriods(periodList);
        setTrend(trendData);
        const latest = periodList[periodList.length - 1]?.id ?? '';
        setPeriodId(latest);
        await loadForPeriod(latest);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Gagal memuat daftar periode.');
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePeriodChange = (next: string) => {
    setPeriodId(next);
    loadForPeriod(next);
  };

  const periodRef = expense?.period ?? harian?.period ?? null;
  const periodLabel = periodRef
    ? source === 'bulanan'
      ? periodRef.label
      : formatPeriodLabel(periodRef)
    : undefined;
  const summary = expense?.summary ?? null;
  const harianSummary = harian?.summary ?? null;

  const rows = useMemo(() => {
    const list = (expense?.rows ?? []).filter(
      (row) => (row.netWageRp ?? 0) !== 0 || (row.hk ?? 0) > 0 || (row.totalBjd ?? 0) > 0,
    );
    const term = search.trim().toLowerCase();
    const filtered = term ? list.filter((row) => row.name.toLowerCase().includes(term)) : list;
    return [...filtered].sort((a, b) => (b.netWageRp ?? 0) - (a.netWageRp ?? 0));
  }, [expense, search]);

  const totals = useMemo(() => {
    const list = expense?.rows ?? [];
    const hk = list.reduce((sum, r) => sum + (r.hk ?? 0), 0);
    const baku = list.reduce((sum, r) => sum + (r.totalBakuBasah ?? 0), 0);
    const bjd = list.reduce((sum, r) => sum + (r.totalBjd ?? 0), 0);
    return { hk, baku, bjd, rendemenBps: baku > 0 ? (bjd / baku) * 10000 : null };
  }, [expense]);

  const borongBulananNet = summary?.totalNetWageRp ?? 0;
  const harianNet = harianSummary?.totalUpahBersihRp ?? 0;
  const totalPengeluaran = borongBulananNet + harianNet;

  const chartPoints = useMemo(
    () =>
      source === 'bulanan'
        ? monthList.map((m) => ({ label: m.label, netWageRp: m.netWageRp, harianRp: m.harianRp }))
        : trend,
    [source, monthList, trend],
  );

  const chartOption = useMemo<EChartsOption>(() => {
    if (chartPoints.length === 0) return {};
    return {
      tooltip: { trigger: 'axis', valueFormatter: (value) => fmtRp(Number(value)) },
      legend: { data: ['Borong + Bulanan', 'Anak Harian'], top: 0, right: 10 },
      grid: { left: '3%', right: '4%', bottom: '3%', top: 36, containLabel: true },
      xAxis: { type: 'category', data: chartPoints.map((p) => p.label) },
      yAxis: {
        type: 'value',
        axisLabel: { formatter: (v: number) => `${Math.round(v / 1_000_000)} jt` },
      },
      series: [
        {
          name: 'Borong + Bulanan',
          type: 'bar',
          stack: 'upah',
          data: chartPoints.map((p) => p.netWageRp),
          itemStyle: { color: '#047f2b' },
        },
        {
          name: 'Anak Harian',
          type: 'bar',
          stack: 'upah',
          data: chartPoints.map((p) => p.harianRp),
          itemStyle: { color: '#0ea5a4', borderRadius: [4, 4, 0, 0] },
        },
      ],
    };
  }, [chartPoints]);

  const exportCsv = () => {
    if (!expense) return;
    const q = (value: string | number | null | undefined) =>
      `"${String(value ?? '').replace(/"/g, '""')}"`;
    const lines: string[] = [];
    lines.push('LAPORAN KEUANGAN & PAYROLL SECCA');
    lines.push(`Periode,${q(periodLabel)}`);
    lines.push('');
    lines.push('RINGKASAN');
    lines.push(`Upah Borong,${summary?.totalBorongWageRp ?? summary?.totalPieceworkWageRp ?? 0}`);
    lines.push(`Gaji Bulanan,${summary?.totalBulananWageRp ?? 0}`);
    lines.push(`Subsidi,${summary?.totalSubsidyRp ?? 0}`);
    lines.push(`Premi,${summary?.totalPremiumRp ?? 0}`);
    lines.push(`Uang Makan,${summary?.totalMealAllowanceRp ?? 0}`);
    lines.push(`Potongan,${summary?.totalDeductionRp ?? 0}`);
    lines.push(`Akumulasi Upah Borong/Bulanan,${borongBulananNet}`);
    lines.push(`Upah Anak Harian,${harianNet}`);
    lines.push(`Total Pengeluaran Upah,${totalPengeluaran}`);
    lines.push('');
    lines.push('RINCIAN PER MITRA');
    lines.push('Nama,PIN,Level,HK,Baku Basah (g),BJD (g),Rendemen,Upah Pokok/Borong,Subsidi,Premi,Uang Makan,Potongan,Upah Bersih');
    rows.forEach((r) => {
      lines.push(
        [
          q(r.name),
          q(r.pin),
          q(r.normalizedLevel ?? r.rawUserLevel),
          r.hk ?? '',
          r.totalBakuBasah ?? '',
          r.totalBjd ?? '',
          q(fmtBps(r.rendemenPctBps)),
          r.pieceworkWageRp ?? '',
          r.subsidyRp ?? '',
          r.premiumRp ?? '',
          r.mealAllowanceRp ?? '',
          r.deductionRp ?? '',
          r.netWageRp ?? '',
        ].join(','),
      );
    });
    if (harian && harian.rows.length > 0) {
      lines.push('');
      lines.push('ANAK HARIAN');
      lines.push('Nama,Bagian,Hari Kerja,Upah Bersih');
      harian.rows.forEach((r) =>
        lines.push([q(r.name), q(r.bagian), r.hariKerja ?? '', r.totalUpahRp ?? ''].join(',')),
      );
    }
    const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Laporan_Keuangan_Payroll_${(periodLabel ?? 'periode').replace(/[^\w-]+/g, '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const isEmpty = !loading && periods.length === 0;
  const hasData = !!summary || !!harianSummary;

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Laporan Keuangan &amp; Payroll</h1>
          <p className="mt-1 max-w-2xl text-sm text-gray-700">
            Upah mitra borong, bulanan, dan anak harian. Sumber: dashboard Performa (mingguan) atau Data Penggajian (bulanan).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {monthList.length > 0 ? (
            <Segmented
              label="Sumber data"
              value={source}
              onChange={switchSource}
              options={[
                { value: 'mingguan', label: 'Mingguan' },
                { value: 'bulanan', label: 'Bulanan' },
              ]}
            />
          ) : null}
          {source === 'bulanan' ? (
            <select
              value={month}
              onChange={(event) => {
                setMonth(event.target.value);
                loadForMonth(event.target.value);
              }}
              disabled={loading}
              aria-label="Bulan penggajian"
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800"
            >
              {[...monthList].reverse().map((item) => (
                <option key={item.month} value={item.month}>
                  {item.label}
                </option>
              ))}
            </select>
          ) : (
            <StickyPeriodPicker
              periods={periods}
              value={periodId}
              onChange={handlePeriodChange}
              disabled={loading}
            />
          )}
          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={() =>
              downloadPayrollExcel(expense, harian, periodLabel ?? 'periode').catch(() =>
                toast.error('Gagal membuat file Excel.'),
              )
            }
            disabled={!hasData || loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-sm font-medium text-white hover:bg-brand-800 disabled:opacity-50"
          >
            <FileDown className="h-4 w-4" /> Unduh Excel
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={!expense || loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <FileDown className="h-4 w-4" /> CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!hasData || loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <Printer className="h-4 w-4" /> Cetak
          </button>
        </div>
      </div>

      {isEmpty ? (
        <div className="rounded-lg border border-dashed border-gray-200 bg-white p-12 text-center">
          <p className="text-sm font-medium text-gray-700">Belum ada data periode</p>
          <p className="mt-1 text-xs text-gray-500">Upload data dulu di halaman Dashboard Performa.</p>
        </div>
      ) : null}

      {!isEmpty && !loading && !hasData ? (
        <div className="rounded-lg border border-dashed border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
          Periode ini belum punya rincian payroll (format lama). Pilih periode yang lebih baru.
        </div>
      ) : null}

      {hasData ? (
        <>
          <StatStrip
            items={[
              { label: 'Total pengeluaran upah', value: fmtRp(totalPengeluaran), hint: periodLabel ?? undefined },
              {
                label: 'Upah borong',
                value: fmtRp(summary?.totalBorongWageRp ?? summary?.totalPieceworkWageRp ?? 0),
                hint: summary?.totalBorongCount ? `${summary.totalBorongCount} mitra` : undefined,
              },
              {
                label: 'Gaji bulanan',
                value: fmtRp(summary?.totalBulananWageRp ?? 0),
                hint: summary?.totalBulananCount ? `${summary.totalBulananCount} mitra` : undefined,
              },
              {
                label: 'Anak harian',
                value: fmtRp(harianNet),
                hint: harianSummary ? `${harianSummary.totalPeople} orang` : undefined,
              },
            ]}
          />

          {summary ? (
            <dl className="grid gap-x-10 gap-y-2 rounded-lg border border-gray-300 bg-white p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  ['Subsidi', fmtRp(summary.totalSubsidyRp)],
                  ['Premi', fmtRp(summary.totalPremiumRp)],
                  ['Uang makan', fmtRp(summary.totalMealAllowanceRp)],
                  ['Potongan', `-${fmtRp(Math.abs(summary.totalDeductionRp))}`],
                  ...(source === 'mingguan' || totals.bjd > 0
                    ? [
                        ['Total HK', fmtNum(totals.hk)],
                        ['Baku basah', `${fmtNum(totals.baku)} g`],
                        ['BJD', `${fmtNum(totals.bjd)} g`],
                        ['Rendemen', fmtBps(totals.rendemenBps)],
                        ...(totals.bjd > 0
                          ? [['Upah per kg BJD', fmtRp((summary.totalNetWageRp / totals.bjd) * 1000)]]
                          : []),
                      ]
                    : []),
                ] as Array<[string, string]>
              ).map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3 border-b border-gray-200 pb-2">
                  <dt className="text-gray-600">{label}</dt>
                  <dd className="font-medium tabular-nums text-gray-900">{value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </>
      ) : null}

      {chartPoints.length > 0 ? (
        <div className="rounded-lg border border-gray-300 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold text-gray-700">Pengeluaran Upah per {source === 'bulanan' ? 'Bulan' : 'Periode'}</h2>
          <LazyEChart option={chartOption} height={300} />
        </div>
      ) : null}

      {rows.length > 0 || search ? (
        <div className="overflow-hidden rounded-lg border border-gray-300 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-lg border-b border-gray-300 bg-band px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-gray-800">Rincian Upah per Mitra</h2>
              <p className="text-xs text-gray-500">{rows.length} mitra, urut dari upah bersih terbesar</p>
            </div>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nama..."
              className="w-48 rounded-lg border border-gray-300 bg-gray-50 px-3 py-1.5 text-sm focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-xs font-medium text-gray-700">
                  <th className="px-4 py-2">Nama</th>
                  <th className="hidden px-4 py-2 md:table-cell">Level</th>
                  <th className="hidden px-4 py-2 text-right md:table-cell">HK</th>
                  <th className="hidden px-4 py-2 text-right md:table-cell">BJD (g)</th>
                  <th className="hidden px-4 py-2 text-right md:table-cell">Rendemen</th>
                  <th className="hidden px-4 py-2 text-right md:table-cell">Upah Pokok/Borong</th>
                  <th className="hidden px-4 py-2 text-right md:table-cell">Subsidi+Premi+Makan</th>
                  <th className="hidden px-4 py-2 text-right md:table-cell">Potongan</th>
                  <th className="px-4 py-2 text-right">Upah Bersih</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.personId} className="border-b border-gray-50 last:border-0 hover:bg-brand-50">
                    <td className="px-4 py-2 font-medium text-gray-900">
                      {row.name}
                      <span className="block text-xs font-normal text-gray-600 md:hidden">
                        {fmtNum(row.hk)} HK, BJD {fmtNum(row.totalBjd)} g, rendemen {fmtBps(row.rendemenPctBps)}
                        {row.deductionRp ? `, potongan ${fmtRp(Math.abs(row.deductionRp))}` : ''}
                      </span>
                    </td>
                    <td className="hidden px-4 py-2 text-xs text-gray-500 md:table-cell">{row.normalizedLevel ?? row.rawUserLevel ?? '–'}</td>
                    <td className="hidden px-4 py-2 text-right tabular-nums md:table-cell">{fmtNum(row.hk)}</td>
                    <td className="hidden px-4 py-2 text-right tabular-nums md:table-cell">{fmtNum(row.totalBjd)}</td>
                    <td className="hidden px-4 py-2 text-right tabular-nums md:table-cell">{fmtBps(row.rendemenPctBps)}</td>
                    <td className="hidden px-4 py-2 text-right tabular-nums md:table-cell">{fmtRp(row.pieceworkWageRp)}</td>
                    <td className="hidden px-4 py-2 text-right tabular-nums md:table-cell">
                      {fmtRp((row.subsidyRp ?? 0) + (row.premiumRp ?? 0) + (row.mealAllowanceRp ?? 0))}
                    </td>
                    <td className="hidden px-4 py-2 text-right tabular-nums whitespace-nowrap text-red-700 md:table-cell">
                      {row.deductionRp ? `-${fmtRp(Math.abs(row.deductionRp))}` : '–'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 text-right font-semibold tabular-nums text-gray-900">{fmtRp(row.netWageRp)}</td>
                  </tr>
                ))}
              </tbody>
              {summary && !search ? (
                <tfoot>
                  <tr className="border-t border-gray-200 bg-gray-50 text-xs font-semibold text-gray-700">
                    <td className="px-4 py-2.5">Total</td>
                    <td className="hidden md:table-cell" colSpan={7} />
                    <td className="px-4 py-2.5 text-right tabular-nums">{fmtRp(summary.totalNetWageRp)}</td>
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
        </div>
      ) : null}

      {harian && harian.byBagian.length > 0 ? (
        <div className="overflow-hidden rounded-lg border border-gray-300 bg-white">
          <div className="rounded-t-lg border-b border-gray-300 bg-band px-4 py-3">
            <h2 className="text-sm font-semibold text-gray-800">Anak Harian per Bagian</h2>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs font-medium text-gray-700">
                <th className="px-4 py-2">Bagian</th>
                <th className="px-4 py-2 text-right">Orang</th>
                <th className="px-4 py-2 text-right">Total Upah</th>
              </tr>
            </thead>
            <tbody>
              {harian.byBagian.map((item) => (
                <tr key={item.bagian} className="border-b border-gray-50 last:border-0">
                  <td className="px-4 py-2 font-medium text-gray-800">{item.bagian}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{item.count}</td>
                  <td className="px-4 py-2 text-right font-semibold tabular-nums">{fmtRp(item.totalUpahRp)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <p className="text-xs text-gray-500">
        Rincian lebih lengkap per mitra ada di{' '}
        <Link href="/performa/payroll" className="font-medium text-brand-700 hover:underline">
          Payroll &amp; Biaya Borong/Bulanan
        </Link>
        .
      </p>
    </div>
  );
}

export default function ReportsPage() {
  return (
    <ProtectedRoute>
      <ReportsContent />
    </ProtectedRoute>
  );
}
