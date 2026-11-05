/** Única fuente de redacción de la analítica en vivo (spec 2a §6): lenguaje
 * de vestuario — sin decimales, sin siglas, cada cifra con su referencia. */
import type { ClaveFactor } from "./factores";
import type { EstadoNumerico } from "./numericas";
import type { MomentoClave } from "./probabilidad";
import type { Contexto } from "./rachas";
import type { TipoLanzamiento } from "./xg";

export type Tono = "bueno" | "atencion" | "malo";
export type TonoComparacion = Tono | "igual";

const MENOS = "−";

/** Redondeo simétrico (Math.round(−1.5) daría −1) y sin −0. */
export function redondear(n: number): number {
  const r = Math.sign(n) * Math.round(Math.abs(n));
  return r === 0 ? 0 : r;
}

export function deCadaDiez(p: number): number {
  return redondear(p * 10);
}

export function textoDeCadaDiez(p: number): string {
  return `${deCadaDiez(p)} de cada 10`;
}

/** Porcentaje entero. Mientras no sea seguro (0 < p < 1) se acota a 1-99 %. */
export function porcentaje(p: number): string {
  const r = Math.round(p * 100);
  const v = p > 0 && p < 1 ? Math.min(99, Math.max(1, r)) : r;
  return `${v}%`;
}

export function estadoProbabilidad(p: number): string {
  if (p >= 0.8) return "Lo ganamos";
  if (p >= 0.6) return "Por delante";
  if (p >= 0.4) return "Igualado";
  if (p >= 0.2) return "Por detrás";
  return "Lo perdemos";
}

export function conSigno(n: number): string {
  const r = redondear(n);
  return r > 0 ? `+${r}` : r < 0 ? `${MENOS}${-r}` : "0";
}

export type Comparacion = { texto: string; tono: TonoComparacion };

/** `valor` y `normal` ya en la escala mostrada (p. ej. "de cada 10"). */
export function comparacion(valor: number, normal: number, mejorSiMayor: boolean): Comparacion {
  const dif = valor - normal;
  if (Math.abs(dif) < 1) return { texto: "como siempre", tono: "igual" };
  return { texto: `${dif > 0 ? "▲" : "▼"} normal ${normal}`, tono: dif > 0 === mejorSiMayor ? "bueno" : "malo" };
}

/** Goles evitados por la portería en lenguaje de vestuario. */
export function porteria(evitados: number): { valor: string; linea: string; tono: TonoComparacion } {
  if (evitados >= 1) return { valor: conSigno(evitados), linea: "goles parados de más", tono: "bueno" };
  if (evitados <= -1) return { valor: conSigno(evitados), linea: "goles encajados de más", tono: "malo" };
  return { valor: "0", linea: "lo esperado", tono: "igual" };
}

export function marcador(golesFavor: number, golesContra: number): string {
  return `${golesFavor}-${golesContra}`;
}

export function tonoMarcador(golesFavor: number, golesContra: number): TonoComparacion {
  return golesFavor > golesContra ? "bueno" : golesFavor < golesContra ? "malo" : "igual";
}

export const ETIQUETA_ESTADO: Record<EstadoNumerico, string> = {
  inferioridad: "con uno menos",
  igualdad: "iguales",
  superioridad: "con uno más",
};

/** Zonas 1-9 de la portería, vista desde el lanzador (como la de la app). */
export const ZONA_EN_PALABRAS: Record<number, string> = {
  1: "arriba a la izquierda",
  2: "arriba al centro",
  3: "arriba a la derecha",
  4: "a media altura izquierda",
  5: "al centro",
  6: "a media altura derecha",
  7: "abajo a la izquierda",
  8: "abajo al centro",
  9: "abajo a la derecha",
};

export type ViaAtaque = Exclude<TipoLanzamiento, "7m" | "desconocido">;
export const VIAS: ViaAtaque[] = ["pivote", "extremo", "exterior", "contragolpe"];
export const VIA: Record<ViaAtaque, { nombre: string; funciona: string; noEntra: string; masJuego: string }> = {
  pivote: { nombre: "pivote", funciona: "El pivote funciona", noEntra: "Desde el pivote no entra", masJuego: "más juego al pivote" },
  extremo: { nombre: "extremos", funciona: "Los extremos funcionan", noEntra: "Desde los extremos no entra", masJuego: "más juego por los extremos" },
  exterior: { nombre: "fuera", funciona: "Desde fuera entra", noEntra: "Desde fuera no entra", masJuego: "más lanzamiento exterior" },
  contragolpe: { nombre: "contragolpe", funciona: "El contragolpe funciona", noEntra: "Al contragolpe no entra", masJuego: "más contragolpe" },
};

/** Nombres de los factores en la pantalla en vivo ("numericas" se lee "Exclusiones"). */
export const ETIQUETA_FACTOR_ENVIVO: Record<ClaveFactor, string> = {
  porteria: "Portería",
  acierto: "Acierto de tiro",
  perdidas: "Pérdidas",
  numericas: "Exclusiones",
  sieteMetros: "7 metros",
};

/** "▼ venía de 71% en el min. 37": de dónde viene la probabilidad actual
 * (`pActual − delta`), sin cifras de puntos que no se sabe de qué son. */
export function textoVariacion(pActual: number, delta: number, desdeMinuto: number): string {
  return `${delta < 0 ? "▼" : "▲"} venía de ${porcentaje(pActual - delta)} en el min. ${desdeMinuto}`;
}

function textoContexto(c: Contexto): string {
  switch (c.tipo) {
    case "exclusion":
      return c.equipo === "propio" ? "nuestra exclusión" : "su exclusión";
    case "tiempo_muerto":
      return c.equipo === "propio" ? "nuestro tiempo muerto" : "su tiempo muerto";
    case "cambio":
      return "un cambio";
    case "descanso":
      return "el descanso";
  }
}

export function textoMomento(m: MomentoClave): string {
  const c = m.causa;
  let que: string;
  if (c.tipo === "parcial") {
    const parcial = c.equipo === "propio" ? `${c.goles}-0` : `0-${c.goles}`;
    que = `parcial ${parcial}${c.contexto ? ` tras ${textoContexto(c.contexto)}` : ""}`;
  } else if (c.tipo === "exclusion") {
    que = c.equipo === "propio" ? "nuestra exclusión" : "su exclusión";
  } else if (c.tipo === "tiempo_muerto") {
    que = c.equipo === "propio" ? "nuestro tiempo muerto" : "su tiempo muerto";
  } else {
    que = "racha de goles";
  }
  return `Min. ${m.minuto} · ${que}`;
}

/** Primer nombre ("Leire Etxeberria" → "Leire"). */
export function nombreCorto(nombre: string | null | undefined): string {
  return (nombre ?? "").trim().split(/\s+/)[0] ?? "";
}
