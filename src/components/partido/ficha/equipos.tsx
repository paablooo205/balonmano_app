import { createContext, useContext } from "react";
import { nombrar, nombresEquipos, type NombresEquipos } from "@/lib/analitica/textos";
import type { Equipo } from "@/lib/analitica/tipos";

/** Identidad de equipo en toda la ficha: el nuestro, chip macizo de tinta; el
 * rival, chip con borde gris. Los chips son la clave: no hace falta leyenda.
 * El verde/rojo queda solo para "bueno/malo para nosotros". */
const EquiposContexto = createContext<NombresEquipos>(nombresEquipos("Nosotros", "Rival"));

export const ProveedorEquipos = EquiposContexto.Provider;

export function useEquipos() {
  const e = useContext(EquiposContexto);
  return { ...e, t: (texto: string) => nombrar(texto, e), corto: (equipo: Equipo) => (equipo === "propio" ? e.n : e.r) };
}

/** Estilo de marca por equipo (gráficos): nuestro macizo, rival rayado/gris. */
export const MARCA = {
  propio: { tinta: "var(--color-ink)", fondoSuave: "rgba(17, 17, 20, 0.08)" },
  rival: { tinta: "#8a8a92", rayado: "repeating-linear-gradient(135deg, rgba(138,138,146,.38) 0 2px, transparent 2px 6px)" },
} as const;

export function ChipEquipo({ equipo, largo = false }: { equipo: Equipo; largo?: boolean }) {
  const e = useContext(EquiposContexto);
  const nombre = equipo === "propio" ? (largo ? e.nuestro : e.n) : largo ? e.rival : e.r;
  return equipo === "propio" ? (
    <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-[6px] bg-[var(--color-ink)] px-1.5 py-[2px] align-[1px] text-[11px] font-bold leading-[1.3] text-white">
      {nombre}
    </span>
  ) : (
    <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-[6px] border border-[#9a9aa2] bg-white px-1.5 py-[1px] align-[1px] text-[11px] font-bold leading-[1.3] text-[#55555d]">
      {nombre}
    </span>
  );
}
