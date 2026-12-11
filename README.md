# Melville's Manhattan 🐋

Walk Herman Melville's New York, 1819–1891, in an illustrated, playable historical atlas.

Explore a parchment-and-ink, low-poly Manhattan of the late nineteenth century as the old
customs inspector himself. Find the six red markers — the true places of
Melville's island — read their stories, collect their artifacts, and chart
them all to unlock the epilogue.

[Compare the Battery, the Hudson River and Melville’s house before and after the waterfront update](docs/harbor-comparison.webp)

**The six sites** (after the chart in *"Plaque Honors Melville, New York's
Own,"* The New York Times, January 19, 1982):

1. **The house, 104 East 26th Street** (1863–1891) — where he wrote
   *Battle-Pieces*, *Clarel*, and *Billy Budd*, and where he died.
2. **The birthplace, 6 Pearl Street** (August 1, 1819) — near the Battery.
3. **The day job** — District Inspector of Customs at the Gansevoort Street
   pier, $4 a day from 1866 to 1885, and never a raise.
4. **The later post** — his station moved uptown along the East River late
   in his career.
5. **Diana** (1890–91) — Saint-Gaudens's gilded archer atop Stanford White's
   new Madison Square Garden, a block from his stoop.
6. **The Third Avenue El** — the old square-rig sailor's commute.

## Playing

Open the Field guide from the cover or the book button while exploring to review the controls and browse the artifacts you have collected.

- **W A S D** / arrow keys to walk; **E** or the on-screen button to visit a site
- **Drag** or hold **J / L** to look around. **Scroll** or hold **+ / −** to bring the camera in or out. On touch screens, the left thumb walks and the right thumb looks around.
- **M** (or the Chart View button) toggles a bird's-eye view of the whole island, in the spirit of the original 1982 map
- **Tap** any pin or landmark, on the streets or from the chart, to read its story; a site is charted only on foot, standing at its marker
- A **boat** lies at the landing on the tip of the Battery, where the walk begins: board it from the end of the stage (**E**, or the on-screen button) to cross to the Statue of Liberty, walk round her ramparts, and ride back
- At **the Third Avenue El**, walk up either staircase to watch the train from the platform. Walk back down the same way or cross beneath the landing at street level.
- **Escape** closes an open card
- The compass names the nearest uncharted site and gives its distance in paces. Pick a site in the Chart Key or choose **Set as destination** on a distant site’s card. The needle points toward it on foot, and a line shows the bearing on the chart. Select it again to return to the nearest uncharted site.
- Charted sites are remembered between visits ("begin a new chart" on the
  title screen starts over); the ♪ button mutes the sound
- Chart all six and the tide turns — watch for it, or skip with any key

## Landmarks

Beyond the six Melville sites, the island carries the landmarks of his New
York in the late nineteenth century, including the Statue of Liberty
(1886, her copper still brown; a steam launch crosses to Bedloe's Island
from the Battery), Castle Williams on Governors Island, Castle
Garden, City Hall (1812), Federal Hall with its Washington statue (1883),
Trinity Church (1846), the Tribune (1875) and Western Union (1875)
buildings, the gold-domed World Building (1890), Cooper Union (1859),
Union Square with the equestrian Washington (1856), the Fifth Avenue Hotel
(1859), Madison Square Garden with Saint-Gaudens's Diana, the Brooklyn
Bridge (1883), and the Third Avenue El (1878). Landmark names fade in as
you approach on foot, and all are labeled in the chart view.

## Tech

- [Three.js](https://threejs.org/) r160 and its BufferGeometryUtils and RoomEnvironment add-ons are bundled in `vendor/three/` under the MIT license. EB Garamond and IM Fell English SC are served from `assets/fonts/` with their SIL Open Font Licenses. All game resources load from the static host.
- Vanilla JS/HTML/CSS — **no build step, no dependencies to install**
- Period storefronts share a texture atlas. The game draws signs, stocked
  windows, masonry and sailcloth on canvas. Photographic tiles cover the cobbles,
  gravel, grass, quay walls and decking. Ground shadows and walking heights
  come from the generated buildings and paving.
- The soundscape is procedural too: wind, harbor surf, the bell buoy, gulls,
  footsteps, the El's whistle, and the ships' horns are all synthesized with
  the Web Audio API. The bell buoy follows your camera in stereo as you turn.
- Coal smoke from the locomotive and the steamers is a single `THREE.Points`
  cloud (one draw call). A wraparound cloud painting drifts over the harbor and takes on the colors of dusk.
- The harbor's swell runs in the water's vertex shader, and the same wave is
  evaluated in JS so every hull rides it. The shader also pales the shallows
  along each shore (from a small baked distance-to-land texture), flecks the
  tallest crests, and reflects the sky. Close to shore, a small additional
  render captures silhouettes of ships, the bridge and waterfront for the
  moving reflections. It switches off on the chart and at lower shadow detail.
- Fixed scenery is batched by material and district so distant street detail
  can leave the camera's view in groups. Animated vessels and the train retain
  their own material batches. Lamps share instanced geometry. Distant lamps
  and pedestrians use simpler models.
- After a brief shader warm-up, rendering idles on the cover. During sustained
  low frame rates, the renderer can reduce pixel density, shadow detail and
  water mesh density. The scenery behind an open reading dialog updates at
  most ten times a second while the simulation and sound continue.
- Progress is saved to `localStorage`, so the chart survives a reload

## Run locally

Any static file server works:

```sh
npx serve .
# or
python3 -m http.server 8000
```

Then open http://localhost:8000.

### Browser checks

With the server running, use Python and Playwright in a separate terminal.
Set `CHROMIUM_PATH` to an existing Chromium executable to skip the browser download.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/chart_walk.py http://localhost:8000
python tests/waterfront.py http://localhost:8000
python tests/voyage.py http://localhost:8000
python tests/el_station.py http://localhost:8000
```

The chart test drives the controls and restores an older save. The waterfront
test inspects the generated lots, paving, camera and collisions. The voyage
test advances the game clock through both crossings, visits each marker,
and checks the ending and reload with both motion preferences. The El test
walks both stairways, checks the platform edges and site visit, and measures
cross-street clearance against the rendered geometry in three city layouts.

## Deploy on Vercel

Import the GitHub repository in Vercel and choose:

- **Framework preset:** Other
- **Build command:** none
- **Output directory:** `./` (the repo root)

Vercel will serve `index.html` as a static site.

## Sources

- Aljean Harmetz, ["Plaque Honors Melville, New York's Own,"](https://www.nytimes.com/1982/01/19/books/plaque-honors-melville-new-york-s-own.html) *The New York Times*, Jan. 19, 1982
- [Herman Melville's New York — NYC Department of Records](https://www.archives.nyc/blog/2024/9/13/herman-melvilles-new-york)
- [Moby Dick: Herman Melville's Epic Journey Began on Gansevoort Street — Village Preservation](https://www.villagepreservation.org/2017/11/14/moby-dick-herman-melvilles-epic-journey-began-on-gansevoort-street/)
- [Herman Melville — Flatiron NoMad history](https://flatironnomad.nyc/history/herman-melville/)
- [Birthplace of Herman Melville historical marker](https://www.hmdb.org/m.asp?m=127940)


## Material credits

The five WebP tiles in `assets/materials/` are resized color maps from
[Poly Haven](https://polyhaven.com/license), released under CC0.

- Rob Tuytel provided [Cobblestone Floor 05](https://polyhaven.com/a/cobblestone_floor_05), [Gravel Ground 01](https://polyhaven.com/a/gravel_ground_01), [Large Sandstone Blocks](https://polyhaven.com/a/large_sandstone_blocks) and [Old Planks 02](https://polyhaven.com/a/old_planks_02).
- Charlotte Baglioni provided [Grass Ground](https://polyhaven.com/a/grass_ground).
