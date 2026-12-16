"use client";

import { useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import {
  ArrowRight,
  Boxes,
  Download,
  Filter,
  GitFork,
  Layers,
  LayoutGrid,
  Megaphone,
  Network,
  PackageCheck,
  RotateCcw,
  Search,
  Sparkles,
  Tag,
  TrendingUp,
} from "lucide-react";
import { EChart } from "./EChart";
import { KpiCard } from "./KpiCard";
import { RankedBars, type RankedRow } from "./RankedBars";
import { BusinessImpactPanel } from "./BusinessImpactPanel";
import { SegmentComparisonPanel } from "./SegmentComparisonPanel";
import { TemporalValidationPanel } from "./TemporalValidationPanel";
import type {
  AssociationRule,
  RulesPayload,
  SegmentsData,
  SensitivityData,
  TemporalData,
} from "@/lib/types";
import {
  formatDec,
  formatGBPExact,
  formatInt,
  formatPct,
} from "@/lib/format";

interface MbaInsightsPageProps {
  rulesUk: RulesPayload;
  rulesAll: RulesPayload;
  segments: SegmentsData;
  temporal: TemporalData;
  sensitivity: SensitivityData;
  /** panjang periode data (bulan) untuk estimasi per tahun */
  periodMonths: number;
}

type SortField = "lift" | "confidence" | "support" | "leverage" | "conviction";

export function MbaInsightsPage({
  rulesUk,
  rulesAll,
  segments,
  temporal,
  sensitivity,
  periodMonths,
}: MbaInsightsPageProps) {
  const [scope, setScope] = useState<"UK" | "ALL">("UK");
  const [minSupport, setMinSupport] = useState(0.015);
  const [minConfidence, setMinConfidence] = useState(0.5);
  const [minLift, setMinLift] = useState(1.2);
  const [uniquePerItemset, setUniquePerItemset] = useState(false);
  const [singleOnly, setSingleOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [relationTab, setRelationTab] = useState<"network" | "heatmap">(
    "network"
  );
  const [diagTab, setDiagTab] = useState<"sensitivity" | "themes">(
    "sensitivity"
  );
  const [sortField, setSortField] = useState<SortField>("lift");
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<string>(
    "PINK REGENCY TEACUP AND SAUCER"
  );

  const activePayload = scope === "UK" ? rulesUk : rulesAll;

  const filteredRules = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    const list = activePayload.rules.filter((r) => {
      if (r.support < minSupport) return false;
      if (r.confidence < minConfidence) return false;
      if (r.lift < minLift) return false;
      if (uniquePerItemset && !r.is_best_per_itemset) return false;
      if (singleOnly && (r.n_ant !== 1 || r.n_cons !== 1)) return false;
      if (q) {
        const hay = `${r.ant_str} ${r.cons_str}`.toUpperCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const diff = a[sortField] - b[sortField];
      return sortAsc ? diff : -diff;
    });
  }, [
    activePayload.rules,
    minSupport,
    minConfidence,
    minLift,
    uniquePerItemset,
    singleOnly,
    searchQuery,
    sortField,
    sortAsc,
  ]);

  // Unique-per-itemset subset for clean Top-12 chart
  const uniqueTopRules = useMemo(() => {
    const seen = new Set<string>();
    const out: AssociationRule[] = [];
    const sorted = [...filteredRules].sort(
      (a, b) => b.lift - a.lift || b.confidence - a.confidence
    );
    for (const r of sorted) {
      const key = [...r.antecedents, ...r.consequents].sort().join("||");
      if (!seen.has(key)) {
        seen.add(key);
        out.push(r);
      }
    }
    return out;
  }, [filteredRules]);

  const kpiStats = useMemo(() => {
    if (filteredRules.length === 0) {
      return {
        count: 0,
        uniqueCount: 0,
        maxLift: 0,
        avgConf: 0,
        avgLift: 0,
      };
    }
    const maxLift = Math.max(...filteredRules.map((r) => r.lift));
    const avgConf =
      filteredRules.reduce((s, r) => s + r.confidence, 0) /
      filteredRules.length;
    const avgLift =
      filteredRules.reduce((s, r) => s + r.lift, 0) / filteredRules.length;
    return {
      count: filteredRules.length,
      uniqueCount: uniqueTopRules.length,
      maxLift,
      avgConf,
      avgLift,
    };
  }, [filteredRules, uniqueTopRules]);

  // Products available for Bundling Simulator
  const availableProducts = useMemo(() => {
    const set = new Set<string>();
    for (const r of activePayload.rules) {
      if (r.support >= minSupport && r.confidence >= minConfidence && r.lift >= minLift) {
        r.antecedents.forEach((a) => set.add(a));
        r.consequents.forEach((c) => set.add(c));
      }
    }
    return Array.from(set).sort();
  }, [activePayload.rules, minSupport, minConfidence, minLift]);

  const effectiveSelectedProduct = useMemo(() => {
    if (availableProducts.includes(selectedProduct)) return selectedProduct;
    return availableProducts[0] ?? "";
  }, [availableProducts, selectedProduct]);

  const productBundles = useMemo(() => {
    if (!effectiveSelectedProduct) return { asTrigger: [], asTarget: [] };
    const matching = activePayload.rules.filter(
      (r) =>
        r.support >= minSupport &&
        r.confidence >= minConfidence &&
        r.lift >= minLift
    );

    const seenCons = new Set<string>();
    const asTrigger: AssociationRule[] = [];
    for (const r of matching
      .filter((r) => r.antecedents.includes(effectiveSelectedProduct))
      .sort((a, b) => b.confidence - a.confidence || b.lift - a.lift)) {
      if (!seenCons.has(r.cons_str)) {
        seenCons.add(r.cons_str);
        asTrigger.push(r);
      }
      if (asTrigger.length >= 6) break;
    }

    const seenAnt = new Set<string>();
    const asTarget: AssociationRule[] = [];
    for (const r of matching
      .filter((r) => r.consequents.includes(effectiveSelectedProduct))
      .sort((a, b) => b.lift - a.lift || b.confidence - a.confidence)) {
      if (!seenAnt.has(r.ant_str)) {
        seenAnt.add(r.ant_str);
        asTarget.push(r);
      }
      if (asTarget.length >= 4) break;
    }

    return { asTrigger, asTarget };
  }, [
    activePayload.rules,
    effectiveSelectedProduct,
    minSupport,
    minConfidence,
    minLift,
  ]);

  // ECharts 1: Scatter Support vs Confidence (color/size = Lift)
  const scatterOption = useMemo<EChartsOption>(() => {
    const maxLiftVal = Math.max(2, ...filteredRules.map((r) => r.lift));
    return {
      tooltip: {
        backgroundColor: "#0f172a",
        borderWidth: 0,
        textStyle: { color: "#f8fafc", fontSize: 12 },
        formatter: (p: unknown) => {
          const idx = (p as { dataIndex: number }).dataIndex;
          const r = filteredRules[idx];
          if (!r) return "";
          return `
            <div style="font-weight:600;max-width:300px;white-space:normal">${r.ant_str} &rArr; ${r.cons_str}</div>
            <div style="margin-top:4px">Support: <b>${formatPct(r.support, 2)}</b></div>
            <div>Confidence: <b>${formatPct(r.confidence, 1)}</b></div>
            <div>Lift: <b>${formatDec(r.lift, 2)}×</b></div>
          `;
        },
      },
      grid: { left: 52, right: 64, top: 24, bottom: 40 },
      xAxis: {
        type: "value",
        name: "Support (%)",
        nameLocation: "middle",
        nameGap: 26,
        nameTextStyle: { color: "#64748b", fontSize: 11 },
        axisLabel: {
          color: "#64748b",
          fontSize: 11,
          formatter: (v: number) => `${formatDec(v * 100, 1)}%`,
        },
        splitLine: { lineStyle: { color: "#f1f5f9" } },
      },
      yAxis: {
        type: "value",
        name: "Confidence (%)",
        nameTextStyle: { color: "#64748b", fontSize: 11 },
        axisLabel: {
          color: "#64748b",
          fontSize: 11,
          formatter: (v: number) => `${Math.round(v * 100)}%`,
        },
        splitLine: { lineStyle: { color: "#f1f5f9" } },
      },
      visualMap: {
        min: minLift,
        max: maxLiftVal,
        dimension: 2,
        orient: "vertical",
        right: 4,
        top: "center",
        itemHeight: 140,
        itemWidth: 10,
        text: ["Lift Tinggi", "Rendah"],
        textStyle: { color: "#64748b", fontSize: 10 },
        inRange: {
          color: ["#93c5fd", "#2563eb", "#7c3aed", "#db2777"],
        },
      },
      series: [
        {
          type: "scatter",
          data: filteredRules.map((r) => [r.support, r.confidence, r.lift]),
          symbolSize: (val: number[]) =>
            Math.max(8, Math.min(24, 6 + val[2] * 0.55)),
          itemStyle: {
            opacity: 0.82,
            borderColor: "#ffffff",
            borderWidth: 1,
          },
        },
      ],
    };
  }, [filteredRules, minLift]);

  // Top 12 rules berdasarkan lift (1 rule terkuat per itemset) sebagai bar HTML: nama produk tampil penuh
  const top12Rows = useMemo<RankedRow[]>(
    () =>
      uniqueTopRules.slice(0, 12).map((r) => ({
        key: String(r.id),
        label: (
          <>
            <span className="font-medium text-slate-800">{r.ant_str}</span>{" "}
            <span className="text-slate-400">→</span>{" "}
            <span className="font-semibold text-blue-800">{r.cons_str}</span>
          </>
        ),
        meta: `Confidence ${formatPct(r.confidence, 0)} · Support ${formatPct(r.support, 2)}`,
        value: r.lift,
        valueLabel: `${formatDec(r.lift, 1)}×`,
        title: `${r.ant_str} ⇒ ${r.cons_str}`,
      })),
    [uniqueTopRules]
  );

  // ECharts 3A: Interactive Network Graph (Top 30 1->1 rules)
  const networkOption = useMemo<EChartsOption>(() => {
    const singleRules = filteredRules
      .filter((r) => r.n_ant === 1 && r.n_cons === 1)
      .slice(0, 30);

    const degreeMap = new Map<string, number>();
    for (const r of singleRules) {
      const a = r.antecedents[0];
      const c = r.consequents[0];
      degreeMap.set(a, (degreeMap.get(a) ?? 0) + 1);
      degreeMap.set(c, (degreeMap.get(c) ?? 0) + 1);
    }

    const nodes = Array.from(degreeMap.entries()).map(([name, deg]) => {
      const isSelected = name === effectiveSelectedProduct;
      return {
        name,
        value: deg,
        symbolSize: Math.max(18, Math.min(44, 14 + deg * 4.5)),
        itemStyle: {
          color: isSelected
            ? "#059669"
            : deg >= 4
              ? "#1d4ed8"
              : deg >= 2
                ? "#3b82f6"
                : "#93c5fd",
          borderColor: isSelected ? "#064e3b" : "#ffffff",
          borderWidth: isSelected ? 3 : 1.5,
        },
        label: {
          show: true,
          fontSize: 10,
          color: "#1e293b",
          position: "bottom" as const,
          width: 110,
          overflow: "break" as const,
          lineHeight: 12,
          formatter: () => name,
        },
      };
    });

    const links = singleRules.map((r) => ({
      source: r.antecedents[0],
      target: r.consequents[0],
      value: r.lift,
      confidence: r.confidence,
      support: r.support,
      lineStyle: {
        width: Math.max(1.2, Math.min(5.5, r.lift / 5)),
        curveness: 0.14,
        opacity: 0.72,
        color: r.lift >= 15 ? "#059669" : "#64748b",
      },
    }));

    return {
      tooltip: {
        backgroundColor: "#0f172a",
        borderWidth: 0,
        textStyle: { color: "#f8fafc", fontSize: 12 },
        formatter: (p: unknown) => {
          const item = p as {
            dataType: string;
            data: {
              name?: string;
              value?: number;
              source?: string;
              target?: string;
              confidence?: number;
              support?: number;
            };
          };
          if (item.dataType === "node") {
            return `<b>${item.data.name}</b><br/>Koneksi aturan: ${item.data.value}<br/><i>Klik node untuk simulasi bundling</i>`;
          }
          return `
            <div style="font-weight:600;max-width:280px;white-space:normal">${item.data.source} &rArr; ${item.data.target}</div>
            <div>Lift: <b>${formatDec(item.data.value ?? 0, 2)}×</b> | Conf: <b>${formatPct(item.data.confidence ?? 0, 1)}</b> | Supp: <b>${formatPct(item.data.support ?? 0, 2)}</b></div>
          `;
        },
      },
      series: [
        {
          type: "graph",
          layout: "force",
          roam: true,
          draggable: true,
          edgeSymbol: ["none", "arrow"],
          edgeSymbolSize: [4, 9],
          data: nodes,
          links,
          force: {
            repulsion: 380,
            edgeLength: [90, 150],
            gravity: 0.12,
            layoutAnimation: false,
          },
          emphasis: {
            focus: "adjacency",
            lineStyle: { width: 4 },
          },
        },
      ],
    };
  }, [filteredRules, effectiveSelectedProduct]);

  // ECharts 3B: Lift Matrix Heatmap (Top 14 items from 1->1 rules)
  const liftHeatmapOption = useMemo<EChartsOption>(() => {
    const singleRules = filteredRules.filter(
      (r) => r.n_ant === 1 && r.n_cons === 1
    );
    const items: string[] = [];
    const seen = new Set<string>();
    for (const r of singleRules.slice(0, 40)) {
      for (const it of [r.antecedents[0], r.consequents[0]]) {
        if (!seen.has(it)) {
          seen.add(it);
          items.push(it);
        }
        if (items.length >= 14) break;
      }
      if (items.length >= 14) break;
    }

    const matrixData: [number, number, number][] = [];
    let maxLiftMat = 1;
    for (const r of singleRules) {
      const a = r.antecedents[0];
      const c = r.consequents[0];
      const xi = items.indexOf(c);
      const yi = items.indexOf(a);
      if (xi !== -1 && yi !== -1) {
        matrixData.push([xi, yi, r.lift]);
        if (r.lift > maxLiftMat) maxLiftMat = r.lift;
      }
    }

    return {
      tooltip: {
        backgroundColor: "#0f172a",
        borderWidth: 0,
        textStyle: { color: "#f8fafc", fontSize: 12 },
        formatter: (p: unknown) => {
          const v = (p as { value: [number, number, number] }).value;
          return `<b>${items[v[1]]}</b> &rArr; <b>${items[v[0]]}</b><br/>Lift: <b>${formatDec(v[2], 2)}×</b>`;
        },
      },
      grid: { left: 190, right: 16, top: 10, bottom: 150 },
      xAxis: {
        type: "category",
        data: items,
        position: "bottom",
        axisLabel: {
          interval: 0,
          fontSize: 9.5,
          color: "#475569",
          width: 78,
          overflow: "break",
          lineHeight: 11,
        },
        splitArea: { show: true },
      },
      yAxis: {
        type: "category",
        data: items,
        inverse: true,
        axisLabel: {
          interval: 0,
          fontSize: 9.5,
          color: "#475569",
          width: 170,
          overflow: "break",
          lineHeight: 11,
        },
        splitArea: { show: true },
      },
      visualMap: {
        min: 1,
        max: maxLiftMat,
        orient: "horizontal",
        left: "center",
        bottom: 4,
        itemHeight: 120,
        itemWidth: 10,
        text: ["Lift Kuat", "Lemah"],
        textStyle: { color: "#64748b", fontSize: 10 },
        inRange: {
          color: ["#fef3c7", "#fb923c", "#dc2626", "#7f1d1d"],
        },
      },
      series: [
        {
          type: "heatmap",
          data: matrixData,
          label: {
            show: true,
            fontSize: 9,
            formatter: (p: unknown) =>
              formatDec((p as { value: [number, number, number] }).value[2], 1),
          },
        },
      ],
    };
  }, [filteredRules]);

  // Sensitivitas min_support: dua panel bertumpuk (jumlah itemset di atas, waktu komputasi di bawah), bukan dual-axis.
  const sensitivityOption = useMemo<EChartsOption>(() => {
    const rows = sensitivity.sensitivity;
    const labels = rows.map((r) => `${formatDec(r.min_support * 100, 1)}%`);
    const axisText = { color: "#64748b", fontSize: 10 };
    return {
      axisPointer: { link: [{ xAxisIndex: "all" }] },
      tooltip: {
        trigger: "axis",
        backgroundColor: "#0f172a",
        borderWidth: 0,
        textStyle: { color: "#f8fafc", fontSize: 12 },
      },
      legend: { top: 0, textStyle: { color: "#475569", fontSize: 11 } },
      grid: [
        { left: 52, right: 16, top: 34, height: 190 },
        { left: 52, right: 16, top: 262, height: 80 },
      ],
      xAxis: [
        {
          type: "category",
          gridIndex: 0,
          data: labels,
          axisTick: { show: false },
          axisLabel: { show: false },
          axisLine: { lineStyle: { color: "#e2e8f0" } },
        },
        {
          type: "category",
          gridIndex: 1,
          data: labels,
          name: "min_support",
          nameLocation: "middle",
          nameGap: 26,
          nameTextStyle: axisText,
          axisTick: { show: false },
          axisLabel: { ...axisText, fontSize: 11 },
          axisLine: { lineStyle: { color: "#e2e8f0" } },
        },
      ],
      yAxis: [
        {
          type: "value",
          gridIndex: 0,
          name: "Itemset",
          nameTextStyle: { ...axisText, align: "right" },
          splitLine: { lineStyle: { color: "#f1f5f9" } },
          axisLabel: axisText,
        },
        {
          type: "value",
          gridIndex: 1,
          name: "Detik",
          nameTextStyle: { ...axisText, align: "right" },
          splitNumber: 2,
          splitLine: { lineStyle: { color: "#f1f5f9" } },
          axisLabel: axisText,
        },
      ],
      series: [
        {
          name: "Total itemset",
          type: "bar",
          xAxisIndex: 0,
          yAxisIndex: 0,
          barMaxWidth: 16,
          itemStyle: { color: "#93c5fd", borderRadius: [4, 4, 0, 0] },
          data: rows.map((r) => r.n_itemsets),
        },
        {
          name: "Itemset ≥2 produk",
          type: "bar",
          xAxisIndex: 0,
          yAxisIndex: 0,
          barMaxWidth: 16,
          itemStyle: { color: "#2563eb", borderRadius: [4, 4, 0, 0] },
          data: rows.map((r) => r.n_itemsets_ge2),
        },
        {
          name: "Waktu komputasi (dtk)",
          type: "line",
          xAxisIndex: 1,
          yAxisIndex: 1,
          symbolSize: 7,
          lineStyle: { color: "#b45309", width: 2 },
          itemStyle: { color: "#b45309", borderColor: "#fff", borderWidth: 2 },
          data: rows.map((r) => r.runtime_sec),
        },
      ],
    };
  }, [sensitivity.sensitivity]);

  // Tema kata kunci produk (bar HTML)
  const themeRows = useMemo<RankedRow[]>(
    () =>
      sensitivity.themes.map((t) => ({
        key: t.keyword,
        label: <span className="font-medium">{t.keyword}</span>,
        value: t.count,
        valueLabel: String(t.count),
      })),
    [sensitivity.themes]
  );

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      "Antecedent",
      "Consequent",
      "Support",
      "Confidence",
      "Lift",
      "Leverage",
      "Conviction",
    ].join(",");
    const rows = filteredRules.map((r) =>
      [
        `"${r.ant_str.replace(/"/g, '""')}"`,
        `"${r.cons_str.replace(/"/g, '""')}"`,
        r.support,
        r.confidence,
        r.lift,
        r.leverage,
        r.conviction,
      ].join(",")
    );
    const blob = new Blob([[header, ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `association_rules_${scope.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetModelFilters = () => {
    setScope("UK");
    setMinSupport(0.015);
    setMinConfidence(0.5);
    setMinLift(1.2);
    setUniquePerItemset(false);
    setSingleOnly(false);
    setSearchQuery("");
  };

  const selectedMeta = effectiveSelectedProduct
    ? activePayload.item_stats[effectiveSelectedProduct]
    : undefined;

  return (
    <div className="space-y-5">
      {/* Header + Control Panel MBA */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                HALAMAN 2 · ANALYTICS &amp; INSIGHTS (MBA)
              </span>
              <span className="text-xs text-slate-500">
                Menjawab: &ldquo;Produk apa yang dibeli bersama &amp; tindakan bisnis apa yang diambil?&rdquo;
              </span>
            </div>
            <h1 className="mt-1 text-xl font-bold text-slate-900">
              Association Rules, Jaringan Produk &amp; Simulator Bundling
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs">
              <button
                onClick={() => setScope("UK")}
                className={`rounded-lg px-3 py-1.5 font-medium transition ${
                  scope === "UK"
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                United Kingdom ({formatInt(rulesUk.n_transactions_multi)} tx)
              </button>
              <button
                onClick={() => setScope("ALL")}
                className={`rounded-lg px-3 py-1.5 font-medium transition ${
                  scope === "ALL"
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                Semua Negara ({formatInt(rulesAll.n_transactions_multi)} tx)
              </button>
            </div>

            <button
              onClick={resetModelFilters}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Default Notebook
            </button>
          </div>
        </div>

        {/* Sliders & Toggles */}
        <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 md:grid-cols-2 lg:grid-cols-5">
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600">Min Support</span>
              <span className="font-mono font-bold text-blue-700">
                {formatDec(minSupport * 100, 1)}%
              </span>
            </div>
            <input
              type="range"
              min={0.011}
              max={0.04}
              step={0.001}
              value={minSupport}
              onChange={(e) => setMinSupport(parseFloat(e.target.value))}
              className="bi-slider mt-2 w-full"
            />
            <div className="mt-1 flex justify-between text-[10px] text-slate-400">
              <span>1,1%</span>
              <span>Default 1,5%</span>
              <span>4,0%</span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600">Min Confidence</span>
              <span className="font-mono font-bold text-blue-700">
                {Math.round(minConfidence * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.35}
              max={0.9}
              step={0.05}
              value={minConfidence}
              onChange={(e) => setMinConfidence(parseFloat(e.target.value))}
              className="bi-slider mt-2 w-full"
            />
            <div className="mt-1 flex justify-between text-[10px] text-slate-400">
              <span>35%</span>
              <span>Default 50%</span>
              <span>90%</span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600">Min Lift</span>
              <span className="font-mono font-bold text-blue-700">
                {formatDec(minLift, 1)}×
              </span>
            </div>
            <input
              type="range"
              min={1.1}
              max={20}
              step={0.1}
              value={minLift}
              onChange={(e) => setMinLift(parseFloat(e.target.value))}
              className="bi-slider mt-2 w-full"
            />
            <div className="mt-1 flex justify-between text-[10px] text-slate-400">
              <span>1,1×</span>
              <span>Default 1,2×</span>
              <span>20×</span>
            </div>
          </div>

          <div className="flex flex-col justify-center gap-2 text-xs">
            <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={uniquePerItemset}
                onChange={(e) => setUniquePerItemset(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              1 Rule terbaik per itemset
            </label>
            <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={singleOnly}
                onChange={(e) => setSingleOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              Hanya pasangan 1 → 1 item
            </label>
          </div>

          <div className="flex flex-col justify-center">
            <label className="text-xs font-medium text-slate-600">
              Cari Produk di Rules
            </label>
            <div className="relative mt-1.5">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Mis. TEACUP, RETROSPOT..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Navigasi cepat antar panel + ringkasan filter aktif (menempel di atas saat scroll) */}
      <div className="z-20 -mt-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 shadow-sm backdrop-blur lg:sticky lg:top-[68px]">
        <nav className="flex flex-wrap items-center gap-0.5" aria-label="Loncat ke panel">
          {[
            ["sec-peta", "Peta & Peringkat"],
            ["sec-jaringan", "Jaringan"],
            ["sec-simulator", "Simulator"],
            ["sec-dampak", "Dampak Bisnis"],
            ["sec-segmen", "Segmen"],
            ["sec-temporal", "Validasi"],
            ["sec-tabel", "Tabel Rules"],
            ["sec-rekomendasi", "Rekomendasi"],
          ].map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              {label}
            </a>
          ))}
        </nav>
        <button
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1 text-[11px] font-medium tabular-nums text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-100"
          title="Kembali ke panel filter di atas"
        >
          <Filter className="h-3 w-3 text-slate-400" />
          {scope === "UK" ? "UK" : "Semua negara"} · Supp ≥ {formatDec(minSupport * 100, 1)}% · Conf ≥ {Math.round(minConfidence * 100)}% · Lift ≥ {formatDec(minLift, 1)}× · {formatInt(filteredRules.length)} rules
        </button>
      </div>

      {/* Baris 1: 4 KPI Hasil Model MBA */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Jumlah Association Rules"
          value={formatInt(kpiStats.count)}
          sublabel={`${formatInt(kpiStats.uniqueCount)} kombinasi itemset unik`}
          icon={<GitFork className="h-4 w-4" />}
          accent="indigo"
        />
        <KpiCard
          label="Lift Tertinggi"
          value={`${formatDec(kpiStats.maxLift, 1)}×`}
          sublabel="Kekuatan asosiasi dibanding kebetulan"
          icon={<TrendingUp className="h-4 w-4" />}
          accent="emerald"
        />
        <KpiCard
          label="Rata-rata Confidence"
          value={formatPct(kpiStats.avgConf, 1)}
          sublabel="Peluang beli B jika sudah beli A"
          icon={<Sparkles className="h-4 w-4" />}
          accent="blue"
        />
        <KpiCard
          label="Rata-rata Lift"
          value={`${formatDec(kpiStats.avgLift, 2)}×`}
          sublabel="Seluruh rule lolos ambang > 1,0×"
          icon={<Filter className="h-4 w-4" />}
          accent="amber"
        />
      </div>

      {/* Baris 2: Scatter Plot + Top 12 Rules */}
      <div id="sec-peta" className="grid scroll-mt-28 grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:col-span-5">
          <h2 className="text-base font-bold text-slate-900">
            Peta Aturan: Support vs Confidence (warna &amp; ukuran = Lift)
          </h2>
          <p className="text-xs text-slate-500">
            Titik di kanan atas muncul sering &amp; konsisten; titik merah/ungu
            memiliki keterkaitan produk paling kuat.
          </p>
          <div className="mt-2">
            {filteredRules.length > 0 ? (
              <EChart option={scatterOption} height={470} />
            ) : (
              <div className="flex h-[470px] items-center justify-center text-sm text-slate-400">
                Tidak ada aturan yang memenuhi ambang filter saat ini.
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:col-span-7">
          <h2 className="text-base font-bold text-slate-900">
            12 Kombinasi Aturan Asosiasi dengan Lift Tertinggi
          </h2>
          <p className="text-xs text-slate-500">
            Satu rule terkuat per itemset untuk menghindari pengulangan
            bolak-balik. Panjang batang = lift (seberapa kuat dibanding
            kebetulan).
          </p>
          <div className="mt-3">
            <RankedBars
              rows={top12Rows}
              numbered
              columns={2}
              emptyText="Turunkan ambang filter untuk menampilkan peringkat."
              ariaLabel="12 aturan asosiasi dengan lift tertinggi"
            />
          </div>
        </div>
      </div>

      {/* Baris 3: Network Graph / Heatmap + Sensitivitas & Tema */}
      <div id="sec-jaringan" className="grid scroll-mt-28 grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {relationTab === "network"
                  ? "Jaringan Asosiasi Produk (Top 30 Rules 1→1)"
                  : "Matriks Lift Antar Pasangan Produk"}
              </h2>
              <p className="text-xs text-slate-500">
                {relationTab === "network"
                  ? "Klik simpul (node) produk pada grafik untuk melihat rekomendasi bundling-nya di bawah. Scroll/drag untuk zoom & geser."
                  : "Sel kosong menandakan kombinasi pasangan tidak melewati ambang filter."}
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs">
              <button
                onClick={() => setRelationTab("network")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition ${
                  relationTab === "network"
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                <Network className="h-3.5 w-3.5" />
                Network Graph
              </button>
              <button
                onClick={() => setRelationTab("heatmap")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition ${
                  relationTab === "heatmap"
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Heatmap Lift
              </button>
            </div>
          </div>

          <div className="mt-2">
            {relationTab === "network" ? (
              <EChart
                option={networkOption}
                height={600}
                onChartClick={(params: unknown) => {
                  const p = params as { dataType?: string; name?: string };
                  if (p.dataType === "node" && p.name) {
                    setSelectedProduct(p.name);
                  }
                }}
              />
            ) : (
              <EChart option={liftHeatmapOption} height={600} />
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {diagTab === "sensitivity"
                  ? "Sensitivitas Parameter min_support"
                  : "Tema Produk Dominan di Aturan Teratas"}
              </h2>
              <p className="text-xs text-slate-500">
                {diagTab === "sensitivity"
                  ? "Alasan pemilihan 1,5%: menghasilkan 241 itemset ≥2 item tanpa ledakan waktu."
                  : "Kata kunci seri produk yang paling sering membentuk pola pembelian bersama."}
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs">
              <button
                onClick={() => setDiagTab("sensitivity")}
                className={`rounded-lg px-2.5 py-1 font-medium transition ${
                  diagTab === "sensitivity"
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                Sensitivitas
              </button>
              <button
                onClick={() => setDiagTab("themes")}
                className={`rounded-lg px-2.5 py-1 font-medium transition ${
                  diagTab === "themes"
                    ? "bg-white text-purple-700 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                Tema Produk
              </button>
            </div>
          </div>

          <div className="mt-2">
            {diagTab === "sensitivity" ? (
              <EChart option={sensitivityOption} height={380} />
            ) : (
              <RankedBars rows={themeRows} layout="inline" labelWidth={96} color="#7c3aed" ariaLabel="Tema produk dominan" />
            )}
          </div>
        </div>
      </div>

      {/* Baris 4: Simulator Bundling & Rekomendasi "Sering Dibeli Bersama" */}
      <div id="sec-simulator" className="scroll-mt-28 rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/60 via-white to-blue-50/50 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
              <PackageCheck className="h-3.5 w-3.5" />
              SIMULATOR BUNDLING &amp; CROSS-SELLING
            </span>
            <h2 className="mt-1.5 text-lg font-bold text-slate-900">
              Rekomendasi &ldquo;Sering Dibeli Bersama&rdquo; per Produk
            </h2>
            <p className="text-xs text-slate-600">
              Pilih produk pemicu (atau klik node di Network Graph) untuk melihat
              paket bundling dan peluang cross-selling terbaik.
            </p>
          </div>

          <div className="w-full md:w-96">
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Produk Dipilih ({formatInt(availableProducts.length)} produk aktif)
            </label>
            <select
              value={effectiveSelectedProduct}
              onChange={(e) => setSelectedProduct(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-xs outline-none focus:border-emerald-500"
            >
              {availableProducts.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        {effectiveSelectedProduct && (
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Ringkasan Produk Pemicu */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Produk Pemicu (Antecedent)
              </div>
              <div className="mt-1.5 text-base font-bold text-slate-900">
                {effectiveSelectedProduct}
              </div>
              {selectedMeta && (
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <div className="text-slate-500">Muncul di Transaksi</div>
                    <div className="mt-0.5 font-bold text-slate-900 tabular-nums">
                      {formatInt(selectedMeta.invoices)} invoice
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <div className="text-slate-500">Harga Rata-rata</div>
                    <div className="mt-0.5 font-bold text-slate-900 tabular-nums">
                      {formatGBPExact(selectedMeta.avg_price)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <div className="text-slate-500">Total Unit Terjual</div>
                    <div className="mt-0.5 font-bold text-slate-900 tabular-nums">
                      {formatInt(selectedMeta.units)} pcs
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <div className="text-slate-500">Total Omzet</div>
                    <div className="mt-0.5 font-bold text-emerald-700 tabular-nums">
                      £{formatInt(selectedMeta.revenue)}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Daftar Rekomendasi Pasangan */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-8">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Rekomendasi Pasangan Bundling (Consequent)
              </div>

              {productBundles.asTrigger.length > 0 ? (
                <div className="mt-2.5 space-y-2.5">
                  {productBundles.asTrigger.map((r) => {
                    const consPrices = r.consequents.reduce(
                      (s, c) =>
                        s + (activePayload.item_stats[c]?.avg_price ?? 0),
                      0
                    );
                    const totalBundlePrice =
                      (selectedMeta?.avg_price ?? 0) + consPrices;
                    return (
                      <div
                        key={r.id}
                        className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            <span>{r.cons_str}</span>
                          </div>
                          <p className="mt-1 text-xs text-slate-600">
                            Jika pelanggan membeli produk ini,{" "}
                            <strong className="text-emerald-700">
                              {formatPct(r.confidence, 0)}
                            </strong>{" "}
                            di antaranya juga membeli pasangan di atas (
                            <strong>{formatDec(r.lift, 1)}×</strong> lebih kuat
                            dari kebetulan).
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2 text-xs tabular-nums">
                          <span className="rounded-lg bg-emerald-100 px-2 py-1 font-bold text-emerald-800">
                            Lift {formatDec(r.lift, 1)}×
                          </span>
                          <span className="rounded-lg bg-blue-100 px-2 py-1 font-semibold text-blue-800">
                            Conf {formatPct(r.confidence, 0)}
                          </span>
                          {totalBundlePrice > 0 && (
                            <span className="rounded-lg bg-white px-2 py-1 font-medium text-slate-700 ring-1 ring-slate-200">
                              Est. Paket {formatGBPExact(totalBundlePrice)}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-3 rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500">
                  Produk ini lebih sering muncul sebagai <em>consequent</em>{" "}
                  (produk yang dibeli setelah membeli item lain).
                  {productBundles.asTarget.length > 0 && (
                    <div className="mt-2 space-y-1">
                      <span className="font-semibold text-slate-700">
                        Produk pemicunya:
                      </span>
                      {productBundles.asTarget.map((r) => (
                        <div key={r.id}>
                          • <strong>{r.ant_str}</strong> → Confidence{" "}
                          {formatPct(r.confidence, 0)}, Lift{" "}
                          {formatDec(r.lift, 1)}×
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Baris 5a: Dampak bisnis (kuantifikasi rekomendasi) */}
      <section id="sec-dampak" className="scroll-mt-28">
        <BusinessImpactPanel
          rules={filteredRules}
          payload={activePayload}
          periodMonths={periodMonths}
          scopeLabel={scope === "UK" ? "United Kingdom" : "Semua Negara"}
        />
      </section>

      {/* Baris 5b: Perbandingan segmen (musim & wilayah) */}
      <section id="sec-segmen" className="scroll-mt-28">
        <SegmentComparisonPanel
          rulesUk={rulesUk}
          segments={segments}
          minSupport={minSupport}
          minConfidence={minConfidence}
          minLift={minLift}
        />
      </section>

      {/* Baris 5c: Validasi temporal (train 2010 -> test 2011) */}
      <section id="sec-temporal" className="scroll-mt-28">
        <TemporalValidationPanel
          data={temporal}
          minSupport={minSupport}
          minConfidence={minConfidence}
          minLift={minLift}
        />
      </section>

      {/* Baris 5: Tabel Aturan Asosiasi Lengkap */}
      <div id="sec-tabel" className="scroll-mt-28 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Tabel Aturan Asosiasi (Association Rules)
            </h2>
            <p className="text-xs text-slate-500">
              Menampilkan {formatInt(filteredRules.length)} aturan yang lolos
              ambang filter. Klik header kolom metrik untuk mengurutkan.
            </p>
          </div>
          <button
            onClick={handleExportCsv}
            disabled={filteredRules.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh CSV ({formatInt(filteredRules.length)} rules)
          </button>
        </div>

        <div className="mt-3 max-h-[420px] overflow-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-slate-100 text-[11px] uppercase text-slate-600">
              <tr>
                <th className="px-3 py-2.5 font-semibold">#</th>
                <th className="px-3 py-2.5 font-semibold">
                  Antecedent (Jika membeli)
                </th>
                <th className="px-3 py-2.5 font-semibold">
                  Consequent (Maka membeli)
                </th>
                {(
                  [
                    ["support", "Support"],
                    ["confidence", "Confidence"],
                    ["lift", "Lift"],
                    ["leverage", "Leverage"],
                    ["conviction", "Conviction"],
                  ] as [SortField, string][]
                ).map(([field, label]) => (
                  <th
                    key={field}
                    onClick={() => handleSort(field)}
                    className="cursor-pointer select-none px-3 py-2.5 text-right font-semibold hover:text-blue-700"
                  >
                    {label}
                    {sortField === field ? (sortAsc ? " ↑" : " ↓") : ""}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRules.slice(0, 150).map((r, i) => (
                <tr
                  key={r.id}
                  onClick={() => setSelectedProduct(r.antecedents[0])}
                  className="cursor-pointer transition hover:bg-blue-50/50"
                  title="Klik untuk simulasi bundling produk ini"
                >
                  <td className="px-3 py-2.5 text-slate-400 tabular-nums">
                    {i + 1}
                  </td>
                  <td className="px-3 py-2.5 font-medium text-slate-800">
                    {r.ant_str}
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-blue-800">
                    {r.cons_str}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                    {formatPct(r.support, 2)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums font-medium text-slate-800">
                    {formatPct(r.confidence, 1)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    <span
                      className={`inline-block rounded-md px-2 py-0.5 font-bold ${
                        r.lift >= 15
                          ? "bg-emerald-100 text-emerald-800"
                          : r.lift >= 8
                            ? "bg-blue-100 text-blue-800"
                            : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {formatDec(r.lift, 2)}×
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                    {formatDec(r.leverage, 4)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                    {formatDec(r.conviction, 2)}
                  </td>
                </tr>
              ))}
              {filteredRules.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-slate-400"
                  >
                    Tidak ada aturan yang cocok dengan filter. Coba turunkan
                    Min Support / Confidence / Lift.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {filteredRules.length > 150 && (
          <p className="mt-2 text-[11px] text-slate-500">
            Menampilkan 150 aturan teratas pada tabel. Gunakan pencarian atau
            tombol Unduh CSV untuk melihat seluruh {formatInt(filteredRules.length)}{" "}
            aturan.
          </p>
        )}
      </div>

      {/* Baris 6: Rekomendasi Tindakan Bisnis */}
      <div id="sec-rekomendasi" className="scroll-mt-28 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <h2 className="text-base font-bold text-slate-900">
          Rekomendasi Keputusan &amp; Strategi Bisnis
        </h2>
        <p className="text-xs text-slate-500">
          Aksi konkret yang dapat langsung dijalankan berdasarkan temuan aturan
          asosiasi dan pola musiman.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: <PackageCheck className="h-4 w-4 text-emerald-600" />,
              title: "1. Bundling Produk Satu Seri",
              body: "Pasangan dengan lift sangat tinggi (mis. seri Spotty Paper Plates & Cups atau Regency Teacup & Saucer) dijual dalam paket set harga hemat untuk menaikkan nilai keranjang. Estimasi dampak dan urutan prioritasnya ada di panel Dampak Bisnis.",
            },
            {
              icon: <Sparkles className="h-4 w-4 text-blue-600" />,
              title: '2. Widget "Sering Dibeli Bersama"',
              body: "Tampilkan produk consequent otomatis di halaman produk antecedent dan halaman checkout untuk aturan dengan confidence > 60%.",
            },
            {
              icon: <Layers className="h-4 w-4 text-indigo-600" />,
              title: "3. Penataan Katalog & Etalase",
              body: "Kelompokkan seri Lunch Bag (Charlotte, Suki, Retrospot) dan perlengkapan pesta dalam halaman katalog berdekatan agar pembeli grosir mudah melengkapi pesanan.",
            },
            {
              icon: <Tag className="h-4 w-4 text-amber-600" />,
              title: "4. Promosi Silang Produk Anchor",
              body: "Gunakan produk ber-support tinggi seperti White Hanging Heart T-Light Holder sebagai penarik trafik, lalu beri diskon ringan pada produk pasangannya.",
            },
            {
              icon: <Boxes className="h-4 w-4 text-rose-600" />,
              title: "5. Manajemen Stok Terkoordinasi",
              body: "Pastikan stok pasangan dengan lift > 10× dijaga bersama. Kekosongan satu varian (mis. piring kertas) berisiko langsung menurunkan penjualan gelas pasangannya.",
            },
            {
              icon: <Megaphone className="h-4 w-4 text-purple-600" />,
              title: "6. Kampanye Musiman Awal Q3–Q4",
              body: "Karena penjualan memuncak pada Oktober–November menjelang Natal, paket bundling musiman (mis. Wooden Star & Heart Christmas) perlu disiapkan sejak kuartal ketiga. Bukti: panel Perbandingan Segmen menunjukkan pola yang hanya kuat di Q4.",
            },
          ].map((card) => (
            <div
              key={card.title}
              className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4"
            >
              <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
                {card.icon}
                <span>{card.title}</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                {card.body}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
