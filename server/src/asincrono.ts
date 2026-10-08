import type { NextFunction, Request, RequestHandler, Response } from "express";

/**
 * Envuelve un handler asíncrono para que sus errores lleguen al manejador de
 * errores. Express 4 no captura las promesas rechazadas por su cuenta.
 */
export function asincrono(fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
}
