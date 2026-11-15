import { useRef } from "react";
import { ArrowLeftRight, X } from "lucide-react";
import { MAX_EN_PISTA, type ParCambio } from "@/lib/ataqueDefensa";
import { cn } from "@/lib/utils";
import type { EstadoAtaqueDefensa, FaseAtaqueDefensa, JugadoresRow } from "@/types/database";

/**
 * Piezas de UI de los cambios ataque-defensa del registro en vivo (spec
 * 2026-11-07). La lógica vive en `@/lib/ataqueDefensa`; el estado y los
 * registros, en `ContadoresEnVivo`.
 */

const NOMBRE_FASE: Record<FaseAtaqueDefensa, string> = { ataque: "Ataque", defensa: "Defensa" };
const CORTO_FASE: Record<FaseAtaqueDefensa, string> = { ataque: "ATQ", defensa: "DEF" };

/** Interruptor "Ataque-defensa" del rótulo "En pista". */
export function InterruptorAtaqueDefensa({
  activo,
  compacto,
  disabled,
  onCambiar,
}: {
  activo: boolean;
  compacto: boolean;
  disabled?: boolean;
  onCambiar: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label="Cambios ataque-defensa"
      title="Cambios ataque-defensa"
      onClick={onCambiar}
      disabled={disabled}
      className={cn("flex h-11 min-w-11 shrink-0 items-center gap-1.5 disabled:opacity-35", compacto ? "w-full justify-between" : "justify-end")}
    >
      <span className={cn("text-[11px] font-bold normal-case tracking-normal", activo ? "text-white" : "text-white/60")}>
        {compacto ? "Atq-Def" : "Ataque-defensa"}
      </span>
      <span
        aria-hidden
        className={cn(
          "relative h-[18px] w-8 shrink-0 rounded-full transition-colors",
          activo ? "bg-[var(--color-accent)]" : "bg-white/[.18]",
        )}
      >
        <span
          className={cn(
            "absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white transition-[left]",
            activo ? "left-[16px]" : "left-[2px]",
          )}
        />
      </span>
    </button>
  );
}

/** Fase actual + botón grande "⇄ Defensa/Ataque" (la fase a la que se pasa).
 * Pulsación larga: editor de alineaciones. `avisando`: una acción ha cambiado
 * la posesión y la fase no es la que toca — solo se ilumina, no cambia nada. */
export function BotonCambioFase({
  fase,
  compacto,
  vertical,
  avisando,
  armado,
  disabled,
  onPulsar,
  onMantener,
}: {
  fase: FaseAtaqueDefensa;
  compacto: boolean;
  vertical: boolean;
  avisando: boolean;
  /** Tira de propuesta abierta: el botón la cierra. */
  armado: boolean;
  disabled?: boolean;
  onPulsar: () => void;
  onMantener: () => void;
}) {
  const destino: FaseAtaqueDefensa = fase === "ataque" ? "defensa" : "ataque";
  const temporizador = useRef<number | null>(null);
  const fueLargo = useRef(false);
  const cancelar = () => {
    if (temporizador.current !== null) window.clearTimeout(temporizador.current);
    temporizador.current = null;
  };
  return (
    <div className={cn("flex shrink-0", vertical ? "flex-col gap-1" : "items-center gap-3")}>
      {/* Móvil apaisado: la fase actual va dentro del botón (no sobra alto).
          Igual en pantalla fija (`lg:`) poco alta: el alto es para la lista. */}
      {!compacto && (
        <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[11px] font-bold uppercase tracking-[0.1em] text-white/60 lg:[@media(max-height:640px)]:hidden">
          <span className={cn("h-1.5 w-1.5 rounded-full", fase === "ataque" ? "bg-[var(--color-accent)]" : "bg-white")} />
          En {fase}
        </div>
      )}
      <button
        type="button"
        disabled={disabled}
        aria-label={`Cambiar a ${destino} (ahora en ${fase}; mantén pulsado para editar las alineaciones)`}
        title="Mantén pulsado para editar las alineaciones"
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
          "flex select-none items-center justify-center gap-1.5 rounded-[6px] font-display font-bold uppercase leading-none tracking-[0.04em] transition-colors active:scale-[0.97] disabled:pointer-events-none disabled:opacity-35",
          // Con la fase dentro (dos líneas: móvil apaisado y pantalla fija
          // baja) cada línea lleva su alto de línea explícito y el botón el
          // alto justo para centrarlas con aire arriba y abajo.
          compacto ? "h-12 text-[17px]" : "h-12 text-[22px] lg:[@media(max-height:640px)]:h-14",
          vertical ? "w-full" : "min-w-0 flex-1 px-4",
          avisando
            ? "animate-pulse bg-[var(--color-accent)] text-white ring-2 ring-[var(--color-accent)] ring-offset-2 ring-offset-[#0d0d0f] motion-reduce:animate-none"
            : armado
              ? "bg-white text-[var(--color-ink)]"
              : "border border-white/[.18] bg-white/[.1] text-white",
        )}
      >
        {compacto ? (
          <span className="flex flex-col items-center gap-0.5">
            <span className="font-sans text-[11px] font-bold leading-[13px] tracking-[0.08em] opacity-80">En {fase}</span>
            <span className="flex items-center gap-1 leading-[18px]">
              <ArrowLeftRight size={15} strokeWidth={2.5} />
              {CORTO_FASE[destino]}
            </span>
          </span>
        ) : (
          <span className="flex flex-col items-center gap-0.5">
            <span className="hidden font-sans text-[11px] font-bold leading-[13px] tracking-[0.08em] opacity-80 lg:[@media(max-height:640px)]:block">En {fase}</span>
            <span className="flex items-center gap-1.5 leading-6">
              <ArrowLeftRight size={18} strokeWidth={2.5} />
              {NOMBRE_FASE[destino]}
            </span>
          </span>
        )}
      </button>
    </div>
  );
}

/** Tira con los cambios propuestos desde el partido anterior (nunca tapa el
 * botón de fase, que la cierra): cada uno se
 * quita/pone con un toque; "Aplicar" registra los marcados, "Ninguno" olvida
 * la propuesta. */
export function TiraPropuesta({
  fase,
  pares,
  etiqueta,
  compacto,
  onAlternar,
  onAplicar,
  onNinguno,
  className,
}: {
  fase: FaseAtaqueDefensa;
  pares: (ParCambio & { marcado: boolean })[];
  etiqueta: (id: string) => string;
  compacto: boolean;
  onAlternar: (i: number) => void;
  onAplicar: () => void;
  onNinguno: () => void;
  /** Colocación: flotando sobre las columnas o en el flujo (móvil vertical). */
  className?: string;
}) {
  return (
    <div
      role="dialog"
      aria-label={`Propuesta de cambios a ${fase}`}
      className={cn(
        "flex items-center gap-2 rounded-[10px] border border-[var(--color-accent)] bg-[var(--color-ink)] shadow-[0_8px_24px_rgba(0,0,0,.5)]",
        compacto ? "p-1.5" : "p-2.5",
        className,
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.1em] text-white/60">
          Cambio a {fase} · <span className="text-[var(--color-accent)]">del último partido</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {pares.map((p, i) => (
            <button
              key={`${p.sale}-${p.entra}`}
              type="button"
              aria-pressed={p.marcado}
              onClick={() => onAlternar(i)}
              className={cn(
                "flex h-11 items-center gap-1.5 rounded-[6px] border px-2.5 text-[13px] font-semibold transition-colors",
                p.marcado ? "border-white/[.3] bg-white/[.1] text-white" : "border-dashed border-white/[.18] text-white/45 line-through",
              )}
            >
              <span className="text-white/60">Sale</span> {etiqueta(p.sale)}
              <span aria-hidden className="text-[var(--color-accent)]">→</span>
              <span className="text-white/60">Entra</span> {etiqueta(p.entra)}
            </button>
          ))}
        </div>
      </div>
      <div className={cn("flex shrink-0 gap-1.5", compacto ? "flex-row" : "flex-col sm:flex-row")}>
        <button
          type="button"
          onClick={onAplicar}
          className="flex h-11 min-w-11 items-center justify-center rounded-[6px] bg-[var(--color-accent)] px-4 text-xs font-semibold text-white"
        >
          Aplicar
        </button>
        <button
          type="button"
          onClick={onNinguno}
          className="flex h-11 min-w-11 items-center justify-center rounded-[6px] bg-white/[.1] px-4 text-xs font-semibold text-white/80"
        >
          Ninguno
        </button>
      </div>
    </div>
  );
}

/** Editor de alineaciones (pulsación larga sobre "⇄"): dos columnas con los
 * convocados; tocar mete/saca de esa alineación (máximo 7). Se cierra
 * tocando fuera. */
export function EditorAlineaciones({
  estado,
  jugadores,
  esPortero,
  compacto,
  onAlternar,
  onBorrarTodo,
  onCerrar,
}: {
  estado: EstadoAtaqueDefensa;
  jugadores: JugadoresRow[];
  esPortero: (j: JugadoresRow) => boolean;
  compacto: boolean;
  onAlternar: (fase: FaseAtaqueDefensa, id: string) => void;
  onBorrarTodo: () => void;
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
        aria-label="Alineaciones de ataque y defensa"
        className={cn(
          "flex max-h-full w-full flex-col overflow-hidden rounded-[14px] border border-white/[.12] bg-[var(--color-ink)] shadow-[0_12px_40px_rgba(0,0,0,.6)]",
          compacto ? "max-w-[820px]" : "max-w-[760px]",
        )}
      >
        <div className={cn("flex shrink-0 items-center gap-2 border-b border-white/[.09]", compacto ? "px-3 py-1" : "px-4 py-2")}>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--color-accent)]">Cambios ataque-defensa</div>
            {!compacto && <div className="font-display text-[22px] font-bold uppercase leading-none text-white">Alineaciones</div>}
          </div>
          <button
            type="button"
            onClick={onBorrarTodo}
            className="flex h-11 items-center rounded-[6px] bg-white/[.08] px-3 text-xs font-semibold text-white/80"
          >
            Borrar todo
          </button>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="flex h-11 w-11 items-center justify-center rounded-[6px] text-white/70"
          >
            <X size={18} />
          </button>
        </div>
        <div className={cn("grid min-h-0 overflow-y-auto overscroll-contain", compacto ? "grid-cols-2 gap-3 p-2" : "grid-cols-1 gap-4 p-3 sm:grid-cols-2 sm:p-4")}>
          {(["ataque", "defensa"] as const).map((fase) => {
            const sel = new Set(estado.alineaciones[fase] ?? []);
            const lleno = sel.size >= MAX_EN_PISTA;
            return (
              <div key={fase} className="min-w-0">
                <div className="mb-1.5 flex items-baseline justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-white/80">
                    {NOMBRE_FASE[fase]}
                    {estado.propuestas[fase] && <span className="ml-1.5 normal-case tracking-normal text-white/60">(del último partido)</span>}
                  </span>
                  <span className="stat-number text-[13px] text-white/70">
                    {sel.size}/{MAX_EN_PISTA}
                  </span>
                </div>
                <div className={cn("grid gap-1.5", compacto ? "grid-cols-3" : "grid-cols-3 sm:grid-cols-2")}>
                  {jugadores.map((j) => {
                    const on = sel.has(j.id);
                    return (
                      <button
                        key={j.id}
                        type="button"
                        aria-pressed={on}
                        disabled={!on && lleno}
                        onClick={() => onAlternar(fase, j.id)}
                        className={cn(
                          "flex h-11 min-w-0 items-center gap-1.5 rounded-[6px] border px-1.5 text-left transition-colors disabled:opacity-35",
                          on ? "border-white bg-white text-[var(--color-ink)]" : "border-white/[.1] bg-white/[.05] text-white/90",
                        )}
                      >
                        <span
                          className={cn(
                            "stat-number flex h-8 min-w-8 shrink-0 items-center justify-center rounded-[4px] text-[17px] leading-none",
                            on ? "bg-[var(--color-accent)] text-white" : esPortero(j) ? "border border-dashed border-white/40" : "bg-white/[.1]",
                          )}
                        >
                          {j.dorsal ?? "—"}
                        </span>
                        <span className="truncate text-[13px] font-semibold">{j.nombre.split(" ")[0]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Al encender ataque-defensa con el partido ya empezado: "¿Estáis atacando
 * o defendiendo?" con dos botones grandes. Cerrar (o tocar fuera) lo deja
 * apagado. */
export function PreguntaFase({
  compacto,
  onElegir,
  onCerrar,
}: {
  compacto: boolean;
  onElegir: (fase: FaseAtaqueDefensa) => void;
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
        aria-labelledby="pregunta-fase-titulo"
        className="flex w-full max-w-[480px] flex-col overflow-hidden rounded-[14px] border border-white/[.12] bg-[var(--color-ink)] shadow-[0_12px_40px_rgba(0,0,0,.6)]"
      >
        <div className={cn("flex items-center gap-2 border-b border-white/[.09]", compacto ? "px-3 py-1.5" : "px-4 py-3")}>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--color-accent)]">Cambios ataque-defensa</div>
            <div
              id="pregunta-fase-titulo"
              className={cn("font-display font-bold uppercase leading-none text-white", compacto ? "text-[20px]" : "text-[26px]")}
            >
              ¿Estáis atacando o defendiendo?
            </div>
          </div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] text-white/70">
            <X size={18} />
          </button>
        </div>
        <div className={cn("grid grid-cols-2 gap-2", compacto ? "p-2" : "p-4")}>
          {(["ataque", "defensa"] as const).map((fase) => (
            <button
              key={fase}
              type="button"
              autoFocus={fase === "ataque"}
              onClick={() => onElegir(fase)}
              className={cn(
                "flex items-center justify-center rounded-[15px] font-display font-bold uppercase leading-none transition-transform active:scale-[0.97]",
                compacto ? "h-16 text-[22px]" : "h-24 text-[30px]",
                fase === "ataque" ? "bg-[var(--color-accent)] text-white" : "bg-white text-[var(--color-ink)]",
              )}
            >
              {fase === "ataque" ? "Atacando" : "Defendiendo"}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
