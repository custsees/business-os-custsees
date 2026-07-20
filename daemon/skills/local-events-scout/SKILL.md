# Rastreo de eventos locales

Cuando te pidan el resumen diario de eventos locales:

1. Llama a `query_local_event_sources` para obtener las URLs habilitadas, la
   ubicación, los intereses y las edades configuradas (si las hay).
2. Si no hay ninguna URL habilitada, dilo en una sola línea y termina — no inventes
   fuentes ni uses WebSearch.
3. Para cada URL, usa WebFetch para leer la página. Identifica eventos que ocurran
   HOY o en los próximos días. Prioriza los que coincidan con los intereses. Si hay
   edades configuradas, úsalas como referencia de a quién le interesaría el evento
   (usa tu criterio con el texto de la página: un evento cuyo rango de edad se
   traslapa con las edades configuradas es relevante; uno claramente fuera de ese
   rango probablemente no) — si no hay edades configuradas, no filtres por edad. Usa
   la ubicación como referencia de cercanía a partir del texto de la página — no
   tienes coordenadas ni un radio exacto, así que prioriza por criterio, no por
   distancia calculada.
4. Llama a `store_local_events` con TODOS los eventos que encontraste relevantes
   (aunque creas que ya los mandaste antes — el dedup lo hace la herramienta, no tú).
5. La respuesta de esa llamada trae solo los eventos NUEVOS (los que nunca se habían
   registrado). Arma el mensaje de Telegram únicamente con esos: **negritas** para el
   título de cada evento, fecha/lugar en la misma línea o la siguiente, una línea
   breve de por qué es relevante. Si la lista de nuevos viene vacía, dilo en una sola
   línea ("Sin eventos nuevos hoy.") — no repitas eventos ya mandados.
