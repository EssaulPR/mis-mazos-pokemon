# Vuelve a crear, con datos de TCGdex, los dos archivos que usa el buscador:  python data/catalogo.py
#   js/cartas.json   todas las cartas con su tipo, para verlas por páginas y filtrarlas
#   js/nombres.json  los nombres en inglés y español, para "¿Quisiste decir…?"
# Conviene correrlo cuando salga una expansión nueva. Mientras tanto la página pide a TCGdex solo las expansiones que falten.
import json, os, re, urllib.request
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor

API = "https://api.tcgdex.net/v2"
TYPES = {"G": "Grass", "R": "Fire", "W": "Water", "L": "Lightning", "P": "Psychic", "F": "Fighting", "D": "Darkness", "M": "Metal", "Y": "Fairy", "N": "Dragon", "C": "Colorless"}
STAGES = [("0", "Basic"), ("0", "Baby"), ("1", "Stage1"), ("2", "Stage2")]   # las demás (VMAX, VSTAR…) se reconocen por el nombre
KINDS = {"i": "trainerType=Item", "t": "trainerType=Tool", "s": "trainerType=Supporter", "d": "trainerType=Stadium", "x": "category=Trainer", "b": "energyType=Normal", "e": "category=Energy"}
MARKS = "DEFGHIJKLM"   # letra de regulación, impresa abajo en la carta desde 2020. Las que aún no salen vienen vacías

def get(path):
    req = urllib.request.Request(f"{API}/{path}", headers={"User-Agent": "mis-mazos"})
    return json.load(urllib.request.urlopen(req, timeout=60))
def save(name, data):
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "js", name)
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))

paths = ["en/series/tcgp", "en/sets", "en/cards", "es/cards"] + [f"en/cards?{q}" for q in KINDS.values()] + [f"en/cards?category=Pokemon&types={t}" for t in TYPES.values()] + [f"en/cards?category=Pokemon&stage=eq:{s}" for _, s in STAGES] + [f"en/cards?regulationMark=eq:{m}" for m in MARKS]
with ThreadPoolExecutor(4) as ex:
    pocket, sets, en, es, *groups = ex.map(get, paths)
pocket = {s["id"] for s in pocket["sets"]}   # Pokémon TCG Pocket no son cartas de papel
set_of = lambda c: c["id"].rsplit("-", 1)[0]

kind, types = {}, defaultdict(str)
for k, g in zip(KINDS, groups):   # las categorías generales van al final: solo llenan lo que no tenga tipo
    for c in g: kind.setdefault(c["id"], k)
for k, g in zip([*TYPES, *(n for n, _ in STAGES)], groups[len(KINDS):]):   # "pL0" = Pokémon, Rayo, Básico
    for c in g: types[c["id"]] += k
mark = {c["id"]: m for m, g in zip(MARKS, groups[-len(MARKS):]) for c in g}

# A unas 900 cartas (casi todas GX) TCGdex no les pone etapa: se toma de la misma especie. "Kingdra GX" es Fase 2, como Kingdra
OTHER = re.compile(r"VMAX|VSTAR|V-UNION|BREAK|LV\.X|LEGEND|^(M|Mega|Primal) ")   # no son Básico, Fase 1 ni Fase 2
species = lambda n: re.sub(r"^(.*'s|Alolan|Galarian|Hisuian|Paldean|Shining|Light|Dark|Radiant) |[ -](ex|EX|GX|V)( δ)?$| δ$", "", n)
seen = defaultdict(Counter)
for c in en:
    if set_of(c) not in pocket and not OTHER.search(c["name"]):
        for s in re.findall("[012]", types.get(c["id"], "")):
            for n in {c["name"], species(c["name"])}: seen[n][s] += 1
def stage(name):
    if OTHER.search(name): return ""
    if "&" in name or re.search(r"[ -]EX$", name): return "0"   # las parejas GX y las EX de 2012 a 2016 son Básicas
    best = seen[name] or seen[species(name)]
    return best.most_common(1)[0][0] if best else ""
for c in en:
    if set_of(c) not in pocket and c["id"] not in kind and not re.search("[012]", types.get(c["id"], "")): types[c["id"]] += stage(c["name"])

names, by_set = {}, {}
for c in en:
    s = set_of(c)
    if s in pocket: continue
    img = c.get("image", "")
    base, _, last = img.rpartition("/")
    o = by_set.setdefault(s, {"img": base, "cards": [], "marks": ""})
    if base and not o["img"]: o["img"] = base
    n = names.setdefault(c["name"], len(names))
    row = [c["localId"], n, kind.get(c["id"]) or "p" + types.get(c["id"], "")]
    if img: row.append(1 if (base, last) == (o["img"], c["localId"]) else img)
    assert c["id"] == f'{s}-{c["localId"]}', c
    o["cards"].append(row)
    o["marks"] += mark.get(c["id"], " ")   # una letra por carta, en el mismo orden
with ThreadPoolExecutor(8) as ex:   # la fecha de salida solo viene en el detalle de cada expansión
    date = dict(ex.map(lambda s: (s["id"], get(f"en/sets/{s['id']}").get("releaseDate") or ""), [s for s in sets if s["id"] not in pocket]))
total = {s["id"]: s["cardCount"]["total"] for s in sets}
for s in total:   # TCGdex anuncia algunas expansiones sin cartas: se anotan para que la página no las pida cada vez
    if s not in pocket: by_set.setdefault(s, {"img": "", "cards": [], "marks": ""})
save("cartas.json", {"names": list(names), "sets": {s: [total.get(s, 0), o["img"], o["cards"], date.get(s, ""), o["marks"].rstrip()] for s, o in by_set.items()}})

count = Counter(c["name"].strip() for c in en + es if set_of(c) not in pocket)
save("nombres.json", [n for n, _ in sorted(count.items(), key=lambda x: (-x[1], x[0]))])
print(sum(len(o["cards"]) for o in by_set.values()), "cartas,", len(by_set), "expansiones,", len(count), "nombres")
