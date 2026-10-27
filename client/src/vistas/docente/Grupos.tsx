import { camposDeZod, GrupoEntrada, type GrupoResumen, type PanelDocente, type ResumenGrupoPanel } from "@der/shared";
import { Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { EsqueletoTabla } from "../../componentes/Esqueletos";
import { IlustracionVacio } from "../../componentes/Ilustraciones";
import { Dialogo } from "../../componentes/Dialogo";
import { AreaTexto, Aviso, Boton, Campo } from "../../componentes/Formulario";
import { Pagina } from "../../componentes/Shell";
import { useCrearDesdeRuta } from "../../utilidades/rutas";
import { LeyendaNiveles, ResumenGrupo } from "./grupo/ResumenGrupo";

/**
 * HU-14. Grupos del curso. Cada fila resume a sus integrantes y, del panel, el
 * nivel que alcanzaron y el avance promedio; si el panel no carga, la lista
 * igual aparece con los integrantes.
 */
export function GruposDocente() {
  const [grupos, setGrupos] = useState<GrupoResumen[] | null>(null);
  const [resumenes, setResumenes] = useState<Map<number, ResumenGrupoPanel>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const abrirCreacion = useCallback(() => setCreando(true), []);
  useCrearDesdeRuta(abrirCreacion);

  useEffect(() => {
    api<{ grupos: GrupoResumen[] }>("/grupos")
      .then((r) => setGrupos(r.grupos))
      .catch((err: unknown) => {
        setGrupos([]);
        setError(mensajeDe(err, "No se pudo cargar el listado de grupos."));
      });
    api<{ panel: PanelDocente }>("/panel")
      .then((r) => setResumenes(new Map(r.panel.grupos.map((g) => [g.id, g]))))
      .catch(() => undefined);
  }, []);

  const cerrarCrear = useCallback(() => setCreando(false), []);
  const sinRuta = grupos?.filter((g) => g.integrantes > 0 && g.ejercicios === 0) ?? [];

  return (
    <Pagina
      titulo="Grupos"
      bajada={
        <>
          Cada grupo tiene sus integrantes y una ruta de ejercicios por nivel.
          {sinRuta.length ? ` ${enumerar(sinRuta.map((g) => g.nombre))} todavía no ${sinRuta.length === 1 ? "tiene" : "tienen"} ruta.` : null}
        </>
      }
      acciones={
        <Boton onClick={() => setCreando(true)}>
          <Plus aria-hidden="true" className="h-4 w-4" strokeWidth={1.8} />
          Nuevo grupo
        </Boton>
      }
    >
      {error ? <Aviso>{error}</Aviso> : null}
      {grupos === null ? (
        <EsqueletoTabla columnas={3} />
      ) : grupos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-linea-2 bg-superficie/70 px-8 py-14 text-center">
          <IlustracionVacio className="mb-6" />
          <h2 className="titular text-[24px] font-bold text-tinta">Todavía no hay grupos</h2>
          <p className="mx-auto mt-2 max-w-[440px] text-[15px] leading-relaxed text-tinta-2">Crea un grupo y agrégale estudiantes registrados.</p>
          <Boton className="mt-6" onClick={() => setCreando(true)}>
            Crear el primer grupo
          </Boton>
        </div>
      ) : (
        <>
          <LeyendaNiveles className="mb-4 mt-2" />
          <ul className="overflow-hidden rounded-xl border border-linea bg-superficie">
            {grupos.map((g, i) => (
              <ResumenGrupo key={g.id} grupo={g} resumen={resumenes.get(g.id)} indice={i} enPanel />
            ))}
          </ul>
        </>
      )}
      {creando ? <DialogoGrupo onCerrar={cerrarCrear} /> : null}
    </Pagina>
  );
}

/** "Ana, Beto y Caro". */
function enumerar(nombres: string[]): string {
  return nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}` : (nombres[0] ?? "");
}

/**
 * HU-14. Crear un grupo, o editar su nombre y descripción si se indica.
 * Al crear, abre el grupo para agregarle integrantes.
 */
export function DialogoGrupo({ grupo, onCerrar, onGuardado }: { grupo?: { id: number; nombre: string; descripcion: string }; onCerrar: () => void; onGuardado?: () => void }) {
  const navegar = useNavigate();
  const [nombre, setNombre] = useState(grupo?.nombre ?? "");
  const [descripcion, setDescripcion] = useState(grupo?.descripcion ?? "");
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const datos = GrupoEntrada.safeParse({ nombre, descripcion });
    if (!datos.success) {
      setErrores(camposDeZod(datos.error));
      return;
    }
    setEnviando(true);
    try {
      if (grupo) {
        await api(`/grupos/${grupo.id}`, { metodo: "PUT", cuerpo: datos.data });
        onGuardado?.();
      } else {
        const r = await api<{ grupo: GrupoResumen }>("/grupos", { metodo: "POST", cuerpo: datos.data });
        navegar(`/docente/grupos/${r.grupo.id}`);
      }
    } catch (err) {
      setErrores({ _: mensajeDe(err, "No se pudo guardar el grupo.") });
      setEnviando(false);
    }
  }

  return (
    <Dialogo
      titulo={grupo ? "Editar grupo" : "Nuevo grupo"}
      onCerrar={onCerrar}
      acciones={
        <>
          <Boton variante="normal" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" form="datos-grupo" disabled={enviando}>
            {grupo ? "Guardar" : "Crear grupo"}
          </Boton>
        </>
      }
    >
      <form id="datos-grupo" onSubmit={(e) => void guardar(e)} noValidate>
        {errores._ ? <Aviso>{errores._}</Aviso> : null}
        <Campo etiqueta="Nombre" name="nombre" autoFocus maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} error={errores.nombre} />
        <AreaTexto
          etiqueta="Descripción (opcional)"
          name="descripcion"
          rows={3}
          maxLength={500}
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          error={errores.descripcion}
          ayuda="Por ejemplo, la asignatura, la sección o el semestre."
        />
      </form>
    </Dialogo>
  );
}
