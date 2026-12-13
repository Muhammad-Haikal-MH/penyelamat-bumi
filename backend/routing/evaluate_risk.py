"""Compare risk-aware routes against shortest-path on random origin/destination pairs.

Run from backend/:  python -m routing.evaluate_risk --area cianjur --event us7000ir9t
"""

from __future__ import annotations

import argparse
import json
import random
import statistics
from datetime import datetime, timezone
from pathlib import Path

from .risk import distance_m
from .risk_store import connect, load_graph


def median(values):
    return statistics.median(values) if values else None


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--area", required=True)
    p.add_argument("--event", required=True)
    p.add_argument("--pairs", type=int, default=100)
    p.add_argument("--betas", type=float, nargs="+", default=[5.0, 15.0, 30.0, 60.0])
    p.add_argument("--min-km", type=float, default=5.0)
    p.add_argument("--max-km", type=float, default=25.0)
    p.add_argument("--seed", type=int, default=2026)
    p.add_argument("--out", type=Path, default=Path(__file__).resolve().parent.parent.parent / "ai" / "artifacts" / "routing_eval.json")
    args = p.parse_args()

    with connect() as db:
        graph = load_graph(db, args.area, args.event, "vehicle")
    rng = random.Random(args.seed)
    ids = list(graph.adjacency)
    pairs = []
    while len(pairs) < args.pairs:
        a, b = rng.choice(ids), rng.choice(ids)
        km = distance_m(*graph.nodes[a], *graph.nodes[b]) / 1000
        if args.min_km <= km <= args.max_km:
            pairs.append((a, b))

    rows = {beta: [] for beta in args.betas}
    used = 0
    for a, b in pairs:
        base = graph.route(a, b, risk_aware=False)
        if base is None:
            continue
        used += 1
        for beta in args.betas:
            aware = graph.route(a, b, risk_aware=True, beta=beta)
            if aware is None:
                continue
            s, r = base.stats, aware.stats
            rows[beta].append({
                "exposure_reduction_pct": 100 * (s.exposure_index - r.exposure_index) / s.exposure_index if s.exposure_index else 0.0,
                "length_increase_pct": 100 * (r.length_m - s.length_m) / s.length_m,
                "km_mmi_ge_7_reduction": s.km_mmi_ge_7 - r.km_mmi_ge_7,
                "structures_reduction": s.structures - r.structures,
                "max_mmi_shortest": s.max_mmi, "max_mmi_aware": r.max_mmi,
            })
        if used % 10 == 0:
            print(f"{used}/{len(pairs)} pasangan", flush=True)

    summary = {}
    for beta, items in rows.items():
        summary[str(beta)] = {
            "pairs": len(items),
            "median_exposure_reduction_pct": median([i["exposure_reduction_pct"] for i in items]),
            "mean_exposure_reduction_pct": statistics.fmean(i["exposure_reduction_pct"] for i in items) if items else None,
            "share_pairs_improved": sum(1 for i in items if i["exposure_reduction_pct"] > 0.5) / len(items) if items else None,
            "median_length_increase_pct": median([i["length_increase_pct"] for i in items]),
            "mean_km_mmi_ge_7_reduction": statistics.fmean(i["km_mmi_ge_7_reduction"] for i in items) if items else None,
            "mean_structures_reduction": statistics.fmean(i["structures_reduction"] for i in items) if items else None,
        }
    result = {"evaluated_at": datetime.now(timezone.utc).isoformat(), "area": args.area, "event": args.event,
              "seed": args.seed, "pairs_requested": args.pairs, "pairs_connected": used,
              "distance_km_range": [args.min_km, args.max_km], "summary": summary}
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(result, indent=1), encoding="utf-8")
    print(json.dumps(summary, indent=1))


if __name__ == "__main__":
    main()
