import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { IntervaloExclusion } from "@/lib/analitica/numericas";
import type { PuntoSerie, ResultadoProbabilidad } from "@/lib/analitica/probabilidad";
import { estadoProbabilidad, porcentaje, queMomento, textoSaltoMomento } from "@/lib/analitica/textos";
import type { Equipo } from "@/lib/analitica/tipos";
import { COLOR_TONO, MUESTRA_EXCL_PROPIA, MUESTRA_EXCL_RIVAL, RELLENO_EXCL_PROPIA, RELLENO_EXCL_RIVAL } from "./estilo";

/** Márgenes del área de trazado, en píxeles reales (el SVG no se escala). */
const M_IZQ = 4;
const M_DER = 6;
/** Arriba: fila de las marcas "TM". Abajo: eje de minutos. */
const M_SUP = 20;
const M_INF = 22;
/** Letra dentro del gráfico (≥ 11 px reales). */
const LETRA = 11;
const TINTA = "#111114";
const TEXTO = "#6e6e78";
const REJILLA = "#e3e0da";

/** Tamaño real de la caja: se dibuja en píxeles para que el texto no encoja. */
function useTamano<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [tamano, setTamano] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entrada]) => {
      const w = Math.floor(entrada.contentRect.width);
      const h = Math.floor(entrada.contentRect.height);
      setTamano((t) => (t && t.w === w && t.h === h ? t : { w, h }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, tamano] as const;
}

function Leyenda() {
  const muestra = "h-3 w-3 shrink-0 rounded-[3px]";
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--color-text-muted)]">
      <li className="flex items-center gap-1.5">
        <span aria-hidden className={muestra} style={{ backgroundColor: MUESTRA_EXCL_PROPIA }} />
        Exclusión nuestra
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden className={muestra} style={{ backgroundColor: MUESTRA_EXCL_RIVAL }} />
        Exclusión suya
      </li>
      <li className="flex items-center gap-1.5">
        <b className="font-bold text-[var(--color-ink)]">TM</b> nuestro
      </li>
      <li className="flex items-center gap-1.5">
        <b className="font-bold text-[var(--color-text-faint)]">TM</b> suyo
      </li>
    </ul>
  );
}

/** Probabilidad de ganar minuto a minuto de todo el partido, con exclusiones
 * sombreadas, tiempos muertos, descanso y el momento clave. Pura pintura: la
 * serie y el momento vienen del motor. */
export function GraficoProbabilidad({
  resultado,
  exclusiones,
  tiemposMuertos,
  duracionTotalSeg,
}: {
  resultado: ResultadoProbabilidad;
  exclusiones: IntervaloExclusion[];
  tiemposMuertos: { equipo: Equipo; segundo: number }[];
  duracionTotalSeg: number;
}) {
  const [cajaRef, tamano] = useTamano<HTMLDivElement>();
  const { momentoClave } = resultado;
  const tonoMomento = momentoClave && momentoClave.delta < 0 ? "malo" : "bueno";
  const pMomento = momentoClave ? resultado.serie.find((p) => p.segundo === momentoClave.segundo)?.pGanar : undefined;

  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="flex flex-col gap-1.5">
        {momentoClave && (
          <p className="flex items-start gap-2 text-[14px] font-semibold leading-snug text-[var(--color-ink)]">
            <span aria-hidden className="mt-[5px] h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: COLOR_TONO[tonoMomento] }} />
            <span>
              Momento clave · min. {momentoClave.minuto}: {queMomento(momentoClave)}
              {pMomento != null && (
                <span className="font-normal text-[var(--color-text-muted)]"> · {textoSaltoMomento(pMomento, momentoClave.delta)}</span>
              )}
            </span>
          </p>
        )}
        <Leyenda />
      </figcaption>
      <div ref={cajaRef} className="relative h-[190px] w-full md:h-[240px]">
        {tamano && tamano.w > 60 && tamano.h > M_SUP + M_INF + 30 && (
          <Trazado
            w={tamano.w}
            h={tamano.h}
            resultado={resultado}
            exclusiones={exclusiones}
            tiemposMuertos={tiemposMuertos}
            duracionTotalSeg={duracionTotalSeg}
            colorMomento={COLOR_TONO[tonoMomento]}
          />
        )}
      </div>
    </figure>
  );
}

function Trazado({
  w,
  h,
  resultado,
  exclusiones,
  tiemposMuertos,
  duracionTotalSeg,
  colorMomento,
}: {
  w: number;
  h: number;
  resultado: ResultadoProbabilidad;
  exclusiones: IntervaloExclusion[];
  tiemposMuertos: { equipo: Equipo; segundo: number }[];
  duracionTotalSeg: number;
  colorMomento: string;
}) {
  const { serie, momentoClave } = resultado;
  const [foco, setFoco] = useState<PuntoSerie | null>(null);
  const X0 = M_IZQ;
  const X1 = w - M_DER;
  const Y0 = M_SUP;
  const Y1 = h - M_INF;
  const x = (s: number) => X0 + (Math.min(Math.max(s, 0), duracionTotalSeg) / duracionTotalSeg) * (X1 - X0);
  const y = (p: number) => Y0 + (1 - Math.min(Math.max(p, 0), 1)) * (Y1 - Y0);
  const puntos = serie.map((p) => `${x(p.segundo).toFixed(1)},${y(p.pGanar).toFixed(1)}`).join(" ");
  const puntoMomento = momentoClave ? serie.find((p) => p.segundo === momentoClave.segundo) : undefined;
  const mitad = duracionTotalSeg / 2;
  const estrecho = w < 480;
  const marcasEje = (estrecho ? [0, 2, 4] : [0, 1, 2, 3, 4]).map((k) => (duracionTotalSeg * k) / 4);

  function mover(e: PointerEvent<SVGSVGElement>) {
    const caja = e.currentTarget.getBoundingClientRect();
    const s = ((e.clientX - caja.left - X0) / (X1 - X0)) * duracionTotalSeg;
    let mejor = serie[0];
    for (const p of serie) if (Math.abs(p.segundo - s) < Math.abs(mejor.segundo - s)) mejor = p;
    setFoco(mejor);
  }

  const aria = `Probabilidad de ganar a lo largo del partido.${
    momentoClave ? ` Momento clave en el minuto ${momentoClave.minuto}: ${queMomento(momentoClave)}.` : ""
  }`;
  const anchoTip = 150;
  const tipX = foco ? Math.min(Math.max(x(foco.segundo) - anchoTip / 2, 0), w - anchoTip) : 0;

  return (
    <>
      <svg
        width={w}
        height={h}
        viewBox={`0 0 ${w} ${h}`}
        className="absolute inset-0 touch-pan-y"
        role="img"
        aria-label={aria}
        onPointerMove={mover}
        onPointerDown={mover}
        onPointerLeave={() => setFoco(null)}
      >
        {/* Bandas de mitad: arriba ganamos, abajo perdemos. */}
        <rect x={X0} y={Y0} width={X1 - X0} height={(Y1 - Y0) / 2} fill="rgba(27,138,75,0.045)" />
        <rect x={X0} y={y(0.5)} width={X1 - X0} height={(Y1 - Y0) / 2} fill="rgba(225,18,37,0.035)" />
        {exclusiones.map((e, i) => (
          <rect
            key={`${e.equipo}-${e.inicio}-${i}`}
            x={x(e.inicio)}
            y={Y0}
            width={Math.max(2, x(e.fin) - x(e.inicio))}
            height={Y1 - Y0}
            fill={e.equipo === "propio" ? RELLENO_EXCL_PROPIA : RELLENO_EXCL_RIVAL}
          />
        ))}
        <line x1={X0} x2={X1} y1={y(0.5)} y2={y(0.5)} stroke={REJILLA} strokeWidth={1} strokeDasharray="4 4" />
        <line x1={X0} x2={X1} y1={Y1} y2={Y1} stroke={REJILLA} />
        <line x1={x(mitad)} x2={x(mitad)} y1={Y0} y2={Y1} stroke="#c9c5bd" strokeWidth={1} />
        <text x={X0 + 4} y={Y0 + LETRA + 2} fill={TEXTO} fontSize={LETRA} fontWeight={600}>
          Ganamos
        </text>
        <text x={X0 + 4} y={Y1 - 5} fill={TEXTO} fontSize={LETRA} fontWeight={600}>
          Perdemos
        </text>
        {marcasEje.map((s, k) => (
          <g key={s}>
            <line x1={x(s)} x2={x(s)} y1={Y1} y2={Y1 + 4} stroke="#c9c5bd" />
            <text
              x={x(s)}
              y={Y1 + 16}
              fill={TEXTO}
              fontSize={LETRA}
              textAnchor={k === 0 ? "start" : k === marcasEje.length - 1 ? "end" : "middle"}
            >
              {s === mitad ? `${Math.round(s / 60)}' descanso` : `${Math.round(s / 60)}'`}
            </text>
          </g>
        ))}
        {tiemposMuertos.map((t, i) => {
          const color = t.equipo === "propio" ? TINTA : "#9a9aa2";
          return (
            <g key={`${t.equipo}-${t.segundo}-${i}`}>
              <line x1={x(t.segundo)} x2={x(t.segundo)} y1={Y0 - 4} y2={Y1} stroke={color} strokeWidth={1} strokeDasharray="2 3" />
              <text x={x(t.segundo)} y={Y0 - 7} textAnchor="middle" fontSize={LETRA} fontWeight={700} fill={color}>
                TM
              </text>
            </g>
          );
        })}
        <polyline points={puntos} fill="none" stroke={TINTA} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {puntoMomento && (
          <circle cx={x(puntoMomento.segundo)} cy={y(puntoMomento.pGanar)} r={6} fill={colorMomento} stroke="#fff" strokeWidth={2} />
        )}
        {foco && (
          <g pointerEvents="none">
            <line x1={x(foco.segundo)} x2={x(foco.segundo)} y1={Y0} y2={Y1} stroke={TINTA} strokeOpacity={0.35} />
            <circle cx={x(foco.segundo)} cy={y(foco.pGanar)} r={4.5} fill={TINTA} stroke="#fff" strokeWidth={2} />
          </g>
        )}
      </svg>
      {foco && (
        <div
          className="pointer-events-none absolute top-0 rounded-[8px] bg-[var(--color-ink)] px-2.5 py-1.5 text-[12px] leading-tight text-white shadow-md"
          style={{ left: tipX, width: anchoTip, transform: "translateY(-100%)" }}
        >
          <b className="stat-number text-[15px]">{porcentaje(foco.pGanar)}</b> de ganar · min. {Math.max(1, Math.ceil(foco.segundo / 60))}
          <div className="text-white/70">{estadoProbabilidad(foco.pGanar)}</div>
        </div>
      )}
    </>
  );
}
