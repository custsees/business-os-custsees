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

export interface SkillsFleetHook {
  skills: CustomSkillRecord[]
  availableTools: string[]
  isLoading: boolean
  error: string | null
  refresh: () => Promise<void>
  createSkill: (input: CustomSkillInput) => Promise<{ ok: boolean; error?: string }>
  updateSkill: (id: string, input: Partial<CustomSkillInput>) => Promise<{ ok: boolean; error?: string }>
  disableSkill: (id: string, hard?: boolean) => Promise<{ ok: boolean; error?: string }>
}
