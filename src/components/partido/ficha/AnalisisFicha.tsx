import { useMemo, useState } from "react";
import { useContextoTemporada } from "@/hooks/useContextoTemporada";
import { paraLaSemana, tresClaves } from "@/lib/analitica/conclusiones";
import { analizarFicha, SIN_RESULTADO_COMPLETO } from "@/lib/analitica/ficha";
import { analizarJugador } from "@/lib/analitica/jugador";
import { nombrar, nombresEquipos } from "@/lib/analitica/textos";
import type { EventosRow, JugadoresRow, PartidosRow } from "@/types/database";
import { AvisoSinAcciones } from "./AvisoSinAcciones";
import { ETIQUETA_SECCION } from "./estilo";
import { ProveedorEquipos } from "./equipos";
import { nombresDe } from "./nombres";
import { MenuFicha } from "./MenuFicha";
import { PanelJugadorFicha } from "./PanelJugadorFicha";
import { SeccionAtaque } from "./SeccionAtaque";
import { SeccionConsecuencias } from "./SeccionConsecuencias";
import { SeccionJugadores } from "./SeccionJugadores";
import { SeccionPartido } from "./SeccionPartido";
import { SeccionPorterias } from "./SeccionPorterias";
import { SeccionResumen } from "./SeccionResumen";
import { SeccionSanciones } from "./SeccionSanciones";
import { SeccionSemana } from "./SeccionSemana";
import { SeccionTiro } from "./SeccionTiro";

/** La ficha nueva, contada de arriba abajo: lo que hay que saber, cómo fue,
 * cómo atacamos, cómo tiramos (informe de tiro filtrable por jugador), qué supusieron las acciones, porterías, sanciones, quién
 * marcó la diferencia y qué trabajar. FichaTecnica la carga para el cuerpo
 * técnico con sesión cuando el partido tiene acciones registradas (no en la
 * ficha compartida) y deja de pintar los gráficos antiguos a los que sustituye. */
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
  // Error al cargar o ningún otro partido: "lo normal" sale de los valores fijos de referencia.
  const sinTemporada = !!contexto && !contexto.partidos.some((p) => p.id !== partido.id);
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

  // FichaTecnica no la carga sin acciones; por si acaso, nunca un análisis de la nada.
  if (eventos.length === 0) return <AvisoSinAcciones />;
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
      <MenuFicha />
      {sinTemporada && (
        <p role="note" className="-mb-3 text-[12px] leading-snug text-[var(--color-text-muted)] md:-mb-5">
          Sin temporada para comparar: se usan valores de referencia.
        </p>
      )}
      <SeccionResumen resultado={analisis.resultado} factores={analisis.factores} claves={conclusiones.claves} />
      <SeccionPartido resultado={analisis.resultado} desarrollo={analisis.desarrollo} marcador={analisis.marcador} sanciones={analisis.sanciones} consecuencias={analisis.consecuencias} jugadores={jugadores} />
      <SeccionAtaque ataque={analisis.ataque} jugadores={jugadores} />
      <SeccionTiro
        tiros={analisis.tiro.partido}
        temporada={analisis.tiro.temporada}
        jugadores={jugadores}
        incompleto={analisis.resultado.discrepancia === SIN_RESULTADO_COMPLETO}
        onSeleccionar={setJugadorPanel}
      />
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
