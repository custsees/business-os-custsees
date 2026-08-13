import { describe, expect, it } from 'vitest'
import { canActivateDirectSetup, canReviewSetup, clearConnectionDraft } from './setup-state'

describe('Connected Action setup state', () => {
  const draft = { connectionUrl: 'https://hooks.slack.com/services/a/b/c', definitionVersion: 2, testedVersion: 2, testedOk: true, activated: false }
  it('requires a successful test for the current definition before review', () => {
    expect(canReviewSetup(draft)).toBe(true)
    expect(canReviewSetup({ ...draft, testedVersion: 1 })).toBe(false)
    expect(canReviewSetup({ ...draft, testedOk: false })).toBe(false)
  })
  it('clears plaintext Connection state on exit', () => {
    expect(clearConnectionDraft(draft).connectionUrl).toBe('')
  })
  it('keeps direct activation behind a current test, a grant, and any member acknowledgement', () => {
    const review = { definitionVersion: 2, testedVersion: 2, testedOk: true, activated: false }
    expect(canActivateDirectSetup(review, ['operator'], false, false)).toBe(true)
    expect(canActivateDirectSetup(review, [], false, false)).toBe(false)
    expect(canActivateDirectSetup(review, ['operator'], false, true)).toBe(false)
    expect(canActivateDirectSetup(review, ['operator'], true, true)).toBe(true)
    expect(canActivateDirectSetup({ ...review, testedVersion: 1 }, ['operator'], true, true)).toBe(false)
  })
})
