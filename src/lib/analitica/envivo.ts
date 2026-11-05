import { exclusionesActivas, jugadoresEnPista, normalizarEventos, tiemposMuertosRestantes } from "@/lib/partidoStats";
import type { EventosRow, PartidosRow } from "@/types/database";
import { calcularClaves, type Clave } from "./claves";
import type { Descomposicion } from "./factores";
import { analizarPartido, type ContextoTemporada } from "./index";
import { intervalosExclusion, type IntervaloExclusion, type ResumenNumericas } from "./numericas";
import { intervalosEnPista, plusMinus } from "./pista";
import { SIN_FUERA_RIVAL } from "./posesiones";
import { calcularProbabilidad, type CacheProbabilidad, type ResultadoProbabilidad } from "./probabilidad";
import { efectoTiemposMuertos } from "./rachas";
import { disponible, noDisponible, type Equipo, type Metrica } from "./tipos";

export type JugadorEnVivo = { id: string; nombre: string; dorsal: number | null; puesto: string | null };
export type IndicadorTasa = { valor: number; normal: number };
export type EnPistaFila = { jugadorId: string; golesFavor: number; golesContra: number; segundos: number };
export type AnalisisEnVivo = {
  segundoAhora: number;
  duracionTotalSeg: number;
  probabilidad: Metrica<ResultadoProbabilidad>;
  ataque: Metrica<IndicadorTasa>;
  defensa: Metrica<IndicadorTasa>;
  porteria: Metrica<{ evitados: number; porteroId: string | null }>;
  factores: Descomposicion;
  claves: Clave[];
  numericas: Metrica<ResumenNumericas>;
  enPista: Metrica<EnPistaFila[]>;
  exclusiones: IntervaloExclusion[];
  tiemposMuertos: { equipo: Equipo; segundo: number }[];
};

export const SIN_PISTA = "Activa la pista y el banquillo para verlo";
const SIN_SEGUNDO = "Este partido no tiene el segundo exacto de cada acción";

function indicador(m: Metrica<number>, normal: number): Metrica<IndicadorTasa> {
  return m.disponible ? disponible({ valor: m.valor, normal }) : noDisponible(m.motivo);
}

/** Lo que aporta la temporada a las claves: efecto de nuestros TM y dónde
 * suelen marcarnos (suavizado de Laplace para zonas sin goles). */
function extrasTemporada(partido: PartidosRow, contexto: ContextoTemporada) {
  const despues: number[] = [];
  const porZona = new Map<number, number>();
  let totalZonas = 0;
  for (const p of contexto.partidos) {
    if (p.id === partido.id) continue;
    const eventos = normalizarEventos(contexto.eventosPorPartido.get(p.id) ?? []);
    for (const tm of efectoTiemposMuertos(eventos)) if (tm.equipo === "propio") despues.push(tm.despues);
    for (const e of eventos) {
      if (e.tipo === "tiro" && e.equipo_origen === "rival" && e.resultado === "gol" && !e.es_penalti && e.zona != null) {
        porZona.set(e.zona, (porZona.get(e.zona) ?? 0) + 1);
        totalZonas++;
      }
    }
  }
  const repartoZonasRival: Record<number, number> = {};
  for (let z = 1; z <= 9; z++) repartoZonasRival[z] = ((porZona.get(z) ?? 0) + 1) / (totalZonas + 9);
  return {
    efectoTmTemporada: { n: despues.length, media: despues.length > 0 ? despues.reduce((s, x) => s + x, 0) / despues.length : 0 },
    repartoZonasRival,
  };
}

/** Análisis del partido en curso hasta `segundoAhora` (spec 2a §7): motor de
 * la fase 1 recortado al tiempo jugado + probabilidad de ganar + claves. */
export function analizarEnVivo(
  partido: PartidosRow,
  eventosPartido: EventosRow[],
  contexto: ContextoTemporada,
  segundoAhora: number,
  jugadores: JugadorEnVivo[],
  cache?: CacheProbabilidad,
): AnalisisEnVivo {
  const eventos = normalizarEventos(eventosPartido);
  const duracionTotalSeg = partido.duracion_parte_min * 2 * 60;
  const ahora = Math.max(0, Math.min(Math.floor(segundoAhora), duracionTotalSeg));
  const a = analizarPartido(partido, eventos, contexto, { hastaSegundo: ahora });
  const jsonb = partido.estadisticas.eventos ?? [];
  const exclusiones = intervalosExclusion(eventos, duracionTotalSeg);
  const parciales = a.parciales.disponible ? a.parciales.valor : [];
  // Sin ninguna acción aún no hay segundos que medir, pero tampoco nada que falte.
  const conSegundo = eventos.length === 0 || a.calidad.tieneSegundo;

  const probabilidad: Metrica<ResultadoProbabilidad> = !a.calidad.tieneTirosRivalFuera
    ? noDisponible(SIN_FUERA_RIVAL)
    : !conSegundo
      ? noDisponible(SIN_SEGUNDO)
      : disponible(
          calcularProbabilidad({
            partidoId: partido.id,
            eventos,
            segundoAhora: ahora,
            params: {
              duracionTotalSeg,
              refAtaque: a.referencias.eficienciaAtaque.valor,
              refDefensa: a.referencias.eficienciaDefensa.valor,
              refRitmo: a.referencias.ritmo.valor,
            },
            exclusiones,
            parciales,
            cache,
          }),
        );

  const conTiros = a.porteros.filter((p) => p.tirosAPuerta > 0);
  const porteria: AnalisisEnVivo["porteria"] =
    conTiros.length === 0
      ? noDisponible("Sin tiros a puerta del rival con zona")
      : disponible({
          evitados: conTiros.reduce((s, p) => s + p.evitados, 0),
          porteroId: [...conTiros].sort((x, y) => y.tirosAPuerta - x.tirosAPuerta)[0].porteroId,
        });

  const excluidosAhora = new Set(exclusionesActivas(eventos, ahora).map((x) => x.jugadorId));
  const enPistaAhora = [...jugadoresEnPista(jsonb)].filter((id) => !excluidosAhora.has(id));
  const intervalos = a.calidad.tienePista && conSegundo ? intervalosEnPista(jsonb, eventos, ahora) : null;

  let enPista: Metrica<EnPistaFila[]>;
  if (!a.calidad.tienePista) enPista = noDisponible(SIN_PISTA);
  else if (!intervalos) enPista = noDisponible(SIN_SEGUNDO);
  else {
    const pm = plusMinus(eventos, intervalos);
    enPista = disponible(
      enPistaAhora
        .map((id) => {
          const fila = pm.find((x) => x.jugadorId === id);
          return { jugadorId: id, golesFavor: fila?.golesFavor ?? 0, golesContra: fila?.golesContra ?? 0, segundos: fila?.segundos ?? 0 };
        })
        .sort((x, y) => y.segundos - x.segundos),
    );
  }

  const parte: 1 | 2 = ahora < partido.duracion_parte_min * 60 ? 1 : 2;
  const claves = calcularClaves({
    eventos,
    segundoAhora: ahora,
    jugadores,
    intervalos,
    enPistaAhora,
    refPctPerdidas: a.referencias.pctPerdidas.valor,
    refRitmo: a.referencias.ritmo.valor,
    tasaPorTipo: a.modelos.xg,
    porteros: a.porteros,
    numericas: a.numericas,
    parciales,
    tmRestantesPropios: tiemposMuertosRestantes(eventos, "propio", parte, partido.duracion_parte_min),
    ...extrasTemporada(partido, contexto),
  });

  return {
    segundoAhora: ahora,
    duracionTotalSeg,
    probabilidad,
    ataque: indicador(a.posesiones.eficienciaAtaque, a.referencias.eficienciaAtaque.valor),
    defensa: indicador(a.posesiones.eficienciaDefensa, a.referencias.eficienciaDefensa.valor),
    porteria,
    factores: a.factores,
    claves,
    numericas: a.numericas,
    enPista,
    exclusiones,
    tiemposMuertos: eventos
      .filter((e) => e.tipo === "tiempo_muerto" && e.segundo != null)
      .map((e) => ({ equipo: e.equipo_origen, segundo: e.segundo! })),
  };
}
