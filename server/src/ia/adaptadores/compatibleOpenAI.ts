import OpenAI from "openai";
import type { ChatCompletion, ChatCompletionCreateParamsNonStreaming } from "openai/resources/chat/completions";
import type { CodigoErrorIA, ModeloIA } from "@der/shared";
import { config } from "../../config.js";
import { ErrorIA } from "../errores.js";
import { codigoPorEstado, fallo, falloSinRespuesta, senalConEspera, tiempoPorDefecto } from "./comun.js";
import type { AdaptadorIA, OpcionesAdaptador, OpcionesLlamada, RespuestaIA, SolicitudIA } from "./tipos.js";
import { URL_BASE, urlUniversidad } from "./urls.js";

/**
 * Proveedores con una API en el formato de OpenAI: OpenRouter, Gemini (con su
 * endpoint compatible), la propia OpenAI y el modelo de la universidad (Ollama
 * o llama-server, que no piden clave). Se usa el SDK oficial de OpenAI con la
 * dirección de cada uno.
 */
type Variante = "openrouter" | "gemini" | "openai" | "universidad";
type Modelo = Omit<ModeloIA, "sugerido">;

/** Modelos de los catálogos de Gemini y OpenAI que no sirven para conversar: embeddings, voz, imagen, etc. */
const NO_CONVERSACIONALES = /(embedding|tts|audio|realtime|transcribe|image|imagen|veo|live|aqa|search|moderation|dall-e|whisper|instruct|robotics|computer-use|codex)/i;

export function crearAdaptadorCompatible(variante: Variante, opciones: OpcionesAdaptador = {}): AdaptadorIA {
  const fetchFn = opciones.fetch ?? globalThis.fetch;
  const tiempoEspera = () => opciones.tiempoEsperaMs ?? tiempoPorDefecto();

  function cliente(clave: string): OpenAI {
    const universidad = variante === "universidad";
    if (!clave && !universidad) throw new ErrorIA("sin-acceso");
    const baseURL = universidad ? urlUniversidad() : URL_BASE[variante];
    if (!baseURL) throw fallo(variante, undefined, "universidad-no-disponible");
    return new OpenAI({
      // El SDK exige una clave aunque el servidor del modelo de la universidad no la revise.
      apiKey: clave || "sin-clave",
      // Todo explícito: el SDK no debe tomar nada de las variables de entorno del servidor.
      baseURL,
      organization: null,
      project: null,
      maxRetries: 0,
      timeout: tiempoEspera(),
      fetch: fetchFn,
      defaultHeaders: variante === "openrouter" ? { "X-Title": "Plataforma DER" } : undefined,
    });
  }

  /** Motivo de un error HTTP del proveedor, o null si el error no trae respuesta. */
  function codigoHttp(error: unknown): { estado: number; codigo: CodigoErrorIA } | null {
    if (!(error instanceof OpenAI.APIError) || typeof error.status !== "number") return null;
    const estado = error.status;
    // El cuerpo solo se mira para distinguir el motivo; nunca sale de aquí.
    const detalle = `${error.code ?? ""} ${error.type ?? ""} ${error.message}`;
    if (variante === "gemini" && estado === 400 && /API_KEY_INVALID|API key not valid/i.test(detalle)) {
      return { estado, codigo: "clave-invalida" };
    }
    if (estado === 429 && /insufficient_quota/i.test(detalle)) return { estado, codigo: "sin-credito" };
    // En OpenRouter, 403 es un rechazo de su moderación de contenido.
    if (variante === "openrouter" && estado === 403) return { estado, codigo: "rechazo-del-modelo" };
    return { estado, codigo: codigoPorEstado(estado) };
  }

  function traducir(error: unknown, senal?: AbortSignal): ErrorIA {
    if (error instanceof ErrorIA) return error;
    if (error instanceof OpenAI.APIUserAbortError) return fallo(variante, undefined, "cancelada");
    if (error instanceof OpenAI.APIConnectionTimeoutError) return fallo(variante, undefined, "tiempo-agotado");
    const http = codigoHttp(error);
    if (http) return fallo(variante, http.estado, http.codigo);
    return falloSinRespuesta(variante, error, senal);
  }

  /** OpenRouter: su catálogo es público, así que la clave se comprueba aparte. */
  async function pedirOpenRouter<T>(ruta: string, clave: string | null, senal?: AbortSignal): Promise<T> {
    let respuesta: Response;
    try {
      respuesta = await fetchFn(`${URL_BASE.openrouter}${ruta}`, {
        headers: clave ? { Authorization: `Bearer ${clave}` } : {},
        signal: senalConEspera(tiempoEspera(), senal),
      });
    } catch (error) {
      throw falloSinRespuesta(variante, error, senal);
    }
    if (!respuesta.ok) throw fallo(variante, respuesta.status, codigoPorEstado(respuesta.status));
    try {
      return (await respuesta.json()) as T;
    } catch {
      throw fallo(variante, respuesta.status, "respuesta-invalida");
    }
  }

  async function listarOpenRouter(clave: string, senal?: AbortSignal): Promise<Modelo[]> {
    await pedirOpenRouter("/key", clave, senal);
    const { data = [] } = await pedirOpenRouter<{ data?: FilaOpenRouter[] }>("/models", null, senal);
    return data
      .filter((m) => m.id !== "openrouter/auto")
      .filter((m) => {
        const entrada = m.architecture?.input_modalities ?? ["text"];
        const salida = m.architecture?.output_modalities ?? ["text"];
        return entrada.includes("text") && salida.includes("text");
      })
      .map((m) => ({
        id: m.id,
        nombre: m.name ?? m.id,
        gratuito: m.pricing ? Number(m.pricing.prompt) === 0 && Number(m.pricing.completion) === 0 : null,
        imagenes: m.architecture?.input_modalities ? m.architecture.input_modalities.includes("image") : null,
      }));
  }

  async function listarDesdeSdk(clave: string, senal?: AbortSignal): Promise<Modelo[]> {
    const modelos: Modelo[] = [];
    for await (const m of cliente(clave).models.list({ signal: senal })) {
      // Gemini nombra sus modelos como "models/gemini-...".
      const id = m.id.replace(/^models\//, "");
      if (NO_CONVERSACIONALES.test(id)) continue;
      if (variante === "gemini" && !id.startsWith("gemini-")) continue;
      if (variante === "openai" && !/^(gpt-|o\d|chatgpt-)/.test(id)) continue;
      modelos.push({ id, nombre: id, gratuito: variante === "openai" ? false : null, imagenes: variante === "gemini" ? true : null });
    }
    return modelos;
  }

  return {
    async listarModelos(clave: string, { senal }: OpcionesLlamada = {}) {
      try {
        const modelos = variante === "openrouter" ? await listarOpenRouter(clave, senal) : await listarDesdeSdk(clave, senal);
        return modelos.sort((a, b) => a.id.localeCompare(b.id)).slice(0, 500);
      } catch (error) {
        throw traducir(error, senal);
      }
    },

    async generar(clave: string, modelo: string, solicitud: SolicitudIA, { senal }: OpcionesLlamada = {}): Promise<RespuestaIA> {
      const base: ChatCompletionCreateParamsNonStreaming = {
        model: modelo,
        messages: [
          { role: "system", content: solicitud.sistema },
          {
            role: "user",
            content: solicitud.imagen
              ? [
                  { type: "text", text: solicitud.mensaje },
                  { type: "image_url", image_url: { url: `data:${solicitud.imagen.tipo};base64,${solicitud.imagen.datos}` } },
                ]
              : solicitud.mensaje,
          },
        ],
        // OpenAI usa max_completion_tokens (sus modelos de razonamiento rechazan max_tokens); los demás, max_tokens.
        ...(variante === "openai" ? { max_completion_tokens: solicitud.maxTokens, store: false } : { max_tokens: solicitud.maxTokens }),
        // Ollama traduce "none" a think=false. Gemma 4 no tiene niveles: razona o no razona.
        ...(variante === "universidad" && config.universidad?.razonamiento === false ? { reasoning_effort: "none" as const } : {}),
      };
      const conFormato: ChatCompletionCreateParamsNonStreaming = solicitud.esquema
        ? {
            ...base,
            response_format: {
              type: "json_schema",
              json_schema: { name: solicitud.esquema.nombre, schema: solicitud.esquema.schema, strict: true },
            },
          }
        : base;

      const c = cliente(clave);
      let respuesta: ChatCompletion;
      try {
        try {
          respuesta = await c.chat.completions.create(conFormato, { signal: senal });
        } catch (error) {
          // Si el modelo no admite salida estructurada, se reintenta una vez sin ella:
          // las instrucciones de formato van también en el prompt y la respuesta se valida igual.
          const rechazoFormato =
            solicitud.esquema && error instanceof OpenAI.BadRequestError && codigoHttp(error)?.codigo === "modelo-no-disponible";
          if (!rechazoFormato) throw error;
          respuesta = await c.chat.completions.create(base, { signal: senal });
        }
      } catch (error) {
        throw traducir(error, senal);
      }

      const eleccion = respuesta.choices?.[0];
      if (!eleccion) throw fallo(variante, 200, "respuesta-invalida");
      if (eleccion.finish_reason === "content_filter" || eleccion.message?.refusal) {
        throw fallo(variante, 200, "rechazo-del-modelo");
      }
      return {
        texto: eleccion.message?.content ?? "",
        modelo: respuesta.model || modelo,
        tokensEntrada: respuesta.usage?.prompt_tokens ?? null,
        tokensSalida: respuesta.usage?.completion_tokens ?? null,
        cortada: eleccion.finish_reason === "length",
      };
    },
  };
}

interface FilaOpenRouter {
  id: string;
  name?: string;
  pricing?: { prompt: string; completion: string };
  architecture?: { input_modalities?: string[]; output_modalities?: string[] };
}
