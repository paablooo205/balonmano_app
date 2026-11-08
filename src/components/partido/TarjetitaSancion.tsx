/** Inclinaciones de cada tarjetita, en orden: distintas entre sí para que el
 * montón se vea "dejado" a mano, como un abanico suelto, no alineado. */
const GIROS_TARJETITA = [-7, 5, 11, -2, 8, -5];

/**
 * Tarjetita de amonestación para la esquina de la tarjeta de jugador (y de la
 * ficha de oficial del cuerpo técnico): forma
 * de tarjeta de árbitro (vertical, esquinas apenas redondeadas) con sombra
 * suave. Varias se solapan ~4px, cada una con su giro — discreto, no un badge.
 * El "2" de las exclusiones (9px) es decorativo: quien la usa pone el resumen
 * de sanciones en un aria-label/title (las de jugador y oficial, igual).
 */
export function TarjetitaSancion({ fondo, borde, texto, indice }: { fondo: string; borde?: string; texto?: string; indice: number }) {
  return (
    <span
      className="stat-number flex h-[14px] w-[10px] items-center justify-center rounded-[2px] text-[9px] leading-none text-white shadow-[0_1px_2px_rgba(0,0,0,.5)]"
      style={{
        backgroundColor: fondo,
        border: borde ? `1px solid ${borde}` : undefined,
        transform: `rotate(${GIROS_TARJETITA[indice % GIROS_TARJETITA.length]}deg)`,
        marginLeft: indice > 0 ? -4 : 0,
        zIndex: indice,
      }}
    >
      {texto}
    </span>
  );
}
