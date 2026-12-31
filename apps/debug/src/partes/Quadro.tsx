import type { ReactNode } from 'react';
import e from './Quadro.module.css';

export function Quadro(p: {
  titulo: string;
  nota?: ReactNode;
  acoes?: ReactNode;
  children: ReactNode;
  corpo?: string | undefined;
}) {
  return (
    <section className={e.quadro} aria-label={p.titulo}>
      <header className={e.topo}>
        <h2>{p.titulo}</h2>
        {p.nota && <span className={e.nota}>{p.nota}</span>}
        {p.acoes && <div className={e.acoes}>{p.acoes}</div>}
      </header>
      <div className={`${e.corpo} ${p.corpo ?? ''}`}>{p.children}</div>
    </section>
  );
}

const NOMES = ['ausente', 'muito baixa', 'baixa', 'média', 'alta', 'muito alta'];

/** Cinco marcas de prumo. `extra` é o que vem de fora: hachurado. */
export function Prumo(p: { nivel: number; extra?: number; cor?: string; invertido?: boolean }) {
  const total = Math.max(p.nivel, p.extra ?? 0);
  return (
    <span
      className={`${e.prumo} ${p.invertido ? e.invertido : ''}`}
      style={p.cor ? ({ '--cor': p.cor } as React.CSSProperties) : undefined}
      role="img"
      aria-label={NOMES[total]}
      title={NOMES[total]}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <i key={n} className={n <= p.nivel ? e.cheia : n <= total ? e.extra : ''} />
      ))}
    </span>
  );
}

export const Vazio = ({ children }: { children: ReactNode }) => (
  <p className={e.vazio}>{children}</p>
);
