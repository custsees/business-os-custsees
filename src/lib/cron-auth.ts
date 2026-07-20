// Re-exported under its original name so the existing /api/cron/* routes
// don't need import changes. The check itself is generic (see role-auth.ts) —
// it was only ever named for its first caller.
export { isOwnerOrAdmin as isCronOwnerOrAdmin } from '@/lib/role-auth'
