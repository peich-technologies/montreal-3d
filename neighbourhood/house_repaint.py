"""Corrects what a second look at a photo beside the drawing found wrong: colours, materials, the edge of the roof, porch posts."""


def coloured(value):
    return isinstance(value, str) and len(value) == 7 and value[0] == "#"


def worn(reading):
    """Every colour of a reading, as (colour, the parts that wear it)."""
    found = {}

    def walk(value, name):
        if isinstance(value, dict):
            at = value.get("box") or [value[k] for k in ("left", "top", "right", "bottom") if value.get(k) is not None]
            own = name.split(" ")[-1] if "material" in value or at else name
            kind = " ".join(str(v) for v in (own, value.get("material")) if v) if at else name
            for k, v in value.items():
                if coloured(v):
                    place = f"{kind} at {','.join(str(round(c)) for c in at)}" if at else f"{name} {k}".strip()
                    found.setdefault(v.lower(), []).append(place)
                else:
                    walk(v, k)
        elif isinstance(value, list):
            for v in value:
                walk(v, name)

    walk(reading, "")
    return list(found.items())


def repainted(reading, fix):
    """A reading with the corrections in `fix`: colors {old: new}, surfaces, edge {kind, bottom, color} and posts."""
    colors = {k.lower(): v for k, v in fix["colors"].items()}

    def paint(value):
        if isinstance(value, dict):
            return {k: paint(v) for k, v in value.items()}
        if isinstance(value, list):
            return [paint(v) for v in value]
        return colors.get(value.lower(), value) if coloured(value) else value

    put = paint(reading)
    if fix.get("surfaces"):
        put["surfaces"] = put["surfaces"] | fix["surfaces"]
    if edge := fix.get("edge"):
        put["finish"] |= {"roof_edge": edge["kind"], "roof_edge_bottom": edge["bottom"], "roof_edge_color": edge["color"]}
    if fix.get("posts") is not None:
        put["finish"]["balcony_posts"] = fix["posts"]
    return put
