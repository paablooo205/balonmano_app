/** "Cómo fue el marcador" y "Sanciones" de la ficha: la diferencia de goles
 * a lo largo del partido y cada sanción en su minuto. Sin redacción. */
import { normalizarEventos } from "@/lib/partidoStats";
import type { EventosRow, PartidosRow } from "@/types/database";
import { calidadDatos } from "./calidad";
import { exclusionesConParcial, type ExclusionParcial } from "./consecuencias";
import { EXCLUSIONES_AVISO } from "./constantes";
import { disponible, noDisponible, type Equipo, type Metrica } from "./tipos";

const SIN_SEGUNDO = "Este partido no tiene el segundo exacto de cada acción";
const orden = (a: EventosRow, b: EventosRow) => a.segundo! - b.segundo! || a.creado_en.localeCompare(b.creado_en);

/** Marcador tras cada gol (el primer punto es el 0-0 del segundo 0). */
export type PuntoMarcador = { segundo: number; favor: number; contra: number; dif: number };
export type Extremo = { dif: number; segundo: number };

export type ResumenMarcador = {
  serie: PuntoMarcador[];
  duracionSeg: number;
  /** Segundos con ventaja, con desventaja y en empate. */
  delante: number;
  detras: number;
  empate: number;
  /** Mayor ventaja y mayor desventaja (dif 0 si nunca la hubo); la primera vez que se alcanzó. */
  maxVentaja: Extremo;
  maxDesventaja: Extremo;
  final: { favor: number; contra: number };
};

export function resumenMarcador(partido: PartidosRow, eventosPartido: EventosRow[]): Metrica<ResumenMarcador> {
  const eventos = normalizarEventos(eventosPartido);
  if (!calidadDatos(partido, eventos).tieneSegundo) return noDisponible(SIN_SEGUNDO);
  const duracionSeg = partido.duracion_parte_min * 2 * 60;
  const goles = eventos.filter((e) => e.tipo === "tiro" && e.resultado === "gol" && e.segundo != null).sort(orden);
  const serie: PuntoMarcador[] = [{ segundo: 0, favor: 0, contra: 0, dif: 0 }];
  for (const g of goles) {
    const u = serie[serie.length - 1];
    const favor = u.favor + (g.equipo_origen === "propio" ? 1 : 0);
    const contra = u.contra + (g.equipo_origen === "rival" ? 1 : 0);
    serie.push({ segundo: Math.min(g.segundo!, duracionSeg), favor, contra, dif: favor - contra });
  }
  let delante = 0, detras = 0, empate = 0;
  let maxVentaja: Extremo = { dif: 0, segundo: 0 };
  let maxDesventaja: Extremo = { dif: 0, segundo: 0 };
  serie.forEach((p, i) => {
    const hasta = i + 1 < serie.length ? serie[i + 1].segundo : duracionSeg;
    const tramo = Math.max(0, hasta - p.segundo);
    if (p.dif > 0) delante += tramo;
    else if (p.dif < 0) detras += tramo;
    else empate += tramo;
    if (p.dif > maxVentaja.dif) maxVentaja = { dif: p.dif, segundo: p.segundo };
    if (p.dif < maxDesventaja.dif) maxDesventaja = { dif: p.dif, segundo: p.segundo };
  });
  const u = serie[serie.length - 1];
  return disponible({ serie, duracionSeg, delante, detras, empate, maxVentaja, maxDesventaja, final: { favor: u.favor, contra: u.contra } });
}

/** Marcador en un segundo dado (para la lectura al pasar el dedo). */
export function marcadorEn(serie: PuntoMarcador[], segundo: number): PuntoMarcador {
  let r = serie[0];
  for (const p of serie) if (p.segundo <= segundo) r = p;
  return r;
}

/* ── Sanciones ─────────────────────────────────────────────────────────── */

export type TipoSancion = "exclusion" | "amarilla" | "azul" | "roja";

export type Sancion = {
  eventoId: string;
  equipo: Equipo;
  tipo: TipoSancion;
  segundo: number;
  /** A quién se le atribuye (null: rival sin jugador o sanción al banquillo). */
  jugadorId: string | null;
  /** En una sanción al banquillo: quién cumple los 2' en pista. */
  cumple: string | null;
  oficial: 1 | 2 | null;
  /** Exclusión o roja: los 2' con uno menos y el parcial en ellos. */
  dosMinutos: ExclusionParcial | null;
};

export type ResumenSanciones = {
  sanciones: Sancion[];
  /** Exclusiones (2' y rojas) de cada equipo y parcial total con uno menos / uno más. */
  propias: { exclusiones: number; tarjetas: number; favor: number; contra: number };
  rivales: { exclusiones: number; tarjetas: number; favor: number; contra: number };
  /** Jugadores nuestros con EXCLUSIONES_AVISO o más exclusiones personales. */
  avisos: { jugadorId: string; exclusiones: number }[];
  /** Sanciones sin segundo (no se pueden situar en el tiempo). */
  sinMinuto: number;
  /** Exclusiones (2′ y rojas) sin segundo de cada equipo: cuentan, pero sin parcial. */
  exclusionesSinMinuto: { propio: number; rival: number };
  /** ¿Se apuntaban las exclusiones del rival en este partido? Si no, que no
   * tenga ninguna no significa que no las hubiera. */
  exclusionesRivalRegistradas: boolean;
};

export function resumenSanciones(partido: PartidosRow, eventosPartido: EventosRow[]): ResumenSanciones {
  const eventos = normalizarEventos(eventosPartido);
  const duracionSeg = partido.duracion_parte_min * 2 * 60;
  const dos = exclusionesConParcial(eventos, duracionSeg);
  const esSancion = (e: EventosRow) => e.tipo === "exclusion" || (e.tipo === "tarjeta" && e.color_tarjeta != null);
  const conMinuto = eventos.filter((e) => esSancion(e) && e.segundo != null).sort(orden);
  const sanciones: Sancion[] = conMinuto.map((e) => {
    const tipo: TipoSancion = e.tipo === "exclusion" ? "exclusion" : e.color_tarjeta!;
    const oficial = e.oficial != null ? e.oficial : null;
    const conDos = tipo === "exclusion" || tipo === "roja";
    return {
      eventoId: e.id,
      equipo: e.equipo_origen,
      tipo,
      segundo: e.segundo!,
      jugadorId: oficial == null && e.equipo_origen === "propio" ? e.jugador_id : null,
      cumple: oficial != null ? e.jugador_id : null,
      oficial,
      // Por evento: dos exclusiones en el mismo segundo tienen cada una su ventana.
      dosMinutos: conDos ? (dos.find((x) => x.eventoId === e.id) ?? null) : null,
    };
  });
  const lado = (equipo: Equipo) => {
    const xs = sanciones.filter((s) => s.equipo === equipo);
    const conDos = xs.filter((s) => s.dosMinutos);
    return {
      exclusiones: conDos.length,
      tarjetas: xs.length - xs.filter((s) => s.tipo === "exclusion").length,
      favor: conDos.reduce((n, s) => n + s.dosMinutos!.golesFavor, 0),
      contra: conDos.reduce((n, s) => n + s.dosMinutos!.golesContra, 0),
    };
  };
  const porJugador = new Map<string, number>();
  for (const s of sanciones) if (s.equipo === "propio" && s.tipo === "exclusion" && s.jugadorId) porJugador.set(s.jugadorId, (porJugador.get(s.jugadorId) ?? 0) + 1);
  return {
    sanciones,
    propias: lado("propio"),
    rivales: lado("rival"),
    avisos: [...porJugador].filter(([, n]) => n >= EXCLUSIONES_AVISO).map(([jugadorId, exclusiones]) => ({ jugadorId, exclusiones })),
    sinMinuto: eventos.filter((e) => esSancion(e) && e.segundo == null).length,
    exclusionesSinMinuto: {
      propio: eventos.filter((e) => e.segundo == null && e.equipo_origen === "propio" && (e.tipo === "exclusion" || (e.tipo === "tarjeta" && e.color_tarjeta === "roja"))).length,
      rival: eventos.filter((e) => e.segundo == null && e.equipo_origen === "rival" && (e.tipo === "exclusion" || (e.tipo === "tarjeta" && e.color_tarjeta === "roja"))).length,
    },
    exclusionesRivalRegistradas: calidadDatos(partido, eventos).tieneExclusionesRival,
  };
}
