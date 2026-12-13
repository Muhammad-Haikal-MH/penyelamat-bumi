"""Parse MAGMA VAR earthquake descriptions into daily event counts per type."""

from __future__ import annotations

import re
from typing import Iterable

EVENT_TYPES = (
    "erupsi", "awan_panas", "guguran", "hembusan", "vulkanik_dalam",
    "vulkanik_dangkal", "hybrid", "low_frequency", "tremor",
    "tektonik_jauh", "tektonik_lokal", "banjir", "lainnya",
)
NON_VOLCANIC = frozenset({"tektonik_jauh", "tektonik_lokal", "banjir"})

_COUNT = re.compile(r"(\d+)\s*kali\s+(?:gempa\s+)?(.+?)(?=\s+(?:dengan|dgn|dan|,)\b|[,.;(]|$)", re.IGNORECASE)

_RULES = (
    ("tektonik_jauh", re.compile(r"tektonik\s+jauh|teleseismik", re.I)),
    ("tektonik_lokal", re.compile(r"tektonik\s+lokal|tektonik", re.I)),
    ("awan_panas", re.compile(r"awan\s+panas", re.I)),
    ("erupsi", re.compile(r"letusan|erupsi", re.I)),
    ("guguran", re.compile(r"guguran|rockfall", re.I)),
    ("hembusan", re.compile(r"hembusan|tiupan", re.I)),
    ("vulkanik_dalam", re.compile(r"vulkanik\s+dalam|\bVA\b|tipe\s*A\b", re.I)),
    ("vulkanik_dangkal", re.compile(r"vulkanik\s+dangkal|\bVB\b|tipe\s*B\b", re.I)),
    ("hybrid", re.compile(r"hybrid|fase\s+banyak|multi\s*phase|multiphase", re.I)),
    ("low_frequency", re.compile(r"low\s*frequency|frekuensi\s+rendah|\bLF\b|tornillo", re.I)),
    ("tremor", re.compile(r"tremor|harmonik", re.I)),
    ("banjir", re.compile(r"banjir|lahar", re.I)),
)


def classify(label: str) -> str:
    for name, pattern in _RULES:
        if pattern.search(label):
            return name
    return "lainnya"


def parse_counts(descriptions: Iterable[str] | str | None) -> dict[str, int]:
    """Return {event_type: count} from MAGMA `gempa.deskripsi` lines."""
    if descriptions is None:
        return {}
    lines = [descriptions] if isinstance(descriptions, str) else list(descriptions)
    counts: dict[str, int] = {}
    for line in lines:
        if not isinstance(line, str):
            continue
        for number, label in _COUNT.findall(line):
            kind = classify(label)
            counts[kind] = counts.get(kind, 0) + int(number)
    return counts


def volcanic_total(counts: dict[str, int]) -> int:
    return sum(n for kind, n in counts.items() if kind not in NON_VOLCANIC)
