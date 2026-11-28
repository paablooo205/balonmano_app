import { describe, expect, it } from "vitest";
import { normalizarEventos } from "@/lib/partidoStats";
import { analizarFicha } from "./ficha";
import { ev, partidoFixture, tiro } from "./fixtures";
import { cabeceraNormalTiro, fraseNormalTiro, fraseViasTiro, nombreViaTiro, titularTiro } from "./textos";
import {
  agruparPorPuesto, alternarGrupo, alternarJugador, contar, estadoGrupo, grupoPuesto, MIN_TIROS_NORMAL_TIRO, reporteTiro, resumenFiltro, sujetoFiltro,
  SIN_TEMPORADA_TIRO, type JugadorFiltro,
} from "./tiro";

const p = (resultado: "gol" | "parado" | "fuera" | "poste", o: Parameters<typeof tiro>[2] = {}) => tiro("propio", resultado, o);

// Partido: Jon (lateral) 3 tiros, Ander (pivote) 3, un 7 m de Jon, y tiros rivales que no cuentan.
const partido = normalizarEventos([
  p("gol", { jugador_id: "jon", origen: "lat_izq", zona: 1 }),
  p("parado", { jugador_id: "jon", origen: "lat_izq", zona: 5 }),
  p("fuera", { jugador_id: "jon", origen: "9m" }),
  p("gol", { jugador_id: "ander", origen: "pivote", zona: 1 }),
  p("gol", { jugador_id: "ander", origen: "pivote", zona: null }),
  p("poste", { jugador_id: "ander", origen: "pivote" }),
  // 7 m guardado a la antigua: origen "7m" sin es_penalti.
  p("gol", { jugador_id: "jon", origen: "7m", zona: 3 }),
  p("parado", { jugador_id: null, origen: "7m", es_penalti: true, zona: null }),
  tiro("rival", "gol", { zona: 2 }),
  ev({ tipo: "perdida", jugador_id: "jon" }),
]);

describe("reporteTiro", () => {
  const r = reporteTiro(partido, []);

  it("totales y desenlaces de todo el equipo (solo tiros nuestros)", () => {
    expect(r.total).toEqual({ tiros: 8, goles: 4, parados: 2, fuera: 1, poste: 1, sinResultado: 0 });
  });

  it("juego abierto y 7 m por separado, con el 7 m antiguo normalizado", () => {
    expect(r.juego.conteo.tiros).toBe(6);
    expect(r.siete.conteo).toMatchObject({ tiros: 2, goles: 1, parados: 1 });
  });

  it("por zona solo los tiros a puerta; sin zona se cuentan aparte", () => {
    expect(r.juego.celdas[0]).toEqual({ zona: 1, aPuerta: 2, goles: 2 });
    expect(r.juego.celdas[4]).toEqual({ zona: 5, aPuerta: 1, goles: 0 });
    expect(r.juego.celdas.reduce((s, c) => s + c.aPuerta, 0)).toBe(3);
    expect(r.juego.aPuertaSinZona).toBe(1);
    expect(r.juego.maxZona).toBe(2);
    expect(r.siete.celdas[2]).toEqual({ zona: 3, aPuerta: 1, goles: 1 });
    expect(r.siete.aPuertaSinZona).toBe(1);
  });

  it("por posición de lanzamiento, en el orden de la ficha", () => {
    expect(r.vias.map((v) => v.via)).toEqual(["exterior", "pivote", "7m"]);
    expect(r.vias[0].conteo).toMatchObject({ tiros: 3, goles: 1, fuera: 1 });
    expect(r.vias[1].conteo).toMatchObject({ tiros: 3, goles: 2, poste: 1 });
  });

  it("por jugador: todos los que tiraron, por goles y luego acierto; 7 m aparte", () => {
    expect(r.jugadores.map((j) => j.jugadorId)).toEqual(["ander", "jon", null]);
    const jon = r.jugadores.find((j) => j.jugadorId === "jon")!;
    expect(jon.conteo).toMatchObject({ tiros: 4, goles: 2, parados: 1, fuera: 1 });
    expect(jon.siete).toEqual({ tiros: 1, goles: 1 });
  });

  it("con selección: todo se recalcula para esos jugadores, la tabla sigue con todos", () => {
    const solo = reporteTiro(partido, [], new Set(["jon"]));
    expect(solo.total).toMatchObject({ tiros: 4, goles: 2, fuera: 1, poste: 0 });
    expect(solo.siete.conteo.tiros).toBe(1);
    expect(solo.vias.map((v) => v.via)).toEqual(["exterior", "7m"]);
    expect(solo.juego.celdas[0].aPuerta).toBe(1);
    expect(solo.jugadores).toHaveLength(3);
  });

  it("sin tiros: todo a cero, sin inventar lo normal", () => {
    const vacio = reporteTiro([tiro("rival", "gol")], []);
    expect(vacio.total.tiros).toBe(0);
    expect(vacio.juego.maxZona).toBe(0);
    expect(vacio.jugadores).toEqual([]);
    expect(vacio.normal).toEqual({ disponible: false, motivo: SIN_TEMPORADA_TIRO });
  });

  it("lo normal sale de los demás partidos de los mismos jugadores", () => {
    const temporada = [
      ...Array.from({ length: MIN_TIROS_NORMAL_TIRO }, (_, i) => p(i < 5 ? "gol" : i < 15 ? "parado" : "fuera", { jugador_id: "jon" })),
      ...Array.from({ length: MIN_TIROS_NORMAL_TIRO }, () => p("gol", { jugador_id: "ander" })),
    ];
    const equipo = reporteTiro(partido, temporada);
    expect(equipo.normal.disponible && equipo.normal.valor.acierto.normal).toBeCloseTo(25 / 40);
    const jon = reporteTiro(partido, temporada, new Set(["jon"]));
    expect(jon.normal.disponible).toBe(true);
    if (!jon.normal.disponible) return;
    expect(jon.normal.valor.acierto.normal).toBeCloseTo(0.25);
    expect(jon.normal.valor.acierto.tono).toBe("bueno"); // 2 de 4 frente a 25 %
    expect(jon.normal.valor.fuera.normal).toBeCloseTo(0.25);
    // Con pocos tiros de temporada de esos jugadores, no hay comparación.
    expect(reporteTiro(partido, temporada.slice(0, 5), new Set(["jon"])).normal.disponible).toBe(false);
  });

  it("un tiro sin resultado cuenta como tiro, no como fallo", () => {
    expect(contar([ev({ tipo: "tiro", resultado: null })])).toMatchObject({ tiros: 1, sinResultado: 0 + 1, fuera: 0 });
  });

  it("analizarFicha deja los tiros listos para el informe", () => {
    const f = analizarFicha(partidoFixture(), partido, { partidos: [], eventosPorPartido: new Map() });
    expect(f.tiro.partido).toHaveLength(8);
    expect(reporteTiro(f.tiro.partido, f.tiro.temporada).total.goles).toBe(4);
  });
});

describe("titular y frases de tiro", () => {
  const c = (tiros: number, goles: number, fuera = 0, poste = 0) => ({ tiros, goles, fuera, poste });
  it("titular del equipo", () => {
    expect(titularTiro(c(41, 23, 9), c(6, 5))).toBe("Marcamos 23 de 41 (56%): de 7 metros, 5 de 6; se nos fueron fuera 9");
    expect(titularTiro(c(10, 4, 1, 2), c(0, 0))).toBe("Marcamos 4 de 10 (40%): se nos fue fuera 1 y 2 al poste");
    expect(titularTiro(c(10, 4, 0, 1), c(0, 0))).toBe("Marcamos 4 de 10 (40%): 1 al poste");
    expect(titularTiro(c(3, 3), c(0, 0))).toBe("Marcamos 3 de 3 (100%): ninguno fuera");
    expect(titularTiro(c(0, 0), c(0, 0))).toBe("Sin tiros registrados");
  });
  it("titular de unos jugadores", () => {
    expect(titularTiro(c(20, 8, 3), c(0, 0), { nombre: "Los laterales", plural: true })).toBe("Los laterales marcaron 8 de 20 (40%): se les fueron fuera 3");
    expect(titularTiro(c(4, 2, 1), c(1, 1), { nombre: "Jon", plural: false })).toBe("Jon marcó 2 de 4 (50%): de 7 metros, 1 de 1; se le fue fuera 1");
    expect(titularTiro(c(0, 0), c(0, 0), { nombre: "Jon", plural: false })).toBe("Jon: sin tiros en este partido");
  });
  it("comparación con lo normal en palabras", () => {
    expect(fraseNormalTiro("acierto", { valor: 0.56, normal: 0.45 })).toBe("Acierto 56% · normal 45%");
    expect(fraseNormalTiro("fuera", { valor: 0.2, normal: 0.22 })).toBe("Fuera o poste 20% · normal 22%");
    expect(cabeceraNormalTiro("jugadores")).toBe("Frente a lo normal de estos jugadores");
  });
  it("mejor y peor posición", () => {
    const v = (via: "pivote" | "exterior" | "extremo" | "7m", tiros: number, goles: number) => ({ via, conteo: c(tiros, goles) });
    expect(fraseViasTiro([v("exterior", 11, 3), v("pivote", 7, 6), v("7m", 6, 6)])).toBe("Más acierto: pivote, 6 de 7 (86%). Menos: exterior, 3 de 11 (27%)");
    expect(fraseViasTiro([v("pivote", 2, 2)])).toBeNull();
    expect(fraseViasTiro([v("extremo", 3, 1), v("pivote", 2, 2)])).toBe("Con 3 tiros o más, solo extremos, 1 de 3 (33%)");
    expect(nombreViaTiro("desconocido")).toBe("Sin posición");
  });
});

describe("filtro por puesto", () => {
  const j = (id: string, puesto: string | null, dorsal: number | null = null): JugadorFiltro => ({ id, nombre: id, dorsal, puesto });
  const plantilla = [
    j("jon", "Lateral izquierdo", 7),
    j("ander", "Lateral derecho", 11),
    j("asier", "Central", 9),
    j("xabi", "Extremo derecho", 5),
    j("inigo", "Extremo", 3),
    j("gorka", "Pivote", 15),
    j("unai", "Portero", 1),
    j("raro", null),
  ];
  const grupos = agruparPorPuesto(plantilla);

  it("agrupa por puesto en el orden de la pista; lo desconocido, a Otros", () => {
    expect(grupos.map((g) => g.grupo)).toEqual(["porteros", "extremos", "laterales", "centrales", "pivotes", "otros"]);
    expect(grupos[1].jugadores.map((x) => x.id)).toEqual(["inigo", "xabi"]);
    expect(grupoPuesto("Extremo izquierdo")).toBe("extremos");
    expect(grupoPuesto("Base")).toBe("otros");
    expect(agruparPorPuesto([j("gorka", "Pivote")]).map((g) => g.grupo)).toEqual(["pivotes"]);
  });

  it("estado parcial del grupo y alternar grupo o jugador", () => {
    const lat = ["jon", "ander"];
    expect(estadoGrupo(lat, new Set())).toBe("ninguno");
    expect(estadoGrupo(lat, new Set(["jon"]))).toBe("algunos");
    const todos = alternarGrupo(new Set(["jon"]), lat);
    expect([...todos].sort()).toEqual(["ander", "jon"]);
    expect(estadoGrupo(lat, todos)).toBe("todos");
    expect(alternarGrupo(todos, lat).size).toBe(0);
    expect([...alternarJugador(new Set(["jon"]), "xabi")].sort()).toEqual(["jon", "xabi"]);
    expect([...alternarJugador(new Set(["jon"]), "jon")]).toEqual([]);
  });

  it("resumen del filtro", () => {
    const n = (x: JugadorFiltro) => x.nombre;
    expect(resumenFiltro(new Set(), grupos, n)).toBe("Todo el equipo");
    expect(resumenFiltro(new Set(["jon", "ander"]), grupos, n)).toBe("laterales (2)");
    expect(resumenFiltro(new Set(["jon", "xabi"]), grupos, n)).toBe("#5 xabi y #7 jon");
    expect(resumenFiltro(new Set(["gorka"]), grupos, n)).toBe("#15 gorka");
    expect(resumenFiltro(new Set(["jon", "xabi", "asier", "gorka", "unai"]), grupos, n)).toBe("#1 unai, #5 xabi, #7 jon y 2 más");
  });
});

describe("sujeto del titular con filtro", () => {
  const j = (id: string, puesto: string, dorsal: number): JugadorFiltro => ({ id, nombre: id, dorsal, puesto });
  const grupos = agruparPorPuesto([j("Jon", "Lateral izquierdo", 7), j("Ander", "Lateral derecho", 11), j("Gorka", "Pivote", 15), j("Xabi", "Extremo derecho", 5)]);
  const n = (x: JugadorFiltro) => x.nombre;
  it("equipo, un jugador, un grupo entero, dos o varios", () => {
    expect(sujetoFiltro(new Set(), grupos, n)).toEqual({ nombre: null, plural: true });
    expect(sujetoFiltro(new Set(["Jon"]), grupos, n)).toEqual({ nombre: "Jon", plural: false });
    expect(sujetoFiltro(new Set(["Jon", "Ander"]), grupos, n)).toEqual({ nombre: "Los laterales", plural: true });
    expect(sujetoFiltro(new Set(["Jon", "Gorka"]), grupos, n)).toEqual({ nombre: "Jon y Gorka", plural: true });
    expect(sujetoFiltro(new Set(["Jon", "Gorka", "Xabi"]), grupos, n).nombre).toBe("Estos 3 jugadores");
  });
});
