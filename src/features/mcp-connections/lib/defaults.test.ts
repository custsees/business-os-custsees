import { describe, expect, it } from 'vitest'
import { computeDefaultAllowedTools } from './defaults'

describe('computeDefaultAllowedTools', () => {
  it('enables every non-mutating tool', () => {
    const tools = [
      { slug: 'GMAIL_LIST_DRAFTS', isMutating: false },
      { slug: 'GMAIL_SEARCH_MAIL', isMutating: false },
    ]
    expect(computeDefaultAllowedTools(tools)).toEqual(['GMAIL_LIST_DRAFTS', 'GMAIL_SEARCH_MAIL'])
  })

  it('disables every mutating tool', () => {
    const tools = [
      { slug: 'GMAIL_SEND_EMAIL', isMutating: true },
      { slug: 'GMAIL_DELETE_MESSAGE', isMutating: true },
    ]
    expect(computeDefaultAllowedTools(tools)).toEqual([])
  })

  it('defaults an unrecognised verb off, matching mutating.ts\'s own unknown-⇒-mutating rule', () => {
    const tools = [{ slug: 'GMAIL_FROBNICATE_INBOX', isMutating: true }]
    expect(computeDefaultAllowedTools(tools)).toEqual([])
  })

  it('returns an empty, non-crashing selection for an empty tool list', () => {
    expect(computeDefaultAllowedTools([])).toEqual([])
  })

  it('mixes both in one toolkit, preserving order', () => {
    const tools = [
      { slug: 'GMAIL_LIST_DRAFTS', isMutating: false },
      { slug: 'GMAIL_SEND_EMAIL', isMutating: true },
      { slug: 'GMAIL_SEARCH_MAIL', isMutating: false },
    ]
    expect(computeDefaultAllowedTools(tools)).toEqual(['GMAIL_LIST_DRAFTS', 'GMAIL_SEARCH_MAIL'])
  })
})
