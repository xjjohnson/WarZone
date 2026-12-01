# Imagery licence review (chunk 1.2)

Purpose: make sure no satellite or map imagery baked into the game blocks a release. Rule from the design (section 17): public domain by default; anything else needs a clear licence and attribution, and the Terrain view is the fallback.

This review is from known licence terms and has not been checked against each provider's current page. Re-confirm before any imagery is baked into a release pack.

| Source | Licence | Usable? | Notes |
|---|---|---|---|
| OpenStreetMap data (roads, places, boundaries) | ODbL | Yes, with attribution | "© OpenStreetMap contributors" is shown in the map footer. Share-alike applies to the database, not to the game code. |
| Terrarium elevation tiles (Mapzen, from SRTM and USGS 3DEP) | Public domain sources, attribution requested | Yes | Used now for hillshade and passes. |
| Natural Earth (borders, coast, prototype) | Public domain | Yes | Used by the prototype pack. |
| USGS Landsat and NASA Blue Marble | Public domain (US government) | Yes | Coarse (15 to 500 m); good for the region view, soft at city zoom. |
| NAIP aerial imagery (USDA) | Public domain | Yes | 1 m, sharp, but a large download for 11 states; needs reduction to fit the 120 MB budget. |
| NLCD land cover (USGS) | Public domain | Yes | For stylised terrain colouring. |
| Sentinel-2 cloudless (EOX) | CC BY-NC-SA for the free version | No | Non-commercial terms; avoid even though the game is free, in case that changes. |
| Google, Bing, Esri, Mapbox imagery | Proprietary, no baking or offline caching | No | Not allowed. |

## Recommendation
1. Satellite view uses Landsat or Blue Marble at region zoom and a stylised look (terrain plus land cover) closer in. This stays public domain and inside the size budget.
2. NAIP is the later upgrade for a sharper city view, as an optional art pack, once pack size is measured.
3. Show an attribution line for every source in use (already done for OSM and elevation).

## Open question for Justin
Design question 11: is a stylised satellite look (terrain plus land cover) acceptable at city zoom if public-domain imagery is too coarse? Default until answered: yes.
