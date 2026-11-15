import { porteria } from "@/lib/analitica/textos";

/** `porteria()` con el singular bien puesto ("−1 gol encajado de más"). */
export function porteriaFicha(evitados: number): ReturnType<typeof porteria> {
  const t = porteria(evitados);
  const uno = t.valor === "+1" || t.valor === "−1";
  return uno ? { ...t, linea: t.linea.replace("goles parados", "gol parado").replace("goles encajados", "gol encajado") } : t;
}
