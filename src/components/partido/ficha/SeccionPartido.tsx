import { useState } from "react";
import type { AnalisisConsecuencias } from "@/lib/analitica/consecuencias";
import type { DesarrolloFicha } from "@/lib/analitica/ficha";
import type { ResumenMarcador, ResumenSanciones } from "@/lib/analitica/marcador";
import { fraseGolesTrasPerdida, fraseMovimientos, movimientosMarcador, type Movimiento } from "@/lib/analitica/movimientos";
import { capitalizar, conSigno, minutoDe, porcentaje, queMomento, titularMarcador, titularSanciones } from "@/lib/analitica/textos";
import type { Metrica } from "@/lib/analitica/tipos";
import type { JugadoresRow } from "@/types/database";
import { COLOR_TONO, ETIQUETA_SECCION, SUBTITULO, TITULAR } from "./estilo";
import { claveGol, claveMovimiento, type GolTrasAccion, type ModoMarcador } from "./capasMarcador";
import { GraficoMarcador } from "./GraficoMarcador";
import { nombresDe } from "./nombres";
import { SinCortarMarcadores, SinDatos } from "./Piezas";
import { ListasDesarrollo } from "./SeccionDesarrollo";

const MODOS: { clave: ModoMarcador; texto: string }[] = [
  { clave: "resumen", texto: "Resumen" },
  { clave: "exclusiones", texto: "Exclusiones" },
  { clave: "tm", texto: "Tiempos muertos" },
  { clave: "perdidas", texto: "Pérdidas que acabaron en gol" },
];
const TITULO_LISTA: Record<ModoMarcador, string> = {
  resumen: "Lo que más movió el marcador",
  exclusiones: "Cada exclusión y el marcador en sus 2 minutos",
  tm: "Cada tiempo muerto: 5 minutos antes → 5 después",
  perdidas: "Goles suyos tras una pérdida o un tiro fallado nuestro",
};
const MAX_FILAS = 5;

type Fila = { clave: string; cifra: string; tono: keyof typeof COLOR_TONO; texto: string };

/** "¿Cómo fue el partido?": la diferencia de goles con una sola capa a la vez
 * (resumen, exclusiones, tiempos muertos o goles tras pérdidas), la lista de
 * esa capa (tocar una fila la señala en el gráfico) y las sequías. */
export function SeccionPartido({
  desarrollo,
  marcador: m,
  sanciones,
  consecuencias,
  jugadores,
}: {
  desarrollo: DesarrolloFicha;
  marcador: Metrica<ResumenMarcador>;
  sanciones: ResumenSanciones;
  consecuencias: Metrica<AnalisisConsecuencias>;
  jugadores: JugadoresRow[];
}) {
  const [modo, setModo] = useState<ModoMarcador>("resumen");
  const [resaltado, setResaltado] = useState<string | null>(null);
  const [verTodas, setVerTodas] = useState(false);
  const nombres = nombresDe(jugadores);
  const nombre = (id: string) => nombres.nombre(id);
  const p = desarrollo.probabilidad;
  const momento = p.disponible ? p.valor.momentoClave : null;
  const pMomento = momento && p.disponible ? p.valor.serie.find((x) => x.segundo === momento.segundo)?.pGanar : undefined;
  const titular = desarrollo.titular ?? (m.disponible ? titularMarcador(m.valor) : null);

  const parciales = desarrollo.parciales.disponible ? desarrollo.parciales.valor : [];
  const efectos = desarrollo.efectoTiemposMuertos.disponible ? desarrollo.efectoTiemposMuertos.valor : [];
  const movimientos = movimientosMarcador({ sanciones: sanciones.sanciones.filter((s) => s.dosMinutos), tiemposMuertos: efectos, parciales }, nombre);
  const golesTrasPerdida: GolTrasAccion[] = consecuencias.disponible
    ? [
        ...consecuencias.valor.perdidas.acciones.map((c) => ({ c, tipo: "perdida" as const })),
        ...consecuencias.valor.fallos.acciones.map((c) => ({ c, tipo: "fallo" as const })),
      ]
        .filter(({ c }) => c.desenlace === "gol" && c.segundoFin != null)
        .map(({ c, tipo }) => ({ segundo: c.segundoFin!, jugadorId: c.jugadorId, segundoAccion: c.evento.segundo, tipo }))
        .sort((a, b) => a.segundo - b.segundo)
    : [];

  const deModo = (tipo: Movimiento["tipo"]) => movimientos.filter((x) => x.tipo === tipo);
  const frase =
    modo === "resumen"
      ? fraseMovimientos(movimientos, 3)
      : modo === "exclusiones"
        ? titularSanciones(sanciones)
        : modo === "tm"
          ? (fraseMovimientos(deModo("tiempo_muerto"), 2) ?? "Ningún tiempo muerto cambió el marcador")
          : (fraseGolesTrasPerdida(golesTrasPerdida, nombre) ?? "Ninguna pérdida ni tiro fallado nuestro acabó en gol suyo");

  const filaMov = (x: Movimiento): Fila => ({ clave: claveMovimiento(x), cifra: conSigno(x.impacto), tono: x.tono, texto: capitalizar(x.texto) });
  const filas: Fila[] =
    modo === "resumen"
      ? movimientos.filter((x) => x.impacto !== 0).map(filaMov)
      : modo === "exclusiones"
        ? deModo("exclusion").map(filaMov)
        : modo === "tm"
          ? deModo("tiempo_muerto").map(filaMov)
          : golesTrasPerdida.map((g, i) => {
              const quien = nombre(g.jugadorId ?? "") || "sin asignar";
              const que = g.tipo === "perdida" ? `Pérdida de ${quien}` : `Tiro fallado de ${quien}`;
              return {
                clave: claveGol(g, i),
                cifra: `${minutoDe(g.segundo)}'`,
                tono: "malo",
                texto: `${que}${g.segundoAccion != null ? ` (min ${minutoDe(g.segundoAccion)})` : ""} → gol suyo`,
              };
            });

  return (
    <section aria-labelledby="ficha-partido" className="scroll-mt-4">
      <h2 id="ficha-partido" tabIndex={-1} className={ETIQUETA_SECCION}>
        ¿Cómo fue el partido?
      </h2>
      <div className="card-surface flex flex-col gap-4 p-4 md:p-6">
        {titular && (
          <p className={TITULAR}>
            <SinCortarMarcadores texto={titular} />
          </p>
        )}
        {!m.disponible ? (
          <SinDatos>{m.motivo}.</SinDatos>
        ) : (
          <>
            <p className="-mt-1 text-[15px] leading-snug text-[var(--color-text-muted)]">
              <SinCortarMarcadores texto={`${titularMarcador(m.valor)}.`} />
              {momento && pMomento != null && (
                <>
                  {" "}
                  En el momento clave (min {momento.minuto}, {queMomento(momento)}) la probabilidad de ganar pasó del {porcentaje(pMomento - momento.delta)} al{" "}
                  {porcentaje(pMomento)}.
                </>
              )}
            </p>

            <div className="flex flex-col gap-3">
              <div
                role="radiogroup"
                aria-label="Qué ver en el gráfico"
                className="flex flex-wrap gap-1 self-start rounded-[12px] border border-[var(--color-border)] bg-[var(--color-card-hover)] p-1"
              >
                {MODOS.map((o) => {
                  const on = modo === o.clave;
                  return (
                    <button
                      key={o.clave}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => {
                        setModo(o.clave);
                        setResaltado(null);
                        setVerTodas(false);
                      }}
                      className={`rounded-[9px] px-3 py-1.5 text-[12px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-accent)] ${
                        on ? "bg-[var(--color-ink)] text-white" : "text-[var(--color-text-muted)] hover:text-[var(--color-ink)]"
                      }`}
                    >
                      {o.texto}
                    </button>
                  );
                })}
              </div>
              <p className="min-h-[1.4em] text-[15px] font-semibold leading-snug text-[var(--color-ink)]" aria-live="polite">
                <SinCortarMarcadores texto={`${frase}.`} />
              </p>
              <GraficoMarcador r={m.valor} modo={modo} movimientos={movimientos} golesTrasPerdida={golesTrasPerdida} resaltado={resaltado} nombres={nombres} />
            </div>
          </>
        )}

        <div className="grid grid-cols-1 gap-x-8 gap-y-5 border-t border-[var(--color-border)] pt-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="flex min-w-0 flex-col gap-2">
            <h3 className={SUBTITULO}>{TITULO_LISTA[modo]}</h3>
            {filas.length === 0 ? (
              <p className="py-2 text-[13px] text-[var(--color-text-muted)]">Nada que destacar.</p>
            ) : (
              <ul>
                {filas.slice(0, verTodas ? filas.length : MAX_FILAS).map((f) => {
                  const on = resaltado === f.clave;
                  return (
                    <li key={f.clave} className="border-b border-[var(--color-border)] last:border-b-0">
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => setResaltado(on ? null : f.clave)}
                        className={`flex w-full items-baseline gap-3 rounded-[8px] px-1 py-2 text-left transition-colors hover:bg-[var(--color-card-hover)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] ${on ? "bg-[var(--color-card-hover)]" : ""}`}
                      >
                        <span className="stat-number w-[2.6rem] shrink-0 text-[22px] leading-none" style={{ color: COLOR_TONO[f.tono] }}>
                          {f.cifra}
                        </span>
                        <span className={`min-w-0 text-[13px] leading-snug text-[var(--color-ink)] ${on ? "font-semibold" : ""}`}>
                          <SinCortarMarcadores texto={f.texto} />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {filas.length > MAX_FILAS && (
              <button
                type="button"
                onClick={() => setVerTodas((v) => !v)}
                className="self-start rounded-[8px] px-1 py-1 text-[13px] font-semibold text-[var(--color-ink)] underline underline-offset-2 hover:text-[var(--color-accent)]"
              >
                {verTodas ? "Ver menos" : `Ver las ${filas.length}`}
              </button>
            )}
            <p className="text-[11px] text-[var(--color-text-muted)]">Toca una fila para señalarla en el gráfico.</p>
          </div>
          <ListasDesarrollo desarrollo={desarrollo} soloSequias />
        </div>
      </div>
    </section>
  );
}
