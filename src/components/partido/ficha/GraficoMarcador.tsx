import { useState } from "react";
import { marcadorEn, type ResumenMarcador } from "@/lib/analitica/marcador";
import type { Movimiento } from "@/lib/analitica/movimientos";
import { conSigno, marcador, minutoDe } from "@/lib/analitica/textos";
import { claveMovimiento, type ModoMarcador } from "./capasMarcador";
import { useEquipos } from "./equipos";
import { COLOR_TONO } from "./estilo";
import { anchoTexto, useAncho } from "./medidas";

const VERDE = "var(--color-success)";
const ROJO = "var(--color-accent)";
const GRIS = "#8a8a92";
const IZQ = 30;
const DER = 10;
const INF = 26;
const HUECO_SUP = 22;
const HUECO_INF = 26;
const FILA_ROTULOS = 28;
const FUENTE_CHIP = "700 11px Archivo, system-ui, sans-serif";

/** Texto del rótulo según el modo y el ancho (el equipo va en su chip). */
function trozos(m: Movimiento, modo: ModoMarcador, estrecho: boolean): { pre: string; cifra: string } {
  if (modo === "tm" && m.antes) return { pre: estrecho ? "TM → " : `TM · ${m.antes} → `, cifra: m.rotulo.cifra };
  return { pre: estrecho ? m.rotulo.textoEstrecho : m.rotulo.texto, cifra: m.rotulo.cifra };
}

/** Diferencia de goles minuto a minuto (verde ganando, rojo perdiendo) con UNA
 * capa a la vez: resumen (los 3 hechos que más movieron el marcador),
 * exclusiones o tiempos muertos. Cada rótulo empieza con el chip de su
 * equipo; lo nuestro, macizo; lo del rival, rayado o gris. Una sola fila de
 * rótulos; si dos chocan, se queda el de más goles. */
export function GraficoMarcador({
  r,
  modo,
  movimientos,
  resaltado,
}: {
  r: ResumenMarcador;
  modo: ModoMarcador;
  movimientos: Movimiento[];
  resaltado: string | null;
}) {
  const equipos = useEquipos();
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const [lectura, setLectura] = useState<number | null>(null);
  const W = ancho ?? 0;
  const estrecho = W > 0 && W < 500;
  const { serie, duracionSeg: dur, maxVentaja, maxDesventaja } = r;
  const x = (s: number) => IZQ + (Math.min(s, dur) / dur) * (W - IZQ - DER);

  const visibles =
    modo === "resumen"
      ? movimientos.filter((m) => m.impacto !== 0).slice(0, 3)
      : movimientos.filter((m) => m.tipo === (modo === "exclusiones" ? "exclusion" : "tiempo_muerto"));

  // ── Una fila de rótulos [chip equipo] texto cifra; el que choca, fuera.
  const colocados: { m: Movimiento; cx: number; izq: number; w: number; wChip: number; chip: string; pre: string; cifra: string }[] = [];
  if (W > 0) {
    for (const m of [...visibles].sort((a, b) => Math.abs(b.impacto) - Math.abs(a.impacto))) {
      const t = trozos(m, modo, estrecho);
      const chip = equipos.corto(m.equipo);
      const wChip = anchoTexto(chip, FUENTE_CHIP) + 10;
      const w = wChip + 5 + anchoTexto(t.pre + t.cifra);
      const cx = x((m.desde + m.hasta) / 2);
      const libre = (izq: number) => !colocados.some((c) => izq < c.izq + c.w + 10 && c.izq < izq + w + 10);
      const izq = [cx - w / 2, cx - 6, cx - w + 6].map((v) => Math.max(IZQ, Math.min(v, W - DER - w))).find(libre);
      if (izq == null) continue;
      colocados.push({ m, cx, izq, w, wChip, chip, ...t });
    }
  }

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

  return (
    <div ref={ref} className="relative w-full" style={{ height: W > 0 ? H : 290 }}>
      {W > 120 && (
        <svg
          width={W}
          height={H}
          role="img"
          aria-label={`Diferencia de goles a lo largo del partido. Mayor ventaja ${conSigno(maxVentaja.dif)}, mayor desventaja ${conSigno(maxDesventaja.dif)}.`}
          className="touch-pan-y select-none"
          onPointerMove={(e) => leer(e.clientX, e.currentTarget)}
          onPointerDown={(e) => leer(e.clientX, e.currentTarget)}
          onPointerLeave={() => setLectura(null)}
        >
          <defs>
            <clipPath id="marcador-arriba">
              <rect x={0} y={0} width={W} height={y0} />
            </clipPath>
            <clipPath id="marcador-abajo">
              <rect x={0} y={y0} width={W} height={H - y0} />
            </clipPath>
            {/* Lo del rival, rayado en gris. */}
            <pattern id="marcador-rayado" patternUnits="userSpaceOnUse" width={6} height={6} patternTransform="rotate(45)">
              <line x1={0} y1={0} x2={0} y2={6} stroke={GRIS} strokeOpacity={0.45} strokeWidth={2.2} />
            </pattern>
          </defs>

          {/* Exclusiones: franja maciza suave si es nuestra, rayada si es del rival. */}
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
                  fill={m.equipo === "propio" ? "rgba(17, 17, 20, 0.1)" : "url(#marcador-rayado)"}
                  stroke={activo ? "var(--color-ink)" : "none"}
                  strokeWidth={1.5}
                />
              );
            })}

          <path d={area} fill={VERDE} fillOpacity={0.16} clipPath="url(#marcador-arriba)" />
          <path d={area} fill={ROJO} fillOpacity={0.13} clipPath="url(#marcador-abajo)" />
          <line x1={x(parte)} x2={x(parte)} y1={sup} y2={H - INF} stroke="#cfcac2" strokeDasharray="3 3" />
          <line x1={IZQ} x2={W - DER} y1={y0} y2={y0} stroke="#b9b4ab" />

          {/* Tiempos muertos: nuestros en raya continua de tinta, del rival en gris discontinua. */}
          {modo === "tm" &&
            visibles.map((m) => {
              const activo = resaltado === claveMovimiento(m);
              const nuestro = m.equipo === "propio";
              return (
                <line
                  key={claveMovimiento(m)}
                  x1={x(m.segundo)}
                  x2={x(m.segundo)}
                  y1={sup}
                  y2={H - INF}
                  stroke={nuestro ? "var(--color-ink)" : GRIS}
                  strokeOpacity={activo ? 0.95 : nuestro ? 0.6 : 0.8}
                  strokeWidth={activo ? 2.5 : 1.5}
                  strokeDasharray={nuestro ? undefined : "4 4"}
                />
              );
            })}

          <path d={linea} fill="none" stroke="var(--color-ink)" strokeWidth={2} strokeLinejoin="round" />

          {/* Fila única de rótulos: [chip del equipo] texto cifra, con su raya hasta el área. */}
          {colocados.map((c) => {
            const activo = resaltado === claveMovimiento(c.m);
            const nuestro = c.m.equipo === "propio";
            const base = FILA_ROTULOS - 10;
            return (
              <g key={claveMovimiento(c.m)}>
                <line
                  x1={c.cx}
                  x2={c.cx}
                  y1={FILA_ROTULOS - 4}
                  y2={sup + 4}
                  stroke={activo ? "var(--color-ink)" : nuestro ? "#8a8a92" : "#b9b4ab"}
                  strokeWidth={activo ? 2 : 1}
                  strokeDasharray={nuestro ? undefined : "2 2"}
                />
                <rect
                  x={c.izq}
                  y={base - 12}
                  width={c.wChip}
                  height={17}
                  rx={5}
                  fill={nuestro ? "var(--color-ink)" : "white"}
                  stroke={nuestro ? "none" : "#9a9aa2"}
                />
                <text x={c.izq + c.wChip / 2} y={base} textAnchor="middle" className="text-[11px] font-bold" fill={nuestro ? "white" : "#55555d"}>
                  {c.chip}
                </text>
                <text x={c.izq + c.wChip + 5} y={base} className={`text-[12px] ${activo ? "font-bold" : "font-semibold"}`}>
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
                  <circle cx={x(e.s)} cy={y(e.d)} r={3.5} fill={GRIS} />
                  <text x={x(e.s)} y={e.arriba ? y(e.d) - 9 : y(e.d) + 18} textAnchor={ancla(x(e.s))} className="fill-[var(--color-text-muted)] text-[11px] font-semibold">
                    {conSigno(e.d)} · min {minutoDe(e.s)}
                  </text>
                </g>
              ))}
          {lectura != null && <line x1={x(lectura)} x2={x(lectura)} y1={sup} y2={H - INF} stroke="var(--color-ink)" strokeOpacity={0.3} />}
        </svg>
      )}
      {lectura != null && enLectura && (
        <div
          className="pointer-events-none absolute whitespace-nowrap rounded-[8px] bg-[var(--color-ink)] px-2 py-1 text-[12px] font-semibold text-white"
          style={{ top: sup + 2, left: Math.min(Math.max(0, x(lectura) - 70), W - 150) }}
        >
          min {minutoDe(lectura)} · {equipos.n} {marcador(enLectura.favor, enLectura.contra)} {equipos.r}
        </div>
      )}
    </div>
  );
}
