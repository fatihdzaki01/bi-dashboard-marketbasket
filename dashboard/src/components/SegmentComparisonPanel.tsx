"use client";

import { useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import { GitCompareArrows, Info, Snowflake, Globe2 } from "lucide-react";
import { EChart } from "./EChart";
import { KpiCard } from "./KpiCard";
import { RankedBars, type RankedRow } from "./RankedBars";
import type { RulesPayload, SegmentPayload, SegmentRule, SegmentsData } from "@/lib/types";
import { formatDec, formatInt, formatPct } from "@/lib/format";

interface SegmentComparisonPanelProps {
  rulesUk: RulesPayload;
  segments: SegmentsData;
  minSupport: number;
  minConfidence: number;
  minLift: number;
}

type CompareView = "season" | "region";

interface Side {
  label: string;
  short: string;
  nTx: number;
  rules: SegmentRule[];
}

interface Pair {
  key: string;
  names: [string, string];
  support: number;
  confidence: number;
  lift: number;
  direction: string;
  /** lolos ambang slider pada segmen ini */
  pass: boolean;
}

const THEME_RE = /CHRISTMAS|XMAS|ADVENT|SANTA|SNOW|REINDEER|NATIVITY/;

/** Gabungkan rule 1→1 menjadi pasangan tak berarah (lift simetris). */
function buildPairs(
  rules: SegmentRule[],
  thr: { s: number; cf: number; l: number }
): Map<string, Pair> {
  const map = new Map<string, Pair>();
  for (const r of rules) {
    if (r.a.length !== 1 || r.c.length !== 1) continue;
    const [x, y] = [r.a[0], r.c[0]];
    const names: [string, string] = x < y ? [x, y] : [y, x];
    const key = names.join("||");
    const pass = r.s >= thr.s && r.cf >= thr.cf && r.l >= thr.l;
    const cand: Pair = {
      key,
      names,
      support: r.s,
      confidence: r.cf,
      lift: r.l,
      direction: `${x} → ${y}`,
      pass,
    };
    const prev = map.get(key);
    // utamakan arah yang lolos ambang, lalu confidence tertinggi
    if (
      !prev ||
      (cand.pass && !prev.pass) ||
      (cand.pass === prev.pass && cand.confidence > prev.confidence)
    ) {
      map.set(key, cand);
    }
  }
  return map;
}

function sideFromSegment(seg: SegmentPayload, short: string): Side {
  return {
    label: seg.label,
    short,
    nTx: seg.n_transactions_multi,
    rules: seg.rules,
  };
}

export function SegmentComparisonPanel({
  rulesUk,
  segments,
  minSupport,
  minConfidence,
  minLift,
}: SegmentComparisonPanelProps) {
  const [view, setView] = useState<CompareView>("season");

  const [sideA, sideB] = useMemo<[Side, Side]>(() => {
    if (view === "season") {
      return [
        sideFromSegment(segments.UK_Q4, "Q4 (Okt–Des)"),
        sideFromSegment(segments.UK_NONQ4, "Jan–Sep"),
      ];
    }
    const ukSide: Side = {
      label: "United Kingdom",
      short: "United Kingdom",
      nTx: rulesUk.n_transactions_multi,
      rules: rulesUk.rules.map((r) => ({
        a: r.antecedents,
        c: r.consequents,
        s: r.support,
        cf: r.confidence,
        l: r.lift,
      })),
    };
    return [ukSide, sideFromSegment(segments.NON_UK, "Non-UK")];
  }, [view, segments, rulesUk]);

  const result = useMemo(() => {
    const thr = { s: minSupport, cf: minConfidence, l: minLift };
    const pa = buildPairs(sideA.rules, thr);
    const pb = buildPairs(sideB.rules, thr);

    const shared: { a: Pair; b: Pair }[] = [];
    const onlyA: Pair[] = [];
    const onlyB: Pair[] = [];
    for (const [key, a] of pa) {
      if (!a.pass) continue;
      const b = pb.get(key);
      if (b?.pass) shared.push({ a, b });
      else onlyA.push(a);
    }
    for (const [key, b] of pb) {
      if (!b.pass) continue;
      if (!pa.get(key)?.pass) onlyB.push(b);
    }
    onlyA.sort((x, y) => y.lift - x.lift);
    onlyB.sort((x, y) => y.lift - x.lift);
    shared.sort((x, y) => y.a.lift + y.b.lift - (x.a.lift + x.b.lift));

    const totalA = shared.length + onlyA.length;
    const totalB = shared.length + onlyB.length;
    const union = shared.length + onlyA.length + onlyB.length;
    return {
      pa,
      pb,
      shared,
      onlyA,
      onlyB,
      totalA,
      totalB,
      overlap: union > 0 ? shared.length / union : 0,
    };
  }, [sideA, sideB, minSupport, minConfidence, minLift]);

  const themeCount = useMemo(() => {
    const count = (list: Pair[]) =>
      list.filter((p) => p.names.some((n) => THEME_RE.test(n))).length;
    return { a: count(result.onlyA), b: count(result.onlyB) };
  }, [result.onlyA, result.onlyB]);

  const scatterOption = useMemo<EChartsOption>(() => {
    const maxLift = Math.max(
      5,
      ...result.shared.map((p) => Math.max(p.a.lift, p.b.lift))
    );
    const axisMax = Math.ceil(maxLift / 5) * 5;
    return {
      tooltip: {
        backgroundColor: "#0f172a",
        borderWidth: 0,
        textStyle: { color: "#f8fafc", fontSize: 12 },
        formatter: (p: unknown) => {
          const idx = (p as { dataIndex: number; seriesType: string }).dataIndex;
          const item = result.shared[idx];
          if (!item) return "";
          return `
            <div style="font-weight:600;max-width:300px;white-space:normal">${item.a.names[0]} ↔ ${item.a.names[1]}</div>
            <div style="margin-top:4px">Lift ${sideA.short}: <b>${formatDec(item.a.lift, 2)}×</b></div>
            <div>Lift ${sideB.short}: <b>${formatDec(item.b.lift, 2)}×</b></div>
          `;
        },
      },
      grid: { left: 52, right: 20, top: 16, bottom: 44 },
      xAxis: {
        type: "value",
        min: 0,
        max: axisMax,
        name: `Lift · ${sideA.short}`,
        nameLocation: "middle",
        nameGap: 28,
        nameTextStyle: { color: "#64748b", fontSize: 11 },
        axisLabel: { color: "#64748b", fontSize: 11 },
        splitLine: { lineStyle: { color: "#f1f5f9" } },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: axisMax,
        name: `Lift · ${sideB.short}`,
        nameTextStyle: { color: "#64748b", fontSize: 11 },
        axisLabel: { color: "#64748b", fontSize: 11 },
        splitLine: { lineStyle: { color: "#f1f5f9" } },
      },
      series: [
        {
          type: "scatter",
          symbolSize: 11,
          itemStyle: { color: "#7c3aed", opacity: 0.8, borderColor: "#fff", borderWidth: 1 },
          data: result.shared.map((p) => [p.a.lift, p.b.lift]),
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: "#94a3b8", type: "dashed" },
            label: { show: false },
            data: [[{ coord: [0, 0] }, { coord: [axisMax, axisMax] }]],
          },
        },
      ],
    };
  }, [result.shared, sideA.short, sideB.short]);

  const countRows = useMemo<RankedRow[]>(
    () => [
      { key: "a", label: `Khas ${sideA.short}`, value: result.onlyA.length, valueLabel: formatInt(result.onlyA.length), color: "#2563eb" },
      { key: "s", label: "Muncul di keduanya", value: result.shared.length, valueLabel: formatInt(result.shared.length), color: "#7c3aed" },
      { key: "b", label: `Khas ${sideB.short}`, value: result.onlyB.length, valueLabel: formatInt(result.onlyB.length), color: "#d97706" },
    ],
    [result.onlyA.length, result.onlyB.length, result.shared.length, sideA.short, sideB.short]
  );

  const renderExclusive = (
    title: string,
    list: Pair[],
    other: Map<string, Pair>,
    otherShort: string,
    tone: "blue" | "amber"
  ) => (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <h4
          className={`text-sm font-bold ${
            tone === "blue" ? "text-blue-800" : "text-amber-800"
          }`}
        >
          {title}
        </h4>
        <span className="text-[11px] text-slate-500">
          {formatInt(list.length)} pola
        </span>
      </div>
      {list.length === 0 ? (
        <p className="mt-2 text-xs text-slate-400">
          Tidak ada pola khas pada ambang saat ini.
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {list.slice(0, 6).map((p) => {
            const o = other.get(p.key);
            return (
              <li
                key={p.key}
                className="rounded-lg bg-slate-50 px-3 py-2 text-xs"
              >
                <div className="font-medium text-slate-800">
                  {p.names[0]}
                </div>
                <div className="font-medium text-slate-800">
                  + {p.names[1]}
                </div>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] tabular-nums text-slate-500">
                  <span>
                    Lift <b className="text-slate-800">{formatDec(p.lift, 1)}×</b>
                  </span>
                  <span>
                    Conf <b className="text-slate-800">{formatPct(p.confidence, 0)}</b>
                  </span>
                  <span>
                    Supp <b className="text-slate-800">{formatPct(p.support, 2)}</b>
                  </span>
                  <span className="text-slate-400">
                    di {otherShort}:{" "}
                    {o ? `lift ${formatDec(o.lift, 1)}× (di bawah ambang)` : "tidak muncul"}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  const headline =
    view === "season"
      ? result.onlyA.length > 0
        ? `${formatInt(result.onlyA.length)} pola hanya kuat di ${sideA.short}${
            themeCount.a > 0
              ? `, ${formatInt(themeCount.a)} di antaranya bertema Natal`
              : ""
          }. ${
            result.onlyA.length > result.onlyB.length
              ? "Kuartal 4 memunculkan lebih banyak pola pembelian bersama (musim hadiah), sehingga paket bundling musiman perlu disiapkan sebelum Oktober."
              : "Pola belanja relatif stabil sepanjang tahun."
          }`
        : "Tidak ada pola yang khas di Q4 pada ambang saat ini."
      : `${formatPct(result.overlap, 0)} pola gabungan muncul di UK maupun Non-UK. ${
          result.onlyB.length > 0
            ? `${formatInt(result.onlyB.length)} pola hanya kuat di Non-UK sehingga rekomendasi bundling sebaiknya tidak disamaratakan antar wilayah.`
            : "Pola Non-UK sebagian besar sama dengan UK."
        }`;

  return (
    <div className="rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50/50 via-white to-blue-50/40 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-semibold text-violet-800">
            <GitCompareArrows className="h-3.5 w-3.5" />
            PERBANDINGAN SEGMEN
          </span>
          <h2 className="mt-1.5 text-lg font-bold text-slate-900">
            Apakah Pola Belanja Berbeda antar Musim &amp; Wilayah?
          </h2>
          <p className="max-w-3xl text-xs text-slate-600">
            Rules dihitung ulang terpisah untuk tiap segmen (FP-Growth,
            ambang dasar sama), lalu dibandingkan memakai slider Min Support /
            Confidence / Lift di atas. Pasangan 1 → 1 produk digabung tanpa
            arah (lift bersifat simetris).
          </p>
        </div>
        <div className="inline-flex shrink-0 rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs">
          <button
            onClick={() => setView("season")}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-medium transition ${
              view === "season"
                ? "bg-white text-violet-700 shadow-xs"
                : "text-slate-600"
            }`}
          >
            <Snowflake className="h-3.5 w-3.5" />
            UK: Q4 vs Jan–Sep
          </button>
          <button
            onClick={() => setView("region")}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-medium transition ${
              view === "region"
                ? "bg-white text-violet-700 shadow-xs"
                : "text-slate-600"
            }`}
          >
            <Globe2 className="h-3.5 w-3.5" />
            UK vs Non-UK
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label={`Pola ${sideA.short}`}
          value={formatInt(result.totalA)}
          sublabel={`${formatInt(sideA.nTx)} invoice multi-item`}
          icon={<GitCompareArrows className="h-4 w-4" />}
          accent="blue"
        />
        <KpiCard
          label={`Pola ${sideB.short}`}
          value={formatInt(result.totalB)}
          sublabel={`${formatInt(sideB.nTx)} invoice multi-item`}
          icon={<GitCompareArrows className="h-4 w-4" />}
          accent="amber"
        />
        <KpiCard
          label="Pola di Keduanya"
          value={formatInt(result.shared.length)}
          sublabel="konsisten lintas segmen"
          icon={<GitCompareArrows className="h-4 w-4" />}
          accent="indigo"
        />
        <KpiCard
          label="Tumpang Tindih"
          value={formatPct(result.overlap, 0)}
          sublabel="irisan ÷ gabungan pola (Jaccard)"
          icon={<GitCompareArrows className="h-4 w-4" />}
          accent="emerald"
        />
      </div>

      <div className="mt-4 rounded-xl border border-violet-200 bg-violet-50/70 p-3 text-xs leading-relaxed text-violet-950">
        <strong>Temuan:</strong> {headline}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-4">
          <h3 className="text-sm font-bold text-slate-900">
            Sebaran Pola per Segmen
          </h3>
          <div className="mt-1">
            <RankedBars rows={countRows} layout="inline" labelWidth={118} />
          </div>
          <h3 className="mt-3 text-sm font-bold text-slate-900">
            Lift Pola yang Muncul di Keduanya
          </h3>
          <p className="text-[11px] text-slate-500">
            Titik di sekitar garis putus-putus = kekuatan asosiasi sama di
            kedua segmen.
          </p>
          {result.shared.length > 0 ? (
            <EChart option={scatterOption} height={260} />
          ) : (
            <div className="flex h-[260px] items-center justify-center text-xs text-slate-400">
              Belum ada pola bersama pada ambang ini.
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:col-span-8 md:grid-cols-2">
          {renderExclusive(
            `Pola khas ${sideA.label}`,
            result.onlyA,
            result.pb,
            sideB.short,
            "blue"
          )}
          {renderExclusive(
            `Pola khas ${sideB.label}`,
            result.onlyB,
            result.pa,
            sideA.short,
            "amber"
          )}
        </div>
      </div>

      <div className="mt-3 flex items-start gap-2 rounded-xl bg-slate-100/80 p-3 text-[11px] leading-relaxed text-slate-600">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
        <p>
          &ldquo;Khas&rdquo; berarti lolos ambang pada satu segmen tetapi tidak
          pada segmen lainnya; polanya mungkin tetap ada di segmen lain dengan
          nilai di bawah ambang atau tidak muncul sama sekali (ditampilkan pada
          tiap kartu). Support dihitung relatif terhadap jumlah invoice
          segmen, sehingga produk non-musiman bisa &ldquo;tenggelam&rdquo; di Q4
          ketika keranjang dipenuhi produk Natal. Segmen yang lebih kecil juga
          lebih mudah berfluktuasi, jadi baca selisih kecil dengan hati-hati.
        </p>
      </div>
    </div>
  );
}
