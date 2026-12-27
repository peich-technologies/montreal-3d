"""Ask OpenStreetMap through whichever public server answers.

The first one refuses some data centres: it resets every connection from a Claude Code cloud session.
The others hold the same map of the whole planet. A server for one country is no replacement."""

import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

SERVERS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.openstreetmap.fr/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
)
AGENT = {"User-Agent": "open-map-reader/1.0"}
# Seconds before all of them are asked again, more each time, or as long as one of them asks for.
PAUSE = 30
# Until when each of them wants to be left alone, for the next step or build.
NOTE = Path(__file__).resolve().parents[1] / "runs/areas/city/.openmap-rest.json"


def wished(error):
    """The seconds that a busy server tells its visitors to stay away."""
    said = (getattr(error, "headers", None) or {}).get("Retry-After") or ""
    return int(said) if said.isdigit() else 0


def post(url, query):
    body = urllib.parse.urlencode({"data": query}).encode()
    return urllib.request.urlopen(urllib.request.Request(url, body, AGENT), timeout=300).read()


def ask(query, post=post, sleep=time.sleep, rounds=6, now=time.time, note=NOTE):
    """The JSON that one of the servers gives, as bytes. Each is left alone for as long as it says, also by the next build."""
    why = {}
    rest = {u: t for u, t in (json.loads(note.read_text()) if note.exists() else {}).items() if t > now()}
    for turn in range(rounds):
        for url in SERVERS:
            if rest.get(url, 0) > now():
                why.setdefault(url, f"wants to be left alone for {rest[url] - now():.0f} s")
                continue
            try:
                found = post(url, query)
                remark = json.loads(found).get("remark")
                if not remark:
                    return found
                why[url], wish = remark, 0
            except (OSError, ValueError) as error:
                why[url], wish = error, wished(error)
            rest[url] = now() + max(PAUSE * (turn + 1), wish)
            if wish:
                note.parent.mkdir(parents=True, exist_ok=True)
                note.write_text(json.dumps({u: t for u, t in rest.items() if t > now()}))
            print(f"{url} does not answer: {why[url]}", flush=True)
        if turn < rounds - 1:
            sleep(max(0, min(rest.values()) - now()))
    raise SystemExit("OpenStreetMap does not answer. " + "; ".join(f"{url}: {error}" for url, error in why.items()))
