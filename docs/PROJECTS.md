# Projects on the board

**The whole model in three lines:**

1. A **project** is just a colored bucket that groups tasks ("Mudanza", "Q3 launch").
2. The **columns** (Backlog / Todo / In progress / Done) are still the task's *status* — projects don't change that.
3. The **chips** above the board are a *filter*: click one to see only its tasks, click again to clear.

Nothing else to learn. A task with no project behaves exactly like it always has.

---

## Using it (UI)

Everything lives on `/board`, in the chip rail above the columns:

- **Create** — click `＋` (or the "Create your first project" chip when you have none). Pick a name and a color from the palette.
- **Filter** — click a project chip. The board and the list view both narrow to that project. Click the active chip (or **All**) to clear.
- **Assign a task** — open a task → the **Project** row has a dropdown (any active project, or "No project"). Or drop it in via quick-add (below).
- **Quick-add** — the `＋` on a column header adds a task straight into that column's status, pre-filed under whichever project chip is currently active.
- **Edit / delete** — hover a chip → pencil. Deleting a project **unassigns** its tasks (they survive, just lose the project); it never deletes tasks.
- **Close** — hover a chip → ✓. A close dialog shows stats (total / done / open) and lets you re-file each still-open task (or "Move all to No project"). Closed projects collapse into a "✓ n closed" chip.
- **Closed analytics + reopen** — expand the closed chip and click a project to see days open, completion %, average days per task, and the done / still-open lists. **Reopen** puts it back among the active chips.

## Using it (agent — the operator)

The agent does all of this from chat/Telegram through `POST /api/openclaw/action`
(server-to-server, `Authorization: Bearer $OPENCLAW_GATEWAY_TOKEN`):

| Action | Body | Notes |
|---|---|---|
| `create_project` | `{ name, color? }` | `color` is a palette hex; omitted ⇒ auto-assigned |
| `query_projects` | `{ includeClosed? }` | returns each project + its open-task count |
| `update_project` | `{ project, name?, color?, status? }` | `project` = name or id; `status: "closed"` closes it (and unassigns its open tasks), `"active"` reopens |
| `create_task` / `update_task` | `… , project?` | `project` is a **name** matched case-insensitively against *active* projects. Unknown ⇒ the response lists the available names so the agent can decide whether to create it. `update_task` accepts `project: null` to unfile a task |
| `query_tasks` | `… , project?` | filter tasks to one project |

So *"crea el proyecto Mudanza y ponle estas 5 tareas"* is one `create_project`
followed by five `create_task`s with `project: "Mudanza"`.

The daemon exposes these as the `create_project` / `query_projects` /
`update_project` tools plus the extended `create_task` / `update_task` /
`query_tasks`; they're in `BUSINESS_OS_TOOL_IDS`, so per-agent tool scoping
(PRP 13) governs which agents may touch projects.

## Data model

- `projects` table: `name`, `color` (palette hex), `position` (rail order),
  `status` (`active` | `closed`), `closed_at`.
- `tasks.project_id` — nullable FK, **on delete set null** (that's the
  cascade-unassign). `tasks.completed_at` — stamped by a DB trigger whenever a
  task enters `done` (cleared when it leaves), which is what the closed-project
  "avg days/task" is computed from. Because it's a trigger, it's correct no
  matter who flipped the status — the board drag, the agent, or the Todoist sync.

See PRP 16 (`PRPs/completed/16-board-projects.md`) for the full rationale, including why
this app groups tasks under projects rather than adopting per-project custom
Kanban columns.
