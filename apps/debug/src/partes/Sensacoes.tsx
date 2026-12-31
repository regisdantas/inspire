import { NOMES_SENSACAO } from '@inspire/contratos';
import { usarNovela } from '../app.ts';
import { Prumo, Quadro, Vazio } from './Quadro.tsx';
import e from './Sensacoes.module.css';

export function Sensacoes() {
  const retrato = usarNovela((s) => s.retrato);
  const heroi = usarNovela((s) => s.cenario?.protagonista);
  const eu = retrato?.personagens.find((p) => p.id === heroi);
  return (
    <Quadro
      titulo="Sensações"
      nota={
        eu && (
          <>
            Estranhamento <Prumo nivel={eu.estranhamento} cor="#d8a64a" />
          </>
        )
      }
    >
      {!eu?.sensacoes.length ? (
        <Vazio>Corpo quieto.</Vazio>
      ) : (
        <ul className={e.lista}>
          {eu.sensacoes.map((s) => (
            <li key={s.nome}>
              <span>{NOMES_SENSACAO[s.nome]}</span>
              <Prumo nivel={s.intensidade} cor="#9fb0ad" />
              <small>{s.causa ?? (eu.estranhamento >= 2 ? 'sem causa aparente' : '')}</small>
            </li>
          ))}
        </ul>
      )}
    </Quadro>
  );
}
