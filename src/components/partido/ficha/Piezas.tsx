import type { ReactNode } from "react";
import type { Certeza } from "@/lib/analitica/claves";
import type { TonoComparacion } from "@/lib/analitica/textos";
import { COLOR_TONO, FONDO_TONO } from "./estilo";

/** Chip de tono: el color siempre acompaña a una palabra, nunca va solo. */
export function ChipTono({ tono, children }: { tono: TonoComparacion; children: ReactNode }) {
  return (
    <span
      className="inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold leading-[1.35]"
      style={{ color: COLOR_TONO[tono], backgroundColor: FONDO_TONO[tono] }}
    >
      {children}
    </span>
  );
}

/** "Claro" (la diferencia se sostiene) o "A vigilar" (puede ser casualidad). */
export function ChipCerteza({ certeza }: { certeza: Certeza }) {
  return certeza === "claro" ? (
    <span className="inline-flex items-center whitespace-nowrap rounded-full bg-[var(--color-ink)] px-2 py-0.5 text-[11px] font-bold leading-[1.35] text-white">
      Claro
    </span>
  ) : (
    <span className="inline-flex items-center whitespace-nowrap rounded-full border border-dashed border-[var(--color-text-faint)] px-2 py-0.5 text-[11px] font-bold leading-[1.3] text-[var(--color-text-muted)]">
      A vigilar
    </span>
  );
}

/** Texto en lugar de una cifra que no se puede calcular (nunca un 0 inventado). */
export function SinDatos({ children }: { children: ReactNode }) {
  return <p className="rounded-[10px] bg-[var(--color-card-hover)] px-3 py-2.5 text-[13px] text-[var(--color-text-muted)]">{children}</p>;
}

/** Texto con marcadores ("0-5") que nunca se parten al final de una línea. */
export function SinCortarMarcadores({ texto }: { texto: string }) {
  return (
    <>
      {texto.split(/(\d+-\d+)/).map((trozo, i) =>
        i % 2 === 1 ? (
          <span key={i} className="whitespace-nowrap">
            {trozo}
          </span>
        ) : (
          trozo
        ),
      )}
    </>
  );
}
