import { describe, expect, it } from "vitest";
import type { EventosRow, PartidosRow } from "@/types/database";
import { K_PRIOR } from "./constantes";
import { analizarFicha } from "./ficha";
import { ev, partidoFixture, tiro } from "./fixtures";
import { analizarJugador, fraseConSin, fraseTendencia, repartirSaldo, textoAciertoJugador, titularJugador, type PuntoTendencia } from "./jugador";
import { redondear } from "./textos";
import { estimarTasa } from "./xg";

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
  // Ander no ha tirado nunca antes: su referencia es la del equipo.
  evsHoy.push(tiro("propio", "gol", { segundo: 2000, jugador_id: "ander", origen: "pivote" }), tiro("propio", "fuera", { segundo: 2100, jugador_id: "ander", origen: "pivote" }));
  const contexto = { partidos: [anterior, hoy], eventosPorPartido: new Map([["ant", evsAnt], ["hoy", evsHoy]]) };
  const f = analizarFicha(hoy, evsHoy, contexto);
  const j = analizarJugador(f, "jon", hoy, evsHoy, contexto)!;
  const fila = (clave: string) => j.saldo.find((x) => x.clave === clave)!.goles;

  it("un solo listón de tiro por lanzamiento: su acierto en ese tipo en otros partidos, encogido al del equipo", () => {
    const esperado = estimarTasa(4, 10, f.modelos.xg.exterior, K_PRIOR);
    expect(j.tiro.vias).toEqual([expect.objectContaining({ via: "exterior", goles: 6, tiros: 6, conHistorial: true })]);
    expect(j.tiro.vias[0].normal).toBeCloseTo(esperado);
    expect(j.fila.normalAcierto).toBeCloseTo(esperado);
    expect(j.fila.saldo.tiro).toBeCloseTo(6 - 6 * esperado);
    // La frase dice la cifra de la fila "Su tiro" (sin restos de otras filas).
    expect(fila("tiro")).toBe(redondear(6 - 6 * esperado));
    expect(j.tiro.tono).toBe("bueno"); // el chip del bloque va con la frase
    expect(textoAciertoJugador(j.tiro.golesMasQueSuele, true)).toBe(`Marcó ${fila("tiro")} goles más de lo que suele con esos tiros`);
  });

  it("pérdidas frente a lo normal por pérdida (no todas las que acabaron en gol)", () => {
    // 6 pérdidas, 3 acabaron en gol; lo normal (sin temporada) es la referencia fija de 5 de cada 10.
    expect(f.consecuencias.disponible && f.consecuencias.valor.normales.perdidas.valor).toBeCloseTo(0.5);
    expect(j.fila.saldo.perdidas).toBeCloseTo(6 * 0.5 - 3);
    expect(fila("perdidas")).toBe(0);
  });

  it("las filas del saldo son enteras y suman el saldo de su tarjeta", () => {
    for (const x of j.saldo) expect(Number.isInteger(x.goles)).toBe(true);
    expect(j.saldo.reduce((s, x) => s + x.goles, 0)).toBe(redondear(j.fila.impacto));
    expect(j.fila.impacto).toBeCloseTo(
      j.fila.saldo.tiro + (j.fila.saldo.robos ?? 0) + (j.fila.saldo.perdidas ?? 0) + (j.fila.saldo.fallos ?? 0),
    );
  });

  it("sin partidos anteriores, su listón es el del equipo y se dice así", () => {
    const a = analizarJugador(f, "ander", hoy, evsHoy, contexto)!;
    expect(a.tiro.conHistorial).toBe(false);
    expect(a.tiro.vias[0]).toMatchObject({ via: "pivote", conHistorial: false });
    expect(a.tiro.vias[0].normal).toBeCloseTo(f.modelos.xg.pivote);
    expect(a.fila.normalAcierto).toBeCloseTo(f.modelos.xg.pivote);
    expect(textoAciertoJugador(1, false)).toBe("Marcó 1 gol más de lo que suele marcar el equipo con esos tiros");
  });

  it("tendencia con este partido al final y titular en palabras", () => {
    expect(j.tendencia.map((p) => [p.rival, p.goles, p.tiros, p.actual])).toEqual([["Ademar", 4, 10, false], ["Rival", 6, 6, true]]);
    expect(titularJugador(j)).toBe("Su mejor partido en tiro: 6 de 6; sus 6 pérdidas costaron 3 goles a la contra");
    expect(j.balon.perdidas).toHaveLength(6);
  });
});

describe("acierto del jugador en palabras", () => {
  it("en tercera persona, sin decimales y sin sacar conclusiones que no da el dato", () => {
    expect(textoAciertoJugador(-3, true)).toBe("Marcó 3 goles menos de lo que suele con esos tiros");
    expect(textoAciertoJugador(1, true)).toBe("Marcó 1 gol más de lo que suele con esos tiros");
    expect(textoAciertoJugador(0, true)).toBe("Marcó lo que suele con esos tiros");
  });
});

describe("portero o jugador de campo", () => {
  it("un jugador de campo con un tiro rival apuntado a su nombre por error no pasa a ser portero", () => {
    const evs = [
      tiro("propio", "gol", { segundo: 100, jugador_id: "jon", origen: "lat_izq" }),
      tiro("propio", "parado", { segundo: 200, jugador_id: "jon", origen: "lat_izq" }),
      ev({ tipo: "perdida", equipo_origen: "propio", resultado: null, segundo: 300, jugador_id: "jon" }),
      tiro("rival", "parado", { segundo: 320, jugador_id: "jon", zona: 5 }),
      tiro("rival", "gol", { segundo: 400, jugador_id: "mikel", zona: 1 }),
      tiro("rival", "parado", { segundo: 500, jugador_id: "mikel", zona: 2 }),
    ];
    const p = partidoFixture();
    const f = analizarFicha(p, evs, { partidos: [p], eventosPorPartido: new Map([["p1", evs]]) });
    expect(f.jugadores.find((x) => x.jugadorId === "jon")!.portero).toBeNull();
    expect(f.jugadores.find((x) => x.jugadorId === "mikel")!.portero).not.toBeNull();
    // Tampoco cuenta como portero en Porterías (ni en las claves que salen de ahí).
    expect(f.porterias.porteros.map((p) => p.porteroId)).toEqual(["mikel"]);
  });
});

describe("reparto del saldo en goles enteros (resto mayor)", () => {
  it("0,4 y 0,45 suman 1: se lo lleva la fila de 0,45, no 'su tiro' por defecto", () => {
    expect(
      repartirSaldo([
        { clave: "tiro", valor: 0.4, acciones: 3 },
        { clave: "robos", valor: 0.45, acciones: 2 },
      ]),
    ).toEqual([
      { clave: "tiro", goles: 0 },
      { clave: "robos", goles: 1 },
    ]);
  });

  it("sin tiros, 'su tiro' es 0 y nunca recibe el resto", () => {
    expect(
      repartirSaldo([
        { clave: "tiro", valor: 0, acciones: 0 },
        { clave: "robos", valor: 0.45, acciones: 1 },
        { clave: "perdidas", valor: 0.4, acciones: 1 },
      ]),
    ).toEqual([
      { clave: "tiro", goles: 0 },
      { clave: "robos", goles: 1 },
      { clave: "perdidas", goles: 0 },
    ]);
  });

  it("con negativos, las filas suman el total redondeado", () => {
    const r = repartirSaldo([
      { clave: "tiro", valor: -2.4, acciones: 6 },
      { clave: "robos", valor: -0.3, acciones: 1 },
      { clave: "fallos", valor: 0.6, acciones: 4 },
    ]);
    expect(r.reduce((s, x) => s + x.goles, 0)).toBe(-2);
    expect(r).toEqual([
      { clave: "tiro", goles: -2 },
      { clave: "robos", goles: 0 },
      { clave: "fallos", goles: 0 },
    ]);
  });

  it("en el panel: un jugador sin tiros nunca enseña 'Su tiro +1'", () => {
    const p = partidoFixture({ id: "pr" });
    const evs: EventosRow[] = [];
    for (let i = 0; i < 3; i++) {
      evs.push(ev({ tipo: "perdida", equipo_origen: "rival", resultado: null, segundo: 100 + i * 300, jugador_id: "asier" }));
      evs.push(tiro("propio", i < 2 ? "gol" : "parado", { segundo: 120 + i * 300, jugador_id: "jon", origen: "pivote" }));
      evs.push(tiro("rival", "parado", { segundo: 200 + i * 300, jugador_id: "unai", zona: 5 }));
    }
    const ctx = { partidos: [p], eventosPorPartido: new Map([["pr", evs]]) };
    const fp = analizarFicha(p, evs, ctx);
    const a = analizarJugador(fp, "asier", p, evs, ctx)!;
    expect(a.tiro.tiros).toBe(0);
    expect(a.saldo.find((x) => x.clave === "tiro")!.goles).toBe(0);
    expect(a.saldo.reduce((s, x) => s + x.goles, 0)).toBe(redondear(a.fila.impacto));
  });
});

describe("historial suficiente para hablar de 'lo suyo'", () => {
  it("con menos de 5 tiros de ese tipo en otros partidos, su listón se encoge igual pero no se llama 'lo normal en su caso'", () => {
    const ant = partidoFixture({ id: "a", fecha: "2026-11-01" });
    const hoy = partidoFixture({ id: "h", fecha: "2026-11-10" });
    const previos = [0, 1, 2].map((i) => tiro("propio", "gol", { segundo: 100 + i * 100, jugador_id: "iker", origen: "pivote", partido_id: "a" }));
    const evs = [tiro("propio", "parado", { segundo: 100, jugador_id: "iker", origen: "pivote", partido_id: "h" })];
    const ctx = { partidos: [ant, hoy], eventosPorPartido: new Map([["a", previos], ["h", evs]]) };
    const f = analizarFicha(hoy, evs, ctx);
    const fila = f.jugadores.find((x) => x.jugadorId === "iker")!;
    expect(fila.conHistorial).toBe(false);
    expect(fila.esperadoPorVia.pivote).toMatchObject({ conHistorial: false });
    expect(fila.esperadoPorVia.pivote!.normal).toBeGreaterThan(f.modelos.xg.pivote);
  });
});
