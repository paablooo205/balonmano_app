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
- **Edición manual**: pulsación larga sobre "⇄" abre un panel con dos columnas (Ataque | Defensa) y los convocados; tocar un jugador lo mete o saca de esa alineación (máximo 7 por columna); "Borrar todo"; se cierra tocando fuera.

## 3. Datos (sin migración)

- Los cambios del botón son `entra_pista` / `sale_pista` normales en `partidos.estadisticas.eventos`, con el `grupo` compartido y una marca `ataque_defensa: "ataque" | "defensa"` (fase a la que se pasa). Minutos, +/− y el motor de la fase 1 siguen funcionando sin cambios.
- Estado en `partidos.estadisticas.ataqueDefensa`:
  `{ activo: boolean; fase: "ataque" | "defensa"; alineaciones: { ataque: string[] | null; defensa: string[] | null }; propuestas: { ataque: boolean; defensa: boolean } }`
  (`propuestas[f] = true` = la alineación `f` viene del partido anterior y aún no se ha confirmado).
- Se persiste con el mismo `persistirEstadisticas` (cola offline incluida). Tipos en `src/types/database.ts`.

## 4. Análisis (parte 2, pendiente de diseño)

Rendimiento por fase y alineación (defensa con unos u otros, ataque por separado). No entra en este desarrollo.

## 5. Pruebas

Lógica pura en `src/lib/ataqueDefensa.ts` con tests (movimientos con exclusiones, emparejamiento, máximo 7, fase sugerida por acción, propuesta desde partidos previos filtrada a convocados, aprendizaje tras un cambio). Verificación visual en localhost con un partido de prueba (tablet 1180×820 y móvil 844×390): sin scroll de página, controles de registro intactos.
