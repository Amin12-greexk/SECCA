/**
 * Cache kecil di memori untuk hasil baca dashboard yang mahal dihitung.
 *
 * Data dashboard hanya berubah lewat upload, reset, atau ganti warna mitra, jadi
 * di antara itu setiap pengunjung menghitung ulang angka yang sama persis. Semua
 * jalur tulis memanggil `clear()`; TTL hanya pengaman kalau database diubah
 * langsung (skrip perawatan) tanpa lewat aplikasi.
 *
 * Yang disimpan promise-nya, supaya permintaan bersamaan berbagi satu query.
 */
export class ResponseCache {
  private readonly entries = new Map<
    string,
    { at: number; value: Promise<unknown> }
  >();

  constructor(private readonly ttlMs = 5 * 60_000) {}

  get<T>(key: string, compute: () => Promise<T>): Promise<T> {
    const hit = this.entries.get(key);
    if (hit && Date.now() - hit.at < this.ttlMs) {
      return hit.value as Promise<T>;
    }

    const value = compute();
    const entry = { at: Date.now(), value };
    this.entries.set(key, entry);
    // Kegagalan (mis. periode tidak ditemukan) tidak boleh ikut tersimpan.
    value.catch(() => {
      if (this.entries.get(key) === entry) this.entries.delete(key);
    });
    return value;
  }

  clear() {
    this.entries.clear();
  }
}
