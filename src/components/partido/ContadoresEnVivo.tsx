import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, ChevronLeft, Pause, Play, Undo2 } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { encolarOperacion, esErrorDeRed } from "@/lib/offline/queue";
import { borrarEvento, registrarEvento } from "@/lib/eventos";
import { CROMO_PORTERIA_LG, CuadriculaPorteria } from "@/components/partido/CuadriculaPorteria";
import { PanelStats } from "@/components/partido/PanelStats";
import { TexturaMarcador } from "@/components/partido/TexturaMarcador";
import { useFullscreenHorizontal } from "@/hooks/useFullscreenHorizontal";
import { useMovilHorizontal } from "@/hooks/useMovilHorizontal";
import {
  accionesDeJugador,
  ACCIONES_JSONB,
  BOTONES_TARJETA,
  BOTONES_TIRO_PROPIO,
  BOTONES_TIRO_RIVAL,
  cambiarParte,
  colorTiro,
  contarBotonTiro,
  crearEventoJsonb,
  esPortero,
  etiquetaTiro,
  ETIQUETAS_EVENTO_JSONB,
  ETIQUETAS_ORIGEN,
  exclusiones,
  formatoReloj,
  golesContra,
  golesFavor,
  iniciarOReanudar,
  marcadorHastaTabla,
  minutoActual,
  nombreOficial,
  origenPorPuesto,
  partidoFinalizado,
  pausar,
  perdidas,
  requiereZona,
  robos,
  segundosActuales,
  segundosPartido,
  segundoActual,
  jugadoresEnPista,
  hayRegistroDePista,
  titularesDe,
  exclusionesActivas,
  tiempoDePista,
  jugadoresDescalificados,
  tiemposMuertosRestantes,
  type ExclusionActiva,
  type BotonTiro,
} from "@/lib/partidoStats";
import { cn } from "@/lib/utils";
import { esObjetivoEditable } from "@/lib/teclado";
import {
  alineacionConfirmada,
  alternarEnAlineacion,
  conAlineacion,
  estadoInicialAtaqueDefensa,
  faseContraria,
  faseSugerida,
  movimientosCambioFase,
  pistaTrasMovimientos,
  propuestaDesdePrevios,
  paresAlAplicar,
  sinJugadores,
  deshacerAtaqueDefensa,
  type ParCambio,
} from "@/lib/ataqueDefensa";
import { BotonCambioFase, EditorAlineaciones, InterruptorAtaqueDefensa, PreguntaFase, TiraPropuesta } from "@/components/partido/AtaqueDefensa";
import { BloqueCuerpoTecnico, SelectorCumpleExclusion, type SancionesOficial } from "@/components/partido/CuerpoTecnico";
import { TarjetitaSancion } from "@/components/partido/TarjetitaSancion";
import type {
  ColorTarjeta,
  EquipoOrigenEvento,
  EstadoAtaqueDefensa,
  FaseAtaqueDefensa,
  TipoEvento,
  EventosRow,
  JugadoresRow,
  OrigenLanzamiento,
  PartidosRow,
  ResultadoTiro,
  TipoEventoPartido,
} from "@/types/database";

/** Pantalla fija (`lg:`): alto fijo de la tarjeta de estadísticas bajo la
 * portería, para poder calcular de antemano el tamaño de la portería. */
const ALTO_STATS_LG = 56;
/** Pantalla fija: ancho de la portería 3:2 (y de las estadísticas bajo
 * ella) — el ancho de la columna central o el que permite su alto (menos
 * estadísticas, su hueco de 8 px y lo que no es red), el menor. */
const ANCHO_PORTERIA_LG = `min(100cqw, (100cqh - var(--alto-stats) - 0.5rem - var(--cromo-porteria)) * 1.5)`;

/**
 * Marcador en vivo — reloj por partes, selector de jugador/a por chips
 * (obligatorio para registrar), panel de acción agrupado, cuadrícula de
 * portería siempre visible con mapa de calor, panel de estadísticas y
 * cronología. Ocupa toda la pantalla (overlay `fixed inset-0`, fuera del
 * `<main>` con nav/paddings) e intenta forzar horizontal + pantalla completa
 * del navegador vía `useFullscreenHorizontal` (mejor esfuerzo: no soportado
 * en iOS Safari). Diseñado principalmente para tablet/iPad (layout de grids
 * responsive, colapsa a una columna en móvil vertical); en móvil apaisado y
 * viewport corto (una mano) usa el layout `compacto` de dos columnas, sin
 * panel de estadísticas para no perder espacio vertical.
 *
 * Desde 0017/0018_eventos.sql, tiros/pérdidas/exclusiones/tarjetas escriben
 * en la tabla `eventos`; "7m provocado"/"7m cometido" y las sustituciones
 * (entra/sale pista) siguen en `partido.estadisticas` (jsonb), igual que el
 * cronómetro. La cronología y "deshacer" fusionan ambas fuentes por
 * `creado_en`.
 *
 * Flujo de registro (bidireccional a propósito, ver spec de esta fase):
 * seleccionar jugador (obligatorio, sin excepciones — incluida "Gol en
 * contra": se atribuye al portero seleccionado) → tocar una acción de tiro
 * arma esa acción y espera zona, o tocar una zona primero arma la zona y
 * espera acción — lo que llegue primero completa el registro. "Anular"
 * limpia lo pendiente sin registrar.
 */
/** Jugadores de campo titulares (más 1 portero = los 7 en pista). */
const TITULARES_CAMPO = 6;

export function ContadoresEnVivo({
  partido,
  equipoNombre,
  cuerpoTecnico: cuerpoTecnicoInicial,
  jugadores,
  eventos,
  onActualizado,
  onEventosActualizados,
  onBack,
  onCuerpoTecnicoActualizado,
}: {
  partido: PartidosRow;
  equipoNombre?: string;
  /** `equipos.cuerpo_tecnico` del equipo (puede faltar: se vuelve a leer). */
  cuerpoTecnico?: string[] | null;
  jugadores: JugadoresRow[];
  eventos: EventosRow[];
  onActualizado: (p: PartidosRow) => void;
  onEventosActualizados: (eventos: EventosRow[]) => void;
  onBack: () => void;
  /** Nombres de los oficiales tras leerlos o editarlos aquí: la página los
   * pasa a la ficha técnica sin recargar. */
  onCuerpoTecnicoActualizado?: (nombres: string[]) => void;
}) {
  useFullscreenHorizontal();
  const compacto = useMovilHorizontal();
  const [tick, setTick] = useState(0);
  const [tiempoMuerto, setTiempoMuerto] = useState<{ equipo: EquipoOrigenEvento; finMs: number } | null>(null);
  const [jugadorSel, setJugadorSel] = useState<string | null>(null);
  const [sietePendiente, setSietePendiente] = useState(false);
  const [verTodasAcciones, setVerTodasAcciones] = useState(false);
  const [accionPendiente, setAccionPendiente] = useState<BotonTiro | null>(null);
  const [zonaPendiente, setZonaPendiente] = useState<number | null>(null);
  const [origenSel, setOrigenSel] = useState<OrigenLanzamiento | null>(null);
  // Pista/banquillo: un cambio = seleccionar jugador → "Cambiar" (su tarjeta
  // tiembla) → tocar a uno de la otra sección. Sustituye a los "Entra"/"Sale"
  // sueltos, que nadie llegaba a usar en un partido real.
  const [cambioArmado, setCambioArmado] = useState<string | null>(null);
  const [titularesSel, setTitularesSel] = useState<Set<string>>(new Set());
  const [omitirTitulares, setOmitirTitulares] = useState(false);
  // Cambios ataque-defensa (opcional). `propuestaPrevia`: lo del último
  // partido que lo usó, mientras este no tenga estado propio guardado.
  const [propuestaPrevia, setPropuestaPrevia] = useState<EstadoAtaqueDefensa | null>(null);
  /** Momento del último aviso de "toca cambiar de fase" (el botón se ilumina unos segundos). */
  const [avisoFase, setAvisoFase] = useState<number | null>(null);
  /** Tira de propuesta abierta: fase destino y los cambios que se enseñaron
   * (con su marca). Al aplicar se recalculan con la pista de ese momento; se
   * cierra sola con cualquier cambio de pista, sanción o "Deshacer". */
  const [tiraPropuesta, setTiraPropuesta] = useState<{
    fase: FaseAtaqueDefensa;
    pares: (ParCambio & { marcado: boolean })[];
  } | null>(null);
  const [editorAlineaciones, setEditorAlineaciones] = useState(false);
  /** Encender ataque-defensa con el partido ya empezado: "¿Estáis atacando o
   * defendiendo?" en vez de dar por hecho que se ataca. */
  const [preguntaFase, setPreguntaFase] = useState(false);
  // Cuerpo técnico (0037): nombres de los dos oficiales de banquillo, oficial
  // seleccionado (en vez de un jugador: solo Amarilla / 2' / Roja), selector
  // de quién cumple su 2' y edición del nombre (pulsación larga).
  const [cuerpoTecnico, setCuerpoTecnico] = useState<string[]>(cuerpoTecnicoInicial ?? []);
  const [oficialSel, setOficialSel] = useState<1 | 2 | null>(null);
  const [selectorCumple, setSelectorCumple] = useState(false);
  const [editandoOficial, setEditandoOficial] = useState<1 | 2 | null>(null);
  const [errorOficial, setErrorOficial] = useState<string | null>(null);
  /** Estado ataque-defensa antes y después de cada cambio (por `grupo`, o id
   * de la marca `cambio_fase`), para que "Deshacer" devuelva solo lo que ese
   * gesto cambió. Solo en memoria: tras recargar, deshacer un cambio del
   * botón solo devuelve la fase. */
  const estadoAntesDeGrupo = useRef(
    new Map<string, { antes: EstadoAtaqueDefensa | undefined; despues: EstadoAtaqueDefensa }>(),
  );
  const cronometro = partido.estadisticas.cronometro;
  const eventosJsonb = partido.estadisticas.eventos ?? [];
  const duracionParteMin = partido.duracion_parte_min;
  const finalizado = partidoFinalizado(cronometro, duracionParteMin);
  const enPista = jugadoresEnPista(eventosJsonb);
  const conRegistroPista = hayRegistroDePista(eventosJsonb);
  /** Sin ningún cambio registrado aún: la columna de jugadores propone
   * marcar los titulares (o saltárselo). */
  const eligiendoTitulares = !conRegistroPista && !omitirTitulares && !finalizado;

  const ad: EstadoAtaqueDefensa | null = partido.estadisticas.ataqueDefensa ?? propuestaPrevia;
  const adActivo = !!ad?.activo;

  // Propone como titulares los del último partido del equipo que los tenga
  // registrados (filtrados a los convocados de hoy) y, si este partido aún no
  // tiene estado de ataque-defensa, lo del último que lo usó. Sin red,
  // simplemente no propone nada.
  useEffect(() => {
    const faltanTitulares = !hayRegistroDePista(partido.estadisticas.eventos ?? []);
    const faltaAtaqueDefensa = !partido.estadisticas.ataqueDefensa;
    if (!faltanTitulares && !faltaAtaqueDefensa) return;
    let cancelado = false;
    void supabase
      .from("partidos")
      .select("estadisticas")
      .eq("equipo_id", partido.equipo_id)
      .lt("fecha", partido.fecha)
      .order("fecha", { ascending: false })
      .limit(10)
      .then(({ data }) => {
        if (cancelado || !data) return;
        const convocados = new Set(jugadores.map((j) => j.id));
        if (faltaAtaqueDefensa) setPropuestaPrevia(propuestaDesdePrevios(data, convocados));
        if (!faltanTitulares) return;
        for (const p of data) {
          const titulares = titularesDe(p.estadisticas?.eventos ?? []).filter((id) => convocados.has(id));
          if (titulares.length > 0) {
            // Mismo límite que al marcarlos a mano: 1 portero + 6 de campo.
            const porId = new Map(jugadores.map((j) => [j.id, j]));
            const porteros = titulares.filter((id) => esPortero(porId.get(id)?.puesto ?? null)).slice(0, 1);
            const campo = titulares.filter((id) => !esPortero(porId.get(id)?.puesto ?? null)).slice(0, TITULARES_CAMPO);
            setTitularesSel(new Set([...porteros, ...campo]));
            return;
          }
        }
      });
    return () => {
      cancelado = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partido.id]);

  // Nombres de los oficiales: los que llegan del equipo y, con red, los
  // últimos guardados (otro dispositivo pudo cambiarlos). Sin la columna
  // (migración 0037 sin aplicar) o sin red, se queda con lo que hay.
  useEffect(() => {
    let cancelado = false;
    void supabase
      .from("equipos")
      .select("cuerpo_tecnico")
      .eq("id", partido.equipo_id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelado || error || !data || !Array.isArray(data.cuerpo_tecnico)) return;
        setCuerpoTecnico(data.cuerpo_tecnico);
        onCuerpoTecnicoActualizado?.(data.cuerpo_tecnico);
      });
    return () => {
      cancelado = true;
    };
    // Solo al cambiar de equipo: el callback de la página no es estable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partido.equipo_id]);
  const nombresOficiales: [string, string] = [nombreOficial(cuerpoTecnico, 1), nombreOficial(cuerpoTecnico, 2)];

  const jugadorActual = jugadores.find((j) => j.id === jugadorSel) ?? null;
  const esJugadorActualPortero = jugadorActual ? esPortero(jugadorActual.puesto) : false;

  // Cronología unificada: eventos de tabla (tiros/pérdidas/exclusiones/
  // tarjetas) + eventos jsonb (7m provocado/cometido, entra/sale pista),
  // todos con la misma forma para poder ordenarlos y "deshacer" el más
  // reciente sea cual sea su origen.
  type ToqueUnificado = {
    id: string;
    origen: "tabla" | "jsonb";
    label: string;
    color: string;
    jugadorId: string | null;
    esRival: boolean;
    minuto: number | null;
    segundo: number | null;
    creadoEn: string;
    afectaMarcador: boolean;
    detalle: string;
    /** Texto de la segunda línea ya resuelto (cambios/titulares); si no, se
     * deriva de `jugadorId`. */
    quien?: string;
  };
  const etiquetaJugador = (id: string | null) => {
    const j = id ? jugadores.find((x) => x.id === id) : null;
    return j ? `#${j.dorsal ?? "—"} ${j.nombre.split(" ")[0]}` : "?";
  };
  const toquesTabla: ToqueUnificado[] = eventos.map((e) => {
    if (e.tipo === "tiro") {
      return {
        id: e.id,
        origen: "tabla",
        label: etiquetaTiro(e),
        color: colorTiro(e),
        jugadorId: e.jugador_id,
        esRival: e.equipo_origen === "rival",
        minuto: e.minuto,
        segundo: e.segundo ?? null,
        creadoEn: e.creado_en,
        afectaMarcador: e.resultado === "gol",
        detalle: [e.zona ? `Z${e.zona}` : null, e.origen ? ETIQUETAS_ORIGEN[e.origen] : null].filter(Boolean).join(" · "),
      };
    }
    if (e.tipo === "tiempo_muerto") {
      return {
        id: e.id,
        origen: "tabla",
        label: e.equipo_origen === "rival" ? "Tiempo muerto rival" : "Tiempo muerto",
        color: "rgba(255,255,255,.35)",
        jugadorId: null,
        esRival: e.equipo_origen === "rival",
        minuto: e.minuto,
        segundo: e.segundo ?? null,
        creadoEn: e.creado_en,
        afectaMarcador: false,
        detalle: "",
      };
    }
    if (e.tipo === "tarjeta") {
      const b = BOTONES_TARJETA.find((x) => x.color === e.color_tarjeta);
      return {
        id: e.id,
        origen: "tabla",
        label: e.oficial != null ? `${b?.label ?? "Tarjeta"} a ${nombresOficiales[e.oficial - 1]}` : `Tarjeta ${b?.label.toLowerCase() ?? ""}`.trim(),
        color: b?.hex ?? "rgba(255,255,255,.35)",
        jugadorId: e.jugador_id,
        esRival: false,
        minuto: e.minuto,
        segundo: e.segundo ?? null,
        creadoEn: e.creado_en,
        afectaMarcador: false,
        detalle: "",
        ...(e.oficial != null ? { quien: "Cuerpo técnico" } : {}),
      };
    }
    // 2' a un oficial: "2' a Oscar" / "cumple #7 Ander".
    if (e.tipo === "exclusion" && e.oficial != null) {
      return {
        id: e.id,
        origen: "tabla",
        label: `2' a ${nombresOficiales[e.oficial - 1]}`,
        color: "var(--color-warning)",
        jugadorId: e.jugador_id,
        esRival: false,
        minuto: e.minuto,
        segundo: e.segundo ?? null,
        creadoEn: e.creado_en,
        afectaMarcador: false,
        detalle: "",
        quien: `cumple ${etiquetaJugador(e.jugador_id)}`,
      };
    }
    const label = e.tipo === "perdida" ? (e.equipo_origen === "rival" ? "Balón ganado" : "Balón perdido") : e.equipo_origen === "rival" ? "Exclusión 2' rival" : "Exclusión 2'";
    const color = e.tipo === "perdida" ? (e.equipo_origen === "rival" ? "var(--color-success)" : "var(--color-warning)") : "var(--color-warning)";
    return {
      id: e.id,
      origen: "tabla",
      label,
      color,
      jugadorId: e.jugador_id,
      esRival: e.equipo_origen === "rival",
      minuto: e.minuto,
      segundo: e.segundo ?? null,
      creadoEn: e.creado_en,
      afectaMarcador: false,
      detalle: "",
    };
  });
  // Toques registrados con un solo gesto (cambio = sale + entra; titulares =
  // varias entradas) se pintan como una sola línea y se deshacen juntos.
  const toquesAgrupados: ToqueUnificado[] = [];
  const gruposVistos = new Set<string>();
  for (const e of eventosJsonb) {
    if (!e.grupo || gruposVistos.has(e.grupo)) continue;
    gruposVistos.add(e.grupo);
    const delGrupo = eventosJsonb.filter((x) => x.grupo === e.grupo);
    const entran = delGrupo.filter((x) => x.tipo === "entra_pista");
    const salen = delGrupo.filter((x) => x.tipo === "sale_pista");
    const esTitulares = salen.length === 0;
    // Cambio con el botón ataque-defensa: "Cambio a defensa/ataque".
    const marcaFase = delGrupo.find((x) => x.ataque_defensa)?.ataque_defensa;
    toquesAgrupados.push({
      id: e.grupo,
      origen: "jsonb",
      label: esTitulares ? "Titulares" : marcaFase ? `Cambio a ${marcaFase}` : "Cambio",
      color: "rgba(255,255,255,.35)",
      jugadorId: null,
      esRival: false,
      minuto: e.minuto,
      segundo: e.segundo ?? null,
      creadoEn: delGrupo.map((x) => x.creado_en).sort().at(-1)!,
      afectaMarcador: false,
      detalle: "",
      quien: esTitulares
        ? `${entran.length} en pista`
        : [...entran.map((x) => `↑ ${etiquetaJugador(x.jugador_id)}`), ...salen.map((x) => `↓ ${etiquetaJugador(x.jugador_id)}`)].join(" · "),
    });
  }
  const toquesJsonb: ToqueUnificado[] = eventosJsonb.filter((e) => !e.grupo).map((e) => ({
    id: e.id,
    origen: "jsonb",
    // "⇄" sin movimientos: solo cambia la fase.
    ...(e.tipo === "cambio_fase" ? { quien: "Ataque-defensa" } : {}),
    label: e.tipo === "cambio_fase" && e.ataque_defensa ? `Pasa a ${e.ataque_defensa}` : ETIQUETAS_EVENTO_JSONB[e.tipo],
    color:
      e.tipo === "siete_provocado"
        ? "var(--color-success)"
        : e.tipo === "siete_cometido"
          ? "var(--color-accent)"
          : "rgba(255,255,255,.35)",
    jugadorId: e.jugador_id,
    esRival: false,
    minuto: e.minuto,
    segundo: e.segundo ?? null,
    creadoEn: e.creado_en,
    afectaMarcador: false,
    detalle: "",
  }));
  const toquesDesc = [...toquesTabla, ...toquesJsonb, ...toquesAgrupados].sort((a, b) => b.creadoEn.localeCompare(a.creadoEn));
  const golesEventosTabla = eventos.filter((e) => e.tipo === "tiro" && e.resultado === "gol");
  const golesDesc = [...golesEventosTabla].sort((a, b) => b.creado_en.localeCompare(a.creado_en));

  const conteosPorZona: Record<number, number> = {};
  for (const e of eventos) {
    if (e.tipo !== "tiro" || e.zona === null) continue;
    if (jugadorSel && e.jugador_id !== jugadorSel) continue;
    conteosPorZona[e.zona] = (conteosPorZona[e.zona] ?? 0) + 1;
  }

  useEffect(() => {
    if (!cronometro?.corriendo) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [cronometro?.corriendo]);
  void tick;

  // Cuenta atrás del tiempo muerto: refresca cada segundo y se cierra sola.
  useEffect(() => {
    if (!tiempoMuerto) return;
    const id = setInterval(() => {
      if (Date.now() >= tiempoMuerto.finMs) setTiempoMuerto(null);
      else setTick((t) => t + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [tiempoMuerto]);

  // El aviso de cambio de fase dura unos segundos y se apaga solo.
  useEffect(() => {
    if (avisoFase === null) return;
    const id = setTimeout(() => setAvisoFase(null), 4000);
    return () => clearTimeout(id);
  }, [avisoFase]);

  // Al llegar a la duración configurada de la parte: para el cronómetro
  // automáticamente y, si era la 1ª parte, la deja lista (en pausa, a 0:00)
  // para la 2ª — el entrenador sigue teniendo que darle a "reanudar" a mano.
  // Si era la 2ª parte, solo para (fin de partido, sin parte 3).
  useEffect(() => {
    if (!cronometro?.corriendo) return;
    if (segundosActuales(cronometro) < duracionParteMin * 60) return;
    const nuevo = cronometro.parte === 1 ? cambiarParte(cronometro) : pausar(cronometro, duracionParteMin);
    void persistirEstadisticas({ ...partido.estadisticas, cronometro: nuevo });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, cronometro?.corriendo]);

  // Cada escritura manda el jsonb `estadisticas` COMPLETO: si dos salían a
  // la vez (p.ej. "7m provocado" y "Entra" seguidos), podían llegar al
  // servidor en orden inverso y ganaba el estado viejo. Encadenarlas en
  // serie garantiza que la última tocada es la última escrita — también
  // entre online y cola offline (una que falla por red se encola antes de
  // que salga la siguiente).
  const cadenaEscrituras = useRef<Promise<void>>(Promise.resolve());

  function persistirEstadisticas(estadisticas: PartidosRow["estadisticas"]): Promise<void> {
    const actualizado: PartidosRow = { ...partido, estadisticas, updated_at: new Date().toISOString() };
    onActualizado(actualizado);
    // try/catch dentro del eslabón: si una escritura lanzara (p.ej. IndexedDB
    // bloqueado), la cadena quedaría rechazada y ninguna escritura posterior
    // llegaría a ejecutarse.
    cadenaEscrituras.current = cadenaEscrituras.current.then(async () => {
      try {
        if (!navigator.onLine) {
          await encolarOperacion({ tabla: "partidos", tipo: "update", rowId: partido.id, payload: actualizado });
          return;
        }
        const { error, status } = await supabase.from("partidos").update({ estadisticas }).eq("id", partido.id);
        if (error && esErrorDeRed(status)) {
          await encolarOperacion({ tabla: "partidos", tipo: "update", rowId: partido.id, payload: actualizado });
        } else if (error) {
          console.error(`[partido] no se pudo actualizar las estadísticas del partido ${partido.id}:`, error);
        }
      } catch (err) {
        console.error(`[partido] fallo al guardar las estadísticas del partido ${partido.id}:`, err);
      }
    });
    return cadenaEscrituras.current;
  }

  function alternarCronometro() {
    if (finalizado) return;
    const nuevo = cronometro?.corriendo ? pausar(cronometro, duracionParteMin) : iniciarOReanudar(cronometro);
    void persistirEstadisticas({ ...partido.estadisticas, cronometro: nuevo });
  }

  /** Solo de 1ª a 2ª (ver `cambiarParte`). Si la 1ª no ha llegado a su
   * final, pide confirmación: un toque accidental ponía el reloj a 0. */
  function siguienteParte() {
    if (finalizado || cronometro?.parte === 2) return;
    const faltanSegundos = duracionParteMin * 60 - segundosActuales(cronometro);
    if (faltanSegundos > 0 && !confirm(`Quedan ${formatoReloj(faltanSegundos)} de la 1ª parte. ¿Pasar ya a la 2ª parte?`)) return;
    void persistirEstadisticas({ ...partido.estadisticas, cronometro: cambiarParte(cronometro) });
  }

  function seleccionarJugador(j: JugadoresRow) {
    setOficialSel(null);
    setJugadorSel(j.id);
    setAccionPendiente(null);
    setZonaPendiente(null);
    setOrigenSel(origenPorPuesto(j.puesto));
  }

  /** Seleccionar un oficial (mismo modelo que un jugador): solo quedan
   * activos Amarilla, 2' y Roja. Volver a tocarlo lo deselecciona. */
  function seleccionarOficial(n: 1 | 2) {
    setAccionPendiente(null);
    setZonaPendiente(null);
    setCambioArmado(null);
    setSietePendiente(false);
    if (oficialSel === n) {
      setOficialSel(null);
      return;
    }
    setJugadorSel(null);
    setOficialSel(n);
  }

  /** Guarda el nombre del oficial `n` en `equipos.cuerpo_tecnico`. Sin cola
   * offline (no hay ruta de `equipos` en la cola): sin red, se queda solo en
   * esta pantalla y se avisa. */
  async function guardarNombreOficial(n: 1 | 2, nombre: string) {
    setEditandoOficial(null);
    const nuevo = [cuerpoTecnico[0] ?? "", cuerpoTecnico[1] ?? ""];
    nuevo[n - 1] = nombre.trim();
    // Sin huecos al final: ["Oscar", ""] se guarda como ["Oscar"].
    while (nuevo.length > 0 && nuevo[nuevo.length - 1] === "") nuevo.pop();
    setCuerpoTecnico(nuevo);
    onCuerpoTecnicoActualizado?.(nuevo);
    setErrorOficial(null);
    try {
      const { error } = await supabase.from("equipos").update({ cuerpo_tecnico: nuevo }).eq("id", partido.equipo_id);
      if (error) {
        console.error(`[partido] no se pudo guardar el cuerpo técnico del equipo ${partido.equipo_id}:`, error);
        setErrorOficial("No se pudo guardar el nombre (solo en esta pantalla).");
      }
    } catch (err) {
      console.error("[partido] fallo al guardar el cuerpo técnico:", err);
      setErrorOficial("Sin conexión: el nombre no se ha guardado.");
    }
  }

  function registrarTiro(equipoOrigen: EquipoOrigenEvento, resultado: ResultadoTiro, zona: number | null) {
    if (finalizado || !jugadorSel) return;
    // El chip de origen "7m" también marca penalti: antes se podía guardar
    // un tiro con origen 7m pero es_penalti=false, y contaba como juego
    // abierto en la eficacia.
    const esPenalti = sietePendiente;
    const nuevo: EventosRow = {
      id: crypto.randomUUID(),
      equipo_id: partido.equipo_id,
      partido_id: partido.id,
      sesion_id: null,
      jugador_id: jugadorSel,
      equipo_origen: equipoOrigen,
      tipo: "tiro",
      resultado,
      zona,
      origen: esPenalti ? "7m" : origenSel,
      es_penalti: esPenalti,
      color_tarjeta: null,
      minuto: minutoActual(cronometro, duracionParteMin),
      segundo: segundoActual(cronometro, duracionParteMin),
      oficial: null,
      creado_en: new Date().toISOString(),
    };
    onEventosActualizados([...eventos, nuevo]);
    void registrarEvento(nuevo);
    setSietePendiente(false);
    avisarCambioDeFase("tiro", equipoOrigen);
  }

  /** Acción que cambia la posesión con ataque-defensa activo y la fase que
   * no toca: el botón "⇄" se ilumina unos segundos. Nunca cambia nada solo. */
  function avisarCambioDeFase(tipo: TipoEvento, equipoOrigen: EquipoOrigenEvento) {
    if (!ad?.activo) return;
    const toca = faseSugerida({ tipo, equipo_origen: equipoOrigen });
    if (toca && toca !== ad.fase) setAvisoFase(Date.now());
  }

  function esBotonArmado(boton: BotonTiro): boolean {
    return accionPendiente?.resultado === boton.resultado && accionPendiente?.equipoOrigen === boton.equipoOrigen;
  }

  function tocarBotonTiro(boton: BotonTiro) {
    if (finalizado || !jugadorSel) return;
    if (!requiereZona(boton.resultado)) {
      registrarTiro(boton.equipoOrigen, boton.resultado, null);
      anular();
      return;
    }
    if (zonaPendiente !== null) {
      registrarTiro(boton.equipoOrigen, boton.resultado, zonaPendiente);
      setZonaPendiente(null);
      return;
    }
    setAccionPendiente(esBotonArmado(boton) ? null : boton);
  }

  function tocarZona(zona: number) {
    if (finalizado || !jugadorSel) return;
    if (accionPendiente) {
      registrarTiro(accionPendiente.equipoOrigen, accionPendiente.resultado, zona);
      setAccionPendiente(null);
      return;
    }
    setZonaPendiente(zonaPendiente === zona ? null : zona);
  }

  function anular() {
    setAccionPendiente(null);
    setZonaPendiente(null);
    setCambioArmado(null);
  }

  function registrarPerdidaRobo(equipoOrigen: EquipoOrigenEvento) {
    if (finalizado) return;
    if (equipoOrigen === "propio" && !jugadorSel) return;
    const nuevo: EventosRow = {
      id: crypto.randomUUID(),
      equipo_id: partido.equipo_id,
      partido_id: partido.id,
      sesion_id: null,
      jugador_id: jugadorSel,
      equipo_origen: equipoOrigen,
      tipo: "perdida",
      resultado: null,
      zona: null,
      origen: null,
      es_penalti: false,
      color_tarjeta: null,
      minuto: minutoActual(cronometro, duracionParteMin),
      segundo: segundoActual(cronometro, duracionParteMin),
      oficial: null,
      creado_en: new Date().toISOString(),
    };
    onEventosActualizados([...eventos, nuevo]);
    void registrarEvento(nuevo);
    anular();
    avisarCambioDeFase("perdida", equipoOrigen);
  }

  /** 2' de un oficial: antes de registrar, "¿Quién cumple los 2'?". */
  function registrarExclusion() {
    if (finalizado) return;
    if (oficialSel) {
      setSelectorCumple(true);
      return;
    }
    if (!jugadorSel) return;
    // Una sanción cambia quién puede entrar: la tira abierta ya no vale.
    setTiraPropuesta(null);
    const nuevo: EventosRow = {
      id: crypto.randomUUID(),
      equipo_id: partido.equipo_id,
      partido_id: partido.id,
      sesion_id: null,
      jugador_id: jugadorSel,
      equipo_origen: "propio",
      tipo: "exclusion",
      resultado: null,
      zona: null,
      origen: null,
      es_penalti: false,
      color_tarjeta: null,
      minuto: minutoActual(cronometro, duracionParteMin),
      segundo: segundoActual(cronometro, duracionParteMin),
      oficial: null,
      creado_en: new Date().toISOString(),
    };
    onEventosActualizados([...eventos, nuevo]);
    void registrarEvento(nuevo);
    anular();
  }

  /** 2' del oficial seleccionado que cumple `jugadorId` en pista: para el
   * equipo es una exclusión más (cuenta atrás, "Excluidos", sustituto,
   * inferioridad), pero no es sanción personal del jugador (`oficial`). */
  function registrarExclusionOficial(jugadorId: string) {
    setSelectorCumple(false);
    if (finalizado || !oficialSel) return;
    setTiraPropuesta(null);
    const nuevo: EventosRow = {
      id: crypto.randomUUID(),
      equipo_id: partido.equipo_id,
      partido_id: partido.id,
      sesion_id: null,
      jugador_id: jugadorId,
      equipo_origen: "propio",
      tipo: "exclusion",
      resultado: null,
      zona: null,
      origen: null,
      es_penalti: false,
      color_tarjeta: null,
      minuto: minutoActual(cronometro, duracionParteMin),
      segundo: segundoActual(cronometro, duracionParteMin),
      oficial: oficialSel,
      creado_en: new Date().toISOString(),
    };
    onEventosActualizados([...eventos, nuevo]);
    void registrarEvento(nuevo);
    anular();
  }

  /** Exclusión del rival: sin jugador (botón "2' rival"). Abre la cuenta
   * atrás bajo los goles del rival y alimenta la superioridad numérica. */
  function registrarExclusionRival() {
    if (finalizado) return;
    setTiraPropuesta(null);
    const nuevo: EventosRow = {
      id: crypto.randomUUID(),
      equipo_id: partido.equipo_id,
      partido_id: partido.id,
      sesion_id: null,
      jugador_id: null,
      equipo_origen: "rival",
      tipo: "exclusion",
      resultado: null,
      zona: null,
      origen: null,
      es_penalti: false,
      color_tarjeta: null,
      minuto: minutoActual(cronometro, duracionParteMin),
      segundo: segundoActual(cronometro, duracionParteMin),
      oficial: null,
      creado_en: new Date().toISOString(),
    };
    onEventosActualizados([...eventos, nuevo]);
    void registrarEvento(nuevo);
  }

  /** Tiempo muerto (1 minuto): para el reloj, registra el evento y muestra la
   * cuenta atrás a pantalla completa (cerrable). Se deshace como cualquier
   * acción; deshacerlo no vuelve a poner el reloj en marcha. */
  function registrarTiempoMuerto(equipo: EquipoOrigenEvento) {
    const parte = (cronometro?.parte ?? 1) as 1 | 2;
    if (finalizado || tiemposMuertosRestantes(eventos, equipo, parte, duracionParteMin) === 0) return;
    if (cronometro?.corriendo) void persistirEstadisticas({ ...partido.estadisticas, cronometro: pausar(cronometro, duracionParteMin) });
    const nuevo: EventosRow = {
      id: crypto.randomUUID(),
      equipo_id: partido.equipo_id,
      partido_id: partido.id,
      sesion_id: null,
      jugador_id: null,
      equipo_origen: equipo,
      tipo: "tiempo_muerto",
      resultado: null,
      zona: null,
      origen: null,
      es_penalti: false,
      color_tarjeta: null,
      minuto: minutoActual(cronometro, duracionParteMin),
      segundo: segundoActual(cronometro, duracionParteMin),
      oficial: null,
      creado_en: new Date().toISOString(),
    };
    onEventosActualizados([...eventos, nuevo]);
    void registrarEvento(nuevo);
    setTiempoMuerto({ equipo, finMs: Date.now() + 60_000 });
  }

  /** Tarjeta al jugador seleccionado o, con un oficial seleccionado, a él
   * (sin jugador, con `oficial`; la azul no aplica). */
  function registrarTarjeta(color: ColorTarjeta) {
    if (finalizado || (!jugadorSel && !oficialSel)) return;
    if (oficialSel && color === "azul") return;
    setTiraPropuesta(null);
    const nuevo: EventosRow = {
      id: crypto.randomUUID(),
      equipo_id: partido.equipo_id,
      partido_id: partido.id,
      sesion_id: null,
      jugador_id: oficialSel ? null : jugadorSel,
      equipo_origen: "propio",
      tipo: "tarjeta",
      resultado: null,
      zona: null,
      origen: null,
      es_penalti: false,
      color_tarjeta: color,
      minuto: minutoActual(cronometro, duracionParteMin),
      segundo: segundoActual(cronometro, duracionParteMin),
      oficial: oficialSel,
      creado_en: new Date().toISOString(),
    };
    onEventosActualizados([...eventos, nuevo]);
    void registrarEvento(nuevo);
    anular();
  }

  function registrarJsonb(tipo: TipoEventoPartido) {
    if (finalizado || !jugadorSel) return;
    const evento = crearEventoJsonb(tipo, jugadorSel, minutoActual(cronometro, duracionParteMin), segundoActual(cronometro, duracionParteMin));
    void persistirEstadisticas({ ...partido.estadisticas, eventos: [...eventosJsonb, evento] });
    anular();
  }

  /** Registra uno o varios movimientos de pista en el mismo instante; si son
   * varios (cambio, titulares), comparten `grupo`. */
  /** `segundo` propio: el movimiento ocurre en otro instante que "ahora" —
   * el sustituto de un excluido entra cuando acaba la exclusión. `cubre`: id
   * de la exclusión cuyo hueco ocupa ese sustituto. */
  /** `ataqueDefensa`: nuevo estado de ataque-defensa que se guarda en la misma
   * escritura (dos escrituras seguidas partirían del mismo `partido` y la
   * segunda pisaría a la primera); el anterior queda guardado para "Deshacer".
   * `marca`: cambio hecho con el botón de fase (fase a la que se pasa). */
  function registrarPista(
    movimientos: { tipo: "entra_pista" | "sale_pista"; jugadorId: string; segundo?: number; cubre?: string }[],
    opciones: { ataqueDefensa?: EstadoAtaqueDefensa; marca?: FaseAtaqueDefensa } = {},
  ) {
    if (finalizado || movimientos.length === 0) return;
    // Cualquier cambio de pista invalida la tira de propuesta abierta.
    setTiraPropuesta(null);
    const grupo = movimientos.length > 1 ? crypto.randomUUID() : undefined;
    if (grupo && opciones.ataqueDefensa) {
      estadoAntesDeGrupo.current.set(grupo, { antes: ad ?? undefined, despues: opciones.ataqueDefensa });
    }
    const minuto = minutoActual(cronometro, duracionParteMin);
    const segundo = segundoActual(cronometro, duracionParteMin);
    const nuevos = movimientos.map((m) => ({
      ...crearEventoJsonb(
        m.tipo,
        m.jugadorId,
        m.segundo !== undefined ? Math.floor(m.segundo / 60) + 1 : minuto,
        m.segundo !== undefined ? m.segundo : segundo,
      ),
      ...(grupo ? { grupo } : {}),
      ...(m.cubre ? { cubre_exclusion: m.cubre } : {}),
      ...(opciones.marca ? { ataque_defensa: opciones.marca } : {}),
    }));
    void persistirEstadisticas({
      ...partido.estadisticas,
      eventos: [...eventosJsonb, ...nuevos],
      ...(opciones.ataqueDefensa ? { ataqueDefensa: opciones.ataqueDefensa } : {}),
    });
  }

  /** "⇄" que no mueve a nadie: además del nuevo estado, deja la marca
   * `cambio_fase` en el jsonb (misma escritura) para que "Deshacer" revierta
   * la fase en vez de borrar la acción anterior. */
  function registrarCambioFaseSolo(nuevo: EstadoAtaqueDefensa) {
    if (finalizado) return;
    setTiraPropuesta(null);
    const marca = {
      ...crearEventoJsonb("cambio_fase", null, minutoActual(cronometro, duracionParteMin), segundoActual(cronometro, duracionParteMin)),
      ataque_defensa: nuevo.fase,
    };
    estadoAntesDeGrupo.current.set(marca.id, { antes: ad ?? undefined, despues: nuevo });
    void persistirEstadisticas({ ...partido.estadisticas, eventos: [...eventosJsonb, marca], ataqueDefensa: nuevo });
  }

  // ── Ataque-defensa ────────────────────────────────────────────────────
  // Quién cuenta para las alineaciones: los de "En pista" más quien ocupa el
  // hueco de una exclusión en curso (vuelve a pista al acabar). Los excluidos
  // y sus sustitutos nunca se mueven con el botón.
  const idsPistaSeccion = () => jugadores.filter((j) => seccionDe(j.id) === "pista").map((j) => j.id);
  const idsPistaAlineacion = () => jugadores.filter((j) => seccionDe(j.id) !== "banquillo").map((j) => j.id);
  /** Descalificados (roja personal o 3 exclusiones personales): no vuelven. */
  const descalificados = () => jugadoresDescalificados(eventos);
  const idsIntocables = () =>
    new Set(
      [...huecosExclusion.map((h) => h.ocupanteId), ...huecosExclusion.map((h) => h.jugadorId), ...descalificados()].filter(
        (x): x is string => !!x,
      ),
    );
  const esPorteroId = (id: string) => esPortero(jugadores.find((j) => j.id === id)?.puesto ?? null);

  function guardarAtaqueDefensa(nuevo: EstadoAtaqueDefensa) {
    void persistirEstadisticas({ ...partido.estadisticas, ataqueDefensa: nuevo });
  }

  function alternarAtaqueDefensa() {
    setTiraPropuesta(null);
    setAvisoFase(null);
    if (ad?.activo) {
      guardarAtaqueDefensa({ ...ad, activo: false });
      return;
    }
    // Con el partido ya empezado no se sabe en qué fase se está: se pregunta.
    if (minutoAhora !== null || toquesDesc.length > 0) {
      setPreguntaFase(true);
      return;
    }
    guardarAtaqueDefensa({ ...(ad ?? estadoInicialAtaqueDefensa()), activo: true });
  }

  /** Respuesta a "¿Estáis atacando o defendiendo?": enciende en esa fase. Ni
   * mueve a nadie ni aprende alineaciones (no es un "⇄"). */
  function encenderEnFase(fase: FaseAtaqueDefensa) {
    setPreguntaFase(false);
    guardarAtaqueDefensa({ ...(ad ?? estadoInicialAtaqueDefensa()), activo: true, fase });
  }

  /** Estado de partida para un "⇄" con la pista de ahora: la fase de la que
   * se sale aún sin alineación queda con quienes la estaban jugando (para que
   * el botón sepa volver), y los descalificados salen de las dos. */
  function baseCambioFase(actual: EstadoAtaqueDefensa): EstadoAtaqueDefensa {
    const base = actual.alineaciones[actual.fase] ? actual : conAlineacion(actual, actual.fase, idsPistaAlineacion());
    return sinJugadores(base, descalificados());
  }

  /** Botón "⇄": compara la pista con la alineación de la fase destino y hace
   * solo los cambios necesarios, en un único toque. Si esa alineación viene
   * del partido anterior (sin confirmar), antes enseña la propuesta. */
  function pulsarCambioFase() {
    if (!ad?.activo || finalizado) return;
    if (tiraPropuesta) {
      setTiraPropuesta(null);
      return;
    }
    setCambioArmado(null);
    setAvisoFase(null);
    const destino = faseContraria(ad.fase);
    const base = baseCambioFase(ad);
    const pares = movimientosCambioFase(idsPistaSeccion(), base.alineaciones[destino], idsIntocables(), esPorteroId);
    if (base.propuestas[destino] && pares.length > 0) {
      setTiraPropuesta({ fase: destino, pares: pares.map((p) => ({ ...p, marcado: true })) });
      return;
    }
    const confirmado = base.propuestas[destino] ? conAlineacion(base, destino, base.alineaciones[destino]) : base;
    aplicarCambioFase({ ...confirmado, fase: destino }, pares);
  }

  function aplicarCambioFase(nuevo: EstadoAtaqueDefensa, pares: ParCambio[]) {
    if (pares.length === 0) {
      registrarCambioFaseSolo(nuevo);
      return;
    }
    registrarPista(
      pares.flatMap((p) => [
        { tipo: "sale_pista" as const, jugadorId: p.sale },
        { tipo: "entra_pista" as const, jugadorId: p.entra },
      ]),
      { ataqueDefensa: nuevo, marca: nuevo.fase },
    );
  }

  /** "Aplicar" de la tira: los cambios se recalculan con la pista, los
   * excluidos/descalificados y el estado de AHORA (entre medias pudo haber un
   * cambio a mano, un 2'...); de la tira solo cuenta qué dejó marcado el
   * usuario. Así nunca quedan 8 en pista ni entra un excluido. */
  function aplicarPropuesta() {
    if (!tiraPropuesta) return;
    const { fase, pares: vistos } = tiraPropuesta;
    setTiraPropuesta(null);
    if (!ad?.activo || ad.fase === fase || finalizado) return;
    const base = baseCambioFase(ad);
    const actuales = movimientosCambioFase(idsPistaSeccion(), base.alineaciones[fase], idsIntocables(), esPorteroId);
    const { aceptados, rechazados } = paresAlAplicar(actuales, vistos);
    const confirmada = alineacionConfirmada(base.alineaciones[fase] ?? [], rechazados);
    aplicarCambioFase({ ...conAlineacion(base, fase, confirmada), fase }, aceptados);
  }

  /** "Ninguno": olvida la propuesta de esa fase (aprende de cero) y solo cambia la fase. */
  function descartarPropuesta() {
    if (!tiraPropuesta) return;
    const { fase } = tiraPropuesta;
    setTiraPropuesta(null);
    if (!ad?.activo || ad.fase === fase || finalizado) return;
    registrarCambioFaseSolo({ ...conAlineacion(baseCambioFase(ad), fase, null), fase });
  }

  function editarAlineacion(fase: FaseAtaqueDefensa, id: string) {
    if (!ad) return;
    guardarAtaqueDefensa(conAlineacion(ad, fase, alternarEnAlineacion(ad.alineaciones[fase], id)));
  }

  function borrarAlineaciones() {
    if (!ad) return;
    setTiraPropuesta(null);
    guardarAtaqueDefensa(conAlineacion(conAlineacion(ad, "ataque", null), "defensa", null));
  }

  /** Titulares: 1 portero + 6 de campo como máximo. Tocar otro portero
   * sustituye al marcado; con 6 de campo ya marcados, el 7º no entra (la
   * barra de estado avisa de que hay que quitar uno antes). */
  function alternarTitular(id: string) {
    const j = jugadores.find((x) => x.id === id);
    if (!j) return;
    setTitularesSel((prev) => {
      const nuevo = new Set(prev);
      if (nuevo.has(id)) {
        nuevo.delete(id);
        return nuevo;
      }
      if (esPortero(j.puesto)) {
        for (const otro of jugadores) if (esPortero(otro.puesto)) nuevo.delete(otro.id);
        nuevo.add(id);
        return nuevo;
      }
      const deCampo = jugadores.filter((x) => nuevo.has(x.id) && !esPortero(x.puesto)).length;
      if (deCampo >= TITULARES_CAMPO) return prev;
      nuevo.add(id);
      return nuevo;
    });
  }

  function confirmarTitulares() {
    registrarPista([...titularesSel].map((id) => ({ tipo: "entra_pista" as const, jugadorId: id })));
  }

  /** Botón "Cambiar": arma (o desarma) el cambio del jugador seleccionado —
   * su tarjeta tiembla hasta que se toca a alguien de la otra sección. */
  function alternarCambio() {
    if (!jugadorSel) return;
    setCambioArmado((actual) => (actual === jugadorSel ? null : jugadorSel));
  }

  function tocarJugador(j: JugadoresRow) {
    if (eligiendoTitulares) {
      alternarTitular(j.id);
      return;
    }
    if (cambioArmado) {
      // Tocar la tarjeta que tiembla: deshace el armado.
      if (j.id === cambioArmado) {
        setCambioArmado(null);
        return;
      }
      // Banquillo ↔ pista o banquillo ↔ excluidos: cambio hecho directamente.
      // Pista ↔ excluidos o misma sección: se desarma y se selecciona a ese.
      const seccionArmado = seccionDe(cambioArmado);
      const seccionTocado = seccionDe(j.id);
      if (seccionArmado !== seccionTocado && (seccionArmado === "banquillo" || seccionTocado === "banquillo")) {
        const delBanquillo = seccionArmado === "banquillo" ? cambioArmado : j.id;
        const otro = seccionArmado === "banquillo" ? j.id : cambioArmado;
        const hueco = huecoDe(otro);
        // Ataque-defensa: un cambio a mano en una fase actualiza su alineación
        // (= quién queda en pista), en la misma escritura que el cambio.
        const aprendido = ad?.activo
          ? { ataqueDefensa: conAlineacion(ad, ad.fase, pistaTrasMovimientos(idsPistaAlineacion(), [{ sale: otro, entra: delBanquillo }])) }
          : {};
        if (!hueco) {
          registrarPista(
            [
              { tipo: "sale_pista", jugadorId: otro },
              { tipo: "entra_pista", jugadorId: delBanquillo },
            ],
            aprendido,
          );
        } else {
          // El del banquillo ocupa el hueco de la exclusión y entra cuando
          // acabe. Si quien lo ocupaba ya era un sustituto (aún sin entrar),
          // su salida se fecha en el mismo instante que su entrada: 0'.
          const eraSustituto = otro !== hueco.jugadorId;
          registrarPista(
            [
              { tipo: "sale_pista", jugadorId: otro, ...(eraSustituto ? { segundo: hueco.finSegundo } : {}) },
              { tipo: "entra_pista", jugadorId: delBanquillo, segundo: hueco.finSegundo, cubre: hueco.eventoId },
            ],
            aprendido,
          );
        }
        setCambioArmado(null);
        return;
      }
      setCambioArmado(null);
    }
    seleccionarJugador(j);
  }

  /** Funciona también con el partido finalizado: si la última acción se
   * apuntó mal justo antes del final, no había forma de corregirla. */
  function deshacer() {
    if (toquesDesc.length === 0) return;
    const ultimo = toquesDesc[0];
    setTiraPropuesta(null);
    if (ultimo.origen === "tabla") {
      onEventosActualizados(eventos.filter((e) => e.id !== ultimo.id));
      void borrarEvento(ultimo.id);
    } else {
      // `ultimo.id` es el id del toque, o el `grupo` si fue un cambio/titulares.
      // Un cambio del botón ataque-defensa (con movimientos o solo la marca
      // `cambio_fase`) devuelve también la fase anterior; él y uno a mano con
      // ataque-defensa activo, la alineación que cambiaron (solo esa).
      const marcaFase = eventosJsonb.find((e) => (e.grupo === ultimo.id || e.id === ultimo.id) && e.ataque_defensa)?.ataque_defensa;
      const actual = partido.estadisticas.ataqueDefensa;
      const registro = estadoAntesDeGrupo.current.get(ultimo.id);
      estadoAntesDeGrupo.current.delete(ultimo.id);
      const ataqueDefensa = actual ? deshacerAtaqueDefensa(actual, registro, marcaFase) : actual;
      void persistirEstadisticas({
        ...partido.estadisticas,
        eventos: eventosJsonb.filter((e) => e.id !== ultimo.id && e.grupo !== ultimo.id),
        ...(ataqueDefensa ? { ataqueDefensa } : {}),
      });
    }
  }

  useEffect(() => {
    function onKey(ev: KeyboardEvent) {
      // Escribiendo (p. ej. el nombre de un oficial) ningún atajo vale: una
      // "z" borraba la última acción real del partido.
      if (esObjetivoEditable(ev.target)) return;
      if (ev.key === "z" || ev.key === "Z") deshacer();
      if (ev.code === "Space" && ev.target === document.body) {
        ev.preventDefault();
        alternarCronometro();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toquesDesc, cronometro, partido.estadisticas]);

  const corriendo = !!cronometro?.corriendo;
  const estado = finalizado ? "Finalizado" : corriendo ? "En juego" : toquesDesc.length > 0 ? "Pausado" : "Sin empezar";

  // Reloj parado: no se arranca solo — las pausas (tiempo muerto) son
  // legítimas. Lo avisan el reloj en rojo y "Pausado"/"Sin empezar" del
  // marcador (antes, además, una banda roja a todo el ancho que robaba alto).
  const minutoAhora = minutoActual(cronometro, duracionParteMin);

  // Exclusiones de 2' en curso, con la cuenta atrás en reloj de partido (se
  // para con el reloj, como el tiempo de la exclusión en pista). Se pinta en
  // el marcador, en la tarjeta del jugador y en su panel de estadísticas.
  const excluidos = exclusionesActivas(eventos, segundoActual(cronometro, duracionParteMin));
  const excluidosRival = exclusionesActivas(eventos, segundoActual(cronometro, duracionParteMin), "rival");
  const exclusionesRival = eventos.filter((e) => e.tipo === "exclusion" && e.equipo_origen === "rival").length;

  /** Amonestaciones PERSONALES del jugador en este partido (tarjetitas de su
   * tarjeta): sin los 2' de un oficial que cumpla él — ni cuentan para su
   * 3ª exclusión. */
  const sancionesDe = (jugadorId: string) => {
    const propias = accionesDeJugador(eventos, jugadorId);
    return {
      amarillas: propias.filter((e) => e.tipo === "tarjeta" && e.color_tarjeta === "amarilla").length,
      azules: propias.filter((e) => e.tipo === "tarjeta" && e.color_tarjeta === "azul").length,
      rojas: propias.filter((e) => e.tipo === "tarjeta" && e.color_tarjeta === "roja").length,
      exclusiones: propias.filter((e) => e.tipo === "exclusion").length,
    };
  };

  /** Sanciones de cada oficial (tarjetitas de su ficha). */
  const sancionesOficial = (n: 1 | 2): SancionesOficial => {
    const suyas = eventos.filter((e) => e.oficial === n);
    return {
      amarillas: suyas.filter((e) => e.tipo === "tarjeta" && e.color_tarjeta === "amarilla").length,
      rojas: suyas.filter((e) => e.tipo === "tarjeta" && e.color_tarjeta === "roja").length,
      exclusiones: suyas.filter((e) => e.tipo === "exclusion").length,
    };
  };

  /** Segunda línea de tiempo de cada tarjeta (solo si se llevan cambios): el
   * total jugado en el partido en mm:ss — también en pista, donde incluye el
   * tramo en curso y avanza con el reloj (punto verde); antes mostraba solo
   * el tramo actual y volvía a 0:00 en cada entrada. "Sin jugar" si aún no
   * ha pisado la pista. Sin los 2' que cumple (suyos o de un oficial),
   * igual que la analítica: excluido no juega aunque siga "en pista". */
  const tiempoTarjeta = (jugadorId: string): { texto: string; enPista: boolean } | null => {
    if (!conRegistroPista || eligiendoTitulares) return null;
    const { totalSeg, tramoSeg } = tiempoDePista(eventosJsonb, jugadorId, segundoActual(cronometro, duracionParteMin), eventos);
    if (tramoSeg !== null) return { texto: formatoReloj(totalSeg), enPista: true };
    return { texto: totalSeg > 0 ? formatoReloj(totalSeg) : "Sin jugar", enPista: false };
  };
  const exclusionDe = (jugadorId: string | null): ExclusionActiva | null =>
    jugadorId ? (excluidos.find((x) => x.jugadorId === jugadorId) ?? null) : null;

  // Hueco de cada exclusión en curso (sección "Excluidos"): lo ocupa el
  // excluido o, si se hizo un cambio con él, el último sustituto (su
  // `entra_pista` lleva `cubre_exclusion` y está fechado al final de la
  // exclusión, así que al acabar la cuenta pasa solo a "En pista").
  const huecosExclusion = excluidos.map((x) => {
    const sustituto = eventosJsonb.filter((e) => e.tipo === "entra_pista" && e.cubre_exclusion === x.eventoId && e.jugador_id).at(-1);
    return { ...x, ocupanteId: sustituto?.jugador_id ?? x.jugadorId };
  });
  const huecoDe = (jugadorId: string) => huecosExclusion.find((h) => h.ocupanteId === jugadorId) ?? null;
  /** Nombre del oficial si el 2' es suyo (lo cumple un jugador). */
  const porOficialDe = (x: { oficial: 1 | 2 | null } | null) => (x?.oficial ? nombresOficiales[x.oficial - 1] : null);
  const seccionDe = (jugadorId: string): "excluidos" | "pista" | "banquillo" =>
    huecoDe(jugadorId) ? "excluidos" : enPista.has(jugadorId) ? "pista" : "banquillo";

  /** Reloj en pausa con el partido ya empezado: los dígitos pasan a rojo. */
  const relojParado = !finalizado && !corriendo && minutoAhora !== null;

  // Titulares: hacen falta 1 portero + 6 de campo — o todos los que haya si
  // hay menos convocados de cada tipo.
  const titularesPortero = jugadores.filter((j) => titularesSel.has(j.id) && esPortero(j.puesto)).length;
  const titularesCampo = titularesSel.size - titularesPortero;
  const necesariosPortero = Math.min(1, jugadores.filter((j) => esPortero(j.puesto)).length);
  const necesariosCampo = Math.min(TITULARES_CAMPO, jugadores.filter((j) => !esPortero(j.puesto)).length);
  const titularesCompletos = titularesPortero === necesariosPortero && titularesCampo === necesariosCampo;

  let statusMain = "Selecciona un jugador";
  let statusHint = "Paso 1 de 2";
  if (oficialSel) {
    statusMain = nombresOficiales[oficialSel - 1];
    statusHint = "Cuerpo técnico · amarilla, 2' o roja";
  }
  if (jugadorActual) {
    statusMain = `#${jugadorActual.dorsal ?? "—"} ${jugadorActual.nombre}`;
    statusHint = "Elige la acción";
    if (accionPendiente) {
      statusMain += ` — ${accionPendiente.label}`;
      statusHint = "Toca la zona de la portería";
    } else if (zonaPendiente !== null) {
      statusMain += ` — zona ${zonaPendiente}`;
      statusHint = "Elige el resultado del tiro";
    }
  }
  if (eligiendoTitulares) {
    statusMain = "Elige los titulares";
    statusHint =
      titularesCampo >= necesariosCampo && titularesPortero < necesariosPortero
        ? `Falta el portero · campo ${titularesCampo}/${TITULARES_CAMPO}`
        : titularesCampo >= TITULARES_CAMPO
          ? `Portero ${titularesPortero}/1 · campo 6/6 — quita uno para cambiar`
          : `Portero ${titularesPortero}/1 · campo ${titularesCampo}/${TITULARES_CAMPO}`;
  } else if (cambioArmado) {
    const seccionArmada = seccionDe(cambioArmado);
    statusMain =
      seccionArmada === "banquillo" ? `Entra ${etiquetaJugador(cambioArmado)}` : `Sale ${etiquetaJugador(cambioArmado)}`;
    statusHint =
      seccionArmada === "excluidos"
        ? "Toca uno del banquillo: ocupará su hueco y entrará al acabar los 2'"
        : seccionArmada === "pista"
          ? "Toca quién entra (banquillo)"
          : "Toca quién sale (en pista o excluidos)";
  }

  /** Con un oficial seleccionado solo valen Amarilla, 2' y Roja. */
  const conOficial = oficialSel !== null;
  const puedeSancionar = !!jugadorSel || conOficial;

  const claseBotonColumna = cn(
    "flex h-11 min-w-11 flex-1 items-center justify-center gap-1.5 rounded-[6px] font-semibold disabled:pointer-events-none disabled:opacity-35",
    compacto ? "px-1 text-[11px]" : "px-2.5 text-xs",
  );

  /** Controles de la columna de jugadores según el modo: elegir titulares,
   * hacer un cambio, o (si se omitieron los titulares) volver a elegirlos. */
  const controlesPista = eligiendoTitulares ? (
    <div className="flex gap-1.5">
      <button
        onClick={confirmarTitulares}
        disabled={!titularesCompletos}
        className={cn(claseBotonColumna, "bg-[var(--color-accent)] text-white")}
      >
        Confirmar ({titularesSel.size}/{necesariosPortero + necesariosCampo})
      </button>
      <button onClick={() => setOmitirTitulares(true)} className={cn(claseBotonColumna, "flex-none bg-white/[.08] px-3 text-white/70")}>
        Omitir
      </button>
    </div>
  ) : conRegistroPista ? (
    // Aparece al seleccionar a alguien (sin jugador ocupa su hueco invisible,
    // para que la lista no salte al tocar). Armado: rojo, y la tarjeta tiembla.
    <button
      onClick={alternarCambio}
      disabled={finalizado || !jugadorSel}
      aria-pressed={cambioArmado !== null}
      className={cn(
        claseBotonColumna,
        // A la derecha del rótulo "Jugadores" o, en móvil apaisado, en la
        // barra de estado junto a "Anular": ancho propio (con w-full
        // empujaba la página a la derecha).
        "flex-none px-3",
        !jugadorSel && "invisible",
        cambioArmado
          ? compacto
            ? "bg-white text-[var(--color-ink)]" // la barra puede estar en rojo (aviso de reloj)
            : "bg-[var(--color-accent)] text-white"
          : "bg-white/[.1] text-white",
      )}
    >
      <ArrowLeftRight size={14} /> Cambiar
    </button>
  ) : (
    <button onClick={() => setOmitirTitulares(false)} disabled={finalizado} className={cn(claseBotonColumna, "flex-none bg-white/[.08] text-white/80", compacto ? "w-full" : "px-4 lg:w-full")}>
      Marcar titulares
    </button>
  );

  function chip(j: JugadoresRow, banquillo: boolean) {
    const activo = eligiendoTitulares ? titularesSel.has(j.id) : jugadorSel === j.id;
    return (
      <ChipJugador
        key={j.id}
        nombre={j.nombre.split(" ")[0]}
        numero={j.dorsal != null ? String(j.dorsal) : "—"}
        activo={activo}
        portero={esPortero(j.puesto)}
        goles={golesFavor(eventos.filter((e) => e.jugador_id === j.id))}
        exclusionRestante={huecoDe(j.id)?.restante ?? null}
        exclusionPor={porOficialDe(huecoDe(j.id))}
        tiempo={tiempoTarjeta(j.id)}
        sanciones={sancionesDe(j.id)}
        banquillo={banquillo}
        temblando={cambioArmado === j.id}
        compacto={compacto}
        onClick={() => tocarJugador(j)}
      />
    );
  }

  /** `vertical`: lista en columna con scroll propio (pantalla fija, solo se
   * desplaza la lista, nunca el resto del panel). Si no, fila horizontal
   * (móvil en vertical, el único layout que sí hace scroll de página).
   *
   * Con cambios registrados, la lista se parte en "En pista" y "Banquillo"
   * — siempre se ve quién está jugando. Con una exclusión en curso aparece
   * encima "Excluidos" (con su cuenta atrás): al acabar, quien ocupe ese
   * hueco pasa solo a "En pista". Un cambio banquillo ↔ excluido mete al del
   * banquillo en el hueco (el excluido ya no vuelve). */
  function bloqueJugadores(vertical: boolean) {
    const separar = conRegistroPista && !eligiendoTitulares;
    const bloqueTecnico = bloqueCuerpoTecnico();
    // Excluidos: quien ocupa el hueco de cada exclusión en curso (el excluido
    // o su sustituto), ordenados por la que antes acaba. No cuentan en pista.
    const excluidosLista = huecosExclusion
      .map((h) => jugadores.find((j) => j.id === h.ocupanteId))
      .filter((j): j is JugadoresRow => !!j);
    const enPistaLista = jugadores.filter((j) => seccionDe(j.id) === "pista");
    const banquillo = jugadores.filter((j) => seccionDe(j.id) === "banquillo");
    // Rótulo de sección siempre en su propia línea; el interruptor (si lo hay)
    // alineado a su derecha. Móvil apaisado (columna de 112px): debajo.
    const rotulo = (texto: string, n: number, extra?: React.ReactNode) => (
      <div
        className={cn(
          "flex shrink-0 justify-between gap-1 text-[11px] font-bold uppercase tracking-[0.1em] text-white/60",
          compacto && extra ? "flex-col items-stretch gap-0" : "items-center",
          extra ? "min-h-11" : vertical ? "pt-1" : "pt-0.5",
          // Lista con scroll propio: el rótulo se queda pegado arriba (fondo
          // opaco) — al desplazar, nunca queda medio cortado ("Atq-Def"
          // asomando bajo el botón de fase en móvil apaisado).
          vertical && "sticky top-0 z-[1] bg-[#0d0d0f]",
        )}
      >
        <span className="whitespace-nowrap">
          {texto} <span className="stat-number text-white/80">{n}</span>
        </span>
        {extra}
      </div>
    );
    // Móvil vertical: "En pista" (y excluidos) en rejilla — se ven todos sin
    // desplazar —; banquillo y la lista sin separar, en dos filas con scroll
    // horizontal para no alargar la página.
    const rejilla = (lista: JugadoresRow[], banq: boolean) => (
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4">{lista.map((j) => chip(j, banq))}</div>
    );
    const tira = (lista: JugadoresRow[], banq: boolean) => (
      <div className="-mx-3 grid auto-cols-[minmax(150px,1fr)] grid-flow-col grid-rows-2 gap-1.5 overflow-x-auto overscroll-x-contain px-3 pb-0.5 [scrollbar-width:none] md:auto-cols-[minmax(170px,1fr)]">
        {lista.map((j) => chip(j, banq))}
      </div>
    );
    // Interruptor de ataque-defensa en el rótulo "En pista"; encendido, el
    // botón de fase va encima de la lista (siempre visible, no se desplaza).
    const interruptorAD = (
      <InterruptorAtaqueDefensa activo={adActivo} compacto={compacto} disabled={finalizado} onCambiar={alternarAtaqueDefensa} />
    );
    const botonFase = separar && adActivo && ad && (
      <BotonCambioFase
        fase={ad.fase}
        compacto={compacto}
        vertical={vertical}
        avisando={avisoFase !== null}
        armado={tiraPropuesta !== null}
        disabled={finalizado}
        onPulsar={pulsarCambioFase}
        onMantener={() => {
          setTiraPropuesta(null);
          setEditorAlineaciones(true);
        }}
      />
    );
    const titulo = (
      <span className="truncate text-[11px] font-bold uppercase tracking-[0.12em] text-white/60">
        {eligiendoTitulares ? "Titulares" : "Jugadores"}
      </span>
    );
    // Cabecera de la columna: rótulo + "Cambiar" en una sola fila de 44px
    // (antes, en columna, el hueco invisible de "Cambiar" dejaba un vacío).
    // En móvil apaisado ni eso: "Cambiar" va en la barra de estado, junto a
    // "Anular", y la columna de 112px queda entera para la lista.
    const cabeceraLista =
      eligiendoTitulares || !conRegistroPista ? (
        <div className={cn("flex gap-2", vertical ? "flex-col" : "items-center justify-between")}>
          {titulo}
          {controlesPista}
        </div>
      ) : compacto ? null : (
        <div className="flex h-11 shrink-0 items-center justify-between gap-2">
          {titulo}
          {controlesPista}
        </div>
      );
    return (
      <div className={cn("flex min-h-0 flex-col", vertical ? "h-full gap-2" : "gap-2.5")}>
        {cabeceraLista}
        {botonFase}
        {!vertical && tiraPropuestaEn("")}
        {vertical ? (
          <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain pr-0.5">
            {separar ? (
              <>
                {excluidosLista.length > 0 && rotulo("Excluidos", excluidosLista.length)}
                {excluidosLista.map((j) => chip(j, false))}
                {rotulo("En pista", enPistaLista.length, interruptorAD)}
                {enPistaLista.map((j) => chip(j, false))}
                {rotulo("Banquillo", banquillo.length)}
                {banquillo.map((j) => chip(j, true))}
              </>
            ) : (
              jugadores.map((j) => chip(j, false))
            )}
          </div>
        ) : separar ? (
          <div className="flex flex-col gap-1.5">
            {excluidosLista.length > 0 && (
              <>
                {rotulo("Excluidos", excluidosLista.length)}
                {rejilla(excluidosLista, false)}
              </>
            )}
            {rotulo("En pista", enPistaLista.length, interruptorAD)}
            {rejilla(enPistaLista, false)}
            <div className="mt-1">{rotulo("Banquillo", banquillo.length)}</div>
            {tira(banquillo, true)}
          </div>
        ) : (
          tira(jugadores, false)
        )}
        {bloqueTecnico}
      </div>
    );
  }

  /** Cuerpo técnico: fijo al pie de la columna de jugadores, fuera de la
   * lista con scroll — siempre a la vista sin desplazar, en una sola fila
   * de 44px (dos fichas) para no quitar casi alto a los jugadores. */
  function bloqueCuerpoTecnico() {
    if (eligiendoTitulares) return null;
    return (
      <BloqueCuerpoTecnico
        nombres={nombresOficiales}
        seleccionado={oficialSel}
        sanciones={[sancionesOficial(1), sancionesOficial(2)]}
        compacto={compacto}
        disabled={finalizado}
        editando={editandoOficial}
        errorGuardado={errorOficial}
        onSeleccionar={seleccionarOficial}
        onEditar={(n) => {
          setErrorOficial(null);
          setEditandoOficial(n);
        }}
        onGuardarNombre={(n, nombre) => void guardarNombreOficial(n, nombre)}
        onCancelarEdicion={() => setEditandoOficial(null)}
      />
    );
  }

  /** `ajustarAlto`: la portería ocupa todo el alto disponible de su
   * columna (pantalla fija). Sin selector de origen del lanzamiento: se
   * guarda solo el que corresponde al puesto del jugador (`origenSel`, puesto
   * al seleccionarlo) o "7m" con el interruptor de penalti — decisión del
   * usuario: no compensaba un toque más por tiro. */
  function bloqueZona(ajustarAlto: boolean, anchoCompleto = false) {
    return (
      <div className={cn(ajustarAlto && "h-full")}>
        <CuadriculaPorteria
          tocable={!!jugadorSel && !finalizado}
          resaltado={!!accionPendiente || zonaPendiente !== null}
          compacto={compacto}
          ajustarAlto={ajustarAlto}
          anchoCompleto={anchoCompleto}
          onZona={tocarZona}
          conteosPorZona={conteosPorZona}
          zonaArmada={zonaPendiente}
        />
      </div>
    );
  }

  // Solo se muestra el grupo de tiro que corresponde al jugador elegido: un
  // portero apunta los tiros del rival (Parada / Gol en contra), cualquier
  // otro los nuestros. Antes se veían los dos con uno siempre apagado, y
  // "Parado" (tiro nuestro) se confundía con "Parada" — había paradas
  // guardadas como tiros nuestros fallados. Mismo sitio, mismos botones.
  const grupoTiro = esJugadorActualPortero ? (
    <GrupoBotones titulo="Portero · tiro del rival" cols={3}>
      {BOTONES_TIRO_RIVAL.map((b) => (
        <BotonAccion
          key={`${b.equipoOrigen}-${b.resultado}`}
          label={b.label}
          color={b.color}
          count={contarBotonTiro(eventos, b)}
          armado={esBotonArmado(b)}
          disabled={finalizado}
          onClick={() => tocarBotonTiro(b)}
        />
      ))}
    </GrupoBotones>
  ) : (
    <GrupoBotones titulo="Tiro" cols={4}>
      {BOTONES_TIRO_PROPIO.map((b) => (
        <BotonAccion
          key={`${b.equipoOrigen}-${b.resultado}`}
          label={b.label}
          color={b.color}
          count={contarBotonTiro(eventos, b)}
          armado={esBotonArmado(b)}
          disabled={!jugadorSel || finalizado}
          onClick={() => tocarBotonTiro(b)}
        />
      ))}
    </GrupoBotones>
  );

  const botonPenalti = (
    <button
      onClick={() => setSietePendiente((v) => !v)}
      disabled={finalizado || conOficial}
      aria-pressed={sietePendiente}
      className={cn(
        "flex h-11 items-center justify-center rounded-[6px] border text-[12px] font-semibold transition-colors disabled:pointer-events-none disabled:opacity-35 grande:h-14 grande:text-[14px]",
        sietePendiente
          ? "border-[var(--color-accent)] bg-[var(--color-accent)] text-white"
          : "border-white/[.1] bg-white/[.05] text-white/70",
      )}
    >
      Penalti (7m)
    </button>
  );

  const botonesTiro = esJugadorActualPortero
    ? BOTONES_TIRO_RIVAL.map((b) => (
        <BotonAccion
          key={`${b.equipoOrigen}-${b.resultado}`}
          label={b.label}
          color={b.color}
          count={contarBotonTiro(eventos, b)}
          armado={esBotonArmado(b)}
          disabled={finalizado}
          onClick={() => tocarBotonTiro(b)}
        />
      ))
    : BOTONES_TIRO_PROPIO.map((b) => (
        <BotonAccion
          key={`${b.equipoOrigen}-${b.resultado}`}
          label={b.label}
          color={b.color}
          count={contarBotonTiro(eventos, b)}
          armado={esBotonArmado(b)}
          disabled={!jugadorSel || finalizado}
          onClick={() => tocarBotonTiro(b)}
        />
      ));
  const rellenoTiroCompacto = esJugadorActualPortero ? <span aria-hidden="true" /> : null;

  // Móvil apaisado: no caben los títulos de grupo sin hacer scroll, así que
  // los mismos botones van en una rejilla de 4×4 con el mismo orden de
  // lectura (tiro → penalti/robo/pérdida/2' → tarjetas → otros).
  const accionesCompacto = (
    <div className="grid grid-cols-4 gap-1.5">
      {botonesTiro}
      {rellenoTiroCompacto}
      <button
        onClick={() => setSietePendiente((v) => !v)}
        disabled={finalizado || conOficial}
        aria-pressed={sietePendiente}
        className={cn(
          "flex h-11 items-center justify-center rounded-[6px] border px-1 text-center text-[11px] font-semibold leading-tight transition-colors disabled:pointer-events-none disabled:opacity-35",
          sietePendiente ? "border-[var(--color-accent)] bg-[var(--color-accent)] text-white" : "border-white/[.1] bg-white/[.05] text-white/80",
        )}
      >
        Penalti 7m
      </button>
      <BotonAccion label="Robo" color="var(--color-success)" count={robos(eventos)} disabled={finalizado || conOficial} onClick={() => registrarPerdidaRobo("rival")} />
      <BotonAccion label="Pérdida" color="var(--color-warning)" count={perdidas(eventos)} disabled={!jugadorSel || finalizado} onClick={() => registrarPerdidaRobo("propio")} />
      <BotonAccion label="2'" color="var(--color-warning)" count={exclusiones(eventos)} disabled={!puedeSancionar || finalizado} onClick={registrarExclusion} />
      {BOTONES_TARJETA.map((b) => (
        <BotonAccion
          key={b.color}
          label={b.label}
          color={b.hex}
          count={eventos.filter((e) => e.tipo === "tarjeta" && e.color_tarjeta === b.color).length}
          disabled={finalizado || !(jugadorSel || (oficialSel && b.color !== "azul"))}
          onClick={() => registrarTarjeta(b.color)}
        />
      ))}
      <BotonAccion label="2' rival" color="var(--color-warning)" count={exclusionesRival} disabled={finalizado || conOficial} className="border-[var(--color-warning)]/70" onClick={registrarExclusionRival} />
      {ACCIONES_JSONB.map((a) => (
        <BotonAccion
          key={a.tipo}
          label={a.label}
          color={a.color}
          count={eventosJsonb.filter((e) => e.tipo === a.tipo).length}
          disabled={!jugadorSel || finalizado}
          className="col-span-2"
          onClick={() => registrarJsonb(a.tipo)}
        />
      ))}
    </div>
  );

  const accionesBlock = (
    <div className={cn("flex flex-col", compacto ? "gap-2" : "gap-2.5")}>
      {botonPenalti}
      {grupoTiro}
      <GrupoBotones titulo="Pérdida / Robo" cols={2}>
        <BotonAccion label="Robo" color="var(--color-success)" count={robos(eventos)} disabled={finalizado || conOficial} onClick={() => registrarPerdidaRobo("rival")} />
        <BotonAccion label="Pérdida" color="var(--color-warning)" count={perdidas(eventos)} disabled={!jugadorSel || finalizado} onClick={() => registrarPerdidaRobo("propio")} />
      </GrupoBotones>
      <GrupoBotones titulo="Sanción" cols={4}>
        <BotonAccion label="2'" color="var(--color-warning)" count={exclusiones(eventos)} disabled={!puedeSancionar || finalizado} onClick={registrarExclusion} />
        {BOTONES_TARJETA.map((b) => (
          <BotonAccion
            key={b.color}
            label={b.label}
            color={b.hex}
            count={eventos.filter((e) => e.tipo === "tarjeta" && e.color_tarjeta === b.color).length}
            disabled={finalizado || !(jugadorSel || (oficialSel && b.color !== "azul"))}
            onClick={() => registrarTarjeta(b.color)}
          />
        ))}
      </GrupoBotones>
      <GrupoBotones titulo="Rival" cols={4}>
        <BotonAccion label="2' rival" color="var(--color-warning)" count={exclusionesRival} disabled={finalizado || conOficial} className="border-[var(--color-warning)]/70" onClick={registrarExclusionRival} />
      </GrupoBotones>
      <GrupoBotones titulo="Otros" cols={2}>
        {ACCIONES_JSONB.map((a) => (
          <BotonAccion
            key={a.tipo}
            label={a.label}
            color={a.color}
            count={eventosJsonb.filter((e) => e.tipo === a.tipo).length}
            disabled={!jugadorSel || finalizado}
            onClick={() => registrarJsonb(a.tipo)}
          />
        ))}
      </GrupoBotones>
    </div>
  );

  // Barra bajo el marcador: qué hay seleccionado, el paso siguiente y
  // "Anular" (y "Cambiar" en móvil apaisado). Solo existe donde el marcador
  // no tiene sitio para el estado: móvil y tablet en vertical, y móvil
  // apaisado. En `lg:` el estado vive en la franja del marcador y la barra
  // no se pinta (ni siquiera como franja vacía).
  const botonAnular = (
    <button
      onClick={anular}
      disabled={!accionPendiente && zonaPendiente === null && !cambioArmado}
      className="flex h-11 min-w-11 shrink-0 items-center justify-center rounded-[6px] bg-white/[.1] px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white/80 disabled:opacity-35"
    >
      Anular
    </button>
  );
  const barraEstado = compacto ? (
    <div className="flex items-center gap-2 border-b border-white/[.09] bg-[#0d0d0f] px-3 py-1">
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-semibold text-white">{statusMain}</div>
        <div className="truncate text-[11px] font-semibold uppercase tracking-[0.04em] text-white/60">{statusHint}</div>
      </div>
      {conRegistroPista && !eligiendoTitulares && controlesPista}
      {botonAnular}
    </div>
  ) : (
    <div className="border-b border-white/[.09] bg-[#0d0d0f] lg:hidden">
      <div className="flex items-center gap-2 px-4 py-1.5">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold text-white">{statusMain}</div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-white/60">{statusHint}</div>
        </div>
        {botonAnular}
      </div>
    </div>
  );

  // Cronología como línea de tiempo: minuto a la izquierda, punto de color
  // sobre una línea vertical, y los goles destacados con el marcador de ese
  // momento. `limite`: en pantalla fija se pintan todas y la lista hace
  // scroll propio; en el layout con scroll de página, las 5 últimas + "Ver más".
  function bloqueCronologia(conScrollPropio: boolean) {
    const visibles = conScrollPropio || verTodasAcciones ? toquesDesc : toquesDesc.slice(0, 5);
    return (
      <div className={cn("flex min-h-0 flex-col", conScrollPropio && "h-full")}>
        <div className="mb-2 flex shrink-0 items-baseline justify-between">
          <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-white/60">Cronología</span>
          <span className="stat-number text-[13px] text-white/60">{toquesDesc.length}</span>
        </div>
        {toquesDesc.length === 0 ? (
          <div className="rounded-[6px] border border-dashed border-white/[.14] px-3 py-4 text-center text-xs text-white/60">
            Sin acciones todavía.
          </div>
        ) : (
          <ol className={cn("relative", conScrollPropio && "min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1")}>
            {visibles.map((t, i) => {
              const jugador = t.jugadorId ? jugadores.find((j) => j.id === t.jugadorId) : null;
              const quien = t.quien ?? (jugador ? `#${jugador.dorsal ?? "—"} ${jugador.nombre.split(" ")[0]}` : t.esRival ? partido.rival : "Sin asignar");
              const indiceGol = golesDesc.findIndex((g) => g.id === t.id);
              const esGol = t.afectaMarcador && indiceGol >= 0;
              const ultimo = i === visibles.length - 1;
              return (
                <li key={t.id} className="relative flex gap-2.5 pb-2.5">
                  {/* mm:ss cuando la acción tiene segundo exacto; las
                      anteriores a ese campo siguen mostrando el minuto. */}
                  <span className="stat-number w-10 shrink-0 pt-px text-right text-[14px] leading-tight text-white/70">
                    {t.segundo !== null ? formatoReloj(t.segundo) : t.minuto !== null ? `${t.minuto}'` : "—"}
                  </span>
                  <span className="relative flex w-3 shrink-0 justify-center">
                    {!ultimo && <span className="absolute top-3 -bottom-2.5 w-px bg-white/[.12]" />}
                    <span
                      className={cn("relative mt-1 rounded-full", esGol ? "h-3 w-3" : "h-2 w-2 mt-1.5")}
                      style={{ backgroundColor: t.color }}
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className={cn("truncate text-white", esGol ? "text-[14px] font-bold" : "text-[13px] font-medium")}>{t.label}</span>
                      {esGol && !compacto && (
                        <span className="stat-number shrink-0 rounded-[4px] bg-white/[.1] px-1.5 text-[13px] leading-snug text-white">
                          {marcadorHastaTabla(golesDesc, indiceGol)}
                        </span>
                      )}
                    </div>
                    {/* Columna estrecha (móvil apaisado): el marcador del gol
                        pasa a esta línea y se omite el detalle de zona. */}
                    <div className="truncate text-[11px] text-white/60">
                      {compacto && esGol && <span className="stat-number text-white">{marcadorHastaTabla(golesDesc, indiceGol)} · </span>}
                      {quien}
                      {!compacto && t.detalle && <span className="text-white/45"> · {t.detalle}</span>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {!conScrollPropio && toquesDesc.length > 5 && (
          <button
            onClick={() => setVerTodasAcciones((v) => !v)}
            className="mt-1 flex h-11 items-center justify-center rounded-[6px] bg-white/[.05] text-[11px] font-semibold uppercase tracking-[0.08em] text-white/70"
          >
            {verTodasAcciones ? "Ver menos" : `Ver ${toquesDesc.length - 5} más`}
          </button>
        )}
      </div>
    );
  }

  const panelStatsTitulo = jugadorActual ? `#${jugadorActual.dorsal ?? "—"} ${jugadorActual.nombre}` : "Totales del equipo";
  const panelStats = (
    <PanelStats
      eventos={eventos}
      eventosJsonb={eventosJsonb}
      jugadorId={jugadorSel}
      duracionTotalMin={duracionParteMin * 2}
      minutoActual={minutoAhora}
      titulo={panelStatsTitulo}
      esPortero={esJugadorActualPortero}
      exclusion={(() => {
        const x = exclusionDe(jugadorSel);
        return x && { ...x, porOficial: porOficialDe(x) };
      })()}
    />
  );

  const textoBotonReloj = finalizado
    ? "Partido finalizado"
    : corriendo
      ? "Pausar"
      : toquesDesc.length > 0
        ? "Reanudar"
        : "Iniciar partido";

  /** Marcador + reloj + controles en una sola franja (pantalla fija: cada
   * píxel de alto cuenta). Mismos controles que antes, en el mismo orden.
   *
   * En pantalla fija (`lg:`) poco alta, marcador y reloj algo más pequeños:
   * el alto que ahorran va a la lista de jugadores y a la portería.
   * Nada se solapa a ningún ancho (360–1600 px): el marcador tiene un ancho
   * mínimo y los controles nunca encogen, así que si no caben pasan a otra
   * fila (`flex-wrap`) en vez de montarse encima. Por tramos:
   * - < md (móvil vertical): controles en su propia fila, centrados, con
   *   textos cortos ("2ª", "TM BID").
   * - md–lg: una fila; el estado va en la barra de debajo; reloj solo icono.
   * - lg–xl: entra el estado (240 px, se trunca); reloj solo icono.
   * - ≥ xl: estado de 300 px y el reloj con texto ("Pausar"/"Reanudar").
   * - Móvil apaisado (`compacto`): una fila, todo en su versión corta. */
  const tmRivalCorto = `TM ${partido.rival.slice(0, 3).toUpperCase()}`;
  const cabecera = (
    <div
      className={cn(
        "flex shrink-0 items-center border-b border-white/[.09] bg-[var(--color-ink)]",
        compacto ? "gap-2 px-3 py-1.5" : "flex-wrap gap-x-3 gap-y-1.5 px-4 py-2 lg:py-1.5 lg:[@media(max-height:640px)]:py-1",
      )}
    >
      <button onClick={onBack} aria-label="Volver a Partido" className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center text-white/60 hover:text-white/80">
        <ChevronLeft size={20} className="text-[var(--color-accent)]" />
      </button>

      {!compacto && (
        <div className="hidden w-[240px] min-w-0 shrink items-center gap-3 lg:flex xl:w-[300px]">
          <div className="min-w-0 flex-1 border-l-[3px] border-[var(--color-accent)] pl-3">
            <div className="line-clamp-2 text-[15px] font-semibold leading-tight text-white lg:[@media(max-height:640px)]:line-clamp-1">{statusMain}</div>
            <div className="mt-0.5 line-clamp-2 text-[11px] font-semibold uppercase leading-snug tracking-[0.06em] text-white/60 lg:[@media(max-height:640px)]:line-clamp-1">{statusHint}</div>
          </div>
          {botonAnular}
        </div>
      )}

      <div className={cn("flex flex-1 items-center justify-center gap-2 sm:gap-3 md:gap-5", compacto ? "min-w-[180px]" : "min-w-[230px]")}>
        <div className="min-w-0 text-right">
          <div className="truncate text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--color-accent)] sm:tracking-[0.08em] lg:[@media(max-height:640px)]:leading-[13px]">{equipoNombre ?? "Nosotros"}</div>
          <div className={cn("stat-number text-white", compacto ? "text-[34px]" : "text-[56px] lg:[@media(min-height:641px)_and_(max-height:800px)]:text-[48px] lg:[@media(max-height:640px)]:text-[36px]", "leading-none")}>{golesFavor(eventos)}</div>
          {/* Cuenta atrás de las exclusiones en curso, justo bajo nuestros goles. */}
          {excluidos.length > 0 && (
            <div className="mt-1 flex flex-wrap justify-end gap-1">
              {excluidos.map((x) => {
                const j = jugadores.find((jj) => jj.id === x.jugadorId);
                return (
                  <span
                    key={x.eventoId}
                    className="stat-number whitespace-nowrap rounded-[4px] bg-[var(--color-accent)] px-1.5 text-[13px] leading-snug text-white"
                    title={`Vuelve a las ${formatoReloj(x.finSegundo)}`}
                  >
                    #{j?.dorsal ?? "—"} · {formatoReloj(x.restante)}
                  </span>
                );
              })}
            </div>
          )}
        </div>
        <div className="shrink-0 text-center">
          <div
            className={cn(
              "stat-number leading-none tracking-[0.04em]",
              compacto ? "text-2xl" : "text-[38px] lg:[@media(min-height:641px)_and_(max-height:800px)]:text-[34px] lg:[@media(max-height:640px)]:text-[30px]",
              relojParado ? "text-[var(--color-accent)]" : "text-white",
              // Al final: tailwind-merge quita `leading-*` si va antes de un tamaño.
              "leading-none",
            )}
          >
            {formatoReloj(segundosPartido(cronometro, duracionParteMin))}
          </div>
          <div className="mt-1 flex items-center justify-center gap-1.5 text-[11px] lg:[@media(max-height:640px)]:leading-[13px] font-semibold uppercase tracking-[0.08em] text-white/60">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: corriendo ? "#4ddc8a" : "#8a8a92" }} />
            {cronometro?.parte === 2 ? "2ª parte" : "1ª parte"}
            {!compacto && <span className="text-white/45">· {estado}</span>}
          </div>
        </div>
        <div className="min-w-0 text-left">
          <div className="truncate text-[11px] font-semibold uppercase tracking-[0.04em] text-white/60 sm:tracking-[0.08em] lg:[@media(max-height:640px)]:leading-[13px]">{partido.rival}</div>
          <div className={cn("stat-number text-white/60", compacto ? "text-[34px]" : "text-[56px] lg:[@media(min-height:641px)_and_(max-height:800px)]:text-[48px] lg:[@media(max-height:640px)]:text-[36px]", "leading-none")}>{golesContra(eventos)}</div>
          {/* Cuenta atrás de las exclusiones del rival, bajo sus goles. */}
          {excluidosRival.length > 0 && (
            <div className="mt-1 flex flex-wrap justify-start gap-1">
              {excluidosRival.map((x) => (
                <span
                  key={x.eventoId}
                  className="stat-number whitespace-nowrap rounded-[4px] bg-[var(--color-warning)] px-1.5 text-[13px] leading-snug text-[var(--color-ink)]"
                  title={`Vuelve a las ${formatoReloj(x.finSegundo)}`}
                >
                  2' · {formatoReloj(x.restante)}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className={cn("flex shrink-0 items-center gap-1.5", !compacto && "w-full justify-center md:w-auto")}>
        <button
          onClick={alternarCronometro}
          disabled={finalizado}
          aria-label={corriendo ? "Pausar cronómetro" : "Iniciar cronómetro"}
          className={cn(
            "flex h-11 items-center justify-center gap-1.5 rounded-[6px] text-xs font-semibold text-white disabled:pointer-events-none disabled:opacity-50",
            compacto ? "w-11" : "w-11 xl:w-auto xl:min-w-[120px] xl:px-4",
          )}
          style={{ backgroundColor: corriendo || finalizado ? "rgba(255,255,255,.12)" : "var(--color-accent)" }}
        >
          {corriendo ? <Pause size={17} /> : <Play size={17} />}
          {!compacto && <span className="hidden xl:inline">{textoBotonReloj}</span>}
        </button>
        {cronometro?.parte !== 2 && (
          <button
            onClick={siguienteParte}
            disabled={finalizado}
            aria-label="Pasar a la 2ª parte"
            className="flex h-11 min-w-11 items-center justify-center whitespace-nowrap rounded-[6px] bg-white/[.08] px-2 text-xs font-semibold text-white/80 disabled:pointer-events-none disabled:opacity-35 sm:px-3"
          >
            {compacto ? (
              "2ª"
            ) : (
              <>
                <span className="sm:hidden">2ª</span>
                <span className="hidden sm:inline">2ª parte</span>
              </>
            )}
          </button>
        )}
        {/* Grupos separados (reloj | tiempos muertos | deshacer) para no tocar el vecino por error. */}
        <span aria-hidden className="mx-1 h-8 w-px bg-white/15" />
        {(["propio", "rival"] as const).map((eq) => {
          const quedan = tiemposMuertosRestantes(eventos, eq, (cronometro?.parte ?? 1) as 1 | 2, duracionParteMin);
          return (
            <button
              key={eq}
              onClick={() => registrarTiempoMuerto(eq)}
              disabled={finalizado || quedan === 0}
              aria-label={`${eq === "propio" ? "Tiempo muerto nuestro" : "Tiempo muerto del rival"} (quedan ${quedan})`}
              className="flex h-11 min-w-11 items-center justify-center gap-1 whitespace-nowrap rounded-[6px] bg-white/[.08] px-2 text-xs font-semibold text-white/80 disabled:pointer-events-none disabled:opacity-35"
            >
              {eq === "propio" ? (
                "TM"
              ) : compacto ? (
                tmRivalCorto
              ) : (
                <>
                  <span className="sm:hidden">{tmRivalCorto}</span>
                  <span className="hidden sm:inline">TM rival</span>
                </>
              )}
              <span className="stat-number text-[11px] text-white">· {quedan}</span>
            </button>
          );
        })}
        <span aria-hidden className="mx-1 h-8 w-px bg-white/15" />
        <button
          onClick={deshacer}
          disabled={toquesDesc.length === 0}
          aria-label="Deshacer último toque"
          className="flex h-11 w-11 items-center justify-center rounded-[6px] bg-white/[.08] text-white/70 disabled:pointer-events-none disabled:opacity-35"
        >
          <Undo2 size={17} />
        </button>
      </div>
    </div>
  );

  const overlayTiempoMuerto = tiempoMuerto && (
    <OverlayTiempoMuerto
      equipo={tiempoMuerto.equipo === "rival" ? partido.rival : (equipoNombre ?? "Nuestro equipo")}
      finMs={tiempoMuerto.finMs}
      onCerrar={() => setTiempoMuerto(null)}
    />
  );

  // Ataque-defensa: tira de propuesta y editor de alineaciones (pulsación
  // larga en "⇄"). La tira flota sobre las columnas de portería y acciones
  // (pantalla fija), sin tapar la de jugadores ni el botón de fase que la
  // cierra; en móvil vertical va en el flujo, justo debajo de ese botón.
  const tiraPropuestaEn = (className: string) =>
    adActivo &&
    tiraPropuesta && (
    <TiraPropuesta
      className={className}
      fase={tiraPropuesta.fase}
      pares={tiraPropuesta.pares}
      etiqueta={etiquetaJugador}
      compacto={compacto}
      onAlternar={(i) =>
        setTiraPropuesta((t) => t && { ...t, pares: t.pares.map((p, k) => (k === i ? { ...p, marcado: !p.marcado } : p)) })
      }
      onAplicar={aplicarPropuesta}
      onNinguno={descartarPropuesta}
    />
  );
  // 2' de un oficial: quién lo cumple, entre los que están en pista y no
  // excluidos (sin cambios registrados, cualquier convocado no excluido).
  const selectorCumpleEl = selectorCumple && oficialSel && (
    <SelectorCumpleExclusion
      oficial={nombresOficiales[oficialSel - 1]}
      candidatos={jugadores.filter((j) => (conRegistroPista ? seccionDe(j.id) === "pista" : !huecoDe(j.id)))}
      esPortero={(j) => esPortero(j.puesto)}
      compacto={compacto}
      onElegir={registrarExclusionOficial}
      onCerrar={() => setSelectorCumple(false)}
    />
  );
  const editorEl = adActivo && ad && editorAlineaciones && (
    <EditorAlineaciones
      estado={ad}
      jugadores={jugadores}
      esPortero={(j) => esPortero(j.puesto)}
      compacto={compacto}
      onAlternar={editarAlineacion}
      onBorrarTodo={borrarAlineaciones}
      onCerrar={() => setEditorAlineaciones(false)}
    />
  );
  const preguntaFaseEl = preguntaFase && !adActivo && (
    <PreguntaFase compacto={compacto} onElegir={encenderEnFase} onCerrar={() => setPreguntaFase(false)} />
  );

  // ── Móvil apaisado: pantalla fija a 4 columnas, sin scroll de página. Solo
  // la lista de jugadores y la cronología se desplazan dentro de su columna.
  // Sin panel de estadísticas (no cabe; está en la ficha técnica).
  if (compacto) {
    return (
      <div
        className="marcador-vivo fixed inset-0 z-50 flex flex-col bg-[#0d0d0f]"
        style={{ paddingLeft: "env(safe-area-inset-left)", paddingRight: "env(safe-area-inset-right)" }}
      >
        {cabecera}
        {overlayTiempoMuerto}
        {editorEl}
        {selectorCumpleEl}
        {preguntaFaseEl}
        <div className="shrink-0">{barraEstado}</div>
        <div className="relative grid min-h-0 flex-1 grid-cols-[112px_minmax(0,1fr)_minmax(0,250px)_132px] grid-rows-[minmax(0,1fr)] gap-2.5 p-2">
          <TexturaMarcador />
          {/* 8px de padding + 112px de columna + 10px de hueco. */}
          {tiraPropuestaEn("absolute left-[130px] right-2 top-2 z-20")}
          <div className="min-h-0">{bloqueJugadores(true)}</div>
          <div className="min-h-0">{bloqueZona(true)}</div>
          <div className="min-h-0">{accionesCompacto}</div>
          <div className="min-h-0 border-l border-white/[.07] pl-2.5">{bloqueCronologia(true)}</div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="marcador-vivo fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[#0d0d0f] lg:overflow-hidden"
      style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      {cabecera}
      {overlayTiempoMuerto}
      {editorEl}
      {selectorCumpleEl}
      {preguntaFaseEl}
      {/* Sticky: en el layout con scroll (móvil en vertical) la barra de
          estado/aviso se queda arriba; en pantalla fija ya no se mueve nada. */}
      <div className="sticky top-0 z-10 shrink-0 lg:hidden">{barraEstado}</div>

      {/* Tablet/ordenador (`lg:`): pantalla fija a 3 columnas — jugadores |
          portería + estadísticas | botones + cronología. Nada obliga a hacer
          scroll de página para registrar: la lista de jugadores y la
          cronología se desplazan dentro de su columna si son largas (y la
          columna de botones, solo si la pantalla es muy baja).
          Laterales con tope (jugadores ≤ 300 px, botones ≤ 400 px): todo el
          ancho que sobra va a la columna central. Por debajo de `lg` (móvil
          en vertical) no cabe todo: se apila y la página hace scroll.
          El envoltorio es el lienzo de la textura del marcador. */}
      <div className="relative lg:min-h-0 lg:flex-1">
      <TexturaMarcador />
      <div className="relative flex flex-col gap-4 p-3 lg:grid lg:h-full lg:grid-cols-[clamp(220px,18vw,300px)_minmax(0,1fr)_clamp(300px,24vw,400px)] lg:grid-rows-[minmax(0,1fr)] lg:gap-4 lg:px-4 lg:py-3 lg:[@media(max-height:640px)]:py-1.5">
        {/* Sobre las columnas de portería y botones (área de rejilla 2-3). */}
        <div className="hidden lg:contents">{tiraPropuestaEn("absolute inset-x-0 top-0 z-20 lg:col-[2/4] lg:row-[1]")}</div>
        <div className="lg:hidden">{bloqueJugadores(false)}</div>
        <div className="hidden min-h-0 lg:block">{bloqueJugadores(true)}</div>

        {/* Columna central (contenedor de tamaño): portería 3:2 lo más grande
            que quepa — ancho = mín(ancho de la columna, (alto − estadísticas −
            hueco − cabecera/rótulos de la portería) × 1,5) —, centrada, y
            SIEMPRE debajo las estadísticas en una franja del mismo ancho. */}
        <div className={cn("min-h-0 lg:[container-type:size]", CROMO_PORTERIA_LG)} style={{ "--alto-stats": `${ALTO_STATS_LG}px` } as React.CSSProperties}>
          <div className="flex flex-col gap-3 lg:mx-auto lg:h-full lg:w-[var(--ancho-porteria)] lg:justify-center lg:gap-2" style={{ "--ancho-porteria": ANCHO_PORTERIA_LG } as React.CSSProperties}>
            <div className="lg:hidden">{bloqueZona(false)}</div>
            <div className="hidden lg:block">{bloqueZona(false, true)}</div>
            <div className="shrink-0 lg:h-[var(--alto-stats)]">{panelStats}</div>
          </div>
        </div>

        <div className="flex min-h-0 flex-col gap-4 lg:overflow-y-auto lg:overscroll-contain">
          <div className="shrink-0">{accionesBlock}</div>
          <div className="border-t border-white/[.07] pt-3 lg:min-h-[180px] lg:flex-1">
            <div className="lg:hidden">{bloqueCronologia(false)}</div>
            <div className="hidden h-full lg:block">{bloqueCronologia(true)}</div>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}

/** Cuenta atrás del tiempo muerto, a pantalla completa sobre el registro. */
function OverlayTiempoMuerto({ equipo, finMs, onCerrar }: { equipo: string; finMs: number; onCerrar: () => void }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tiempo muerto"
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-3 bg-[#0d0d0f]/95"
    >
      <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--color-accent)]">Tiempo muerto</div>
      <div className="text-lg font-semibold text-white">{equipo}</div>
      <div className="stat-number text-[120px] leading-none text-white">{formatoReloj(Math.max(0, Math.ceil((finMs - Date.now()) / 1000)))}</div>
      <button onClick={onCerrar} className="h-11 rounded-[15px] bg-white px-8 text-sm font-semibold text-[var(--color-ink)]">
        Cerrar
      </button>
    </div>
  );
}

function GrupoBotones({
  titulo,
  cols,
  children,
}: {
  titulo: string;
  cols: 2 | 3 | 4;
  children: React.ReactNode;
}) {
  const colsClass = cols === 2 ? "grid-cols-2" : cols === 3 ? "grid-cols-3" : "grid-cols-4";
  return (
    <div>
      <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-white/60 grande:mb-1.5 grande:text-[12px]">{titulo}</div>
      <div className={cn("grid gap-1.5 grande:gap-2", colsClass)}>{children}</div>
    </div>
  );
}

function BotonAccion({
  label,
  color,
  count,
  armado,
  disabled,
  className,
  onClick,
}: {
  label: string;
  color: string;
  count: number;
  armado?: boolean;
  disabled?: boolean;
  className?: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex h-11 flex-col items-center justify-center gap-0.5 rounded-[6px] border px-1 text-center transition-colors active:scale-[0.96] disabled:opacity-35 disabled:pointer-events-none grande:h-14 grande:gap-1",
        armado ? "border-[var(--color-accent)] bg-[var(--color-accent)]/20" : "border-white/[.1] bg-white/[.05]",
        // Al final: lo que pasa el llamante (p. ej. un borde) prevalece sobre el por defecto.
        className,
      )}
    >
      <span className="text-[11px] font-medium leading-[1.1] text-white/90 grande:text-[13px]">{label}</span>
      <span className="stat-number text-[15px] leading-none grande:text-[19px]" style={{ color }}>
        {count}
      </span>
    </button>
  );
}

/**
 * Tarjeta de jugador tipo "dorsal de camiseta": el número manda (es lo que
 * se busca con la vista en pleno partido), el nombre debajo y una segunda
 * línea con su dato vivo — goles en el partido, o "Portero" para que el
 * portero se encuentre al instante (sus botones son otros). Seleccionado:
 * tarjeta blanca con el dorsal en rojo, imposible de confundir.
 *
 * overflow-hidden + truncate: bajo `lg:` la columna es fija (180px) y la
 * tarjeta pasa a w-full — un nombre largo se trunca en vez de salirse.
 */
function ChipJugador({
  nombre,
  numero,
  activo,
  portero,
  goles,
  exclusionRestante,
  exclusionPor = null,
  banquillo = false,
  temblando = false,
  tiempo = null,
  sanciones = { amarillas: 0, azules: 0, rojas: 0, exclusiones: 0 },
  compacto,
  onClick,
}: {
  nombre: string;
  numero: string;
  activo: boolean;
  portero: boolean;
  goles: number;
  /** Segundos que le quedan de exclusión (null si no está excluido): manda
   * sobre el resto de la segunda línea, también en móvil apaisado. */
  exclusionRestante: number | null;
  /** El 2' es de un oficial y este jugador solo lo cumple: "por Oscar". */
  exclusionPor?: string | null;
  /** En el banquillo (hay cambios registrados y no está en pista): tarjeta
   * atenuada para que de un vistazo se vea quién juega. */
  banquillo?: boolean;
  /** Cambio armado para este jugador: la tarjeta tiembla hasta que se toca a
   * alguien de la otra sección (o se vuelve a tocar para desarmar). */
  temblando?: boolean;
  /** Tiempo de pista (solo con cambios registrados): lo jugado en total en
   * el partido (mm:ss); en pista avanza en vivo y lleva el punto verde. */
  tiempo?: { texto: string; enPista: boolean } | null;
  /** Amonestaciones del partido: tarjetitas en la esquina superior derecha. */
  sanciones?: { amarillas: number; azules: number; rojas: number; exclusiones: number };
  /** Móvil apaisado: fila de 44px, solo dorsal + nombre (salvo exclusión). */
  compacto?: boolean;
  onClick: () => void;
}) {
  const excluido = exclusionRestante !== null;
  // "por Oscar" junto a la cuenta atrás si cabe; si no (fichas estrechas),
  // baja a una tercera línea y la tarjeta crece lo justo — nunca se corta.
  const conPor = excluido && !!exclusionPor;
  const textoGoles = goles > 0 ? `${goles} gol${goles === 1 ? "" : "es"}` : null;
  // Con tiempo de pista, la segunda línea es "tiempo · goles" (o "· PO"); en
  // móvil apaisado solo el tiempo, no cabe más.
  const detalle = excluido
    ? `2' · ${formatoReloj(exclusionRestante)}`
    : tiempo
      ? compacto
        ? ""
        : portero
          ? "PO"
          : (textoGoles ?? "")
      : portero
        ? "Portero"
        : (textoGoles ?? "");

  // Tarjetitas de amonestación, en orden: amarilla, azul, roja y una "2" por
  // cada exclusión (en balonmano la 3ª exclusión ya es descalificación).
  const iconosSancion: { fondo: string; borde?: string; texto?: string }[] = [
    ...Array.from({ length: sanciones.amarillas }, () => ({ fondo: "#f0c419" })),
    ...Array.from({ length: sanciones.azules }, () => ({ fondo: "#3d8ad6" })),
    ...Array.from({ length: sanciones.rojas }, () => ({ fondo: "var(--color-accent)" })),
    ...Array.from({ length: Math.min(sanciones.exclusiones, 3) }, () => ({ fondo: "#0d0d0f", borde: "rgba(255,255,255,.85)", texto: "2" })),
  ];
  const resumenSanciones = [
    sanciones.amarillas > 0 && (sanciones.amarillas === 1 ? "tarjeta amarilla" : `${sanciones.amarillas} amarillas`),
    sanciones.azules > 0 && (sanciones.azules === 1 ? "tarjeta azul" : `${sanciones.azules} azules`),
    sanciones.rojas > 0 && "tarjeta roja",
    sanciones.exclusiones > 0 && `${sanciones.exclusiones} exclusión${sanciones.exclusiones === 1 ? "" : "es"} de 2'`,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <button
      onClick={onClick}
      aria-pressed={activo}
      className={cn(
        "relative flex shrink-0 items-center overflow-hidden whitespace-nowrap rounded-[6px] border text-left transition-colors active:scale-[0.97] w-full min-w-0",
        compacto
          ? cn("w-full gap-1.5 py-1 pl-1 pr-2", conPor ? "min-h-11" : "h-11")
          : cn("gap-2.5 py-1.5 pl-1.5 pr-3.5", conPor ? "min-h-14 lg:min-h-12 grande:min-h-14" : "h-14 lg:h-12 grande:h-14"),
        activo ? "border-white bg-white" : banquillo ? "border-dashed border-white/[.14] bg-[#0d0d0f] opacity-70" : "border-white/[.1] bg-white/[.05]",
        temblando && "animate-temblor ring-2 ring-[var(--color-accent)] ring-offset-2 ring-offset-[#0d0d0f] motion-reduce:animate-none",
      )}
    >
      <span
        className={cn(
          "stat-number flex shrink-0 items-center justify-center self-stretch rounded-[4px] px-1 leading-none",
          compacto ? "min-w-8 text-lg" : "min-w-10 text-[22px] lg:min-w-9 lg:text-xl grande:min-w-11 grande:text-[24px]",
          activo
            ? "bg-[var(--color-accent)] text-white"
            : portero
              ? "border border-dashed border-white/40 text-white"
              : "bg-white/[.1] text-white",
        )}
      >
        {numero}
      </span>
      {iconosSancion.length > 0 && (
        <span
          className="pointer-events-none absolute right-2 top-1.5 flex items-start"
          aria-label={resumenSanciones}
          title={resumenSanciones}
        >
          {iconosSancion.map((s, i) => (
            <TarjetitaSancion key={i} indice={i} {...s} />
          ))}
        </span>
      )}
      <span className="flex min-w-0 flex-col leading-tight">
        {/* Solo el nombre deja hueco a las tarjetitas de la esquina; la segunda línea (tiempo, exclusión) usa el ancho completo. */}
        <span className={cn("truncate text-[13px] font-semibold grande:text-[15px]", activo ? "text-[var(--color-ink)]" : "text-white/90")} style={{ paddingRight: iconosSancion.length > 0 ? 16 + (iconosSancion.length - 1) * 6 : 0 }}>
          {nombre}
        </span>
        {(!compacto || excluido || tiempo) && (
          <span className={cn("flex min-w-0 items-center gap-1.5", conPor && "flex-wrap gap-y-0.5")}>
            {/* Tiempo de pista: punto verde + mm:ss en pista; minutos jugados en el banquillo. */}
            {tiempo && !excluido && (
              <span
                className={cn(
                  "stat-number flex shrink-0 items-center gap-1 text-[13px] leading-none",
                  activo ? "text-[var(--color-ink)]" : tiempo.enPista ? "text-white" : "text-white/70",
                )}
              >
                {tiempo.enPista && <span className="h-1.5 w-1.5 rounded-full bg-[#4ddc8a]" />}
                {tiempo.texto}
              </span>
            )}
            {detalle.trim() !== "" && (
              <span
                className={cn(
                  "truncate text-[11px] font-semibold uppercase tracking-[0.06em]",
                  excluido
                    ? "stat-number w-fit shrink-0 rounded-[3px] bg-[var(--color-accent)] px-1 text-[12px] tracking-normal text-white"
                    : activo
                      ? "text-[var(--color-ink)]/60"
                      : portero
                        ? "text-white/60"
                        : "text-[var(--color-accent)]",
                )}
              >
                {tiempo && !excluido ? `· ${detalle}` : detalle}
              </span>
            )}
            {excluido && exclusionPor && (
              <span className={cn("truncate text-[11px] font-semibold", activo ? "text-[var(--color-ink)]/70" : "text-white/70")}>por {exclusionPor}</span>
            )}
            {detalle.trim() === "" && !tiempo && <span className="text-[11px]">&nbsp;</span>}
          </span>
        )}
      </span>
    </button>
  );
}
