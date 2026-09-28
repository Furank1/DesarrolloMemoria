import { TituloDiagrama, type DiagramaGuardado, type DiagramaResumen } from "@der/shared";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { Dialogo } from "../../componentes/Dialogo";
import { AreaTexto, Aviso, Boton, Campo } from "../../componentes/Formulario";
import { Pagina } from "../../componentes/Shell";
import { formatearFecha } from "../../utilidades/fechas";

/** HU-10. Diagramas propios, sin ejercicio y sin retroalimentación automática. */
export function PracticaLibre() {
  const [diagramas, setDiagramas] = useState<DiagramaResumen[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const [aEliminar, setAEliminar] = useState<DiagramaResumen | null>(null);

  const cargar = useCallback(async () => {
    try {
      setDiagramas((await api<{ diagramas: DiagramaResumen[] }>("/diagramas")).diagramas);
    } catch (err) {
      setDiagramas([]);
      setError(mensajeDe(err, "No se pudo cargar tu práctica libre."));
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function eliminar(d: DiagramaResumen) {
    setAEliminar(null);
    try {
      await api<void>(`/diagramas/${d.id}`, { metodo: "DELETE" });
      await cargar();
    } catch (err) {
      setError(mensajeDe(err, "No se pudo eliminar el diagrama."));
    }
  }

  const cerrarCrear = useCallback(() => setCreando(false), []);
  const cerrarEliminar = useCallback(() => setAEliminar(null), []);

  return (
    <Pagina
      titulo="Práctica libre"
      bajada="Diagramas propios, fuera de los ejercicios. Aquí no hay retroalimentación automática."
      acciones={<Boton onClick={() => setCreando(true)}>Nuevo diagrama</Boton>}
    >
      {error ? <Aviso>{error}</Aviso> : null}

      {diagramas === null ? (
        <p className="text-tinta-3">Cargando…</p>
      ) : diagramas.length === 0 ? (
        <div className="rounded-lg border border-dashed border-linea-2 bg-superficie px-6 py-10 text-center">
          <h2 className="text-[15px] font-semibold">Todavía no tienes diagramas de práctica</h2>
          <p className="mx-auto mt-1 max-w-[440px] text-tinta-2">
            Crea uno para modelar lo que quieras. Puedes anotar un enunciado propio que te sirva de guía mientras lo construyes.
          </p>
          <Boton className="mt-4" onClick={() => setCreando(true)}>
            Crear mi primer diagrama
          </Boton>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-linea bg-superficie">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="bg-superficie-2 text-[12px] text-tinta-2">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Título</th>
                <th className="px-4 py-2.5 font-semibold">Elementos</th>
                <th className="px-4 py-2.5 font-semibold">Última edición</th>
                <th className="px-4 py-2.5 font-semibold">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {diagramas.map((d) => (
                <tr key={d.id} className="border-t border-linea">
                  <td className="px-4 py-3 font-medium">
                    <Link to={`/estudiante/practica/${d.id}`} className="hover:text-acento hover:underline">
                      {d.titulo}
                    </Link>
                  </td>
                  <td className="px-4 py-3 tabular-nums text-tinta-2">{d.elementos}</td>
                  <td className="px-4 py-3 text-tinta-2">{formatearFecha(d.actualizadoEn)}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      <Link
                        to={`/estudiante/practica/${d.id}`}
                        className="inline-flex items-center rounded-md border border-linea-2 bg-superficie px-3.5 py-2 text-[13.5px] font-semibold text-tinta transition hover:bg-superficie-2"
                      >
                        Abrir
                      </Link>
                      <Boton variante="peligroSilencioso" onClick={() => setAEliminar(d)} aria-label={`Eliminar ${d.titulo}`}>
                        Eliminar
                      </Boton>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {creando ? <DialogoCrear onCerrar={cerrarCrear} /> : null}

      {aEliminar ? (
        <Dialogo
          titulo={`Eliminar «${aEliminar.titulo}»`}
          onCerrar={cerrarEliminar}
          acciones={
            <>
              <Boton variante="normal" onClick={cerrarEliminar}>
                Cancelar
              </Boton>
              <Boton variante="peligro" onClick={() => void eliminar(aEliminar)}>
                Eliminar
              </Boton>
            </>
          }
        >
          <p>El diagrama y su enunciado se borrarán de forma definitiva.</p>
        </Dialogo>
      ) : null}
    </Pagina>
  );
}

function DialogoCrear({ onCerrar }: { onCerrar: () => void }) {
  const navegar = useNavigate();
  const [titulo, setTitulo] = useState("");
  const [enunciado, setEnunciado] = useState("");
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    const t = TituloDiagrama.safeParse(titulo);
    if (!t.success) {
      setErrores({ titulo: t.error.issues[0]!.message });
      return;
    }
    setEnviando(true);
    try {
      const { diagrama } = await api<{ diagrama: DiagramaGuardado }>("/diagramas", { metodo: "POST", cuerpo: { titulo: t.data, enunciado } });
      navegar(`/estudiante/practica/${diagrama.id}`);
    } catch (err) {
      setErrores({ _: mensajeDe(err, "No se pudo crear el diagrama.") });
      setEnviando(false);
    }
  }

  return (
    <Dialogo
      titulo="Nuevo diagrama de práctica"
      onCerrar={onCerrar}
      acciones={
        <>
          <Boton variante="normal" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" form="crear-diagrama" disabled={enviando}>
            {enviando ? "Creando…" : "Crear y abrir"}
          </Boton>
        </>
      }
    >
      <form id="crear-diagrama" onSubmit={(e) => void crear(e)} noValidate>
        {errores._ ? <Aviso>{errores._}</Aviso> : null}
        <Campo etiqueta="Título" name="titulo" autoFocus maxLength={120} value={titulo} onChange={(e) => setTitulo(e.target.value)} error={errores.titulo} />
        <AreaTexto
          etiqueta="Enunciado (opcional)"
          name="enunciado"
          rows={4}
          maxLength={5000}
          value={enunciado}
          onChange={(e) => setEnunciado(e.target.value)}
          ayuda="Una nota propia con lo que quieres modelar. Podrás editarla junto al diagrama."
        />
      </form>
    </Dialogo>
  );
}
