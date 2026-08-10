import { describe, it, expect } from 'vitest'
import { createTourProgressStore } from './tour-progress'
import type { TourId } from '../types/tour'

class MemoryStorage {
  private map = new Map<string, string>()
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value)
  }
  removeItem(key: string): void {
    this.map.delete(key)
  }
}

function makeStore() {
  const storage = new MemoryStorage()
  return { store: createTourProgressStore(() => storage), storage }
}

describe('createTourProgressStore', () => {
  it('starts empty', async () => {
    const { store } = makeStore()
    expect(await store.completed()).toEqual([])
  })

  it('marks a tour complete', async () => {
    const { store } = makeStore()
    await store.markComplete('automate-a-job')
    expect(await store.completed()).toEqual(['automate-a-job'])
  })

  it('does not accumulate duplicates', async () => {
    const { store } = makeStore()
    await store.markComplete('automate-a-job')
    await store.markComplete('automate-a-job')
    await store.markComplete('automate-a-job')
    expect(await store.completed()).toEqual(['automate-a-job'])
  })

  it('tracks multiple distinct tours', async () => {
    const { store } = makeStore()
    await store.markComplete('automate-a-job')
    await store.markComplete('talk-to-your-agent')
    expect(await store.completed()).toEqual(['automate-a-job', 'talk-to-your-agent'])
  })

  it('tracks Connect an Action without changing any business data', async () => {
    const { store } = makeStore()
    await store.markComplete('connect-an-action')
    expect(await store.completed()).toEqual(['connect-an-action'])
  })

  it('reset clears everything', async () => {
    const { store } = makeStore()
    await store.markComplete('automate-a-job')
    await store.reset()
    expect(await store.completed()).toEqual([])
  })

  it('ignores non-string entries mixed into the stored array', async () => {
    const { store, storage } = makeStore()
    storage.setItem('mc_tourProgress', JSON.stringify(['automate-a-job', 123, null, 'talk-to-your-agent']))
    expect(await store.completed()).toEqual(['automate-a-job', 'talk-to-your-agent'])
  })

  it('degrades malformed JSON to an empty list instead of throwing', async () => {
    const { store, storage } = makeStore()
    storage.setItem('mc_tourProgress', 'not json{')
    await expect(store.completed()).resolves.toEqual([])
  })

  it('degrades a non-array JSON value to an empty list', async () => {
    const { store, storage } = makeStore()
    storage.setItem('mc_tourProgress', JSON.stringify({ not: 'an array' }))
    expect(await store.completed()).toEqual([])
  })

  it('survives a storage that throws on every access', async () => {
    const throwing = {
      getItem(): string | null { throw new Error('private mode') },
      setItem(): void { throw new Error('private mode') },
      removeItem(): void { throw new Error('private mode') },
    }
    const store = createTourProgressStore(() => throwing)
    await expect(store.completed()).resolves.toEqual([])
    await expect(store.markComplete('automate-a-job' as TourId)).resolves.toBeUndefined()
    await expect(store.reset()).resolves.toBeUndefined()
  })

  it('enabled() defaults to true when nothing is stored — opt-out, not opt-in', async () => {
    const { store } = makeStore()
    expect(await store.enabled()).toBe(true)
  })

  it('setEnabled persists across reads', async () => {
    const { store } = makeStore()
    await store.setEnabled(false)
    expect(await store.enabled()).toBe(false)
    await store.setEnabled(true)
    expect(await store.enabled()).toBe(true)
  })

  it('reset() does not touch the enabled preference', async () => {
    const { store } = makeStore()
    await store.setEnabled(false)
    await store.markComplete('automate-a-job')
    await store.reset()
    expect(await store.completed()).toEqual([])
    expect(await store.enabled()).toBe(false)
  })

  it('setEnabled survives a storage that throws', async () => {
    const throwing = {
      getItem(): string | null { throw new Error('private mode') },
      setItem(): void { throw new Error('private mode') },
      removeItem(): void { throw new Error('private mode') },
    }
    const store = createTourProgressStore(() => throwing)
    await expect(store.setEnabled(false)).resolves.toBeUndefined()
    await expect(store.enabled()).resolves.toBe(true)
  })
})
