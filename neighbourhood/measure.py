"""Reads the sizes that people type in OpenStreetMap: "2.5m", "1-2", "146 m", "10'"."""

import re

SIZE = r"(\d+(?:[.,]\d+)?)"
FOOT = 0.3048


def measure(text):
    """Metres, or a plain count, that a tag gives; the middle of a range; None when it gives none."""
    text = str(text if text is not None else "").strip()
    if feet := re.match(SIZE + r"\s*(?:'|ft)\s*(?:(\d+)\s*\")?", text):
        return (float(feet[1].replace(",", ".")) + int(feet[2] or 0) / 12) * FOOT or None
    found = re.match(SIZE + r"(?:\s*(?:-|–|à|et)\s*" + SIZE + r")?", text)
    if not found:
        return None
    ends = [float(n.replace(",", ".")) for n in found.groups() if n]
    return sum(ends) / len(ends) or None


def lanes(tags):
    """The lanes of a street, 0 where nobody counted them."""
    return int(measure(tags.get("lanes")) or 0)
