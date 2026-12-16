"use client";

import { useEffect, useState } from "react";
import {
  BarChart3,
  Database,
  GitFork,
  Loader2,
  ShoppingBag,
} from "lucide-react";
import { OverviewPage } from "./OverviewPage";
import { MbaInsightsPage } from "./MbaInsightsPage";
import { MethodologyModal } from "./MethodologyModal";
import type {
  CleaningLog,
  DetailData,
  OverviewData,
  RulesPayload,
  SegmentsData,
  SensitivityData,
  TemporalData,
} from "@/lib/types";
import { formatInt } from "@/lib/format";

interface LoadedBundle {
  cleaning: CleaningLog;
  overview: OverviewData;
  detail: DetailData;
  rulesUk: RulesPayload;
  rulesAll: RulesPayload;
  segments: SegmentsData;
  temporal: TemporalData;
  sensitivity: SensitivityData;
}

/** Selisih bulan (desimal) antara dua tanggal YYYY-MM-DD, untuk menskalakan estimasi ke per tahun. */
function monthsBetween(min: string, max: string): number {
  const days =
    (new Date(max).getTime() - new Date(min).getTime()) / (1000 * 60 * 60 * 24);
  return Math.max(1, (days + 1) / 30.4375);
}

export function DashboardShell() {
  const [activePage, setActivePage] = useState<"overview" | "mba">("overview");
  const [methodOpen, setMethodOpen] = useState(false);
  const [data, setData] = useState<LoadedBundle | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadAll() {
      try {
        const urls = [
          "/data/cleaning_log.json",
          "/data/overview.json",
          "/data/detail.json",
          "/data/rules_uk.json",
          "/data/rules_all.json",
          "/data/rules_segments.json",
          "/data/rules_temporal.json",
          "/data/sensitivity.json",
        ];
        const responses = await Promise.all(
          urls.map((u) =>
            fetch(u).then((res) => {
              if (!res.ok) throw new Error(`Gagal memuat ${u} (${res.status})`);
              return res.json();
            })
          )
        );
        if (!cancelled) {
          setData({
            cleaning: responses[0] as CleaningLog,
            overview: responses[1] as OverviewData,
            detail: responses[2] as DetailData,
            rulesUk: responses[3] as RulesPayload,
            rulesAll: responses[4] as RulesPayload,
            segments: responses[5] as SegmentsData,
            temporal: responses[6] as TemporalData,
            sensitivity: responses[7] as SensitivityData,
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Gagal memuat data");
        }
      }
    }
    loadAll();
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          <h2 className="text-lg font-bold text-rose-700">
            Data Dashboard Belum Tersedia
          </h2>
          <p className="mt-2 text-sm text-slate-600">{error}</p>
          <p className="mt-3 text-xs text-slate-500">
            Jalankan <code>npm run data</code> untuk menghasilkan file JSON di{" "}
            <code>public/data/</code>.
          </p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
        <p className="text-sm font-medium">
          Memuat data Online Retail II &amp; Association Rules...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Sticky Topbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-sm">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">
                  Market Basket Intelligence
                </span>
                <span className="hidden rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 sm:inline-block">
                  Online Retail II
                </span>
              </div>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {formatInt(data.cleaning.unique_invoices)} Invoice ·{" "}
                {formatInt(data.cleaning.unique_items)} Produk ·{" "}
                {data.cleaning.date_min} s.d. {data.cleaning.date_max}
              </p>
            </div>
          </div>

          {/* Navigasi Halaman 1 & Halaman 2 + Metodologi */}
          <div className="flex flex-wrap items-center gap-2">
            <nav
              className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-1"
              aria-label="Navigasi Halaman Dashboard"
            >
              <button
                onClick={() => setActivePage("overview")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  activePage === "overview"
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span>1. Business Overview</span>
              </button>
              <button
                onClick={() => setActivePage("mba")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  activePage === "mba"
                    ? "bg-white text-indigo-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <GitFork className="h-3.5 w-3.5" />
                <span>2. Analytics &amp; Insights (MBA)</span>
              </button>
            </nav>

            <button
              onClick={() => setMethodOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <Database className="h-3.5 w-3.5 text-slate-500" />
              <span className="hidden sm:inline">Data Cleaning &amp; Metode</span>
              <span className="sm:hidden">Metode</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1380px] px-4 py-6 sm:px-6">
        {activePage === "overview" ? (
          <OverviewPage
            overview={data.overview}
            detail={data.detail}
            dateMax={data.cleaning.date_max}
          />
        ) : (
          <MbaInsightsPage
            rulesUk={data.rulesUk}
            rulesAll={data.rulesAll}
            segments={data.segments}
            temporal={data.temporal}
            sensitivity={data.sensitivity}
            periodMonths={monthsBetween(
              data.cleaning.date_min,
              data.cleaning.date_max
            )}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="mx-auto max-w-[1380px] px-4 pb-8 pt-2 text-center text-xs text-slate-400 sm:px-6">
        Proyek Akhir Business Intelligence · Topik: Market Basket Analysis
        (Apriori &amp; FP-Growth) · Dataset: Online Retail II (UCI ML
        Repository)
      </footer>

      <MethodologyModal
        open={methodOpen}
        onClose={() => setMethodOpen(false)}
        cleaning={data.cleaning}
        sensitivity={data.sensitivity}
      />
    </div>
  );
}
