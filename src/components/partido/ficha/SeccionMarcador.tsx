import { useState } from "react";
import { marcadorEn, type ResumenMarcador } from "@/lib/analitica/marcador";
import { conSigno, marcador, minutoDe, titularMarcador, tonoMarcador } from "@/lib/analitica/textos";
import type { Metrica } from "@/lib/analitica/tipos";
import { COLOR_TONO, ETIQUETA_SECCION, TITULAR } from "./estilo";
import { useAncho } from "./medidas";
import { SinCortarMarcadores, SinDatos } from "./Piezas";

const M = { izq: 30, der: 10, sup: 28, inf: 26 };
const VERDE = "var(--color-success)";
const ROJO = "var(--color-accent)";

/** Diferencia de goles minuto a minuto: verde por encima de 0 (ganando),
 * rojo por debajo; mayor ventaja y desventaja rotuladas sobre la curva. */
function Grafico({ r }: { r: ResumenMarcador }) {
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const [lectura, setLectura] = useState<number | null>(null);
  const W = ancho ?? 0;
  const H = W >= 640 ? 250 : 210;
  const { serie, duracionSeg: dur, maxVentaja, maxDesventaja } = r;
  const yMax = Math.max(1, maxVentaja.dif) + 0.6;
  const yMin = Math.min(-1, maxDesventaja.dif) - 0.6;
  const x = (s: number) => M.izq + (s / dur) * (W - M.izq - M.der);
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

  const etiqueta = (s: number, d: number, arriba: boolean, color: string) => {
    const px = x(s);
    const texto = `${conSigno(d)} · min ${minutoDe(s)}`;
    const ancla = px < M.izq + 50 ? "start" : px > W - 60 ? "end" : "middle";
    return (
      <g key={texto}>
        <circle cx={px} cy={y(d)} r={5} fill={color} stroke="white" strokeWidth={2} />
        <text x={px} y={arriba ? y(d) - 11 : y(d) + 21} textAnchor={ancla} className="fill-[var(--color-ink)] text-[12px] font-bold">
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
          <path d={area} fill={VERDE} fillOpacity={0.16} clipPath="url(#marcador-arriba)" />
          <path d={area} fill={ROJO} fillOpacity={0.13} clipPath="url(#marcador-abajo)" />
          <line x1={x(parte)} x2={x(parte)} y1={M.sup - 14} y2={H - M.inf} stroke="#b9b4ab" strokeDasharray="3 3" />
          <line x1={M.izq} x2={W - M.der} y1={y0} y2={y0} stroke="#b9b4ab" />
          <path d={linea} fill="none" stroke="var(--color-ink)" strokeWidth={2} strokeLinejoin="round" />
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
              {s === parte ? `${minutoDe(s) - 1}' descanso` : `${Math.round(s / 60)}'`}
            </text>
          ))}
          {maxVentaja.dif > 0 && etiqueta(maxVentaja.segundo, maxVentaja.dif, true, VERDE)}
          {maxDesventaja.dif < 0 && etiqueta(maxDesventaja.segundo, maxDesventaja.dif, false, ROJO)}
          {lectura != null && <line x1={x(lectura)} x2={x(lectura)} y1={M.sup - 14} y2={H - M.inf} stroke="var(--color-ink)" strokeOpacity={0.35} />}
        </svg>
      )}
      {lectura != null && enLectura && (
        <div
          className="pointer-events-none absolute top-0 whitespace-nowrap rounded-[8px] bg-[var(--color-ink)] px-2 py-1 text-[12px] font-semibold text-white"
          style={{ left: Math.min(Math.max(0, x(lectura) - 50), W - 110) }}
        >
          min {minutoDe(lectura)} · {marcador(enLectura.favor, enLectura.contra)}
        </div>
      )}
    </div>
  );
}

/** "Cómo fue el marcador": sustituye a LineaMarcador en local. */
export function SeccionMarcador({ marcador: m }: { marcador: Metrica<ResumenMarcador> }) {
  return (
    <section aria-labelledby="ficha-marcador">
      <h2 id="ficha-marcador" className={ETIQUETA_SECCION}>
        Cómo fue el marcador
      </h2>
      <div className="card-surface flex flex-col gap-4 p-4 md:p-6">
        {!m.disponible ? (
          <SinDatos>{m.motivo}.</SinDatos>
        ) : (
          <>
            <div className="flex items-start justify-between gap-4">
              <p className={`${TITULAR} min-w-0`}>
                <SinCortarMarcadores texto={titularMarcador(m.valor)} />
              </p>
              <div className="shrink-0 text-right">
                <span
                  className="stat-number block whitespace-nowrap text-[40px] leading-[0.9] md:text-[52px]"
                  style={{ color: tonoMarcador(m.valor.final.favor, m.valor.final.contra) === "igual" ? "var(--color-ink)" : COLOR_TONO[tonoMarcador(m.valor.final.favor, m.valor.final.contra)] }}
                >
                  {marcador(m.valor.final.favor, m.valor.final.contra)}
                </span>
                <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--color-text-muted)]">Final</span>
              </div>
            </div>
            <p className="-mt-1 text-[13px] leading-snug text-[var(--color-text-muted)]">
              Por encima de la raya, ganando; por debajo, perdiendo. Pasa el dedo para ver el marcador de cada minuto.
            </p>
            <Grafico r={m.valor} />
          </>
        )}
      </div>
    </section>
  );
}
