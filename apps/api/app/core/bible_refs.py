"""Turns a reference people type ("Luke 24:13-35", "1 Cor 13", "Ps 23:1-4") into an
API.Bible passage id ("LUK.24.13-LUK.24.35", "1CO.13", "PSA.23.1-PSA.23.4").

Pure functions, no network. Book ids are the standard USFM codes API.Bible uses.
"""

import re

# (USFM id, display name, other accepted spellings)
BOOKS: list[tuple[str, str, tuple[str, ...]]] = [
    ("GEN", "Genesis", ("gen", "gn")),
    ("EXO", "Exodus", ("exod", "exo", "ex")),
    ("LEV", "Leviticus", ("lev", "lv")),
    ("NUM", "Numbers", ("num", "nm")),
    ("DEU", "Deuteronomy", ("deut", "deu", "dt")),
    ("JOS", "Joshua", ("josh", "jos")),
    ("JDG", "Judges", ("judg", "jdg")),
    ("RUT", "Ruth", ("rut", "ru")),
    ("1SA", "1 Samuel", ("1 sam", "1sam", "1 sa")),
    ("2SA", "2 Samuel", ("2 sam", "2sam", "2 sa")),
    ("1KI", "1 Kings", ("1 kgs", "1kgs", "1 ki")),
    ("2KI", "2 Kings", ("2 kgs", "2kgs", "2 ki")),
    ("1CH", "1 Chronicles", ("1 chron", "1 chr", "1chr")),
    ("2CH", "2 Chronicles", ("2 chron", "2 chr", "2chr")),
    ("EZR", "Ezra", ("ezr",)),
    ("NEH", "Nehemiah", ("neh",)),
    ("EST", "Esther", ("esth", "est")),
    ("JOB", "Job", ("jb",)),
    ("PSA", "Psalms", ("psalm", "ps", "psa", "pss")),
    ("PRO", "Proverbs", ("prov", "pro", "prv")),
    ("ECC", "Ecclesiastes", ("eccl", "ecc", "qoh")),
    ("SNG", "Song of Songs", ("song of solomon", "song", "sos", "sng")),
    ("ISA", "Isaiah", ("isa", "is")),
    ("JER", "Jeremiah", ("jer",)),
    ("LAM", "Lamentations", ("lam",)),
    ("EZK", "Ezekiel", ("ezek", "ezk")),
    ("DAN", "Daniel", ("dan", "dn")),
    ("HOS", "Hosea", ("hos",)),
    ("JOL", "Joel", ("jl", "jol")),
    ("AMO", "Amos", ("am", "amo")),
    ("OBA", "Obadiah", ("obad", "oba", "ob")),
    ("JON", "Jonah", ("jon", "jnh")),
    ("MIC", "Micah", ("mic",)),
    ("NAM", "Nahum", ("nah", "nam")),
    ("HAB", "Habakkuk", ("hab",)),
    ("ZEP", "Zephaniah", ("zeph", "zep")),
    ("HAG", "Haggai", ("hag",)),
    ("ZEC", "Zechariah", ("zech", "zec")),
    ("MAL", "Malachi", ("mal",)),
    ("MAT", "Matthew", ("matt", "mat", "mt")),
    ("MRK", "Mark", ("mrk", "mk", "mar")),
    ("LUK", "Luke", ("luk", "lk")),
    ("JHN", "John", ("jhn", "jn", "joh")),
    ("ACT", "Acts", ("act",)),
    ("ROM", "Romans", ("rom", "rm")),
    ("1CO", "1 Corinthians", ("1 cor", "1cor", "1 co")),
    ("2CO", "2 Corinthians", ("2 cor", "2cor", "2 co")),
    ("GAL", "Galatians", ("gal",)),
    ("EPH", "Ephesians", ("eph",)),
    ("PHP", "Philippians", ("phil", "php")),
    ("COL", "Colossians", ("col",)),
    ("1TH", "1 Thessalonians", ("1 thess", "1 thes", "1th")),
    ("2TH", "2 Thessalonians", ("2 thess", "2 thes", "2th")),
    ("1TI", "1 Timothy", ("1 tim", "1tim", "1 ti")),
    ("2TI", "2 Timothy", ("2 tim", "2tim", "2 ti")),
    ("TIT", "Titus", ("tit",)),
    ("PHM", "Philemon", ("philem", "phm")),
    ("HEB", "Hebrews", ("heb",)),
    ("JAS", "James", ("jas", "jm")),
    ("1PE", "1 Peter", ("1 pet", "1pet", "1 pe")),
    ("2PE", "2 Peter", ("2 pet", "2pet", "2 pe")),
    ("1JN", "1 John", ("1 jn", "1jn", "1 jhn")),
    ("2JN", "2 John", ("2 jn", "2jn", "2 jhn")),
    ("3JN", "3 John", ("3 jn", "3jn", "3 jhn")),
    ("JUD", "Jude", ("jud",)),
    ("REV", "Revelation", ("rev", "rv", "revelations")),
]

_ORDINALS = {"first": "1", "second": "2", "third": "3"}


def _key(name: str) -> str:
    """'1 Cor.' -> '1cor', 'I John' -> '1john'. Spaces and dots never matter."""
    name = name.lower().replace(".", "").strip()
    name = re.sub(r"^(iii|ii|i)\s+", lambda m: str(len(m.group(1))) + " ", name)
    name = re.sub(r"^(first|second|third)\s+", lambda m: _ORDINALS[m.group(1)] + " ", name)
    return name.replace(" ", "")


_LOOKUP: dict[str, str] = {}
for _id, _name, _aliases in BOOKS:
    for _alias in (_name, *_aliases):
        _LOOKUP[_key(_alias)] = _id

_REFERENCE = re.compile(
    r"^\s*(?P<book>(?:[1-3]|i{1,3})?\s*[a-z][a-z .]*?)\s*"
    r"(?P<c1>\d{1,3})(?::(?P<v1>\d{1,3}))?"
    r"(?:\s*[-–]\s*(?:(?P<c2>\d{1,3}):)?(?P<v2>\d{1,3}))?\s*$",
    re.IGNORECASE,
)


class ReferenceProblem(ValueError):
    """The reference could not be understood. The message is safe to show."""


def to_passage_id(reference: str) -> str:
    """'Luke 24:13-35' -> 'LUK.24.13-LUK.24.35'. Raises ReferenceProblem with a hint."""
    match = _REFERENCE.match(reference or "")
    if not match:
        raise ReferenceProblem("Write a passage like Luke 24:13-35 or Psalm 23")
    book = _LOOKUP.get(_key(match["book"]))
    if not book:
        raise ReferenceProblem(f"Unknown book: {match['book'].strip()}")
    c1, v1, c2, v2 = match["c1"], match["v1"], match["c2"], match["v2"]
    if not v1:
        if v2:  # "Psalm 23-24" is a range of chapters
            return f"{book}.{int(c1)}-{book}.{int(v2)}"
        return f"{book}.{int(c1)}"
    start = f"{book}.{int(c1)}.{int(v1)}"
    if not v2:
        return start
    end_chapter = int(c2) if c2 else int(c1)
    if (end_chapter, int(v2)) < (int(c1), int(v1)):
        raise ReferenceProblem("The passage ends before it starts")
    return f"{start}-{book}.{end_chapter}.{int(v2)}"
