import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";

export interface KpiDelta {
  /** Perubahan relatif (mis. 0.12 = +12%). null = tidak ada data pembanding. */
  ratio: number | null;
  /** Keterangan pembanding, mis. "vs Okt–Des 2010". */
  label: string;
}

interface KpiCardProps {
  label: string;
  value: string;
  sublabel?: string;
  icon: ReactNode;
  accent?: "blue" | "emerald" | "amber" | "slate" | "indigo";
  delta?: KpiDelta;
}

const ACCENT_MAP = {
  blue: "bg-blue-50 text-blue-600 border-blue-100",
  emerald: "bg-emerald-50 text-emerald-600 border-emerald-100",
  amber: "bg-amber-50 text-amber-600 border-amber-100",
  indigo: "bg-indigo-50 text-indigo-600 border-indigo-100",
  slate: "bg-slate-100 text-slate-600 border-slate-200",
};

function DeltaBadge({ delta }: { delta: KpiDelta }) {
  if (delta.ratio === null || !Number.isFinite(delta.ratio)) {
    return (
      <p className="mt-2 flex items-center gap-1 text-[11px] text-slate-400">
        <Minus className="h-3 w-3" />
        {delta.label}
      </p>
    );
  }
  const pct = delta.ratio * 100;
  const flat = Math.abs(pct) < 0.05;
  const up = pct > 0;
  const tone = flat
    ? "bg-slate-100 text-slate-600"
    : up
      ? "bg-emerald-50 text-emerald-700"
      : "bg-rose-50 text-rose-700";
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  const text = `${up ? "+" : ""}${new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(pct)}%`;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
      <span
        className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-semibold tabular-nums ${tone}`}
      >
        <Icon className="h-3 w-3" />
        {text}
      </span>
      <span>{delta.label}</span>
    </p>
  );
}

export function KpiCard({
  label,
  value,
  sublabel,
  icon,
  accent = "blue",
  delta,
}: KpiCardProps) {
  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-slate-300">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {value}
          </p>
        </div>
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${ACCENT_MAP[accent]}`}
        >
          {icon}
        </div>
      </div>
      {sublabel && (
        <p className="mt-2 text-xs text-slate-500 tabular-nums">{sublabel}</p>
      )}
      {delta && <DeltaBadge delta={delta} />}
    </div>
  );
}
