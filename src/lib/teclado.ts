/** ¿El evento de teclado viene de un sitio donde se está escribiendo (campo de
 * texto, área, desplegable o contentEditable)? Los atajos globales de la
 * pantalla en vivo ("z" = deshacer, espacio = reloj) no deben dispararse ahí:
 * escribir "Gonzalo" en el nombre de un oficial borraba acciones reales. */
export function esObjetivoEditable(target: EventTarget | null): boolean {
  if (!target) return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  const tag = el.tagName?.toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable === true;
}
