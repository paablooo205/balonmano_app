import { describe, expect, it } from "vitest";
import type { EventosRow } from "@/types/database";
import { candidatas, paraLaSemana, tresClaves, titularPartido, type Conclusion } from "./conclusiones";
import { analizarFicha } from "./ficha";
import { ev, partidoFixture, tiro } from "./fixtures";
import { disponible, noDisponible } from "./tipos";

const nombre = (id: string) => ({ jon: "Jon", unai: "Unai", gorka: "Gorka" })[id] ?? "";

/** Partido con pérdidas de Jon que acaban en contras suyas y un pivote que no falla. */
function partido(): EventosRow[] {
  const evs: EventosRow[] = [];
  let s = 30;
  for (let i = 0; i < 6; i++) {
    evs.push(ev({ tipo: "perdida", equipo_origen: "propio", resultado: null, segundo: s, jugador_id: "jon" }));
    evs.push(tiro("rival", "gol", { segundo: s + 5, jugador_id: "unai", zona: 1 }));
    evs.push(tiro("propio", "gol", { segundo: s + 40, jugador_id: "gorka", origen: "pivote", zona: 3 }));
    evs.push(tiro("rival", "parado", { segundo: s + 70, jugador_id: "unai", zona: 5 }));
    evs.push(tiro("propio", "gol", { segundo: s + 100, jugador_id: "gorka", origen: "pivote", zona: 7 }));
    s += 280;
  }
  return evs;
}

describe("conclusiones de la ficha", () => {
  const f = analizarFicha(partidoFixture(), partido(), { partidos: [], eventosPorPartido: new Map() });

  it("de cada sección sale lo que se sale de lo normal, con su ancla", () => {
    const c = candidatas(f, nombre);
    const perdidas = c.find((x) => x.ancla === "ficha-consecuencias" && x.texto.startsWith("Las pérdidas"));
    expect(perdidas).toMatchObject({ tono: "malo", texto: "Las pérdidas nos costaron 6 goles (6 de Jon), más de lo normal" });
    expect(perdidas!.accion).toMatch(/^Trabajar el balance defensivo tras pérdida: 6 de los 6 goles/);
    expect(c.some((x) => x.ancla === "ficha-ataque" && x.texto.startsWith("El pivote funcionó: 12 de 12"))).toBe(true);
  });

  it("3 claves: primero lo claro, luego lo que más goles movió, una por sección", () => {
    const claves = tresClaves(f, nombre);
    expect(claves.length).toBeLessThanOrEqual(3);
    expect(new Set(claves.map((c) => c.ancla)).size).toBe(claves.length);
    const rango = (c: Conclusion) => (c.certeza === "claro" ? 1 : 0);
    for (let i = 1; i < claves.length; i++) expect(rango(claves[i - 1])).toBeGreaterThanOrEqual(rango(claves[i]));
  });

  it("para la semana: 4 tareas como mucho, todas en imperativo, lo que corregir antes que lo que mantener", () => {
    const tareas = paraLaSemana(f, nombre);
    expect(tareas.length).toBeGreaterThan(0);
    expect(tareas.length).toBeLessThanOrEqual(4);
    for (const t of tareas) expect(t.accion).toMatch(/^(Trabajar|Seguir|Revisar|Mejorar|Cuidar|Salir|Preparar|Reducir|Hablar|Repasar)/);
    const claras = tareas.filter((t) => t.certeza === "claro");
    expect(tareas.slice(0, claras.length)).toEqual(claras);
  });
});

describe("titular del partido", () => {
  it("sin decimales; el factor que más pesó, a favor o 'pese a'", () => {
    const fs = [
      { clave: "porteria" as const, goles: disponible(2.4) },
      { clave: "perdidas" as const, goles: disponible(-0.8) },
      { clave: "sieteMetros" as const, goles: noDisponible<number>("x") },
    ];
    expect(titularPartido(23, 20, fs)).toBe("Ganamos 23-20 desde la portería: 2 goles más de lo habitual");
    expect(titularPartido(20, 23, fs)).toBe("Perdimos 20-23 pese a una buena portería: 2 goles más de lo habitual");
    expect(titularPartido(20, 20, [{ clave: "acierto", goles: disponible(0.3) }])).toBe("Empatamos 20-20 sin un factor que destaque");
    expect(titularPartido(23, 20, fs, false)).toBe("Ganamos desde la portería: 2 goles más de lo habitual");
  });
});
