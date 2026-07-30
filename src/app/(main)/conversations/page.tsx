import { redirect } from 'next/navigation'

// Merged into /deck's Conversations view in PRP 25 — this route was an
// orphan (nothing in the app linked here) duplicating the same
// `conversations` table /ops already showed with search/favorites/sort.
export default function ConversationsPage() {
  redirect('/deck?view=conversations')
}
