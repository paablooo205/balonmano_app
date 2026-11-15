import { useMemo } from "react";
import { useContextoTemporada } from "@/hooks/useContextoTemporada";
import { analizarFicha } from "@/lib/analitica/ficha";
import type { EventosRow, JugadoresRow, PartidosRow } from "@/types/database";
import { ETIQUETA_SECCION } from "./estilo";
import { SeccionAtaque } from "./SeccionAtaque";
import { SeccionDesarrollo } from "./SeccionDesarrollo";

/** Secciones nuevas de la ficha ("Desarrollo del partido" y "Ataque"). Solo
 * en desarrollo por ahora: FichaTecnica las carga con `import.meta.env.DEV`. */
export default function AnalisisFicha({
  partido,
  eventos,
  jugadores,
}: {
  partido: PartidosRow;
  eventos: EventosRow[];
  jugadores: JugadoresRow[];
}) {
  const contexto = useContextoTemporada(partido.equipo_id, true);
  const analisis = useMemo(() => (contexto ? analizarFicha(partido, eventos, contexto) : null), [partido, eventos, contexto]);

  if (!analisis) {
    return (
      <div aria-busy="true">
        <div className={ETIQUETA_SECCION}>Desarrollo del partido</div>
        <div className="card-surface p-4 text-[13px] text-[var(--color-text-muted)]">Cargando la temporada para comparar…</div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <SeccionDesarrollo desarrollo={analisis.desarrollo} />
      <SeccionAtaque ataque={analisis.ataque} jugadores={jugadores} />
    </div>
  );
}
