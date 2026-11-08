import { describe, expect, it } from "vitest";
import {
  accionesDeJugador,
  BOTONES_TIRO_RIVAL,
  esDeOficial,
  exclusionesDeOficiales,
  nombreOficial,
  tarjetas,
  etiquetaTiro,
  cambiarParte,
  esTiroRivalAPuerta,
  exclusiones,
  exclusionesActivas,
  hayRegistroDePista,
  jugadoresEnPista,
  titularesDe,
  marcadorNumerico,
  minutoActual,
  minutosJugados,
  pausar,
  porcentajeParadas,
  resultadoPartido,
  segundoActual,
  tiempoDePista,
  toquesPista,
  jugadoresDescalificados,
  tiemposMuertosRestantes,
} from "./partidoStats";
import { normalizarEventos } from "./eventos";
import type { CronometroPartido, EventoPartido, EventosRow, PartidosRow } from "@/types/database";

function evento(overrides: Partial<EventosRow>): EventosRow {
  return {
    id: crypto.randomUUID(),
    equipo_id: "equipo-1",
    partido_id: "partido-1",
    sesion_id: null,
    jugador_id: null,
    equipo_origen: "propio",
    tipo: "tiro",
    resultado: "gol",
    zona: null,
    origen: null,
    es_penalti: false,
    color_tarjeta: null,
    minuto: null,
    segundo: null,
    oficial: null,
    creado_en: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

const partido = { resultado: "25-20" } as PartidosRow;

describe("resultadoPartido / marcadorNumerico", () => {
  it("un partido con eventos pero sin goles usa el resultado escrito a mano, no un 0-0", () => {
    const soloTarjeta = [evento({ tipo: "tarjeta", resultado: null, color_tarjeta: "amarilla" })];
    expect(resultadoPartido(partido, soloTarjeta)).toBe("victoria");
    expect(marcadorNumerico(partido, soloTarjeta)).toEqual({ favor: 25, contra: 20 });
  });

  it("con goles en vivo, mandan los eventos", () => {
    const eventos = [evento({}), evento({ equipo_origen: "rival" }), evento({ equipo_origen: "rival" })];
    expect(resultadoPartido(partido, eventos)).toBe("derrota");
    expect(marcadorNumerico(partido, eventos)).toEqual({ favor: 1, contra: 2 });
  });
});

describe("cronómetro", () => {
  const corriendoDesdeHaceHoras = (parte: 1 | 2): CronometroPartido => ({
    parte,
    segundosAcumulados: 0,
    corriendo: true,
    ultimaMarca: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
  });

  it("minutoActual se acota al final de la parte en curso", () => {
    expect(minutoActual(corriendoDesdeHaceHoras(1), 30)).toBe(30);
    expect(minutoActual(corriendoDesdeHaceHoras(2), 30)).toBe(60);
  });

  it("2ª parte en pausa a 0 → minuto 31", () => {
    expect(minutoActual({ parte: 2, segundosAcumulados: 0, corriendo: false, ultimaMarca: null }, 30)).toBe(31);
  });

  it("pausar con duración acota lo acumulado", () => {
    expect(pausar(corriendoDesdeHaceHoras(2), 30).segundosAcumulados).toBe(1800);
  });

  it("cambiarParte solo avanza: en la 2ª no vuelve a la 1ª ni resetea", () => {
    const segunda: CronometroPartido = { parte: 2, segundosAcumulados: 600, corriendo: false, ultimaMarca: null };
    expect(cambiarParte(segunda)).toBe(segunda);
    expect(cambiarParte({ parte: 1, segundosAcumulados: 1800, corriendo: false, ultimaMarca: null }).parte).toBe(2);
  });
});

describe("minutosJugados", () => {
  const toque = (tipo: "entra_pista" | "sale_pista", minuto: number | null): EventoPartido => ({
    id: crypto.randomUUID(),
    tipo,
    jugador_id: "j1",
    minuto,
    creado_en: "2026-01-01T00:00:00.000Z",
  });

  it("una salida sin entrada previa se toma como titular (desde el minuto 0)", () => {
    expect(minutosJugados([toque("sale_pista", 20)], "j1", 60)).toBe(20);
  });

  it("una entrada sin salida cuenta hasta el minuto en curso en vivo, o hasta el final", () => {
    expect(minutosJugados([toque("entra_pista", 10)], "j1", 50, 15)).toBe(5);
    expect(minutosJugados([toque("entra_pista", 10)], "j1", 50)).toBe(40);
  });
});

describe("normalizarEventos", () => {
  it("un tiro con origen 7m se lee como penalti sin tocar el resto", () => {
    const [siete, normal] = normalizarEventos([evento({ origen: "7m" }), evento({ origen: "central" })]);
    expect(siete.es_penalti).toBe(true);
    expect(normal.es_penalti).toBe(false);
  });
});

describe("exclusiones con segundo exacto", () => {
  const exclusion = (jugador_id: string, segundo: number | null) =>
    evento({ tipo: "exclusion", resultado: null, jugador_id, segundo });

  it("segundoActual cuenta en reloj de partido y se acota al final de la parte", () => {
    expect(segundoActual({ parte: 2, segundosAcumulados: 65, corriendo: false, ultimaMarca: null }, 30)).toBe(1865);
    expect(segundoActual({ parte: 1, segundosAcumulados: 0, corriendo: false, ultimaMarca: null }, 30)).toBeNull();
  });

  it("cuenta atrás de 2' desde el segundo de la exclusión; las antiguas sin segundo no cuentan", () => {
    const eventos = [exclusion("j1", 1000), exclusion("j2", 1080), exclusion("j3", null)];
    const activas = exclusionesActivas(eventos, 1100);
    expect(activas.map((x) => [x.jugadorId, x.restante, x.finSegundo])).toEqual([
      ["j1", 20, 1120],
      ["j2", 100, 1200],
    ]);
    expect(exclusionesActivas(eventos, 1120).map((x) => x.jugadorId)).toEqual(["j2"]);
  });

  it("una exclusión al final de la 1ª parte sigue corriendo en la 2ª", () => {
    expect(exclusionesActivas([exclusion("j1", 1750)], 1800 + 30)[0].restante).toBe(40);
  });
});

describe("pista y banquillo", () => {
  const toque = (tipo: "entra_pista" | "sale_pista", jugador_id: string, segundo: number | null, grupo?: string): EventoPartido => ({
    id: crypto.randomUUID(),
    tipo,
    jugador_id,
    minuto: segundo === null ? null : Math.floor(segundo / 60) + 1,
    segundo,
    grupo,
    creado_en: "2026-01-01T00:00:00.000Z",
  });

  const partidoConCambio = [
    toque("entra_pista", "a", null, "t"),
    toque("entra_pista", "b", null, "t"),
    toque("sale_pista", "a", 600, "c"),
    toque("entra_pista", "c", 600, "c"),
  ];

  it("en pista = último toque de cada uno es una entrada", () => {
    expect([...jugadoresEnPista(partidoConCambio)].sort()).toEqual(["b", "c"]);
    expect(hayRegistroDePista(partidoConCambio)).toBe(true);
    expect(hayRegistroDePista([])).toBe(false);
  });

  it("titulares = quienes entraron antes de que corriera el reloj", () => {
    expect(titularesDe(partidoConCambio).sort()).toEqual(["a", "b"]);
  });

  it("minutos jugados con segundo exacto (titular que sale a las 10:00 → 10')", () => {
    expect(minutosJugados(partidoConCambio, "a", 60)).toBe(10);
    expect(minutosJugados(partidoConCambio, "c", 60)).toBe(50);
    expect(minutosJugados(partidoConCambio, "c", 60, 25)).toBe(15);
  });

  it("doble entrada sin salida no reinicia el tramo: cuenta desde la primera entrada", () => {
    const dobleEntrada = [toque("entra_pista", "a", 100), toque("entra_pista", "a", 500)];
    expect(minutosJugados(dobleEntrada, "a", 60)).toBe(58);
    expect(tiempoDePista(dobleEntrada, "a", 1000).tramoSeg).toBe(900);
  });
});

describe("captura ampliada: exclusiones y tiros del rival", () => {
  it("exclusiones() cuenta solo las nuestras", () => {
    const evs = [
      evento({ tipo: "exclusion", resultado: null, equipo_origen: "propio" }),
      evento({ tipo: "exclusion", resultado: null, equipo_origen: "rival" }),
    ];
    expect(exclusiones(evs)).toBe(1);
  });

  it("exclusionesActivas separa propias y del rival", () => {
    const evs = [
      evento({ tipo: "exclusion", resultado: null, equipo_origen: "propio", jugador_id: "j1", segundo: 100 }),
      evento({ tipo: "exclusion", resultado: null, equipo_origen: "rival", jugador_id: null, segundo: 110 }),
    ];
    expect(exclusionesActivas(evs, 150).map((x) => x.jugadorId)).toEqual(["j1"]);
    expect(exclusionesActivas(evs, 150, "rival").map((x) => x.finSegundo)).toEqual([230]);
  });

  it("exclusionesActivas del rival: una exclusión sin jugador (jugador_id null) cuenta", () => {
    const evs = [evento({ id: "rx", tipo: "exclusion", resultado: null, equipo_origen: "rival", jugador_id: null, segundo: 500 })];
    expect(exclusionesActivas(evs, 560, "rival")).toEqual([{ eventoId: "rx", jugadorId: null, oficial: null, finSegundo: 620, restante: 60 }]);
    expect(exclusionesActivas(evs, 560, "propio")).toEqual([]);
    expect(exclusionesActivas(evs, 620, "rival")).toEqual([]);
  });

  it("un tiro rival fuera no cuenta en el % de paradas", () => {
    const evs = [
      evento({ equipo_origen: "rival", resultado: "parado" }),
      evento({ equipo_origen: "rival", resultado: "gol" }),
      evento({ equipo_origen: "rival", resultado: "fuera" }),
    ];
    expect(porcentajeParadas(evs)).toEqual({ pct: 50, aciertos: 1, intentos: 2 });
    expect(evs.filter(esTiroRivalAPuerta)).toHaveLength(2);
  });
});

describe("tiro rival fuera", () => {
  it("existe el botón Fuera del rival y su etiqueta en la cronología", () => {
    expect(BOTONES_TIRO_RIVAL.map((b) => b.label)).toEqual(["Parada", "Gol en contra", "Fuera"]);
    expect(etiquetaTiro(evento({ equipo_origen: "rival", resultado: "fuera" }))).toBe("Tiro rival fuera");
    expect(etiquetaTiro(evento({ equipo_origen: "propio", resultado: "fuera" }))).toBe("Fuera");
  });
});

describe("tiemposMuertosRestantes", () => {
  const tm = (equipo: "propio" | "rival", segundo: number) =>
    evento({ tipo: "tiempo_muerto", resultado: null, equipo_origen: equipo, segundo });
  it("3 por partido y máximo 2 por parte, por equipo", () => {
    expect(tiemposMuertosRestantes([], "propio", 1, 30)).toBe(2);
    expect(tiemposMuertosRestantes([tm("propio", 300), tm("propio", 900)], "propio", 1, 30)).toBe(0);
    expect(tiemposMuertosRestantes([tm("propio", 300), tm("propio", 900)], "propio", 2, 30)).toBe(1);
    expect(tiemposMuertosRestantes([tm("propio", 300), tm("propio", 2000)], "propio", 2, 30)).toBe(1);
    expect(tiemposMuertosRestantes([tm("propio", 300)], "rival", 1, 30)).toBe(2);
  });
});

describe("sanciones del cuerpo técnico (oficial)", () => {
  const exclusionOficial = evento({ id: "eo", tipo: "exclusion", resultado: null, jugador_id: "j7", oficial: 1, segundo: 600 });
  const exclusionPropia = evento({ id: "ep", tipo: "exclusion", resultado: null, jugador_id: "j7", segundo: 300 });
  const tarjetaOficial = evento({ id: "to", tipo: "tarjeta", resultado: null, color_tarjeta: "amarilla", oficial: 2, segundo: 100 });
  const gol = evento({ id: "g", jugador_id: "j7", segundo: 50 });
  const todos = [gol, exclusionPropia, exclusionOficial, tarjetaOficial];

  it("esDeOficial: solo con `oficial` (undefined en filas antiguas = no)", () => {
    expect(esDeOficial(exclusionOficial)).toBe(true);
    expect(esDeOficial(exclusionPropia)).toBe(false);
    expect(esDeOficial({ oficial: undefined } as unknown as EventosRow)).toBe(false);
  });

  it("accionesDeJugador no atribuye al jugador el 2' de un oficial que cumple", () => {
    expect(accionesDeJugador(todos, "j7").map((e) => e.id)).toEqual(["g", "ep"]);
    expect(exclusiones(accionesDeJugador(todos, "j7"))).toBe(1);
  });

  it("para el equipo sí cuenta: exclusiones() y tarjetas() incluyen las de los oficiales", () => {
    expect(exclusiones(todos)).toBe(2);
    expect(tarjetas(todos)).toBe(1);
  });

  it("exclusionesActivas incluye el 2' de un oficial, con quién lo cumple y de qué oficial es", () => {
    const activas = exclusionesActivas(todos, 650);
    expect(activas).toEqual([{ eventoId: "eo", jugadorId: "j7", oficial: 1, finSegundo: 720, restante: 70 }]);
    expect(exclusionesActivas([exclusionPropia], 310)[0].oficial).toBeNull();
  });

  it("nombreOficial: nombre guardado o \"Entrenador n\"", () => {
    expect(nombreOficial(["Oscar", "María"], 2)).toBe("María");
    expect(nombreOficial(["Oscar"], 2)).toBe("Entrenador 2");
    expect(nombreOficial([], 1)).toBe("Entrenador 1");
    expect(nombreOficial(undefined, 1)).toBe("Entrenador 1");
    expect(nombreOficial(["  "], 1)).toBe("Entrenador 1");
  });
});

describe("tiempoDePista tras volver a entrar", () => {
  it("totalSeg acumula lo jugado antes; tramoSeg es solo desde la última entrada", () => {
    const jsonb: EventoPartido[] = [
      { id: "1", tipo: "entra_pista", jugador_id: "a", minuto: 1, segundo: 0, creado_en: "2026-01-01T00:00:00Z" },
      { id: "2", tipo: "sale_pista", jugador_id: "a", minuto: 7, segundo: 360, creado_en: "2026-01-01T00:06:00Z" },
      { id: "3", tipo: "entra_pista", jugador_id: "a", minuto: 9, segundo: 480, creado_en: "2026-01-01T00:08:00Z" },
    ];
    expect(tiempoDePista(jsonb, "a", 602)).toEqual({ totalSeg: 482, tramoSeg: 122 });
  });
});

describe("tiempoDePista descuenta los 2' que cumple el jugador", () => {
  const jsonb: EventoPartido[] = [
    { id: "1", tipo: "entra_pista", jugador_id: "a", minuto: 1, segundo: 0, creado_en: "2026-01-01T00:00:00Z" },
  ];
  it("exclusión propia terminada: 600 s en pista − 120 s fuera", () => {
    const exc = [evento({ tipo: "exclusion", resultado: null, jugador_id: "a", segundo: 300 })];
    expect(tiempoDePista(jsonb, "a", 600, exc).totalSeg).toBe(480);
  });
  it("exclusión en curso: solo lo cumplido hasta ahora", () => {
    const exc = [evento({ tipo: "exclusion", resultado: null, jugador_id: "a", segundo: 550 })];
    expect(tiempoDePista(jsonb, "a", 600, exc).totalSeg).toBe(550);
  });
  it("también el 2' de un oficial que cumple él (como la analítica); no los de otros ni los del rival", () => {
    const exc = [
      evento({ tipo: "exclusion", resultado: null, jugador_id: "a", segundo: 100, oficial: 1 }),
      evento({ tipo: "exclusion", resultado: null, jugador_id: "b", segundo: 300 }),
      evento({ tipo: "exclusion", resultado: null, jugador_id: null, equipo_origen: "rival", segundo: 400 }),
    ];
    expect(tiempoDePista(jsonb, "a", 600, exc).totalSeg).toBe(480);
  });
  it("una exclusión en el banquillo (tras salir) no descuenta nada", () => {
    const conSalida: EventoPartido[] = [...jsonb, { id: "2", tipo: "sale_pista", jugador_id: "a", minuto: 4, segundo: 200, creado_en: "2026-01-01T00:03:20Z" }];
    const exc = [evento({ tipo: "exclusion", resultado: null, jugador_id: "a", segundo: 300 })];
    expect(tiempoDePista(conSalida, "a", 600, exc).totalSeg).toBe(200);
  });
});

describe("exclusionesDeOficiales", () => {
  it("cuenta los 2' propios con oficial (los cumpla quien los cumpla); ni los de jugadores ni los del rival", () => {
    const evs = [
      evento({ tipo: "exclusion", resultado: null, jugador_id: "a", oficial: 1 }),
      evento({ tipo: "exclusion", resultado: null, jugador_id: "b", oficial: 2 }),
      evento({ tipo: "exclusion", resultado: null, jugador_id: "a" }),
      evento({ tipo: "exclusion", resultado: null, jugador_id: null, equipo_origen: "rival" }),
      evento({ tipo: "tarjeta", resultado: null, color_tarjeta: "roja", oficial: 1 }),
    ];
    expect(exclusionesDeOficiales(evs)).toBe(2);
    // Filas de jugador (sin las de oficial) + oficiales = todas las del equipo.
    expect(evs.filter((e) => e.tipo === "exclusion" && e.equipo_origen === "propio" && !esDeOficial(e)).length + exclusionesDeOficiales(evs)).toBe(
      exclusiones(evs),
    );
  });
});

describe("jugadoresDescalificados", () => {
  it("roja personal o 3 exclusiones personales; los 2' de un oficial que cumple no cuentan", () => {
    const evs = [
      evento({ tipo: "tarjeta", resultado: null, color_tarjeta: "roja", jugador_id: "r" }),
      ...[1, 2, 3].map(() => evento({ tipo: "exclusion", resultado: null, jugador_id: "x3" })),
      ...[1, 2].map(() => evento({ tipo: "exclusion", resultado: null, jugador_id: "x2" })),
      evento({ tipo: "exclusion", resultado: null, jugador_id: "x2", oficial: 1 }),
      evento({ tipo: "tarjeta", resultado: null, color_tarjeta: "amarilla", jugador_id: "am" }),
      evento({ tipo: "tarjeta", resultado: null, color_tarjeta: "roja", jugador_id: null, oficial: 2 }),
    ];
    expect([...jugadoresDescalificados(evs)].sort()).toEqual(["r", "x3"]);
  });
});

describe("marcador de cambio de fase (cambio_fase) en el jsonb", () => {
  const marca: EventoPartido = { id: "m", tipo: "cambio_fase", jugador_id: null, minuto: 5, segundo: 250, ataque_defensa: "defensa", creado_en: "2026-01-01T00:04:10Z" };
  const base: EventoPartido[] = [
    { id: "1", tipo: "entra_pista", jugador_id: "a", minuto: 1, segundo: 0, creado_en: "2026-01-01T00:00:00Z" },
  ];
  it("no cuenta como registro de pista ni altera tiempos, titulares o quién está en pista", () => {
    expect(hayRegistroDePista([marca])).toBe(false);
    expect(toquesPista([...base, marca]).map((e) => e.id)).toEqual(["1"]);
    expect([...jugadoresEnPista([...base, marca])]).toEqual(["a"]);
    expect(titularesDe([...base, { ...marca, segundo: 0 }])).toEqual(["a"]);
    expect(minutosJugados([...base, marca], "a", 60, 10)).toBe(10);
    expect(tiempoDePista([...base, marca], "a", 600).totalSeg).toBe(600);
  });
});
