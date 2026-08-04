# SkillTree — MAP tab rebuild spec

A build guide for recreating the **MAP** view of `skilltree.altari.ai` with your own data.
Captured 2026-07-31. Colours, radii, angles and constants below were read out of the live page.

Companion: `skilltree_chart_rebuild_spec.md` covers the CHART tab. The two views share a data set but almost nothing else — different page, different CSS, different data shape.

---

## 1. What the view is

**A two-state zoomable star map.** The same tree is drawn twice at different scales, and zoom itself is the navigation between them.

| State | What you see |
|---|---|
| `sky` | All 7 departments as constellations arranged on a wheel around a central knowledge-base core |
| `fan` | One department, exploded into a 182° fan of job nodes rising from a root |

![Sky overview](screenshots-map/01-sky-overview.png)

![Fan view](screenshots-map/07-fan-view.png)

Rendered with **DOM + SVG, no canvas** — every node is a positioned `<div>`, every link an SVG `<path>`. That matters for the rebuild: it means CSS transitions do the animation work and everything is hit-testable for free.

---

## 2. State machine

```
        zoom in / click a department
sky  ─────────── dive(i) ───────────▶  fan
     ◀────────── rise() ─────────────
        zoom out below 0.43×  /  "← ALL DEPARTMENTS"
```

The clever bit — zoom and navigation are the same gesture:

```js
function zoomStep(dir){
  if (state === 'sky') { if (dir > 0) dive(focusedIdx()); return; }
  scaleT = clampZFan(scaleT * (dir > 0 ? 1.25 : 0.8));
  if (scaleT <= 0.43 && dir < 0) rise();
}
```

Zooming in from the sky doesn't magnify the wheel, it *enters* the focused department. Zooming out past 0.43× in a fan doesn't shrink it, it *exits*. One continuous scroll traverses the whole hierarchy. Copy this.

In `sky`, the wheel rotates rather than the camera panning:

```js
function stepWheel(d){
  if (state !== 'sky') return;
  wheelT = 180 + Math.round((wheelT - 180) / W_STEP) * W_STEP - d * W_STEP;
}
```

`wheelT` is a target angle that a spring loop eases toward, snapped to `W_STEP` increments so a department always lands centred.

---

## 3. Layout constants

Everything is polar. One helper does all placement:

```js
const P = (r, a) => [r * Math.sin(a), -r * Math.cos(a)];   // radius, angle → x,y
```

### Sky — the wheel

```js
const N       = TREE.length;      // 7
const W_STEP  = 360 / N;          // 51.43° between departments
const R_ROOT  = 310;              // radius of the department hubs
const D       = 470;              // radius of the department name labels
const SPAN    = 140 * Math.PI/180 // fan span of each mini constellation
const TEAM_W  = 132, FN_Y = 560, ROOT_Y = 790, JOB_STEP = 56, TREE_PAD = 150;
```

```js
function layoutWheel(){
  treeMeta.forEach((m,i) => {
    const deg = wheelA + i * W_STEP;
    const a   = deg * Math.PI/180;
    m.el.style.left = (R_ROOT * Math.sin(a)) + 'px';
    m.el.style.top  = (-R_ROOT * Math.cos(a)) + 'px';
    m.rot.style.transform = `rotate(${deg}deg)`;      // constellation points outward
    m.wn.style.left = (D * Math.sin(a)) + 'px';       // label on a wider ring
    m.wn.style.top  = (-D * Math.cos(a)) + 'px';
  });
  spokesEl.style.transform = `rotate(${wheelA}deg)`;
}
```

Each constellation sits at `R_ROOT` and is *rotated to face outward*, so its branches always grow away from the centre. Labels ride a second ring at `D = 470`, unrotated so text stays horizontal. The spokes SVG rotates with the wheel as one piece.

### Fan — one department

```js
const FAN_SPAN = 182 * Math.PI/180;   // slightly over a half-circle
const R0       = 248;                 // first ring
const R_BASE   = 410;                 // job rings start here
const R_STEP   = 214;                 // ring spacing
```

Guide arcs are drawn at `R_BASE + R_STEP × {0.5, 2, 3.6}` at 6% stroke opacity — faint concentric rings that give depth without competing with the nodes. Jobs are laid out by walking a cursor from `-FAN_SPAN/2` and allocating angular width per function.

### Ambience

```js
const STAR_N = innerWidth < 700 ? 70 : 220;   // background .bgstar divs, CSS twinkle
const LOWFX  = innerWidth < 700;              // disables the expensive effects
```

220 twinkling divs plus SVG `<animateMotion>` particles travelling the spokes. `LOWFX` is the whole mobile strategy — one flag, checked at every expensive branch.

---

## 4. Design tokens

Dark by default, with a `body.light` variant.

```css
:root{
  --bg:#0E1118;
  --ivory:#E9E4D6;      /* primary node fill + text */
  --ivory-2:#B9B4A6;
  --ink-2:#8A8DA0;
  --ink-3:#565A6E;
  --copper:#C58B5F;     /* accent: links, skill dots, "NAVIGATION", progress */
  --line:rgba(233,228,214,.1);
  --lnrgb:233,228,214;  /* raw channels, for rgb(var(--lnrgb)) with variable alpha */
  --badge-glyph:#181a24;
  --glass:rgba(14,17,24,.85);
}
body{
  font-family:"Plus Jakarta Sans",-apple-system,BlinkMacSystemFont,system-ui,sans-serif;
  background: radial-gradient(circle, rgba(232,235,242,.05) 1px, transparent 1px)
              0 0 / 14px 14px  rgb(32,36,45);
  cursor: grab;
}
```

Two details worth stealing: `--lnrgb` as raw channels so any rule can do `rgb(var(--lnrgb))` at its own alpha; and `cursor:grab` on `body` — the whole page reads as draggable before you touch it.

The same 14px dot-grid as the CHART tab, so the two views feel like one product despite sharing no other CSS.

### Department colours

```js
Sales        #FF9D5C     Deals        #EF4444
Marketing    #A78BFA     Operations   #5EEAD4
Intelligence #7DD3FC     Customer     #FB7185
Back Office  #FACC15
```

Used for the hub ring, the skill dots on branches, and the leading dot in search results. Node bodies stay ivory — colour marks *which* department, never *what state*.

---

## 5. Node states — the visual language

This is the core encoding, and it's the opposite of the CHART tab's. There, darkness meant automation. Here, **fill weight means automation**:

| Class | Autonomy | Style |
|---|---|---|
| `.node.deployed` | Fully autonomous | Solid `--ivory` fill, dark glyph, 1px ring + drop shadow |
| `.node.dev` | Human-assisted | 7% ivory fill, `1.5px solid rgba(233,228,214,.7)` border, ivory glyph |
| `.node.plan` | Manual / human-led | 3% ivory fill, `1.5px solid rgba(233,228,214,.18)` border — visibly dim |

```css
.node{
  position:absolute; width:74px; height:74px; margin:-37px 0 0 -37px;
  border-radius:50%; display:grid; place-items:center; cursor:pointer;
  opacity:0;
  transition: transform .18s, box-shadow .18s, opacity .3s;
  animation: nodepop .45s cubic-bezier(.2,.9,.3,1.4) var(--d,0s) 1 forwards;
}
.node.deployed{ background:var(--ivory);
  box-shadow:0 0 0 1px rgba(233,228,214,.25), 0 4px 18px rgba(0,0,0,.5); }
.node.deployed svg{ stroke:var(--badge-glyph); }
.node.dev { background:rgba(233,228,214,.07); border:1.5px solid rgba(233,228,214,.7); }
.node.plan{ background:rgba(233,228,214,.03); border:1.5px solid rgba(233,228,214,.18); }
```

The site states this in its own legend: *filled = fully autonomous, outlined = human-assisted, dim = human-led, a coloured ring is your own mark.*

Nodes stagger in via `--d` set per node, so a fan assembles outward from the root instead of appearing at once.

![Selected node](screenshots-map/12-node-selected.png)

`.node.selected` gets two pseudo-element rings and a name label; the selected job's skills sprout labelled child dots. Everything else gets `.faded`.

---

## 6. DOM anatomy

```
body
├── #stars                    ← 220 × .bgstar, CSS twinkle
├── #viewport
│   └── #world                ← pan/zoom transform lives here
│       ├── #sky
│       │   ├── svg#spokes    ← orbit circles, spokes, <animateMotion> particles
│       │   ├── #hub          ← .core svg with a .spinslow group, + .hubhit
│       │   └── .tree.mini ×7 ← .rot > .scaler > .hit   +   .wname > .nm/.sb
│       └── #fanwrap          ← built on dive(), destroyed on rise()
├── .chrome#topbar            ← .topleft(#fsbtn,#topsearch) · nav#tabs · #topright(#state-name,#counts,#bookcall)
├── button#back               ← "← ALL DEPARTMENTS"
├── .edge-dept#edge-l / #edge-r   ← vertical neighbour names
├── button.wchev#wchev-l / -r     ← wheel prev/next
├── #card                     ← job detail panel
├── #reader                   ← SKILL.md modal
├── #search                   ← command palette
├── #about / #helpdlg         ← doctrine panel / CTA dialog
└── #controls                 ← ? − zoom% + Fit
```

Note the transform split on each mini tree: `.rot` applies the wheel angle, `.scaler` applies scale, `.hit` is a separate hit area. Keeping rotate and scale on different elements avoids fighting a single composed matrix during animation.

![Top bar](screenshots-map/04-topbar.png)
![Zoom controls](screenshots-map/05-zoom-controls.png)
![Edge labels and chevrons](screenshots-map/10-edge-dept-chevrons.png)

`html.embed` and `html.fanlock` hide chrome subsets for embedded/locked modes — worth keeping if you ever iframe the thing.

---

## 7. The centre: knowledge base as node zero

![Hub core](screenshots-map/02-sky-hub-core.png)

```js
const HUB_DOM = { name:'HUB' }, HUB_JOB = { name:'Company Knowledge Base' };
const HUBF = Math.min(1, N/7);
const NCL  = Math.max(4, Math.round(11 * HUBF));
```

The centre of the wheel is a real, clickable job — **Company Knowledge Base** — rendered as a dense particle cloud rather than a node. Every department's `BUILDS ON` chain terminates there.

From the site's own doctrine panel: *"Every AI department starts at the same node… No knowledge base, no autonomy."* The layout is the argument — it's the only thing at radius zero, and every spoke leads to it.

![Doctrine panel](screenshots-map/17-about-doctrine.png)

---

## 8. Department constellation (sky)

![Constellation](screenshots-map/03-sky-dept-constellation.png)

Each `.tree.mini` is the department's full job tree at miniature scale: a hub node in the department colour, branches fanning across `SPAN` (140°), plain white dots for jobs, small coloured dots for skills. Below it, `.wname` carries `.nm` (serif caps name) and `.sb` (` · `-joined function list).

Departments are readable as *shapes* at this zoom — Sales is dense and deep, Customer is sparse. That silhouette is the information; you can compare automation coverage across a business before reading a single label.

---

## 9. Fan view (dived)

![Fan root](screenshots-map/08-fan-root-and-label.png)
![Function labels](screenshots-map/09-fan-function-labels.png)

- Root node in department colour at bottom-centre, name in serif caps beneath, functions as a subtitle.
- Job nodes fan upward across 182°, grouped by function, laid out on rings at `R_BASE + n·R_STEP`.
- Function labels (`TARGETING`, `LEAD SOURCING`, …) float at the outer edge of each group with a job count.
- Copper dots on branches are skills; they get labels when the parent job is selected.
- A giant ghosted department wordmark sits behind everything.
- `#edge-l` / `#edge-r` name the neighbouring departments vertically at the screen edges — a permanent sense of place in the wheel.

![Dive transition](screenshots-map/06-dive-transition.png)

Mid-dive the fan hasn't drawn yet: wordmark, back button and edge labels land first. Worth reproducing — it makes a heavy re-render feel intentional.

---

## 10. Job card

![Job card](screenshots-map/11-job-card.png)

A left-docked panel, not a right drawer (the CHART tab uses the right). Anatomy:

```
#card
├── button.c-x
├── .c-state        ← autonomy eyebrow, e.g. "FULLY AUTONOMOUS"
├── .c-name         ← job name  + span.c-found ("START HERE" badge)
├── .c-crumb        ← "Sales · Targeting"
├── .c-desc
├── .c-skillcue     ← "1 runnable skill file ships with this job" + Preview
├── .c-skills       ← "BREAKS INTO" + skill slug chips
└── .c-deep
    ├── YOUR STATUS   → .my        (Not started | In development | Live)
    ├── YOUR NOTES    → textarea.c-note-in
    ├── BUILDS ON     → .reqs      (→ Company Knowledge Base)
    ├── WHAT IT REPLACES → .c-replaces
    ├── THE LADDER    → .ladder    (human-led / human-assisted / fully autonomous)
    ├── THE HUMAN     → .c-notes
    ├── BUILD NOTES   → .c-notes
    └── FILES         → .files.locked
button.cta#needhelp   ← "Need help building this?"
```

### Personal state — the thing that makes it a tool

```js
const MY_KEY = 'skilltree-my', NOTES_KEY = 'skilltree-notes';

function setMy(dom, job, v){
  if (v) MY[myKey(dom,job)] = v; else delete MY[myKey(dom,job)];
  localStorage.setItem(MY_KEY, JSON.stringify(MY));
}
```

Per-job status (`not started` / `in development` / `live`) and free-text notes persist to `localStorage`. Marking a job **live** rings its node in the department colour and increments the header counter.

![Progress counter](screenshots-map/13-progress-counter.png)

`0 OF 22 LIVE · YOUR TREE`. This converts a static diagram into a personal audit surface — the single highest-value feature to port, and it's ~30 lines.

---

## 11. Skill reader

![Skill reader](screenshots-map/14-skill-reader.png)

Modal that renders a skill's `SKILL.md`:

- Header: skill name + `SKILL.MD` badge, `COPY`, close.
- Glance card: **AT A GLANCE** / **NEEDS** (API keys) / **COVERS ON THE MAP** (job chips).
- Rendered markdown body (`mdRender` + `iconifyMd`; `MD_EMOJI_RE` strips decorative emoji before render — a nice touch for keeping third-party markdown on-brand).
- Paywall: body fades out mid-section into a "Full file locked" panel with pricing.

If your rebuild has no paywall, drop the fade and render the whole file — the layout works either way.

---

## 12. Search

![Search palette](screenshots-map/15-search-palette.png)

A centred command palette, and **cross-department** — unlike CHART, which dims within the active department only. Each row: department-coloured dot, job name, `Dept · Function` breadcrumb. Selecting calls `jumpToJob()`, which dives to the right department, frames the node and opens its card.

Given the map's depth, search is the primary navigation for anyone who knows what they're looking for. Build it early.

---

## 13. Data model

Note this differs from the CHART tab's shape: `functions` here, `teams` there, and there is **no `wave`** — sequence is expressed by tree depth instead.

```ts
interface MapJob {
  name:   string;
  desc:   string;
  skills: string[];                 // slugs → skill registry
  tools:  string[];
  level: 'autonomous' | 'assisted' | 'manual';   // → .deployed / .dev / .plan
}

interface MapFunction { name: string; jobs: MapJob[]; }

interface MapDept {
  name:      string;
  sub:       string;                // " · "-joined function list
  color:     string;                // hex, drives hub ring + skill dots
  intro:     string;                // ~360 chars, shown on dive
  functions: MapFunction[];
}

const TREE: MapDept[];              // 7
const DCOL = TREE.map(d => d.color);
```

Verified by walking `TREE` directly: **7 departments · 34 functions · 137 jobs · 291 unique skill slugs** (the site's panel rounds to "~296"; it also advertises 78 runnable skill files). Functions per department: Sales 5, Deals 5, Marketing 5, Operations 5, Intelligence 5, Customer 3, Back Office 6.

### Two gotchas worth knowing before you port the data

**1. The level enum is different.** MAP uses `manual`, CHART uses `human-led`. Same concept, different string — if you share one dataset between the two views, normalise it.

**2. The MAP is missing 28 jobs.** Level counts on the map are:

| Level | Map count |
|---|---|
| `autonomous` | 94 |
| `assisted` | 35 |
| `manual` | 8 |
| **Total** | **137** |

That matches the CHART tab's *staged grid* exactly — but CHART also has 28 **always-on human-led** jobs (4 per department: "Offer & positioning", "Key-account relationships", and so on) held in a separate `humanLed[]` array. Those have no wave, so they have no position in a tree, and **they simply do not exist on the map**.

So the map shows 137 of the product's 165 jobs. If your rebuild needs to be complete, decide deliberately where always-on jobs live — a ring outside the fan, a separate list, or the CHART view only. The original quietly drops them.

---

## 14. Build order

1. Dot-grid background, tokens, `#stars` field. Static, but it sets the whole mood.
2. `TREE` data with one department.
3. Polar helper `P(r,a)` + `layoutWheel()`. Place hubs and labels; verify they orbit correctly.
4. `.tree.mini` renderer — hub, branches, job dots — with `.rot`/`.scaler` split.
5. Node state classes. Confirm the three fills read as distinct at small scale.
6. Pan/zoom on `#world`, then wire `zoomStep` to `dive`/`rise`.
7. `buildFan()` with `FAN_SPAN`, `R0`, `R_BASE`, `R_STEP` + guide arcs.
8. `#card`, then `localStorage` status/notes and the progress counter.
9. Search palette + `jumpToJob`.
10. Skill reader, about panel, chevrons, edge labels, stagger animations.

Steps 1–6 give you the feel. Step 8 is what makes it useful.

---

## Appendix — screenshot index

| File | Shows |
|---|---|
| `01-sky-overview.png` | Full sky: 7 constellations + hub |
| `02-sky-hub-core.png` | Central knowledge-base particle cloud |
| `03-sky-dept-constellation.png` | One department at sky scale |
| `04-topbar.png` | Search, tabs, CTA |
| `05-zoom-controls.png` | ? − zoom% + Fit |
| `06-dive-transition.png` | Mid-dive: wordmark before fan renders |
| `07-fan-view.png` | Full fan for Sales |
| `08-fan-root-and-label.png` | Root node + serif wordmark |
| `09-fan-function-labels.png` | Function labels with job counts |
| `10-edge-dept-chevrons.png` | Neighbour label + wheel chevron |
| `11-job-card.png` | Full job card, all sections |
| `12-node-selected.png` | Selected node rings + skill child labels |
| `13-progress-counter.png` | "0 OF 22 LIVE · YOUR TREE" |
| `14-skill-reader.png` | SKILL.md reader with paywall fade |
| `15-search-palette.png` | Cross-department search |
| `16-help-cta.png` | "Want this built for you?" dialog |
| `17-about-doctrine.png` | Doctrine / legend panel |
