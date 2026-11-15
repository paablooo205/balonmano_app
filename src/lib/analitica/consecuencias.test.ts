import { describe, expect, it } from "vitest";
import type { EventoPartido, EventosRow } from "@/types/database";
import { analizarConsecuencias, consecuenciasPartido, exclusionesDeJugador, type ConsecuenciasPartido } from "./consecuencias";
import { REFERENCIA_CONSECUENCIAS } from "./constantes";
import { ev, partidoFixture, tiro } from "./fixtures";
import { SIN_FUERA_RIVAL } from "./posesiones";

const perdida = (equipo: "propio" | "rival", segundo: number, jugador: string | null = null) =>
  ev({ tipo: "perdida", equipo_origen: equipo, resultado: null, segundo, jugador_id: jugador });
const t = (equipo: "propio" | "rival", resultado: "gol" | "parado" | "fuera" | "poste", segundo: number, jugador: string | null = null, extra: Partial<EventosRow> = {}) =>
  tiro(equipo, resultado, { segundo, jugador_id: jugador, ...extra });

function calcular(eventos: EventosRow[], jsonb: EventoPartido[] = []): ConsecuenciasPartido {
  const r = consecuenciasPartido(partidoFixture({ estadisticas: { eventos: jsonb } }), eventos);
  if (!r.disponible) throw new Error(r.motivo);
  return r.valor;
}

function siete(tipo: "siete_cometido" | "siete_provocado", segundo: number | null, jugador: string | null): EventoPartido {
  return { id: `s-${tipo}-${segundo}`, tipo, jugador_id: jugador, minuto: segundo === null ? null : Math.floor(segundo / 60) + 1, segundo, creado_en: "2026-01-01T00:00:00Z" };
}

describe("cadena de posesiones tras una pérdida nuestra", () => {
  it("gol suyo a los 6 s: gol y a la contra, atribuido a quien la perdió", () => {
    const c = calcular([perdida("propio", 100, "jon"), t("rival", "gol", 106)]);
    expect(c.perdidas.total).toBe(1);
    expect(c.perdidas.gol).toBe(1);
    expect(c.perdidas.contra).toBe(1);
    expect(c.perdidas.porJugador).toEqual([expect.objectContaining({ jugadorId: "jon", total: 1, gol: 1, contra: 1 })]);
  });

  it("la contra llega como mucho a los 10 s; a los 11 s ya no es contra pero sigue siendo gol", () => {
    const c = calcular([perdida("propio", 100, "a"), t("rival", "gol", 110), perdida("propio", 200, "b"), t("rival", "gol", 211)]);
    expect(c.perdidas.gol).toBe(2);
    expect(c.perdidas.contra).toBe(1);
    expect(c.perdidas.acciones.map((x) => x.contra)).toEqual([true, false]);
  });

  it("la posesión acaba en el siguiente evento que la cierra, aunque haya exclusiones o tiempos muertos por medio", () => {
    const c = calcular([
      perdida("propio", 100, "a"),
      ev({ tipo: "exclusion", equipo_origen: "propio", resultado: null, segundo: 120 }),
      ev({ tipo: "tiempo_muerto", equipo_origen: "propio", resultado: null, segundo: 130 }),
      t("rival", "gol", 150),
    ]);
    expect(c.perdidas.acciones[0]).toMatchObject({ desenlace: "gol", contra: false, segundoFin: 150 });
  });

  it("si la recuperamos (robo) o el rival falla, no hay gol", () => {
    const c = calcular([perdida("propio", 100, "a"), perdida("rival", 120, "b"), t("propio", "gol", 130), perdida("propio", 200, "a"), t("rival", "parado", 230)]);
    expect(c.perdidas.acciones.map((x) => x.desenlace)).toEqual(["perdida", "tiro"]);
    expect(c.perdidas.gol).toBe(0);
  });

  it("el descanso corta la posesión: una pérdida al final de la 1ª parte acaba en 'fin de parte'", () => {
    const c = calcular([perdida("propio", 1795, "a"), t("rival", "gol", 1805), perdida("propio", 3590, "b")]);
    expect(c.perdidas.acciones.map((x) => x.desenlace)).toEqual(["fin_parte", "fin_parte"]);
    expect(c.perdidas.finParte).toBe(2);
  });

  it("si lo siguiente que se registra es otra posesión nuestra, el final de la suya no consta (sin dato, no se inventa)", () => {
    const c = calcular([perdida("propio", 100, "a"), t("propio", "gol", 140), t("rival", "gol", 150)]);
    expect(c.perdidas.acciones[0].desenlace).toBe("sin_dato");
    expect(c.perdidas.sinDato).toBe(1);
  });

  it("con el mismo segundo, decide el orden de registro (creado_en)", () => {
    const p = perdida("propio", 100, "a");
    const g = t("rival", "gol", 100);
    // g se registró después aunque llegue antes en la lista.
    const c = calcular([g, p]);
    expect(c.perdidas.acciones[0].desenlace).toBe("gol");
  });

  it("varios jugadores: lista por jugador ordenada por goles que costaron", () => {
    const c = calcular([
      perdida("propio", 100, "ander"),
      t("rival", "parado", 130),
      perdida("propio", 200, "jon"),
      t("rival", "gol", 205),
      perdida("propio", 300, "jon"),
      t("rival", "gol", 340),
      perdida("propio", 400, null),
      t("rival", "gol", 420),
    ]);
    expect(c.perdidas.porJugador.map((f) => [f.jugadorId, f.total, f.gol, f.contra])).toEqual([
      ["jon", 2, 2, 1],
      [null, 1, 1, 0],
      ["ander", 1, 0, 0],
    ]);
  });
});

describe("robos, paradas y tiros fallados", () => {
  it("robo nuestro: desenlace de NUESTRA posesión siguiente, atribuido a quien robó", () => {
    const c = calcular([perdida("rival", 100, "asier"), t("propio", "gol", 104, "xabier"), perdida("rival", 200, "asier"), perdida("propio", 230, "jon")]);
    expect(c.robos.porJugador).toEqual([expect.objectContaining({ jugadorId: "asier", total: 2, gol: 1, contra: 1, perdida: 1 })]);
  });

  it("parada de nuestro portero (incluido un 7 m): lo que hicimos con ese balón, por portero", () => {
    const c = calcular([
      t("rival", "parado", 100, "unai"),
      t("propio", "gol", 130, "jon"),
      t("rival", "parado", 200, "unai", { es_penalti: true }),
      t("propio", "fuera", 240, "jon"),
    ]);
    expect(c.paradas.porJugador).toEqual([expect.objectContaining({ jugadorId: "unai", total: 2, gol: 1, tiro: 1, contra: 0 })]);
  });

  it("tiro nuestro fallado (fuera, poste o parado): ¿nos la metieron a la contra?", () => {
    const c = calcular([
      t("propio", "parado", 100, "jon"),
      t("rival", "gol", 105),
      t("propio", "poste", 200, "jon"),
      t("rival", "gol", 230),
      t("propio", "gol", 300, "jon"),
      t("rival", "fuera", 320),
    ]);
    expect(c.fallos.total).toBe(2);
    expect(c.fallos.porJugador).toEqual([expect.objectContaining({ jugadorId: "jon", total: 2, gol: 2, contra: 1 })]);
  });

  it("una acción sin segundo cuenta en el total pero sin desenlace", () => {
    const eventos = [
      ...Array.from({ length: 10 }, (_, i) => t("propio", "gol", 1000 + i * 20)),
      perdida("propio", 0, "a"),
    ];
    eventos[eventos.length - 1] = { ...eventos[eventos.length - 1], segundo: null };
    const c = calcular(eventos);
    expect(c.perdidas.total).toBe(1);
    expect(c.perdidas.sinDato).toBe(1);
  });
});

describe("exclusiones con su parcial", () => {
  it("parcial en [segundo, segundo+120), recortado al final del partido", () => {
    const c = calcular([
      ev({ tipo: "exclusion", equipo_origen: "propio", resultado: null, segundo: 600, jugador_id: "asier" }),
      t("rival", "gol", 610),
      t("propio", "gol", 650),
      t("rival", "gol", 719),
      t("rival", "gol", 720),
      ev({ tipo: "exclusion", equipo_origen: "rival", resultado: null, segundo: 3550 }),
      t("propio", "gol", 3580),
    ]);
    expect(c.exclusiones).toEqual([
      expect.objectContaining({ equipo: "propio", jugadorId: "asier", segundo: 600, fin: 720, golesFavor: 1, golesContra: 2 }),
      expect.objectContaining({ equipo: "rival", segundo: 3550, fin: 3600, golesFavor: 1, golesContra: 0 }),
    ]);
  });

  it("una sanción al banquillo la cumple un jugador pero cuenta al equipo, no a él", () => {
    const c = calcular([
      ev({ tipo: "exclusion", equipo_origen: "propio", resultado: null, segundo: 600, jugador_id: "ander", oficial: 1 }),
      t("rival", "gol", 650),
    ]);
    expect(c.exclusiones[0]).toMatchObject({ equipo: "propio", jugadorId: null, cumple: "ander", oficial: 1, golesContra: 1 });
    expect(exclusionesDeJugador(c.exclusiones, "ander")).toBe(0);
  });

  it("la roja también deja 2' con uno menos", () => {
    const c = calcular([ev({ tipo: "tarjeta", color_tarjeta: "roja", equipo_origen: "propio", resultado: null, segundo: 900, jugador_id: "x" }), t("rival", "gol", 930)]);
    expect(c.exclusiones[0]).toMatchObject({ roja: true, golesContra: 1 });
  });
});

describe("7 metros cometidos y provocados", () => {
  it("cada 7 m se enlaza con el siguiente lanzamiento de 7 m del equipo que lo tira", () => {
    const c = calcular(
      [t("rival", "gol", 910, "unai", { es_penalti: true }), t("propio", "parado", 1210, "ander", { origen: "7m" }), t("propio", "gol", 1300, "jon")],
      [siete("siete_cometido", 900, "gorka"), siete("siete_provocado", 1200, "iker")],
    );
    expect(c.siete.disponible).toBe(true);
    if (!c.siete.disponible) return;
    expect(c.siete.valor.map((s) => [s.tipo, s.jugadorId, s.resultado, s.lanzadorId])).toEqual([
      ["siete_cometido", "gorka", "gol", "unai"],
      ["siete_provocado", "iker", "parado", "ander"],
    ]);
  });

  it("sin lanzamiento en la ventana, o sin hora, no se enlaza (resultado null)", () => {
    const c = calcular([t("propio", "gol", 1000, "x"), t("propio", "gol", 2000, "ander", { es_penalti: true })], [siete("siete_provocado", 100, "a"), siete("siete_provocado", null, "b")]);
    if (!c.siete.disponible) throw new Error();
    expect(c.siete.valor.map((s) => s.resultado)).toEqual([null, null]);
  });

  it("si ningún 7 m apuntado tiene hora, se dice que no se puede enlazar", () => {
    const c = calcular([t("propio", "gol", 1000)], [siete("siete_cometido", null, "a")]);
    expect(c.siete.disponible).toBe(false);
  });
});

describe("partido sin segundo", () => {
  it("no se calcula nada: motivo, nunca ceros inventados", () => {
    const r = consecuenciasPartido(partidoFixture(), [perdida("propio", 0, "a"), t("rival", "gol", 0)].map((e) => ({ ...e, segundo: null })));
    expect(r.disponible).toBe(false);
    if (!r.disponible) expect(r.motivo).toMatch(/segundo/);
  });
});

describe("lo normal de la temporada", () => {
  const partido = partidoFixture({ id: "hoy" });
  const hoy = [perdida("propio", 100, "a", ), t("rival", "gol", 105)].map((e) => ({ ...e, partido_id: "hoy" }));
  const otro = (id: string, golesTrasPerdida: number) => {
    const evs: EventosRow[] = [];
    for (let i = 0; i < 4; i++) {
      evs.push(perdida("propio", 100 + i * 100, "a"), t("rival", i < golesTrasPerdida ? "gol" : "parado", 130 + i * 100));
    }
    return { partido: partidoFixture({ id }), eventos: evs.map((e) => ({ ...e, partido_id: id })) };
  };

  it("excluye el partido analizado y, con menos de 3 partidos, mezcla con la referencia fija", () => {
    const o = otro("o1", 2); // 2 de 4 = 0.5
    const contexto = { partidos: [partido, o.partido], eventosPorPartido: new Map([["hoy", hoy], ["o1", o.eventos]]) };
    const r = analizarConsecuencias(partido, hoy, contexto);
    if (!r.disponible) throw new Error(r.motivo);
    const fijo = REFERENCIA_CONSECUENCIAS.perdidas;
    expect(r.valor.normales.perdidas.n).toBe(1);
    expect(r.valor.normales.perdidas.valor).toBeCloseTo((0.5 + 3 * fijo) / 4);
  });

  it("con 3 o más partidos usa su media", () => {
    const os = [otro("o1", 1), otro("o2", 2), otro("o3", 3)];
    const contexto = {
      partidos: [partido, ...os.map((x) => x.partido)],
      eventosPorPartido: new Map([["hoy", hoy], ...os.map((x): [string, EventosRow[]] => [x.partido.id, x.eventos])]),
    };
    const r = analizarConsecuencias(partido, hoy, contexto);
    if (!r.disponible) throw new Error(r.motivo);
    expect(r.valor.normales.perdidas).toMatchObject({ n: 3, mezclada: false });
    expect(r.valor.normales.perdidas.valor).toBeCloseTo(0.5);
    // Y la valoración del partido: 1 de 1 frente a 5 de cada 10, peor de lo normal.
    expect(r.valor.valoracion.perdidas.tono).toBe("malo");
  });
});

describe("lo normal solo sale de partidos que registraban lo que mide", () => {
  const ANTIGUA = "2026-10-01"; // antes de la captura ampliada
  const conPerdidas = (id: string, fecha: string, goles: number, conFueraRival: boolean) => {
    const evs: EventosRow[] = [];
    for (let i = 0; i < 4; i++) {
      evs.push(perdida("propio", 100 + i * 100, "a"), t("rival", i < goles ? "gol" : "parado", 130 + i * 100));
    }
    if (conFueraRival) evs.push(t("rival", "fuera", 1500));
    return { partido: partidoFixture({ id, fecha }), eventos: evs.map((e) => ({ ...e, partido_id: id })) };
  };

  it("pérdidas y fallos: no cuentan los partidos sin tiros del rival fuera registrados", () => {
    const partido = partidoFixture({ id: "hoy" });
    const hoy = [perdida("propio", 100, "a"), t("rival", "gol", 105)].map((e) => ({ ...e, partido_id: "hoy" }));
    // Tres partidos válidos (1 de 4) y uno antiguo sin fuera del rival (4 de 4): este no debe contar.
    const os = [
      conPerdidas("o1", "2026-11-06", 1, false),
      conPerdidas("o2", "2026-11-07", 1, false),
      conPerdidas("o3", ANTIGUA, 1, true),
      conPerdidas("viejo", ANTIGUA, 4, false),
    ];
    const contexto = {
      partidos: [partido, ...os.map((x) => x.partido)],
      eventosPorPartido: new Map([["hoy", hoy], ...os.map((x): [string, EventosRow[]] => [x.partido.id, x.eventos])]),
    };
    const r = analizarConsecuencias(partido, hoy, contexto);
    if (!r.disponible) throw new Error(r.motivo);
    expect(r.valor.normales.perdidas).toMatchObject({ n: 3, mezclada: false });
    expect(r.valor.normales.perdidas.valor).toBeCloseTo(0.25);
    // Las paradas no dependen de eso: cuentan todos los que las tienen.
    expect(r.valor.normales.paradas.n).toBe(3); // "viejo" no tiene paradas
  });

  it("exclusión del rival: solo partidos que registraban las exclusiones del rival", () => {
    const partido = partidoFixture({ id: "hoy" });
    const hoy = [t("propio", "gol", 100)].map((e) => ({ ...e, partido_id: "hoy" }));
    const excl = (id: string, fecha: string, rival: boolean) => ({
      partido: partidoFixture({ id, fecha }),
      eventos: [
        ev({ tipo: "exclusion", equipo_origen: "propio", resultado: null, segundo: 600 }),
        ...(rival ? [ev({ tipo: "exclusion", equipo_origen: "rival", resultado: null, segundo: 900 })] : []),
        t("propio", "gol", 950),
      ].map((e) => ({ ...e, partido_id: id })),
    });
    // o2 es antiguo y no tiene exclusiones del rival: no se sabe si las hubo.
    const os = [excl("o1", ANTIGUA, true), excl("o2", ANTIGUA, false), excl("o3", "2026-11-08", false)];
    const contexto = {
      partidos: [partido, ...os.map((x) => x.partido)],
      eventosPorPartido: new Map([["hoy", hoy], ...os.map((x): [string, EventosRow[]] => [x.partido.id, x.eventos])]),
    };
    const r = analizarConsecuencias(partido, hoy, contexto);
    if (!r.disponible) throw new Error(r.motivo);
    expect(r.valor.normales.netoExclusionRival.n).toBe(1);
    expect(r.valor.normales.netoExclusionPropia.n).toBe(3);
  });

  it("si el partido analizado no registraba los tiros del rival fuera, pérdidas y fallos no se valoran (con nota)", () => {
    const partido = partidoFixture({ id: "hoy", fecha: ANTIGUA });
    const hoy = [perdida("propio", 100, "a"), t("rival", "gol", 105), t("propio", "parado", 200, "a"), t("rival", "gol", 204)].map((e) => ({
      ...e,
      partido_id: "hoy",
    }));
    const r = analizarConsecuencias(partido, hoy, { partidos: [partido], eventosPorPartido: new Map([["hoy", hoy]]) });
    if (!r.disponible) throw new Error(r.motivo);
    expect(r.valor.valoracion.perdidas).toMatchObject({ tono: "igual", certeza: null });
    expect(r.valor.valoracion.fallos).toMatchObject({ tono: "igual", certeza: null });
    expect(r.valor.notas.perdidas).toBe(SIN_FUERA_RIVAL);
    expect(r.valor.notas.fallos).toBe(SIN_FUERA_RIVAL);
    expect(r.valor.notas.robos).toBeUndefined();
  });
});
