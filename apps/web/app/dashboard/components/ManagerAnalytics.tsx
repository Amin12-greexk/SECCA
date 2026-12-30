'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LineChart } from '@mui/x-charts/LineChart';
import { PieChart } from '@mui/x-charts/PieChart';
import { RefreshCw } from 'lucide-react';
import Alert from '@/components/Alert';
import LazyEChart from '@/components/charts/LazyEChart';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { StatStrip } from '@/components/ui/stat-strip';
import type { EChartsOption } from 'echarts';
import {
    getManagerGradeUsage,
    getManagerCapacity,
    getManagerWorkerPerformance,
    getManagerRealPerforma,
    type GradeUsageResponse,
    type CapacityResponse,
    type WorkerPerformanceResponse,
    type RealPerformaResponse,
    type GradeUsageRow,
} from '@/lib/api';

/* ─── Helpers ─────────────────────────────────────────────────── */

const fmt = (value: number, fd = 0) =>
    new Intl.NumberFormat('id-ID', { minimumFractionDigits: fd, maximumFractionDigits: fd }).format(value);

const fmtPct = (bps: number | null | undefined) =>
    bps == null ? '–' : `${fmt(bps / 100, 1)}%`;

const fmtTime = (v: Date) =>
    new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(v);

function getDefaultRange() {
    const to = new Date();
    const from = new Date();
    from.setDate(from.getDate() - 90);
    return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}

function useAnimatedNumber(target: number, duration = 700) {
    const [value, setValue] = useState(target);
    const valueRef = useRef(target);

    useEffect(() => {
        valueRef.current = value;
    }, [value]);

    useEffect(() => {
        const from = valueRef.current;
        if (from === target) return;

        let rafId = 0;
        let start: number | null = null;

        const tick = (timestamp: number) => {
            if (start == null) start = timestamp;
            const progress = Math.min((timestamp - start) / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            const next = from + (target - from) * eased;
            valueRef.current = next;
            setValue(next);

            if (progress < 1) {
                rafId = window.requestAnimationFrame(tick);
            }
        };

        rafId = window.requestAnimationFrame(tick);
        return () => window.cancelAnimationFrame(rafId);
    }, [target, duration]);

    return value;
}

/* ─── Palette ─────────────────────────────────────────────────── */

// Enam grade terbesar + "Lainnya" (abu-abu).
const DONUT_COLORS = ['#059833', '#2563eb', '#d97706', '#7c3aed', '#0891b2', '#db2777', '#9ca3af'];

/* ─── SVG Area Chart ──────────────────────────────────────────── */

function AreaChart({ data, height = 300 }: {
    data: { label: string; value: number; sublabel?: string }[];
    height?: number;
}) {
    if (data.length === 0) return null;

    return (
        <div className="w-full">
            <LineChart
                height={height}
                margin={{ top: 24, right: 20, bottom: 54, left: 64 }}
                xAxis={[
                    {
                        scaleType: 'point',
                        data: data.map((point) => point.label),
                        tickLabelStyle: { fontSize: 12, fill: '#4b5563' },
                    },
                ]}
                yAxis={[
                    {
                        min: 0,
                        tickLabelStyle: { fontSize: 12, fill: '#4b5563' },
                        valueFormatter: (value: number | null) => fmt(Number(value ?? 0)),
                    },
                ]}
                series={[
                    {
                        id: 'weekly-total',
                        label: 'Total Gram',
                        data: data.map((point) => point.value),
                        valueFormatter: (value) => `${fmt(Number(value ?? 0), 1)} gr`,
                        area: true,
                        color: '#059833',
                        curve: 'monotoneX',
                        showMark: true,
                    },
                ]}
                sx={{
                    '& .MuiAreaElement-root': {
                        fill: 'rgba(5, 152, 51, 0.12)',
                    },
                    '& .MuiLineElement-root': {
                        strokeWidth: 2.5,
                    },
                    '& .MuiMarkElement-root': {
                        stroke: '#059833',
                        fill: '#fff',
                    },
                }}
            />
        </div>
    );
}

/* ─── SVG Donut Chart ─────────────────────────────────────────── */

function DonutChart({ rows, total, title }: {
    rows: GradeUsageRow[];
    total: number;
    title: string;
}) {
    const animatedTotal = useAnimatedNumber(total, 650);

    const normalizedRows = useMemo(() => {
        if (rows.length === 0 || total <= 0) return [];
        const sorted = [...rows].sort((a, b) => b.gram - a.gram);
        if (sorted.length <= 6) return sorted;
        const head = sorted.slice(0, 6);
        const tail = sorted.slice(6);
        const otherGram = tail.reduce((sum, row) => sum + row.gram, 0);
        const otherLp = tail.reduce((sum, row) => sum + row.lpCount, 0);
        return [
            ...head,
            {
                key: 'Lainnya',
                gram: Math.round(otherGram * 100) / 100,
                percentage: Math.round((otherGram / total) * 10000) / 100,
                lpCount: otherLp,
            },
        ];
    }, [rows, total]);

    const segments = useMemo(
        () =>
            normalizedRows.map((row, index) => ({
                ...row,
                id: index,
                value: row.gram,
                label: row.key,
                color: DONUT_COLORS[index % DONUT_COLORS.length],
            })),
        [normalizedRows],
    );

    return (
        <div className="flex flex-col items-center">
            {title ? <p className="mb-2 text-sm font-semibold text-gray-700">{title}</p> : null}
            {rows.length === 0 ? (
                <div className="flex h-[230px] items-center justify-center text-sm text-gray-600">
                    Tidak ada data
                </div>
            ) : (
                <>
                    <div className="relative">
                        <PieChart
                            height={240}
                            series={[
                                {
                                    data: segments,
                                    innerRadius: 68,
                                    outerRadius: 104,
                                    paddingAngle: 1.6,
                                    cornerRadius: 2,
                                    highlighted: { additionalRadius: 6 },
                                    faded: { color: 'rgba(100, 116, 139, 0.15)' },
                                    valueFormatter: (item) => {
                                        const row = segments.find((segment) => segment.id === item.id);
                                        if (!row) return '';
                                        return `${fmt(row.gram, 1)} gr - ${row.lpCount} LP - ${row.percentage.toFixed(1)}%`;
                                    },
                                },
                            ]}
                            hideLegend
                        />
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                            <p className="text-lg font-semibold text-gray-900">{fmt(animatedTotal, 0)}</p>
                            <p className="text-xs text-gray-600">gram</p>
                        </div>
                    </div>

                    <div className="mt-2 w-full max-w-[420px] space-y-2">
                        {segments.map((segment) => (
                            <div key={segment.key} className="grid grid-cols-[auto_1fr_auto] items-center gap-2 text-xs">
                                <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: segment.color }} />
                                <div className="min-w-0">
                                    <div className="truncate text-gray-700 font-medium">{segment.key}</div>
                                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                                        <div
                                            className="h-full rounded-full"
                                            style={{
                                                width: `${Math.min(segment.percentage, 100)}%`,
                                                backgroundColor: segment.color,
                                                transition: 'width 450ms ease',
                                            }}
                                        />
                                    </div>
                                </div>
                                <span className="text-right text-gray-500 font-medium">{segment.percentage.toFixed(1)}%</span>
                            </div>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
}

/* --- Main Component -------------------------------------------- */

export default function ManagerAnalytics() {
    const defaults = getDefaultRange();
    const [from, setFrom] = useState(defaults.from);
    const [to, setTo] = useState(defaults.to);
    const [activeTab, setActiveTab] = useState<'performa' | 'capacity' | 'grades'>('performa');
    const [trendGranularity, setTrendGranularity] = useState<'weekly' | 'daily'>('weekly');
    const [groupBy, setGroupBy] = useState<'combo' | 'shape' | 'feather' | 'color'>('combo');
    const [metric, setMetric] = useState<'initial' | 'dry'>('initial');
    const [productionScope, setProductionScope] = useState<'ALL' | 'FACTORY_ONLY' | 'MINIPLANT_ONLY'>('ALL');

    const [realPerforma, setRealPerforma] = useState<RealPerformaResponse | null>(null);
    const [capacity, setCapacity] = useState<CapacityResponse | null>(null);
    const [workerPerf, setWorkerPerf] = useState<WorkerPerformanceResponse | null>(null);
    const [gradeUsage, setGradeUsage] = useState<GradeUsageResponse | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
    const [mitraSearch, setMitraSearch] = useState('');

    /* Derived donut data */
    const [comboUsage, setComboUsage] = useState<GradeUsageResponse | null>(null);
    const [featherUsage, setFeatherUsage] = useState<GradeUsageResponse | null>(null);
    const [colorUsage, setColorUsage] = useState<GradeUsageResponse | null>(null);

    const loadData = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [realPerf, cap, wPerf, tableUsage, comboRes, featherRes, colorRes] = await Promise.all([
                getManagerRealPerforma({ from, to, productionScope }),
                getManagerCapacity({ from, to, productionScope }),
                getManagerWorkerPerformance({ from, to, productionScope }),
                getManagerGradeUsage({ from, to, groupBy, metric, productionScope }),
                groupBy === 'combo' ? null : getManagerGradeUsage({ from, to, groupBy: 'combo', metric, productionScope }),
                groupBy === 'feather' ? null : getManagerGradeUsage({ from, to, groupBy: 'feather', metric, productionScope }),
                groupBy === 'color' ? null : getManagerGradeUsage({ from, to, groupBy: 'color', metric, productionScope }),
            ]);

            setRealPerforma(realPerf);
            setCapacity(cap);
            setWorkerPerf(wPerf);
            setGradeUsage(tableUsage);
            
            setComboUsage(groupBy === 'combo' ? tableUsage : comboRes);
            setFeatherUsage(groupBy === 'feather' ? tableUsage : featherRes);
            setColorUsage(groupBy === 'color' ? tableUsage : colorRes);

            setLastUpdatedAt(new Date());
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal memuat data analitik.');
        } finally {
            setLoading(false);
        }
    }, [from, to, groupBy, metric, productionScope]);

    useEffect(() => { loadData(); }, [loadData]);

    /* ECharts Interactive Options */
    const productionTrendOption = useMemo<EChartsOption>(() => {
        if (!realPerforma) return {};
        const isDaily = trendGranularity === 'daily';
        const dataList = isDaily ? (realPerforma.dailyStats ?? []) : realPerforma.periodStats;
        if (!dataList.length) return {};

        const labels = isDaily
            ? (dataList as typeof realPerforma.dailyStats & Array<unknown>).map(d => d.dateStr)
            : realPerforma.periodStats.map(p => p.periodName);

        const bakuData = dataList.map(d => d.totalBakuKering);
        const bjdData = dataList.map(d => d.totalBjd);

        return {
            tooltip: { trigger: 'axis' },
            legend: { data: ['Baku Kering (gr)', 'Barang Jadi Output (gr)'], top: 0 },
            grid: { left: 50, right: 20, top: 36, bottom: 55 },
            dataZoom: [
                { type: 'inside', start: 0, end: 100, throttle: 50 },
                { type: 'slider', start: 0, end: 100, height: 18, bottom: 5, borderColor: '#e2e8f0', fillerColor: 'rgba(5, 152, 51, 0.12)', handleStyle: { color: '#059833' } },
            ],
            xAxis: { type: 'category', data: labels, axisLine: { lineStyle: { color: '#cbd5e1' } }, axisLabel: { color: '#4b5563', fontSize: 12 } },
            yAxis: { type: 'value', axisLine: { show: false }, splitLine: { lineStyle: { color: '#f1f5f9' } }, axisLabel: { color: '#4b5563', fontSize: 12 } },
            series: [
                {
                    name: 'Baku Kering (gr)',
                    type: 'line',
                    smooth: true,
                    data: bakuData,
                    itemStyle: { color: '#2563eb' },
                    lineStyle: { width: 2 },
                },
                {
                    name: 'Barang Jadi Output (gr)',
                    type: 'line',
                    smooth: true,
                    data: bjdData,
                    itemStyle: { color: '#059833' },
                    lineStyle: { width: 2 },
                    areaStyle: { color: 'rgba(5, 152, 51, 0.12)' },
                },
            ],
        };
    }, [realPerforma, trendGranularity]);

    const efficiencyTrendOption = useMemo<EChartsOption>(() => {
        if (!realPerforma) return {};
        const isDaily = trendGranularity === 'daily';
        const dataList = isDaily ? (realPerforma.dailyStats ?? []) : realPerforma.periodStats;
        if (!dataList.length) return {};

        const labels = isDaily
            ? (dataList as typeof realPerforma.dailyStats & Array<unknown>).map(d => d.dateStr)
            : realPerforma.periodStats.map(p => p.periodName);

        return {
            tooltip: { trigger: 'axis', valueFormatter: (v) => `${(Number(v) / 100).toFixed(1)}%` },
            legend: { type: 'scroll', data: ['Rendemen Utama %', 'Rendemen Net %', 'Susut Proses %', 'Susut Hilang %'], top: 0 },
            grid: { left: 45, right: 20, top: 36, bottom: 55 },
            dataZoom: [
                { type: 'inside', start: 0, end: 100, throttle: 50 },
                { type: 'slider', start: 0, end: 100, height: 18, bottom: 5, borderColor: '#e2e8f0', fillerColor: 'rgba(5, 152, 51, 0.12)', handleStyle: { color: '#059833' } },
            ],
            xAxis: { type: 'category', data: labels, axisLine: { lineStyle: { color: '#cbd5e1' } }, axisLabel: { color: '#4b5563', fontSize: 12 } },
            yAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9' } }, axisLabel: { color: '#4b5563', fontSize: 12, formatter: (v: number) => `${(v / 100).toFixed(0)}%` } },
            series: [
                { name: 'Rendemen Utama %', type: 'line', smooth: true, data: dataList.map(p => p.rendemenPctBps), itemStyle: { color: '#059833' }, lineStyle: { width: 2 } },
                { name: 'Rendemen Net %', type: 'line', smooth: true, data: dataList.map(p => p.rendemenNetPctBps), itemStyle: { color: '#0d9488' }, lineStyle: { width: 2 } },
                { name: 'Susut Proses %', type: 'line', smooth: true, data: dataList.map(p => p.susutProsesPctBps), itemStyle: { color: '#d97706' }, lineStyle: { width: 2 } },
                { name: 'Susut Hilang %', type: 'line', smooth: true, data: dataList.map(p => p.susutHilangPctBps), itemStyle: { color: '#e11d48' }, lineStyle: { width: 2 } },
            ],
        };
    }, [realPerforma, trendGranularity]);

    const filteredWorkerRows = useMemo(() => {
        if (!realPerforma?.workerRows) return [];
        if (!mitraSearch.trim()) return realPerforma.workerRows;
        const q = mitraSearch.toLowerCase();
        return realPerforma.workerRows.filter(w => w.workerName.toLowerCase().includes(q));
    }, [realPerforma, mitraSearch]);

    const scaleLabel = trendGranularity === 'daily' ? 'harian' : 'mingguan';

    return (
        <div className="space-y-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                <div className="flex flex-wrap items-end gap-3">
                    <label className="text-xs text-gray-600">
                        Dari
                        <Input
                            type="date"
                            value={from}
                            onChange={(e) => setFrom(e.target.value)}
                            className="mt-1 h-9 w-40"
                        />
                    </label>
                    <label className="text-xs text-gray-600">
                        Sampai
                        <Input
                            type="date"
                            value={to}
                            onChange={(e) => setTo(e.target.value)}
                            className="mt-1 h-9 w-40"
                        />
                    </label>
                    <Segmented
                        label="Lingkup produksi"
                        value={productionScope}
                        onChange={setProductionScope}
                        options={[
                            { value: 'ALL', label: 'Semua' },
                            { value: 'FACTORY_ONLY', label: 'Pabrik' },
                            { value: 'MINIPLANT_ONLY', label: 'Miniplant' },
                        ]}
                    />
                </div>
                <div className="flex items-center gap-3">
                    {lastUpdatedAt && (
                        <span className="text-xs text-gray-600">Diperbarui {fmtTime(lastUpdatedAt)}</span>
                    )}
                    <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
                        <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                        Refresh
                    </Button>
                </div>
            </div>

            <div role="tablist" aria-label="Analitik" className="flex gap-5 overflow-x-auto border-b border-gray-200">
                {(
                    [
                        ['performa', 'Performa'],
                        ['capacity', 'Kapasitas & alur LP'],
                        ['grades', 'Distribusi grade'],
                    ] as const
                ).map(([key, label]) => (
                    <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={activeTab === key}
                        onClick={() => setActiveTab(key)}
                        className={`-mb-px shrink-0 border-b-2 pb-2.5 pt-1 text-sm ${
                            activeTab === key
                                ? 'border-brand-600 font-medium text-gray-900'
                                : 'border-transparent text-gray-600 hover:text-gray-900'
                        }`}
                    >
                        {label}
                    </button>
                ))}
            </div>

            {error && <Alert variant="error">{error}</Alert>}

            {loading && !realPerforma && (
                <p role="status" className="py-16 text-center text-sm text-gray-600">Memuat data analitik...</p>
            )}

            {!error && realPerforma && (
                <div className={loading ? 'opacity-60 transition-opacity' : undefined}>
                    {activeTab === 'performa' && (
                        <div className="space-y-5">
                            <StatStrip
                                items={[
                                    {
                                        label: 'Barang jadi',
                                        value: `${fmt(realPerforma.summary.totalBjd, 0)} gr`,
                                        hint: `dari ${realPerforma.summary.totalSetoranLp} LP setor`,
                                    },
                                    { label: 'Baku kering', value: `${fmt(realPerforma.summary.totalBakuKering, 0)} gr` },
                                    {
                                        label: 'Rendemen utama',
                                        value: fmtPct(realPerforma.summary.overallRendemenBps),
                                        hint: 'barang jadi / baku kering',
                                    },
                                    { label: 'Mitra aktif', value: realPerforma.summary.totalActiveWorkers },
                                ]}
                            />

                            <div className="rounded-lg border border-gray-300 bg-white">
                                <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-lg border-b border-gray-300 bg-band px-4 py-3">
                                    <h2 className="text-sm font-semibold text-gray-900">Tren {scaleLabel}</h2>
                                    <Segmented
                                        label="Skala grafik"
                                        value={trendGranularity}
                                        onChange={setTrendGranularity}
                                        options={[
                                            { value: 'weekly', label: 'Per minggu' },
                                            { value: 'daily', label: 'Per hari' },
                                        ]}
                                    />
                                </div>
                                <div className="grid grid-cols-1 divide-y divide-gray-200 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
                                    <div className="min-w-0 p-4">
                                        <h3 className="mb-3 text-sm text-gray-700">Volume: baku kering dan barang jadi (gr)</h3>
                                        <LazyEChart option={productionTrendOption} height={300} />
                                    </div>
                                    <div className="min-w-0 p-4">
                                        <h3 className="mb-3 text-sm text-gray-700">Efisiensi: rendemen dan susut (%)</h3>
                                        <LazyEChart option={efficiencyTrendOption} height={300} />
                                    </div>
                                </div>
                            </div>

                            <div className="rounded-lg border border-gray-300 bg-white">
                                <div className="flex flex-col gap-3 rounded-t-lg border-b border-gray-300 bg-band px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                                    <h2 className="text-sm font-semibold text-gray-900">Peringkat dan kapasitas mitra</h2>
                                    <Input
                                        type="search"
                                        aria-label="Cari nama mitra"
                                        placeholder="Cari nama mitra"
                                        value={mitraSearch}
                                        onChange={(e) => setMitraSearch(e.target.value)}
                                        className="h-9 sm:w-60"
                                    />
                                </div>

                                <div className="overflow-x-auto">
                                    <table className="w-full whitespace-nowrap text-left text-sm tabular-nums">
                                        <thead className="bg-thead text-xs text-gray-700">
                                            <tr className="border-b border-gray-200">
                                                <th className="px-4 py-2.5 font-medium">No.</th>
                                                <th className="px-3 py-2.5 font-medium">Mitra</th>
                                                <th className="px-3 py-2.5 text-right font-medium">Rata-rata/HK</th>
                                                <th className="px-3 py-2.5 font-medium">Kapasitas</th>
                                                <th className="px-3 py-2.5 text-right font-medium">Barang jadi</th>
                                                <th className="px-3 py-2.5 text-right font-medium">Baku kering</th>
                                                <th className="px-3 py-2.5 text-right font-medium">Rendemen</th>
                                                <th className="px-4 py-2.5 text-right font-medium">Hari kerja</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-200">
                                            {filteredWorkerRows.length === 0 ? (
                                                <tr>
                                                    <td colSpan={8} className="py-8 text-center text-gray-600">
                                                        Tidak ada mitra yang cocok.
                                                    </td>
                                                </tr>
                                            ) : (
                                                filteredWorkerRows.map((row, idx) => (
                                                    <tr key={row.workerId} className="hover:bg-brand-50">
                                                        <td className="px-4 py-2.5 text-gray-600">{idx + 1}</td>
                                                        <td className="px-3 py-2.5 font-medium text-gray-900">{row.workerName}</td>
                                                        <td className="px-3 py-2.5 text-right font-medium text-gray-900">
                                                            {fmt(row.dailyGramPerHk, 1)} gr
                                                        </td>
                                                        <td className="px-3 py-2.5 text-gray-700">
                                                            {row.capacityBand}
                                                            {row.isWarning && (
                                                                <Badge tone="danger" className="ml-2">&lt; 25 gr/HK</Badge>
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-2.5 text-right text-gray-900">{fmt(row.totalBjd, 0)} gr</td>
                                                        <td className="px-3 py-2.5 text-right text-gray-600">{fmt(row.totalBakuKering, 0)} gr</td>
                                                        <td className="px-3 py-2.5 text-right text-gray-900">{fmtPct(row.rendemenPctBps)}</td>
                                                        <td className="px-4 py-2.5 text-right text-gray-600">{row.hk}</td>
                                                    </tr>
                                                ))
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'capacity' && capacity && (
                        <div className="space-y-5">
                            <StatStrip
                                items={[
                                    { label: 'Total gram', value: `${fmt(capacity.summary.totalGram, 1)} gr` },
                                    { label: 'Total LP', value: fmt(capacity.summary.totalLp) },
                                    { label: 'Rata-rata per LP', value: `${fmt(capacity.summary.avgGramPerLp, 1)} gr` },
                                    {
                                        label: 'Hari kerja',
                                        value: capacity.summary.workingDays ?? 0,
                                        hint: `dalam ${capacity.weekly.length} minggu`,
                                    },
                                ]}
                            />
                            {capacity.weekly.length > 0 && (
                                <div className="rounded-lg border border-gray-300 bg-white p-4">
                                    <h2 className="mb-2 text-sm font-semibold text-gray-900">Berat pecah bon per minggu</h2>
                                    <AreaChart
                                        data={capacity.weekly.map((w) => ({
                                            label: w.weekStart,
                                            value: w.totalGram,
                                            sublabel: `${w.lpCount} LP`,
                                        }))}
                                    />
                                </div>
                            )}
                        </div>
                    )}

                    {activeTab === 'grades' && gradeUsage && (
                        <div className="grid grid-cols-1 divide-y divide-gray-200 rounded-lg border border-gray-300 bg-white md:grid-cols-3 md:divide-x md:divide-y-0">
                            <div className="p-4">
                                <DonutChart title="Bentuk/Bulu/Warna" rows={comboUsage?.rows ?? []} total={comboUsage?.totalGram ?? 0} />
                            </div>
                            <div className="p-4">
                                <DonutChart title="Grade bulu" rows={featherUsage?.rows ?? []} total={featherUsage?.totalGram ?? 0} />
                            </div>
                            <div className="p-4">
                                <DonutChart title="Grade warna" rows={colorUsage?.rows ?? []} total={colorUsage?.totalGram ?? 0} />
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
