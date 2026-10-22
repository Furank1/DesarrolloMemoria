import { ETIQUETA_DIFICULTAD, type AvanceGrupo, type Ejercicio, type SolucionIntegrante as Solucion } from "@der/shared";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../api/cliente";
import { useCarga } from "../../api/useCarga";
import { CLASES_TITULO_VENTANA, MarcoEditor, ROTULO_VENTANA, SeparadorEstado, VentanaFija } from "../../componentes/Editor";
import { EsqueletoEditor } from "../../componentes/Esqueletos";
import { Etiqueta } from "../../componentes/Etiqueta";
import { clasesBoton } from "../../componentes/Formulario";
import { EstadoIlustrado, IlustracionError } from "../../componentes/Ilustraciones";
import { Pista } from "../../componentes/Pista";
import { Diagramador } from "../../diagramador/Diagramador";
import { formatearFecha } from "../../utilidades/fechas";

type Vista = "solucion" | "referencia";

/** Un integrante con solución en el ejercicio, para pasar de uno a otro. */
interface Vecino {
  id: number;
  nombre: string;
}

/**
 * HU-17. La solución de un integrante, solo para mirarla: el diagramador en
 * solo lectura y el minimundo del ejercicio. El docente puede alternarla con
 * el diagrama de referencia, para compararlas, y pasar a la solución del
 * integrante anterior o siguiente en el mismo ejercicio sin volver al avance.
 * No puede modificarla ni ve las retroalimentaciones que recibió el estudiante.
 */
export function SolucionIntegrante() {
  const { id, usuarioId, ejercicioId } = useParams();
  const volver = { a: `/docente/grupos/${id}?vista=avance`, texto: "Volver al avance del grupo" };
  const { datos, error } = useCarga<{ solucion: Solucion }>(`/grupos/${id}/integrantes/${usuarioId}/soluciones/${ejercicioId}`, {
    mensajeError: "No se pudo abrir la solución.",
  });
  // Al pasar a otro integrante se vuelve a su solución: la referencia es la misma para todos.
  const [eleccion, setEleccion] = useState<{ de: string | undefined; vista: Vista }>({ de: usuarioId, vista: "solucion" });
  const vista: Vista = eleccion.de === usuarioId ? eleccion.vista : "solucion";
  const setVista = (v: Vista) => setEleccion({ de: usuarioId, vista: v });
  const referencia = useReferencia(ejercicioId);
  const vecinos = useVecinos(id, ejercicioId, Number(usuarioId));

  if (error) {
    return (
      <div className="mx-auto max-w-[720px] px-9 pt-16">
        <EstadoIlustrado
          ilustracion={<IlustracionError />}
          titulo="No se pudo abrir la solución"
          accion={
            <Link to={volver.a} className={clasesBoton("normal")}>
              {volver.texto}
            </Link>
          }
        >
          {error}
        </EstadoIlustrado>
      </div>
    );
  }
  if (!datos) return <EsqueletoEditor migas="Grupos" texto="Abriendo la solución…" />;

  const { grupo, integrante, ejercicio, contenido, terminadoEn, actualizadoEn } = datos.solucion;
  const mostrada = vista === "referencia" && referencia ? referencia : contenido;
  return (
    <MarcoEditor>
      <div className="absolute inset-0">
        {/* La clave rehace el lienzo al cambiar de diagrama o de integrante. */}
        <Diagramador key={`${integrante.id}-${vista}`} inicial={mostrada} soloLectura />
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-4 z-30 flex justify-center px-4">
        <div role="group" aria-label="Diagrama que se muestra" className="pointer-events-auto flex rounded-full border border-linea bg-superficie/95 p-[3px] shadow-hoja backdrop-blur">
          {(
            [
              { valor: "solucion", texto: `Solución de ${integrante.nombre.split(" ")[0]}` },
              { valor: "referencia", texto: "Referencia" },
            ] as const
          ).map((o) => (
            <button
              key={o.valor}
              type="button"
              aria-pressed={vista === o.valor}
              disabled={o.valor === "referencia" && !referencia}
              onClick={() => setVista(o.valor)}
              className={`h-8 rounded-full px-3.5 text-[13px] font-medium transition-colors disabled:opacity-40 ${
                vista === o.valor ? "bg-pizarra text-marfil" : "text-tinta-2 hover:text-tinta"
              }`}
            >
              {o.texto}
            </button>
          ))}
        </div>
      </div>

      <VentanaFija
        etiqueta={`Solución de ${integrante.nombre}`}
        volver={volver}
        migas={
          <>
            <Link to="/docente/grupos" className="hover:text-acento hover:underline">
              Grupos
            </Link>
            <span className="mx-1.5">/</span>
            <Link to={volver.a} className="hover:text-acento hover:underline">
              {grupo.nombre}
            </Link>
            <span className="mx-1.5">/</span>
            <span>{integrante.nombre}</span>
          </>
        }
        titulo={<h1 className={CLASES_TITULO_VENTANA}>{ejercicio.titulo}</h1>}
        estado={
          <>
            {terminadoEn ? <Etiqueta tono="ok">Terminado</Etiqueta> : <Etiqueta tono="aviso">En curso</Etiqueta>}
            <SeparadorEstado />
            <span className="text-[12.5px] text-tinta-3">Guardado el {formatearFecha(actualizadoEn)}</span>
          </>
        }
        pie={vecinos ? <Vecinos {...vecinos} grupoId={grupo.id} ejercicioId={ejercicio.id} /> : null}
      >
        <div className="px-4 pb-4 pt-3">
          <p className="mb-3 text-[12.5px] text-tinta-3">
            Solución de {integrante.nombre}, nivel {ETIQUETA_DIFICULTAD[ejercicio.dificultad]}. Solo lectura.
          </p>
          <h2 className={ROTULO_VENTANA}>Minimundo</h2>
          <p className="mt-1.5 whitespace-pre-wrap font-serif text-[14.5px] leading-relaxed text-tinta">{ejercicio.minimundo}</p>
        </div>
      </VentanaFija>
    </MarcoEditor>
  );
}

/** El diagrama de referencia del ejercicio. Solo lo pide la vista del docente. */
function useReferencia(ejercicioId: string | undefined) {
  const [referencia, setReferencia] = useState<Ejercicio["referencia"] | null>(null);
  useEffect(() => {
    let vigente = true;
    setReferencia(null);
    api<{ ejercicio: Ejercicio }>(`/ejercicios/${ejercicioId}`)
      .then((r) => vigente && setReferencia(r.ejercicio.referencia))
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [ejercicioId]);
  return referencia;
}

/**
 * Los integrantes que tienen solución en este ejercicio, en el orden del
 * avance (por nombre), y dónde está el actual entre ellos.
 */
function useVecinos(grupoId: string | undefined, ejercicioId: string | undefined, actual: number) {
  const [conSolucion, setConSolucion] = useState<Vecino[] | null>(null);
  useEffect(() => {
    let vigente = true;
    api<{ avance: AvanceGrupo }>(`/grupos/${grupoId}/avance`)
      .then((r) => {
        if (!vigente) return;
        const id = Number(ejercicioId);
        setConSolucion(r.avance.integrantes.filter((i) => (i.estados[id] ?? "sin-empezar") !== "sin-empezar").map((i) => ({ id: i.id, nombre: i.nombre })));
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [grupoId, ejercicioId]);
  if (!conSolucion) return null;
  const posicion = conSolucion.findIndex((i) => i.id === actual);
  if (posicion < 0 || conSolucion.length < 2) return null;
  return { posicion, total: conSolucion.length, anterior: conSolucion[posicion - 1] ?? null, siguiente: conSolucion[posicion + 1] ?? null };
}

function Vecinos({
  posicion,
  total,
  anterior,
  siguiente,
  grupoId,
  ejercicioId,
}: {
  posicion: number;
  total: number;
  anterior: Vecino | null;
  siguiente: Vecino | null;
  grupoId: number;
  ejercicioId: number;
}) {
  const a = (v: Vecino) => `/docente/grupos/${grupoId}/soluciones/${v.id}/${ejercicioId}`;
  const boton = "grid h-8 w-8 shrink-0 place-items-center rounded-md text-tinta-2 transition-colors hover:bg-superficie-2 hover:text-tinta";
  return (
    <nav aria-label="Otras soluciones de este ejercicio" className="flex items-center gap-2 px-3 py-2">
      {anterior ? (
        <Pista texto={`Solución de ${anterior.nombre}`}>
          <Link to={a(anterior)} aria-label={`Solución anterior: ${anterior.nombre}`} className={boton}>
            <ChevronLeft aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
          </Link>
        </Pista>
      ) : (
        <span className="h-8 w-8 shrink-0" />
      )}
      <p className="min-w-0 flex-1 text-center text-[12.5px] text-tinta-2">
        Solución {posicion + 1} de {total} en este ejercicio
      </p>
      {siguiente ? (
        <Pista texto={`Solución de ${siguiente.nombre}`}>
          <Link to={a(siguiente)} aria-label={`Solución siguiente: ${siguiente.nombre}`} className={boton}>
            <ChevronRight aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
          </Link>
        </Pista>
      ) : (
        <span className="h-8 w-8 shrink-0" />
      )}
    </nav>
  );
}
