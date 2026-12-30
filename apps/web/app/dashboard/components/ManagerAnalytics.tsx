'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import Alert from '@/components/Alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { cn } from '@/lib/utils';
import {
    getManagerCapacity,
    getManagerGradeUsage,
    getManagerRealPerforma,
    type CapacityResponse,
    type GradeUsageResponse,
    type RealPerformaResponse,
    type RealPerformaWorkerRow,
} from '@/lib/api';
import { Change, Panel } from './parts';
import { addDays, dayLabel, fillWeeks, fmt, perHundred, todayIso, weekLabel, weekStartOf } from './weeks';

type Range = '4' | '8' | '13' | 'custom';
type Scope = 'ALL' | 'FACTORY_ONLY' | 'MINIPLANT_ONLY';
type GradeGroup = 'combo' | 'feather' | 'color';

const FIRST_ROWS = 10;
const FIRST_CARDS = 8;

/** `weeks` minggu kerja terakhir (Kamis-Rabu), termasuk minggu yang sedang berjalan. */
function lastWeeks(weeks: number) {
    const to = todayIso();
    return { from: addDays(weekStartOf(to), -7 * (weeks - 1)), to };
}

export default function ManagerAnalytics() {
    const [range, setRange] = useState<Range>('8');
    const [{ from, to }, setDates] = useState(() => lastWeeks(8));
    const [scope, setScope] = useState<Scope>('ALL');

    const [result, setResult] = useState<RealPerformaResponse | null>(null);
    const [capacity, setCapacity] = useState<CapacityResponse | null>(null);
    const [grades, setGrades] = useState<Record<GradeGroup, GradeUsageResponse> | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const loadData = useCallback(async () => {
        if (!from || !to) return;
        setLoading(true);
        setError(null);
        try {
            const usage = (groupBy: GradeGroup) =>
                getManagerGradeUsage({ from, to, groupBy, metric: 'initial', productionScope: scope });
            const [nextResult, nextCapacity, combo, feather, color] = await Promise.all([
                getManagerRealPerforma({ from, to, productionScope: scope }),
                getManagerCapacity({ from, to, productionScope: scope }),
                usage('combo'),
                usage('feather'),
                usage('color'),
            ]);
            setResult(nextResult);
            setCapacity(nextCapacity);
            setGrades({ combo, feather, color });
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal memuat data dashboard.');
        } finally {
            setLoading(false);
        }
    }, [from, to, scope]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const changeRange = (next: Range) => {
        setRange(next);
        if (next !== 'custom') setDates(lastWeeks(Number(next)));
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-end gap-3">
                <Segmented
                    label="Rentang waktu"
                    value={range}
                    onChange={changeRange}
                    options={[
                        { value: '4', label: '4 minggu' },
                        { value: '8', label: '8 minggu' },
                        { value: '13', label: '3 bulan' },
                        { value: 'custom', label: 'Pilih tanggal' },
                    ]}
                />
                {range === 'custom' && (
                    <div className="flex flex-wrap gap-3">
                        <Input
                            type="date"
                            aria-label="Dari tanggal"
                            value={from}
                            max={to}
                            onChange={(e) => setDates((prev) => ({ ...prev, from: e.target.value }))}
                            className="h-9 w-40"
                        />
                        <Input
                            type="date"
                            aria-label="Sampai tanggal"
                            value={to}
                            min={from}
                            onChange={(e) => setDates((prev) => ({ ...prev, to: e.target.value }))}
                            className="h-9 w-40"
                        />
                    </div>
                )}
                <Segmented
                    label="Tempat produksi"
                    value={scope}
                    onChange={setScope}
                    options={[
                        { value: 'ALL', label: 'Semua' },
                        { value: 'FACTORY_ONLY', label: 'Pabrik' },
                        { value: 'MINIPLANT_ONLY', label: 'Miniplant' },
                    ]}
                />
                <Button variant="outline" size="sm" onClick={loadData} disabled={loading} className="sm:ml-auto">
                    <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                    Refresh
                </Button>
            </div>

            {error && <Alert variant="error">{error}</Alert>}

            {!result && loading && (
                <p role="status" className="py-16 text-center text-sm text-gray-700">Memuat data...</p>
            )}

            {result && !error && (
                <div className={loading ? 'space-y-5 opacity-60' : 'space-y-5'}>
                    {result.periodStats.length === 0 ? (
                        <EmptyState
                            className="rounded-lg border border-gray-300 bg-white"
                            title="Belum ada setoran di rentang ini"
                            description="Pilih rentang yang lebih panjang."
                        />
                    ) : (
                        <>
                            <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
                                <LatestWeek result={result} from={from} to={to} />
                                <MaterialSplit result={result} />
                            </div>
                            <Results result={result} from={from} to={to} />
                            <Workers rows={result.workerRows} />
                        </>
                    )}
                    <div className="grid items-start gap-5 lg:grid-cols-2">
                        {capacity && <SplitPerWeek capacity={capacity} from={from} to={to} />}
                        {grades && <TopGrades grades={grades} />}
                    </div>
                </div>
            )}
        </div>
    );
}

/** Minggu dianggap lengkap kalau ketujuh harinya masuk rentang dan sudah lewat. */
const isComplete = (weekStart: string, from: string, to: string) =>
    weekStart >= from && addDays(weekStart, 6) <= to && addDays(weekStart, 6) < todayIso();

/* ─── Jawaban utama: hasil minggu terakhir ────────────────────── */

function LatestWeek({ result, from, to }: { result: RealPerformaResponse; from: string; to: string }) {
    const weeks = fillWeeks(result.periodStats);
    const doneIndex = weeks.findIndex((week) => isComplete(week.weekStart, from, to));
    const index = doneIndex >= 0 ? doneIndex : 0;
    const week = weeks[index];
    const before = weeks[index + 1];
    const previous = before && isComplete(before.weekStart, from, to) ? (before.row?.totalBjd ?? 0) : null;
    const grams = week.row?.totalBjd ?? 0;
    const { summary } = result;

    return (
        <section className="flex min-w-0 flex-col justify-between gap-5 rounded-lg border border-gray-300 bg-white p-5">
            <div>
                <h2 className="text-base text-gray-700">
                    {doneIndex >= 0 ? 'Barang jadi minggu terakhir' : 'Barang jadi minggu berjalan'}, {weekLabel(week.weekStart)}
                </h2>
                <p className="mt-1 text-5xl font-semibold text-gray-900">
                    {fmt(grams)} <span className="text-2xl">gr</span>
                </p>
                {previous !== null && previous > 0 && (
                    <p className="mt-2 text-base text-gray-700">
                        <Change current={grams} previous={previous} /> dari minggu sebelumnya ({fmt(previous)} gr)
                    </p>
                )}
            </div>
            <dl className="grid grid-cols-3 gap-4 border-t border-gray-200 pt-4">
                {[
                    ['Total di rentang ini', `${fmt(summary.totalBjd)} gr`],
                    ['LP disetor', fmt(summary.totalSetoranLp)],
                    ['Mitra yang setor', fmt(summary.totalActiveWorkers)],
                ].map(([label, value]) => (
                    <div key={label}>
                        <dt className="text-sm text-gray-700">{label}</dt>
                        <dd className="mt-0.5 text-lg font-semibold text-gray-900">{value}</dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}

/* ─── Baku kering jadi apa saja ───────────────────────────────── */

function MaterialSplit({ result }: { result: RealPerformaResponse }) {
    const totals = result.periodStats.reduce(
        (sum, week) => ({
            input: sum.input + week.totalBakuKering,
            main: sum.main + week.totalBjd,
            by: sum.by + week.totalByProduct,
        }),
        { input: 0, main: 0, by: 0 },
    );
    const share = (value: number) => (totals.input > 0 ? (value / totals.input) * 100 : 0);
    const parts = [
        { label: 'Barang jadi', value: share(totals.main) },
        { label: 'By product', value: share(totals.by) },
        { label: 'Hilang (susut)', value: Math.max(0, 100 - share(totals.main) - share(totals.by)) },
    ];

    return (
        <Panel title="Setiap 100 gr baku kering jadi" description={`Dihitung dari ${fmt(totals.input)} gr yang sudah disetor`}>
            <dl className="divide-y divide-gray-200 px-4">
                {parts.map((part, index) => (
                    <div key={part.label} className="flex items-baseline justify-between gap-3 py-4">
                        <dt className="text-base text-gray-800">{part.label}</dt>
                        <dd className={cn('font-semibold text-gray-900', index === 0 ? 'text-3xl' : 'text-xl')}>
                            {fmt(part.value, 1)} gr
                        </dd>
                    </div>
                ))}
            </dl>
        </Panel>
    );
}

/* ─── Hasil per minggu / per hari ─────────────────────────────── */

const cell = 'px-3 py-3 sm:px-4';
const head = 'px-3 py-2.5 text-left text-sm font-medium text-gray-700 sm:px-4';

interface ResultCard {
    key: string;
    label: string;
    complete: boolean;
    grams: number;
    previous: number | null;
    yieldBps: number | null;
}

function Results({ result, from, to }: { result: RealPerformaResponse; from: string; to: string }) {
    const [mode, setMode] = useState<'week' | 'day'>('week');
    const [showAll, setShowAll] = useState(false);

    const cards = useMemo<ResultCard[]>(() => {
        if (mode === 'day') {
            return [...(result.dailyStats ?? [])].reverse().map((day) => ({
                key: day.dateStr,
                label: dayLabel(day.dateStr),
                complete: true,
                grams: day.totalBjd,
                previous: null,
                yieldBps: day.rendemenPctBps,
            }));
        }
        const weeks = fillWeeks(result.periodStats);
        return weeks.map((week, index) => {
            const before = weeks[index + 1];
            const complete = isComplete(week.weekStart, from, to);
            const comparable = complete && before && isComplete(before.weekStart, from, to);
            return {
                key: week.weekStart,
                label: weekLabel(week.weekStart),
                complete,
                grams: week.row?.totalBjd ?? 0,
                previous: comparable ? (before.row?.totalBjd ?? 0) : null,
                yieldBps: week.row?.rendemenPctBps ?? null,
            };
        });
    }, [result, mode, from, to]);

    // Penanda hanya dari yang sudah lengkap, supaya minggu berjalan tidak ikut dibandingkan.
    const finished = cards.filter((card) => card.complete);
    const highest = finished.length > 2 ? Math.max(...finished.map((card) => card.grams)) : null;
    const lowest = finished.length > 2 ? Math.min(...finished.map((card) => card.grams)) : null;
    const visible = showAll ? cards : cards.slice(0, FIRST_CARDS);

    return (
        <Panel
            title={mode === 'week' ? 'Barang jadi per minggu' : 'Barang jadi per hari'}
            description={mode === 'week' ? 'Terbaru lebih dulu. Satu minggu dihitung Kamis sampai Rabu.' : 'Terbaru lebih dulu, hanya hari yang ada setoran.'}
            action={
                <Segmented
                    label="Tampilkan per"
                    value={mode}
                    onChange={(next) => {
                        setMode(next);
                        setShowAll(false);
                    }}
                    options={[
                        { value: 'week', label: 'Per minggu' },
                        { value: 'day', label: 'Per hari' },
                    ]}
                />
            }
        >
            <ul className="grid grid-cols-2 gap-3 p-3 sm:p-4 lg:grid-cols-4">
                {visible.map((card) => (
                    <li key={card.key} className="flex min-w-0 flex-col rounded-md border border-gray-300 p-3 sm:p-4">
                        <p className="text-sm font-medium text-gray-700">{card.label}</p>
                        <p className="mt-1 text-2xl font-semibold text-gray-900">
                            {fmt(card.grams)} <span className="text-base">gr</span>
                        </p>
                        <div className="mt-1 min-h-6 text-sm">
                            {!card.complete ? (
                                <Badge>Belum lengkap</Badge>
                            ) : card.previous !== null && card.previous > 0 ? (
                                <Change current={card.grams} previous={card.previous} />
                            ) : null}
                        </div>
                        <p className="mt-2 text-sm text-gray-700">
                            {card.yieldBps === null ? 'Tidak ada setoran' : `100 gr baku jadi ${perHundred(card.yieldBps)}`}
                        </p>
                        {card.complete && card.grams === highest && (
                            <Badge tone="brand" className="mt-2 self-start">Paling tinggi</Badge>
                        )}
                        {card.complete && card.grams === lowest && highest !== lowest && (
                            <Badge tone="warning" className="mt-2 self-start">Paling rendah</Badge>
                        )}
                    </li>
                ))}
            </ul>
            <ShowMore
                total={cards.length}
                first={FIRST_CARDS}
                showAll={showAll}
                onToggle={() => setShowAll((v) => !v)}
                unit={mode === 'week' ? 'minggu' : 'hari'}
            />
        </Panel>
    );
}

function ShowMore({
    total,
    first,
    showAll,
    onToggle,
    unit,
}: {
    total: number;
    first: number;
    showAll: boolean;
    onToggle: () => void;
    unit: string;
}) {
    if (total <= first) return null;
    return (
        <div className="border-t border-gray-300 p-3 text-center">
            <Button variant="outline" size="sm" onClick={onToggle}>
                {showAll ? `Tampilkan ${first} saja` : `Tampilkan semua ${total} ${unit}`}
            </Button>
        </div>
    );
}

/* ─── Mitra ───────────────────────────────────────────────────── */

const BANDS = [
    { key: 'A', label: '125 gr ke atas' },
    { key: 'B', label: '100-124 gr' },
    { key: 'C', label: '75-99 gr' },
    { key: 'D', label: '50-74 gr' },
    { key: 'E', label: 'di bawah 50 gr' },
];

function Workers({ rows }: { rows: RealPerformaWorkerRow[] }) {
    const [band, setBand] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const [showAll, setShowAll] = useState(false);

    const sorted = useMemo(() => [...rows].sort((a, b) => b.dailyGramPerHk - a.dailyGramPerHk), [rows]);
    const query = search.trim().toLowerCase();
    const matches = sorted.filter(
        (row) => (band === null || row.capacityBand === band) && row.workerName.toLowerCase().includes(query),
    );
    const visible = showAll ? matches : matches.slice(0, FIRST_ROWS);

    return (
        <Panel
            title="Hasil tiap mitra"
            description="Rata-rata barang jadi per hari kerja. Klik kelompok untuk melihat mitranya."
            action={
                <Input
                    type="search"
                    aria-label="Cari nama mitra"
                    placeholder="Cari nama mitra"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="h-9 w-full sm:w-48"
                />
            }
        >
            <div className="grid grid-cols-2 gap-3 border-b border-gray-300 p-3 sm:grid-cols-3 sm:p-4 lg:grid-cols-5">
                {BANDS.map((item) => {
                    const active = band === item.key;
                    return (
                        <button
                            key={item.key}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                                setBand(active ? null : item.key);
                                setShowAll(false);
                            }}
                            className={cn(
                                'rounded-md border p-3 text-left',
                                active ? 'border-brand-700 bg-brand-100' : 'border-gray-300 hover:bg-gray-100',
                            )}
                        >
                            <span className="block text-sm font-medium text-gray-900">Kapasitas {item.key}</span>
                            <span className="block text-sm text-gray-700">{item.label}</span>
                            <span className="mt-1 block text-xl font-semibold text-gray-900">
                                {sorted.filter((row) => row.capacityBand === item.key).length} mitra
                            </span>
                        </button>
                    );
                })}
            </div>
            {matches.length === 0 ? (
                <EmptyState title="Tidak ada mitra yang cocok" />
            ) : (
                <table className="w-full text-sm">
                    <thead>
                        <tr>
                            <th className={`${head} hidden w-14 sm:table-cell`}>No.</th>
                            <th className={head}>Mitra</th>
                            <th className={`${head} text-right`}>Per hari kerja</th>
                            <th className={`${head} hidden text-right sm:table-cell`}>Kapasitas</th>
                            <th className={`${head} hidden text-right md:table-cell`}>Total</th>
                            <th className={`${head} hidden text-right md:table-cell`}>Hari kerja</th>
                            <th className={`${head} hidden text-right lg:table-cell`}>100 gr baku jadi</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                        {visible.map((row) => (
                            <tr key={row.workerId}>
                                <td className={`${cell} hidden text-gray-700 sm:table-cell`}>{sorted.indexOf(row) + 1}</td>
                                <th scope="row" className={`${cell} text-left font-medium text-gray-900`}>
                                    {row.workerName}
                                    {row.isWarning && <Badge tone="danger" className="ml-2">Di bawah 25 gr</Badge>}
                                </th>
                                <td className={`${cell} whitespace-nowrap text-right text-base font-semibold tabular-nums text-gray-900`}>
                                    {fmt(row.dailyGramPerHk, 1)} gr
                                </td>
                                <td className={`${cell} hidden text-right text-gray-900 sm:table-cell`}>{row.capacityBand}</td>
                                <td className={`${cell} hidden text-right tabular-nums text-gray-900 md:table-cell`}>{fmt(row.totalBjd)} gr</td>
                                <td className={`${cell} hidden text-right tabular-nums text-gray-900 md:table-cell`}>{row.hk}</td>
                                <td className={`${cell} hidden text-right tabular-nums text-gray-900 lg:table-cell`}>{perHundred(row.rendemenPctBps)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            <ShowMore total={matches.length} first={FIRST_ROWS} showAll={showAll} onToggle={() => setShowAll((v) => !v)} unit="mitra" />
        </Panel>
    );
}

/* ─── Pecah bon & grade ───────────────────────────────────────── */

function SplitPerWeek({ capacity, from, to }: { capacity: CapacityResponse; from: string; to: string }) {
    const weeks = fillWeeks(capacity.weekly);
    return (
        <Panel
            title="Baku yang dipecah per minggu"
            description={`Total ${fmt(capacity.summary.totalGram)} gr jadi ${fmt(capacity.summary.totalLp)} LP, rata-rata ${fmt(capacity.summary.avgGramPerLp)} gr per LP`}
        >
            {weeks.length === 0 ? (
                <EmptyState title="Belum ada pecah bon di rentang ini" />
            ) : (
                <table className="w-full text-sm">
                    <thead>
                        <tr>
                            <th className={head}>Minggu</th>
                            <th className={`${head} text-right`}>Berat baku</th>
                            <th className={`${head} text-right`}>LP</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                        {weeks.map((week) => {
                            const complete = isComplete(week.weekStart, from, to);
                            const grams = week.row?.totalGram ?? 0;
                            return (
                                <tr key={week.weekStart}>
                                    <th scope="row" className={`${cell} text-left font-medium text-gray-900`}>
                                        {weekLabel(week.weekStart)}
                                        {!complete && <span className="block text-xs font-normal text-gray-700">belum lengkap</span>}
                                    </th>
                                    <td className={`${cell} text-right font-semibold tabular-nums text-gray-900`}>{fmt(grams)} gr</td>
                                    <td className={`${cell} text-right tabular-nums text-gray-900`}>{week.row?.lpCount ?? 0}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            )}
        </Panel>
    );
}

const TOP_GRADES = 7;

function TopGrades({ grades }: { grades: Record<GradeGroup, GradeUsageResponse> }) {
    const [group, setGroup] = useState<GradeGroup>('combo');
    const usage = grades[group];
    const sorted = [...usage.rows].sort((a, b) => b.gram - a.gram);
    const top = sorted.slice(0, TOP_GRADES);
    const restGram = sorted.slice(TOP_GRADES).reduce((sum, row) => sum + row.gram, 0);

    return (
        <Panel
            title="Grade yang paling banyak"
            description={group === 'combo' ? 'Bentuk / bulu / warna' : 'Menurut berat baku yang dipecah'}
            action={
                <Segmented
                    label="Kelompok grade"
                    value={group}
                    onChange={setGroup}
                    options={[
                        { value: 'combo', label: 'Gabungan' },
                        { value: 'feather', label: 'Bulu' },
                        { value: 'color', label: 'Warna' },
                    ]}
                />
            }
        >
            {top.length === 0 ? (
                <EmptyState title="Belum ada data grade di rentang ini" />
            ) : (
                <table className="w-full text-sm">
                    <thead>
                        <tr>
                            <th className={head}>Grade</th>
                            <th className={`${head} text-right`}>Berat baku</th>
                            <th className={`${head} text-right`}>Bagian</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                        {top.map((row) => (
                            <tr key={row.key}>
                                <th scope="row" className={`${cell} break-words text-left font-medium text-gray-900`}>{row.key}</th>
                                <td className={`${cell} text-right font-semibold tabular-nums text-gray-900`}>{fmt(row.gram)} gr</td>
                                <td className={`${cell} text-right tabular-nums text-gray-900`}>{fmt(row.percentage)}%</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            {restGram > 0 && (
                <p className="border-t border-gray-300 px-4 py-3 text-sm text-gray-700">
                    {sorted.length - TOP_GRADES} grade lain: {fmt(restGram)} gr (
                    {fmt(usage.totalGram > 0 ? (restGram / usage.totalGram) * 100 : 0)}%)
                </p>
            )}
        </Panel>
    );
}
