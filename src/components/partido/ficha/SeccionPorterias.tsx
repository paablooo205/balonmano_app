import type { ReactNode } from "react";
import type { CeldaZona, MapaPorteria, PorteriasFicha, ResumenSiete } from "@/lib/analitica/fichaDetalle";
import {
  capitalizar, deCadaDiez, textoDeCadaDiez, textoZona, titularPorterias, zonaDestacada, ZONA_EN_PALABRAS, type TonoComparacion,
} from "@/lib/analitica/textos";
import type { JugadoresRow } from "@/types/database";
import { COLOR_TONO, ETIQUETA_SECCION, SUBTITULO, TITULAR } from "./estilo";
import { nombresDe } from "./nombres";
import { porteriaFicha } from "./porteriaFicha";
import { ChipCerteza, ChipTono, SinCortarMarcadores, SinDatos } from "./Piezas";

/** Fondo de una zona: verde/rojo según sea mejor/peor que lo normal en ESA
 * zona (no el volumen); intenso si la diferencia es clara, suave si hay que vigilarla. */
function fondoCelda(c: CeldaZona): string {
  if (c.tiros === 0) return "var(--color-card-hover)";
  if (c.tono === "bueno") return c.certeza === "claro" ? "color-mix(in srgb, var(--color-success) 30%, white)" : "color-mix(in srgb, var(--color-success) 13%, white)";
  if (c.tono === "malo") return c.certeza === "claro" ? "color-mix(in srgb, var(--color-accent) 28%, white)" : "color-mix(in srgb, var(--color-accent) 11%, white)";
  return "white";
}

const VALORACION: Record<TonoComparacion, string> = {
  bueno: "mejor que lo normal",
  malo: "peor que lo normal",
  igual: "como lo normal",
  atencion: "a vigilar",
};

function Celda({ c, acierto }: { c: CeldaZona; acierto: string }) {
  const etiqueta =
    c.tiros === 0
      ? `${capitalizar(ZONA_EN_PALABRAS[c.zona])}: sin tiros a puerta`
      : `${capitalizar(ZONA_EN_PALABRAS[c.zona])}: ${c.aciertos} ${acierto} de ${c.tiros}; normal ${textoDeCadaDiez(c.normal)}${c.tiros > 1 ? `; ${VALORACION[c.tono]}` : ""}`;
  return (
    <div
      role="img"
      aria-label={etiqueta}
      title={etiqueta}
      className="flex min-h-[70px] flex-col items-center justify-center gap-1 px-1 py-2 text-center md:min-h-[78px]"
      style={{ backgroundColor: fondoCelda(c) }}
    >
      {c.tiros === 0 ? (
        <span className="text-[13px] text-[var(--color-text-faint)]">—</span>
      ) : (
        <>
          <span className="stat-number text-[22px] leading-none text-[var(--color-ink)]">
            {c.aciertos}
            <span className="text-[var(--color-text-muted)]">/{c.tiros}</span>
          </span>
          <span className="text-[11px] leading-none text-[var(--color-text-muted)]">normal {deCadaDiez(c.normal)}</span>
        </>
      )}
    </div>
  );
}

/** Portería vista desde el lanzador: postes y larguero en tinta, sin línea de gol. */
function Marco({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-t-[6px] border-x-[5px] border-t-[5px] border-[var(--color-ink)]">
      <div className="grid grid-cols-3 gap-px bg-[var(--color-border)]">{children}</div>
    </div>
  );
}

function Porteria({ titulo, mapa, tipo }: { titulo: string; mapa: MapaPorteria; tipo: "goles" | "paradas" }) {
  const verbo = tipo === "goles" ? "marcamos" : "paramos";
  const mejor = zonaDestacada(mapa.celdas, "bueno");
  const peor = zonaDestacada(mapa.celdas, "malo");
  const esperado = Math.round(mapa.esperado * mapa.tiros);
  return (
    <figure className="flex min-w-0 flex-col gap-2.5">
      <h3 className={SUBTITULO}>{titulo}</h3>
      {mapa.tiros === 0 ? (
        <SinDatos>Sin tiros a puerta con la zona apuntada.</SinDatos>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="stat-number text-[34px] leading-[0.9]" style={{ color: mapa.tono === "igual" ? "var(--color-ink)" : COLOR_TONO[mapa.tono] }}>
              {mapa.aciertos}/{mapa.tiros}
            </span>
            <span className="text-[14px] font-semibold text-[var(--color-ink)]">{tipo === "goles" ? "goles de tiros a puerta" : "paradas de tiros a puerta"}</span>
            <ChipTono tono={mapa.tono}>{mapa.tono === "igual" ? "como siempre" : `lo normal: ${esperado}`}</ChipTono>
            {mapa.certeza && <ChipCerteza certeza={mapa.certeza} />}
          </div>
          <p className="-mt-1 text-[12px] leading-snug text-[var(--color-text-muted)]">
            {tipo === "goles"
              ? `Por las zonas a las que tiramos, lo normal habría sido marcar ${esperado}.`
              : `Por las zonas a las que nos tiraron, lo normal habría sido parar ${esperado}.`}
          </p>
          <Marco>
            {mapa.celdas.map((c) => (
              <Celda key={c.zona} c={c} acierto={tipo} />
            ))}
          </Marco>
          <figcaption className="flex flex-col gap-1 text-[13px] leading-snug text-[var(--color-ink)]">
            {mejor && (
              <span className="flex items-baseline gap-2">
                <span aria-hidden className="mt-1 h-2.5 w-2.5 shrink-0 translate-y-[1px] rounded-full" style={{ backgroundColor: COLOR_TONO.bueno }} />
                {textoZona(mejor, verbo)}
              </span>
            )}
            {peor && (
              <span className="flex items-baseline gap-2">
                <span aria-hidden className="mt-1 h-2.5 w-2.5 shrink-0 translate-y-[1px] rounded-full" style={{ backgroundColor: COLOR_TONO.malo }} />
                {textoZona(peor, verbo)}
              </span>
            )}
            {!mejor && !peor && <span className="text-[var(--color-text-muted)]">Ninguna zona se salió de lo normal.</span>}
          </figcaption>
        </>
      )}
    </figure>
  );
}

/** 7 m: cifra frente a lo normal y una mini portería con dónde fueron. */
function Siete({ s, tipo }: { s: ResumenSiete | null; tipo: "propio" | "rival" }) {
  if (!s) return <p className="text-[13px] text-[var(--color-text-muted)]">{tipo === "propio" ? "Sin 7 metros a favor." : "Sin 7 metros en contra."}</p>;
  const k = tipo === "propio" ? s.goles : s.tiros - s.goles;
  const normal = tipo === "propio" ? s.normalGol : 1 - s.normalGol;
  const tono: TonoComparacion = Math.abs(deCadaDiez(k / s.tiros) - deCadaDiez(normal)) < 1 ? "igual" : k / s.tiros > normal ? "bueno" : "malo";
  return (
    <div className="flex items-center gap-3">
      <div className="grid shrink-0 grid-cols-3 gap-px rounded-t-[3px] border-x-[3px] border-t-[3px] border-[var(--color-ink)] bg-[var(--color-border)]" aria-hidden>
        {s.porZona.map((z) => (
          <span
            key={z.zona}
            className="flex h-[24px] w-[30px] items-center justify-center text-[11px] font-semibold leading-none text-[var(--color-ink)]"
            style={{ backgroundColor: z.tiros === 0 ? "var(--color-card-hover)" : "white" }}
          >
            {z.tiros === 0 ? "" : tipo === "propio" ? `${z.goles}/${z.tiros}` : `${z.tiros - z.goles}/${z.tiros}`}
          </span>
        ))}
      </div>
      <p className="min-w-0 text-[13px] leading-snug text-[var(--color-ink)]">
        <b className="font-semibold">7 metros:</b> {tipo === "propio" ? "marcamos" : "paramos"} {k} de {s.tiros}{" "}
        <span className="text-[var(--color-text-muted)]">· normal {textoDeCadaDiez(normal)}</span>{" "}
        {tono !== "igual" && <ChipTono tono={tono}>{tono === "bueno" ? "mejor" : "peor"}</ChipTono>}
      </p>
    </div>
  );
}

function Leyenda() {
  const m = (bg: string, texto: string) => (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className="h-3.5 w-3.5 shrink-0 rounded-[3px] border border-[var(--color-border)]" style={{ backgroundColor: bg }} />
      {texto}
    </span>
  );
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--color-text-muted)]">
      {m("color-mix(in srgb, var(--color-success) 30%, white)", "Mejor que lo normal en esa zona")}
      {m("color-mix(in srgb, var(--color-accent) 28%, white)", "Peor")}
      {m("color-mix(in srgb, var(--color-success) 13%, white)", "Suave: a vigilar")}
      {m("white", "Como siempre o un solo tiro")}
      <span className="basis-full">Cada zona compara este partido con lo que suele entrar (o pararse) en esa misma zona. Juego abierto, sin 7 metros.</span>
    </div>
  );
}

/** "Porterías": nuestros tiros y nuestra portería por zona, frente a lo
 * normal de cada zona; porteros con goles parados de más. */
export function SeccionPorterias({ porterias, jugadores }: { porterias: PorteriasFicha; jugadores: JugadoresRow[] }) {
  const nombres = nombresDe(jugadores);
  const { nuestrosTiros, nuestraPorteria, porteros } = porterias;
  return (
    <section aria-labelledby="ficha-porterias">
      <h2 id="ficha-porterias" className={ETIQUETA_SECCION}>
        Porterías
      </h2>
      <div className="card-surface flex flex-col gap-5 p-4 md:p-6">
        <p className={TITULAR}>
          <SinCortarMarcadores texto={titularPorterias(porterias, (id) => nombres.nombre(id))} />
        </p>
        <div className="grid grid-cols-1 gap-x-8 gap-y-6 md:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-3">
            <Porteria titulo="Nuestros tiros · dónde entra" mapa={nuestrosTiros} tipo="goles" />
            <Siete s={porterias.sietePropio} tipo="propio" />
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            <Porteria titulo="Nuestra portería · dónde paramos" mapa={nuestraPorteria} tipo="paradas" />
            <Siete s={porterias.sieteRival} tipo="rival" />
          </div>
        </div>
        <Leyenda />

        {porteros.some((p) => p.porteroId && p.tirosAPuerta + p.sieteRecibidos > 0) && (
          <div className="flex flex-col gap-2 border-t border-[var(--color-border)] pt-4">
            <h3 className={SUBTITULO}>Porteros · goles parados frente a lo esperado por dónde les tiraron</h3>
            <ul className="divide-y divide-[var(--color-border)]">
              {porteros
                .filter((p) => p.porteroId && p.tirosAPuerta + p.sieteRecibidos > 0)
                .map((p) => {
                  const t = porteriaFicha(p.evitados);
                  return (
                    <li key={p.porteroId} className="grid grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-x-2.5 py-2.5">
                      <span className="stat-number text-right text-[16px] text-[var(--color-text-muted)]">{nombres.dorsal(p.porteroId) ?? "–"}</span>
                      <span className="min-w-0 text-[13px] leading-snug text-[var(--color-text-muted)]">
                        <b className="font-semibold text-[var(--color-ink)]">{nombres.nombre(p.porteroId) || "Portero"}</b> · {p.paradas} de {p.tirosAPuerta}{" "}
                        a puerta en juego
                        {p.sieteRecibidos > 0 && (
                          <span className="block">
                            7 metros: paró {p.sieteParados} de {p.sieteRecibidos}
                          </span>
                        )}
                      </span>
                      <span className="text-right">
                        <span className="stat-number block text-[24px] leading-none" style={{ color: t.tono === "igual" ? "var(--color-ink)" : COLOR_TONO[t.tono] }}>
                          {t.valor}
                        </span>
                        <span className="text-[11px] text-[var(--color-text-muted)]">{t.linea}</span>
                      </span>
                    </li>
                  );
                })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
