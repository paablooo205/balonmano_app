import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ResultadoFicha } from "@/lib/analitica/ficha";
import { SIN_RESULTADO_COMPLETO } from "@/lib/analitica/ficha";
import type { Descomposicion } from "@/lib/analitica/factores";
import { AvisoSinAcciones } from "./AvisoSinAcciones";
import { modoFicha } from "./modoFicha";
import { SeccionResumen } from "./SeccionResumen";
import { SeccionPartido } from "./SeccionPartido";
import { analizarFicha } from "@/lib/analitica/ficha";
import { partidoFixture, tiro } from "@/lib/analitica/fixtures";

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
    const resultado: ResultadoFicha = { favor: 25, contra: 22, registrado: { favor: 3, contra: 1 }, discrepancia: SIN_RESULTADO_COMPLETO, sinGoles: false };
    const html = renderToStaticMarkup(<SeccionResumen resultado={resultado} factores={factores} claves={[]} />);
    expect(html).toContain("25-22");
    expect(html).toContain("Las acciones registradas suman 3-1");
    expect(html).not.toContain("::");
    // El motivo se dice una vez, no repetido en "Qué decidió el partido".
    expect(html.match(/faltan acciones por registrar/gi)).toHaveLength(1);
    expect(html).not.toMatch(/Ganamos|Perdimos|Empatamos/);
    expect(html).not.toContain("frente a un partido normal nuestro");
  });

  it("sin goles registrados: ni 0-0 ni 'Empatamos'", () => {
    const resultado: ResultadoFicha = { favor: 0, contra: 0, registrado: { favor: 0, contra: 0 }, discrepancia: "Sin goles registrados", sinGoles: true };
    const html = renderToStaticMarkup(<SeccionResumen resultado={resultado} factores={factores} claves={[]} />);
    expect(html).toContain("Sin goles registrados");
    expect(html).not.toContain("0-0");
    expect(html).not.toMatch(/Empatamos/);
  });

  it("si cuadra, titular y qué decidió el partido como siempre", () => {
    const resultado: ResultadoFicha = { favor: 3, contra: 1, registrado: { favor: 3, contra: 1 }, discrepancia: null, sinGoles: false };
    const html = renderToStaticMarkup(<SeccionResumen resultado={resultado} factores={factores} claves={[]} />);
    expect(html).toContain("Ganamos");
    expect(html).toContain("frente a un partido normal nuestro");
  });
});

describe("¿Cómo fue el partido? con un registro incompleto", () => {
  const evs = [
    tiro("propio", "gol", { segundo: 100 }),
    tiro("rival", "gol", { segundo: 200 }),
    tiro("propio", "gol", { segundo: 300 }),
    tiro("propio", "gol", { segundo: 900 }),
  ];
  const html = (resultado: string) => {
    const f = analizarFicha(partidoFixture({ resultado }), evs, { partidos: [], eventosPorPartido: new Map() });
    return renderToStaticMarkup(
      <SeccionPartido resultado={f.resultado} desarrollo={f.desarrollo} marcador={f.marcador} sanciones={f.sanciones} consecuencias={f.consecuencias} jugadores={[]} />,
    );
  };

  it("el aviso va primero y no hay titular del marcador incompleto ni momento clave", () => {
    const h = html("25-22");
    expect(h).toContain("Las acciones registradas no cuadran con el resultado oficial (25-22): el gráfico muestra solo lo registrado.");
    expect(h.indexOf("no cuadran")).toBeLessThan(h.indexOf("radiogroup"));
    expect(h).not.toMatch(/Fuimos por (delante|detrás)/);
    expect(h).not.toContain("momento clave");
  });

  it("si cuadra, sin aviso y con el titular del marcador", () => {
    const h = html("3-1");
    expect(h).not.toContain("no cuadran");
    expect(h).toMatch(/Fuimos por (delante|detrás)/);
  });
});
