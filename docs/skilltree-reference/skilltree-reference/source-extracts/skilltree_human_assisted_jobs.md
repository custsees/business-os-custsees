# SkillTree — Human-Assisted Jobs (complete extract)

Source: **skilltree.altari.ai → CHART view** · extracted 2026-07-31

Scope: every job in the **Human-assisted** lane ("AI drafts, a human approves.") across all 7 department tabs.


> Every job in this lane sits on the **Assisted** rung today — and every one already has an **Autonomous** rung defined. This is the shortlist of work that is one step away from running unattended.


## Overview

| Department | Human-assisted jobs |
|---|---|
| Sales | 3 |
| Deals | 4 |
| Marketing | 5 |
| Operations | 7 |
| Intelligence | 4 |
| Customer | 6 |
| Back Office | 6 |
| **Total** | **35** |

### By wave

| Wave | Stage | Jobs |
|---|---|---|
| 1 | Foundation | 5 |
| 2 | Capture | 11 |
| 3 | Generate | 10 |
| 4 | Orchestrate | 9 |

Each entry records what it **replaces**, **what it does**, the **manual → assisted (current) → autonomous** ladder, the **skills** that run it, **tools**, and the site's **how to run it** guidance.


---

# Sales · 3 human-assisted jobs


## Targeting


### Trigger Detection

`Wave 2 · Capture` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Watch for buying signals · hiring, funding, tech changes, leadership moves.


**Replaces** — Outreach timed by your calendar instead of theirs. The gap between a 2% and a 10% reply rate is often just catching a company the week something changed.


**From manual to autonomous**

- *Manual:* You see the funding announcement on LinkedIn three weeks after everyone else did.
- *Assisted (current):* Watched accounts get scanned for hiring spikes, funding, tech changes, and leadership moves; flagged leads land with the trigger attached.
- *Autonomous (next step):* A trigger fires and the lead enters the right sequence the same day, with the trigger written into the opener.

**Skills / agents:** `Buying Signals Analyst`


**Tools:** Exa Apify


**How to run it** — A detected signal nobody references is a wasted signal · the trigger has to reach the first line of the email, not sit in a CRM field. Start with the two or three triggers that genuinely map to your offer (hiring an SDR team if you sell outbound, a new ops lead if you sell automation) and ignore the rest. The trap is watching everything: ten signal types produce noise, two produce openers.


### Lookalike Modeling

`Wave 1 · Foundation` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Build new target lists off the shape of your closed-won accounts.


**Replaces** — The expansion list nobody builds methodically · most teams guess at "who else looks like our best clients" instead of extracting the actual pattern.


**From manual to autonomous**

- *Manual:* Someone eyeballs the closed-won list and says "let’s target more companies like these."
- *Assisted (current):* The agent extracts the real shared firmographics + triggers from closed-won, builds a lookalike query, and hands back a ranked new list.
- *Autonomous (next step):* Every close feeds the model · the lookalike list refreshes itself and flows straight into sourcing.

**Skills / agents:** `Lead Scoring Analyst`


**Tools:** Apollo


**How to run it** — This is ICP Definition pointed backwards · instead of who you think you want, it reads who actually bought and finds more of them. The quality depends entirely on having clean closed-won data, so it sits downstream of Win/Loss Analysis.


## Sequencing & Send


### Deliverability

`Wave 4 · Orchestrate` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Keep domains healthy · warmup, spam testing, inbox rotation.


**Replaces** — The silent campaign killer. Everything upstream can be perfect and none of it matters from spam · and most teams find out a month of wasted sends too late.


**From manual to autonomous**

- *Manual:* Reply rates fall off a cliff and somebody eventually wonders why.
- *Assisted (current):* Inbox placement tests, warmup, and domain health checks run on schedule; problems surface with the fix attached.
- *Autonomous (next step):* Rotation, warmup, and volume throttling self-manage; a domain showing strain gets pulled from rotation before it burns.

**Skills / agents:** `Deliverability Manager`


**Tools:** Instantly


**How to run it** — Architecture first: cold volume goes through secondary domains, never your main one · 2–3 inboxes per domain, 30–50 sends per inbox per day, warmed for 2–3 weeks before real volume. From there it’s monitoring: placement tests and bounce trends on a schedule, not when things feel slow. The trap is treating this as one-time setup · deliverability is a tide, not a switch, and it only moves one direction unattended.


---

# Deals · 4 human-assisted jobs


## Reply Handling


### Objection Response

`Wave 3 · Generate` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Draft responses to common objections from a tuned library.


**Replaces** — Re-improvising the same five rebuttals forever. Every outbound motion gets the same objections · price, timing, “we have someone”, “send info” · and most reps answer each one slightly worse than last time.


**From manual to autonomous**

- *Manual:* You retype your best comeback from memory, slightly different every time, usually softer.
- *Assisted (current):* Each classified objection gets a drafted response from a tuned library · your strongest past answer, adapted to this thread · queued for approval.
- *Autonomous (next step):* Known objections get library responses on send-approval autopilot; novel objections route to a human and their winning answer joins the library.

**Skills / agents:** `Outbound Inbox Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — Build the library from threads you actually won, not from sales books · your real replies beat generic frameworks. Five objections cover 80% of volume; write one great answer per objection per offer and stop there. The trap is over-arguing: the best objection responses concede something true, then reframe in one short paragraph.


## Call Cycle


### Objection Library

`Wave 2 · Capture` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Mine every call for the objections that come up · build the rebuttals that win.


**Replaces** — The objection-handling knowledge that lives only in the head of your best closer · and walks out the door when they do.


**From manual to autonomous**

- *Manual:* Every rep relearns the same objections from scratch, badly.
- *Assisted (current):* The agent mines every recorded call for objections, clusters them, and drafts the rebuttal that actually moved deals forward.
- *Autonomous (next step):* The library updates itself as new calls land · new objections surface, weak rebuttals get flagged and rewritten.

**Skills / agents:** `Deal Debrief Analyst`


**Tools:** Fireflies


**How to run it** — This turns your call recordings into a compounding asset. It reads what objections actually came up and which responses preceded a won deal · so the rebuttals are evidence-based, not invented. Feeds straight into Cold-Call Scripting and Objection Response.


## Deal Artifacts


### Agreement Drafting

`Wave 3 · Generate` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Produce the services agreement the moment a deal closes verbally.


**Replaces** — The 3–10 day gap between “yes” and paperwork, where verbal closes go to die. Plus $300–800 of lawyer time per agreement if you draft each one fresh instead of templating once.


**From manual to autonomous**

- *Manual:* You hunt for the last client’s contract, find-and-replace their name, and miss one instance of it in clause 9.
- *Assisted (current):* The moment a deal closes verbally, the agreement generates from the deal record · parties, scope, fees, terms · into the lawyer-approved template, ready for human review and signature.
- *Autonomous (next step):* Stage change to closed-won triggers the agreement, routes it for e-signature, and chases the unsigned · the human only touches deals with non-standard terms.

**Skills / agents:** `Contracts Coordinator`


**Tools:** No external tools · runs on first-party data


**How to run it** — Send the agreement the same day as the verbal yes · momentum is a closing tool and every day of silence invites second thoughts. Get one lawyer pass on the master template, then never freelance the legal language again; the AI’s job is filling variables, not writing clauses. The trap is letting per-deal “small tweaks” fork the template until no two contracts match.


## Pipeline Ops


### Forecasting

`Wave 4 · Orchestrate` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Probability-weight the pipeline into a revenue forecast.


**Replaces** — Revenue surprises in both directions. The founder’s number is usually hope-weighted, not probability-weighted · and the gap between them is the months of runway you didn’t know you were missing.


**From manual to autonomous**

- *Manual:* You add up the pipeline, multiply by optimism, and call it a forecast.
- *Assisted (current):* Deals probability-weighted by stage, age, and engagement signals into a monthly revenue forecast · with the assumptions visible, so a human can argue with them.
- *Autonomous (next step):* The forecast updates as deals move, learns from its own misses, and flags the gap between the model’s number and the owner’s · which is usually where the truth lives.

**Skills / agents:** `Pipeline Operations Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — Track forecast-versus-actual from day one · the model earns trust by being auditable, and three months of scorekeeping beats any methodology debate. Weight on behavior (engagement, momentum, days-in-stage) more than on stage labels, which mostly record what the seller hoped. The trap is false precision: a forecast with a range and visible assumptions is useful; a single confident number is theater.


---

# Marketing · 5 human-assisted jobs


## Creation


### Image Generation

`Wave 3 · Generate` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Brand-consistent images from reference libraries.


**Replaces** — Stock photos that look like stock photos, or $50–200/image from a designer for routine brand visuals.


**From manual to autonomous**

- *Manual:* Canva at 11pm.
- *Assisted (current):* Brand-consistent images generated from a reference library · your visual language, learned and reproduced.
- *Autonomous (next step):* Every post in the queue gets on-brand visual options generated alongside the copy.

**Skills / agents:** `Brand Visual Designer`, `Personal Brand Designer`


**Tools:** FAL


**How to run it** — The reference library is the moat: feed it your best existing visuals and identity shots so output stays unmistakably yours. Two skills below · brand imagery and consistent-character personal imagery.


### Thumbnail & Cover Design

`Wave 3 · Generate` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Scroll-stopping thumbnails and covers tuned to earn the click.


**Replaces** — The click you lose before anyone reads a word · most content dies on a weak thumbnail, not weak content.


**From manual to autonomous**

- *Manual:* You slap a frame from the video on it and hope.
- *Assisted (current):* The agent generates thumbnail and cover variants tuned to the hook, in brand, ready to A/B.
- *Autonomous (next step):* Covers generate per post from the hook, with the winning patterns fed back from performance data.

**Skills / agents:** `Brand Visual Designer`


**Tools:** FAL


**How to run it** — The thumbnail is the ad for the content. The skill below produces scroll-stopping, on-brand covers and tests variants · pair it with Performance Mining so the winners teach the next batch.


### Ad Creative

`Wave 3 · Generate` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Generate and iterate paid-ad variations · hooks, angles, formats.


**Replaces** — The creative bottleneck on every paid account · one ad, no variations, fatiguing while you sleep.


**From manual to autonomous**

- *Manual:* A designer makes one ad a week; nothing gets tested.
- *Assisted (current):* The agent generates hook, angle, and format variations off your winners · ready to launch as a test batch.
- *Autonomous (next step):* Fresh creative is generated and queued continuously, rotating before fatigue sets in, learning from spend.

**Skills / agents:** `Creative Strategist`


**Tools:** FAL


**How to run it** — Paid acquisition is won on creative volume, not bid tweaks. The skill below spins winning ads into new angles and formats · the same engine behind the Meta Ads dashboard’s creative-fatigue flags.


## Repurposing


### Clip Extraction

`Wave 3 · Generate` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Cut long recordings into short-form clips worth posting.


**Replaces** — $1–2k/month clipping agencies, or an editor billing hours to watch footage. A one-hour webinar holds 5–10 postable clips that mostly die unwatched in a recordings folder.


**From manual to autonomous**

- *Manual:* You meant to clip the webinar. That was three webinars ago.
- *Assisted (current):* Long recordings transcribed and scanned for standalone moments · strong claims, stories, answers · cut and captioned for review.
- *Autonomous (next step):* Every long recording that lands triggers extraction; ranked clips arrive captioned and queued, no one asked.

**Skills / agents:** `Video Editor`


**Tools:** Deepgram


**How to run it** — Select from the transcript, not the timeline · reading an hour takes four minutes, watching it takes an hour. A clip earns posting only if it works with zero context: a complete claim, a complete story, or a complete answer. The trap is volume worship · ten mediocre clips from one recording trains the audience to skip you; ship the two that stand alone.


## Distribution


### Publishing

`Wave 3 · Generate` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Schedule and post across platforms via API.


**Replaces** — The daily posting chore that survives exactly until the first busy week. Inconsistency is the silent killer of every content flywheel · the algorithm forgets faster than you recover.


**From manual to autonomous**

- *Manual:* Phone out, app open, paste, post, repeat per platform · when you remember.
- *Assisted (current):* Approved content scheduled and posted across platforms via API; the queue shows what ships when, and gaps get flagged.
- *Autonomous (next step):* The pipeline runs creation → caption → queue → post on cadence; a human curates the queue, the system never misses a day.

**Skills / agents:** `Publishing Manager`


**Tools:** Zernio


**How to run it** — Post via API, not via browser automation · platform APIs are the stable path and the account-safe one. Build the queue with a visible runway: knowing you have nine days of approved content banked changes how you create. The trap is going full autopilot on day one; run queue-plus-approval for a month before you let anything ship unseen.


---

# Operations · 7 human-assisted jobs


## Onboarding


### Access Collection

`Wave 1 · Foundation` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Chase and verify every credential and API key needed to build.


**Replaces** — The 1–2 weeks of “still waiting on that API key” that delays every build start · the single most common cause of week-one slippage, and it bills nobody.


**From manual to autonomous**

- *Manual:* You email asking for credentials, they send half, you notice the gap mid-build.
- *Assisted (current):* A checklist generated per project from the scoped stack; the agent chases outstanding items on a schedule and verifies each credential actually works on receipt.
- *Autonomous (next step):* Every received key is test-called immediately, gaps re-chased automatically, and the build gets a green light only when the full set verifies.

**Skills / agents:** `Client Onboarding Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — Verification is the half everyone skips: a key that arrives is not a key that works · wrong scopes, expired tokens, and sandbox-only credentials surface mid-build if you don’t test on receipt. Derive the checklist from the actual scoped integrations, not a generic template. Trap to avoid: marking items complete when they arrive instead of when they verify.


## Build Ops


### Data Migration

`Wave 1 · Foundation` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Move and clean data between systems without losing or mangling a row.


**Replaces** — The migration project that quotes at $5–20k and still loses rows · or the intern hand-copying records between two CRMs for a fortnight.


**From manual to autonomous**

- *Manual:* Someone exports a CSV, maps columns by hand, re-imports, and prays nothing broke.
- *Assisted (current):* The agent maps the fields, transforms, dedupes, validates row counts both sides, and reports exactly what moved and what didn’t.
- *Autonomous (next step):* Ongoing syncs run on a schedule with reconciliation checks · drift gets flagged before it compounds.

**Skills / agents:** `Integration Engineer`


**Tools:** Inngest


**How to run it** — Migrations fail silently · a thousand rows in, nine hundred out, and nobody notices until a client does. The skill below maps, transforms, and reconciles with row-count validation so "did we lose anything" is answerable, not hoped.


### QA & Verification

`Wave 4 · Orchestrate` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Verify every build against real data before the client sees it.


**Replaces** — The bug the client finds before you do. Every defect that reaches a client costs more trust than ten caught internally · and rework eats 10–20% of delivery hours at firms that ship on vibes.


**From manual to autonomous**

- *Manual:* The developer who built it clicks through it once and declares victory.
- *Assisted (current):* Every build runs against real client data through a verification checklist · edge cases, failure modes, output accuracy · with results logged before anything is demoed.
- *Autonomous (next step):* Verification runs on every change automatically; builds physically cannot reach the client-facing layer without a passing run on record.

**Skills / agents:** `QA Engineer`


**Tools:** No external tools · runs on first-party data


**How to run it** — The standard is verify-before-done: a build is not finished when it works, it is finished when it has been shown to work against real data, edge cases included. Write the checklist per build type once and reuse it · extraction builds, integration builds, and portals each fail in characteristic ways. The trap is testing with clean sample data: the client’s real documents are uglier than anything you’d invent, and that ugliness is exactly what you’re being paid to handle.


### Agent Evaluation

`Wave 4 · Orchestrate` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Test agent outputs against a benchmark before they touch real work.


**Replaces** — The blind trust that an agent still works after you changed its prompt · until a client catches the regression for you.


**From manual to autonomous**

- *Manual:* You eyeball a couple of outputs after a change and call it tested.
- *Assisted (current):* The agent runs new outputs against a benchmark set and a rubric, scores them, and flags regressions before they ship.
- *Autonomous (next step):* Every prompt or model change triggers an eval run · nothing reaches production without passing the bar.

**Skills / agents:** `QA Engineer`


**Tools:** No external tools · runs on first-party data


**How to run it** — The moment you have agents doing real work, "is it still good after my change" becomes the question. This builds the eval harness · a benchmark set, a scoring rubric, and a regression gate · so quality is measured, not assumed.


## Reliability


### Monitoring & Alerting

`Wave 4 · Orchestrate` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Watch every automation for failures and silent stalls · know before the client does.


**Replaces** — Finding out an automation died three days ago because a client asked where their report is.


**From manual to autonomous**

- *Manual:* You notice something broke when the output stops showing up.
- *Assisted (current):* The agent watches every automation for failed runs and silent stalls, and alerts the moment one goes down.
- *Autonomous (next step):* Health is monitored continuously across the stack · failures alert with context and a first-pass diagnosis attached.

**Skills / agents:** `Reliability Engineer`


**Tools:** Inngest


**How to run it** — Silent failure is the tax on running anything in production. The skill below watches your crons, jobs, and agents and tells you before the client does · the first job of the Reliability function.


### Incident Response

`Wave 4 · Orchestrate` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — When an automation breaks · triage, root-cause, fix, and write the note.


**Replaces** — The frantic hour of "what broke and why" every time an automation falls over · usually during a client deliverable.


**From manual to autonomous**

- *Manual:* Everything stops while someone digs through logs trying to reproduce the failure.
- *Assisted (current):* The agent triages the alert, reproduces the failure, finds the likely root cause, proposes the fix, and drafts the incident note.
- *Autonomous (next step):* Known failure modes self-heal · the rest escalate with a full diagnosis and a postmortem already written.

**Skills / agents:** `Reliability Engineer`


**Tools:** No external tools · runs on first-party data


**How to run it** — Reliability is a loop, not a heroic scramble · detect, triage, root-cause, fix, write it down so it can’t happen twice. The skill below runs that runbook so an outage costs minutes, not a morning.


## Knowledge


### Handoff Docs

`Wave 3 · Generate` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Clean documentation when a system ships to the client.


**Replaces** — The post-handoff support tail: every undocumented system generates months of “quick questions” that are really unpaid retainer work. Bad handoffs also quietly cap your referrals · nobody recommends a system they can’t operate.


**From manual to autonomous**

- *Manual:* The client gets a Loom recorded in one take and a promise to “ping me if anything breaks.”
- *Assisted (current):* Documentation drafted from the build itself · what it does, how to operate it, what to do when it misbehaves · and the builder reviews for accuracy before delivery.
- *Autonomous (next step):* Docs generate and update alongside the build; by ship day the handoff pack already exists and matches what was actually delivered.

**Skills / agents:** `Playbook Writer`


**Tools:** No external tools · runs on first-party data


**How to run it** — Write for the person who will actually operate the system · usually a non-technical client-side owner, not a developer. Three layers cover it: what this is, how to use it day-to-day, and what to do when something looks wrong. Generate from the real build, not the proposal · scope drifted, and docs describing the system you planned rather than the one you shipped are worse than nothing. The trap is treating this as the last task: docs written in the final hour before handoff are the ones that generate the support tail.


---

# Intelligence · 4 human-assisted jobs


## Companies


### Buying-Committee Mapping

`Wave 1 · Foundation` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Who actually decides · economic buyer, champion, blockers, their roles.


**Replaces** — The deals that stall because you were selling to the wrong person · no map of who actually signs.


**From manual to autonomous**

- *Manual:* You talk to one contact and hope they’re the decision-maker.
- *Assisted (current):* The agent maps the committee · economic buyer, champion, blockers, influencers · with each person’s role and likely concern.
- *Autonomous (next step):* The map builds from the org and updates as new contacts enter the deal.

**Skills / agents:** `Relationship Mapper`


**Tools:** No external tools · runs on first-party data


**How to run it** — Most B2B deals have 5–7 people involved and one of them quietly kills it. The skill below identifies the committee, their roles, and the concern each one needs answered.


## People


### Warm-Path Finding

`Wave 1 · Foundation` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — The shortest real intro path into a target account · who can connect you.


**Replaces** — The cold open you didn’t need to send · a warm intro path existed and nobody looked for it.


**From manual to autonomous**

- *Manual:* You cold-email an account you actually have two mutual connections into.
- *Assisted (current):* The agent finds the shortest real path into a target · who in your network can make the intro · and drafts the ask.
- *Autonomous (next step):* Every target account is checked for a warm path before any cold outreach is attempted.

**Skills / agents:** `Relationship Mapper`


**Tools:** No external tools · runs on first-party data


**How to run it** — A warm intro converts many times better than a cold one and most teams never check whether they have one. This finds the path and writes the intro ask · the difference between "who are you" and "happy to chat, [mutual] speaks highly".


## Monitoring


### Account Monitoring

`Wave 2 · Capture` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Watch a target list for funding, hiring, leadership, and tech changes · ongoing.


**Replaces** — Finding out a target raised, hired a VP, or switched tools weeks late · from their newsletter, not your radar.


**From manual to autonomous**

- *Manual:* You re-research an account from scratch every time you remember it exists.
- *Assisted (current):* The agent watches a target list for funding, hiring, leadership, and tech changes and surfaces what moved.
- *Autonomous (next step):* The watchlist runs continuously · every meaningful change on a target account lands as a scored signal.

**Skills / agents:** `Signal Monitoring Analyst`


**Tools:** Exa Firecrawl


**How to run it** — Timing beats personalization. The skill below watches your target accounts so the trigger event · the raise, the new hire, the migration · reaches you the morning it happens, while the window is open. The first job of the Monitoring function.


### News & Mention Tracking

`Wave 2 · Capture` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Every mention of your brand, competitors, and topics · as it lands.


**Replaces** — A $200/mo media-monitoring tool, plus the gap it leaves on competitor and topic coverage.


**From manual to autonomous**

- *Manual:* You find out you were mentioned when someone screenshots it to you.
- *Assisted (current):* The agent tracks every mention of your brand, competitors, and key topics across news and social as it lands.
- *Autonomous (next step):* Mentions are tracked, classified by sentiment and importance, and the ones that matter get routed.

**Skills / agents:** `Signal Monitoring Analyst`


**Tools:** Exa


**How to run it** — You can’t respond to what you can’t see · a bad review, a competitor’s launch, a journalist’s question all have short fuses. This watches the conversation so you’re early, not surprised.


---

# Customer · 6 human-assisted jobs


## Support


### Ticket Triage

`Wave 2 · Capture` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Classify, prioritize, and route every support request the moment it lands.


**Replaces** — The first hour of every support shift · a rep reading, labeling, and forwarding before anyone gets helped. Misrouted tickets bounce between owners 2–3 times and add a day per bounce.


**From manual to autonomous**

- *Manual:* One shared inbox, oldest unread first, urgency optional.
- *Assisted (current):* Every request auto-tagged · topic, urgency, sentiment, owner · the moment it lands; a human confirms the routing on the gnarly ones.
- *Autonomous (next step):* Tickets route themselves to the right queue with context attached; priority reorders live as sentiment and SLA clocks change.

**Skills / agents:** `Support Operations Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — Triage is the front door for the whole Support tree · Escalations and FAQ & Self-Serve both read its tags, so get the categories right before you automate the routing. Start with 5–7 categories from your last 200 tickets, not 30 invented ones. The trap: optimizing routing speed while the labels are wrong · bad tags at high speed just misroute faster.


### Escalations

`Wave 2 · Capture` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Spot the angry, the churn-risk, and the edge case · and get a human there fast.


**Replaces** — The churn you find out about in a one-star review. By the time a frustrated customer asks for a manager, they’ve usually been simmering across three polite tickets nobody connected.


**From manual to autonomous**

- *Manual:* A rep forwards the scary email with “can you look at this?”
- *Assisted (current):* Sentiment spikes, churn signals, and repeat-contact patterns flag in real time; a human gets pinged with the full thread history and a suggested first move.
- *Autonomous (next step):* Detection runs across every channel; flagged accounts page the right owner within minutes, briefed · and the system tracks whether the save worked.

**Skills / agents:** `Support Operations Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — Tune for false positives over false negatives · an unnecessary human glance costs two minutes, a missed escalation costs the account. The detection layer should read across tickets, not within them: three mildly annoyed messages in two weeks is a louder signal than one heated one. Wire flagged accounts into Health Scoring so the risk shows up on the account, not just the ticket.


## Success


### Health Scoring

`Wave 2 · Capture` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Score every account on usage, sentiment, and engagement · before renewal season.


**Replaces** — Finding out an account was at risk in the cancellation email.


**From manual to autonomous**

- *Manual:* Renewal panic, quarterly.
- *Assisted (current):* Accounts scored on usage, sentiment, and engagement; the at-risk list surfaces monthly with reasons.
- *Autonomous (next step):* Scores update continuously; threshold crossings trigger plays · outreach, check-in, escalation · before renewal season.

**Skills / agents:** `Customer Success Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — Sentiment from call transcripts and support threads is the leading indicator usage data misses · accounts go quiet before they go.


### Churn Prediction

`Wave 4 · Orchestrate` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Predict which accounts are about to slip · before the usage even dips.


**Replaces** — The renewal that surprises you by not happening · the exit interview that should’ve been a save three weeks earlier.


**From manual to autonomous**

- *Manual:* You find out an account churned when the cancellation comes through.
- *Assisted (current):* The agent models which accounts are likely to slip · weighting usage trend, sentiment, and engagement · before the obvious dip.
- *Autonomous (next step):* At-risk accounts are flagged early with the reason and a recommended play, continuously.

**Skills / agents:** `Customer Success Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — Health Scoring tells you the current state; this predicts the trajectory. It catches the leading indicators · the champion who went quiet, the login cadence softening · while a conversation can still turn it around.


### Advocacy & Referrals

`Wave 3 · Generate` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Turn your happiest customers into referrals, reviews, and case studies.


**Replaces** — The case studies and referrals you never ask for · happy clients who would gladly help if anyone caught the moment.


**From manual to autonomous**

- *Manual:* You mean to ask your best client for a referral; you never do.
- *Assisted (current):* The agent spots accounts at peak happiness and drafts the ask · referral, review, or case study · at the right moment.
- *Autonomous (next step):* Advocacy triggers off health peaks · the right ask goes out when satisfaction is highest, tracked through to the asset.

**Skills / agents:** `Customer Success Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — Your happiest customers are your cheapest growth channel and the one nobody works systematically. This watches for the high-water mark · a win, a glowing reply, a renewal · and makes the ask while the feeling’s fresh.


## Community


### Moderation

`Wave 2 · Capture` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Keep the space clean · spam, conduct, and noise handled quietly.


**Replaces** — The founder deleting crypto spam at 7am, and the slower cost: one unchecked bad actor or pile-on thread can empty a community faster than any feature can fill it.


**From manual to autonomous**

- *Manual:* Someone notices the spam after twelve members already have.
- *Assisted (current):* Spam, self-promo, and conduct flags caught on posting and queued with context; a human approves removals and warnings.
- *Autonomous (next step):* Obvious spam removed silently on sight; borderline conduct cases land in a review queue with the member’s history attached and a recommended action.

**Skills / agents:** `Community Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — Write the rules before you build the enforcer · moderation without a published code of conduct reads as arbitrary, and arbitrary kills trust faster than spam does. Tier the response: silent removal for bots, private note for first-time line-crossers, human conversation for members. The trap: over-moderating early. A quiet community needs friction removed, not added.


---

# Back Office · 6 human-assisted jobs


## Money In


### Collections

`Wave 4 · Orchestrate` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Overdue invoices get chased politely and persistently.


**Replaces** — The awkwardness of chasing money · which is why founders chase late and lose weeks of cash flow to their own politeness.


**From manual to autonomous**

- *Manual:* You notice an unpaid invoice during a low moment.
- *Assisted (current):* Overdue invoices get drafted nudges · polite, persistent, escalating on schedule · queued for your approval.
- *Autonomous (next step):* The sequence runs itself: day-3 nudge, day-10 firmer, day-21 escalation, with payment status checked before every send.

**Skills / agents:** `Billing Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — An agent is never embarrassed to ask. Tone-match the relationship · the sequence should sound like your best self on a confident day, every time.


## Finance Ops


### Cash-Flow Forecasting

`Wave 4 · Orchestrate` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Project cash in and out · know your runway before it becomes an emergency.


**Replaces** — The fractional CFO’s headline deliverable · or, more often, no forecast at all and a founder guessing at runway.


**From manual to autonomous**

- *Manual:* Cash gets checked by looking at the bank balance and feeling either fine or scared.
- *Assisted (current):* The agent projects inflows and outflows, computes runway, and builds a 3/6/12-month forward view with the assumptions shown.
- *Autonomous (next step):* The forecast updates as money moves · runway and scenario models refresh themselves and flag when a threshold is crossed.

**Skills / agents:** `Finance Operations Analyst`


**Tools:** Xero Stripe


**How to run it** — Revenue Reporting tells you what happened; this tells you what’s coming. The skill below projects cash in and out, calculates runway, and runs scenarios ("hire two", "lose the biggest client", "double ad spend") so "can we afford this" has an answer before it’s urgent.


## Records


### Expense Categorization

`Wave 2 · Capture` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Spend categorized for the accountant before they ask.


**Replaces** — $150–400/month of bookkeeper categorization, or the annual shoebox week where the founder relives twelve months of receipts to answer the accountant’s spreadsheet.


**From manual to autonomous**

- *Manual:* A folder called “receipts” and a strong belief that future-you will deal with it.
- *Assisted (current):* Transactions pulled from feeds and auto-categorized to your chart of accounts, with the uncertain tail queued for a 10-minute weekly review.
- *Autonomous (next step):* Spend lands pre-categorized per entity with receipts attached; the accountant gets a clean file, not a quiz.

**Skills / agents:** `Financial Reporting Analyst`


**Tools:** No external tools · runs on first-party data


**How to run it** — Get the chart of accounts from your accountant first and categorize into it · inventing your own categories just creates a translation job later. Auto-accept the recurring 80% (same vendor, same category, every month) and only surface the new and ambiguous. The trap is multi-entity spend on one card: encode which entity owns which subscription once, or every month leaks misattributed costs.


### Contract Lifecycle

`Wave 2 · Capture` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Renewals, expiries, and obligations tracked so nothing sneaks up.


**Replaces** — The auto-renewal you forgot to cancel · the client contract that lapsed because nobody tracked the date.


**From manual to autonomous**

- *Manual:* Renewal and expiry dates live in someone’s memory and a forgotten calendar invite.
- *Assisted (current):* The agent tracks every contract’s renewal, expiry, and obligations and surfaces them well before the deadline.
- *Autonomous (next step):* The lifecycle runs itself · renewals flagged in time to act, obligations tracked, nothing sneaks up.

**Skills / agents:** `Contracts Coordinator`


**Tools:** No external tools · runs on first-party data


**How to run it** — Contracts have dates that cost money when missed · a lapsed client agreement, a vendor auto-renewing at a worse rate. This tracks every obligation and deadline so the calendar works for you instead of against you.


## Talent


### Screening & Scheduling

`Wave 2 · Capture` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — First-pass screens and interview logistics, handled.


**Replaces** — The 30 minutes per applicant a first-pass screen actually takes, multiplied by the 80% who were never going to make it · plus the scheduling ping-pong that loses good candidates to faster companies.


**From manual to autonomous**

- *Manual:* You skim forty CVs on a Sunday and interview whoever annoyed you least.
- *Assisted (current):* Every applicant screened against the scorecard · structured questions asked and scored · with a shortlist and reasoning for human review; interviews book themselves.
- *Autonomous (next step):* Screens run on arrival, the calendar fills with only above-bar candidates, and everyone else gets a prompt, decent no · drafted by the system, signed off by a human.

**Skills / agents:** `Talent Coordinator`


**Tools:** No external tools · runs on first-party data


**How to run it** — Structured beats freeform: same questions, same rubric, every candidate · it’s fairer and it makes the AI scoring actually comparable. Speed is a weapon here; the best candidates are gone in days, and same-day screening plus instant booking wins talent that slower companies never even meet. The trap: optimizing for interview polish. Score evidence of doing the job, not fluency in describing it.


### HR & Policy Assistant

`Wave 3 · Generate` · `Human-assisted` · currently on the **Assisted** rung


**What it does** — Answer staff policy questions from the real handbook · leave, expenses, onboarding admin.


**Replaces** — The first HR hire a small team can’t justify yet · and the founder fielding "how much leave do I have" between sales calls.


**From manual to autonomous**

- *Manual:* Policy questions interrupt whoever’s nearest, answered from memory and inconsistently.
- *Assisted (current):* The agent answers staff questions from the real handbook · leave, expenses, process · with a citation, and handles onboarding admin.
- *Autonomous (next step):* Routine people-ops runs itself · policy answered from source, new-hire admin sequenced, the handbook kept current.

**Skills / agents:** `People Operations Assistant`


**Tools:** No external tools · runs on first-party data


**How to run it** — The skill below is grounded strictly in the company’s own policy docs · it never guesses a policy, it cites the source, and it escalates the hard stuff. It removes the founder as the help desk for "what’s our policy on…".


---

# The upgrade shortlist

Every human-assisted job with its autonomous rung, grouped by wave — read this as the backlog of "what could come off the human's plate next".


### Wave 1 · Foundation (5)

- **Lookalike Modeling** (Sales) — *becomes:* Every close feeds the model · the lookalike list refreshes itself and flows straight into sourcing.
- **Access Collection** (Operations) — *becomes:* Every received key is test-called immediately, gaps re-chased automatically, and the build gets a green light only when the full set verifies.
- **Data Migration** (Operations) — *becomes:* Ongoing syncs run on a schedule with reconciliation checks · drift gets flagged before it compounds.
- **Buying-Committee Mapping** (Intelligence) — *becomes:* The map builds from the org and updates as new contacts enter the deal.
- **Warm-Path Finding** (Intelligence) — *becomes:* Every target account is checked for a warm path before any cold outreach is attempted.

### Wave 2 · Capture (11)

- **Trigger Detection** (Sales) — *becomes:* A trigger fires and the lead enters the right sequence the same day, with the trigger written into the opener.
- **Objection Library** (Deals) — *becomes:* The library updates itself as new calls land · new objections surface, weak rebuttals get flagged and rewritten.
- **Account Monitoring** (Intelligence) — *becomes:* The watchlist runs continuously · every meaningful change on a target account lands as a scored signal.
- **News & Mention Tracking** (Intelligence) — *becomes:* Mentions are tracked, classified by sentiment and importance, and the ones that matter get routed.
- **Ticket Triage** (Customer) — *becomes:* Tickets route themselves to the right queue with context attached; priority reorders live as sentiment and SLA clocks change.
- **Escalations** (Customer) — *becomes:* Detection runs across every channel; flagged accounts page the right owner within minutes, briefed · and the system tracks whether the save worked.
- **Health Scoring** (Customer) — *becomes:* Scores update continuously; threshold crossings trigger plays · outreach, check-in, escalation · before renewal season.
- **Moderation** (Customer) — *becomes:* Obvious spam removed silently on sight; borderline conduct cases land in a review queue with the member’s history attached and a recommended action.
- **Expense Categorization** (Back Office) — *becomes:* Spend lands pre-categorized per entity with receipts attached; the accountant gets a clean file, not a quiz.
- **Contract Lifecycle** (Back Office) — *becomes:* The lifecycle runs itself · renewals flagged in time to act, obligations tracked, nothing sneaks up.
- **Screening & Scheduling** (Back Office) — *becomes:* Screens run on arrival, the calendar fills with only above-bar candidates, and everyone else gets a prompt, decent no · drafted by the system, signed off by a human.

### Wave 3 · Generate (10)

- **Objection Response** (Deals) — *becomes:* Known objections get library responses on send-approval autopilot; novel objections route to a human and their winning answer joins the library.
- **Agreement Drafting** (Deals) — *becomes:* Stage change to closed-won triggers the agreement, routes it for e-signature, and chases the unsigned · the human only touches deals with non-standard terms.
- **Image Generation** (Marketing) — *becomes:* Every post in the queue gets on-brand visual options generated alongside the copy.
- **Thumbnail & Cover Design** (Marketing) — *becomes:* Covers generate per post from the hook, with the winning patterns fed back from performance data.
- **Ad Creative** (Marketing) — *becomes:* Fresh creative is generated and queued continuously, rotating before fatigue sets in, learning from spend.
- **Clip Extraction** (Marketing) — *becomes:* Every long recording that lands triggers extraction; ranked clips arrive captioned and queued, no one asked.
- **Publishing** (Marketing) — *becomes:* The pipeline runs creation → caption → queue → post on cadence; a human curates the queue, the system never misses a day.
- **Handoff Docs** (Operations) — *becomes:* Docs generate and update alongside the build; by ship day the handoff pack already exists and matches what was actually delivered.
- **Advocacy & Referrals** (Customer) — *becomes:* Advocacy triggers off health peaks · the right ask goes out when satisfaction is highest, tracked through to the asset.
- **HR & Policy Assistant** (Back Office) — *becomes:* Routine people-ops runs itself · policy answered from source, new-hire admin sequenced, the handbook kept current.

### Wave 4 · Orchestrate (9)

- **Deliverability** (Sales) — *becomes:* Rotation, warmup, and volume throttling self-manage; a domain showing strain gets pulled from rotation before it burns.
- **Forecasting** (Deals) — *becomes:* The forecast updates as deals move, learns from its own misses, and flags the gap between the model’s number and the owner’s · which is usually where the truth lives.
- **QA & Verification** (Operations) — *becomes:* Verification runs on every change automatically; builds physically cannot reach the client-facing layer without a passing run on record.
- **Agent Evaluation** (Operations) — *becomes:* Every prompt or model change triggers an eval run · nothing reaches production without passing the bar.
- **Monitoring & Alerting** (Operations) — *becomes:* Health is monitored continuously across the stack · failures alert with context and a first-pass diagnosis attached.
- **Incident Response** (Operations) — *becomes:* Known failure modes self-heal · the rest escalate with a full diagnosis and a postmortem already written.
- **Churn Prediction** (Customer) — *becomes:* At-risk accounts are flagged early with the reason and a recommended play, continuously.
- **Collections** (Back Office) — *becomes:* The sequence runs itself: day-3 nudge, day-10 firmer, day-21 escalation, with payment status checked before every send.
- **Cash-Flow Forecasting** (Back Office) — *becomes:* The forecast updates as money moves · runway and scenario models refresh themselves and flag when a threshold is crossed.

---

# Skill / Agent Catalog


27 distinct skills power the 35 human-assisted jobs.


### Customer Success Manager

Used by **3** job(s).


The Customer Success Manager runs the post-sale lifecycle end to end.


*Requires:* No API keys


### Contracts Coordinator

Used by **2** job(s).


The Contracts Coordinator produces the services agreement the moment a deal closes verbally · so the signature happens while the yes is still warm.


*Requires:* No API keys


### Brand Visual Designer

Used by **2** job(s).


Brand Image Generator


*Requires:* Fal (optional · degrades gracefully)


### QA Engineer

Used by **2** job(s).


The QA Engineer is the last gate before anything reaches a client. It verifies every build against real data · running the actual system on actual inputs and checking the actual outputs, not reading the code and nodding.


*Requires:* No API keys


### Reliability Engineer

Used by **2** job(s).


The on-call engineer for your AI stack · monitors every automation for failures and silent stalls, tracks token and API spend against budget, and runs incident response when something breaks.


*Requires:* Inngest + provider usage dashboards (optional · degrades to log-parsing)


### Relationship Mapper

Used by **2** job(s).


The Relationship Mapper finds the warm path into any target account.


*Requires:* Exa (optional · degrades gracefully)


### Signal Monitoring Analyst

Used by **2** job(s).


Watches a list of target accounts, competitors, and topics on an ongoing basis and surfaces what changed · funding, hiring, leadership moves, tech changes, mentions · scores each for relevance and routes the ones that matter.


*Requires:* Exa, Firecrawl, Slack/Resend for routing (all optional · degrades gracefully)


### Support Operations Manager

Used by **2** job(s).


The Support Operations Manager runs the front door of your support queue.


*Requires:* No API keys


### Buying Signals Analyst

Used by **1** job(s).


The Buying Signals Analyst watches your target accounts for the events that turn a cold company into a warm one · hiring sprees, funding rounds, tech stack changes, leadership moves.


*Requires:* Apify, Apollo, Exa (optional · degrades gracefully)


### Lead Scoring Analyst

Used by **1** job(s).


The Lead Scoring Analyst scores every lead on a list against your ICP files and sorts the output into tiers: A-tier gets the personalized, multi-touch treatment; B-tier gets the standard sequence; C-tier gets disqualified · with the reason written down.


*Requires:* No API keys


### Deliverability Manager

Used by **1** job(s).


The Deliverability Manager keeps your sending infrastructure healthy so the campaigns everyone else built actually reach an inbox.


*Requires:* Instantly (optional · degrades gracefully)


### Outbound Inbox Manager

Used by **1** job(s).


The Outbound Inbox Manager reads every reply to your outbound campaigns, classifies each one · interested, objection, referral, not-now, never, auto-reply · and drafts the response. Interested replies get a booking message with your calendar link.


*Requires:* Instantly (optional · degrades gracefully)


### Deal Debrief Analyst

Used by **1** job(s).


The Deal Debrief Analyst processes a call the moment it ends.


*Requires:* Fireflies (optional · degrades gracefully)


### Pipeline Operations Manager

Used by **1** job(s).


The Pipeline Operations Manager keeps your deal data honest and turns it into decisions.


*Requires:* No API keys


### Personal Brand Designer

Used by **1** job(s).


Turns your reference photos into consistent, identity-matched personal brand images via fal.ai's consistent-character model.


*Requires:* Fal (optional · degrades gracefully)


### Creative Strategist

Used by **1** job(s).


The Creative Strategist is an elite marketing strategist that analyzes any business and generates platform-specific viral hooks.


*Requires:* Exa, Firecrawl (optional · degrades gracefully)


### Video Editor

Used by **1** job(s).


The Video Editor turns raw recordings into publishable content · without you sitting in a timeline for hours. It works two jobs.


*Requires:* Deepgram (optional · degrades gracefully)


### Publishing Manager

Used by **1** job(s).


The Publishing Manager takes finished content and gets it live.


*Requires:* Instagram, Linkedin, X (optional · degrades gracefully)


### Client Onboarding Manager

Used by **1** job(s).


The Client Onboarding Manager compresses the gap between 'deal closed' and 'work started' into a single working day.


*Requires:* No API keys


### Integration Engineer

Used by **1** job(s).


The Integration Engineer connects the systems a business actually runs on · CRMs, calendars, transcription tools, payment processors, email platforms · with direct API integrations built like production software.


*Requires:* No API keys


### Playbook Writer

Used by **1** job(s).


The Playbook Writer captures the most expensive thing a business produces and usually throws away: how the work actually got done. It handles two jobs.


*Requires:* No API keys


### Community Manager

Used by **1** job(s).


The Community Manager keeps your community · Slack, Discord, Skool, Circle, forum, comment section · alive and clean.


*Requires:* No API keys


### Billing Manager

Used by **1** job(s).


The Billing Manager owns the path from 'deal closed' to 'money in the bank.' It generates branded invoices from your deal records · correct entity, correct currency, correct tax treatment, every time.


*Requires:* Stripe, Wise_Api (optional · degrades gracefully)


### Finance Operations Analyst

Used by **1** job(s).


The forward-looking money role · projects cash in and out, calculates runway, runs scenario planning, and tracks spend against budget by category, flagging overruns early.


*Requires:* Xero, Stripe (optional · works off pasted numbers or CSV)


### Financial Reporting Analyst

Used by **1** job(s).


The Financial Reporting Analyst gives you one version of the financial truth.


*Requires:* Stripe, Wise_Api (optional · degrades gracefully)


### Talent Coordinator

Used by **1** job(s).


The Talent Coordinator runs the hiring pipeline end to end.


*Requires:* No API keys


### People Operations Assistant

Used by **1** job(s).


The first HR hire a small company never makes · answers staff questions straight from the company policy docs (with a citation), runs new-hire onboarding admin, keeps the handbook current, and escalates anything sensitive.


*Requires:* No API keys (optional HRIS / Workspace)
