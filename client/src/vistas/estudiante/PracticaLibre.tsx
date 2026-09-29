import { TituloDiagrama, type DiagramaGuardado, type DiagramaResumen } from "@der/shared";
import { m } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { EsqueletoTabla } from "../../componentes/Esqueletos";
import { avisar } from "../../componentes/Avisos";
import { Dialogo } from "../../componentes/Dialogo";
import { IlustracionVacio } from "../../componentes/Ilustraciones";
import { AreaTexto, Aviso, Boton, Campo, clasesBoton } from "../../componentes/Formulario";
import { Pagina } from "../../componentes/Shell";
import { useCrearDesdeRuta } from "../../utilidades/rutas";
import { filaAnimada } from "../../movimiento";
import { formatearFecha } from "../../utilidades/fechas";
import { precargar } from "../../vistasDiferidas";
import { nombreTransicionTitulo, useNavegarConTransicion } from "../../utilidades/transiciones";

/** HU-10. Diagramas propios, sin ejercicio y sin retroalimentación automática. */
export function PracticaLibre() {
  const [diagramas, setDiagramas] = useState<DiagramaResumen[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const abrirCreacion = useCallback(() => setCreando(true), []);
  useCrearDesdeRuta(abrirCreacion);
  const [aEliminar, setAEliminar] = useState<DiagramaResumen | null>(null);
  const abrirConTransicion = useNavegarConTransicion();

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
      avisar.exito(`Se eliminó «${d.titulo}».`);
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
        <EsqueletoTabla columnas={3} />
      ) : diagramas.length === 0 ? (
        <div className="rounded-lg border border-dashed border-linea-2 bg-superficie/70 px-8 py-14 text-center">
          <IlustracionVacio className="mb-6" />
          <h2 className="font-serif text-[22px] font-normal tracking-[-0.01em] text-tinta">Todavía no tienes diagramas de práctica</h2>
          <p className="mx-auto mt-2 max-w-[440px] text-[14.5px] leading-relaxed text-tinta-2">
            Crea uno para modelar lo que quieras. Puedes anotar un enunciado propio que te sirva de guía mientras lo construyes.
          </p>
          <Boton className="mt-6" onClick={() => setCreando(true)}>
            Crear mi primer diagrama
          </Boton>
        </div>
      ) : (
        <div className="overflow-x-auto overflow-y-hidden rounded-lg border border-linea bg-superficie shadow-hoja">
          <table className="w-full border-collapse text-left text-[13.5px]">
            <thead className="text-[12px] text-tinta-3">
              <tr>
                <th className="px-5 pb-3 pt-4 font-medium">Título</th>
                <th className="px-5 pb-3 pt-4 font-medium">Elementos</th>
                <th className="px-5 pb-3 pt-4 font-medium">Última edición</th>
                <th className="px-5 pb-3 pt-4 font-medium">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {diagramas.map((d, i) => (
                <m.tr key={d.id} layout="position" {...filaAnimada(i)} className="border-t border-linea transition-colors hover:bg-superficie-2/45">
                  <td className="px-5 py-3.5 font-medium">
                    <Link
                      to={`/estudiante/practica/${d.id}`}
                      onClick={(e) => abrirConTransicion(e, `/estudiante/practica/${d.id}`, { state: { titulo: d.titulo } })}
                      onMouseEnter={() => precargar("/estudiante/practica/1")}
                      onFocus={() => precargar("/estudiante/practica/1")}
                      style={{ viewTransitionName: nombreTransicionTitulo("diagrama", d.id) }}
                      className="hover:text-acento hover:underline"
                    >
                      {d.titulo}
                    </Link>
                  </td>
                  <td className="px-5 py-3.5 tabular-nums text-tinta-2">{d.elementos}</td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-tinta-2">{formatearFecha(d.actualizadoEn)}</td>
                  <td className="px-5 py-3.5">
                    <div className="flex justify-end gap-1.5">
                      <Link
                        to={`/estudiante/practica/${d.id}`}
                        onClick={(e) => abrirConTransicion(e, `/estudiante/practica/${d.id}`, { state: { titulo: d.titulo } })}
                        className={clasesBoton("normal")}
                      >
                        Abrir
                      </Link>
                      <Boton variante="peligroSilencioso" onClick={() => setAEliminar(d)} aria-label={`Eliminar ${d.titulo}`}>
                        Eliminar
                      </Boton>
                    </div>
                  </td>
                </m.tr>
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
      navegar(`/estudiante/practica/${diagrama.id}`, { state: { titulo: diagrama.titulo } });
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
