import { TituloDiagrama, type DiagramaGuardado, type DiagramaResumen } from "@der/shared";
import { m } from "motion/react";
import { Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { EsqueletoTabla } from "../../componentes/Esqueletos";
import { avisar } from "../../componentes/Avisos";
import { Dialogo } from "../../componentes/Dialogo";
import { IlustracionVacio } from "../../componentes/Ilustraciones";
import { AreaTexto, Aviso, Boton, Campo } from "../../componentes/Formulario";
import { Pista } from "../../componentes/Pista";
import { Pagina } from "../../componentes/Shell";
import { useCrearDesdeRuta } from "../../utilidades/rutas";
import { filaAnimada } from "../../movimiento";
import { fechaRelativa } from "../../utilidades/fechas";
import { plural } from "../../utilidades/texto";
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
      bajada="Diagramas tuyos, fuera de los grupos, con tu propio enunciado. Se revisa la notación, pero no reciben retroalimentación."
      acciones={
        <Boton onClick={() => setCreando(true)}>
          <Plus aria-hidden="true" className="h-4 w-4" strokeWidth={1.8} />
          Nuevo diagrama
        </Boton>
      }
    >
      {error ? <Aviso>{error}</Aviso> : null}

      {diagramas === null ? (
        <EsqueletoTabla columnas={3} />
      ) : diagramas.length === 0 ? (
        <div className="rounded-xl border border-dashed border-linea-2 bg-superficie/70 px-8 py-14 text-center">
          <IlustracionVacio className="mb-6" />
          <h2 className="titular text-[24px] font-bold text-tinta">Todavía no tienes diagramas de práctica</h2>
          <p className="mx-auto mt-2 max-w-[440px] text-[15px] leading-relaxed text-tinta-2">
            Crea uno para modelar lo que quieras. Puedes anotar un enunciado propio que te sirva de guía mientras lo construyes.
          </p>
          <Boton className="mt-6" onClick={() => setCreando(true)}>
            Crear mi primer diagrama
          </Boton>
        </div>
      ) : (
        <ul className="overflow-hidden rounded-xl border border-linea bg-superficie">
          {diagramas.map((d, i) => (
            // Toda la fila abre el diagrama: el enlace es el título y su área se estira sobre la fila.
            <m.li
              key={d.id}
              layout="position"
              {...filaAnimada(i)}
              className="group relative grid grid-cols-[44px_minmax(0,1fr)_auto_auto] items-center gap-4 border-linea px-5 py-4 transition-colors hover:bg-superficie-2 [&+&]:border-t"
            >
              <span aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-md border border-linea bg-superficie-2 text-tinta-2">
                <svg viewBox="0 0 26 18" fill="none" stroke="currentColor" strokeWidth="1.4" className="h-[18px] w-[26px]">
                  <rect x="1" y="5" width="9" height="8" rx="1" />
                  <path d="M10 9h3M19 4l6 5-6 5-6-5z" />
                </svg>
              </span>
              <span className="min-w-0">
                <Link
                  to={`/estudiante/practica/${d.id}`}
                  onClick={(e) => abrirConTransicion(e, `/estudiante/practica/${d.id}`, { state: { titulo: d.titulo } })}
                  onMouseEnter={() => precargar("/estudiante/practica/1")}
                  onFocus={() => precargar("/estudiante/practica/1")}
                  style={{ viewTransitionName: nombreTransicionTitulo("diagrama", d.id) }}
                  className="block truncate text-[16px] font-semibold text-tinta outline-none after:absolute after:inset-0 focus-visible:after:rounded-xl focus-visible:after:outline-2 focus-visible:after:outline-acento"
                >
                  {d.titulo}
                </Link>
                <span className="block text-[14px] text-tinta-3">{d.elementos ? plural(d.elementos, "elemento", "elementos") : "Vacío"}</span>
              </span>
              <span data-fecha className="whitespace-nowrap text-[14px] text-tinta-3">
                {fechaRelativa(d.actualizadoEn)}
              </span>
              <Pista texto="Eliminar">
                <button
                  type="button"
                  onClick={() => setAEliminar(d)}
                  aria-label={`Eliminar ${d.titulo}`}
                  className="relative grid h-9 w-9 place-items-center rounded-md text-tinta-3 transition-colors hover:bg-error-suave hover:text-error"
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </Pista>
            </m.li>
          ))}
        </ul>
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
