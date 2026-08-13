import type { PublicCustomAction } from '@/features/custom-actions'

export interface CustomActionPublicRow {
  id: string
  name: string
  description: string
  provider: string
  input_params: PublicCustomAction['inputParams']
}

export function toPublicCustomAction(row: CustomActionPublicRow & Record<string, unknown>): PublicCustomAction {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    provider: row.provider,
    inputParams: row.input_params,
  }
}
