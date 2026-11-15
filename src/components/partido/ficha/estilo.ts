import type { TonoComparacion } from "@/lib/analitica/textos";

/** Colores de tono de la ficha (tema claro). Texto siempre con contraste
 * ≥ 4.5:1 sobre blanco; el ámbar de texto es más oscuro que el de relleno. */
export const COLOR_TONO: Record<TonoComparacion, string> = {
  bueno: "var(--color-success)",
  atencion: "#8a5d00",
  malo: "var(--color-accent)",
  igual: "var(--color-text-muted)",
};

/** Fondo suave de los chips de tono. */
export const FONDO_TONO: Record<TonoComparacion, string> = {
  bueno: "color-mix(in srgb, var(--color-success) 11%, white)",
  atencion: "color-mix(in srgb, var(--color-warning) 16%, white)",
  malo: "var(--color-accent-dim)",
  igual: "var(--color-card-hover)",
};

/** Sombreado de exclusiones en el gráfico: nuestras en rojo, suyas en ámbar. */
export const RELLENO_EXCL_PROPIA = "rgba(225, 18, 37, 0.11)";
export const RELLENO_EXCL_RIVAL = "rgba(213, 146, 0, 0.17)";
export const MUESTRA_EXCL_PROPIA = "rgba(225, 18, 37, 0.35)";
export const MUESTRA_EXCL_RIVAL = "rgba(213, 146, 0, 0.5)";

/** Etiqueta de sección de la ficha (mismo estilo que el resto de bloques). */
export const ETIQUETA_SECCION = "mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--color-text-faint)]";
/** Subtítulo dentro de una tarjeta. */
export const SUBTITULO = "text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--color-text-muted)]";
/** Titular (conclusión) de cada bloque. */
export const TITULAR = "font-display text-[22px] font-bold uppercase leading-[1.05] tracking-[0.01em] text-[var(--color-ink)] text-balance md:text-[28px]";
