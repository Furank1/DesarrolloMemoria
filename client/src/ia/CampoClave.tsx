import { PROVEEDORES, proveedorDeClave, type ProveedorIA } from "@der/shared";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { clasesCampo } from "../componentes/Formulario";
import { Pista } from "../componentes/Pista";

/**
 * Paso 2 del asistente. El campo no va dentro de un formulario con envío y
 * lleva las marcas que piden a los gestores de contraseñas no ofrecer
 * guardarla: es una credencial de otro servicio, no la de esta plataforma.
 */
export function CampoClave({
  proveedor,
  valor,
  onCambio,
  onEnviar,
  error,
}: {
  proveedor: ProveedorIA;
  valor: string;
  onCambio: (v: string) => void;
  onEnviar: () => void;
  error?: string;
}) {
  const [visible, setVisible] = useState(false);
  const detectado = valor.trim().length >= 4 ? proveedorDeClave(valor) : null;
  const deOtro = detectado && detectado !== proveedor ? PROVEEDORES[detectado].nombre : null;
  const prefijo = PROVEEDORES[proveedor].prefijos[0];

  return (
    <div className="mb-4 flex flex-col gap-1.5">
      <label htmlFor="clave-ia" className="text-[13px] font-medium text-tinta">
        Clave de acceso (API key)
      </label>
      <div className="relative">
        <input
          id="clave-ia"
          type={visible ? "text" : "password"}
          value={valor}
          onChange={(e) => onCambio(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onEnviar();
            }
          }}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          data-1p-ignore=""
          data-lpignore="true"
          data-form-type="other"
          placeholder={prefijo ? `${prefijo}…` : "Pega aquí tu clave"}
          aria-invalid={error || deOtro ? true : undefined}
          aria-describedby="clave-ia-ayuda"
          className={`${clasesCampo(error)} pr-11 font-mono text-[13px] tracking-[0.01em]`}
        />
        <Pista texto={visible ? "Ocultar la clave" : "Mostrar la clave"}>
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Ocultar la clave" : "Mostrar la clave"}
            aria-pressed={visible}
            className="absolute right-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-tinta-3 transition-colors hover:bg-superficie-2 hover:text-tinta"
          >
            {visible ? <EyeOff aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} /> : <Eye aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />}
          </button>
        </Pista>
      </div>
      <span id="clave-ia-ayuda" className={`text-[12.5px] ${error ? "text-error" : deOtro ? "text-aviso" : "text-tinta-3"}`}>
        {error ??
          (deOtro
            ? `Esta clave parece ser de ${deOtro}. Revisa que elegiste el proveedor correcto.`
            : "Se comprueba con el proveedor antes de guardarla. Después solo verás sus últimos cuatro caracteres.")}
      </span>
    </div>
  );
}
