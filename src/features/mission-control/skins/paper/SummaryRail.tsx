'use client'

import type { CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import {
  topPriorities,
  needsResponse,
  todaysSchedule,
  waitingOn,
  upcomingDeadlines,
} from '../../lib/selectors'
import { FIXTURE_SLACK_MESSAGES, FIXTURE_GMAIL_MESSAGES, FIXTURE_CALENDAR_EVENTS } from '../../data'
import type { FixtureSource, MissionTask } from '../../types'

/**
 * The day's five counts as stacked acrylic chips (mission-control-skins
 * epic, PRP 02) — reads the SAME selectors `DayAtAGlance`'s tiles do, so a
 * chip here can never disagree with the tile count below it (each call is
 * cheap and pure over ~17 fixture tasks; not worth threading as props just
 * to avoid the duplicate call, matching how the hud skin's `DayAtAGlance`
 * already computes independently rather than receiving pre-computed lists).
 */
export function SummaryRail({ tasks, source }: { tasks: readonly MissionTask[]; source: FixtureSource | null }) {
  const t = useTranslations('missionControl')
  const tasksFiltered = source ? tasks.filter((task) => task.source === source) : tasks

  const priorities = topPriorities(tasksFiltered).length
  const responses = needsResponse(
    !source || source === 'slack' ? FIXTURE_SLACK_MESSAGES : [],
    !source || source === 'gmail' ? FIXTURE_GMAIL_MESSAGES : [],
  ).length
  const schedule = (!source || source === 'calendar' ? todaysSchedule(FIXTURE_CALENDAR_EVENTS) : []).length
  const blocked = waitingOn(tasksFiltered).length
  const deadlines = upcomingDeadlines(tasksFiltered).length

  const chips: Array<{ edge: string; value: number; label: string }> = [
    { edge: 'var(--mc-magenta)', value: priorities, label: t('sections.priorities') },
    { edge: 'var(--mc-violet)', value: responses, label: t('sections.needsResponse') },
    { edge: 'var(--mc-cobalt)', value: schedule, label: t('sections.schedule') },
    { edge: 'var(--mc-butter)', value: blocked, label: t('sections.waitingOn') },
    { edge: 'var(--mc-chartreuse)', value: deadlines, label: t('sections.deadlines') },
  ]

  return (
    <div className="mc-chip-rail mc-settle" style={{ '--mc-d': '70ms' } as CSSProperties}>
      {chips.map((chip) => (
        <span key={chip.label} className="mc-acrylic-chip" style={{ '--mc-edge': chip.edge } as CSSProperties}>
          <span className="mc-acrylic-chip-value mc-num">{chip.value}</span>
          <span className="mc-acrylic-chip-label">{chip.label}</span>
        </span>
      ))}
    </div>
  )
}
