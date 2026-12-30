import type { BadgeTone } from '@/components/ui/badge';

type StatusLabel = { label: string; tone: BadgeTone };

/** Label tampilan untuk enum dari API. Nilai yang dikirim ke API tetap enum aslinya. */
const LOT_STATUS: Record<string, StatusLabel> = {
    AVAILABLE: { label: 'Tersedia', tone: 'brand' },
    IN_PROGRESS: { label: 'Dikerjakan', tone: 'info' },
    COMPLETED: { label: 'Selesai', tone: 'neutral' },
};

const ORDER_STATUS: Record<string, StatusLabel> = {
    REQUESTED: { label: 'Menunggu', tone: 'warning' },
    APPROVED: { label: 'Disetujui', tone: 'info' },
    REJECTED: { label: 'Ditolak', tone: 'danger' },
    FULFILLED: { label: 'Terpenuhi', tone: 'brand' },
};

const RACK_TYPE: Record<string, StatusLabel> = {
    PRE_SALE: { label: 'Sementara', tone: 'neutral' },
    MITRA_ORDER: { label: 'Mitra Order', tone: 'neutral' },
    FINISHED: { label: 'Finished', tone: 'neutral' },
    WORKER: { label: 'Mitra', tone: 'neutral' },
};

const lookup = (map: Record<string, StatusLabel>) => (status: string | null | undefined): StatusLabel =>
    (status && map[status]) || { label: status || '-', tone: 'neutral' };

export const lotStatus = lookup(LOT_STATUS);
export const orderStatus = lookup(ORDER_STATUS);
export const rackType = lookup(RACK_TYPE);
