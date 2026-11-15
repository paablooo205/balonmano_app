import { supabase } from "@/lib/supabaseClient";
import { traerTodo } from "@/lib/paginar";
import { normalizarEventos } from "@/lib/partidoStats";
import {
  aplicarPendientes,
  encolarOperacion,
  esErrorDeRed,
  guardarCache,
  leerCache,
  obtenerCola,
  sinColumnaAusente,
} from "@/lib/offline/queue";
import type { Database, EventosRow } from "@/types/database";

export { normalizarEventos } from "@/lib/partidoStats";

type EventoInsert = Database["public"]["Tables"]["eventos"]["Insert"];

/** Carga todos los eventos del equipo (mismo patrón que PartidoPage.tsx para
 * `partidos`: red primero, caché si falla, cola pendiente fusionada encima).
 * Paginado: un equipo supera las 1000 filas que PostgREST devuelve por
 * respuesta en ~10 partidos. */
export async function cargarEventosEquipo(equipoId: string): Promise<EventosRow[]> {
  return (await cargarEventosEquipoConEstado(equipoId)).eventos;
}

/** Como `cargarEventosEquipo`, pero dice si de verdad se cargaron: `cargados`
 * es false si falló la red y no había caché (una lista vacía entonces no
 * significa "sin acciones"). */
export async function cargarEventosEquipoConEstado(equipoId: string): Promise<{ eventos: EventosRow[]; cargados: boolean }> {
  const { data } = await traerTodo<EventosRow>((desde, hasta) =>
    supabase.from("eventos").select("*").eq("equipo_id", equipoId).order("id").range(desde, hasta),
  );
  const cache = data ? null : await leerCache<EventosRow>("eventos", equipoId);
  const base = data ?? cache ?? [];
  if (data) void guardarCache("eventos", equipoId, data);
  const cola = await obtenerCola();
  return { eventos: normalizarEventos(aplicarPendientes("eventos", base, cola)), cargados: data != null || cache != null };
}

/** Indexa una lista de eventos por partido_id, para pintar/leer por partido sin volver a consultar. */
export function agruparPorPartido(eventos: EventosRow[]): Map<string, EventosRow[]> {
  const mapa = new Map<string, EventosRow[]>();
  for (const e of eventos) {
    if (!e.partido_id) continue;
    const arr = mapa.get(e.partido_id);
    if (arr) arr.push(e);
    else mapa.set(e.partido_id, [e]);
  }
  return mapa;
}

/** Inserta un evento (tiro/pérdida/exclusión), con la misma cola offline que
 * el resto de escrituras en vivo (ver ContadoresEnVivo.tsx `persistirEstadisticas`). */
export async function registrarEvento(datos: EventoInsert): Promise<EventosRow> {
  const fila: EventosRow = {
    id: datos.id ?? crypto.randomUUID(),
    equipo_id: datos.equipo_id,
    partido_id: datos.partido_id ?? null,
    sesion_id: datos.sesion_id ?? null,
    jugador_id: datos.jugador_id ?? null,
    equipo_origen: datos.equipo_origen,
    tipo: datos.tipo,
    resultado: datos.resultado ?? null,
    zona: datos.zona ?? null,
    origen: datos.origen ?? null,
    es_penalti: datos.es_penalti ?? false,
    color_tarjeta: datos.color_tarjeta ?? null,
    minuto: datos.minuto ?? null,
    segundo: datos.segundo ?? null,
    oficial: datos.oficial ?? null,
    // Respeta el `creado_en` del estado local si viene (ContadoresEnVivo lo
    // pone al crear la fila): si no, la fila guardada difería unos ms de la
    // pintada y el orden de la cronología podía cambiar al recargar.
    creado_en: datos.creado_en ?? new Date().toISOString(),
  };
  if (!navigator.onLine) {
    await encolarOperacion({ tabla: "eventos", tipo: "insert", rowId: fila.id, payload: fila });
    return fila;
  }
  let { error, status } = await supabase.from("eventos").insert(fila);
  // Base sin `segundo` (0035) u `oficial` (0037): se reintenta sin la
  // columna que falte, para no perder nunca la acción (ver `sinColumnaAusente`).
  let reducida: Record<string, unknown> = fila;
  for (let intento = 0; error && intento < 2; intento++) {
    const siguiente = sinColumnaAusente(reducida, error);
    if (!siguiente) break;
    reducida = siguiente;
    ({ error, status } = await supabase.from("eventos").insert(reducida as EventoInsert));
  }
  if (error && esErrorDeRed(status)) {
    await encolarOperacion({ tabla: "eventos", tipo: "insert", rowId: fila.id, payload: fila });
  } else if (error) {
    console.error(`[eventos] no se pudo insertar el evento ${fila.id} (${fila.tipo}):`, error);
  }
  return fila;
}

/** Borra un evento (usado por "deshacer"), con la misma cola offline. */
export async function borrarEvento(id: string): Promise<void> {
  if (!navigator.onLine) {
    await encolarOperacion({ tabla: "eventos", tipo: "delete", rowId: id });
    return;
  }
  const { error, status } = await supabase.from("eventos").delete().eq("id", id);
  if (error && esErrorDeRed(status)) {
    await encolarOperacion({ tabla: "eventos", tipo: "delete", rowId: id });
  } else if (error) {
    console.error(`[eventos] no se pudo borrar el evento ${id}:`, error);
  }
}
