# Quickstart & Verification Guide: Skills Supabase Backbone

**Feature**: `001-skills-supabase-backbone`  
**Date**: 2026-08-09  

This guide documents the procedures for verifying end-to-end functionality of the database-backed skills infrastructure.

---

## 1. Automated Verification

Run static checks and unit tests for both the main web application and the daemon workspace:

```bash
# 1. Typecheck Next.js application
npm run typecheck

# 2. Typecheck and run unit tests for Daemon workspace
cd daemon
npm run typecheck
npm test
```

### Expected Outcomes
- Next.js typecheck completes with zero TypeScript errors.
- Daemon typecheck completes cleanly.
- `npm test` executes daemon test suite (including `skills.test.ts` and `registry.test.ts`) passing all resolution and fallback cases.

---

## 2. API Contract Verification

Validate the `/api/openclaw/skills-config` route using `curl` or HTTP client:

```bash
# Test with valid OPENCLAW_GATEWAY_TOKEN
curl -i -H "Authorization: Bearer $OPENCLAW_GATEWAY_TOKEN" \
  http://localhost:3000/api/openclaw/skills-config

# Test unauthorized request
curl -i http://localhost:3000/api/openclaw/skills-config
```

### Expected Outcomes
- Valid token request returns HTTP `200 OK` with JSON `{ "skills": [...] }`.
- Missing or invalid token request returns HTTP `401 Unauthorized`.

---

## 3. Manual End-to-End Verification Flow

### Test Scenario A: Custom Database Skill Equipping

1. Insert a test custom skill into the database:
   ```sql
   insert into public.daemon_skills (id, name, description, category, tools, prompt)
   values ('e2e-test-skill', 'E2E Test Skill', 'Verification skill', 'test', array['log_activity'], 'You possess verification testing capabilities.');
   ```
2. Assign `'e2e-test-skill'` to an agent in `agent_fleet_config`.
3. Signal a fleet reload:
   ```bash
   curl -X POST http://localhost:3099/agents/reload
   ```
4. Query daemon configuration (`GET http://localhost:3099/agents/config`) or execute a test turn to verify that the target agent's persona contains the prompt text `'verification testing capabilities'` and allowed tools include `log_activity`.

---

### Test Scenario B: Network Unreachability Fallback

1. With custom skills loaded, verify that `daemon/data/skills-cache.json` exists and contains cached skills array.
2. Stop the Next.js web application server (simulating app outage).
3. Trigger a daemon reload or restart the daemon process.
4. Verify daemon log output:
   - Daemon logs warning regarding unreachable skills endpoint.
   - Daemon successfully reads skills from `skills-cache.json`.
   - All agents initialize cleanly without throwing startup exceptions.

---

### Test Scenario C: Shipped Skill Manifest Integrity

1. Confirm that `daemon/skills/autonomy-map/skill.json` includes `name: "autonomy-map"`.
2. Inspect daemon console logs during boot to confirm zero `deck: skill ilegible` warnings appear for `autonomy-map`.
3. Inspect Capabilities inventory (`/capabilities`) or inventory API response to verify `statement-ingestion` renders with `source: "shipped"`.
