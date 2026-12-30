'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/lib/auth/AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import { useToast } from '@/lib/toast';
import {
    ChevronLeft,
    ChevronRight,
    } from 'lucide-react';
import type {
    WorkOrderBoard,
    MitraWorkCard,
} from '@/lib/api';
import {
    getWorkOrderBoard,
    cancelWorkOrder,
    getTrainerOrderWorkers,
    type TrainerWorkerOrderCandidate,
} from '@/lib/api';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/empty-state';
import { Badge } from '@/components/ui/badge';

const formatCardDate = (value: string | null) =>
    value
        ? new Intl.DateTimeFormat('id-ID', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
        }).format(new Date(value))
        : '-';

const formatCardGrade = (card: MitraWorkCard) =>
    [card.grade.shape, card.grade.feather, card.grade.color].filter(Boolean).join(' / ') || '-';

const getCardAgeInfo = (card: MitraWorkCard) => {
    let days = card.ageDays ?? 1;
    if (card.workDate) {
        const start = new Date(card.workDate);
        const now = new Date();
        const diffMs = now.getTime() - start.getTime();
        days = Math.max(1, Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1);
    }

    if (days <= 1) {
        return {
            days,
            tone: 'brand' as const,
            label: '1 hari',
        };
    }
    if (days === 2) {
        return {
            days,
            tone: 'warning' as const,
            label: '2 hari',
        };
    }
    // >= 3 hari
    return {
        days,
        tone: 'danger' as const,
        label: `${days} hari`,
    };
};

const PAGE_SIZE_OPTIONS = [24, 48, 96];

// Nomor halaman yang ditampilkan: halaman pertama, terakhir, dan sekitar halaman aktif.
const getPageItems = (current: number, total: number): (number | 'gap')[] => {
    const pages = Array.from({ length: total }, (_, index) => index + 1).filter(
        (page) => page === 1 || page === total || Math.abs(page - current) <= 1,
    );
    return pages.flatMap((page, index) =>
        index > 0 && page - pages[index - 1] > 1 ? ['gap' as const, page] : [page],
    );
};

// ---------- Main content ----------

function TrainerBoardContent() {
    const { user } = useAuth();
    const toast = useToast();

    const [board, setBoard] = useState<WorkOrderBoard | null>(null);
    const [loading, setLoading] = useState(true);
    const [cardSearch, setCardSearch] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(PAGE_SIZE_OPTIONS[0]);
    const cardsTopRef = useRef<HTMLDivElement>(null);

    const [cancelDialog, setCancelDialog] = useState<{
      open: boolean;
      workOrderId: string;
      workerName: string;
      itemCount: number;
    } | null>(null);
    const [cancelMode, setCancelMode] = useState<'return' | 'reassign'>('return');
    const [reassignWorkerId, setReassignWorkerId] = useState('');
    const [workers, setWorkers] = useState<TrainerWorkerOrderCandidate[]>([]);
    const [canceling, setCanceling] = useState(false);

    const loadWorkers = useCallback(async () => {
      try {
        const data = await getTrainerOrderWorkers();
        setWorkers(data);
      } catch (err) {
        console.error('Failed to load workers:', err);
      }
    }, []);

    const handleCancelOrder = async () => {
      if (!cancelDialog) return;
      setCanceling(true);
      try {
        await cancelWorkOrder(
          cancelDialog.workOrderId,
          cancelMode === 'reassign' && reassignWorkerId
            ? { reassignToWorkerId: reassignWorkerId }
            : undefined,
        );
        toast.success(
          cancelMode === 'reassign'
            ? `Order berhasil di-cancel dan di-reassign`
            : `Order berhasil di-cancel, LP dikembalikan ke Rak Mitra Order`,
        );
        setCancelDialog(null);
        setCancelMode('return');
        setReassignWorkerId('');
        await fetchBoard();
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : 'Gagal cancel order');
      } finally {
        setCanceling(false);
      }
    };

    const visibleCards = useMemo(() => {
        const cards = board?.cards ?? [];
        const query = cardSearch.trim().toLowerCase();
        if (!query) return cards;
        return cards.filter((card) =>
            [
                card.lpNumber,
                card.stockId,
                card.workerName,
                formatCardGrade(card),
            ].some((value) => value?.toLowerCase().includes(query)),
        );
    }, [board?.cards, cardSearch]);

    // Halaman aktif dibatasi agar tetap valid setelah order di-cancel.
    const totalPages = Math.max(1, Math.ceil(visibleCards.length / pageSize));
    const currentPage = Math.min(page, totalPages);
    const pageStart = (currentPage - 1) * pageSize;
    const pageCards = visibleCards.slice(pageStart, pageStart + pageSize);

    const goToPage = (nextPage: number) => {
        setPage(nextPage);
        cardsTopRef.current?.scrollIntoView({ block: 'start' });
    };

    const groupedCards = useMemo(() => {
        const groups: Record<string, MitraWorkCard[]> = {};
        for (const card of visibleCards) {
            const key = card.workOrderId ?? card.workerName;
            if (!groups[key]) groups[key] = [];
            groups[key].push(card);
        }
        return groups;
    }, [visibleCards]);

    // Load board
    const fetchBoard = useCallback(async () => {
        setLoading(true);
        try {
            const trainerIdParam = user?.role === 'trainer' ? user?.id : undefined;
            const data = await getWorkOrderBoard(undefined, trainerIdParam);
            setBoard(data);
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Gagal memuat board');
        } finally {
            setLoading(false);
        }
    }, [toast, user?.id, user?.role]);

    useEffect(() => {
        fetchBoard();
    }, [fetchBoard]);

    const lateCount = useMemo(
        () => (board?.cards ?? []).filter((card) => getCardAgeInfo(card).days >= 3).length,
        [board?.cards],
    );

    if (!user) return null;

    return (
        <div className="space-y-5">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-xl font-semibold text-gray-900">Proses Pengerjaan</h1>
                    <p className="mt-1 max-w-2xl text-sm text-gray-600">LP yang sedang dikerjakan mitra sampai siap setor.</p>
                </div>
                <Button asChild size="sm" className="self-start">
                    <Link href="/trainer/orders">Buat order</Link>
                </Button>
            </div>

            {/* Loading */}
            {loading && (
                <p role="status" className="py-12 text-center text-sm text-gray-600">Memuat LP...</p>
            )}

            {!loading && (!board?.cards || board.cards.length === 0) && (
                <EmptyState
                    className="rounded-lg border border-gray-200 bg-white"
                    title="Tidak ada LP yang sedang dikerjakan"
                />
            )}

            {/* Card board */}
            {!loading && board?.cards && board.cards.length > 0 && (
                <div ref={cardsTopRef} className="scroll-mt-24 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <Input
                            type="search"
                            aria-label="Cari nama atau ID"
                            value={cardSearch}
                            onChange={(event) => {
                                setCardSearch(event.target.value);
                                setPage(1);
                            }}
                            placeholder="Cari nama atau ID"
                            className="sm:w-72"
                        />
                        <p className="text-sm text-gray-600">
                            <span className="font-semibold text-gray-900">{board.cards.length} LP aktif</span>
                            {lateCount > 0 ? `, ${lateCount} sudah 3 hari atau lebih` : ''}
                        </p>
                    </div>

                    {visibleCards.length === 0 ? (
                        <div className="rounded-lg border border-gray-200 bg-white p-10 text-center text-sm text-gray-600">
                            LP tidak ditemukan.
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                            {pageCards.map((card) => {
                                const ageInfo = getCardAgeInfo(card);
                                return (
                                    <article key={card.id} className="flex flex-col rounded-lg border border-gray-200 bg-white p-4 text-sm">
                                        <div className="flex items-center justify-between gap-2">
                                            <h2 className="truncate font-semibold text-gray-900" title={card.lpNumber}>
                                                {card.lpNumber}
                                            </h2>
                                            <Badge tone={ageInfo.tone}>{ageInfo.label}</Badge>
                                        </div>
                                        <p className="mt-1 truncate text-gray-900">{card.workerName}</p>
                                        <dl className="mt-2 space-y-1 text-gray-600">
                                            <div className="flex justify-between gap-2">
                                                <dt>ID stok</dt>
                                                <dd className="truncate text-gray-900">{card.stockId ?? '-'}</dd>
                                            </div>
                                            <div className="flex justify-between gap-2">
                                                <dt>Tgl kerja</dt>
                                                <dd className="tabular-nums text-gray-900">{formatCardDate(card.workDate)}</dd>
                                            </div>
                                            <div className="flex justify-between gap-2">
                                                <dt>Grade</dt>
                                                <dd className="truncate text-gray-900">{formatCardGrade(card)}</dd>
                                            </div>
                                        </dl>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setCancelDialog({
                                                    open: true,
                                                    workOrderId: card.workOrderId,
                                                    workerName: card.workerName,
                                                    itemCount: 1,
                                                });
                                                loadWorkers();
                                            }}
                                            className="-mb-2 -mr-2 mt-1 min-h-9 self-end rounded-md px-2 text-sm text-red-700 hover:bg-red-50"
                                        >
                                            Batalkan order
                                        </button>
                                    </article>
                                );
                            })}
                        </div>
                    )}

                    {/* Paginasi */}
                    {visibleCards.length > 0 && (
                        <div className="flex flex-col items-center justify-between gap-3 text-sm text-gray-600 sm:flex-row">
                            <div className="flex flex-wrap items-center justify-center gap-3">
                                <span>
                                    Menampilkan {pageStart + 1}–{pageStart + pageCards.length} dari {visibleCards.length} LP
                                </span>
                                <label className="flex items-center gap-1.5">
                                    Per halaman
                                    <select
                                        value={pageSize}
                                        onChange={(event) => {
                                            setPageSize(Number(event.target.value));
                                            setPage(1);
                                        }}
                                        className="h-8 rounded-md border border-gray-200 bg-white px-2 outline-none focus:border-brand-600"
                                    >
                                        {PAGE_SIZE_OPTIONS.map((size) => (
                                            <option key={size} value={size}>
                                                {size}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            </div>

                            <nav className="flex items-center gap-1" aria-label="Paginasi">
                                <button
                                    type="button"
                                    onClick={() => goToPage(currentPage - 1)}
                                    disabled={currentPage === 1}
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-gray-200 hover:border-brand-400 disabled:cursor-not-allowed disabled:opacity-40"
                                    aria-label="Halaman sebelumnya"
                                >
                                    <ChevronLeft className="h-4 w-4" />
                                </button>
                                {getPageItems(currentPage, totalPages).map((item, index) =>
                                    item === 'gap' ? (
                                        <span key={`gap-${index}`} className="px-1 text-gray-500">
                                            …
                                        </span>
                                    ) : (
                                        <button
                                            key={item}
                                            type="button"
                                            onClick={() => goToPage(item)}
                                            aria-current={item === currentPage ? 'page' : undefined}
                                            className={`h-9 min-w-9 rounded-md border px-2 font-medium ${item === currentPage ? 'border-brand-600 bg-brand-700 text-white' : 'border-gray-200 hover:border-brand-400'}`}
                                        >
                                            {item}
                                        </button>
                                    ),
                                )}
                                <button
                                    type="button"
                                    onClick={() => goToPage(currentPage + 1)}
                                    disabled={currentPage === totalPages}
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-gray-200 hover:border-brand-400 disabled:cursor-not-allowed disabled:opacity-40"
                                    aria-label="Halaman berikutnya"
                                >
                                    <ChevronRight className="h-4 w-4" />
                                </button>
                            </nav>
                        </div>
                    )}
                </div>
            )}

            {cancelDialog && (
              <Dialog open={cancelDialog.open} onOpenChange={(open) => !open && setCancelDialog(null)}>
                <DialogContent className="sm:max-w-md">
                  <DialogHeader>
                    <DialogTitle>Batalkan order</DialogTitle>
                    <DialogDescription>
                      {cancelDialog.itemCount} LP milik {cancelDialog.workerName} akan dilepas. Mau diapakan LP-nya?
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4">
                    <div className="flex gap-3">
                      <button
                        onClick={() => setCancelMode('return')}
                        className={`flex-1 rounded-md border p-3 text-sm font-medium transition ${cancelMode === 'return' ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}
                      >
                        Kembalikan ke rak
                      </button>
                      <button
                        onClick={() => { setCancelMode('reassign'); loadWorkers(); }}
                        className={`flex-1 rounded-md border p-3 text-sm font-medium transition ${cancelMode === 'reassign' ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}
                      >
                        Pindahkan ke mitra lain
                      </button>
                    </div>
                    {cancelMode === 'reassign' && (
                      <Select value={reassignWorkerId} onValueChange={setReassignWorkerId}>
                        <SelectTrigger>
                          <SelectValue placeholder="Pilih mitra tujuan" />
                        </SelectTrigger>
                        <SelectContent>
                          {workers
                            .filter((w) => w.name !== cancelDialog.workerName)
                            .map((w) => (
                              <SelectItem key={w.id} value={w.id}>
                                {w.name}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setCancelDialog(null)} disabled={canceling}>
                      Kembali
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={handleCancelOrder}
                      disabled={canceling || (cancelMode === 'reassign' && !reassignWorkerId)}
                    >
                      {canceling ? 'Memproses...' : 'Batalkan order'}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
        </div>
    );
}

// ---------- Page export ----------

export default function TrainerBoardPage() {
    return (
        <ProtectedRoute>
            <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
                <TrainerBoardContent />
            </div>
        </ProtectedRoute>
    );
}
