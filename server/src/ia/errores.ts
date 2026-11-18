import type { CodigoErrorIA } from "@der/shared";
import { ErrorHttp } from "../errores.js";

/**
 * Estado HTTP de cada motivo. Nunca 401 ni 403: en esta API significan que la
 * sesión no es válida, y el cliente la cerraría.
 */
const ESTADO: Record<CodigoErrorIA, number> = {
  "sin-acceso": 409,
  "acceso-ilegible": 409,
  "clave-invalida": 422,
  "sin-permiso": 422,
  "sin-credito": 422,
  "cuota-agotada": 503,
  "limite-local": 429,
  "modelo-no-disponible": 422,
  "proveedor-no-disponible": 502,
  "tiempo-agotado": 504,
  "respuesta-invalida": 502,
  "respuesta-cortada": 502,
  "rechazo-del-modelo": 502,
  "en-curso": 409,
  cancelada: 499,
  "servidor-sin-ia": 503,
  "modelo-sin-imagenes": 422,
  "imagen-no-reconocible": 422,
  "universidad-no-disponible": 503,
  "universidad-ocupada": 503,
};

const MENSAJE: Record<CodigoErrorIA, string> = {
  "sin-acceso": "Aún no configuras tu acceso a IA.",
  "acceso-ilegible": "Tu clave guardada ya no se puede leer. Vuelve a registrarla en Acceso a IA.",
  "clave-invalida": "El proveedor no aceptó la clave. Revisa que esté completa y vigente.",
  "sin-permiso": "Tu clave no tiene permiso para usar este servicio o este modelo.",
  "sin-credito": "Tu cuenta del proveedor no tiene saldo o crédito disponible.",
  "cuota-agotada": "Alcanzaste el límite de uso de tu cuenta del proveedor. Intenta más tarde.",
  "limite-local": "Hiciste muchas solicitudes seguidas. Espera unos minutos e inténtalo de nuevo.",
  "modelo-no-disponible": "El modelo elegido no está disponible o no acepta esta solicitud. Prueba con otro modelo.",
  "proveedor-no-disponible": "El proveedor no está respondiendo en este momento. Intenta de nuevo en unos minutos.",
  "tiempo-agotado": "El proveedor tardó demasiado en responder y se canceló la espera.",
  "respuesta-invalida": "El modelo respondió en un formato que no se pudo leer. Intenta de nuevo o prueba con otro modelo.",
  "respuesta-cortada": "La respuesta del modelo se cortó antes de terminar. Intenta de nuevo o prueba con otro modelo.",
  "rechazo-del-modelo": "El modelo se negó a responder esta solicitud.",
  "en-curso": "Ya hay una solicitud en curso. Espera a que termine.",
  cancelada: "La solicitud se canceló.",
  "servidor-sin-ia": "El acceso a IA no está habilitado en este servidor. Avisa al docente.",
  "modelo-sin-imagenes": "El modelo elegido no admite imágenes. Elige en Acceso a IA un modelo que sí las admita.",
  "imagen-no-reconocible": "No se reconoció un diagrama entidad-relación en la imagen. Prueba con una imagen más nítida o mejor recortada.",
  "universidad-no-disponible":
    "El modelo de la universidad no está disponible en este momento. Intenta más tarde o conecta tu propia cuenta de un proveedor en Acceso a IA.",
  "universidad-ocupada":
    "El modelo de la universidad está atendiendo muchas solicitudes. Intenta de nuevo en unos minutos o conecta tu propia cuenta de un proveedor en Acceso a IA.",
};

/**
 * Error de una operación con IA. Lleva un código que el cliente usa para su
 * mensaje y su acción. Nunca incluye el mensaje original del proveedor, que en
 * algunos casos contiene un fragmento de la clave, ni guarda el error original
 * como causa, para que no termine en los registros.
 */
export class ErrorIA extends ErrorHttp {
  constructor(
    public readonly codigoIA: CodigoErrorIA,
    mensaje: string = MENSAJE[codigoIA],
  ) {
    super(ESTADO[codigoIA], mensaje, undefined, codigoIA);
  }
}
