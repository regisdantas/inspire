/** Relógio da história em minutos. Antes do meio-dia já é o dia seguinte da noite. */
export function minutosDe(hora: string, inicio: string): number {
  const bruto = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const m = bruto(hora);
  return m < bruto(inicio) ? m + 1440 : m;
}

export function horaDe(minutos: number): string {
  const m = ((Math.round(minutos) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
