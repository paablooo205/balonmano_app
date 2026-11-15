import { describe, expect, it } from "vitest";
import type { EventosRow, PartidosRow } from "@/types/database";
import { analizarFicha } from "./ficha";
import { ev, partidoFixture, tiro } from "./fixtures";
import { analizarJugador, fraseConSin, fraseTendencia, titularJugador, type PuntoTendencia } from "./jugador";

const punto = (goles: number, tiros: number, actual = false, evitados: number | null = null): PuntoTendencia => ({
  partidoId: `p${goles}${tiros}`, rival: "R", fecha: "2026-10-01", goles, tiros, evitados, actual,
});

describe("tendencia del jugador", () => {
  it("racha al final, por encima o por debajo de su normal", () => {
    expect(fraseTendencia([punto(1, 6), punto(4, 6), punto(5, 6), punto(6, 6, true)], 0.4, false)).toBe("Tercer partido seguido por encima de su normal en tiro");
    expect(fraseTendencia([punto(4, 6), punto(1, 6, true)], 0.4, false)).toBe("Hoy, por debajo de su normal en tiro");
    expect(fraseTendencia([punto(2, 5, true)], 0.4, false)).toBe("Hoy, en su línea de siempre");
    expect(fraseTendencia([punto(0, 0, false, 1.4), punto(0, 0, true, 2.2)], null, true)).toBe("Segundo partido seguido parando más de lo esperado");
  });

  it("con/sin él en pista, en goles de cada 10 ataques", () => {
    expect(fraseConSin({ con: 0.2, sin: -0.1, diferencia: 0.3, posesionesCon: 40, posesionesSin: 20 })).toBe(
      "Con él en pista, 2 goles más que ellos cada 10 ataques; sin él, 1 gol menos que ellos cada 10 ataques",
    );
  });
});

describe("panel del jugador", () => {
  const anterior = partidoFixture({ id: "ant", fecha: "2026-11-01", rival: "Ademar" }) as PartidosRow;
  const hoy = partidoFixture({ id: "hoy", fecha: "2026-11-10" }) as PartidosRow;
  const evsAnt: EventosRow[] = [];
  for (let i = 0; i < 10; i++) evsAnt.push(tiro("propio", i < 4 ? "gol" : "parado", { segundo: 60 + i * 200, jugador_id: "jon", origen: "lat_izq", zona: 5, partido_id: "ant" }));
  const evsHoy: EventosRow[] = [];
  for (let i = 0; i < 6; i++) {
    evsHoy.push(tiro("propio", "gol", { segundo: 60 + i * 300, jugador_id: "jon", origen: "lat_izq", zona: 1 }));
    evsHoy.push(ev({ tipo: "perdida", equipo_origen: "propio", resultado: null, segundo: 160 + i * 300, jugador_id: "jon" }));
    evsHoy.push(tiro("rival", i < 3 ? "gol" : "parado", { segundo: 166 + i * 300, jugador_id: "unai", zona: 5 }));
  }
  const contexto = { partidos: [anterior, hoy], eventosPorPartido: new Map([["ant", evsAnt], ["hoy", evsHoy]]) };
  const f = analizarFicha(hoy, evsHoy, contexto);
  const j = analizarJugador(f, "jon", hoy, evsHoy, contexto)!;

  it("saldo desglosado que suma lo de su tarjeta", () => {
    const suma = j.saldo.reduce((s, x) => s + x.goles, 0);
    expect(suma).toBeCloseTo(j.fila.impacto);
    expect(j.saldo.find((x) => x.clave === "perdidas")!.goles).toBe(-3);
  });

  it("tendencia con este partido al final y titular en palabras", () => {
    expect(j.tendencia.map((p) => [p.rival, p.goles, p.tiros, p.actual])).toEqual([["Ademar", 4, 10, false], ["Rival", 6, 6, true]]);
    expect(titularJugador(j)).toBe("Su mejor partido en tiro: 6 de 6; sus 6 pérdidas costaron 3 goles a la contra");
    expect(j.balon.perdidas).toHaveLength(6);
    expect(j.tiro.vias).toEqual([expect.objectContaining({ via: "exterior", goles: 6, tiros: 6 })]);
  });
});

describe("acierto del jugador en palabras", () => {
  it("en tercera persona y sin decimales", async () => {
    const { textoAciertoJugador } = await import("./jugador");
    expect(textoAciertoJugador(-2.6)).toBe("Marcó 3 goles menos de lo que suelen dar esos tiros: le faltó acierto, no ocasiones");
    expect(textoAciertoJugador(1.2)).toBe("Marcó 1 gol más de lo que suelen dar esos tiros");
    expect(textoAciertoJugador(0.3)).toBe("Marcó lo que suelen dar esos tiros");
  });
});
