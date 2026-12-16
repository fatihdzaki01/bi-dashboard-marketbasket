const ID_MONTHS: Record<string, string> = {
  "01": "Jan",
  "02": "Feb",
  "03": "Mar",
  "04": "Apr",
  "05": "Mei",
  "06": "Jun",
  "07": "Jul",
  "08": "Agu",
  "09": "Sep",
  "10": "Okt",
  "11": "Nov",
  "12": "Des",
};

export function formatMonth(ym: string): string {
  const [y, m] = ym.split("-");
  return `${ID_MONTHS[m] ?? m} ${y}`;
}

export function formatMonthShort(ym: string): string {
  const [y, m] = ym.split("-");
  return `${ID_MONTHS[m] ?? m} '${y.slice(2)}`;
}

export function formatInt(n: number): string {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(n);
}

export function formatDec(n: number, digits = 2): string {
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(n);
}

export function formatGBP(n: number, compact = false): string {
  if (compact) {
    if (n >= 1_000_000) return `£${formatDec(n / 1_000_000, 2)} jt`;
    if (n >= 1_000) return `£${formatDec(n / 1_000, 1)} rb`;
  }
  return `£${new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n)}`;
}

export function formatGBPExact(n: number): string {
  return `£${new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n)}`;
}

export function formatPct(ratio: number, digits = 1): string {
  return `${formatDec(ratio * 100, digits)}%`;
}

export function shortenText(text: string, maxLen = 34): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
}
