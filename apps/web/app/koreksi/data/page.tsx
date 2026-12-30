'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { QrCode } from 'lucide-react';
import { StatStrip } from '@/components/ui/stat-strip';
import { EmptyState } from '@/components/ui/empty-state';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { QrScanModal, resolveScanLookupValue, useHardwareScanner } from '@/components/scan/qr-scan';

import { useToast } from '@/lib/toast';
import {
  completeDryQcWorkItem,
  getBarangJadiList,
  getFinishWorkItemByLp,
  getPecahBonById,
  submitFinishSetoran,
  getLocations,
  type BarangJadi,
  type FinishSubmitResponse,
  type FinishWorkItemLookup,
  type PecahBonEntry,
  type RackLocation,
} from '@/lib/api';
import { BARANG_JADI_UPDATED_EVENT } from '@/lib/barang-jadi';

/* ─────────────────────── helpers (module-level, stable refs) ─────────────────────── */

const normalizeDigits = (value: string) => value.replace(/\D/g, '').slice(0, 4);
const normalizeYear = (value: string) => value.replace(/\D/g, '').slice(0, 2);

const parsePecahBonId = (value: string) => {
  const match = value.trim().toUpperCase().match(/^([A-Z]+)-(\d{1,6})-(\d{2})$/);
  if (!match) return null;
  return { digits: match[2], year: match[3] };
};

const fmtNum = (value: number, fd = 2) =>
  new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: fd,
    maximumFractionDigits: fd,
  }).format(value);

const parseGram = (value: string) => {
  if (!value.trim()) return 0;
  const parsed = Number(value.replace(',', '.'));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
};

const KOREKSI_DRAFT_KEY = 'secca_koreksi_form_draft_v1';

/* ─────────────────────────── main component ────────────────────────────────── */

function KoreksiDataContent() {
  const toast = useToast();
  const toastRef = useRef(toast);

  /* ── LP search state ────────────────────────────────────────────────── */
  const [lpDigits, setLpDigits] = useState('');
  const [yearSuffix, setYearSuffix] = useState(String(new Date().getFullYear()).slice(-2));
  const [searchLoading, setSearchLoading] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);

  /* ── selected entry + work item ─────────────────────────────────────── */
  const [selectedEntry, setSelectedEntry] = useState<PecahBonEntry | null>(null);
  const [workItemLookupLoading, setWorkItemLookupLoading] = useState(false);
  const [workItemLookupError, setWorkItemLookupError] = useState<string | null>(null);
  const [workItem, setWorkItem] = useState<FinishWorkItemLookup | null>(null);

  /* ── submit state ───────────────────────────────────────────────────── */
  const [setoranSubmitting, setSetoranSubmitting] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [successModalOpen, setSuccessModalOpen] = useState(false);
  const [alreadySubmittedModalOpen, setAlreadySubmittedModalOpen] = useState(false);
  const [dryQcSubmitting, setDryQcSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<FinishSubmitResponse | null>(null);

  /* ── modal + form ───────────────────────────────────────────────────── */
  const [setoranForm, setSetoranForm] = useState({
    resultGradeValues: {} as Record<string, string>,
    byProductValues: {} as Record<string, string>,
    notes: '',
  });
  const [barangJadiOptions, setBarangJadiOptions] = useState<BarangJadi[]>([]);
  const [selectedBarangJadiId, setSelectedBarangJadiId] = useState('');
  const [barangJadiLoading, setBarangJadiLoading] = useState(false);
  const [locations, setLocations] = useState<RackLocation[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState('');

  /**
   * Tracks which weight input field the user last focused on, so that
   * incoming timbangan (scale) readings are routed to the correct field
   * instead of always going to the first result grade.
   *
   * Shape: { group: 'resultGrade' | 'byProduct', id: string }
   */
  const focusedWeightFieldRef = useRef<{ group: 'resultGrade' | 'byProduct'; id: string } | null>(null);

  const workItemCacheRef = useRef<Record<string, FinishWorkItemLookup>>({});
  const isRestoredRef = useRef(false);

  /* ── Restore draft from sessionStorage on mount ──────────────────────── */
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = sessionStorage.getItem(KOREKSI_DRAFT_KEY);
      if (raw) {
        const draft = JSON.parse(raw);
        if (draft.selectedEntry) {
          setSelectedEntry(draft.selectedEntry);
          if (draft.workItem) {
            setWorkItem(draft.workItem);
            if (draft.selectedEntry.pecahBonId) {
              workItemCacheRef.current[draft.selectedEntry.pecahBonId] = draft.workItem;
            }
          }
          if (draft.selectedBarangJadiId) setSelectedBarangJadiId(draft.selectedBarangJadiId);
          if (draft.selectedLocationId) setSelectedLocationId(draft.selectedLocationId);
          if (draft.setoranForm) setSetoranForm(draft.setoranForm);
          if (draft.lpDigits) setLpDigits(draft.lpDigits);
          if (draft.yearSuffix) setYearSuffix(draft.yearSuffix);
        }
      }
    } catch (e) {
      console.error('Gagal memuat draf setoran:', e);
    } finally {
      isRestoredRef.current = true;
    }
  }, []);

  /* ── Auto-save draft to sessionStorage on state change ──────────────── */
  useEffect(() => {
    if (typeof window === 'undefined' || !isRestoredRef.current) return;
    try {
      if (selectedEntry) {
        sessionStorage.setItem(
          KOREKSI_DRAFT_KEY,
          JSON.stringify({
            selectedEntry,
            workItem,
            selectedBarangJadiId,
            selectedLocationId,
            setoranForm,
            lpDigits,
            yearSuffix,
          }),
        );
      } else {
        sessionStorage.removeItem(KOREKSI_DRAFT_KEY);
      }
    } catch (e) {
      console.error('Gagal menyimpan draf setoran:', e);
    }
  }, [selectedEntry, workItem, selectedBarangJadiId, selectedLocationId, setoranForm, lpDigits, yearSuffix]);

  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  useEffect(() => {
    const syncBarangJadiOptions = async () => {
      setBarangJadiLoading(true);
      try {
        const nextOptions = await getBarangJadiList();
        setBarangJadiOptions(nextOptions);
        setSelectedBarangJadiId((current) =>
          nextOptions.some((item) => item.id === current) ? current : '',
        );
        const locs = await getLocations();
        // filter ONLY finished rack, or show all? We can just show all or just 'FINISHED' type.
        setLocations(locs.filter(l => l.type === 'FINISHED'));
      } catch (error) {
        toastRef.current.error(error instanceof Error ? error.message : 'Gagal memuat master barang jadi.');
      } finally {
        setBarangJadiLoading(false);
      }
    };

    void syncBarangJadiOptions();
    const handleUpdated = () => {
      void syncBarangJadiOptions();
    };
    window.addEventListener(BARANG_JADI_UPDATED_EVENT, handleUpdated);

    return () => {
      window.removeEventListener(BARANG_JADI_UPDATED_EVENT, handleUpdated);
    };
  }, []);

  /* ── derived / memoised calculations ────────────────────────────────── */

  const gradeLabel = useMemo(() => {
    if (!selectedEntry) return '-';
    const shape = selectedEntry.grade?.code ?? '-';
    const feather = selectedEntry.featherGrade?.code ?? '-';
    const color = selectedEntry.colorGrade?.code ?? '-';
    return `${shape}/${feather}/${color}`;
  }, [selectedEntry]);

  const setoranDryInGram = workItem?.dryInGram ?? selectedEntry?.dryWeightGram ?? 0;

  const selectedBarangJadi = useMemo(
    () => barangJadiOptions.find((item) => item.id === selectedBarangJadiId) ?? null,
    [barangJadiOptions, selectedBarangJadiId],
  );

  const visibleResultGrades = useMemo(
    () => selectedBarangJadi?.resultGrades ?? [],
    [selectedBarangJadi],
  );

  const totalBarangJadi = useMemo(
    () =>
      visibleResultGrades.reduce(
        (sum, field) => sum + parseGram(setoranForm.resultGradeValues[field.id] ?? ''),
        0,
      ),
    [setoranForm.resultGradeValues, visibleResultGrades],
  );

  const visibleByProducts = useMemo(
    () => selectedBarangJadi?.byProducts ?? [],
    [selectedBarangJadi],
  );

  const totalByProduct = useMemo(
    () =>
      visibleByProducts.reduce(
        (sum, field) => sum + parseGram(setoranForm.byProductValues[field.id] ?? ''),
        0,
      ),
    [setoranForm.byProductValues, visibleByProducts],
  );

  const susutProsesGram = useMemo(() => totalByProduct, [totalByProduct]);
  const susutProsesPct = useMemo(
    () => (setoranDryInGram > 0 ? (susutProsesGram / setoranDryInGram) * 100 : 0),
    [setoranDryInGram, susutProsesGram],
  );

  const susutHilangGram = useMemo(
    () => Math.max(setoranDryInGram - totalBarangJadi - totalByProduct, 0),
    [setoranDryInGram, totalBarangJadi, totalByProduct],
  );

  const rendemenPct = useMemo(
    () => (setoranDryInGram > 0 ? (totalBarangJadi / setoranDryInGram) * 100 : 0),
    [setoranDryInGram, totalBarangJadi],
  );

  const susutHilangPct = useMemo(
    () => (setoranDryInGram > 0 ? (susutHilangGram / setoranDryInGram) * 100 : 0),
    [setoranDryInGram, susutHilangGram],
  );

  const hasNegativeInput = useMemo(() => {
    const resultVals = Object.values(setoranForm.resultGradeValues);
    const byProductVals = Object.values(setoranForm.byProductValues);
    return (
      resultVals.some((v) => v.trim() !== '' && (isNaN(Number(v.replace(',', '.'))) || Number(v.replace(',', '.')) < 0)) ||
      byProductVals.some((v) => v.trim() !== '' && (isNaN(Number(v.replace(',', '.'))) || Number(v.replace(',', '.')) < 0))
    );
  }, [setoranForm.resultGradeValues, setoranForm.byProductValues]);

  const inputMelebihiDryIn = totalBarangJadi + totalByProduct > setoranDryInGram;

  const canSubmitSetoran =
    !!workItem &&
    workItem.flowState !== 'SUBMITTED' &&
    workItem.flowState !== 'CANCELED' &&
    !!selectedBarangJadiId &&
    visibleResultGrades.length > 0 &&
    totalBarangJadi > 0 &&
    !inputMelebihiDryIn &&
    !hasNegativeInput &&
    !setoranSubmitting &&
    !dryQcSubmitting;

  const submitDisabledReason = useMemo(() => {
    if (setoranSubmitting) return 'Sedang menyimpan...';
    if (dryQcSubmitting) return 'Sedang menyelesaikan koreksi kering...';
    if (!workItem) return 'LP belum ditemukan / belum siap disetor';
    if (workItem.flowState === 'SUBMITTED') return 'LP sudah disetor';
    if (workItem.flowState === 'CANCELED') return 'LP dibatalkan';
    if (!selectedBarangJadiId) return 'Pilih template barang jadi terlebih dahulu';
    if (visibleResultGrades.length === 0) return 'Barang jadi ini belum memiliki grade hasil';
    if (totalBarangJadi <= 0) return 'Total berat Barang Jadi wajib diisi (> 0 gram)';
    if (hasNegativeInput) return 'Ada input berat yang bernilai negatif / tidak valid!';
    if (inputMelebihiDryIn) return `Total hasil (${fmtNum(totalBarangJadi + totalByProduct)}g) melebihi berat kering awal (${fmtNum(setoranDryInGram)}g)!`;
    return '';
  }, [dryQcSubmitting, hasNegativeInput, inputMelebihiDryIn, selectedBarangJadiId, setoranDryInGram, setoranSubmitting, totalBarangJadi, totalByProduct, visibleResultGrades.length, workItem]);

  /* ── callbacks ──────────────────────────────────────────────────────── */

  const loadWorkItemByEntry = useCallback(
    async (entry: PecahBonEntry) => {
      if (!entry.pecahBonId) {
        setWorkItem(null);
        setWorkItemLookupError('Nomor LP belum tersedia pada entri ini.');
        return;
      }

      const cached = workItemCacheRef.current[entry.pecahBonId];
      if (cached) {
        setWorkItem(cached);
        setWorkItemLookupError(null);
        if (cached.flowState === 'SUBMITTED') {
          setAlreadySubmittedModalOpen(true);
        }
        return;
      }

      setWorkItemLookupLoading(true);
      setWorkItemLookupError(null);
      try {
        const lookup = await getFinishWorkItemByLp(entry.pecahBonId);
        workItemCacheRef.current[entry.pecahBonId] = lookup;
        setWorkItem(lookup);
        if (lookup.flowState === 'SUBMITTED') {
          setAlreadySubmittedModalOpen(true);
        }
      } catch (error) {
        setWorkItem(null);
        setWorkItemLookupError(
          error instanceof Error ? error.message : 'Gagal mengambil data work item.',
        );
      } finally {
        setWorkItemLookupLoading(false);
      }
    },
    [],
  );

  const openEntryForSetoran = useCallback(
    async (entry: PecahBonEntry) => {
      setAlreadySubmittedModalOpen(false);
      setSelectedEntry(entry);
      setSubmitResult(null);
      setSelectedBarangJadiId((current) =>
        barangJadiOptions.some((item) => item.id === current) ? current : '',
      );
      setSetoranForm({
        resultGradeValues: {},
        byProductValues: {},
        notes: '',
      });

      if (entry.pecahBonId) {
        const parsed = parsePecahBonId(entry.pecahBonId);
        if (parsed) {
          setLpDigits(parsed.digits);
          setYearSuffix(parsed.year);
        }
      }

      await loadWorkItemByEntry(entry);
    },
    [barangJadiOptions, loadWorkItemByEntry],
  );

  const lookupAndOpen = useCallback(
    async (rawId: string): Promise<boolean> => {
      const id = rawId.trim();
      if (!id) {
        toastRef.current.error('Nomor LP kosong.');
        return false;
      }
      setSearchLoading(true);
      try {
        let entry: PecahBonEntry;
        try {
          entry = await getPecahBonById(id);
        } catch (firstErr) {
          const digitsOnly = id.replace(/\D/g, '');
          if (digitsOnly && digitsOnly !== id) {
            entry = await getPecahBonById(digitsOnly);
          } else {
            throw firstErr;
          }
        }
        await openEntryForSetoran(entry);
        toastRef.current.success(`LP ${entry.pecahBonId ?? id} dimuat.`);
        return true;
      } catch (error) {
        toastRef.current.error(error instanceof Error ? error.message : 'LP tidak ditemukan.');
        setWorkItem(null);
        setWorkItemLookupError(null);
        return false;
      } finally {
        setSearchLoading(false);
      }
    },
    [openEntryForSetoran],
  );

  const handleSearch = useCallback(() => {
    const digits = normalizeDigits(lpDigits);
    if (!digits) {
      toast.error('Masukkan nomor LP.');
      return;
    }
    const paddedDigits = digits.padStart(4, '0');
    const normalizedYear = normalizeYear(yearSuffix) || String(new Date().getFullYear()).slice(-2);
    void lookupAndOpen(`TEI-${paddedDigits}-${normalizedYear}`);
  }, [lpDigits, yearSuffix, toast, lookupAndOpen]);

  const handleScan = useCallback(
    (rawValue: string): Promise<boolean> => lookupAndOpen(resolveScanLookupValue(rawValue)),
    [lookupAndOpen],
  );

  /* ── Hardware event handler (desktop: scanner + timbangan) ──────────── */
  const handleHardwarePayload = useCallback(
    (payload: unknown) => {
      if (typeof payload === 'string') {
        void handleScan(payload);
        return;
      }

      const candidate = payload as { type?: string; value?: string } | null;
      const type = candidate?.type === 'weight' ? 'weight' : 'scan';
      const value = typeof candidate?.value === 'string' ? candidate.value.trim() : '';

      if (type === 'weight') {
        if (!value) return;
        const parsed = Number(value.replace(',', '.'));
        if (!Number.isFinite(parsed) || parsed < 0) return;

        if (!selectedBarangJadiId) {
          toastRef.current.info('Pilih barang jadi sebelum menerima timbangan.');
          return;
        }

        // Determine target field: use the last focused field, or fall back to first result grade
        const focused = focusedWeightFieldRef.current;
        let targetGroup: 'resultGrade' | 'byProduct' = 'resultGrade';
        let targetId: string | undefined;

        if (focused) {
          // Validate the focused field still exists in the current template
          if (focused.group === 'byProduct') {
            const exists = visibleByProducts.some((bp) => bp.id === focused.id);
            if (exists) {
              targetGroup = 'byProduct';
              targetId = focused.id;
            }
          } else {
            const exists = visibleResultGrades.some((rg) => rg.id === focused.id);
            if (exists) {
              targetGroup = 'resultGrade';
              targetId = focused.id;
            }
          }
        }

        // Fallback to first result grade if focused field was not resolved
        if (!targetId) {
          if (visibleResultGrades.length === 0) {
            toastRef.current.info('Pilih barang jadi dan grade hasil sebelum menerima timbangan.');
            return;
          }
          targetGroup = 'resultGrade';
          targetId = visibleResultGrades[0]?.id;
        }

        if (!targetId) return;

        // Determine the field label for the toast
        let fieldLabel: string;
        if (targetGroup === 'byProduct') {
          fieldLabel = visibleByProducts.find((bp) => bp.id === targetId)?.name ?? 'By Product';
        } else {
          fieldLabel = visibleResultGrades.find((rg) => rg.id === targetId)?.name ?? 'Grade';
        }

        setSetoranForm((prev) => {
          if (targetGroup === 'byProduct') {
            return {
              ...prev,
              byProductValues: {
                ...prev.byProductValues,
                [targetId!]: String(parsed),
              },
            };
          }
          return {
            ...prev,
            resultGradeValues: {
              ...prev.resultGradeValues,
              [targetId!]: String(parsed),
            },
          };
        });
        toastRef.current.success(`Timbangan → ${fieldLabel}: ${parsed.toLocaleString('id-ID')} gr`);
        return;
      }

      if (value) {
        void handleScan(value);
      }
    },
    [handleScan, selectedBarangJadiId, visibleResultGrades, visibleByProducts],
  );

  // Scanner mesin (keyboard-wedge) — aktif selama halaman terbuka.
  useHardwareScanner((payload) => {
    void handleScan(payload);
  });

  // Desktop hardware event (scanner mesin / timbangan via Electron IPC).
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const unsubscribe = (window as unknown as { seccaDesktop?: { onHardwareEvent?: (cb: (p: unknown) => void) => (() => void) } }).seccaDesktop?.onHardwareEvent?.(handleHardwarePayload);
    return () => unsubscribe?.();
  }, [handleHardwarePayload]);

  const handleSubmitSetoran = useCallback(async () => {
    if (!selectedEntry || !workItem) {
      toast.error('Data LP belum siap untuk setoran.');
      return;
    }
    if (!selectedBarangJadiId) {
      toast.error('Pilih barang jadi terlebih dahulu.');
      return;
    }
    if (visibleResultGrades.length === 0) {
      toast.error('Barang jadi ini belum punya grade hasil.');
      return;
    }
    if (totalBarangJadi <= 0) {
      toast.error('Total Barang Jadi wajib diisi.');
      return;
    }
    if (inputMelebihiDryIn) {
      toast.error('Input melebihi berat kering awal!');
      return;
    }

    setSetoranSubmitting(true);
    try {
      const result = await submitFinishSetoran({
        workOrderItemId: workItem.workOrderItemId,
        barangJadiId: selectedBarangJadiId || undefined,
        returnedAt: new Date().toISOString(),
        mainOutWeightGram: Math.round(totalBarangJadi),
        byProductWeightGram: Math.round(totalByProduct),
        notes: setoranForm.notes.trim() || undefined,
        resultGrades: visibleResultGrades.map((item) => ({
          resultGradeTypeId: item.id,
          weightGram: Math.round(parseGram(setoranForm.resultGradeValues[item.id] ?? '')),
        })),
      });
      setSubmitResult(result);
      setSuccessModalOpen(true);
      toast.success('Setoran berhasil disimpan!');

      // Clear draft since setoran was successfully submitted
      if (typeof window !== 'undefined') {
        try {
          sessionStorage.removeItem(KOREKSI_DRAFT_KEY);
        } catch { /* ignore */ }
      }

      const updatedWorkItem: FinishWorkItemLookup = {
        ...workItem,
        flowState: 'SUBMITTED',
        canSubmit: false,
        submittedAt: new Date().toISOString(),
      };
      setWorkItem(updatedWorkItem);
      if (selectedEntry.pecahBonId) {
        workItemCacheRef.current[selectedEntry.pecahBonId] = updatedWorkItem;
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Gagal menyimpan setoran.');
    } finally {
      setSetoranSubmitting(false);
    }
  }, [
    selectedEntry,
    workItem,
    totalBarangJadi,
    totalByProduct,
    inputMelebihiDryIn,
    setoranForm.notes,
    selectedBarangJadiId,
    selectedLocationId,
    setoranForm.resultGradeValues,
    toast,
    visibleResultGrades,
  ]);

  const handleCompleteDryQc = useCallback(async () => {
    if (!selectedEntry?.pecahBonId || !workItem) {
      toast.error('Data LP belum siap untuk koreksi kering.');
      return;
    }

    setDryQcSubmitting(true);
    try {
      await completeDryQcWorkItem(workItem.workOrderItemId);
      delete workItemCacheRef.current[selectedEntry.pecahBonId];
      await loadWorkItemByEntry(selectedEntry);
      toast.success('Koreksi kering selesai. LP siap setor.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Gagal menyelesaikan koreksi kering.');
    } finally {
      setDryQcSubmitting(false);
    }
  }, [loadWorkItemByEntry, selectedEntry, toast, workItem]);

  /* ── form field updater ─────────────────────────────────────────────── */

  const updateField = useCallback(
    (field: keyof typeof setoranForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setSetoranForm((prev) => ({ ...prev, [field]: e.target.value })),
    [],
  );

  const updateByProductValue = useCallback(
    (byProductId: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
      setSetoranForm((prev) => ({
        ...prev,
        byProductValues: {
          ...prev.byProductValues,
          [byProductId]: e.target.value,
        },
      })),
    [],
  );

  const updateResultGradeValue = useCallback(
    (resultGradeId: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
      setSetoranForm((prev) => ({
        ...prev,
        resultGradeValues: {
          ...prev.resultGradeValues,
          [resultGradeId]: e.target.value,
        },
      })),
    [],
  );

  /* ── status chip ────────────────────────────────────────────────────── */

  const statusChip = useMemo(() => {
    if (workItemLookupLoading)
      return (
        <Badge tone="warning">Memuat...</Badge>
      );
    if (workItemLookupError)
      return (
        <Badge tone="danger">Error</Badge>
      );
    if (!workItem) {
      return (
        <Badge tone="neutral">Menunggu</Badge>
      );
    }

    if (workItem.flowState === 'READY_TO_SUBMIT')
      return (
        <Badge tone="brand">Siap Setor</Badge>
      );
    if (workItem.flowState === 'DRYING')
      return (
        <Badge tone="warning">Pengeringan</Badge>
      );
    if (workItem.flowState === 'DRYING_QC')
      return (
        <Badge tone="info">Koreksi Kering</Badge>
      );
    if (workItem.flowState === 'IN_PROGRESS')
      return (
        <Badge tone="info">Cabut Bulu</Badge>
      );
    if (workItem.flowState === 'NEXT_DAY')
      return (
        <Badge tone="neutral">Antrian Besok</Badge>
      );
    if (workItem.flowState === 'SUBMITTED')
      return (
        <Badge tone="brand">Sudah Setor</Badge>
      );
    if (workItem.flowState === 'CANCELED')
      return (
        <Badge tone="warning">Dibatalkan</Badge>
      );

    return (
      <Badge tone="neutral">Menunggu</Badge>
    );
  }, [workItem, workItemLookupError, workItemLookupLoading]);

  /* ─────────────────────────── RENDER ────────────────────────────────── */

  return (
    <div className="px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-7xl space-y-5">
        {/* ── page header + search + scan ─────────────────────────────── */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Data Koreksi</h1>
            <p className="mt-1 max-w-2xl text-sm text-gray-700">
              Scan kartu pecah bon atau cari nomor LP, lalu isi hasil setoran.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={() => setScanOpen(true)}
              className="h-10"
            >
              <QrCode className="h-4 w-4" aria-hidden />
              Scan QR
            </Button>
            <div className="flex items-center overflow-hidden rounded-md border border-gray-300 bg-white focus-within:border-brand-600 focus-within:ring-1 focus-within:ring-brand-600">
              <span className="flex items-center border-r border-gray-200 bg-gray-50 px-3 py-2 text-sm font-semibold text-gray-500">
                TEI-
              </span>
              <Input
                value={lpDigits}
                onChange={(event) => setLpDigits(normalizeDigits(event.target.value))}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    handleSearch();
                  }
                }}
                inputMode="numeric"
                className="h-10 w-20 rounded-none border-0 px-2 text-center font-semibold shadow-none focus-visible:ring-0"
                placeholder="0001"
                aria-label="Digit nomor LP"
              />
              <span className="flex items-center px-1 font-semibold text-gray-500">-</span>
              <Input
                value={yearSuffix}
                onChange={(event) => setYearSuffix(normalizeYear(event.target.value))}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    handleSearch();
                  }
                }}
                inputMode="numeric"
                className="h-10 w-14 rounded-none border-0 px-2 text-center font-semibold shadow-none focus-visible:ring-0"
                aria-label="Tahun LP"
              />
              <Button
                onClick={handleSearch}
                disabled={searchLoading}
                className="h-10 rounded-none px-5"
                aria-label="Cari nomor LP"
              >
                {searchLoading ? '...' : 'Cari'}
              </Button>
            </div>
          </div>
        </div>

        {/* ═══════════════ INLINE SETORAN FORM ═══════════════════════════ */}
        {selectedEntry ? (
          <div className="grid gap-5 lg:grid-cols-[1fr_340px] xl:grid-cols-[1fr_380px]">
            {/* ── LEFT: Form Inputs ───────────────────────────────────── */}
            <div className="space-y-5">
              {/* Header bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-gray-900">{selectedEntry.pecahBonId ?? '-'}</h2>
                <div className="flex items-center gap-2">
                  {statusChip}
                  <Button variant="outline" size="sm" onClick={() => { setSelectedEntry(null); setWorkItem(null); setSubmitResult(null); }} >
                    Tutup
                  </Button>
                </div>
              </div>

              {/* Dry QC button */}
              {workItem?.flowState === 'DRYING_QC' && (
                <div className="flex items-center gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3">
                  <p className="flex-1 text-sm text-blue-900">LP dalam tahap koreksi kering. Selesaikan untuk lanjut ke setoran.</p>
                  <Button
                    size="sm"
                    disabled={dryQcSubmitting}
                    onClick={() => void handleCompleteDryQc()}
                  >
                    {dryQcSubmitting ? 'Memproses...' : 'Selesaikan Koreksi Kering'}
                  </Button>
                </div>
              )}

              {/* Setoran form grid */}
              <div className="grid gap-5 md:grid-cols-2">
                {/* Step 1: Pilih Barang Jadi */}
                <div className="rounded-lg border border-gray-300 bg-white p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-gray-900">1. Pilih Barang Jadi</h3>
                  </div>
                  <select
                    id="byProductTemplate"
                    value={selectedBarangJadiId}
                    onChange={(e) => setSelectedBarangJadiId(e.target.value)}
                    disabled={barangJadiLoading}
                    className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm font-medium outline-none transition-colors focus:border-brand-600 focus:ring-1 focus:ring-brand-600"
                  >
                    <option value="">
                      {barangJadiLoading ? 'Memuat...' : barangJadiOptions.length > 0 ? '-- Pilih template --' : 'Belum ada'}
                    </option>
                    {barangJadiOptions.map((option) => (
                      <option key={option.id} value={option.id}>{option.name}</option>
                    ))}
                  </select>
                </div>

                {/* Step 2: Input Hasil */}
                <div className={`rounded-lg border border-gray-300 bg-white p-4 ${selectedBarangJadiId ? '' : 'opacity-60'}`}>
                  <div className="mb-3 flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-gray-900">2. Grade Hasil Barang Jadi</h3>
                  </div>
                  <div className={!selectedBarangJadiId ? 'pointer-events-none' : ''}>
                    {selectedBarangJadiId && visibleResultGrades.length === 0 ? (
                      <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
                        Barang jadi ini belum memiliki grade hasil. Atur melalui Master Barang Jadi.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        <div className="grid gap-3 sm:grid-cols-2">
                          {visibleResultGrades.map((field) => (
                            <div key={field.id} className="space-y-1.5">
                              <Label htmlFor={`result-grade-${field.id}`} className="text-sm font-medium text-gray-700">
                                {field.name}
                              </Label>
                              <div className="relative">
                                <Input
                                  id={`result-grade-${field.id}`}
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  value={setoranForm.resultGradeValues[field.id] ?? ''}
                                  onChange={updateResultGradeValue(field.id)}
                                  onFocus={() => { focusedWeightFieldRef.current = { group: 'resultGrade', id: field.id }; }}
                                  className="h-10 pr-8"
                                  placeholder="0"
                                />
                                <span className="absolute inset-y-0 right-3 flex items-center text-xs text-gray-500">gr</span>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="flex items-center justify-between border-t border-gray-200 pt-3">
                          <span className="text-sm font-medium text-gray-700">Total Barang Jadi</span>
                          <span className="text-lg font-semibold tabular-nums text-gray-900">{fmtNum(totalBarangJadi, 2)} gr</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* By Product fields — full width row */}
              {selectedBarangJadiId && (
                <div className="rounded-lg border border-gray-300 bg-white p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-gray-900">3. By Product</h3>
                    {selectedBarangJadi && (
                      <span className="ml-auto text-sm text-gray-600">{selectedBarangJadi.name}</span>
                    )}
                  </div>

                  {visibleByProducts.length === 0 ? (
                    <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
                      Barang jadi ini belum memiliki By Product. Atur melalui Master Barang Jadi.
                    </p>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {visibleByProducts.map((field) => (
                        <div key={field.id} className="space-y-1.5">
                          <Label htmlFor={field.id} className="text-sm font-medium text-gray-700">{field.name}</Label>
                          <div className="relative">
                            <Input
                              id={field.id}
                              type="number"
                              min={0}
                              step="0.01"
                              value={setoranForm.byProductValues[field.id] ?? ''}
                              onChange={updateByProductValue(field.id)}
                              onFocus={() => { focusedWeightFieldRef.current = { group: 'byProduct', id: field.id }; }}
                              className="h-10 pr-8"
                              placeholder="0"
                            />
                            <span className="absolute inset-y-0 right-3 flex items-center text-xs text-gray-500">gr</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}



                  {/* Notes */}
                  <div className="mt-4 pt-3 border-t border-gray-200">
                    <Label htmlFor="setoranNotes" className="mb-1.5 block text-xs font-medium text-gray-600">Catatan (Opsional)</Label>
                    <textarea
                      id="setoranNotes"
                      className="min-h-14 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-600 focus:ring-1 focus:ring-brand-600 resize-none"
                      value={setoranForm.notes}
                      onChange={updateField('notes')}
                      placeholder="Tulis pesan jika ada kendala..."
                    />
                  </div>
                </div>
              )}

              {/* ── Submit buttons ──────────────────────────────────── */}
              <div className="flex flex-wrap items-center justify-end gap-3">
                {inputMelebihiDryIn ? (
                  <div id="validation-error" className="mr-auto flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2" role="alert">
                    <svg className="h-4 w-4 shrink-0 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                    <p className="text-sm text-red-800">Input melebihi berat kering.</p>
                  </div>
                ) : (
                  !canSubmitSetoran && submitDisabledReason && (
                    <div className="mr-auto flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
                      <svg className="h-4 w-4 shrink-0 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                      <p className="text-sm text-amber-900">Belum bisa disimpan: {submitDisabledReason}</p>
                    </div>
                  )
                )}
                <Button
                  className="h-11 w-full px-6 sm:w-auto"
                  onClick={() => setConfirmModalOpen(true)}
                  disabled={!canSubmitSetoran}
                  title={submitDisabledReason}
                  aria-describedby={inputMelebihiDryIn ? 'validation-error' : undefined}
                >
                  {setoranSubmitting ? 'Menyimpan...' : 'Simpan setoran'}
                </Button>
              </div>

              {/* ── Submit result ─────────────────────────────────── */}
              {submitResult && (
                <div className="rounded-lg border border-brand-200 bg-brand-50 p-4">
                  <p className="mb-2 text-sm font-semibold text-brand-800">Setoran tersimpan</p>
                  <div className="grid gap-x-6 gap-y-1 text-sm text-brand-900 sm:grid-cols-2">
                    <p>Rendemen Utama: <strong className="tabular-nums">{fmtNum(submitResult.rendemenMainPctBps / 100, 2)}%</strong></p>
                    <p>Rendemen Bersih: <strong className="tabular-nums">{fmtNum(submitResult.rendemenNetPctBps / 100, 2)}%</strong></p>
                    <p>Susut Proses: <strong className="tabular-nums">{fmtNum(submitResult.susutProsesPctBps / 100, 2)}%</strong></p>
                    <p>Susut Hilang: <strong className="tabular-nums">{fmtNum(submitResult.susutHilangPctBps / 100, 2)}%</strong></p>
                  </div>
                </div>
              )}
            </div>

            {/* ── RIGHT: Info LP (sidebar) ────────────────────────────── */}
            <div className="space-y-4 lg:sticky lg:top-[88px] lg:self-start">
              {/* Info LP */}
              <div className="rounded-lg border border-gray-300 bg-white overflow-hidden">
                <div className="rounded-t-lg border-b border-gray-300 bg-band px-4 py-2.5">
                  <h3 className="text-sm font-semibold text-gray-900">Info LP</h3>
                </div>
                <div className="divide-y divide-gray-200 text-sm">
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-gray-500">Grade</span>
                    <span className="font-semibold text-gray-900">{gradeLabel}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-gray-500">Pekerja</span>
                    <span className="font-semibold text-gray-900">{workItem?.workerName ?? '-'}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-gray-500">Keping</span>
                    <span className="font-semibold text-gray-900">{selectedEntry.pieceCount} pcs</span>
                  </div>
                  <div className="flex items-baseline justify-between px-4 py-3">
                    <span className="text-gray-500">Berat kering</span>
                    <span className="text-lg font-semibold tabular-nums text-gray-900">{fmtNum(selectedEntry.dryWeightGram, 2)} gr</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <EmptyState
            className="rounded-lg border border-gray-300 bg-white py-14"
            title="Belum ada LP yang dipilih"
            description="Alat scan yang tersambung langsung terbaca selama halaman ini terbuka."
            action={<Button onClick={() => setScanOpen(true)}>Scan QR</Button>}
          />
        )}

        {/* ── Confirmation Modal (Kalkulasi popup) ──────────────────── */}
        <Dialog open={confirmModalOpen} onOpenChange={setConfirmModalOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle >Simpan setoran ini?</DialogTitle>
              <DialogDescription>
                Periksa dulu hasil hitungannya.
              </DialogDescription>
            </DialogHeader>
            <dl className="divide-y divide-gray-200 border-y border-gray-200 text-sm">
              {[
                ['Total barang jadi', `${fmtNum(totalBarangJadi, 2)} gr`],
                ['Rendemen bersih', `${fmtNum(rendemenPct, 2)}%`],
                ['Susut proses', `${fmtNum(susutProsesPct, 2)}%`],
                ['Susut hilang', `${fmtNum(susutHilangPct, 2)}%`],
              ].map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between py-3">
                  <dt className="text-gray-700">{label}</dt>
                  <dd className="text-base font-semibold tabular-nums text-gray-900">{value}</dd>
                </div>
              ))}
            </dl>
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => setConfirmModalOpen(false)}>
                Batal
              </Button>
              <Button
                disabled={setoranSubmitting}
                onClick={() => {
                  setConfirmModalOpen(false);
                  void handleSubmitSetoran();
                }}
              >
                {setoranSubmitting ? 'Memproses...' : 'Simpan setoran'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ── Success Result Popup Modal ──────────────────────────────── */}
        <Dialog open={successModalOpen} onOpenChange={setSuccessModalOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle >Setoran tersimpan</DialogTitle>
              <DialogDescription>
                LP <strong className="text-gray-900">{selectedEntry?.pecahBonId ?? '-'}</strong>, pekerja <strong className="text-gray-900">{workItem?.workerName ?? '-'}</strong>
              </DialogDescription>
            </DialogHeader>

            {submitResult && (
              <div className="space-y-4">
                {/* Metrik Persentase utama */}
                <StatStrip
                  className="lg:grid-flow-row lg:grid-cols-2"
                  items={[
                    { label: 'Rendemen bersih', value: `${fmtNum(submitResult.rendemenNetPctBps / 100, 2)}%` },
                    { label: 'Rendemen utama', value: `${fmtNum(submitResult.rendemenMainPctBps / 100, 2)}%` },
                    { label: 'Susut proses', value: `${fmtNum(submitResult.susutProsesPctBps / 100, 2)}%` },
                    { label: 'Susut hilang', value: `${fmtNum(submitResult.susutHilangPctBps / 100, 2)}%` },
                  ]}
                />

                {/* Detail Berat Gram */}
                <div className="divide-y divide-gray-200 text-sm">
                  <div className="flex justify-between py-1.5">
                    <span className="text-gray-500">Berat Kering Awal</span>
                    <span className="font-semibold text-gray-900 tabular-nums">{fmtNum(submitResult.dryInGram, 2)} gr</span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-gray-500">Total Barang Jadi</span>
                    <span className="font-semibold text-gray-900 tabular-nums">{fmtNum(submitResult.mainOutGram, 2)} gr</span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-gray-500">By Product</span>
                    <span className="font-semibold text-gray-900 tabular-nums">{fmtNum(submitResult.byProductGram, 2)} gr</span>
                  </div>
                </div>
              </div>
            )}

            <DialogFooter>
              <Button
                className="w-full"
                onClick={() => {
                  setSuccessModalOpen(false);
                  setSelectedEntry(null);
                  setWorkItem(null);
                  setSubmitResult(null);
                  setLpDigits('');
                }}
              >
                LP berikutnya
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ── Warning LP Sudah Disetor Modal ────────────────────────────── */}
        <Dialog open={alreadySubmittedModalOpen} onOpenChange={setAlreadySubmittedModalOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle >LP sudah disetor</DialogTitle>
              <DialogDescription>
                Nomor LP <strong className="text-gray-900">{selectedEntry?.pecahBonId ?? '-'}</strong> sudah pernah menyelesaikan proses setoran.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3">
              <p className="text-sm text-gray-700">
                Barangnya sudah masuk Rak Finished. LP ini tidak perlu ditimbang atau disetor lagi.
              </p>

              {workItem && (
                <div className="divide-y divide-gray-200 text-sm">
                  <div className="flex justify-between py-1.5">
                    <span className="text-gray-500">Pekerja / Mitra</span>
                    <span className="font-semibold text-gray-900">{workItem.workerName ?? '-'}</span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-gray-500">Grade / Jenis</span>
                    <span className="font-semibold text-gray-900">{gradeLabel}</span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-gray-500">Berat Kering Awal</span>
                    <span className="font-semibold text-gray-900 tabular-nums">{fmtNum(workItem.dryInGram, 2)} gr</span>
                  </div>
                  {workItem.submittedAt && (
                    <div className="flex justify-between py-1.5">
                      <span className="text-gray-500">Waktu Setor</span>
                      <span className="font-medium text-gray-900">{workItem.submittedAt ? new Date(workItem.submittedAt).toLocaleString('id-ID') : '-'}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <DialogFooter>
              <Button
                className="w-full"
                onClick={() => {
                  setAlreadySubmittedModalOpen(false);
                  setSelectedEntry(null);
                  setWorkItem(null);
                  setSubmitResult(null);
                  setLpDigits('');
                }}
              >
                Tutup
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <QrScanModal open={scanOpen} onClose={() => setScanOpen(false)} onDetected={handleScan} />
    </div>
  );
}

export default function KoreksiDataPage() {
  return (
    <ProtectedRoute>
      <KoreksiDataContent />
    </ProtectedRoute>
  );
}
