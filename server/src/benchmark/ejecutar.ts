import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Agent, fetch as fetchUndici } from "undici";
import { construirDiagrama } from "../db/diagramaCompacto.js";
import { URL_BASE } from "../ia/adaptadores/urls.js";
import { interpretarRespuesta, palabrasSoloDeReferencia } from "../retroalimentacion/interpretar.js";
import { armarPrompt, VERSION_PROMPT } from "../retroalimentacion/prompt.js";
import { CASOS, type CasoBenchmark } from "./casos.js";

/*
 * `npm run benchmark -w server -- --modelo <id> [opciones]`: corre los casos
 * del benchmark (HU-19) contra un modelo y agrega una fila por respuesta a un
 * archivo JSONL. Mide el modelo y no la plataforma: le habla directo al
 * proveedor con su SDK, sin reintentos ni la reserva sin esquema que usan los
 * adaptadores. Lo único que comparte con la plataforma es la solicitud
 * (armarPrompt, con su VERSION_PROMPT) y la interpretación de la respuesta,
 * que dice si la plataforma la habría aceptado.
 *
 * Un modelo por ejecución: los locales hay que cargarlos de a uno y los de la
 * nube se corren en otro momento. Si se corta, al volver a ejecutarlo se salta
 * lo que ya tiene una respuesta para la misma etiqueta y versión del prompt.
 * Las filas con error de conexión o del proveedor se vuelven a intentar.
 *
 * Una saturación (503) o un límite de peticiones por minuto (429) no dice nada
 * del modelo: se espera lo que pide el proveedor y se reintenta, y la duración
 * guardada es solo la del intento que respondió.
 *
 * La clave se lee de BENCHMARK_CLAVE y nunca se escribe en los resultados.
 * Con --proveedor local la clave es opcional (Ollama y llama-server no la piden).
 *
 * Con --proveedor claude-cli no hay API ni clave: el modelo se consulta con
 * Claude Code (`claude -p`) y la sesión de la suscripción del usuario. Para
 * que se parezca lo más posible a una llamada directa, se reemplazan las
 * instrucciones del sistema de Claude Code por las del prompt, sin
 * herramientas, sin personalizaciones (--safe-mode) y desde una carpeta vacía.
 * La duración incluye el arranque de la herramienta; la de la API va aparte,
 * en `tiempos.duracionApiMs`. Es una condición distinta de la API y se
 * declara así.
 */

const AYUDA = `Uso: npm run benchmark -w server -- --modelo <id> [opciones]

  --modelo <id>           Modelo tal como lo nombra el proveedor (obligatorio).
  --proveedor <nombre>    local | openrouter | gemini | openai | anthropic | claude-cli (por defecto: local).
                          claude-cli usa Claude Code con la sesión de tu suscripción, sin clave.
  --url <url>             URL base compatible con OpenAI. Obligatoria con --proveedor local,
                          por ejemplo http://127.0.0.1:11503/v1 (Ollama) o :11504/v1 (llama-server).
  --etiqueta <texto>      Nombre del modelo en los resultados (por defecto, el de --modelo).
  --casos <ids>           Solo estos casos, separados por coma (por ejemplo B1,A2).
  --repeticiones <n>      Repeticiones por caso (por defecto: 3).
  --sin-esquema           No pide salida estructurada: el formato queda solo en las instrucciones.
  --calentamiento         Hace una llamada que no se guarda antes de medir (por defecto, solo en local).
  --sin-calentamiento     No la hace.
  --tiempo-espera <ms>    Tiempo máximo por llamada (por defecto: 600000). 0 = sin límite: una llamada
                          que nunca responde (por ejemplo, un túnel caído sin aviso) detiene el script.
  --pausa <s>             Segundos de espera entre llamadas, para no topar un límite por minuto
                          (por ejemplo, 13 para una cuota gratuita de 5 peticiones por minuto).
  --reintentos <n>        Reintentos ante saturación o límite de peticiones (por defecto: 6).
  --esfuerzo <nivel>      Solo claude-cli: nivel de esfuerzo (low, medium, high, xhigh, max; por defecto: medium).
  --cli <ruta>            Solo claude-cli: ejecutable de Claude Code (por defecto, el de npm o "claude").
  --salida <archivo>      Archivo JSONL de resultados (por defecto: server/data/benchmark/respuestas.jsonl).

La clave del proveedor va en la variable de entorno BENCHMARK_CLAVE.`;

type Proveedor = "local" | "openrouter" | "gemini" | "openai" | "anthropic" | "claude-cli";
const PROVEEDORES: Proveedor[] = ["local", "openrouter", "gemini", "openai", "anthropic", "claude-cli"];

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const { values: args } = parseArgs({
  options: {
    modelo: { type: "string" },
    proveedor: { type: "string", default: "local" },
    url: { type: "string" },
    etiqueta: { type: "string" },
    casos: { type: "string" },
    repeticiones: { type: "string", default: "3" },
    "sin-esquema": { type: "boolean", default: false },
    calentamiento: { type: "boolean" },
    "sin-calentamiento": { type: "boolean" },
    "tiempo-espera": { type: "string", default: "600000" },
    pausa: { type: "string", default: "0" },
    reintentos: { type: "string", default: "6" },
    esfuerzo: { type: "string" },
    cli: { type: "string" },
    salida: { type: "string", default: path.join(raiz, "data", "benchmark", "respuestas.jsonl") },
    ayuda: { type: "boolean", short: "h", default: false },
  },
});

function salir(mensaje: string): never {
  console.error(`${mensaje}\n\n${AYUDA}`);
  process.exit(1);
}

if (args.ayuda) {
  console.log(AYUDA);
  process.exit(0);
}
const modelo = args.modelo ?? salir("Falta --modelo.");
const proveedor = args.proveedor as Proveedor;
if (!PROVEEDORES.includes(proveedor)) salir(`Proveedor desconocido: ${args.proveedor}.`);
if (proveedor === "local" && !args.url) salir("Con --proveedor local hay que indicar --url.");
const urlBase = proveedor === "local" ? args.url! : proveedor === "claude-cli" ? "claude-cli" : (args.url ?? URL_BASE[proveedor]);
const etiqueta = args.etiqueta ?? modelo;
const repeticiones = Number(args.repeticiones);
const tiempoEsperaPedido = Number(args["tiempo-espera"]);
/** 0 es sin límite; los SDK y setTimeout necesitan un número, así que se usa el mayor que aceptan (unos 24 días). */
const SIN_LIMITE = 2 ** 31 - 1;
const tiempoEspera = tiempoEsperaPedido === 0 ? SIN_LIMITE : tiempoEsperaPedido;
if (!Number.isInteger(repeticiones) || repeticiones < 1) salir("--repeticiones debe ser un entero positivo.");
if (!Number.isFinite(tiempoEsperaPedido) || tiempoEsperaPedido < 0) salir("--tiempo-espera debe ser un número de milisegundos (0 = sin límite).");
const pausaMs = Number(args.pausa) * 1000;
const maxReintentos = Number(args.reintentos);
if (!Number.isFinite(pausaMs) || pausaMs < 0) salir("--pausa debe ser un número de segundos.");
if (!Number.isInteger(maxReintentos) || maxReintentos < 0) salir("--reintentos debe ser un entero no negativo.");
const conEsquema = !args["sin-esquema"];
const NIVELES_ESFUERZO = ["low", "medium", "high", "xhigh", "max"];
/*
 * Claude Code toma el esfuerzo de la configuración del usuario o de la
 * variable CLAUDE_EFFORT, que cambian de un equipo a otro: se fija siempre
 * para que todas las corridas sean comparables.
 */
const esfuerzo = proveedor === "claude-cli" ? (args.esfuerzo ?? "medium") : null;
if (esfuerzo && !NIVELES_ESFUERZO.includes(esfuerzo)) salir(`Esfuerzo desconocido: ${esfuerzo}.`);
if (args.esfuerzo && proveedor !== "claude-cli") salir("--esfuerzo solo se usa con --proveedor claude-cli.");
const calentar = args["sin-calentamiento"] ? false : (args.calentamiento ?? proveedor === "local");
const sinClave = proveedor === "local" || proveedor === "claude-cli";
const clave = process.env.BENCHMARK_CLAVE?.trim() || (sinClave ? "sin-clave" : salir("Falta la variable de entorno BENCHMARK_CLAVE."));

const idsPedidos = args.casos?.split(",").map((s) => s.trim().toUpperCase());
const casos = idsPedidos ? CASOS.filter((c) => idsPedidos.includes(c.id)) : CASOS;
const desconocidos = idsPedidos?.filter((id) => !CASOS.some((c) => c.id === id)) ?? [];
if (desconocidos.length) salir(`Casos desconocidos: ${desconocidos.join(", ")}.`);

// ---------------------------------------------------------------------------
// Llamada al modelo

interface Llamada {
  texto: string;
  modeloRespuesta: string | null;
  tokensEntrada: number | null;
  tokensSalida: number | null;
  /** Por qué terminó, tal como lo dice el proveedor (stop, length, end_turn, max_tokens...). */
  fin: string | null;
  cortada: boolean;
  /** Razonamiento que el proveedor entrega aparte del contenido, si lo entrega. */
  razonamiento: string | null;
  /** Tiempos que informa llama-server (tokens por segundo de lectura y de generación). */
  tiempos: Record<string, unknown> | null;
}

/*
 * El fetch de Node corta una respuesta cuyos encabezados tardan más de 5
 * minutos, sin importar el timeout del SDK. Sin streaming, el servidor no
 * envía nada hasta terminar de generar, y un modelo que corre en parte en la
 * CPU puede tardar más que eso: se usa un fetch con el mismo límite que
 * --tiempo-espera.
 */
// En undici, 0 desactiva el límite.
const agente = new Agent({ headersTimeout: tiempoEsperaPedido, bodyTimeout: tiempoEsperaPedido });
const fetchConEspera = ((url: string, init?: RequestInit) =>
  fetchUndici(url, { ...(init as Record<string, unknown>), dispatcher: agente })) as unknown as typeof fetch;

const solicitudDe = (caso: CasoBenchmark) => {
  const referencia = construirDiagrama(caso.referencia);
  const solucion = construirDiagrama(caso.solucion);
  const { solicitud, solucion: descripcion } = armarPrompt(caso.minimundo, referencia, solucion);
  return { referencia, solucion, solicitud, descripcion };
};

async function llamarCompatible(sistema: string, mensaje: string, esquema: Record<string, unknown>, maxTokens: number): Promise<Llamada> {
  const cliente = new OpenAI({ apiKey: clave, baseURL: urlBase, organization: null, project: null, maxRetries: 0, timeout: tiempoEspera, fetch: fetchConEspera });
  const respuesta = await cliente.chat.completions.create({
    model: modelo,
    messages: [
      { role: "system", content: sistema },
      { role: "user", content: mensaje },
    ],
    // OpenAI usa max_completion_tokens (sus modelos de razonamiento rechazan max_tokens); los demás, max_tokens.
    ...(proveedor === "openai" ? { max_completion_tokens: maxTokens, store: false } : { max_tokens: maxTokens }),
    ...(conEsquema ? { response_format: { type: "json_schema" as const, json_schema: { name: "retroalimentacion_der", schema: esquema, strict: true } } } : {}),
  });
  const eleccion = respuesta.choices?.[0];
  // Cada servidor nombra distinto el razonamiento: reasoning_content (llama-server, DeepSeek) o reasoning (Ollama, OpenRouter).
  const mensajeCrudo = (eleccion?.message ?? {}) as unknown as Record<string, unknown>;
  const razonamiento = [mensajeCrudo.reasoning_content, mensajeCrudo.reasoning].find((r): r is string => typeof r === "string" && r.length > 0) ?? null;
  const crudo = respuesta as unknown as Record<string, unknown>;
  return {
    texto: eleccion?.message?.content ?? "",
    modeloRespuesta: respuesta.model || null,
    tokensEntrada: respuesta.usage?.prompt_tokens ?? null,
    tokensSalida: respuesta.usage?.completion_tokens ?? null,
    fin: eleccion?.finish_reason ?? null,
    cortada: eleccion?.finish_reason === "length",
    razonamiento,
    tiempos: crudo.timings && typeof crudo.timings === "object" ? (crudo.timings as Record<string, unknown>) : null,
  };
}

async function llamarAnthropic(sistema: string, mensaje: string, esquema: Record<string, unknown>, maxTokens: number): Promise<Llamada> {
  const cliente = new Anthropic({ apiKey: clave, authToken: null, baseURL: urlBase, maxRetries: 0, timeout: tiempoEspera, fetch: fetchConEspera });
  const respuesta = await cliente.messages.create({
    model: modelo,
    max_tokens: maxTokens,
    system: sistema,
    messages: [{ role: "user", content: mensaje }],
    ...(conEsquema ? { output_config: { format: { type: "json_schema" as const, schema: esquema } } } : {}),
  });
  const texto = respuesta.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  const razonamiento = respuesta.content
    .filter((b): b is Anthropic.ThinkingBlock => b.type === "thinking")
    .map((b) => b.thinking)
    .join("");
  return {
    texto,
    modeloRespuesta: respuesta.model || null,
    tokensEntrada: respuesta.usage?.input_tokens ?? null,
    tokensSalida: respuesta.usage?.output_tokens ?? null,
    fin: respuesta.stop_reason ?? null,
    cortada: respuesta.stop_reason === "max_tokens",
    razonamiento: razonamiento || null,
    tiempos: null,
  };
}

/** Error de Claude Code, con el estado HTTP de la API cuando lo informa (para reintentar un 429 o un 529). */
class ErrorCli extends Error {
  constructor(
    mensaje: string,
    readonly estado: number | null,
  ) {
    super(mensaje);
  }
}

/** Ejecutable de Claude Code: el binario que instala npm, que se lanza sin pasar por cmd.exe. */
function ejecutableClaude(): string {
  if (args.cli) return args.cli;
  const npm = process.env.APPDATA && path.join(process.env.APPDATA, "npm", "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe");
  return npm && fs.existsSync(npm) ? npm : "claude";
}

/** Carpeta vacía desde la que corre Claude Code, para que no tome contexto de ningún proyecto. */
const carpetaCli = proveedor === "claude-cli" ? fs.mkdtempSync(path.join(os.tmpdir(), "benchmark-claude-")) : "";

/** Lo que devuelve `claude -p --output-format json` y usa el script. */
interface ResultadoCli {
  is_error?: boolean;
  result?: string;
  structured_output?: unknown;
  terminal_reason?: string;
  api_error_status?: number | null;
  stop_reason?: string | null;
  duration_ms?: number;
  duration_api_ms?: number;
  num_turns?: number;
  modelUsage?: Record<string, unknown>;
  usage?: {
    input_tokens?: number;
    cache_creation_input_tokens?: number;
    cache_read_input_tokens?: number;
    output_tokens?: number;
    output_tokens_details?: { thinking_tokens?: number };
  };
}

function ejecutarCli(argumentos: string[], entrada: string): Promise<string> {
  return new Promise((resolver, rechazar) => {
    // Sin las variables CLAUDE_* del entorno (por ejemplo, CLAUDE_EFFORT de una sesión de Claude Code que lance el script).
    const entorno = Object.fromEntries(Object.entries(process.env).filter(([nombre]) => !/^CLAUDE_/i.test(nombre)));
    const hijo = spawn(ejecutableClaude(), argumentos, { cwd: carpetaCli, windowsHide: true, env: entorno });
    let salidaEstandar = "";
    let errores = "";
    const reloj = setTimeout(() => hijo.kill(), tiempoEspera);
    hijo.stdout.on("data", (d) => (salidaEstandar += d));
    hijo.stderr.on("data", (d) => (errores += d));
    hijo.on("error", (e) => {
      clearTimeout(reloj);
      rechazar(new ErrorCli(`No se pudo ejecutar Claude Code: ${e.message}`, null));
    });
    hijo.on("close", (codigo) => {
      clearTimeout(reloj);
      if (salidaEstandar.trim()) resolver(salidaEstandar);
      else rechazar(new ErrorCli(`Claude Code terminó con código ${codigo}: ${errores.trim() || "sin salida"}`, null));
    });
    hijo.stdin.end(entrada);
  });
}

async function llamarClaudeCli(sistema: string, mensaje: string, esquema: Record<string, unknown>): Promise<Llamada> {
  const archivoSistema = path.join(carpetaCli, "sistema.txt");
  fs.writeFileSync(archivoSistema, sistema);
  const salidaCli = await ejecutarCli(
    [
      "-p",
      ...["--model", modelo],
      ...["--system-prompt-file", archivoSistema],
      ...["--tools", ""],
      "--safe-mode",
      "--no-session-persistence",
      ...["--output-format", "json"],
      ...(conEsquema ? ["--json-schema", JSON.stringify(esquema)] : []),
      ...["--effort", esfuerzo!],
    ],
    mensaje,
  );

  let r: ResultadoCli;
  try {
    r = JSON.parse(salidaCli) as ResultadoCli;
  } catch {
    throw new ErrorCli(`Claude Code no devolvió JSON: ${salidaCli.slice(0, 300)}`, null);
  }
  if (r.is_error) throw new ErrorCli(String(r.result ?? r.terminal_reason ?? "error de Claude Code"), typeof r.api_error_status === "number" ? r.api_error_status : null);
  // Con --json-schema la respuesta validada llega en structured_output; sin esquema, en result.
  const texto = r.structured_output != null ? JSON.stringify(r.structured_output) : String(r.result ?? "");
  const uso = r.usage ?? {};
  const entrada = (uso.input_tokens ?? 0) + (uso.cache_creation_input_tokens ?? 0) + (uso.cache_read_input_tokens ?? 0);
  return {
    texto,
    modeloRespuesta: Object.keys(r.modelUsage ?? {}).join(", ") || null,
    tokensEntrada: entrada || null,
    tokensSalida: uso.output_tokens ?? null,
    fin: r.stop_reason ?? null,
    cortada: r.stop_reason === "max_tokens",
    razonamiento: null,
    tiempos: {
      duracionMs: r.duration_ms ?? null,
      duracionApiMs: r.duration_api_ms ?? null,
      turnos: r.num_turns ?? null,
      tokensRazonamiento: uso.output_tokens_details?.thinking_tokens ?? null,
    },
  };
}

const llamar = proveedor === "anthropic" ? llamarAnthropic : proveedor === "claude-cli" ? llamarClaudeCli : llamarCompatible;

/** Error del proveedor sin datos sensibles: estado HTTP y mensaje (los SDK no incluyen la clave en él). */
function describirError(error: unknown): { estado: number | null; mensaje: string } {
  const estado =
    error instanceof OpenAI.APIError || error instanceof Anthropic.APIError ? (error.status ?? null) : error instanceof ErrorCli ? error.estado : null;
  const mensaje = error instanceof Error ? error.message : String(error);
  return { estado, mensaje: mensaje.replaceAll(clave, "***").slice(0, 500) };
}

const segundos = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const esperar = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));

/** Estados que hablan del servicio y no del modelo: saturación, límite de peticiones o caída momentánea. */
const TRANSITORIOS = new Set([429, 500, 502, 503, 504, 529]);

/** Espera que pide el proveedor ("retry in 4.1s", "664ms", "22h48m22s"), en milisegundos, o null si no pide una. */
function esperaPedida(mensaje: string): number | null {
  const pedido = /retry in ((?:[\d.]+\s*(?:ms|h|m|s)\s*)+)/i.exec(mensaje);
  if (!pedido) return null;
  const factor: Record<string, number> = { ms: 1, s: 1000, m: 60_000, h: 3_600_000 };
  let total = 0;
  for (const [, valor, unidad] of pedido[1]!.matchAll(/([\d.]+)\s*(ms|h|m|s)/gi)) total += Number(valor) * factor[unidad!.toLowerCase()]!;
  return Math.ceil(total);
}

/** Una cuota diaria agotada no se recupera esperando unos minutos: no tiene sentido reintentar. */
const MAXIMA_ESPERA_MS = 5 * 60_000;
const esCuotaAgotada = (mensaje: string) => /per ?day|PerDay|daily/i.test(mensaje) || (esperaPedida(mensaje) ?? 0) > MAXIMA_ESPERA_MS;

/** Espera antes del reintento n (desde 0): la que pide el proveedor, o una que crece hasta dos minutos. */
function esperaAntesDe(n: number, mensaje: string): number {
  const pedida = esperaPedida(mensaje);
  return pedida !== null ? pedida + 1000 : Math.min(15_000 * 2 ** n, 120_000);
}

// ---------------------------------------------------------------------------
// Resultados

interface Fila {
  fecha: string;
  etiqueta: string;
  proveedor: Proveedor;
  modelo: string;
  url: string;
  versionPrompt: string;
  esquema: boolean;
  /** Nivel de esfuerzo pedido (solo claude-cli). */
  esfuerzo?: string;
  caso: string;
  nivel: string;
  control: boolean;
  repeticion: number;
  duracionMs: number;
  error?: { estado: number | null; mensaje: string };
  /** Intentos fallidos por saturación o límite de peticiones antes de esta fila. */
  reintentos?: number;
  modeloRespuesta?: string | null;
  tokensEntrada?: number | null;
  tokensSalida?: number | null;
  /** Tokens de salida por segundo de reloj, contando la espera de red y la lectura del prompt. */
  tokensPorSegundo?: number | null;
  fin?: string | null;
  cortada?: boolean;
  /** El texto completo es JSON, sin bloques de código ni texto alrededor. */
  jsonEstricto?: boolean;
  /** La plataforma habría aceptado la respuesta (interpretarRespuesta no la rechaza). */
  formatoValido?: boolean;
  /** Observaciones válidas por tipo, después de la interpretación. */
  observaciones?: Record<string, number>;
  /** Observaciones que la plataforma habría descartado por nombrar elementos que solo están en la referencia. */
  descartadas?: number;
  texto?: string;
  razonamiento?: string | null;
  tiempos?: Record<string, unknown> | null;
}

const claveFila = (f: Pick<Fila, "etiqueta" | "versionPrompt" | "caso" | "repeticion">) => `${f.etiqueta}|${f.versionPrompt}|${f.caso}|${f.repeticion}`;

function leerHechas(archivo: string): Set<string> {
  if (!fs.existsSync(archivo)) return new Set();
  const hechas = new Set<string>();
  for (const linea of fs.readFileSync(archivo, "utf8").split("\n")) {
    if (!linea.trim()) continue;
    try {
      const fila = JSON.parse(linea) as Fila;
      if (!fila.error) hechas.add(claveFila(fila));
    } catch {
      /* una línea cortada por una interrupción no cuenta como hecha */
    }
  }
  return hechas;
}

async function medir(caso: CasoBenchmark, repeticion: number): Promise<Fila> {
  const { referencia, solucion, solicitud, descripcion } = solicitudDe(caso);
  const base: Fila = {
    fecha: new Date().toISOString(),
    etiqueta,
    proveedor,
    modelo,
    url: urlBase,
    versionPrompt: VERSION_PROMPT,
    esquema: conEsquema,
    ...(esfuerzo ? { esfuerzo } : {}),
    caso: caso.id,
    nivel: caso.nivel,
    control: caso.errores.length === 0,
    repeticion,
    duracionMs: 0,
  };
  let llamada: Llamada | null = null;
  let inicio = 0;
  let reintentos = 0;
  while (!llamada) {
    inicio = performance.now();
    try {
      llamada = await llamar(solicitud.sistema, solicitud.mensaje, solicitud.esquema!.schema, solicitud.maxTokens);
    } catch (error) {
      const fallo = describirError(error);
      const transitorio = fallo.estado !== null && TRANSITORIOS.has(fallo.estado) && !esCuotaAgotada(fallo.mensaje);
      if (!transitorio || reintentos >= maxReintentos) {
        return { ...base, duracionMs: Math.round(performance.now() - inicio), reintentos, error: fallo };
      }
      const ms = esperaAntesDe(reintentos, fallo.mensaje);
      process.stdout.write(`(${fallo.estado}, espera ${segundos(ms)}) `);
      await esperar(ms);
      reintentos++;
    }
  }
  const duracionMs = Math.round(performance.now() - inicio);

  let formatoValido = false;
  let observaciones: Record<string, number> = {};
  let descartadas = 0;
  try {
    const interpretacion = interpretarRespuesta(llamada.texto, {
      aReal: descripcion.aReal,
      solucion,
      prohibidas: palabrasSoloDeReferencia(referencia, caso.minimundo, solucion),
    });
    formatoValido = true;
    descartadas = interpretacion.descartadas;
    for (const o of interpretacion.observaciones) observaciones[o.tipo] = (observaciones[o.tipo] ?? 0) + 1;
  } catch {
    observaciones = {};
  }
  let jsonEstricto = false;
  try {
    JSON.parse(llamada.texto);
    jsonEstricto = true;
  } catch {
    jsonEstricto = false;
  }

  return {
    ...base,
    duracionMs,
    reintentos,
    modeloRespuesta: llamada.modeloRespuesta,
    tokensEntrada: llamada.tokensEntrada,
    tokensSalida: llamada.tokensSalida,
    tokensPorSegundo: llamada.tokensSalida ? Math.round((llamada.tokensSalida / (duracionMs / 1000)) * 10) / 10 : null,
    fin: llamada.fin,
    cortada: llamada.cortada,
    jsonEstricto,
    formatoValido,
    observaciones,
    descartadas,
    texto: llamada.texto,
    razonamiento: llamada.razonamiento,
    tiempos: llamada.tiempos,
  };
}

// ---------------------------------------------------------------------------

// npm corre el script dentro de server/: una ruta relativa se toma desde donde se escribió el comando (INIT_CWD).
const salida = path.resolve(process.env.INIT_CWD ?? process.cwd(), args.salida);

async function principal() {
  fs.mkdirSync(path.dirname(salida), { recursive: true });
  const hechas = leerHechas(salida);
  const pendientes = casos.flatMap((caso) =>
    Array.from({ length: repeticiones }, (_, i) => ({ caso, repeticion: i + 1 })).filter(
      ({ caso, repeticion }) => !hechas.has(claveFila({ etiqueta, versionPrompt: VERSION_PROMPT, caso: caso.id, repeticion })),
    ),
  );

  console.log(`Modelo ${modelo} (${proveedor}, ${urlBase}) como «${etiqueta}»${esfuerzo ? `, esfuerzo ${esfuerzo}` : ""}, prompt ${VERSION_PROMPT}, ${conEsquema ? "con" : "sin"} esquema.`);
  console.log(`${pendientes.length} llamadas pendientes de ${casos.length * repeticiones}. Resultados en ${salida}.`);
  if (!pendientes.length) return;

  if (calentar) {
    // La primera llamada carga el modelo en memoria: no se cuenta.
    process.stdout.write("Calentamiento... ");
    const fila = await medir(pendientes[0]!.caso, 0);
    console.log(fila.error ? `falló (${fila.error.mensaje}).` : `listo en ${segundos(fila.duracionMs)}.`);
    if (fila.error) {
      console.error("Sin calentamiento no tiene sentido medir: revisa la URL, el modelo y la clave.");
      process.exit(1);
    }
  }

  let errores = 0;
  for (const [i, { caso, repeticion }] of pendientes.entries()) {
    if (i > 0 && pausaMs) await esperar(pausaMs);
    process.stdout.write(`[${i + 1}/${pendientes.length}] ${caso.id} #${repeticion}: `);
    const fila = await medir(caso, repeticion);
    fs.appendFileSync(salida, `${JSON.stringify(fila)}\n`);
    if (fila.error) {
      errores++;
      console.log(`error${fila.error.estado ? ` ${fila.error.estado}` : ""} en ${segundos(fila.duracionMs)}: ${fila.error.mensaje}`);
      if (fila.error.estado !== null && TRANSITORIOS.has(fila.error.estado)) {
        if (esCuotaAgotada(fila.error.mensaje)) console.log("La cuota del proveedor se agotó por un buen rato (por ejemplo, la diaria).");
        // Si el servicio sigue saturado o sin cuota después de los reintentos, las siguientes llamadas fallarían igual.
        console.log("El proveedor sigue sin responder: se detiene aquí. Vuelve a ejecutarlo más tarde para seguir.");
        break;
      }
    } else {
      const obs = Object.entries(fila.observaciones ?? {}).map(([t, n]) => `${n} ${t}`).join(", ") || "sin observaciones";
      const tps = fila.tokensPorSegundo ? `, ${fila.tokensPorSegundo} tok/s` : "";
      console.log(`${segundos(fila.duracionMs)}${tps}, ${fila.formatoValido ? obs : "formato inválido"}${fila.cortada ? ", cortada" : ""}`);
    }
  }
  console.log(errores ? `Terminó con ${errores} errores: vuelve a ejecutarlo para reintentarlos.` : "Terminó sin errores.");
}

principal().catch((error) => {
  console.error(error);
  process.exit(1);
});
