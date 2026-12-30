"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, RefreshCw, Trash2 } from "lucide-react";
import ProtectedRoute from "@/components/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { orderStatus } from "@/lib/status-labels";
import { StatStrip } from "@/components/ui/stat-strip";
import { Segmented } from "@/components/ui/segmented";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/lib/toast";
import {
  createMitraOrderRequest,
  cancelMitraOrderRequest,
  updateMitraOrderRequest,
  getMyAttendance,
  getMitraOrderRequests,
  getWorkers,
  getWorkOrderBoard,
  markWorkItemReady,
  startWorkItem,
  type MitraAttendanceResponse,
  type MitraOrderRequest,
  type WorkOrderBoard,
  type WorkOrderBoardItem,
  type Worker,
} from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthContext";

type LaneKey = "NEXT_DAY" | "IN_PROGRESS" | "READY_TO_SUBMIT";
type OrderLineDraft = {
  id: string;
  weightGram: string;
  lpCount: string;
};

const createLineId = () =>
  Math.random().toString(36).slice(2) + Date.now().toString(36);

const laneMeta: Record<
  LaneKey,
  { title: string; description: string; tone: BadgeTone }
> = {
  NEXT_DAY: {
    title: "Besok",
    description: "Daftar pekerjaan untuk besok.",
    tone: "warning",
  },
  IN_PROGRESS: {
    title: "Dikerjakan",
    description: "Cabut bulu, pengeringan, dan menunggu koreksi kering.",
    tone: "info",
  },
  READY_TO_SUBMIT: {
    title: "Siap setor",
    description: "Siap setor setelah koreksi kering selesai.",
    tone: "brand",
  },
};

const fieldClass =
  "h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm focus:border-brand-600";

function getProcessStateLabel(item: WorkOrderBoardItem, lane: LaneKey) {
  if (item.processState === "DRYING") return "Pengeringan";
  if (item.processState === "DRYING_QC") return "Menunggu Koreksi Kering";
  if (item.processState === "READY_TO_SUBMIT") return "Siap Setor";
  if (item.processState === "NEXT_DAY") return "Besok Dikerjakan";
  if (item.processState === "IN_PROGRESS") return "Cabut Bulu";
  if (lane === "NEXT_DAY") return "Besok Dikerjakan";
  if (lane === "READY_TO_SUBMIT") return "Siap Setor";
  return "Cabut Bulu";
}

function canMarkReady(item: WorkOrderBoardItem) {
  return (
    item.processState === "IN_PROGRESS" ||
    (!item.processState && item.lane === "IN_PROGRESS")
  );
}

function MitraBoardContent() {
  const toast = useToast();
  const { user } = useAuth();
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [selectedWorkerId, setSelectedWorkerId] = useState("");
  const [board, setBoard] = useState<WorkOrderBoard | null>(null);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"board" | "order" | "attendance">(
    "board",
  );
  const [orderLoading, setOrderLoading] = useState(false);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendance, setAttendance] = useState<MitraAttendanceResponse | null>(
    null,
  );
  const [attendanceRange, setAttendanceRange] = useState(() => {
    const today = new Date();
    // Cycle starts on Thursday. Calculate the most recent Thursday.
    // JS getDay(): 0 (Sun) to 6 (Sat). Thu is 4.
    const currentDay = today.getDay();
    const daysSinceThursday = (currentDay - 4 + 7) % 7;

    const cycleStart = new Date(today);
    cycleStart.setDate(today.getDate() - daysSinceThursday);
    cycleStart.setHours(0, 0, 0, 0);

    const toISO = (date: Date) => date.toISOString().slice(0, 10);
    return {
      from: toISO(cycleStart),
      to: toISO(today),
    };
  });
  const [requests, setRequests] = useState<MitraOrderRequest[]>([]);
  const [orderSubmitting, setOrderSubmitting] = useState(false);
  const [requestForm, setRequestForm] = useState({
    requestedGram: "",
    lpCount: "1",
    note: "",
  });
  const [editingRequest, setEditingRequest] =
    useState<MitraOrderRequest | null>(null);
  const [editForm, setEditForm] = useState({
    requestedGram: "",
    lpCount: "1",
    note: "",
  });
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [orderLines, setOrderLines] = useState<OrderLineDraft[]>([
    { id: createLineId(), weightGram: "", lpCount: "" },
  ]);

  const isTrainerOrderMode = user?.role === "trainer";

  const orderLinesWithNumber = useMemo(
    () =>
      orderLines.map((line) => {
        const weightGram = Number(line.weightGram);
        const lpCount = Number(line.lpCount);
        const valid =
          Number.isFinite(weightGram) &&
          weightGram > 0 &&
          Number.isFinite(lpCount) &&
          lpCount > 0;
        return {
          ...line,
          weightGramNumber: valid ? Math.round(weightGram) : 0,
          lpCountNumber: valid ? Math.round(lpCount) : 0,
          valid,
        };
      }),
    [orderLines],
  );

  const trainerRequestedGram = useMemo(
    () =>
      orderLinesWithNumber.reduce((sum, line) => {
        if (!line.valid) return sum;
        return sum + line.weightGramNumber * line.lpCountNumber;
      }, 0),
    [orderLinesWithNumber],
  );

  useEffect(() => {
    if (user?.workerId) {
      setSelectedWorkerId(user.workerId);
      return;
    }
    const loadWorkers = async () => {
      try {
        const list = await getWorkers();
        const filteredList = user?.role === "trainer"
          ? list.filter((w) => w.trainerId === user.id)
          : list;
        setWorkers(filteredList);
        if (filteredList.length > 0) {
          setSelectedWorkerId((prev) => prev || filteredList[0].id);
        }
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Gagal memuat mitra.",
        );
      }
    };
    loadWorkers();
  }, [toast, user?.role, user?.id, user?.workerId]);

  const activeWorker = useMemo(
    () => workers.find((worker) => worker.id === selectedWorkerId),
    [selectedWorkerId, workers],
  );

  const fetchBoard = async (workerId: string) => {
    setLoading(true);
    try {
      const data = await getWorkOrderBoard(workerId);
      setBoard(data);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal memuat board.",
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchRequests = async (workerId: string) => {
    setOrderLoading(true);
    try {
      const data = await getMitraOrderRequests({
        workerId,
        limit: 100,
      });
      setRequests(data);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal memuat order mitra.",
      );
    } finally {
      setOrderLoading(false);
    }
  };

  const fetchAttendance = async () => {
    if (user?.role !== "mitra") return;
    setAttendanceLoading(true);
    try {
      const data = await getMyAttendance({
        from: attendanceRange.from || undefined,
        to: attendanceRange.to || undefined,
      });
      setAttendance(data);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal memuat data absensi.",
      );
    } finally {
      setAttendanceLoading(false);
    }
  };

  useEffect(() => {
    if (!selectedWorkerId) return;
    fetchBoard(selectedWorkerId);
    fetchRequests(selectedWorkerId);
  }, [selectedWorkerId]);

  useEffect(() => {
    if (user?.role !== "mitra") return;
    fetchAttendance();
  }, [user?.role, attendanceRange.from, attendanceRange.to]);

  const handleStart = async (itemId: string) => {
    setActionLoading(itemId);
    try {
      await startWorkItem(itemId);
      toast.success("Item dimulai.");
      if (selectedWorkerId) await fetchBoard(selectedWorkerId);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal memulai item.",
      );
    } finally {
      setActionLoading(null);
    }
  };

  const handleReady = async (itemId: string) => {
    setActionLoading(itemId);
    try {
      await markWorkItemReady(itemId);
      toast.success("Item masuk proses pengeringan (maksimal 10 jam).");
      if (selectedWorkerId) await fetchBoard(selectedWorkerId);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal ubah ke siap.",
      );
    } finally {
      setActionLoading(null);
    }
  };

  const formatGrade = (item: WorkOrderBoardItem) => {
    const parts = [
      item.grade?.shape,
      item.grade?.feather,
      item.grade?.color,
    ].filter(Boolean);
    if (parts.length === 0) return "-";
    return parts.join("/");
  };

  const lanes: LaneKey[] = ["NEXT_DAY", "IN_PROGRESS", "READY_TO_SUBMIT"];

  const addOrderLine = () => {
    setOrderLines((prev) => [
      ...prev,
      { id: createLineId(), weightGram: "", lpCount: "" },
    ]);
  };

  const removeOrderLine = (lineId: string) => {
    setOrderLines((prev) =>
      prev.length === 1 ? prev : prev.filter((line) => line.id !== lineId),
    );
  };

  const updateOrderLine = (
    lineId: string,
    field: keyof Pick<OrderLineDraft, "weightGram" | "lpCount">,
    value: string,
  ) => {
    setOrderLines((prev) =>
      prev.map((line) =>
        line.id === lineId
          ? {
              ...line,
              [field]: value,
            }
          : line,
      ),
    );
  };

  const handleCreateOrderRequest = async () => {
    if (!selectedWorkerId) {
      toast.error("Pilih mitra terlebih dahulu.");
      return;
    }

    const trainerLines = orderLinesWithNumber
      .filter((line) => line.valid)
      .map((line) => ({
        weightGram: line.weightGramNumber,
        lpCount: line.lpCountNumber,
      }));

    const requestedGram = Number(requestForm.requestedGram);
    const lpCount = isTrainerOrderMode ? 1 : Number(requestForm.lpCount) || 1;

    if (isTrainerOrderMode) {
      if (trainerLines.length === 0) {
        toast.error("Isi minimal satu baris template (berat x jumlah LP).");
        return;
      }
    } else {
      if (!Number.isFinite(requestedGram) || requestedGram <= 0) {
        toast.error("Masukkan target gram yang valid.");
        return;
      }
      if (lpCount <= 0 || !Number.isInteger(lpCount)) {
        toast.error("Masukkan jumlah LP yang valid (minimal 1).");
        return;
      }
    }

    setOrderSubmitting(true);
    try {
      await createMitraOrderRequest({
        workerId: selectedWorkerId,
        requestedGram: isTrainerOrderMode
          ? undefined
          : Math.round(requestedGram * lpCount),
        lines: isTrainerOrderMode
          ? trainerLines
          : [
              {
                weightGram: Math.round(requestedGram),
                lpCount: lpCount,
              },
            ],
        note: requestForm.note.trim() || undefined,
      });
      toast.success("Order mitra berhasil diajukan.");
      setRequestForm({ requestedGram: "", lpCount: "1", note: "" });
      setOrderLines([{ id: createLineId(), weightGram: "", lpCount: "" }]);
      await fetchRequests(selectedWorkerId);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal membuat order mitra.",
      );
    } finally {
      setOrderSubmitting(false);
    }
  };

  const handleCancelOrder = async (id: string) => {
    const confirm = window.confirm(
      "Apakah Anda yakin ingin membatalkan order ini?",
    );
    if (!confirm) return;

    try {
      await cancelMitraOrderRequest(id);
      toast.success("Order berhasil dibatalkan.");
      if (selectedWorkerId) await fetchRequests(selectedWorkerId);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal membatalkan order.",
      );
    }
  };

  const handleStartEdit = (request: MitraOrderRequest) => {
    setEditingRequest(request);
    const firstLine = request.lines?.[0];
    setEditForm({
      requestedGram: String(firstLine?.weightGram ?? request.requestedGram),
      lpCount: String(firstLine?.lpCount ?? 1),
      note: request.note ?? "",
    });
  };

  const handleSaveEdit = async () => {
    if (!editingRequest) return;
    const requestedGram = Number(editForm.requestedGram);
    const lpCount = Number(editForm.lpCount) || 1;

    if (!Number.isFinite(requestedGram) || requestedGram <= 0) {
      toast.error("Target berat per LP harus lebih besar dari 0.");
      return;
    }
    if (lpCount <= 0 || !Number.isInteger(lpCount)) {
      toast.error("Jumlah LP harus minimal 1.");
      return;
    }

    setEditSubmitting(true);
    try {
      await updateMitraOrderRequest(editingRequest.id, {
        requestedGram,
        lpCount,
        note: editForm.note.trim() || undefined,
      });
      toast.success("Order berhasil diubah.");
      setEditingRequest(null);
      if (selectedWorkerId) await fetchRequests(selectedWorkerId);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal mengubah order.",
      );
    } finally {
      setEditSubmitting(false);
    }
  };

  const refreshActiveTab = async () => {
    if (activeTab === "attendance") {
      await fetchAttendance();
      return;
    }
    if (!selectedWorkerId) return;
    if (activeTab === "board") {
      await fetchBoard(selectedWorkerId);
      return;
    }
    await fetchRequests(selectedWorkerId);
  };

  return (
    <div className="px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">
              Board Mitra
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-gray-700">
              LP yang dikerjakan, order, dan absensi.
            </p>
          </div>
          <Button
            variant="outline"
            onClick={refreshActiveTab}
            disabled={
              loading ||
              orderLoading ||
              attendanceLoading ||
              (activeTab !== "attendance" && !selectedWorkerId)
            }
          >
            <RefreshCw
              className={`h-4 w-4 ${loading || orderLoading || attendanceLoading ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        </div>

        <Segmented
          label="Bagian board"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { value: "board" as const, label: "Pekerjaan" },
            { value: "order" as const, label: "Order" },
            ...(user?.role === "mitra"
              ? [{ value: "attendance" as const, label: "Absensi" }]
              : []),
          ]}
        />

        {!user?.workerId && (
          <div className="rounded-lg border border-gray-300 bg-white p-4">
            <p className="text-sm font-medium text-gray-700">Pilih Mitra</p>
            <div className="mt-3 max-w-md">
              <Select
                value={selectedWorkerId}
                onValueChange={(value) => setSelectedWorkerId(value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih mitra" />
                </SelectTrigger>
                <SelectContent>
                  {workers.map((worker) => (
                    <SelectItem key={worker.id} value={worker.id}>
                      {worker.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}

        {selectedWorkerId && (
          <p className="text-sm text-gray-600">
            <span className="font-semibold text-gray-900">
              {activeWorker?.name ?? user?.name ?? "Mitra"}
            </span>
            {activeWorker?.rackLocation &&
              `, ${activeWorker.rackLocation.name || activeWorker.rackLocation.code}`}
            {board?.activeWorkOrder
              ? `, work order #${board.activeWorkOrder.id.slice(0, 8).toUpperCase()}`
              : ", belum ada work order aktif"}
          </p>
        )}

        {!selectedWorkerId && (
          <div className="rounded-lg border border-dashed border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
            Pilih mitra untuk melihat board.
          </div>
        )}

        {selectedWorkerId && board && activeTab === "board" && (
          <div className="grid gap-4 md:grid-cols-3">
            {lanes.map((lane) => {
              const items = board.lanes[lane];
              return (
                <div
                  key={lane}
                  className="flex h-full flex-col rounded-lg border border-gray-300 bg-white"
                >
                  <div className="rounded-t-lg border-b border-gray-300 bg-band px-4 py-3">
                    <h2 className="flex items-center justify-between text-sm font-semibold text-gray-900">
                      {laneMeta[lane].title}
                      <span className="tabular-nums">{items.length}</span>
                    </h2>
                    <p className="text-xs text-gray-600">
                      {laneMeta[lane].description}
                    </p>
                  </div>
                  <div className="flex-1 divide-y divide-gray-200">
                    {items.length === 0 ? (
                      <div className="px-4 py-6 text-center text-sm text-gray-600">
                        Tidak ada LP.
                      </div>
                    ) : (
                      items.map((item) => {
                        const processLabel = getProcessStateLabel(item, lane);
                        const isInProgressLane = lane === "IN_PROGRESS";
                        const showCabutAction =
                          isInProgressLane && canMarkReady(item);
                        const isDrying = item.processState === "DRYING";
                        const isDryingQc = item.processState === "DRYING_QC";
                        return (
                          <div key={item.id} className="p-4">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-sm font-semibold text-gray-900">
                                  {item.lotNumber}
                                </p>
                                <p className="text-sm text-gray-600">
                                  {formatGrade(item)}
                                </p>
                                <p className="text-sm text-gray-600">
                                  {item.location?.name ||
                                    item.location?.code ||
                                    "Rak belum ada"}
                                </p>
                              </div>
                              <Badge tone={laneMeta[lane].tone}>{processLabel}</Badge>
                            </div>

                            {showCabutAction && (
                              <Button
                                className="mt-3 h-11 w-full"
                                onClick={() => handleReady(item.id)}
                                disabled={actionLoading === item.id}
                              >
                                {actionLoading === item.id
                                  ? "Memproses..."
                                  : "Selesai Cabut"}
                              </Button>
                            )}

                            {isDrying && (
                              <p className="mt-3 text-sm text-gray-700">
                                Pengeringan berjalan
                                {item.dryingReadyAt
                                  ? ` sampai ${new Date(item.dryingReadyAt).toLocaleString("id-ID")}`
                                  : "."}
                              </p>
                            )}

                            {isDryingQc && (
                              <p className="mt-3 text-sm text-gray-700">
                                Menunggu proses koreksi kering.
                              </p>
                            )}

                            {lane === "NEXT_DAY" && (
                              <Button
                                className="mt-3 h-11 w-full"
                                onClick={() => handleStart(item.id)}
                                disabled={actionLoading === item.id}
                              >
                                {actionLoading === item.id
                                  ? "Memproses..."
                                  : "Mulai"}
                              </Button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {selectedWorkerId && activeTab === "order" && (
          <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
            <div className="rounded-lg border border-gray-300 bg-white p-4">
              <h2 className="text-base font-semibold text-gray-900">
                Ajukan Order Baru
              </h2>
              <p className="mt-1 text-xs text-gray-600">
                Masukkan target gram. Grade akan mengikuti lot yang disiapkan
                baku.
              </p>

              <div className="mt-4 space-y-3">
                {isTrainerOrderMode ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-gray-600">
                        Template Order (Berat x Jumlah LP)
                      </label>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={addOrderLine}
                      >
                        <Plus className="h-4 w-4" />
                        Tambah
                      </Button>
                    </div>
                    <div className="space-y-2">
                      {orderLines.map((line, index) => (
                        <div
                          key={line.id}
                          className="grid grid-cols-[1fr_1fr_auto] gap-2"
                        >
                          <input
                            type="number"
                            min={1}
                            value={line.weightGram}
                            onChange={(event) =>
                              updateOrderLine(
                                line.id,
                                "weightGram",
                                event.target.value,
                              )
                            }
                            className={fieldClass}
                            placeholder={`Berat LP #${index + 1}`}
                          />
                          <input
                            type="number"
                            min={1}
                            value={line.lpCount}
                            onChange={(event) =>
                              updateOrderLine(
                                line.id,
                                "lpCount",
                                event.target.value,
                              )
                            }
                            className={fieldClass}
                            placeholder="Jumlah LP"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => removeOrderLine(line.id)}
                            disabled={orderLines.length <= 1}
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                    <div className="text-sm text-gray-700">
                      Total target:{" "}
                      <span className="font-semibold">
                        {trainerRequestedGram}
                      </span>{" "}
                      gram
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-gray-600">
                        Target Berat per LP (gram)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={requestForm.requestedGram}
                        onChange={(event) =>
                          setRequestForm((prev) => ({
                            ...prev,
                            requestedGram: event.target.value,
                          }))
                        }
                        className={fieldClass}
                        placeholder="Contoh: 75"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-gray-600">
                        Jumlah LP
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={requestForm.lpCount}
                        onChange={(event) =>
                          setRequestForm((prev) => ({
                            ...prev,
                            lpCount: event.target.value,
                          }))
                        }
                        className={fieldClass}
                        placeholder="Contoh: 1"
                      />
                    </div>
                  </div>
                )}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-gray-600">
                    Catatan (opsional)
                  </label>
                  <textarea
                    value={requestForm.note}
                    onChange={(event) =>
                      setRequestForm((prev) => ({
                        ...prev,
                        note: event.target.value,
                      }))
                    }
                    className="min-h-[90px] w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand-600"
                    placeholder="Contoh: kebutuhan besok pagi"
                  />
                </div>
                <Button
                  className="w-full"
                  onClick={handleCreateOrderRequest}
                  disabled={orderSubmitting}
                >
                  {orderSubmitting ? "Mengirim..." : "Ajukan Order"}
                </Button>
              </div>
            </div>

            <div className="rounded-lg border border-gray-300 bg-white p-4">
              <h2 className="text-base font-semibold text-gray-900">
                Riwayat Order Mitra
              </h2>
              <p className="mt-1 text-xs text-gray-600">
                Order yang masih menunggu bisa diedit atau dibatalkan.
              </p>

              <div className="mt-4 space-y-2">
                {orderLoading ? (
                  <div className="rounded-lg border border-dashed border-gray-200 p-4 text-center text-xs text-gray-500">
                    Memuat order...
                  </div>
                ) : requests.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-gray-200 p-4 text-center text-xs text-gray-500">
                    Belum ada order mitra.
                  </div>
                ) : (
                  requests.map((request) => (
                    <div
                      key={request.id}
                      className="rounded-lg border border-gray-200 px-3 py-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-gray-900">
                          {request.requestedGram} gram
                        </p>
                        <div className="flex items-center gap-1.5">
                          {request.requestedBy?.role === "TRAINER" && (
                            <Badge>Prioritas trainer</Badge>
                          )}
                          <Badge tone={orderStatus(request.status).tone}>
                            {orderStatus(request.status).label}
                          </Badge>
                        </div>
                      </div>
                      <p className="mt-1 text-xs text-gray-500">
                        {new Date(request.createdAt).toLocaleString("id-ID")}
                      </p>
                      {request.lines && request.lines.length > 0 && (
                        <div className="mt-1 text-sm text-gray-700">
                          {request.lines
                            .map(
                              (line) =>
                                `${line.weightGram} g x ${line.lpCount} LP`,
                            )
                            .join(", ")}
                        </div>
                      )}
                      {request.note && (
                        <p className="mt-2 text-xs text-gray-700">
                          {request.note}
                        </p>
                      )}
                      {request.rejectionReason && (
                        <p className="mt-2 text-xs font-medium text-red-600">
                          Alasan ditolak: {request.rejectionReason}
                        </p>
                      )}
                      {request.status === "REQUESTED" && (
                        <div className="mt-3 flex items-center justify-end gap-2 border-t border-gray-200 pt-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleStartEdit(request)}
                            
                          >
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleCancelOrder(request.id)}
                            className="text-red-700 hover:bg-red-50"
                          >
                            Batal
                          </Button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === "attendance" && user?.role === "mitra" && (
          <div className="space-y-4">
            {user?.role !== "mitra" && (
              <div className="rounded-lg border border-gray-300 bg-white p-4">
                <h2 className="text-base font-semibold text-gray-900">
                  Data Absensi Mitra
                </h2>
                <p className="mt-1 text-xs text-gray-600">
                  Data absensi diambil dari server SPL berdasarkan PIN mitra.
                </p>
                <div className="mt-4 grid gap-3 md:grid-cols-[1fr_1fr_auto]">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-gray-600">
                      Dari Tanggal
                    </label>
                    <input
                      type="date"
                      value={attendanceRange.from}
                      onChange={(event) =>
                        setAttendanceRange((prev) => ({
                          ...prev,
                          from: event.target.value,
                        }))
                      }
                      className={fieldClass}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-gray-600">
                      Sampai Tanggal
                    </label>
                    <input
                      type="date"
                      value={attendanceRange.to}
                      onChange={(event) =>
                        setAttendanceRange((prev) => ({
                          ...prev,
                          to: event.target.value,
                        }))
                      }
                      className={fieldClass}
                    />
                  </div>
                  <div className="flex items-end">
                    <Button
                      onClick={fetchAttendance}
                      disabled={attendanceLoading}
                      className="w-full"
                    >
                      {attendanceLoading ? "Memuat..." : "Ambil Data"}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {user?.role === "mitra" && (
              <div className="flex flex-col gap-2 rounded-lg border border-gray-300 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-base font-semibold text-gray-900">
                    Periode Absensi Aktif
                  </h2>
                  <p className="mt-0.5 text-sm text-gray-600">
                    Siklus mingguan (Kamis s/d Rabu). Data diperbarui otomatis.
                  </p>
                </div>
                <div className="sm:text-right">
                  <p className="text-sm font-semibold text-gray-700 tabular-nums">
                    {attendanceRange.from}{" "}
                    sampai{" "}
                    {attendanceRange.to}
                  </p>
                </div>
              </div>
            )}

            {attendance && (
              <>
                <StatStrip
                  items={[
                    { label: "Hari hadir", value: attendance.summary.presentDays },
                    {
                      label: "Basis premi",
                      value: `${attendance.summary.estimatedPremiumBaseDays} hari`,
                    },
                    { label: "Total catatan", value: attendance.summary.totalRecords },
                  ]}
                />

                <div className="overflow-hidden rounded-lg border border-gray-300 bg-white">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-thead">
                        <tr>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-gray-700">
                            Tanggal
                          </th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-gray-700">
                            Masuk
                          </th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-gray-700">
                            Pulang
                          </th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-gray-700">
                            Status
                          </th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-gray-700">
                            Catatan
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {attendance.items.length === 0 ? (
                          <tr>
                            <td
                              colSpan={5}
                              className="px-3 py-6 text-center text-sm text-gray-500"
                            >
                              Tidak ada data absensi pada periode ini.
                            </td>
                          </tr>
                        ) : (
                          attendance.items.map((item, index) => {
                            const isSunday = item.date
                              ? new Date(item.date).getDay() === 0
                              : false;
                            return (
                              <tr
                                key={`${item.date ?? "no-date"}-${index}`}
                                className={isSunday ? "bg-red-50/50" : ""}
                              >
                                <td className="px-3 py-2 text-gray-700">
                                  {item.date ?? "-"}
                                  {isSunday && (
                                    <span className="ml-2 text-xs font-medium text-red-700">
                                      Libur
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2 text-gray-700">
                                  {item.checkIn ?? "-"}
                                </td>
                                <td className="px-3 py-2 text-gray-700">
                                  {item.checkOut ?? "-"}
                                </td>
                                <td className="px-3 py-2 text-gray-700">
                                  <span
                                    className={
                                      isSunday ? "font-medium text-red-600" : ""
                                    }
                                  >
                                    {item.status ?? "-"}
                                  </span>
                                </td>
                                <td className="px-3 py-2 text-gray-700">
                                  {item.note ?? "-"}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {editingRequest && (
        <Dialog open onOpenChange={(open) => !open && setEditingRequest(null)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Edit order</DialogTitle>
            </DialogHeader>

            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-gray-600">
                    Target Berat per LP (gram)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editForm.requestedGram}
                    onChange={(e) =>
                      setEditForm((prev) => ({
                        ...prev,
                        requestedGram: e.target.value,
                      }))
                    }
                    className={fieldClass}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-gray-600">
                    Jumlah LP
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editForm.lpCount}
                    onChange={(e) =>
                      setEditForm((prev) => ({
                        ...prev,
                        lpCount: e.target.value,
                      }))
                    }
                    className={fieldClass}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-600">
                  Catatan (opsional)
                </label>
                <textarea
                  value={editForm.note}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, note: e.target.value }))
                  }
                  className="min-h-[80px] w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand-600"
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setEditingRequest(null)}>
                Batal
              </Button>
              <Button onClick={handleSaveEdit} disabled={editSubmitting}>
                {editSubmitting ? "Menyimpan..." : "Simpan perubahan"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

export default function MitraBoardPage() {
  return (
    <ProtectedRoute>
      <MitraBoardContent />
    </ProtectedRoute>
  );
}
