import { describe, expect, it } from "vitest";
import type { EventosRow } from "@/types/database";
import { ev, partidoFixture, tiro } from "./fixtures";
import { marcadorEn, resumenMarcador, resumenSanciones } from "./marcador";
import { titularMarcador, titularSanciones } from "./textos";

const gol = (equipo: "propio" | "rival", segundo: number) => tiro(equipo, "gol", { segundo });
const excl = (equipo: "propio" | "rival", segundo: number, jugador: string | null = null, extra: Partial<EventosRow> = {}) =>
  ev({ tipo: "exclusion", equipo_origen: equipo, resultado: null, segundo, jugador_id: jugador, ...extra });

describe("cómo fue el marcador", () => {
  it("tiempo por delante, por detrás y empatados; mayor ventaja y desventaja con su minuto", () => {
    const r = resumenMarcador(partidoFixture(), [gol("rival", 600), gol("rival", 700), gol("propio", 1200), gol("propio", 1300), gol("propio", 2400)]);
    if (!r.disponible) throw new Error(r.motivo);
    const v = r.valor;
    expect([v.delante, v.detras, v.empate]).toEqual([1200, 700, 1700]);
    expect(v.maxDesventaja).toEqual({ dif: -2, segundo: 700 });
    expect(v.maxVentaja).toEqual({ dif: 1, segundo: 2400 });
    expect(v.final).toEqual({ favor: 3, contra: 2 });
    expect(marcadorEn(v.serie, 1250)).toMatchObject({ favor: 1, contra: 2 });
    expect(titularMarcador(v)).toBe("Fuimos por delante 20 minutos, por detrás 12 y empatados 28; nunca perdimos de más de 2");
  });

  it("derrota sin ir nunca por delante; sin segundo, no se calcula", () => {
    const r = resumenMarcador(partidoFixture(), [gol("rival", 100), gol("propio", 200), gol("rival", 300)]);
    if (!r.disponible) throw new Error();
    expect(titularMarcador(r.valor)).toBe("Fuimos por detrás 57 minutos y empatados 3; nunca fuimos por delante");
    expect(resumenMarcador(partidoFixture(), [{ ...gol("propio", 0), segundo: null }]).disponible).toBe(false);
  });
});

describe("sanciones", () => {
  it("cada sanción en su minuto, con los 2' y el parcial; banquillo para el equipo; aviso con 2 exclusiones", () => {
    const r = resumenSanciones(partidoFixture(), [
      excl("propio", 600, "gorka"),
      gol("rival", 650),
      excl("propio", 1500, "ander", { oficial: 1 }),
      ev({ tipo: "tarjeta", color_tarjeta: "amarilla", equipo_origen: "propio", resultado: null, segundo: 300, jugador_id: "jon" }),
      excl("rival", 2000),
      gol("propio", 2050),
      excl("propio", 3000, "gorka"),
    ]);
    expect(r.sanciones.map((s) => [s.tipo, s.equipo, s.jugadorId, s.cumple])).toEqual([
      ["amarilla", "propio", "jon", null],
      ["exclusion", "propio", "gorka", null],
      ["exclusion", "propio", null, "ander"],
      ["exclusion", "rival", null, null],
      ["exclusion", "propio", "gorka", null],
    ]);
    expect(r.sanciones[1].dosMinutos).toMatchObject({ golesFavor: 0, golesContra: 1 });
    expect(r.propias).toEqual({ exclusiones: 3, tarjetas: 1, favor: 0, contra: 1 });
    expect(r.rivales).toEqual({ exclusiones: 1, tarjetas: 0, favor: 1, contra: 0 });
    expect(r.avisos).toEqual([{ jugadorId: "gorka", exclusiones: 2 }]);
    expect(titularSanciones(r)).toBe("3 exclusiones nuestras y 1 suya; con uno menos perdimos 0-1");
  });

  it("solo exclusiones suyas, o ninguna sanción", () => {
    const r = resumenSanciones(partidoFixture(), [excl("rival", 100), gol("propio", 110), gol("propio", 120)]);
    expect(titularSanciones(r)).toBe("1 exclusión suya; con uno más ganamos 2-0");
    expect(titularSanciones(resumenSanciones(partidoFixture(), [gol("propio", 10)]))).toBe("Partido sin sanciones");
  });
});

describe("sanciones sin minuto", () => {
  it("se cuentan por equipo y se dice que no se sabe qué costaron", () => {
    const sinMin = (equipo: "propio" | "rival") => ({ ...excl(equipo, 0), segundo: null });
    const r = resumenSanciones(partidoFixture(), [sinMin("propio"), sinMin("propio"), sinMin("rival")]);
    expect(r.exclusionesSinMinuto).toEqual({ propio: 2, rival: 1 });
    expect(titularSanciones(r, { nuestro: "BM Coras", rival: "Bidasoa", n: "Coras", r: "Bidasoa" })).toBe(
      "3 exclusiones (2 de Coras y 1 de Bidasoa) sin minuto apuntado: no se puede saber qué costaron",
    );
  });
});

describe("exclusiones del rival no registradas (partidos antiguos)", () => {
  const ANTIGUO = partidoFixture({ fecha: "2026-10-01" });
  const E = { nuestro: "BM Coras", rival: "Bidasoa", n: "Coras", r: "Bidasoa" };

  it("nunca dice 'sin sanciones' del rival: dice que no se registraban", () => {
    const r = resumenSanciones(ANTIGUO, [gol("propio", 10)]);
    expect(r.exclusionesRivalRegistradas).toBe(false);
    expect(titularSanciones(r, E)).toBe("Sin sanciones de Coras; las exclusiones de Bidasoa no se registraban en este partido");
    expect(titularSanciones(r)).not.toMatch(/sin sanciones$/i);
  });

  it("con exclusiones nuestras, lo añade al titular", () => {
    const r = resumenSanciones(ANTIGUO, [excl("propio", 600, "gorka"), gol("rival", 650)]);
    expect(titularSanciones(r, E)).toBe("1 exclusión de Coras; con uno menos perdimos 0-1; las exclusiones de Bidasoa no se registraban en este partido");
  });

  it("en un partido con captura ampliada sí se registraban", () => {
    expect(resumenSanciones(partidoFixture(), [gol("propio", 10)]).exclusionesRivalRegistradas).toBe(true);
  });
});

describe("dos exclusiones del mismo equipo en el mismo segundo", () => {
  it("cada una con su ventana de 2', sin contar dos veces la misma", () => {
    const r = resumenSanciones(partidoFixture(), [excl("propio", 600, "gorka"), excl("propio", 600, "ander"), gol("rival", 650)]);
    expect(r.sanciones.filter((s) => s.dosMinutos)).toHaveLength(2);
    const [a, b] = r.sanciones.map((s) => s.dosMinutos!);
    expect(r.sanciones.map((s) => s.dosMinutos!.eventoId)).toEqual(r.sanciones.map((s) => s.eventoId));
    expect(a.eventoId).not.toBe(b.eventoId);
  });
});
