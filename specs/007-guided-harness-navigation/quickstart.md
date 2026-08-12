# Quickstart Validation: Guided Capabilities Harness Navigation

## Prerequisites

- Check out feat/007-guided-harness-navigation.
- Install dependencies.
- Use a browser profile where browser-session data can be cleared.
- Prepare both locales, both themes, and a reduced-motion check.

## Automated validation

Run from the repository root:

~~~powershell
npm run test
npm run i18n:lint
npm run typecheck
npm run build
git diff --check
~~~

Expected result: all commands exit successfully. Focused checks cover group
configuration, first-session decision, reduced motion, storage failure, and the
new Guide relationship.

## Browser validation

1. Clear session data and open /capabilities.
   - Automations opens, primary order is correct, setup/access is distinct, and
     orientation runs once without changing content.
2. Select Agents and Skills with pointer, Tab+Enter, and Space.
   - Only the user action changes content; focus and static rail are correct.
3. Reload or return in the same session.
   - Intro does not loop or demand attention again.
4. Open each URL in the UI contract.
   - Each opens the original content and permitted actions.
5. Enable reduced motion.
   - No movement occurs; the visible explanation and keyboard navigation remain.
6. Check 320px, 375px, 768px, and desktop in Spanish/English and light/dark.
   - Labels remain legible/reachable; groups remain distinct.
7. Check both empty and populated Automations states.
   - Empty state uses existing New automation path; populated list is not obscured.
8. Open Guide and select Automation.
   - It teaches Automation → Agent → Skill → Action while Connection and
     Blueprint meanings remain intact.

## Evidence to record

Record automated command results plus notes/screens for keyboard, reduced-motion,
responsive, theme, and locale checks. Mark unavailable browser checks
unverified rather than inferring them from source review.

## Implementation verification record (2026-08-10)

- Passed: focused Capabilities/Guide Vitest selection (4 files, 21 tests),
  typecheck, and i18n lint.
- Not passed or failed: the aggregate full test command and standalone
  production build each exceeded their bounded execution window without output.
  Re-run them in a responsive local environment before release.
- Not run: browser matrix and five-participant first-use check.
