/** Regra 6.6: pedir o próximo tick o mais tarde possível, sem criar silêncio. */
export class Ritmo {
  private readonly calculos: number[] = [];
  private static readonly LEMBRADOS = 5;
  private static readonly FOLGA_MS = 1000;
  /** Antes da primeira medição, a estimativa da especificação. */
  private static readonly INICIAL_MS = 11_000;

  anotar(calculo_ms: number): void {
    this.calculos.push(calculo_ms);
    if (this.calculos.length > Ritmo.LEMBRADOS) this.calculos.shift();
  }

  get media_ms(): number {
    if (!this.calculos.length) return Ritmo.INICIAL_MS;
    return this.calculos.reduce((s, n) => s + n, 0) / this.calculos.length;
  }

  horaDePedir(restante_ms: number): boolean {
    return restante_ms <= this.media_ms + Ritmo.FOLGA_MS;
  }
}
