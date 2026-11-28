import { Fragment, useId, useMemo, useState, type ReactNode } from "react";
import { Check, ChevronDown, ChevronRight, Minus, X } from "lucide-react";
import {
  cabeceraNormalTiro, capitalizar, fraseNormalTiro, fraseViasTiro, nombreViaTiro, porcentaje, titularTiro, ZONA_EN_PALABRAS,
} from "@/lib/analitica/textos";
import {
  agruparPorPuesto, alternarGrupo, alternarJugador, estadoGrupo, NOMBRE_GRUPO, reporteTiro, resumenFiltro, sinPuerta, sujetoFiltro,
  type ComparacionTiro, type ConteoTiros, type Grupo, type JugadorFiltro, type MapaTiros,
} from "@/lib/analitica/tiro";
import type { EventosRow, JugadoresRow } from "@/types/database";
import { anchoTexto, useAncho } from "./medidas";
import { ETIQUETA_SECCION, SUBTITULO, TITULAR } from "./estilo";
import { nombresDe } from "./nombres";
import { ChipCerteza, ChipTono, SinCortarMarcadores } from "./Piezas";

/* ── Colores de desenlace: solo el gol (bueno para nosotros) lleva color. ── */

type ClaveDesenlace = "gol" | "parado" | "fuera" | "poste" | "sinResultado";
const DESENLACE: Record<ClaveDesenlace, { fondo: string; tinta: string; texto: (n: number) => string }> = {
  gol: { fondo: "var(--color-success)", tinta: "white", texto: (n) => `${n} ${n === 1 ? "gol" : "goles"}` },
  parado: { fondo: "#c9c5bd", tinta: "var(--color-ink)", texto: (n) => `${n} ${n === 1 ? "parado" : "parados"}` },
  fuera: { fondo: "#e3dfd8", tinta: "var(--color-ink)", texto: (n) => `${n} fuera` },
  poste: {
    fondo: "repeating-linear-gradient(135deg, #cfcac2 0 2px, #f1efeb 2px 6px)",
    tinta: "var(--color-ink)",
    texto: (n) => `${n} al poste`,
  },
  sinResultado: { fondo: "#f1efeb", tinta: "var(--color-text-muted)", texto: (n) => `${n} sin dato` },
};
const ORDEN_DESENLACE: ClaveDesenlace[] = ["gol", "parado", "fuera", "poste", "sinResultado"];
const CAMPO: Record<ClaveDesenlace, keyof ConteoTiros> = { gol: "goles", parado: "parados", fuera: "fuera", poste: "poste", sinResultado: "sinResultado" };
const RELLENO = 16;
const HUECO = 2;

/** Barra de desenlaces en orden fijo (gol, parado, fuera, poste), con la
 * etiqueta en el tramo si cabe; si no, en UNA fila debajo, bajo su tramo y
 * sin pisarse. La fila de debajo siempre reserva su alto: filtrar no mueve nada. */
function BarraTiro({ c, alto = 32, conEtiquetas = true }: { c: ConteoTiros; alto?: number; conEtiquetas?: boolean }) {
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const tramos = ORDEN_DESENLACE.map((k) => ({ k, n: c[CAMPO[k]] })).filter((t) => t.n > 0);
  const total = tramos.reduce((s, t) => s + t.n, 0);
  const descripcion = tramos.map((t) => DESENLACE[t.k].texto(t.n)).join(", ");
  const util = ancho != null ? ancho - HUECO * Math.max(0, tramos.length - 1) : null;
  let x = 0;
  const geo = tramos.map((t) => {
    const w = util != null ? (t.n / total) * util : 0;
    const texto = DESENLACE[t.k].texto(t.n);
    const g = { ...t, texto, izq: x, w, cabe: conEtiquetas && util != null && anchoTexto(texto) + RELLENO <= w };
    x += w + HUECO;
    return g;
  });
  // Etiquetas que no caben: debajo, en una fila, empujadas a la derecha si se pisan.
  let fin = 0;
  const debajo = geo
    .filter((g) => conEtiquetas && ancho != null && !g.cabe)
    .map((g) => {
      const w = anchoTexto(g.texto) + 14;
      const izq = Math.max(fin, Math.min(g.izq, (ancho ?? 0) - w));
      fin = izq + w + 10;
      return { ...g, izqEtiqueta: izq };
    });
  const desborda = debajo.length > 0 && fin - 10 > (ancho ?? 0);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div
        ref={ref}
        role="img"
        aria-label={total === 0 ? "Sin tiros" : descripcion}
        className="flex w-full overflow-hidden rounded-[6px] bg-[var(--color-card-hover)]"
        style={{ gap: HUECO, height: alto }}
      >
        {geo.map((g) => (
          <div
            key={g.k}
            title={g.texto}
            className="flex min-w-0 items-center overflow-hidden px-2"
            style={{ flex: `${g.n} 1 0%`, background: DESENLACE[g.k].fondo, color: DESENLACE[g.k].tinta }}
          >
            {g.cabe && <span className="whitespace-nowrap text-[12px] font-semibold leading-none">{g.texto}</span>}
          </div>
        ))}
      </div>
      {conEtiquetas && (
        <div aria-hidden className={desborda ? "flex flex-wrap gap-x-3 gap-y-0.5" : "relative h-[18px]"}>
          {debajo.map((g) => (
            <span
              key={g.k}
              className={`${desborda ? "" : "absolute top-0 "}flex items-center gap-1.5 whitespace-nowrap text-[12px] font-semibold leading-[18px] text-[var(--color-ink)]`}
              style={desborda ? undefined : { left: g.izqEtiqueta }}
            >
              <span className="h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ background: DESENLACE[g.k].fondo, boxShadow: "inset 0 0 0 1px rgba(0,0,0,.08)" }} />
              {g.texto}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Portería de volumen ───────────────────────────────────────────────── */

/** Sombreado por número de tiros a puerta (tinta, una sola escala para las
 * dos porterías), en cinco escalones que se saltan los grises medios: ahí ni
 * el texto negro ni el blanco llegan a 4.5:1. */
const ESCALONES = [0.07, 0.2, 0.34, 0.7, 0.86];
function fondoVolumen(n: number, max: number): { fondo: string; claro: boolean } {
  if (n === 0 || max === 0) return { fondo: "var(--color-card-hover)", claro: false };
  const a = ESCALONES[Math.min(ESCALONES.length - 1, Math.ceil((n / max) * ESCALONES.length) - 1)];
  return { fondo: `rgba(17, 17, 20, ${a})`, claro: a > 0.5 };
}

function MarcaFuera({ n, texto, sobreMarco }: { n: number; texto: string; sobreMarco?: boolean }) {
  const vacio = n === 0;
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-[6px] px-2 py-[3px] text-[12px] font-semibold leading-[1.2] ${
        sobreMarco
          ? vacio
            ? "border border-[var(--color-border)] bg-white text-[var(--color-text-faint)]"
            : "border border-[var(--color-ink)] bg-white text-[var(--color-ink)]"
          : vacio
            ? "border border-dashed border-[var(--color-border)] bg-white text-[var(--color-text-faint)]"
            : "border border-dashed border-[#9a9aa2] bg-white text-[var(--color-ink)]"
      }`}
    >
      {texto} <span className="stat-number text-[15px] leading-none">{n}</span>
    </span>
  );
}

function PorteriaVolumen({ titulo, mapa, max }: { titulo: string; mapa: MapaTiros; max: number }) {
  const c = mapa.conteo;
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <h4 className={SUBTITULO}>{titulo}</h4>
        <span className="text-[13px] text-[var(--color-text-muted)]">
          {c.tiros === 0 ? (
            "ningún tiro"
          ) : (
            <>
              <b className="stat-number text-[18px] font-normal text-[var(--color-ink)]">
                {c.goles}/{c.tiros}
              </b>{" "}
              · {porcentaje(c.goles / c.tiros)}
            </>
          )}
        </span>
      </div>
      {/* Lo de fuera va fuera del marco; lo del poste, sobre el larguero. Sin lado: no lo sabemos. */}
      <div className="relative rounded-[10px] border border-dashed border-[var(--color-border)] px-2.5 pb-0 pt-[46px] md:px-3">
        <div className="absolute inset-x-0 top-[5px] flex justify-center">
          <MarcaFuera n={c.fuera} texto="Fuera" />
        </div>
        <div className="relative rounded-t-[6px] border-x-[5px] border-t-[5px] border-[var(--color-ink)]">
          <div className="absolute inset-x-0 -top-[16px] z-10 flex justify-center">
            <MarcaFuera n={c.poste} texto="Poste" sobreMarco />
          </div>
          <div className="grid grid-cols-3 gap-px bg-[var(--color-border)]">
            {mapa.celdas.map((z) => {
              const { fondo, claro } = fondoVolumen(z.aPuerta, max);
              const etiqueta =
                z.aPuerta === 0
                  ? `${capitalizar(ZONA_EN_PALABRAS[z.zona])}: ningún tiro a puerta`
                  : `${capitalizar(ZONA_EN_PALABRAS[z.zona])}: ${z.goles} ${z.goles === 1 ? "gol" : "goles"} de ${z.aPuerta} a puerta`;
              return (
                <div
                  key={z.zona}
                  role="img"
                  aria-label={etiqueta}
                  title={etiqueta}
                  className="flex min-h-[64px] flex-col items-center justify-center gap-1 px-1 py-2 text-center md:min-h-[72px]"
                  style={{ background: fondo }}
                >
                  {z.aPuerta === 0 ? (
                    <span className="text-[13px] text-[var(--color-text-faint)]">—</span>
                  ) : (
                    <>
                      <span className="stat-number text-[22px] leading-none" style={{ color: claro ? "white" : "var(--color-ink)" }}>
                        {z.goles}/{z.aPuerta}
                      </span>
                      <span className="text-[11px] font-semibold leading-none" style={{ color: claro ? "white" : "var(--color-ink)" }}>
                        {porcentaje(z.goles / z.aPuerta)}
                      </span>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <figcaption className="min-h-[18px] text-[12px] leading-snug text-[var(--color-text-muted)]">
        {mapa.aPuertaSinZona > 0 && `Sin zona: ${mapa.aPuertaSinZona} a puerta sin la zona apuntada.`}
        {c.sinResultado > 0 && ` Sin resultado: ${c.sinResultado}.`}
      </figcaption>
    </figure>
  );
}

/* ── Filtro por jugadores ──────────────────────────────────────────────── */

function Casilla({ estado, oscuro = false }: { estado: "todos" | "algunos" | "ninguno"; oscuro?: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border-[1.5px] ${
        estado === "ninguno" ? "border-[#9a9aa2] bg-white" : oscuro ? "border-white bg-white text-[var(--color-ink)]" : "border-[var(--color-ink)] bg-[var(--color-ink)] text-white"
      }`}
    >
      {estado === "todos" && <Check size={13} strokeWidth={3} />}
      {estado === "algunos" && <Minus size={13} strokeWidth={3} />}
    </span>
  );
}

function PanelFiltro({
  grupos,
  seleccion,
  onCambiar,
  nombre,
}: {
  grupos: Grupo[];
  seleccion: ReadonlySet<string>;
  onCambiar: (s: Set<string>) => void;
  nombre: (j: JugadorFiltro) => string;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-card-hover)] p-3 md:p-4">
      <p className="text-[12px] leading-snug text-[var(--color-text-muted)]">
        Toca un puesto para elegirlos a todos, o jugadores sueltos. Solo salen quienes tiraron en este partido.
      </p>
      <ul className="flex flex-col gap-2.5">
        {grupos.map((g) => {
          const ids = g.jugadores.map((j) => j.id);
          const estado = estadoGrupo(ids, seleccion);
          const n = ids.filter((id) => seleccion.has(id)).length;
          return (
            <li key={g.grupo} className="flex flex-col gap-1.5 md:flex-row md:items-start md:gap-3">
              <button
                type="button"
                onClick={() => onCambiar(alternarGrupo(seleccion, ids))}
                aria-pressed={estado === "todos" ? true : estado === "algunos" ? "mixed" : false}
                className="flex min-h-[44px] shrink-0 items-center gap-2 rounded-[10px] px-2 text-left text-[13px] font-bold text-[var(--color-ink)] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-accent)] md:w-[10.5rem]"
              >
                <Casilla estado={estado} />
                {NOMBRE_GRUPO[g.grupo]}
                <span className="font-semibold text-[var(--color-text-muted)]">
                  {estado === "algunos" ? `${n} de ${ids.length}` : ids.length}
                </span>
              </button>
              <div className="flex flex-wrap gap-1.5">
                {g.jugadores.map((j) => {
                  const on = seleccion.has(j.id);
                  return (
                    <button
                      key={j.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => onCambiar(alternarJugador(seleccion, j.id))}
                      className={`flex min-h-[44px] items-center gap-1.5 rounded-[10px] border px-3 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-accent)] ${
                        on
                          ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-white"
                          : "border-[var(--color-border)] bg-white text-[var(--color-ink)] hover:border-[#cfcac2]"
                      }`}
                    >
                      {j.dorsal != null && <span className={`stat-number text-[15px] leading-none ${on ? "text-white/75" : "text-[var(--color-text-muted)]"}`}>{j.dorsal}</span>}
                      {nombre(j)}
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ── Filas ─────────────────────────────────────────────────────────────── */

function FraseNormal({ c, tipo }: { c: ComparacionTiro; tipo: "acierto" | "fuera" }) {
  return (
    <li className="flex h-[24px] items-center gap-2 overflow-hidden text-[13px] leading-none text-[var(--color-ink)]">
      <span className="whitespace-nowrap">{fraseNormalTiro(tipo, c)}</span>
      <ChipTono tono={c.tono}>{c.tono === "igual" ? "como siempre" : c.tono === "bueno" ? "mejor" : "peor"}</ChipTono>
      {c.certeza && <ChipCerteza certeza={c.certeza} />}
    </li>
  );
}

function Cifra({ titulo, children, pie }: { titulo: string; children: ReactNode; pie: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className={SUBTITULO}>{titulo}</span>
      <span className="stat-number text-[40px] leading-[0.9] text-[var(--color-ink)] md:text-[44px]">{children}</span>
      <span className="text-[12px] leading-snug text-[var(--color-text-muted)]">{pie}</span>
    </div>
  );
}

/* ── Sección ───────────────────────────────────────────────────────────── */

/** "¿Cómo tiramos?": el informe llano de nuestros tiros (todos, sin comparar
 * zona a zona: eso es "Porterías"), con filtro por jugadores y puesto. */
export function SeccionTiro({
  tiros,
  temporada,
  jugadores,
  incompleto,
  onSeleccionar,
}: {
  tiros: EventosRow[];
  temporada: EventosRow[];
  jugadores: JugadoresRow[];
  /** Las acciones no suman el resultado oficial: se avisa de que solo cuenta lo registrado. */
  incompleto: boolean;
  onSeleccionar: (j: JugadoresRow) => void;
}) {
  const nombres = useMemo(() => nombresDe(jugadores), [jugadores]);
  const [seleccion, setSeleccion] = useState<Set<string>>(() => new Set());
  const [abierto, setAbierto] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.("(min-width: 1024px)").matches);
  const idPanel = useId();

  const todos = useMemo(() => reporteTiro(tiros, temporada), [tiros, temporada]);
  const r = useMemo(() => (seleccion.size === 0 ? todos : reporteTiro(tiros, temporada, seleccion)), [todos, tiros, temporada, seleccion]);

  // Solo quien tiró y está en la plantilla se puede elegir.
  const grupos = useMemo(
    () =>
      agruparPorPuesto(
        todos.jugadores.flatMap((f) => {
          const j = nombres.jugador(f.jugadorId);
          return j ? [{ id: j.id, nombre: j.nombre, dorsal: j.dorsal, puesto: j.puesto }] : [];
        }),
      ),
    [todos, nombres],
  );
  const corto = (j: JugadorFiltro) => nombres.nombre(j.id) || j.nombre;
  const resumen = resumenFiltro(seleccion, grupos, corto);
  const filtrando = seleccion.size > 0;
  const titular = titularTiro(r.total, r.siete.conteo, sujetoFiltro(seleccion, grupos, corto));
  const maxZona = Math.max(r.juego.maxZona, r.siete.maxZona);
  const frasesVias = fraseViasTiro(r.vias);
  const maxVia = Math.max(1, ...r.vias.map((v) => v.conteo.tiros));

  if (todos.total.tiros === 0) {
    return (
      <section aria-labelledby="ficha-tiro" className="scroll-mt-4">
        <h2 id="ficha-tiro" tabIndex={-1} className={ETIQUETA_SECCION}>
          ¿Cómo tiramos?
        </h2>
        <div className="card-surface p-4 md:p-6">
          <p className={TITULAR}>Sin tiros registrados</p>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="ficha-tiro" className="scroll-mt-4">
      <h2 id="ficha-tiro" tabIndex={-1} className={ETIQUETA_SECCION}>
        ¿Cómo tiramos?
      </h2>
      <div className="card-surface flex flex-col gap-5 p-4 md:p-6">
        {/* Alto reservado: al filtrar, el titular cambia sin mover lo de abajo. */}
        <p className={`${TITULAR} min-h-[4.2em] md:min-h-[3.15em] lg:min-h-[2.1em]`} aria-live="polite">
          <SinCortarMarcadores texto={titular} />
        </p>
        {incompleto && (
          <p role="note" className="-mt-3 text-[12px] leading-snug text-[var(--color-text-muted)]">
            Cuenta solo los tiros registrados: faltan acciones para llegar al resultado del partido.
          </p>
        )}

        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-expanded={abierto}
              aria-controls={idPanel}
              onClick={() => setAbierto((a) => !a)}
              className="flex min-h-[44px] items-center gap-2 rounded-[12px] border border-[var(--color-ink)] bg-white px-3.5 text-[14px] font-semibold text-[var(--color-ink)] hover:bg-[var(--color-card-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
            >
              Filtrar por jugadores
              {filtrando && (
                <span className="stat-number flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-[var(--color-ink)] px-1.5 text-[14px] leading-none text-white">
                  {seleccion.size}
                </span>
              )}
              <ChevronDown size={18} aria-hidden className={`transition-transform ${abierto ? "rotate-180" : ""}`} />
            </button>
          </div>
          <div id={idPanel} hidden={!abierto}>
            {abierto && <PanelFiltro grupos={grupos} seleccion={seleccion} onCambiar={setSeleccion} nombre={corto} />}
          </div>
          {/* Alto fijo con o sin el botón de volver: filtrar no mueve las porterías. */}
          <div className="flex min-h-[44px] items-center gap-2">
            <p className="min-w-0 flex-1 truncate text-[13px] text-[var(--color-text-muted)]" title={resumen} aria-live="polite">
              Mostrando: <b className="font-semibold text-[var(--color-ink)]">{resumen}</b>
            </p>
            {filtrando && (
              <button
                type="button"
                onClick={() => setSeleccion(new Set())}
                className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[12px] border border-[var(--color-border)] bg-white px-3 text-[13px] font-semibold text-[var(--color-ink)] hover:bg-[var(--color-card-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
              >
                <X size={15} aria-hidden />
                Todo el equipo
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-3 sm:gap-6">
            <Cifra titulo="Tiros" pie="7 m incluidos">
              {r.total.tiros}
            </Cifra>
            <Cifra titulo="Goles" pie={`de ${r.total.tiros} ${r.total.tiros === 1 ? "tiro" : "tiros"}`}>
              {r.total.goles}
            </Cifra>
            <Cifra titulo="Acierto" pie="de los tiros, gol">
              {r.total.tiros > 0 ? porcentaje(r.total.goles / r.total.tiros) : "—"}
            </Cifra>
          </div>
          <BarraTiro c={r.total} />
          {/* Tres líneas fijas (cabecera y dos comparaciones), haya o no temporada. */}
          <div className="flex h-[78px] flex-col gap-1">
            {r.normal.disponible ? (
              <>
                <p className="text-[12px] font-semibold leading-[18px] text-[var(--color-text-muted)]">{cabeceraNormalTiro(filtrando ? "jugadores" : "equipo")}</p>
                <ul className="flex flex-col gap-1">
                  <FraseNormal c={r.normal.valor.acierto} tipo="acierto" />
                  <FraseNormal c={r.normal.valor.fuera} tipo="fuera" />
                </ul>
              </>
            ) : (
              <p className="text-[13px] leading-snug text-[var(--color-text-muted)]">{r.total.tiros === 0 ? "Sin tiros con este filtro." : `${r.normal.motivo}.`}</p>
            )}
          </div>
          <p className="text-[12px] leading-snug text-[var(--color-text-muted)]">
            El acierto es de cada 100 tiros; los «goles por ataque» de «¿Cómo atacamos?» cuentan también las pérdidas.
          </p>
        </div>

        <div className="flex flex-col gap-3 border-t border-[var(--color-border)] pt-4">
          <h3 className={SUBTITULO}>A dónde fueron</h3>
          <p className="text-[13px] leading-snug text-[var(--color-text-muted)]">
            En cada zona, goles de los tiros a puerta que fueron allí; cuanto más oscura, más tiros. Fuera y al poste solo sabemos que no fueron
            dentro, no por qué lado. Lo normal de cada zona está en «¿Dónde tiramos y dónde nos tiraron?».
          </p>
          <div className="grid grid-cols-1 gap-x-8 gap-y-5 md:grid-cols-2">
            <PorteriaVolumen titulo="Juego abierto" mapa={r.juego} max={maxZona} />
            <PorteriaVolumen titulo="7 metros" mapa={r.siete} max={maxZona} />
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-[var(--color-border)] pt-4">
          <h3 className={SUBTITULO}>Por posición de lanzamiento</h3>
          <p className="min-h-[1.3em] text-[13px] leading-snug text-[var(--color-ink)]">{frasesVias ?? "Ninguna posición llegó a 3 tiros."}</p>
          {r.vias.length === 0 ? (
            <p className="text-[13px] text-[var(--color-text-muted)]">Sin tiros con este filtro.</p>
          ) : (
            <ul className="divide-y divide-[var(--color-border)]">
              {r.vias.map((v) => (
                <li
                  key={v.via}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 py-2.5 md:grid-cols-[8.5rem_minmax(0,1fr)_11rem]"
                >
                  <span className="text-[14px] font-semibold text-[var(--color-ink)]">{nombreViaTiro(v.via)}</span>
                  <div className="col-span-2 row-start-2 md:col-span-1 md:row-start-auto">
                    <div style={{ width: `${(v.conteo.tiros / maxVia) * 100}%` }}>
                      <BarraTiro c={v.conteo} alto={10} conEtiquetas={false} />
                    </div>
                  </div>
                  <span className="col-start-2 row-start-1 flex items-baseline justify-end gap-2 whitespace-nowrap text-[12px] text-[var(--color-text-muted)] md:col-start-auto md:row-start-auto">
                    <b className="stat-number text-[20px] font-normal leading-none text-[var(--color-ink)]">
                      {v.conteo.goles}/{v.conteo.tiros}
                    </b>
                    {porcentaje(v.conteo.goles / v.conteo.tiros)}
                    {sinPuerta(v.conteo) > 0 && <span>· {sinPuerta(v.conteo)} fuera{v.conteo.poste > 0 ? "/poste" : ""}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <TablaJugadores filas={todos.jugadores} jugadores={jugadores} seleccion={seleccion} onFiltro={setSeleccion} onSeleccionar={onSeleccionar} />
      </div>
    </section>
  );
}

function TablaJugadores({
  filas,
  jugadores,
  seleccion,
  onFiltro,
  onSeleccionar,
}: {
  filas: ReturnType<typeof reporteTiro>["jugadores"];
  jugadores: JugadoresRow[];
  seleccion: ReadonlySet<string>;
  onFiltro: (s: Set<string>) => void;
  onSeleccionar: (j: JugadoresRow) => void;
}) {
  const nombres = nombresDe(jugadores);
  const cols = "md:grid-cols-[minmax(0,1fr)_5.5rem_3.5rem_4rem_5rem_3.5rem]";
  return (
    <div className="flex flex-col gap-2 border-t border-[var(--color-border)] pt-4">
      <h3 className={SUBTITULO}>Por jugador</h3>
      <p className="text-[13px] leading-snug text-[var(--color-text-muted)]">
        Todos los que tiraron, por goles. La casilla lo añade al filtro; toca el nombre para ver su ficha.
      </p>
      <div className="flex flex-col">
        <div aria-hidden className="hidden grid-cols-[44px_minmax(0,1fr)] border-b border-[var(--color-border)] pb-1.5 md:grid">
          <span />
          <div className={`grid items-end gap-x-2 px-2 text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--color-text-faint)] ${cols}`}>
            <span>Jugador</span>
            <span className="text-right">
              Goles/tiros
            </span>
            <span className="text-right">
              %
            </span>
            <span className="text-right">
              Parados
            </span>
            <span className="text-right">
              Fuera/poste
            </span>
            <span className="text-right">
              7 m
            </span>
          </div>
        </div>
        {filas.map((f) => {
          const j = nombres.jugador(f.jugadorId);
          const on = !!j && seleccion.has(j.id);
          const nombre = j?.nombre ?? (f.jugadorId ? "Jugador" : "Sin jugador");
          const c = f.conteo;
          // Móvil: solo lo que pasó (sin ceros); escritorio: columnas.
          const detalle = [
            c.parados > 0 && `${c.parados} ${c.parados === 1 ? "parado" : "parados"}`,
            c.fuera > 0 && `${c.fuera} fuera`,
            c.poste > 0 && `${c.poste} al poste`,
            c.sinResultado > 0 && `${c.sinResultado} sin dato`,
            f.siete.tiros > 0 && `7 m: ${f.siete.goles} de ${f.siete.tiros}`,
          ].filter((t): t is string => !!t);
          if (detalle.length === 0) detalle.push(c.goles === c.tiros ? "todo gol" : "sin más datos");
          const datos = (
            <>
              <span className="flex min-w-0 items-baseline gap-2">
                <span className="stat-number w-6 shrink-0 text-right text-[16px] text-[var(--color-text-muted)]">{j?.dorsal ?? "–"}</span>
                <span className="min-w-0 truncate text-[14px] font-semibold text-[var(--color-ink)]">{nombre}</span>
              </span>
              {/* Móvil: cifras a la derecha y detalle debajo; escritorio: columnas. */}
              <span className="flex items-baseline justify-end gap-2 whitespace-nowrap md:contents">
                <span className="stat-number text-right text-[18px] leading-none text-[var(--color-ink)]">
                  {c.goles}/{c.tiros}
                </span>
                <span className="text-right text-[13px] font-semibold text-[var(--color-ink)]">
                  {porcentaje(c.goles / c.tiros)}
                </span>
              </span>
              <span className="col-span-2 pl-8 text-[12px] leading-snug text-[var(--color-text-muted)] md:hidden">
                {detalle.map((t, i) => (
                  <Fragment key={t}>
                    {i > 0 && " · "}
                    <span className="whitespace-nowrap">{t}</span>
                  </Fragment>
                ))}
              </span>
              <span className="hidden md:contents">
                <span className="text-right text-[13px] text-[var(--color-ink)]">{c.parados}</span>
                <span className="text-right text-[13px] text-[var(--color-ink)]">
                  {c.fuera}/{c.poste}
                </span>
                <span className="text-right text-[13px] text-[var(--color-ink)]">
                  {f.siete.tiros > 0 ? `${f.siete.goles}/${f.siete.tiros}` : <span className="text-[var(--color-text-faint)]">—</span>}
                </span>
              </span>
            </>
          );
          const claseDatos = `grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-2 py-2.5 text-left ${cols}`;
          return (
            <div
              key={f.jugadorId ?? "sin"}
              className={`grid grid-cols-[44px_minmax(0,1fr)] items-stretch border-b border-[var(--color-border)] last:border-b-0 ${on ? "bg-[rgba(17,17,20,0.05)]" : ""}`}
            >
              <span className="flex items-center justify-center">
                {j && (
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-label={on ? `Quitar a ${nombre} del filtro` : `Añadir a ${nombre} al filtro`}
                    onClick={() => onFiltro(alternarJugador(seleccion, j.id))}
                    className="flex h-11 w-11 items-center justify-center rounded-[10px] hover:bg-[var(--color-card-hover)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--color-accent)]"
                  >
                    <Casilla estado={on ? "todos" : "ninguno"} />
                  </button>
                )}
              </span>
              {j ? (
                <button
                  type="button"
                  onClick={() => onSeleccionar(j)}
                  aria-label={`${nombre}: ${c.goles} de ${c.tiros}. Ver su ficha del partido`}
                  className={`group relative ${claseDatos} rounded-[10px] pr-7 hover:bg-[var(--color-card-hover)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--color-accent)] md:pr-7`}
                >
                  {datos}
                  <ChevronRight size={16} aria-hidden className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[var(--color-text-faint)] transition-transform group-hover:translate-x-0.5" />
                </button>
              ) : (
                <div className={`${claseDatos} pr-7`}>{datos}</div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
