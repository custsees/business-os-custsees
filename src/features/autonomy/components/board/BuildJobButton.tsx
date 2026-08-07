'use client'

import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { PlayIcon, Loader2Icon } from 'lucide-react'
import { useAutonomyState } from '../../hooks/useAutonomyState'
import { useProjects } from '@/features/projects/hooks/useProjects'
import { useAskAgent } from '@/shared/hooks/useAskAgent'
import { buildJobBrief } from '../../lib/job-brief'
import type { Job } from '../../data'

export function BuildJobButton({ job }: { job: Job }) {
  const t = useTranslations('autonomy.build')
  const [loading, setLoading] = useState(false)
  const askAgent = useAskAgent()
  const locale = useLocale() as 'es' | 'en'
  const { refresh: refreshAutonomyState } = useAutonomyState()
  const { create, projects } = useProjects()

  const handleBuild = async () => {
    setLoading(true)
    try {
      let projectId = projects.find((p) => p.name === job.name)?.id

      if (!projectId) {
        const out = await create({ name: job.name })
        if (out.ok && out.project) {
          projectId = out.project.id
        }
      }

      await fetch('/api/autonomy/state', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId: job.id,
          status: 'in_development',
          projectId: projectId ?? null,
        }),
      })

      await refreshAutonomyState()

      askAgent(buildJobBrief(job, locale))
    } finally {
      setLoading(false)
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleBuild()}
      disabled={loading}
      className="w-full flex items-center justify-center text-[13px] font-medium px-4 py-2 rounded-md bg-primary text-white hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
    >
      {loading ? <Loader2Icon className="w-4 h-4 mr-2 animate-spin" /> : <PlayIcon className="w-4 h-4 mr-2" />}
      {t('cta')}
    </button>
  )
}
