import { AuditDashboardService } from './audit-dashboard.service';

const P1 = '11111111-1111-4111-8111-111111111111';
const P2 = '22222222-2222-4222-8222-222222222222';

function setup() {
  const metric = (periodId: string) => ({
    periodId,
    personId: 'a',
    rawUserLevel: 'Mitra Perintis 3',
    normalizedLevel: null,
    levelNumber: 3,
    hk: 5,
    totalBakuBasah: 500,
    totalBjd: 150,
    rendemenPctBps: 3000,
    susutProsesPctBps: 6000,
    susutHilangPctBps: null,
  });
  const prisma = {
    auditDashboardMetric: {
      findMany: jest.fn().mockResolvedValue([metric(P1), metric(P2)]),
    },
    auditDashboardPerson: {
      findMany: jest
        .fn()
        .mockResolvedValue([{ id: 'a', name: 'ANAK', colorHex: '#123456' }]),
      findUnique: jest.fn().mockResolvedValue({ id: 'a' }),
      update: jest
        .fn()
        .mockResolvedValue({ id: 'a', name: 'ANAK', colorHex: '#000000' }),
    },
  };
  const service = new AuditDashboardService(prisma as never);
  return { prisma, service };
}

describe('riwayat ringkas dashboard', () => {
  it('mengelompokkan per periode dan hanya mengirim periode yang diminta', async () => {
    const { service } = setup();
    const result = await service.getHistory([P2]);

    expect(Object.keys(result.periods)).toEqual([P2]);
    expect(result.periods[P2][0]).not.toHaveProperty('periodId');
    // SH diturunkan dari rendemen & SP, sama seperti di summary.
    expect(result.periods[P2][0].susutHilangPctBps).toBe(1000);
    expect(result.persons.a).toEqual({ name: 'ANAK', colorHex: '#123456' });
  });

  it('memakai cache sampai ada data yang ditulis', async () => {
    const { prisma, service } = setup();
    await service.getHistory();
    await service.getHistory([P1]);
    expect(prisma.auditDashboardMetric.findMany).toHaveBeenCalledTimes(1);

    await service.updatePersonColor('a', '#000000');
    await service.getHistory();
    expect(prisma.auditDashboardMetric.findMany).toHaveBeenCalledTimes(2);
  });

  it('tidak menyimpan hasil yang gagal', async () => {
    const { prisma, service } = setup();
    prisma.auditDashboardMetric.findMany.mockRejectedValueOnce(new Error('db'));
    await expect(service.getHistory()).rejects.toThrow('db');
    await expect(service.getHistory()).resolves.toHaveProperty('periods');
  });
});
