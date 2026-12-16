export interface CleaningStep {
  step: string;
  rows: number;
  removed: number;
  pct_remaining: number;
}

export interface CleaningLog {
  source: string;
  raw_rows: number;
  raw_cols: number;
  clean_rows: number;
  unique_stockcodes: number;
  unique_items: number;
  unique_invoices: number;
  unique_countries: number;
  missing_customer_id_pct: number;
  date_min: string;
  date_max: string;
  steps: CleaningStep[];
}

export interface MonthlyCountryRow {
  ym: string;
  country: string;
  invoices: number;
  revenue: number;
  units: number;
  items_sum: number;
  single_item_invoices: number;
  inv_with_cust: number;
}

export interface CountrySummary {
  Country: string;
  invoices: number;
  revenue: number;
  units: number;
  avg_basket: number;
}

export type ScopeKey = "ALL" | "United Kingdom" | "NON_UK";

export interface OverviewData {
  months: string[];
  monthly_country: MonthlyCountryRow[];
  countries: CountrySummary[];
}

/**
 * Agregat sparse bulanan x negara. Setiap baris memakai indeks ke `months` dan `countries`
 * sehingga filter tanggal & negara dapat dijumlahkan secara eksak di sisi klien.
 */
export interface DetailData {
  months: string[];
  countries: string[];
  days: string[]; // nama hari (Inggris), urutan Senin..Minggu
  heat: number[][]; // [bulan, negara, hari, jam, invoice]
  basket: number[][]; // [bulan, negara, n_item, jumlah_invoice]
  items: string[];
  prod: number[][]; // [bulan, negara, item, invoice, unit, revenue]
  customers: number[][]; // [negara_dominan, bitmask bulan aktif]
}

export interface AssociationRule {
  id: number;
  antecedents: string[];
  consequents: string[];
  ant_str: string;
  cons_str: string;
  n_ant: number;
  n_cons: number;
  support: number;
  confidence: number;
  lift: number;
  leverage: number;
  conviction: number;
  ant_support: number;
  cons_support: number;
  is_best_per_itemset: boolean;
}

export interface ItemMeta {
  invoices: number;
  units: number;
  revenue: number;
  avg_price: number;
}

export interface RulesPayload {
  scope: string;
  n_transactions_multi: number;
  n_items_filtered: number;
  base_thresholds: {
    min_support: number;
    min_confidence: number;
    min_lift: number;
  };
  item_stats: Record<string, ItemMeta>;
  rules: AssociationRule[];
}

export interface SensitivityData {
  benchmark: {
    min_support: number;
    apriori_itemsets: number;
    apriori_sec: number;
    fpgrowth_itemsets: number;
    fpgrowth_sec: number;
    identical: boolean;
  };
  sensitivity: {
    min_support: number;
    n_itemsets: number;
    n_itemsets_ge2: number;
    runtime_sec: number;
  }[];
  themes: {
    keyword: string;
    count: number;
  }[];
}

export interface SegmentRule {
  a: string[];
  c: string[];
  s: number;
  cf: number;
  l: number;
}

export interface SegmentPayload {
  label: string;
  n_transactions_multi: number;
  base_thresholds: {
    min_support: number;
    min_confidence: number;
    min_lift: number;
  };
  rules: SegmentRule[];
}

export interface SegmentsData {
  UK_Q4: SegmentPayload;
  UK_NONQ4: SegmentPayload;
  NON_UK: SegmentPayload;
}

export interface TemporalRule {
  a: string[];
  c: string[];
  /** metrik pada periode latih */
  s: number;
  cf: number;
  l: number;
  /** metrik rule yang sama pada periode uji (null bila antecedent tidak muncul) */
  ts: number;
  tcf: number | null;
  tl: number | null;
  tn_ant: number;
}

export interface TemporalData {
  split_date: string;
  train: { n_transactions_multi: number; range: [string, string] };
  test: { n_transactions_multi: number; range: [string, string] };
  base_thresholds: { min_support: number; min_confidence: number; min_lift: number };
  rules: TemporalRule[];
  /** rules yang ditambang mandiri pada periode uji */
  test_rules: (SegmentRule & { new: boolean })[];
}
