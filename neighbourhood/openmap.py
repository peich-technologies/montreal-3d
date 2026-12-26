"""Ask OpenStreetMap through whichever public server answers.

The first one refuses some data centres: it resets every connection from a Claude Code cloud session.
The others hold the same map of the whole planet. A server for one country is no replacement."""

import json
import time
import urllib.parse
import urllib.request

SERVERS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.openstreetmap.fr/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
)
AGENT = {"User-Agent": "open-map-reader/1.0"}
# Seconds before all of them are asked again, more each time, or as long as one of them asks for.
PAUSE = 30


def wished(error):
    """The seconds that a busy server tells its visitors to stay away."""
    said = (getattr(error, "headers", None) or {}).get("Retry-After") or ""
    return int(said) if said.isdigit() else 0


def post(url, query):
    body = urllib.parse.urlencode({"data": query}).encode()
    return urllib.request.urlopen(urllib.request.Request(url, body, AGENT), timeout=300).read()


def ask(query, post=post, sleep=time.sleep, rounds=6):
    """The JSON that one of the servers gives, as bytes."""
    why = {}
    for turn in range(rounds):
        wait = PAUSE * (turn + 1)
        for url in SERVERS:
            try:
                found = post(url, query)
                remark = json.loads(found).get("remark")
                if not remark:
                    return found
                why[url] = remark
            except (OSError, ValueError) as error:
                why[url] = error
                wait = max(wait, wished(error))
            print(f"{url} does not answer: {why[url]}", flush=True)
        if turn < rounds - 1:
            sleep(wait)
    raise SystemExit("OpenStreetMap does not answer. " + "; ".join(f"{url}: {error}" for url, error in why.items()))
