import { useLayoutEffect, useRef, useState } from "react";

export type Segmento = {
  clave: string;
  n: number;
  /** Etiqueta completa, en palabras y cifras ("3 goles suyos a la contra"). */
  texto: string;
  fondo: string;
  tinta: string;
};

const FUENTE = "600 12px Archivo, system-ui, sans-serif";
const RELLENO_X = 16;
const HUECO = 2;

let lienzo: CanvasRenderingContext2D | null | undefined;
function anchoTexto(t: string): number {
  if (lienzo === undefined) lienzo = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
  if (!lienzo) return t.length * 7;
  lienzo.font = FUENTE;
  return Math.ceil(lienzo.measureText(t).width) + 2;
}

function useAncho<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [ancho, setAncho] = useState<number | null>(null);
  // Se vuelve a medir el texto cuando llega la fuente (antes, mide con la de sistema).
  const [, setFuentes] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let vivo = true;
    const medir = () => setAncho(el.clientWidth);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    document.fonts?.ready.then(() => vivo && setFuentes((n) => n + 1));
    return () => {
      vivo = false;
      ro.disconnect();
    };
  }, []);
  return [ref, ancho] as const;
}

/** Barra apilada de desenlaces, de mayor a menor, con la etiqueta escrita en
 * cada tramo; si un tramo no tiene sitio, su etiqueta va justo debajo,
 * alineada con él. Nunca leyenda. */
export function BarraDesenlaces({ segmentos, descripcion }: { segmentos: Segmento[]; descripcion: string }) {
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const visibles = segmentos.filter((s) => s.n > 0).sort((a, b) => b.n - a.n);
  const total = visibles.reduce((s, x) => s + x.n, 0);
  if (total === 0) return null;

  // Posición de cada tramo en píxeles (descontando los huecos de 2 px).
  const util = ancho != null ? ancho - HUECO * (visibles.length - 1) : null;
  let x = 0;
  const geo = visibles.map((s) => {
    const w = util != null ? (s.n / total) * util : 0;
    const g = { s, izq: x, w, cabe: util != null && anchoTexto(s.texto) + RELLENO_X <= w };
    x += w + HUECO;
    return g;
  });
  const debajo = ancho == null ? geo : geo.filter((g) => !g.cabe);

  return (
    <figure className="flex min-w-0 flex-col gap-1">
      <div ref={ref} role="img" aria-label={descripcion} className="flex h-8 w-full overflow-hidden rounded-[6px]" style={{ gap: HUECO }}>
        {geo.map((g) => (
          <div
            key={g.s.clave}
            title={g.s.texto}
            className="flex min-w-0 items-center overflow-hidden px-2"
            style={{ flex: `${g.s.n} 1 0%`, backgroundColor: g.s.fondo, color: g.s.tinta }}
          >
            {g.cabe && <span className="whitespace-nowrap text-[12px] font-semibold leading-none">{g.s.texto}</span>}
          </div>
        ))}
      </div>
      {debajo.length > 0 && (
        <figcaption className={ancho == null ? "flex flex-wrap gap-x-3 gap-y-0.5" : "flex flex-col gap-0.5"}>
          {debajo.map((g) => {
            const w = anchoTexto(g.s.texto) + 14;
            // Bajo su tramo; si no cabe hasta el borde, se alinea a la derecha del tramo.
            const izq = ancho == null ? undefined : Math.max(0, Math.min(g.izq, ancho - w));
            return (
              <span
                key={g.s.clave}
                className="flex items-center gap-1.5 whitespace-nowrap text-[12px] font-semibold leading-[18px] text-[var(--color-ink)]"
                style={izq == null ? undefined : { marginLeft: izq }}
              >
                <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ backgroundColor: g.s.fondo, boxShadow: "inset 0 0 0 1px rgba(0,0,0,.08)" }} />
                {g.s.texto}
              </span>
            );
          })}
        </figcaption>
      )}
    </figure>
  );
}
