import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ResultadoFicha } from "@/lib/analitica/ficha";
import { SIN_RESULTADO_COMPLETO } from "@/lib/analitica/ficha";
import type { Descomposicion } from "@/lib/analitica/factores";
import { AvisoSinAcciones } from "./AvisoSinAcciones";
import { modoFicha } from "./modoFicha";
import { SeccionResumen } from "./SeccionResumen";

describe("qué ficha se pinta", () => {
  it("compartida: la de siempre; con sesión y acciones: la nueva; sin acciones: aviso y la de siempre", () => {
    expect(modoFicha(true, 40)).toBe("antigua");
    expect(modoFicha(true, 0)).toBe("antigua");
    expect(modoFicha(false, 40)).toBe("nueva");
    expect(modoFicha(false, 0)).toBe("sin-acciones");
    // Enlace directo: los eventos llegan después; hasta entonces no hay aviso falso.
    expect(modoFicha(false, 0, "cargando")).toBe("cargando");
    expect(modoFicha(false, 0, "error")).toBe("error");
    expect(modoFicha(false, 0, "cargados")).toBe("sin-acciones");
    expect(modoFicha(false, 12, "cargando")).toBe("nueva");
    expect(renderToStaticMarkup(<AvisoSinAcciones />)).toContain(
      "Sin acciones registradas en este partido: la ficha de análisis necesita el registro en vivo",
    );
  });
});

describe("resumen con un registro incompleto", () => {
  const factores = {
    referencia: 1,
    real: 3,
    factores: [{ clave: "acierto", goles: { disponible: true, valor: 2 } }],
  } as unknown as Descomposicion;

  it("muestra el resultado oficial en grande, lo que suman las acciones y no cuenta lo que depende del resultado", () => {
    const resultado: ResultadoFicha = { favor: 25, contra: 22, registrado: { favor: 3, contra: 1 }, discrepancia: SIN_RESULTADO_COMPLETO };
    const html = renderToStaticMarkup(<SeccionResumen resultado={resultado} factores={factores} claves={[]} />);
    expect(html).toContain("25-22");
    expect(html).toContain("Las acciones registradas suman 3-1");
    expect(html).toContain(SIN_RESULTADO_COMPLETO);
    expect(html).not.toMatch(/Ganamos|Perdimos|Empatamos/);
    expect(html).not.toContain("frente a un partido normal nuestro");
  });

  it("si cuadra, titular y qué decidió el partido como siempre", () => {
    const resultado: ResultadoFicha = { favor: 3, contra: 1, registrado: { favor: 3, contra: 1 }, discrepancia: null };
    const html = renderToStaticMarkup(<SeccionResumen resultado={resultado} factores={factores} claves={[]} />);
    expect(html).toContain("Ganamos");
    expect(html).toContain("frente a un partido normal nuestro");
  });
});
