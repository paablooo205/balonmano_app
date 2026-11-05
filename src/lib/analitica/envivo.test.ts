import { describe, expect, it } from "vitest";
import { analizarEnVivo, SIN_PISTA } from "./envivo";
import { ev, partidoFixture, tiro, toque } from "./fixtures";
import { analizarPartido } from "./index";

const jugadores = [
  { id: "a", nombre: "Ane Uria", dorsal: 7, puesto: "Central" },
  { id: "po", nombre: "Olatz Arana", dorsal: 1, puesto: "Portero" },
];
const otro = partidoFixture({ id: "p0", fecha: "2026-11-01" });
const eventosOtro = [
  tiro("propio", "gol", { segundo: 60, origen: "pivote", partido_id: "p0" }),
  tiro("propio", "parado", { segundo: 120, origen: "lat_izq", partido_id: "p0" }),
  tiro("rival", "gol", { segundo: 180, zona: 9, partido_id: "p0" }),
  tiro("rival", "fuera", { segundo: 240, partido_id: "p0" }),
];
const vivo = (eventosJsonb = [] as ReturnType<typeof toque>[]) =>
  partidoFixture({ id: "pv", fecha: "2026-11-12", estadisticas: { eventos: eventosJsonb } });
const perdida = (s: number) => ev({ tipo: "perdida", resultado: null, equipo_origen: "propio", segundo: s, partido_id: "pv" });
const eventosVivo = [
  tiro("propio", "gol", { segundo: 100, jugador_id: "a", partido_id: "pv" }),
  tiro("rival", "gol", { segundo: 200, jugador_id: "po", zona: 5, partido_id: "pv" }),
  perdida(900), perdida(950), perdida(1000), perdida(1100),
];
const contexto = (evs = eventosVivo) => ({ partidos: [otro, vivo()], eventosPorPartido: new Map([["p0", eventosOtro], ["pv", evs]]) });

describe("analizarEnVivo", () => {
  const r = analizarEnVivo(vivo(), eventosVivo, contexto(), 1200, jugadores);

  it("probabilidad disponible con un punto por minuto + el actual", () => {
    expect(r.probabilidad.disponible).toBe(true);
    if (r.probabilidad.disponible) expect(r.probabilidad.valor.serie).toHaveLength(21);
  });
  it("dispara la clave de pérdidas", () => {
    expect(r.claves.map((c) => c.id)).toContain("perdidas");
  });
  it("sin registro de pista pide activarlo", () => {
    expect(r.enPista).toEqual({ disponible: false, motivo: SIN_PISTA });
  });
  it("con pista: marcador con cada jugador en pista", () => {
    const conPista = vivo([toque("entra_pista", "a", 0), toque("entra_pista", "po", 0)]);
    const x = analizarEnVivo(conPista, eventosVivo, contexto(), 1200, jugadores);
    expect(x.enPista.disponible).toBe(true);
    if (!x.enPista.disponible) return;
    expect(x.enPista.valor).toHaveLength(2);
    expect(x.enPista.valor.find((f) => f.jugadorId === "a")).toMatchObject({ golesFavor: 1, golesContra: 1, segundos: 1200 });
  });
  it("factores frente a la parte proporcional de lo habitual", () => {
    const completo = analizarPartido(vivo(), eventosVivo, contexto());
    expect(r.factores.referencia).toBeCloseTo((completo.referencias.diferencialGoles.valor * 1200) / 3600);
  });
  it("indicadores de ataque y defensa con su normal", () => {
    expect(r.ataque).toEqual({ disponible: true, valor: { valor: 1 / 5, normal: completoRef("eficienciaAtaque") } });
    expect(r.defensa.disponible).toBe(true);
  });
  it("sin acciones aún: probabilidad disponible y cerca del empate", () => {
    const x = analizarEnVivo(vivo(), [], contexto([]), 0, jugadores);
    expect(x.probabilidad.disponible).toBe(true);
    if (!x.probabilidad.disponible) return;
    expect(x.probabilidad.valor.serie).toHaveLength(1);
    expect(x.probabilidad.valor.pGanar).toBeGreaterThan(0.35);
    expect(x.probabilidad.valor.pGanar).toBeLessThan(0.55);
  });
  it("con o sin caché, la misma cifra", () => {
    const cache = new Map();
    const a = analizarEnVivo(vivo(), eventosVivo, contexto(), 1200, jugadores, cache);
    const b = analizarEnVivo(vivo(), eventosVivo, contexto(), 1200, jugadores, cache);
    expect(b.probabilidad).toEqual(a.probabilidad);
    expect(a.probabilidad).toEqual(r.probabilidad);
  });
});

function completoRef(clave: "eficienciaAtaque") {
  return analizarPartido(vivo(), eventosVivo, contexto()).referencias[clave].valor;
}
