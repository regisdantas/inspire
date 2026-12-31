import { useEffect, useRef, useState } from 'react';
import { DADOS_EMOCAO, EMOCOES, type Emocao } from '@inspire/contratos';
import { novela, usarNovela } from '../app.ts';
import e from './Roda.module.css';

const NIVEIS = ['muito baixa', 'baixa', 'média', 'alta', 'muito alta'];
const PASSO = 360 / EMOCOES.length;
const FORA = 118;
const DENTRO = 52;
const ANEL = 2 * Math.PI * 128;

const ponto = (raio: number, graus: number): [number, number] => [
  Math.sin((graus * Math.PI) / 180) * raio,
  -Math.cos((graus * Math.PI) / 180) * raio,
];
function petala(i: number): string {
  const [a, b] = [i * PASSO - PASSO / 2 + 0.9, i * PASSO + PASSO / 2 - 0.9];
  const p = (r: number, g: number) =>
    ponto(r, g)
      .map((n) => n.toFixed(2))
      .join(' ');
  return `M${p(DENTRO, a)} L${p(FORA, a)} A${FORA} ${FORA} 0 0 1 ${p(FORA, b)} L${p(DENTRO, b)} A${DENTRO} ${DENTRO} 0 0 0 ${p(DENTRO, a)}Z`;
}

/** Rosa dos ventos das emoções: cada uma fica de frente para a sua oposta. */
export function Roda() {
  const [i, setI] = useState(0);
  const [nivel, setNivel] = useState(3);
  const grupo = useRef<SVGGElement>(null);
  const revendo = usarNovela((s) => s.revendo);
  const livre_em = usarNovela((s) => s.livre_em);
  const total = usarNovela((s) => s.cooldown_ms);
  const enviada = usarNovela((s) => s.ultima_inspiracao);
  const falta = usarContagem(livre_em);
  const emocao = EMOCOES[i]!;
  const { cor, nome } = DADOS_EMOCAO[emocao];
  const enviar = () => novela.inspirar(emocao, nivel);

  useEffect(() => {
    const tecla = (ev: KeyboardEvent) => {
      if (ev.target instanceof HTMLElement && ev.target.closest('input, textarea, select')) return;
      if (ev.key === 'i') grupo.current?.querySelector<SVGElement>('[aria-checked=true]')?.focus();
      if (/^[1-5]$/.test(ev.key)) setNivel(Number(ev.key));
    };
    addEventListener('keydown', tecla);
    return () => removeEventListener('keydown', tecla);
  }, []);

  const girar = (para: number) => {
    const novo = (para + EMOCOES.length) % EMOCOES.length;
    setI(novo);
    grupo.current?.querySelectorAll<SVGElement>('[role=radio]')[novo]?.focus();
  };
  const teclar = (ev: React.KeyboardEvent) => {
    const acoes: Record<string, () => void> = {
      ArrowRight: () => girar(i + 1),
      ArrowLeft: () => girar(i - 1),
      ArrowUp: () => setNivel(Math.min(5, nivel + 1)),
      ArrowDown: () => setNivel(Math.max(1, nivel - 1)),
      Enter: enviar,
      ' ': enviar,
    };
    const acao = acoes[ev.key];
    if (!acao) return;
    ev.preventDefault();
    ev.stopPropagation();
    acao();
  };

  if (revendo) return null;
  return (
    <section
      className={e.roda}
      aria-label="Inspiração"
      data-comando
      style={{ '--cor': cor } as React.CSSProperties}
    >
      <div className={e.rosa}>
        <svg viewBox="-150 -150 300 300">
          <circle r="128" className={e.trilho} />
          <circle
            r="128"
            className={e.anel}
            strokeDasharray={ANEL}
            strokeDashoffset={ANEL * (falta / Math.max(1, total))}
            transform="rotate(-90)"
          />
          <g ref={grupo} role="radiogroup" aria-label="Emoção" onKeyDown={teclar}>
            {EMOCOES.map((x, n) => (
              <Petala key={x} emocao={x} n={n} escolhida={n === i} aoEscolher={() => setI(n)} />
            ))}
          </g>
          <polygon
            className={e.agulha}
            points="0,-50 6,-37 -6,-37"
            style={{ transform: `rotate(${i * PASSO}deg)` }}
          />
        </svg>
        <button
          className={e.enviar}
          disabled={falta > 0}
          onClick={enviar}
          aria-label={`Inspirar ${nome}, ${NIVEIS[nivel - 1]}`}
        >
          Inspirar
        </button>
        {enviada && (
          <i
            key={enviada.em}
            className={e.eco}
            style={{ '--cor': DADOS_EMOCAO[enviada.emocao].cor } as React.CSSProperties}
          />
        )}
      </div>
      <p className={e.escolha}>
        <b>{nome}</b> {NIVEIS[nivel - 1]}
      </p>
      <div role="radiogroup" aria-label="Intensidade" className={e.barra}>
        {NIVEIS.map((n, k) => (
          <button
            key={n}
            role="radio"
            aria-checked={nivel === k + 1}
            aria-label={n}
            title={n}
            data-cheio={k < nivel}
            onClick={() => setNivel(k + 1)}
          />
        ))}
      </div>
    </section>
  );
}

function Petala(p: { emocao: Emocao; n: number; escolhida: boolean; aoEscolher(): void }) {
  const { nome, cor } = DADOS_EMOCAO[p.emocao];
  const graus = p.n * PASSO;
  const [x, y] = ponto(86, graus);
  // O texto segue a pétala; na metade de baixo, vira para não ficar de cabeça para baixo.
  const giro = graus > 180 ? graus + 90 : graus - 90;
  return (
    <g
      role="radio"
      aria-checked={p.escolhida}
      aria-label={nome}
      tabIndex={p.escolhida ? 0 : -1}
      className={e.petala}
      onClick={p.aoEscolher}
    >
      <path d={petala(p.n)} fill={cor} />
      <text x={x} y={y} transform={`rotate(${giro} ${x} ${y})`}>
        {nome}
      </text>
    </g>
  );
}

/** Milissegundos que faltam para a roda liberar, quadro a quadro enquanto conta. */
function usarContagem(livre_em: number): number {
  const [agora, setAgora] = useState(() => performance.now());
  useEffect(() => {
    let pedido = 0;
    const contar = () => {
      setAgora(performance.now());
      if (performance.now() < livre_em) pedido = requestAnimationFrame(contar);
    };
    contar();
    return () => cancelAnimationFrame(pedido);
  }, [livre_em]);
  return Math.max(0, livre_em - agora);
}
