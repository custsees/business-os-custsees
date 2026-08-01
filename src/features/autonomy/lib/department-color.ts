/** Department id → CSS custom property (globals.css, PRP 05). Department
 * colour marks WHICH department, never WHAT state (§6.3) — this helper is
 * the only place a department id becomes a colour, so that rule is easy to
 * audit: grep for callers instead of hex codes scattered across components. */
const DEPARTMENT_VAR: Record<string, string> = {
  sales: 'var(--dept-sales)',
  deals: 'var(--dept-deals)',
  marketing: 'var(--dept-marketing)',
  operations: 'var(--dept-operations)',
  intelligence: 'var(--dept-intelligence)',
  customer: 'var(--dept-customer)',
  'back-office': 'var(--dept-back-office)',
}

export function departmentColorVar(departmentId: string): string {
  return DEPARTMENT_VAR[departmentId] ?? 'var(--muted)'
}
