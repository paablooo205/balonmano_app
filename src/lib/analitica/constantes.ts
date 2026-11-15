/** Constantes del motor de analítica — todas aquí, documentadas (spec §4).
 * Cambiar un valor aquí es cambiar la definición de una métrica. */

/** Peso (en tiros) de la referencia en el estimador Beta-Binomial. */
export const K_PRIOR = 20;

/** Probabilidad de gol de referencia por tipo de lanzamiento (xG pre-tiro). */
export const XG_REFERENCIA = {
  "7m": 0.75,
  extremo: 0.5,
  pivote: 0.65,
  exterior: 0.4,
  contragolpe: 0.8,
  desconocido: 0.5,
} as const;

/** PSxG: tasa base si hay menos de PSXG_MIN_MUESTRA tiros a puerta. */
export const PSXG_BASE_DEFECTO = 0.65;
export const PSXG_MIN_MUESTRA = 30;

/** Referencias fijas mientras haya menos de N_MEZCLA_REFERENCIA partidos. */
export const REFERENCIA_FIJA = {
  eficienciaAtaque: 0.55,
  eficienciaDefensa: 0.55,
  pctPerdidas: 0.15,
  pctParadas: 0.33,
  ritmo: 55,
} as const;
export const N_MEZCLA_REFERENCIA = 3;

/** Duración de una exclusión: definida en `partidoStats` (que no depende del
 * motor) y re-exportada aquí para que el motor tenga todas sus constantes juntas. */
export { DURACION_EXCLUSION_SEG } from "@/lib/partidoStats";
/** Mínimo de segundos en igualdad y en inferioridad para calcular el coste por exclusión. */
export const MIN_SEG_ESTADO_COSTE = 60;
export const MIN_SEG_FORMACION = 300;
/** Segundos de referencia para normalizar el +/− "por 30 minutos". */
export const SEGUNDOS_REFERENCIA_POR30 = 1800;
/** Mínimo de eventos en la 2ª parte para evaluar si se amontonan en un mismo minuto. */
export const MIN_EVENTOS_SEGUNDA_PARTE_MINUTO = 10;
export const MIN_POSESIONES_CON_SIN = 10;
export const RACHA_MIN_GOLES = 3;
export const SEQUIA_MIN_SEG = 300;
export const VENTANA_TIEMPO_MUERTO_SEG = 300;
/** Ventana previa a un parcial en la que se buscan causas (exclusión, TM...). */
export const VENTANA_CONTEXTO_PARCIAL_SEG = 60;
export const UMBRAL_TIENE_SEGUNDO = 0.9;
/** Fracción máxima de eventos de la 2ª parte en un mismo minuto antes de
 * considerar el minuto no fiable (síntoma de reloj parado). */
export const MAX_FRACCION_MISMO_MINUTO = 0.3;

/** Día de despliegue de la captura ampliada (tiro rival fuera, 2' rival,
 * tiempo muerto). Desde esta fecha, que no haya un "fuera" rival significa
 * que no lo hubo, no que no se registrara. Fijar al desplegar la fase 1. */
export const FECHA_CAPTURA_AMPLIADA = "2026-11-05";

/** Un factor solo protagoniza el titular si mueve al menos este número de goles. */
export const UMBRAL_FACTOR_DOMINANTE = 0.5;

/* ── Fase 2a: analítica en vivo (spec 2026-11-05 §4-§5) ───────────────── */

/** Minutos "equivalentes" de la referencia de ritmo al estimar el ritmo restante. */
export const K_RITMO_MIN = 10;
/** Peso (en posesiones) de la referencia de eficiencia en las Beta de la simulación. */
export const K_EFIC = 20;
/** Cotas de la referencia de eficiencia (goles por posesión) antes de usarla en
 * las Beta: evitan parámetros 0 o 1 que dejan la Beta degenerada. */
export const MIN_EFIC_REF = 0.01;
export const MAX_EFIC_REF = 0.99;
/** Penalización de eficiencia en inferioridad (y bonus en superioridad). */
export const PENALIZ_INFERIORIDAD = 0.15;
/** Simulaciones por punto histórico de la serie y para el instante actual. */
export const N_SIM_SERIE = 2000;
export const N_SIM_ACTUAL = 5000;
/** Salto mínimo de probabilidad dentro de la ventana para marcar "momento clave". */
export const MIN_DELTA_MOMENTO = 0.15;
/** Ventana (en puntos de la serie, uno por minuto) del momento clave: cada
 * punto se compara con el de VENTANA_MOMENTO_MIN puntos antes. Con puntos
 * consecutivos, un paso suelto ruidoso al principio ganaba a un desplome real
 * repartido en 2-3 minutos al final. */
export const VENTANA_MOMENTO_MIN = 3;
/** Ventana (minutos) y salto mínimo para mostrar "▼ venía de 71% en el min. 37". */
export const VENTANA_VARIACION_MIN = 10;
export const MIN_DELTA_VARIACION = 0.1;

/** Claves: ventana reciente, máximo mostrado y nivel del intervalo creíble. */
export const VENTANA_CLAVES_SEG = 360;
export const MAX_CLAVES = 4;
export const NIVEL_CERTEZA = 0.8;
/** Pérdidas: mínimo absoluto y múltiplo de lo esperado en la ventana. */
export const MIN_PERDIDAS_CLAVE = 3;
export const FACTOR_PERDIDAS_CLAVE = 2;
/** Rotación: segundos seguidos en pista y diferencial máximo en la ventana. */
export const MIN_SEG_SEGUIDOS_ROTACION = 600;
export const MAX_DIF_ROTACION = -2;
/** Zona de portería: últimos goles mirados y mínimo en la misma zona. */
export const N_ULTIMOS_GOLES_ZONA = 5;
export const MIN_GOLES_MISMA_ZONA = 3;
/** Portero: goles evitados mínimos para destacarlo. */
export const MIN_EVITADOS_PORTERO = 1.5;
/** Vía de ataque: tiros mínimos de un tipo y diferencia de acierto frente a la temporada. */
export const MIN_TIROS_VIA = 5;
export const DIF_ACIERTO_VIA = 0.25;
/** Inferioridad: segundos mínimos y empeoramiento (goles netos por minuto) frente a igualdad. */
export const MIN_SEG_INFERIORIDAD_CLAVE = 120;
export const DIF_POR_MIN_INFERIORIDAD = 0.5;
/** Tiempos muertos de temporada necesarios para citar su efecto medio. */
export const MIN_TM_EFECTO = 2;
/** Exclusiones de un jugador que disparan el aviso (la 3ª es descalificación). */
export const EXCLUSIONES_AVISO = 2;
/** Proporción neutra (sin información a favor ni en contra): certeza de rotación
 * y de inferioridad cuando no hay datos de referencia. */
export const PROPORCION_NEUTRA = 0.5;
/** Por debajo de este número de pérdidas esperadas se muestra "menos de 1" en vez de la cifra. */
export const MIN_ESPERADO_MOSTRADO = 0.5;
/** Reparto uniforme de goles entre las 9 zonas: referencia cuando falta la de temporada. */
export const REPARTO_ZONA_UNIFORME = 1 / 9;

/* ── Ficha técnica: desarrollo y ataque ───────────────────────────────── */

/** Tiros a puerta mínimos para aparecer en "Quién coloca bien el balón". */
export const MIN_TIROS_COLOCACION = 3;
/** Tiros mínimos de una vía para protagonizar el titular del ataque. */
export const MIN_TIROS_TITULAR_VIA = 3;
/** Cambio mínimo de diferencial (después − antes) para dar un tiempo muerto por bueno o malo. */
export const MIN_CAMBIO_TIEMPO_MUERTO = 2;

/* ── Ficha técnica: qué supuso cada acción ────────────────────────────── */

/** Un gol que llega como mucho estos segundos después de la acción (pérdida,
 * robo, parada, tiro fallado) se cuenta "a la contra". */
export const CONTRA_MAX_SEG = 10;
/** Ventana para enlazar un "7m cometido/provocado" con el lanzamiento que le sigue. */
export const VENTANA_SIETE_SEG = 90;
/** Tasas de referencia mientras haya menos de N_MEZCLA_REFERENCIA partidos:
 * cuántas pérdidas acaban en gol suyo, cuántos robos y paradas en gol
 * nuestro, cuántos tiros fallados en gol suyo a la contra, goles netos por
 * exclusión (nuestra y suya) y acierto en 7 metros (suyo y nuestro). */
export const REFERENCIA_CONSECUENCIAS = {
  perdidas: 0.5,
  robos: 0.6,
  paradas: 0.5,
  fallosContra: 0.15,
  netoExclusionPropia: -1,
  netoExclusionRival: 1,
  sieteCometido: 0.75,
  sieteProvocado: 0.75,
} as const;
/** Tiros de un tipo en otros partidos para llamar "lo suyo" a su listón en
 * ese tipo (con menos, el listón se encoge igual hacia el equipo, pero no se
 * presenta como "lo normal en su caso"). */
export const MIN_TIROS_HISTORIAL_VIA = 5;
/** Tiros a puerta mínimos en una zona para colorearla frente a lo normal. */
export const MIN_TIROS_ZONA = 2;
/** "Racha de pérdidas" en el resumen del marcador: al menos estas pérdidas que
 * acabaron en gol del rival dentro de la ventana (segundos desde la primera). */
export const RACHA_PERDIDAS_MIN = 3;
export const RACHA_PERDIDAS_SEG = 300;
