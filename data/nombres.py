# Vuelve a crear js/nombres.json: los nombres de todas las cartas (inglés y español), de la más repetida a la menos.
# El buscador lo usa para "¿Quisiste decir…?". Conviene correrlo cuando salga una expansión nueva:  python data/nombres.py
import json, os, urllib.request
from collections import Counter

API = "https://api.tcgdex.net/v2"
def get(path):
    req = urllib.request.Request(f"{API}/{path}", headers={"User-Agent": "mis-mazos"})
    return json.load(urllib.request.urlopen(req, timeout=60))

pocket = tuple(s["id"] + "-" for s in get("en/series/tcgp")["sets"])   # Pokémon TCG Pocket no son cartas de papel
count = Counter()
for lang in ("en", "es"):
    count.update(c["name"].strip() for c in get(f"{lang}/cards") if not c["id"].startswith(pocket))
names = [n for n, _ in sorted(count.items(), key=lambda x: (-x[1], x[0]))]
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "js", "nombres.json")
with open(out, "w", encoding="utf-8", newline="\n") as f:
    json.dump(names, f, ensure_ascii=False, separators=(",", ":"))
print(len(names), "nombres")
