import { useMemo, useState } from "react";
import { useContextoTemporada } from "@/hooks/useContextoTemporada";
import { paraLaSemana, tresClaves } from "@/lib/analitica/conclusiones";
import { analizarFicha } from "@/lib/analitica/ficha";
import { analizarJugador } from "@/lib/analitica/jugador";
import { nombrar, nombresEquipos } from "@/lib/analitica/textos";
import type { EventosRow, JugadoresRow, PartidosRow } from "@/types/database";
import { ETIQUETA_SECCION } from "./estilo";
import { ProveedorEquipos } from "./equipos";
import { nombresDe } from "./nombres";
import { PanelJugadorFicha } from "./PanelJugadorFicha";
import { SeccionAtaque } from "./SeccionAtaque";
import { SeccionConsecuencias } from "./SeccionConsecuencias";
import { SeccionJugadores } from "./SeccionJugadores";
import { SeccionPartido } from "./SeccionPartido";
import { SeccionPorterias } from "./SeccionPorterias";
import { SeccionResumen } from "./SeccionResumen";
import { SeccionSanciones } from "./SeccionSanciones";
import { SeccionSemana } from "./SeccionSemana";

/** La ficha nueva, contada de arriba abajo: lo que hay que saber, cómo fue,
 * cómo atacamos, qué supusieron las acciones, porterías, sanciones, quién
 * marcó la diferencia y qué trabajar. FichaTecnica la carga para el cuerpo
 * técnico (no en la ficha compartida) y deja de pintar los gráficos antiguos
 * a los que sustituye. */
export default function AnalisisFicha({
  partido,
  eventos,
  jugadores,
  nombreEquipo,
}: {
  partido: PartidosRow;
  eventos: EventosRow[];
  jugadores: JugadoresRow[];
  /** Nombre de nuestro equipo (el del rival sale del partido). */
  nombreEquipo: string;
}) {
  // El panel de jugador nuevo vive aquí: necesita el análisis y la temporada.
  const [jugadorPanel, setJugadorPanel] = useState<JugadoresRow | null>(null);
  const contexto = useContextoTemporada(partido.equipo_id, true);
  // Todo el análisis se calcula una vez por partido/temporada.
  const analisis = useMemo(() => (contexto ? analizarFicha(partido, eventos, contexto) : null), [partido, eventos, contexto]);
  const equipos = useMemo(() => nombresEquipos(nombreEquipo, partido.rival), [nombreEquipo, partido.rival]);
  const conclusiones = useMemo(() => {
    if (!analisis) return null;
    const nombres = nombresDe(jugadores);
    const nombre = (id: string) => nombres.nombre(id);
    // "Nuestro/suyo" pasan a ser los nombres de los equipos.
    const conNombres = <T extends { texto: string; accion: string | null }>(c: T): T => ({ ...c, texto: nombrar(c.texto, equipos), accion: c.accion && nombrar(c.accion, equipos) });
    return { claves: tresClaves(analisis, nombre).map(conNombres), semana: paraLaSemana(analisis, nombre).map(conNombres) };
  }, [analisis, jugadores, equipos]);

  const panel = useMemo(
    () => (jugadorPanel && analisis && contexto ? analizarJugador(analisis, jugadorPanel.id, partido, eventos, contexto) : null),
    [jugadorPanel, analisis, contexto, partido, eventos],
  );

  if (!analisis || !conclusiones) {
    return (
      <div aria-busy="true">
        <div className={ETIQUETA_SECCION}>Lo que hay que saber</div>
        <div className="card-surface min-h-[320px] p-4 text-[13px] text-[var(--color-text-muted)]">Cargando la temporada para comparar…</div>
      </div>
    );
  }
  return (
    <ProveedorEquipos value={equipos}>
    <div className="flex flex-col gap-6 md:gap-8">
      <SeccionResumen golesFavor={analisis.golesFavor} golesContra={analisis.golesContra} factores={analisis.factores} claves={conclusiones.claves} />
      <SeccionPartido desarrollo={analisis.desarrollo} marcador={analisis.marcador} sanciones={analisis.sanciones} consecuencias={analisis.consecuencias} jugadores={jugadores} />
      <SeccionAtaque ataque={analisis.ataque} jugadores={jugadores} />
      <SeccionConsecuencias consecuencias={analisis.consecuencias} jugadores={jugadores} />
      <SeccionPorterias porterias={analisis.porterias} jugadores={jugadores} />
      <SeccionSanciones sanciones={analisis.sanciones} jugadores={jugadores} duracionSeg={analisis.desarrollo.duracionTotalSeg} />
      <SeccionJugadores filas={analisis.jugadores} tiempos={analisis.tiempos} jugadores={jugadores} onSeleccionar={setJugadorPanel} />
      <SeccionSemana tareas={conclusiones.semana} />
      {jugadorPanel && panel && <PanelJugadorFicha j={panel} jugador={jugadorPanel} onCerrar={() => setJugadorPanel(null)} />}
    </div>
    </ProveedorEquipos>
  );
}
