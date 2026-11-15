import type { ReactNode } from "react";
import type { AnalisisConsecuencias, BloqueAccion, SieteEnlazado, Valoracion } from "@/lib/analitica/consecuencias";
import { valorar } from "@/lib/analitica/consecuencias";
import type { Referencia } from "@/lib/analitica/referencias";
import type { Metrica } from "@/lib/analitica/tipos";
import {
  deCadaDiez, fraseNormal, lineaAccion, minutoDe, textoSiete, titularConsecuencias,
} from "@/lib/analitica/textos";
import type { JugadoresRow } from "@/types/database";
import { BarraDesenlaces, type Segmento } from "./BarraDesenlaces";
import { COLOR_TONO, ETIQUETA_SECCION, SUBTITULO, TITULAR } from "./estilo";
import { ChipEquipo, useEquipos } from "./equipos";
import { nombresDe, type Nombres } from "./nombres";
import { ChipCerteza, ChipTono, SinCortarMarcadores, SinDatos } from "./Piezas";

type TipoBloque = "perdidas" | "robos" | "paradas" | "fallos";
/** De quién es el gol en que acaba la posesión: "suyo" (malo) o "nuestro" (bueno). */
const DE: Record<TipoBloque, "suyo" | "nuestro"> = { perdidas: "suyo", robos: "nuestro", paradas: "nuestro", fallos: "suyo" };
const COLOR_GOL = { suyo: "var(--color-accent)", nuestro: "var(--color-success)" } as const;
const COLOR_GOL_TARDE = {
  suyo: "color-mix(in srgb, var(--color-accent) 38%, white)",
  nuestro: "color-mix(in srgb, var(--color-success) 34%, white)",
} as const;
const MAX_FILAS_JUGADOR = 5;

/** "3 goles de Bidasoa" / "1 gol de Coras": el equipo por su nombre, no "suyo/nuestro". */
const goles = (n: number, de: "suyo" | "nuestro", e: { n: string; r: string }) => `${n} ${n === 1 ? "gol" : "goles"} de ${de === "suyo" ? e.r : e.n}`;

/** Tramos de la barra, en palabras: a la contra, más tarde, sin gol... */
function segmentos(b: BloqueAccion, de: "suyo" | "nuestro", e: { n: string; r: string }): Segmento[] {
  return [
    { clave: "contra", n: b.contra, texto: `${goles(b.contra, de, e)} a la contra`, fondo: COLOR_GOL[de], tinta: "white" },
    { clave: "tarde", n: b.gol - b.contra, texto: `${goles(b.gol - b.contra, de, e)} más tarde`, fondo: COLOR_GOL_TARDE[de], tinta: "var(--color-ink)" },
    { clave: "sin", n: b.tiro + b.perdida, texto: `${b.tiro + b.perdida} sin gol`, fondo: "#dcd8d1", tinta: "var(--color-ink)" },
    { clave: "fin", n: b.finParte, texto: `${b.finParte} fin de parte`, fondo: "#eeebe6", tinta: "var(--color-text-muted)" },
    { clave: "sindato", n: b.sinDato, texto: `${b.sinDato} sin dato`, fondo: "#eeebe6", tinta: "var(--color-text-muted)" },
  ];
}

const FRASE: Record<TipoBloque, (n: number) => string> = {
  perdidas: (n) => `de ${n} ${n === 1 ? "pérdida acabó" : "pérdidas acabaron"} en gol suyo`,
  robos: (n) => `de ${n} ${n === 1 ? "robo acabó" : "robos acabaron"} en gol nuestro`,
  paradas: (n) => `de ${n} ${n === 1 ? "parada acabó" : "paradas acabaron"} en gol nuestro`,
  fallos: (n) => `de ${n} ${n === 1 ? "tiro fallado acabó" : "tiros fallados acabaron"} en gol suyo a la contra`,
};

const NINGUNO: Record<TipoBloque, string> = {
  perdidas: "Sin pérdidas en este partido.",
  robos: "Sin robos en este partido.",
  paradas: "Sin paradas en este partido.",
  fallos: "Sin tiros fallados en este partido.",
};

/** "normal 8 de cada 10" para los 7 m (cifra corta y clara). */
function ChipNormal({ v, normal }: { v: Valoracion; normal: number }) {
  if (v.n === 0) return null;
  return (
    <>
      <ChipTono tono={v.tono}>{v.tono === "igual" ? "como siempre" : deCadaDiez(normal) === 0 ? "normal: casi nunca" : `normal ${deCadaDiez(normal)} de cada 10`}</ChipTono>
      {v.certeza && <ChipCerteza certeza={v.certeza} />}
    </>
  );
}

/** Lista por jugador (máx. 5 + "y N más"): impacto a la derecha y los
 * minutos de las acciones que acabaron en gol. */
function PorJugador({ tipo, b, nombres }: { tipo: TipoBloque; b: BloqueAccion; nombres: Nombres }) {
  const { t } = useEquipos();
  const de = DE[tipo];
  const filas = b.porJugador.slice(0, MAX_FILAS_JUGADOR);
  const resto = b.porJugador.length - filas.length;
  const restoSinGol = b.porJugador.slice(MAX_FILAS_JUGADOR).every((f) => (tipo === "fallos" ? f.contra : f.gol) === 0);
  return (
    <ul className="divide-y divide-[var(--color-border)]">
      {filas.map((f) => {
        const l = lineaAccion(tipo, f);
        const dorsal = nombres.dorsal(f.jugadorId);
        const impacto = tipo === "fallos" ? f.contra : f.gol;
        const suyas = b.acciones.filter((c) => c.jugadorId === f.jugadorId);
        // Paradas: el mismo conjunto que la tarjeta del portero (en juego + 7 m), dicho explícitamente.
        const siete = tipo === "paradas" ? suyas.filter((c) => c.evento.es_penalti).length : 0;
        const alcance = tipo === "paradas" ? ` (${f.total - siete} en juego${siete > 0 ? `, ${siete} en 7 m` : ""})` : "";
        const minutos = suyas
          .filter((c) => (tipo === "fallos" ? c.contra : c.desenlace === "gol") && c.evento.segundo != null)
          .map((c) => minutoDe(c.evento.segundo!))
          .sort((x, y) => x - y);
        return (
          <li key={f.jugadorId ?? "sin"} className="grid grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-x-2.5 py-2">
            <span className="stat-number text-right text-[16px] text-[var(--color-text-muted)]">{dorsal ?? "–"}</span>
            <span className="min-w-0 text-[13px] leading-snug text-[var(--color-text-muted)]">
              <b className="font-semibold text-[var(--color-ink)]">{nombres.nombre(f.jugadorId) || "Sin asignar"}</b> · {l.cuantas}
              {alcance}
              <span className="block">
                {t(l.detalle)}
                {minutos.length > 0 && ` (min ${minutos.join(", ")})`}
              </span>
            </span>
            <span
              className="stat-number min-w-[2.2rem] text-right text-[22px] leading-none"
              style={{ color: impacto === 0 ? "var(--color-text-faint)" : COLOR_GOL[de] }}
              aria-label={`${impacto} ${impacto === 1 ? "gol" : "goles"} ${de}`}
            >
              {impacto === 0 ? "0" : de === "suyo" ? `−${impacto}` : `+${impacto}`}
            </span>
          </li>
        );
      })}
      {resto > 0 && (
        <li className="py-2 pl-[2.375rem] text-[13px] text-[var(--color-text-muted)]">
          y {resto} más{restoSinGol ? ", sin goles de por medio" : ""}
        </li>
      )}
    </ul>
  );
}

function BloqueAcciones({
  tipo,
  titulo,
  b,
  v,
  normal,
  nombres,
  nota,
  sinNormal,
}: {
  tipo: TipoBloque;
  titulo: string;
  b: BloqueAccion;
  v: Valoracion;
  normal: Referencia;
  nombres: Nombres;
  nota?: string;
  /** Por qué este partido no se compara con lo normal (en lugar de la frase de lo normal). */
  sinNormal?: string;
}) {
  const de = DE[tipo];
  const k = tipo === "fallos" ? b.contra : b.gol;
  const eq = useEquipos();
  const segs = segmentos(b, de, eq);
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <h3 className={SUBTITULO}>{titulo}</h3>
      {b.total === 0 ? (
        <SinDatos>{NINGUNO[tipo]}</SinDatos>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="stat-number text-[44px] leading-[0.9]" style={{ color: v.tono === "igual" ? "var(--color-ink)" : COLOR_TONO[v.tono] }}>
              {k}
            </span>
            <span className="min-w-0 text-[15px] font-semibold text-[var(--color-ink)]">{eq.t(FRASE[tipo](b.total))}</span>
          </div>
          {sinNormal ? (
            <p className="-mt-1 text-[13px] leading-snug text-[var(--color-text-muted)]">No se compara con lo normal: {sinNormal.charAt(0).toLowerCase() + sinNormal.slice(1)}.</p>
          ) : v.n > 0 && (
            <p className="-mt-1 text-[13px] leading-snug text-[var(--color-text-muted)]">
              {eq.t(fraseNormal(tipo, normal.valor, v.tono))}. {v.certeza && <ChipCerteza certeza={v.certeza} />}
            </p>
          )}
          {nota && <p className="-mt-1 text-[13px] leading-snug text-[var(--color-text-muted)]">{eq.t(nota)}</p>}
          <BarraDesenlaces segmentos={segs} descripcion={segs.filter((s) => s.n > 0).map((s) => s.texto).join(", ")} />
          <PorJugador tipo={tipo} b={b} nombres={nombres} />
        </>
      )}
    </div>
  );
}

function FilaLista({ quien, minuto, derecha }: { quien: string; minuto: string | null; derecha: ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2">
      <span className="min-w-0 text-[13px] leading-snug text-[var(--color-ink)]">
        {quien}
        {minuto && <span className="text-[var(--color-text-muted)]"> · {minuto}</span>}
      </span>
      {derecha}
    </li>
  );
}

function SieteMetros({ siete, normales, nombres }: { siete: Metrica<SieteEnlazado[]>; normales: AnalisisConsecuencias["normales"]; nombres: Nombres }) {
  const eq = useEquipos();
  const nombre = (id: string) => nombres.nombre(id);
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <h3 className={SUBTITULO}>7 metros cometidos y provocados → qué pasó</h3>
      {!siete.disponible ? (
        <SinDatos>{siete.motivo}.</SinDatos>
      ) : siete.valor.length === 0 ? (
        <SinDatos>No se apuntó ningún 7 metros cometido ni provocado.</SinDatos>
      ) : (
        <div className="grid grid-cols-1 gap-x-8 gap-y-4 md:grid-cols-2">
          {(["siete_cometido", "siete_provocado"] as const).map((tipo) => {
            const xs = siete.valor.filter((s) => s.tipo === tipo);
            const enlazados = xs.filter((s) => s.resultado != null);
            const goles = enlazados.filter((s) => s.resultado === "gol").length;
            const cometido = tipo === "siete_cometido";
            const normal = cometido ? normales.sieteCometido.valor : normales.sieteProvocado.valor;
            const v = valorar(goles, enlazados.length, normal, !cometido);
            return (
              <div key={tipo} className="flex min-w-0 flex-col gap-1.5">
                {xs.length === 0 ? (
                  <SinDatos>{cometido ? "No cometimos ningún 7 metros." : "No provocamos ningún 7 metros."}</SinDatos>
                ) : (
                  <>
                    {/* Quién lanza esos 7 m: el rival (los que cometemos) o nosotros (los que provocamos). */}
                    <span className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--color-text-muted)]">
                      <ChipEquipo equipo={cometido ? "rival" : "propio"} /> los tira
                    </span>
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <span className="stat-number text-[34px] leading-[0.9]" style={{ color: v.tono === "igual" ? "var(--color-ink)" : COLOR_TONO[v.tono] }}>
                        {goles}
                      </span>
                      <span className="text-[14px] font-semibold text-[var(--color-ink)]">
                        {cometido ? `${goles === 1 ? "gol" : "goles"} de ${eq.r} en ${xs.length} 7 m que cometió ${eq.n}` : `${goles === 1 ? "gol" : "goles"} de ${eq.n} en ${xs.length} 7 m provocados`}
                      </span>
                      <ChipNormal v={v} normal={normal} />
                    </div>
                    <ul className="divide-y divide-[var(--color-border)]">
                      {xs.map((s, i) => {
                        const t = textoSiete(s, nombre);
                        return <FilaLista key={i} quien={t.quien} minuto={t.minuto} derecha={<ChipTono tono={t.tono}>{eq.t(t.desenlace)}</ChipTono>} />;
                      })}
                    </ul>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** "Qué supuso cada acción": cada pérdida, robo, parada y tiro fallado
 * seguido hasta el final de la posesión que abrió; exclusiones con su
 * parcial; 7 m con su lanzamiento. Pura pintura del motor. */
export function SeccionConsecuencias({ consecuencias, jugadores }: { consecuencias: Metrica<AnalisisConsecuencias>; jugadores: JugadoresRow[] }) {
  const nombres = nombresDe(jugadores);
  return (
    <section aria-labelledby="ficha-consecuencias" className="scroll-mt-4">
      <h2 id="ficha-consecuencias" tabIndex={-1} className={ETIQUETA_SECCION}>
        ¿Qué nos dieron y qué nos costaron las acciones?
      </h2>
      <div className="card-surface flex flex-col gap-5 p-4 md:p-6">
        {!consecuencias.disponible ? (
          <SinDatos>{consecuencias.motivo}.</SinDatos>
        ) : (
          <Contenido c={consecuencias.valor} nombres={nombres} />
        )}
      </div>
    </section>
  );
}

function Contenido({ c, nombres }: { c: AnalisisConsecuencias; nombres: Nombres }) {
  const eq = useEquipos();
  const { normales, valoracion } = c;
  const separador = "flex min-w-0 flex-col gap-3 border-t border-[var(--color-border)] pt-4";
  return (
    <>
      <p className={TITULAR}>
        <SinCortarMarcadores texto={titularConsecuencias(c, (id) => nombres.nombre(id))} />
      </p>
      <p className="-mt-2 text-[13px] leading-snug text-[var(--color-text-muted)]">
        Cada acción se sigue hasta que acaba la posesión que abre: si termina en gol, cuenta aunque tarde; "a la contra" es en 10 segundos o menos.
      </p>

      <BloqueAcciones
        tipo="perdidas"
        titulo={`Pérdidas → qué hizo ${eq.r} con el balón`}
        b={c.perdidas}
        v={valoracion.perdidas}
        normal={normales.perdidas}
        nombres={nombres}
        sinNormal={c.notas.perdidas}
      />

      <div className={`${separador} md:grid md:grid-cols-2 md:gap-x-8`}>
        <BloqueAcciones tipo="robos" titulo="Robos → qué hicimos con el balón" b={c.robos} v={valoracion.robos} normal={normales.robos} nombres={nombres} />
        <BloqueAcciones
          tipo="paradas"
          titulo="Paradas → qué hicimos con el balón"
          b={c.paradas}
          v={valoracion.paradas}
          normal={normales.paradas}
          nombres={nombres}
        />
      </div>

      <div className={separador}>
        <BloqueAcciones
          tipo="fallos"
          titulo="Tiros fallados → ¿nos pillaron a la contra?"
          b={c.fallos}
          v={valoracion.fallos}
          normal={normales.fallosContra}
          nombres={nombres}
          sinNormal={c.notas.fallos}
          nota="Un gol suyo solo cuenta si llegó en la posesión que empezó con ese fallo, sin otro ataque nuestro en medio."
        />
      </div>

      <div className={separador}>
        <SieteMetros siete={c.siete} normales={normales} nombres={nombres} />
      </div>
    </>
  );
}
