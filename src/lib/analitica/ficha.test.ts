import { describe, expect, it } from "vitest";
import { analizarFicha, filaVia, SIN_GOLES, SIN_RESULTADO_COMPLETO, type FilaVia } from "./ficha";
import { ev, partidoFixture, tiro } from "./fixtures";
import type { MomentoClave } from "./probabilidad";
import { disponible, noDisponible } from "./tipos";
import {
  minutoDe, textoAcierto, textoParcial, textoSequia, textoTiempoMuerto, titularAtaque, titularDesarrollo, tramoMinutos,
} from "./textos";

const vacio = { partidos: [], eventosPorPartido: new Map() };

describe("textos de la ficha", () => {
  it("minutos y tramos", () => {
    expect(minutoDe(0)).toBe(1);
    expect(minutoDe(680)).toBe(12);
    expect(tramoMinutos(680, 1060)).toBe("min 12-18");
    expect(tramoMinutos(680, 700)).toBe("min 12");
    expect(tramoMinutos(3000, 3600, 60)).toBe("min 51-60");
  });

  it("parcial con su contexto; los cambios solo si no hay nada más", () => {
    const p = {
      equipo: "rival" as const, goles: 5, inicioSeg: 680, finSeg: 1060,
      contexto: [
        { tipo: "exclusion" as const, equipo: "propio" as const, segundo: 650 },
        { tipo: "cambio" as const, equipo: null, segundo: 700 },
      ],
    };
    expect(textoParcial(p)).toEqual({ marcador: "0-5", tramo: "min 12-18", contexto: "tras nuestra exclusión" });
    expect(textoParcial({ ...p, equipo: "propio", contexto: [{ tipo: "cambio", equipo: null, segundo: 700 }] })).toEqual({
      marcador: "5-0", tramo: "min 12-18", contexto: "tras un cambio",
    });
    expect(textoParcial({ ...p, contexto: [] }).contexto).toBeNull();
  });

  it("sequía en minutos enteros", () => {
    expect(textoSequia({ equipo: "propio", inicioSeg: 2000, finSeg: 2450, segundos: 450 })).toEqual({
      cifra: "7'", duracion: "7 min sin marcar", tramo: "min 34-41",
    });
  });

  it("tiempo muerto: antes/después y veredicto desde nuestro lado", () => {
    const base = { segundo: 1300, golesAntes: { favor: 0, contra: 3 }, golesDespues: { favor: 3, contra: 1 }, antes: -3, despues: 2 };
    expect(textoTiempoMuerto({ ...base, equipo: "propio" })).toEqual({
      quien: "TM nuestro", minuto: "min 22", antes: "0-3", despues: "3-1", veredicto: "Funcionó", tono: "bueno",
    });
    expect(textoTiempoMuerto({ ...base, equipo: "rival" }).veredicto).toBe("No les sirvió");
    const peor = { ...base, equipo: "rival" as const, golesAntes: { favor: 3, contra: 0 }, golesDespues: { favor: 0, contra: 2 }, antes: 3, despues: -2 };
    expect(textoTiempoMuerto(peor)).toMatchObject({ veredicto: "Les funcionó", tono: "malo" });
    expect(textoTiempoMuerto({ ...base, equipo: "propio", antes: 0, despues: 1 })).toMatchObject({ veredicto: "Sin gran cambio", tono: "igual" });
  });

  it("titular del desarrollo: momento clave, mayor parcial o nada", () => {
    const momento: MomentoClave = {
      minuto: 18, segundo: 1080, delta: -0.3,
      causa: { tipo: "parcial", equipo: "rival", goles: 5, contexto: { tipo: "exclusion", equipo: "propio", segundo: 650 } },
    };
    expect(titularDesarrollo({ golesFavor: 20, golesContra: 22, momento, parciales: [] })).toBe(
      "Se torció en el min. 18: parcial 0-5 tras nuestra exclusión",
    );
    expect(titularDesarrollo({ golesFavor: 20, golesContra: 18, momento: { ...momento, delta: 0.2, causa: { tipo: "goles" } }, parciales: [] })).toBe(
      "Giró a favor en el min. 18: racha de goles",
    );
    const parcial = { equipo: "propio" as const, goles: 4, inicioSeg: 600, finSeg: 900, contexto: [] };
    expect(titularDesarrollo({ golesFavor: 1, golesContra: 1, momento: null, parciales: [parcial] })).toBe(
      "Sin un vuelco claro; el mayor parcial, 4-0 en el min 11-16",
    );
    expect(titularDesarrollo({ golesFavor: 1, golesContra: 1, momento: null, parciales: [] })).toBe("Partido sin rachas: nadie se escapó");
  });

  it("titular del ataque: mejor y peor vía, o la eficiencia", () => {
    const pivote = filaVia("pivote", 5, 6, 0.6);
    const exterior = filaVia("exterior", 2, 9, 0.45);
    const efic = disponible({ valor: 0.52, normal: 0.5 });
    expect(titularAtaque({ vias: [pivote, exterior], eficiencia: efic })).toBe("El pivote funcionó (5 de 6); desde fuera, 2 de 9");
    expect(titularAtaque({ vias: [pivote], eficiencia: efic })).toBe("El pivote funcionó: 5 de 6");
    expect(titularAtaque({ vias: [exterior], eficiencia: efic })).toBe("Desde fuera no entró: 2 de 9");
    // Menos de 3 tiros: no protagoniza el titular.
    const poco: FilaVia = filaVia("extremo", 2, 2, 0.5);
    expect(titularAtaque({ vias: [poco], eficiencia: efic })).toBe("Atacamos como siempre: 5 de cada 10 ataques acabaron en gol");
    expect(titularAtaque({ vias: [], eficiencia: disponible({ valor: 0.7, normal: 0.5 }) })).toBe(
      "Atacamos mejor que de costumbre: 7 de cada 10 ataques acabaron en gol",
    );
    expect(titularAtaque({ vias: [], eficiencia: noDisponible("x") })).toBe("Pocos datos de tiro para sacar conclusiones");
  });

  it("goles por encima o por debajo de lo que dan los tiros, en enteros", () => {
    expect(textoAcierto(2.6)).toMatchObject({ valor: "+3", tono: "bueno" });
    expect(textoAcierto(-1.2).linea).toBe("Marcamos 1 gol menos de lo que suelen dar esos tiros: faltó acierto, no ocasiones");
    expect(textoAcierto(0.3)).toMatchObject({ valor: "0", tono: "igual" });
  });
});

describe("filaVia", () => {
  it("tono por 'de cada 10' y certeza solo si hay diferencia", () => {
    expect(filaVia("pivote", 6, 10, 0.6)).toMatchObject({ tono: "igual", certeza: null });
    expect(filaVia("pivote", 9, 10, 0.4)).toMatchObject({ tono: "bueno", certeza: "claro" });
    // 1 de 1 es mejor que 6 de cada 10, pero con un tiro no hay certeza.
    expect(filaVia("pivote", 1, 1, 0.6)).toMatchObject({ tono: "bueno", certeza: "vigilar" });
  });
});

describe("analizarFicha", () => {
  const p = partidoFixture({ id: "f1", fecha: "2026-11-10" });

  it("sin segundo: nada de reloj, con su motivo, y el ataque sigue disponible", () => {
    const eventos = [
      tiro("propio", "gol", { origen: "pivote" }), tiro("propio", "parado", { origen: "pivote", zona: 5 }),
      tiro("rival", "gol"), ev({ tipo: "perdida", resultado: null }),
    ];
    const r = analizarFicha(p, eventos, vacio);
    expect(r.desarrollo.probabilidad).toEqual({ disponible: false, motivo: "Este partido no tiene el segundo exacto de cada acción" });
    expect(r.desarrollo.parciales.disponible).toBe(false);
    expect(r.desarrollo.titular).toBeNull();
    expect(r.ataque.vias).toHaveLength(1);
    expect(r.ataque.vias[0]).toMatchObject({ via: "pivote", tiros: 2, goles: 1 });
    expect(r.ataque.eficiencia).toMatchObject({ disponible: true, valor: { goles: 1, posesiones: 3 } });
  });

  it("con segundo: curva de todo el partido, TM marcados, 7m aparte y colocación con ≥ 3 a puerta", () => {
    const eventos = [
      tiro("propio", "gol", { segundo: 60, origen: "pivote", zona: 1, jugador_id: "a" }),
      tiro("propio", "gol", { segundo: 200, origen: "pivote", zona: 3, jugador_id: "a" }),
      tiro("propio", "parado", { segundo: 400, origen: "lat_izq", zona: 5, jugador_id: "a" }),
      tiro("propio", "gol", { segundo: 500, origen: "7m", zona: 2, jugador_id: "b" }),
      tiro("propio", "parado", { segundo: 600, origen: "ext_der", zona: 5, jugador_id: "b" }),
      ev({ tipo: "tiempo_muerto", resultado: null, equipo_origen: "rival", segundo: 700 }),
      tiro("rival", "gol", { segundo: 900 }), tiro("rival", "fuera", { segundo: 1500 }),
      tiro("rival", "gol", { segundo: 2500 }),
    ];
    const r = analizarFicha({ ...p, duracion_parte_min: 25 }, eventos, vacio);
    expect(r.desarrollo.probabilidad.disponible).toBe(true);
    if (r.desarrollo.probabilidad.disponible) {
      const serie = r.desarrollo.probabilidad.valor.serie;
      expect(serie.at(-1)!.segundo).toBe(3000);
      expect(r.desarrollo.probabilidad.valor.pGanar).toBe(1); // 4-2 al final
    }
    expect(r.desarrollo.tiemposMuertos).toEqual([{ equipo: "rival", segundo: 700 }]);
    expect(r.ataque.sieteMetros).toMatchObject({ via: "7m", tiros: 1, goles: 1 });
    expect(r.ataque.vias.map((f) => f.via)).toEqual(["pivote", "extremo", "exterior"]);
    expect(r.ataque.colocacion.map((c) => c.jugadorId)).toEqual(["a"]);
    expect(r.ataque.acierto.disponible).toBe(true);
  });
});

describe("resultado oficial frente a lo registrado", () => {
  const evs = () => [
    tiro("propio", "gol", { segundo: 100 }),
    tiro("rival", "gol", { segundo: 200 }),
    tiro("propio", "gol", { segundo: 300 }),
    tiro("propio", "gol", { segundo: 400 }),
  ];

  it("si el resultado oficial no cuadra con las acciones, manda el oficial y se dice cuánto suman las acciones", () => {
    const f = analizarFicha(partidoFixture({ resultado: "25-22" }), evs(), vacio);
    expect(f.resultado).toEqual({ favor: 25, contra: 22, registrado: { favor: 3, contra: 1 }, discrepancia: SIN_RESULTADO_COMPLETO, sinGoles: false });
    // Lo que depende del resultado no se cuenta con un marcador inventado.
    expect(f.desarrollo.titular).toBeNull();
  });

  it("si cuadra (o no hay resultado escrito), el de las acciones, sin aviso", () => {
    expect(analizarFicha(partidoFixture({ resultado: "3-1" }), evs(), vacio).resultado).toEqual({
      favor: 3, contra: 1, registrado: { favor: 3, contra: 1 }, discrepancia: null, sinGoles: false,
    });
    expect(analizarFicha(partidoFixture({ resultado: null }), evs(), vacio).resultado.discrepancia).toBeNull();
  });

  it("con acciones pero sin ningún gol ni resultado escrito, no hay un 0-0 inventado", () => {
    const solo = [ev({ tipo: "perdida", equipo_origen: "propio", resultado: null, segundo: 100 }), tiro("propio", "parado", { segundo: 200 })];
    const f = analizarFicha(partidoFixture({ resultado: null }), solo, vacio);
    expect(f.resultado).toMatchObject({ sinGoles: true, discrepancia: SIN_GOLES });
    expect(f.desarrollo.titular).toBeNull();
    // Con el resultado escrito, ese manda (y no cuadra con las acciones).
    expect(analizarFicha(partidoFixture({ resultado: "20-18" }), solo, vacio).resultado).toMatchObject({ favor: 20, contra: 18, sinGoles: false, discrepancia: SIN_RESULTADO_COMPLETO });
  });
});
