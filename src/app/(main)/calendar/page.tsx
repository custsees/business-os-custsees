'use client'

import { CalendarCommandCenter } from '@/features/calendar/components'
import { useDemoMode } from '@/shared/hooks/useDemoMode'
import { DemoCalendar } from '@/features/calendar/demo/DemoCalendar'

// Demo mode (demo-mode epic, PRP 05): a bare top-level branch, matching
// `/board`'s own page.tsx. `CalendarCommandCenter` owns `useCalendarCommandCenter`
// internally rather than at this route level, but rendering it at all would
// still mount its real-data effects — so this stays a hard either/or, never
// both trees alive together.
export default function CalendarPage() {
  const { demo } = useDemoMode()
  return (
    <div className="h-full min-h-0">
      {demo ? <DemoCalendar /> : <CalendarCommandCenter />}
    </div>
  )
}
