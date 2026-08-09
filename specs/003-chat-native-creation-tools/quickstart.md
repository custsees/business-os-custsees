# Quickstart: Chat-Native Creation Tools (003-chat-native-creation-tools)

## Verification Scenarios

### Automated Verification
```bash
# 1. Daemon typecheck & unit tests (includes circular import isolation test)
cd daemon && npm run typecheck && npm test

# 2. App typecheck & i18n lint
cd .. && npm run typecheck && npm run i18n:lint

# 3. App unit tests & production build
npm run test && npm run build
```

### Manual Integration Flow

1. **`create_skill` Tool Call**:
   - In `/chat`, ask operator: *"Crea una habilidad llamada 'test-skill-chat' con herramientas query_tasks y guía de prueba."*
   - Verify tool invocation executes `create_skill` and returns `{ ok: true }`.
   - Verify skill appears in `Capabilities → Skills` and in daemon `GET /agents/config`.

2. **`create_cron` Tool Call**:
   - In `/chat`, ask operator: *"Crea un cron con id 'daily-test-cron' cada día a las 8am para revisar tareas."*
   - Verify `create_cron` executes, persists job to `crons.json`, and schedules job in-process.

3. **`NewCronJobModal` UI Parity**:
   - Navigate to `Capabilities → Automations` and click "+ New Cron Job".
   - Select an agent from dropdown and check Telegram toggle.
   - Save and verify new cron retains target agent and Telegram configuration.
