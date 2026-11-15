/** "Lo que movió el marcador": exclusiones, tiempos muertos y parciales,
 * ordenados por los goles que movieron, con su frase. Pura. */
import type { Sancion } from "./marcador";
import type { EfectoTiempoMuerto, Parcial } from "./rachas";
import { RACHA_PERDIDAS_MIN, RACHA_PERDIDAS_SEG } from "./constantes";
import type { Equipo } from "./tipos";
import { capitalizar, marcador, minutoDe, nombrar, textoParcial, type NombresEquipos, type TonoComparacion } from "./textos";

export type Movimiento = {
  tipo: "exclusion" | "tiempo_muerto" | "parcial" | "perdidas";
  /** De quién es la exclusión, el tiempo muerto o el parcial. */
  equipo: Equipo;
  segundo: number;
  /** Frase corta en minúscula ("la exclusión de Gorka (min 11) nos costó un 0-3"). */
  texto: string;
  /** Goles netos (nuestros − suyos) que movió. */
  impacto: number;
  tono: TonoComparacion;
  /** Dónde se sitúa en el tiempo (inicio y fin; iguales en un tiempo muerto). */
  desde: number;
  hasta: number;
  /** Rótulo corto para el gráfico: texto + cifra (la cifra va coloreada). En móvil, `textoEstrecho`. */
  rotulo: { texto: string; textoEstrecho: string; cifra: string };
  /** Tiempo muerto: el parcial de los 5 minutos antes (para "antes → después"). */
  antes?: string;
};

const tono = (n: number): TonoComparacion => (n > 0 ? "bueno" : n < 0 ? "malo" : "igual");

export function movimientosMarcador(
  en: {
    sanciones: Sancion[];
    tiemposMuertos: EfectoTiempoMuerto[];
    parciales: Parcial[];
    /** Pérdidas nuestras que acabaron en gol del rival: segundo de la pérdida y del gol. */
    perdidasConGol?: { segundoAccion: number; segundoGol: number }[];
  },
  nombre: (id: string) => string,
  equipos: Pick<NombresEquipos, "n" | "r">,
): Movimiento[] {
  const out: Movimiento[] = [];
  for (const s of en.sanciones) {
    const d = s.dosMinutos;
    if (!d) continue;
    const p = marcador(d.golesFavor, d.golesContra);
    const neto = d.golesFavor - d.golesContra;
    const min = minutoDe(s.segundo);
    let texto: string;
    if (s.equipo === "propio") {
      const quien = s.oficial != null ? "del banquillo" : s.jugadorId && nombre(s.jugadorId) ? `de ${nombre(s.jugadorId)}` : "nuestra";
      const de = quien === "nuestra" ? `la exclusión de ${equipos.n} (min ${min})` : `la exclusión ${quien} (min ${min})`;
      texto = neto < 0 ? `${de} nos costó un ${p}` : `${de} no nos costó: ${p}`;
    } else {
      texto = neto > 0 ? `la exclusión de ${equipos.r} (min ${min}) nos dio un ${p}` : `la exclusión de ${equipos.r} (min ${min}) no la aprovechamos (${p})`;
    }
    const quienCorto = s.equipo === "rival" ? "2′" : s.oficial != null ? "2′ banquillo" : s.jugadorId && nombre(s.jugadorId) ? `2′ ${nombre(s.jugadorId)}` : "2′";
    out.push({
      tipo: "exclusion", equipo: s.equipo, segundo: s.segundo, texto, impacto: neto, tono: tono(neto), desde: d.segundo, hasta: d.fin,
      rotulo: { texto: `${quienCorto} · `, textoEstrecho: "2′ · ", cifra: p },
    });
  }
  for (const t of en.tiemposMuertos) {
    const cambio = t.despues - t.antes;
    const despues = marcador(t.golesDespues.favor, t.golesDespues.contra);
    const min = minutoDe(t.segundo);
    const nuestro = t.equipo === "propio";
    const texto = nuestro
      ? cambio >= 2
        ? `el TM de ${equipos.n} (min ${min}) lo giró (${despues})`
        : cambio <= -2
          ? `tras el TM de ${equipos.n} (min ${min}) fue a peor (${despues})`
          : `el TM de ${equipos.n} (min ${min}) no cambió mucho (${despues})`
      : cambio <= -2
        ? `el TM de ${equipos.r} (min ${min}) les funcionó (${despues})`
        : cambio >= 2
          ? `el TM de ${equipos.r} (min ${min}) no les sirvió (${despues})`
          : `el TM de ${equipos.r} (min ${min}) no cambió mucho (${despues})`;
    const antes = marcador(t.golesAntes.favor, t.golesAntes.contra);
    const verbo = nuestro ? (cambio >= 2 ? "giró " : cambio <= -2 ? "a peor " : "") : cambio <= -2 ? "les funcionó " : "";
    out.push({
      tipo: "tiempo_muerto", equipo: t.equipo, segundo: t.segundo, texto, impacto: cambio, tono: tono(cambio), desde: t.segundo, hasta: t.segundo,
      rotulo: { texto: `TM · ${verbo}`, textoEstrecho: "TM · ", cifra: despues },
      antes,
    });
  }
  // Parciales que no explica ya una exclusión o un tiempo muerto (cada hecho, una vez).
  for (const p of en.parciales) {
    if (p.contexto.some((c) => c.tipo === "exclusion" || c.tipo === "tiempo_muerto")) continue;
    const t = textoParcial(p);
    const neto = p.equipo === "propio" ? p.goles : -p.goles;
    out.push({
      tipo: "parcial",
      equipo: p.equipo,
      segundo: p.inicioSeg,
      texto: nombrar(`el parcial ${t.marcador} de ${p.equipo === "propio" ? equipos.n : equipos.r} (${t.tramo})${t.contexto ? ` ${t.contexto}` : ""}`, equipos),
      impacto: neto,
      tono: tono(neto),
      desde: p.inicioSeg,
      hasta: p.finSeg,
      rotulo: { texto: "Parcial ", textoEstrecho: "Parcial ", cifra: t.marcador },
    });
  }
  // Rachas de pérdidas que acabaron en gol suyo (p. ej. 3 en 5 minutos): un solo hecho.
  const ps = [...(en.perdidasConGol ?? [])].sort((a, b) => a.segundoAccion - b.segundoAccion);
  for (let i = 0; i < ps.length; ) {
    let j = i;
    while (j + 1 < ps.length && ps[j + 1].segundoAccion - ps[i].segundoAccion <= RACHA_PERDIDAS_SEG) j++;
    const k = j - i + 1;
    if (k >= RACHA_PERDIDAS_MIN) {
      const desde = ps[i].segundoAccion;
      const hasta = Math.max(...ps.slice(i, j + 1).map((p) => p.segundoGol));
      out.push({
        tipo: "perdidas",
        equipo: "propio",
        segundo: desde,
        texto: `${k} pérdidas seguidas, ${k} goles de ${equipos.r} (min ${minutoDe(desde)}-${minutoDe(hasta)})`,
        impacto: -k,
        tono: "malo",
        desde,
        hasta,
        rotulo: { texto: `${k} pérdidas · `, textoEstrecho: `${k} pérdidas · `, cifra: `0-${k}` },
      });
      i = j + 1;
    } else i++;
  }
  return out.sort((a, b) => Math.abs(b.impacto) - Math.abs(a.impacto) || a.segundo - b.segundo);
}

/** Las dos que más movieron, en una frase: "La exclusión de Gorka (min 11) nos costó un 0-3; nuestro TM del min 18 lo giró (4-0)". */
export function fraseMovimientos(ms: Movimiento[], cuantos = 2): string | null {
  const top = ms.filter((m) => m.impacto !== 0).slice(0, cuantos);
  if (top.length === 0) return null;
  return capitalizar(top.map((m) => m.texto).join("; "));
}

/** "7 goles suyos salieron de pérdidas o fallos nuestros: 4 de Jon". */
export function fraseGolesTrasPerdida(goles: { jugadorId: string | null }[], nombre: (id: string) => string): string | null {
  if (goles.length === 0) return null;
  const porJugador = new Map<string, number>();
  for (const g of goles) if (g.jugadorId) porJugador.set(g.jugadorId, (porJugador.get(g.jugadorId) ?? 0) + 1);
  const [top, n] = [...porJugador].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  const base = `${goles.length} ${goles.length === 1 ? "gol suyo salió" : "goles suyos salieron"} de pérdidas o tiros fallados nuestros`;
  return top && n >= 2 && nombre(top) ? `${base}: ${n} de ${nombre(top)}` : base;
}
