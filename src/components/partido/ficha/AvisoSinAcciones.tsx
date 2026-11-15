import { SIN_ACCIONES } from "./modoFicha";

/** Aviso de la ficha del cuerpo técnico cuando el partido no tiene acciones
 * registradas: debajo va la ficha de siempre. */
export function AvisoSinAcciones() {
  return (
    <p role="note" className="card-surface p-4 text-[14px] font-semibold leading-snug text-[var(--color-ink)]">
      {SIN_ACCIONES}.
    </p>
  );
}
