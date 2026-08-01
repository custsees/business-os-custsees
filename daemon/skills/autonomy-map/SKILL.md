---
name: autonomy-map
description: Permite al agente buscar trabajos de automatización (jobs), actualizar su estado (en desarrollo, en vivo) y vincularlos a componentes técnicos de la flota (agentes, crons, skills).
---

# Autonomy Map (Catalogo de automatización)

Esta skill te permite operar el tablero de autonomía. El tablero registra la migración de trabajos manuales a sistemas asistidos o autónomos.

### Reglas estrictas:
1. **Siempre consulta el catálogo primero:** Antes de afirmar que un job existe o sugerir un ID, usa `query_jobs` para buscarlo en el catálogo y ver su estado actual. No inventes IDs de jobs.
2. **Presentación `staged` vs `always_on`:**
   - Si el usuario busca saber qué procesos manuales se pueden migrar a IA, filtra por `presentation: "staged"`.
   - Si busca qué sistemas corren en el fondo (ej. crons, reportes), usa `presentation: "always_on"`.
3. **No impongas vínculos:** Usa `link_job` para vincular un artefacto sólo si estás seguro de que el artefacto existe y fue construido para ese job. De lo contrario, sugiere el vínculo al usuario o crea el artefacto (agente/skill/cron) primero.
4. **Reglas de evidencia al marcar 'live':** Para mover un job a estado `live`, DEBE estar vinculado a un componente técnico válido (`link_job`), O BIEN debes pasar explícitamente `selfReported: true` en `update_job_status` si el usuario afirma que está corriendo pero no en esta plataforma. El servidor rechazará un paso a 'live' sin evidencia si omites esta bandera.
