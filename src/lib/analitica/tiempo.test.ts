import { describe, expect, it } from "vitest";
import { tiempoDePista } from "@/lib/partidoStats";
import { ev, partidoFixture, toque } from "./fixtures";
import { mmss, tiemposJugados } from "./tiempo";

describe("tiempo jugado", () => {
  const jsonb = [toque("entra_pista", "jon", 0), toque("sale_pista", "jon", 1500), toque("entra_pista", "jon", 2000), toque("entra_pista", "ander", 0)];
  const eventos = [
    ev({ tipo: "exclusion", equipo_origen: "propio", resultado: null, segundo: 2100, jugador_id: "jon" }),
    ev({ tipo: "exclusion", equipo_origen: "propio", resultado: null, segundo: 600, jugador_id: "ander", oficial: 1 }),
  ];
  const partido = partidoFixture({ estadisticas: { eventos: jsonb } });

  it("mm:ss por parte, menos los 2′ que cumple (también los del banquillo), igual que el vivo", () => {
    const t = tiemposJugados(partido, eventos);
    if (!t.disponible) throw new Error(t.motivo);
    expect(t.valor.get("jon")).toEqual({ totalSeg: 1500 + 1600 - 120, partes: [1500, 1600 - 120] });
    expect(t.valor.get("ander")).toEqual({ totalSeg: 3600 - 120, partes: [1800 - 120, 1800] });
    for (const id of ["jon", "ander"]) expect(t.valor.get(id)!.totalSeg).toBe(tiempoDePista(jsonb, id, 3600, eventos).totalSeg);
    expect(mmss(2852)).toBe("47:32");
    expect(mmss(59)).toBe("0:59");
  });

  it("sin entradas ni salidas registradas: se dice, no se inventa", () => {
    const t = tiemposJugados(partidoFixture(), eventos);
    expect(t).toEqual({ disponible: false, motivo: "Sin registro de cambios" });
  });
});
