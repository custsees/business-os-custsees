// Re-exported under its original name so the existing /api/cron/* mutation
// routes don't need import changes. The proxy itself is generic (see
// daemon-proxy.ts) — it was only ever named for its first caller.
export { forwardToDaemon as forwardCronMutation } from '@/lib/daemon-proxy'
