'use client';

import { useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { Button } from '@/components/ui/button';
import { Plus, RefreshCw } from 'lucide-react';
import {
  Dialog,
  DialogBody, DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/lib/toast';
import { formatRoleLabel, UI_ACCESS_MODULES } from '@/lib/access-control';
import type { UiAccessModuleKey, UserRole } from '@/lib/types/auth';
import {
  createUser,
  createWorker,
  getProductionRooms,
  getUsers,
  getWorkers,
  updateWorker,
  updateUser,
  type ProductionRoom,
  type User,
  type Worker,
} from '@/lib/api';

type RoleOption = UserRole;

const ROLE_OPTIONS: Array<{ value: RoleOption; label: string }> = [
  { value: 'baku', label: 'Baku' },
  { value: 'mitra', label: 'Mitra' },
  { value: 'koreksi', label: 'Koreksi' },
  { value: 'manager', label: 'Manager' },
  { value: 'trainer', label: 'Trainer' },
  { value: 'supervisor_produksi', label: 'Supervisor Produksi' },
  { value: 'admin', label: 'Admin' },
];
type UiAccessDraft = Partial<Record<UiAccessModuleKey, number>>;

function buildUiAccessDraft(
  uiAccesses: Array<{ moduleKey: string; level: number }> | undefined,
): UiAccessDraft {
  return (uiAccesses ?? []).reduce<UiAccessDraft>((acc, item) => {
    acc[item.moduleKey as UiAccessModuleKey] = item.level;
    return acc;
  }, {});
}

function serializeUiAccessDraft(draft: UiAccessDraft) {
  return Object.entries(draft)
    .filter((entry): entry is [UiAccessModuleKey, number] => typeof entry[1] === 'number' && entry[1] > 0)
    .map(([moduleKey, level]) => ({ moduleKey, level }))
    .sort((left, right) => left.moduleKey.localeCompare(right.moduleKey));
}

function UsersContent() {
  const toast = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [workersLoading, setWorkersLoading] = useState(false);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [productionRooms, setProductionRooms] = useState<ProductionRoom[]>([]);
  const [saving, setSaving] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [userQuery, setUserQuery] = useState('');
  const [userPage, setUserPage] = useState(1);
  const [editSaving, setEditSaving] = useState(false);
  const [editUser, setEditUser] = useState<User | null>(null);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: '' as RoleOption | '',
    workerId: '' as string | '',
    productionRoomId: '' as string | '',
    pin: '',
    useCustomUiAccess: false,
    readOnly: false,
    uiAccessDraft: {} as UiAccessDraft,
  });
  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    password: '',
    role: '' as RoleOption | '',
    workerId: '' as string | '',
    productionRoomId: '' as string | '',
    pin: '',
    useCustomUiAccess: false,
    readOnly: false,
    uiAccessDraft: {} as UiAccessDraft,
  });

  const USERS_PER_PAGE = 10;
  const filteredUsers = useMemo(() => {
    const query = userQuery.trim().toLowerCase();
    if (!query) return users;
    return users.filter((user) =>
      [user.name, user.email, user.role, user.productionRoom?.name]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query)),
    );
  }, [userQuery, users]);
  const totalUserPages = Math.max(1, Math.ceil(filteredUsers.length / USERS_PER_PAGE));
  const visibleUsers = filteredUsers.slice(
    (userPage - 1) * USERS_PER_PAGE,
    userPage * USERS_PER_PAGE,
  );

  useEffect(() => {
    setUserPage(1);
  }, [userQuery]);

  useEffect(() => {
    if (userPage > totalUserPages) setUserPage(totalUserPages);
  }, [totalUserPages, userPage]);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const data = await getUsers();
      setUsers(data);
    } catch (error) {
      toast.error('Gagal memuat daftar akun.');
    } finally {
      setLoading(false);
    }
  };

  const loadWorkers = async () => {
    setWorkersLoading(true);
    try {
      const data = await getWorkers();
      setWorkers(data);
    } catch (error) {
      toast.error('Gagal memuat daftar mitra.');
    } finally {
      setWorkersLoading(false);
    }
  };

  const loadProductionRooms = async () => {
    try {
      const rooms = await getProductionRooms();
      setProductionRooms(rooms);
    } catch (error) {
      console.error('Gagal memuat ruang produksi:', error);
    }
  };

  useEffect(() => {
    loadUsers();
    loadWorkers();
    loadProductionRooms();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async () => {
    if (!form.name.trim() || !form.email.trim() || !form.password || !form.role) {
      toast.error('Lengkapi semua data akun.');
      return;
    }
    setSaving(true);
    try {
      let workerId = form.workerId || undefined;
      const pin = form.pin.replace(/\D/g, '').slice(0, 6);
      if (form.role === 'mitra' && pin && pin.length < 3) {
        toast.error('PIN mitra minimal 3 digit.');
        return;
      }
      if (form.role === 'mitra' && !workerId) {
        const worker = await createWorker({
          name: form.name.trim(),
          pin: pin || undefined,
        });
        workerId = worker.id;
      } else if (form.role === 'mitra' && workerId && pin) {
        await updateWorker(workerId, { pin });
      }
      await createUser({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
        workerId,
        productionRoomId: form.productionRoomId || undefined,
        useCustomUiAccess: form.useCustomUiAccess,
        readOnly: form.readOnly,
        uiAccesses: serializeUiAccessDraft(form.uiAccessDraft),
      });
      toast.success('Akun berhasil dibuat.');
      setForm({
        name: '',
        email: '',
        password: '',
        role: '',
        workerId: '',
        productionRoomId: '',
        pin: '',
        useCustomUiAccess: false,
        readOnly: false,
        uiAccessDraft: {},
      });
      setCreateOpen(false);
      await loadUsers();
      await loadWorkers();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Gagal membuat akun.');
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (user: User) => {
    const worker = workers.find((item) => item.id === user.workerId);
    setEditUser(user);
    setEditForm({
      name: user.name ?? '',
      email: user.email ?? '',
      password: '',
      role: (user.role as RoleOption) ?? '',
      workerId: user.workerId ?? '',
      productionRoomId: user.productionRoomId ?? '',
      pin: worker?.pin ?? '',
      useCustomUiAccess: user.useCustomUiAccess ?? false,
      readOnly: user.readOnly ?? false,
      uiAccessDraft: buildUiAccessDraft(user.uiAccesses),
    });
    setEditOpen(true);
  };

  const handleEditSave = async () => {
    if (!editUser) return;

    if (!editForm.name.trim() || !editForm.email.trim() || !editForm.role) {
      toast.error('Lengkapi nama, email, dan role.');
      return;
    }
    setEditSaving(true);
    try {
      let workerId = editForm.workerId || null;
      const pin = editForm.pin.replace(/\D/g, '').slice(0, 6);
      if (editForm.role === 'mitra' && pin && pin.length < 3) {
        toast.error('PIN mitra minimal 3 digit.');
        return;
      }
      if (editForm.role === 'mitra' && !workerId) {
        const worker = await createWorker({
          name: editForm.name.trim(),
          pin: pin || undefined,
        });
        workerId = worker.id;
      } else if (editForm.role === 'mitra' && workerId) {
        await updateWorker(workerId, { pin: pin || null });
      }
      await updateUser(editUser.id, {
        name: editForm.name.trim(),
        email: editForm.email.trim(),
        role: editForm.role,
        password: editForm.password ? editForm.password : undefined,
        workerId,
        productionRoomId: editForm.productionRoomId || null,
        useCustomUiAccess: editForm.useCustomUiAccess,
        readOnly: editForm.readOnly,
        uiAccesses: serializeUiAccessDraft(editForm.uiAccessDraft),
      });
      toast.success('Akun berhasil diperbarui.');
      setEditOpen(false);
      setEditUser(null);
      await loadUsers();
      await loadWorkers();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Gagal memperbarui akun.');
    } finally {
      setEditSaving(false);
    }
  };

  return (
    <div className="px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-7xl space-y-5">

        {/* Page Header */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Manajemen Akun</h1>
            <p className="mt-1 max-w-2xl text-sm text-gray-700">
              Akun login, role, dan akses menunya.
            </p>
          </div>
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <Button
              onClick={() => setCreateOpen(true)}
              className="shrink-0"
            >
              <Plus className="h-4 w-4" />
              Tambah Akun
            </Button>
            <DialogContent className="max-h-[88dvh] overflow-hidden sm:max-h-[88dvh] sm:max-w-2xl">
              <DialogHeader className="shrink-0">
                <DialogTitle>Register Akun Baru</DialogTitle>
                <DialogDescription>
                  Isi data akun, role, dan relasi mitra bila diperlukan.
                </DialogDescription>
              </DialogHeader>
              <DialogBody className="space-y-4">
              <div className="space-y-2">
                <Label>Nama</Label>
                <Input
                  name="account-name"
                  autoComplete="off"
                  value={form.name}
                  onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input
                  type="email"
                  name="account-email"
                  autoComplete="off"
                  value={form.email}
                  onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Password</Label>
                <Input
                  type="password"
                  name="account-password"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(event) => setForm((prev) => ({ ...prev, password: event.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Role</Label>
                <Select
                  value={form.role}
                  onValueChange={(value) => setForm((prev) => ({ ...prev, role: value as RoleOption }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih role" />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLE_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Ruang Produksi (opsional)</Label>
                <Select
                  value={form.productionRoomId}
                  onValueChange={(value) => setForm((prev) => ({ ...prev, productionRoomId: value }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih Ruang Produksi" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">-- Tanpa Ruang Produksi --</SelectItem>
                    {productionRooms.map((room) => (
                      <SelectItem key={room.id} value={room.id}>
                        {room.name} ({room.code}) - {room.type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {form.role === 'mitra' && (
                <div className="space-y-2">
                  <Label>Pilih Mitra (opsional)</Label>
                  <Select
                    value={form.workerId}
                    onValueChange={(value) => setForm((prev) => ({ ...prev, workerId: value }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Auto-buat mitra dari nama akun" />
                    </SelectTrigger>
                    <SelectContent>
                      {workersLoading ? (
                        <SelectItem value="loading" disabled>
                          Memuat mitra...
                        </SelectItem>
                      ) : workers.length === 0 ? (
                        <SelectItem value="empty" disabled>
                          Belum ada mitra
                        </SelectItem>
                      ) : (
                        workers.map((worker) => (
                          <SelectItem key={worker.id} value={worker.id}>
                            {worker.name}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {form.role === 'mitra' && (
                <div className="space-y-2">
                  <Label>PIN Mitra (opsional)</Label>
                  <Input
                    value={form.pin}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        pin: event.target.value.replace(/\D/g, '').slice(0, 6),
                      }))
                    }
                    inputMode="numeric"
                    maxLength={6}
                  />
                </div>
              )}
              <div className="flex items-start justify-between gap-3 rounded-lg border border-gray-200 p-4">
                <div>
                  <Label className="text-sm font-semibold text-gray-900">Hanya lihat</Label>
                  <p className="mt-1 text-xs text-gray-500">
                    Semua aksi tambah, ubah, hapus, dan upload dikunci di server untuk akun ini.
                  </p>
                </div>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={form.readOnly}
                    onChange={(event) => setForm((prev) => ({ ...prev, readOnly: event.target.checked }))}
                  />
                  Aktif
                </label>
              </div>

              <div className="space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Label className="text-sm font-semibold text-gray-900">Akses UI per User</Label>
                    <p className="mt-1 text-xs text-gray-500">
                      Aktifkan jika menu user ini ingin diatur khusus dan tidak mengikuti default role.
                    </p>
                  </div>
                  <label className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={form.useCustomUiAccess}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          useCustomUiAccess: event.target.checked,
                        }))
                      }
                    />
                    Aktif
                  </label>
                </div>

                {form.useCustomUiAccess ? (
                  <div className="space-y-3">
                    {UI_ACCESS_MODULES.map((module) => (
                      <div
                        key={module.key}
                        className="rounded-lg border border-gray-300 bg-white p-3"
                      >
                        <div className="mb-2">
                          <p className="text-sm font-medium text-gray-900">{module.label}</p>
                          <p className="text-xs text-gray-500">{module.description}</p>
                        </div>
                        <select
                          className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-600"
                          value={String(form.uiAccessDraft[module.key] ?? 0)}
                          onChange={(event) =>
                            setForm((prev) => ({
                              ...prev,
                              uiAccessDraft: {
                                ...prev.uiAccessDraft,
                                [module.key]: Number(event.target.value),
                              },
                            }))
                          }
                        >
                          <option value="0">Tidak ditampilkan</option>
                          {module.levels.map((level) => (
                            <option key={level.level} value={String(level.level)}>
                              Level {level.level} - {level.label}
                            </option>
                          ))}
                        </select>
                        <p className="mt-2 text-xs text-gray-500">
                          {module.levels.find((level) => level.level === (form.uiAccessDraft[module.key] ?? 0))
                            ?.description ?? 'Menu ini disembunyikan.'}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
              </DialogBody>
              <DialogFooter>
                <Button variant="outline" onClick={() => setCreateOpen(false)}>
                  Batal
                </Button>
                <Button onClick={handleCreate} disabled={saving}>
                  {saving ? 'Menyimpan...' : 'Simpan Akun'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {/* Full-width Table Card */}
        <div className="rounded-lg border border-gray-300 bg-white overflow-hidden">
          {/* Table Header bar */}
          <div className="flex flex-col gap-3 rounded-t-lg border-b border-gray-300 bg-band px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-sm font-semibold text-gray-900">
              {filteredUsers.length} akun
            </h2>
            <div className="flex items-center gap-2">
              <Input
                type="search"
                aria-label="Cari akun"
                className="h-9 sm:w-64"
                placeholder="Cari nama, email, atau role"
                value={userQuery}
                onChange={(event) => setUserQuery(event.target.value)}
              />
              <Button variant="outline" size="sm" onClick={loadUsers} disabled={loading} aria-label="Muat ulang akun">
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-thead border-b border-gray-200">
                <tr className="text-left text-xs text-gray-700">
                  <th className="px-4 py-2.5 font-medium">Nama</th>
                  <th className="hidden px-4 py-2.5 font-medium md:table-cell">Email</th>
                  <th className="px-4 py-2.5 font-medium">Role</th>
                  <th className="hidden px-4 py-2.5 font-medium sm:table-cell">Ruang Produksi</th>
                  <th className="px-4 py-2.5 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-12 text-center">
                        <span className="text-sm text-gray-600">Memuat data...</span>
                      </td>
                    </tr>
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-12 text-center">
                        <span className="text-sm text-gray-600">{userQuery ? 'Tidak ada akun yang cocok.' : 'Belum ada akun.'}</span>
                      </td>
                    </tr>
                  ) : (
                    visibleUsers.map((user) => {
                      return (
                        <tr key={user.id} className="hover:bg-brand-50">
                          <td className="px-4 py-3 font-medium text-gray-900">
                            {user.name}
                            <span className="block break-all text-xs font-normal text-gray-600 md:hidden">{user.email}</span>
                          </td>
                          <td className="hidden px-4 py-3 text-gray-600 md:table-cell">{user.email}</td>
                          <td className="px-4 py-3">
                            <div className="flex flex-col gap-1">
                              <span className="text-gray-900">{formatRoleLabel(user.role)}</span>
                              {user.useCustomUiAccess ? (
                                <span className="text-xs text-gray-600">Akses menu khusus</span>
                              ) : null}
                              {user.readOnly ? (
                                <span className="text-xs text-gray-600">Hanya lihat</span>
                              ) : null}
                            </div>
                          </td>
                          <td className="hidden px-4 py-3 sm:table-cell">
                            {user.productionRoom ? (
                              <span className="text-gray-700">{user.productionRoom.name}</span>
                            ) : (
                              <span className="text-gray-500">-</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button variant="outline" size="sm" onClick={() => openEdit(user)} className="text-xs">
                              Edit
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 px-4 py-3">
            <span className="text-xs text-gray-500">
              Menampilkan {filteredUsers.length === 0 ? 0 : (userPage - 1) * USERS_PER_PAGE + 1}–{Math.min(userPage * USERS_PER_PAGE, filteredUsers.length)} dari {filteredUsers.length} akun
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setUserPage((page) => Math.max(1, page - 1))}
                disabled={userPage <= 1}
              >
                Sebelumnya
              </Button>
              <span className="text-xs text-gray-500 px-1">Hal {userPage} / {totalUserPages}</span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setUserPage((page) => Math.min(totalUserPages, page + 1))}
                disabled={userPage >= totalUserPages}
              >
                Berikutnya
              </Button>
            </div>
          </div>
        </div>
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-h-[88dvh] overflow-hidden sm:max-h-[88dvh] sm:max-w-2xl">
          <DialogHeader className="shrink-0">
            <DialogTitle>Edit Akun</DialogTitle>
            <DialogDescription>Perbarui data akun dan role pengguna.</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <div className="space-y-2">
              <Label>Nama</Label>
              <Input
                name="account-name"
                autoComplete="off"
                value={editForm.name}
                onChange={(event) => setEditForm((prev) => ({ ...prev, name: event.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <Input
                type="email"
                name="account-email"
                autoComplete="off"
                value={editForm.email}
                onChange={(event) => setEditForm((prev) => ({ ...prev, email: event.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Password (opsional)</Label>
              <Input
                type="password"
                name="account-password"
                autoComplete="new-password"
                value={editForm.password}
                onChange={(event) => setEditForm((prev) => ({ ...prev, password: event.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Role</Label>
              <Select
                value={editForm.role}
                onValueChange={(value) => setEditForm((prev) => ({ ...prev, role: value as RoleOption }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih role" />
                </SelectTrigger>
                <SelectContent>
                  {ROLE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Ruang Produksi (opsional)</Label>
              <Select
                value={editForm.productionRoomId}
                onValueChange={(value) => setEditForm((prev) => ({ ...prev, productionRoomId: value }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih Ruang Produksi" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">-- Tanpa Ruang Produksi --</SelectItem>
                  {productionRooms.map((room) => (
                    <SelectItem key={room.id} value={room.id}>
                      {room.name} ({room.code}) - {room.type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {editForm.role === 'mitra' && (
              <div className="space-y-2">
                <Label>Pilih Mitra (opsional)</Label>
                <Select
                  value={editForm.workerId}
                  onValueChange={(value) => setEditForm((prev) => ({ ...prev, workerId: value }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Auto-buat mitra dari nama akun" />
                  </SelectTrigger>
                  <SelectContent>
                    {workersLoading ? (
                      <SelectItem value="loading" disabled>
                        Memuat mitra...
                      </SelectItem>
                    ) : workers.length === 0 ? (
                      <SelectItem value="empty" disabled>
                        Belum ada mitra
                      </SelectItem>
                    ) : (
                      workers.map((worker) => (
                        <SelectItem key={worker.id} value={worker.id}>
                          {worker.name}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>
            )}
            {editForm.role === 'mitra' && (
              <div className="space-y-2">
                <Label>PIN Mitra</Label>
                <Input
                  value={editForm.pin}
                  onChange={(event) =>
                    setEditForm((prev) => ({
                      ...prev,
                      pin: event.target.value.replace(/\D/g, '').slice(0, 6),
                    }))
                  }
                  inputMode="numeric"
                  maxLength={6}
                />
              </div>
            )}
            <div className="flex items-start justify-between gap-3 rounded-lg border border-gray-200 p-4">
              <div>
                <Label className="text-sm font-semibold text-gray-900">Hanya lihat</Label>
                <p className="mt-1 text-xs text-gray-500">
                  Semua aksi tambah, ubah, hapus, dan upload dikunci di server untuk akun ini.
                </p>
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={editForm.readOnly}
                  onChange={(event) => setEditForm((prev) => ({ ...prev, readOnly: event.target.checked }))}
                />
                Aktif
              </label>
            </div>
            <div className="space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Label className="text-sm font-semibold text-gray-900">Akses UI per User</Label>
                  <p className="mt-1 text-xs text-gray-500">
                    Jika aktif, menu dan halaman user ini memakai akses khusus dan tidak lagi mengikuti default role.
                  </p>
                </div>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={editForm.useCustomUiAccess}
                    onChange={(event) =>
                      setEditForm((prev) => ({
                        ...prev,
                        useCustomUiAccess: event.target.checked,
                      }))
                    }
                  />
                  Aktif
                </label>
              </div>

              {editForm.useCustomUiAccess ? (
                <div className="space-y-3">
                  {UI_ACCESS_MODULES.map((module) => (
                    <div
                      key={module.key}
                      className="rounded-lg border border-gray-300 bg-white p-3"
                    >
                      <div className="mb-2">
                        <p className="text-sm font-medium text-gray-900">{module.label}</p>
                        <p className="text-xs text-gray-500">{module.description}</p>
                      </div>
                      <select
                        className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-600"
                        value={String(editForm.uiAccessDraft[module.key] ?? 0)}
                        onChange={(event) =>
                          setEditForm((prev) => ({
                            ...prev,
                            uiAccessDraft: {
                              ...prev.uiAccessDraft,
                              [module.key]: Number(event.target.value),
                            },
                          }))
                        }
                      >
                        <option value="0">Tidak ditampilkan</option>
                        {module.levels.map((level) => (
                          <option key={level.level} value={String(level.level)}>
                            Level {level.level} - {level.label}
                          </option>
                        ))}
                      </select>
                      <p className="mt-2 text-xs text-gray-500">
                        {module.levels.find((level) => level.level === (editForm.uiAccessDraft[module.key] ?? 0))
                          ?.description ?? 'Menu ini disembunyikan.'}
                      </p>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              Batal
            </Button>
            <Button onClick={handleEditSave} disabled={editSaving}>
              {editSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function UsersPage() {
  return (
    <ProtectedRoute>
      <UsersContent />
    </ProtectedRoute>
  );
}

