// Tipos manuales alineados con supabase/migrations/0001_init_schema.sql.
// Si el esquema cambia, actualizar aquí (o regenerar con `supabase gen types typescript`).
//
// OJO: se usan `type` (no `interface`) para las filas — un `interface` con
// campos concretos no es estructuralmente asignable a `Record<string, unknown>`
// en TypeScript, y supabase-js exige que Row/Insert/Update lo sean para poder
// tipar `.insert()`/`.update()`. Con `interface` aquí, todo el cliente colapsa
// silenciosamente a `never` y cualquier `.insert(...)` deja de compilar.

export type UUID = string;

export type EquiposRow = {
  id: UUID;
  nombre: string;
  temporada: string;
  /** Ruta de Storage (bucket "adjuntos") con las fichas oficiales de toda la
   * plantilla en un solo archivo. Ver 0016_fichas_oficiales_equipo.sql. */
  fichas_oficiales_url: string | null;
  /** Nombres de los oficiales de banquillo, en orden (posición 1 y 2 = valor
   * de `eventos.oficial`). Vacío: "Entrenador 1"/"Entrenador 2". Ver
   * 0037_cuerpo_tecnico.sql. Puede faltar (undefined) en una base sin esa
   * migración o en el equipo cacheado antiguo. */
  cuerpo_tecnico: string[];
  created_at: string;
  updated_at: string;
};

/** Un entrenador, 1:1 con una fila de auth.users. Ver 0008_entrenadores_rls.sql. */
export type EntrenadoresRow = {
  id: UUID;
  nombre: string;
  auth_user_id: UUID;
  created_at: string;
  updated_at: string;
};

/** Relación N:M entrenador-equipo. Sin RLS de insert/update/delete desde el
 * cliente todavía (ver 0008_entrenadores_rls.sql) — se rellena por migración
 * de bootstrap o, en fases futuras, por la función de invitación. */
export type EntrenadoresEquiposRow = {
  entrenador_id: UUID;
  equipo_id: UUID;
  created_at: string;
};

/** Código de invitación a un equipo. Sin RLS de insert/update/delete desde el
 * cliente — todo pasa por las funciones `crear_invitacion`/`canjear_invitacion`
 * (security definer). Ver 0015_invitaciones_equipo.sql. */
export type InvitacionesEquipoRow = {
  id: UUID;
  equipo_id: UUID;
  codigo: string;
  creado_por: UUID;
  creado_en: string;
  expira_en: string;
  usado: boolean;
  usado_por: UUID | null;
};

export type PeriodosRow = {
  id: UUID;
  equipo_id: UUID;
  nombre: string;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  tipo: string | null;
  contenido_ataque: string | null;
  contenido_defensa: string | null;
  contenido_contraataque: string | null;
  contenido_repliegue: string | null;
  contenido_portero: string | null;
  /** Objetivo general de la fase en una frase, independiente del desglose por área. Ver 0013_planificacion_objetivos.sql. */
  objetivo_general: string | null;
  notas_adicionales: string | null;
  created_at: string;
  updated_at: string;
};

export type MesociclosRow = {
  id: UUID;
  equipo_id: UUID;
  periodo_id: UUID | null;
  nombre: string;
  objetivo: string | null;
  /** Rango propio de un "bloque" de Planifica la Temporada. En null para
   * los mesociclos del flujo antiguo (con periodo_id), que toman sus
   * fechas de `periodos` en su lugar. */
  fecha_inicio: string | null;
  fecha_fin: string | null;
  /** Orden de presentación en Planifica la Temporada. En null para
   * mesociclos del flujo antiguo, que no se reordenan ahí. */
  orden: number | null;
  notas_adicionales: string | null;
  created_at: string;
  updated_at: string;
};

export type MicrociclosRow = {
  id: UUID;
  equipo_id: UUID;
  mesociclo_id: UUID | null;
  semana: number | null;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  rival: string | null;
  competicion: string | null;
  contenidos: Record<string, unknown>;
  /** Objetivo semanal en una frase. En blanco por defecto al generarse — se rellena semana a semana. Ver 0013_planificacion_objetivos.sql. */
  objetivo: string | null;
  notas_adicionales: string | null;
  created_at: string;
  updated_at: string;
};

export type DiaSemana = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type HorarioRecurrenteRow = {
  id: UUID;
  equipo_id: UUID;
  dia_semana: DiaSemana;
  hora_inicio: string;
  hora_fin: string;
  notas_adicionales: string | null;
  created_at: string;
  updated_at: string;
};

export type EstadoSesion = "planificada" | "realizada" | "cancelada";

export type BloqueSesion = {
  tiempo_min: number;
  ejercicio_id?: UUID;
  descripcion_libre?: string;
  objetivo?: string;
  consignas?: string;
  /** Enlace externo del bloque libre (portal, vídeo...) — solo tiene sentido sin `ejercicio_id`, ese caso ya usa el enlace del ejercicio. */
  enlace?: string;
};

export type SesionesRow = {
  id: UUID;
  equipo_id: UUID;
  microciclo_id: UUID | null;
  fecha: string;
  dia_semana: DiaSemana | null;
  duracion_min: number | null;
  estado: EstadoSesion;
  bloques: BloqueSesion[];
  /** Rutas de Storage (bucket "adjuntos") de imágenes/recursos a tener en cuenta en el entreno. */
  adjuntos: string[];
  valoracion: number | null;
  notas_adicionales: string | null;
  created_at: string;
  updated_at: string;
};

export type EjerciciosRow = {
  id: UUID;
  equipo_id: UUID;
  nombre: string;
  categoria: string | null;
  contenido: string[];
  jugadores_min: number | null;
  jugadores_max: number | null;
  espacio: string | null;
  material: string | null;
  duracion_min: number | null;
  dificultad: string | null;
  descripcion: string | null;
  /** Enlace externo opcional (portal de ejercicios, vídeo, etc.) — se abre directamente, no se enruta dentro de la app. */
  enlace: string | null;
  /** Rutas de Storage (bucket "adjuntos") de las imágenes del ejercicio — nunca la URL firmada, que caduca. */
  imagenes: string[];
  /** Visible en la biblioteca de cualquier equipo del club, no solo el dueño (ver 0023_ejercicios_compartidos.sql) — solo lectura para los demás. */
  compartido: boolean;
  /** Referencia real al entrenador que lo creó; nullable porque los ejercicios de antes de esta función no tienen autor conocido. */
  creado_por: UUID | null;
  /** Copia de texto del nombre del entrenador en el momento de compartir/guardar — nunca un join en vivo contra `entrenadores` (esa tabla no tiene lectura entre equipos). */
  creado_por_nombre: string | null;
  /** Copia de texto del nombre del equipo dueño en ese mismo momento — mismo motivo que creado_por_nombre. */
  equipo_origen_nombre: string | null;
  notas_adicionales: string | null;
  created_at: string;
  updated_at: string;
};

/** Favorito de un ejercicio, por equipo que lo marca — independiente del equipo dueño del ejercicio (ver 0023_ejercicios_compartidos.sql). */
export type EjercicioFavoritosRow = {
  equipo_id: UUID;
  ejercicio_id: UUID;
};

/** Nota manual del entrenador, mostrada junto a los avisos automáticos de "Atención" en Inicio. */
export type ObservacionesRow = {
  id: UUID;
  equipo_id: UUID;
  texto: string;
  created_at: string;
};

export type JugadoresRow = {
  id: UUID;
  equipo_id: UUID;
  nombre: string;
  año_nacimiento: number | null;
  dorsal: number | null;
  altura_cm: number | null;
  peso_kg: number | null;
  puesto: string | null;
  puestos_secundarios: string[];
  nivel_actual: string | null;
  fortalezas: string | null;
  aspectos_a_mejorar: string | null;
  objetivo_individual: string | null;
  ficha_oficial_url: string | null;
  notas_adicionales: string | null;
  created_at: string;
  updated_at: string;
};

/** Toques que siguen viviendo en `estadisticas.eventos` (jsonb) tras
 * 0017_eventos.sql — no son "contadores" con equivalente en la tabla
 * `eventos`: son matices (7m provocado/cometido) o estado ligado al
 * cronómetro (entra/sale de pista, para derivar minutos jugados).
 * `cambio_fase`: marca de un "⇄" ataque-defensa que solo cambió la fase (sin
 * entradas/salidas) — sin jugador, con `ataque_defensa` = fase a la que se
 * pasa. Existe para que "Deshacer" lo revierta (sin ella, deshacía la acción
 * anterior). No cuenta en nada de pista/tiempos/estadísticas (todo filtra
 * por `entra_pista`/`sale_pista`). */
export type TipoEventoPartido = "siete_provocado" | "siete_cometido" | "entra_pista" | "sale_pista" | "cambio_fase";

export type EventoPartido = {
  id: UUID;
  tipo: TipoEventoPartido;
  /** Jugador/a al que se atribuye la acción; null para "sin asignar" o acciones del rival. */
  jugador_id: UUID | null;
  /** Minutos transcurridos de cronómetro en el momento del toque; null si el cronómetro no se había iniciado. */
  minuto: number | null;
  /** Segundos de partido en el momento del toque (2ª parte con el offset de la 1ª). Ausente/null en toques anteriores a este campo. */
  segundo?: number | null;
  /** Toques registrados juntos con un solo gesto (un cambio = sale + entra;
   * los titulares = varias entradas): comparten este id, "deshacer" los quita
   * a la vez y la cronología los pinta como una sola línea. */
  grupo?: string;
  /** Solo en `entra_pista`: id del evento de exclusión cuyo hueco ocupa este
   * jugador (sustituto del excluido). Su entrada se registra con el `segundo`
   * en que acaba la exclusión: hasta entonces espera en "Excluidos". */
  cubre_exclusion?: string;
  /** Solo en entradas/salidas hechas con el botón de cambio ataque-defensa y
   * en la marca `cambio_fase`: fase a la que se pasa con ese toque. */
  ataque_defensa?: FaseAtaqueDefensa;
  creado_en: string;
};

export type FaseAtaqueDefensa = "ataque" | "defensa";

/** Cambios ataque-defensa (opcional, ver spec 2026-11-07). Una alineación
 * guardada por fase; `propuestas[f] = true` = la alineación `f` viene del
 * partido anterior y aún no se ha confirmado en este. */
export type EstadoAtaqueDefensa = {
  activo: boolean;
  fase: FaseAtaqueDefensa;
  alineaciones: { ataque: string[] | null; defensa: string[] | null };
  propuestas: { ataque: boolean; defensa: boolean };
};

/** Cronómetro del partido — acumula segundos de la parte en curso, para sobrevivir a recargas/offline. */
export type CronometroPartido = {
  parte: 1 | 2;
  segundosAcumulados: number;
  corriendo: boolean;
  /** ISO de cuándo se pulsó "Reanudar" la última vez; null si está en pausa. */
  ultimaMarca: string | null;
};

export type EstadisticasPartido = {
  eventos?: EventoPartido[];
  cronometro?: CronometroPartido;
  ataqueDefensa?: EstadoAtaqueDefensa;
};

export type PartidosRow = {
  id: UUID;
  equipo_id: UUID;
  microciclo_id: UUID | null;
  rival: string;
  rival_id: UUID | null;
  fecha: string;
  hora: string | null;
  casa_fuera: "casa" | "fuera" | null;
  competicion: string | null;
  duracion_parte_min: number;
  resultado: string | null;
  sistema_propio: string | null;
  sistema_rival: string | null;
  estadisticas: EstadisticasPartido;
  problemas_detectados: string | null;
  acciones_siguiente_semana: string | null;
  notas_adicionales: string | null;
  token_publico: string | null;
  created_at: string;
  updated_at: string;
};

/** Forma exacta que devuelve la función RPC `obtener_partido_compartido` —
 * ver 0031_partido_compartido.sql. `null` cuando el token no existe/es
 * inválido. Los tipos de `partido`/`jugadores` son los mismos `PartidosRow`/
 * `JugadoresRow` de siempre porque la función ya rellena a `null` los campos
 * que no expone — no hace falta un tipo reducido aparte. */
export type PartidoCompartidoPayload = {
  partido: PartidosRow;
  equipo_nombre: string;
  /** Nombres de los oficiales (0037); falta si la función aún es la de 0031. */
  cuerpo_tecnico?: string[] | null;
  eventos: EventosRow[];
  jugadores: JugadoresRow[];
} | null;

export type RivalesRow = {
  id: UUID;
  equipo_id: UUID;
  nombre: string;
  notas: string | null;
  created_at: string;
};

export type EquipoOrigenEvento = "propio" | "rival";
export type TipoEvento = "tiro" | "perdida" | "exclusion" | "tarjeta" | "tiempo_muerto";
export type ResultadoTiro = "gol" | "fuera" | "parado" | "poste";
export type OrigenLanzamiento = "ext_izq" | "lat_izq" | "central" | "lat_der" | "ext_der" | "pivote" | "9m" | "contragolpe" | "7m";
export type ColorTarjeta = "amarilla" | "azul" | "roja";

/** Evento individual de partido/entrenamiento (tabla `eventos`, ver
 * 0017_eventos.sql / 0018_eventos_tarjeta_origen.sql). */
export type EventosRow = {
  id: UUID;
  equipo_id: UUID;
  partido_id: UUID | null;
  sesion_id: UUID | null;
  jugador_id: UUID | null;
  equipo_origen: EquipoOrigenEvento;
  tipo: TipoEvento;
  resultado: ResultadoTiro | null;
  /** Zona de portería 1-9 (rejilla 3x3) — a dónde entra/para el tiro. Null:
   * zona desconocida (histórico) o tipo != 'tiro'. */
  zona: number | null;
  /** Desde dónde se lanzó. Null: histórico anterior a esta columna, puesto
   * del jugador sin mapeo conocido, o tipo != 'tiro'. */
  origen: OrigenLanzamiento | null;
  es_penalti: boolean;
  /** Solo tipo='tarjeta'. */
  color_tarjeta: ColorTarjeta | null;
  /** Minuto de partido en el momento de registrar la acción (según el
   * cronómetro en vivo). Null: histórico anterior a esta columna. */
  minuto: number | null;
  /** Segundos de partido transcurridos en el momento de registrar la acción
   * (2ª parte con el offset de la 1ª: 1145 = 19:05). Null: histórico
   * anterior a esta columna (0035_eventos_segundo.sql) o reloj sin iniciar. */
  segundo: number | null;
  /** Sanción a un oficial del banquillo (1 o 2, posición en
   * `equipos.cuerpo_tecnico`); null en el resto. Solo tarjeta/exclusión
   * propias: en una exclusión, `jugador_id` es quien la cumple en pista,
   * pero no es sanción personal suya. Ver 0037_cuerpo_tecnico.sql. Puede
   * faltar (undefined) en filas de una base sin esa migración o de la caché
   * antigua: comparar siempre con `!= null` (ver `esDeOficial`). */
  oficial: 1 | 2 | null;
  creado_en: string;
};

export type MotivoAusencia = "justificado" | "injustificado" | "lesion" | "no_convocado";

export type AsistenciaRow = {
  id: UUID;
  equipo_id: UUID;
  jugador_id: UUID;
  sesion_id: UUID | null;
  partido_id: UUID | null;
  presente: boolean;
  motivo_ausencia: MotivoAusencia | null;
  llego_tarde: boolean;
  notas_adicionales: string | null;
  created_at: string;
  updated_at: string;
};

export type DisparadorMulta = "tardanza" | "falta_injustificada";
export type OrigenMulta = "automatica" | "manual";

export type MultasConfigRow = {
  id: UUID;
  equipo_id: UUID;
  activo: boolean;
  created_at: string;
};

export type MultasTiposRow = {
  id: UUID;
  equipo_id: UUID;
  nombre: string;
  importe: number;
  disparador: DisparadorMulta | null;
  activo: boolean;
  created_at: string;
};

export type MultasRow = {
  id: UUID;
  equipo_id: UUID;
  jugador_id: UUID;
  tipo_id: UUID | null;
  concepto: string;
  importe: number;
  origen: OrigenMulta;
  asistencia_id: UUID | null;
  pagada: boolean;
  pagada_at: string | null;
  fecha: string;
  notas_adicionales: string | null;
  created_at: string;
};

// `OptionalInsert` lista las columnas que en supabase/migrations/0001_init_schema.sql
// (y 0004 para `asistencia`) son NULLABLE o tienen DEFAULT — por tanto pueden
// omitirse en un `.insert()`. Cualquier columna NOT NULL sin DEFAULT queda fuera
// de esa lista y por tanto es obligatoria en `Insert`, para que un `.insert()`
// incompleto falle en tiempo de compilación en vez de en runtime contra Postgres.
type TableDef<
  Row extends Record<string, unknown>,
  OptionalInsert extends keyof Row = never,
> = {
  Row: Row;
  Insert: Omit<Row, OptionalInsert> & Partial<Pick<Row, OptionalInsert>>;
  Update: Partial<Row>;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      equipos: TableDef<EquiposRow, "id" | "fichas_oficiales_url" | "cuerpo_tecnico" | "created_at" | "updated_at">;
      entrenadores: TableDef<EntrenadoresRow, "id" | "created_at" | "updated_at">;
      entrenadores_equipos: TableDef<EntrenadoresEquiposRow, "created_at">;
      invitaciones_equipo: TableDef<
        InvitacionesEquipoRow,
        "id" | "creado_en" | "expira_en" | "usado" | "usado_por"
      >;
      periodos: TableDef<
        PeriodosRow,
        | "id"
        | "fecha_inicio"
        | "fecha_fin"
        | "tipo"
        | "contenido_ataque"
        | "contenido_defensa"
        | "contenido_contraataque"
        | "contenido_repliegue"
        | "contenido_portero"
        | "objetivo_general"
        | "notas_adicionales"
        | "created_at"
        | "updated_at"
      >;
      mesociclos: TableDef<
        MesociclosRow,
        | "id"
        | "periodo_id"
        | "objetivo"
        | "fecha_inicio"
        | "fecha_fin"
        | "orden"
        | "notas_adicionales"
        | "created_at"
        | "updated_at"
      >;
      microciclos: TableDef<
        MicrociclosRow,
        | "id"
        | "mesociclo_id"
        | "semana"
        | "fecha_inicio"
        | "fecha_fin"
        | "rival"
        | "competicion"
        | "contenidos"
        | "objetivo"
        | "notas_adicionales"
        | "created_at"
        | "updated_at"
      >;
      horario_recurrente: TableDef<
        HorarioRecurrenteRow,
        "id" | "notas_adicionales" | "created_at" | "updated_at"
      >;
      sesiones: TableDef<
        SesionesRow,
        | "id"
        | "microciclo_id"
        | "dia_semana"
        | "duracion_min"
        | "estado"
        | "bloques"
        | "valoracion"
        | "notas_adicionales"
        | "created_at"
        | "updated_at"
      >;
      ejercicios: TableDef<
        EjerciciosRow,
        | "id"
        | "categoria"
        | "contenido"
        | "jugadores_min"
        | "jugadores_max"
        | "espacio"
        | "material"
        | "duracion_min"
        | "dificultad"
        | "descripcion"
        | "enlace"
        | "imagenes"
        | "compartido"
        | "creado_por"
        | "creado_por_nombre"
        | "equipo_origen_nombre"
        | "notas_adicionales"
        | "created_at"
        | "updated_at"
      >;
      ejercicio_favoritos: TableDef<EjercicioFavoritosRow>;
      observaciones: TableDef<ObservacionesRow, "id" | "created_at">;
      jugadores: TableDef<
        JugadoresRow,
        | "id"
        | "año_nacimiento"
        | "dorsal"
        | "altura_cm"
        | "peso_kg"
        | "puesto"
        | "puestos_secundarios"
        | "nivel_actual"
        | "fortalezas"
        | "aspectos_a_mejorar"
        | "objetivo_individual"
        | "ficha_oficial_url"
        | "notas_adicionales"
        | "created_at"
        | "updated_at"
      >;
      rivales: TableDef<RivalesRow, "id" | "notas" | "created_at">;
      partidos: TableDef<
        PartidosRow,
        | "id"
        | "microciclo_id"
        | "rival_id"
        | "casa_fuera"
        | "competicion"
        | "resultado"
        | "sistema_propio"
        | "sistema_rival"
        | "estadisticas"
        | "problemas_detectados"
        | "acciones_siguiente_semana"
        | "notas_adicionales"
        | "token_publico"
        | "created_at"
        | "updated_at"
      >;
      asistencia: TableDef<
        AsistenciaRow,
        "id" | "sesion_id" | "partido_id" | "presente" | "llego_tarde" | "notas_adicionales" | "created_at" | "updated_at"
      >;
      eventos: TableDef<
        EventosRow,
        | "id"
        | "partido_id"
        | "sesion_id"
        | "jugador_id"
        | "resultado"
        | "zona"
        | "origen"
        | "es_penalti"
        | "color_tarjeta"
        | "minuto"
        | "segundo"
        | "oficial"
        | "creado_en"
      >;
      multas_config: TableDef<MultasConfigRow, "id" | "activo" | "created_at">;
      multas_tipos: TableDef<MultasTiposRow, "id" | "activo" | "created_at">;
      multas: TableDef<
        MultasRow,
        "id" | "tipo_id" | "asistencia_id" | "pagada" | "pagada_at" | "fecha" | "notas_adicionales" | "created_at"
      >;
    };
    Views: Record<string, never>;
    Functions: {
      // RPC de 0014_crear_equipo.sql — crea el equipo y vincula al que llama
      // (resuelto por auth.uid() en el servidor) de forma atómica.
      crear_equipo: {
        Args: { p_nombre: string; p_temporada: string };
        Returns: UUID;
      };
      // RPCs de 0015_invitaciones_equipo.sql — únicas vías de escritura sobre
      // `invitaciones_equipo`/vinculación por invitación (ver esa tabla).
      crear_invitacion: {
        Args: { p_equipo_id: string };
        Returns: string;
      };
      canjear_invitacion: {
        Args: { p_codigo: string };
        Returns: UUID;
      };
      // RPC de 0031_partido_compartido.sql — única función del esquema con
      // grant a `anon`; ver esa migración para el detalle de qué expone.
      obtener_partido_compartido: {
        Args: { p_token: string };
        Returns: unknown;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
