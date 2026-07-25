import { create } from 'zustand'

// Lightweight lookup so a TaskCard can render its project's color dot without
// each card fetching. Populated by useProjects (the ProjectRail is always
// mounted on the board), read by TaskCard / TaskDetailPanel.
export interface ProjectLite {
  id: string
  name: string
  color: string
  status: string
}

interface ProjectsState {
  byId: Record<string, ProjectLite>
  setProjects: (projects: ProjectLite[]) => void
}

export const useProjectsStore = create<ProjectsState>((set) => ({
  byId: {},
  setProjects: (projects) => set({ byId: Object.fromEntries(projects.map((p) => [p.id, p])) }),
}))
