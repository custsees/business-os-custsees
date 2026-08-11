'use client'

import { useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useMediaQuery } from '@/shared/hooks/useMediaQuery'
import { PRIMARY_CAPABILITIES_TABS, type CapabilitiesTabId } from '../types'
import {
  markHarnessIntroSeen,
  readHarnessIntroSeen,
  selectedHarnessStop,
  shouldPlayHarnessIntro,
  type HarnessStop,
} from '../lib/harness-journey'

interface CapabilitiesHarnessJourneyProps {
  activeTab: CapabilitiesTabId
}

const INTRO_DELAYS = [0, 1050, 2100, 3150] as const

function browserSessionStorage() {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    return null
  }
}

export function CapabilitiesHarnessJourney({ activeTab }: CapabilitiesHarnessJourneyProps) {
  const t = useTranslations('capabilities.harness')
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [stop, setStop] = useState<HarnessStop>(() => selectedHarnessStop(activeTab))
  const [isIntro, setIsIntro] = useState(false)
  const activeTabRef = useRef(activeTab)
  const initialized = useRef(false)
  const timersRef = useRef<number[]>([])

  const clearIntroTimers = () => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer))
    timersRef.current = []
  }

  useEffect(() => {
    if (initialized.current) return
    initialized.current = true
    const storage = browserSessionStorage()
    if (!shouldPlayHarnessIntro({ reducedMotion, introSeen: readHarnessIntroSeen(storage) })) return

    setIsIntro(true)
    timersRef.current = [
      window.setTimeout(() => setStop('automations'), INTRO_DELAYS[0]),
      window.setTimeout(() => setStop('agents'), INTRO_DELAYS[1]),
      window.setTimeout(() => setStop('skills'), INTRO_DELAYS[2]),
      window.setTimeout(() => {
        setIsIntro(false)
        markHarnessIntroSeen(storage)
      }, INTRO_DELAYS[3]),
    ]
    return clearIntroTimers
  }, [reducedMotion])

  useEffect(() => {
    if (activeTabRef.current === activeTab) return
    activeTabRef.current = activeTab
    if (!(PRIMARY_CAPABILITIES_TABS as readonly string[]).includes(activeTab)) return
    setStop(activeTab as HarnessStop)
    if (isIntro) {
      clearIntroTimers()
      setIsIntro(false)
      markHarnessIntroSeen(browserSessionStorage())
    }
  }, [activeTab, isIntro])

  const coachKey = isIntro ? `steps.${stop}` : 'settled'

  return (
    <div className="capabilities-harness-journey">
      <div className="capabilities-harness-rail" aria-hidden="true">
        <div className="capabilities-harness-track" />
        <span className="capabilities-harness-dot" data-stop={stop} />
        {PRIMARY_CAPABILITIES_TABS.map((id) => <span key={id} className="capabilities-harness-stop" />)}
      </div>
      <div className="capabilities-harness-copy">
        <p className="capabilities-harness-coach">{t(coachKey)}</p>
        <p className="capabilities-harness-explanation">{t('explanation')}</p>
      </div>
    </div>
  )
}
