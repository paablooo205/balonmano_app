import { useState } from "react";
import { VENTANA_MOMENTO_MIN } from "@/lib/analitica/constantes";
import { marcadorEn, type ResumenMarcador } from "@/lib/analitica/marcador";
import type { MomentoClave } from "@/lib/analitica/probabilidad";
import type { Parcial } from "@/lib/analitica/rachas";
import { conSigno, marcador, minutoDe } from "@/lib/analitica/textos";
import type { Equipo } from "@/lib/analitica/tipos";
import { anchoTexto, useAncho } from "./medidas";

/** Márgenes: arriba caben dos carriles (parciales y tiempos muertos). */
const M = { izq: 30, der: 10, sup: 58, inf: 26 };
const VERDE = "var(--color-success)";
const ROJO = "var(--color-accent)";

/** Diferencia de goles minuto a minuto (verde ganando, rojo perdiendo), con
 * los parciales y los tiempos muertos encima, el momento clave sombreado y
 * la mayor ventaja y desventaja rotuladas sobre la curva. */
export function GraficoMarcador({
  r,
  parciales,
  tiemposMuertos,
  momento,
}: {
  r: ResumenMarcador;
  parciales: Parcial[];
  tiemposMuertos: { equipo: Equipo; segundo: number }[];
  momento: MomentoClave | null;
}) {
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const [lectura, setLectura] = useState<number | null>(null);
  const W = ancho ?? 0;
  const H = W >= 640 ? 290 : 250;
  const { serie, duracionSeg: dur, maxVentaja, maxDesventaja } = r;
  const yMax = Math.max(1, maxVentaja.dif) + 0.6;
  const yMin = Math.min(-1, maxDesventaja.dif) - 0.6;
  const x = (s: number) => M.izq + (Math.min(s, dur) / dur) * (W - M.izq - M.der);
  const y = (d: number) => M.sup + ((yMax - d) / (yMax - yMin)) * (H - M.sup - M.inf);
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
  const ancla = (px: number, margen = 40) => (px < M.izq + margen ? "start" : px > W - margen ? "end" : "middle");

  const extremo = (s: number, d: number, arriba: boolean, color: string) => {
    const px = x(s);
    const texto = `${conSigno(d)} · min ${minutoDe(s)}`;
    return (
      <g key={texto}>
        <circle cx={px} cy={y(d)} r={5} fill={color} stroke="white" strokeWidth={2} />
        <text x={px} y={arriba ? y(d) - 11 : y(d) + 21} textAnchor={ancla(px, 50)} className="fill-[var(--color-ink)] text-[12px] font-bold">
          {texto}
        </text>
      </g>
    );
  };

  const leer = (clientX: number, el: SVGSVGElement) => {
    const b = el.getBoundingClientRect();
    const s = ((clientX - b.left - M.izq) / (W - M.izq - M.der)) * dur;
    setLectura(s < 0 || s > dur ? null : s);
  };
  const enLectura = lectura != null ? marcadorEn(serie, lectura) : null;
  const momentoDesde = momento ? Math.max(0, momento.segundo - VENTANA_MOMENTO_MIN * 60) : 0;

  // Rótulo del momento clave: arriba o abajo del área, a un lado u otro del
  // tramo, donde no pise los rótulos de mayor ventaja/desventaja.
  type Caja = { x0: number; x1: number; y0: number; y1: number };
  const cajaTexto = (px: number, py: number, w: number, a: "start" | "middle" | "end"): Caja => {
    const x0 = a === "start" ? px : a === "end" ? px - w : px - w / 2;
    return { x0, x1: x0 + w, y0: py - 12, y1: py + 3 };
  };
  const ocupadas: Caja[] = [];
  if (maxVentaja.dif > 0) {
    const px = x(maxVentaja.segundo);
    ocupadas.push(cajaTexto(px, y(maxVentaja.dif) - 11, anchoTexto(`${conSigno(maxVentaja.dif)} · min ${minutoDe(maxVentaja.segundo)}`), ancla(px, 50)));
  }
  if (maxDesventaja.dif < 0) {
    const px = x(maxDesventaja.segundo);
    ocupadas.push(cajaTexto(px, y(maxDesventaja.dif) + 21, anchoTexto(`${conSigno(maxDesventaja.dif)} · min ${minutoDe(maxDesventaja.segundo)}`), ancla(px, 50)));
  }
  const rotuloMomento = (() => {
    if (!momento) return null;
    const w = anchoTexto("momento clave", "700 11px Archivo, system-ui, sans-serif");
    const candidatos: { x: number; y: number; a: "start" | "end" }[] = [];
    for (const yy of [M.sup + 10, H - M.inf - 6]) {
      candidatos.push({ x: x(momento.segundo) + 4, y: yy, a: "start" }, { x: x(momentoDesde) - 4, y: yy, a: "end" });
    }
    const cabe = (c: (typeof candidatos)[number]) => {
      const b = cajaTexto(c.x, c.y, w, c.a);
      return b.x0 >= M.izq && b.x1 <= W - M.der && !ocupadas.some((o) => b.x0 < o.x1 && o.x0 < b.x1 && b.y0 < o.y1 && o.y0 < b.y1);
    };
    return candidatos.find(cabe) ?? candidatos[0];
  })();

  return (
    <div ref={ref} className="relative w-full" style={{ height: H }}>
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
          </defs>

          {/* Momento clave: el tramo sombreado, rotulado arriba del área. */}
          {momento && (
            <g>
              <rect x={x(momentoDesde)} y={M.sup - 4} width={Math.max(3, x(momento.segundo) - x(momentoDesde))} height={H - M.inf - M.sup + 4} fill="var(--color-ink)" fillOpacity={0.07} />
              <text x={rotuloMomento!.x} y={rotuloMomento!.y} textAnchor={rotuloMomento!.a} className="fill-[var(--color-ink)] text-[11px] font-bold">
                momento clave
              </text>
            </g>
          )}

          <path d={area} fill={VERDE} fillOpacity={0.16} clipPath="url(#marcador-arriba)" />
          <path d={area} fill={ROJO} fillOpacity={0.13} clipPath="url(#marcador-abajo)" />
          <line x1={x(parte)} x2={x(parte)} y1={M.sup - 4} y2={H - M.inf} stroke="#b9b4ab" strokeDasharray="3 3" />
          <line x1={M.izq} x2={W - M.der} y1={y0} y2={y0} stroke="#b9b4ab" />
          <path d={linea} fill="none" stroke="var(--color-ink)" strokeWidth={2} strokeLinejoin="round" />

          {/* Carril de parciales: tramo coloreado y su marcador encima. */}
          {parciales.map((p) => {
            const a = x(p.inicioSeg);
            const b = Math.max(a + 4, x(p.finSeg));
            const medio = (a + b) / 2;
            return (
              <g key={`${p.equipo}-${p.inicioSeg}`}>
                <rect x={a} y={20} width={b - a} height={5} rx={2} fill={p.equipo === "propio" ? VERDE : ROJO} />
                <text x={medio} y={14} textAnchor={ancla(medio, 16)} className="fill-[var(--color-ink)] text-[11px] font-bold">
                  {p.equipo === "propio" ? `${p.goles}-0` : `0-${p.goles}`}
                </text>
              </g>
            );
          })}
          {/* Carril de tiempos muertos. */}
          {tiemposMuertos.map((t) => (
            <g key={`${t.equipo}-${t.segundo}`}>
              <line x1={x(t.segundo)} x2={x(t.segundo)} y1={44} y2={H - M.inf} stroke={t.equipo === "propio" ? "var(--color-ink)" : "#9a9aa2"} strokeOpacity={0.5} strokeDasharray="2 3" />
              <text x={x(t.segundo)} y={41} textAnchor="middle" className="text-[11px] font-bold" fill={t.equipo === "propio" ? "var(--color-ink)" : "#8a8a92"}>
                TM
              </text>
            </g>
          ))}

          {[Math.max(1, maxVentaja.dif), 0, Math.min(-1, maxDesventaja.dif)].map((d) => (
            <text key={d} x={M.izq - 6} y={y(d) + 4} textAnchor="end" className="fill-[var(--color-text-muted)] text-[11px]">
              {conSigno(d)}
            </text>
          ))}
          {marcas.map((s, i) => (
            <text
              key={s}
              x={x(s)}
              y={H - 7}
              textAnchor={i === 0 ? "start" : i === marcas.length - 1 ? "end" : "middle"}
              className="fill-[var(--color-text-muted)] text-[11px]"
            >
              {s === parte ? `${Math.round(s / 60)}' descanso` : `${Math.round(s / 60)}'`}
            </text>
          ))}
          {maxVentaja.dif > 0 && extremo(maxVentaja.segundo, maxVentaja.dif, true, VERDE)}
          {maxDesventaja.dif < 0 && extremo(maxDesventaja.segundo, maxDesventaja.dif, false, ROJO)}
          {lectura != null && <line x1={x(lectura)} x2={x(lectura)} y1={M.sup - 4} y2={H - M.inf} stroke="var(--color-ink)" strokeOpacity={0.35} />}
        </svg>
      )}
      {lectura != null && enLectura && (
        <div
          className="pointer-events-none absolute whitespace-nowrap rounded-[8px] bg-[var(--color-ink)] px-2 py-1 text-[12px] font-semibold text-white"
          style={{ top: M.sup - 2, left: Math.min(Math.max(0, x(lectura) - 50), W - 110) }}
        >
          min {minutoDe(lectura)} · {marcador(enLectura.favor, enLectura.contra)}
        </div>
      )}
    </div>
  );
}
