"use client";

import { useEffect, useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Globe,
  Lightbulb,
  Package,
  PoundSterling,
  Users,
  RotateCcw,
  ShoppingBasket,
  ShoppingCart,
  TrendingUp,
} from "lucide-react";
import { EChart } from "./EChart";
import { KpiCard, type KpiDelta } from "./KpiCard";
import { RankedBars, type RankedRow } from "./RankedBars";
import type { DetailData, OverviewData } from "@/lib/types";
import {
  basketSummary,
  buildSelection,
  comparisonWindow,
  computeKpi,
  countryLabel,
  deltaRatio,
  heatmapCells,
  topProducts,
  type CompareMode,
} from "@/lib/overviewAgg";
import {
  formatDec,
  formatGBP,
  formatInt,
  formatMonth,
  formatMonthShort,
} from "@/lib/format";

interface OverviewPageProps {
  overview: OverviewData;
  detail: DetailData;
  /** tanggal terakhir data (YYYY-MM-DD) untuk menandai bulan parsial */
  dateMax: string;
}

function formatRange(months: string[], s: number, e: number): string {
  return s === e
    ? formatMonth(months[s])
    : `${formatMonth(months[s])} – ${formatMonth(months[e])}`;
}

/** true bila bulan terakhir pada data belum penuh (mis. data berhenti 9 Des) */
function isPartialMonth(ym: string, dateMax: string): boolean {
  if (dateMax.slice(0, 7) !== ym) return false;
  const [y, m] = ym.split("-").map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  return Number(dateMax.slice(8, 10)) < daysInMonth;
}

const PRODUCT_PAGE_SIZE = 5;

const PRESETS: { label: string; start: string; end: string }[] = [
  { label: "2010", start: "2010-01", end: "2010-12" },
  { label: "2011", start: "2011-01", end: "2011-12" },
  { label: "Q4 2010", start: "2010-10", end: "2010-12" },
  { label: "Q4 2011", start: "2011-10", end: "2011-12" },
];

const DAY_ORDER_ID = [
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
  "Minggu",
];

export function OverviewPage({ overview, detail, dateMax }: OverviewPageProps) {
  const { months, monthly_country, countries } = overview;

  const [startMonth, setStartMonth] = useState(months[0] ?? "2009-12");
  const [endMonth, setEndMonth] = useState(
    months[months.length - 1] ?? "2011-12"
  );
  const [countryFilter, setCountryFilter] = useState<string>("ALL");
  const [productMetric, setProductMetric] = useState<"frequency" | "revenue">(
    "frequency"
  );
  const [compareMode, setCompareMode] = useState<CompareMode>("yoy");

  // Pastikan awal <= akhir
  const [effectiveStart, effectiveEnd] =
    startMonth <= endMonth ? [startMonth, endMonth] : [endMonth, startMonth];
  const startIdx = months.indexOf(effectiveStart);
  const endIdx = months.indexOf(effectiveEnd);
  const scopeLabel = countryLabel(countryFilter);

  // Seleksi tunggal (rentang bulan + negara) yang dipakai SEMUA grafik & KPI
  const selection = useMemo(
    () => buildSelection(detail, startIdx, endIdx, countryFilter),
    [detail, startIdx, endIdx, countryFilter]
  );

  const filteredMonthlyRows = useMemo(() => {
    return monthly_country.filter((r) => {
      if (r.ym < effectiveStart || r.ym > effectiveEnd) return false;
      if (countryFilter === "ALL") return true;
      if (countryFilter === "NON_UK") return r.country !== "United Kingdom";
      return r.country === countryFilter;
    });
  }, [monthly_country, effectiveStart, effectiveEnd, countryFilter]);

  const kpi = useMemo(
    () => computeKpi(monthly_country, months, detail, selection, countryFilter),
    [monthly_country, months, detail, selection, countryFilter]
  );

  // KPI periode pembanding (YoY / periode sebelumnya)
  const compare = useMemo(() => {
    const win = comparisonWindow(compareMode, startIdx, endIdx);
    if (!win) return null;
    const sel = buildSelection(detail, win.start, win.end, countryFilter);
    return {
      label: formatRange(months, win.start, win.end),
      partial: isPartialMonth(months[endIdx], dateMax),
      kpi: computeKpi(monthly_country, months, detail, sel, countryFilter),
    };
  }, [
    compareMode,
    startIdx,
    endIdx,
    detail,
    countryFilter,
    months,
    monthly_country,
    dateMax,
  ]);

  const makeDelta = (
    pick: (k: typeof kpi) => number
  ): KpiDelta | undefined => {
    if (compareMode === "off") return undefined;
    if (!compare) return undefined;
    return {
      ratio: deltaRatio(pick(kpi), pick(compare.kpi)),
      label: `vs ${compare.label}${compare.partial ? " · bulan terakhir parsial" : ""}`,
    };
  };

  // Monthly time series
  const monthlySeries = useMemo(() => {
    const map = new Map<
      string,
      { ym: string; invoices: number; revenue: number }
    >();
    for (const ym of months) {
      if (ym >= effectiveStart && ym <= effectiveEnd) {
        map.set(ym, { ym, invoices: 0, revenue: 0 });
      }
    }
    for (const r of filteredMonthlyRows) {
      const entry = map.get(r.ym);
      if (entry) {
        entry.invoices += r.invoices;
        entry.revenue += r.revenue;
      }
    }
    return Array.from(map.values());
  }, [months, effectiveStart, effectiveEnd, filteredMonthlyRows]);

  // Filtered country breakdown (recomputed from monthly_country for date range!)
  const countryBreakdown = useMemo(() => {
    const map = new Map<string, { country: string; invoices: number; revenue: number }>();
    for (const r of monthly_country) {
      if (r.ym < effectiveStart || r.ym > effectiveEnd) continue;
      const cur = map.get(r.country) ?? {
        country: r.country,
        invoices: 0,
        revenue: 0,
      };
      cur.invoices += r.invoices;
      cur.revenue += r.revenue;
      map.set(r.country, cur);
    }
    const list = Array.from(map.values()).sort((a, b) => b.invoices - a.invoices);
    const totalInv = list.reduce((acc, c) => acc + c.invoices, 0);
    const ukInv = list.find((c) => c.country === "United Kingdom")?.invoices ?? 0;
    return {
      top10: list.slice(0, 10),
      ukShare: totalInv > 0 ? (ukInv / totalInv) * 100 : 0,
      totalInv,
      ukInv,
      nonUkInv: totalInv - ukInv,
    };
  }, [monthly_country, effectiveStart, effectiveEnd]);

  // Peak month insight
  const peakMonth = useMemo(() => {
    if (monthlySeries.length === 0) return null;
    return monthlySeries.reduce((best, cur) =>
      cur.revenue > best.revenue ? cur : best
    );
  }, [monthlySeries]);

  // ECharts: Tren bulanan. Dua panel bertumpuk dengan sumbu-x bersama (bukan dual-axis):
  // pendapatan (batang) di atas, jumlah invoice (garis) di bawah.
  const trendOption = useMemo<EChartsOption>(() => {
    const labels = monthlySeries.map((d) => formatMonthShort(d.ym));
    const tipStyle = {
      backgroundColor: "#0f172a",
      borderWidth: 0,
      textStyle: { color: "#f8fafc", fontSize: 12 },
    };
    const axisText = { color: "#64748b", fontSize: 11 };
    return {
      axisPointer: { link: [{ xAxisIndex: "all" }] },
      tooltip: {
        trigger: "axis",
        ...tipStyle,
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [];
          if (!arr.length) return "";
          const row = monthlySeries[arr[0].dataIndex as number];
          return `
            <div style="font-weight:600;margin-bottom:4px">${formatMonth(row.ym)}</div>
            <div>Pendapatan: <b>${formatGBP(row.revenue)}</b></div>
            <div>Transaksi: <b>${formatInt(row.invoices)} invoice</b></div>
          `;
        },
      },
      legend: { top: 0, right: 8, textStyle: { color: "#475569", fontSize: 12 } },
      grid: [
        { left: 64, right: 20, top: 34, height: 168 },
        { left: 64, right: 20, top: 238, height: 78 },
      ],
      xAxis: [
        {
          type: "category",
          gridIndex: 0,
          data: labels,
          axisLine: { lineStyle: { color: "#e2e8f0" } },
          axisTick: { show: false },
          axisLabel: { show: false },
        },
        {
          type: "category",
          gridIndex: 1,
          data: labels,
          axisLine: { lineStyle: { color: "#e2e8f0" } },
          axisTick: { show: false },
          axisLabel: { ...axisText, hideOverlap: true },
        },
      ],
      yAxis: [
        {
          type: "value",
          gridIndex: 0,
          name: "Pendapatan",
          nameTextStyle: { ...axisText, align: "right" },
          splitLine: { lineStyle: { color: "#f1f5f9" } },
          axisLabel: {
            ...axisText,
            formatter: (v: number) =>
              v >= 1000 ? `£${Math.round(v / 1000)}k` : `£${v}`,
          },
        },
        {
          type: "value",
          gridIndex: 1,
          name: "Invoice",
          nameTextStyle: { ...axisText, align: "right" },
          splitNumber: 2,
          splitLine: { lineStyle: { color: "#f1f5f9" } },
          axisLabel: {
            ...axisText,
            formatter: (v: number) =>
              v >= 1000 ? `${Math.round(v / 100) / 10}k` : `${v}`,
          },
        },
      ],
      series: [
        {
          name: "Pendapatan (£)",
          type: "bar",
          xAxisIndex: 0,
          yAxisIndex: 0,
          barMaxWidth: 20,
          itemStyle: { color: "#3b82f6", borderRadius: [4, 4, 0, 0] },
          emphasis: { itemStyle: { color: "#1d4ed8" } },
          data: monthlySeries.map((d) => Math.round(d.revenue)),
        },
        {
          name: "Jumlah invoice",
          type: "line",
          xAxisIndex: 1,
          yAxisIndex: 1,
          smooth: 0.2,
          symbolSize: 7,
          lineStyle: { width: 2, color: "#0f766e" },
          itemStyle: { color: "#0f766e", borderColor: "#fff", borderWidth: 2 },
          data: monthlySeries.map((d) => d.invoices),
        },
      ],
    };
  }, [monthlySeries]);

  // Heatmap Day x Hour (ikut filter tanggal & negara)
  const heatCells = useMemo(() => heatmapCells(detail, selection), [detail, selection]);

  // ECharts: Heatmap Day x Hour
  const heatmapOption = useMemo<EChartsOption>(() => {
    const cells = heatCells.map((c) => ({
      day: DAY_ORDER_ID[c.day],
      hour: c.hour,
      invoices: c.invoices,
    }));
    const hours = Array.from(new Set(cells.map((c) => c.hour))).sort(
      (a, b) => a - b
    );
    const activeDays = DAY_ORDER_ID.filter((d) =>
      cells.some((c) => c.day === d)
    );
    const maxVal = Math.max(1, ...cells.map((c) => c.invoices));

    const data = cells.map((c) => [
      hours.indexOf(c.hour),
      activeDays.indexOf(c.day),
      c.invoices,
    ]);

    return {
      tooltip: {
        position: "top",
        backgroundColor: "#0f172a",
        borderWidth: 0,
        textStyle: { color: "#f8fafc", fontSize: 12 },
        formatter: (p: unknown) => {
          const val = (p as { value: [number, number, number] }).value;
          return `${activeDays[val[1]]}, jam <b>${String(hours[val[0]]).padStart(2, "0")}:00</b><br/>Transaksi: <b>${formatInt(val[2])} invoice</b>`;
        },
      },
      grid: { left: 62, right: 16, top: 14, bottom: 52 },
      xAxis: {
        type: "category",
        data: hours.map((h) => `${String(h).padStart(2, "0")}`),
        axisLabel: { color: "#64748b", fontSize: 11 },
        splitArea: { show: true },
      },
      yAxis: {
        type: "category",
        data: activeDays,
        inverse: true,
        axisLabel: { color: "#475569", fontSize: 11 },
        splitArea: { show: true },
      },
      visualMap: {
        min: 0,
        max: maxVal,
        orient: "horizontal",
        left: "center",
        bottom: 4,
        itemWidth: 12,
        itemHeight: 110,
        text: ["Ramai", "Sepi"],
        textStyle: { color: "#64748b", fontSize: 11 },
        inRange: {
          color: ["#eff6ff", "#93c5fd", "#3b82f6", "#1e3a8a"],
        },
      },
      series: [
        {
          type: "heatmap",
          data,
          emphasis: {
            itemStyle: { shadowBlur: 8, shadowColor: "rgba(15,23,42,0.3)" },
          },
        },
      ],
    };
  }, [heatCells]);

  // Baris ranking negara (bar HTML: nama selalu tampil penuh)
  const countryRows = useMemo<RankedRow[]>(
    () =>
      countryBreakdown.top10.map((c) => ({
        key: c.country,
        label: c.country,
        value: c.invoices,
        valueLabel: formatInt(c.invoices),
        color: c.country === "United Kingdom" ? "#1d4ed8" : "#94a3b8",
        title: `${c.country}: ${formatInt(c.invoices)} invoice · ${formatGBP(c.revenue)}`,
      })),
    [countryBreakdown]
  );

  // Top 15 produk (diagregasi ulang sesuai filter tanggal & negara)
  const topProdList = useMemo(
    () => topProducts(detail, selection, productMetric, 15),
    [detail, selection, productMetric]
  );
  // Pagination daftar produk (5 per halaman) agar kartu tidak memanjang
  const [productPage, setProductPage] = useState(0);
  useEffect(() => {
    setProductPage(0);
  }, [selection, productMetric]);

  const topProductRows = useMemo<RankedRow[]>(
    () =>
      topProdList.map((p) => {
        const supportPct = kpi.invoices > 0 ? (p.invoices / kpi.invoices) * 100 : 0;
        return {
          key: p.item,
          label: <span className="font-medium">{p.item}</span>,
          meta:
            productMetric === "frequency"
              ? `${formatDec(supportPct, 2)}% dari invoice · ${formatGBP(p.revenue, true)} · ${formatInt(p.units)} unit`
              : `${formatInt(p.invoices)} invoice · ${formatInt(p.units)} unit`,
          value: productMetric === "frequency" ? p.invoices : p.revenue,
          valueLabel:
            productMetric === "frequency"
              ? `${formatInt(p.invoices)} invoice`
              : formatGBP(p.revenue, true),
        };
      }),
    [topProdList, productMetric, kpi.invoices]
  );

  // ECharts: Basket Size Distribution
  const productPageCount = Math.max(
    1,
    Math.ceil(topProductRows.length / PRODUCT_PAGE_SIZE)
  );
  const safeProductPage = Math.min(productPage, productPageCount - 1);

  const basketStats = useMemo(
    () => basketSummary(detail, selection),
    [detail, selection]
  );
  const basketDistOption = useMemo<EChartsOption>(() => {
    return {
      tooltip: {
        trigger: "axis",
        backgroundColor: "#0f172a",
        borderWidth: 0,
        textStyle: { color: "#f8fafc", fontSize: 12 },
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [];
          if (!arr.length) return "";
          const b = basketStats.bins[arr[0].dataIndex as number];
          const pct = basketStats.count > 0 ? (b.count / basketStats.count) * 100 : 0;
          return `Ukuran keranjang <b>${b.label}</b><br/>${formatInt(b.count)} invoice (${formatDec(pct, 1)}%)`;
        },
      },
      grid: { left: 48, right: 16, top: 18, bottom: 32 },
      xAxis: {
        type: "category",
        data: basketStats.bins.map((b) => b.label),
        axisLabel: { color: "#475569", fontSize: 11 },
      },
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#f1f5f9" } },
        axisLabel: {
          color: "#64748b",
          fontSize: 11,
          formatter: (v: number) =>
            v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`,
        },
      },
      series: [
        {
          type: "bar",
          barMaxWidth: 34,
          data: basketStats.bins.map((b, i) => ({
            value: b.count,
            itemStyle: {
              color: i === 0 ? "#f59e0b" : "#3b82f6",
              borderRadius: [5, 5, 0, 0],
            },
          })),
        },
      ],
    };
  }, [basketStats]);

  // Insight dinamis: dihitung ulang dari data terfilter (bukan teks statis)
  const insight = useMemo(() => {
    const hourTotals = new Map<number, number>();
    const dayTotals = new Map<number, number>();
    for (const c of heatCells) {
      hourTotals.set(c.hour, (hourTotals.get(c.hour) ?? 0) + c.invoices);
      dayTotals.set(c.day, (dayTotals.get(c.day) ?? 0) + c.invoices);
    }
    let peakHourText = "Belum ada transaksi pada filter ini.";
    let busiestDay = "";
    if (hourTotals.size > 0) {
      const maxHour = Math.max(...hourTotals.values());
      const busyHours = Array.from(hourTotals.entries())
        .filter(([, v]) => v >= maxHour * 0.75)
        .map(([h]) => h);
      const [dayIdx] = Array.from(dayTotals.entries()).sort(
        (a, b) => b[1] - a[1]
      )[0];
      busiestDay = DAY_ORDER_ID[dayIdx];
      const h0 = String(Math.min(...busyHours)).padStart(2, "0");
      const h1 = String(Math.max(...busyHours)).padStart(2, "0");
      peakHourText = `Hari tersibuk: ${busiestDay}; jam puncak sekitar ${h0}:00–${h1}:59.`;
    }

    const ukShare = countryBreakdown.ukShare;
    const skew =
      basketStats.count > 0 && basketStats.p95 > basketStats.median * 2.5
        ? "bersifat right-skewed, menandakan campuran pelanggan ritel dan grosir"
        : "relatif merata";
    const summary =
      kpi.invoices === 0
        ? "Tidak ada transaksi pada kombinasi filter ini."
        : `Pada ${formatRange(months, startIdx, endIdx)} (${scopeLabel}) tercatat ${formatInt(
            kpi.invoices
          )} invoice dari ${formatInt(kpi.customers)} pelanggan teridentifikasi dengan total ${formatGBP(
            kpi.revenue,
            true
          )}. ${
            countryFilter === "ALL"
              ? `United Kingdom menyumbang ${formatDec(ukShare, 1)}% invoice, sehingga Market Basket Analysis di Halaman 2 difokuskan pada UK (dengan opsi Semua Negara dan perbandingan UK vs Non-UK). `
              : ""
          }${peakHourText} Ukuran keranjang ${skew} (median ${formatDec(
            basketStats.median,
            0
          )} item, P95 ${formatDec(basketStats.p95, 0)} item), dan ${formatDec(
            basketStats.singlePct,
            1
          )}% invoice hanya berisi 1 item sehingga tidak ikut dimodelkan.${
            peakMonth && monthlySeries.length > 1
              ? ` Bulan puncak: ${formatMonth(peakMonth.ym)} (${formatGBP(peakMonth.revenue, true)}).`
              : ""
          }`;
    return { peakHourText, summary };
  }, [
    heatCells,
    countryBreakdown.ukShare,
    basketStats,
    kpi,
    months,
    startIdx,
    endIdx,
    scopeLabel,
    countryFilter,
    peakMonth,
    monthlySeries.length,
  ]);

  const resetFilters = () => {
    setStartMonth(months[0] ?? "2009-12");
    setEndMonth(months[months.length - 1] ?? "2011-12");
    setCountryFilter("ALL");
    setCompareMode("yoy");
  };

  return (
    <div className="space-y-5">
      {/* Header Halaman 1 + Filter Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">
                HALAMAN 1 · BUSINESS OVERVIEW
              </span>
              <span className="text-xs text-slate-500">
                Menjawab: &ldquo;Bagaimana kondisi bisnis ritel secara umum?&rdquo;
              </span>
            </div>
            <h1 className="mt-1 text-xl font-bold text-slate-900">
              Ringkasan Performa Transaksi &amp; Sebaran Produk
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Preset Periode */}
            <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs">
              {PRESETS.filter(
                (pr) => months.includes(pr.start) && months.includes(pr.end)
              )
                .map((pr) => {
                  const active =
                    effectiveStart === pr.start && effectiveEnd === pr.end;
                  return (
                    <button
                      key={pr.label}
                      onClick={() => {
                        setStartMonth(pr.start);
                        setEndMonth(pr.end);
                      }}
                      className={`rounded-lg px-2.5 py-1 font-medium transition ${
                        active
                          ? "bg-white text-blue-700 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {pr.label}
                    </button>
                  );
                })}
              <button
                onClick={() => {
                  setStartMonth(months[0]);
                  setEndMonth(months[months.length - 1]);
                }}
                className={`rounded-lg px-2.5 py-1 font-medium transition ${
                  effectiveStart === months[0] &&
                  effectiveEnd === months[months.length - 1]
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Semua
              </button>
            </div>

            {/* Filter Bulan */}
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={effectiveStart}
                onChange={(e) => setStartMonth(e.target.value)}
                className="bg-transparent font-medium text-slate-700 outline-none"
                aria-label="Bulan awal"
              >
                {months.map((m) => (
                  <option key={m} value={m}>
                    {formatMonth(m)}
                  </option>
                ))}
              </select>
              <span className="text-slate-400">–</span>
              <select
                value={effectiveEnd}
                onChange={(e) => setEndMonth(e.target.value)}
                className="bg-transparent font-medium text-slate-700 outline-none"
                aria-label="Bulan akhir"
              >
                {months.map((m) => (
                  <option key={m} value={m}>
                    {formatMonth(m)}
                  </option>
                ))}
              </select>
            </div>

            {/* Filter Negara */}
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs">
              <Globe className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={countryFilter}
                onChange={(e) => setCountryFilter(e.target.value)}
                className="bg-transparent font-medium text-slate-700 outline-none"
                aria-label="Filter wilayah"
              >
                <option value="ALL">Semua Negara ({countries.length})</option>
                <option value="United Kingdom">United Kingdom saja</option>
                <option value="NON_UK">Negara Lainnya (Non-UK)</option>
                <optgroup label="Negara Teratas">
                  {countries.slice(0, 12).map((c) => (
                    <option key={c.Country} value={c.Country}>
                      {c.Country} ({formatInt(c.invoices)})
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            {/* Periode pembanding KPI */}
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs">
              <TrendingUp className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={compareMode}
                onChange={(e) => setCompareMode(e.target.value as CompareMode)}
                className="bg-transparent font-medium text-slate-700 outline-none"
                aria-label="Periode pembanding KPI"
              >
                <option value="yoy">Bandingkan: tahun lalu (YoY)</option>
                <option value="prev">Bandingkan: periode sebelumnya</option>
                <option value="off">Tanpa pembanding</option>
              </select>
            </div>

            <button
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* Baris 1: 6 KPI Utama (dengan pembanding periode) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          label="Total Pendapatan"
          value={formatGBP(kpi.revenue, true)}
          sublabel={`Persis: ${formatGBP(kpi.revenue)}`}
          icon={<PoundSterling className="h-4 w-4" />}
          accent="emerald"
          delta={makeDelta((k) => k.revenue)}
        />
        <KpiCard
          label="Total Transaksi"
          value={formatInt(kpi.invoices)}
          sublabel="Invoice bersih tervalidasi"
          icon={<ShoppingCart className="h-4 w-4" />}
          accent="blue"
          delta={makeDelta((k) => k.invoices)}
        />
        <KpiCard
          label="Pelanggan Unik"
          value={formatInt(kpi.customers)}
          sublabel={`${formatDec(kpi.custCoveragePct, 1)}% invoice punya CustomerID`}
          icon={<Users className="h-4 w-4" />}
          accent="indigo"
          delta={makeDelta((k) => k.customers)}
        />
        <KpiCard
          label="Rata-rata Nilai Order"
          value={formatGBP(kpi.aov)}
          sublabel="Average Order Value (AOV)"
          icon={<TrendingUp className="h-4 w-4" />}
          accent="emerald"
          delta={makeDelta((k) => k.aov)}
        />
        <KpiCard
          label="Rata-rata Isi Keranjang"
          value={`${formatDec(kpi.avgBasket, 1)} item`}
          sublabel={`${formatDec(kpi.singlePct, 1)}% transaksi hanya 1 item`}
          icon={<ShoppingBasket className="h-4 w-4" />}
          accent="amber"
          delta={makeDelta((k) => k.avgBasket)}
        />
        <KpiCard
          label="Total Unit Terjual"
          value={formatInt(kpi.units)}
          sublabel="Akumulasi Quantity produk"
          icon={<Package className="h-4 w-4" />}
          accent="slate"
          delta={makeDelta((k) => k.units)}
        />
      </div>

      {compareMode !== "off" && !compare && (
        <p className="-mt-2 text-[11px] text-slate-500">
          Perbandingan{" "}
          {compareMode === "yoy" ? "tahun lalu (YoY)" : "periode sebelumnya"}{" "}
          belum tersedia karena rentang terpilih tidak punya data pembanding
          yang utuh. Coba preset <strong>Q4 2011</strong> atau <strong>2011</strong>.
        </p>
      )}

      {/* Baris 2: Tren Penjualan & Transaksi Bulanan */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Tren Pendapatan &amp; Jumlah Transaksi Bulanan
            </h2>
            <p className="text-xs text-slate-500">
              Pendapatan (batang) dan jumlah invoice (garis) per bulan untuk{" "}
              {scopeLabel}, {formatRange(months, startIdx, endIdx)}.
            </p>
          </div>
          {peakMonth && (
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              Puncak: {formatMonth(peakMonth.ym)} ({formatGBP(peakMonth.revenue, true)})
            </span>
          )}
        </div>
        <div className="mt-2">
          <EChart option={trendOption} height={350} />
        </div>
      </div>

      {/* Baris 3: Heatmap Hari x Jam & Sebaran Negara */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:col-span-7">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Pola Aktivitas Transaksi menurut Hari &amp; Jam
              </h2>
              <p className="text-xs text-slate-500">
                Wilayah: <span className="font-medium">{scopeLabel}</span> ·{" "}
                {formatRange(months, startIdx, endIdx)}.{" "}
                {insight.peakHourText}
              </p>
            </div>
          </div>
          <div className="mt-2">
            <EChart option={heatmapOption} height={310} />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:col-span-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                10 Negara dengan Transaksi Terbanyak
              </h2>
              <p className="text-xs text-slate-500">
                UK mendominasi{" "}
                <span className="font-semibold text-blue-700">
                  {formatDec(countryBreakdown.ukShare, 1)}%
                </span>{" "}
                ({formatInt(countryBreakdown.ukInv)} dari{" "}
                {formatInt(countryBreakdown.totalInv)} invoice).
              </p>
            </div>
          </div>
          <div className="mt-2">
            <RankedBars rows={countryRows} layout="inline" labelWidth={112} ariaLabel="10 negara dengan transaksi terbanyak" />
          </div>
        </div>
      </div>

      {/* Baris 4: Top 15 Produk & Distribusi Ukuran Keranjang */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Top Produk Teratas
              </h2>
              <p className="text-xs text-slate-500">
                {scopeLabel} · bandingkan produk paling sering muncul di
                keranjang vs penyumbang pendapatan terbesar (dari{" "}
                {formatInt(detail.items.length)} produk kandidat).
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs">
              <button
                onClick={() => setProductMetric("frequency")}
                className={`rounded-lg px-2.5 py-1 font-medium transition ${
                  productMetric === "frequency"
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                Frekuensi Invoice
              </button>
              <button
                onClick={() => setProductMetric("revenue")}
                className={`rounded-lg px-2.5 py-1 font-medium transition ${
                  productMetric === "revenue"
                    ? "bg-white text-emerald-700 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                Pendapatan (£)
              </button>
            </div>
          </div>
          <div className="mt-2">
            <RankedBars
              rows={topProductRows.slice(
                safeProductPage * PRODUCT_PAGE_SIZE,
                (safeProductPage + 1) * PRODUCT_PAGE_SIZE
              )}
              numbered
              startRank={safeProductPage * PRODUCT_PAGE_SIZE + 1}
              color={productMetric === "frequency" ? "#2563eb" : "#059669"}
              ariaLabel="Produk teratas"
            />
          </div>
          {productPageCount > 1 && (
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
              <span className="tabular-nums">
                Peringkat {safeProductPage * PRODUCT_PAGE_SIZE + 1}–
                {Math.min(
                  (safeProductPage + 1) * PRODUCT_PAGE_SIZE,
                  topProductRows.length
                )}{" "}
                dari {topProductRows.length}
              </span>
              <div className="flex items-center gap-1" role="group" aria-label="Halaman produk">
                <button
                  onClick={() => setProductPage(safeProductPage - 1)}
                  disabled={safeProductPage === 0}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-50 disabled:opacity-30"
                  aria-label="Halaman sebelumnya"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                {Array.from({ length: productPageCount }, (_, i) => (
                  <button
                    key={i}
                    onClick={() => setProductPage(i)}
                    aria-current={i === safeProductPage ? "page" : undefined}
                    className={`h-7 min-w-7 rounded-lg px-2 text-xs font-semibold tabular-nums transition ${
                      i === safeProductPage
                        ? "bg-blue-600 text-white"
                        : "border border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {i + 1}
                  </button>
                ))}
                <button
                  onClick={() => setProductPage(safeProductPage + 1)}
                  disabled={safeProductPage >= productPageCount - 1}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-50 disabled:opacity-30"
                  aria-label="Halaman berikutnya"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:col-span-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Distribusi Ukuran Keranjang Belanja ({scopeLabel})
            </h2>
            <p className="text-xs text-slate-500">
              Jumlah produk berbeda per invoice. Transaksi 1 item (oranye) tidak
              ikut dalam pemodelan asosiasi.
            </p>
            <div className="mt-2">
              <EChart option={basketDistOption} height={270} />
            </div>
          </div>

          <div className="mt-3 grid grid-cols-4 gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-center">
            <div>
              <div className="text-[11px] text-slate-500">Median</div>
              <div className="text-sm font-bold text-slate-900 tabular-nums">
                {formatInt(basketStats.median)} item
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Rata-rata</div>
              <div className="text-sm font-bold text-slate-900 tabular-nums">
                {formatDec(basketStats.mean, 1)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Persentil 95</div>
              <div className="text-sm font-bold text-slate-900 tabular-nums">
                {formatInt(basketStats.p95)} item
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Maksimum</div>
              <div className="text-sm font-bold text-slate-900 tabular-nums">
                {formatInt(basketStats.max)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Insight Utama Halaman 1 */}
      <div className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-sm text-blue-950">
        <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
        <div className="space-y-1">
          <div className="font-semibold">
            Ringkasan Temuan Bisnis Umum (Business Overview)
          </div>
          <p className="text-xs leading-relaxed text-blue-900/90">
            {insight.summary}
          </p>
        </div>
      </div>
    </div>
  );
}
