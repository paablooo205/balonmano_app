import { describe, expect, it } from "vitest";
import type { EventosRow } from "@/types/database";
import { paraLaSemana, tresClaves } from "./conclusiones";
import { analizarFicha } from "./ficha";
import { ev, partidoFixture, tiro } from "./fixtures";
import { analizarJugador, titularJugador } from "./jugador";

/** Partido "a la antigua": sin segundo, sin minuto, sin cambios de pista, sin
 * tiros fuera del rival ni exclusiones suyas, de antes de la captura ampliada.
 * La ficha entera debe calcularse sin romperse y decir por qué falta cada cosa. */
function partidoAntiguo(): EventosRow[] {
  const evs: EventosRow[] = [];
  for (let i = 0; i < 12; i++) {
    evs.push(tiro("propio", i % 3 === 0 ? "parado" : "gol", { jugador_id: i % 2 ? "jon" : "ander", origen: i % 2 ? "lat_izq" : "pivote", zona: (i % 9) + 1 }));
    evs.push(tiro("rival", i % 4 === 0 ? "parado" : "gol", { jugador_id: "unai", zona: ((i + 4) % 9) + 1 }));
  }
  evs.push(ev({ tipo: "perdida", equipo_origen: "propio", resultado: null, jugador_id: "jon" }));
  evs.push(ev({ tipo: "perdida", equipo_origen: "rival", resultado: null, jugador_id: "ander" }));
  evs.push(ev({ tipo: "exclusion", equipo_origen: "propio", resultado: null, jugador_id: "jon" }));
  evs.push(ev({ tipo: "tarjeta", color_tarjeta: "amarilla", equipo_origen: "propio", resultado: null, jugador_id: "ander" }));
  return evs.map((e) => ({ ...e, segundo: null, minuto: null }));
}

const sinNumerosInventados = (x: unknown) => JSON.stringify(x, (_k, v) => (typeof v === "number" && !Number.isFinite(v) ? "NO_FINITO" : v));

describe("ficha de un partido antiguo (sin segundo, sin pista)", () => {
  const partido = partidoFixture({ fecha: "2025-10-01" });
  const eventos = partidoAntiguo();
  const f = analizarFicha(partido, eventos, { partidos: [partido], eventosPorPartido: new Map([["p1", eventos]]) });

  it("cada sección que necesita el tiempo dice por qué no está; nada de NaN ni Infinity", () => {
    expect(f.desarrollo.probabilidad.disponible).toBe(false);
    expect(f.desarrollo.parciales).toMatchObject({ disponible: false, motivo: expect.stringMatching(/segundo/) });
    expect(f.marcador).toMatchObject({ disponible: false, motivo: expect.stringMatching(/segundo/) });
    expect(f.consecuencias).toMatchObject({ disponible: false, motivo: expect.stringMatching(/segundo/) });
    expect(f.tiempos).toEqual({ disponible: false, motivo: "Sin registro de cambios" });
    expect(f.pista.disponible).toBe(false);
    expect(f.desarrollo.titular).toBeNull();
    expect(f.sanciones.sanciones).toHaveLength(0);
    expect(f.sanciones.sinMinuto).toBe(2);
    expect(sinNumerosInventados(f)).not.toContain("NO_FINITO");
  });

  it("lo que no necesita el tiempo sí sale: ataque, porterías, jugadores, factores", () => {
    expect(f.ataque.vias.length).toBeGreaterThan(0);
    expect(f.porterias.nuestrosTiros.tiros).toBe(12);
    expect(f.jugadores.map((j) => j.jugadorId).sort()).toEqual(["ander", "jon", "unai"]);
    expect(f.jugadores.find((j) => j.jugadorId === "jon")!.trasPerdidas).toBeNull();
    expect(f.factores.factores.length).toBe(5);
  });

  it("conclusiones y panel de jugador se calculan sin romperse", () => {
    const nombre = (id: string) => ({ jon: "Jon", ander: "Ander", unai: "Unai" })[id] ?? "";
    expect(() => tresClaves(f, nombre)).not.toThrow();
    expect(() => paraLaSemana(f, nombre)).not.toThrow();
    for (const id of ["jon", "unai"]) {
      const j = analizarJugador(f, id, partido, eventos, { partidos: [partido], eventosPorPartido: new Map([["p1", eventos]]) })!;
      expect(j.tiempo).toEqual({ disponible: false, motivo: "Sin registro de cambios" });
      expect(j.pista.disponible).toBe(false);
      expect(titularJugador(j).length).toBeGreaterThan(0);
      expect(sinNumerosInventados(j)).not.toContain("NO_FINITO");
    }
  });
});
