import { describe, expect, it } from 'vitest'
import { demoConversationMessages, demoConversations } from './data'

describe('demoConversations', () => {
  it('lists at least 5 conversations, sorted most-recent-first', () => {
    const conversations = demoConversations('en')
    expect(conversations.length).toBeGreaterThanOrEqual(5)
    for (let i = 1; i < conversations.length; i++) {
      expect(conversations[i].hoursAgo).toBeGreaterThanOrEqual(conversations[i - 1].hoursAgo)
    }
  })

  it('en and es list the same conversations in the same order', () => {
    const en = demoConversations('en')
    const es = demoConversations('es')
    expect(en.map((c) => c.id)).toEqual(es.map((c) => c.id))
  })
})

describe('demoConversationMessages', () => {
  it('every listed conversation resolves to a non-empty transcript', () => {
    for (const c of demoConversations('en')) {
      const messages = demoConversationMessages(c.id, 'en')
      expect(messages).not.toBeNull()
      expect(messages!.length).toBeGreaterThan(0)
    }
  })

  it('at least one conversation includes a tool call', () => {
    const anyToolCall = demoConversations('en').some((c) =>
      demoConversationMessages(c.id, 'en')!.some((m) => m.role === 'tool'),
    )
    expect(anyToolCall).toBe(true)
  })

  it('at least one conversation includes a delegation handoff', () => {
    const anyDelegate = demoConversations('en').some((c) =>
      demoConversationMessages(c.id, 'en')!.some((m) => m.role === 'delegate'),
    )
    expect(anyDelegate).toBe(true)
  })

  it('every transcript starts with a user message', () => {
    for (const c of demoConversations('en')) {
      const messages = demoConversationMessages(c.id, 'en')!
      expect(messages[0].role).toBe('user')
    }
  })

  it('returns null for an id outside the demo set', () => {
    expect(demoConversationMessages('demo-chat-does-not-exist', 'en')).toBeNull()
  })
})
