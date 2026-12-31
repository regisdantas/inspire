import type { Desfecho } from '@inspire/contratos';
import { novela, usarNovela } from '../app.ts';
import e from './Fim.module.css';

export function Fim({ desfecho }: { desfecho: Desfecho }) {
  const sessao = usarNovela((s) => s.sessao);
  const nome = usarNovela(
    (s) => s.cenario?.personagens.find((p) => p.id === s.cenario?.protagonista)?.nome ?? '',
  );
  return (
    <section className={e.fim} aria-labelledby="fim">
      <div className={e.papel}>
        <p className={e.rotulo}>Fim do episódio</p>
        <h1 id="fim">{desfecho.titulo}</h1>
        <div className={e.colunas}>
          <Lista titulo="Escolhas que decidiram" itens={desfecho.escolhas} />
          <Lista titulo={`O que ${nome} aprendeu`} itens={desfecho.aprendeu} />
          {desfecho.crencas.length > 0 && (
            <div>
              <h2>No que ela acreditava</h2>
              <ul>
                {desfecho.crencas.map((c) => (
                  <li key={c.antes}>
                    <s>{c.antes}</s>
                    {c.depois ?? 'Já não acredita nisso.'}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <nav aria-label="Depois do fim">
          <button onClick={() => void novela.rever()}>Rever</button>
          {sessao && <button onClick={() => void novela.reiniciar(sessao.id)}>Reiniciar</button>}
          <button onClick={() => novela.sair()}>Sair para o menu</button>
        </nav>
      </div>
    </section>
  );
}

function Lista({ titulo, itens }: { titulo: string; itens: readonly string[] }) {
  if (!itens.length) return null;
  return (
    <div>
      <h2>{titulo}</h2>
      <ul>
        {itens.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </div>
  );
}
