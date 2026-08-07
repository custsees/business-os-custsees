'use client'
import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useProjectsStore } from '@/shared/stores/projects-store'
import type { Project } from '@/types/database'

// Project + its live task counts. Both come from GET /api/projects so they stay
// consistent with the server's rule: `open_task_count` excludes done/archived,
// `total_task_count` counts every task regardless of status. The pair is what
// distinguishes "never had tasks" (0/0) from "finished them all" (0/N).
export interface ProjectWithCount extends Project {
  open_task_count: number
  total_task_count: number
}

export interface ProjectReassignment {
  taskId: string
  projectId: string | null
}

type MutationOutcome = { ok: true; project?: Project } | { ok: false; error: string }

interface CreateInput {
  name: string
  color?: string
}

interface UpdateInput {
  name?: string
  color?: string
  position?: number
}

export function useProjects() {
  const [projects, setProjects] = useState<ProjectWithCount[]>([])
  const [loading, setLoading] = useState(true)
  const setStore = useProjectsStore((s) => s.setProjects)

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/projects', { cache: 'no-store' })
      const json = await res.json().catch(() => ({})) as { projects?: ProjectWithCount[]; error?: string }
      if (res.ok && json.projects) {
        setProjects(json.projects)
        // Feed the shared color lookup so TaskCards can render their dot.
        setStore(json.projects.map((p) => ({ id: p.id, name: p.name, color: p.color, status: p.status })))
      }
    } catch {
      // keep whatever we had; the rail just shows the last good state
    } finally {
      setLoading(false)
    }
  }, [setStore])

  useEffect(() => {
    refresh()

    // Realtime: any project OR task change can move a count / add / close a
    // project. Unique channel name per mount (the browser client is a singleton
    // and dedupes by topic — two live mounts on the same topic throw).
    const supabase = createClient()
    const suffix = Math.random().toString(36).slice(2, 9)
    const channel = supabase
      .channel(`projects-changes-${suffix}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, () => refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, () => refresh())
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [refresh])

  const create = useCallback(async (input: CreateInput): Promise<MutationOutcome> => {
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    const json = await res.json().catch(() => ({})) as { project?: Project; error?: string }
    if (!res.ok) return { ok: false, error: json.error ?? `HTTP ${res.status}` }
    await refresh()
    return { ok: true, project: json.project }
  }, [refresh])

  const update = useCallback(async (id: string, patch: UpdateInput): Promise<MutationOutcome> => {
    const res = await fetch(`/api/projects/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
    const json = await res.json().catch(() => ({})) as { project?: Project; error?: string }
    if (!res.ok) return { ok: false, error: json.error ?? `HTTP ${res.status}` }
    await refresh()
    return { ok: true, project: json.project }
  }, [refresh])

  const close = useCallback(async (id: string, reassignments: ProjectReassignment[]): Promise<MutationOutcome> => {
    const res = await fetch(`/api/projects/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'closed', reassignments }),
    })
    const json = await res.json().catch(() => ({})) as { project?: Project; error?: string }
    if (!res.ok) return { ok: false, error: json.error ?? `HTTP ${res.status}` }
    await refresh()
    return { ok: true, project: json.project }
  }, [refresh])

  const reopen = useCallback(async (id: string): Promise<MutationOutcome> => {
    const res = await fetch(`/api/projects/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'active' }),
    })
    const json = await res.json().catch(() => ({})) as { project?: Project; error?: string }
    if (!res.ok) return { ok: false, error: json.error ?? `HTTP ${res.status}` }
    await refresh()
    return { ok: true, project: json.project }
  }, [refresh])

  const remove = useCallback(async (id: string): Promise<MutationOutcome> => {
    const res = await fetch(`/api/projects/${id}`, { method: 'DELETE' })
    const json = await res.json().catch(() => ({})) as { error?: string }
    if (!res.ok) return { ok: false, error: json.error ?? `HTTP ${res.status}` }
    await refresh()
    return { ok: true }
  }, [refresh])

  const active = projects.filter((p) => p.status === 'active')
  const closed = projects.filter((p) => p.status === 'closed')

  return { projects, active, closed, loading, refresh, create, update, close, reopen, remove }
}
