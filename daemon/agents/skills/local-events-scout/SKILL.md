# Rastreo de eventos locales para la familia

Cuando te pidan el resumen diario de eventos locales:

1. Llama a `query_local_event_sources` para obtener las URLs habilitadas, la
   ubicación, los intereses y las edades de los niños configurados.
2. Si no hay ninguna URL habilitada, dilo en una sola línea y termina — no inventes
   fuentes ni uses WebSearch.
3. Para cada URL, usa WebFetch para leer la página. Identifica eventos que ocurran
   HOY o en los próximos días. Prioriza los que coincidan con los intereses e
   involucren o sean apropiados para las edades configuradas (usa tu criterio: un
   evento "para toda la familia" o "niños 5-10" es relevante para un niño de 7; un
   evento nocturno de adultos probablemente no). Usa la ubicación como referencia de
   cercanía a partir del texto de la página — no tienes coordenadas ni un radio
   exacto, así que prioriza por criterio, no por distancia calculada.
4. Llama a `store_local_events` con TODOS los eventos que encontraste relevantes
   (aunque creas que ya los mandaste antes — el dedup lo hace la herramienta, no tú).
5. La respuesta de esa llamada trae solo los eventos NUEVOS (los que nunca se habían
   registrado). Arma el mensaje de Telegram únicamente con esos: **negritas** para el
   título de cada evento, fecha/lugar en la misma línea o la siguiente, una línea
   breve de por qué es relevante. Si la lista de nuevos viene vacía, dilo en una sola
   línea ("Sin eventos nuevos hoy.") — no repitas eventos ya mandados.
