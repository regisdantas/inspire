import { useEffect, useState } from 'react';
import { DADOS_EMOCAO, EMOCOES, type Emocao } from '@inspire/contratos';
import { novela, usarNovela } from '../app.ts';
import { Quadro } from './Quadro.tsx';
import e from './Inspiracao.module.css';

const LUZ = EMOCOES.slice(0, 6);
const NIVEIS = ['muito baixa', 'baixa', 'média', 'alta', 'muito alta'];

export function Inspiracao() {
  const [emocao, setEmocao] = useState<Emocao>('coragem');
  const [nivel, setNivel] = useState(3);
  const livre_em = usarNovela((s) => s.livre_em);
  const ultima = usarNovela((s) => s.ultima_inspiracao);
  const ativas = usarNovela((s) => s.retrato?.mundo.inspiracoes);
  const fim = usarNovela((s) => Boolean(s.desfecho) || s.revendo);
  const falta = usarContagem(livre_em);
  return (
    <Quadro
      titulo="Inspiração"
      nota={
        ultima
          ? `enviada: ${DADOS_EMOCAO[ultima.emocao].nome.toLowerCase()} ${NIVEIS[ultima.intensidade - 1]}`
          : 'só inclina, não obriga'
      }
    >
      <div className={e.grade} role="radiogroup" aria-label="Emoção">
        {LUZ.flatMap((luz) => [DADOS_EMOCAO[luz].oposta, luz]).map((x) => (
          <button
            key={x}
            role="radio"
            aria-checked={x === emocao}
            style={{ '--cor': DADOS_EMOCAO[x].cor } as React.CSSProperties}
            className={x === emocao ? e.escolhida : ''}
            onClick={() => setEmocao(x)}
          >
            {DADOS_EMOCAO[x].nome}
            {ativas?.some((a) => a.emocao === x) && <i title="em efeito agora" />}
          </button>
        ))}
      </div>
      <div className={e.envio} style={{ '--cor': DADOS_EMOCAO[emocao].cor } as React.CSSProperties}>
        <div role="radiogroup" aria-label="Intensidade" className={e.niveis}>
          {NIVEIS.map((nome, i) => (
            <button
              key={nome}
              role="radio"
              aria-checked={nivel === i + 1}
              aria-label={nome}
              title={nome}
              className={i < nivel ? e.cheio : ''}
              onClick={() => setNivel(i + 1)}
            />
          ))}
        </div>
        <button
          className={e.enviar}
          disabled={falta > 0 || fim}
          onClick={() => novela.inspirar(emocao, nivel)}
        >
          {falta > 0 ? `Inspirar em ${(falta / 1000).toFixed(1)} s` : 'Inspirar'}
        </button>
      </div>
    </Quadro>
  );
}

/** Milissegundos que faltam para a roda liberar. */
function usarContagem(livre_em: number): number {
  const [agora, setAgora] = useState(() => performance.now());
  useEffect(() => {
    if (performance.now() >= livre_em) return;
    const relogio = setInterval(() => {
      setAgora(performance.now());
      if (performance.now() >= livre_em) clearInterval(relogio);
    }, 100);
    return () => clearInterval(relogio);
  }, [livre_em]);
  return Math.max(0, livre_em - Math.max(agora, livre_em - 60_000));
}
