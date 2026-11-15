import { useMemo } from "react";
import { useContextoTemporada } from "@/hooks/useContextoTemporada";
import { analizarFicha } from "@/lib/analitica/ficha";
import type { EventosRow, JugadoresRow, PartidosRow } from "@/types/database";
import { ETIQUETA_SECCION } from "./estilo";
import { SeccionAtaque } from "./SeccionAtaque";
import { SeccionConsecuencias } from "./SeccionConsecuencias";
import { SeccionDesarrollo } from "./SeccionDesarrollo";
import { SeccionJugadores } from "./SeccionJugadores";
import { SeccionMarcador } from "./SeccionMarcador";
import { SeccionPorterias } from "./SeccionPorterias";
import { SeccionSanciones } from "./SeccionSanciones";

/** Secciones nuevas de la ficha (desarrollo, ataque, qué supuso cada acción,
 * porterías y jugadores). Solo en desarrollo por ahora: FichaTecnica las
 * carga con `import.meta.env.DEV` y, entonces, deja de pintar los gráficos
 * antiguos a los que sustituyen. */
export default function AnalisisFicha({
  partido,
  eventos,
  jugadores,
  onSeleccionarJugador,
}: {
  partido: PartidosRow;
  eventos: EventosRow[];
  jugadores: JugadoresRow[];
  onSeleccionarJugador: (j: JugadoresRow) => void;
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
      <SeccionConsecuencias consecuencias={analisis.consecuencias} jugadores={jugadores} />
      <SeccionPorterias porterias={analisis.porterias} jugadores={jugadores} />
      <SeccionJugadores filas={analisis.jugadores} jugadores={jugadores} onSeleccionar={onSeleccionarJugador} />
      <SeccionMarcador marcador={analisis.marcador} />
      <SeccionSanciones sanciones={analisis.sanciones} jugadores={jugadores} duracionSeg={analisis.desarrollo.duracionTotalSeg} />
    </div>
  );
}
