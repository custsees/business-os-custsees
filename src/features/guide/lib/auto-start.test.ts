import { describe, it, expect } from 'vitest'
import { shouldOfferTour, type AutoStartContext } from './auto-start'

function ctx(overrides: Partial<AutoStartContext> = {}): AutoStartContext {
  return {
    moduleEnabled: true,
    toursEnabledForUser: true,
    hasCompletedAny: false,
    hasDismissed: false,
    isMobile: false,
    pathname: '/chat',
    ...overrides,
  }
}

describe('shouldOfferTour', () => {
  it('offers when every condition is favorable', () => {
    expect(shouldOfferTour(ctx())).toBe(true)
  })

  it('blocks when the guide module (or its autoStart setting) is off', () => {
    expect(shouldOfferTour(ctx({ moduleEnabled: false }))).toBe(false)
  })

  it('blocks when the per-user toggle is off', () => {
    expect(shouldOfferTour(ctx({ toursEnabledForUser: false }))).toBe(false)
  })

  it('blocks once any tour has been completed', () => {
    expect(shouldOfferTour(ctx({ hasCompletedAny: true }))).toBe(false)
  })

  it('blocks permanently once dismissed — a recorded "Not now" never asks again', () => {
    expect(shouldOfferTour(ctx({ hasDismissed: true }))).toBe(false)
  })

  it('blocks on mobile — the card-stack renderer is a fallback, not a first impression', () => {
    expect(shouldOfferTour(ctx({ isMobile: true }))).toBe(false)
  })

  it('blocks on /login, /signup, and /guide', () => {
    expect(shouldOfferTour(ctx({ pathname: '/login' }))).toBe(false)
    expect(shouldOfferTour(ctx({ pathname: '/signup' }))).toBe(false)
    expect(shouldOfferTour(ctx({ pathname: '/guide' }))).toBe(false)
  })

  it('does not block on other routes', () => {
    expect(shouldOfferTour(ctx({ pathname: '/board' }))).toBe(true)
    expect(shouldOfferTour(ctx({ pathname: '/autonomia' }))).toBe(true)
  })
})
