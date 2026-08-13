import { describe, expect, it } from 'vitest'
import { classifyTools, isMutating } from './mutating'

describe('isMutating', () => {
  it('classifies read-shaped actions as safe (non-mutating)', () => {
    expect(isMutating('GMAIL_LIST_DRAFTS')).toBe(false)
    expect(isMutating('GITHUB_GET_REPOS')).toBe(false)
    expect(isMutating('NOTION_FETCH_ROW')).toBe(false)
    expect(isMutating('SLACK_SEARCH_MESSAGES')).toBe(false)
  })

  it('classifies write/send/delete-shaped actions as mutating', () => {
    expect(isMutating('GMAIL_SEND_EMAIL')).toBe(true)
    expect(isMutating('GITHUB_DELETE_REPO')).toBe(true)
    expect(isMutating('NOTION_CREATE_PAGE')).toBe(true)
    expect(isMutating('STRIPE_CHARGE_CUSTOMER')).toBe(true)
  })

  it('defaults an unrecognised verb to mutating, never to safe', () => {
    expect(isMutating('SOMEAPP_FROBNICATE_WIDGET')).toBe(true)
    expect(isMutating('')).toBe(true)
  })

  it('matches whole underscore-separated segments, not substrings', () => {
    // "LIST" appears inside neither of these, but this guards the
    // segment-matching approach against a future verb whose letters
    // coincidentally appear inside an unrelated noun.
    expect(isMutating('GMAIL_LIST_DRAFTS')).toBe(false)
    expect(isMutating('GITHUB_CREATE_CHECKLIST')).toBe(true)
  })

  it('is case-insensitive', () => {
    expect(isMutating('gmail_send_email')).toBe(true)
    expect(isMutating('gmail_list_drafts')).toBe(false)
  })
})

describe('classifyTools', () => {
  it('maps every input slug to a classification, including an empty list', () => {
    expect(classifyTools([])).toEqual({})
    expect(classifyTools(['GMAIL_SEND_EMAIL', 'GMAIL_LIST_DRAFTS'])).toEqual({
      GMAIL_SEND_EMAIL: true,
      GMAIL_LIST_DRAFTS: false,
    })
  })
})
