import { redirect } from 'next/navigation'

// Fixed charges moved into the rail as `/finanzas?view=recurrentes` (PRP 05).
// The route stays alive as a redirect rather than being deleted: it was a real
// URL someone may have bookmarked, and a 404 is a worse answer than the page
// they were looking for.
export default function CobrosRoute() {
  redirect('/finanzas?view=recurrentes')
}
