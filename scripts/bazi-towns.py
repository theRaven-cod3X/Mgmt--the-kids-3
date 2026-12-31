# Writes crossroads/bazi-towns.js, the towns a grown-up can type as a birthplace in the Journey of Life.
# The data is GeoNames' list of towns with 15,000 people or more (geonames.org, CC BY 4.0), taken from the file
# cities15000.json of the Python package geonamescache 3.0.2. Not needed to run the site:
#   pip download geonamescache==3.0.2 --no-deps, unpack it, then
#   python3 scripts/bazi-towns.py <geonamescache/data/cities15000.json> crossroads/bazi-towns.js
import json, re, sys, unicodedata

SCRIPTS = [('cyrillic', 0x400, 0x4ff), ('greek', 0x370, 0x3ff), ('hebrew', 0x5d0, 0x5ea), ('arabic', 0x600, 0x6ff), ('devanagari', 0x900, 0x97f),
           ('bengali', 0x980, 0x9ff), ('thai', 0xe00, 0xe7f), ('kana', 0x3040, 0x30ff), ('han', 0x4e00, 0x9fff), ('hangul', 0xac00, 0xd7af)]


def script(name):
    found = set()
    for ch in name:
        if not ch.isalpha():
            continue
        code = ord(ch)
        if code < 0x250 or 0x1e00 <= code < 0x1f00:
            found.add('latin')
        else:
            found.add(next((key for key, low, high in SCRIPTS if low <= code <= high), 'other'))
    return found.pop() if len(found) == 1 else 'other'


def plain(name):
    return re.sub(r'[\W_]', '', ''.join(c for c in unicodedata.normalize('NFD', name.lower()) if not unicodedata.combining(c)))


def names(town):
    """The town's name, and for a big one its names in other languages. A name that another one begins with is left out: the search looks at beginnings."""
    europe, people, kept, count = town['timezone'].startswith('Europe/'), town['population'], [town['name']], {}
    for other in town['alternatenames'] if people >= (100_000 if europe else 500_000) else []:
        kind, key = script(other), plain(other)
        if kind == 'other' or len(other) < 2 or not key or re.search(r'[/|@\t\n\'"`\\]', other):
            continue
        if kind == 'latin' and (not (europe or people >= 1_000_000) or not other[0].isupper() or other.isupper() or len(other) < 4 or ' ' in other):
            continue
        if kind != 'latin' and people < 500_000 or any(plain(one).startswith(key) for one in kept):
            continue
        shorter = next((one for one in kept[1:] if key.startswith(plain(one))), None)
        if shorter:
            kept[kept.index(shorter)] = other
            continue
        if count.get(kind, 0) >= ((40 if europe else 5) if kind == 'latin' else 2):
            continue
        count[kind] = count.get(kind, 0) + 1
        kept.append(other)
    return [re.sub(r"[/|@\\`]", ' ', one).replace("'", '’') for one in kept]


groups = {}
for town in sorted(json.load(open(sys.argv[1])).values(), key=lambda one: (-one['population'], one['geonameid'])):
    state = '-' + town['admin1code'] if town['countrycode'] == 'US' else ''
    size = min(9, max(0, len(str(town['population'])) - 4) * 2 + (int(str(town['population'])[0]) >= 4))
    groups.setdefault(f"{town['countrycode']}{state} {town['timezone']}", []).append(f"{'/'.join(names(town))}@{round(town['longitude'] * 10)}{size}")
lines = [f"{key}|{'|'.join(towns)}" for key, towns in sorted(groups.items())]
open(sys.argv[2], 'w', encoding='utf-8').write('''// Towns for a birthplace in the Journey of Life, with their time zone and their longitude to a tenth of a degree. It is loaded
// whole, only when a grown-up is asked for a place, and searched on the device, so no server learns which town was typed.
// Data: GeoNames (geonames.org), towns with 15,000 people or more, CC BY 4.0; other names chosen and coordinates rounded
// by scripts/bazi-towns.py, which writes this file. Do not edit it by hand.
// One line for each country (in the United States, state) and time zone. A town: names, @, longitude times ten, one digit for its size.
export default `
''' + '\n'.join(lines) + '\n`;\n')
print(sum(len(one) for one in groups.values()), 'towns')
