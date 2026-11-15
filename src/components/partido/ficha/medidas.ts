import { useLayoutEffect, useRef, useState } from "react";

const FUENTE_ETIQUETA = "600 12px Archivo, system-ui, sans-serif";
let lienzo: CanvasRenderingContext2D | null | undefined;

/** Ancho en px de un texto con la fuente de las etiquetas (12 px, seminegrita). */
export function anchoTexto(t: string, fuente = FUENTE_ETIQUETA): number {
  if (lienzo === undefined) lienzo = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
  if (!lienzo) return t.length * 7;
  lienzo.font = fuente;
  return Math.ceil(lienzo.measureText(t).width) + 2;
}

/** Ancho de un elemento, al día con su tamaño y con la llegada de las fuentes
 * (antes de que carguen, las medidas de texto salen con la de sistema). */
export function useAncho<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [ancho, setAncho] = useState<number | null>(null);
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
