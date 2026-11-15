-- Sanciones al cuerpo técnico en el registro en vivo (ver
-- docs/superpowers/specs/2026-11-07-cambios-ataque-defensa-design.md §6).
--
-- Idempotente (`if not exists`, `drop constraint if exists`, `create or
-- replace`): re-ejecutarla no falla ni pisa nada.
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
alter table equipos add column if not exists cuerpo_tecnico text[] not null default '{}';

-- Datos iniciales (actualización de datos, no código): los oficiales de los
-- equipos que ya registran partidos. Solo si aún no tienen nombres puestos,
-- para que re-ejecutar esto no pise lo editado desde la app. Nombre EXACTO
-- (sin distinguir mayúsculas ni espacios de los extremos) para no tocar otro
-- equipo por parecido. ANTES DE APLICAR: comprobar en `equipos` que los
-- nombres son exactamente "Cadete femenino" y "Senior masculino"; si no,
-- ajustarlos aquí (o no hacer nada: sin nombres, la app muestra
-- "Entrenador 1/2" y se ponen desde el registro en vivo).
update equipos set cuerpo_tecnico = array['Oscar', 'María']
  where lower(trim(nombre)) = 'cadete femenino' and cuerpo_tecnico = '{}';
update equipos set cuerpo_tecnico = array['Víctor', 'Erik']
  where lower(trim(nombre)) = 'senior masculino' and cuerpo_tecnico = '{}';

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
alter table eventos add column if not exists oficial smallint check (oficial in (1, 2));
alter table eventos drop constraint if exists eventos_oficial_solo_sancion_propia;
alter table eventos add constraint eventos_oficial_solo_sancion_propia
  check (oficial is null or (equipo_origen = 'propio' and tipo in ('tarjeta', 'exclusion')));

-- 3) Ficha compartida (`obtener_partido_compartido`, 0031). Aquella versión
--    construye cada evento con claves explícitas (allowlist) y no incluía
--    `oficial` — en la página pública las sanciones de un oficial salían
--    como del jugador que cumple el 2' o como "sin asignar" — ni `segundo`
--    (0035). Se redefine IGUAL que en 0031 (security definer, search_path,
--    mismo allowlist, mismos grants) añadiendo solo:
--    - `segundo` y `oficial` en cada evento;
--    - `cuerpo_tecnico` del equipo, para poner nombre a esas sanciones en el
--      detalle (solo los nombres que se ven en la propia ficha, nada más).
create or replace function obtener_partido_compartido(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_partido partidos%rowtype;
  v_resultado jsonb;
begin
  select * into v_partido from partidos where token_publico = p_token;
  if not found then
    return null;
  end if;

  select jsonb_build_object(
    'partido', jsonb_build_object(
      'id', v_partido.id,
      'equipo_id', v_partido.equipo_id,
      'microciclo_id', null,
      'rival', v_partido.rival,
      'rival_id', null,
      'fecha', v_partido.fecha,
      'hora', v_partido.hora,
      'casa_fuera', v_partido.casa_fuera,
      'competicion', v_partido.competicion,
      'duracion_parte_min', v_partido.duracion_parte_min,
      'resultado', v_partido.resultado,
      'sistema_propio', v_partido.sistema_propio,
      'sistema_rival', v_partido.sistema_rival,
      'estadisticas', v_partido.estadisticas,
      'problemas_detectados', null,
      'acciones_siguiente_semana', null,
      'notas_adicionales', null,
      'token_publico', null,
      'created_at', v_partido.created_at,
      'updated_at', v_partido.updated_at
    ),
    'equipo_nombre', (select nombre from equipos where id = v_partido.equipo_id),
    'cuerpo_tecnico', (select to_jsonb(cuerpo_tecnico) from equipos where id = v_partido.equipo_id),
    'eventos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', e.id,
        'equipo_id', e.equipo_id,
        'partido_id', e.partido_id,
        'sesion_id', null,
        'jugador_id', e.jugador_id,
        'equipo_origen', e.equipo_origen,
        'tipo', e.tipo,
        'resultado', e.resultado,
        'zona', e.zona,
        'origen', e.origen,
        'es_penalti', e.es_penalti,
        'color_tarjeta', e.color_tarjeta,
        'minuto', e.minuto,
        'segundo', e.segundo,
        'oficial', e.oficial,
        'creado_en', e.creado_en
      )), '[]'::jsonb)
      from eventos e
      where e.partido_id = v_partido.id
    ),
    'jugadores', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', j.id,
        'equipo_id', j.equipo_id,
        'nombre', j.nombre,
        'año_nacimiento', null,
        'dorsal', j.dorsal,
        'altura_cm', null,
        'peso_kg', null,
        'puesto', j.puesto,
        'puestos_secundarios', '[]'::jsonb,
        'nivel_actual', null,
        'fortalezas', null,
        'aspectos_a_mejorar', null,
        'objetivo_individual', null,
        'ficha_oficial_url', null,
        'notas_adicionales', null,
        'created_at', j.created_at,
        'updated_at', j.updated_at
      )), '[]'::jsonb)
      from jugadores j
      join asistencia a on a.jugador_id = j.id
      where a.partido_id = v_partido.id and a.presente = true
    )
  ) into v_resultado;

  return v_resultado;
end;
$$;

-- Mismos permisos que en 0031: anon (visitante sin cuenta) y authenticated.
revoke all on function obtener_partido_compartido(uuid) from public;
grant execute on function obtener_partido_compartido(uuid) to anon, authenticated;
