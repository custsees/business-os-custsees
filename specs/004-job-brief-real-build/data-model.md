# Data Model & Contracts: Job Brief → Real Build Handoff (004-job-brief-real-build)

## Prompt Output Interface

### Extended `buildJobBrief()` Output Format

```text
Job de Autonomía: [nombre_del_job]
Departamento: [departamento]
...

Instrucciones para el Agente:
1. Divide este job en tareas usando create_task...
2. Antes de crear tareas, verifica si tienes disponibles las herramientas `create_skill` y `create_cron`. Si las tienes y el alcance de este job se puede lograr como un skill + un horario (sin código de aplicación personalizado), ofrece construirlo directamente: crea el skill con la guía descrita arriba, crea el cron en un horario adecuado, y luego llama a `link_job` con tipo `skill` o `cron` apuntando a lo que construiste para que el progreso refleje evidencia real en lugar de una lista de tareas. Solo recurre a crear tareas si no tienes estas herramientas o si el job requiere código personalizado.
```
