import { Children, useRef, type ReactNode } from 'react';
import { usarPreferencias } from '../preferencias.ts';
import e from './Faixas.module.css';

const MINIMO = 14;

/** Três faixas horizontais. As divisas aceitam mouse e setas. */
export function Faixas({ children }: { children: ReactNode }) {
  const { faixas, mudar } = usarPreferencias();
  const caixa = useRef<HTMLDivElement>(null);
  const mover = (i: 0 | 1, delta: number) => {
    const novas = [...faixas] as [number, number, number];
    const soma = novas[i]! + novas[i + 1]!;
    novas[i] = Math.min(soma - MINIMO, Math.max(MINIMO, novas[i]! + delta));
    novas[i + 1] = soma - novas[i]!;
    mudar({ faixas: novas });
  };
  const partes = Children.toArray(children);
  const divisa = (i: 0 | 1) => (
    <div
      key={`d${i}`}
      className={e.divisa}
      role="separator"
      aria-orientation="horizontal"
      aria-label={`Ajustar a altura da faixa ${i + 1}`}
      aria-valuenow={Math.round(faixas[i]!)}
      tabIndex={0}
      onKeyDown={(ev) => {
        if (ev.key === 'ArrowUp') mover(i, -2);
        if (ev.key === 'ArrowDown') mover(i, 2);
      }}
      onPointerDown={(ev) => ev.currentTarget.setPointerCapture(ev.pointerId)}
      onPointerMove={(ev) => {
        if (!ev.currentTarget.hasPointerCapture(ev.pointerId) || !caixa.current) return;
        mover(i, (ev.movementY / caixa.current.clientHeight) * 100);
      }}
    />
  );
  return (
    <div
      ref={caixa}
      className={e.faixas}
      style={{
        gridTemplateRows: `minmax(0, ${faixas[0]}fr) 9px minmax(0, ${faixas[1]}fr) 9px minmax(0, ${faixas[2]}fr)`,
      }}
    >
      {partes[0]}
      {divisa(0)}
      {partes[1]}
      {divisa(1)}
      {partes[2]}
    </div>
  );
}
