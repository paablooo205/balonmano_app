import { describe, expect, it } from "vitest";
import type { EventosRow } from "@/types/database";
import { analizarFicha } from "./ficha";
import { ev, partidoFixture, tiro } from "./fixtures";

const vacio = { partidos: [], eventosPorPartido: new Map<string, EventosRow[]>() };
const r = (resultado: "gol" | "parado" | "fuera", segundo: number, portero: string, extra: Partial<EventosRow> = {}) =>
  tiro("rival", resultado, { segundo, jugador_id: portero, ...extra });
const p = (resultado: "gol" | "parado" | "fuera", segundo: number, jugador = "jon") => tiro("propio", resultado, { segundo, jugador_id: jugador });

describe("una misma cosa, una misma cifra", () => {
  it("las paradas de cada portero cuadran entre 'Qué supuso cada acción' y su tarjeta (en juego + 7 m, con y sin zona)", () => {
    const eventos = [
      r("parado", 100, "mikel", { zona: 5 }),
      p("gol", 120),
      r("parado", 200, "mikel", { zona: null }), // sin zona: cuenta igual
      p("fuera", 230),
      r("gol", 300, "mikel", { zona: 1 }),
      p("gol", 330),
      r("parado", 400, "mikel", { es_penalti: true, zona: 5 }),
      p("gol", 430),
      r("gol", 500, "mikel", { es_penalti: true, zona: 3 }),
      p("gol", 530),
      r("parado", 600, "unai", { zona: 7 }),
      p("parado", 630),
    ];
    const f = analizarFicha(partidoFixture(), eventos, vacio);
    if (!f.consecuencias.disponible) throw new Error(f.consecuencias.motivo);
    for (const fila of f.consecuencias.valor.paradas.porJugador) {
      const portero = f.porterias.porteros.find((x) => x.porteroId === fila.jugadorId)!;
      expect(fila.total).toBe(portero.paradas + portero.sieteParados);
      const tarjeta = f.jugadores.find((j) => j.jugadorId === fila.jugadorId)!.portero!;
      expect(tarjeta.paradas + tarjeta.sieteParados).toBe(fila.total);
    }
    expect(f.porterias.porteros.find((x) => x.porteroId === "mikel")).toMatchObject({ paradas: 2, tirosAPuerta: 3, sieteParados: 1, sieteRecibidos: 2 });
  });

  it("un tiro fallado solo 'acaba en gol suyo' si el gol llega en la posesión que abrió ese fallo", () => {
    const eventos = [
      p("fuera", 100),
      ev({ tipo: "perdida", equipo_origen: "rival", resultado: null, segundo: 120, jugador_id: "asier" }), // la recuperamos
      p("parado", 140, "ander"), // ese fallo abre la siguiente posesión suya
      r("gol", 145, "unai", { zona: 1 }),
    ];
    const f = analizarFicha(partidoFixture(), eventos, vacio);
    if (!f.consecuencias.disponible) throw new Error();
    const porJugador = Object.fromEntries(f.consecuencias.valor.fallos.porJugador.map((x) => [x.jugadorId, [x.gol, x.contra]]));
    expect(porJugador).toEqual({ jon: [0, 0], ander: [1, 1] });
  });
});
