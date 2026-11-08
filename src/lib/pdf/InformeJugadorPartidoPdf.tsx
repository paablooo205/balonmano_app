import { Document, Page, Text, View } from "@react-pdf/renderer";
import {
  accionesDeJugador,
  distribucionPorZona,
  eficaciaConDetalle,
  esPortero,
  exclusiones,
  marcadorPartido,
  minutosJugados,
  perdidas,
  porcentajeParadas,
  robos,
  esTiroRivalAPuerta,
} from "@/lib/partidoStats";
import {
  PdfCabecera,
  PdfEscudoFondo,
  PdfSeccion,
  PdfTablaEficacia,
  PdfTablaZonas,
  formatearFechaLarga,
  pdfEstilosBase,
} from "@/lib/pdf/PdfComponents";
import type { EscudoPdf } from "@/lib/pdf/escudoPdf";
import type { EventosRow, JugadoresRow, PartidosRow } from "@/types/database";

export function InformeJugadorPartidoPdf({
  jugador,
  partido,
  eventos,
  escudo,
}: {
  jugador: JugadoresRow;
  partido: PartidosRow;
  eventos: EventosRow[];
  escudo: EscudoPdf | null;
}) {
  // Sin los 2' de un oficial que cumpla él: no son sanción suya.
  const propios = accionesDeJugador(eventos, jugador.id);
  const portero = esPortero(jugador.puesto);
  const equipoOrigenRelevante = portero ? "rival" : "propio";
  const resultadoAcierto = portero ? "parado" : "gol";
  const etiquetaAcierto = portero ? "paradas" : "goles";

  // Portero: solo tiros que llegan a puerta (gol/parada); un "fuera" del rival no es un tiro afrontado.
  const esTiroRelevante = (e: EventosRow) =>
    portero ? esTiroRivalAPuerta(e) : e.tipo === "tiro" && e.equipo_origen === equipoOrigenRelevante;
  const tirosJuego = propios.filter((e) => esTiroRelevante(e) && !e.es_penalti);
  const tirosPenalti = propios.filter((e) => esTiroRelevante(e) && e.es_penalti);
  const zonasJuego = distribucionPorZona(tirosJuego);
  const zonasPenalti = distribucionPorZona(tirosPenalti);
  const aciertosZonasJuego = distribucionPorZona(tirosJuego.filter((e) => e.resultado === resultadoAcierto));
  const aciertosZonasPenalti = distribucionPorZona(tirosPenalti.filter((e) => e.resultado === resultadoAcierto));

  const detalleJuego = portero
    ? porcentajeParadas(propios, { soloPenalti: false })
    : eficaciaConDetalle(propios, { soloPenalti: false });
  const detallePenalti = portero
    ? porcentajeParadas(propios, { soloPenalti: true })
    : eficaciaConDetalle(propios, { soloPenalti: true });

  const minutos = minutosJugados(partido.estadisticas.eventos ?? [], jugador.id, partido.duracion_parte_min * 2);

  const fechaLarga = formatearFechaLarga(partido.fecha);

  return (
    <Document>
      <Page size="A4" style={pdfEstilosBase.pagina}>
        <PdfEscudoFondo escudo={escudo} />
        <PdfCabecera
          eyebrow={`#${jugador.dorsal ?? "—"} ${jugador.nombre}`}
          titulo={`vs ${partido.rival}`}
          subtitulo={`${fechaLarga} · Resultado ${marcadorPartido(partido, eventos)}`}
        />
        <View style={pdfEstilosBase.cuerpo}>
          <PdfSeccion titulo="Minutos jugados">
            <Text style={pdfEstilosBase.parrafo}>{minutos} minutos</Text>
          </PdfSeccion>

          <PdfSeccion titulo={portero ? "Paradas" : "Goles"}>
            <PdfTablaEficacia
              filas={[
                { etiqueta: "Juego abierto", detalle: detalleJuego },
                { etiqueta: "7 metros", detalle: detallePenalti },
              ]}
            />
            <PdfTablaZonas titulo="Juego abierto" intentos={zonasJuego} aciertos={aciertosZonasJuego} etiquetaAcierto={etiquetaAcierto} />
            <PdfTablaZonas titulo="7 metros" intentos={zonasPenalti} aciertos={aciertosZonasPenalti} etiquetaAcierto={etiquetaAcierto} />
          </PdfSeccion>

          <PdfSeccion titulo="Pérdidas y robos">
            <Text style={pdfEstilosBase.parrafo}>
              {robos(propios)} robos · {perdidas(propios)} pérdidas
            </Text>
          </PdfSeccion>

          <PdfSeccion titulo="Exclusiones">
            <Text style={pdfEstilosBase.parrafo}>{exclusiones(propios)}</Text>
          </PdfSeccion>
        </View>
      </Page>
    </Document>
  );
}
