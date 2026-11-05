import { describe, expect, it } from "vitest";
import {
  comparacion, conSigno, deCadaDiez, estadoProbabilidad, marcador, nombreCorto, porcentaje, porteria,
  redondear, textoDeCadaDiez, textoMomento, textoVariacion, tonoMarcador, ZONA_EN_PALABRAS,
} from "./textos";

describe("textos", () => {
  it("de cada 10", () => {
    expect(deCadaDiez(0.62)).toBe(6);
    expect(textoDeCadaDiez(0.62)).toBe("6 de cada 10");
    expect(deCadaDiez(0.55)).toBe(6);
    expect(deCadaDiez(0.04)).toBe(0);
  });
  it("redondeo simétrico y sin −0", () => {
    expect(redondear(1.5)).toBe(2);
    expect(redondear(-1.5)).toBe(-2);
    expect(Object.is(redondear(-0.2), 0)).toBe(true);
  });
  it("porcentaje nunca dice 0% ni 100% si no es seguro", () => {
    expect(porcentaje(0.54)).toBe("54%");
    expect(porcentaje(0.999)).toBe("99%");
    expect(porcentaje(0.001)).toBe("1%");
    expect(porcentaje(1)).toBe("100%");
    expect(porcentaje(0)).toBe("0%");
  });
  it("estado por probabilidad en sus umbrales", () => {
    expect(estadoProbabilidad(0.8)).toBe("Lo ganamos");
    expect(estadoProbabilidad(0.79)).toBe("Por delante");
    expect(estadoProbabilidad(0.6)).toBe("Por delante");
    expect(estadoProbabilidad(0.59)).toBe("Igualado");
    expect(estadoProbabilidad(0.4)).toBe("Igualado");
    expect(estadoProbabilidad(0.39)).toBe("Por detrás");
    expect(estadoProbabilidad(0.2)).toBe("Por detrás");
    expect(estadoProbabilidad(0.19)).toBe("Lo perdemos");
  });
  it("con signo y signo menos tipográfico", () => {
    expect(conSigno(2.4)).toBe("+2");
    expect(conSigno(-1.6)).toBe("−2");
    expect(conSigno(0.3)).toBe("0");
  });
  it("comparación frente a lo normal", () => {
    expect(comparacion(6, 5, true)).toEqual({ texto: "▲ normal 5", tono: "bueno" });
    expect(comparacion(6, 4, false)).toEqual({ texto: "▲ normal 4", tono: "malo" });
    expect(comparacion(3, 5, true)).toEqual({ texto: "▼ normal 5", tono: "malo" });
    expect(comparacion(5, 5, true)).toEqual({ texto: "como siempre", tono: "igual" });
  });
  it("portería: entero con signo o 'lo esperado'", () => {
    expect(porteria(2.3)).toEqual({ valor: "+2", linea: "goles parados de más", tono: "bueno" });
    expect(porteria(-1.2)).toEqual({ valor: "−1", linea: "goles encajados de más", tono: "malo" });
    expect(porteria(0.9)).toEqual({ valor: "0", linea: "lo esperado", tono: "igual" });
  });
  it("marcador y su tono", () => {
    expect(marcador(2, 4)).toBe("2-4");
    expect(tonoMarcador(2, 4)).toBe("malo");
    expect(tonoMarcador(3, 1)).toBe("bueno");
    expect(tonoMarcador(1, 1)).toBe("igual");
  });
  it("zonas en palabras (vista desde el lanzador)", () => {
    expect(ZONA_EN_PALABRAS[9]).toBe("abajo a la derecha");
    expect(ZONA_EN_PALABRAS[2]).toBe("arriba al centro");
    expect(ZONA_EN_PALABRAS[4]).toBe("a media altura izquierda");
    expect(ZONA_EN_PALABRAS[6]).toBe("a media altura derecha");
  });
  it("variación y momento clave", () => {
    expect(textoVariacion(0.18, -0.53, 37)).toBe("▼ venía de 71% en el min. 37");
    expect(textoVariacion(0.6, 0.12, 40)).toBe("▲ venía de 48% en el min. 40");
    // El porcentaje de partida sigue las reglas de `porcentaje` (nunca 0% si no es seguro).
    expect(textoVariacion(0.3, 0.299, 5)).toBe("▲ venía de 1% en el min. 5");
    expect(
      textoMomento({ minuto: 17, segundo: 1020, delta: -0.2, causa: { tipo: "parcial", equipo: "rival", goles: 4, contexto: { tipo: "exclusion", equipo: "propio", segundo: 990 } } }),
    ).toBe("Min. 17 · parcial 0-4 tras nuestra exclusión");
    expect(textoMomento({ minuto: 30, segundo: 1800, delta: 0.2, causa: { tipo: "parcial", equipo: "propio", goles: 3, contexto: null } })).toBe("Min. 30 · parcial 3-0");
    expect(textoMomento({ minuto: 8, segundo: 480, delta: -0.16, causa: { tipo: "tiempo_muerto", equipo: "rival" } })).toBe("Min. 8 · su tiempo muerto");
    expect(textoMomento({ minuto: 8, segundo: 480, delta: -0.16, causa: { tipo: "goles" } })).toBe("Min. 8 · racha de goles");
  });
  it("nombre corto", () => {
    expect(nombreCorto("Leire Etxeberria")).toBe("Leire");
    expect(nombreCorto("  Olatz ")).toBe("Olatz");
    expect(nombreCorto(undefined)).toBe("");
  });
});
