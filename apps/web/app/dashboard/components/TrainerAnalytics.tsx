'use client';

import { useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import LazyEChart from '@/components/charts/LazyEChart';
import { Button } from '@/components/ui/button';
import { StatStrip } from '@/components/ui/stat-strip';
import type { EChartsOption } from 'echarts';
import { getTrainerSummary, type TrainerSummaryResponse } from '@/lib/api';
import { useAuth } from '@/lib/auth/AuthContext';
import { useToast } from '@/lib/toast';

interface TooltipParam {
  name: string;
  color: string;
  seriesName: string;
  value: number;
}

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

  // ECharts Trend Line Chart Option (Naik-Turun Tren Mingguan)
  const lineChartOption = useMemo<EChartsOption>(() => {
    if (!data?.weeklyTrends) return {};

    const categories = data.weeklyTrends.map((t) => t.periodLabel);
    const orderData = data.weeklyTrends.map((t) => t.orderGram);
    const setoranData = data.weeklyTrends.map((t) => t.setoranGram);

    return {
      tooltip: {
        trigger: 'axis',
        formatter: (params: unknown) => {
          const list = params as TooltipParam[];
          if (!Array.isArray(list) || list.length === 0) return '';
          let res = `<div style="font-weight:700; border-bottom:1px solid #e2e8f0; padding-bottom:4px; margin-bottom:4px;">${list[0].name}</div>`;
          list.forEach((item) => {
            res += `<div style="display:flex; justify-content:space-between; gap:16px; font-size:12px; margin-top:2px;">
              <span style="color:${item.color}; font-weight:600;">${item.seriesName}:</span>
              <span style="font-weight:700;">${new Intl.NumberFormat('id-ID').format(item.value)} gr</span>
            </div>`;
          });
          return res;
        },
      },
      legend: {
        data: ['Order Bon (Gram)', 'Hasil Setoran (Gram)'],
        type: 'scroll',
        top: 0,
        textStyle: { color: '#475569', fontSize: 12, fontWeight: 500 },
      },
      grid: {
        left: '2%',
        right: '3%',
        bottom: '3%',
        top: 44,
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: categories,
        axisLine: { lineStyle: { color: '#cbd5e1' } },
        axisLabel: { color: '#4b5563', fontSize: 12 },
      },
      yAxis: {
        type: 'value',
        axisLine: { show: false },
        splitLine: { lineStyle: { color: '#f1f5f9' } },
        axisLabel: {
          color: '#4b5563',
          fontSize: 12,
          formatter: (v: number) => new Intl.NumberFormat('id-ID').format(v),
        },
      },
      series: [
        {
          name: 'Order Bon (Gram)',
          type: 'line',
          smooth: true,
          symbol: 'circle',
          symbolSize: 6,
          lineStyle: { width: 2, color: '#2563eb' },
          itemStyle: { color: '#2563eb' },
          data: orderData,
        },
        {
          name: 'Hasil Setoran (Gram)',
          type: 'line',
          smooth: true,
          symbol: 'circle',
          symbolSize: 6,
          lineStyle: { width: 2, color: '#059833' },
          itemStyle: { color: '#059833' },
          data: setoranData,
        },
      ],
    };
  }, [data?.weeklyTrends]);

  // ECharts Rendemen & Susut Chart Option
  const efficiencyChartOption = useMemo<EChartsOption>(() => {
    if (!data?.weeklyTrends) return {};

    const categories = data.weeklyTrends.map((t) => t.periodLabel);
    const rendemenUtama = data.weeklyTrends.map((t) => (t.rendemenPctBps ?? 0));
    const rendemenNet = data.weeklyTrends.map((t) => (t.rendemenNetPctBps ?? 0));
    const susutProses = data.weeklyTrends.map((t) => (t.susutProsesPctBps ?? 0));
    const susutHilang = data.weeklyTrends.map((t) => (t.susutHilangPctBps ?? 0));

    return {
      tooltip: {
        trigger: 'axis',
        valueFormatter: (v) => `${(Number(v) / 100).toFixed(1)}%`,
      },
      legend: {
        data: ['Rendemen Utama %', 'Rendemen Net %', 'Susut Proses %', 'Susut Hilang %'],
        type: 'scroll',
        top: 0,
        textStyle: { color: '#475569', fontSize: 12, fontWeight: 500 },
      },
      grid: {
        left: '2%',
        right: '3%',
        bottom: '3%',
        top: 44,
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: categories,
        axisLine: { lineStyle: { color: '#cbd5e1' } },
        axisLabel: { color: '#4b5563', fontSize: 12 },
      },
      yAxis: {
        type: 'value',
        axisLine: { show: false },
        splitLine: { lineStyle: { color: '#f1f5f9' } },
        axisLabel: {
          color: '#4b5563',
          fontSize: 12,
          formatter: (v: number) => `${(v / 100).toFixed(0)}%`,
        },
      },
      series: [
        {
          name: 'Rendemen Utama %',
          type: 'line',
          smooth: true,
          symbol: 'circle',
          symbolSize: 6,
          lineStyle: { width: 2, color: '#059833' },
          itemStyle: { color: '#059833' },
          data: rendemenUtama,
        },
        {
          name: 'Rendemen Net %',
          type: 'line',
          smooth: true,
          symbol: 'circle',
          symbolSize: 6,
          lineStyle: { width: 2, color: '#0d9488' },
          itemStyle: { color: '#0d9488' },
          data: rendemenNet,
        },
        {
          name: 'Susut Proses %',
          type: 'line',
          smooth: true,
          symbol: 'circle',
          symbolSize: 6,
          lineStyle: { width: 2, color: '#d97706' },
          itemStyle: { color: '#d97706' },
          data: susutProses,
        },
        {
          name: 'Susut Hilang %',
          type: 'line',
          smooth: true,
          symbol: 'circle',
          symbolSize: 6,
          lineStyle: { width: 2, color: '#e11d48' },
          itemStyle: { color: '#e11d48' },
          data: susutHilang,
        },
      ],
    };
  }, [data?.weeklyTrends]);

  if (loading) {
    return (
      <p role="status" className="py-16 text-center text-sm text-gray-600">Memuat data mitra binaan...</p>
    );
  }

  if (!data) return null;

  const { totals, workerStats, totalAssignedWorkers } = data;
  const yieldPct = totals.orderGram > 0 ? (totals.setoranGram / totals.orderGram) * 100 : 0;

  const pct = (bps: number | null | undefined) => `${((bps ?? 0) / 100).toFixed(1).replace('.', ',')}%`;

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
          { label: 'Setoran / order', value: `${yieldPct.toFixed(1).replace('.', ',')}%` },
          { label: 'Mitra binaan', value: totalAssignedWorkers },
        ]}
      />

      <div className="grid grid-cols-1 divide-y divide-gray-200 rounded-lg border border-gray-300 bg-white lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <div className="min-w-0 p-4">
          <h3 className="mb-3 text-sm font-semibold text-gray-900">Order bon dan hasil setoran per minggu (gr)</h3>
          <LazyEChart option={lineChartOption} height={300} />
        </div>
        <div className="min-w-0 p-4">
          <h3 className="mb-3 text-sm font-semibold text-gray-900">Rendemen dan susut per minggu (%)</h3>
          <LazyEChart option={efficiencyChartOption} height={300} />
        </div>
      </div>

      <div className="rounded-lg border border-gray-300 bg-white">
        <h3 className="rounded-t-lg border-b border-gray-300 bg-band px-4 py-3 text-sm font-semibold text-gray-900">Capaian per mitra</h3>
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-left text-sm tabular-nums">
            <thead className="bg-thead text-xs text-gray-700">
              <tr className="border-b border-gray-200">
                <th className="px-4 py-2.5 font-medium">Mitra</th>
                <th className="px-3 py-2.5 text-right font-medium">Order bon</th>
                <th className="px-3 py-2.5 text-right font-medium">LP</th>
                <th className="px-3 py-2.5 text-right font-medium">Hasil setoran</th>
                <th className="px-3 py-2.5 text-right font-medium">Setoran</th>
                <th className="px-3 py-2.5 text-right font-medium">Susut</th>
                <th className="px-3 py-2.5 text-right font-medium">Rendemen utama</th>
                <th className="px-3 py-2.5 text-right font-medium">Rendemen net</th>
                <th className="px-3 py-2.5 text-right font-medium">Susut proses</th>
                <th className="px-4 py-2.5 text-right font-medium">Susut hilang</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {workerStats.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-gray-600">
                    Belum ada mitra binaan.
                  </td>
                </tr>
              ) : (
                workerStats.map((w) => (
                  <tr key={w.workerId} className="text-gray-700 hover:bg-brand-50">
                    <td className="px-4 py-2.5 font-medium text-gray-900">{w.workerName}</td>
                    <td className="px-3 py-2.5 text-right">{formatNumber(w.orderGram)} gr</td>
                    <td className="px-3 py-2.5 text-right">{w.orderCount}</td>
                    <td className="px-3 py-2.5 text-right font-medium text-gray-900">{formatNumber(w.setoranGram)} gr</td>
                    <td className="px-3 py-2.5 text-right">{w.setoranCount}</td>
                    <td className="px-3 py-2.5 text-right">{formatNumber(w.susutGram)} gr</td>
                    <td className="px-3 py-2.5 text-right font-medium text-gray-900">{pct(w.rendemenPctBps)}</td>
                    <td className="px-3 py-2.5 text-right">{pct(w.rendemenNetPctBps)}</td>
                    <td className="px-3 py-2.5 text-right">{pct(w.susutProsesPctBps)}</td>
                    <td className="px-4 py-2.5 text-right">{pct(w.susutHilangPctBps)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
