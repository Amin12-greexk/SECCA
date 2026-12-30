'use client';

import { useEffect, useMemo, useState } from 'react';
import {
    MoreVertical,
    RefreshCw,
} from 'lucide-react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { Button } from '@/components/ui/button';
import { lotStatus } from '@/lib/status-labels';
import { Segmented } from '@/components/ui/segmented';
import { PageHeader } from '@/components/ui/page-header';
import { Label } from '@/components/ui/label';
import { EmptyState } from '@/components/ui/empty-state';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useToast } from '@/lib/toast';
import { getGrades, getRackLotsByCodePaginated, moveLot, getPecahBonById, markPecahBonPrinted, type ProductionLot, type PecahBonEntry } from '@/lib/api';

type RackKey = 'mitraOrder';
type ViewMode = 'grid' | 'list';
type PrintedFilter = 'all' | 'printed' | 'unprinted';
const LIST_PAGE_SIZE = 100;

type RackListState = {
    lots: ProductionLot[];
    page: number;
    total: number;
    totalPages: number;
    totalWetWeightGram: number;
};

type GradeOption = {
    id: string;
    code: string;
};

type RackConfig = {
    code: string;
    title: string;
    description: string;
};

const RACKS: Record<RackKey, RackConfig> = {
  mitraOrder: {
    code: 'RAK_MITRA_ORDER',
    title: 'Rak Mitra Order',
    description: 'LP yang siap untuk di-assign ke mitra.',
  },
};

const formatNumber = (value: number, fractionDigits = 2) =>
    new Intl.NumberFormat('id-ID', {
        minimumFractionDigits: fractionDigits,
        maximumFractionDigits: fractionDigits,
    }).format(value);

const formatDateTime = (value: string) =>
    new Date(value).toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

function RackContent() {
    const toast = useToast();
    const [loading, setLoading] = useState(true);
    const [moving, setMoving] = useState(false);
    const [dragOver, setDragOver] = useState<RackKey | null>(null);
    const [viewMode, setViewMode] = useState<ViewMode>('list');
    const [searchInput, setSearchInput] = useState('');
    const [searchTerm, setSearchTerm] = useState('');
    const [listPage, setListPage] = useState<Record<RackKey, number>>({
        mitraOrder: 1,
    });
    const [jumpTerm, setJumpTerm] = useState('');
    const [highlightedLotId, setHighlightedLotId] = useState<string | null>(null);
    const [pendingJumpLotId, setPendingJumpLotId] = useState<string | null>(null);
    const [pendingJumpKeyword, setPendingJumpKeyword] = useState<string | null>(null);
    const [selectedLotIds, setSelectedLotIds] = useState<Set<string>>(new Set());
    const [contextMenu, setContextMenu] = useState<{ x: number; y: number; lotId: string; from: RackKey } | null>(null);
    const [rackState, setRackState] = useState<Record<RackKey, RackListState>>({
        mitraOrder: {
            lots: [],
            page: 1,
            total: 0,
            totalPages: 1,
            totalWetWeightGram: 0,
        },
    });


    const loadData = async () => {
        setLoading(true);
        try {
            const mitraOrder = await getRackLotsByCodePaginated(RACKS.mitraOrder.code, {
                page: listPage.mitraOrder,
                limit: LIST_PAGE_SIZE,
                search: searchTerm || undefined,
            });
            setRackState({
                mitraOrder: {
                    lots: mitraOrder.lots,
                    page: mitraOrder.page,
                    total: mitraOrder.total,
                    totalPages: mitraOrder.totalPages,
                    totalWetWeightGram: mitraOrder.totalWetWeightGram,
                },
            });
            setListPage((prev) => {
                if (prev.mitraOrder === mitraOrder.page) {
                    return prev;
                }
                return {
                    mitraOrder: mitraOrder.page,
                };
            });
        } catch (error) {
            console.error('Error loading rack data:', error);
            toast.error('Gagal memuat data rak.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setSearchTerm(searchInput.trim());
        }, 250);
        return () => window.clearTimeout(timer);
    }, [searchInput]);

    useEffect(() => {
        void loadData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [listPage.mitraOrder, searchTerm]);

    const listMeta = useMemo(() => {
        const buildMeta = (rack: RackListState) => {
            const page = rack.page;
            const total = rack.total;
            const totalPages = Math.max(1, rack.totalPages);
            const startIndex = total === 0 ? 0 : (page - 1) * LIST_PAGE_SIZE + 1;
            const endIndex = total === 0 ? 0 : Math.min(page * LIST_PAGE_SIZE, total);
            return {
                page,
                total,
                totalPages,
                startIndex,
                endIndex,
                items: rack.lots,
                totalWetWeightGram: rack.totalWetWeightGram,
            };
        };

        return {
            mitraOrder: buildMeta(rackState.mitraOrder),
        };
    }, [rackState]);

    const totals = useMemo(
        () => ({
            mitraOrder: {
                count: listMeta.mitraOrder.items.length,
                weight: listMeta.mitraOrder.totalWetWeightGram,
                totalCount: listMeta.mitraOrder.total,
            },
        }),
        [listMeta]
    );

    useEffect(() => {
        if (!pendingJumpLotId) return;

        const raf = window.requestAnimationFrame(() => {
            const row = document.getElementById(`rack-lot-row-${pendingJumpLotId}`);
            if (!row) return;
            row.scrollIntoView({ behavior: 'smooth', block: 'center' });
            setHighlightedLotId(pendingJumpLotId);
            setPendingJumpLotId(null);
        });

        return () => window.cancelAnimationFrame(raf);
    }, [listMeta, pendingJumpLotId, viewMode]);

    const isLotMovable = (lot: ProductionLot) =>
        !moving && lot.status !== 'COMPLETED' && lot.workItem?.status !== 'IN_PROGRESS';

    // Print helpers (matching PecahBonPage for consistency)
    const buildPrintOptions = () => {
        return {
            silent: true,
            preview: false,
            margin: '0',
            pageSize: { width: 80000, height: 297000 },
            addFinalMargin: true,
            bodyAttributes: {
                style: 'width: 80mm !important; max-width: 80mm !important; margin: 0 !important; padding: 0 !important;',
            },
            containerAttributes: {
                style: 'width: 76mm !important; max-width: 76mm !important; margin: 0 auto !important; margin-left: -2mm !important; padding: 0 !important;',
            },
            styleSheet: `
                @page {
                    size: 80mm auto;
                    margin: 0 !important;
                }
                * {
                    box-sizing: border-box !important;
                }
                html, body {
                    width: 80mm !important;
                    max-width: 80mm !important;
                    margin: 0 !important;
                    padding: 0 !important;
                    font-family: Arial, Helvetica, sans-serif;
                    font-size: 11pt;
                }
                #container {
                    width: 76mm !important;
                    max-width: 76mm !important;
                    margin: 0 auto !important;
                    margin-left: -2mm !important;
                    padding: 0 !important;
                    text-align: center !important;
                }
                #container .section {
                    width: 100% !important;
                    max-width: 72mm !important;
                    margin: 0 auto !important;
                    padding: 1mm 0 !important;
                    text-align: center !important;
                }
                img {
                    max-width: 100% !important;
                    display: block !important;
                    margin: 0 auto !important;
                }
            `,
        };
    };

    const buildPecahBonPrintData = (entry: PecahBonEntry) => {
        const dateStr = formatDateTime(entry.pecahBonDate);
        const gradeDisplay = `${entry.grade?.code ?? '-'} / ${entry.featherGrade?.code ?? '-'} / ${entry.colorGrade?.code ?? '-'}`;
        const batchNumber = entry.rawBatch?.batchNumber ?? '-';

        return [
            {
                type: 'text',
                raw: true,
                value: `<div style="text-align:center;font-size:12pt;font-weight:bold;padding:1mm 0;">KARTU PECAH BON - TEI</div>`,
            },
            {
                type: 'qrCode',
                value: entry.pecahBonId || batchNumber,
                width: 80,
                height: 80,
                sectionStyle: { display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1mm 0' },
            },
            {
                type: 'text',
                raw: true,
                value: `
                    <div style="border:1px solid #333;padding:1.5mm;font-size:9pt;width:100%;box-sizing:border-box;">
                        <div style="display:flex;justify-content:space-between;margin-bottom:0.5mm;">
                            <span style="font-weight:bold;">ID Pecah</span><span>${entry.pecahBonId ?? '-'}</span>
                        </div>
                        <div style="display:flex;justify-content:space-between;margin-bottom:0.5mm;">
                            <span style="font-weight:bold;">Batch No</span><span>${batchNumber}</span>
                        </div>
                        <div style="display:flex;justify-content:space-between;margin-bottom:0.5mm;">
                            <span style="font-weight:bold;">Nama Mitra</span><span>${entry.orderedForName || '-'}</span>
                        </div>
                        <div style="display:flex;justify-content:space-between;">
                            <span style="font-weight:bold;">Tgl Pecah</span><span>${dateStr}</span>
                        </div>
                        <div style="display:flex;justify-content:space-between;margin-top:0.5mm;">
                            <span style="font-weight:bold;">Grade</span><span>${gradeDisplay}</span>
                        </div>
                    </div>
                `,
            },
            {
                type: 'text',
                raw: true,
                value: `
                    <div style="border:1.5px solid #000;padding:1.5mm;margin-top:1mm;text-align:center;width:100%;box-sizing:border-box;">
                        <div style="font-size:10pt;font-weight:bold;">BERAT: ${formatNumber(entry.initialWeightGram, 2)} Gr</div>
                        <div style="font-size:10pt;font-weight:bold;">KADAR AIR: ${formatNumber(entry.moisturePercent, 1)}%</div>
                    </div>
                `,
            },
            {
                type: 'text',
                raw: true,
                value: `<div style="margin-top:2mm;border-top:1px dashed #000;width:100%;"></div>`,
            },
        ];
    };

    const buildSetoranPrintData = (entry: PecahBonEntry) => {
        const dateStr = formatDateTime(entry.pecahBonDate);
        const gradeCode = `${entry.grade?.code ?? '-'} / ${entry.featherGrade?.code ?? '-'} / ${entry.colorGrade?.code ?? '-'}`;
        const pieceCount = entry.pieceCount;
        const wetWeight = formatNumber(entry.initialWeightGram, 2);
        const moisture = formatNumber(entry.moisturePercent, 1);
        const dryWeight = formatNumber(entry.dryWeightGram, 2);
        const batchNumber = entry.rawBatch?.batchNumber ?? '-';

        return [
            {
                type: 'text',
                raw: true,
                value: `<div style="text-align:center;font-size:11pt;font-weight:700;padding:0.5mm 0;border-bottom:1px solid #000;">SETORAN</div>`,
            },
            {
                type: 'text',
                raw: true,
                value: `
                    <div style="font-size:7pt;font-weight:600;line-height:1.2;padding:0.4mm 0;width:100%;max-width:72mm;margin:0 auto;">
                        <table style="width:100%;border-collapse:collapse;">
                            <tr>
                                <td style="padding:0.1mm 0;width:52%;">NAMA: TEI</td>
                                <td style="padding:0.1mm 0;width:48%;">GRADE: ${gradeCode}</td>
                            </tr>
                            <tr>
                                <td style="padding:0.1mm 0;">TGL: ${dateStr.split(',')[0]}</td>
                                <td style="padding:0.1mm 0;">BIJI: ${pieceCount} kpg</td>
                            </tr>
                            <tr>
                                <td style="padding:0.1mm 0;">NO LP: ${entry.pecahBonId ?? '-'}</td>
                                <td style="padding:0.1mm 0;">B.BASAH: ${wetWeight}g</td>
                            </tr>
                            <tr>
                                <td style="padding:0.1mm 0;">KARTU: ${batchNumber}</td>
                                <td style="padding:0.1mm 0;">K.AIR: ${moisture}%</td>
                            </tr>
                        </table>
                    </div>
                `,
            },
            {
                type: 'text',
                raw: true,
                value: `
                    <div style="margin:0.5mm auto;width:100%;max-width:72mm;">
                        <table style="width:100%;border-collapse:collapse;font-size:7pt;font-weight:600;border:1px solid #000;">
                            <tr style="background:#ddd;">
                                <td style="border:1px solid #000;padding:0.2mm;width:50%;"></td>
                                <td style="border:1px solid #000;padding:0.2mm;text-align:center;width:15%;">BIJI</td>
                                <td style="border:1px solid #000;padding:0.2mm;text-align:center;width:35%;">GRAM</td>
                            </tr>
                            <tr>
                                <td style="border:1px solid #000;padding:0.2mm;font-size:8pt;">BERAT KERING</td>
                                <td style="border:1px solid #000;padding:0.2mm;text-align:center;">${pieceCount}</td>
                                <td style="border:1px solid #000;padding:0.2mm;text-align:center;">${dryWeight}</td>
                            </tr>
                        </table>
                    </div>
                `,
            },
            {
                type: 'text',
                raw: true,
                value: `
                    <div style="margin:0.5mm auto;width:100%;max-width:72mm;">
                        <table style="width:100%;border-collapse:collapse;font-size:7pt;font-weight:600;border:1px solid #000;">
                            <tr style="background:#ff9;">
                                <td style="border:1px solid #000;padding:0.2mm;font-size:8pt;" colspan="2">HASIL JADI:</td>
                            </tr>
                            <tr>
                                <td style="border:1px solid #000;padding:0.2mm;text-align:right;width:35%;">
                                    <span style="display:block;width:100%;border-bottom:1px dotted #000;height:1em;"></span>
                                </td>
                            </tr>
                            <tr>
                                <td style="border:1px solid #000;padding:0.2mm;">HANCURAN</td>
                                <td style="border:1px solid #000;padding:0.2mm;text-align:right;">
                                    <span style="display:block;width:100%;border-bottom:1px dotted #000;height:1em;"></span>
                                </td>
                            </tr>
                            <tr>
                                <td style="border:1px solid #000;padding:0.2mm;">SESEKAN</td>
                                <td style="border:1px solid #000;padding:0.2mm;text-align:right;">
                                    <span style="display:block;width:100%;border-bottom:1px dotted #000;height:1em;"></span>
                                </td>
                            </tr>
                            <tr>
                                <td style="border:1px solid #000;padding:0.2mm;">KAKI</td>
                                <td style="border:1px solid #000;padding:0.2mm;text-align:right;">
                                    <span style="display:block;width:100%;border-bottom:1px dotted #000;height:1em;"></span>
                                </td>
                            </tr>
                            <tr>
                                <td style="border:1px solid #000;padding:0.2mm;">LAIN-LAIN</td>
                                <td style="border:1px solid #000;padding:0.2mm;text-align:right;">
                                    <span style="display:block;width:100%;border-bottom:1px dotted #000;height:1em;"></span>
                                </td>
                            </tr>
                        </table>
                    </div>
                `,
            },
            {
                type: 'text',
                raw: true,
                value: `
                    <div style="margin:0.5mm auto;width:100%;max-width:72mm;">
                        <table style="width:100%;border-collapse:collapse;font-size:7pt;font-weight:600;border:1px solid #000;">
                            <tr style="background:#ddd;">
                                <td style="border:1px solid #000;padding:0.2mm;width:65%;font-size:8pt;">TOTAL BARANG JADI</td>
                                <td style="border:1px solid #000;padding:0.2mm;text-align:right;width:35%;">
                                    <span style="display:block;width:100%;border-bottom:1px dotted #000;height:1em;"></span>
                                </td>
                            </tr>
                            <tr>
                                <td style="border:1px solid #000;padding:0.2mm;">HILANG/SUSUT</td>
                                <td style="border:1px solid #000;padding:0.2mm;text-align:right;">
                                    <span style="display:block;width:100%;border-bottom:1px dotted #000;height:1em;"></span>
                                </td>
                            </tr>
                            <tr style="background:#ddd;">
                                <td style="border:1px solid #000;padding:0.2mm;">SUSUT PROSES</td>
                                <td style="border:1px solid #000;padding:0.2mm;text-align:right;">
                                    <span style="display:block;width:100%;border-bottom:1px dotted #000;height:1em;"></span>
                                </td>
                            </tr>
                        </table>
                    </div>
                `,
            },
            {
                type: 'text',
                raw: true,
                value: `<div style="margin-top:1mm;border-top:1px dashed #000;"></div>`,
            },
        ];
    };

    const handleAutoPrint = async (entry: PecahBonEntry) => {
        if (typeof window === 'undefined') return;

        try {
            // Priority: Thermal printer (securePOSPrinter) for exact sizing
            if (window.securePOSPrinter?.print) {
                const options = buildPrintOptions();
                
                // 1. Print Kartu Pecah Bon
                const kartuData = buildPecahBonPrintData(entry);
                await window.securePOSPrinter.print(kartuData, options);
                
                // Add a small delay between separate jobs to ensure the printer driver processes both
                await new Promise(resolve => setTimeout(resolve, 500));
                
                // 2. Print Setoran
                const setoranData = buildSetoranPrintData(entry);
                await window.securePOSPrinter.print(setoranData, options);

                await markPecahBonPrinted(entry.id).catch((err) => {
                    console.error('Failed to mark printed:', err);
                });
                
                toast.success(`Berhasil cetak (Kartu & Setoran): ${entry.pecahBonId ?? entry.id}`);
                return;
            }

            // Fallback: Electron seccaPrint
            if (window.seccaPrint?.print) {
                await window.seccaPrint.print({
                    silent: true,
                    printBackground: true,
                    margins: { marginType: 'none' },
                    preferCSSPageSize: true,
                });
                
                await markPecahBonPrinted(entry.id).catch((err) => {
                    console.error('Failed to mark printed:', err);
                });
                toast.success('Cetak otomatis selesai.');
                return;
            }

            toast.warning('LP dipindahkan, tapi printer tidak ditemukan untuk cetak otomatis.');
        } catch (error) {
            console.error('Error in auto-print:', error);
            toast.error('Gagal cetak otomatis: ' + (error instanceof Error ? error.message : String(error)));
        }
    };

    const handleContextMenu = (event: React.MouseEvent, lotId: string, from: RackKey) => {
        event.preventDefault();
        setContextMenu({
            x: event.clientX,
            y: event.clientY,
            lotId,
            from,
        });
    };

    const closeContextMenu = () => setContextMenu(null);

    useEffect(() => {
        const handleGlobalClick = () => closeContextMenu();
        window.addEventListener('click', handleGlobalClick);
        return () => window.removeEventListener('click', handleGlobalClick);
    }, []);

    const handleQuickJump = () => {
        const keyword = jumpTerm.trim();
        if (!keyword) {
            toast.error('Masukkan LP untuk jump.');
            return;
        }

        setViewMode('list');
        setSearchInput(keyword);
        setSearchTerm(keyword);
        setListPage({
            mitraOrder: 1,
        });
        setPendingJumpKeyword(keyword.toUpperCase());
    };

    const normalizeLotIdentifier = (lot: ProductionLot) =>
        (lot.externalId ?? lot.lotNumber).trim().toUpperCase();

    useEffect(() => {
        if (!pendingJumpKeyword || loading) return;

        const target = pendingJumpKeyword.trim().toUpperCase();
        const candidates = [...listMeta.mitraOrder.items];
        const found = candidates.find((lot) => normalizeLotIdentifier(lot) === target)
            ?? candidates.find((lot) => normalizeLotIdentifier(lot).includes(target));

        if (!found) {
            toast.error('LP tidak ditemukan.');
            setPendingJumpKeyword(null);
            return;
        }
        setPendingJumpKeyword(null);
        setPendingJumpLotId(found.id);
    }, [listMeta.mitraOrder.items, loading, pendingJumpKeyword, toast]);

    const lotGrade = (lot: ProductionLot) =>
        [lot.grade?.code, lot.featherGrade?.code, lot.colorGrade?.code].filter(Boolean).join(' / ') || '-';

    const lotStatusBadge = (lot: ProductionLot) =>
        lot.workItem?.status === 'IN_PROGRESS' ? (
            <Badge tone="info">WO aktif</Badge>
        ) : (
            <Badge tone={lotStatus(lot.status).tone}>{lotStatus(lot.status).label}</Badge>
        );

    const printedLabel = (lot: ProductionLot) =>
        lot.printedAt ? (
            <span className="text-gray-600">Sudah</span>
        ) : (
            <Badge tone="warning">Belum</Badge>
        );

    const lotMenuButton = (lot: ProductionLot, from: RackKey) =>
        isLotMovable(lot) ? (
            <button
                type="button"
                aria-label={`Opsi ${lot.externalId ?? lot.lotNumber}`}
                className="inline-flex h-9 w-9 items-center justify-center rounded-md text-gray-600 hover:bg-gray-200"
                onClick={(event) => {
                    event.stopPropagation();
                    handleContextMenu(event, lot.id, from);
                }}
            >
                <MoreVertical className="h-4 w-4" />
            </button>
        ) : null;

    const rowHighlight = (lot: ProductionLot) =>
        lot.id === highlightedLotId ? 'bg-brand-100' : 'hover:bg-gray-50';

    return (
        <div className="px-4 py-6 sm:px-6">
            <div className="mx-auto max-w-7xl space-y-5">
                <PageHeader
                    title="Rak LP"
                    actions={
                        <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
                            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                            Refresh
                        </Button>
                    }
                />

                <div className="flex flex-wrap items-end gap-3">
                    <div className="min-w-[200px] flex-1 space-y-1 sm:max-w-sm">
                        <Label htmlFor="rak-search">Cari nomor LP</Label>
                        <Input
                            id="rak-search"
                            type="search"
                            value={searchInput}
                            onChange={(event) => {
                                setSearchInput(event.target.value);
                                setListPage({ mitraOrder: 1 });
                            }}
                            placeholder="TEI-0001-26"
                        />
                    </div>
                    <form
                        className="space-y-1"
                        onSubmit={(event) => {
                            event.preventDefault();
                            handleQuickJump();
                        }}
                    >
                        <Label htmlFor="rak-jump">Langsung ke LP</Label>
                        <div className="flex gap-2">
                            <Input
                                id="rak-jump"
                                value={jumpTerm}
                                className="w-36"
                                onChange={(event) => setJumpTerm(event.target.value)}
                                placeholder="TEI-0001-26"
                            />
                            <Button type="submit" variant="outline">
                                Buka
                            </Button>
                        </div>
                    </form>
                    <Segmented
                        label="Tampilan"
                        value={viewMode}
                        onChange={setViewMode}
                        options={[
                            { value: 'list', label: 'Tabel' },
                            { value: 'grid', label: 'Kartu' },
                        ]}
                    />
                </div>

                {(Object.keys(RACKS) as RackKey[]).map((key) => {
                    const rack = RACKS[key];
                    const listData = listMeta[key];
                    const lots = listData.items;
                    const stats = totals[key];

                    return (
                        <section key={key} className="rounded-lg border border-gray-300 bg-white">
                            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 rounded-t-lg border-b border-gray-300 bg-band px-4 py-3">
                                <h2 className="text-sm font-semibold text-gray-900">
                                    {rack.title}
                                    <span className="block font-normal text-gray-600">{rack.description}</span>
                                </h2>
                                <p className="text-sm tabular-nums text-gray-700">
                                    <span className="font-semibold text-gray-900">{stats.totalCount} LP</span>,{' '}
                                    {formatNumber(stats.weight / 1000, 1)} kg
                                </p>
                            </div>

                            {loading ? (
                                <p role="status" className="py-12 text-center text-sm text-gray-600">Memuat LP...</p>
                            ) : lots.length === 0 ? (
                                <EmptyState title="Tidak ada LP" />
                            ) : viewMode === 'grid' ? (
                                <ul className="grid grid-cols-1 gap-px bg-gray-200 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                                    {lots.map((lot) => (
                                        <li
                                            key={lot.id}
                                            onContextMenu={(e) => isLotMovable(lot) && handleContextMenu(e, lot.id, key)}
                                            className="bg-white p-4 text-sm"
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <p className="font-semibold text-gray-900">{lot.externalId ?? lot.lotNumber}</p>
                                                    <p className="truncate text-gray-600">{lotGrade(lot)}</p>
                                                </div>
                                                {lotMenuButton(lot, key)}
                                            </div>
                                            <p className="mt-2 tabular-nums text-gray-900">
                                                {formatNumber(lot.wetWeightGram, 0)} gr basah,{' '}
                                                {formatNumber(lot.dryWeightGramLocked, 0)} gr kering
                                            </p>
                                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600">
                                                {lotStatusBadge(lot)}
                                                <span>Cetak: {lot.printedAt ? 'sudah' : 'belum'}</span>
                                                <span>{formatDateTime(lot.createdAt)}</span>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <div className="max-h-[calc(100vh-300px)] min-h-64 overflow-auto">
                                    <table className="w-full text-left text-sm">
                                        <thead className="sticky top-0 z-10 bg-thead text-xs text-gray-700">
                                            <tr>
                                                <th className="px-4 py-2.5 font-medium">LP</th>
                                                <th className="hidden px-3 py-2.5 font-medium sm:table-cell">Grade</th>
                                                <th className="hidden px-3 py-2.5 font-medium md:table-cell">Tanggal</th>
                                                <th className="px-3 py-2.5 text-right font-medium">Basah</th>
                                                <th className="px-3 py-2.5 text-right font-medium">Kering</th>
                                                <th className="px-3 py-2.5 font-medium">Cetak</th>
                                                <th className="hidden px-3 py-2.5 font-medium sm:table-cell">Status</th>
                                                <th className="w-12 px-1 py-2.5">
                                                    <span className="sr-only">Opsi</span>
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-200">
                                            {lots.map((lot) => (
                                                <tr
                                                    key={lot.id}
                                                    id={`rack-lot-row-${lot.id}`}
                                                    onContextMenu={(e) =>
                                                        isLotMovable(lot) && handleContextMenu(e, lot.id, key)
                                                    }
                                                    className={rowHighlight(lot)}
                                                >
                                                    <td className="px-4 py-2 font-medium text-gray-900">
                                                        <span className="whitespace-nowrap">{lot.externalId ?? lot.lotNumber}</span>
                                                        <span className="block text-xs font-normal text-gray-600 sm:hidden">
                                                            {lotGrade(lot)}
                                                        </span>
                                                    </td>
                                                    <td className="hidden px-3 py-2 text-gray-700 sm:table-cell">{lotGrade(lot)}</td>
                                                    <td className="hidden whitespace-nowrap px-3 py-2 text-gray-600 md:table-cell">
                                                        {formatDateTime(lot.createdAt)}
                                                    </td>
                                                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-gray-900">
                                                        {formatNumber(lot.wetWeightGram, 0)} g
                                                    </td>
                                                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-gray-900">
                                                        {formatNumber(lot.dryWeightGramLocked, 0)} g
                                                    </td>
                                                    <td className="px-3 py-2">{printedLabel(lot)}</td>
                                                    <td className="hidden px-3 py-2 sm:table-cell">{lotStatusBadge(lot)}</td>
                                                    <td className="px-1 py-1 text-right">{lotMenuButton(lot, key)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}

                            {viewMode === 'list' && listData.total > 0 && (
                                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 px-4 py-3 text-sm text-gray-600">
                                    <span>
                                        {listData.startIndex}-{listData.endIndex} dari {listData.total} LP
                                    </span>
                                    <div className="flex items-center gap-2">
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            disabled={listData.page <= 1}
                                            onClick={() =>
                                                setListPage((prev) => ({ ...prev, [key]: Math.max(1, prev[key] - 1) }))
                                            }
                                        >
                                            Sebelumnya
                                        </Button>
                                        <span className="text-xs tabular-nums">
                                            {listData.page} / {listData.totalPages}
                                        </span>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            disabled={listData.page >= listData.totalPages}
                                            onClick={() =>
                                                setListPage((prev) => ({
                                                    ...prev,
                                                    [key]: Math.min(listData.totalPages, prev[key] + 1),
                                                }))
                                            }
                                        >
                                            Berikutnya
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </section>
                    );
                })}
            </div>

            {/* Context Menu */}
            {contextMenu && (
                <div
                    className="fixed z-[100] min-w-[200px] overflow-hidden rounded-md border border-gray-300 bg-white p-1 shadow-md animate-in fade-in zoom-in-95 duration-100"
                    style={{
                        top: Math.min(contextMenu.y, window.innerHeight - 140),
                        left: Math.min(contextMenu.x, window.innerWidth - 216),
                    }}
                    onClick={(e) => e.stopPropagation()}
                >
                    <div className="px-2 py-1.5 text-xs font-semibold text-gray-600 border-b border-gray-200 mb-1">
                        Opsi LP
                    </div>
                    <button
                        className="flex w-full items-center rounded-sm px-2 py-2 text-sm outline-none hover:bg-gray-100 text-gray-700 transition-colors"
                        onClick={async () => {
                            closeContextMenu();
                            try {
                                const lot = listMeta.mitraOrder.items.find(l => l.id === contextMenu.lotId);
                                if (lot?.externalId) {
                                    const entry = await getPecahBonById(lot.externalId);
                                    await handleAutoPrint(entry);
                                } else {
                                    toast.error('ID Pecah Bon tidak ditemukan untuk dicetak.');
                                }
                            } catch (err) {
                                console.error('Failed to print lot:', err);
                                toast.error('Gagal memuat data cetak.');
                            }
                        }}
                    >
                        Cetak Ulang
                    </button>
                    <div className="h-px bg-gray-200 my-1" />
                    <button
                        className="flex w-full items-center rounded-sm px-2 py-1.5 text-sm outline-none hover:bg-gray-100 text-gray-700 transition-colors"
                        onClick={closeContextMenu}
                    >
                        Batal
                    </button>
                </div>
            )}
        </div>
    );
}

export default function RakPage() {
    return (
        <ProtectedRoute>
            <RackContent />
        </ProtectedRoute>
    );
}
