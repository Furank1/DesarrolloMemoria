import { config } from "./config.js";

export interface Mensaje {
  para: string;
  asunto: string;
  texto: string;
}

/**
 * Envío de correo simulado: imprime el mensaje en la consola del servidor.
 * Es el único punto que cambia al incorporar el envío real con Nodemailer en
 * el despliegue (Iteración 5). Las pruebas lo espían para leer el enlace.
 */
export const correo = {
  enviar(mensaje: Mensaje): void {
    if (config.esPrueba) return;
    console.log(`\n[correo] Para: ${mensaje.para}\n[correo] Asunto: ${mensaje.asunto}\n${mensaje.texto}\n`);
  },
};
