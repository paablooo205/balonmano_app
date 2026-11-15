import { useEffect, useState } from "react";
import type { ContextoTemporada } from "@/lib/analitica";
import { agruparPorPartido, cargarEventosEquipo } from "@/lib/eventos";
import { guardarCache, leerCache } from "@/lib/offline/queue";
import { supabase } from "@/lib/supabaseClient";
import type { PartidosRow } from "@/types/database";

/** Partidos y eventos del equipo para las referencias y modelos de la
 * analítica en vivo. Red primero y caché offline si falla (mismo patrón que
 * `useCalendarData`). Solo carga con `activo` (tablet). Sin datos, contexto
 * vacío: el motor cae a sus referencias fijas. */
export function useContextoTemporada(equipoId: string, activo: boolean): ContextoTemporada | null {
  const [contexto, setContexto] = useState<ContextoTemporada | null>(null);

  useEffect(() => {
    if (!activo) return;
    let cancelado = false;
    const cargar = async () => {
      const { data } = await supabase.from("partidos").select("*").eq("equipo_id", equipoId);
      const partidos = (data as PartidosRow[] | null) ?? (await leerCache<PartidosRow>("partidos", equipoId)) ?? [];
      if (data) void guardarCache("partidos", equipoId, data);
      const eventos = await cargarEventosEquipo(equipoId);
      if (!cancelado) setContexto({ partidos, eventosPorPartido: agruparPorPartido(eventos) });
    };
    cargar().catch(() => {
      if (!cancelado) setContexto({ partidos: [], eventosPorPartido: new Map() });
    });
    return () => {
      cancelado = true;
    };
  }, [equipoId, activo]);

  return contexto;
}
