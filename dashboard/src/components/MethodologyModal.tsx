"use client";

import { CheckCircle2, Database, Gauge, X } from "lucide-react";
import type { CleaningLog, SensitivityData } from "@/lib/types";
import { formatDec, formatInt } from "@/lib/format";

interface MethodologyModalProps {
  open: boolean;
  onClose: () => void;
  cleaning: CleaningLog;
  sensitivity: SensitivityData;
}

export function MethodologyModal({
  open,
  onClose,
  cleaning,
  sensitivity,
}: MethodologyModalProps) {
  if (!open) return null;

  const { benchmark } = sensitivity;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
              <Database className="h-3.5 w-3.5" />
              Sumber & Metodologi Pengolahan Data
            </span>
            <h2 className="mt-2 text-xl font-bold text-slate-900">
              Data Cleaning & Perbandingan Algoritma MBA
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              {cleaning.source} · Periode {cleaning.date_min} s.d.{" "}
              {cleaning.date_max}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Ringkasan Dataset Bersih */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs text-slate-500">Baris Awal → Bersih</div>
            <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
              {formatInt(cleaning.raw_rows)} → {formatInt(cleaning.clean_rows)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs text-slate-500">Invoice Unik Bersih</div>
            <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
              {formatInt(cleaning.unique_invoices)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs text-slate-500">Produk (Item) Unik</div>
            <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
              {formatInt(cleaning.unique_items)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs text-slate-500">CustomerID Kosong</div>
            <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
              {formatDec(cleaning.missing_customer_id_pct, 1)}%{" "}
              <span className="text-xs font-normal text-slate-500">
                (dipertahankan)
              </span>
            </div>
          </div>
        </div>

        {/* Tabel Tahap Data Cleaning */}
        <div className="mt-6">
          <h3 className="text-sm font-semibold text-slate-900">
            Tahapan Pembersihan Data (Data Cleaning Pipeline)
          </h3>
          <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Tahap</th>
                  <th className="px-4 py-2.5 text-right font-semibold">
                    Baris Tersisa
                  </th>
                  <th className="px-4 py-2.5 text-right font-semibold">
                    Baris Dihapus
                  </th>
                  <th className="px-4 py-2.5 text-right font-semibold">
                    % dari Awal
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cleaning.steps.map((s) => (
                  <tr key={s.step} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-medium text-slate-800">
                      {s.step}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">
                      {formatInt(s.rows)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-rose-600">
                      {s.removed > 0 ? `-${formatInt(s.removed)}` : "0"}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                      {formatDec(s.pct_remaining, 2)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Catatan: Nama produk distandarisasi berdasarkan <code>StockCode</code>{" "}
            (mengambil deskripsi paling sering muncul) sehingga kode yang sama
            dengan penulisan sedikit berbeda tergabung menjadi satu item.
          </p>
        </div>

        {/* Benchmark Apriori vs FP-Growth */}
        <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Gauge className="h-4 w-4 text-emerald-700" />
              <h3 className="text-sm font-semibold text-emerald-950">
                Validasi Algoritma: Apriori vs FP-Growth (UK, min_support ={" "}
                {formatDec(benchmark.min_support * 100, 1)}%)
              </h3>
            </div>
            {benchmark.identical && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Hasil 100% Identik ({formatInt(benchmark.fpgrowth_itemsets)}{" "}
                itemsets)
              </span>
            )}
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg bg-white p-3 ring-1 ring-emerald-200/70">
              <div className="text-xs text-slate-500">Algoritma Apriori</div>
              <div className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
                {formatDec(benchmark.apriori_sec, 2)} detik
              </div>
              <div className="text-xs text-slate-500">
                {formatInt(benchmark.apriori_itemsets)} frequent itemsets
              </div>
            </div>
            <div className="rounded-lg bg-white p-3 ring-1 ring-emerald-300">
              <div className="text-xs text-emerald-700 font-medium">
                Algoritma FP-Growth (Dipakai di Pipeline)
              </div>
              <div className="mt-0.5 text-lg font-bold text-emerald-700 tabular-nums">
                {formatDec(benchmark.fpgrowth_sec, 2)} detik (
                {formatDec(benchmark.apriori_sec / benchmark.fpgrowth_sec, 1)}×
                lebih cepat)
              </div>
              <div className="text-xs text-slate-500">
                {formatInt(benchmark.fpgrowth_itemsets)} frequent itemsets
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
