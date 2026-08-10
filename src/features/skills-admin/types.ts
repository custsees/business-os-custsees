export interface CustomSkillInput {
  id: string
  name: string
  description?: string
  category?: string
  tools: string[]
  prompt: string
}

export interface CustomSkillRecord extends CustomSkillInput {
  is_active: boolean
  created_by?: string | null
  created_at: string
  updated_at: string
}

/** Browser-safe inventory used only for granting an already-active Action. */
export interface ConnectedActionOption {
  id: string
  name: string
  provider: string
  active: boolean
}

export interface SkillsFleetHook {
  skills: CustomSkillRecord[]
  availableTools: string[]
  availableActions: ConnectedActionOption[]
  isLoading: boolean
  error: string | null
  refresh: () => Promise<void>
  createSkill: (input: CustomSkillInput) => Promise<{ ok: boolean; error?: string; reloadPending?: boolean }>
  updateSkill: (id: string, input: Partial<CustomSkillInput>) => Promise<{ ok: boolean; error?: string; reloadPending?: boolean }>
  disableSkill: (id: string, hard?: boolean) => Promise<{ ok: boolean; error?: string; reloadPending?: boolean }>
}
