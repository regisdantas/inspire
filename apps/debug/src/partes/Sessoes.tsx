import { useState } from 'react';
import { ATRIBUTOS_TEMPERAMENTO, NOMES_TEMPERAMENTO, type Temperamento } from '@inspire/contratos';
import { novela, usarNovela } from '../app.ts';
import { Vazio } from './Quadro.tsx';
import e from './Sessoes.module.css';

const PESOS = ['', 'baixo', 'médio', 'alto'];
const MEDIO = Object.fromEntries(ATRIBUTOS_TEMPERAMENTO.map((a) => [a, 2])) as Temperamento;

export function Sessoes() {
  const mapa = usarNovela((s) => s.mapas[0]);
  const sessoes = usarNovela((s) => s.sessoes);
  const ligacao = usarNovela((s) => s.ligacao);
  const [escolhida, setEscolhida] = useState('cautelosa');
  const [medidas, setMedidas] = useState(MEDIO);
  const [uuid, setUuid] = useState('');
  if (!mapa) {
    return (
      <main className={e.tela}>
        <Vazio>
          {ligacao === 'aberta' ? 'Lendo os mapas…' : 'O servidor não está no ar. Rode "pnpm dev".'}
        </Vazio>
      </main>
    );
  }
  const versao = mapa.versoes.find((v) => v.id === escolhida);
  const criar = () =>
    novela.criar(mapa.id, versao ? { versao: versao.id } : { customizada: medidas });
  return (
    <main className={e.tela}>
      <section className={e.nova}>
        <h2>Nova sessão</h2>
        <div className={e.versoes} role="radiogroup" aria-label="Temperamento">
          {[
            ...mapa.versoes,
            { id: 'customizada', nome: 'Customizada', descricao: 'Escolha cada traço.' },
          ].map((v) => (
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
        <ul className={e.medidas}>
          {ATRIBUTOS_TEMPERAMENTO.map((a) => (
            <li key={a}>
              <label htmlFor={`t-${a}`}>{NOMES_TEMPERAMENTO[a]}</label>
              {versao ? (
                <b data-peso={versao.temperamento[a]}>{PESOS[versao.temperamento[a]]}</b>
              ) : (
                <select
                  id={`t-${a}`}
                  value={medidas[a]}
                  onChange={(ev) => setMedidas({ ...medidas, [a]: Number(ev.target.value) })}
                >
                  {[1, 2, 3].map((n) => (
                    <option key={n} value={n}>
                      {PESOS[n]}
                    </option>
                  ))}
                </select>
              )}
            </li>
          ))}
        </ul>
        <button className={e.criar} onClick={() => void criar()}>
          Começar com a {versao?.nome ?? 'Customizada'}
        </button>
      </section>
      <section className={e.lista}>
        <h2>Sessões</h2>
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            void novela.abrirPorId(uuid.trim());
          }}
        >
          <input
            aria-label="UUID da sessão ou do ponto salvo"
            placeholder="Colar um UUID"
            value={uuid}
            onChange={(ev) => setUuid(ev.target.value)}
          />
          <button disabled={!uuid.trim()}>Abrir</button>
        </form>
        {!sessoes.length && <Vazio>Nenhuma sessão ainda.</Vazio>}
        <ul>
          {sessoes.map((s) => (
            <li key={s.id}>
              <div>
                <strong>
                  {s.temperamento} · {s.cena}, {s.hora}
                </strong>
                <small>
                  batida {s.tick} · {s.situacao}
                  {!s.continuavel &&
                    s.situacao !== 'encerrada' &&
                    ' · o mapa mudou, só rever'} ·{' '}
                  {new Date(s.atualizada_em).toLocaleString('pt-BR')}
                </small>
                <code>{s.id}</code>
                {s.salvamentos.map((p) => (
                  <button key={p.id} onClick={() => void novela.carregarPonto(p.id)}>
                    Carregar “{p.nome}”, batida {p.tick}
                  </button>
                ))}
              </div>
              <button onClick={() => void novela.abrirSessao(s.id)}>Abrir</button>
              <button onClick={() => void novela.reiniciar(s.id)}>Reiniciar</button>
              <button
                onClick={() => {
                  if (confirm('Excluir esta sessão e os pontos salvos dela?')) {
                    void novela.excluir(s.id);
                  }
                }}
              >
                Excluir
              </button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
