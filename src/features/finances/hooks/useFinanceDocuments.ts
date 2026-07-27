'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { FinanceDocument } from '../types/finances'

/**
 * Statement documents: list, upload, poll, delete (family-finance PRP 06).
 *
 * Polling, not realtime. The list only moves while something is in flight, and
 * a Supabase subscription for a handful of rows that settle in a minute would
 * be more moving parts than the problem has. The interval stops as soon as
 * nothing is pending, so an idle page costs nothing.
 */

/** How long a row may sit in each state before we stop calling it "working". */
export const QUEUED_STALL_MS = 90_000
export const PROCESSING_STALL_MS = 30 * 60_000

const POLL_MS = 4000

export interface UploadOutcome {
  fileName: string
  ok: boolean
  /** 409: already uploaded. Not an error — the statement is already here. */
  duplicate?: boolean
  documentId?: string
  error?: string
}

export function useFinanceDocuments() {
  const [documents, setDocuments] = useState<FinanceDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [uploading, setUploading] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const load = useCallback(async (q: string) => {
    try {
      const params = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''
      const res = await fetch(`/api/finanzas/documents${params}`, { cache: 'no-store' })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null
        throw new Error(body?.error ?? `Error ${res.status}`)
      }
      const body = (await res.json()) as { documents: FinanceDocument[] }
      setDocuments(body.documents)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error')
    } finally {
      setLoading(false)
    }
  }, [])

  // Poll only while something is actually in flight.
  useEffect(() => {
    const pending = documents.some((d) => d.status === 'uploaded' || d.status === 'processing')
    if (!pending) {
      if (timer.current) clearTimeout(timer.current)
      return
    }
    timer.current = setTimeout(() => void load(query), POLL_MS)
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [documents, load, query])

  useEffect(() => {
    void load(query)
  }, [load, query])

  /**
   * Uploads sequentially, not in parallel: the route throttles by design
   * (each upload triggers a document-token-heavy model pass), and a parallel
   * burst would trip it and report failures for files that were merely early.
   */
  const upload = useCallback(async (files: File[]): Promise<UploadOutcome[]> => {
    setUploading(true)
    const results: UploadOutcome[] = []
    for (const file of files) {
      const form = new FormData()
      form.append('file', file)
      form.append('uploaded_by', 'user')
      try {
        const res = await fetch('/api/finanzas/documents', { method: 'POST', body: form })
        const body = (await res.json().catch(() => null)) as Record<string, unknown> | null
        if (res.status === 409) {
          results.push({ fileName: file.name, ok: false, duplicate: true, documentId: body?.existing_id as string })
        } else if (!res.ok) {
          results.push({ fileName: file.name, ok: false, error: (body?.error as string) ?? `Error ${res.status}` })
        } else {
          results.push({
            fileName: file.name,
            ok: true,
            documentId: (body?.document as { id?: string } | undefined)?.id,
          })
        }
      } catch (e) {
        results.push({ fileName: file.name, ok: false, error: e instanceof Error ? e.message : 'Error' })
      }
    }
    setUploading(false)
    await load(query)
    return results
  }, [load, query])

  const remove = useCallback(async (id: string): Promise<{ ok: boolean; deleted: number; error?: string }> => {
    const res = await fetch(`/api/finanzas/documents/${id}`, { method: 'DELETE' })
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null
    if (!res.ok) return { ok: false, deleted: 0, error: (body?.error as string) ?? `Error ${res.status}` }
    await load(query)
    return { ok: true, deleted: (body?.deleted_movements as number) ?? 0 }
  }, [load, query])

  /** Re-fires the ingest run. A RETRY path — uploads auto-start (PRP 03). */
  const retry = useCallback(async (): Promise<boolean> => {
    const res = await fetch('/api/finanzas/documents/process', { method: 'POST' })
    await load(query)
    return res.ok
  }, [load, query])

  /** The stored markdown, fetched on demand — the list never carries it. */
  const readText = useCallback(async (id: string): Promise<FinanceDocument | null> => {
    const res = await fetch(`/api/finanzas/documents/${id}`, { cache: 'no-store' })
    if (!res.ok) return null
    const body = (await res.json()) as { document: FinanceDocument }
    return body.document
  }, [])

  const openPdf = useCallback(async (id: string): Promise<string | null> => {
    const res = await fetch(`/api/finanzas/documents/${id}/url`, { cache: 'no-store' })
    if (!res.ok) return null
    const body = (await res.json()) as { url: string }
    return body.url
  }, [])

  return {
    documents, loading, error, query, setQuery,
    uploading, upload, remove, retry, readText, openPdf,
    refresh: () => load(query),
  }
}
