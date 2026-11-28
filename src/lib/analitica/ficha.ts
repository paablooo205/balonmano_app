/** Analítica de la ficha técnica (post-partido): "Desarrollo del partido" y
 * "Ataque". Solo compone el motor (analizarPartido + probabilidad + certeza);
 * la redacción vive en `textos.ts` y la pintura en components/partido/ficha. */
import { marcadorNumerico, normalizarEventos } from "@/lib/partidoStats";
import type { EventosRow, PartidosRow } from "@/types/database";
import { certeza, type Certeza } from "./claves";
import { analizarConsecuencias, type AnalisisConsecuencias } from "./consecuencias";
import { resumenMarcador, resumenSanciones, type ResumenMarcador, type ResumenSanciones } from "./marcador";
import { impactoJugadores, porteriasFicha, type FilaImpacto, type PorteriasFicha } from "./fichaDetalle";
import { MIN_TIROS_COLOCACION } from "./constantes";
import { analizarPartido, type AnalisisPartido, type ContextoTemporada, type Modelos } from "./index";
import type { Descomposicion } from "./factores";
import { tiemposJugados, type TiempoJugado } from "./tiempo";
import { intervalosExclusion, type IntervaloExclusion } from "./numericas";
import { SIN_FUERA_RIVAL } from "./posesiones";
import { calcularProbabilidad, elegirMomentoClave, type ResultadoProbabilidad } from "./probabilidad";
import type { EfectoTiempoMuerto, Parcial, Sequia } from "./rachas";
import { comparacion, deCadaDiez, titularAtaque, titularDesarrollo, VIAS, type TonoComparacion, type ViaAtaque } from "./textos";
import { disponible, noDisponible, type Equipo, type Metrica } from "./tipos";
import { esTiroPropio } from "./tiro";
import { tipoLanzamiento } from "./xg";

const SIN_SEGUNDO = "Este partido no tiene el segundo exacto de cada acción";
export const SIN_RESULTADO_COMPLETO = "Las acciones registradas no suman el resultado oficial: faltan acciones por registrar";
export const SIN_GOLES = "Sin goles registrados";

/** El resultado del partido: el oficial (`partido.resultado`) si está escrito;
 * si no, lo que suman las acciones. Si no cuadran, `discrepancia` dice por
 * qué lo que depende del resultado no se cuenta. */
export type ResultadoFicha = {
  favor: number;
  contra: number;
  registrado: { favor: number; contra: number };
  discrepancia: string | null;
  /** Ni resultado escrito ni ningún gol registrado: no hay marcador que enseñar (nunca un 0-0 inventado). */
  sinGoles: boolean;
};

export type FilaVia = {
  via: ViaAtaque | "7m";
  tiros: number;
  goles: number;
  /** Acierto de temporada (modelo de la temporada sin este partido). */
  normal: number;
  tono: TonoComparacion;
  /** Solo si el tono no es "igual": ¿la diferencia es clara o hay que vigilarla? */
  certeza: Certeza | null;
};

export type FilaColocacion = { jugadorId: string | null; tirosAPuerta: number; psxgMedio: number };

export type DesarrolloFicha = {
  duracionTotalSeg: number;
  probabilidad: Metrica<ResultadoProbabilidad>;
  exclusiones: IntervaloExclusion[];
  tiemposMuertos: { equipo: Equipo; segundo: number }[];
  parciales: Metrica<Parcial[]>;
  sequias: Metrica<Sequia[]>;
  efectoTiemposMuertos: Metrica<EfectoTiempoMuerto[]>;
  titular: string | null;
};

export type AtaqueFicha = {
  eficiencia: Metrica<{ valor: number; normal: number; goles: number; posesiones: number }>;
  vias: FilaVia[];
  sieteMetros: FilaVia | null;
  acierto: Metrica<{ golesMenosXg: number; normal: number; tiros: number }>;
  colocacion: FilaColocacion[];
  /** Media de la temporada (dónde suelen ir nuestros tiros a puerta). */
  normalColocacion: number;
  titular: string;
};

export type AnalisisFicha = {
  /** Goles que suman las acciones registradas. */
  golesFavor: number;
  golesContra: number;
  resultado: ResultadoFicha;
  desarrollo: DesarrolloFicha;
  ataque: AtaqueFicha;
  /** Qué supuso cada acción (pérdidas, robos, paradas, fallos, exclusiones, 7 m). */
  consecuencias: Metrica<AnalisisConsecuencias>;
  porterias: PorteriasFicha;
  jugadores: FilaImpacto[];
  marcador: Metrica<ResumenMarcador>;
  /** Qué decidió el partido: goles de cada factor frente a un partido normal nuestro. */
  factores: Descomposicion;
  sanciones: ResumenSanciones;
  /** Para el panel de cada jugador: pista (+/−, con/sin) y modelos de la temporada. */
  pista: AnalisisPartido["pista"];
  modelos: Modelos;
  /** Tiempo jugado exacto de cada jugador (o el motivo si no hay registro de cambios). */
  tiempos: Metrica<Map<string, TiempoJugado>>;
  /** Nuestros tiros (7 m ya normalizados), de este partido y de los demás:
   * "¿Cómo tiramos?" los cuenta con `reporteTiro`, también filtrados por jugador. */
  tiro: { partido: EventosRow[]; temporada: EventosRow[] };
};

/** Una fila de acierto frente a la temporada, con tono y certeza. */
export function filaVia(via: FilaVia["via"], goles: number, tiros: number, normal: number): FilaVia {
  const tono = tiros > 0 ? comparacion(deCadaDiez(goles / tiros), deCadaDiez(normal), true).tono : "igual";
  return { via, tiros, goles, normal, tono, certeza: tono === "igual" ? null : certeza(goles, tiros, normal) };
}

export function analizarFicha(partido: PartidosRow, eventosPartido: EventosRow[], contexto: ContextoTemporada): AnalisisFicha {
  const eventos = normalizarEventos(eventosPartido);
  const a = analizarPartido(partido, eventos, contexto);
  const duracionTotalSeg = partido.duracion_parte_min * 2 * 60;
  const exclusiones = intervalosExclusion(eventos, duracionTotalSeg);
  const parciales = a.parciales.disponible ? a.parciales.valor : [];
  const { golesFavor, golesContra } = a.posesiones.conteo;
  // `marcadorNumerico` sin eventos lee el resultado escrito a mano.
  const oficial = marcadorNumerico(partido, []);
  const sinGoles = !oficial && golesFavor + golesContra === 0;
  const cuadra = !sinGoles && (!oficial || (oficial.favor === golesFavor && oficial.contra === golesContra));
  const resultado: ResultadoFicha = {
    favor: oficial?.favor ?? golesFavor,
    contra: oficial?.contra ?? golesContra,
    registrado: { favor: golesFavor, contra: golesContra },
    discrepancia: sinGoles ? SIN_GOLES : cuadra ? null : SIN_RESULTADO_COMPLETO,
    sinGoles,
  };

  const probabilidadBruta: Metrica<ResultadoProbabilidad> = !a.calidad.tieneSegundo
    ? noDisponible(SIN_SEGUNDO)
    : !a.calidad.tieneTirosRivalFuera
      ? noDisponible(SIN_FUERA_RIVAL)
      : duracionTotalSeg <= 0
        ? noDisponible("Duración de la parte desconocida")
        : disponible(
            calcularProbabilidad({
              partidoId: partido.id,
              eventos,
              segundoAhora: duracionTotalSeg,
              params: {
                duracionTotalSeg,
                refAtaque: a.referencias.eficienciaAtaque.valor,
                refDefensa: a.referencias.eficienciaDefensa.valor,
                refRitmo: a.referencias.ritmo.valor,
              },
              exclusiones,
              parciales,
            }),
          );

  // Partido terminado: el momento clave es el que va en el sentido del resultado
  // (en una derrota, dónde se perdió). Empate: el mayor salto, sea cual sea.
  const sentido = resultado.favor > resultado.contra ? 1 : resultado.favor < resultado.contra ? -1 : undefined;
  const probabilidad: Metrica<ResultadoProbabilidad> =
    probabilidadBruta.disponible && sentido
      ? disponible({ ...probabilidadBruta.valor, momentoClave: elegirMomentoClave(probabilidadBruta.valor.serie, eventos, parciales, sentido) })
      : probabilidadBruta;

  const desarrollo: DesarrolloFicha = {
    duracionTotalSeg,
    probabilidad,
    exclusiones,
    tiemposMuertos: eventos
      .filter((e) => e.tipo === "tiempo_muerto" && e.segundo != null)
      .map((e) => ({ equipo: e.equipo_origen, segundo: e.segundo! })),
    parciales: a.parciales,
    sequias: a.sequias,
    efectoTiemposMuertos: a.tiemposMuertos,
    // El titular cuenta el resultado: con acciones que no lo suman, no se dice.
    titular: a.calidad.tieneSegundo && cuadra
      ? titularDesarrollo({
          golesFavor,
          golesContra,
          momento: probabilidad.disponible ? probabilidad.valor.momentoClave : null,
          parciales,
        })
      : null,
  };

  const tirosPropios = eventos.filter((e) => e.tipo === "tiro" && e.equipo_origen === "propio");
  const contar = (tipo: FilaVia["via"]) => {
    const tiros = tirosPropios.filter((e) => tipoLanzamiento(e) === tipo);
    return { tiros: tiros.length, goles: tiros.filter((e) => e.resultado === "gol").length };
  };
  const vias = VIAS.map((via) => {
    const { tiros, goles } = contar(via);
    return filaVia(via, goles, tiros, a.modelos.xg[via]);
  }).filter((f) => f.tiros > 0);
  const siete = contar("7m");
  const sieteMetros = siete.tiros > 0 ? filaVia("7m", siete.goles, siete.tiros, a.modelos.xg["7m"]) : null;

  const eficiencia: AtaqueFicha["eficiencia"] = a.posesiones.eficienciaAtaque.disponible
    ? disponible({
        valor: a.posesiones.eficienciaAtaque.valor,
        normal: a.referencias.eficienciaAtaque.valor,
        goles: golesFavor,
        posesiones: a.posesiones.conteo.posesionesPropias,
      })
    : noDisponible(a.posesiones.eficienciaAtaque.motivo);

  const juego = a.xg.juegoAbierto;
  const acierto: AtaqueFicha["acierto"] =
    juego.tiros > 0
      ? disponible({ golesMenosXg: juego.golesMenosXg, normal: a.referencias.golesMenosXgJuego.valor, tiros: juego.tiros })
      : noDisponible("Sin tiros en juego abierto");

  const colocacion = a.colocacion
    .filter((c) => c.tirosAPuerta >= MIN_TIROS_COLOCACION)
    .sort((x, y) => y.psxgMedio - x.psxgMedio || y.tirosAPuerta - x.tirosAPuerta);

  const consecuencias = analizarConsecuencias(partido, eventos, contexto);
  const eventosOtros = contexto.partidos
    .filter((p) => p.id !== partido.id)
    .flatMap((p) => normalizarEventos(contexto.eventosPorPartido.get(p.id) ?? []));
  const porterias = porteriasFicha(eventos, a, eventosOtros);

  return {
    golesFavor,
    golesContra,
    resultado,
    consecuencias,
    porterias,
    marcador: resumenMarcador(partido, eventos),
    factores: a.factores,
    pista: a.pista,
    modelos: a.modelos,
    tiempos: tiemposJugados(partido, eventos),
    sanciones: resumenSanciones(partido, eventos),
    tiro: { partido: eventos.filter(esTiroPropio), temporada: eventosOtros.filter(esTiroPropio) },
    jugadores: impactoJugadores(eventos, a, consecuencias, porterias.porteros, eventosOtros),
    desarrollo,
    ataque: {
      eficiencia,
      vias,
      sieteMetros,
      acierto,
      colocacion,
      normalColocacion: a.modelos.psxgPropio.base,
      titular: titularAtaque({ vias, eficiencia }),
    },
  };
}
