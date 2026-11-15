import type { ReactNode } from "react";
import type { DesarrolloFicha } from "@/lib/analitica/ficha";
import { textoParcial, textoSequia, textoTiempoMuerto, type TonoComparacion } from "@/lib/analitica/textos";
import { COLOR_TONO, ETIQUETA_SECCION, SUBTITULO, TITULAR } from "./estilo";
import { GraficoProbabilidad } from "./GraficoProbabilidad";
import { ChipTono, SinCortarMarcadores, SinDatos } from "./Piezas";

function Bloque({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <h4 className={SUBTITULO}>{titulo}</h4>
      {children}
    </div>
  );
}

function Fila({ cifra, tono, children }: { cifra: string; tono: TonoComparacion; children: ReactNode }) {
  return (
    <li className="flex items-baseline gap-3 border-b border-[var(--color-border)] py-2 last:border-b-0">
      <span className="stat-number w-[2.6rem] shrink-0 text-[22px] leading-none" style={{ color: COLOR_TONO[tono] }}>
        {cifra}
      </span>
      <span className="min-w-0 text-[13px] leading-snug text-[var(--color-text-muted)]">{children}</span>
    </li>
  );
}

const Vacio = ({ children }: { children: ReactNode }) => <p className="py-2 text-[13px] text-[var(--color-text-muted)]">{children}</p>;

/** "Desarrollo del partido": cómo se movió la probabilidad de ganar y por qué
 * (parciales, sequías, tiempos muertos). Pura pintura del motor. */
export function SeccionDesarrollo({ desarrollo }: { desarrollo: DesarrolloFicha }) {
  const { probabilidad, duracionTotalSeg, titular } = desarrollo;

  return (
    <section aria-labelledby="ficha-desarrollo">
      <h2 id="ficha-desarrollo" className={ETIQUETA_SECCION}>
        Desarrollo del partido
      </h2>
      <div className="card-surface flex flex-col gap-5 p-4 md:p-6">
        {titular && (
          <p className={TITULAR}>
            <SinCortarMarcadores texto={titular} />
          </p>
        )}

        {probabilidad.disponible ? (
          <GraficoProbabilidad
            resultado={probabilidad.valor}
            exclusiones={desarrollo.exclusiones}
            tiemposMuertos={desarrollo.tiemposMuertos}
            duracionTotalSeg={duracionTotalSeg}
          />
        ) : (
          <SinDatos>Probabilidad de ganar: {probabilidad.motivo.toLowerCase()}.</SinDatos>
        )}

        <ListasDesarrollo desarrollo={desarrollo} />
      </div>
    </section>
  );
}


/** Parciales, sequías y efecto de cada tiempo muerto (sirve también a "¿Cómo fue el partido?"). */
export function ListasDesarrollo({ desarrollo, soloSequias = false }: { desarrollo: DesarrolloFicha; soloSequias?: boolean }) {
  const { parciales, sequias, efectoTiemposMuertos, duracionTotalSeg } = desarrollo;
  const maxMin = duracionTotalSeg / 60;
  return (
    <div className={soloSequias ? "flex flex-col gap-2" : "grid grid-cols-1 gap-x-8 gap-y-5 border-t border-[var(--color-border)] pt-4 md:grid-cols-2 xl:grid-cols-3"}>
      {!soloSequias && (
      <Bloque titulo="Parciales">
        {!parciales.disponible ? (
          <Vacio>{parciales.motivo}</Vacio>
        ) : parciales.valor.length === 0 ? (
          <Vacio>Nadie hizo 3 goles seguidos</Vacio>
        ) : (
          <ul>
            {parciales.valor.map((p) => {
              const t = textoParcial(p, maxMin);
              return (
                <Fila key={`${p.equipo}-${p.inicioSeg}`} cifra={t.marcador} tono={p.equipo === "propio" ? "bueno" : "malo"}>
                  <span className="font-semibold text-[var(--color-ink)]">{p.equipo === "propio" ? "Nuestro" : "Suyo"}</span> · {t.tramo}
                  {t.contexto && <> · {t.contexto}</>}
                </Fila>
              );
            })}
          </ul>
        )}
      </Bloque>

      )}
      <Bloque titulo="Sequías (5 min o más sin marcar)">
        {!sequias.disponible ? (
          <Vacio>{sequias.motivo}</Vacio>
        ) : sequias.valor.length === 0 ? (
          <Vacio>Ningún equipo estuvo 5 minutos sin marcar</Vacio>
        ) : (
          <ul>
            {[...sequias.valor]
              .sort((a, b) => a.inicioSeg - b.inicioSeg)
              .map((s) => {
                const t = textoSequia(s, maxMin);
                return (
                  <Fila key={`${s.equipo}-${s.inicioSeg}`} cifra={t.cifra} tono={s.equipo === "propio" ? "malo" : "bueno"}>
                    <span className="font-semibold text-[var(--color-ink)]">{s.equipo === "propio" ? "Nosotros" : "Ellos"}</span> sin marcar ·{" "}
                    {t.tramo}
                  </Fila>
                );
              })}
          </ul>
        )}
      </Bloque>

      {!soloSequias && (
      <Bloque titulo="Efecto de cada tiempo muerto">
        {!efectoTiemposMuertos.disponible ? (
          <Vacio>{efectoTiemposMuertos.motivo}</Vacio>
        ) : efectoTiemposMuertos.valor.length === 0 ? (
          <Vacio>No hubo tiempos muertos</Vacio>
        ) : (
          <ul>
            {efectoTiemposMuertos.valor.map((tm) => {
              const t = textoTiempoMuerto(tm);
              return (
                <li
                  key={`${tm.equipo}-${tm.segundo}`}
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-[var(--color-border)] py-2 last:border-b-0"
                >
                  <span className="min-w-0 text-[13px] text-[var(--color-text-muted)]">
                    <span className="font-semibold text-[var(--color-ink)]">{t.quien}</span> · {t.minuto}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-[13px] text-[var(--color-text-muted)]">
                      <span className="sr-only">5 minutos antes </span>
                      <span className="stat-number text-[17px] text-[var(--color-ink)]">{t.antes}</span>
                      <span aria-hidden className="mx-1">→</span>
                      <span className="sr-only">5 minutos después </span>
                      <span className="stat-number text-[17px] text-[var(--color-ink)]">{t.despues}</span>
                    </span>
                    <ChipTono tono={t.tono}>{t.veredicto}</ChipTono>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {efectoTiemposMuertos.disponible && efectoTiemposMuertos.valor.length > 0 && (
          <p className="text-[11px] text-[var(--color-text-muted)]">Parcial de los 5 minutos antes → 5 minutos después.</p>
        )}
      </Bloque>
      )}
    </div>
  );
}
