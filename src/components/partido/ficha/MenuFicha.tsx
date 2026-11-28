import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { irA } from "./navegacion";

/** Secciones de la ficha en orden de lectura: id del título y nombre corto del menú. */
const SECCIONES: { id: string; nombre: string }[] = [
  { id: "ficha-resumen", nombre: "Resumen" },
  { id: "ficha-partido", nombre: "Partido" },
  { id: "ficha-ataque", nombre: "Ataque" },
  { id: "ficha-tiro", nombre: "Tiros" },
  { id: "ficha-consecuencias", nombre: "Acciones" },
  { id: "ficha-porterias", nombre: "Porterías" },
  { id: "ficha-sanciones", nombre: "Sanciones" },
  { id: "ficha-jugadores", nombre: "Jugadores" },
  { id: "ficha-semana", nombre: "Semana" },
];

/** Línea (desde el borde superior) a partir de la cual una sección cuenta como "la actual":
 * barra pegajosa + un margen. */
const LINEA_PX = 84;

/**
 * Menú rápido de la ficha: barra de chips pegajosa y desplazable bajo la cabecera.
 * Solo muestra las secciones que están pintadas y marca la que se está leyendo.
 */
export function MenuFicha() {
  const [ids, setIds] = useState<string[]>([]);
  const [activa, setActiva] = useState<string | null>(null);
  const lista = useRef<HTMLDivElement>(null);
  const bloqueo = useRef(0);

  // Qué secciones existen ahora mismo (algunas se omiten sin datos).
  useLayoutEffect(() => {
    const presentes = SECCIONES.filter((s) => document.getElementById(s.id)).map((s) => s.id);
    setIds((prev) => (prev.join() === presentes.join() ? prev : presentes));
  });

  // Scroll-spy: la actual es la última cuyo título ya cruzó la línea.
  useEffect(() => {
    if (ids.length === 0) return;
    const els = ids.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    const calcular = () => {
      if (Date.now() < bloqueo.current) return;
      const fondo = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      let actual = els[0]?.id ?? null;
      for (const el of els) if (el.getBoundingClientRect().top <= LINEA_PX) actual = el.id;
      if (fondo && els.length) actual = els[els.length - 1].id;
      setActiva(actual);
    };
    const io = new IntersectionObserver(calcular, { rootMargin: `-${LINEA_PX}px 0px 0px 0px`, threshold: [0, 1] });
    els.forEach((el) => io.observe(el));
    window.addEventListener("scroll", calcular, { passive: true });
    calcular();
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", calcular);
    };
  }, [ids]);

  // El chip activo siempre a la vista dentro de la barra (sin mover la página).
  useEffect(() => {
    const cont = lista.current;
    const chip = cont?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!cont || !chip) return;
    const izq = chip.offsetLeft - 16;
    const der = chip.offsetLeft + chip.offsetWidth + 16;
    if (izq < cont.scrollLeft) cont.scrollTo({ left: izq, behavior: "smooth" });
    else if (der > cont.scrollLeft + cont.clientWidth) cont.scrollTo({ left: der - cont.clientWidth, behavior: "smooth" });
  }, [activa]);

  if (ids.length < 2) return null;
  return (
    <nav
      aria-label="Secciones de la ficha"
      className="sticky top-[env(safe-area-inset-top)] z-20 -mx-4 bg-[var(--color-bg)]/95 px-4 py-2 backdrop-blur"
    >
      <div ref={lista} className="relative flex gap-1.5 overflow-x-auto md:overflow-visible overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {ids.map((id) => {
          const esta = id === activa;
          return (
            <button
              key={id}
              type="button"
              aria-current={esta ? "true" : undefined}
              onClick={() => {
                setActiva(id);
                bloqueo.current = Date.now() + 700;
                irA(id);
              }}
              className={cn(
                "inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full border px-4 text-[13px] font-bold md:flex-1 md:px-2.5 transition-colors",
                esta
                  ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-white"
                  : "border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-text-muted)] hover:text-[var(--color-ink)]",
              )}
            >
              {SECCIONES.find((s) => s.id === id)!.nombre}
            </button>
          );
        })}
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[var(--color-bg)] to-transparent md:hidden" />
    </nav>
  );
}
