'use client'

import { useCallback, useState } from 'react'
import { buildSendToBoardPayload } from '../lib/board-handoff'
import { useMissionControlStore } from '../stores/mission-control-store'
import type { MissionTask } from '../types'

type SendResult = { ok: true; boardTaskId: string } | { ok: false; error: 'role' | 'unknown' }

/** POSTs the copy-forward payload to the real board (mission-control epic,
 * PRP 04 §2). The task stays in Mission Control; only `boardTaskId` gets
 * recorded, so it can't be sent twice and the UI can link to it instead. */
export function useSendToBoard() {
  const setBoardTaskId = useMissionControlStore((s) => s.setBoardTaskId)
  const [sending, setSending] = useState(false)

  const send = useCallback(async (task: MissionTask): Promise<SendResult> => {
    setSending(true)
    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildSendToBoardPayload(task)),
      })
      if (res.status === 401 || res.status === 403) {
        return { ok: false, error: 'role' }
      }
      const json = await res.json().catch(() => ({})) as { task?: { id: string } }
      if (!res.ok || !json.task?.id) {
        return { ok: false, error: 'unknown' }
      }
      setBoardTaskId(task.id, json.task.id)
      return { ok: true, boardTaskId: json.task.id }
    } catch {
      return { ok: false, error: 'unknown' }
    } finally {
      setSending(false)
    }
  }, [setBoardTaskId])

  return { send, sending }
}
