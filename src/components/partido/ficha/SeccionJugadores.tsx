import { ChevronRight } from "lucide-react";
import type { FilaImpacto } from "@/lib/analitica/fichaDetalle";
import { conSigno, deCadaDiez, redondear, detalleDesenlace, lineaAccion, type TonoComparacion } from "@/lib/analitica/textos";
import { mmss, type TiempoJugado } from "@/lib/analitica/tiempo";
import type { Metrica } from "@/lib/analitica/tipos";
import type { JugadoresRow } from "@/types/database";
import { COLOR_TONO, ETIQUETA_SECCION } from "./estilo";
import { useEquipos } from "./equipos";
import { nombresDe } from "./nombres";
import { porteriaFicha } from "./porteriaFicha";
import { ChipCerteza, ChipTono } from "./Piezas";

type Linea = { tono: TonoComparacion; texto: string };

function lineas(f: FilaImpacto): Linea[] {
  const out: Linea[] = [];
  if (f.perdidas > 0) {
    const l = f.trasPerdidas ? lineaAccion("perdidas", f.trasPerdidas) : null;
    out.push({
      tono: f.trasPerdidas && f.trasPerdidas.gol > 0 ? "malo" : "igual",
      texto: l ? `${l.cuantas}: ${l.detalle}` : `${f.perdidas} ${f.perdidas === 1 ? "pérdida" : "pérdidas"}`,
    });
  }
  if (f.robos > 0) {
    const l = f.trasRobos ? lineaAccion("robos", f.trasRobos) : null;
    out.push({
      tono: f.trasRobos && f.trasRobos.gol > 0 ? "bueno" : "igual",
      texto: l ? `${l.cuantas}: ${l.detalle}` : `${f.robos} ${f.robos === 1 ? "robo" : "robos"}`,
    });
  }
  if (f.trasFallos && f.trasFallos.contra > 0) {
    const n = f.trasFallos.contra;
    out.push({ tono: "malo", texto: `${n} ${n === 1 ? "tiro fallado acabó" : "tiros fallados acabaron"} en gol suyo a la contra` });
  }
  if (f.portero?.trasParadas && f.portero.trasParadas.total > 0) {
    const p = f.portero.trasParadas;
    out.push({ tono: p.gol > 0 ? "bueno" : "igual", texto: `De sus paradas, ${detalleDesenlace(p, "nuestro", true)}` });
  }
  if (f.exclusiones > 0) out.push({ tono: "atencion", texto: `${f.exclusiones} ${f.exclusiones === 1 ? "exclusión" : "exclusiones"}` });
  if (f.masMenos.disponible) {
    const v = f.masMenos.valor;
    out.push({ tono: v > 0 ? "bueno" : v < 0 ? "malo" : "igual", texto: `En pista: ${conSigno(v)} en el marcador` });
  }
  return out;
}

function Tarjeta({
  f,
  jugador,
  tiempo,
  onSeleccionar,
}: {
  f: FilaImpacto;
  jugador: JugadoresRow | undefined;
  /** "47:32" jugados (null si no hay registro de cambios o no jugó). */
  tiempo: string | null;
  onSeleccionar: (j: JugadoresRow) => void;
}) {
  const p = f.portero;
  const { t } = useEquipos();
  const ls = lineas(f).map((l) => ({ ...l, texto: t(l.texto) }));
  const nombre = jugador?.nombre ?? "Jugador";
  const cuerpo = (
    <>
      <div className="flex items-center gap-2">
        <span className="stat-number w-6 shrink-0 text-right text-[18px] text-[var(--color-text-muted)]">{jugador?.dorsal ?? "–"}</span>
        <span className="min-w-0 flex-1 text-[15px] font-semibold leading-tight [overflow-wrap:anywhere] text-[var(--color-ink)]">
          {nombre}
          {tiempo && <span className="ml-1.5 whitespace-nowrap text-[12px] font-semibold text-[var(--color-text-muted)]">{tiempo}</span>}
        </span>
        <span className="shrink-0 text-right text-[11px] font-semibold leading-none text-[var(--color-text-muted)]">
          saldo{" "}
          <span className="stat-number text-[18px]" style={{ color: redondear(f.impacto) === 0 ? "var(--color-text-muted)" : COLOR_TONO[f.impacto > 0 ? "bueno" : "malo"] }}>
            {conSigno(f.impacto)}
          </span>
        </span>
        {jugador && <ChevronRight size={18} aria-hidden className="shrink-0 text-[var(--color-text-faint)] transition-transform group-hover:translate-x-0.5" />}
      </div>

      {p ? (
        (() => {
          const t = porteriaFicha(p.evitados);
          return (
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="stat-number text-[34px] leading-[0.9] text-[var(--color-ink)]">
                {p.paradas}
                <span className="text-[var(--color-text-muted)]">/{p.tirosAPuerta}</span>
              </span>
              <span className="text-[13px] font-semibold text-[var(--color-ink)]">
                paradas en juego{p.sieteRecibidos > 0 ? ` · 7 m: ${p.sieteParados} de ${p.sieteRecibidos}` : ""}
              </span>
              <ChipTono tono={t.tono}>{t.tono === "igual" ? "lo esperado" : `${t.valor} ${t.linea}`}</ChipTono>
            </div>
          );
        })()
      ) : f.tiros === 0 ? (
        <p className="text-[13px] text-[var(--color-text-muted)]">Sin tiros en este partido</p>
      ) : (
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="stat-number text-[34px] leading-[0.9]" style={{ color: f.tono === "igual" ? "var(--color-ink)" : COLOR_TONO[f.tono] }}>
            {f.goles}
          </span>
          <span className="text-[13px] font-semibold text-[var(--color-ink)]">
            {f.goles === 1 ? "gol" : "goles"} de {f.tiros} {f.tiros === 1 ? "tiro" : "tiros"}
          </span>
          {f.tiros > 0 &&
            f.normalAcierto != null && (
              <>
                <ChipTono tono={f.tono}>
                  {f.tono === "igual"
                    ? f.conHistorial
                      ? "como suele"
                      : "como suele el equipo"
                    : `${f.conHistorial ? "suele marcar" : "el equipo suele marcar"} ${deCadaDiez(f.normalAcierto)} de cada 10`}
                </ChipTono>
                {f.certeza && <ChipCerteza certeza={f.certeza} />}
              </>
            )}
        </div>
      )}

      {ls.length > 0 && (
        <ul className="flex flex-col gap-1 border-t border-[var(--color-border)] pt-2">
          {ls.map((l, i) => (
            <li key={i} className="flex items-baseline gap-2 text-[13px] leading-snug text-[var(--color-ink)]">
              <span
                aria-hidden
                className="h-2 w-2 shrink-0 translate-y-[-1px] rounded-full"
                style={{ backgroundColor: l.tono === "igual" ? "#c9c5bd" : COLOR_TONO[l.tono] }}
              />
              <span className="min-w-0">{l.texto}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
  const clase = "flex min-w-0 flex-col gap-2.5 rounded-[12px] border border-[var(--color-border)] bg-white p-3.5 text-left";
  return jugador ? (
    <button
      type="button"
      onClick={() => onSeleccionar(jugador)}
      className={`${clase} group transition-colors hover:border-[#cfcac2] hover:bg-[var(--color-card-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]`}
      aria-label={`${nombre}: ver su ficha del partido`}
    >
      {cuerpo}
    </button>
  ) : (
    <div className={clase}>{cuerpo}</div>
  );
}

/** "Jugadores": impacto de cada uno (goles frente a su normal, qué costaron
 * sus pérdidas y qué dieron sus robos, +/− en pista). Tocar abre su ficha. */
export function SeccionJugadores({
  filas,
  tiempos,
  jugadores,
  onSeleccionar,
}: {
  filas: FilaImpacto[];
  tiempos: Metrica<Map<string, TiempoJugado>>;
  jugadores: JugadoresRow[];
  onSeleccionar: (j: JugadoresRow) => void;
}) {
  const nombres = nombresDe(jugadores);
  const visibles = filas.filter((f) => nombres.jugador(f.jugadorId));
  if (visibles.length === 0) return null;
  return (
    <section aria-labelledby="ficha-jugadores" className="scroll-mt-4">
      <h2 id="ficha-jugadores" tabIndex={-1} className={ETIQUETA_SECCION}>
        ¿Quién marcó la diferencia?
      </h2>
      <div className="card-surface flex flex-col gap-3 p-3 md:p-5">
        <p className="px-1 text-[13px] leading-snug text-[var(--color-text-muted)]">
          Ordenados por su saldo en goles: lo que marcó por encima de su acierto de siempre, más los goles tras sus robos, menos los goles
          suyos tras sus pérdidas y las contras tras sus fallos (porteros: goles parados de más). Toca una tarjeta para ver su ficha.
        </p>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {visibles.map((f) => (
            <Tarjeta
              key={f.jugadorId}
              f={f}
              jugador={nombres.jugador(f.jugadorId)}
              tiempo={tiempos.disponible && tiempos.valor.has(f.jugadorId) ? mmss(tiempos.valor.get(f.jugadorId)!.totalSeg) : null}
              onSeleccionar={onSeleccionar}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
