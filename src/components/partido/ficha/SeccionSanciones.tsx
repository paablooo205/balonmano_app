import { TriangleAlert } from "lucide-react";
import type { ResumenSanciones, Sancion } from "@/lib/analitica/marcador";
import { marcador, minutoDe, titularSanciones, tonoMarcador } from "@/lib/analitica/textos";
import type { JugadoresRow } from "@/types/database";
import { COLOR_TONO, ETIQUETA_SECCION, TITULAR } from "./estilo";
import { anchoTexto, useAncho } from "./medidas";
import { ChipEquipo, MARCA, useEquipos } from "./equipos";
import { nombresDe, type Nombres } from "./nombres";
import { SinCortarMarcadores } from "./Piezas";

const CARRIL = 26;
const FRANJA = 14;
const ICONO = { exclusion: 20, amarilla: 11, azul: 11, roja: 11 } as const;
const COLOR_TARJETA = { amarilla: "#f0c419", azul: "#3d8ad6", roja: "var(--color-accent)" } as const;
const NOMBRE_TIPO = { exclusion: "2 minutos", amarilla: "amarilla", azul: "azul", roja: "roja" } as const;

/** El propio icono es la etiqueta: tarjeta del color, o "2′" para la exclusión. */
function Icono({ tipo }: { tipo: Sancion["tipo"] }) {
  if (tipo === "exclusion") {
    return (
      <span
        aria-hidden
        className="stat-number flex h-[16px] w-[20px] shrink-0 items-center justify-center rounded-[3px] bg-[var(--color-ink)] text-[11px] leading-none text-white"
      >
        2′
      </span>
    );
  }
  return <span aria-hidden className="h-[15px] w-[11px] shrink-0 rounded-[2px] shadow-[0_1px_2px_rgba(0,0,0,.25)]" style={{ backgroundColor: COLOR_TARJETA[tipo] }} />;
}

function textoDe(s: Sancion, nombres: Nombres): { quien: string; parcial: string | null } {
  const min = `${minutoDe(s.segundo)}'`;
  let quien: string;
  if (s.equipo === "rival") quien = min;
  else if (s.oficial != null) quien = `banquillo (cumple ${nombres.nombre(s.cumple) || "?"}) ${min}`;
  else quien = `${nombres.nombre(s.jugadorId) || "sin asignar"} ${min}`;
  const parcial = s.dosMinutos ? marcador(s.dosMinutos.golesFavor, s.dosMinutos.golesContra) : null;
  return { quien, parcial };
}

type Colocada = { s: Sancion; quien: string; parcial: string | null; x: number; izq: number; carril: number };

/** Reparte las marcas en carriles para que ningún rótulo pise a otro. */
function colocar(lista: Sancion[], nombres: Nombres, xDe: (s: number) => number, W: number): { items: Colocada[]; carriles: number } {
  const finCarril: number[] = [];
  const items = lista.map((s) => {
    const t = textoDe(s, nombres);
    const w = ICONO[s.tipo] + 5 + anchoTexto(t.quien) + (t.parcial ? 6 + anchoTexto(` ${t.parcial}`) : 0);
    const x = xDe(s.segundo);
    const izq = Math.max(0, Math.min(x - ICONO[s.tipo] / 2, W - w));
    let carril = finCarril.findIndex((fin) => fin + 8 <= izq);
    if (carril < 0) carril = finCarril.push(0) - 1;
    finCarril[carril] = izq + w;
    return { s, ...t, x, izq, carril };
  });
  return { items, carriles: Math.max(1, finCarril.length) };
}

function Marca({ c, arriba, base, eje }: { c: Colocada; arriba: boolean; base: number; eje: number }) {
  const top = arriba ? base - (c.carril + 1) * CARRIL : base + c.carril * CARRIL + 4;
  const tono = c.s.dosMinutos ? tonoMarcador(c.s.dosMinutos.golesFavor, c.s.dosMinutos.golesContra) : "igual";
  const etiqueta = `${c.s.equipo === "propio" ? "Nuestra" : "Suya"}: ${NOMBRE_TIPO[c.s.tipo]}, ${c.quien}${c.parcial ? `, parcial ${c.parcial}` : ""}`;
  return (
    <>
      {/* Hilo de la marca hasta la línea del partido. */}
      <span
        aria-hidden
        className="absolute w-px bg-[#cfcac2]"
        style={arriba ? { left: c.x, top: top + 18, height: eje - (top + 18) } : { left: c.x, top: eje, height: top - eje + 2 }}
      />
      <span
        role="img"
        aria-label={etiqueta}
        title={etiqueta}
        className="absolute flex items-center gap-[5px] whitespace-nowrap text-[12px] font-semibold leading-none text-[var(--color-ink)]"
        style={{ left: c.izq, top, height: 20 }}
      >
        <Icono tipo={c.s.tipo} />
        <span style={{ color: c.s.equipo === "propio" ? "var(--color-ink)" : "#55555d" }}>{c.quien}</span>
        {c.parcial && (
          <span className="stat-number text-[15px]" style={{ color: tono === "igual" ? "var(--color-text-muted)" : COLOR_TONO[tono] }}>
            {c.parcial}
          </span>
        )}
      </span>
    </>
  );
}

function Linea({ r, duracionSeg, nombres }: { r: ResumenSanciones; duracionSeg: number; nombres: Nombres }) {
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const W = ancho ?? 0;
  const xDe = (s: number) => (Math.min(s, duracionSeg) / duracionSeg) * W;
  const nuestras = colocar(r.sanciones.filter((s) => s.equipo === "propio"), nombres, xDe, W);
  const suyas = colocar(r.sanciones.filter((s) => s.equipo === "rival"), nombres, xDe, W);
  const cabecera = 20;
  const base = cabecera + nuestras.carriles * CARRIL + 6;
  const alto = base + FRANJA * 2 + suyas.carriles * CARRIL + cabecera + 22;
  const ejeY = base + FRANJA;
  const parte = duracionSeg / 2;
  const marcas = [0, duracionSeg / 4, parte, (3 * duracionSeg) / 4, duracionSeg];
  return (
    <div ref={ref} className="relative w-full" style={{ height: alto }}>
      {W > 120 && (
        <>
          {/* Carril de cada equipo con su chip: el nuestro arriba, el rival abajo. */}
          <span aria-hidden className="absolute left-0 right-0 rounded-[8px] bg-[rgba(17,17,20,0.035)]" style={{ top: 0, height: ejeY - 2 }} />
          <span className="absolute left-0 top-0">
            <ChipEquipo equipo="propio" largo />
          </span>
          <span className="absolute left-0 flex max-w-full items-center gap-1.5" style={{ top: alto - 22 - cabecera + 2 }}>
            <ChipEquipo equipo="rival" largo />
            {/* Partido antiguo: su carril vacío no significa "sin exclusiones". */}
            {!r.exclusionesRivalRegistradas && <span className="truncate text-[11px] text-[var(--color-text-muted)]">sus exclusiones no se registraban</span>}
          </span>
          <span aria-hidden className="absolute border-l border-dashed border-[#b9b4ab]" style={{ left: xDe(parte), top: 14, height: alto - 36 }} />
          <span aria-hidden className="absolute left-0 right-0 h-[2px] rounded-full bg-[var(--color-ink)]" style={{ top: ejeY - 1 }} />
          {/* Franjas de los 2′ con uno menos (arriba) y con uno más (abajo). */}
          {r.sanciones
            .filter((s) => s.dosMinutos)
            .map((s, i) => (
              <span
                key={`f${i}`}
                aria-hidden
                className="absolute h-[9px] rounded-[2px]"
                style={{
                  left: xDe(s.dosMinutos!.segundo),
                  width: Math.max(4, xDe(s.dosMinutos!.fin) - xDe(s.dosMinutos!.segundo)),
                  top: s.equipo === "propio" ? ejeY - 11 : ejeY + 2,
                  ...(s.equipo === "propio" ? { backgroundColor: "rgba(17, 17, 20, 0.28)" } : { backgroundImage: MARCA.rival.rayado, boxShadow: "inset 0 0 0 1px rgba(138,138,146,.5)" }),
                }}
              />
            ))}
          {nuestras.items.map((c, i) => (
            <Marca key={`n${i}`} c={c} arriba base={base - 4} eje={ejeY} />
          ))}
          {suyas.items.map((c, i) => (
            <Marca key={`s${i}`} c={c} arriba={false} base={ejeY + FRANJA} eje={ejeY} />
          ))}
          {marcas.map((s, i) => (
            <span
              key={s}
              className="absolute bottom-0 whitespace-nowrap text-[11px] text-[var(--color-text-muted)]"
              style={i === 0 ? { left: 0 } : i === marcas.length - 1 ? { right: 0 } : { left: xDe(s), transform: "translateX(-50%)" }}
            >
              {s === parte ? `${Math.round(s / 60)}' descanso` : `${Math.round(s / 60)}'`}
            </span>
          ))}
        </>
      )}
    </div>
  );
}

/** "¿Qué nos costaron las sanciones?" (sustituye a MarcadorSanciones en la ficha del cuerpo técnico). */
export function SeccionSanciones({ sanciones: r, jugadores, duracionSeg }: { sanciones: ResumenSanciones; jugadores: JugadoresRow[]; duracionSeg: number }) {
  const nombres = nombresDe(jugadores);
  const equipos = useEquipos();
  return (
    <section aria-labelledby="ficha-sanciones" className="scroll-mt-4">
      <h2 id="ficha-sanciones" tabIndex={-1} className={ETIQUETA_SECCION}>
        ¿Qué nos costaron las sanciones?
      </h2>
      <div className="card-surface flex flex-col gap-4 p-4 md:p-6">
        <p className={TITULAR}>
          <SinCortarMarcadores texto={titularSanciones(r, equipos)} />
        </p>
        {r.sanciones.length > 0 && (
          <>
            <p className="-mt-1 text-[13px] leading-snug text-[var(--color-text-muted)]">
              Cada sanción en su minuto; junto a cada exclusión, cómo fue el marcador en esos 2 minutos.
            </p>
            <Linea r={r} duracionSeg={duracionSeg} nombres={nombres} />
          </>
        )}
        {r.avisos.map((a) => (
          <p key={a.jugadorId} className="flex items-start gap-2 text-[13px] font-semibold leading-snug text-[#8a5d00]">
            <TriangleAlert size={16} aria-hidden className="mt-[1px] shrink-0" />
            {nombres.nombre(a.jugadorId) || "Un jugador"} acabó con {a.exclusiones} exclusiones: a una de la descalificación.
          </p>
        ))}
        {r.sinMinuto > 0 && (
          <p className="text-[12px] text-[var(--color-text-muted)]">
            {r.sinMinuto} {r.sinMinuto === 1 ? "sanción no tiene" : "sanciones no tienen"} minuto apuntado y no aparece{r.sinMinuto === 1 ? "" : "n"} en la línea.
          </p>
        )}
      </div>
    </section>
  );
}
