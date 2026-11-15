/** Lleva a una sección de la ficha (desplazamiento suave salvo con movimiento reducido). */
export function irA(id: string): void {
  const el = document.getElementById(id);
  if (!el) return;
  const reducido = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reducido ? "auto" : "smooth", block: "start" });
  el.focus({ preventScroll: true });
}
