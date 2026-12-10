#!/usr/bin/env python3
"""Scan Google Places (New) for home-improvement businesses across Lancashire and
Greater Manchester, then count/list those with enough reviews and a high rating.

Text Search returns at most 60 places per query, so each search starts on a grid
and any cell that comes back full (60) is split into four smaller cells and
searched again. Results are de-duplicated by place ID and kept only when Google's
county (administrative_area_level_2) is in TARGET_COUNTIES.

Usage:
    GOOGLE_MAPS_API_KEY=... python3 scripts/places_area_scan.py OUT_DIR [query ...]
With no queries, all QUERIES run. Progress is cached in OUT_DIR/raw.json so a
re-run skips searches already done.
"""
import csv
import json
import os
import sys
import time
import urllib.error
import urllib.request
from collections import Counter

ENDPOINT = "https://places.googleapis.com/v1/places:searchText"
FIELDS = ",".join("places." + f for f in [
    "id", "displayName", "formattedAddress", "addressComponents", "nationalPhoneNumber",
    "websiteUri", "googleMapsUri", "rating", "userRatingCount", "businessStatus",
    "primaryTypeDisplayName", "types",
]) + ",nextPageToken"

# Regions: search rectangles (south, west, north, east) plus the Google county names
# (administrative_area_level_2) kept in the results. Pick one with REGION=...
REGIONS = {
    "lancs_gm": {
        # north block = Lancashire, south block = Greater Manchester + south/west Lancashire
        "areas": [(53.69, -3.10, 54.25, -2.04), (53.33, -3.00, 53.69, -1.90)],
        "counties": {"Greater Manchester", "Lancashire", "Blackpool", "Blackburn with Darwen"},
    },
    "yorkshire": {
        # Yorkshire and the Humber
        "areas": [(53.30, -2.57, 54.56, 0.15)],
        "counties": {"North Yorkshire", "West Yorkshire", "South Yorkshire", "East Riding of Yorkshire",
                     "York", "City of York", "Kingston upon Hull", "City of Kingston upon Hull",
                     "North Lincolnshire", "North East Lincolnshire"},
    },
}
REGION = os.environ.get("REGION", "lancs_gm")
AREAS = REGIONS[REGION]["areas"]
TARGET_COUNTIES = REGIONS[REGION]["counties"]
START_CELL_DEG = 0.12   # ~13km start cells
MIN_CELL_DEG = 0.015    # stop splitting below ~1.5km
# Split a full cell only if it still turned up this many new businesses. Businesses
# without a shop front are returned for every cell they serve, so without this a
# query like "emergency plumber" keeps splitting while finding nothing new.
MIN_NEW_TO_SPLIT = 15
# Hard stop on API calls per run (override with MAX_CALLS=...); each call is billed.
MAX_CALLS = int(os.environ.get("MAX_CALLS", "1200"))
QUERIES = {
    "builders": "Building",
    "roofers": "Roofing",
    "kitchen fitters": "Kitchens",
    "bathroom fitters": "Bathrooms",
    "double glazing windows and doors": "Windows & doors",
    "landscape gardeners": "Landscaping",
    "driveways and paving": "Driveways",
    "painters and decorators": "Decorating",
    "plasterers": "Plastering",
    "joiners": "Joinery",
    "loft conversions": "Lofts & extensions",
    "house extensions": "Lofts & extensions",
    "home renovation": "Renovation",
    "flooring fitters": "Flooring",
    "tilers": "Tiling",
    "fencing contractors": "Fencing",
    "damp proofing": "Damp proofing",
    "plumbers": "Plumbing & heating",
    "boiler installation": "Plumbing & heating",
    "electricians": "Electrical",
    # Home emergency repairs
    "emergency plumber": "Emergency plumbing",
    "emergency electrician": "Emergency electrical",
    "locksmith": "Locksmith",
    "boiler repair": "Boiler repair",
    "plumber": "Plumbing",
}


class Scanner:
    def __init__(self, key, cache):
        self.key, self.calls = key, 0
        self.cache = cache  # {"done": [...], "places": {id: place}}

    def page(self, body):
        headers = {"Content-Type": "application/json", "X-Goog-FieldMask": FIELDS}
        if self.key:
            headers["X-Goog-Api-Key"] = self.key
        if self.calls >= MAX_CALLS:
            raise SystemExit(f"Stopped at the {MAX_CALLS}-call limit; re-run to continue.")
        req = urllib.request.Request(ENDPOINT, json.dumps(body).encode(), headers)
        for attempt in range(6):
            try:
                with urllib.request.urlopen(req, timeout=40) as r:
                    self.calls += 1
                    return json.load(r)
            except urllib.error.HTTPError as e:
                msg = e.read().decode(errors="replace")
                if e.code in (429, 500, 502, 503) and attempt < 5:
                    time.sleep(2 ** attempt)
                    continue
                raise SystemExit(f"Places API error {e.code}: {msg[:500]}")
            except (urllib.error.URLError, TimeoutError):
                time.sleep(2 ** attempt)
        raise SystemExit("Places API unreachable")

    def cell(self, q, cat, s, w, n, e):
        body = {"textQuery": q, "pageSize": 20, "regionCode": "GB", "locationRestriction": {
            "rectangle": {"low": {"latitude": s, "longitude": w}, "high": {"latitude": n, "longitude": e}}}}
        got = new = 0
        for _ in range(3):  # Text Search serves at most 3 pages (60 results)
            data = self.page(body)
            if not data.get("places"):
                break  # Google can keep sending a page token after the results run out
            for p in data.get("places", []):
                got += 1
                old = self.cache["places"].get(p["id"])
                if old:
                    old["_cats"] = sorted(set(old["_cats"]) | {cat})
                else:
                    new += 1
                    p["_cats"] = [cat]
                    self.cache["places"][p["id"]] = p
            tok = data.get("nextPageToken")
            if not tok:
                break
            body = {**body, "pageToken": tok}
        if got >= 60 and new >= MIN_NEW_TO_SPLIT and (n - s) > MIN_CELL_DEG:
            mlat, mlon = (s + n) / 2, (w + e) / 2
            for box in ((s, w, mlat, mlon), (s, mlon, mlat, e), (mlat, w, n, mlon), (mlat, mlon, n, e)):
                self.cell(q, cat, *box)

    def run(self, q):
        if q in self.cache["done"]:
            return
        cat, before = QUERIES.get(q, q), self.calls
        for s, w, n, e in AREAS:
            lat = s
            while lat < n:
                lon = w
                while lon < e:
                    key = f"{q}|{lat:.3f}|{lon:.3f}"
                    if key not in self.cache.setdefault("cells", []):
                        self.cell(q, cat, lat, lon, min(lat + START_CELL_DEG, n), min(lon + START_CELL_DEG * 1.6, e))
                        self.cache["cells"].append(key)  # resume point if the call limit stops the run
                    lon += START_CELL_DEG * 1.6
                lat += START_CELL_DEG
        self.cache["done"].append(q)
        print(f"{q!r}: {self.calls - before} calls, {len(self.cache['places'])} places total", flush=True)


def county(p):
    for c in p.get("addressComponents", []):
        if "administrative_area_level_2" in c.get("types", []):
            return c.get("longText", "")
    return ""


def main():
    out = sys.argv[1]
    queries = sys.argv[2:] or list(QUERIES)
    os.makedirs(out, exist_ok=True)
    raw_path = os.path.join(out, "raw.json")
    cache = json.load(open(raw_path)) if os.path.exists(raw_path) else {"done": [], "places": {}}
    sc = Scanner(os.environ.get("GOOGLE_MAPS_API_KEY"), cache)
    try:
        for q in queries:
            sc.run(q)
    finally:
        json.dump(cache, open(raw_path, "w"))
        print(f"API calls this run: {sc.calls}")

    rows = []
    for p in cache["places"].values():
        cty = county(p)
        if cty not in TARGET_COUNTIES or p.get("businessStatus") == "CLOSED_PERMANENTLY":
            continue
        rows.append({
            "name": p.get("displayName", {}).get("text", ""),
            "county": cty,
            "trade": "; ".join(p["_cats"]),
            "google_category": p.get("primaryTypeDisplayName", {}).get("text", ""),
            "rating": p.get("rating", ""),
            "reviews": p.get("userRatingCount", 0),
            "phone": p.get("nationalPhoneNumber", ""),
            "website": p.get("websiteUri", ""),
            "address": p.get("formattedAddress", ""),
            "google_maps_url": p.get("googleMapsUri", ""),
            "place_id": p["id"],
        })
    rows.sort(key=lambda r: (-r["reviews"], r["name"]))
    with open(os.path.join(out, "all_businesses.csv"), "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]) if rows else ["name"])
        w.writeheader()
        w.writerows(rows)
    ten = [r for r in rows if r["reviews"] >= 10]
    print(f"In area: {len(rows)}; with 10+ reviews: {len(ten)}")
    print("10+ reviews by county:", Counter(r["county"] for r in ten))
    for lo in (5.0, 4.8, 4.5, 4.0):
        print(f"  10+ reviews and rating >= {lo}: {sum(1 for r in ten if (r['rating'] or 0) >= lo)}")


if __name__ == "__main__":
    main()
