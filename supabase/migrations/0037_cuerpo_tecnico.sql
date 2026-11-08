-- Sanciones al cuerpo técnico en el registro en vivo (ver
-- docs/superpowers/specs/2026-11-07-cambios-ataque-defensa-design.md §6).
--
-- 1) `equipos.cuerpo_tecnico`: nombres de los dos oficiales de banquillo
--    (posición 1 = "Entrenador 1", posición 2 = "Entrenador 2"), en orden.
--    Array de texto y no tabla aparte: solo se usan para poner nombre a las
--    dos fichas de oficial del registro en vivo, se editan desde ahí mismo
--    (pulsación larga) y no tienen más datos. Vacío = la app muestra
--    "Entrenador 1" / "Entrenador 2".
--
--    RLS: no requiere cambios. La política `equipos_update_own`
--    (0008_entrenadores_rls.sql) usa `using (equipo_del_entrenador(id))
--    with check (equipo_del_entrenador(id))` sin restricción por columna, así
--    que ya cubre esta columna nueva (mismo caso que 0016).
alter table equipos add column cuerpo_tecnico text[] not null default '{}';

-- Datos iniciales (actualización de datos, no código): los oficiales de los
-- equipos que ya registran partidos. Solo si aún no tienen nombres puestos,
-- para que re-ejecutar esto no pise lo editado desde la app.
update equipos set cuerpo_tecnico = array['Oscar', 'María']
  where nombre ilike '%cadete%femenin%' and cuerpo_tecnico = '{}';
update equipos set cuerpo_tecnico = array['Víctor', 'Erik']
  where nombre ilike '%senior%masculin%' and cuerpo_tecnico = '{}';

-- 2) `eventos.oficial`: la sanción es de un oficial del banquillo (1 o 2,
--    posición en `equipos.cuerpo_tecnico`), no de un jugador.
--    - Tarjeta (amarilla/roja) a un oficial: `jugador_id` null.
--    - 2' a un oficial: `jugador_id` = el jugador que cumple la exclusión en
--      pista. Para el equipo es una exclusión más (inferioridad, cuenta
--      atrás, sustituto...), pero NO es sanción personal de ese jugador: no
--      cuenta para su 3ª exclusión ni en sus estadísticas.
--    Solo sanciones propias (tarjeta/exclusion con equipo_origen 'propio');
--    el resto de filas la dejan null. Mismos tipos que el check vigente de
--    `tipo` (0036_eventos_tiempo_muerto.sql).
--
-- Solo se AÑADE una columna nullable: no se toca ninguna fila existente.
alter table eventos add column oficial smallint check (oficial in (1, 2));
alter table eventos add constraint eventos_oficial_solo_sancion_propia
  check (oficial is null or (equipo_origen = 'propio' and tipo in ('tarjeta', 'exclusion')));
