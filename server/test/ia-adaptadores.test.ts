import { describe, expect, it } from "vitest";
import { crearAdaptadorAnthropic } from "../src/ia/adaptadores/anthropic.js";
import { crearAdaptadorCompatible } from "../src/ia/adaptadores/compatibleOpenAI.js";
import { ErrorIA } from "../src/ia/errores.js";

/** Un proveedor simulado: responde según la URL y guarda cada petición. */
function simulado(responder: (url: string, cuerpo: Record<string, unknown> | null, intento: number) => Response | Promise<Response>) {
  const peticiones: { url: string; cabeceras: Headers; cuerpo: Record<string, unknown> | null }[] = [];
  const fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    const cuerpo = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
    peticiones.push({ url, cabeceras: new Headers(init?.headers), cuerpo });
    return responder(url, cuerpo, peticiones.length);
  }) as typeof globalThis.fetch;
  return { fetch, peticiones };
}

const json = (estado: number, cuerpo: unknown) =>
  new Response(JSON.stringify(cuerpo), { status: estado, headers: { "content-type": "application/json" } });

/** Espera hasta que la señal se cancele, como un proveedor que no responde. */
const colgado = (init?: RequestInit) =>
  new Promise<Response>((_, rechazar) => {
    init?.signal?.addEventListener("abort", () => rechazar(init.signal!.reason ?? new DOMException("abortado", "AbortError")));
  });

async function codigoDe(promesa: Promise<unknown>): Promise<string> {
  try {
    await promesa;
  } catch (error) {
    expect(error).toBeInstanceOf(ErrorIA);
    return (error as ErrorIA).codigoIA;
  }
  throw new Error("se esperaba un error");
}

const CLAVE_OPENAI = "sk-proj-claveDePruebaOpenAI0123456789";
const finalizado = (contenido: string, extra: Record<string, unknown> = {}) =>
  json(200, {
    id: "x",
    object: "chat.completion",
    created: 1,
    model: "gpt-4.1-mini-2025",
    choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: contenido, refusal: null }, ...extra }],
    usage: { prompt_tokens: 120, completion_tokens: 30, total_tokens: 150 },
  });

describe("adaptador compatible con OpenAI", () => {
  it("lista solo modelos de conversación y envía la clave únicamente al proveedor", async () => {
    const { fetch, peticiones } = simulado(() =>
      json(200, {
        object: "list",
        data: ["gpt-4.1-mini", "text-embedding-3-small", "gpt-4o-realtime-preview", "o4-mini", "whisper-1", "dall-e-3"].map((id) => ({
          id,
          object: "model",
          created: 1,
          owned_by: "openai",
        })),
      }),
    );
    const modelos = await crearAdaptadorCompatible("openai", { fetch }).listarModelos(CLAVE_OPENAI);
    expect(modelos.map((m) => m.id)).toEqual(["gpt-4.1-mini", "o4-mini"]);
    expect(peticiones[0]!.url).toBe("https://api.openai.com/v1/models");
    expect(peticiones[0]!.cabeceras.get("authorization")).toBe(`Bearer ${CLAVE_OPENAI}`);
  });

  it("pide salida estructurada, sin guardar la conversación en OpenAI, y devuelve el modelo que respondió", async () => {
    const { fetch, peticiones } = simulado(() => finalizado('{"ok":true}'));
    const r = await crearAdaptadorCompatible("openai", { fetch }).generar(CLAVE_OPENAI, "gpt-4.1-mini", {
      sistema: "s",
      mensaje: "m",
      maxTokens: 4000,
      esquema: { nombre: "respuesta", schema: { type: "object" } },
    });
    expect(r).toMatchObject({ texto: '{"ok":true}', modelo: "gpt-4.1-mini-2025", tokensEntrada: 120, tokensSalida: 30, cortada: false });
    const cuerpo = peticiones[0]!.cuerpo!;
    expect(cuerpo).toMatchObject({ model: "gpt-4.1-mini", store: false, max_completion_tokens: 4000 });
    expect(cuerpo.response_format).toMatchObject({ type: "json_schema", json_schema: { name: "respuesta", strict: true } });
    expect(cuerpo).not.toHaveProperty("temperature");
  });

  it("si el modelo no admite salida estructurada, reintenta una vez sin ella", async () => {
    const { fetch, peticiones } = simulado((_url, _cuerpo, intento) =>
      intento === 1 ? json(400, { error: { message: "response_format not supported", type: "invalid_request_error" } }) : finalizado("{}"),
    );
    await crearAdaptadorCompatible("openrouter", { fetch }).generar("sk-or-v1-claveDePrueba0123456789", "algun/modelo", {
      sistema: "s",
      mensaje: "m",
      maxTokens: 4000,
      esquema: { nombre: "r", schema: {} },
    });
    expect(peticiones).toHaveLength(2);
    expect(peticiones[1]!.cuerpo).not.toHaveProperty("response_format");
    expect(peticiones[1]!.cuerpo).toMatchObject({ max_tokens: 4000 });
  });

  it("HU-23 envía la imagen junto al mensaje como data URL", async () => {
    const { fetch, peticiones } = simulado(() => finalizado("{}"));
    await crearAdaptadorCompatible("gemini", { fetch }).generar("AIzaSyClaveDePrueba0123456789", "gemini-flash", {
      sistema: "s",
      mensaje: "m",
      imagen: { tipo: "image/png", datos: "iVBORw0K" },
      maxTokens: 10,
    });
    expect((peticiones[0]!.cuerpo!.messages as unknown[])[1]).toEqual({
      role: "user",
      content: [
        { type: "text", text: "m" },
        { type: "image_url", image_url: { url: "data:image/png;base64,iVBORw0K" } },
      ],
    });
  });

  it("informa la respuesta cortada y el rechazo por filtro de contenido", async () => {
    const cortada = simulado(() => json(200, { model: "m", choices: [{ index: 0, finish_reason: "length", message: { role: "assistant", content: "{" } }] }));
    expect((await crearAdaptadorCompatible("openai", { fetch: cortada.fetch }).generar(CLAVE_OPENAI, "m", { sistema: "s", mensaje: "m", maxTokens: 5 })).cortada).toBe(true);
    const filtrada = simulado(() => json(200, { model: "m", choices: [{ index: 0, finish_reason: "content_filter", message: { role: "assistant", content: "" } }] }));
    expect(await codigoDe(crearAdaptadorCompatible("openai", { fetch: filtrada.fetch }).generar(CLAVE_OPENAI, "m", { sistema: "s", mensaje: "m", maxTokens: 5 }))).toBe("rechazo-del-modelo");
  });

  it.each([
    ["openai", 401, { error: { message: `Incorrect API key provided: ${CLAVE_OPENAI.slice(0, 6)}***6789`, code: "invalid_api_key" } }, "clave-invalida"],
    ["openai", 429, { error: { message: "You exceeded your current quota", code: "insufficient_quota", type: "insufficient_quota" } }, "sin-credito"],
    ["openai", 429, { error: { message: "Rate limit reached", code: "rate_limit_exceeded" } }, "cuota-agotada"],
    ["openai", 404, { error: { message: "The model does not exist", code: "model_not_found" } }, "modelo-no-disponible"],
    ["openai", 503, { error: { message: "overloaded" } }, "proveedor-no-disponible"],
    ["gemini", 400, [{ error: { code: 400, message: "API key not valid. Please pass a valid API key.", status: "INVALID_ARGUMENT", details: [{ reason: "API_KEY_INVALID" }] } }], "clave-invalida"],
    ["gemini", 429, [{ error: { code: 429, message: "Resource has been exhausted", status: "RESOURCE_EXHAUSTED" } }], "cuota-agotada"],
    ["openrouter", 402, { error: { message: "Insufficient credits", code: 402 } }, "sin-credito"],
    ["openrouter", 403, { error: { message: "Input was flagged", code: 403 } }, "rechazo-del-modelo"],
  ] as const)("%s %i se traduce a %s sin el mensaje del proveedor", async (variante, estado, cuerpo, codigo) => {
    const { fetch } = simulado(() => json(estado, cuerpo));
    const clave = variante === "gemini" ? "AIzaSyClaveDePrueba0123456789" : variante === "openrouter" ? "sk-or-v1-claveDePrueba0123456789" : CLAVE_OPENAI;
    let error: unknown;
    try {
      await crearAdaptadorCompatible(variante, { fetch }).generar(clave, "m", { sistema: "s", mensaje: "m", maxTokens: 10 });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(ErrorIA);
    expect((error as ErrorIA).codigoIA).toBe(codigo);
    expect((error as Error).message).not.toMatch(/sk-|API key not valid|quota|flagged|credits/i);
    expect((error as Error).cause).toBeUndefined();
  });

  it("OpenRouter comprueba la clave aparte y pide el catálogo público sin ella", async () => {
    const { fetch, peticiones } = simulado((url) => {
      if (url.endsWith("/key")) return json(200, { data: { label: "x", usage: 0, limit: null } });
      return json(200, {
        data: [
          { id: "openrouter/auto", name: "Auto" },
          { id: "meta/llama:free", name: "Llama gratis", pricing: { prompt: "0", completion: "0" }, architecture: { input_modalities: ["text"], output_modalities: ["text"] } },
          { id: "google/gemini", name: "Gemini", pricing: { prompt: "0.0000003", completion: "0.0000025" }, architecture: { input_modalities: ["text", "image"], output_modalities: ["text"] } },
          { id: "imagen/solo", name: "Solo imagen", architecture: { input_modalities: ["text"], output_modalities: ["image"] } },
        ],
      });
    });
    const modelos = await crearAdaptadorCompatible("openrouter", { fetch }).listarModelos("sk-or-v1-claveDePrueba0123456789");
    expect(modelos).toEqual([
      { id: "google/gemini", nombre: "Gemini", gratuito: false, imagenes: true },
      { id: "meta/llama:free", nombre: "Llama gratis", gratuito: true, imagenes: false },
    ]);
    expect(peticiones.map((p) => p.url)).toEqual(["https://openrouter.ai/api/v1/key", "https://openrouter.ai/api/v1/models"]);
    expect(peticiones[0]!.cabeceras.get("authorization")).toMatch(/^Bearer sk-or-/);
    expect(peticiones[1]!.cabeceras.get("authorization")).toBeNull();
  });

  it("OpenRouter con una clave inválida no llega a pedir el catálogo", async () => {
    const { fetch, peticiones } = simulado(() => json(401, { error: { message: "No auth credentials found" } }));
    expect(await codigoDe(crearAdaptadorCompatible("openrouter", { fetch }).listarModelos("sk-or-v1-claveDePrueba0123456789"))).toBe("clave-invalida");
    expect(peticiones).toHaveLength(1);
  });

  it("distingue la cancelación del tiempo agotado", async () => {
    const { fetch } = simulado((_url, _c, _i) => colgado(ultimaInit));
    let ultimaInit: RequestInit | undefined;
    const fetchConInit = ((entrada: RequestInfo | URL, init?: RequestInit) => {
      ultimaInit = init;
      return fetch(entrada, init);
    }) as typeof globalThis.fetch;

    const control = new AbortController();
    const cancelada = crearAdaptadorCompatible("openai", { fetch: fetchConInit }).generar(CLAVE_OPENAI, "m", { sistema: "s", mensaje: "m", maxTokens: 5 }, { senal: control.signal });
    setTimeout(() => control.abort(), 20);
    expect(await codigoDe(cancelada)).toBe("cancelada");

    const lenta = crearAdaptadorCompatible("openai", { fetch: fetchConInit, tiempoEsperaMs: 50 }).generar(CLAVE_OPENAI, "m", { sistema: "s", mensaje: "m", maxTokens: 5 });
    expect(await codigoDe(lenta)).toBe("tiempo-agotado");
  });
});

describe("adaptador de Anthropic", () => {
  const CLAVE = "sk-ant-api03-claveDePruebaAnthropic0123456789";
  const mensaje = (extra: Record<string, unknown> = {}) =>
    json(200, {
      id: "msg_1",
      type: "message",
      role: "assistant",
      model: "claude-opus-5-5",
      content: [{ type: "text", text: '{"resumen":"bien"}' }],
      stop_reason: "end_turn",
      usage: { input_tokens: 200, output_tokens: 40 },
      ...extra,
    });

  it("usa su API con la clave del usuario y pide salida estructurada", async () => {
    const { fetch, peticiones } = simulado(() => mensaje());
    const r = await crearAdaptadorAnthropic({ fetch }).generar(CLAVE, "claude-opus-5-5", {
      sistema: "s",
      mensaje: "m",
      maxTokens: 8000,
      esquema: { nombre: "r", schema: { type: "object" } },
    });
    expect(r).toEqual({ texto: '{"resumen":"bien"}', modelo: "claude-opus-5-5", tokensEntrada: 200, tokensSalida: 40, cortada: false });
    expect(peticiones[0]!.url).toBe("https://api.anthropic.com/v1/messages");
    expect(peticiones[0]!.cabeceras.get("x-api-key")).toBe(CLAVE);
    expect(peticiones[0]!.cuerpo).toMatchObject({
      model: "claude-opus-5-5",
      max_tokens: 8000,
      system: "s",
      output_config: { format: { type: "json_schema", schema: { type: "object" } } },
    });
    expect(peticiones[0]!.cuerpo).not.toHaveProperty("fallbacks");
  });

  it("HU-23 envía la imagen como bloque en base64 antes del texto", async () => {
    const { fetch, peticiones } = simulado(() => mensaje());
    await crearAdaptadorAnthropic({ fetch }).generar(CLAVE, "claude-opus-5-5", { sistema: "s", mensaje: "m", imagen: { tipo: "image/webp", datos: "UklGRg" }, maxTokens: 10 });
    expect(peticiones[0]!.cuerpo!.messages).toEqual([
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/webp", data: "UklGRg" } },
          { type: "text", text: "m" },
        ],
      },
    ]);
  });

  it("lista los modelos vigentes con su capacidad de leer imágenes", async () => {
    const { fetch } = simulado(() =>
      json(200, {
        data: [
          { type: "model", id: "claude-opus-5-5", display_name: "Claude Opus 5.5", created_at: "2026-01-01", lifecycle: "active", capabilities: { image_input: { supported: true } } },
          { type: "model", id: "claude-viejo", display_name: "Viejo", created_at: "2024-01-01", lifecycle: "retired", capabilities: null },
        ],
        has_more: false,
        first_id: "claude-opus-5-5",
        last_id: "claude-viejo",
      }),
    );
    expect(await crearAdaptadorAnthropic({ fetch }).listarModelos(CLAVE)).toEqual([
      { id: "claude-opus-5-5", nombre: "Claude Opus 5.5", gratuito: false, imagenes: true },
    ]);
  });

  it.each([
    [401, { type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }, "clave-invalida"],
    [400, { type: "error", error: { type: "invalid_request_error", message: "Your credit balance is too low to access the Anthropic API." } }, "sin-credito"],
    [429, { type: "error", error: { type: "rate_limit_error", message: "Number of request tokens has exceeded your per-minute rate limit" } }, "cuota-agotada"],
    [529, { type: "error", error: { type: "overloaded_error", message: "Overloaded" } }, "proveedor-no-disponible"],
    [404, { type: "error", error: { type: "not_found_error", message: "model: claude-inexistente" } }, "modelo-no-disponible"],
  ] as const)("%i se traduce a %s", async (estado, cuerpo, codigo) => {
    const { fetch } = simulado(() => json(estado, cuerpo));
    expect(await codigoDe(crearAdaptadorAnthropic({ fetch }).generar(CLAVE, "m", { sistema: "s", mensaje: "m", maxTokens: 10 }))).toBe(codigo);
  });

  it("informa el rechazo del modelo y la respuesta cortada", async () => {
    const rechazo = simulado(() => mensaje({ stop_reason: "refusal", content: [] }));
    expect(await codigoDe(crearAdaptadorAnthropic({ fetch: rechazo.fetch }).generar(CLAVE, "m", { sistema: "s", mensaje: "m", maxTokens: 10 }))).toBe("rechazo-del-modelo");
    const corte = simulado(() => mensaje({ stop_reason: "max_tokens" }));
    expect((await crearAdaptadorAnthropic({ fetch: corte.fetch }).generar(CLAVE, "m", { sistema: "s", mensaje: "m", maxTokens: 10 })).cortada).toBe(true);
  });
});
