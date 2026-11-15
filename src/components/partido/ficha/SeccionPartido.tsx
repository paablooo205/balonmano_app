import type { DesarrolloFicha } from "@/lib/analitica/ficha";
import type { ResumenMarcador } from "@/lib/analitica/marcador";
import { porcentaje, queMomento, titularMarcador } from "@/lib/analitica/textos";
import type { Metrica } from "@/lib/analitica/tipos";
import { ETIQUETA_SECCION, TITULAR } from "./estilo";
import { GraficoMarcador } from "./GraficoMarcador";
import { SinCortarMarcadores, SinDatos } from "./Piezas";
import { ListasDesarrollo } from "./SeccionDesarrollo";

/** "¿Cómo fue el partido?": la diferencia de goles como línea de tiempo
 * principal (con parciales, tiempos muertos y momento clave encima) y, debajo,
 * parciales, sequías y efecto de cada tiempo muerto. La probabilidad de ganar
 * no tiene gráfico propio: queda en una frase sobre el momento clave. */
export function SeccionPartido({ desarrollo, marcador: m }: { desarrollo: DesarrolloFicha; marcador: Metrica<ResumenMarcador> }) {
  const p = desarrollo.probabilidad;
  const momento = p.disponible ? p.valor.momentoClave : null;
  const pMomento = momento && p.disponible ? p.valor.serie.find((x) => x.segundo === momento.segundo)?.pGanar : undefined;
  const titular = desarrollo.titular ?? (m.disponible ? titularMarcador(m.valor) : null);
  return (
    <section aria-labelledby="ficha-partido" className="scroll-mt-4">
      <h2 id="ficha-partido" tabIndex={-1} className={ETIQUETA_SECCION}>
        ¿Cómo fue el partido?
      </h2>
      <div className="card-surface flex flex-col gap-4 p-4 md:p-6">
        {titular && (
          <p className={TITULAR}>
            <SinCortarMarcadores texto={titular} />
          </p>
        )}
        {!m.disponible ? (
          <SinDatos>{m.motivo}.</SinDatos>
        ) : (
          <>
            <p className="-mt-1 text-[15px] font-semibold leading-snug text-[var(--color-ink)]">
              <SinCortarMarcadores texto={`${titularMarcador(m.valor)}.`} />
              {momento && pMomento != null && (
                <span className="font-normal text-[var(--color-text-muted)]">
                  {" "}
                  En el momento clave (min {momento.minuto}, {queMomento(momento)}) la probabilidad de ganar pasó del {porcentaje(pMomento - momento.delta)} al {porcentaje(pMomento)}.
                </span>
              )}
            </p>
            <p className="-mt-2 text-[12px] leading-snug text-[var(--color-text-muted)]">
              Por encima de la raya, ganando; por debajo, perdiendo. Arriba, los parciales (3 goles o más seguidos) y los tiempos muertos (TM en negro,
              nuestros; en gris, suyos). Pasa el dedo para ver el marcador de cada minuto.
            </p>
            <GraficoMarcador r={m.valor} parciales={desarrollo.parciales.disponible ? desarrollo.parciales.valor : []} tiemposMuertos={desarrollo.tiemposMuertos} momento={momento} />
          </>
        )}
        <ListasDesarrollo desarrollo={desarrollo} />
      </div>
    </section>
  );
}
