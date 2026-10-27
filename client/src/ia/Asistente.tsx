import { ClaveApi, PROVEEDORES, proveedorDeClave, type AccesoIA, type ModeloIA, type ProveedorIA } from "@der/shared";
import { AnimatePresence, m } from "motion/react";
import { ArrowLeft, ArrowUpRight, Check, Loader2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { api, ErrorDeApi } from "../api/cliente";
import { avisar } from "../componentes/Avisos";
import { Aviso, Boton } from "../componentes/Formulario";
import { Hueso } from "../componentes/Esqueletos";
import { ENTRADA, transicion } from "../movimiento";
import { CampoClave } from "./CampoClave";
import { useAccesoIA } from "./estado";
import { Monograma } from "./Monograma";
import { SelectorModelo } from "./SelectorModelo";
import { SelectorProveedor } from "./SelectorProveedor";

type Paso = 0 | 1 | 2;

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
  const raiz = useRef<HTMLOListElement>(null);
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

  const pie = (
    <div className="mt-5 flex flex-wrap items-center gap-2.5">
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
      {paso === 2 ? <span className="text-[13px] text-tinta-3 max-sm:hidden">Puedes cambiarlo cuando quieras.</span> : null}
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
  );

  return (
    <ol ref={raiz} aria-label="Pasos" className="grid">
      {/* Lo ya resuelto queda arriba, en una línea, con cómo cambiarlo. */}
      {paso > 0 && info ? (
        <PasoHecho titulo="Proveedor" valor={info.nombre} accion={modo === "nuevo" ? { texto: "Cambiar", etiqueta: "Cambiar proveedor", alPulsar: () => setPaso(0) } : undefined} />
      ) : null}
      {paso > 1 && info ? (
        <PasoHecho
          titulo="Clave de la API"
          valor={modo === "modelo" && acceso?.sufijo ? `Guardada. Termina en ${acceso.sufijo}` : `Comprobada con ${info.nombre}.`}
          accion={modo === "nuevo" ? { texto: "Reemplazar", etiqueta: "Reemplazar clave", alPulsar: () => setPaso(1) } : undefined}
        />
      ) : null}

      <li aria-current="step" className={`grid grid-cols-[36px_minmax(0,1fr)] items-start gap-[18px] rounded-xl border border-linea-2 bg-superficie p-6 shadow-suave ${paso > 0 ? "mt-4" : ""}`}>
        <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full border-[1.5px] border-acento text-[14px] font-bold text-acento">
          {paso + 1}
        </span>
        <div className="min-w-0">
          {aviso ? <Aviso>{aviso}</Aviso> : null}
          <AnimatePresence mode="wait" initial={false}>
            <m.div key={paso} {...ENTRADA} transition={transicion("normal")}>
              {paso === 0 ? (
                <>
                  <TituloPaso>¿Qué proveedor usarás?</TituloPaso>
                  <p className="mb-[18px] text-[14px] text-tinta-2">
                    Elige el servicio donde tienes (o crearás) una cuenta. Si no sabes cuál, Gemini y OpenRouter permiten empezar sin pagar.
                  </p>
                  <SelectorProveedor valor={proveedor} onCambio={(p) => setProveedor(p)} />
                </>
              ) : null}

              {paso === 1 && info && proveedor ? (
                <>
                  <TituloPaso>{`Pega tu clave de ${info.nombre}`}</TituloPaso>
                  <div className="mb-5 mt-3 flex items-center gap-3 rounded-md border border-linea bg-superficie-2 px-3.5 py-3">
                    <Monograma proveedor={proveedor} />
                    <p className="min-w-0 flex-1 text-[13.5px] leading-snug text-tinta-2">
                      Créala en la consola de {info.nombre}, cópiala y pégala aquí. Es tuya: la plataforma solo la usa cuando pides algo con IA.
                    </p>
                    <a
                      href={info.consola}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[13.5px] font-semibold text-acento transition-colors hover:bg-acento-suave"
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
                  <p className="mb-[18px] text-[14px] text-tinta-2">
                    Estos son los modelos que tu cuenta puede usar. Uno más capaz suele dar mejores pistas, pero puede costar más o tener una cuota menor.
                  </p>
                  {modelos ? (
                    <SelectorModelo modelos={modelos} valor={modelo} onCambio={setModelo} />
                  ) : (
                    <div className="space-y-2" role="status" aria-label="Consultando los modelos del proveedor">
                      {[0, 1, 2].map((i) => (
                        <Hueso key={i} className="h-[60px] rounded-[12px]" />
                      ))}
                    </div>
                  )}
                </>
              ) : null}
            </m.div>
          </AnimatePresence>
          {pie}
        </div>
      </li>
    </ol>
  );
}

/** Un paso ya resuelto: el visto, qué se eligió y cómo cambiarlo. */
export function PasoHecho({ titulo, valor, accion }: { titulo: string; valor: ReactNode; accion?: { texto: string; etiqueta?: string; alPulsar: () => void; deshabilitado?: boolean } }) {
  return (
    <li className="grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-[18px] border-b border-linea py-4 first:border-t">
      <span className="grid h-8 w-8 place-items-center rounded-full bg-acento-suave text-acento">
        <Check aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.4} />
        <span className="sr-only">Listo:</span>
      </span>
      <div className="min-w-0">
        <p className="font-[650] text-tinta">{titulo}</p>
        <p className="text-[14px] text-tinta-2">{valor}</p>
      </div>
      {accion ? (
        <Boton variante="silencioso" onClick={accion.alPulsar} disabled={accion.deshabilitado} aria-label={accion.etiqueta}>
          {accion.texto}
        </Boton>
      ) : (
        <span />
      )}
    </li>
  );
}

function TituloPaso({ children }: { children: string }) {
  return (
    <h3 data-titulo-paso tabIndex={-1} className="font-[650] text-tinta outline-none">
      {children}
    </h3>
  );
}
