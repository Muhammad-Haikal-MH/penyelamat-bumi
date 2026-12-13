"""Indonesian text normalisation for speech: numbers, units, dates, times and acronyms."""

from __future__ import annotations

import re

_UNITS = ["nol", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan",
          "sepuluh", "sebelas"]
_BIG = [(10**12, "triliun"), (10**9, "miliar"), (10**6, "juta"), (10**3, "ribu")]
_MONTHS = ["", "Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September",
           "Oktober", "November", "Desember"]
_ROMAN = {"I": 1, "II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6, "VII": 7, "VIII": 8, "IX": 9, "X": 10}
_LETTERS = dict(zip("ABCDEFGHIJKLMNOPQRSTUVWXYZ",
                    "a be ce de e ef ge ha i je ka el em en o pe ki er es te u ve we eks ye zet".split()))

SPELLED = {"PVMBG", "BMKG", "BNPB", "ESDM", "USGS", "ISPA", "TTS", "GPS", "VAR", "VEN", "CAP", "OSM",
           "BPBD", "TNI", "SAR", "MMI", "PGA", "UTC", "CCTV", "LSTM", "API", "AI"}
SPOKEN = {"MAGMA": "Magma", "VONA": "Vona", "SuaraBumi": "Suara Bumi", "ShakeMap": "Syekmep",
          "WIB": "Wib", "WITA": "Wita", "WIT": "Wit"}
ABBREVIATIONS = [
    (r"\bmdpl\b", "meter di atas permukaan laut"),
    (r"\bdpl\b", "di atas permukaan laut"),
    (r"\bKab\.", "Kabupaten"),
    (r"\bKec\.", "Kecamatan"),
    (r"\bProv\.", "Provinsi"),
    (r"\bG\.\s+(?=[A-Z])", "Gunung "),
    (r"\bJl\.\s+", "Jalan "),
    (r"\bdsb\.?", "dan sebagainya"),
    (r"\bdll\.?", "dan lain-lain"),
    (r"\bdst\.?", "dan seterusnya"),
    (r"\bdgn\b", "dengan"),
    (r"\byg\b", "yang"),
    (r"\btsb\.?", "tersebut"),
]


def number_words(n: int) -> str:
    if n < 0:
        return "minus " + number_words(-n)
    if n < 12:
        return _UNITS[n]
    if n < 20:
        return _UNITS[n - 10] + " belas"
    if n < 100:
        tens, rest = divmod(n, 10)
        return _UNITS[tens] + " puluh" + (" " + _UNITS[rest] if rest else "")
    if n < 200:
        return "seratus" + (" " + number_words(n - 100) if n > 100 else "")
    if n < 1000:
        hundreds, rest = divmod(n, 100)
        return _UNITS[hundreds] + " ratus" + (" " + number_words(rest) if rest else "")
    if n < 2000:
        return "seribu" + (" " + number_words(n - 1000) if n > 1000 else "")
    for value, name in _BIG:
        if n >= value:
            head, rest = divmod(n, value)
            return number_words(head) + " " + name + (" " + number_words(rest) if rest else "")
    return str(n)


def _decimal_words(whole: str, frac: str) -> str:
    return number_words(int(whole)) + " koma " + " ".join(_UNITS[int(d)] for d in frac)


def _number(token: str) -> str:
    """Handle 1.320 (thousands, Indonesian) and 5,6 (decimal comma)."""
    if "," in token:
        whole, frac = token.split(",", 1)
        return _decimal_words(whole.replace(".", ""), frac)
    if re.fullmatch(r"\d{1,3}(\.\d{3})+", token):
        return number_words(int(token.replace(".", "")))
    if "." in token and re.fullmatch(r"\d+\.\d+", token):
        whole, frac = token.split(".", 1)
        return _decimal_words(whole, frac)
    return number_words(int(token))


def _spell(word: str) -> str:
    return " ".join(_LETTERS.get(c, c) for c in word)


def _time(match: re.Match) -> str:
    hour, minute = int(match.group(1)), int(match.group(2))
    if hour > 23 or minute > 59:
        return match.group(0)
    spoken = "pukul " + number_words(hour)
    return spoken + (" lewat " + number_words(minute) + " menit" if minute else "")


def _date(match: re.Match) -> str:
    year, month, day = int(match.group(1)), int(match.group(2)), int(match.group(3))
    if not 1 <= month <= 12 or not 1 <= day <= 31:
        return match.group(0)
    return f"{number_words(day)} {_MONTHS[month]} {number_words(year)}"


def normalize(text: str) -> str:
    text = re.sub(r"https?://\S+|www\.\S+", " ", text)
    text = re.sub(r"[•·●▪►▶→]", ", ", text)
    text = re.sub(r"[*_`#<>|]", " ", text)
    text = re.sub(r"\s*[\r\n]+\s*", ". ", text)
    text = re.sub(r"(\d{4})-(\d{2})-(\d{2})", _date, text)
    text = re.sub(r"\b(\d{1,2})[.:](\d{2})\s*(WIB|WITA|WIT)\b", lambda m: _time(m) + " " + m.group(3), text)

    text = re.sub(r"\b(Level|Lv\.?)\s*([IVX]+|\d+)\b", lambda m: "level " + (
        number_words(_ROMAN[m.group(2)]) if m.group(2) in _ROMAN else number_words(int(m.group(2)))), text, flags=re.I)
    text = re.sub(r"\bM\s*(\d+(?:[.,]\d+)?)\b", lambda m: "magnitudo " + _number(m.group(1).replace(".", ",")), text)
    text = re.sub(r"\b(?:skala\s+)?MMI\s+([IVX]+)\b", lambda m: "intensitas " + number_words(_ROMAN.get(m.group(1), 0))
                  if m.group(1) in _ROMAN else m.group(0), text)

    unit_patterns = [
        (r"(\d[\d.,]*)\s*°\s*C\b", " derajat Celsius"),
        (r"(\d[\d.,]*)\s*%", " persen"),
        (r"(\d[\d.,]*)\s*km/jam\b", " kilometer per jam"),
        (r"(\d[\d.,]*)\s*km\b", " kilometer"),
        (r"(\d[\d.,]*)\s*mm\b", " milimeter"),
        (r"(\d[\d.,]*)\s*cm\b", " sentimeter"),
        (r"(\d[\d.,]*)\s*m\b", " meter"),
        (r"(\d[\d.,]*)\s*kg\b", " kilogram"),
        (r"(\d[\d.,]*)\s*detik\b", " detik"),
        (r"(\d[\d.,]*)\s*hPa\b", " hektopaskal"),
    ]
    for pattern, spoken in unit_patterns:
        text = re.sub(pattern, lambda m, s=spoken: m.group(1) + s, text)

    for pattern, spoken in ABBREVIATIONS:
        text = re.sub(pattern, spoken, text)
    for word, spoken in SPOKEN.items():
        text = re.sub(rf"\b{word}\b", spoken, text)
    for word in SPELLED:
        text = re.sub(rf"\b{word}\b", _spell(word), text)

    text = re.sub(r"\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+,\d+|\d+(?:\.\d+)?", lambda m: _number(m.group(0)), text)
    text = re.sub(r"(?<=\w)-(?=\d|\w)", " ", text)
    text = re.sub(r"\s*[/&]\s*", " dan ", text)
    text = re.sub(r"[\(\)\[\]\{\}\"“”]", ", ", text)
    text = re.sub(r"\s+([,.;:!?])", r"\1", text)
    text = re.sub(r"([,.;:])\s*([,.;:])+", r"\1", text)
    return re.sub(r"\s+", " ", text).strip(" ,;")
