import { useState } from "react";
import { marcadorEn, type ResumenMarcador } from "@/lib/analitica/marcador";
import type { Movimiento } from "@/lib/analitica/movimientos";
import { conSigno, marcador, minutoDe } from "@/lib/analitica/textos";
import { COLOR_TONO, RELLENO_EXCL_PROPIA, RELLENO_EXCL_RIVAL } from "./estilo";
import { anchoTexto, useAncho } from "./medidas";
import { claveGol, claveMovimiento, type GolTrasAccion, type ModoMarcador } from "./capasMarcador";
import type { Nombres } from "./nombres";

const VERDE = "var(--color-success)";
const ROJO = "var(--color-accent)";
const IZQ = 30;
const DER = 10;
const INF = 26;
const HUECO_SUP = 22;
const HUECO_INF = 26;
const FILA_ROTULOS = 26;

/** Rótulo de un movimiento según el modo y el ancho. */
function trozos(m: Movimiento, modo: ModoMarcador, estrecho: boolean): { pre: string; cifra: string } {
  if (modo === "tm" && m.antes) {
    const tm = m.equipo === "propio" ? "TM" : "TM suyo";
    return { pre: estrecho ? `${tm} → ` : `${tm} · ${m.antes} → `, cifra: m.rotulo.cifra };
  }
  return { pre: estrecho ? m.rotulo.textoEstrecho : m.rotulo.texto, cifra: m.rotulo.cifra };
}

/** Diferencia de goles minuto a minuto (verde ganando, rojo perdiendo) con UNA
 * capa a la vez: resumen (los 3 hechos que más movieron el marcador),
 * exclusiones, tiempos muertos o goles suyos tras pérdidas/fallos nuestros.
 * Una sola fila de rótulos; si dos chocan, se queda el de más goles. */
export function GraficoMarcador({
  r,
  modo,
  movimientos,
  golesTrasPerdida,
  resaltado,
  nombres,
}: {
  r: ResumenMarcador;
  modo: ModoMarcador;
  movimientos: Movimiento[];
  golesTrasPerdida: GolTrasAccion[];
  resaltado: string | null;
  nombres: Nombres;
}) {
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const [lectura, setLectura] = useState<number | null>(null);
  const [punto, setPunto] = useState<string | null>(null);
  const W = ancho ?? 0;
  const estrecho = W > 0 && W < 500;
  const { serie, duracionSeg: dur, maxVentaja, maxDesventaja } = r;
  const x = (s: number) => IZQ + (Math.min(s, dur) / dur) * (W - IZQ - DER);

  // ── Qué se marca en cada modo.
  const visibles =
    modo === "resumen"
      ? movimientos.filter((m) => m.impacto !== 0).slice(0, 3)
      : modo === "exclusiones"
        ? movimientos.filter((m) => m.tipo === "exclusion")
        : modo === "tm"
          ? movimientos.filter((m) => m.tipo === "tiempo_muerto")
          : [];

  // ── Una fila de rótulos: por orden de goles movidos; el que choca, fuera.
  const colocados: { m: Movimiento; cx: number; izq: number; w: number; pre: string; cifra: string }[] = [];
  if (W > 0) {
    for (const m of [...visibles].sort((a, b) => Math.abs(b.impacto) - Math.abs(a.impacto))) {
      const t = trozos(m, modo, estrecho);
      const w = anchoTexto(t.pre + t.cifra);
      const cx = x((m.desde + m.hasta) / 2);
      // Centrado sobre su marca; si choca, alineado a un lado o al otro de la raya.
      const libre = (izq: number) => !colocados.some((c) => izq < c.izq + c.w + 10 && c.izq < izq + w + 10);
      const izq = [cx - w / 2, cx - 6, cx - w + 6].map((v) => Math.max(IZQ, Math.min(v, W - DER - w))).find(libre);
      if (izq == null) continue;
      colocados.push({ m, cx, izq, w, ...t });
    }
  }

  // La fila de arriba lleva los rótulos (o, en "pérdidas", el detalle del punto tocado).
  const sup = FILA_ROTULOS + 8;
  const altoArea = W >= 640 ? 230 : 200;
  const H = sup + altoArea + INF;
  const yMax = Math.max(1, maxVentaja.dif);
  const yMin = Math.min(-1, maxDesventaja.dif);
  const y = (d: number) => sup + HUECO_SUP + ((yMax - d) / (yMax - yMin)) * (altoArea - HUECO_SUP - HUECO_INF);
  const y0 = y(0);

  let linea = `M${x(0)},${y(serie[0].dif)}`;
  serie.forEach((_, i) => {
    const hasta = i + 1 < serie.length ? serie[i + 1].segundo : dur;
    linea += ` H${x(hasta)}`;
    if (i + 1 < serie.length) linea += ` V${y(serie[i + 1].dif)}`;
  });
  const area = `${linea} V${y0} H${x(0)} Z`;
  const parte = dur / 2;
  const marcas = [0, dur / 4, parte, (3 * dur) / 4, dur];
  const ancla = (px: number) => (px < IZQ + 50 ? "start" : px > W - 50 ? "end" : "middle");

  const leer = (clientX: number, el: SVGSVGElement) => {
    const b = el.getBoundingClientRect();
    const s = ((clientX - b.left - IZQ) / (W - IZQ - DER)) * dur;
    setLectura(s < 0 || s > dur ? null : s);
  };
  const enLectura = lectura != null ? marcadorEn(serie, lectura) : null;

  const golActivo = modo === "perdidas" ? (punto ?? resaltado) : null;
  const golInfo = (() => {
    const i = golesTrasPerdida.findIndex((g, k) => claveGol(g, k) === golActivo);
    if (i < 0) return null;
    const g = golesTrasPerdida[i];
    const quien = nombres.nombre(g.jugadorId) || "sin asignar";
    const dorsal = nombres.dorsal(g.jugadorId);
    return {
      g,
      texto: `min ${minutoDe(g.segundo)} · ${dorsal != null ? `#${dorsal} ` : ""}${quien} · tras ${g.tipo === "perdida" ? "pérdida" : "tiro fallado"}`,
    };
  })();

  return (
    <div ref={ref} className="relative w-full" style={{ height: W > 0 ? H : 290 }}>
      {W > 120 && (
        <svg
          width={W}
          height={H}
          role="img"
          aria-label={`Diferencia de goles a lo largo del partido. Mayor ventaja ${conSigno(maxVentaja.dif)}, mayor desventaja ${conSigno(maxDesventaja.dif)}.`}
          className="touch-pan-y select-none"
          onPointerMove={(e) => modo !== "perdidas" && leer(e.clientX, e.currentTarget)}
          onPointerDown={(e) => modo !== "perdidas" && leer(e.clientX, e.currentTarget)}
          onPointerLeave={() => {
            setLectura(null);
            setPunto(null);
          }}
        >
          <defs>
            <clipPath id="marcador-arriba">
              <rect x={0} y={0} width={W} height={y0} />
            </clipPath>
            <clipPath id="marcador-abajo">
              <rect x={0} y={y0} width={W} height={H - y0} />
            </clipPath>
          </defs>

          {/* Exclusiones: solo las franjas de los 2′ (nuestras rojas, suyas ámbar). */}
          {modo === "exclusiones" &&
            visibles.map((m) => {
              const activo = resaltado === claveMovimiento(m);
              return (
                <rect
                  key={claveMovimiento(m)}
                  x={x(m.desde)}
                  y={sup}
                  width={Math.max(3, x(m.hasta) - x(m.desde))}
                  height={altoArea}
                  fill={m.equipo === "propio" ? RELLENO_EXCL_PROPIA : RELLENO_EXCL_RIVAL}
                  stroke={activo ? "var(--color-ink)" : "none"}
                  strokeWidth={1.5}
                />
              );
            })}

          <path d={area} fill={VERDE} fillOpacity={0.16} clipPath="url(#marcador-arriba)" />
          <path d={area} fill={ROJO} fillOpacity={0.13} clipPath="url(#marcador-abajo)" />
          <line x1={x(parte)} x2={x(parte)} y1={sup} y2={H - INF} stroke="#cfcac2" strokeDasharray="3 3" />
          <line x1={IZQ} x2={W - DER} y1={y0} y2={y0} stroke="#b9b4ab" />

          {/* Tiempos muertos: solo sus rayas punteadas. */}
          {modo === "tm" &&
            visibles.map((m) => {
              const activo = resaltado === claveMovimiento(m);
              return (
                <line
                  key={claveMovimiento(m)}
                  x1={x(m.segundo)}
                  x2={x(m.segundo)}
                  y1={sup}
                  y2={H - INF}
                  stroke={m.equipo === "propio" ? "var(--color-ink)" : "#9a9aa2"}
                  strokeOpacity={activo ? 0.9 : 0.55}
                  strokeWidth={activo ? 2 : 1}
                  strokeDasharray="2 3"
                />
              );
            })}

          <path d={linea} fill="none" stroke="var(--color-ink)" strokeWidth={2} strokeLinejoin="round" />

          {/* Fila única de rótulos con su raya corta hasta el área. */}
          {colocados.map((c) => {
            const activo = resaltado === claveMovimiento(c.m);
            return (
              <g key={claveMovimiento(c.m)}>
                <line x1={c.cx} x2={c.cx} y1={FILA_ROTULOS - 6} y2={sup + 4} stroke={activo ? "var(--color-ink)" : "#b9b4ab"} strokeWidth={activo ? 2 : 1} />
                <text x={c.izq} y={FILA_ROTULOS - 10} className={`text-[12px] ${activo ? "font-bold" : "font-semibold"}`}>
                  <tspan fill="var(--color-ink)">{c.pre}</tspan>
                  <tspan fill={c.m.tono === "igual" ? "var(--color-text-muted)" : COLOR_TONO[c.m.tono]} className="font-bold">
                    {c.cifra}
                  </tspan>
                </text>
              </g>
            );
          })}

          {[yMax, 0, yMin].map((d) => (
            <text key={d} x={IZQ - 6} y={y(d) + 4} textAnchor="end" className="fill-[var(--color-text-muted)] text-[11px]">
              {conSigno(d)}
            </text>
          ))}
          {marcas.map((s, i) => (
            <text key={s} x={x(s)} y={H - 7} textAnchor={i === 0 ? "start" : i === marcas.length - 1 ? "end" : "middle"} className="fill-[var(--color-text-muted)] text-[11px]">
              {s === parte ? `${Math.round(s / 60)}' descanso` : `${Math.round(s / 60)}'`}
            </text>
          ))}

          {/* Resumen: mayor ventaja y desventaja, discretas. */}
          {modo === "resumen" &&
            [
              maxVentaja.dif > 0 ? { s: maxVentaja.segundo, d: maxVentaja.dif, arriba: true } : null,
              maxDesventaja.dif < 0 ? { s: maxDesventaja.segundo, d: maxDesventaja.dif, arriba: false } : null,
            ]
              .filter((e): e is { s: number; d: number; arriba: boolean } => e !== null)
              .map((e) => (
                <g key={`x${e.s}`}>
                  <circle cx={x(e.s)} cy={y(e.d)} r={3.5} fill="#8a8a92" />
                  <text x={x(e.s)} y={e.arriba ? y(e.d) - 9 : y(e.d) + 18} textAnchor={ancla(x(e.s))} className="fill-[var(--color-text-muted)] text-[11px] font-semibold">
                    {conSigno(e.d)} · min {minutoDe(e.s)}
                  </text>
                </g>
              ))}

          {/* Goles suyos tras pérdida o fallo nuestro: puntos pequeños; el detalle, al tocar. */}
          {modo === "perdidas" &&
            golesTrasPerdida.map((g, i) => {
              const k = claveGol(g, i);
              const d = marcadorEn(serie, g.segundo).dif;
              const activo = golActivo === k;
              return (
                <g key={k} onPointerEnter={() => setPunto(k)} onPointerDown={() => setPunto(k)} className="cursor-pointer">
                  <circle cx={x(g.segundo)} cy={y(d)} r={12} fill="transparent" />
                  <circle cx={x(g.segundo)} cy={y(d)} r={activo ? 6.5 : 4.5} fill={ROJO} stroke="white" strokeWidth={2} />
                </g>
              );
            })}
          {lectura != null && modo !== "perdidas" && <line x1={x(lectura)} x2={x(lectura)} y1={sup} y2={H - INF} stroke="var(--color-ink)" strokeOpacity={0.3} />}
        </svg>
      )}
      {lectura != null && enLectura && modo !== "perdidas" && (
        <div
          className="pointer-events-none absolute whitespace-nowrap rounded-[8px] bg-[var(--color-ink)] px-2 py-1 text-[12px] font-semibold text-white"
          style={{ top: sup + 2, left: Math.min(Math.max(0, x(lectura) - 50), W - 110) }}
        >
          min {minutoDe(lectura)} · {marcador(enLectura.favor, enLectura.contra)}
        </div>
      )}
      {golInfo && (
        <div
          role="status"
          className="pointer-events-none absolute whitespace-nowrap rounded-[8px] bg-[var(--color-ink)] px-2 py-1 text-[12px] font-semibold text-white"
          style={{ top: 0, left: Math.min(Math.max(0, x(golInfo.g.segundo) - 90), Math.max(0, W - anchoTexto(golInfo.texto) - 20)) }}
        >
          {golInfo.texto}
        </div>
      )}
    </div>
  );
}
