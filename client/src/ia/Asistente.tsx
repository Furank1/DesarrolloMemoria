import { ClaveApi, PROVEEDORES, proveedorDeClave, type AccesoIA, type ModeloIA, type ProveedorIA } from "@der/shared";
import { AnimatePresence, m } from "motion/react";
import { ArrowLeft, ArrowUpRight, Check, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, ErrorDeApi } from "../api/cliente";
import { avisar } from "../componentes/Avisos";
import { Aviso, Boton } from "../componentes/Formulario";
import { Hueso } from "../componentes/Esqueletos";
import { ENTRADA, RESORTE, transicion } from "../movimiento";
import { CampoClave } from "./CampoClave";
import { useAccesoIA } from "./estado";
import { Monograma } from "./Monograma";
import { SelectorModelo } from "./SelectorModelo";
import { SelectorProveedor } from "./SelectorProveedor";

type Paso = 0 | 1 | 2;
const PASOS = ["Proveedor", "Clave", "Modelo"] as const;

/**
 * Asistente de HU-18 en tres pasos: proveedor, clave y modelo. En modo
 * "modelo" parte en el tercero y usa la clave guardada. La clave solo vive en
 * el estado de este componente y se descarta al guardar o al salir.
 */
export function Asistente({
  modo,
  acceso,
  onTerminar,
  onCancelar,
}: {
  modo: "nuevo" | "modelo";
  acceso: AccesoIA | null;
  onTerminar: () => void;
  onCancelar?: () => void;
}) {
  const fijar = useAccesoIA((s) => s.fijar);
  const [paso, setPaso] = useState<Paso>(modo === "modelo" ? 2 : 0);
  const [proveedor, setProveedor] = useState<ProveedorIA | null>(acceso?.proveedor ?? null);
  const [clave, setClave] = useState("");
  const [modelos, setModelos] = useState<ModeloIA[] | null>(null);
  const [modelo, setModelo] = useState<string | null>(modo === "modelo" ? (acceso?.modelo ?? null) : null);
  const [errorClave, setErrorClave] = useState<string | undefined>();
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const primeraVez = useRef(true);

  // Al cambiar de paso, el foco va a su título: quien usa lector de pantalla sabe dónde está.
  // Al montar no, para no saltar sobre el resto de la página.
  useEffect(() => {
    if (primeraVez.current) {
      primeraVez.current = false;
      return;
    }
    raiz.current?.querySelector<HTMLElement>("[data-titulo-paso]")?.focus({ preventScroll: true });
  }, [paso]);

  // En modo "modelo" el catálogo se pide con la clave guardada.
  useEffect(() => {
    if (modo !== "modelo" || !acceso?.proveedor) return;
    let vigente = true;
    void pedirModelos(acceso.proveedor, undefined).then((lista) => {
      if (vigente && lista) setModelos(lista);
    });
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modo, acceso?.proveedor]);

  async function pedirModelos(p: ProveedorIA, claveNueva: string | undefined): Promise<ModeloIA[] | null> {
    setAviso(null);
    setOcupado(true);
    try {
      const r = await api<{ modelos: ModeloIA[] }>("/acceso-ia/modelos", { metodo: "POST", cuerpo: { proveedor: p, clave: claveNueva } });
      if (!r.modelos.length) {
        setAviso("El proveedor no ofrece modelos de texto para esta clave.");
        return null;
      }
      return r.modelos;
    } catch (err) {
      if (err instanceof ErrorDeApi && err.campos.clave) setErrorClave(err.campos.clave);
      else setAviso(err instanceof ErrorDeApi ? err.message : "No se pudo consultar al proveedor.");
      return null;
    } finally {
      setOcupado(false);
    }
  }

  async function validarClave() {
    if (!proveedor || ocupado) return;
    const parseo = ClaveApi.safeParse(clave);
    if (!parseo.success) return setErrorClave(parseo.error.issues[0]?.message);
    const otro = proveedorDeClave(parseo.data);
    if (otro && otro !== proveedor) return setErrorClave(`Esta clave parece ser de ${PROVEEDORES[otro].nombre}, no de ${PROVEEDORES[proveedor].nombre}.`);
    setErrorClave(undefined);
    const lista = await pedirModelos(proveedor, parseo.data);
    if (!lista) return;
    setModelos(lista);
    setModelo(lista.find((x) => x.sugerido)?.id ?? null);
    setPaso(2);
  }

  async function guardar() {
    if (!proveedor || !modelo || ocupado) return;
    setAviso(null);
    setOcupado(true);
    try {
      const cuerpo = modo === "modelo" ? { proveedor, modelo } : { proveedor, clave: clave.trim(), modelo };
      const r = await api<{ acceso: AccesoIA }>("/acceso-ia", { metodo: "PUT", cuerpo });
      setClave("");
      fijar(r.acceso);
      avisar.exito(modo === "modelo" ? "Modelo actualizado." : "Acceso a IA listo.", `${PROVEEDORES[proveedor].nombre} · ${modelo}`);
      onTerminar();
    } catch (err) {
      if (err instanceof ErrorDeApi && err.campos.clave) {
        setErrorClave(err.campos.clave);
        setPaso(1);
      } else {
        setAviso(err instanceof ErrorDeApi ? err.message : "No se pudo guardar el acceso.");
      }
    } finally {
      setOcupado(false);
    }
  }

  function volver() {
    setAviso(null);
    if (paso === 2 && modo === "nuevo") setPaso(1);
    else if (paso === 1) setPaso(0);
  }

  const info = proveedor ? PROVEEDORES[proveedor] : null;

  return (
    <div ref={raiz}>
      {modo === "nuevo" ? <Pasos actual={paso} /> : null}
      {aviso ? <Aviso>{aviso}</Aviso> : null}

      <AnimatePresence mode="wait" initial={false}>
        <m.div key={paso} {...ENTRADA} transition={transicion("normal")}>
          {paso === 0 ? (
            <>
              <TituloPaso>¿Qué proveedor usarás?</TituloPaso>
              <p className="mb-4 text-[13.5px] leading-relaxed text-tinta-2">
                Elige el servicio donde tienes (o crearás) una cuenta. Si no sabes cuál, Gemini y OpenRouter permiten empezar sin pagar.
              </p>
              <SelectorProveedor valor={proveedor} onCambio={(p) => setProveedor(p)} />
            </>
          ) : null}

          {paso === 1 && info && proveedor ? (
            <>
              <TituloPaso>{`Pega tu clave de ${info.nombre}`}</TituloPaso>
              <div className="mb-5 flex items-center gap-3 rounded-md border border-linea bg-fondo/60 px-3.5 py-3">
                <Monograma proveedor={proveedor} />
                <p className="min-w-0 flex-1 text-[13px] leading-snug text-tinta-2">
                  Créala en la consola de {info.nombre}, cópiala y pégala aquí. Es tuya: la plataforma solo la usa cuando pides algo con IA.
                </p>
                <a
                  href={info.consola}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[13px] font-medium text-acento transition-colors hover:bg-acento-suave"
                >
                  Obtener una clave
                  <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
                  <span className="sr-only">(se abre en otra pestaña)</span>
                </a>
              </div>
              <CampoClave
                proveedor={proveedor}
                valor={clave}
                onCambio={(v) => {
                  setClave(v);
                  setErrorClave(undefined);
                }}
                onEnviar={() => void validarClave()}
                error={errorClave}
              />
            </>
          ) : null}

          {paso === 2 && info ? (
            <>
              <TituloPaso>{modo === "modelo" ? `Elige otro modelo de ${info.nombre}` : "Elige el modelo"}</TituloPaso>
              <p className="mb-4 text-[13.5px] leading-relaxed text-tinta-2">
                Estos son los modelos que tu clave puede usar. Un modelo más capaz suele dar mejores pistas, pero puede costar más o tener una cuota menor.
              </p>
              {modelos ? (
                <SelectorModelo modelos={modelos} valor={modelo} onCambio={setModelo} />
              ) : (
                <div className="space-y-2 rounded-lg border border-linea p-3" role="status" aria-label="Consultando los modelos del proveedor">
                  {[0, 1, 2, 3].map((i) => (
                    <Hueso key={i} className="h-10 rounded-md" />
                  ))}
                </div>
              )}
            </>
          ) : null}
        </m.div>
      </AnimatePresence>

      <div className="mt-6 flex items-center gap-2.5 border-t border-linea pt-5">
        {paso > 0 && modo === "nuevo" ? (
          <Boton variante="silencioso" onClick={volver} disabled={ocupado}>
            <ArrowLeft aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
            Volver
          </Boton>
        ) : null}
        {onCancelar ? (
          <Boton variante="silencioso" onClick={onCancelar} disabled={ocupado}>
            Cancelar
          </Boton>
        ) : null}
        <span className="flex-1" />
        {paso === 0 ? (
          <Boton onClick={() => setPaso(1)} disabled={!proveedor}>
            Continuar
          </Boton>
        ) : paso === 1 ? (
          <Boton onClick={() => void validarClave()} disabled={ocupado || !clave.trim()}>
            {ocupado ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" strokeWidth={2} /> : null}
            {ocupado ? "Comprobando…" : "Comprobar clave"}
          </Boton>
        ) : (
          <Boton onClick={() => void guardar()} disabled={ocupado || !modelo || !modelos}>
            {ocupado ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" strokeWidth={2} /> : <Check aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
            {ocupado ? "Guardando…" : modo === "modelo" ? "Usar este modelo" : "Guardar acceso"}
          </Boton>
        )}
      </div>
    </div>
  );
}

function TituloPaso({ children }: { children: string }) {
  return (
    <h3 data-titulo-paso tabIndex={-1} className="mb-2 font-serif text-[19px] font-normal tracking-[-0.01em] text-tinta outline-none">
      {children}
    </h3>
  );
}

/** Indicador de avance: el paso actual se marca con una píldora que se desliza. */
function Pasos({ actual }: { actual: Paso }) {
  return (
    <ol aria-label="Pasos" className="mb-6 flex items-center gap-1.5">
      {PASOS.map((nombre, i) => {
        const hecho = i < actual;
        const activo = i === actual;
        return (
          <li key={nombre} className="flex items-center gap-1.5" aria-current={activo ? "step" : undefined}>
            {i > 0 ? <span aria-hidden="true" className={`h-px w-6 transition-colors ${hecho || activo ? "bg-acento-linea" : "bg-linea"}`} /> : null}
            <span className="relative flex items-center gap-2 rounded-full px-3 py-1.5">
              {activo ? <m.span layoutId="paso-activo" transition={RESORTE.suave} className="absolute inset-0 rounded-full bg-acento-suave" /> : null}
              <span
                className={`relative grid h-5 w-5 place-items-center rounded-full text-[11px] font-semibold tabular-nums transition-colors ${
                  hecho ? "bg-acento text-sobre-intenso" : activo ? "bg-superficie text-acento ring-1 ring-acento-linea" : "bg-superficie-2 text-tinta-3"
                }`}
              >
                {hecho ? <Check aria-hidden="true" className="h-3 w-3" strokeWidth={3} /> : i + 1}
              </span>
              <span className={`relative text-[13px] font-medium ${activo ? "text-acento" : hecho ? "text-tinta" : "text-tinta-3"}`}>{nombre}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
