import { ChevronRight } from "lucide-react";
import type { Conclusion } from "@/lib/analitica/conclusiones";
import { titularPartido } from "@/lib/analitica/conclusiones";
import type { Descomposicion } from "@/lib/analitica/factores";
import { SIN_GOLES, type ResultadoFicha } from "@/lib/analitica/ficha";
import { conSigno, ETIQUETA_FACTOR_ENVIVO, marcador, redondear, tonoMarcador } from "@/lib/analitica/textos";
import { COLOR_TONO, ETIQUETA_SECCION, SUBTITULO } from "./estilo";
import { ChipEquipo } from "./equipos";
import { irA } from "./navegacion";
import { ChipCerteza, SinCortarMarcadores, SinDatos } from "./Piezas";

const golesTexto = (r: number) => (r === 0 ? "como siempre" : `${conSigno(r)} ${Math.abs(r) === 1 ? "gol" : "goles"}`);

/** Barra divergente de un factor: verde a la derecha (sumó), rojo a la izquierda (restó). */
export function FilaFactor({ etiqueta, valor, escala, textoCero = "como siempre" }: { etiqueta: string; valor: number | null; escala: number; textoCero?: string }) {
  const r = valor == null ? null : redondear(valor);
  const ancho = valor == null ? 0 : Math.min(50, (Math.abs(valor) / escala) * 50);
  const texto = r == null ? "sin datos" : r === 0 ? textoCero : golesTexto(r);
  return (
    <li className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_5.5rem] items-center gap-x-3 py-1.5 md:grid-cols-[10rem_minmax(0,1fr)_7rem]">
      <span className="min-w-0 break-words text-[13px] font-semibold leading-tight text-[var(--color-ink)]">{etiqueta}</span>
      <span className="relative h-4" role="img" aria-label={`${etiqueta}: ${texto} frente a un partido normal`}>
        <span aria-hidden className="absolute inset-y-0 left-1/2 w-px bg-[#b9b4ab]" />
        {valor != null && valor !== 0 && (
          <span
            aria-hidden
            className="absolute top-1/2 h-3 -translate-y-1/2"
            style={{
              width: `${ancho}%`,
              ...(valor > 0
                ? { left: "50%", backgroundColor: "var(--color-success)", borderRadius: "0 4px 4px 0" }
                : { right: "50%", backgroundColor: "var(--color-accent)", borderRadius: "4px 0 0 4px" }),
            }}
          />
        )}
      </span>
      <span className="text-right text-[13px] font-semibold" style={{ color: r == null || r === 0 ? "var(--color-text-muted)" : "var(--color-ink)" }}>
        {texto}
      </span>
    </li>
  );
}

export function FilaConclusion({ c, texto }: { c: Conclusion; texto: string }) {
  return (
    <li>
      <a
        href={`#${c.ancla}`}
        onClick={(e) => {
          e.preventDefault();
          irA(c.ancla);
        }}
        className="group grid grid-cols-[0.75rem_minmax(0,1fr)_auto] items-start gap-x-2.5 rounded-[10px] px-2 py-2.5 transition-colors hover:bg-[var(--color-card-hover)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
      >
        <span aria-hidden className="mt-[5px] h-2.5 w-2.5 rounded-full" style={{ backgroundColor: COLOR_TONO[c.tono] }} />
        <span className="min-w-0 text-[15px] font-semibold leading-snug text-[var(--color-ink)]">
          <SinCortarMarcadores texto={texto} /> {c.certeza && <ChipCerteza certeza={c.certeza} />}
        </span>
        <span className="mt-[1px] flex items-center gap-0.5 text-[12px] font-semibold text-[var(--color-text-muted)] group-hover:text-[var(--color-ink)]">
          Ver
          <ChevronRight size={16} aria-hidden />
        </span>
      </a>
    </li>
  );
}

/** "Lo que hay que saber": resultado, qué lo decidió y las 3 claves de la ficha (cada una lleva a su sección). */
export function SeccionResumen({
  resultado,
  factores,
  claves,
}: {
  resultado: ResultadoFicha;
  factores: Descomposicion;
  claves: Conclusion[];
}) {
  const { favor: golesFavor, contra: golesContra, discrepancia, registrado, sinGoles } = resultado;
  const tono = tonoMarcador(golesFavor, golesContra);
  const filas = [...factores.factores].sort((a, b) => {
    if (!a.goles.disponible || !b.goles.disponible) return Number(b.goles.disponible) - Number(a.goles.disponible);
    return Math.abs(b.goles.valor) - Math.abs(a.goles.valor);
  });
  const escala = Math.max(2, ...filas.map((f) => (f.goles.disponible ? Math.abs(f.goles.valor) : 0)));
  return (
    <section aria-labelledby="ficha-resumen" className="scroll-mt-4">
      <h2 id="ficha-resumen" tabIndex={-1} className={ETIQUETA_SECCION}>
        Lo que hay que saber
      </h2>
      <div className="card-surface flex flex-col gap-5 p-4 md:p-6">
        <div className="flex items-start justify-between gap-4">
          {sinGoles ? (
            <p className="min-w-0 text-[15px] font-semibold leading-snug text-[var(--color-ink)]">{SIN_GOLES}: no hay resultado que contar.</p>
          ) : discrepancia ? (
            <div className="flex min-w-0 flex-col gap-1.5">
              <p className="text-[15px] font-semibold leading-snug text-[var(--color-ink)]">
                Las acciones registradas suman {marcador(registrado.favor, registrado.contra)}
              </p>
              <p className="text-[13px] leading-snug text-[var(--color-text-muted)]">Faltan acciones por registrar: lo que depende del resultado no se calcula.</p>
            </div>
          ) : (
            <p className="min-w-0 font-display text-[26px] font-bold uppercase leading-[1.02] tracking-[0.01em] text-[var(--color-ink)] text-balance md:text-[34px]">
              <SinCortarMarcadores texto={titularPartido(golesFavor, golesContra, factores.factores, false)} />
            </p>
          )}
          {!sinGoles && (
          <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span
            className="stat-number shrink-0 whitespace-nowrap text-[44px] leading-[0.85] md:text-[64px]"
            style={{ color: tono === "igual" ? "var(--color-ink)" : COLOR_TONO[tono] }}
          >
            {marcador(golesFavor, golesContra)}
          </span>
          <span className="flex items-center gap-1 text-[11px] text-[var(--color-text-muted)]">
            <ChipEquipo equipo="propio" largo />
            <span aria-hidden>–</span>
            <ChipEquipo equipo="rival" largo />
          </span>
          </div>
          )}
        </div>

        <div className="flex flex-col gap-2 border-t border-[var(--color-border)] pt-4">
          <h3 className={SUBTITULO}>Qué decidió el partido</h3>
          {discrepancia ? (
            <SinDatos>No se calcula sin el resultado completo.</SinDatos>
          ) : (
            <>
              <p className="text-[13px] leading-snug text-[var(--color-text-muted)]">
                Goles que sumó (a la derecha) o restó (a la izquierda) cada aspecto frente a un partido normal nuestro, en el que solemos acabar{" "}
                {conSigno(factores.referencia)}; hoy, {conSigno(factores.real)}.
              </p>
              <ul>
                {filas.map((f) => (
                  <FilaFactor key={f.clave} etiqueta={ETIQUETA_FACTOR_ENVIVO[f.clave]} valor={f.goles.disponible ? f.goles.valor : null} escala={escala} />
                ))}
              </ul>
            </>
          )}
        </div>

        {claves.length > 0 && (
          <div className="flex flex-col gap-1 border-t border-[var(--color-border)] pt-4">
            <h3 className={SUBTITULO}>Las {claves.length} claves</h3>
            <ul className="flex flex-col">
              {claves.map((c) => (
                <FilaConclusion key={c.texto} c={c} texto={c.texto} />
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
