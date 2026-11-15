import type { Conclusion } from "@/lib/analitica/conclusiones";
import { ETIQUETA_SECCION, TITULAR } from "./estilo";
import { FilaConclusion } from "./SeccionResumen";

/** "Para la próxima semana": 3-4 tareas, de lo claro a lo que vigilar; cada una lleva a la sección que la justifica. */
export function SeccionSemana({ tareas }: { tareas: Conclusion[] }) {
  const primera = tareas[0]?.accion?.split(":")[0];
  return (
    <section aria-labelledby="ficha-semana" className="scroll-mt-4">
      <h2 id="ficha-semana" tabIndex={-1} className={ETIQUETA_SECCION}>
        Para la próxima semana
      </h2>
      <div className="card-surface flex flex-col gap-3 p-4 md:p-6">
        <p className={TITULAR}>{primera ? `Lo primero: ${primera.charAt(0).toLowerCase()}${primera.slice(1)}` : "Nada fuera de lo normal que corregir"}</p>
        {tareas.length > 0 && (
          <ol className="flex flex-col">
            {tareas.map((t) => (
              <FilaConclusion key={t.accion} c={t} texto={t.accion!} />
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
