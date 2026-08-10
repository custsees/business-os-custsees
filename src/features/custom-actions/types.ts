/**
 * Browser-safe types for the Connection → Action experience.
 *
 * Secret-bearing Connection material is intentionally not representable here.
 * Server-only code owns encrypted endpoints, templates, and execution details.
 */

export const CUSTOM_ACTION_LIFECYCLE_STATES = [
  'connection_needed',
  'untested',
  'test_failed',
  'ready',
  'active',
  'disabled',
  'revoked',
  'stale',
  'offline',
  'rate_limited',
  'partially_activated',
] as const

export type CustomActionLifecycleState = (typeof CUSTOM_ACTION_LIFECYCLE_STATES)[number]

export type CustomActionInputType = 'text' | 'number' | 'boolean'

export interface CustomActionInputParam {
  name: string
  label: string
  description: string
  type: CustomActionInputType
  required: boolean
  sample?: string | number | boolean
}

export interface PublicCustomAction {
  id: string
  name: string
  description: string
  provider: string
  inputParams: CustomActionInputParam[]
}

export interface SafeCustomActionDetail extends PublicCustomAction {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH'
  state: CustomActionLifecycleState
  endpointConfigured: boolean
  endpointHost: string | null
  isActive: boolean
  activatedAt?: string | null
  definitionVersion: number
  lastTestedAt: string | null
  lastTestOk: boolean | null
  lastUsedAt: string | null
  lastUseOk: boolean | null
  directAgentIds: string[]
  usedBySkills: string[]
  originJobId: string | null
  generatedSkillId: string | null
  generatedCronId: string | null
}
