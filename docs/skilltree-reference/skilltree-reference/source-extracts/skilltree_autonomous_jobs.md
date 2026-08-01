# SkillTree — Fully Autonomous Jobs (complete extract)

Source: **skilltree.altari.ai → CHART view** · extracted 2026-07-31

Scope: every job in the **Fully autonomous** lane ("AI runs it, unattended") across all 7 department tabs.


## Overview

| Department | Autonomous jobs |
|---|---|
| Sales | 19 |
| Deals | 19 |
| Marketing | 18 |
| Operations | 11 |
| Intelligence | 12 |
| Customer | 5 |
| Back Office | 10 |
| **Total** | **94** |

### Rollout order (waves)

| Wave | Stage | Meaning |
|---|---|---|
| 1 | Foundation | Data + the company brain |
| 2 | Capture | Classify, extract, score |
| 3 | Generate | Produce work, take action |
| 4 | Orchestrate | Agents, monitoring, loops |

Jobs per wave: Wave 1: 21 · Wave 2: 26 · Wave 3: 39 · Wave 4: 8

Each entry records what it **replaces**, **what it does**, the **manual → assisted → autonomous** ladder, the **skills (agents)** that run it, external **tools**, and the site's **how to run it** guidance.


---

# Sales · 19 autonomous jobs


## Targeting


### ICP Definition

`Wave 1 · Foundation` · `Fully autonomous`


**What it does** — Define and refine ideal customer profiles per vertical · firmographics, pain patterns, buying triggers.


**Replaces** — The founder’s gut feel, applied inconsistently by everyone downstream. Bad ICP wastes every dollar spent after it.


**From manual to autonomous**

- *Manual:* A slide from 2 years ago that nobody opens.
- *Assisted:* AI drafts ICP profiles per vertical from your closed-won data; a human edits quarterly.
- *Autonomous (now):* Profiles update themselves as deals close and lose · win patterns feed back in without a meeting.

**Skills / agents:** `ICP Strategist`


**Tools:** No external tools · runs on first-party data


**How to run it** — Start here. This is the first node of the Sales tree for a reason · every job downstream (sourcing, scoring, writing) reads from it. Write one page per vertical: firmographics, the pain in the buyer’s words, the trigger that makes them buy now. Store it where your agents can read it, not in a deck.


### Market Mapping

`Wave 1 · Foundation` · `Fully autonomous`


**What it does** — Map the total addressable companies in a target vertical before a campaign.


**Replaces** — Guessing how big the pond is. Teams campaign into verticals without knowing whether the addressable universe is 400 companies or 40,000 · and misprice the effort either way.


**From manual to autonomous**

- *Manual:* A spreadsheet of companies somebody had heard of.
- *Assisted:* The agent builds the full universe per ICP · every company that fits, counted and segmented · and a human sanity-checks the edges.
- *Autonomous (now):* The map refreshes as companies get founded, funded, and folded; campaign planning reads live numbers, not last year’s guess.

**Skills / agents:** `Market Mapper`


**Tools:** Exa Apollo


**How to run it** — This is TAM at the company-name level, not the analyst-report level · a list you can actually campaign into. Know the denominator before you spend: a 4,000-company vertical justifies a system, a 150-company vertical justifies a hand-written letter each. The trap is mapping by industry code · SIC and NAICS lie constantly. Map by what companies actually do, scraped from what they say about themselves.


## Lead Sourcing


### Database Mining

`Wave 1 · Foundation` · `Fully autonomous`


**What it does** — Pull targeted company and contact lists from structured databases.


**Replaces** — 4–6 hours/week of an SDR pulling and cleaning lists · roughly $8–12k/year of a $65k rep’s time spent not selling.


**From manual to autonomous**

- *Manual:* Someone exports CSVs from a database tool and fixes them in spreadsheets.
- *Assisted:* You describe the target in plain language; the agent builds the query, pulls, dedupes, and hands back a clean segmented list.
- *Autonomous (now):* Standing searches run weekly per ICP; new matches land pre-scored, with verified contacts, with no one asking.

**Skills / agents:** `Lead Sourcing Manager`


**Tools:** Apollo


**How to run it** — The skill below builds tiered lead lists from structured databases and the open web, and degrades gracefully based on which API keys you have. Feed it your ICP file · the output quality is a direct function of node one.


### Web & Maps Scraping

`Wave 1 · Foundation` · `Fully autonomous`


**What it does** — Scrape local businesses, directories, and niche sources for leads.


**Replaces** — The lists databases don’t sell · local businesses, niche directories, marketplaces. Built by hand this is days of copy-paste per territory, so it simply doesn’t get built.


**From manual to autonomous**

- *Manual:* Copy-pasting business names out of Google Maps into a spreadsheet at 1am.
- *Assisted:* Point the agent at a geography and a category; it scrapes, structures, dedupes against past pulls, and hands back clean rows.
- *Autonomous (now):* Standing scrapes per territory refresh on schedule; new openings show up in your pipeline before competitors know they exist.

**Skills / agents:** `Lead Sourcing Manager`


**Tools:** Apify


**How to run it** — This is where local and SMB lists live · the big databases are weakest exactly where Maps and directories are strongest. Scraped data is also the dirtiest data you’ll touch: route everything through verification before it gets near a sequence. The trap is one giant pull and done · territories change monthly, and the refresh is where the edge is.


### Social Mining

`Wave 1 · Foundation` · `Fully autonomous`


**What it does** — Harvest engaged audiences · post commenters, followers, group members.


**Replaces** — The list nobody builds by hand: everyone who engaged with a competitor’s post is a warm prospect, but scraping them manually takes hours per post.


**From manual to autonomous**

- *Manual:* You screenshot commenters and look them up one by one.
- *Assisted:* Point the agent at a post or profile; it harvests engagers, enriches, scores against ICP, and drafts the first DM.
- *Autonomous (now):* Watched accounts and keywords feed a standing warm-prospect pool, refreshed continuously.

**Skills / agents:** `Social Prospecting Specialist`


**Tools:** Apify HeyReach


**How to run it** — Highest-intent cold list you can build · these people already raised their hand on the topic. The skill below scrapes engagers, enriches profiles, ICP-scores, and writes openers in one pass.


### List Building

`Wave 1 · Foundation` · `Fully autonomous`


**What it does** — Merge, dedupe, and segment raw leads into campaign-ready lists.


**Replaces** — The 2–3 hours per campaign of merging CSVs and fighting duplicates · and the reputational cost when the same CEO gets the same email from two of your sequences.


**From manual to autonomous**

- *Manual:* VLOOKUP, tears, and the same person in three rows under slightly different spellings.
- *Assisted:* Raw pulls from every source merge, dedupe, and segment into named campaign lists on command.
- *Autonomous (now):* Every sourcing job feeds one canonical pool; campaign lists assemble themselves with suppression · clients, open deals, past bounces · applied automatically.

**Skills / agents:** `Lead Sourcing Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — The suppression list is the underrated half of this job: nothing torches trust like cold-emailing a current client or an open deal. Keep one canonical lead pool that every campaign draws from, not per-campaign spreadsheets that drift apart. The trap is deduping on email alone · dedupe on person and company, or the same prospect with two addresses slips through twice.


## Enrichment


### Contact Enrichment

`Wave 1 · Foundation` · `Fully autonomous`


**What it does** — Find and append emails, phones, and LinkedIn profiles to every lead.


**Replaces** — A list you can’t reach. Without enrichment, 40–60% of a raw list has no usable contact · paying for leads and reaching half of them is the silent tax on every campaign.


**From manual to autonomous**

- *Manual:* Guessing first.last@company.com and hoping.
- *Assisted:* Waterfall enrichment runs per lead · email, direct dial, LinkedIn · across multiple providers, appended to the record.
- *Autonomous (now):* Every lead entering the pool enriches on arrival; coverage rates and cost-per-found-contact tracked per provider.

**Skills / agents:** `Data Enrichment Specialist`


**Tools:** Apollo Apify


**How to run it** — Waterfall is the whole pattern: no single provider covers more than ~70%, so chain two or three and take the first valid hit. Track cost-per-found-contact by provider and cut the losers quarterly. The trap is enriching before filtering · paying to find the phone number of a lead you were never going to contact. Score and segment first, enrich what survives.


### Email Verification

`Wave 1 · Foundation` · `Fully autonomous`


**What it does** — Validate every address before it ever gets a send.


**Replaces** — Domain burn. A 5% bounce rate doesn’t cost you 5% of sends · it gets the domain flagged, and the next 10,000 emails land in spam.


**From manual to autonomous**

- *Manual:* Send and find out.
- *Assisted:* Every address passes through a verifier before it touches a sequence; catch-alls and risky addresses get flagged for a decision.
- *Autonomous (now):* Verification runs on the way in and re-runs on any list older than 90 days; anything under threshold never reaches a sender.

**Skills / agents:** `Data Enrichment Specialist`


**Tools:** Instantly


**How to run it** — This is a gate, not a feature · nothing unverified gets sent, ever, and bounce rate stays under 2%. Decide your catch-all policy explicitly: send to them on a separate domain or don’t send at all, but never mix them into your clean volume. The trap is verifying once and trusting forever · addresses decay 2–3% a month as people change jobs.


### Account Enrichment

`Wave 1 · Foundation` · `Fully autonomous`


**What it does** — Layer firmographics, tech stack, and headcount trends onto target accounts.


**Replaces** — The research step everyone skips: outreach to a company you don’t understand reads like spam because it is.


**From manual to autonomous**

- *Manual:* A glance at the website before the call.
- *Assisted:* Tech stack, headcount trends, and growth signals appended to every target account on demand.
- *Autonomous (now):* Accounts re-enrich on a schedule; material changes (funding, hiring spikes, stack changes) trigger alerts to the targeting layer.

**Skills / agents:** `Data Enrichment Specialist`


**Tools:** Exa Firecrawl


**How to run it** — Pairs with Company Deep-Dive in the Intelligence department · enrichment is the bulk pass, deep-dive is the surgical one for accounts worth a real pursuit.


### Fit Scoring

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Score every lead against ICP so outreach spends effort where it converts.


**Replaces** — Reps spending identical effort on a perfect-fit account and a tire-kicker, because the list doesn’t know the difference. Effort allocation is the multiplier on everything downstream.


**From manual to autonomous**

- *Manual:* Sort by company size and call it prioritization.
- *Assisted:* Every lead scores against the ICP file · firmographics, tech stack, triggers · and lands in a tier before any send.
- *Autonomous (now):* Scores recompute as enrichment refreshes; A-tier routes to high-touch sequences, C-tier to low-cost ones, without anyone deciding per lead.

**Skills / agents:** `Lead Scoring Analyst`


**Tools:** No external tools · runs on first-party data


**How to run it** — A score that doesn’t change behavior is decoration · each tier must get genuinely different treatment: sequence depth, personalization effort, channel mix. Calibrate against closed-won quarterly: if your last ten wins weren’t A-tier, the model is wrong, not the wins. The trap is the 100-point model nobody trusts · three tiers with legible rules beat it every time.


## Outreach Writing


### Personalization Research

`Wave 1 · Foundation` · `Fully autonomous`


**What it does** — Build a personalization dossier per prospect · hooks, context, common ground.


**Replaces** — 10–15 minutes per prospect done properly · which is why nobody does it properly past the first twenty.


**From manual to autonomous**

- *Manual:* Two minutes on LinkedIn, then “Love what you’re doing at {company}!”
- *Assisted:* The agent builds a dossier per prospect · hooks, recent moves, common ground · and a human picks the angle.
- *Autonomous (now):* Every lead that enters a sequence carries its dossier with it; the writer agents consume it directly.

**Skills / agents:** `Prospect Research Analyst`


**Tools:** Exa Firecrawl


**How to run it** — This is the difference between personalization and mail-merge. The skill below produces a structured dossier per person: what they’ve said publicly, what changed at their company, and the two strongest hooks to open with.


### Cold Email Drafting

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Write multi-step cold email sequences tuned to the vertical and offer.


**Replaces** — A $60–80k/year SDR’s core output · or a $2–4k/month agency retainer that sends the same template to everyone.


**From manual to autonomous**

- *Manual:* One template, first-name token, pray.
- *Assisted:* The agent writes the full sequence per segment from your offer doc and dossiers; a human approves before launch.
- *Autonomous (now):* Sequences generate per campaign, A/B variants included, with reply data feeding the next round’s angles.

**Skills / agents:** `Cold Email Copywriter`


**Tools:** No external tools · runs on first-party data


**How to run it** — Voice is the whole game. The skill below reads your offer and tone files before it writes a word · set those up first or you’ll get competent generic. Three-step sequences, problem → proof → door-close. Never lead with price.


### LinkedIn Messaging

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Draft connection notes and DM sequences that read human.


**Replaces** — The 30 connection requests/day a founder sends in a good week and zero in a busy one. Consistency is the entire channel.


**From manual to autonomous**

- *Manual:* Copy-pasted “I’d love to connect” notes.
- *Assisted:* Connection notes and DM sequences drafted per prospect from their dossier; human sends.
- *Autonomous (now):* Sequenced sending through an outreach platform, with replies routed back into the pipeline automatically.

**Skills / agents:** `LinkedIn Outreach Specialist`


**Tools:** No external tools · runs on first-party data


**How to run it** — Shorter than email, more human, no links in the first message. The skill below drafts the full connection → DM → follow-up arc and exports to sending platforms.


### Proof Matching

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Match the right case study to each prospect industry and problem.


**Replaces** — Sending the SaaS case study to the manufacturer. Generic proof reads like no proof · relevance is what makes evidence land, and matching it by hand is one more step nobody does at volume.


**From manual to autonomous**

- *Manual:* The same two logos in every email, regardless of who’s reading.
- *Assisted:* The agent picks the closest-match case study per prospect · industry, problem, company size · and writes the one-line proof into the draft.
- *Autonomous (now):* Every sequence pulls its proof at generation time; a new case study enters the library and immediately starts appearing wherever it fits.

**Skills / agents:** `Case Study Curator`


**Tools:** No external tools · runs on first-party data


**How to run it** — The library structure is the actual work: every case study tagged by vertical, problem, and outcome, each with one quotable number. A near-match in their industry beats a bigger number from a different world · buyers pattern-match on “that’s me” before they read the result. The trap is letting the agent round numbers up for effect: proof goes out verbatim or not at all.


### Cold-Call Scripting

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Call and voicemail scripts with branching objection handling that read human.


**Replaces** — The reps who freeze on the call because nobody wrote the branches · or the "script" that’s one paragraph and dies at the first objection.


**From manual to autonomous**

- *Manual:* A rep improvises, or reads a stiff script that the prospect can hear is a script.
- *Assisted:* The agent writes the opener, the pattern interrupt, the value line, and a full objection-branch tree with example phrasing for each.
- *Autonomous (now):* Scripts regenerate per segment as objection data comes back from real calls.

**Skills / agents:** `Outbound Scriptwriter`


**Tools:** No external tools · runs on first-party data


**How to run it** — The skill below writes call + voicemail scripts that read human, with branches for "not interested", "send me an email", "we already have someone", "no budget". Feed it the offer and one real objection and it tightens fast.


### Video Prospecting

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Personalized video scripts · the hook, the personal line, the CTA, under 90 seconds.


**Replaces** — 10+ minutes per personalized video done right · which is why reps record three then quit.


**From manual to autonomous**

- *Manual:* A rep stares at a Loom recording light with no script and rambles for two minutes.
- *Assisted:* The agent writes a sub-90-second script · on-screen hook, a first line about the prospect’s actual world, one value beat, one CTA.
- *Autonomous (now):* Every lead in a sequence carries a personalized video script generated from its dossier.

**Skills / agents:** `Outbound Scriptwriter`


**Tools:** No external tools · runs on first-party data


**How to run it** — Video works because almost nobody does it well, and it dies because almost nobody scripts it. The skill below scripts the hook + personal line + value + CTA from the prospect dossier · the human just hits record.


## Sequencing & Send


### Campaign Orchestration

`Wave 4 · Orchestrate` · `Fully autonomous`


**What it does** — Build multi-channel cadences · email, LinkedIn, phone touches in order.


**Replaces** — Single-channel outbound. Email-only gets email-only results · coordinated email, LinkedIn, and phone touches lift reply rates 2–3×, but sequencing them by hand across hundreds of leads is a planning job nobody sustains.


**From manual to autonomous**

- *Manual:* An email sequence here, some connection requests there, and no relationship between them.
- *Assisted:* The agent assembles the full cadence · which channel, which day, which message · from your drafted assets; a human approves the plan.
- *Autonomous (now):* Cadences build per segment from the playbook; the channel mix adjusts itself based on what actually got replies last quarter.

**Skills / agents:** `Campaign Operations Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — The channels have to know about each other: the LinkedIn note lands after email two and references the thread · or references nothing if it went unanswered. Map the whole arc before the first send; retrofitting coordination onto a live campaign is misery. The trap is believing more touches means more replies · 8–12 touches over three weeks, then stop and hand the silence to Reactivation.


### Campaign Launch

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Push finished campaigns into sending platforms with correct settings.


**Replaces** — The hour of fiddly platform setup per campaign · and the occasional disaster where the {firstName} token goes out raw to the whole list.


**From manual to autonomous**

- *Manual:* Copy-paste the sequence into the sender, set the limits from memory, hope.
- *Assisted:* Finished campaigns push into the sending platform with schedules, limits, custom fields, and tracking configured; a human checks the test send.
- *Autonomous (now):* Approved campaigns deploy themselves · settings pulled from the playbook, test send auto-rendered and checked, go-live logged.

**Skills / agents:** `Campaign Operations Manager`


**Tools:** Instantly HeyReach


**How to run it** — Turn the launch checklist into code: daily limits set, tracking domain live, custom fields mapped, unsubscribe working, test send rendered and read. The render check catches the embarrassing failure class · broken personalization tokens · before anyone outside sees it. The trap is launching to the full list at once: ramp over days, both for deliverability and so a bad sequence dies at 10% sent instead of 100%.


### Send Optimization

`Wave 4 · Orchestrate` · `Fully autonomous`


**What it does** — Schedule sends by timezone and pace volume to protect reply rates.


**Replaces** — Blasting everyone at 9am your time · including the prospects for whom that’s 2am, and the inbox providers for whom that spike looks exactly like spam.


**From manual to autonomous**

- *Manual:* Send-all, then refresh the dashboard.
- *Assisted:* Sends schedule per recipient timezone and pace inside provider-safe volume; the agent proposes window changes from reply data.
- *Autonomous (now):* Send timing tunes itself per segment from observed reply patterns; volume flexes up and down with domain health.

**Skills / agents:** `Campaign Operations Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — Timezone correctness alone is worth real points of reply rate · a 9am email read at 9am is a different email than one buried under the overnight pile. Pacing should look human: spread through the working day, randomized intervals, no perfect cron-job spikes. The trap is over-tuning send windows on small samples · you need hundreds of sends per cell before timing data means anything; until then, recipient-morning and move on.


---

# Deals · 19 autonomous jobs


## Reply Handling


### Reply Classification

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Read every reply and tag it · interested, objection, referral, not now, never.


**Replaces** — The inbox-checking anxiety loop. At volume, a human misses hot replies for 6+ hours · and speed-to-reply is the highest-leverage variable in outbound.


**From manual to autonomous**

- *Manual:* Founder reads every reply, usually at midnight.
- *Assisted:* Every reply auto-tagged · interested / objection / referral / not-now / never · with drafted responses queued for approval.
- *Autonomous (now):* Interested replies route to the calendar in minutes; objections get library responses; only edge cases reach a human.

**Skills / agents:** `Outbound Inbox Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — The pattern that scales outbound past one inbox. Build the objection library from your real replies · after ~50 classified threads the categories stabilize and the drafts stop needing edits. This is the node franchise networks and multi-territory businesses feel hardest.


### Hot-Lead Routing

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Route interested replies to the calendar and the pipeline instantly.


**Replaces** — The hours an interested reply sits in an inbox while the prospect cools. Interest decays by the hour · a hot reply answered next morning converts at a fraction of one answered in minutes.


**From manual to autonomous**

- *Manual:* The hot reply is item 47 in the inbox and gets the same priority as the newsletter.
- *Assisted:* Interested replies get flagged, pushed to the deal owner, and pre-loaded with a booking-ready response in minutes.
- *Autonomous (now):* Hot replies skip the queue entirely · calendar link sent, deal created at the right stage, owner notified, all before a human has read the thread.

**Skills / agents:** `Outbound Inbox Manager`


**Tools:** Attio


**How to run it** — This is plumbing, not intelligence · the classifier already found the gold; routing just refuses to let it sit. Wire it to the calendar and the CRM in the same motion so a hot reply becomes a booked slot and a pipeline record, not a notification. The trap is routing on weak signals: tune the classifier conservative, because one fake-hot alert per day teaches the owner to ignore all of them.


### Meeting Booking

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Propose slots, book calls, chase no-shows.


**Replaces** — The 4–7 message back-and-forth that kills deal momentum, plus the no-shows nobody chases.


**From manual to autonomous**

- *Manual:* “What times work for you?” × 3.
- *Assisted:* Agent proposes slots from the live calendar and books on confirmation.
- *Autonomous (now):* Hot replies get slots in the first response; no-shows get a recovery sequence automatically.

**Skills / agents:** `Meeting Booking Coordinator`


**Tools:** Cal.com


**How to run it** — Wire it to your real availability with buffers, not your aspirational one. The no-show recovery sequence alone pays for the build · most teams just let those die.


### Referral Capture

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Spot the "talk to my colleague" replies and action the warm intro.


**Replaces** — The warm intros that evaporate · a prospect says "talk to my colleague in ops" and the reply sits unactioned for a week until the moment’s gone.


**From manual to autonomous**

- *Manual:* A rep reads the reply, means to follow up on the referral, forgets.
- *Assisted:* The agent flags every "talk to / loop in / not me but" reply, drafts the warm-intro ask, and routes the new contact into the pipeline.
- *Autonomous (now):* Referral replies are detected, the intro is drafted, and the new lead is created and assigned without a human touching the inbox.

**Skills / agents:** `Inbound Response Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — Referrals close roughly twice as fast as cold · and they’re the leakiest part of most pipelines because they arrive as a throwaway line in a reply. This catches them the moment they land.


## Inbound


### Speed-to-Lead

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Acknowledge and engage every inbound lead within minutes.


**Replaces** — The two days between a form fill and a founder’s reply. Inbound leads contacted within five minutes convert at multiples of those contacted next-day · and most businesses are measured in days.


**From manual to autonomous**

- *Manual:* The lead fills the form Tuesday, hears back Thursday, signed with someone else Wednesday.
- *Assisted:* Every inbound lead gets an acknowledgment within minutes · personal in tone, specific to what they asked · with the human looped in for the real conversation.
- *Autonomous (now):* First response, qualifying question, and booking link fire inside five minutes around the clock; the human wakes up to scheduled calls, not raw form fills.

**Skills / agents:** `Inbound Response Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — The first message only has two jobs: prove a human-quality brain read their submission, and open the next step. Reference what they actually wrote · a reply that mirrors their form answer beats any template. The trap is sounding like an autoresponder; if the message could have been sent without reading the submission, rewrite the system.


### Lead Qualification

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Parse intake forms and score inbound leads before a human looks.


**Replaces** — 30–45 minutes of discovery call per lead that should never have been booked. Unqualified calls are the most expensive way to learn someone has no budget.


**From manual to autonomous**

- *Manual:* Everyone who books gets a call; you find out they’re a student with a question at minute four.
- *Assisted:* Intake answers parsed and scored against your ICP · budget, fit, urgency · with a recommended route (book, nurture, decline) before a human looks.
- *Autonomous (now):* Qualified leads book straight onto the calendar, marginal ones enter a nurture track, and poor fits get a polite redirect · no human triage at all.

**Skills / agents:** `Inbound Response Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — The intake form is the real build: ask three questions that predict close · budget range, problem in their words, timeline · and the scoring becomes trivial. Score against your closed-won pattern, not an aspirational ICP. The trap is over-filtering early: log every auto-declined lead and audit the list monthly until you trust the line.


### Comment-CTA Fulfillment

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Detect keyword comments on content and deliver the promised asset by DM.


**Replaces** — Manually DMing a link to 400 commenters · which means either hours of phone time after every post that pops, or broken promises to the exact people who raised their hands.


**From manual to autonomous**

- *Manual:* You send the first 30 DMs by thumb, lose steam, and the other 370 commenters get nothing.
- *Assisted:* Keyword comments detected per post; the promised asset goes out by DM from a queue a human can watch.
- *Autonomous (now):* Every comment-CTA post fulfills itself · keyword detected, asset delivered, email captured, lead tagged by which asset they wanted · at any volume, at any hour.

**Skills / agents:** `DM Fulfillment Specialist`


**Tools:** Instagram API


**How to run it** — This is the bridge between content and pipeline: the comment is a hand-raise, the DM is the capture, the asset is the excuse. Gate the asset behind an email and the content engine starts feeding the CRM directly. The trap is stopping at delivery · tag every lead with which asset they claimed, because that tag is targeting data for everything downstream.


### Inbox Triage

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Sort inbound email and DMs · client, lead, brand deal, noise.


**Replaces** — The founder as a human sorting machine · 60–90 minutes a day deciding what each message even is before any real work starts, with the important ones buried under the noise.


**From manual to autonomous**

- *Manual:* Everything is unread, everything is urgent, the client email from Tuesday surfaces Friday.
- *Assisted:* Every inbound email and DM tagged on arrival · client, lead, brand deal, admin, noise · with the must-answer items surfaced first.
- *Autonomous (now):* The inbox sorts itself continuously; noise never reaches a human, leads route to the pipeline, client messages flag the right project, and you work a ranked queue instead of a timeline.

**Skills / agents:** `Inbound Response Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — Triage is classification plus routing · the tag is worthless unless something happens because of it: leads to the pipeline, client items to the project context, noise to archive. Start with five categories maximum; precision beats granularity. The trap is silent misfiling · keep a weekly audit of what got tagged noise, because one mis-archived client email costs more than the system saves.


## Call Cycle


### Pre-Call Briefing

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Build a brief before every call · who, company, history, objectives, talking points.


**Replaces** — The 20 scrambled minutes before every call · or worse, walking in cold and asking questions the website answers.


**From manual to autonomous**

- *Manual:* Skim their LinkedIn in the waiting room.
- *Assisted:* A one-page brief lands before every call: who, company, history, last conversation, open threads, suggested objectives.
- *Autonomous (now):* Briefs generate from the calendar automatically · every external meeting, no trigger needed.

**Skills / agents:** `Call Prep Researcher`


**Tools:** Fireflies Attio


**How to run it** — Reads the CRM, past transcripts, and email threads. The compounding effect is real: by call three the brief knows more about the relationship than you remember.


### Call Capture

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Record, transcribe, and file every meeting automatically.


**Replaces** — Notes that don’t exist, decisions nobody wrote down, and “wait, what did we agree?”


**From manual to autonomous**

- *Manual:* Pen, paper, vibes.
- *Assisted:* Every meeting recorded and transcribed via a notetaker; transcripts filed per client.
- *Autonomous (now):* Transcripts flow into the knowledge base automatically and become readable context for every other agent.

**Skills / agents:** `Meeting Intelligence Engineer`


**Tools:** Fireflies


**How to run it** — The single cheapest high-leverage node on this map · a notetaker subscription and a filing convention. Everything in the Deals and Operations trees gets smarter the day this turns on. If you deploy one node this month, deploy this one.


### Post-Call Debrief

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Extract outcomes, action items, and deal updates from the transcript.


**Replaces** — 30 minutes of post-call admin per meeting that either eats selling time or doesn’t happen.


**From manual to autonomous**

- *Manual:* Action items live in your head until they don’t.
- *Assisted:* Transcript → outcomes, action items, deal-stage updates, drafted within minutes of hang-up.
- *Autonomous (now):* CRM updates itself, tasks assign themselves, and the follow-up email is waiting in drafts.

**Skills / agents:** `Deal Debrief Analyst`


**Tools:** No external tools · runs on first-party data


**How to run it** — Combine with Follow-Up Drafting: the recap email should arrive while the prospect still remembers the call. Same-day follow-up measurably outperforms next-day · and AI makes same-hour trivial.


### Follow-Up Drafting

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Draft the recap email with next steps before the prospect forgets the call.


**Replaces** — The recap email that goes out two days late or never. Deals lose momentum in the gap between the call and the follow-up · and the gap is usually just the seller being busy.


**From manual to autonomous**

- *Manual:* You mean to send the recap tonight; tonight becomes Thursday; Thursday becomes “following up on our chat last week”.
- *Assisted:* The recap drafts itself from the transcript within minutes of hang-up · what was agreed, next steps, owners · waiting in drafts for a read and a send.
- *Autonomous (now):* Every external call produces its follow-up automatically; the human edits the occasional nuance, and same-hour recaps become the house standard.

**Skills / agents:** `Deal Debrief Analyst`


**Tools:** No external tools · runs on first-party data


**How to run it** — Speed is the feature: a same-hour recap lands while the prospect still feels the call, and it quietly sets the version of events on your terms. Keep it short · decisions, next steps with owners and dates, one forward-looking line. The trap is sending a transcript summary instead of a sales document; the recap should advance the deal, not minute the meeting.


## Deal Artifacts


### Demo Prototyping

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Turn discovery notes into a working visual prototype before the next meeting.


**Replaces** — The two-week proposal gap where deals go cold. A visual prototype sent same-day collapses the “is this possible?” conversation entirely.


**From manual to autonomous**

- *Manual:* A follow-up deck, eventually.
- *Assisted:* Discovery notes → working visual prototype + send message, same day, human reviews before it goes out.
- *Autonomous (now):* Every discovery call triggers a prototype draft; the human picks which ones to polish and send.

**Skills / agents:** `Solutions Engineer`


**Tools:** No external tools · runs on first-party data


**How to run it** — Sell the dream: show them their end state before the proposal exists. The follow-up call stops being “convince me” and becomes “scope it.” The skill below extracts the brief from a transcript, picks the right format, and drafts the send message.


### Proposal Generation

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Generate branded proposals rendered to PDF from call context.


**Replaces** — 3–6 hours per proposal · and for services firms doing tenders, often 2–3 days per response. This is frequently the bottleneck on revenue itself.


**From manual to autonomous**

- *Manual:* Last proposal, find-and-replace, new logo.
- *Assisted:* Call context → drafted proposal in the house template, rendered to branded PDF; human edits scope and price.
- *Autonomous (now):* Proposal drafts generate from the deal record the moment a deal hits “proposal” stage, matched to the closest past win.

**Skills / agents:** `Proposal Writer`


**Tools:** No external tools · runs on first-party data


**How to run it** — Template matching is the unlock: your best past proposals become the pattern library. Build the brand template once, render programmatically forever. Architecture and professional-services firms run entire bid teams on what this node replaces.


### Deal Room Assembly

`Wave 4 · Orchestrate` · `Fully autonomous`


**What it does** — Spin up tracked, password-gated deal rooms per prospect.


**Replaces** — PDF proposals that get forwarded into the void. A tracked room tells you who opened what, when · intel a PDF can never give you.


**From manual to autonomous**

- *Manual:* Attachment in an email thread.
- *Assisted:* Branded, password-gated room per prospect · proposal, scope, proof, pricing · spun up from a template.
- *Autonomous (now):* Rooms generate per deal with engagement tracking feeding the pipeline: you know which stakeholder read pricing twice.

**Skills / agents:** `Deal Room Producer`


**Tools:** No external tools · runs on first-party data


**How to run it** — The forward-ability is the point · your champion sells internally with a link, not an attachment. Magic links per stakeholder turn open-data into a stakeholder map.


### Pricing Support

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Model anchors, phase structures, and ROI comparisons per deal.


**Replaces** — Pricing by gut and anchoring low under pressure. The hour of FTE-comparison math and phase-structuring that justifies a 2–3× higher number · done properly for big deals, skipped for the rest.


**From manual to autonomous**

- *Manual:* You pick a number on the call, feel it wobble, and discount before anyone asked you to.
- *Assisted:* Per deal: anchor comparisons, phase structures, and ROI math modeled from the discovery context · three defensible options with the reasoning attached, before the pricing conversation.
- *Autonomous (now):* Every deal entering proposal stage arrives with its pricing model pre-built · comparable past deals, suggested anchor, phase breakdown · and the human chooses rather than calculates.

**Skills / agents:** `Pricing Analyst`


**Tools:** No external tools · runs on first-party data


**How to run it** — Anchor against the cost of the alternative, not your own effort · the comparison to a salary, an agency retainer, or the cost of the problem persisting is what makes a number feel small. Phase the structure so the first yes is easy and the relationship prices the rest. The trap is letting the model’s mid-range option become a ceiling; the math exists to defend ambition, not cap it.


## Pipeline Ops


### CRM Hygiene

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Keep records deduped, fields normalized, stages honest.


**Replaces** — The 10–20% of records that are duplicates, dead, or wrong · and every report, forecast, and automation silently built on top of them. Garbage hygiene taxes every node downstream.


**From manual to autonomous**

- *Manual:* Three records for the same company, a deal marked “proposal” since March, and nobody trusts the dashboard.
- *Assisted:* Dedupe candidates, stale stages, and missing fields surface on a schedule with proposed fixes; a human approves the merge.
- *Autonomous (now):* Records dedupe and normalize continuously, stages age out with prompts to the owner, and every new entry conforms on arrival · the CRM stays true without a cleanup day.

**Skills / agents:** `Pipeline Operations Manager`


**Tools:** Attio


**How to run it** — Hygiene is the unglamorous prerequisite for the entire Pipeline Ops branch · reporting, forecasting, and reactivation all read from these records, and they inherit every error. Define “honest stage” rules in writing (what evidence moves a deal forward) and let the system enforce them. The trap is the quarterly cleanup blitz: hygiene is a standing process, not an event, and a CRM cleaned once decays in weeks.


### Pipeline Reporting

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Weekly pipeline state · what moved, what stalled, what closes next.


**Replaces** — The Monday hour of assembling pipeline state by hand · or the more common alternative, running the business on whatever the founder remembers the pipeline looking like.


**From manual to autonomous**

- *Manual:* Someone scrolls the CRM before the meeting and narrates it from memory.
- *Assisted:* A weekly digest lands on schedule: what moved, what stalled, what closes next, and which deals went quiet · with the deltas, not just the totals.
- *Autonomous (now):* The report writes and distributes itself, flags anomalies between editions, and answers ad-hoc pipeline questions on demand · the meeting reads the report instead of building it.

**Skills / agents:** `Pipeline Operations Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — Report movement, not state · “what changed since last week” is the entire value, and a static pipeline snapshot is just a screenshot with ceremony. Include a stalled-deals section with days-since-last-touch; it is the report’s most actionable line. The trap is metric sprawl: one page, same format weekly, so deviations jump out instead of hiding in noise.


### Reactivation

`Wave 4 · Orchestrate` · `Fully autonomous`


**What it does** — Revive dormant deals and win back lost ones on a schedule.


**Replaces** — The revenue sitting in your dead-deals column. Most pipelines have 6 figures of “went quiet” that nobody systematically revisits.


**From manual to autonomous**

- *Manual:* You remember an old prospect in the shower.
- *Assisted:* Dormant deals surface on a schedule with a drafted, context-aware re-opener · referencing where things left off, leading with something new.
- *Autonomous (now):* Every deal that goes quiet enters a patient, spaced revival track automatically; replies route back to the pipeline.

**Skills / agents:** `Reactivation Specialist`


**Tools:** No external tools · runs on first-party data


**How to run it** — The re-opener must contain new value · a relevant build, a result in their vertical, a changed offer. “Just checking in” is not reactivation, it’s noise. Cheapest pipeline you’ll ever generate; the leads are already paid for.


---

# Marketing · 18 autonomous jobs


## Insights


### Performance Mining

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Rank your own content corpus · what worked, what to re-hash.


**Replaces** — Posting on instinct while your own corpus already knows what works. Your top 10 posts are a content strategy · if anything reads them.


**From manual to autonomous**

- *Manual:* Scrolling your own profile for ideas.
- *Assisted:* The corpus ranked by performance, patterns extracted · hooks, formats, topics · with re-hash candidates flagged.
- *Autonomous (now):* Every new post is scored against the pattern library before it ships; winners auto-feed the idea queue.

**Skills / agents:** `Content Performance Analyst`


**Tools:** No external tools · runs on first-party data


**How to run it** — Re-hashing beats inventing: a proven idea in a new format outperforms a new idea in any format, and audiences forget faster than creators think.


### Trend Monitoring

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Watch the niche for breaking topics and rising formats.


**Replaces** — An hour a day of feed-scrolling disguised as research.


**From manual to autonomous**

- *Manual:* Whatever the algorithm showed you at breakfast.
- *Assisted:* Daily sweep of the niche · breaking topics, rising formats · distilled into content angles in your voice.
- *Autonomous (now):* The day’s angles land each morning, pre-matched to your pillars and ranked by fit.

**Skills / agents:** `Trend Analyst`


**Tools:** Exa


**How to run it** — The skill below runs topic → articles → hooks → ready-to-draft ideas as one chain. Speed matters more than polish on trend content · the half-life is measured in days.


### Competitor Analysis

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Scrape and transcribe competitor content; extract hook patterns.


**Replaces** — Watching competitors casually instead of systematically. Their viral posts are free R&D · someone else paid the testing cost.


**From manual to autonomous**

- *Manual:* You saw their reel and felt something.
- *Assisted:* Competitor content scraped and transcribed; hook patterns, formats, and cadence extracted into a playbook.
- *Autonomous (now):* Watched accounts feed a standing pattern library; your hook generator consumes it directly.

**Skills / agents:** `Instagram Content Analyst`, `TikTok Content Analyst`


**Tools:** Apify Deepgram


**How to run it** — Transcription is the trick · the spoken hook is where the pattern lives, not the caption. Two skills below: one for Instagram reels, one for TikTok.


### Audience Analysis

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Mine comments and DMs for questions, objections, and content ideas.


**Replaces** — Reading comments for dopamine instead of data. Your audience tells you exactly what to make next, every day, in writing · and almost nobody logs it.


**From manual to autonomous**

- *Manual:* You vaguely remember someone asked about pricing once.
- *Assisted:* Comments and DMs mined on a schedule · questions, objections, and recurring pain extracted into a ranked content-idea queue.
- *Autonomous (now):* Every comment and DM feeds a standing demand map; new objections route to the idea queue and the offer doc without anyone scrolling.

**Skills / agents:** `Content Performance Analyst`


**Tools:** No external tools · runs on first-party data


**How to run it** — Objections are the gold · a question asked three times in comments is a reel, a guide, and an email in one. Pipe the output into Hook Writing so demand drives creation, not the other way around. The trap is mining only your winners: the comments on mediocre posts tell you why they were mediocre.


## Creation


### Hook Writing

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Generate and rank hooks per platform from proven patterns.


**Replaces** — The blank-page tax on every piece of content. The hook is 80% of performance and the part most creators spend the least time on.


**From manual to autonomous**

- *Manual:* First line that comes to mind, posted.
- *Assisted:* 15–20 ranked hooks per idea, per platform, generated from proven patterns · you pick, you post.
- *Autonomous (now):* Every idea in the queue arrives with its hook variants attached; performance data re-ranks patterns monthly.

**Skills / agents:** `Creative Strategist`


**Tools:** No external tools · runs on first-party data


**How to run it** — Volume is the method: write twenty, ship one. The skill below generates per-platform · a LinkedIn hook and a TikTok hook are different species.


### Script Writing

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Full reel and video scripts in the house voice.


**Replaces** — 2–3 hours per script done properly, or $150–500 per script from a freelancer who doesn’t sound like you. At a daily posting cadence that’s a part-time hire.


**From manual to autonomous**

- *Manual:* You wing it to camera and hope take four has an ending.
- *Assisted:* Full scripts drafted in the house voice from a hook and an angle · structure, beats, CTA · human edits before filming.
- *Autonomous (now):* Every idea in the queue arrives scripted in two or three variations; performance data tunes the structure monthly.

**Skills / agents:** `Scriptwriter`


**Tools:** No external tools · runs on first-party data


**How to run it** — The voice file is the whole build · feed it real transcripts of your best-performing content, not your written posts, because spoken voice and written voice are different animals. Structure beats inspiration: hook → tension → payoff → CTA, every time. The trap is scripts that read well and speak badly · read every draft out loud before it’s approved.


### Caption Writing

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Platform-correct captions with CTA placement rules baked in.


**Replaces** — The 20 minutes per post that happens after the creative energy is spent · which is why most captions are an afterthought stapled to good content.


**From manual to autonomous**

- *Manual:* Emoji, three hashtags, post, regret.
- *Assisted:* Platform-correct captions drafted per asset · CTA placement, hashtag limits, and line-break rules baked in · human approves.
- *Autonomous (now):* Every queued post carries its caption variants; the rules update themselves as platforms change what works.

**Skills / agents:** `Social Copywriter`


**Tools:** No external tools · runs on first-party data


**How to run it** — Encode the platform rules once as hard constraints · where the CTA sits, how many hashtags, how the first line truncates in feed · and the agent never violates them at 11pm the way a tired human does. The first line is a second hook: it shows before the tap. The trap is one caption pasted everywhere; a LinkedIn caption and a TikTok caption share an idea, not a structure.


### Carousel Production

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Design and export branded carousel slides.


**Replaces** — $100–300 per carousel from a designer with a 3-day turnaround, or 2–4 hours of founder time per set fighting a drag-and-drop tool.


**From manual to autonomous**

- *Manual:* Canva, ten slides, fonts drifting by slide six.
- *Assisted:* Slides generated from a locked design system · copy in, branded PNGs out · human reviews the set before export.
- *Autonomous (now):* Winning ideas trigger carousel drafts automatically; the export pipeline renders and queues them for publishing.

**Skills / agents:** `Carousel Designer`


**Tools:** No external tools · runs on first-party data


**How to run it** — Build the design system once as code · templates, type scale, spacing, logo placement · then every carousel is a content problem, not a design problem. Slide one is a hook with the same stakes as a video hook; slides two through six earn the swipe one at a time. The trap is redesigning per carousel: lock the system and let consistency become the brand.


### Video Production

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Programmatic video · overlays, captions, motion graphics on recordings.


**Replaces** — $50–150 per reel to an editor with a 2–5 day turnaround · and the turnaround is the real cost, because trend content dies waiting in someone’s queue.


**From manual to autonomous**

- *Manual:* You learn a video editor’s timeline at midnight, once, badly.
- *Assisted:* Recordings get overlays, captions, and motion graphics applied programmatically from a reusable component library; human reviews the render.
- *Autonomous (now):* Drop a recording in a folder and a finished, captioned, on-brand edit comes out · variants included, queued for review.

**Skills / agents:** `Video Editor`


**Tools:** Remotion


**How to run it** — Programmatic video means edits defined in code, which means every solved problem · caption styling, transitions, overlay timing · becomes a reusable primitive instead of a memory. Build the primitives library first; the second video costs a tenth of the first. The trap is treating each video as a fresh project: copy the last working template, always.


### Landing Page Copy

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Conversion copy for the whole page · hero, proof, offer, FAQ, CTA.


**Replaces** — A $2–5k copywriter per page, or worse · the founder writing feature lists nobody converts on.


**From manual to autonomous**

- *Manual:* You write the page yourself, lead with features, and wonder why it doesn’t convert.
- *Assisted:* The agent writes the full page in the proven order · hero promise, problem, mechanism, proof, offer, FAQ, CTA · in your voice.
- *Autonomous (now):* Pages generate per offer and per campaign, with variants written for testing.

**Skills / agents:** `Conversion Copywriter`


**Tools:** No external tools · runs on first-party data


**How to run it** — Conversion copy is a structure, not a talent · hook, problem in their words, mechanism, proof, offer with risk reversal, objection FAQ, one CTA. The skill below writes the whole page section by section from your offer and ICP.


### Deck Production

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Webinar and talk decks in the brand design system.


**Replaces** — 6–10 hours per webinar deck, or $500–1,500 to a designer who needs the content anyway · meaning you do the thinking twice.


**From manual to autonomous**

- *Manual:* Last quarter’s deck with new dates and one new chart.
- *Assisted:* Talk outline in, branded deck out · house design system, real assets, consistent typography · human edits the narrative.
- *Autonomous (now):* Every booked talk or webinar triggers a deck draft from the topic and the knowledge base; you walk in and rehearse instead of build.

**Skills / agents:** `Presentation Designer`


**Tools:** No external tools · runs on first-party data


**How to run it** — Lock three or four master slide patterns · cover, content, proof, CTA · and every deck becomes assembly, not design. The deck is a sales asset wearing an education costume: proof slides and the close deserve the most iterations. The trap is template drift · one deck built off-system and every deck after it inherits the mutation.


## Repurposing


### Cross-Platform Adaptation

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — One idea → native formats for every platform.


**Replaces** — The 5× content multiplier everyone talks about and almost nobody operationalizes, because manual repurposing is genuinely tedious.


**From manual to autonomous**

- *Manual:* Same caption pasted to four apps.
- *Assisted:* One idea → native formats for every platform: LinkedIn post, X thread, newsletter section, video script, short-form scripts.
- *Autonomous (now):* Every flagship piece automatically fans out to the full format set, queued for review.

**Skills / agents:** `Content Repurposing Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — Native beats syndicated · each platform gets its own structure, not a resize. The skill below runs one idea through research and out to seven formats.


### Lead-Magnet Builds

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Turn content themes into gated guides and landing pages.


**Replaces** — The “we should make a guide” task that stays on the roadmap for two quarters.


**From manual to autonomous**

- *Manual:* A PDF made once, promoted twice, forgotten.
- *Assisted:* Content themes that already performed become gated guides with landing pages, built end-to-end in a session.
- *Autonomous (now):* Top-performing topics trigger draft lead magnets automatically; the comment-CTA layer delivers them.

**Skills / agents:** `Lead Magnet Producer`


**Tools:** No external tools · runs on first-party data


**How to run it** — Build magnets from proven demand only · the reel that popped tells you exactly what people want gated. Wire delivery to Comment-CTA Fulfillment in the Deals tree and the loop closes itself.


## Distribution


### Newsletter & Broadcast

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Design and send the weekly email in the brand system.


**Replaces** — 3–5 hours/week of writing and formatting, or $500–1k/month to a ghostwriter · and the issue that quietly skips a week, then two, then the list goes cold.


**From manual to autonomous**

- *Manual:* Sunday night, blank editor, “what happened this week?”
- *Assisted:* The week’s content and wins harvested into a designed issue in the brand template · human edits the takes, hits send.
- *Autonomous (now):* The issue assembles itself on schedule from the week’s shipped work; you review Thursday, it sends Friday, every week, forever.

**Skills / agents:** `Newsletter Editor`


**Tools:** Beehiiv Resend


**How to run it** — Build the HTML template once in the brand system and never design an issue again · the weekly job becomes pure editorial. Harvest, don’t write: the newsletter should be assembled from content and work that already exists, with one original take on top. The trap is treating it as a broadcast instead of an asset · the list is the only audience you own; everything else is rented.


### SEO & GEO

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Make the site legible to search engines and LLMs.


**Replaces** — $1–3k/month SEO retainers that mostly produce reports · or being invisible to the growing share of buyers who ask an LLM for a recommendation instead of searching.


**From manual to autonomous**

- *Manual:* Someone installed an SEO plugin in 2023 and the site has been “optimized” ever since.
- *Assisted:* Sitemap, structured data, metadata, and an llms.txt generated and maintained from the actual site content; gaps audited on demand.
- *Autonomous (now):* Every new page ships pre-optimized for both crawlers and LLMs; rankings and AI-citation checks run on schedule and flag drift.

**Skills / agents:** `SEO Engineer`


**Tools:** No external tools · runs on first-party data


**How to run it** — GEO · being legible and citable to LLMs · is the part most sites have done nothing about, and it is mostly the same hygiene as SEO done properly: clear structure, structured data, plain statements of what you do and for whom. Do the foundation pass in one session: sitemap, robots, schema markup, llms.txt. The trap is chasing keywords before fixing legibility · a site a machine can’t parse loses on every query, optimized or not.


### OG & Share Surface

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Every page ships with share-ready open-graph imagery.


**Replaces** — Links that unfurl as a blank gray rectangle in every DM, Slack, and LinkedIn share. Each naked link is a small credibility tax, paid on the exact surface where your content travels.


**From manual to autonomous**

- *Manual:* One static og-image uploaded at launch, wrong dimensions, never updated.
- *Assisted:* A templated OG image per page type · title pulled in, brand system applied · generated at build time.
- *Autonomous (now):* Every page and post ships with its share card rendered automatically; new routes inherit the system with zero extra work.

**Skills / agents:** `SEO Engineer`


**Tools:** No external tools · runs on first-party data


**How to run it** — Generate OG images programmatically from a template route, not as design files · the title, page type, and brand frame compose at request time and new content is covered forever. Test the unfurl where it actually happens: a messaging app, a LinkedIn draft, an X compose box. The trap is one generic image site-wide; per-page cards with the real title get measurably more clicks because they read as content, not as a logo.


## Brand Deals


### Deal Scripting

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Sponsored scripts in the proven format, per brand brief.


**Replaces** — Days of back-and-forth per sponsored script, with revision cycles quietly eating the deal’s margin. A $5k brand deal at four revision rounds is a $2k brand deal.


**From manual to autonomous**

- *Manual:* The brand sends a brief; you procrastinate, then write something neither of you loves.
- *Assisted:* Brief in, three script variations out · proven format, real product claims checked, creator voice intact · sponsor picks one.
- *Autonomous (now):* Signed deals trigger scripted variations automatically from the brief plus your top-performing formats; humans handle approval, not drafting.

**Skills / agents:** `Brand Deal Producer`


**Tools:** No external tools · runs on first-party data


**How to run it** — Send three variations, not one · sponsors who choose between options approve faster than sponsors asked to judge a single take. Anchor every script in a format your own data says works; the brand bought your audience, and your audience came for your format. The trap is letting the brief flatten the voice · a sponsored post that sounds like an ad performs like an ad, which serves nobody who paid for it.


### Approval Docs

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Brand-safe formatted docs for sponsor sign-off.


**Replaces** — Script versions scattered across email threads and chat, plus 30–60 minutes per deal of formatting · multiplied by every revision round the mess itself creates.


**From manual to autonomous**

- *Manual:* Version 3 is in email, version 4 is in WhatsApp, the brand approved version 2.
- *Assisted:* The locked script lands in a clean, brand-safe formatted doc · consistent naming, proper structure · ready for sponsor sign-off.
- *Autonomous (now):* Final scripts generate their approval doc automatically, filed per brand, shared with minimum-scope access; revisions update one canonical document.

**Skills / agents:** `Brand Deal Producer`


**Tools:** Google Docs


**How to run it** — One canonical doc per deal, edits in the doc, never in chat · the entire job is killing version ambiguity. A consistent naming convention and a clean format do quiet sales work too: sponsors judge professionalism from the artifacts, and tidy paperwork earns the second deal. The trap is over-sharing · scope access to the single file, not your whole drive.


---

# Operations · 11 autonomous jobs


## Onboarding


### Kickoff Pack

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Welcome email, access checklist, and project scaffold the day a deal closes.


**Replaces** — The 3–5 day dead zone between signature and first real work · the window where buyer’s remorse lives. Plus 2–3 hours of assembling the same welcome email, checklist, and folder structure for every new client.


**From manual to autonomous**

- *Manual:* The client signs, then hears nothing until someone finds a spare afternoon.
- *Assisted:* Deal closes → welcome email, access checklist, and project folder drafted from the deal record; the delivery lead reviews and sends same-day.
- *Autonomous (now):* The signed agreement triggers the full pack automatically · email out, checklist live, scaffold built · before the celebratory Slack message.

**Skills / agents:** `Client Onboarding Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — Speed here sets the tone for the whole engagement: a kickoff pack landing within hours of signing tells the client they bought from operators. Template the pack once · welcome email, what-happens-next timeline, access checklist · and personalize from the deal record, not from scratch. The trap is over-stuffing it: one email, one checklist, one clear next step. Anything more gets ignored.


### Project Scaffolding

`Wave 1 · Foundation` · `Fully autonomous`


**What it does** — Stand up the repo, context files, and plan for a new engagement.


**Replaces** — The half-day of setup before any real work starts · repo, context files, folder conventions, plan doc · done slightly differently every time, so no two projects are navigable the same way.


**From manual to autonomous**

- *Manual:* Every project starts as an empty folder and someone’s memory of how the last one was structured.
- *Assisted:* One command stands up the repo, client context file, plan doc, and folder conventions from the house template; a human fills in the engagement specifics.
- *Autonomous (now):* The closed deal triggers the scaffold automatically · pre-populated with everything the sales process already learned about the client.

**Skills / agents:** `Client Onboarding Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — The real product here is consistency: when every engagement has the same skeleton, any agent or human can drop into any project and orient in one read. Pull the initial context from the deal record and discovery transcripts · the sales process already captured most of it; re-asking the client is an admission you don’t talk to yourself. Keep the template minimal: scaffolds that demand twenty files get abandoned by file six.


## Build Ops


### Document Extraction

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — High-volume structured extraction from client documents.


**Replaces** — Teams of people reading documents and retyping them into systems. At volume this is entire payrolls · the densest ROI node on this map for document-heavy businesses.


**From manual to autonomous**

- *Manual:* Humans read, humans type, humans err.
- *Assisted:* Documents → structured fields via an extraction pipeline, with confidence scores and human review on the low-confidence tail.
- *Autonomous (now):* High-confidence extractions flow straight to the system of record; accuracy benchmarked continuously against a gold set.

**Skills / agents:** `Document Extraction Engineer`


**Tools:** No external tools · runs on first-party data


**How to run it** — Benchmark before you celebrate: build a 50-document gold-standard set and measure field-level accuracy against it. The review-queue pattern (auto-accept above threshold, human below) gets you production-safe long before the model is perfect. Probation services, insurance, compliance · whole verticals run on this node.


### Integration Builds

`Wave 1 · Foundation` · `Fully autonomous`


**What it does** — Wire client systems together · CRMs, calendars, transcripts, payments.


**Replaces** — The core billable work of an automation practice · and the part where scope creeps silently. Done by hand, each integration is days of reading API docs, handling auth, and discovering the vendor’s documentation lied.


**From manual to autonomous**

- *Manual:* A developer reads the API docs, writes the glue, and finds the undocumented rate limit in production.
- *Assisted:* The agent writes the integration · auth, endpoints, error handling, retries · against verified credentials; a human reviews the code and runs it against real data.
- *Autonomous (now):* Standard integrations (CRM, calendar, transcripts, payments) assemble from a proven pattern library; humans only touch the genuinely novel ones.

**Skills / agents:** `Integration Engineer`


**Tools:** Inngest


**How to run it** — Build the pattern library deliberately: every integration you ship becomes a reusable template, and by the tenth project most builds are assembly, not invention. Always build against the client’s real data early · sandbox data hides the edge cases that blow up demos. The trap is skipping retry and failure handling because the happy path worked: integrations don’t fail in testing, they fail at 2am on day forty.


### Portal Provisioning

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Spin up client-scoped delivery portals with live status.


**Replaces** — The “can you send me an update?” email and the status deck rebuilt before every check-in call · 2–3 hours/week per active client of pure performance theatre.


**From manual to autonomous**

- *Manual:* Status lives in email threads and whatever the client remembers from the last call.
- *Assisted:* A branded, client-scoped portal spun up from a template per engagement · roadmap, onboarding checklist, deliverables · updated by the team as work ships.
- *Autonomous (now):* New engagements get a portal automatically, and the delivery system writes to it directly: the client watches progress happen instead of asking about it.

**Skills / agents:** `Client Portal Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — One template, strictly enforced · the value is that every client portal looks and works identically, so provisioning is minutes, not a design project. Give the client something to do in it (tick onboarding items, answer open questions) and it becomes a working surface instead of a brochure. The trap: a portal that lags reality is worse than no portal · don’t ship this without Portal Sync planned, or it becomes one more thing to manually update.


## Reliability


### Cost & Usage Tracking

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Token and API spend tracked against budget · no surprise bills.


**Replaces** — The surprise five-figure API bill · token spend nobody was watching until accounting flagged it.


**From manual to autonomous**

- *Manual:* You check the provider dashboard when the invoice scares you.
- *Assisted:* The agent tracks token and API spend against a monthly budget and flags the burn rate before you blow past it.
- *Autonomous (now):* Spend is tracked per automation, attributed to the work, and capped · runaway usage triggers an alert and a throttle.

**Skills / agents:** `Reliability Engineer`


**Tools:** No external tools · runs on first-party data


**How to run it** — Agents that loop, retry, or run on stale data burn money quietly. This tracks spend against a budget by source so a runaway job is a Tuesday-morning alert, not an end-of-month gut-punch.


## Client Comms


### Status Updates

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Clients see progress without asking for it.


**Replaces** — The update email that takes 30 minutes to write per client per week · or doesn’t get written, which is how clients conclude nothing is happening. Silence reads as stalling even when the work is flying.


**From manual to autonomous**

- *Manual:* The client asks how it’s going; someone reconstructs the week from memory and Slack.
- *Assisted:* A weekly update drafts itself from the context file and shipped work · what moved, what’s next, what’s blocked · and the delivery lead edits and sends.
- *Autonomous (now):* Updates publish on schedule to email and the portal, generated from actual delivery activity, with the human only stepping in when there’s bad news to frame.

**Skills / agents:** `Delivery Status Reporter`


**Tools:** No external tools · runs on first-party data


**How to run it** — Cadence beats content: a short update every week outperforms a brilliant one monthly, because the rhythm itself is the reassurance. Generate from real activity · context files, commits, shipped deliverables · never from a human summarizing their week into a form, or the system dies in a fortnight. The trap: never let the automated update be the channel for bad news. Delays and problems get a human call first, the written update second.


### Meeting Follow-Ups

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Client call transcripts → action items → assigned and tracked.


**Replaces** — Action items agreed on a client call that evaporate by Thursday · the quiet killer of delivery trust.


**From manual to autonomous**

- *Manual:* Whoever remembered, does it. Maybe.
- *Assisted:* Client transcripts → extracted action items, owners, deadlines · drafted into the recap that goes out same-day.
- *Autonomous (now):* Items assign themselves into the task system and chase their owners; the client recap sends on schedule.

**Skills / agents:** `Follow-Up Coordinator`


**Tools:** Fireflies


**How to run it** — Clients don’t churn over outcomes, they churn over feeling forgotten. Same-day recaps with named owners are the cheapest retention system ever built.


### Portal Sync

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Session summaries and deliverables flow into the client portal automatically.


**Replaces** — The gap between work done and work visible. Without it, the portal decays into a brochure within two weeks and you’re back to manually updating two places · the work and the story about the work.


**From manual to autonomous**

- *Manual:* Someone remembers to update the portal after shipping. They do not remember.
- *Assisted:* End-of-session summaries and finished deliverables drafted into portal updates; a human approves what the client sees.
- *Autonomous (now):* Every working session writes its summary to the portal automatically · the client’s view and reality never drift apart.

**Skills / agents:** `Client Portal Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — This is the node that makes Portal Provisioning honest: the portal is only worth what it reflects, and manual updating is the failure mode that kills every client-facing dashboard ever built. Hook the sync to the natural end of work · session close, deliverable shipped, milestone hit · not to a separate update ritual. The trap is syncing raw internals: the client should see progress in their language, not your commit log.


## Knowledge


### Transcript Processing

`Wave 1 · Foundation` · `Fully autonomous`


**What it does** — Every meeting becomes searchable, structured context.


**Replaces** — Meetings that evaporate. Every client call contains decisions, commitments, and context worth money · and in most firms it lives nowhere but two people’s fading memory of a Tuesday.


**From manual to autonomous**

- *Manual:* Someone re-listens to the recording to find that one thing the client said. They never do.
- *Assisted:* Every transcript processed into structure · decisions, action items, key facts, open questions · and filed against the right client.
- *Autonomous (now):* Transcripts flow from the notetaker into structured, searchable context automatically; every other agent on this map reads from the result.

**Skills / agents:** `Meeting Intelligence Engineer`


**Tools:** No external tools · runs on first-party data


**How to run it** — Call Capture records the meeting; this node makes it useful. Process into a consistent shape · decisions, commitments, facts learned, open threads · and file per client, because a searchable corpus of every client conversation is the raw material for half the Operations tree. The trap is storing raw transcripts and calling it done: an unstructured transcript is a haystack, and nobody queries haystacks.


### Context Maintenance

`Wave 1 · Foundation` · `Fully autonomous`


**What it does** — Per-client context files stay current as work happens.


**Replaces** — The “wait, what’s the latest with this client?” tax every time anyone touches an account.


**From manual to autonomous**

- *Manual:* Context lives in one person’s head and a thousand Slack threads.
- *Assisted:* Per-client context files updated as work happens · calls, decisions, open items, current state.
- *Autonomous (now):* Every transcript, email, and deliverable updates the file automatically; any agent or human reads one page and is current.

**Skills / agents:** `Company Knowledge Base`


**Tools:** No external tools · runs on first-party data


**How to run it** — This IS the knowledge base doctrine in practice · one living file per client that everything reads and writes. Start the convention before you automate it: the file format matters more than the tooling.


---

# Intelligence · 12 autonomous jobs


## Companies


### Company Deep-Dive

`Wave 1 · Foundation` · `Fully autonomous`


**What it does** — Financials, growth signals, org structure, strategic posture.


**Replaces** — A junior analyst day ($300–500 equivalent) per company researched properly · so it only happens for deals already in motion, when it should happen before.


**From manual to autonomous**

- *Manual:* Their website, their LinkedIn, your impression.
- *Assisted:* Financials, growth signals, org structure, and strategic posture compiled into a scored profile on demand.
- *Autonomous (now):* Target accounts re-profile on triggers · funding, leadership changes, hiring spikes · and alert the pipeline.

**Skills / agents:** `Company Research Analyst`


**Tools:** Exa Firecrawl


**How to run it** — The skill below scores fit, not just facts · the output is “should we pursue, and with what angle,” not a data dump.


### Tech-Stack Detection

`Wave 1 · Foundation` · `Fully autonomous`


**What it does** — What a target company runs, and where the gaps are.


**Replaces** — Pitching an integration to a company that can’t run it · or missing the account whose stack is screaming for what you sell. Manual stack-checking is 15–20 minutes per company across detection tools, job posts, and page source, so it happens for almost none of them.


**From manual to autonomous**

- *Manual:* View-source on their homepage and a guess.
- *Assisted:* Stack detected per target · tools, platforms, recent migrations · with the gaps mapped against what you sell.
- *Autonomous (now):* Every account in the target list carries a live stack profile; a stack change that matches your wedge triggers an alert to the pipeline.

**Skills / agents:** `Company Research Analyst`


**Tools:** No external tools · runs on first-party data


**How to run it** — The gap is the product · “they run X without Y” is a campaign angle, not trivia. Cross-check detection tools against job postings and case studies; companies announce their stack every time they hire for it. Feeds Account Enrichment in Sales directly: enrichment is the bulk pass, this is the technical lens on it.


### Funding & Financials Lookup

`Wave 1 · Foundation` · `Fully autonomous`


**What it does** — Rounds, investors, revenue estimates, filings · who just got budget.


**Replaces** — The 30-minute dig through Crunchbase, news, and filings to answer "do they actually have budget" · done for every account, by hand.


**From manual to autonomous**

- *Manual:* Someone Googles "[company] funding" and guesses at revenue.
- *Assisted:* The agent pulls rounds, investors, revenue estimates, and recent filings into one clean read on a target’s buying power.
- *Autonomous (now):* Every account in the pipeline carries a current financial read · refreshed when something changes.

**Skills / agents:** `Company Research Analyst`


**Tools:** Exa


**How to run it** — The single best signal of "can they buy" is "did they just get money." This pulls funding, investors, and financial estimates so outreach lands where the budget actually is. Pairs with Account Monitoring to catch the raise the day it happens.


## People


### Person Research

`Wave 1 · Foundation` · `Fully autonomous`


**What it does** — Background, content trail, interests, mutual ground for any contact.


**Replaces** — Walking into rooms not knowing who you’re talking to.


**From manual to autonomous**

- *Manual:* A LinkedIn skim.
- *Assisted:* Background, content trail, interests, and mutual ground compiled per person, with personalization hooks ranked.
- *Autonomous (now):* Every new contact in the CRM gets a profile automatically; briefs consume them.

**Skills / agents:** `Prospect Research Analyst`


**Tools:** No external tools · runs on first-party data


**How to run it** — Same engine as Personalization Research in Sales · deployed here for relationships rather than sequences: partners, hires, investors, podcast guests.


## Markets


### Competitor Teardown

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Pricing, positioning, strengths, weaknesses, exploitable gaps.


**Replaces** — Competing on guesswork. Most firms can’t articulate a competitor’s pricing or positioning beyond adjectives.


**From manual to autonomous**

- *Manual:* You visited their pricing page once.
- *Assisted:* Full teardown on demand: pricing, positioning, strengths, weaknesses, exploitable gaps · cited.
- *Autonomous (now):* Tracked competitors re-tear quarterly; material changes (pricing, packaging, positioning) trigger alerts.

**Skills / agents:** `Competitive Intelligence Analyst`


**Tools:** No external tools · runs on first-party data


**How to run it** — The exploitable-gaps section is the deliverable · everything else is context. The skill below structures the attack: where they’re weak, where you’re strong, what to say in-market.


### Vertical Analysis

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Is this vertical worth entering · demand, budgets, buying behavior.


**Replaces** — Entering a vertical on one good anecdote · then discovering six months in that the budgets were never there. A proper market assessment runs $5–15k from a research firm, so most firms skip it and pay in wasted quarters instead.


**From manual to autonomous**

- *Manual:* One client in the vertical went well, so the vertical must be good.
- *Assisted:* Demand signals, budget reality, buying behavior, and competitive density compiled into a scored go/no-go per vertical.
- *Autonomous (now):* A watchlist of candidate verticals re-scores on a schedule; a vertical crossing the threshold surfaces with the entry angle attached.

**Skills / agents:** `Vertical Analyst`


**Tools:** No external tools · runs on first-party data


**How to run it** — Score verticals on pain frequency, budget authority, and reachability · not market size. A small vertical that buys fast beats a huge one that deliberates. The output should end in a decision and an entry play, not a landscape summary; if the verdict is go, it feeds ICP Definition in Sales as the next node.


### Pricing Research

`Wave 1 · Foundation` · `Fully autonomous`


**What it does** — What the market charges, anchors, and packaging patterns.


**Replaces** — Pricing by mimicry or by nerve. Most firms set prices once, from two competitor pages and a feeling, and leave 20–40% of margin on the table for years.


**From manual to autonomous**

- *Manual:* You checked what one competitor charges and went slightly under.
- *Assisted:* Market rates, anchor points, and packaging patterns compiled per offer · what the market charges, how it bundles, where the ceiling actually sits.
- *Autonomous (now):* Tracked competitors and market sources re-sweep on a schedule; pricing moves and packaging changes surface before your next proposal goes out.

**Skills / agents:** `Competitive Intelligence Analyst`


**Tools:** No external tools · runs on first-party data


**How to run it** — Packaging patterns matter more than price points · how the market structures tiers, retainers, and anchors tells you how buyers expect to buy. Mine your own closed-won and closed-lost notes too: what prospects compared you against is pricing data nobody external can sell you. The trap is averaging · price against the segment you want, not the whole market.


### TAM / Market Sizing

`Wave 1 · Foundation` · `Fully autonomous`


**What it does** — How many companies actually fit · the real size of the prize.


**Replaces** — The board-deck number pulled from thin air · or a $15k analyst engagement to size a market.


**From manual to autonomous**

- *Manual:* Someone multiplies two guesses and calls it the TAM.
- *Assisted:* The agent counts the companies that actually fit the ICP in a market, by segment, with the assumptions shown.
- *Autonomous (now):* Market size recalculates as the ICP sharpens and new segments are tested.

**Skills / agents:** `Market Mapper`


**Tools:** Exa Apollo


**How to run it** — A real TAM is a count of qualifying companies, not a percentage of a McKinsey headline. The skill below sizes the prize bottom-up · how many real targets exist · so you know whether a vertical is worth the campaign before you build it.


## Monitoring


### Alert Routing

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — The signals that matter reach the right person · the noise gets filtered.


**Replaces** — The monitoring that becomes noise · 200 alerts a day, all ignored within a week.


**From manual to autonomous**

- *Manual:* Every signal pings the same channel and everyone tunes it out.
- *Assisted:* The agent scores each signal for relevance and urgency and routes only what matters to the right person or channel.
- *Autonomous (now):* Signals self-triage · high-value ones reach the right human with context, the rest log silently.

**Skills / agents:** `Signal Monitoring Analyst`


**Tools:** No external tools · runs on first-party data


**How to run it** — Monitoring without routing is just a louder inbox. The skill below scores and routes · the Series B of a core account goes to the founder with the intro path attached; the rest stays out of the way. This is what makes monitoring usable instead of exhausting.


## Synthesis


### Research Reports

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Any question → structured, cited report with diagrams.


**Replaces** — $2–5k boutique research engagements, or the decision made without one.


**From manual to autonomous**

- *Manual:* Twenty open tabs and a hunch.
- *Assisted:* Any question → structured, cited report with diagrams, in an hour instead of a week.
- *Autonomous (now):* Standing questions (market shifts, vertical signals) refresh on schedule and publish to the knowledge base.

**Skills / agents:** `Research Reporter`


**Tools:** No external tools · runs on first-party data


**How to run it** — Pair with Adversarial Verification before anything load-bearing: claims get attacked before they get believed.


### Data Visualization

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Turn a pile of research into charts and diagrams that explain themselves.


**Replaces** — The research that lands as a wall of text nobody reads · or the analyst who spends an afternoon making one chart.


**From manual to autonomous**

- *Manual:* Findings get pasted into a doc as paragraphs and bullet points.
- *Assisted:* The agent turns the research into charts and diagrams that carry the point at a glance.
- *Autonomous (now):* Every report ships with the right visual auto-generated from its data.

**Skills / agents:** `Business Data Analyst`


**Tools:** No external tools · runs on first-party data


**How to run it** — A finding that needs three paragraphs to land is a finding that won’t. The skill below renders research into the chart or diagram that makes it obvious · the visual layer on top of Research Reports.


### Adversarial Verification

`Wave 4 · Orchestrate` · `Fully autonomous`


**What it does** — Claims get attacked before they get believed.


**Replaces** — The confident wrong number that makes it into the proposal, the deck, or the deal. One bad claim repeated to a client costs more credibility than a hundred verified ones earn.


**From manual to autonomous**

- *Manual:* It sounded right and the source looked legit.
- *Assisted:* Every load-bearing claim gets attacked before it ships · counter-evidence hunted, sources checked for independence, confidence graded per claim.
- *Autonomous (now):* Verification runs as a gate in the research pipeline: nothing publishes to the knowledge base above a stated confidence without surviving the attack pass.

**Skills / agents:** `Red Team Reviewer`


**Tools:** No external tools · runs on first-party data


**How to run it** — Run it as a separate pass with a separate instruction · “find why this is wrong” · never as a self-check by the agent that wrote the claim; the author defending its own work is how errors survive. Grade claims, don’t just flag them: verified, plausible, contested, wrong. The trap is verifying everything · gate only what’s load-bearing, or the pipeline slows to the speed of paranoia.


---

# Customer · 5 autonomous jobs


## Support


### FAQ & Self-Serve

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Answer the questions that repeat · and turn them into living help content.


**Replaces** — The 40–60% of support volume that is the same fifteen questions, answered by hand, forever.


**From manual to autonomous**

- *Manual:* Copy-paste from a doc nobody updates.
- *Assisted:* Repeat questions answered from a living knowledge base; new repeats flagged and drafted into help content.
- *Autonomous (now):* The help corpus grows itself · every novel resolved ticket becomes a draft article; deflection rate tracked.

**Skills / agents:** `Support Answerer`, `Help Content Writer`


**Tools:** No external tools · runs on first-party data


**How to run it** — The flywheel is the point: support tickets are your help-content roadmap, ranked by frequency. Deflection compounds · every article works every day after it ships.


### Macro Authoring

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Turn the tickets that repeat into canned, on-brand responses agents reuse.


**Replaces** — Every agent re-typing the same answer from scratch · and answering it slightly differently each time.


**From manual to autonomous**

- *Manual:* Support reps wing the same fifty answers a hundred different ways.
- *Assisted:* The agent reads the recurring tickets and drafts canned, on-brand macros for the team to reuse.
- *Autonomous (now):* Macros generate and update themselves as new repeat questions emerge · the library stays current without a sweep.

**Skills / agents:** `Support Operations Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — The fastest way to cut response time is to stop writing the same answer twice. This mines the ticket history for what repeats and writes the reusable, on-voice response · feeding the same source that powers FAQ & Self-Serve.


## Success


### Onboarding Journeys

`Wave 4 · Orchestrate` · `Fully autonomous`


**What it does** — Guide every new customer through activation, step by step.


**Replaces** — 2–4 CSM hours per new account sending the same welcome sequence by hand · or the silent version, where customers who stall in week one become the churn stat of month three.


**From manual to autonomous**

- *Manual:* A welcome email, a PDF, and hope they figure it out.
- *Assisted:* Step-by-step activation sequences drafted per customer segment; nudges trigger on stalled milestones, human sends the rescue note.
- *Autonomous (now):* Every new customer walks a journey that adapts to their progress · stuck on step two gets help for step two, not a generic check-in. Completion rates tracked per step.

**Skills / agents:** `Customer Success Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — Define activation first · the one action that predicts retention · and build the journey backwards from it. Instrument every step so you can see exactly where customers stall; that drop-off chart is your product roadmap. The trap: a beautiful 12-email sequence nobody measured. Five steps with completion data beats twelve with vibes.


### QBR Prep

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Build the quarterly business review from real account data.


**Replaces** — 3–5 CSM hours per account per quarter assembling slides from scattered data · which is why most QBRs are either skipped or improvised from memory in the parking lot.


**From manual to autonomous**

- *Manual:* Last quarter’s deck, new dates, same screenshots.
- *Assisted:* Account data, usage trends, support history, and open items compiled into the house QBR template; the CSM edits the narrative and the asks.
- *Autonomous (now):* Decks generate on the quarterly calendar automatically · wins quantified, risks flagged, next-quarter recommendations drafted · ready for a human polish pass.

**Skills / agents:** `Customer Success Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — A QBR is a renewal argument delivered early · every slide should answer “why keep paying us.” Quantify outcomes in the customer’s units (hours saved, tickets deflected, revenue touched), not your feature usage. The trap: a data dump with no point of view. The recommendations slide is the deliverable; everything before it is evidence.


## Community


### Engagement & Replies

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Every member question and mention gets a response in the house voice.


**Replaces** — A community manager’s core hours · or the slow death where member questions sit unanswered for two days and the space quietly becomes a noticeboard.


**From manual to autonomous**

- *Manual:* The founder replies in bursts at midnight, then goes silent for a week.
- *Assisted:* Every question and mention gets a drafted reply in the house voice within the hour; a human approves and posts.
- *Autonomous (now):* Routine questions answered directly from the knowledge base; novel or sensitive threads route to a human with a draft attached. Response time tracked like an SLA.

**Skills / agents:** `Community Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — Response speed is the heartbeat of a community · a question answered in 30 minutes teaches members to ask more, one answered in three days teaches them to stop. The voice file is the prerequisite: an off-tone reply in a community is worse than silence, because members can tell. The trap: letting the agent answer everything · the founder showing up personally on the threads that matter is the product.


---

# Back Office · 10 autonomous jobs


## Money In


### Invoice Generation

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — Branded invoices per entity, currency, and tax treatment.


**Replaces** — The founder doing invoices on Sunday night, occasionally wrong, across entities and currencies.


**From manual to autonomous**

- *Manual:* A template, edited by hand, eventually sent.
- *Assisted:* Branded invoices generated per entity, currency, and tax treatment from the deal record.
- *Autonomous (now):* Milestones and retainer schedules trigger invoices automatically; numbering, tax, and filing handled.

**Skills / agents:** `Billing Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — Encode the entity routing once · which company invoices which client, in what currency, with what tax line · and a recurring error class disappears permanently.


### Payment Tracking

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Know what's paid, due, and late · without opening a bank app.


**Replaces** — The weekly bank-app archaeology session · logging into three accounts across two currencies to reconstruct who’s paid. Plus the invoice you forgot was unpaid until the quarter closed.


**From manual to autonomous**

- *Manual:* You check the bank when you have a bad feeling.
- *Assisted:* Every invoice tracked against incoming payments · paid, due, late · in one view, updated daily, currencies normalized.
- *Autonomous (now):* Payments reconcile against invoices automatically; late ones hand themselves to Collections, and the cash position is always current without anyone asking.

**Skills / agents:** `Billing Manager`


**Tools:** Stripe Wise


**How to run it** — Pull from the source of truth · bank feeds or the payment processor · not from memory or the invoice tool’s optimistic status field. Normalize multi-currency to one reporting currency at a consistent rate convention, or every downstream number argues with itself. The trap: tracking what you sent instead of what landed. An invoice is a hope; a deposit is a fact.


## Reporting


### Revenue Reporting

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Monthly revenue truth across entities and currencies.


**Replaces** — Either $200–500/month of bookkeeper time assembling a report that arrives three weeks stale, or the founder rebuilding the same spreadsheet every month and trusting it less each time.


**From manual to autonomous**

- *Manual:* A spreadsheet with a tab per month and a formula someone broke in March.
- *Assisted:* Monthly revenue compiled across entities and currencies · by client, by type, recurring vs. one-off · drafted for a human sanity check.
- *Autonomous (now):* The report generates itself on the first of the month from reconciled payment data; anomalies get flagged, not buried.

**Skills / agents:** `Financial Reporting Analyst`


**Tools:** No external tools · runs on first-party data


**How to run it** — One number per question: what came in, from whom, through which entity, recurring or not. Split recurring from project revenue from day one · it’s the split every future decision (and buyer) cares about. The trap is reporting invoiced revenue as received revenue; build only on reconciled payments or the report is fiction with formatting.


### Goal Pacing

`Wave 4 · Orchestrate` · `Fully autonomous`


**What it does** — Tracking against the income target, with pace forecasts.


**Replaces** — Discovering in November that the year’s number was never going to happen.


**From manual to autonomous**

- *Manual:* A number in your head and a feeling about it.
- *Assisted:* Live pace against target · monthly and annual · with a forecast of where the current trajectory lands.
- *Autonomous (now):* Pace alerts with diagnosis: which pipeline gap, which retainer change, which seasonality is moving the landing point.

**Skills / agents:** `Financial Reporting Analyst`


**Tools:** No external tools · runs on first-party data


**How to run it** — The forecast matters more than the scoreboard · “you finish at 71% on current pace” in June is actionable; the same number in December is an obituary.


## Finance Ops


### Budget Tracking

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Spend vs budget by category, with overruns flagged early.


**Replaces** — The budget set once in January and never looked at again · overruns discovered at tax time.


**From manual to autonomous**

- *Manual:* Spend is reconciled against budget quarterly, if ever.
- *Assisted:* The agent tracks actual spend against budget by category and flags overruns as they emerge.
- *Autonomous (now):* Budget variance is monitored continuously · a category trending over gets flagged mid-month, not after.

**Skills / agents:** `Finance Operations Analyst`


**Tools:** Xero


**How to run it** — A budget you don’t check is a wish. This watches spend against plan by category so the overrun is a flag you act on, not a number you explain after the fact. Pairs with Cash-Flow Forecasting as the Finance Ops function.


## Records


### CRM Sync

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — Deals, contacts, and statuses stay current everywhere.


**Replaces** — The gap between what the CRM says and what’s actually true · which quietly invalidates every report, forecast, and reactivation play built on top of it.


**From manual to autonomous**

- *Manual:* The CRM gets updated in a guilty batch before someone looks at it.
- *Assisted:* Deals, contacts, and statuses sync across systems · CRM, invoicing, project tracker · with changes drafted from real activity for approval.
- *Autonomous (now):* Calls, emails, and payments update records as they happen; every system agrees, and nobody types the same client name twice.

**Skills / agents:** `Records Administrator`


**Tools:** Attio


**How to run it** — Pick one system of record per object · deals live here, money lives there · and make everything else a mirror, never a second author. Sync from activity (transcripts, payments, sent emails), not from human discipline, because human discipline is what failed in the first place. The trap: two-way sync between two systems that both think they’re the boss.


### Document Filing & Retrieval

`Wave 1 · Foundation` · `Fully autonomous`


**What it does** — Every document named, filed, and findable in ten seconds.


**Replaces** — The Friday afternoon spent hunting for "the signed SOW from March" · multiplied across everyone, every week.


**From manual to autonomous**

- *Manual:* Files live in seven places with names like "final_v3_FINAL".
- *Assisted:* The agent names, files, and indexes every document so any of them is findable in seconds.
- *Autonomous (now):* Documents are filed and tagged on arrival, with retention rules applied · nothing is ever lost or kept too long.

**Skills / agents:** `Records Administrator`


**Tools:** No external tools · runs on first-party data


**How to run it** — "Where’s that document" is a tax every business pays daily. The skill below enforces naming, filing, and an index so retrieval is ten seconds, not a search party · and applies retention so old records don’t pile up.


## Office


### Calendar Management

`Wave 4 · Orchestrate` · `Fully autonomous`


**What it does** — Scheduling, conflicts, buffers, and timezone math handled.


**Replaces** — A part-time EA’s core duty ($15–25k/year), or the founder doing timezone math at midnight and the double-booking that torches a first impression.


**From manual to autonomous**

- *Manual:* You are the scheduling link, and the link is tired.
- *Assisted:* Conflicts caught, buffers enforced, timezones handled; reschedule requests come back with sane options instead of a shrug.
- *Autonomous (now):* The calendar defends itself · focus blocks protected, travel and prep time auto-added, low-priority requests deflected to the right slot without a human in the loop.

**Skills / agents:** `Executive Assistant`


**Tools:** Cal.com


**How to run it** — Write the rules before the automation: meeting hours, buffer lengths, which meeting types deserve which slots, what’s sacred. The agent enforces policy · if there’s no policy, it just automates chaos faster. The trap is optimizing for openness: a calendar that accepts everything efficiently is a calendar that destroys deep work efficiently.


### Email Triage

`Wave 2 · Capture` · `Fully autonomous`


**What it does** — The inbox sorted by what actually needs the human.


**Replaces** — The 1–2 hours a day a founder spends in the inbox, of which maybe fifteen minutes is decisions and the rest is sorting other people’s priorities.


**From manual to autonomous**

- *Manual:* Inbox open all day, attention rented out one notification at a time.
- *Assisted:* Every email sorted on arrival · needs-you / FYI / automated noise · with drafted replies queued on the routine ones.
- *Autonomous (now):* The inbox becomes a briefing: the handful that genuinely need a human, surfaced with context and a draft; the rest filed, answered, or archived by standing rules.

**Skills / agents:** `Inbox Manager`


**Tools:** No external tools · runs on first-party data


**How to run it** — The classifier needs your context to know what matters · a client name, an open deal, an overdue invoice all change an email’s priority, which is why this reads from the knowledge base. Start with triage-only for two weeks and audit the calls before letting it draft. The trap is over-filtering: one important email in spam-purgatory costs more trust than a hundred correctly filed newsletters earn.


## Talent


### Onboarding & Training

`Wave 3 · Generate` · `Fully autonomous`


**What it does** — New hires get the playbooks, access, and 30-day plan automatically.


**Replaces** — The new hire’s lost first month · asking around for access, absorbing context by osmosis · and the senior person’s week spent re-explaining what should have been written down.


**From manual to autonomous**

- *Manual:* Day one is a laptop, a Slack invite, and “shadow Sarah for a bit.”
- *Assisted:* Offer accepted → access checklist, playbooks, tool walkthroughs, and a 30-day plan generated from the role scorecard; a human assigns the mentor and the first real task.
- *Autonomous (now):* The whole arc runs itself · accounts provisioned, training sequenced, check-ins scheduled, progress tracked · and the manager gets a flag only when someone’s off pace.

**Skills / agents:** `Talent Coordinator`


**Tools:** No external tools · runs on first-party data


**How to run it** — This node is only as good as the knowledge base behind it · onboarding is really just the company’s documented self, sequenced into 30 days. Write the plan as outcomes per week (what they can do unsupervised) rather than content consumed. The trap is information-dump onboarding: forty documents in week one teaches nothing; one real task with the relevant playbook attached teaches everything.


---

# Skill / Agent Catalog


68 distinct skills power the 94 autonomous jobs.


### Inbound Response Manager

Used by **4** job(s).


The Inbound Response Manager owns the front door. Every inbound lead · form fill, email, DM · gets an acknowledgment drafted within minutes, gets parsed and scored on budget, fit, and urgency, and lands in a sorted queue before a human ever opens the inbox.


*Requires:* No API keys


### Lead Sourcing Manager

Used by **3** job(s).


The Lead Sourcing Manager builds targeted lead lists · both companies and people. Tell it what you’re looking for (industry, size, location, role) and it will find matching leads using the best method available based on your API keys.


*Requires:* Apify, Apollo, Exa, Hunter (optional · degrades gracefully)


### Data Enrichment Specialist

Used by **3** job(s).


The Data Enrichment Specialist takes a raw lead list and returns campaign-ready records in one pass: decision-maker contacts found and appended (emails, phones, LinkedIn profiles), every email verified before it can ever receive a send, and account-level context layered…


*Requires:* Apollo, Exa, Millionverifier, Neverbounce (optional · degrades gracefully)


### Campaign Operations Manager

Used by **3** job(s).


The Campaign Operations Manager takes finished copy and a verified list and gets the campaign live · correctly.


*Requires:* Heyreach, Instantly (optional · degrades gracefully)


### Company Research Analyst

Used by **3** job(s).


The Company Research Analyst builds deep intelligence reports on target companies.


*Requires:* Apify, Exa, Firecrawl (optional · degrades gracefully)


### Market Mapper

Used by **2** job(s).


The Market Mapper runs a census of every company that fits your ICP in a target vertical · before a single email gets written.


*Requires:* Apify, Apollo, Exa (optional · degrades gracefully)


### Prospect Research Analyst

Used by **2** job(s).


The Prospect Research Analyst builds deep, actionable intelligence reports on target prospects.


*Requires:* Apify, Exa, Firecrawl (optional · degrades gracefully)


### Outbound Scriptwriter

Used by **2** job(s).


Writes the spoken and video side of outbound · cold-call and voicemail scripts with branching objection handling, and sub-90-second personalized video prospecting scripts, all matched to the offer and the prospect.


*Requires:* No API keys (optional Exa / Firecrawl to personalize)


### Outbound Inbox Manager

Used by **2** job(s).


The Outbound Inbox Manager reads every reply to your outbound campaigns, classifies each one · interested, objection, referral, not-now, never, auto-reply · and drafts the response. Interested replies get a booking message with your calendar link.


*Requires:* Instantly (optional · degrades gracefully)


### Meeting Intelligence Engineer

Used by **2** job(s).


The Meeting Intelligence Engineer makes sure no call evaporates.


*Requires:* Fireflies, Grain, Otter (optional · degrades gracefully)


### Deal Debrief Analyst

Used by **2** job(s).


The Deal Debrief Analyst processes a call the moment it ends.


*Requires:* Fireflies (optional · degrades gracefully)


### Pipeline Operations Manager

Used by **2** job(s).


The Pipeline Operations Manager keeps your deal data honest and turns it into decisions.


*Requires:* No API keys


### Content Performance Analyst

Used by **2** job(s).


The Content Performance Analyst turns your own posting history into a content strategy.


*Requires:* Apify_Api (optional · degrades gracefully)


### SEO Engineer

Used by **2** job(s).


The SEO Engineer makes your site legible to the two things that now decide whether you get found: search engines and language models.


*Requires:* No API keys


### Brand Deal Producer

Used by **2** job(s).


The Brand Deal Producer handles the production paperwork of sponsored content · the part that stalls deals for weeks.


*Requires:* No API keys


### Client Onboarding Manager

Used by **2** job(s).


The Client Onboarding Manager compresses the gap between 'deal closed' and 'work started' into a single working day.


*Requires:* No API keys


### Client Portal Manager

Used by **2** job(s).


The Client Portal Manager gives every client a single place to see their project moving: what shipped, what’s in progress, what’s needed from them, and what’s next.


*Requires:* No API keys


### Competitive Intelligence Analyst

Used by **2** job(s).


The Competitive Intelligence Analyst builds competitive intelligence reports.


*Requires:* Exa, Firecrawl (optional · degrades gracefully)


### Customer Success Manager

Used by **2** job(s).


The Customer Success Manager runs the post-sale lifecycle end to end.


*Requires:* No API keys


### Billing Manager

Used by **2** job(s).


The Billing Manager owns the path from 'deal closed' to 'money in the bank.' It generates branded invoices from your deal records · correct entity, correct currency, correct tax treatment, every time.


*Requires:* Stripe, Wise_Api (optional · degrades gracefully)


### Financial Reporting Analyst

Used by **2** job(s).


The Financial Reporting Analyst gives you one version of the financial truth.


*Requires:* Stripe, Wise_Api (optional · degrades gracefully)


### Records Administrator

Used by **2** job(s).


The Records Administrator keeps your sources of truth from drifting apart.


*Requires:* Attio, Hubspot (optional · degrades gracefully)


### ICP Strategist

Used by **1** job(s).


The ICP Strategist turns your win/loss history into ideal customer profiles that agents can actually act on.


*Requires:* No API keys


### Social Prospecting Specialist

Used by **1** job(s).


The Social Prospecting Specialist scrapes commenters from viral LinkedIn posts, enriches their profiles, scores them against your ICP, and writes personalized DMs for the best fits · all in one shot.


*Requires:* Apify, Heyreach (optional · degrades gracefully)


### Lead Scoring Analyst

Used by **1** job(s).


The Lead Scoring Analyst scores every lead on a list against your ICP files and sorts the output into tiers: A-tier gets the personalized, multi-touch treatment; B-tier gets the standard sequence; C-tier gets disqualified · with the reason written down.


*Requires:* No API keys


### Cold Email Copywriter

Used by **1** job(s).


The Cold Email Copywriter writes personalized cold email sequences that get replies.


*Requires:* Exa, Firecrawl, Hunter, Instantly (optional · degrades gracefully)


### LinkedIn Outreach Specialist

Used by **1** job(s).


The LinkedIn Outreach Specialist writes personalized LinkedIn outreach · connection requests and DM sequences.


*Requires:* Heyreach (optional · degrades gracefully)


### Case Study Curator

Used by **1** job(s).


The Case Study Curator maintains your proof library and matches the right case study to each prospect’s industry and problem. Generic proof ('we’ve helped dozens of companies') converts nobody; a prospect believes the story about someone who looks like them.


*Requires:* No API keys


### Meeting Booking Coordinator

Used by **1** job(s).


The Meeting Booking Coordinator turns 'yes, let’s talk' into a calendar invite with the fewest possible messages.


*Requires:* Cal (optional · degrades gracefully)


### DM Fulfillment Specialist

Used by **1** job(s).


The DM Fulfillment Specialist closes the loop on comment-CTA content.


*Requires:* Instagram (optional · degrades gracefully)


### Call Prep Researcher

Used by **1** job(s).


The Call Prep Researcher builds a one-page brief before every meeting: who you’re talking to, what their company does, the full history of your relationship pulled from your knowledge files and past outputs, every open thread that might come up, and a suggested objectiv…


*Requires:* Cal (optional · degrades gracefully)


### Solutions Engineer

Used by **1** job(s).


The Solutions Engineer turns discovery calls into visual prototypes · same day, before the follow-up.


*Requires:* Fireflies (optional · degrades gracefully)


### Proposal Writer

Used by **1** job(s).


The Proposal Writer turns a sales call into a proposal draft · same day, structured the way deals actually close.


*Requires:* No API keys


### Deal Room Producer

Used by **1** job(s).


The Deal Room Producer assembles everything a prospect needs to say yes · proposal, scope, proof, pricing, FAQ · into one shareable, organized package per deal.


*Requires:* No API keys


### Pricing Analyst

Used by **1** job(s).


The Pricing Analyst builds the numbers case for each deal before you quote it.


*Requires:* No API keys


### Reactivation Specialist

Used by **1** job(s).


The Reactivation Specialist works the deals everyone else gave up on.


*Requires:* No API keys


### Trend Analyst

Used by **1** job(s).


Monitors your space for breaking news and turns it into ranked, timely content angles tied to real sources.


*Requires:* Exa, Firecrawl (optional · degrades gracefully)


### Instagram Content Analyst

Used by **1** job(s).


The Instagram Content Analyst scrapes Instagram reels from competitors and your own profile, transcribes the audio to extract spoken hooks, analyzes engagement patterns, and generates data-driven content ideas.


*Requires:* Apify, Deepgram (optional · degrades gracefully)


### TikTok Content Analyst

Used by **1** job(s).


Analyzes a competitor's TikTok catalog to surface the working hooks, formats, and patterns you can adapt.


*Requires:* Apify, Deepgram (optional · degrades gracefully)


### Creative Strategist

Used by **1** job(s).


The Creative Strategist is an elite marketing strategist that analyzes any business and generates platform-specific viral hooks.


*Requires:* Exa, Firecrawl (optional · degrades gracefully)


### Scriptwriter

Used by **1** job(s).


The Scriptwriter turns an idea into a complete, ready-to-film reel or video script · hook, tension, payoff, CTA · written in your voice, not a generic creator voice.


*Requires:* No API keys


### Social Copywriter

Used by **1** job(s).


The Social Copywriter writes the caption layer · the text that decides whether a post converts attention into action.


*Requires:* No API keys


### Carousel Designer

Used by **1** job(s).


The Carousel Designer turns any idea · a topic, a script, a case study, a winning post · into a complete carousel architecture: slide-by-slide copy, swipe logic, and layout notes ready to drop into your design system, Figma template, or Canva file.


*Requires:* No API keys


### Video Editor

Used by **1** job(s).


The Video Editor turns raw recordings into publishable content · without you sitting in a timeline for hours. It works two jobs.


*Requires:* Deepgram (optional · degrades gracefully)


### Conversion Copywriter

Used by **1** job(s).


Writes landing-page and sales-page copy that converts · builds the whole page in the order that sells: hero promise, problem, mechanism, proof, offer with risk reversal, FAQ, and one clear CTA, in your brand voice.


*Requires:* No API keys (optional Exa / Firecrawl for proof)


### Presentation Designer

Used by **1** job(s).


The Presentation Designer builds a complete webinar or talk deck in one sitting: the narrative arc, slide-by-slide content, speaker notes, and design direction in your brand’s visual language.


*Requires:* No API keys


### Content Repurposing Manager

Used by **1** job(s).


Adapts one finished piece into platform-native versions across every channel, rewritten to each platform's format and limits.


*Requires:* Exa, Openai (optional · degrades gracefully)


### Lead Magnet Producer

Used by **1** job(s).


The Lead Magnet Producer turns content that already performed into gated assets that capture the demand it proved.


*Requires:* Beehiiv, Resend (optional · degrades gracefully)


### Newsletter Editor

Used by **1** job(s).


The Newsletter Editor assembles and writes the weekly email.


*Requires:* Beehiiv (optional · degrades gracefully)


### Document Extraction Engineer

Used by **1** job(s).


The Document Extraction Engineer turns piles of documents · forms, reports, invoices, case files, contracts · into structured data you can actually use.


*Requires:* No API keys


### Integration Engineer

Used by **1** job(s).


The Integration Engineer connects the systems a business actually runs on · CRMs, calendars, transcription tools, payment processors, email platforms · with direct API integrations built like production software.


*Requires:* No API keys


### Reliability Engineer

Used by **1** job(s).


The on-call engineer for your AI stack · monitors every automation for failures and silent stalls, tracks token and API spend against budget, and runs incident response when something breaks.


*Requires:* Inngest + provider usage dashboards (optional · degrades to log-parsing)


### Delivery Status Reporter

Used by **1** job(s).


The Delivery Status Reporter sends progress to clients before they think to ask for it.


*Requires:* Resend (optional · degrades gracefully)


### Follow-Up Coordinator

Used by **1** job(s).


The Follow-Up Coordinator turns a meeting into a closed loop. Give it a transcript or notes and it extracts every action item with an owner, a deadline, and the exact quote it came from · then separates what YOUR side committed to from what THEIR side committed to.


*Requires:* Fireflies (optional · degrades gracefully)


### Company Knowledge Base

Used by **1** job(s).


A company knowledge base is the single place your AI agents read from and write to. It is not software you buy · it is a set of plain-text files with a strict convention, living next to your work.


*Requires:* No API keys


### Vertical Analyst

Used by **1** job(s).


The Vertical Analyst answers one question: is this vertical worth entering? It investigates demand signals, budget authority, buying behavior, and competitor saturation for any market you’re considering · then delivers a go/no-go verdict with the reasoning attached.


*Requires:* Exa (optional · degrades gracefully)


### Signal Monitoring Analyst

Used by **1** job(s).


Watches a list of target accounts, competitors, and topics on an ongoing basis and surfaces what changed · funding, hiring, leadership moves, tech changes, mentions · scores each for relevance and routes the ones that matter.


*Requires:* Exa, Firecrawl, Slack/Resend for routing (all optional · degrades gracefully)


### Research Reporter

Used by **1** job(s).


### Business Data Analyst

Used by **1** job(s).


Ask your data a plain-English question and get the answer first, then the exact calculation behind it. Profiles data quality before concluding, runs a weekly KPI digest, and is honest when the data can't answer.


*Requires:* Supabase / Postgres, Google Sheets (optional · read-only)


### Red Team Reviewer

Used by **1** job(s).


The Red Team Reviewer takes any report, claim, plan, or proposal and attacks it before you act on it. It checks sources, hunts contradictions, surfaces hidden assumptions, and stress-tests the logic · then issues a verdict per claim: verified, shaky, or refuted.


*Requires:* Exa (optional · degrades gracefully)


### Support Answerer

Used by **1** job(s).


Drafts customer-support replies from ONLY your help docs and past tickets, cites every claim, escalates what it can't source, and logs the gaps so you know which doc to write next. Drafts only · never sends.


*Requires:* Intercom / Zendesk / Gmail (optional · degrades gracefully)


### Help Content Writer

Used by **1** job(s).


The Help Content Writer turns your support history into a self-serve layer that answers questions before they become tickets.


*Requires:* No API keys


### Support Operations Manager

Used by **1** job(s).


The Support Operations Manager runs the front door of your support queue.


*Requires:* No API keys


### Community Manager

Used by **1** job(s).


The Community Manager keeps your community · Slack, Discord, Skool, Circle, forum, comment section · alive and clean.


*Requires:* No API keys


### Finance Operations Analyst

Used by **1** job(s).


The forward-looking money role · projects cash in and out, calculates runway, runs scenario planning, and tracks spend against budget by category, flagging overruns early.


*Requires:* Xero, Stripe (optional · works off pasted numbers or CSV)


### Executive Assistant

Used by **1** job(s).


The Executive Assistant takes the two daily time sinks · calendar and inbox · and handles them like a sharp human EA would.


*Requires:* Cal (optional · degrades gracefully)


### Inbox Manager

Used by **1** job(s).


Triages your inbox into what needs you now vs noise, ranks by real urgency, and drafts replies in your voice. Never sends, deletes, or commits you to anything · every draft waits for approval.


*Requires:* Gmail (optional · read + draft only, never send)


### Talent Coordinator

Used by **1** job(s).


The Talent Coordinator runs the hiring pipeline end to end.


*Requires:* No API keys
