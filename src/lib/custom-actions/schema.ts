import { z } from 'zod'
import { containsRecognizedConnectionSecret } from './secrets'

export const CUSTOM_ACTION_METHODS = ['GET', 'POST', 'PUT', 'PATCH'] as const
export const CUSTOM_ACTION_INPUT_TYPES = ['text', 'number', 'boolean'] as const

const reservedInputNames = new Set([
  'actionid',
  'agentid',
  'endpoint',
  'host',
  'method',
  'source',
  'actor',
  'credential',
  'secret',
  'token',
  'url',
])

const inputValueSchema = z.union([z.string(), z.number().finite(), z.boolean()])

export const publicMetadataStringSchema = z.string().trim().min(1).max(1000).superRefine((value, context) => {
  if (containsRecognizedConnectionSecret(value)) {
    context.addIssue({ code: 'custom', message: 'recognized_connection_secret' })
  }
})

export const actionInputParamSchema = z.object({
  name: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
  label: publicMetadataStringSchema.max(120),
  description: publicMetadataStringSchema.max(500),
  type: z.enum(CUSTOM_ACTION_INPUT_TYPES),
  required: z.boolean(),
  sample: inputValueSchema.optional(),
}).superRefine((value, context) => {
  if (reservedInputNames.has(value.name)) {
    context.addIssue({ code: 'custom', message: 'reserved_input_name', path: ['name'] })
  }
  if (value.required && value.sample === undefined) {
    context.addIssue({ code: 'custom', message: 'sample_required', path: ['sample'] })
  }
  if (value.sample !== undefined) {
    const matchesType = (value.type === 'text' && typeof value.sample === 'string')
      || (value.type === 'number' && typeof value.sample === 'number')
      || (value.type === 'boolean' && typeof value.sample === 'boolean')
    if (!matchesType) context.addIssue({ code: 'custom', message: 'sample_type_mismatch', path: ['sample'] })
    if (typeof value.sample === 'string' && containsRecognizedConnectionSecret(value.sample)) {
      context.addIssue({ code: 'custom', message: 'recognized_connection_secret', path: ['sample'] })
    }
  }
})

export const actionDefinitionSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9_]{0,59}$/),
  name: publicMetadataStringSchema.max(120),
  description: publicMetadataStringSchema,
  provider: publicMetadataStringSchema.max(60),
  method: z.enum(CUSTOM_ACTION_METHODS),
  inputParams: z.array(actionInputParamSchema).max(20),
}).superRefine((value, context) => {
  const names = new Set<string>()
  for (const [index, input] of value.inputParams.entries()) {
    if (names.has(input.name)) context.addIssue({ code: 'custom', message: 'duplicate_input_name', path: ['inputParams', index, 'name'] })
    names.add(input.name)
  }
})

export const userActorSchema = z.object({
  kind: z.literal('user'),
  userId: z.string().uuid(),
})

export const channelActorSchema = z.object({
  kind: z.literal('channel'),
  channel: z.literal('telegram'),
})

export const systemActorSchema = z.object({
  kind: z.literal('system'),
  reason: z.literal('cron'),
})

export const runtimeActorSchema = z.object({
  source: z.enum(['agent', 'cron']),
  actor: z.discriminatedUnion('kind', [userActorSchema, channelActorSchema, systemActorSchema]),
}).superRefine((value, context) => {
  const valid = (value.source === 'cron' && value.actor.kind === 'system')
    || (value.source === 'agent' && (value.actor.kind === 'user' || value.actor.kind === 'channel'))
  if (!valid) context.addIssue({ code: 'custom', message: 'invalid_actor_source', path: ['actor'] })
})

export type ActionInputParam = z.infer<typeof actionInputParamSchema>
export type ActionDefinition = z.infer<typeof actionDefinitionSchema>
export type RuntimeActor = z.infer<typeof runtimeActorSchema>
