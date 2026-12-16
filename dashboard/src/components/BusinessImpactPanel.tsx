"use client";

import { useMemo, useState } from "react";
import { Banknote, Info, Target } from "lucide-react";
import { KpiCard } from "./KpiCard";
import type { AssociationRule, RulesPayload } from "@/lib/types";
import {
  formatDec,
  formatGBP,
  formatGBPExact,
  formatInt,
  formatPct,
} from "@/lib/format";

interface BusinessImpactPanelProps {
  /** rules yang lolos filter di halaman 2 (mengikuti slider & pencarian) */
  rules: AssociationRule[];
  payload: RulesPayload;
  /** panjang periode data dalam bulan, untuk menskalakan estimasi ke per tahun */
  periodMonths: number;
  scopeLabel: string;
}

type QtyMode = "hist" | "unit";

interface ImpactRow {
  rule: AssociationRule;
  consequent: string;
  invoicesWithAnt: number;
  invoicesBoth: number;
  gapInvoices: number; // invoice memuat antecedent tetapi belum memuat consequent
  extraInvoices: number;
  revPerInvoice: number;
  extraRevenue: number;
  action: string;
  tier: "Tinggi" | "Sedang" | "Rendah";
}

const TIER_BAR: Record<ImpactRow["tier"], string> = {
  Tinggi: "#059669",
  Sedang: "#d97706",
  Rendah: "#94a3b8",
};

const TIER_STYLE: Record<ImpactRow["tier"], string> = {
  Tinggi: "bg-emerald-100 text-emerald-800",
  Sedang: "bg-amber-100 text-amber-800",
  Rendah: "bg-slate-100 text-slate-600",
};

function suggestAction(r: AssociationRule): string {
  if (r.lift >= 10 && r.confidence >= 0.6) return "Paket bundling harga set";
  if (r.confidence >= 0.5) return 'Widget "Sering Dibeli Bersama"';
  return "Promosi silang / penataan katalog";
}

export function BusinessImpactPanel({
  rules,
  payload,
  periodMonths,
  scopeLabel,
}: BusinessImpactPanelProps) {
  const [conversion, setConversion] = useState(0.05);
  const [discount, setDiscount] = useState(0.1);
  const [qtyMode, setQtyMode] = useState<QtyMode>("hist");

  const N = payload.n_transactions_multi;

  const rows = useMemo<ImpactRow[]>(() => {
    // Hanya rule dengan 1 consequent agar nilai produk jelas.
    const best = new Map<string, ImpactRow>();
    for (const r of rules) {
      if (r.n_cons !== 1) continue;
      const cons = r.consequents[0];
      const meta = payload.item_stats[cons];
      if (!meta || meta.invoices <= 0) continue;

      const invoicesWithAnt = r.ant_support * N;
      const invoicesBoth = r.support * N;
      const gapInvoices = invoicesWithAnt * (1 - r.confidence);
      const extraInvoices = gapInvoices * conversion;
      const revPerInvoice =
        qtyMode === "hist" ? meta.revenue / meta.invoices : meta.avg_price;
      const extraRevenue = extraInvoices * revPerInvoice * (1 - discount);

      const row: ImpactRow = {
        rule: r,
        consequent: cons,
        invoicesWithAnt,
        invoicesBoth,
        gapInvoices,
        extraInvoices,
        revPerInvoice,
        extraRevenue,
        action: suggestAction(r),
        tier: "Rendah",
      };
      // Hindari hitung ganda: satu consequent hanya dihitung dari rule dengan dampak terbesar.
      const prev = best.get(cons);
      if (!prev || row.extraRevenue > prev.extraRevenue) best.set(cons, row);
    }
    const sorted = Array.from(best.values()).sort(
      (a, b) => b.extraRevenue - a.extraRevenue
    );
    sorted.forEach((row, i) => {
      row.tier = i < 3 ? "Tinggi" : i < 8 ? "Sedang" : "Rendah";
    });
    return sorted;
  }, [rules, payload.item_stats, N, conversion, discount, qtyMode]);

  const totals = useMemo(() => {
    const extraRevenue = rows.reduce((s, r) => s + r.extraRevenue, 0);
    const extraInvoices = rows.reduce((s, r) => s + r.extraInvoices, 0);
    const years = Math.max(periodMonths / 12, 1 / 12);
    return {
      extraRevenue,
      extraInvoices,
      perYear: extraRevenue / years,
      aovLift: N > 0 ? extraRevenue / N : 0,
    };
  }, [rows, periodMonths, N]);

  const [showAll, setShowAll] = useState(false);
  const visible = useMemo(
    () => (showAll ? rows.slice(0, 25) : rows.slice(0, 10)),
    [rows, showAll]
  );
  const maxExtra = rows.length > 0 ? rows[0].extraRevenue : 1;

  return (
    <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/60 via-white to-emerald-50/40 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
            <Banknote className="h-3.5 w-3.5" />
            DAMPAK BISNIS &amp; PRIORITAS TINDAKAN
          </span>
          <h2 className="mt-1.5 text-lg font-bold text-slate-900">
            Estimasi Tambahan Omzet dari Cross-Selling
          </h2>
          <p className="max-w-3xl text-xs text-slate-600">
            Dihitung dari rules yang lolos filter ({scopeLabel}): untuk setiap
            rule A → B, invoice yang memuat A tetapi belum memuat B adalah
            peluang. Anggap sebagian kecil dari peluang itu berhasil
            dikonversi lewat bundling / widget rekomendasi.
          </p>
        </div>

        <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-3 lg:w-[560px]">
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600">Tingkat konversi</span>
              <span className="font-mono font-bold text-emerald-700">
                {Math.round(conversion * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.01}
              max={0.3}
              step={0.01}
              value={conversion}
              onChange={(e) => setConversion(parseFloat(e.target.value))}
              className="bi-slider mt-2 w-full"
              aria-label="Tingkat konversi cross-sell"
            />
            <p className="mt-1 text-[10px] text-slate-400">
              % peluang yang berhasil dijual
            </p>
          </div>
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600">Diskon bundling</span>
              <span className="font-mono font-bold text-emerald-700">
                {Math.round(discount * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={0.3}
              step={0.01}
              value={discount}
              onChange={(e) => setDiscount(parseFloat(e.target.value))}
              className="bi-slider mt-2 w-full"
              aria-label="Diskon bundling"
            />
            <p className="mt-1 text-[10px] text-slate-400">
              potongan harga produk pasangan
            </p>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-600">
              Asumsi kuantitas
            </div>
            <div className="mt-1.5 inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-[11px]">
              <button
                onClick={() => setQtyMode("hist")}
                className={`rounded-lg px-2 py-1 font-medium transition ${
                  qtyMode === "hist"
                    ? "bg-white text-emerald-700 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                Rata-rata historis
              </button>
              <button
                onClick={() => setQtyMode("unit")}
                className={`rounded-lg px-2 py-1 font-medium transition ${
                  qtyMode === "unit"
                    ? "bg-white text-emerald-700 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                1 unit
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Tambahan Omzet (periode data)"
          value={formatGBP(totals.extraRevenue, true)}
          sublabel={`${formatInt(rows.length)} produk pasangan unik`}
          icon={<Banknote className="h-4 w-4" />}
          accent="emerald"
        />
        <KpiCard
          label="Setara per Tahun"
          value={formatGBP(totals.perYear, true)}
          sublabel={`Periode data ≈ ${formatDec(periodMonths, 1)} bulan`}
          icon={<Target className="h-4 w-4" />}
          accent="blue"
        />
        <KpiCard
          label="Kenaikan AOV (invoice multi-item)"
          value={`+${formatGBPExact(totals.aovLift)}`}
          sublabel={`dari ${formatInt(N)} invoice multi-item`}
          icon={<Banknote className="h-4 w-4" />}
          accent="amber"
        />
        <KpiCard
          label="Invoice Tambahan Terkonversi"
          value={formatInt(totals.extraInvoices)}
          sublabel="penjualan pasangan yang sebelumnya terlewat"
          icon={<Target className="h-4 w-4" />}
          accent="indigo"
        />
      </div>

      {rows.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
          Tidak ada rule (dengan 1 consequent) yang lolos filter saat ini.
          Turunkan ambang Min Support / Confidence / Lift.
        </div>
      ) : (
        <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Peluang Cross-Selling Berdasarkan Estimasi Omzet
              </h3>
              <p className="text-[11px] text-slate-500">
                Diurutkan dari dampak terbesar. Batang = estimasi tambahan omzet;
                prioritas Tinggi = 3 teratas, Sedang = peringkat 4–8.
              </p>
            </div>
            <span className="text-[11px] text-slate-500">
              Menampilkan {formatInt(visible.length)} dari {formatInt(rows.length)} produk pasangan
            </span>
          </div>

          <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="bg-slate-100 text-[11px] uppercase text-slate-600">
                <tr>
                  <th className="w-10 px-3 py-2 text-right font-semibold">#</th>
                  <th className="px-3 py-2 font-semibold">Pemicu → Pasangan</th>
                  <th className="px-3 py-2 text-right font-semibold">
                    Peluang
                    <div className="text-[10px] font-normal normal-case text-slate-400">
                      invoice tanpa pasangan
                    </div>
                  </th>
                  <th className="w-[26%] px-3 py-2 font-semibold">
                    Estimasi tambahan omzet
                  </th>
                  <th className="px-3 py-2 font-semibold">Prioritas</th>
                  <th className="px-3 py-2 font-semibold">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((row, i) => (
                  <tr key={row.rule.id} className="align-top hover:bg-slate-50/70">
                    <td className="px-3 py-3 text-right tabular-nums text-slate-400">
                      {i + 1}
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-medium leading-snug text-slate-800">
                        {row.rule.ant_str}
                      </div>
                      <div className="mt-0.5 font-semibold leading-snug text-blue-800">
                        → {row.consequent}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500">
                        Confidence {formatPct(row.rule.confidence, 0)} · Lift{" "}
                        {formatDec(row.rule.lift, 1)}× · {formatInt(row.invoicesBoth)} invoice sudah
                        membeli keduanya
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-slate-700">
                      {formatInt(row.gapInvoices)}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-3 flex-1 border-l border-slate-300">
                          <div
                            className="h-full rounded-r"
                            style={{
                              width: `${Math.max((row.extraRevenue / maxExtra) * 100, 2)}%`,
                              backgroundColor: TIER_BAR[row.tier],
                            }}
                          />
                        </div>
                        <span className="w-16 shrink-0 text-right font-semibold tabular-nums text-slate-800">
                          {formatGBP(row.extraRevenue)}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${TIER_STYLE[row.tier]}`}
                      >
                        {row.tier}
                      </span>
                    </td>
                    <td className="px-3 py-3 leading-snug text-slate-700">
                      {row.action}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {rows.length > 10 && (
            <button
              onClick={() => setShowAll((v) => !v)}
              className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              {showAll
                ? "Tampilkan 10 teratas saja"
                : `Tampilkan lebih banyak (hingga ${Math.min(25, rows.length)})`}
            </button>
          )}
        </div>
      )}

      <div className="mt-3 flex items-start gap-2 rounded-xl bg-slate-100/80 p-3 text-[11px] leading-relaxed text-slate-600">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
        <p>
          <strong>Cara membaca:</strong> angka ini adalah skenario{" "}
          <em>what-if</em>, bukan prediksi. Rumus per rule: invoice multi-item
          × support(A) × (1 − confidence) × tingkat konversi × nilai pasangan
          per invoice × (1 − diskon). Satu produk pasangan hanya dihitung dari
          rule berdampak terbesar agar tidak dihitung ganda, tetapi tumpang
          tindih antar pemicu yang berbeda tetap mungkin ada. Nilai pasangan per
          invoice memakai rata-rata historis (omzet ÷ invoice) atau 1 unit
          (harga rata-rata). Validasi sebenarnya perlu A/B test.
        </p>
      </div>
    </div>
  );
}
