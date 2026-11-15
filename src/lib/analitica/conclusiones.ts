/** Conclusiones de toda la ficha: las 3 claves de arriba ("Lo que hay que
 * saber") y las tareas de "Para la próxima semana". Se eligen de los datos de
 * cada sección: primero lo "claro", luego lo que más goles movió. */
import type { Certeza } from "./claves";
import type { AnalisisFicha } from "./ficha";
import { FRASE_FACTOR, PESE_A_FACTOR, type ClaveFactor } from "./factores";
import {
  capitalizar, marcador, redondear, textoDeCadaDiez, VIA_FICHA, ZONA_EN_PALABRAS, zonaDestacada, type ViaAtaque,
} from "./textos";

export type Ancla = "ficha-partido" | "ficha-ataque" | "ficha-consecuencias" | "ficha-porterias" | "ficha-sanciones" | "ficha-jugadores";

export type Conclusion = {
  /** Una línea, en pasado: lo que pasó. */
  texto: string;
  /** Imperativo para la semana (null si no pide trabajo). */
  accion: string | null;
  tono: "bueno" | "malo";
  certeza: Certeza | null;
  /** Goles que movió frente a lo normal (con signo). */
  impacto: number;
  ancla: Ancla;
};

const nGoles = (n: number) => `${n} ${n === 1 ? "gol" : "goles"}`;
const deTiros = (g: number, t: number) => `${g} de ${t}`;

const SEGUIR: Record<ViaAtaque, string> = {
  pivote: "Seguir buscando al pivote",
  extremo: "Seguir abriendo a los extremos",
  exterior: "Seguir lanzando desde fuera",
  contragolpe: "Seguir corriendo el contragolpe",
};
const MEJORAR: Record<ViaAtaque, string> = {
  pivote: "Revisar el juego con el pivote",
  extremo: "Trabajar la finalización de los extremos",
  exterior: "Mejorar el lanzamiento exterior",
  contragolpe: "Trabajar la finalización al contragolpe",
};

/** Todas las conclusiones posibles, sin ordenar. `nombre`: primer nombre de un jugador. */
export function candidatas(f: AnalisisFicha, nombre: (id: string) => string): Conclusion[] {
  const out: Conclusion[] = [];
  const c = f.consecuencias.disponible ? f.consecuencias.valor : null;

  // Momento clave del partido.
  const p = f.desarrollo.probabilidad;
  if (p.disponible && p.valor.momentoClave && f.desarrollo.titular) {
    const d = p.valor.momentoClave.delta;
    out.push({ texto: f.desarrollo.titular, accion: null, tono: d < 0 ? "malo" : "bueno", certeza: null, impacto: Math.abs(d) * 4, ancla: "ficha-partido" });
  }

  // Vías de ataque frente a la temporada.
  for (const v of f.ataque.vias) {
    if (v.via === "7m" || v.tiros < 3 || v.tono === "igual" || v.tono === "atencion") continue;
    const bueno = v.tono === "bueno";
    const cifra = `${deTiros(v.goles, v.tiros)} (lo normal, ${textoDeCadaDiez(v.normal)})`;
    out.push({
      texto: `${bueno ? VIA_FICHA[v.via].funciono : VIA_FICHA[v.via].noEntro}: ${cifra}`,
      accion: `${bueno ? SEGUIR[v.via] : MEJORAR[v.via]}: ${cifra}`,
      tono: bueno ? "bueno" : "malo",
      certeza: v.certeza,
      impacto: v.goles - v.normal * v.tiros,
      ancla: "ficha-ataque",
    });
  }

  if (c) {
    const util = (b: { total: number; sinDato: number }) => b.total - b.sinDato;
    // Pérdidas.
    const vp = c.valoracion.perdidas;
    if (c.perdidas.gol > 0 && vp.tono !== "igual" && vp.tono !== "atencion") {
      const top = c.perdidas.porJugador[0];
      const quien = top?.jugadorId && top.gol >= 2 ? ` (${top.gol} de ${nombre(top.jugadorId)})` : "";
      const malo = vp.tono === "malo";
      out.push({
        texto: malo
          ? `Las pérdidas nos costaron ${nGoles(c.perdidas.gol)}${quien}, más de lo normal`
          : `Las pérdidas costaron menos de lo normal: ${c.perdidas.gol} de ${util(c.perdidas)} acabaron en gol suyo`,
        accion:
          c.perdidas.contra * 2 >= c.perdidas.gol && c.perdidas.contra >= 2
            ? `Trabajar el balance defensivo tras pérdida: ${c.perdidas.contra} de los ${c.perdidas.gol} goles tras pérdida fueron a la contra`
            : malo
              ? `Cuidar el balón: ${c.perdidas.gol} de ${util(c.perdidas)} pérdidas acabaron en gol suyo`
              : null,
        tono: malo ? "malo" : "bueno",
        certeza: vp.certeza,
        impacto: -(c.perdidas.gol - c.normales.perdidas.valor * util(c.perdidas)),
        ancla: "ficha-consecuencias",
      });
    }
    // Robos y paradas: lo que dio el balón recuperado.
    for (const tipo of ["robos", "paradas"] as const) {
      const b = c[tipo];
      const v = c.valoracion[tipo];
      if (util(b) === 0 || v.tono === "igual" || v.tono === "atencion") continue;
      const bueno = v.tono === "bueno";
      const que = tipo === "robos" ? "robos" : "paradas";
      out.push({
        texto: `${b.gol} de ${util(b)} ${que} acabaron en gol nuestro (lo normal, ${textoDeCadaDiez(c.normales[tipo].valor)})`,
        accion: bueno
          ? `Seguir saliendo rápido tras ${tipo === "robos" ? "robo" : "parada"}: ${b.gol} de ${util(b)} ${que} acabaron en gol`
          : `Salir más rápido tras ${tipo === "robos" ? "robo" : "parada"}: solo ${b.gol} de ${util(b)} ${que} acabaron en gol`,
        tono: bueno ? "bueno" : "malo",
        certeza: v.certeza,
        impacto: b.gol - c.normales[tipo].valor * util(b),
        ancla: "ficha-consecuencias",
      });
    }
    // Tiros fallados que acabaron en contra suya.
    const vf = c.valoracion.fallos;
    if (vf.tono === "malo" && c.fallos.contra > 0) {
      out.push({
        texto: `${c.fallos.contra} de nuestros tiros fallados acabaron en gol suyo a la contra`,
        accion: `Trabajar el repliegue tras tiro fallado: ${c.fallos.contra} contras en contra`,
        tono: "malo",
        certeza: vf.certeza,
        impacto: -(c.fallos.contra - c.normales.fallosContra.valor * util(c.fallos)),
        ancla: "ficha-consecuencias",
      });
    }
  }

  // Porterías: el portero que más se salió y la zona que más nos castigó.
  for (const po of f.porterias.porteros) {
    const r = redondear(po.evitados);
    if (!po.porteroId || r === 0) continue;
    const n = nombre(po.porteroId);
    out.push({
      texto: r > 0 ? `${n} paró ${nGoles(r)} más de lo esperado` : `${n} encajó ${nGoles(-r)} más de lo esperado`,
      accion: null,
      tono: r > 0 ? "bueno" : "malo",
      certeza: null,
      impacto: po.evitados,
      ancla: "ficha-porterias",
    });
  }
  const peor = zonaDestacada(f.porterias.nuestraPorteria.celdas, "malo");
  if (peor) {
    const zona = ZONA_EN_PALABRAS[peor.zona];
    out.push({
      texto: `${capitalizar(zona)} nos marcaron ${peor.tiros - peor.aciertos} de ${peor.tiros}`,
      accion: `Preparar con los porteros los tiros ${zona}: nos marcaron ${peor.tiros - peor.aciertos} de ${peor.tiros}`,
      tono: "malo",
      certeza: peor.certeza,
      impacto: peor.aciertos - peor.normal * peor.tiros,
      ancla: "ficha-porterias",
    });
  }

  // Sanciones.
  const s = f.sanciones.propias;
  if (s.exclusiones > 0 && c) {
    const neto = s.favor - s.contra;
    const impacto = neto - c.normales.netoExclusionPropia.valor * s.exclusiones;
    if (impacto <= -1) {
      const verbo = neto < 0 ? "perdimos" : neto > 0 ? "ganamos" : "empatamos";
      out.push({
        texto: `Con uno menos ${verbo} ${marcador(s.favor, s.contra)} en ${s.exclusiones} exclusiones`,
        accion: `Reducir las exclusiones: con uno menos ${verbo} ${marcador(s.favor, s.contra)}`,
        tono: "malo",
        certeza: "vigilar",
        impacto,
        ancla: "ficha-sanciones",
      });
    }
  }
  for (const a of f.sanciones.avisos) {
    const n = nombre(a.jugadorId);
    out.push({
      texto: `${n} acabó con ${a.exclusiones} exclusiones`,
      accion: `Hablar con ${n}: ${a.exclusiones} exclusiones, a una de la descalificación`,
      tono: "malo",
      certeza: null,
      impacto: -1,
      ancla: "ficha-sanciones",
    });
  }

  // Jugadores: acierto claramente fuera de lo suyo y pérdidas que costaron goles.
  for (const j of f.jugadores) {
    const n = nombre(j.jugadorId);
    if (!n) continue;
    if (j.normalAcierto != null && j.conHistorial && j.certeza === "claro" && (j.tono === "bueno" || j.tono === "malo")) {
      const cifra = `${deTiros(j.goles, j.tiros)} en tiro (lo normal en su caso, ${textoDeCadaDiez(j.normalAcierto)})`;
      out.push({
        texto: `${n}: ${cifra}`,
        accion: j.tono === "malo" ? `Repasar la selección de tiro con ${n}: ${cifra}` : null,
        tono: j.tono,
        certeza: "claro",
        impacto: j.goles - j.normalAcierto * j.tiros,
        ancla: "ficha-jugadores",
      });
    }
    if (j.trasPerdidas && j.trasPerdidas.gol >= 2) {
      out.push({
        texto: `${n}: ${j.trasPerdidas.gol} de sus ${j.perdidas} pérdidas acabaron en gol suyo`,
        accion: `Trabajar la toma de decisiones con ${n}: ${j.trasPerdidas.gol} de sus pérdidas acabaron en gol suyo`,
        tono: "malo",
        certeza: null,
        impacto: -j.trasPerdidas.gol,
        ancla: "ficha-jugadores",
      });
    }
  }
  return out;
}

const orden = (a: Conclusion, b: Conclusion) =>
  Number(b.certeza === "claro") - Number(a.certeza === "claro") || Math.abs(b.impacto) - Math.abs(a.impacto);

/** Las 3 claves de la ficha, una por sección como mucho. */
export function tresClaves(f: AnalisisFicha, nombre: (id: string) => string): Conclusion[] {
  const usadas = new Set<Ancla>();
  const out: Conclusion[] = [];
  for (const c of candidatas(f, nombre).sort(orden)) {
    if (usadas.has(c.ancla)) continue;
    usadas.add(c.ancla);
    out.push(c);
    if (out.length === 3) break;
  }
  return out;
}

/** 3-4 tareas para la semana: primero lo claro, y lo que hay que corregir antes que lo que hay que mantener. */
export function paraLaSemana(f: AnalisisFicha, nombre: (id: string) => string): Conclusion[] {
  return candidatas(f, nombre)
    .filter((c) => c.accion)
    .sort((a, b) => Number(b.certeza === "claro") - Number(a.certeza === "claro") || Number(b.tono === "malo") - Number(a.tono === "malo") || Math.abs(b.impacto) - Math.abs(a.impacto))
    .slice(0, 4);
}

/* ── Titular del partido y "Qué decidió el partido" ────────────────────── */

export type BarraFactor = { clave: ClaveFactor; goles: number | null };

/** Titular sin decimales: "Ganamos 23-20 desde la portería: 2 goles más de lo habitual". */
export function titularPartido(
  golesFavor: number,
  golesContra: number,
  factores: { clave: ClaveFactor; goles: { disponible: boolean; valor?: number } }[],
  conMarcador = true,
): string {
  const verbo = golesFavor > golesContra ? "Ganamos" : golesFavor < golesContra ? "Perdimos" : "Empatamos";
  // Sin marcador cuando el resultado ya se ve en grande al lado.
  const base = conMarcador ? `${verbo} ${marcador(golesFavor, golesContra)}` : verbo;
  const validos = factores
    .filter((x): x is { clave: ClaveFactor; goles: { disponible: true; valor: number } } => x.goles.disponible && typeof x.goles.valor === "number")
    .filter((x) => redondear(x.goles.valor) !== 0);
  if (validos.length === 0) return `${base} sin un factor que destaque`;
  const top = validos.reduce((a, b) => (Math.abs(b.goles.valor) > Math.abs(a.goles.valor) ? b : a));
  const r = redondear(top.goles.valor);
  const signo = r > 0 ? "positivo" : "negativo";
  const detalle = `${nGoles(Math.abs(r))} ${r > 0 ? "más" : "menos"} de lo habitual`;
  if (golesFavor === golesContra) return `${base}; lo que más pesó, ${PESE_A_FACTOR[top.clave][signo]}: ${detalle}`;
  const coincide = golesFavor > golesContra === r > 0;
  return coincide ? `${base} ${FRASE_FACTOR[top.clave][signo]}: ${detalle}` : `${base} pese a ${PESE_A_FACTOR[top.clave][signo]}: ${detalle}`;
}
