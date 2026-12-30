'use client';

import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatStrip } from '@/components/ui/stat-strip';
import { getTrainerSummary, type TrainerSummaryResponse } from '@/lib/api';
import { useAuth } from '@/lib/auth/AuthContext';
import { useToast } from '@/lib/toast';
import { Panel } from './parts';
import { perHundred } from './weeks';

export default function TrainerAnalytics() {
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<TrainerSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const result = await getTrainerSummary(user?.id);
      setData(result);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Gagal memuat statistik trainer.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.id) {
      loadData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const formatNumber = (num: number) =>
    new Intl.NumberFormat('id-ID').format(Math.round(num));

  if (loading) {
    return (
      <p role="status" className="py-16 text-center text-sm text-gray-600">Memuat data mitra binaan...</p>
    );
  }

  if (!data) return null;

  const { totals, workerStats, totalAssignedWorkers } = data;
  const yieldPct = totals.orderGram > 0 ? (totals.setoranGram / totals.orderGram) * 100 : 0;

  // API mengurutkan dari minggu terlama; di sini terbaru di atas.
  const weeks = [...(data.weeklyTrends ?? [])].reverse();
  const gram = (value: number) => `${formatNumber(value)} gr`;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-gray-900">Mitra binaan</h2>
        <Button variant="outline" size="sm" onClick={loadData}>
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      <StatStrip
        items={[
          { label: 'Order bon', value: `${formatNumber(totals.orderGram)} gr`, hint: `${totals.orderCount} LP` },
          { label: 'Hasil setoran', value: `${formatNumber(totals.setoranGram)} gr`, hint: `${totals.setoranCount} setoran` },
          { label: 'Setoran dibanding order', value: `${yieldPct.toFixed(1).replace('.', ',')}%` },
          { label: 'Mitra binaan', value: totalAssignedWorkers },
        ]}
      />

      {weeks.length > 0 && (
        <Panel title="Order dan setoran per minggu" description="Terbaru di atas. Satu minggu dihitung Kamis sampai Rabu.">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-gray-700">
              <tr>
                <th className="px-4 py-2.5 text-left font-medium">Mulai</th>
                <th className="px-4 py-2.5 text-right font-medium">Order</th>
                <th className="px-4 py-2.5 text-right font-medium">Setoran</th>
                <th className="hidden px-4 py-2.5 text-right font-medium sm:table-cell">100 gr baku jadi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {weeks.map((week) => (
                <tr key={week.weekStart} className="text-gray-900">
                  <th scope="row" className="px-4 py-3 text-left font-medium">{week.periodLabel}</th>
                  <td className="px-4 py-3 text-right">{gram(week.orderGram)}</td>
                  <td className="px-4 py-3 text-right text-base font-semibold">{gram(week.setoranGram)}</td>
                  <td className="hidden px-4 py-3 text-right sm:table-cell">
                    {week.rendemenPctBps ? perHundred(week.rendemenPctBps) : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      <Panel title="Capaian tiap mitra" description="Barang jadi, by product, dan hilang dihitung dari setiap 100 gr baku kering.">
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-left text-sm tabular-nums">
            <thead className="text-gray-700">
              <tr>
                <th className="px-4 py-2.5 font-medium">Mitra</th>
                <th className="hidden px-4 py-2.5 text-right font-medium sm:table-cell">Order</th>
                <th className="px-4 py-2.5 text-right font-medium">Setoran</th>
                <th className="px-4 py-2.5 text-right font-medium">Barang jadi</th>
                <th className="hidden px-4 py-2.5 text-right font-medium sm:table-cell">By product</th>
                <th className="hidden px-4 py-2.5 text-right font-medium sm:table-cell">Hilang (susut)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {workerStats.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-gray-700">
                    Belum ada mitra binaan.
                  </td>
                </tr>
              ) : (
                workerStats.map((w) => (
                  <tr key={w.workerId} className="text-gray-900 hover:bg-brand-50">
                    <th scope="row" className="whitespace-normal px-4 py-3 text-left font-medium">
                      {w.workerName}
                      <span className="block text-xs font-normal text-gray-700 sm:hidden">
                        Order {gram(w.orderGram)}, {w.orderCount} LP
                      </span>
                    </th>
                    <td className="hidden px-4 py-3 text-right sm:table-cell">
                      {gram(w.orderGram)}
                      <span className="block text-xs text-gray-700">{w.orderCount} LP</span>
                    </td>
                    <td className="px-4 py-3 text-right font-medium">
                      {gram(w.setoranGram)}
                      <span className="block text-xs font-normal text-gray-700">{w.setoranCount} setoran</span>
                    </td>
                    <td className="px-4 py-3 text-right font-medium">{perHundred(w.rendemenPctBps)}</td>
                    <td className="hidden px-4 py-3 text-right sm:table-cell">{perHundred(w.susutProsesPctBps)}</td>
                    <td className="hidden px-4 py-3 text-right sm:table-cell">{perHundred(w.susutHilangPctBps)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
