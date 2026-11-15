# Cambios ataque-defensa en el registro en vivo

Fecha: 2026-11-07 · Estado: diseño aprobado en conversación (parte 1, comportamiento). Rama `feat/ataque-defensa` desde `master` — se despliega sola, sin la analítica en vivo de la fase 2a.

## 1. Objetivo

Que los equipos que hacen cambios ataque-defensa los registren con **un toque** por cambio de fase, sea cual sea su método (parejas, bloques, cambios variables), sin que sea obligatorio ni moleste a quien no los hace, y sin que la app invente cambios que no se hicieron.

## 2. Comportamiento (aprobado)

- **Opcional**: interruptor "Ataque-defensa" en el rótulo de la sección "En pista". Apagado por defecto; viene encendido si el equipo lo usó en su último partido. Apagado = pantalla exactamente como hoy.
- **Encendido**: botón grande "⇄ Defensa" / "⇄ Ataque" (indica la fase a la que se pasa) encima de la lista de jugadores, y etiqueta "En ataque" / "En defensa" con la fase actual. Funciona en el layout normal y en el compacto (móvil apaisado, texto corto).
- **El botón compara** la pista actual con la alineación guardada de la fase destino y hace solo los cambios necesarios, todos a la vez, como **un único toque** (un `grupo`): "Deshacer" los quita todos y devuelve la fase anterior. Si la alineación destino aún no existe, solo cambia la fase.
- **Aprende**: hay una alineación guardada por fase. Cualquier "Cambiar" normal hecho estando en una fase actualiza la alineación de esa fase (= quiénes quedan en pista). Así recoge cambios por cansancio, exclusiones, portero-jugador, etc.
- **Nunca automático**: al registrar una acción que cambia la posesión (nuestro tiro o pérdida → toca defender; tiro del rival o nuestro robo → toca atacar), si la fase actual no es la que toca, el botón se ilumina unos segundos como aviso. No cambia nada solo: si no dio tiempo a cambiar, no se pulsa y el registro refleja la realidad.
- **Exclusiones**: un excluido (exclusión en curso) ni entra ni sale con el botón. Si alguien de la alineación destino está excluido, su hueco no se rellena; si el que tendría que salir está excluido, no se toca. El número de entradas nunca supera el de salidas (nunca más de 7 en pista): se emparejan salidas y entradas y lo que no tenga pareja se deja para un "Cambiar" manual.
- **Portero**: entra en la alineación como cualquiera; si es el mismo en ambas fases, el botón no lo mueve.
- **Entre partidos**: al empezar un partido sin datos de ataque-defensa, se propone lo del último partido del equipo que lo usó (filtrado a los convocados de hoy), como ya se hace con los titulares. Es solo una **propuesta**: la primera vez que se pulsa "⇄" hacia una fase cuya alineación viene del partido anterior, aparece una tira con los cambios propuestos ("Sale #9 Asier → Entra #14 Iker"); cada uno se quita/pone con un toque; "Aplicar" o "Ninguno" (olvida la propuesta y aprende de cero). Lo confirmado pasa a ser la alineación de este partido y el botón vuelve a ser un toque.
- **Tira de propuesta**: se cierra sola con cualquier cambio de pista, sanción, exclusión o "Deshacer". "Aplicar" recalcula los cambios con la pista, los excluidos y el estado de ese momento y aplica solo los que siguen siendo válidos y el usuario dejó marcados (nunca 8 en pista, nunca entra un excluido).
- **Descalificados**: roja personal o 3 exclusiones personales (los 2' de un oficial no cuentan) → fuera de las dos alineaciones y el botón nunca los mete.
- **Encender a mitad de partido** (reloj iniciado o acciones registradas): se pregunta "¿Estáis atacando o defendiendo?" con dos botones grandes (cerrar = sigue apagado). La respuesta solo fija la fase: ni mueve a nadie ni aprende alineaciones. Antes de empezar, arranca en ataque.
- **Entre partidos, sin alineaciones aprovechables** (ningún jugador de la última alineación convocado hoy): si el último partido lo usó, sigue encendido con las alineaciones vacías.
- **Edición manual**: pulsación larga sobre "⇄" abre un panel con dos columnas (Ataque | Defensa) y los convocados; tocar un jugador lo mete o saca de esa alineación (máximo 7 por columna); "Borrar todo"; se cierra tocando fuera.

## 3. Datos (sin migración)

- Los cambios del botón son `entra_pista` / `sale_pista` normales en `partidos.estadisticas.eventos`, con el `grupo` compartido y una marca `ataque_defensa: "ataque" | "defensa"` (fase a la que se pasa). Minutos, +/− y el motor de la fase 1 siguen funcionando sin cambios.
- **Marca `cambio_fase`**: un "⇄" que no mueve a nadie (alineación destino vacía, o "Ninguno" en la tira) deja en el mismo jsonb un toque `{ tipo: "cambio_fase", jugador_id: null, ataque_defensa: <fase a la que se pasa>, minuto, segundo }`, sin `grupo`. Solo sirve para que "Deshacer" lo revierta (vuelve la fase; sin ella, "Deshacer" borraba la acción anterior). La cronología lo pinta como "Pasa a defensa/ataque". No cuenta en nada más: todo lo de pista (`toquesPista`, `jugadoresEnPista`, `hayRegistroDePista`, `titularesDe`, `minutosJugados`, `tiempoDePista`, `intervalosEnPista`, rachas, PDF) filtra por `entra_pista`/`sale_pista`.
- **Deshacer** un gesto del botón (o un "Cambiar" a mano con ataque-defensa activo) vuelve la fase si la cambió y restaura **solo la alineación que ese gesto modificó** (estado antes/después en memoria); la otra se queda como esté (p. ej. editada después). Tras recargar, solo vuelve la fase.
- Estado en `partidos.estadisticas.ataqueDefensa`:
  `{ activo: boolean; fase: "ataque" | "defensa"; alineaciones: { ataque: string[] | null; defensa: string[] | null }; propuestas: { ataque: boolean; defensa: boolean } }`
  (`propuestas[f] = true` = la alineación `f` viene del partido anterior y aún no se ha confirmado).
- Se persiste con el mismo `persistirEstadisticas` (cola offline incluida). Tipos en `src/types/database.ts`.

## 4. Análisis (parte 2, pendiente de diseño)

Rendimiento por fase y alineación (defensa con unos u otros, ataque por separado). No entra en este desarrollo.

## 5. Pruebas

Lógica pura en `src/lib/ataqueDefensa.ts` con tests (movimientos con exclusiones, emparejamiento, máximo 7, fase sugerida por acción, propuesta desde partidos previos filtrada a convocados, aprendizaje tras un cambio). Verificación visual en localhost con un partido de prueba (tablet 1180×820 y móvil 844×390): sin scroll de página, controles de registro intactos.

## 6. Ajustes 2026-11-08

### 6.1 Tiempo de pista acumulado (bug)

La segunda línea de cada tarjeta de jugador mostraba, en pista, solo el tramo actual (`tramoSeg`): volvía a 0:00 en cada entrada. Ahora muestra para todos el total jugado en el partido (`totalSeg` de `tiempoDePista`, que ya incluye el tramo en curso y avanza con el reloj). Se mantiene la distinción visual: en pista, punto verde y texto blanco; en el banquillo, atenuado ("Sin jugar" si aún no ha pisado la pista). No había otro sitio que enseñara el tramo: el panel de estadísticas ya usaba `minutosJugados` (total). El total descuenta los 2' que el jugador cumple (suyos o de un oficial), cumplidos o en curso, igual que `intervalosEnPista` en la analítica: un excluido sigue "en pista" en el registro pero no juega.

### 6.2 Sanciones al cuerpo técnico

- **Migración `0037_cuerpo_tecnico.sql`** (hay que aplicarla en Supabase):
  - `equipos.cuerpo_tecnico text[] not null default '{}'`: nombres de los dos oficiales de banquillo, en orden (posición 1 y 2). Datos iniciales: cadete femenino → Oscar, María; senior masculino → Víctor, Erik (solo si estaba vacío). RLS sin cambios: `equipos_update_own` ya cubre la fila entera.
  - `eventos.oficial smallint check (oficial in (1, 2))` + check `oficial is null or (equipo_origen = 'propio' and tipo in ('tarjeta', 'exclusion'))`.
  - Idempotente (`if not exists` / `drop constraint if exists`). Siembra solo para nombres exactos `lower(trim(nombre))` = "cadete femenino" / "senior masculino": comprobar los nombres antes de aplicar.
  - Redefine `obtener_partido_compartido` (0031) igual más `segundo`, `oficial` y el `cuerpo_tecnico` del equipo: la ficha pública distingue las sanciones de los oficiales.
- **PDF del partido**: "Total equipo" suma los 2' de los oficiales (`exclusionesDeOficiales`), para cuadrar con el bloque de sanciones.
- **Atajos de teclado** ("z" deshacer, espacio reloj): no actúan con el foco en un campo editable (`esObjetivoEditable`); el editor de nombre además corta la propagación.
- **Tolerancia a base vieja**: si la columna `oficial` no existe, el insert (directo y desde la cola offline) se reintenta sin ella (`sinColumnaAusente` en `lib/offline/queue.ts`, mismo patrón que `segundo`); la lectura de `cuerpo_tecnico` falla en silencio y se usan "Entrenador 1"/"Entrenador 2".
- **Pantalla en vivo**: sección "Cuerpo técnico" en la columna de jugadores con dos fichas (E1/E2, nombre de `equipos.cuerpo_tecnico` del equipo del partido). En columna (tablet/ordenador y móvil apaisado) va **fijo al pie de la columna**, fuera de la lista con scroll (siempre a la vista sin desplazar), separado por una raya y en una sola fila de 44 px (dos fichas; en móvil apaisado sin rótulo) para quitar el mínimo alto a los jugadores; en móvil vertical, en el flujo, bajo la fila del banquillo. Las tarjetitas de sanción de cada ficha son las mismas (componente `TarjetitaSancion`, mismo tamaño) que las de la tarjeta de jugador. Los nombres editados llegan a la ficha técnica de la misma página sin recargar. Pulsación larga en una ficha: editor del nombre en línea (Guardar / Escape) que guarda en `equipos.cuerpo_tecnico` (sin cola offline — no hay ruta de `equipos` en la cola —; sin red se avisa y el nombre queda solo en esa pantalla). Seleccionar un oficial funciona como seleccionar un jugador (volver a tocarlo lo deselecciona) y solo deja activos Amarilla, 2' y Roja.
  - Amarilla/Roja → `tarjeta` con `jugador_id: null`, `oficial: 1|2`.
  - 2' → selector "¿Quién cumple los 2'?" con los jugadores en pista no excluidos → `exclusion` con `jugador_id` = quien la cumple y `oficial` = el oficial. Para el equipo es una exclusión más (cuenta atrás bajo nuestro marcador, sección "Excluidos" con la nota "por Oscar", sustituto del excluido, inferioridad); no es sanción personal del jugador (sin tarjetita en su ficha, no cuenta para su 3ª exclusión ni en sus estadísticas). La ficha del oficial lleva sus tarjetitas.
  - Cronología: "2' a Oscar" / "cumple #7 Ander"; "Amarilla a Oscar" / "Cuerpo técnico". "Deshacer" igual que cualquier acción.
- **Consumidores** (`esDeOficial`, `accionesDeJugador`, `nombreOficial` en `partidoStats.ts`):
  - Nivel equipo (INCLUYEN las de los oficiales): `exclusiones()`/`tarjetas()` sin filtrar, `exclusionesActivas` (lleva `oficial`), cuenta atrás y "Excluidos" en vivo, totales del equipo del panel, `MarcadorSanciones` (columnas; en el detalle sale el nombre del oficial y quién cumplió), totales de sanciones del PDF, motor de analítica (`intervalosExclusion`/numéricas, rachas, y `intervalosEnPista`, que resta los 2' a quien los cumple porque está fuera de pista).
  - Nivel jugador (EXCLUYEN las filas con `oficial`): tarjetitas de la ficha en vivo, panel de estadísticas del jugador seleccionado, `DesgloseJugadorPartido`, exclusiones por jugador y fila "Sin asignar" del PDF del partido, informe PDF del jugador, `JugadorDetailPage` (exclusiones y participación), `valoracion.ts`.

### 6.3 Cabecera sin solapes (360–1600 px)

El marcador tiene ancho mínimo y los controles no encogen; la cabecera usa `flex-wrap`, así que si algo no cabe pasa a otra fila en vez de montarse encima. Por tramos: < md, controles en su propia fila centrada con textos cortos ("2ª", "TM BID"); md–lg, una fila con el estado en la barra de debajo y el reloj solo icono; lg–xl, el estado entra en la cabecera (240 px, truncado) y el reloj sigue solo icono; ≥ xl, estado de 300 px y reloj con texto. Móvil apaisado: una fila con todo corto. Botones ≥ 44 px. Además, en móvil vertical el botón "Cambiar" ya no fuerza scroll horizontal (era `w-full` dentro de una fila).

Verificación: Vitest (helpers de oficial, `tiempoDePista` tras reentrada, numéricas y pista con 2' de oficial), y Playwright sobre la demo local en 360×740, 390×844, 844×390, 768×1024, 1024×700, 1024×768, 1180×820, 1366×1024 y 1600×900 comprobando sin solapes en la cabecera, sin scroll horizontal y sin scroll de página en los layouts fijos.
