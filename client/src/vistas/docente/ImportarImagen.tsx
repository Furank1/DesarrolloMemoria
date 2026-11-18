import { FORMATOS_IMAGEN, accesoEnUso, problemaDeImagen, type FormatoImagen, type ResultadoImportacion } from "@der/shared";
import { ImageUp, Info } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from "react";
import { Link } from "react-router-dom";
import { api, ErrorDeApi, esCancelacion, mensajeDe } from "../../api/cliente";
import { Dialogo } from "../../componentes/Dialogo";
import { Aviso, Boton, clasesBoton } from "../../componentes/Formulario";
import { useAccesoIA } from "../../ia/estado";
import { Generando } from "../../retroalimentacion/Generando";

const FRASES = ["Mirando la imagen…", "Reconociendo entidades y relaciones…", "Leyendo atributos y cardinalidades…", "Armando el diagrama…"];

/** Motivos de error que se corrigen en Acceso a IA (HU-24). */
const DEL_ACCESO = new Set(["sin-acceso", "acceso-ilegible", "clave-invalida", "sin-permiso", "sin-credito", "modelo-sin-imagenes", "modelo-no-disponible", "rechazo-del-modelo"]);
/** Motivos en que reintentar con la misma imagen puede resultar. */
const REINTENTABLE = new Set(["tiempo-agotado", "proveedor-no-disponible", "cuota-agotada", "respuesta-invalida", "respuesta-cortada", "limite-local"]);

interface Imagen {
  tipo: FormatoImagen;
  datos: string;
  nombre: string;
  vista: string;
}

type Fase = { fase: "eligiendo" } | { fase: "convirtiendo"; desde: number } | { fase: "error"; mensaje: string; codigo?: string };

/** Lee el archivo como base64, sin el prefijo de data URL. */
function leerBase64(archivo: File): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onload = () => resolver(String(lector.result).replace(/^data:[^,]*,/, ""));
    lector.onerror = () => rechazar(lector.error);
    lector.readAsDataURL(archivo);
  });
}

/**
 * HU-23 y HU-24. Botón del editor de ejercicios que convierte la imagen de un
 * DER en un borrador del diagrama de referencia, con el acceso a IA del
 * docente. Sin acceso, o con un modelo que no admite imágenes, el diálogo
 * explica cómo habilitarlo en vez de ofrecer la conversión.
 */
export function ImportarImagen({ ejercicioId, reemplaza, onImportado }: { ejercicioId: number; reemplaza: boolean; onImportado: (r: ResultadoImportacion) => void }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="Importar desde imagen"
        title="Importar el diagrama de referencia desde una imagen"
        onClick={() => setAbierto(true)}
        className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-linea text-tinta-2 transition-colors hover:border-linea-2 hover:bg-superficie-2 hover:text-tinta"
      >
        <ImageUp aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
      </button>
      {abierto ? (
        <DialogoImportar
          ejercicioId={ejercicioId}
          reemplaza={reemplaza}
          onCerrar={() => setAbierto(false)}
          onImportado={(r) => {
            setAbierto(false);
            onImportado(r);
          }}
        />
      ) : null}
    </>
  );
}

function DialogoImportar({
  ejercicioId,
  reemplaza,
  onCerrar,
  onImportado,
}: {
  ejercicioId: number;
  reemplaza: boolean;
  onCerrar: () => void;
  onImportado: (r: ResultadoImportacion) => void;
}) {
  const { acceso, cargar } = useAccesoIA();
  const [imagen, setImagen] = useState<Imagen | null>(null);
  const [problema, setProblema] = useState<string | null>(null);
  const [fase, setFase] = useState<Fase>({ fase: "eligiendo" });
  const [encima, setEncima] = useState(false);
  const control = useRef<AbortController | null>(null);

  useEffect(() => {
    void cargar();
  }, [cargar]);
  // La vista previa se libera al cambiar de imagen o al cerrar; al cerrar también se cancela lo que esté en curso.
  useEffect(() => () => (imagen ? URL.revokeObjectURL(imagen.vista) : undefined), [imagen]);
  useEffect(() => () => control.current?.abort(), []);

  const elegir = useCallback(async (archivo: File | undefined) => {
    if (!archivo) return;
    setFase({ fase: "eligiendo" });
    // HU-24. El formato y el tamaño se revisan antes de enviar nada; el servidor los vuelve a comprobar.
    const motivo = problemaDeImagen({ tipo: archivo.type, tamano: archivo.size });
    if (motivo) {
      setImagen(null);
      setProblema(motivo);
      return;
    }
    try {
      const datos = await leerBase64(archivo);
      setProblema(null);
      setImagen({ tipo: archivo.type as FormatoImagen, datos, nombre: archivo.name || "Imagen pegada", vista: URL.createObjectURL(archivo) });
    } catch {
      setImagen(null);
      setProblema("No se pudo leer el archivo.");
    }
  }, []);

  async function convertir() {
    if (!imagen || control.current) return;
    const c = new AbortController();
    control.current = c;
    setFase({ fase: "convirtiendo", desde: Date.now() });
    try {
      const r = await api<{ importacion: ResultadoImportacion }>(`/importacion/${ejercicioId}`, {
        metodo: "POST",
        cuerpo: { tipo: imagen.tipo, datos: imagen.datos },
        senal: c.signal,
      });
      onImportado(r.importacion);
    } catch (err) {
      if (esCancelacion(err)) {
        setFase({ fase: "eligiendo" });
        return;
      }
      const codigo = err instanceof ErrorDeApi ? err.codigo : undefined;
      setFase({ fase: "error", mensaje: mensajeDe(err, "No se pudo convertir la imagen."), codigo });
      if (codigo && DEL_ACCESO.has(codigo)) void cargar(true);
    } finally {
      control.current = null;
    }
  }

  const enUso = acceso ? accesoEnUso(acceso) : null;
  const listo = enUso !== null;
  const sinImagenes = enUso?.imagenes === false;

  if (acceso && !enUso) {
    return (
      <Dialogo
        titulo="Importar desde una imagen"
        onCerrar={onCerrar}
        acciones={
          <>
            <Boton variante="silencioso" onClick={onCerrar}>
              Cerrar
            </Boton>
            <Link to="/acceso-ia" className={clasesBoton("primario")}>
              {acceso.estado === "ilegible" ? "Revisar mi acceso a IA" : "Configurar acceso a IA"}
            </Link>
          </>
        }
      >
        <p>
          La conversión usa un modelo de lenguaje con tu propia cuenta de un proveedor.{" "}
          {acceso.estado === "ilegible" ? "Tu clave guardada ya no se puede leer: vuelve a registrarla en Acceso a IA." : "Para habilitarla, conecta tu cuenta en Acceso a IA y elige un modelo que admita imágenes."}
        </p>
      </Dialogo>
    );
  }

  if (sinImagenes && enUso.origen === "universidad") {
    return (
      <Dialogo
        titulo="El modelo de la universidad no admite imágenes"
        onCerrar={onCerrar}
        acciones={
          <>
            <Boton variante="silencioso" onClick={onCerrar}>
              Cerrar
            </Boton>
            <Link to="/acceso-ia" className={clasesBoton("primario")}>
              Conectar una cuenta
            </Link>
          </>
        }
      >
        <p>
          <span className="font-mono text-[13px] text-tinta">{enUso.modelo}</span> no lee imágenes. Para importar desde una imagen, conecta en Acceso a IA tu cuenta de un proveedor y elige un modelo marcado «Admite imágenes».
        </p>
      </Dialogo>
    );
  }

  if (sinImagenes) {
    return (
      <Dialogo
        titulo="Tu modelo no admite imágenes"
        onCerrar={onCerrar}
        acciones={
          <>
            <Boton variante="silencioso" onClick={onCerrar}>
              Cerrar
            </Boton>
            <Link to="/acceso-ia" className={clasesBoton("primario")}>
              Elegir otro modelo
            </Link>
          </>
        }
      >
        <p>
          Según tu proveedor, <span className="font-mono text-[13px] text-tinta">{enUso.modelo}</span> no lee imágenes. En Acceso a IA, cambia el modelo por uno marcado «Admite imágenes».
        </p>
      </Dialogo>
    );
  }

  const convirtiendo = fase.fase === "convirtiendo";
  const error = fase.fase === "error" ? fase : null;

  return (
    <Dialogo
      titulo="Importar desde una imagen"
      onCerrar={() => {
        control.current?.abort();
        onCerrar();
      }}
      acciones={
        convirtiendo ? null : (
          <>
            <Boton variante="silencioso" onClick={onCerrar}>
              Cancelar
            </Boton>
            {error?.codigo && DEL_ACCESO.has(error.codigo) ? (
              <Link to="/acceso-ia" className={clasesBoton("normal")}>
                {error.codigo === "modelo-sin-imagenes" || error.codigo === "modelo-no-disponible" ? "Elegir otro modelo" : "Revisar mi acceso a IA"}
              </Link>
            ) : null}
            <Boton onClick={() => void convertir()} disabled={!imagen || !listo}>
              {error && (!error.codigo || REINTENTABLE.has(error.codigo)) ? "Reintentar" : "Convertir"}
            </Boton>
          </>
        )
      }
    >
      {convirtiendo ? (
        <Generando desde={fase.desde} onCancelar={() => control.current?.abort()} frases={FRASES} etiqueta="Convirtiendo la imagen" />
      ) : (
        <div onPaste={(e: ClipboardEvent) => void elegir([...e.clipboardData.files][0])}>
          <p className="mb-4">Sube la imagen de un DER en notación de Chen: un dibujo, una foto de la pizarra o una captura. Se abrirá como borrador en el diagramador para que lo revises antes de guardarlo.</p>

          <label
            onDragOver={(e: DragEvent) => {
              e.preventDefault();
              setEncima(true);
            }}
            onDragLeave={() => setEncima(false)}
            onDrop={(e: DragEvent) => {
              e.preventDefault();
              setEncima(false);
              void elegir(e.dataTransfer.files[0]);
            }}
            className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-5 text-center transition-colors focus-within:border-acento ${
              encima ? "border-acento bg-acento-suave/40" : "border-linea-2 hover:bg-superficie-2"
            }`}
          >
            {imagen ? (
              <>
                <img src={imagen.vista} alt="Vista previa de la imagen elegida" className="max-h-[160px] max-w-full rounded border border-linea object-contain" />
                <span className="max-w-full truncate text-[13px] text-tinta-3">{imagen.nombre} · cambiar</span>
              </>
            ) : (
              <>
                <ImageUp aria-hidden="true" className="h-6 w-6 text-tinta-3" strokeWidth={1.5} />
                <span className="text-[14px] font-semibold text-tinta">Elige una imagen, arrástrala aquí o pégala</span>
                <span className="text-[12.5px] text-tinta-3">PNG, JPG o WEBP, hasta 4 MB</span>
              </>
            )}
            <input type="file" accept={FORMATOS_IMAGEN.join(",")} className="sr-only" onChange={(e) => void elegir(e.target.files?.[0])} />
          </label>

          <div className="mt-4 [&>*:last-child]:mb-0">
            {problema ? <Aviso>{problema}</Aviso> : null}
            {error ? <Aviso>{error.mensaje}</Aviso> : null}
            {enUso?.imagenes === null ? (
              <Aviso tipo="info">Tu proveedor no informa si {enUso.modelo} admite imágenes. Si no las admite, la conversión fallará y podrás elegir otro modelo.</Aviso>
            ) : null}
            {reemplaza ? <Aviso tipo="info">El borrador reemplazará en el lienzo al diagrama de referencia actual, que se conserva hasta que confirmes el nuevo.</Aviso> : null}
            <p className="flex items-start gap-2 text-[13px] text-tinta-3">
              <Info aria-hidden="true" className="mt-[2px] h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              {enUso?.origen === "universidad"
                ? "La conversión es automática y puede contener errores. La imagen se procesa en el modelo de la universidad, sin costo para ti."
                : "La conversión es automática y puede contener errores. La imagen se envía a tu proveedor de IA y el uso se cobra a tu cuenta."}
            </p>
          </div>
        </div>
      )}
    </Dialogo>
  );
}
