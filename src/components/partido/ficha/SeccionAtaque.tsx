import type { ReactNode } from "react";
import type { AtaqueFicha, FilaColocacion, FilaVia } from "@/lib/analitica/ficha";
import { comparacion, conSigno, deCadaDiez, redondear, textoAcierto, textoDeCadaDiez, VIA_FICHA } from "@/lib/analitica/textos";
import type { JugadoresRow } from "@/types/database";
import { COLOR_TONO, ETIQUETA_SECCION, SUBTITULO, TITULAR } from "./estilo";
import { ChipCerteza, ChipTono, SinCortarMarcadores, SinDatos } from "./Piezas";

const pct = (p: number) => `${Math.min(100, Math.max(0, p * 100))}%`;

/** Pista 0-10 con el valor del partido (punto) y el normal (anillo), unidos. */
function Pista({ valor, normal, tono, etiqueta }: { valor: number; normal: number; tono: FilaVia["tono"]; etiqueta: string }) {
  const lo = Math.min(valor, normal);
  const hi = Math.max(valor, normal);
  return (
    <div className="relative h-5 w-full" role="img" aria-label={etiqueta} title={etiqueta}>
      <div className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-[var(--color-border)]" />
      {[0.5].map((m) => (
        <div key={m} className="absolute top-1/2 h-2.5 w-px -translate-y-1/2 bg-[#c9c5bd]" style={{ left: pct(m) }} />
      ))}
      <div
        className="absolute top-1/2 h-[3px] -translate-y-1/2 rounded-full"
        style={{ left: pct(lo), width: `calc(${pct(hi)} - ${pct(lo)})`, backgroundColor: COLOR_TONO[tono], opacity: 0.45 }}
      />
      <div
        className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--color-text-muted)] bg-white"
        style={{ left: pct(normal) }}
      />
      <div
        className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white"
        style={{ left: pct(valor), backgroundColor: tono === "igual" ? "var(--color-ink)" : COLOR_TONO[tono] }}
      />
    </div>
  );
}

function FilaAcierto({ fila }: { fila: FilaVia }) {
  const nombre = fila.via === "7m" ? "7 metros" : VIA_FICHA[fila.via].nombre;
  const valor = fila.goles / fila.tiros;
  const etiqueta = `${nombre}: ${fila.goles} de ${fila.tiros}, normal ${textoDeCadaDiez(fila.normal)}`;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 py-2.5 md:grid-cols-[8.5rem_minmax(0,1fr)_12rem]">
      <div className="flex items-baseline gap-2">
        <span className="text-[14px] font-semibold text-[var(--color-ink)]">{nombre}</span>
        <span className="stat-number text-[20px] leading-none text-[var(--color-ink)]">
          {fila.goles}/{fila.tiros}
        </span>
      </div>
      <div className="col-span-2 row-start-2 md:col-span-1 md:row-start-auto">
        <Pista valor={valor} normal={fila.normal} tono={fila.tono} etiqueta={etiqueta} />
      </div>
      <div className="col-start-2 row-start-1 flex flex-wrap items-center justify-end gap-1.5 md:col-start-auto md:row-start-auto">
        <span className="text-[12px] text-[var(--color-text-muted)]">normal {textoDeCadaDiez(fila.normal)}</span>
        {fila.tono === "igual" ? <ChipTono tono="igual">Como siempre</ChipTono> : fila.certeza && <ChipCerteza certeza={fila.certeza} />}
      </div>
    </li>
  );
}

function Leyenda() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--color-text-muted)]">
      <span className="flex items-center gap-1.5">
        <span aria-hidden className="h-3 w-3 rounded-full bg-[var(--color-ink)]" />
        Este partido
      </span>
      <span className="flex items-center gap-1.5">
        <span aria-hidden className="h-3 w-3 rounded-full border-2 border-[var(--color-text-muted)] bg-white" />
        Lo normal en la temporada
      </span>
      <span className="basis-full">
        <b className="font-bold text-[var(--color-ink)]">Claro</b>: la diferencia se sostiene · <b className="font-bold text-[var(--color-ink)]">A vigilar</b>: puede ser
        casualidad
      </span>
    </div>
  );
}

function Cifra({ titulo, cifra, tono, pie, children }: { titulo: string; cifra: string; tono: FilaVia["tono"]; pie: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <h4 className={SUBTITULO}>{titulo}</h4>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="stat-number text-[44px] leading-[0.9]" style={{ color: tono === "igual" ? "var(--color-ink)" : COLOR_TONO[tono] }}>
          {cifra}
        </span>
        {children}
      </div>
      <div className="text-[13px] leading-snug text-[var(--color-text-muted)]">{pie}</div>
    </div>
  );
}

function nombreJugador(jugadores: JugadoresRow[], id: string | null) {
  const j = jugadores.find((x) => x.id === id);
  if (!j) return { nombre: "Sin jugador", dorsal: null };
  return { nombre: j.nombre, dorsal: j.dorsal };
}

function FilaColocar({ fila, normal, jugadores }: { fila: FilaColocacion; normal: number; jugadores: JugadoresRow[] }) {
  const { nombre, dorsal } = nombreJugador(jugadores, fila.jugadorId);
  const tono = comparacion(deCadaDiez(fila.psxgMedio), deCadaDiez(normal), true).tono;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 py-2.5 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_8.5rem]">
      <div className="flex min-w-0 items-baseline gap-2">
        {dorsal != null && <span className="stat-number w-6 shrink-0 text-right text-[16px] text-[var(--color-text-muted)]">{dorsal}</span>}
        <span className="truncate text-[14px] font-semibold text-[var(--color-ink)]">{nombre}</span>
      </div>
      <div className="col-span-2 row-start-2 md:col-span-1 md:row-start-auto">
        <div className="relative h-5 w-full" role="img" aria-label={`${nombre}: sus tiros a puerta van donde entran ${textoDeCadaDiez(fila.psxgMedio)}`}>
          <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-[var(--color-card-hover)]" />
          <div
            className="absolute left-0 top-1/2 h-2 -translate-y-1/2 rounded-full"
            style={{ width: pct(fila.psxgMedio), backgroundColor: tono === "igual" ? "#55555d" : COLOR_TONO[tono] }}
          />
          <div className="absolute top-1/2 h-4 w-[2px] -translate-y-1/2 bg-[var(--color-text-muted)]" style={{ left: pct(normal) }} />
        </div>
      </div>
      <div className="col-start-2 row-start-1 text-right md:col-start-auto md:row-start-auto">
        <span className="stat-number text-[20px] leading-none text-[var(--color-ink)]">{deCadaDiez(fila.psxgMedio)}</span>
        <span className="text-[12px] text-[var(--color-text-muted)]"> de cada 10</span>
        <div className="text-[11px] text-[var(--color-text-muted)]">{fila.tirosAPuerta} tiros a puerta</div>
      </div>
    </li>
  );
}

/** "Ataque": eficiencia, acierto por vía frente a la temporada, goles frente a
 * lo que dan los tiros y quién coloca bien el balón. Pura pintura del motor. */
export function SeccionAtaque({ ataque, jugadores }: { ataque: AtaqueFicha; jugadores: JugadoresRow[] }) {
  const { eficiencia, acierto, vias, sieteMetros, colocacion, normalColocacion, titular } = ataque;
  const cmpEfic = eficiencia.disponible
    ? comparacion(deCadaDiez(eficiencia.valor.valor), deCadaDiez(eficiencia.valor.normal), true)
    : null;
  const txtAcierto = acierto.disponible ? textoAcierto(acierto.valor.golesMenosXg) : null;
  const cmpAcierto = acierto.disponible ? comparacion(redondear(acierto.valor.golesMenosXg), redondear(acierto.valor.normal), true) : null;

  return (
    <section aria-labelledby="ficha-ataque">
      <h2 id="ficha-ataque" className={ETIQUETA_SECCION}>
        Ataque
      </h2>
      <div className="card-surface flex flex-col gap-5 p-4 md:p-6">
        <p className={TITULAR}>
          <SinCortarMarcadores texto={titular} />
        </p>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-8">
          {eficiencia.disponible && cmpEfic ? (
            <Cifra
              titulo="Goles por ataque"
              cifra={`${deCadaDiez(eficiencia.valor.valor)}`}
              tono={cmpEfic.tono}
              pie={
                <>
                  {eficiencia.valor.goles} goles en {eficiencia.valor.posesiones} ataques (tiros y pérdidas)
                </>
              }
            >
              <span className="text-[15px] font-semibold text-[var(--color-ink)]">de cada 10 ataques acaban en gol</span>
              <ChipTono tono={cmpEfic.tono}>{cmpEfic.tono === "igual" ? "como siempre" : `normal ${deCadaDiez(eficiencia.valor.normal)}`}</ChipTono>
            </Cifra>
          ) : (
            <SinDatos>Goles por ataque: {!eficiencia.disponible && eficiencia.motivo.toLowerCase()}.</SinDatos>
          )}

          {acierto.disponible && txtAcierto && cmpAcierto ? (
            <Cifra
              titulo="¿Tiramos mejor o peor de lo que nos dan las situaciones?"
              cifra={txtAcierto.valor}
              tono={txtAcierto.tono}
              pie={
                <>
                  Se compara cada tiro con lo que solemos marcar desde esa posición (pivote, extremo, fuera, contragolpe). Juego abierto, sin
                  7 metros.
                </>
              }
            >
              <span className="text-[15px] font-semibold text-[var(--color-ink)]">{txtAcierto.linea}</span>
              <ChipTono tono={cmpAcierto.tono}>{cmpAcierto.tono === "igual" ? "como siempre" : `normal ${conSigno(acierto.valor.normal)}`}</ChipTono>
            </Cifra>
          ) : (
            <SinDatos>Acierto: {!acierto.disponible && acierto.motivo.toLowerCase()}.</SinDatos>
          )}
        </div>

        <div className="flex flex-col gap-2 border-t border-[var(--color-border)] pt-4">
          <h4 className={SUBTITULO}>Acierto por vía</h4>
          <Leyenda />
          {vias.length === 0 ? (
            <SinDatos>Sin tiros con la posición registrada.</SinDatos>
          ) : (
            <ul className="divide-y divide-[var(--color-border)]">
              {vias.map((f) => (
                <FilaAcierto key={f.via} fila={f} />
              ))}
            </ul>
          )}
          {sieteMetros && (
            <ul className="mt-1 border-t border-dashed border-[var(--color-border)]">
              <FilaAcierto fila={sieteMetros} />
            </ul>
          )}
        </div>

        <div className="flex flex-col gap-2 border-t border-[var(--color-border)] pt-4">
          <h4 className={SUBTITULO}>Quién coloca bien el balón</h4>
          <p className="text-[13px] leading-snug text-[var(--color-text-muted)]">
            A qué zonas de la portería van sus tiros a puerta: cuanto más alto, más difícil para el portero. La raya marca lo normal del equipo (
            {textoDeCadaDiez(normalColocacion)}).
          </p>
          {colocacion.length === 0 ? (
            <SinDatos>Nadie llegó a 3 tiros a puerta con la zona registrada.</SinDatos>
          ) : (
            <ul className="divide-y divide-[var(--color-border)]">
              {colocacion.map((f) => (
                <FilaColocar key={f.jugadorId ?? "sin"} fila={f} normal={normalColocacion} jugadores={jugadores} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
