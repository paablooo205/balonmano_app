/**
 * Eco muy tenue del fondo del marcador oficial del club (negro con
 * chorretones rojos): finísimas líneas verticales rojas/granate que caen
 * desde el borde de arriba y suben desde el de abajo, con alguna mota. Solo
 * en esas dos franjas (≤ 12 % del alto cada una, fundidas hacia dentro);
 * nada sobre el centro. Pura textura de fondo: no debe llamar la atención.
 *
 * Estática (nunca animada) y determinista: SVG en línea generado una vez con
 * semilla fija, sin red ni imagen. 2 `<svg>` con 3 `<path>` cada uno (cada
 * capa es un único trazo con muchos subtrazos). Trazo de 1–2 px real a
 * cualquier tamaño (`vector-effect: non-scaling-stroke`), así que la franja
 * puede estirarse al ancho de la pantalla sin engordar las líneas.
 *
 * Va detrás de todo el contenido (`-z-10`, sin eventos, `aria-hidden`); las
 * tarjetas, la portería y los botones son opacos y la tapan.
 */

/** PRNG determinista (mulberry32): misma semilla, mismo dibujo. */
function prng(semilla: number) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (n: number) => Math.round(n * 10) / 10;
/** viewBox de cada franja: 1000 de ancho × 100 de alto (se estira). */
const AN = 1000;
const AL = 100;

/** Líneas que nacen en el borde (`desdeArriba`) y mueren hacia dentro, más
 * densas y largas cerca de las esquinas; algunas con una mota al final. */
function franja(semilla: number, desdeArriba: boolean, n: number) {
  const rnd = prng(semilla);
  const finas: string[] = [];
  const gruesas: string[] = [];
  const oscuras: string[] = [];
  for (let i = 0; i < n; i++) {
    const u = rnd();
    // Más líneas hacia los lados que en el centro.
    const x = u < 0.5 ? Math.pow(u * 2, 1.35) * AN * 0.5 : AN - Math.pow((1 - u) * 2, 1.35) * AN * 0.5;
    const largo = 12 + Math.pow(rnd(), 1.6) * (AL - 12);
    const deriva = (rnd() - 0.5) * 3;
    const y0 = desdeArriba ? 0 : AL;
    const y1 = desdeArriba ? largo : AL - largo;
    let d = `M${r1(x)} ${y0}L${r1(x + deriva)} ${r1(y1)}`;
    // Mota al final del chorretón (un punto: trazo de largo cero, cap redondo).
    if (rnd() < 0.3) d += `M${r1(x + deriva)} ${r1(y1 + (desdeArriba ? 4 : -4) + rnd() * 6 * (desdeArriba ? 1 : -1))}h0`;
    const k = rnd();
    (k < 0.55 ? finas : k < 0.75 ? gruesas : oscuras).push(d);
  }
  // Motas sueltas cerca del borde.
  for (let i = 0; i < 26; i++) {
    const y = Math.pow(rnd(), 1.8) * AL * 0.8;
    finas.push(`M${r1(rnd() * AN)} ${r1(desdeArriba ? y : AL - y)}h0`);
  }
  return { finas: finas.join(""), gruesas: gruesas.join(""), oscuras: oscuras.join("") };
}

const SUP = franja(0xc0a5, true, 90);
const INF = franja(0x1e7a, false, 60);

const ROJO = "var(--color-accent)";
const GRANATE = "#7a0a14";
const fundido = (hacia: "bottom" | "top") => `linear-gradient(to ${hacia}, #000 0%, #000 35%, transparent 100%)`;

function Franja({ capas, arriba }: { capas: typeof SUP; arriba: boolean }) {
  const mascara = fundido(arriba ? "bottom" : "top");
  return (
    <svg
      className={`absolute inset-x-0 h-[min(12vh,110px)] w-full ${arriba ? "top-0" : "bottom-0"}`}
      viewBox={`0 0 ${AN} ${AL}`}
      preserveAspectRatio="none"
      style={{ maskImage: mascara, WebkitMaskImage: mascara }}
    >
      <g fill="none" strokeLinecap="round" vectorEffect="non-scaling-stroke">
        <path d={capas.oscuras} stroke={GRANATE} strokeWidth={2} vectorEffect="non-scaling-stroke" />
        <path d={capas.finas} stroke={ROJO} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        <path d={capas.gruesas} stroke={ROJO} strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </g>
    </svg>
  );
}

export function TexturaMarcador() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden opacity-[0.08]">
      <Franja capas={SUP} arriba />
      <Franja capas={INF} arriba={false} />
    </div>
  );
}
