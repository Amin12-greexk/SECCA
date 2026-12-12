import { UnauthorizedException } from '@nestjs/common';
import { MitraPortalService } from './mitra-portal.service';
import { pinKey } from './mitra-portal.pins';

/**
 * Login PIN untuk karyawan/mitra baru yang belum ada di file PIN tapi sudah
 * ada di Excel pembayaran terbaru: didaftarkan otomatis.
 */
describe('MitraPortalService.login - daftar otomatis dari data pembayaran', () => {
  const secret = `${process.env.APP_JWT_SECRET ?? 'CHANGE_ME'}::mitra-pin`;

  type Pin = {
    id: string;
    name: string;
    normalizedName: string;
    aliases: string[];
    pinKey: string | null;
    passwordHash: string | null;
    passwordSetAt: Date | null;
  };

  function build(opts: {
    registry?: Pin[];
    harian?: Array<{ pin: string; name: string; normalizedName: string }>;
    mitra?: Array<{ pin: string; name: string; normalizedName: string }>;
    periods?: number;
  }) {
    const registry: Pin[] = [...(opts.registry ?? [])];
    const prisma = {
      mitraPortalPin: {
        findFirst: jest.fn(({ where }: any) => {
          if (where.pinKey) {
            return (
              registry.find((r) => where.pinKey.in.includes(r.pinKey)) ?? null
            );
          }
          const n = where.OR[0].normalizedName;
          return (
            registry.find(
              (r) => r.normalizedName === n || r.aliases.includes(n),
            ) ?? null
          );
        }),
        findUnique: jest.fn(
          ({ where }: any) =>
            registry.find((r) => r.normalizedName === where.normalizedName) ??
            null,
        ),
        create: jest.fn(({ data }: any) => {
          const rec: Pin = {
            id: `id-${registry.length}`,
            aliases: [],
            passwordHash: null,
            passwordSetAt: null,
            ...data,
          };
          registry.push(rec);
          return rec;
        }),
      },
      auditDashboardPeriod: {
        findMany: jest.fn(() =>
          Array.from({ length: opts.periods ?? 2 }, (_, i) => ({
            id: `p${i}`,
          })),
        ),
      },
      auditDashboardHarianRow: {
        findMany: jest.fn(({ where }: any) =>
          (opts.harian ?? [])
            .filter((h) => where.pin.in.includes(h.pin))
            .map((h) => ({
              pin: h.pin,
              person: { name: h.name, normalizedName: h.normalizedName },
            })),
        ),
      },
      $queryRaw: jest.fn(
        (_strings: TemplateStringsArray, _ids: string[], pins: string[]) =>
          (opts.mitra ?? []).filter((m) => pins.includes(m.pin)),
      ),
    };
    const jwt = { signAsync: jest.fn(async () => 'token') };
    const service = new MitraPortalService(
      prisma as any,
      jwt as any,
      {} as any,
    );
    return { service, registry, prisma };
  }

  it('anak harian baru (tidak ada di file PIN) bisa masuk dan didaftarkan', async () => {
    const { service, registry } = build({
      harian: [
        { pin: '900001', name: 'ANAK BARU', normalizedName: 'ANAK BARU' },
      ],
    });
    const result = await service.login('900001', '1.1.1.1');
    expect(result.name).toBe('ANAK BARU');
    expect(registry).toHaveLength(1);
    expect(registry[0].pinKey).toBe(pinKey('900001', secret));
    // PIN tidak pernah disimpan polos.
    expect(JSON.stringify(registry)).not.toContain('900001');
  });

  it('mitra borong baru juga bisa (PIN dari kolom PIN DATA PERIODE)', async () => {
    const { service } = build({
      mitra: [
        { pin: '900002', name: 'MITRA BARU', normalizedName: 'MITRA BARU' },
      ],
    });
    await expect(service.login('900002', '1.1.1.1')).resolves.toMatchObject({
      name: 'MITRA BARU',
    });
  });

  it('PIN sama di anak harian & mitra untuk orang berbeda: ditolak', async () => {
    const { service } = build({
      harian: [{ pin: '900003', name: 'A', normalizedName: 'A' }],
      mitra: [{ pin: '900003', name: 'B', normalizedName: 'B' }],
    });
    await expect(service.login('900003', '1.1.1.1')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('PIN dengan nol di depan tetap cocok', async () => {
    const { service } = build({
      harian: [{ pin: '12345', name: 'NOL', normalizedName: 'NOL' }],
    });
    await expect(service.login('012345', '1.1.1.1')).resolves.toMatchObject({
      name: 'NOL',
    });
  });

  it('PIN tidak ada di mana pun tetap ditolak', async () => {
    const { service, registry } = build({
      harian: [
        { pin: '900001', name: 'ANAK BARU', normalizedName: 'ANAK BARU' },
      ],
    });
    await expect(service.login('111111', '1.1.1.1')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(registry).toHaveLength(0);
  });

  it('nama sudah terdaftar dengan PIN lain: file PIN yang berlaku', async () => {
    const { service } = build({
      registry: [
        {
          id: 'x',
          name: 'ANAK BARU',
          normalizedName: 'ANAK BARU',
          aliases: [],
          pinKey: pinKey('555555', secret),
          passwordHash: null,
          passwordSetAt: null,
        },
      ],
      harian: [
        { pin: '900001', name: 'ANAK BARU', normalizedName: 'ANAK BARU' },
      ],
    });
    await expect(service.login('900001', '1.1.1.1')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('PIN dipakai dua orang berbeda di Excel: ditolak', async () => {
    const { service } = build({
      harian: [
        { pin: '900001', name: 'A', normalizedName: 'A' },
        { pin: '900001', name: 'B', normalizedName: 'B' },
      ],
    });
    await expect(service.login('900001', '1.1.1.1')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('belum ada data pembayaran: ditolak', async () => {
    const { service } = build({
      periods: 0,
      harian: [{ pin: '900001', name: 'A', normalizedName: 'A' }],
    });
    await expect(service.login('900001', '1.1.1.1')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
  it('baris rusak "#N/A" dengan PIN sama diabaikan: pemilik asli tetap bisa masuk', async () => {
    const { service } = build({
      mitra: [
        { pin: '900004', name: 'WAHYU', normalizedName: 'WAHYU' },
        { pin: '900004', name: '#N/A', normalizedName: '#N/A' },
      ],
    });
    await expect(service.login('900004', '1.1.1.1')).resolves.toMatchObject({
      name: 'WAHYU',
    });
  });

  it('hanya baris "#N/A" yang cocok: ditolak', async () => {
    const { service } = build({
      mitra: [{ pin: '900005', name: '#N/A', normalizedName: '#N/A' }],
    });
    await expect(service.login('900005', '1.1.1.1')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
