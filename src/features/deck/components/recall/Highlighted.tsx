import type { ReactNode } from 'react'

// Renderiza un snippet de ts_headline() (marcado con <mark>…</mark> literal —
// ver la migración search_conversations) de forma segura: se parte el string
// y cada fragmento de texto va como nodo de texto de React (auto-escapado),
// nunca dangerouslySetInnerHTML. El contenido es texto de conversaciones del
// propio usuario — nunca se confía en él como HTML.
const MARK_RE = /<mark>([^]*?)<\/mark>/g

export function Highlighted({ text }: { text: string }) {
  if (!text) return null
  const parts: ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null
  let key = 0
  MARK_RE.lastIndex = 0
  while ((match = MARK_RE.exec(text)) !== null) {
    if (match.index > lastIndex) parts.push(text.slice(lastIndex, match.index))
    parts.push(<mark key={key++} className="deck-mark">{match[1]}</mark>)
    lastIndex = match.index + match[0].length
  }
  if (lastIndex < text.length) parts.push(text.slice(lastIndex))
  return <>{parts}</>
}
