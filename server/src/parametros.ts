import { z } from "zod";
import { ErrorHttp } from "./errores.js";

const Id = z.coerce.number().int().positive();

/**
 * Identificador numérico de un parámetro de ruta. Uno mal formado responde
 * como un recurso inexistente (404), con el mensaje del módulo, igual que un
 * id que no existe o que es de otra persona.
 */
export function idDeRuta(valor: string | undefined, mensaje: string): number {
  const id = Id.safeParse(valor);
  if (!id.success) throw new ErrorHttp(404, mensaje);
  return id.data;
}
