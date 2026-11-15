import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import type { CeldaZona, MapaPorteria } from "@/lib/analitica/fichaDetalle";
import { ETIQUETA_SALDO, fraseConSin, fraseTendencia, nombreVia, textoAciertoJugador, titularJugador, type AnalisisJugador } from "@/lib/analitica/jugador";
import { capitalizar, conSigno, deCadaDiez, marcador, minutoDe, nombreCortoEquipo, redondear, textoDeCadaDiez, ZONA_EN_PALABRAS } from "@/lib/analitica/textos";
import { mmss } from "@/lib/analitica/tiempo";
import type { JugadoresRow } from "@/types/database";
import { useEquipos } from "./equipos";
import { COLOR_TONO, SUBTITULO, TITULAR } from "./estilo";
import { ChipCerteza, ChipTono, SinCortarMarcadores, SinDatos } from "./Piezas";
import { porteriaFicha } from "./porteriaFicha";
import { FilaFactor } from "./SeccionResumen";

const PARTE_SALDO: Record<string, (r: string) => string> = {
  tiro: () => "sus goles frente a lo que suele marcar con esos tiros",
  robos: () => "los goles tras sus robos",
  perdidas: (r) => `los goles de ${r} tras sus pérdidas`,
  fallos: (r) => `las contras de ${r} tras sus tiros fallados (el fallo en sí ya cuenta en su tiro)`,
};

/** Explica solo las filas que se ven. */
function explicacionSaldo(claves: string[], rival: string): string {
  const partes = claves.flatMap((c) => (PARTE_SALDO[c] ? [PARTE_SALDO[c](rival)] : []));
  const lista = partes.length > 1 ? `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}` : (partes[0] ?? "");
  return `Goles que sumó (a la derecha) o restó (a la izquierda), todo frente a lo normal: ${lista}.`;
}

function Bloque({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="card-surface flex flex-col gap-3 p-4">
      <h3 className={SUBTITULO}>{titulo}</h3>
      {children}
    </section>
  );
}

const fondoCelda = (c: CeldaZona) =>
  c.tiros === 0
    ? "var(--color-card-hover)"
    : c.tono === "bueno"
      ? `color-mix(in srgb, var(--color-success) ${c.certeza === "claro" ? 30 : 13}%, white)`
      : c.tono === "malo"
        ? `color-mix(in srgb, var(--color-accent) ${c.certeza === "claro" ? 28 : 11}%, white)`
        : "white";

/** Portería 3×3: este partido frente a lo que suele (entrarle o pararle) en cada zona. */
function Zonas({ mapa, verbo }: { mapa: MapaPorteria; verbo: string }) {
  return (
    <div className="rounded-t-[6px] border-x-[4px] border-t-[4px] border-[var(--color-ink)]">
      <div className="grid grid-cols-3 gap-px bg-[var(--color-border)]">
        {mapa.celdas.map((c) => {
          const etiqueta = c.tiros === 0 ? `${capitalizar(ZONA_EN_PALABRAS[c.zona])}: nada` : `${capitalizar(ZONA_EN_PALABRAS[c.zona])}: ${c.aciertos} de ${c.tiros}; suele ${textoDeCadaDiez(c.normal)}`;
          return (
            <div key={c.zona} role="img" aria-label={etiqueta} title={etiqueta} className="flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-center" style={{ backgroundColor: fondoCelda(c) }}>
              {c.tiros === 0 ? (
                <span className="text-[13px] text-[var(--color-text-faint)]">—</span>
              ) : (
                <>
                  <span className="stat-number text-[20px] leading-none text-[var(--color-ink)]">
                    {c.aciertos}
                    <span className="text-[var(--color-text-muted)]">/{c.tiros}</span>
                  </span>
                  <span className="text-[11px] leading-none text-[var(--color-text-muted)]">
                    {verbo} {deCadaDiez(c.normal)}
                  </span>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Últimos partidos: barras de goles (o de goles parados de más), este partido en tinta. */
function Tendencia({ j }: { j: AnalisisJugador }) {
  const portero = j.esPortero;
  const valores = j.tendencia.map((p) => (portero ? (p.evitados ?? 0) : p.goles));
  const max = Math.max(1, ...valores.map(Math.abs));
  return (
    <div className="flex items-end gap-1.5" role="img" aria-label={`Últimos partidos: ${j.tendencia.map((p, i) => `${p.rival} ${portero ? conSigno(valores[i]) : `${p.goles} de ${p.tiros}`}`).join(", ")}`}>
      {j.tendencia.map((p, i) => {
        const v = valores[i];
        const alto = (Math.abs(v) / max) * 54;
        const color = p.actual ? "var(--color-ink)" : "#cfcac2";
        return (
          <div key={p.partidoId} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <span className={`stat-number text-[15px] leading-none ${p.actual ? "text-[var(--color-ink)]" : "text-[var(--color-text-muted)]"}`}>
              {portero ? (p.evitados == null ? "–" : conSigno(v)) : p.goles}
            </span>
            <div className="flex h-[58px] w-full max-w-[34px] items-end justify-center">
              {portero ? (
                <div className="relative h-full w-full">
                  <span className="absolute inset-x-0 top-1/2 h-px bg-[#b9b4ab]" />
                  {v !== 0 && (
                    <span
                      className="absolute inset-x-1 rounded-[3px]"
                      style={{
                        height: alto / 2,
                        ...(v > 0 ? { bottom: "50%" } : { top: "50%" }),
                        backgroundColor: p.actual ? (v > 0 ? "var(--color-success)" : "var(--color-accent)") : color,
                      }}
                    />
                  )}
                </div>
              ) : (
                <span className="w-full rounded-t-[4px]" style={{ height: Math.max(2, alto), backgroundColor: color }} />
              )}
            </div>
            {!portero && <span className="text-[11px] leading-none text-[var(--color-text-muted)]">{p.tiros > 0 ? `${p.goles}/${p.tiros}` : "–"}</span>}
            <span className={`w-full truncate text-center text-[11px] leading-none ${p.actual ? "font-bold text-[var(--color-ink)]" : "text-[var(--color-text-muted)]"}`}>
              {p.actual ? "Hoy" : nombreCortoEquipo(p.rival)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function FilaAccion({ minuto, texto, tono }: { minuto: number | null; texto: string; tono: keyof typeof COLOR_TONO }) {
  return (
    <li className="flex items-baseline gap-3 border-b border-[var(--color-border)] py-1.5 last:border-b-0">
      <span className="stat-number w-8 shrink-0 text-[16px] text-[var(--color-text-muted)]">{minuto != null ? `${minuto}'` : "–"}</span>
      <span className="min-w-0 text-[13px] leading-snug" style={{ color: tono === "igual" ? "var(--color-ink)" : COLOR_TONO[tono] }}>
        {texto}
      </span>
    </li>
  );
}

/** Panel de un jugador (ficha del cuerpo técnico): cómo rindió frente a SU normal, no solo dónde tira. */
export function PanelJugadorFicha({ j, jugador, onCerrar }: { j: AnalisisJugador; jugador: JugadoresRow; onCerrar: () => void }) {
  const eq = useEquipos();
  const cerrar = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cerrar.current?.focus();
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", tecla);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", tecla);
      document.body.style.overflow = antes;
    };
  }, [onCerrar]);

  const saldoTotal = j.saldo.reduce((s, x) => s + x.goles, 0);
  const escala = Math.max(2, ...j.saldo.map((x) => Math.abs(x.goles)));
  const frTend = fraseTendencia(j.tendencia, j.tiro.normal, j.esPortero);
  const deCons = (d: string, contra: boolean) => (d === "gol" ? `gol de ${eq.r}${contra ? " a la contra" : ""}` : d === "tiro" ? `${eq.r} tiró y no entró` : d === "perdida" ? "la recuperamos" : d === "fin_parte" ? "se acabó la parte" : "no consta");
  const deConsNuestro = (d: string, contra: boolean) => (d === "gol" ? `gol de ${eq.n}${contra ? " a la contra" : ""}` : d === "tiro" ? "tiramos y no entró" : d === "perdida" ? "la volvimos a perder" : d === "fin_parte" ? "se acabó la parte" : "no consta");

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-stretch md:justify-end" onClick={onCerrar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="panel-jugador-titulo"
        className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[18px] bg-[var(--color-bg)] md:h-full md:max-h-none md:max-w-[620px] md:rounded-none md:rounded-l-[18px]"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-start gap-3 bg-[var(--color-ink)] px-4 py-4 text-white md:px-6">
          <span className="stat-number text-[40px] leading-[0.85] text-white/60">{jugador.dorsal ?? "–"}</span>
          <div className="min-w-0 flex-1">
            <h2 id="panel-jugador-titulo" className="font-display text-[26px] font-bold uppercase leading-none [overflow-wrap:anywhere]">
              {jugador.nombre}
            </h2>
            <p className="mt-1 text-[12px] text-white/70">
              {[jugador.puesto, `${eq.n} – ${eq.r}`].filter(Boolean).join(" · ")}
            </p>
            {j.tiempo.disponible ? (
              <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-white">
                <span className="stat-number text-[26px] leading-none">{mmss(j.tiempo.valor.totalSeg)}</span>
                <span className="text-[12px] text-white/80">jugados</span>
                <span className="text-[12px] text-white/60">
                  1ª {mmss(j.tiempo.valor.partes[0])} · 2ª {mmss(j.tiempo.valor.partes[1])}
                </span>
              </p>
            ) : (
              <p className="mt-2 text-[12px] text-white/70">{j.tiempo.motivo}</p>
            )}
          </div>
          <button ref={cerrar} type="button" onClick={onCerrar} aria-label="Cerrar" className="rounded-full p-1.5 text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white">
            <X size={22} />
          </button>
        </header>

        <div className="flex flex-col gap-3 overflow-y-auto overscroll-contain p-3 pb-8 md:p-5">
          <section className="card-surface flex flex-col gap-3 p-4">
            <p className={TITULAR}>
              <SinCortarMarcadores texto={eq.t(titularJugador(j))} />
            </p>
            <div className="flex flex-col gap-1 border-t border-[var(--color-border)] pt-3">
              <p className="text-[13px] text-[var(--color-text-muted)]">
                Su saldo en el partido:{" "}
                <b className="stat-number text-[18px]" style={{ color: redondear(saldoTotal) === 0 ? "var(--color-ink)" : COLOR_TONO[saldoTotal > 0 ? "bueno" : "malo"] }}>
                  {conSigno(saldoTotal)} {Math.abs(redondear(saldoTotal)) === 1 ? "gol" : "goles"}
                </b>
              </p>
              <p className="text-[12px] leading-snug text-[var(--color-text-muted)]">
                {j.esPortero
                  ? "Goles que paró de más (o encajó de más) por dónde le tiraron."
                  : explicacionSaldo(j.saldo.map((x) => x.clave), eq.r)}
              </p>
              <ul>
                {j.saldo.map((x) => (
                  <FilaFactor key={x.clave} etiqueta={ETIQUETA_SALDO[x.clave]} valor={x.goles} escala={escala} textoCero="0" />
                ))}
              </ul>
            </div>
          </section>

          {j.portero ? (
            <Bloque titulo="Portería">
              {(() => {
                const t = porteriaFicha(j.portero.evitados);
                return (
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="stat-number text-[40px] leading-[0.9] text-[var(--color-ink)]">
                      {j.portero.paradas}
                      <span className="text-[var(--color-text-muted)]">/{j.portero.tirosAPuerta}</span>
                    </span>
                    <span className="text-[14px] font-semibold text-[var(--color-ink)]">paradas en juego</span>
                    <ChipTono tono={t.tono}>{t.tono === "igual" ? "lo esperado" : `${t.valor} ${t.linea}`}</ChipTono>
                  </div>
                );
              })()}
              <p className="text-[13px] text-[var(--color-text-muted)]">
                Cada zona: paradas de este partido frente a lo que se suele parar ahí (de cada 10).
              </p>
              <Zonas mapa={j.portero.zonas} verbo="para" />
              {j.portero.sieteRecibidos > 0 && (
                <p className="text-[13px] text-[var(--color-ink)]">
                  <b>7 metros:</b> paró {j.portero.sieteParados} de {j.portero.sieteRecibidos}
                </p>
              )}
              {j.fila.portero?.trasParadas && j.fila.portero.trasParadas.total > 0 && (
                <p className="text-[13px] text-[var(--color-ink)]">
                  De sus {j.fila.portero.trasParadas.total} paradas, {j.fila.portero.trasParadas.gol} acabaron en gol de {eq.n}
                  {j.fila.portero.trasParadas.contra > 0 ? ` (${j.fila.portero.trasParadas.contra} a la contra)` : ""}.
                </p>
              )}
            </Bloque>
          ) : (
            <Bloque titulo="Tiro">
              {j.tiro.tiros === 0 ? (
                <SinDatos>No tiró en este partido.</SinDatos>
              ) : (
                <>
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="stat-number text-[40px] leading-[0.9]" style={{ color: j.tiro.tono === "igual" ? "var(--color-ink)" : COLOR_TONO[j.tiro.tono] }}>
                      {j.tiro.goles}
                      <span className="text-[var(--color-text-muted)]">/{j.tiro.tiros}</span>
                    </span>
                    <span className="text-[14px] font-semibold text-[var(--color-ink)]">goles de sus tiros</span>
                  </div>
                  <p className="-mt-1 text-[13px] text-[var(--color-text-muted)]">
                    {j.tiro.normal != null &&
                      (j.tiro.conHistorial
                        ? `${j.tiro.tono === "bueno" ? "Mejor que" : j.tiro.tono === "malo" ? "Peor que" : "Como"} de costumbre: con tiros así suele marcar ${textoDeCadaDiez(j.tiro.normal)}.`
                        : `${j.tiro.tono === "bueno" ? "Mejor que" : j.tiro.tono === "malo" ? "Peor que" : "Como"} lo que suele entrar al equipo con tiros así: ${textoDeCadaDiez(j.tiro.normal)}.`)}{" "}
                    {j.tiro.certeza && <ChipCerteza certeza={j.tiro.certeza} />}
                  </p>
                  <ul>
                    {j.tiro.vias.map((v) => (
                      <li key={v.via} className="flex items-baseline justify-between gap-3 border-b border-[var(--color-border)] py-1.5 last:border-b-0">
                        <span className="text-[13px] font-semibold text-[var(--color-ink)]">
                          {nombreVia(v.via)} <span className="stat-number ml-1 text-[16px]">{v.goles}/{v.tiros}</span>
                        </span>
                        <span className="text-right text-[12px]" style={{ color: v.tono === "igual" ? "var(--color-text-muted)" : COLOR_TONO[v.tono] }}>
                          {v.conHistorial ? `suele marcar ${textoDeCadaDiez(v.normal)}` : `frente a lo que suele entrar al equipo desde ahí: ${textoDeCadaDiez(v.normal)}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-[13px] text-[var(--color-ink)]">{textoAciertoJugador(j.tiro.golesMasQueSuele, j.tiro.conHistorial)}.</p>
                  {j.tiro.zonas.tiros > 0 && (
                    <>
                      <p className="text-[13px] text-[var(--color-text-muted)]">Dónde entran sus tiros a puerta: este partido frente a lo que suele marcar en cada zona (de cada 10).</p>
                      <Zonas mapa={j.tiro.zonas} verbo="suele" />
                    </>
                  )}
                  {j.tiro.siete && (
                    <p className="text-[13px] text-[var(--color-ink)]">
                      <b>7 metros:</b> {j.tiro.siete.goles} de {j.tiro.siete.tiros}
                    </p>
                  )}
                </>
              )}
            </Bloque>
          )}

          {!j.esPortero && (
            <Bloque titulo="Balón">
              {j.balon.perdidas.length + j.balon.robos.length + j.balon.fallosContra.length === 0 ? (
                <SinDatos>Ni pérdidas ni robos en este partido.</SinDatos>
              ) : (
                <>
                  {j.balon.perdidas.length > 0 && (
                    <div>
                      <p className="text-[13px] font-semibold text-[var(--color-ink)]">
                        {j.balon.perdidas.length} {j.balon.perdidas.length === 1 ? "pérdida" : "pérdidas"} → qué hizo {eq.r} con el balón
                      </p>
                      <ul>
                        {j.balon.perdidas.map((c) => (
                          <FilaAccion key={c.evento.id} minuto={c.evento.segundo != null ? minutoDe(c.evento.segundo) : null} texto={capitalizar(deCons(c.desenlace, c.contra))} tono={c.desenlace === "gol" ? "malo" : "igual"} />
                        ))}
                      </ul>
                    </div>
                  )}
                  {j.balon.robos.length > 0 && (
                    <div>
                      <p className="text-[13px] font-semibold text-[var(--color-ink)]">
                        {j.balon.robos.length} {j.balon.robos.length === 1 ? "robo" : "robos"} → qué hicimos con el balón
                      </p>
                      <ul>
                        {j.balon.robos.map((c) => (
                          <FilaAccion key={c.evento.id} minuto={c.evento.segundo != null ? minutoDe(c.evento.segundo) : null} texto={capitalizar(deConsNuestro(c.desenlace, c.contra))} tono={c.desenlace === "gol" ? "bueno" : "igual"} />
                        ))}
                      </ul>
                    </div>
                  )}
                  {j.balon.fallosContra.length > 0 && (
                    <div>
                      <p className="text-[13px] font-semibold text-[var(--color-ink)]">Tiros fallados que acabaron en contra de {eq.r}</p>
                      <ul>
                        {j.balon.fallosContra.map((c) => (
                          <FilaAccion key={c.evento.id} minuto={c.evento.segundo != null ? minutoDe(c.evento.segundo) : null} texto={`Gol de ${eq.r} a la contra`} tono="malo" />
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </Bloque>
          )}

          <Bloque titulo="En pista">
            {!j.pista.disponible ? (
              <SinDatos>{j.pista.motivo}.</SinDatos>
            ) : (
              <>
                <p className="text-[15px] font-semibold text-[var(--color-ink)]">
                  Con él en pista: {eq.n} {marcador(j.pista.valor.favor, j.pista.valor.contra)} {eq.r},{" "}
                  <span style={{ color: j.pista.valor.masMenos === 0 ? "var(--color-ink)" : COLOR_TONO[j.pista.valor.masMenos > 0 ? "bueno" : "malo"] }}>
                    {conSigno(j.pista.valor.masMenos)}
                  </span>
                </p>
                <p className="text-[13px] text-[var(--color-text-muted)]">{j.pista.valor.conSin.disponible ? `${fraseConSin(j.pista.valor.conSin.valor)}.` : `${j.pista.valor.conSin.motivo}.`}</p>
              </>
            )}
          </Bloque>

          {j.sanciones.length > 0 && (
            <Bloque titulo="Disciplina">
              <ul>
                {j.sanciones.map((s) => (
                  <FilaAccion
                    key={`${s.tipo}${s.segundo}`}
                    minuto={minutoDe(s.segundo)}
                    texto={
                      s.tipo === "exclusion" || s.tipo === "roja"
                        ? `${s.tipo === "roja" ? "Roja" : "Exclusión"}${s.dosMinutos ? `: en esos 2 minutos, ${eq.n} ${marcador(s.dosMinutos.golesFavor, s.dosMinutos.golesContra)} ${eq.r}` : ""}`
                        : `Tarjeta ${s.tipo}`
                    }
                    tono={s.dosMinutos ? (s.dosMinutos.golesFavor < s.dosMinutos.golesContra ? "malo" : s.dosMinutos.golesFavor > s.dosMinutos.golesContra ? "bueno" : "igual") : "igual"}
                  />
                ))}
              </ul>
            </Bloque>
          )}

          {j.tendencia.length > 1 && (
            <Bloque titulo={j.esPortero ? "Últimos partidos · goles parados de más" : "Últimos partidos · goles y tiros"}>
              {frTend && <p className="text-[14px] font-semibold text-[var(--color-ink)]">{frTend}.</p>}
              <Tendencia j={j} />
            </Bloque>
          )}
        </div>
      </div>
    </div>
  );
}
