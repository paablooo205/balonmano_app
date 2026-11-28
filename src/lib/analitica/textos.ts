/** Única fuente de redacción de la analítica en vivo (spec 2a §6): lenguaje
 * de vestuario — sin decimales, sin siglas, cada cifra con su referencia. */
import { MIN_CAMBIO_TIEMPO_MUERTO, MIN_TIROS_TITULAR_VIA } from "./constantes";
import type { ClaveFactor } from "./factores";
import type { FilaVia } from "./ficha";
import type { EstadoNumerico } from "./numericas";
import type { MomentoClave } from "./probabilidad";
import type { Contexto, EfectoTiempoMuerto, Parcial, Sequia } from "./rachas";
import type { Metrica } from "./tipos";
import type { TipoLanzamiento } from "./xg";

export type Tono = "bueno" | "atencion" | "malo";
export type TonoComparacion = Tono | "igual";

const MENOS = "−";

/** Redondeo simétrico (Math.round(−1.5) daría −1) y sin −0. */
export function redondear(n: number): number {
  const r = Math.sign(n) * Math.round(Math.abs(n));
  return r === 0 ? 0 : r;
}

export function deCadaDiez(p: number): number {
  return redondear(p * 10);
}

export function textoDeCadaDiez(p: number): string {
  return `${deCadaDiez(p)} de cada 10`;
}

/** Porcentaje entero. Mientras no sea seguro (0 < p < 1) se acota a 1-99 %. */
export function porcentaje(p: number): string {
  const r = Math.round(p * 100);
  const v = p > 0 && p < 1 ? Math.min(99, Math.max(1, r)) : r;
  return `${v}%`;
}

export function estadoProbabilidad(p: number): string {
  if (p >= 0.8) return "Lo ganamos";
  if (p >= 0.6) return "Por delante";
  if (p >= 0.4) return "Igualado";
  if (p >= 0.2) return "Por detrás";
  return "Lo perdemos";
}

export function conSigno(n: number): string {
  const r = redondear(n);
  return r > 0 ? `+${r}` : r < 0 ? `${MENOS}${-r}` : "0";
}

export type Comparacion = { texto: string; tono: TonoComparacion };

/** `valor` y `normal` ya en la escala mostrada (p. ej. "de cada 10"). */
export function comparacion(valor: number, normal: number, mejorSiMayor: boolean): Comparacion {
  const dif = valor - normal;
  if (Math.abs(dif) < 1) return { texto: "como siempre", tono: "igual" };
  return { texto: `${dif > 0 ? "▲" : "▼"} normal ${normal}`, tono: dif > 0 === mejorSiMayor ? "bueno" : "malo" };
}

/** Goles evitados por la portería en lenguaje de vestuario. */
export function porteria(evitados: number): { valor: string; linea: string; tono: TonoComparacion } {
  if (evitados >= 1) return { valor: conSigno(evitados), linea: "goles parados de más", tono: "bueno" };
  if (evitados <= -1) return { valor: conSigno(evitados), linea: "goles encajados de más", tono: "malo" };
  return { valor: "0", linea: "lo esperado", tono: "igual" };
}

export function marcador(golesFavor: number, golesContra: number): string {
  return `${golesFavor}-${golesContra}`;
}

export function tonoMarcador(golesFavor: number, golesContra: number): TonoComparacion {
  return golesFavor > golesContra ? "bueno" : golesFavor < golesContra ? "malo" : "igual";
}

export const ETIQUETA_ESTADO: Record<EstadoNumerico, string> = {
  inferioridad: "con uno menos",
  igualdad: "iguales",
  superioridad: "con uno más",
};

/** Zonas 1-9 de la portería, vista desde el lanzador (como la de la app). */
export const ZONA_EN_PALABRAS: Record<number, string> = {
  1: "arriba a la izquierda",
  2: "arriba al centro",
  3: "arriba a la derecha",
  4: "a media altura izquierda",
  5: "al centro",
  6: "a media altura derecha",
  7: "abajo a la izquierda",
  8: "abajo al centro",
  9: "abajo a la derecha",
};

export type ViaAtaque = Exclude<TipoLanzamiento, "7m" | "desconocido">;
export const VIAS: ViaAtaque[] = ["pivote", "extremo", "exterior", "contragolpe"];
export const VIA: Record<ViaAtaque, { nombre: string; funciona: string; noEntra: string; masJuego: string }> = {
  pivote: { nombre: "pivote", funciona: "El pivote funciona", noEntra: "Desde el pivote no entra", masJuego: "más juego al pivote" },
  extremo: { nombre: "extremos", funciona: "Los extremos funcionan", noEntra: "Desde los extremos no entra", masJuego: "más juego por los extremos" },
  exterior: { nombre: "fuera", funciona: "Desde fuera entra", noEntra: "Desde fuera no entra", masJuego: "más lanzamiento exterior" },
  contragolpe: { nombre: "contragolpe", funciona: "El contragolpe funciona", noEntra: "Al contragolpe no entra", masJuego: "más contragolpe" },
};

/** Nombres de los factores en la pantalla en vivo ("numericas" se lee "Exclusiones"). */
export const ETIQUETA_FACTOR_ENVIVO: Record<ClaveFactor, string> = {
  porteria: "Portería",
  acierto: "Acierto de tiro",
  perdidas: "Pérdidas",
  numericas: "Exclusiones",
  sieteMetros: "7 metros",
};

/** "▼ venía de 71% en el min. 37": de dónde viene la probabilidad actual
 * (`pActual − delta`), sin cifras de puntos que no se sabe de qué son. */
export function textoVariacion(pActual: number, delta: number, desdeMinuto: number): string {
  return `${delta < 0 ? "▼" : "▲"} venía de ${porcentaje(pActual - delta)} en el min. ${desdeMinuto}`;
}

export function textoContexto(c: Contexto): string {
  switch (c.tipo) {
    case "exclusion":
      return c.equipo === "propio" ? "nuestra exclusión" : "su exclusión";
    case "tiempo_muerto":
      return c.equipo === "propio" ? "nuestro tiempo muerto" : "su tiempo muerto";
    case "cambio":
      return "un cambio";
    case "descanso":
      return "el descanso";
  }
}

/** Qué explica un momento clave ("parcial 0-5 tras nuestra exclusión"). */
export function queMomento(m: MomentoClave): string {
  const c = m.causa;
  if (c.tipo === "parcial") {
    const parcial = c.equipo === "propio" ? `${c.goles}-0` : `0-${c.goles}`;
    return `parcial ${parcial}${c.contexto ? ` tras ${textoContexto(c.contexto)}` : ""}`;
  }
  if (c.tipo === "exclusion") return c.equipo === "propio" ? "nuestra exclusión" : "su exclusión";
  if (c.tipo === "tiempo_muerto") return c.equipo === "propio" ? "nuestro tiempo muerto" : "su tiempo muerto";
  return "racha de goles";
}

/** "de ganar: 71% → 38%": la probabilidad al empezar y al acabar el tramo
 * del momento clave (`pFinal` es el punto del momento; `delta` su salto). */
export function textoSaltoMomento(pFinal: number, delta: number): string {
  return `de ganar: ${porcentaje(pFinal - delta)} → ${porcentaje(pFinal)}`;
}

export function textoMomento(m: MomentoClave): string {
  return `Min. ${m.minuto} · ${queMomento(m)}`;
}

/** Primer nombre ("Leire Etxeberria" → "Leire"). */
export function nombreCorto(nombre: string | null | undefined): string {
  return (nombre ?? "").trim().split(/\s+/)[0] ?? "";
}

/* ── Ficha técnica (post-partido): desarrollo y ataque ─────────────────── */

/** Minuto de partido de un segundo (11:20 → min 12). */
export function minutoDe(segundo: number): number {
  return Math.floor(segundo / 60) + 1;
}

/** "min 12-18" (o "min 12" si cabe en uno). `maxMinuto` evita el "min 61" del final. */
export function tramoMinutos(inicioSeg: number, finSeg: number, maxMinuto = Infinity): string {
  const a = Math.min(minutoDe(inicioSeg), maxMinuto);
  const b = Math.min(minutoDe(finSeg), maxMinuto);
  return a === b ? `min ${a}` : `min ${a}-${b}`;
}

/** Parcial: "0-5", "min 12-18", "tras nuestra exclusión". Los cambios solo
 * se citan si no hubo nada más (exclusión, tiempo muerto, descanso). */
export function textoParcial(p: Parcial, maxMinuto?: number): { marcador: string; tramo: string; contexto: string | null } {
  const fuertes = p.contexto.filter((c) => c.tipo !== "cambio");
  const usados = fuertes.length > 0 ? fuertes : p.contexto.slice(0, 1);
  const textos = [...new Set(usados.map(textoContexto))];
  return {
    marcador: p.equipo === "propio" ? `${p.goles}-0` : `0-${p.goles}`,
    tramo: tramoMinutos(p.inicioSeg, p.finSeg, maxMinuto),
    contexto: textos.length > 0 ? `tras ${textos.join(" y ")}` : null,
  };
}

/** Sequía: "7 min sin marcar", "min 34-41". */
export function textoSequia(s: Sequia, maxMinuto?: number): { cifra: string; duracion: string; tramo: string } {
  const min = Math.floor(s.segundos / 60);
  return { cifra: `${min}'`, duracion: `${min} min sin marcar`, tramo: tramoMinutos(s.inicioSeg, s.finSeg, maxMinuto) };
}

/** Efecto de un tiempo muerto: "TM nuestro · min 22 · antes 0-3 → después 3-1",
 * con veredicto desde nuestro punto de vista. */
export function textoTiempoMuerto(tm: EfectoTiempoMuerto): {
  quien: string;
  minuto: string;
  antes: string;
  despues: string;
  veredicto: string;
  tono: TonoComparacion;
} {
  const cambio = tm.despues - tm.antes;
  const tono: TonoComparacion = cambio >= MIN_CAMBIO_TIEMPO_MUERTO ? "bueno" : cambio <= -MIN_CAMBIO_TIEMPO_MUERTO ? "malo" : "igual";
  const nuestro = tm.equipo === "propio";
  const veredicto =
    tono === "igual"
      ? "Sin gran cambio"
      : nuestro
        ? tono === "bueno"
          ? "Funcionó"
          : "Fue a peor"
        : tono === "bueno"
          ? "No les sirvió"
          : "Les funcionó";
  return {
    quien: nuestro ? "TM nuestro" : "TM suyo",
    minuto: `min ${minutoDe(tm.segundo)}`,
    antes: marcador(tm.golesAntes.favor, tm.golesAntes.contra),
    despues: marcador(tm.golesDespues.favor, tm.golesDespues.contra),
    veredicto,
    tono,
  };
}

/** Titular de "Desarrollo del partido": el momento clave si lo hay; si no, el
 * mayor parcial; si no, que nadie se escapó. */
export function titularDesarrollo(en: { golesFavor: number; golesContra: number; momento: MomentoClave | null; parciales: Parcial[] }): string {
  const { momento, parciales } = en;
  if (momento) {
    const que = queMomento(momento);
    return momento.delta < 0 ? `Se torció en el min. ${momento.minuto}: ${que}` : `Giró a favor en el min. ${momento.minuto}: ${que}`;
  }
  const mayor = parciales.reduce<Parcial | null>((m, p) => (!m || p.goles > m.goles ? p : m), null);
  if (mayor) {
    const t = textoParcial(mayor);
    return `Sin un vuelco claro; el mayor parcial, ${t.marcador} en el ${t.tramo}`;
  }
  return "Partido sin rachas: nadie se escapó";
}

/** Vías en pasado, para la ficha. */
export const VIA_FICHA: Record<ViaAtaque, { nombre: string; funciono: string; noEntro: string; desde: string }> = {
  pivote: { nombre: "Pivote", funciono: "El pivote funcionó", noEntro: "Desde el pivote no entró", desde: "desde el pivote" },
  extremo: { nombre: "Extremos", funciono: "Los extremos funcionaron", noEntro: "Desde los extremos no entró", desde: "desde los extremos" },
  exterior: { nombre: "Exterior", funciono: "Desde fuera entró", noEntro: "Desde fuera no entró", desde: "desde fuera" },
  contragolpe: { nombre: "Contragolpe", funciono: "El contragolpe funcionó", noEntro: "Al contragolpe no entró", desde: "al contragolpe" },
};

const deTiros = (f: FilaVia) => `${f.goles} de ${f.tiros}`;

/** Titular de "Ataque": la vía que más se salió de lo normal en cada sentido
 * (primero las claras); sin ninguna, la eficiencia frente a la de siempre. */
export function titularAtaque(en: { vias: FilaVia[]; eficiencia: Metrica<{ valor: number; normal: number }> }): string {
  const candidatas = en.vias.filter(
    (f): f is FilaVia & { via: ViaAtaque } => f.via !== "7m" && f.tiros >= MIN_TIROS_TITULAR_VIA && f.tono !== "igual",
  );
  const peso = (f: FilaVia) => (f.certeza === "claro" ? 10 : 0) + Math.abs(f.goles / f.tiros - f.normal);
  const mejor = candidatas.filter((f) => f.tono === "bueno").sort((x, y) => peso(y) - peso(x))[0];
  const peor = candidatas.filter((f) => f.tono === "malo").sort((x, y) => peso(y) - peso(x))[0];
  if (mejor && peor) return `${VIA_FICHA[mejor.via].funciono} (${deTiros(mejor)}); ${VIA_FICHA[peor.via].desde}, ${deTiros(peor)}`;
  if (mejor) return `${VIA_FICHA[mejor.via].funciono}: ${deTiros(mejor)}`;
  if (peor) return `${VIA_FICHA[peor.via].noEntro}: ${deTiros(peor)}`;
  if (!en.eficiencia.disponible) return "Pocos datos de tiro para sacar conclusiones";
  const { valor, normal } = en.eficiencia.valor;
  const tono = comparacion(deCadaDiez(valor), deCadaDiez(normal), true).tono;
  const cifra = `${textoDeCadaDiez(valor)} ataques acabaron en gol`;
  if (tono === "bueno") return `Atacamos mejor que de costumbre: ${cifra}`;
  if (tono === "malo") return `Atacamos peor que de costumbre: ${cifra}`;
  return `Atacamos como siempre: ${cifra}`;
}

const palabraGoles = (n: number) => (n === 1 ? "gol" : "goles");

/** Goles − xG en juego abierto: cifra con signo y una línea en palabras. */
export function textoAcierto(golesMenosXg: number): { valor: string; linea: string; tono: TonoComparacion } {
  const r = redondear(golesMenosXg);
  if (r > 0) return { valor: conSigno(r), linea: `Marcamos ${r} ${palabraGoles(r)} más de lo que suelen dar esos tiros`, tono: "bueno" };
  if (r < 0) {
    return {
      valor: conSigno(r),
      linea: `Marcamos ${-r} ${palabraGoles(-r)} menos de lo que suelen dar esos tiros: faltó acierto, no ocasiones`,
      tono: "malo",
    };
  }
  return { valor: "0", linea: "Marcamos lo que suelen dar esos tiros", tono: "igual" };
}

/* ── Ficha técnica: qué supuso cada acción ─────────────────────────────── */

const nGoles = (n: number) => `${n} ${palabraGoles(n)}`;
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const acabo = (n: number) => (n === 1 ? "acabó" : "acabaron");

type ResumenDesenlaces = { total: number; gol: number; contra: number };

/** Titular de "Qué supuso cada acción": lo que costaron las pérdidas frente
 * a lo que dieron robos y paradas, con el nombre de quien más pesó. */
export function titularConsecuencias(
  c: { perdidas: ResumenDesenlaces & { porJugador: { jugadorId: string | null; gol: number }[] }; robos: ResumenDesenlaces; paradas: ResumenDesenlaces },
  nombre: (id: string) => string,
): string {
  const coste = c.perdidas.gol;
  const ganancia = c.robos.gol + c.paradas.gol;
  if (coste === 0 && ganancia === 0) return "Ninguna pérdida, robo ni parada acabó en gol";
  const top = c.perdidas.porJugador[0];
  const quien = top?.jugadorId ? nombre(top.jugadorId) : "";
  const pesa = !!(top?.jugadorId && quien && top.gol >= 2 && top.gol * 2 >= coste);
  if (ganancia > coste) {
    if (coste === 0) return `Robos y paradas nos dieron ${nGoles(ganancia)}; ninguna pérdida nos costó gol`;
    return `Robos y paradas nos dieron ${nGoles(ganancia)}; las pérdidas nos costaron ${coste}${pesa ? ` (${top.gol} de ${quien})` : ""}`;
  }
  if (pesa) return `Las pérdidas nos costaron ${nGoles(coste)}; ${top.gol} de ${quien}`;
  if (ganancia > 0) return `Las pérdidas nos costaron ${nGoles(coste)}; robos y paradas nos dieron ${ganancia}`;
  return `Las pérdidas nos costaron ${nGoles(coste)}`;
}

/** "2 acabaron en gol suyo, 1 a la contra" / "ninguna acabó en gol nuestro". */
export function detalleDesenlace(r: ResumenDesenlaces, de: "suyo" | "nuestro", femenino: boolean): string {
  if (r.gol === 0) return `${femenino ? "ninguna" : "ninguno"} acabó en gol ${de}`;
  const contra =
    r.contra === 0 ? "" : r.contra === r.gol ? (r.gol === 1 ? ", a la contra" : `, ${femenino ? "todas" : "todos"} a la contra`) : `, ${r.contra} a la contra`;
  return `${r.gol} ${acabo(r.gol)} en gol ${de}${contra}`;
}

export const ACCION = {
  perdidas: { uno: "pérdida", varios: "pérdidas", de: "suyo", femenino: true },
  robos: { uno: "robo", varios: "robos", de: "nuestro", femenino: false },
  paradas: { uno: "parada", varios: "paradas", de: "nuestro", femenino: true },
  fallos: { uno: "tiro fallado", varios: "tiros fallados", de: "suyo", femenino: false },
} as const;

const QUE_ACABA: Record<keyof typeof ACCION, { ninguno: string; plural: string }> = {
  perdidas: { ninguno: "casi ninguna pérdida acaba en gol suyo", plural: "pérdidas acaban en gol suyo" },
  robos: { ninguno: "casi ningún robo acaba en gol nuestro", plural: "robos acaban en gol nuestro" },
  paradas: { ninguno: "casi ninguna parada acaba en gol nuestro", plural: "paradas acaban en gol nuestro" },
  fallos: { ninguno: "casi ningún tiro fallado acaba en contra suya", plural: "tiros fallados acaban en contra suya" },
};

/** La comparación con lo normal en una frase: "Peor que de costumbre:
 * normalmente casi ningún tiro fallado acaba en contra suya". */
export function fraseNormal(tipo: keyof typeof ACCION, normal: number, tono: TonoComparacion): string {
  const d = deCadaDiez(normal);
  const q = QUE_ACABA[tipo];
  const lo = d === 0 ? q.ninguno : `${d} de cada 10 ${q.plural}`;
  const veredicto = tono === "bueno" ? "Mejor que de costumbre" : tono === "malo" ? "Peor que de costumbre" : "Como de costumbre";
  return `${veredicto}: normalmente ${lo}`;
}

/** "3 pérdidas" + "2 acabaron en gol suyo, 1 a la contra". */
export function lineaAccion(tipo: keyof typeof ACCION, r: ResumenDesenlaces): { cuantas: string; detalle: string } {
  const a = ACCION[tipo];
  return { cuantas: plural(r.total, a.uno, a.varios), detalle: detalleDesenlace(r, a.de, a.femenino) };
}

const DOS_MIN = "2′";

/** Exclusión con su parcial: "2′ a Asier", "min 14", "0-2". El tono compara
 * los goles netos con los de una exclusión normal (nuestra o suya). */
export function textoExclusion(
  x: { equipo: "propio" | "rival"; jugadorId: string | null; cumple: string | null; oficial: 1 | 2 | null; roja: boolean; segundo: number; golesFavor: number; golesContra: number },
  nombre: (id: string) => string,
  normalNeto: number,
): { quien: string; minuto: string; parcial: string; tono: TonoComparacion } {
  let quien: string;
  if (x.equipo === "rival") quien = x.roja ? "Roja suya" : `${DOS_MIN} suyo`;
  else if (x.oficial != null) quien = `${DOS_MIN} al banquillo${x.cumple ? ` (la cumple ${nombre(x.cumple)})` : ""}`;
  else {
    const n = x.jugadorId ? nombre(x.jugadorId) : "";
    quien = x.roja ? (n ? `Roja a ${n}` : "Roja nuestra") : n ? `${DOS_MIN} a ${n}` : `${DOS_MIN} nuestro`;
  }
  const dif = x.golesFavor - x.golesContra - normalNeto;
  const tono: TonoComparacion = dif >= 1 ? "bueno" : dif <= -1 ? "malo" : "igual";
  return { quien, minuto: `min ${minutoDe(x.segundo)}`, parcial: marcador(x.golesFavor, x.golesContra), tono };
}

/** "Cometido por Gorka", "min 16", "gol suyo" / "lo paró Unai". */
export function textoSiete(
  s: { tipo: "siete_cometido" | "siete_provocado"; jugadorId: string | null; segundo: number | null; lanzadorId: string | null; resultado: string | null },
  nombre: (id: string) => string,
): { quien: string; minuto: string | null; desenlace: string; tono: TonoComparacion } {
  const cometido = s.tipo === "siete_cometido";
  const n = s.jugadorId ? nombre(s.jugadorId) : "";
  const quien = `${cometido ? "Cometido" : "Provocado"}${n ? ` por ${n}` : ""}`;
  const minuto = s.segundo == null ? null : `min ${minutoDe(s.segundo)}`;
  const lanzador = s.lanzadorId ? nombre(s.lanzadorId) : "";
  if (s.resultado == null) return { quien, minuto, desenlace: "no consta el lanzamiento", tono: "igual" };
  if (cometido) {
    if (s.resultado === "gol") return { quien, minuto, desenlace: "gol suyo", tono: "malo" };
    if (s.resultado === "parado") return { quien, minuto, desenlace: lanzador ? `lo paró ${lanzador}` : "lo paramos", tono: "bueno" };
    return { quien, minuto, desenlace: "lo fallaron", tono: "bueno" };
  }
  if (s.resultado === "gol") return { quien, minuto, desenlace: lanzador ? `gol de ${lanzador}` : "gol nuestro", tono: "bueno" };
  if (s.resultado === "parado") return { quien, minuto, desenlace: lanzador ? `se lo pararon a ${lanzador}` : "nos lo pararon", tono: "malo" };
  return { quien, minuto, desenlace: lanzador ? `${lanzador} lo falló` : "lo fallamos", tono: "malo" };
}

/* ── Ficha técnica: porterías ──────────────────────────────────────────── */

export const capitalizar = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t);

type CeldaTexto = { zona: number; tiros: number; aciertos: number; normal: number; tono: TonoComparacion; certeza: string | null };

/** La zona que más se salió de lo normal en un sentido (más tiros y más diferencia pesan más). */
export function zonaDestacada<T extends CeldaTexto>(celdas: T[], tono: "bueno" | "malo"): T | null {
  const peso = (c: T) => (c.certeza === "claro" ? 10 : 0) + Math.abs(c.aciertos / c.tiros - c.normal) * c.tiros;
  return celdas.filter((c) => c.tono === tono && c.tiros > 0).sort((a, b) => peso(b) - peso(a))[0] ?? null;
}

/** "Arriba a la derecha: 3 de 3 (normal 6 de cada 10)". */
export function textoZona(c: CeldaTexto, verbo: string): string {
  return `${capitalizar(ZONA_EN_PALABRAS[c.zona])}: ${verbo} ${c.aciertos} de ${c.tiros} (normal ${textoDeCadaDiez(c.normal)})`;
}

/** Titular de "Porterías": el portero que más se salió de lo esperado y la
 * zona por la que más nos castigaron. */
export function titularPorterias(
  en: { porteros: { porteroId: string | null; evitados: number; tirosAPuerta: number }[]; nuestraPorteria: { celdas: CeldaTexto[] } },
  nombre: (id: string) => string,
): string {
  const destacado = en.porteros.filter((p) => p.porteroId && p.tirosAPuerta > 0).sort((a, b) => Math.abs(b.evitados) - Math.abs(a.evitados))[0];
  const r = destacado ? redondear(destacado.evitados) : 0;
  const portero =
    destacado && r !== 0
      ? r > 0
        ? `${nombre(destacado.porteroId!)} paró ${nGoles(r)} más de lo esperado`
        : `${nombre(destacado.porteroId!)} encajó ${nGoles(-r)} más de lo esperado`
      : null;
  const peor = zonaDestacada(en.nuestraPorteria.celdas, "malo");
  const zona = peor ? `${ZONA_EN_PALABRAS[peor.zona]} nos marcaron ${peor.tiros - peor.aciertos} de ${peor.tiros}` : null;
  if (portero && zona) return `${portero}; ${zona}`;
  if (portero) return portero;
  if (zona) return capitalizar(zona);
  return "Las porterías, dentro de lo normal";
}

/* ── Ficha técnica: cómo fue el marcador y sanciones ───────────────────── */

/** Minutos enteros de tres tramos que suman exactamente `totalMin`. */
function repartirMinutos(segs: number[], totalMin: number): number[] {
  const mins = segs.map((s) => Math.round(s / 60));
  const sobra = totalMin - mins.reduce((a, b) => a + b, 0);
  if (sobra !== 0) {
    const i = segs.indexOf(Math.max(...segs));
    mins[i] += sobra;
  }
  return mins;
}

const unirY = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);

/** "Fuimos por delante 38 minutos, por detrás 14 y empatados 8; nunca
 * perdimos de más de 3". La segunda parte mira lo que pudo torcer el resultado. */
export function titularMarcador(r: {
  delante: number;
  detras: number;
  empate: number;
  duracionSeg: number;
  maxVentaja: { dif: number };
  maxDesventaja: { dif: number };
  final: { favor: number; contra: number };
}): string {
  const [d, t, e] = repartirMinutos([r.delante, r.detras, r.empate], Math.round(r.duracionSeg / 60));
  const tramos = [
    d > 0 ? `por delante ${d} ${d === 1 ? "minuto" : "minutos"}` : null,
    t > 0 ? `por detrás ${t}` : null,
    e > 0 ? `empatados ${e}` : null,
  ].filter((x): x is string => x !== null);
  // Si el primer tramo no es "por delante", lleva él la palabra "minutos".
  if (d === 0 && tramos.length > 0) tramos[0] = tramos[0].replace(/(\d+)$/, (n) => `${n} ${n === "1" ? "minuto" : "minutos"}`);
  const primera = `Fuimos ${unirY(tramos)}`;
  const ventaja = r.maxVentaja.dif;
  const desventaja = -r.maxDesventaja.dif;
  let segunda: string;
  if (r.final.favor > r.final.contra) segunda = desventaja === 0 ? "nunca fuimos por detrás" : `nunca perdimos de más de ${desventaja}`;
  else if (r.final.favor < r.final.contra) segunda = ventaja === 0 ? "nunca fuimos por delante" : `nunca ganamos de más de ${ventaja}`;
  else segunda = `llegamos a ganar de ${ventaja} y a perder de ${desventaja}`;
  if (ventaja === 0 && desventaja === 0) return "Empate de principio a fin: nadie se escapó";
  return `${primera}; ${segunda}`;
}

const verboParcial = (favor: number, contra: number) => (favor > contra ? "ganamos" : favor < contra ? "perdimos" : "empatamos");

/** "3 exclusiones nuestras y 2 suyas; con uno menos perdimos 2-5". */
export function titularSanciones(
  r: {
    propias: { exclusiones: number; favor: number; contra: number };
    rivales: { exclusiones: number; favor: number; contra: number };
    sanciones: unknown[];
    sinMinuto?: number;
    exclusionesSinMinuto?: { propio: number; rival: number };
    /** false: las exclusiones del rival no se apuntaban (nunca decir que no tuvo). */
    exclusionesRivalRegistradas?: boolean;
  },
  equipos?: NombresEquipos,
): string {
  const t = titularSancionesBase(r, equipos);
  if (r.exclusionesRivalRegistradas !== false) return t;
  const rival = equipos ? `las exclusiones de ${equipos.r}` : "las exclusiones del rival";
  const aviso = `${rival} no se registraban en este partido`;
  // "Partido sin sanciones" afirmaría algo que no se sabe del rival.
  if (t === "Partido sin sanciones") return `Sin sanciones de ${equipos?.n ?? "los nuestros"}; ${aviso}`;
  return `${t}; ${aviso}`;
}

function titularSancionesBase(r: Parameters<typeof titularSanciones>[0], equipos?: NombresEquipos): string {
  const { propias: p, rivales: s } = r;
  if (r.sanciones.length === 0) {
    // Sin minuto apuntado: se cuentan, pero no se puede saber qué costaron.
    const x = r.exclusionesSinMinuto;
    if (!r.sinMinuto) return "Partido sin sanciones";
    const n = x ? x.propio + x.rival : 0;
    if (!x || n === 0) return `${r.sinMinuto} ${r.sinMinuto === 1 ? "tarjeta" : "tarjetas"}, sin minuto apuntado`;
    const de = (k: number, quien: string) => `${k} de ${quien}`;
    const quienes = [x.propio > 0 ? de(x.propio, equipos?.n ?? "los nuestros") : null, x.rival > 0 ? de(x.rival, equipos?.r ?? "ellos") : null].filter((v): v is string => v !== null);
    return `${n} ${n === 1 ? "exclusión" : "exclusiones"} (${unirY(quienes)}) sin minuto apuntado: no se puede saber qué costaron`;
  }
  if (equipos) {
    // Con nombres: "4 exclusiones de Coras y 2 de Bidasoa; con uno menos perdimos 2-7".
    const ex = (n: number) => `${n} ${n === 1 ? "exclusión" : "exclusiones"}`;
    const partesN = [
      p.exclusiones > 0 ? `${ex(p.exclusiones)} de ${equipos.n}` : null,
      s.exclusiones > 0 ? (p.exclusiones > 0 ? `${s.exclusiones} de ${equipos.r}` : `${ex(s.exclusiones)} de ${equipos.r}`) : null,
    ].filter((x): x is string => x !== null);
    if (partesN.length === 0) return "Sin exclusiones: solo tarjetas";
    const tituloN = capitalizar(unirY(partesN));
    if (p.exclusiones > 0) return `${tituloN}; con uno menos ${verboParcial(p.favor, p.contra)} ${marcador(p.favor, p.contra)}`;
    return `${tituloN}; con uno más ${verboParcial(s.favor, s.contra)} ${marcador(s.favor, s.contra)}`;
  }
  const cuenta = (n: number, de: string) => `${n} ${n === 1 ? "exclusión" : "exclusiones"} ${de}${n === 1 ? "" : "s"}`;
  const partes = [p.exclusiones > 0 ? cuenta(p.exclusiones, "nuestra") : null, s.exclusiones > 0 ? (p.exclusiones > 0 ? `${s.exclusiones} ${s.exclusiones === 1 ? "suya" : "suyas"}` : cuenta(s.exclusiones, "suya")) : null].filter(
    (x): x is string => x !== null,
  );
  if (partes.length === 0) return "Sin exclusiones: solo tarjetas";
  const titulo = capitalizar(unirY(partes));
  if (p.exclusiones > 0) return `${titulo}; con uno menos ${verboParcial(p.favor, p.contra)} ${marcador(p.favor, p.contra)}`;
  return `${titulo}; con uno más ${verboParcial(s.favor, s.contra)} ${marcador(s.favor, s.contra)}`;
}

/* ── Identidad de equipo: nombres en vez de "nuestro/suyo" ─────────────── */

/** Nombre completo y corto de cada equipo ("BM Coras" / "Coras"). */
export type NombresEquipos = { nuestro: string; rival: string; n: string; r: string };

const PREFIJOS_CLUB = new Set(["bm", "b.m.", "cb", "c.b.", "cd", "c.d.", "sd", "hc", "club", "balonmano", "handball", "ud", "sc"]);

/** "BM Coras" → "Coras"; "Club Balonmano Bidasoa Irun" → "Bidasoa". Para chips y textos. */
export function nombreCortoEquipo(nombre: string): string {
  const palabras = nombre.trim().split(/\s+/).filter(Boolean);
  const resto = palabras.filter((p, i) => !(PREFIJOS_CLUB.has(p.toLowerCase()) && i < palabras.length - 1));
  const primera = resto.find((p) => !PREFIJOS_CLUB.has(p.toLowerCase())) ?? palabras[0] ?? nombre;
  return primera.length > 12 ? `${primera.slice(0, 11)}.` : primera;
}

export function nombresEquipos(nuestro: string, rival: string): NombresEquipos {
  return { nuestro, rival, n: nombreCortoEquipo(nuestro), r: nombreCortoEquipo(rival) };
}

/** Cambia "nuestro/suyo" por el nombre de cada equipo en un texto ya redactado. */
export function nombrar(texto: string, e: Pick<NombresEquipos, "n" | "r">): string {
  const pares: [string, string][] = [
    ["goles suyos", `goles de ${e.r}`],
    ["gol suyo", `gol de ${e.r}`],
    ["goles nuestros", `goles de ${e.n}`],
    ["gol nuestro", `gol de ${e.n}`],
    ["contra suya", `contra de ${e.r}`],
    ["nuestra exclusión", `la exclusión de ${e.n}`],
    ["su exclusión", `la exclusión de ${e.r}`],
    ["nuestro tiempo muerto", `el tiempo muerto de ${e.n}`],
    ["su tiempo muerto", `el tiempo muerto de ${e.r}`],
  ];
  return pares.reduce((s, [a, b]) => s.split(a).join(b), texto);
}

/* ── Ficha técnica: cómo tiramos ───────────────────────────────────────── */

type ConteoTexto = { tiros: number; goles: number; fuera: number; poste: number };

/** Quién tiró, para el titular: el equipo (nosotros) o los elegidos. */
export type SujetoTiro = { nombre: string | null; plural: boolean };
export const EQUIPO_TIRO: SujetoTiro = { nombre: null, plural: true };

/** "Marcamos 23 de 41 (56%): de 7 metros, 5 de 6; se nos fueron fuera 9 y 2 al poste".
 * Con un subconjunto, en tercera persona: "Jon y Ander marcaron 8 de 20 (40%)…". */
export function titularTiro(total: ConteoTexto, siete: ConteoTexto, quien: SujetoTiro = EQUIPO_TIRO): string {
  if (total.tiros === 0) return quien.nombre ? `${quien.nombre}: sin tiros en este partido` : "Sin tiros registrados";
  const verbo = quien.nombre ? `${quien.nombre} ${quien.plural ? "marcaron" : "marcó"}` : "Marcamos";
  const cabeza = `${verbo} ${total.goles} de ${total.tiros} (${porcentaje(total.goles / total.tiros)})`;
  const resto: string[] = [];
  if (siete.tiros > 0) resto.push(`de 7 metros, ${siete.goles} de ${siete.tiros}`);
  const se = quien.nombre ? (quien.plural ? "se les" : "se le") : "se nos";
  const fueron = (n: number) => (n === 1 ? "fue" : "fueron");
  if (total.fuera > 0 && total.poste > 0) resto.push(`${se} ${fueron(total.fuera)} fuera ${total.fuera} y ${total.poste} al poste`);
  else if (total.fuera > 0) resto.push(`${se} ${fueron(total.fuera)} fuera ${total.fuera}`);
  else if (total.poste > 0) resto.push(`${total.poste} al poste`);
  else resto.push("ninguno fuera");
  return `${cabeza}: ${resto.join("; ")}`;
}

type CmpTiro = { valor: number; normal: number };

/** Cabecera de la comparación: de quién es "lo normal". */
export function cabeceraNormalTiro(deQuien: "equipo" | "jugadores"): string {
  return deQuien === "equipo" ? "Frente a lo normal del equipo" : "Frente a lo normal de estos jugadores";
}

/** "Acierto 56% · normal 48%" / "Fuera o poste 27% · normal 25%" (el tono lo dice el chip). */
export function fraseNormalTiro(tipo: "acierto" | "fuera", c: CmpTiro): string {
  return `${tipo === "acierto" ? "Acierto" : "Fuera o poste"} ${porcentaje(c.valor)} · normal ${porcentaje(c.normal)}`;
}

/** Nombre de una posición de lanzamiento en la ficha de tiro. */
export function nombreViaTiro(via: TipoLanzamiento): string {
  if (via === "7m") return "7 metros";
  if (via === "desconocido") return "Sin posición";
  return VIA_FICHA[via].nombre;
}

/** La posición con más y con menos acierto (de al menos MIN_TIROS_TITULAR_VIA
 * tiros, sin 7 m ni tiros sin posición). Null si ninguna llega. */
export function fraseViasTiro(vias: { via: TipoLanzamiento; conteo: ConteoTexto }[]): string | null {
  const validas = vias.filter((v) => v.via !== "7m" && v.via !== "desconocido" && v.conteo.tiros >= MIN_TIROS_TITULAR_VIA);
  if (validas.length === 0) return null;
  const p = (v: (typeof validas)[number]) => v.conteo.goles / v.conteo.tiros;
  const orden = [...validas].sort((a, b) => p(b) - p(a) || b.conteo.tiros - a.conteo.tiros);
  const cifra = (v: (typeof validas)[number]) => `${nombreViaTiro(v.via).toLowerCase()}, ${v.conteo.goles} de ${v.conteo.tiros} (${porcentaje(p(v))})`;
  const mejor = orden[0];
  const peor = orden[orden.length - 1];
  if (orden.length === 1) return `Con 3 tiros o más, solo ${cifra(mejor)}`;
  if (p(mejor) === p(peor)) return `Mismo acierto en todas las posiciones con 3 tiros o más (${porcentaje(p(mejor))})`;
  return `Más acierto: ${cifra(mejor)}. Menos: ${cifra(peor)}`;
}
