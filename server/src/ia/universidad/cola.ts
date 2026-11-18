import { ErrorIA } from "../errores.js";

interface Turno {
  dar: () => void;
}

/**
 * Turnos para el modelo de la universidad. Es un solo equipo con una GPU que
 * comparten todos los que no conectaron una cuenta propia: si recibe más
 * solicitudes de las que puede atender a la vez, todas se vuelven lentas y
 * terminan por agotar el tiempo de espera. Por eso se atiende un número fijo
 * a la vez y las demás esperan su turno en orden de llegada, con un tope de
 * cuántas esperan y de cuánto. Pasado cualquiera de los dos, la solicitud se
 * rechaza con un motivo propio para que el estudiante sepa que es la carga
 * del equipo y no un problema de su diagrama.
 */
export class Cola {
  private activas = 0;
  private readonly espera: Turno[] = [];

  constructor(
    private readonly simultaneas: number,
    private readonly enEspera: number,
    private readonly esperaMs: number,
  ) {}

  /** Cuántas se atienden y cuántas esperan, para el registro y las pruebas. */
  get carga() {
    return { activas: this.activas, enEspera: this.espera.length };
  }

  async ejecutar<T>(llamada: () => Promise<T>, senal?: AbortSignal): Promise<T> {
    await this.turno(senal);
    try {
      return await llamada();
    } finally {
      this.liberar();
    }
  }

  private turno(senal?: AbortSignal): Promise<void> {
    if (senal?.aborted) return Promise.reject(new ErrorIA("cancelada"));
    if (this.activas < this.simultaneas) {
      this.activas++;
      return Promise.resolve();
    }
    if (this.espera.length >= this.enEspera) return Promise.reject(new ErrorIA("universidad-ocupada"));
    return new Promise<void>((resolver, rechazar) => {
      const salir = (error: ErrorIA) => {
        const i = this.espera.indexOf(turno);
        if (i >= 0) this.espera.splice(i, 1);
        clearTimeout(plazo);
        senal?.removeEventListener("abort", cancelar);
        rechazar(error);
      };
      const cancelar = () => salir(new ErrorIA("cancelada"));
      const plazo = setTimeout(() => salir(new ErrorIA("universidad-ocupada")), this.esperaMs);
      const turno: Turno = {
        dar: () => {
          clearTimeout(plazo);
          senal?.removeEventListener("abort", cancelar);
          resolver();
        },
      };
      senal?.addEventListener("abort", cancelar, { once: true });
      this.espera.push(turno);
    });
  }

  /** El lugar que se libera pasa directo al siguiente que espera, sin dejar que otro se adelante. */
  private liberar() {
    const siguiente = this.espera.shift();
    if (siguiente) siguiente.dar();
    else this.activas--;
  }
}
