"""
build_mba_data.py
-----------------
Pipeline pengolahan data Online Retail II untuk Dashboard Market Basket Analysis.
Logika cleaning dan parameter dasar diselaraskan dengan market_basket_analysis.ipynb.

Output:
1. ../online_retail_II_clean.csv          (dataset hasil pengolahan untuk deliverable Proyek 2)
2. ../association_rules_uk.csv           (aturan asosiasi default notebook: supp>=1.5%, conf>=50%, lift>=1.2)
3. public/data/cleaning_log.json         (ringkasan 6 tahap data cleaning)
4. public/data/overview.json             (agregasi Halaman 1: bulanan x negara, ringkasan negara)
5. public/data/detail.json               (agregat bulanan x negara: heatmap, ukuran keranjang, produk, pelanggan
                                          -> semua grafik Halaman 1 bisa difilter tanggal & negara secara eksak)
6. public/data/rules_uk.json             (aturan asosiasi UK dengan rentang filter luas)
7. public/data/rules_all.json            (aturan asosiasi seluruh negara)
8. public/data/sensitivity.json          (analisis sensitivitas min_support, benchmark, tema kata kunci)
9. public/data/rules_segments.json       (rules per segmen: UK Q4, UK non-Q4, Non-UK -> perbandingan Halaman 2)
10. public/data/rules_temporal.json      (validasi temporal: rules dari data latih 2009-12..2010-12 diuji pada 2011)
"""

from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path
from time import perf_counter

import numpy as np
import pandas as pd
from mlxtend.frequent_patterns import apriori, association_rules, fpgrowth

BASE_DIR = Path(__file__).resolve().parent.parent          # .../market basket/dashboard
PROJECT_DIR = BASE_DIR.parent                               # .../market basket
RAW_CSV = PROJECT_DIR / "online_retail_II.csv"
OUT_DIR = BASE_DIR / "public" / "data"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def save_json(name: str, payload: dict | list) -> None:
    path = OUT_DIR / name
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    size_kb = path.stat().st_size / 1024
    print(f"  [saved] {name:22s} ({size_kb:7.1f} KB)")


def clean_dataset() -> tuple[pd.DataFrame, dict]:
    print(f"Membaca {RAW_CSV} ...")
    df_raw = pd.read_csv(
        RAW_CSV,
        dtype={"Invoice": str, "StockCode": str},
        parse_dates=["InvoiceDate"],
    )
    df_raw = df_raw.rename(columns={"Customer ID": "CustomerID"})

    initial_rows = len(df_raw)
    steps: list[dict] = [
        {
            "step": "Data awal",
            "rows": int(initial_rows),
            "removed": 0,
            "pct_remaining": 100.0,
        }
    ]

    def record(label: str, frame: pd.DataFrame) -> pd.DataFrame:
        prev = steps[-1]["rows"]
        curr = len(frame)
        steps.append(
            {
                "step": label,
                "rows": int(curr),
                "removed": int(prev - curr),
                "pct_remaining": round(curr / initial_rows * 100, 3),
            }
        )
        return frame

    df = df_raw.copy()
    df = record("1. Hapus duplikat persis", df.drop_duplicates())
    df = record("2. Hapus invoice pembatalan / non-numerik", df[df["Invoice"].str.match(r"^\d+$")])
    df = record("3. Hapus Quantity <= 0 dan Price <= 0", df[(df["Quantity"] > 0) & (df["Price"] > 0)])
    df = record("4. Hapus Description kosong", df.dropna(subset=["Description"]))

    df["StockCode"] = df["StockCode"].str.strip().str.upper()
    df = record("5. Hapus StockCode non-produk", df[df["StockCode"].str.match(r"^\d{5}")])

    df["Description"] = df["Description"].str.strip().str.upper()
    desc_map = df.groupby("StockCode")["Description"].agg(lambda s: s.mode().iat[0])
    df["Item"] = df["StockCode"].map(desc_map)

    df["Revenue"] = df["Quantity"] * df["Price"]
    df["YearMonth"] = df["InvoiceDate"].dt.strftime("%Y-%m")
    df["DayName"] = df["InvoiceDate"].dt.day_name()
    df["Hour"] = df["InvoiceDate"].dt.hour.astype(int)

    summary = {
        "source": "Online Retail II (UCI Machine Learning Repository)",
        "raw_rows": int(initial_rows),
        "raw_cols": int(df_raw.shape[1]),
        "clean_rows": int(len(df)),
        "unique_stockcodes": int(df["StockCode"].nunique()),
        "unique_items": int(df["Item"].nunique()),
        "unique_invoices": int(df["Invoice"].nunique()),
        "unique_countries": int(df["Country"].nunique()),
        "missing_customer_id_pct": round(float(df["CustomerID"].isna().mean() * 100), 2),
        "date_min": df["InvoiceDate"].min().strftime("%Y-%m-%d"),
        "date_max": df["InvoiceDate"].max().strftime("%Y-%m-%d"),
        "steps": steps,
    }

    clean_csv_path = PROJECT_DIR / "online_retail_II_clean.csv"
    df_export = df[
        [
            "Invoice",
            "StockCode",
            "Item",
            "Quantity",
            "InvoiceDate",
            "Price",
            "Revenue",
            "CustomerID",
            "Country",
        ]
    ]
    df_export.to_csv(clean_csv_path, index=False)
    print(f"  [saved] online_retail_II_clean.csv ({clean_csv_path.stat().st_size / (1024*1024):.1f} MB)")

    return df, summary


def build_overview_and_products(df: pd.DataFrame) -> tuple[dict, dict]:
    print("Membangun agregasi Halaman 1 (Business Overview & Products) ...")

    # Invoice-level summary
    inv = (
        df.groupby("Invoice", as_index=False)
        .agg(
            InvoiceDate=("InvoiceDate", "first"),
            YearMonth=("YearMonth", "first"),
            DayName=("DayName", "first"),
            Hour=("Hour", "first"),
            Country=("Country", "first"),
            Revenue=("Revenue", "sum"),
            Units=("Quantity", "sum"),
            NItem=("Item", "nunique"),
            CustomerID=("CustomerID", "first"),
        )
    )
    inv["IsSingleItem"] = (inv["NItem"] == 1).astype(int)
    inv["HasCust"] = inv["CustomerID"].notna().astype(int)

    # Monthly x Country table for exact client-side filtering
    mc = (
        inv.groupby(["YearMonth", "Country"], as_index=False)
        .agg(
            invoices=("Invoice", "count"),
            revenue=("Revenue", "sum"),
            units=("Units", "sum"),
            items_sum=("NItem", "sum"),
            single_item_invoices=("IsSingleItem", "sum"),
            inv_with_cust=("HasCust", "sum"),
        )
        .rename(columns={"YearMonth": "ym", "Country": "country"})
        .sort_values(["ym", "country"])
    )
    mc["revenue"] = mc["revenue"].round(2)

    # Country totals
    countries = (
        inv.groupby("Country", as_index=False)
        .agg(
            invoices=("Invoice", "count"),
            revenue=("Revenue", "sum"),
            units=("Units", "sum"),
            avg_basket=("NItem", "mean"),
        )
        .sort_values("invoices", ascending=False)
    )
    countries["revenue"] = countries["revenue"].round(2)
    countries["avg_basket"] = countries["avg_basket"].round(2)

    months = sorted(inv["YearMonth"].unique().tolist())

    overview_payload = {
        "months": months,
        "monthly_country": mc.to_dict(orient="records"),
        "countries": countries.to_dict(orient="records"),
    }
    detail_payload = build_detail(df, inv, months, countries["Country"].tolist())
    return overview_payload, detail_payload


def build_detail(
    df: pd.DataFrame, inv: pd.DataFrame, months: list[str], country_order: list[str]
) -> dict:
    """Agregat bulanan x negara (sparse) agar filter tanggal & negara Halaman 1 berlaku untuk SEMUA grafik."""
    print("Membangun agregat detail (heatmap, keranjang, produk, pelanggan) ...")
    m_idx = {m: i for i, m in enumerate(months)}
    c_idx = {c: i for i, c in enumerate(country_order)}
    day_order = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    d_idx = {d: i for i, d in enumerate(day_order)}

    # 1. Heatmap hari x jam: [bulan, negara, hari, jam, invoice]
    heat = inv.groupby(["YearMonth", "Country", "DayName", "Hour"]).size().reset_index(name="n")
    heat_rows = [
        [m_idx[r.YearMonth], c_idx[r.Country], d_idx[r.DayName], int(r.Hour), int(r.n)]
        for r in heat.itertuples()
    ]

    # 2. Histogram ukuran keranjang (jumlah item unik per invoice): [bulan, negara, n_item, jumlah_invoice]
    bk = inv.groupby(["YearMonth", "Country", "NItem"]).size().reset_index(name="n")
    basket_rows = [
        [m_idx[r.YearMonth], c_idx[r.Country], int(r.NItem), int(r.n)] for r in bk.itertuples()
    ]

    # 3. Produk kandidat: top global + top per negara (12 negara teratas yang ada di dropdown)
    prod_all = df.groupby("Item").agg(invoices=("Invoice", "nunique"), revenue=("Revenue", "sum"))
    cand: set[str] = set(prod_all.nlargest(150, "invoices").index) | set(
        prod_all.nlargest(150, "revenue").index
    )
    for c in country_order[:12]:
        sub = df[df["Country"] == c].groupby("Item").agg(
            invoices=("Invoice", "nunique"), revenue=("Revenue", "sum")
        )
        cand |= set(sub.nlargest(30, "invoices").index) | set(sub.nlargest(30, "revenue").index)
    items = sorted(cand)
    i_idx = {it: i for i, it in enumerate(items)}

    pm = (
        df[df["Item"].isin(cand)]
        .groupby(["YearMonth", "Country", "Item"])
        .agg(invoices=("Invoice", "nunique"), units=("Quantity", "sum"), revenue=("Revenue", "sum"))
        .reset_index()
    )
    prod_rows = [
        [
            m_idx[r.YearMonth],
            c_idx[r.Country],
            i_idx[r.Item],
            int(r.invoices),
            int(r.units),
            round(float(r.revenue), 1),
        ]
        for r in pm.itertuples()
    ]

    # 4. Pelanggan unik: [negara_dominan, bitmask bulan aktif] (bitmask < 2^31 selama bulan <= 31)
    assert len(months) <= 31, "bitmask bulan melebihi 31 bit"
    cu = df.dropna(subset=["CustomerID"])
    multi_country = int((cu.groupby("CustomerID")["Country"].nunique() > 1).sum())
    n_cust = int(cu["CustomerID"].nunique())
    dom_country = cu.groupby("CustomerID")["Country"].agg(lambda s: s.value_counts().index[0])
    cm = cu.groupby("CustomerID")["YearMonth"].agg(lambda s: sorted(set(s)))
    cust_rows = []
    for cid, yms in cm.items():
        mask = 0
        for ym in yms:
            mask |= 1 << m_idx[ym]
        cust_rows.append([c_idx[dom_country[cid]], mask])
    print(
        f"  -> pelanggan: {n_cust:,} ({multi_country} berbelanja di >1 negara, dihitung di negara dominan) | "
        f"produk kandidat: {len(items)} | baris produk: {len(prod_rows):,}"
    )

    return {
        "months": months,
        "countries": country_order,
        "days": day_order,
        "heat": heat_rows,
        "basket": basket_rows,
        "items": items,
        "prod": prod_rows,
        "customers": cust_rows,
    }


def compute_mba_scope(
    df: pd.DataFrame,
    country_filter: str | None,
    min_support_base: float = 0.011,
    min_conf_base: float = 0.35,
    min_lift_base: float = 1.1,
    tx_override: pd.DataFrame | None = None,
    label_override: str | None = None,
) -> tuple[dict, pd.DataFrame]:
    label = label_override or (country_filter if country_filter else "ALL")
    print(f"Menjalankan FP-Growth untuk scope={label} (base min_support={min_support_base:.3f}) ...")

    if tx_override is not None:
        tx = tx_override
    else:
        tx = df if country_filter is None else df[df["Country"] == country_filter]
    item_meta = (
        tx.groupby("Item", as_index=False)
        .agg(
            total_invoices=("Invoice", "nunique"),
            total_units=("Quantity", "sum"),
            total_revenue=("Revenue", "sum"),
            avg_price=("Price", "mean"),
        )
    )
    meta_map = {
        r.Item: {
            "invoices": int(r.total_invoices),
            "units": int(r.total_units),
            "revenue": round(float(r.total_revenue), 2),
            "avg_price": round(float(r.avg_price), 2),
        }
        for r in item_meta.itertuples()
    }

    tx_pairs = tx[["Invoice", "Item"]].drop_duplicates()
    ukuran_tx = tx_pairs.groupby("Invoice").size()
    tx_multi = tx_pairs[tx_pairs["Invoice"].isin(ukuran_tx[ukuran_tx >= 2].index)]
    n_tx = int(tx_multi["Invoice"].nunique())

    frek_item = tx_multi.groupby("Item")["Invoice"].nunique()
    item_keep = frek_item[frek_item / n_tx >= min_support_base].index
    tx_f = tx_multi[tx_multi["Item"].isin(item_keep)]

    basket = pd.crosstab(tx_f["Invoice"], tx_f["Item"]).astype(bool)
    basket = basket.reindex(tx_multi["Invoice"].unique(), fill_value=False)

    t0 = perf_counter()
    freq = fpgrowth(basket, min_support=min_support_base, use_colnames=True)
    t_fp = perf_counter() - t0

    try:
        rules = association_rules(freq, metric="confidence", min_threshold=min_conf_base)
    except TypeError:
        rules = association_rules(freq, num_itemsets=len(basket), metric="confidence", min_threshold=min_conf_base)

    rules = rules[rules["lift"] >= min_lift_base].copy()
    rules = rules.sort_values(["lift", "confidence"], ascending=False).reset_index(drop=True)

    # Tandai rule terbaik per itemset (untuk toggle "1 rule unik per itemset")
    rules["itemset_key"] = rules.apply(
        lambda r: "||".join(sorted(r["antecedents"] | r["consequents"])), axis=1
    )
    best_indices = set(
        rules.sort_values(["lift", "confidence"], ascending=False)
        .drop_duplicates("itemset_key")
        .index
    )

    records = []
    involved_items = set()
    for idx, r in rules.iterrows():
        ant = sorted(list(r["antecedents"]))
        cons = sorted(list(r["consequents"]))
        involved_items.update(ant)
        involved_items.update(cons)
        records.append(
            {
                "id": int(idx + 1),
                "antecedents": ant,
                "consequents": cons,
                "ant_str": " + ".join(ant),
                "cons_str": " + ".join(cons),
                "n_ant": len(ant),
                "n_cons": len(cons),
                "support": round(float(r["support"]), 5),
                "confidence": round(float(r["confidence"]), 5),
                "lift": round(float(r["lift"]), 3),
                "leverage": round(float(r["leverage"]), 5),
                "conviction": round(float(min(r["conviction"], 999.0)), 3)
                if np.isfinite(r["conviction"])
                else 999.0,
                "ant_support": round(float(r["antecedent support"]), 5),
                "cons_support": round(float(r["consequent support"]), 5),
                "is_best_per_itemset": idx in best_indices,
            }
        )

    item_stats = {k: meta_map[k] for k in sorted(involved_items) if k in meta_map}

    print(
        f"  -> multi-item invoices: {n_tx:,} | items filtered: {len(item_keep)} | "
        f"itemsets: {len(freq):,} ({t_fp:.2f}s) | rules exported: {len(records):,}"
    )

    payload = {
        "scope": label,
        "n_transactions_multi": n_tx,
        "n_items_filtered": int(len(item_keep)),
        "base_thresholds": {
            "min_support": min_support_base,
            "min_confidence": min_conf_base,
            "min_lift": min_lift_base,
        },
        "item_stats": item_stats,
        "rules": records,
    }
    return payload, basket


def build_segment_rules(df: pd.DataFrame) -> dict:
    """Rules per segmen untuk perbandingan Halaman 2: UK Q4 vs UK non-Q4, serta Non-UK."""
    uk = df[df["Country"] == "United Kingdom"]
    month = uk["InvoiceDate"].dt.month
    segments = {
        "UK_Q4": (uk[month >= 10], "UK · Kuartal 4 (Okt–Des)"),
        "UK_NONQ4": (uk[month <= 9], "UK · Januari–September"),
        "NON_UK": (df[df["Country"] != "United Kingdom"], "Non-UK (42 negara)"),
    }
    out: dict[str, dict] = {}
    for key, (sub, label) in segments.items():
        payload, _ = compute_mba_scope(df, None, tx_override=sub, label_override=label)
        out[key] = {
            "label": label,
            "n_transactions_multi": payload["n_transactions_multi"],
            "base_thresholds": payload["base_thresholds"],
            "rules": [
                {
                    "a": r["antecedents"],
                    "c": r["consequents"],
                    "s": r["support"],
                    "cf": r["confidence"],
                    "l": r["lift"],
                }
                for r in payload["rules"]
            ],
        }
    return out


TEMPORAL_SPLIT = pd.Timestamp("2011-01-01")


def build_temporal_validation(df: pd.DataFrame) -> dict:
    """Validasi out-of-sample: tambang rules UK pada periode latih, ukur ulang metriknya di periode uji.

    Latih = Des 2009 s.d. Des 2010, uji = Jan 2011 dst. Ambang dasar sama dengan rules lain
    (support 1,1%, confidence 35%, lift 1,1) agar slider halaman 2 dapat dipakai pada metrik latih.
    """
    uk = df[df["Country"] == "United Kingdom"]
    train = uk[uk["InvoiceDate"] < TEMPORAL_SPLIT]
    test = uk[uk["InvoiceDate"] >= TEMPORAL_SPLIT]

    train_payload, _ = compute_mba_scope(
        df, None, tx_override=train, label_override="UK latih (Des 2009 - Des 2010)"
    )
    test_payload, _ = compute_mba_scope(
        df, None, tx_override=test, label_override="UK uji (2011)"
    )

    train_items = set(train["Item"])

    # Basket periode uji (invoice >= 2 item) hanya untuk item yang terlibat di rules latih
    pairs = test[["Invoice", "Item"]].drop_duplicates()
    size = pairs.groupby("Invoice").size()
    pairs = pairs[pairs["Invoice"].isin(size[size >= 2].index)]
    n_test = int(pairs["Invoice"].nunique())
    involved = {i for r in train_payload["rules"] for i in r["antecedents"] + r["consequents"]}
    basket = pd.crosstab(
        pairs[pairs["Item"].isin(involved)]["Invoice"],
        pairs[pairs["Item"].isin(involved)]["Item"],
    ).astype(bool)
    basket = basket.reindex(pairs["Invoice"].unique(), fill_value=False)
    cols = {c: basket[c].to_numpy() for c in basket.columns}
    zeros = np.zeros(n_test, dtype=bool)

    def has_all(items: list[str]) -> np.ndarray:
        mask = np.ones(n_test, dtype=bool)
        for it in items:
            mask &= cols.get(it, zeros)
        return mask

    rules = []
    for r in train_payload["rules"]:
        ant, cons = r["antecedents"], r["consequents"]
        m_ant, m_cons = has_all(ant), has_all(cons)
        n_ant, n_cons = int(m_ant.sum()), int(m_cons.sum())
        n_both = int((m_ant & m_cons).sum())
        t_conf = n_both / n_ant if n_ant else None
        t_lift = (t_conf / (n_cons / n_test)) if (n_ant and n_cons) else (0.0 if n_ant else None)
        rules.append(
            {
                "a": ant,
                "c": cons,
                "s": r["support"],
                "cf": r["confidence"],
                "l": r["lift"],
                "ts": round(n_both / n_test, 5),
                "tcf": None if t_conf is None else round(t_conf, 5),
                "tl": None if t_lift is None else round(t_lift, 3),
                "tn_ant": n_ant,
            }
        )

    def span(d: pd.DataFrame) -> list[str]:
        return [d["InvoiceDate"].min().strftime("%Y-%m-%d"), d["InvoiceDate"].max().strftime("%Y-%m-%d")]

    print(
        f"  -> validasi temporal: {len(rules):,} rules latih diuji pada {n_test:,} invoice multi-item 2011 | "
        f"rules yang ditambang mandiri di periode uji: {len(test_payload['rules']):,}"
    )
    return {
        "split_date": TEMPORAL_SPLIT.strftime("%Y-%m-%d"),
        "train": {
            "n_transactions_multi": train_payload["n_transactions_multi"],
            "range": span(train),
        },
        "test": {"n_transactions_multi": n_test, "range": span(test)},
        "base_thresholds": train_payload["base_thresholds"],
        "rules": rules,
        "test_rules": [
            {
                "a": r["antecedents"],
                "c": r["consequents"],
                "s": r["support"],
                "cf": r["confidence"],
                "l": r["lift"],
                # produk yang belum pernah terjual pada periode latih (katalog baru)
                "new": any(i not in train_items for i in r["antecedents"] + r["consequents"]),
            }
            for r in test_payload["rules"]
        ],
    }


def build_sensitivity_and_themes(df: pd.DataFrame, basket_uk: pd.DataFrame, uk_rules: list[dict]) -> dict:
    print("Membangun analisis sensitivitas min_support & benchmark Apriori vs FP-Growth ...")

    # Benchmark pada MIN_SUPPORT = 0.015 (sesuai notebook)
    t0 = perf_counter()
    freq_ap = apriori(basket_uk, min_support=0.015, use_colnames=True)
    t_ap = perf_counter() - t0

    t0 = perf_counter()
    freq_fp = fpgrowth(basket_uk, min_support=0.015, use_colnames=True)
    t_fp = perf_counter() - t0

    identical = set(freq_ap["itemsets"]) == set(freq_fp["itemsets"])

    sens_rows = []
    for ms in [0.011, 0.015, 0.020, 0.030, 0.050, 0.075]:
        t0 = perf_counter()
        f = fpgrowth(basket_uk, min_support=ms, use_colnames=True)
        elapsed = perf_counter() - t0
        n_ge2 = int((f["itemsets"].apply(len) >= 2).sum())
        sens_rows.append(
            {
                "min_support": ms,
                "n_itemsets": int(len(f)),
                "n_itemsets_ge2": n_ge2,
                "runtime_sec": round(elapsed, 3),
            }
        )

    # Tema kata kunci dominan pada top 60 rules unik default (supp>=0.015, conf>=0.5, lift>=1.2)
    default_unique = [
        r
        for r in uk_rules
        if r["support"] >= 0.015 and r["confidence"] >= 0.50 and r["lift"] >= 1.2 and r["is_best_per_itemset"]
    ][:60]

    stop = {
        "OF", "AND", "THE", "SET", "A", "IN", "WITH", "PACK", "BOX",
        "RED", "BLUE", "PINK", "GREEN", "SMALL", "LARGE", "BIG",
    }
    kata: Counter[str] = Counter()
    for r in default_unique:
        for item in set(r["antecedents"] + r["consequents"]):
            kata.update(w for w in set(re.findall(r"[A-Z]{3,}", item)) if w not in stop)

    themes = [{"keyword": k, "count": int(v)} for k, v in kata.most_common(12)]

    return {
        "benchmark": {
            "min_support": 0.015,
            "apriori_itemsets": int(len(freq_ap)),
            "apriori_sec": round(t_ap, 2),
            "fpgrowth_itemsets": int(len(freq_fp)),
            "fpgrowth_sec": round(t_fp, 2),
            "identical": bool(identical),
        },
        "sensitivity": sens_rows,
        "themes": themes,
    }


def main() -> None:
    t_start = perf_counter()
    df, cleaning_summary = clean_dataset()
    save_json("cleaning_log.json", cleaning_summary)

    overview_payload, detail_payload = build_overview_and_products(df)
    save_json("overview.json", overview_payload)
    save_json("detail.json", detail_payload)

    uk_payload, basket_uk = compute_mba_scope(df, "United Kingdom")
    save_json("rules_uk.json", uk_payload)

    # Ekspor CSV rules default notebook sebagai artefak pendukung
    default_uk_rules = [
        r
        for r in uk_payload["rules"]
        if r["support"] >= 0.015 and r["confidence"] >= 0.50 and r["lift"] >= 1.2
    ]
    pd.DataFrame(
        [
            {
                "Antecedents": r["ant_str"],
                "Consequents": r["cons_str"],
                "Support": r["support"],
                "Confidence": r["confidence"],
                "Lift": r["lift"],
                "Leverage": r["leverage"],
                "Conviction": r["conviction"],
            }
            for r in default_uk_rules
        ]
    ).to_csv(PROJECT_DIR / "association_rules_uk.csv", index=False)
    print(f"  [saved] association_rules_uk.csv ({len(default_uk_rules)} rules)")

    all_payload, _ = compute_mba_scope(df, None)
    save_json("rules_all.json", all_payload)

    save_json("rules_segments.json", build_segment_rules(df))
    save_json("rules_temporal.json", build_temporal_validation(df))

    sens_payload = build_sensitivity_and_themes(df, basket_uk, uk_payload["rules"])
    save_json("sensitivity.json", sens_payload)

    print(f"Pipeline selesai dalam {perf_counter() - t_start:.1f} detik.")


if __name__ == "__main__":
    main()
