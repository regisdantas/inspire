import type { TabelaDecisao } from '@inspire/contratos';
import e from './TabelaDePesos.module.css';

const TIPOS: Record<string, string> = {
  impulso: 'Impulso',
  observar_fora: 'Observar fora',
  observar_dentro: 'Observar dentro',
  refletir: 'Refletir',
};
const n = (x: number) => x.toFixed(2).replace('.', ',');

/** A conta inteira da escolha: fatores, chances e onde caiu o sorteio. */
export function TabelaDePesos({ tabela }: { tabela: TabelaDecisao }) {
  return (
    <div className={e.caixa}>
      <div className={e.regua} aria-hidden="true">
        {tabela.opcoes.map((o, i) =>
          o.chance > 0 ? (
            <i
              key={i}
              className={i === tabela.escolhida ? e.sorteada : ''}
              style={{ width: `${o.chance * 100}%` }}
            />
          ) : null,
        )}
        <b style={{ left: `${tabela.sorteio * 100}%` }} />
      </div>
      <table>
        <thead>
          <tr>
            <th>Reação</th>
            <th>Coerência ^ {n(tabela.racionalidade)}</th>
            <th>Temperamento</th>
            <th>Instinto</th>
            <th>Repetição</th>
            <th>Peso</th>
            <th>Chance</th>
          </tr>
        </thead>
        <tbody>
          {tabela.opcoes.map((o, i) => (
            <tr
              key={i}
              className={i === tabela.escolhida ? e.escolhida : o.descartada_por ? e.fora : ''}
            >
              <td>
                <strong>
                  {TIPOS[o.tipo] ?? o.tipo}, {o.acao}
                  {o.alvo && ` → ${o.alvo}`}
                </strong>
                <span>{o.texto}</span>
                {o.fala && <q>{o.fala}</q>}
                {o.descartada_por ? (
                  <small>Descartada: {o.descartada_por}</small>
                ) : (
                  <small>Por causa de: {o.motivos.map((m) => m.texto).join(' · ')}</small>
                )}
              </td>
              <td>
                {o.coerencia} ({n(o.fatores.coerencia)})
              </td>
              <td>{n(o.fatores.temperamento)}</td>
              <td>{n(o.fatores.instinto)}</td>
              <td>{n(o.fatores.repeticao)}</td>
              <td>{n(o.peso)}</td>
              <td>{Math.round(o.chance * 100)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>Sorteio: {n(tabela.sorteio)}</p>
    </div>
  );
}
