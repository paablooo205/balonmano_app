import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { TarjetitaSancion } from "@/components/partido/TarjetitaSancion";
import type { JugadoresRow } from "@/types/database";

/**
 * Cuerpo técnico en el registro en vivo (spec 2026-11-07 §6): las dos fichas
 * de oficial de banquillo (seleccionables como un jugador, solo para
 * Amarilla / 2' / Roja), su edición de nombre (pulsación larga) y el
 * selector de quién cumple un 2' de oficial. El estado y los registros
 * viven en `ContadoresEnVivo`.
 */

export type SancionesOficial = { amarillas: number; rojas: number; exclusiones: number };

/** Rótulo + dos fichas de oficial. Pulsación larga en una ficha: editor de
 * nombre en línea (Guardar / Escape). */
export function BloqueCuerpoTecnico({
  nombres,
  seleccionado,
  sanciones,
  compacto,
  disabled,
  editando,
  errorGuardado,
  onSeleccionar,
  onEditar,
  onGuardarNombre,
  onCancelarEdicion,
}: {
  nombres: [string, string];
  seleccionado: 1 | 2 | null;
  sanciones: [SancionesOficial, SancionesOficial];
  compacto: boolean;
  disabled?: boolean;
  editando: 1 | 2 | null;
  errorGuardado: string | null;
  onSeleccionar: (n: 1 | 2) => void;
  onEditar: (n: 1 | 2) => void;
  onGuardarNombre: (n: 1 | 2, nombre: string) => void;
  onCancelarEdicion: () => void;
}) {
  return (
    // Fijo al pie de la columna de jugadores: una raya lo separa de la lista.
    // Móvil apaisado: sin rótulo (cada píxel de alto es para los jugadores);
    // las fichas "E1"/"E2" ya dicen qué son. En pantalla fija poco alta
    // (portátil al 150 %), tampoco.
    <div role="group" aria-label="Cuerpo técnico" className="flex shrink-0 flex-col gap-1.5 border-t border-white/[.08] pt-2">
      {!compacto && <div className="text-[11px] font-bold uppercase tracking-[0.1em] text-white/60 lg:[@media(max-height:640px)]:hidden">Cuerpo técnico</div>}
      {editando ? (
        <EditorNombre
          key={editando}
          inicial={nombres[editando - 1]}
          n={editando}
          compacto={compacto}
          onGuardar={(nombre) => onGuardarNombre(editando, nombre)}
          onCancelar={onCancelarEdicion}
        />
      ) : (
        <div className="grid grid-cols-2 gap-1.5">
          {([1, 2] as const).map((n) => (
            <ChipOficial
              key={n}
              n={n}
              nombre={nombres[n - 1]}
              activo={seleccionado === n}
              sanciones={sanciones[n - 1]}
              compacto={compacto}
              disabled={disabled}
              onPulsar={() => onSeleccionar(n)}
              onMantener={() => onEditar(n)}
            />
          ))}
        </div>
      )}
      {errorGuardado && <div className="text-[11px] font-semibold text-[var(--color-accent)]">{errorGuardado}</div>}
    </div>
  );
}

function ChipOficial({
  n,
  nombre,
  activo,
  sanciones,
  compacto,
  disabled,
  onPulsar,
  onMantener,
}: {
  n: 1 | 2;
  nombre: string;
  activo: boolean;
  sanciones: SancionesOficial;
  compacto: boolean;
  disabled?: boolean;
  onPulsar: () => void;
  onMantener: () => void;
}) {
  const temporizador = useRef<number | null>(null);
  const fueLargo = useRef(false);
  const cancelar = () => {
    if (temporizador.current !== null) window.clearTimeout(temporizador.current);
    temporizador.current = null;
  };
  // Mismas tarjetitas que la tarjeta de jugador (mismo tamaño y orden).
  const iconos: { fondo: string; borde?: string; texto?: string }[] = [
    ...Array.from({ length: sanciones.amarillas }, () => ({ fondo: "#f0c419" })),
    ...Array.from({ length: sanciones.rojas }, () => ({ fondo: "var(--color-accent)" })),
    ...Array.from({ length: sanciones.exclusiones }, () => ({ fondo: "#0d0d0f", borde: "rgba(255,255,255,.85)", texto: "2" })),
  ];
  const resumen = [
    sanciones.amarillas > 0 && `${sanciones.amarillas} amarilla${sanciones.amarillas === 1 ? "" : "s"}`,
    sanciones.rojas > 0 && "roja",
    sanciones.exclusiones > 0 && `${sanciones.exclusiones} exclusión${sanciones.exclusiones === 1 ? "" : "es"} de 2'`,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <button
      type="button"
      aria-pressed={activo}
      disabled={disabled}
      aria-label={`${nombre}, oficial ${n}${resumen ? ` (${resumen})` : ""}. Mantén pulsado para cambiar el nombre`}
      title="Mantén pulsado para cambiar el nombre"
      onPointerDown={() => {
        fueLargo.current = false;
        cancelar();
        temporizador.current = window.setTimeout(() => {
          fueLargo.current = true;
          temporizador.current = null;
          onMantener();
        }, 550);
      }}
      onPointerUp={cancelar}
      onPointerLeave={cancelar}
      onPointerCancel={cancelar}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        if (fueLargo.current) {
          fueLargo.current = false;
          return;
        }
        onPulsar();
      }}
      style={{ WebkitTouchCallout: "none", touchAction: "manipulation" }}
      className={cn(
        "relative flex h-11 min-w-0 select-none items-center gap-1 overflow-hidden rounded-[6px] border text-left transition-colors active:scale-[0.97] disabled:pointer-events-none disabled:opacity-35",
        // Móvil apaisado (fichas de ~50px): "E1" encima del nombre.
        compacto ? "flex-col items-start justify-center gap-0.5 px-1.5" : "px-1.5",
        activo ? "border-white bg-white" : "border-white/[.1] bg-white/[.05]",
      )}
    >
      <span
        className={cn(
          "stat-number flex shrink-0 items-center justify-center rounded-[4px] px-0.5 leading-none",
          compacto ? "h-4 min-w-5 text-[11px]" : "h-7 min-w-6 text-[13px]",
          activo ? "bg-[var(--color-accent)] text-white" : "bg-white/[.1] text-white/80",
        )}
      >
        E{n}
      </span>
      <span
        className={cn(
          "min-w-0 max-w-full truncate font-semibold",
          compacto ? "text-[11px] leading-tight" : "flex-1 text-[12px]",
          activo ? "text-[var(--color-ink)]" : "text-white/90",
        )}
      >
        {nombre}
      </span>
      {iconos.length > 0 && (
        <span className="pointer-events-none absolute right-1 top-1 flex items-start" aria-hidden>
          {iconos.map((s, i) => (
            <TarjetitaSancion key={i} indice={i} {...s} />
          ))}
        </span>
      )}
    </button>
  );
}

function EditorNombre({
  inicial,
  n,
  compacto,
  onGuardar,
  onCancelar,
}: {
  inicial: string;
  n: 1 | 2;
  compacto: boolean;
  onGuardar: (nombre: string) => void;
  onCancelar: () => void;
}) {
  const [valor, setValor] = useState(inicial.startsWith("Entrenador ") ? "" : inicial);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <form
      className={cn("flex gap-1", compacto && "flex-col")}
      onSubmit={(e) => {
        e.preventDefault();
        onGuardar(valor);
      }}
    >
      <input
        ref={ref}
        value={valor}
        onChange={(e) => setValor(e.target.value)}
        onKeyDown={(e) => {
          // Que ninguna tecla llegue a los atajos globales de la pantalla en
          // vivo ("z" = deshacer): escribir "Gonzalo" borraba acciones.
          e.stopPropagation();
          if (e.key === "Escape") onCancelar();
        }}
        maxLength={30}
        placeholder={`Entrenador ${n}`}
        aria-label={`Nombre del oficial ${n}`}
        className="h-11 min-w-0 flex-1 rounded-[6px] border border-white/[.3] bg-white/[.08] px-2 text-[13px] font-semibold text-white placeholder:text-white/40 focus:border-white focus:outline-none"
      />
      <div className="flex gap-1">
        <button type="submit" className="flex h-11 min-w-11 flex-1 items-center justify-center rounded-[6px] bg-[var(--color-accent)] px-2 text-xs font-semibold text-white">
          Guardar
        </button>
        <button
          type="button"
          onClick={onCancelar}
          aria-label="Cancelar"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] bg-white/[.08] text-white/70"
        >
          <X size={16} />
        </button>
      </div>
    </form>
  );
}

/** "¿Quién cumple los 2'?": jugadores en pista (no excluidos) para el 2' de
 * un oficial. Se cierra tocando fuera. */
export function SelectorCumpleExclusion({
  oficial,
  candidatos,
  esPortero,
  compacto,
  onElegir,
  onCerrar,
}: {
  oficial: string;
  candidatos: JugadoresRow[];
  esPortero: (j: JugadoresRow) => boolean;
  compacto: boolean;
  onElegir: (jugadorId: string) => void;
  onCerrar: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-3"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCerrar();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="¿Quién cumple los 2'?"
        className="flex max-h-full w-full max-w-[560px] flex-col overflow-hidden rounded-[14px] border border-white/[.12] bg-[var(--color-ink)] shadow-[0_12px_40px_rgba(0,0,0,.6)]"
      >
        <div className={cn("flex shrink-0 items-center gap-2 border-b border-white/[.09]", compacto ? "px-3 py-1" : "px-4 py-2")}>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--color-accent)]">2' a {oficial}</div>
            <div className={cn("font-display font-bold uppercase leading-none text-white", compacto ? "text-[18px]" : "text-[22px]")}>
              ¿Quién cumple los 2'?
            </div>
          </div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="flex h-11 w-11 items-center justify-center rounded-[6px] text-white/70">
            <X size={18} />
          </button>
        </div>
        {candidatos.length === 0 ? (
          <div className="p-4 text-center text-sm text-white/60">No hay nadie en pista que pueda cumplirlos.</div>
        ) : (
          <div className={cn("grid min-h-0 gap-1.5 overflow-y-auto overscroll-contain", compacto ? "grid-cols-4 p-2" : "grid-cols-2 p-4 sm:grid-cols-3")}>
            {candidatos.map((j) => (
              <button
                key={j.id}
                type="button"
                onClick={() => onElegir(j.id)}
                className="flex h-11 min-w-0 items-center gap-1.5 rounded-[6px] border border-white/[.1] bg-white/[.05] px-1.5 text-left text-white/90 transition-colors active:scale-[0.97]"
              >
                <span
                  className={cn(
                    "stat-number flex h-8 min-w-8 shrink-0 items-center justify-center rounded-[4px] text-[17px] leading-none",
                    esPortero(j) ? "border border-dashed border-white/40" : "bg-white/[.1]",
                  )}
                >
                  {j.dorsal ?? "—"}
                </span>
                <span className="truncate text-[13px] font-semibold">{j.nombre.split(" ")[0]}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
