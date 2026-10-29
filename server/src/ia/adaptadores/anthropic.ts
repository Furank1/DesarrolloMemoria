import Anthropic from "@anthropic-ai/sdk";
import type { MessageCreateParamsNonStreaming } from "@anthropic-ai/sdk/resources/messages";
import type { CodigoErrorIA, ModeloIA } from "@der/shared";
import { ErrorIA } from "../errores.js";
import { codigoPorEstado, fallo, falloSinRespuesta, tiempoPorDefecto } from "./comun.js";
import type { AdaptadorIA, OpcionesAdaptador, OpcionesLlamada, RespuestaIA, SolicitudIA } from "./tipos.js";
import { URL_BASE } from "./urls.js";

/**
 * Anthropic, con su SDK oficial. La respuesta estructurada se pide con
 * output_config.format. No se usa la reserva automática de modelo del
 * proveedor: debe responder el modelo que eligió el usuario.
 */
export function crearAdaptadorAnthropic(opciones: OpcionesAdaptador = {}): AdaptadorIA {
  const nombre = "anthropic";

  function cliente(clave: string): Anthropic {
    if (!clave) throw new ErrorIA("sin-acceso");
    return new Anthropic({
      apiKey: clave,
      // Todo explícito: el SDK no debe tomar credenciales ni direcciones de las variables de entorno del servidor.
      authToken: null,
      baseURL: URL_BASE.anthropic,
      maxRetries: 0,
      timeout: opciones.tiempoEsperaMs ?? tiempoPorDefecto(),
      fetch: opciones.fetch ?? globalThis.fetch,
    });
  }

  function codigoHttp(error: unknown): { estado: number; codigo: CodigoErrorIA } | null {
    if (!(error instanceof Anthropic.APIError) || typeof error.status !== "number") return null;
    const estado = error.status;
    // Sin saldo, Anthropic responde 400 con el tipo billing_error.
    if (error.type === "billing_error" || (estado === 400 && /credit balance/i.test(error.message))) {
      return { estado, codigo: "sin-credito" };
    }
    // 529: el servicio está saturado.
    if (error.type === "overloaded_error" || estado === 529) return { estado, codigo: "proveedor-no-disponible" };
    return { estado, codigo: codigoPorEstado(estado) };
  }

  function traducir(error: unknown, senal?: AbortSignal): ErrorIA {
    if (error instanceof ErrorIA) return error;
    if (error instanceof Anthropic.APIUserAbortError) return fallo(nombre, undefined, "cancelada");
    if (error instanceof Anthropic.APIConnectionTimeoutError) return fallo(nombre, undefined, "tiempo-agotado");
    const http = codigoHttp(error);
    if (http) return fallo(nombre, http.estado, http.codigo);
    return falloSinRespuesta(nombre, error, senal);
  }

  return {
    async listarModelos(clave: string, { senal }: OpcionesLlamada = {}) {
      const modelos: Omit<ModeloIA, "sugerido">[] = [];
      try {
        for await (const m of cliente(clave).models.list({ limit: 100 }, { signal: senal })) {
          if (m.lifecycle === "retired") continue;
          modelos.push({
            id: m.id,
            nombre: m.display_name || m.id,
            gratuito: false,
            imagenes: m.capabilities?.image_input?.supported ?? null,
          });
        }
      } catch (error) {
        throw traducir(error, senal);
      }
      return modelos;
    },

    async generar(clave: string, modelo: string, solicitud: SolicitudIA, { senal }: OpcionesLlamada = {}): Promise<RespuestaIA> {
      const base: MessageCreateParamsNonStreaming = {
        model: modelo,
        max_tokens: solicitud.maxTokens,
        system: solicitud.sistema,
        messages: [
          {
            role: "user",
            content: solicitud.imagen
              ? [
                  { type: "image", source: { type: "base64", media_type: solicitud.imagen.tipo, data: solicitud.imagen.datos } },
                  { type: "text", text: solicitud.mensaje },
                ]
              : solicitud.mensaje,
          },
        ],
      };
      const conFormato: MessageCreateParamsNonStreaming = solicitud.esquema
        ? { ...base, output_config: { format: { type: "json_schema", schema: solicitud.esquema.schema } } }
        : base;

      const c = cliente(clave);
      let respuesta: Anthropic.Message;
      try {
        try {
          respuesta = await c.messages.create(conFormato, { signal: senal });
        } catch (error) {
          // Un modelo sin salida estructurada responde 400: se reintenta una vez sin ella.
          const rechazoFormato =
            solicitud.esquema && error instanceof Anthropic.BadRequestError && codigoHttp(error)?.codigo === "modelo-no-disponible";
          if (!rechazoFormato) throw error;
          respuesta = await c.messages.create(base, { signal: senal });
        }
      } catch (error) {
        throw traducir(error, senal);
      }

      if (respuesta.stop_reason === "refusal") throw fallo(nombre, 200, "rechazo-del-modelo");
      const texto = respuesta.content
        .filter((bloque): bloque is Anthropic.TextBlock => bloque.type === "text")
        .map((bloque) => bloque.text)
        .join("");
      return {
        texto,
        modelo: respuesta.model || modelo,
        tokensEntrada: respuesta.usage?.input_tokens ?? null,
        tokensSalida: respuesta.usage?.output_tokens ?? null,
        cortada: respuesta.stop_reason === "max_tokens",
      };
    },
  };
}
