import { describe, expect, it } from "vitest";
import {
  alineacionConfirmada,
  alternarEnAlineacion,
  aprenderTrasCambio,
  estadoInicialAtaqueDefensa,
  faseContraria,
  faseSugerida,
  movimientosCambioFase,
  pistaTrasMovimientos,
  propuestaDesdePrevios,
  paresAlAplicar,
  sinJugadores,
  deshacerAtaqueDefensa,
} from "./ataqueDefensa";
import type { EstadoAtaqueDefensa } from "@/types/database";

const sinPorteros = () => false;

describe("movimientosCambioFase", () => {
  it("sin alineación destino no mueve a nadie", () => {
    expect(movimientosCambioFase(["a", "b"], null, new Set(), sinPorteros)).toEqual([]);
  });

  it("solo cambia a los que difieren, emparejando salidas y entradas", () => {
    const pista = ["po", "a", "b", "c", "d", "e", "f"];
    const destino = ["po", "a", "b", "c", "d", "x", "y"];
    expect(movimientosCambioFase(pista, destino, new Set(), sinPorteros)).toEqual([
      { sale: "e", entra: "x" },
      { sale: "f", entra: "y" },
    ]);
  });

  it("misma pista que el destino: ningún movimiento (el portero común no se mueve)", () => {
    const pista = ["po", "a", "b"];
    expect(movimientosCambioFase(pista, ["b", "a", "po"], new Set(), sinPorteros)).toEqual([]);
  });

  it("un excluido del destino no entra y su hueco no se rellena", () => {
    const pista = ["po", "a", "b", "c", "d", "e"]; // 6 en pista: hay un excluido
    const destino = ["po", "a", "b", "c", "x", "y", "z"];
    const excluidos = new Set(["z"]);
    // Salen d y e; entran x e y; z no entra (excluido).
    expect(movimientosCambioFase(pista, destino, excluidos, sinPorteros)).toEqual([
      { sale: "d", entra: "x" },
      { sale: "e", entra: "y" },
    ]);
  });

  it("un excluido que tendría que salir no se toca", () => {
    // `q` cumple exclusión (no está en la sección pista, pero por si acaso se pasa).
    const pista = ["po", "a", "b", "q"];
    const destino = ["po", "a", "b", "x"];
    expect(movimientosCambioFase(pista, destino, new Set(["q"]), sinPorteros)).toEqual([]);
  });

  it("nunca entran más de los que salen; lo que no tiene pareja se deja", () => {
    const pista = ["a", "b", "c"];
    const destino = ["a", "b", "c", "x", "y"]; // sobran entradas
    expect(movimientosCambioFase(pista, destino, new Set(), sinPorteros)).toEqual([]);

    const pista2 = ["a", "b", "c", "d"];
    const destino2 = ["a", "x"]; // sobran salidas: solo una pareja
    expect(movimientosCambioFase(pista2, destino2, new Set(), sinPorteros)).toEqual([{ sale: "b", entra: "x" }]);
  });

  it("empareja primero portero con portero", () => {
    const esPo = (id: string) => id.startsWith("po");
    const pista = ["a", "po1", "b"];
    const destino = ["x", "po2", "b"];
    expect(movimientosCambioFase(pista, destino, new Set(), esPo)).toEqual([
      { sale: "po1", entra: "po2" },
      { sale: "a", entra: "x" },
    ]);
  });

  it("portero-jugador: el portero sale por un jugador de campo si así está la alineación", () => {
    const esPo = (id: string) => id.startsWith("po");
    expect(movimientosCambioFase(["po1", "a"], ["x", "a"], new Set(), esPo)).toEqual([{ sale: "po1", entra: "x" }]);
  });
});

describe("pistaTrasMovimientos", () => {
  it("quita a los que salen y añade a los que entran", () => {
    expect(pistaTrasMovimientos(["a", "b", "c"], [{ sale: "b", entra: "x" }])).toEqual(["a", "c", "x"]);
  });
});

describe("faseSugerida", () => {
  it("nuestro tiro o nuestra pérdida → defensa", () => {
    expect(faseSugerida({ tipo: "tiro", equipo_origen: "propio" })).toBe("defensa");
    expect(faseSugerida({ tipo: "perdida", equipo_origen: "propio" })).toBe("defensa");
  });
  it("tiro del rival o robo nuestro (pérdida del rival) → ataque", () => {
    expect(faseSugerida({ tipo: "tiro", equipo_origen: "rival" })).toBe("ataque");
    expect(faseSugerida({ tipo: "perdida", equipo_origen: "rival" })).toBe("ataque");
  });
  it("el resto no sugiere nada", () => {
    expect(faseSugerida({ tipo: "exclusion", equipo_origen: "propio" })).toBeNull();
    expect(faseSugerida({ tipo: "tarjeta", equipo_origen: "propio" })).toBeNull();
    expect(faseSugerida({ tipo: "tiempo_muerto", equipo_origen: "rival" })).toBeNull();
  });
});

describe("propuestaDesdePrevios", () => {
  const conAD = (ad: EstadoAtaqueDefensa | undefined) => ({ estadisticas: { ataqueDefensa: ad } });
  const usado: EstadoAtaqueDefensa = {
    activo: true,
    fase: "defensa",
    alineaciones: { ataque: ["a", "b", "c"], defensa: ["a", "d", "e"] },
    propuestas: { ataque: false, defensa: false },
  };

  it("toma el último partido que lo usó y filtra a los convocados de hoy", () => {
    const previos = [conAD(undefined), conAD(usado)];
    expect(propuestaDesdePrevios(previos, new Set(["a", "b", "d"]))).toEqual({
      activo: true,
      fase: "ataque",
      alineaciones: { ataque: ["a", "b"], defensa: ["a", "d"] },
      propuestas: { ataque: true, defensa: true },
    });
  });

  it("una alineación que se queda vacía pasa a null y no es propuesta", () => {
    expect(propuestaDesdePrevios([conAD(usado)], new Set(["b"]))).toEqual({
      activo: true,
      fase: "ataque",
      alineaciones: { ataque: ["b"], defensa: null },
      propuestas: { ataque: true, defensa: false },
    });
  });

  it("si ninguna alineación sobrevive al filtro, sigue encendido pero sin alineaciones", () => {
    expect(propuestaDesdePrevios([conAD(usado)], new Set(["z"]))).toEqual({
      activo: true,
      fase: "ataque",
      alineaciones: { ataque: null, defensa: null },
      propuestas: { ataque: false, defensa: false },
    });
  });

  it("sin partidos previos que lo usaran, null", () => {
    expect(propuestaDesdePrevios([conAD(undefined), { estadisticas: null }], new Set(["a"]))).toBeNull();
  });

  it("si el último partido con datos lo tenía apagado, no se enciende", () => {
    expect(propuestaDesdePrevios([conAD({ ...usado, activo: false }), conAD(usado)], new Set(["a"]))).toBeNull();
  });
});

describe("aprenderTrasCambio", () => {
  it("la alineación de la fase actual pasa a ser la pista tras el cambio y deja de ser propuesta", () => {
    const estado: EstadoAtaqueDefensa = {
      activo: true,
      fase: "defensa",
      alineaciones: { ataque: ["a"], defensa: ["b", "c"] },
      propuestas: { ataque: true, defensa: true },
    };
    expect(aprenderTrasCambio(estado, ["b", "x"])).toEqual({
      ...estado,
      alineaciones: { ataque: ["a"], defensa: ["b", "x"] },
      propuestas: { ataque: true, defensa: false },
    });
  });

  it("nunca guarda más de 7", () => {
    const estado = estadoInicialAtaqueDefensa();
    expect(aprenderTrasCambio(estado, ["1", "2", "3", "4", "5", "6", "7", "8"]).alineaciones.ataque).toHaveLength(7);
  });
});

describe("alternarEnAlineacion", () => {
  it("mete y saca jugadores, como mucho 7", () => {
    expect(alternarEnAlineacion(null, "a")).toEqual(["a"]);
    expect(alternarEnAlineacion(["a", "b"], "a")).toEqual(["b"]);
    expect(alternarEnAlineacion(["a"], "a")).toBeNull();
    const siete = ["1", "2", "3", "4", "5", "6", "7"];
    expect(alternarEnAlineacion(siete, "8")).toEqual(siete);
  });
});

describe("faseContraria", () => {
  it("alterna", () => {
    expect(faseContraria("ataque")).toBe("defensa");
    expect(faseContraria("defensa")).toBe("ataque");
  });
});

describe("alineacionConfirmada", () => {
  it("todo aceptado: la alineación propuesta tal cual (incluidos excluidos)", () => {
    expect(alineacionConfirmada(["a", "x", "z"], [])).toEqual(["a", "x", "z"]);
  });
  it("un cambio rechazado: se queda el que no salió en lugar del que no entró", () => {
    expect(alineacionConfirmada(["a", "x", "y"], [{ sale: "b", entra: "y" }])).toEqual(["a", "x", "b"]);
  });
});

describe("movimientosCambioFase con descalificados", () => {
  it("un descalificado (roja o 3 exclusiones) entre los intocables nunca vuelve a pista", () => {
    const pista = ["po", "a", "b", "c", "d", "e", "f"];
    const destino = ["po", "a", "b", "c", "d", "e", "rojo"];
    expect(movimientosCambioFase(pista, destino, new Set(["rojo"]), sinPorteros)).toEqual([]);
  });
});

describe("sinJugadores", () => {
  it("quita a los indicados de las dos alineaciones; la que se queda vacía pasa a null", () => {
    const estado: EstadoAtaqueDefensa = {
      activo: true,
      fase: "ataque",
      alineaciones: { ataque: ["a", "rojo"], defensa: ["rojo"] },
      propuestas: { ataque: true, defensa: false },
    };
    expect(sinJugadores(estado, new Set(["rojo"]))).toEqual({
      ...estado,
      alineaciones: { ataque: ["a"], defensa: null },
    });
  });

  it("sin nadie que quitar devuelve el mismo objeto", () => {
    const estado = estadoInicialAtaqueDefensa();
    expect(sinJugadores(estado, new Set(["x"]))).toBe(estado);
  });
});

describe("paresAlAplicar", () => {
  it("solo aplica los marcados que siguen siendo válidos con la pista de ahora", () => {
    const vistos = [
      { sale: "e", entra: "x", marcado: true },
      { sale: "f", entra: "y", marcado: true },
      { sale: "g", entra: "z", marcado: false },
    ];
    // Entre medias, un cambio a mano sacó a "f": su pareja ya no existe.
    const actuales = [
      { sale: "e", entra: "x" },
      { sale: "g", entra: "z" },
      { sale: "h", entra: "y" },
    ];
    expect(paresAlAplicar(actuales, vistos)).toEqual({
      aceptados: [{ sale: "e", entra: "x" }],
      rechazados: [
        { sale: "g", entra: "z" },
        { sale: "h", entra: "y" },
      ],
    });
  });

  it("aplicar tras un cambio a mano nunca deja 8 en pista", () => {
    // Tira abierta con e por x. Luego, a mano: sale e, entra w. Siguen 7.
    const pistaAhora = ["po", "a", "b", "c", "d", "w", "f"];
    const destino = ["po", "a", "b", "c", "d", "x", "f"];
    const actuales = movimientosCambioFase(pistaAhora, destino, new Set(), sinPorteros);
    const { aceptados } = paresAlAplicar(actuales, [{ sale: "e", entra: "x", marcado: true }]);
    expect(aceptados).toEqual([]);
    expect(pistaTrasMovimientos(pistaAhora, aceptados)).toHaveLength(7);
  });
});

describe("deshacerAtaqueDefensa", () => {
  const antes: EstadoAtaqueDefensa = {
    activo: true,
    fase: "ataque",
    alineaciones: { ataque: ["a"], defensa: ["d"] },
    propuestas: { ataque: false, defensa: true },
  };

  it("cambio de fase solo (marcador): vuelve la fase, no toca alineaciones", () => {
    const actual: EstadoAtaqueDefensa = { ...antes, fase: "defensa", alineaciones: { ataque: ["a", "e"], defensa: ["d"] } };
    expect(deshacerAtaqueDefensa(actual, undefined, "defensa")).toEqual({ ...actual, fase: "ataque" });
  });

  it("solo restaura la alineación que cambió ese gesto; respeta ediciones posteriores de la otra", () => {
    const despues: EstadoAtaqueDefensa = { ...antes, alineaciones: { ataque: ["a", "b"], defensa: ["d"] } };
    // Después, desde el editor, se cambió la defensa.
    const actual: EstadoAtaqueDefensa = {
      ...despues,
      alineaciones: { ataque: ["a", "b"], defensa: ["d", "z"] },
      propuestas: { ataque: false, defensa: false },
    };
    expect(deshacerAtaqueDefensa(actual, { antes, despues })).toEqual({
      ...actual,
      alineaciones: { ataque: ["a"], defensa: ["d", "z"] },
      propuestas: { ataque: false, defensa: false },
    });
  });

  it("cambio del botón con movimientos: vuelve la fase y la alineación que tocó", () => {
    const despues: EstadoAtaqueDefensa = { ...antes, fase: "defensa", propuestas: { ataque: false, defensa: false } };
    expect(deshacerAtaqueDefensa(despues, { antes, despues }, "defensa")).toEqual(antes);
  });

  it("sin registro en memoria (tras recargar) y sin marca: no cambia nada", () => {
    expect(deshacerAtaqueDefensa(antes, undefined)).toBe(antes);
  });
});
