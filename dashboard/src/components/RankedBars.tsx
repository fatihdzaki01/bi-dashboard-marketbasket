import type { ReactNode } from "react";

export interface RankedRow {
  key: string;
  /** Nama lengkap baris. Boleh panjang: akan dibungkus, tidak pernah dipotong. */
  label: ReactNode;
  /** Keterangan sekunder (mis. confidence & support) di bawah nama. */
  meta?: ReactNode;
  value: number;
  /** Teks angka di ujung batang. Satu angka saja. */
  valueLabel: string;
  /** Warna batang; default mengikuti prop `color`. */
  color?: string;
  /** Tooltip bawaan browser. */
  title?: string;
}

interface RankedBarsProps {
  rows: RankedRow[];
  /**
   * "stacked": nama di atas batang selebar kartu (untuk nama panjang, mis. aturan A → B).
   * "inline": nama di kiri batang (untuk nama pendek, mis. negara).
   */
  layout?: "stacked" | "inline";
  color?: string;
  /** Lebar kolom nama pada layout inline (px). */
  labelWidth?: number;
  /** Tampilkan nomor urut. */
  numbered?: boolean;
  /** Nomor urut pertama (untuk halaman ke-2 dst. pada daftar berhalaman). */
  startRank?: number;
  /** 2 = bagi dua kolom pada layar lebar (urutan mengalir per kolom). */
  columns?: 1 | 2;
  /** Nilai maksimum skala; default = nilai terbesar pada baris. */
  maxValue?: number;
  emptyText?: string;
  ariaLabel?: string;
}

/**
 * Bar horizontal berperingkat berbasis HTML.
 * Berbeda dengan sumbu kategori chart canvas, nama baris dibungkus penuh sehingga
 * tidak ada label terpotong, dan teks tetap bisa dipilih/dibaca screen reader.
 */
export function RankedBars({
  rows,
  layout = "stacked",
  color = "#2563eb",
  labelWidth = 128,
  numbered = false,
  columns = 1,
  startRank = 1,
  maxValue,
  emptyText = "Tidak ada data pada filter ini.",
  ariaLabel,
}: RankedBarsProps) {
  if (rows.length === 0) {
    return (
      <div className="flex min-h-[120px] items-center justify-center rounded-xl border border-dashed border-slate-200 p-4 text-center text-sm text-slate-400">
        {emptyText}
      </div>
    );
  }
  const max = Math.max(maxValue ?? 0, ...rows.map((r) => r.value), 1e-9);

  const Bar = ({ row }: { row: RankedRow }) => {
    const pct = Math.max((row.value / max) * 88, row.value > 0 ? 1 : 0);
    return (
      <div className="relative h-3 flex-1 border-l border-slate-300">
        <div
          className="h-full rounded-r"
          style={{ width: `${pct}%`, minWidth: row.value > 0 ? 4 : 0, backgroundColor: row.color ?? color }}
        />
        <span
          className="absolute top-1/2 -translate-y-1/2 whitespace-nowrap text-xs font-semibold text-slate-700 tabular-nums"
          style={{ left: `calc(${pct}% + 6px)` }}
        >
          {row.valueLabel}
        </span>
      </div>
    );
  };

  return (
    <ol
      className={columns === 2 ? "xl:columns-2 xl:gap-x-6 [&>li]:mb-1" : "space-y-1"}
      aria-label={ariaLabel}
    >
      {rows.map((row, i) => (
        <li
          key={row.key}
          title={row.title}
          className="break-inside-avoid rounded-lg px-2 py-1.5 transition hover:bg-slate-50"
        >
          {layout === "stacked" ? (
            <div className="flex gap-2.5">
              {numbered && (
                <span className="mt-0.5 w-5 shrink-0 text-right text-[11px] font-medium text-slate-400 tabular-nums">
                  {startRank + i}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs leading-snug text-slate-800">
                  {row.label}
                </div>
                <div className="mt-1.5 flex items-center">
                  <Bar row={row} />
                </div>
                {row.meta && (
                  <div className="mt-1 text-[11px] leading-snug text-slate-500">
                    {row.meta}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <div
                className="shrink-0 text-xs leading-snug text-slate-700"
                style={{ width: labelWidth }}
              >
                {row.label}
                {row.meta && (
                  <div className="text-[11px] text-slate-500">{row.meta}</div>
                )}
              </div>
              <Bar row={row} />
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
