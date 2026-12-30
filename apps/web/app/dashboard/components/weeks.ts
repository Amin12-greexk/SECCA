/** Bantuan tanggal & angka untuk dashboard. Tanggal selalu string YYYY-MM-DD. */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const THURSDAY = 4;
const WEDNESDAY = 3;

const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toIso = (date: Date) => date.toISOString().slice(0, 10);

export function addDays(iso: string, days: number) {
    const date = toDate(iso);
    date.setUTCDate(date.getUTCDate() + days);
    return toIso(date);
}

export function todayIso() {
    const now = new Date();
    return toIso(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

/** Awal minggu kerja (Kamis) yang memuat tanggal ini. */
export function weekStartOf(iso: string) {
    const day = toDate(iso).getUTCDay();
    return addDays(iso, -((day - THURSDAY + 7) % 7));
}

/**
 * Kalau server tidak berjalan di UTC, `weekStart` dari API bisa mundur sehari
 * (Rabu). Minggu kerja selalu mulai Kamis, jadi dibetulkan di sini.
 */
export function fixWeekStart(iso: string) {
    return toDate(iso).getUTCDay() === WEDNESDAY ? addDays(iso, 1) : iso;
}

/** "17-23 Des" atau "26 Nov - 2 Des". */
export function weekLabel(start: string) {
    const a = toDate(start);
    const b = toDate(addDays(start, 6));
    const end = `${b.getUTCDate()} ${MONTHS[b.getUTCMonth()]}`;
    return a.getUTCMonth() === b.getUTCMonth()
        ? `${a.getUTCDate()}-${end}`
        : `${a.getUTCDate()} ${MONTHS[a.getUTCMonth()]} - ${end}`;
}

/** "Sen, 21 Des". */
export function dayLabel(iso: string) {
    const date = toDate(iso);
    return `${DAYS[date.getUTCDay()]}, ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

/** Isi minggu yang tidak punya data supaya urutannya tidak meloncat. Terbaru di atas. */
export function fillWeeks<T extends { weekStart: string }>(rows: T[]) {
    if (rows.length === 0) return [];
    const byWeek = new Map(rows.map((row) => [fixWeekStart(row.weekStart), row]));
    const starts = [...byWeek.keys()].sort();
    const result: Array<{ weekStart: string; row: T | null }> = [];
    for (let week = starts[starts.length - 1]; week >= starts[0]; week = addDays(week, -7)) {
        result.push({ weekStart: week, row: byWeek.get(week) ?? null });
    }
    return result;
}

export const fmt = (value: number, digits = 0) =>
    new Intl.NumberFormat('id-ID', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
    }).format(value);

/** 8630 bps -> "86,3 gr" (dari setiap 100 gr baku kering). */
export const perHundred = (bps: number | null | undefined) => `${fmt((bps ?? 0) / 100, 1)} gr`;
