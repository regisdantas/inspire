import { useState } from 'react';
import {
  ATRIBUTOS_TEMPERAMENTO,
  NOMES_TEMPERAMENTO,
  type ResumoMapa,
  type Temperamento,
} from '@inspire/contratos';
import { novela } from '../app.ts';
import { Folha } from './Folha.tsx';
import e from './NovoJogo.module.css';

const PESOS = ['baixo', 'médio', 'alto'];
const MEDIO = Object.fromEntries(ATRIBUTOS_TEMPERAMENTO.map((a) => [a, 2])) as Temperamento;

export function NovoJogo({ mapa, aoVoltar }: { mapa: ResumoMapa; aoVoltar(): void }) {
  const [escolhida, setEscolhida] = useState(mapa.versoes[0]!.id);
  const [medidas, setMedidas] = useState(MEDIO);
  const versao = mapa.versoes.find((v) => v.id === escolhida);
  const temperamento = versao?.temperamento ?? medidas;
  const opcoes = [
    ...mapa.versoes,
    { id: 'customizada', nome: 'Customizada', descricao: 'Você escolhe cada traço.' },
  ];
  return (
    <Folha titulo={`Quem é ${mapa.protagonista} desta vez?`} aoVoltar={aoVoltar}>
      <div className={e.versoes} role="radiogroup" aria-label="Temperamento">
        {opcoes.map((v) => (
          <button
            key={v.id}
            role="radio"
            aria-checked={v.id === escolhida}
            onClick={() => setEscolhida(v.id)}
          >
            <strong>{v.nome}</strong>
            <span>{v.descricao}</span>
          </button>
        ))}
      </div>
      <ul className={e.tracos}>
        {ATRIBUTOS_TEMPERAMENTO.map((a) => (
          <li key={a}>
            <span id={`traco-${a}`}>{NOMES_TEMPERAMENTO[a]}</span>
            <div
              role={versao ? 'img' : 'radiogroup'}
              aria-labelledby={`traco-${a}`}
              className={e.peso}
            >
              {PESOS.map((nome, i) =>
                versao ? (
                  <i key={nome} data-cheio={i < temperamento[a]} />
                ) : (
                  <button
                    key={nome}
                    role="radio"
                    aria-checked={medidas[a] === i + 1}
                    aria-label={nome}
                    data-cheio={i < medidas[a]}
                    onClick={() => setMedidas({ ...medidas, [a]: i + 1 })}
                  />
                ),
              )}
            </div>
            <em>{PESOS[temperamento[a] - 1]}</em>
          </li>
        ))}
      </ul>
      <button
        className={e.criar}
        onClick={() =>
          void novela.criar(mapa.id, versao ? { versao: versao.id } : { customizada: medidas })
        }
      >
        Abrir a história
      </button>
    </Folha>
  );
}
