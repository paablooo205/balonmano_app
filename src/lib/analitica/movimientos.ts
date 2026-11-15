/** "Lo que movió el marcador": exclusiones, tiempos muertos y parciales,
 * ordenados por los goles que movieron, con su frase. Pura. */
import type { Sancion } from "./marcador";
import type { EfectoTiempoMuerto, Parcial } from "./rachas";
import type { Equipo } from "./tipos";
import { capitalizar, marcador, minutoDe, textoParcial, type TonoComparacion } from "./textos";

export type Movimiento = {
  tipo: "exclusion" | "tiempo_muerto" | "parcial";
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
  en: { sanciones: Sancion[]; tiemposMuertos: EfectoTiempoMuerto[]; parciales: Parcial[] },
  nombre: (id: string) => string,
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
      const de = quien === "nuestra" ? `nuestra exclusión (min ${min})` : `la exclusión ${quien} (min ${min})`;
      texto = neto < 0 ? `${de} nos costó un ${p}` : `${de} no nos costó: ${p}`;
    } else {
      texto = neto > 0 ? `su exclusión del min ${min} nos dio un ${p}` : `su exclusión del min ${min} no la aprovechamos (${p})`;
    }
    const quienCorto = s.equipo === "rival" ? "2′ suyo" : s.oficial != null ? "2′ banquillo" : s.jugadorId && nombre(s.jugadorId) ? `2′ ${nombre(s.jugadorId)}` : "2′";
    out.push({
      tipo: "exclusion", equipo: s.equipo, segundo: s.segundo, texto, impacto: neto, tono: tono(neto), desde: d.segundo, hasta: d.fin,
      rotulo: { texto: `${quienCorto} · `, textoEstrecho: s.equipo === "rival" ? "2′ suyo · " : "2′ · ", cifra: p },
    });
  }
  for (const t of en.tiemposMuertos) {
    const cambio = t.despues - t.antes;
    const despues = marcador(t.golesDespues.favor, t.golesDespues.contra);
    const min = minutoDe(t.segundo);
    const nuestro = t.equipo === "propio";
    const texto = nuestro
      ? cambio >= 2
        ? `nuestro TM del min ${min} lo giró (${despues})`
        : cambio <= -2
          ? `tras nuestro TM del min ${min} fue a peor (${despues})`
          : `nuestro TM del min ${min} no cambió mucho (${despues})`
      : cambio <= -2
        ? `su TM del min ${min} les funcionó (${despues})`
        : cambio >= 2
          ? `su TM del min ${min} no les sirvió (${despues})`
          : `su TM del min ${min} no cambió mucho (${despues})`;
    const antes = marcador(t.golesAntes.favor, t.golesAntes.contra);
    const tm = nuestro ? "TM" : "TM suyo";
    const verbo = nuestro ? (cambio >= 2 ? "giró " : cambio <= -2 ? "a peor " : "") : cambio <= -2 ? "les funcionó " : "";
    out.push({
      tipo: "tiempo_muerto", equipo: t.equipo, segundo: t.segundo, texto, impacto: cambio, tono: tono(cambio), desde: t.segundo, hasta: t.segundo,
      rotulo: { texto: `${tm} · ${verbo}`, textoEstrecho: `${tm} · `, cifra: despues },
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
      texto: `${p.equipo === "propio" ? "nuestro" : "su"} parcial ${t.marcador} del ${t.tramo}${t.contexto ? ` ${t.contexto}` : ""}`,
      impacto: neto,
      tono: tono(neto),
      desde: p.inicioSeg,
      hasta: p.finSeg,
      rotulo: { texto: "Parcial ", textoEstrecho: "Parcial ", cifra: t.marcador },
    });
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
