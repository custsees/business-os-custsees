import { redirect } from 'next/navigation'

// PRP 25: Automations moved into /capabilities. This bookmark-shaped URL
// still needs to land somewhere real, not 404.
export default function CronPage() {
  redirect('/capabilities?tab=automations')
}
