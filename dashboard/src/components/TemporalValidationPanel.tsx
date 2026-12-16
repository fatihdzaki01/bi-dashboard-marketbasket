"use client";

import { useMemo } from "react";
import type { EChartsOption } from "echarts";
import { CalendarClock, CheckCircle2, Info, ShieldCheck, Target, TrendingDown } from "lucide-react";
import { EChart } from "./EChart";
import { KpiCard } from "./KpiCard";
import { RankedBars, type RankedRow } from "./RankedBars";
import type { TemporalData, TemporalRule } from "@/lib/types";
import { formatDec, formatInt, formatMonth, formatPct } from "@/lib/format";

interface TemporalValidationPanelProps {
  data: TemporalData;
  minSupport: number;
  minConfidence: number;
  minLift: number;
}

const THEME_RE = /CHRISTMAS|XMAS|ADVENT|SANTA|SNOW|REINDEER|NATIVITY/;

const ruleKey = (a: string[], c: string[]) => `${[...a].sort().join("+")}=>${[...c].sort().join("+")}`;
const ruleLabel = (r: TemporalRule) => `${r.a.join(" + ")} → ${r.c.join(" + ")}`;

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0;
}

interface Evaluated extends TemporalRule {
  /** lolos ambang penuh (confidence & lift) pada data uji */
  held: boolean;
  seasonal: boolean;
}

export function TemporalValidationPanel({
  data,
  minSupport,
  minConfidence,
  minLift,
}: TemporalValidationPanelProps) {
  const ev = useMemo(() => {
    // Rules yang "ditemukan" pada periode latih memakai ambang slider
    const selected: Evaluated[] = data.rules
      .filter((r) => r.s >= minSupport && r.cf >= minConfidence && r.l >= minLift)
      .map((r) => ({
        ...r,
        held: r.tcf !== null && r.tl !== null && r.tcf >= minConfidence && r.tl >= minLift,
        seasonal: [...r.a, ...r.c].some((n) => THEME_RE.test(n)),
      }));

    const n = selected.length;
    const held = selected.filter((r) => r.held).length;
    const dirHeld = selected.filter((r) => r.tl !== null && r.tl > 1).length;
    const confTrain = mean(selected.map((r) => r.cf));
    const confTest = mean(selected.filter((r) => r.tcf !== null).map((r) => r.tcf as number));
    const liftRatios = selected
      .filter((r) => r.tl !== null)
      .map((r) => (r.tl as number) / r.l)
      .sort((a, b) => a - b);
    const medLiftRatio = liftRatios.length ? liftRatios[Math.floor(liftRatios.length / 2)] : 0;

    // Cakupan: rules yang lolos ambang pada data uji, berapa yang sudah ditemukan pada data latih?
    const trainKeys = new Set(selected.map((r) => ruleKey(r.a, r.c)));
    const testPassing = data.test_rules.filter(
      (r) => r.s >= minSupport && r.cf >= minConfidence && r.l >= minLift
    );
    const missed = testPassing.filter((r) => !trainKeys.has(ruleKey(r.a, r.c)));
    const covered = testPassing.length - missed.length;
    const missedNew = missed.filter((r) => r.new).length;

    const tier = (lo: number, hi: number) => {
      const g = selected.filter((r) => r.l >= lo && r.l < hi);
      return { n: g.length, held: g.filter((r) => r.held).length };
    };
    const tiers = [
      { label: "Lift < 8×", ...tier(0, 8) },
      { label: "Lift 8–15×", ...tier(8, 15) },
      { label: "Lift ≥ 15×", ...tier(15, Infinity) },
    ];
    const seas = selected.filter((r) => r.seasonal);
    const non = selected.filter((r) => !r.seasonal);
    const groups = [
      ...tiers,
      { label: "Bertema Natal", n: seas.length, held: seas.filter((r) => r.held).length },
      { label: "Non-Natal", n: non.length, held: non.filter((r) => r.held).length },
    ];

    const drops = [...selected]
      .filter((r) => r.tcf !== null)
      .sort((a, b) => b.cf - (b.tcf as number) - (a.cf - (a.tcf as number)))
      .slice(0, 5);
    const stable = selected
      .filter((r) => r.held)
      .sort((a, b) => (b.tl as number) - (a.tl as number))
      .slice(0, 5);

    return {
      selected,
      n,
      held,
      dirHeld,
      confTrain,
      confTest,
      medLiftRatio,
      testPassing: testPassing.length,
      covered,
      missedNew,
      groups,
      drops,
      stable,
      seasonal: { n: seas.length, held: seas.filter((r) => r.held).length },
      nonSeasonal: { n: non.length, held: non.filter((r) => r.held).length },
    };
  }, [data, minSupport, minConfidence, minLift]);

  const scatterOption = useMemo<EChartsOption>(() => {
    const pts = ev.selected.filter((r) => r.tcf !== null);
    const mk = (held: boolean) =>
      pts.filter((r) => r.held === held).map((r) => ({ value: [r.cf, r.tcf as number], rule: ruleLabel(r), tl: r.tl, l: r.l }));
    return {
      tooltip: {
        backgroundColor: "#0f172a",
        borderWidth: 0,
        textStyle: { color: "#f8fafc", fontSize: 12 },
        formatter: (p: unknown) => {
          const d = (p as { data: { value: number[]; rule: string; tl: number | null; l: number } }).data;
          return `
            <div style="font-weight:600;max-width:300px;white-space:normal">${d.rule}</div>
            <div style="margin-top:4px">Confidence latih: <b>${formatPct(d.value[0], 0)}</b> → uji: <b>${formatPct(d.value[1], 0)}</b></div>
            <div>Lift latih: <b>${formatDec(d.l, 1)}×</b> → uji: <b>${d.tl === null ? "-" : formatDec(d.tl, 1) + "×"}</b></div>
          `;
        },
      },
      legend: { top: 0, right: 8, textStyle: { color: "#475569", fontSize: 11 } },
      grid: { left: 52, right: 20, top: 34, bottom: 44 },
      xAxis: {
        type: "value",
        min: 0.3,
        max: 1,
        name: "Confidence · data latih",
        nameLocation: "middle",
        nameGap: 28,
        nameTextStyle: { color: "#64748b", fontSize: 11 },
        axisLabel: { color: "#64748b", fontSize: 11, formatter: (v: number) => `${Math.round(v * 100)}%` },
        splitLine: { lineStyle: { color: "#f1f5f9" } },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: 1,
        name: "Confidence · data uji",
        nameTextStyle: { color: "#64748b", fontSize: 11 },
        axisLabel: { color: "#64748b", fontSize: 11, formatter: (v: number) => `${Math.round(v * 100)}%` },
        splitLine: { lineStyle: { color: "#f1f5f9" } },
      },
      series: [
        {
          name: "Bertahan di data uji",
          type: "scatter",
          symbolSize: 9,
          itemStyle: { color: "#059669", opacity: 0.8, borderColor: "#fff", borderWidth: 1 },
          data: mk(true),
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: "#94a3b8", type: "dashed" },
            label: { show: false },
            data: [
              [{ coord: [0.3, 0.3] }, { coord: [1, 1] }],
              { yAxis: minConfidence, lineStyle: { color: "#f59e0b", type: "dotted" } },
            ],
          },
        },
        {
          name: "Tidak bertahan",
          type: "scatter",
          symbolSize: 9,
          itemStyle: { color: "#e11d48", opacity: 0.85, borderColor: "#fff", borderWidth: 1 },
          data: mk(false),
        },
      ],
    };
  }, [ev.selected, minConfidence]);

  const groupRows = useMemo<RankedRow[]>(
    () =>
      ev.groups
        .filter((g) => g.n >= 10) // kelompok n<10 disembunyikan (tidak representatif)
        .map((g) => ({
          key: g.label,
          label: g.label,
          meta: `${formatInt(g.held)} dari ${formatInt(g.n)} rules`,
          value: g.n > 0 ? (g.held / g.n) * 100 : 0,
          valueLabel: `${g.n > 0 ? Math.round((g.held / g.n) * 100) : 0}%`,
          color: g.label.startsWith("Lift") ? "#2563eb" : "#7c3aed",
        })),
    [ev.groups]
  );

  const retention = ev.n > 0 ? ev.held / ev.n : 0;
  const coverage = ev.testPassing > 0 ? ev.covered / ev.testPassing : 0;

  const finding =
    ev.n === 0
      ? "Tidak ada rule yang lolos ambang pada data latih. Turunkan slider Min Support / Confidence / Lift."
      : `${formatPct(retention, 0)} rules dari data latih (${formatInt(ev.held)} dari ${formatInt(ev.n)}) tetap memenuhi ambang confidence dan lift pada transaksi 2011 yang belum pernah dilihat model, dan ${formatPct(ev.dirHeld / ev.n, 0)} masih berasosiasi positif (lift > 1). Rata-rata confidence turun dari ${formatPct(ev.confTrain, 1)} ke ${formatPct(ev.confTest, 1)}, wajar karena rules dipilih dari nilai tertinggi pada data latih (regression to the mean).${
          ev.seasonal.n >= 10 && ev.nonSeasonal.n >= 10
            ? ` Rules bertema Natal bertahan ${formatPct(ev.seasonal.held / ev.seasonal.n, 0)} (n=${ev.seasonal.n}) vs ${formatPct(ev.nonSeasonal.held / ev.nonSeasonal.n, 0)} untuk non-Natal (n=${ev.nonSeasonal.n}).`
            : ""
        }${
          ev.testPassing > 0
            ? ` Sebaliknya, hanya ${formatPct(coverage, 0)} rules yang kuat di 2011 sudah ditemukan pada data latih; dari ${formatInt(ev.testPassing - ev.covered)} yang terlewat, ${formatInt(ev.missedNew)} melibatkan produk baru dan sisanya kombinasi produk lama yang baru menguat atau berada dekat ambang. Artinya rules perlu diperbarui berkala (mis. per kuartal), bukan dipakai statis.`
            : ""
        }`;

  return (
    <div className="rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50/60 via-white to-emerald-50/40 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
          <ShieldCheck className="h-3.5 w-3.5" />
          VALIDASI TEMPORAL (OUT-OF-SAMPLE)
        </span>
        <h2 className="mt-1.5 text-lg font-bold text-slate-900">
          Apakah Rules Masih Berlaku pada Data yang Belum Dilihat?
        </h2>
        <p className="max-w-3xl text-xs text-slate-600">
          Rules United Kingdom ditambang hanya dari{" "}
          <strong>
            {formatMonth(data.train.range[0].slice(0, 7))} –{" "}
            {formatMonth(data.train.range[1].slice(0, 7))}
          </strong>{" "}
          ({formatInt(data.train.n_transactions_multi)} invoice multi-item),
          lalu confidence dan lift tiap rule dihitung ulang pada{" "}
          <strong>
            {formatMonth(data.test.range[0].slice(0, 7))} –{" "}
            {formatMonth(data.test.range[1].slice(0, 7))}
          </strong>{" "}
          ({formatInt(data.test.n_transactions_multi)} invoice). Rule
          &ldquo;bertahan&rdquo; bila pada data uji tetap lolos Min Confidence
          dan Min Lift pada slider di atas. Panel ini selalu memakai data UK.
        </p>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Rules Bertahan di Data Uji"
          value={formatPct(retention, 0)}
          sublabel={`${formatInt(ev.held)} dari ${formatInt(ev.n)} rules latih`}
          icon={<CheckCircle2 className="h-4 w-4" />}
          accent="emerald"
        />
        <KpiCard
          label="Confidence Latih → Uji"
          value={`${formatPct(ev.confTrain, 0)} → ${formatPct(ev.confTest, 0)}`}
          sublabel="rata-rata seluruh rules terpilih"
          icon={<TrendingDown className="h-4 w-4" />}
          accent="amber"
        />
        <KpiCard
          label="Median Rasio Lift Uji/Latih"
          value={`${formatDec(ev.medLiftRatio, 2)}×`}
          sublabel="1,00× = kekuatan asosiasi sama persis"
          icon={<Target className="h-4 w-4" />}
          accent="blue"
        />
        <KpiCard
          label="Cakupan Pola 2011"
          value={formatPct(coverage, 0)}
          sublabel={`${formatInt(ev.covered)} dari ${formatInt(ev.testPassing)} rules 2011 sudah ada di data latih (${formatInt(ev.missedNew)} terlewat karena produk baru)`}
          icon={<CalendarClock className="h-4 w-4" />}
          accent="indigo"
        />
      </div>

      <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50/70 p-3 text-xs leading-relaxed text-teal-950">
        <strong>Temuan:</strong> {finding}
      </div>

      {ev.n > 0 && (
        <>
          <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-7">
              <h3 className="text-sm font-bold text-slate-900">
                Confidence Latih vs Uji per Rule
              </h3>
              <p className="text-[11px] text-slate-500">
                Titik di sekitar garis putus-putus = confidence stabil. Garis
                oranye = Min Confidence. Hijau = bertahan, merah = tidak.
              </p>
              <EChart option={scatterOption} height={330} />
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-5">
              <h3 className="text-sm font-bold text-slate-900">
                Persentase Bertahan menurut Kelompok Rule
              </h3>
              <p className="text-[11px] text-slate-500">
                Apakah rule dengan lift tinggi lebih stabil? (kelompok dengan kurang dari 10 rules tidak ditampilkan)
              </p>
              <RankedBars rows={groupRows} layout="inline" labelWidth={118} maxValue={100} />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {(
              [
                ["Paling Stabil (lift uji tertinggi)", ev.stable, "emerald"],
                ["Penurunan Confidence Terbesar", ev.drops, "rose"],
              ] as const
            ).map(([title, list, tone]) => (
              <div key={title} className="rounded-xl border border-slate-200 bg-white p-4">
                <h4 className={`text-sm font-bold ${tone === "emerald" ? "text-emerald-800" : "text-rose-800"}`}>
                  {title}
                </h4>
                <ul className="mt-2 space-y-2">
                  {list.map((r) => (
                    <li key={ruleKey(r.a, r.c)} className="rounded-lg bg-slate-50 px-3 py-2 text-xs">
                      <div className="font-medium text-slate-800">{r.a.join(" + ")}</div>
                      <div className="font-semibold text-blue-800">→ {r.c.join(" + ")}</div>
                      <div className="mt-1 flex flex-wrap gap-x-3 text-[11px] tabular-nums text-slate-500">
                        <span>
                          Conf <b className="text-slate-800">{formatPct(r.cf, 0)}</b> →{" "}
                          <b className="text-slate-800">{r.tcf === null ? "-" : formatPct(r.tcf, 0)}</b>
                        </span>
                        <span>
                          Lift <b className="text-slate-800">{formatDec(r.l, 1)}×</b> →{" "}
                          <b className="text-slate-800">{r.tl === null ? "-" : `${formatDec(r.tl, 1)}×`}</b>
                        </span>
                      </div>
                    </li>
                  ))}
                  {list.length === 0 && <li className="text-xs text-slate-400">Tidak ada data.</li>}
                </ul>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="mt-3 flex items-start gap-2 rounded-xl bg-slate-100/80 p-3 text-[11px] leading-relaxed text-slate-600">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
        <p>
          <strong>Batasan:</strong> pemisahan berdasarkan waktu (bukan acak)
          karena perilaku belanja berubah seiring waktu. Periode uji berakhir{" "}
          {data.test.range[1]} sehingga Desember 2011 tidak utuh. Musim
          Natal ada di kedua periode (Des 2009 dan Q4 2010 pada data latih,
          Q4 2011 pada data uji), tetapi tidak persis sama panjang. Support pada rules latih mengikuti slider; confidence dan lift
          uji dihitung langsung pada keranjang 2011 tanpa menambang ulang.
        </p>
      </div>
    </div>
  );
}
