import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { camposDeZod, type ErrorApi } from "@der/shared";

/** Error con código HTTP, para lanzar desde los servicios. */
export class ErrorHttp extends Error {
  constructor(
    public readonly estado: number,
    mensaje: string,
    public readonly campos?: Record<string, string>,
    /** Motivo del error, cuando el cliente necesita distinguirlo (por ejemplo, en las operaciones con IA). */
    public readonly codigo?: string,
  ) {
    super(mensaje);
  }
}

export const manejadorErrores: ErrorRequestHandler = (err, _req, res, _next) => {
  let cuerpo: ErrorApi;
  let estado: number;
  if (err instanceof ErrorHttp) {
    estado = err.estado;
    cuerpo = {
      error: err.message,
      ...(err.campos ? { campos: err.campos } : {}),
      ...(err.codigo ? { codigo: err.codigo } : {}),
    };
  } else if (err instanceof ZodError) {
    estado = 400;
    cuerpo = { error: "Los datos enviados no son válidos.", campos: camposDeZod(err) };
  } else if (err && typeof err === "object" && "type" in err && (err as { type?: string }).type === "entity.parse.failed") {
    estado = 400;
    cuerpo = { error: "El cuerpo de la petición no es JSON válido." };
  } else if (err && typeof err === "object" && "type" in err && (err as { type?: string }).type === "entity.too.large") {
    estado = 413;
    cuerpo = { error: "Lo que se envió supera el tamaño permitido." };
  } else {
    estado = 500;
    cuerpo = { error: "Ocurrió un error inesperado." };
    console.error(err);
  }
  res.status(estado).json(cuerpo);
};
