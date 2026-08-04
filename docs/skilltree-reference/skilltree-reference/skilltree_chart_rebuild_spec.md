# SkillTree — CHART tab rebuild spec

A build guide for recreating the **CHART** view of `skilltree.altari.ai` with your own data.
Captured 2026-07-31. Every colour, size and rule below was read out of the live page, not eyeballed.

Companion data files (already extracted):

- `skilltree_autonomous_jobs.json` — 94 jobs + 68 skills
- `skilltree_human_assisted_jobs.json` — 35 jobs + 27 skills
- `skilltree_human_led_jobs.json` — 36 jobs (28 always-on + 8 staged)

---

## 1. What the view is

One sentence: **a matrix of autonomy level (rows) × rollout stage (columns), where each cell holds job cards, and clicking a card opens a right-hand detail drawer.**

![Sales board](screenshots/01-board-sales.png)

The whole screen is four regions:

| Region | Purpose |
|---|---|
| Top bar | Search, view switcher (MAP / DASHBOARDS / CHART), primary CTA |
| Department tabs | 7 tabs; each swaps the entire board |
| Headline + legend | Department name, autonomy summary sentence, 3-swatch legend |
| Board grid | Stage ribbon (header row) + 3 autonomy lanes |

Plus one overlay: the **detail drawer**, sliding in from the right.

---

## 2. Layout skeleton

The board is **not** a single CSS grid. It's a stack of independent grids that share one column template, which is what keeps the columns aligned:

```
#boardgrid
├── .ribbon                     ← grid, same columns as lanes
│   ├── .ribbon-corner          ← "ROLLOUT ORDER / first → last"
│   └── .stage × 4              ← .s-top, .s-sub, .s-pips
├── section.lane.led            ← grid
│   ├── .lanelabel              ← .licon, .lname, .ldesc, .lcount
│   └── .cell × 4               ← holds .card children, or .cell.empty
├── section.lane.ass
└── section.lane.aut
```

The shared template — this single line is the backbone of the whole view:

```css
.lane, .ribbon {
  display: grid;
  grid-template-columns: 188px repeat(4, 1fr);
  gap: 10px;
}
.ribbon { margin-bottom: 12px; }
.lane   { margin-bottom: 12px; border: 1px solid var(--line);
          border-radius: 12px; background: var(--surf);
          box-shadow: var(--shadow); overflow: hidden; }
.cell   { padding: 13px 12px; }
```

First column is a fixed 188px rail; the four stage columns split the remainder evenly.

![Stage ribbon](screenshots/11-stage-ribbon.png)

![Lane rail](screenshots/12-lane-rail.png)

---

## 3. Design tokens

Two themes, swapped via `[data-theme="dark"]` on the root element. Ship both — the toggle is trivial once the variables are in place.

### Light (`:root`)

```css
--bg:#F6F6F7;  --surf:#FFFFFF;  --ink:#18181B;  --ink2:#71717A;  --ink3:#A1A1AA;
--line:#E6E6E9; --line2:#DBDBDF; --charcoal:#1A1A1E; --mid:#ECECEE;
--radius:12px;
--dot-bg:#E9EBEE; --dot-fg:#D3D6DC;
--glass:rgba(255,255,255,.66); --glass-strong:rgba(251,251,252,.86);
--glass-line:rgba(24,24,27,.12);
--shadow:0 1px 2px rgba(24,24,27,.04), 0 1px 3px rgba(24,24,27,.05);
--shadow-lg:0 10px 30px rgba(24,24,27,.10), 0 2px 8px rgba(24,24,27,.06);
--shadow-drawer:-16px 0 50px rgba(24,24,27,.14);
--pane-shadow:0 24px 70px rgba(24,24,27,.14), 0 4px 14px rgba(24,24,27,.07);
```

### Dark (`[data-theme="dark"]`)

```css
--bg:#0E0E10;  --surf:#18181B;  --ink:#FAFAFA;  --ink2:#A1A1AA;  --ink3:#71717A;
--line:#26262A; --line2:#303035; --charcoal:#0A0A0C; --mid:#232327;
--dot-bg:#20242D; --dot-fg:rgba(232,235,242,.05);
--glass:rgba(22,23,28,.58); --glass-strong:rgba(20,21,26,.80);
--glass-line:rgba(255,255,255,.10);
--shadow:0 1px 2px rgba(0,0,0,.3), 0 1px 3px rgba(0,0,0,.4);
--shadow-lg:0 12px 36px rgba(0,0,0,.5), 0 2px 8px rgba(0,0,0,.4);
--shadow-drawer:-16px 0 60px rgba(0,0,0,.5);
--pane-shadow:0 28px 80px rgba(0,0,0,.55), 0 4px 16px rgba(0,0,0,.4);
```

### Page background

Not flat — a dot grid, and it's a big part of the look:

```css
body {
  background-color: var(--dot-bg);
  background-image: radial-gradient(circle, var(--dot-fg) 1px, transparent 1px);
  background-size: 14px 14px;
  height:100vh; overflow:hidden; display:flex; flex-direction:column;
  -webkit-font-smoothing: antialiased;
  transition: background-color .3s, color .3s;
}
```

### Typography

`"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif`

| Element | Size | Weight | Tracking |
|---|---|---|---|
| Drawer title `.dr-name` | 19px | 700 | −0.38px |
| Stage name `.s-top` | 16px | 400 | — |
| Lane name `.lname` | 14px | 700 | — |
| Card title `.card-name` | 12.5px | 700 | −0.125px |
| Lane desc `.ldesc` | 11px | — | — |
| Chip `.chip` | 11px | 500 | normal |
| Section label `.dr-label` | 10px | 800 | 1.1px, uppercase |

The move worth stealing: tiny 10px/800/uppercase/1.1px-tracking labels above every section, in `--ink2`. It's what makes the drawer read as a spec sheet rather than a blog post.

---

## 4. The three autonomy lanes

Lanes are the rows, and they are visually ranked — light to dark as autonomy increases. This is the single most important visual idea in the view: **darkness = machine ownership.**

| Lane | Class | Label | Sub | Fill | Text |
|---|---|---|---|---|---|
| Human-led | `.lane.led` | Human-led | "A person drives it." | `--surf` | `--ink` |
| Human-assisted | `.lane.ass` | Human-assisted | "AI drafts, a human approves." | `--mid` | `--ink` |
| Fully autonomous | `.lane.aut` | Fully autonomous | "AI runs it unattended." | `--charcoal` | `#FFFFFF` |

```css
.lane.led { --lanefill: var(--surf);     --lanetext: var(--ink); }
.lane.ass { --lanefill: var(--mid);      --lanetext: var(--ink); }
.lane.aut { --lanefill: var(--charcoal); --lanetext: #FFFFFF; }

.lanelabel { background: var(--lanefill); color: var(--lanetext);
             padding:16px; border-right:1px solid var(--line);
             display:flex; flex-direction:column; gap:7px; }
.lanelabel .licon { width:34px; height:34px; border-radius:9px;
                    display:inline-flex; align-items:center; justify-content:center;
                    border:1px solid var(--line2); background:var(--bg); }

.lane.led .cell { background: var(--surf); }
.lane.ass .cell { background: color-mix(in srgb, var(--mid) 50%, var(--surf)); }
.lane.aut .cell {
  background: repeating-linear-gradient(45deg,
              rgba(255,255,255,.015) 0 12px, transparent 12px 24px),
              var(--charcoal);
}
```

Inside the dark lane everything inverts: `.licon` becomes `rgba(255,255,255,.08)` on a `.16` border, `.ldesc` drops to `opacity:.62`, and the job-count pill flips to white background with `--charcoal` text.

The 45° hairline stripe on autonomous cells (1.5% white, 12px on / 12px off) is the texture that reads as "machine territory" in the empty areas.

![Empty cell](screenshots/14-empty-cell.png)

Empty intersections render `.cell.empty > .emptymark` — a dash, not a blank. Cheap, but it stops the grid from looking broken.

---

## 5. The stage ribbon

Four columns, fixed, same for every department:

| # | Name | Sub |
|---|---|---|
| 1 | Foundation | Data + the company brain |
| 2 | Capture | Classify, extract, score |
| 3 | Generate | Produce work, take action |
| 4 | Orchestrate | Agents, monitoring, loops |

```css
.stage { padding:11px 13px 12px; border-radius:11px;
         background: var(--surf); border:1.25px solid var(--line); }
```

Each `.stage` carries `.s-pips` — a 4-segment progress meter with the first *n* filled, so the column headers themselves show position in the sequence. The rail corner reads `ROLLOUT ORDER / first → last`.

The pip helper, worth copying verbatim because the same widget appears on cards and in the drawer:

```js
function pips(n){
  let h = '<span class="pips">';
  for (let i=1; i<=4; i++) h += '<span class="pip'+(n && i<=n ? ' fill' : '')+'"></span>';
  return h + '</span>';
}
```

---

## 6. Job card

![Collapsed card](screenshots/13-card-collapsed.png)

```
.card[data-id]
├── .card-head            ← the click target (toggles open)
│   ├── .card-ic          ← 1 of 38 inline SVG icons
│   ├── .card-main
│   │   ├── .card-name    ← job name
│   │   └── .card-meta    ← chip: "1 · Foundation" + pips, or "Ongoing"
│   └── svg               ← chevron, rotates 180° when open
└── .card-body            ← height-animated
    └── .inner > .body-pad
        ├── p             ← job.desc
        ├── SKILLS label + skill chips   (or "A person owns this")
        └── button        ← "More detail →"
```

```css
.card { border-radius:10px; border:1.25px solid var(--line2);
        background: var(--surf); padding:0; }
.chip { font-size:11px; font-weight:500; padding:4px 9px;
        border-radius:7px; color: var(--ink2); }
```

![Expanded card](screenshots/15-card-expanded.png)

Two interactions, deliberately separated:

1. **Click the head** → expands inline. Accordion behaviour: opening one closes the others.
2. **Click "More detail"** → opens the drawer.

The meta chip is stage-dependent: staged jobs show `"{wave} · {stageName}"` + pips; always-on human-led jobs show `Ongoing` with no pips. Same component, different data.

---

## 7. Detail drawer

420px, slides in from the right, `.show` class toggles it. Scrim behind closes on click; so does Escape.

```css
#drawer { width:420px; background:var(--surf);
          border-left:1.25px solid var(--line);
          box-shadow: var(--shadow-drawer); }
```

```
#drawer
├── .dr-head
│   ├── button.dr-close
│   ├── .dr-top    → .dr-icon.{led|ass|aut} + .dr-titles (team eyebrow + .dr-name)
│   └── .dr-badges → autonomy badge + stage badge (or "Always-on · no stage")
├── .dr-body
│   ├── #dr-replaces-sect   REPLACES          ← highlighted callout box
│   ├── (sect)              WHAT IT DOES
│   ├── #dr-human-sect      WHY IT STAYS HUMAN ← human-led only
│   ├── #dr-ladder-sect     FROM MANUAL TO AUTONOMOUS
│   ├── #dr-skills-sect     SKILLS · n  → chips, skill cards, CTA row
│   ├── #dr-tools-sect      TOOLS
│   └── #dr-notes-sect      HOW TO RUN IT
└── .dr-foot   → "Part of the {dept} rollout" + Book a call
```

Every section is independently shown/hidden, so one template serves all three autonomy levels.

| Section | Human-led | Human-assisted | Fully autonomous |
|---|---|---|---|
| REPLACES | staged only | ✓ | ✓ |
| WHY IT STAYS HUMAN | ✓ | — | — |
| Ladder | staged only | ✓ | ✓ |
| SKILLS | "A person owns this" | "SKILLS THAT ASSIST" | "SKILLS" |
| TOOLS / HOW TO RUN IT | staged only | ✓ | ✓ |

![Drawer — autonomous](screenshots/16-drawer-autonomous.png)
![Drawer — human-led](screenshots/17-drawer-human-led.png)
![Drawer — human-assisted](screenshots/18-drawer-human-assisted.png)

### The ladder

![Ladder](screenshots/20-drawer-ladder.png)

Three rungs — Manual, Assisted, Autonomous — rendered as a vertical timeline. The rung matching the job's current level gets `.now` and a `NOW` badge; it's emphasised, the others are dimmed.

```html
<div class="dr-rung">
  <div class="rk"><span class="rdot"></span><span class="rline"></span></div>
  <div class="rt"><div class="rname">Manual</div><div class="rdesc">…</div></div>
</div>
<div class="dr-rung now">…<div class="rname">Assisted<span class="rnow">NOW</span></div>…</div>
```

This is the component doing the persuasive work in the original: it shows the same job at three maturity levels and marks where you are. If you rebuild only one thing faithfully, make it this.

---

## 8. Data model

```ts
type Level = 'human-led' | 'assisted' | 'autonomous';
type Wave  = 1 | 2 | 3 | 4 | null;      // null ⇒ always-on, renders "Ongoing"

interface Job {
  name:   string;
  icon:   IconName;          // one of 38
  level:  Level;
  wave:   Wave;
  desc:   string;
  skills: string[];          // slugs → skill registry
  tools:  string[];
  team?:  string;            // on human-led: one of the 5 archetypes
}

interface Team { team: string; icon: IconName; jobs: Job[]; }

interface Department {
  sub:      string;
  summary:  string;          // headline sentence (HTML)
  stages:   Stage[];
  teams:    Team[];          // staged jobs — any level
  humanLed: Job[];           // always-on jobs, wave === null
}

const DEPTS: Record<DeptName, Department>;
```

**The one non-obvious thing:** human-led jobs arrive from *two* places. `teams[]` holds staged jobs of any level (including `human-led` ones that have a wave); `humanLed[]` holds always-on jobs with `wave: null`. The renderer concatenates both into the `.lane.led` row. Miss this and your human-led counts will be wrong — the site's own headline copy gets it wrong on three of seven departments for what looks like exactly this reason.

Real counts, for reference:

| Department | Autonomous | Assisted | Human-led (always-on + staged) | Total |
|---|---|---|---|---|
| Sales | 19 | 3 | 4 (4+0) | 26 |
| Deals | 19 | 4 | 5 (4+1) | 28 |
| Marketing | 18 | 5 | 4 (4+0) | 27 |
| Operations | 11 | 7 | 5 (4+1) | 23 |
| Intelligence | 12 | 4 | 5 (4+1) | 21 |
| Customer | 5 | 6 | 7 (4+3) | 18 |
| Back Office | 10 | 6 | 6 (4+2) | 22 |
| **Total** | **94** | **35** | **36 (28+8)** | **165** |

### The five human-edge archetypes

`HUMAN_EDGE` is keyed by the `team` field on always-on human-led jobs, so the "why it stays human" copy is generated, not authored per job:

```js
HUMAN_EDGE = {
  Strategy:      "This sets the direction the rest of the system executes against…",
  Relationships: "Trust transfers human to human…",
  Judgment:      "A discretionary call with real downside…",
  Quality:       "The last read on taste and accountability…",
  Taste:         "Whether it feels right is a human call…"
}
```

Five strings cover all 28 always-on jobs. Cheap to author, and it makes the argument feel systematic.

### Icon set

38 inline SVGs, referenced by name: `target, globe, bell, users, database, funnel, list, layers, check, building, chart, search, pen, chat, doc, phone, video, route, rocket, shield, clock, send, pen2, inbox, tag, calendar, book, file, sparkle, dollar, trend-up, refresh, eye, gear, box, play, broadcast, briefcase`. Any 20px line-icon set (Lucide, Phosphor) substitutes directly.

---

## 9. Chrome

![Top bar](screenshots/08-topbar.png)
![Department tabs](screenshots/09-dept-tabs.png)
![Headline and legend](screenshots/10-headline-legend.png)

- **Top bar** — search input (left), pill view-switcher MAP / DASHBOARDS / CHART with the active one filled (centre), "Build your AI workforce" CTA (right).
- **Department tabs** — text tabs, active one gets an underline. Switching re-renders the board only.
- **Headline** — `{Dept} · the AI rollout` then the summary sentence, with numbers bolded.
- **Legend** — three swatches using the exact lane fills (`--surf`, `--mid`, `--charcoal`), so the legend is self-documenting.

### Search

![Search dimming](screenshots/19-search-dim.png)

Search **dims** rather than filters — non-matches drop to 14% opacity and lose pointer events, so the grid never reflows:

```css
.card.search-dim { opacity:.14; pointer-events:none; }
```

```js
function applySearch(){
  const q = (input.value || '').trim().toLowerCase();
  document.querySelectorAll('#boardgrid .card').forEach(card => {
    const j = JOB_REGISTRY[card.dataset.id]?.job;
    const hay = j ? (j.name+' '+j.desc+' '+(j.team||'')).toLowerCase() : '';
    card.classList.toggle('search-dim', !!q && !hay.includes(q));
  });
}
```

Keeping the layout stable while dimming is a much better feel than filtering. Worth keeping.

---

## 10. Build order

1. Tokens + dot-grid background + font. Get the two themes switching.
2. `DEPTS` data structure with one department of fake jobs.
3. `.ribbon` + three `.lane` sections sharing `grid-template-columns: 188px repeat(4,1fr)`.
4. `jobCard()` renderer → cells, keyed by `(level, wave)`. Handle `wave: null` → `Ongoing`.
5. Card expand/collapse accordion.
6. Drawer, with per-section show/hide driven by level.
7. The ladder component.
8. Department tabs, search dimming, legend.
9. Remaining departments.

Steps 1–4 get you something recognisable. Step 7 is where it starts to persuade.

---

## Appendix — screenshot index

| File | Shows |
|---|---|
| `01-board-sales.png` … `07-board-backoffice.png` | All 7 department boards |
| `08-topbar.png` | Search, view switcher, CTA |
| `09-dept-tabs.png` | Department tab row, active state |
| `10-headline-legend.png` | Headline sentence + 3-swatch legend |
| `11-stage-ribbon.png` | Rail corner + 4 stage headers with pips |
| `12-lane-rail.png` | Lane labels: icon, name, desc, count pill |
| `13-card-collapsed.png` | Collapsed card |
| `14-empty-cell.png` | Empty cell + 45° hairline texture |
| `15-card-expanded.png` | Expanded card: desc, skills, More detail |
| `16-drawer-autonomous.png` | Full drawer, autonomous |
| `17-drawer-human-led.png` | Drawer, human-led (WHY IT STAYS HUMAN, no ladder) |
| `18-drawer-human-assisted.png` | Drawer, assisted (NOW on middle rung) |
| `19-search-dim.png` | Search dimming |
| `20-drawer-ladder.png` | Ladder close-up |
