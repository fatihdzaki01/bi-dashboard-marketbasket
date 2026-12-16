import type { DetailData, MonthlyCountryRow } from "./types";

/** Nilai filter negara pada Halaman 1: "ALL", "United Kingdom", "NON_UK", atau nama negara tertentu. */
export type CountryFilter = string;

export interface Selection {
  /** indeks bulan awal & akhir (inklusif) pada detail.months */
  start: number;
  end: number;
  /** mask[ci] = true bila negara ke-ci termasuk filter */
  mask: boolean[];
}

export function matchCountry(filter: CountryFilter, country: string): boolean {
  if (filter === "ALL") return true;
  if (filter === "NON_UK") return country !== "United Kingdom";
  return country === filter;
}

export function buildSelection(
  detail: DetailData,
  start: number,
  end: number,
  filter: CountryFilter
): Selection {
  return {
    start,
    end,
    mask: detail.countries.map((c) => matchCountry(filter, c)),
  };
}

export function countryLabel(filter: CountryFilter): string {
  if (filter === "ALL") return "Semua negara";
  if (filter === "NON_UK") return "Non-UK";
  return filter;
}

// ---------------------------------------------------------------- KPI (monthly_country)

export interface KpiTotals {
  revenue: number;
  invoices: number;
  units: number;
  customers: number;
  aov: number;
  avgBasket: number;
  singlePct: number;
  custCoveragePct: number;
}

export function computeKpi(
  rows: MonthlyCountryRow[],
  months: string[],
  detail: DetailData,
  sel: Selection,
  filter: CountryFilter
): KpiTotals {
  const lo = months[sel.start];
  const hi = months[sel.end];
  let revenue = 0;
  let invoices = 0;
  let units = 0;
  let itemsSum = 0;
  let single = 0;
  let withCust = 0;
  for (const r of rows) {
    if (r.ym < lo || r.ym > hi) continue;
    if (!matchCountry(filter, r.country)) continue;
    revenue += r.revenue;
    invoices += r.invoices;
    units += r.units;
    itemsSum += r.items_sum;
    single += r.single_item_invoices;
    withCust += r.inv_with_cust;
  }
  return {
    revenue,
    invoices,
    units,
    customers: uniqueCustomers(detail, sel),
    aov: invoices > 0 ? revenue / invoices : 0,
    avgBasket: invoices > 0 ? itemsSum / invoices : 0,
    singlePct: invoices > 0 ? (single / invoices) * 100 : 0,
    custCoveragePct: invoices > 0 ? (withCust / invoices) * 100 : 0,
  };
}

/** Pelanggan unik (CustomerID) yang aktif minimal satu bulan pada rentang terpilih. */
export function uniqueCustomers(detail: DetailData, sel: Selection): number {
  let rangeMask = 0;
  for (let i = sel.start; i <= sel.end; i++) rangeMask |= 1 << i;
  let n = 0;
  for (const [ci, mask] of detail.customers) {
    if (sel.mask[ci] && (mask & rangeMask) !== 0) n++;
  }
  return n;
}

// ---------------------------------------------------------------- Heatmap hari x jam

export interface HeatCell {
  day: number;
  hour: number;
  invoices: number;
}

export function heatmapCells(detail: DetailData, sel: Selection): HeatCell[] {
  const acc = new Map<number, number>();
  for (const [mi, ci, day, hour, n] of detail.heat) {
    if (mi < sel.start || mi > sel.end || !sel.mask[ci]) continue;
    const key = day * 100 + hour;
    acc.set(key, (acc.get(key) ?? 0) + n);
  }
  return Array.from(acc.entries())
    .map(([key, invoices]) => ({
      day: Math.floor(key / 100),
      hour: key % 100,
      invoices,
    }))
    .sort((a, b) => a.day - b.day || a.hour - b.hour);
}

// ---------------------------------------------------------------- Ukuran keranjang

const BIN_EDGES = [1, 5, 10, 20, 35, 50, 100, Infinity];
const BIN_LABELS = [
  "1 item",
  "2–5",
  "6–10",
  "11–20",
  "21–35",
  "36–50",
  "51–100",
  "> 100",
];

export interface BasketSummary {
  count: number;
  mean: number;
  median: number;
  p95: number;
  max: number;
  singlePct: number;
  bins: { label: string; count: number }[];
}

export function basketSummary(detail: DetailData, sel: Selection): BasketSummary {
  const hist = new Map<number, number>();
  for (const [mi, ci, size, n] of detail.basket) {
    if (mi < sel.start || mi > sel.end || !sel.mask[ci]) continue;
    hist.set(size, (hist.get(size) ?? 0) + n);
  }
  const sizes = Array.from(hist.entries()).sort((a, b) => a[0] - b[0]);
  const count = sizes.reduce((s, [, n]) => s + n, 0);
  const bins = BIN_LABELS.map((label) => ({ label, count: 0 }));
  let sum = 0;
  for (const [size, n] of sizes) {
    sum += size * n;
    const bi = BIN_EDGES.findIndex((edge) => size <= edge);
    bins[bi].count += n;
  }
  if (count === 0) {
    return { count: 0, mean: 0, median: 0, p95: 0, max: 0, singlePct: 0, bins };
  }

  // nilai ke-k (0-based) pada data terurut, dihitung dari histogram
  const valueAt = (k: number): number => {
    let cum = 0;
    for (const [size, n] of sizes) {
      cum += n;
      if (k < cum) return size;
    }
    return sizes[sizes.length - 1][0];
  };
  const quantile = (q: number): number => {
    const pos = q * (count - 1);
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return valueAt(lo) + (valueAt(hi) - valueAt(lo)) * (pos - lo);
  };

  return {
    count,
    mean: sum / count,
    median: quantile(0.5),
    p95: quantile(0.95),
    max: sizes[sizes.length - 1][0],
    singlePct: ((hist.get(1) ?? 0) / count) * 100,
    bins,
  };
}

// ---------------------------------------------------------------- Produk teratas

export interface ProductAgg {
  item: string;
  invoices: number;
  units: number;
  revenue: number;
}

export function topProducts(
  detail: DetailData,
  sel: Selection,
  metric: "frequency" | "revenue",
  limit: number
): ProductAgg[] {
  const acc = new Map<number, ProductAgg>();
  for (const [mi, ci, ii, inv, units, rev] of detail.prod) {
    if (mi < sel.start || mi > sel.end || !sel.mask[ci]) continue;
    const cur = acc.get(ii) ?? {
      item: detail.items[ii],
      invoices: 0,
      units: 0,
      revenue: 0,
    };
    cur.invoices += inv;
    cur.units += units;
    cur.revenue += rev;
    acc.set(ii, cur);
  }
  const key = metric === "frequency" ? "invoices" : "revenue";
  return Array.from(acc.values())
    .sort((a, b) => b[key] - a[key])
    .slice(0, limit);
}

// ---------------------------------------------------------------- Periode pembanding

export type CompareMode = "yoy" | "prev" | "off";

export function comparisonWindow(
  mode: CompareMode,
  start: number,
  end: number
): { start: number; end: number } | null {
  if (mode === "off") return null;
  const len = end - start + 1;
  const ps = mode === "yoy" ? start - 12 : start - len;
  const pe = mode === "yoy" ? end - 12 : start - 1;
  if (ps < 0) return null;
  return { start: ps, end: pe };
}

export function deltaRatio(curr: number, prev: number): number | null {
  if (!Number.isFinite(prev) || prev <= 0) return null;
  return curr / prev - 1;
}
