import { BloqueTiro } from "@/components/partido/BloqueTiro";
import {
  accionesDeJugador,
  BOTONES_TARJETA,
  distribucionPorZona,
  eficaciaConDetalle,
  esPortero,
  perdidas,
  porcentajeParadas,
  robos,
  esTiroRivalAPuerta,
} from "@/lib/partidoStats";
import type { EventosRow, JugadoresRow } from "@/types/database";

/**
 * Mini-desglose de un jugador en un ámbito de eventos ya acotado (un
 * partido, o toda la temporada de ese jugador): eficacia y zonas de tiro
 * (juego abierto/7m separados), más pérdidas/robos. Si el jugador es
 * portero, los dos bloques muestran paradas sobre los tiros del rival que
 * le llegaron, no sus tiros propios (casi inexistentes) — mismo criterio
 * que `FichaTecnica.tsx`. Sin chrome de pantalla propio — lo envuelven
 * `PanelJugadorPartido` (modal) y la ficha técnica de jugador (embebido en
 * la página), para no mantener dos copias del mismo desglose.
 */
export function DesgloseJugadorPartido({ jugador, eventos }: { jugador: JugadoresRow; eventos: EventosRow[] }) {
  // Sin los 2' de un oficial que cumpla él: no son sanción suya.
  const propios = accionesDeJugador(eventos, jugador.id);
  const portero = esPortero(jugador.puesto);
  const equipoOrigenRelevante = portero ? "rival" : "propio";
  const resultadoAcierto = portero ? "parado" : "gol";

  // Portero: solo tiros que llegan a puerta (gol/parada); un "fuera" del rival no es un tiro afrontado.
  const esTiroRelevante = (e: EventosRow) =>
    portero ? esTiroRivalAPuerta(e) : e.tipo === "tiro" && e.equipo_origen === equipoOrigenRelevante;
  const tirosJuego = propios.filter((e) => esTiroRelevante(e) && !e.es_penalti);
  const tirosPenalti = propios.filter((e) => esTiroRelevante(e) && e.es_penalti);
  const zonasJuego = distribucionPorZona(tirosJuego);
  const zonasPenalti = distribucionPorZona(tirosPenalti);
  const aciertosZonasJuego = distribucionPorZona(tirosJuego.filter((e) => e.resultado === resultadoAcierto));
  const aciertosZonasPenalti = distribucionPorZona(tirosPenalti.filter((e) => e.resultado === resultadoAcierto));

  const detalleJuego = portero
    ? porcentajeParadas(propios, { soloPenalti: false })
    : eficaciaConDetalle(propios, { soloPenalti: false });
  const detallePenalti = portero
    ? porcentajeParadas(propios, { soloPenalti: true })
    : eficaciaConDetalle(propios, { soloPenalti: true });

  const etiquetaAcierto = portero ? "paradas" : "goles";
  const misTarjetas = propios.filter((e) => e.tipo === "tarjeta");

  return (
    <div>
      <div className="mb-3 flex gap-4 text-xs text-[var(--color-text-muted)]">
        <span>
          <span className="stat-number text-[var(--color-ink)]">{perdidas(propios)}</span> pérdidas
        </span>
        <span>
          <span className="stat-number text-[var(--color-ink)]">{robos(propios)}</span> robos
        </span>
      </div>
      {misTarjetas.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {misTarjetas.map((t) => {
            const boton = BOTONES_TARJETA.find((b) => b.color === t.color_tarjeta);
            return (
              <span
                key={t.id}
                className="flex items-center gap-1 rounded-full bg-[var(--color-card-hover)] px-2 py-0.5 text-xs text-[var(--color-text)]"
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: boton?.hex ?? "var(--color-text-faint)" }} />
                {boton?.label ?? "Tarjeta"}
                {t.minuto !== null && ` · ${t.minuto}'`}
              </span>
            );
          })}
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <BloqueTiro
          titulo="Juego abierto"
          detalle={detalleJuego}
          zonas={zonasJuego}
          total={tirosJuego.length}
          aciertosPorZona={aciertosZonasJuego}
          etiquetaAcierto={etiquetaAcierto}
        />
        <BloqueTiro
          titulo="7 metros"
          detalle={detallePenalti}
          zonas={zonasPenalti}
          total={tirosPenalti.length}
          aciertosPorZona={aciertosZonasPenalti}
          etiquetaAcierto={etiquetaAcierto}
        />
      </div>
    </div>
  );
}
