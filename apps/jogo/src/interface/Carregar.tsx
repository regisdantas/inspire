import { useState } from 'react';
import type { ResumoSessao } from '@inspire/contratos';
import { novela, usarNovela } from '../app.ts';
import { Folha } from './Folha.tsx';
import e from './Carregar.module.css';

const quando = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

const SITUACAO: Record<ResumoSessao['situacao'], string> = {
  ativa: 'em andamento',
  pausada: 'pausada',
  erro: 'parou por um erro',
  encerrada: 'terminada',
};

export function Carregar({ aoVoltar }: { aoVoltar(): void }) {
  const sessoes = usarNovela((s) => s.sessoes);
  const [uuid, setUuid] = useState('');
  return (
    <Folha titulo="Carregar" aoVoltar={aoVoltar}>
      <form
        className={e.uuid}
        onSubmit={(ev) => {
          ev.preventDefault();
          void novela.abrirPorId(uuid.trim());
        }}
      >
        <label htmlFor="uuid">UUID de uma sessão ou de um ponto salvo</label>
        <input
          id="uuid"
          value={uuid}
          spellCheck={false}
          onChange={(ev) => setUuid(ev.target.value)}
        />
        <button disabled={!uuid.trim()}>Abrir</button>
      </form>
      {!sessoes.length && <p className={e.vazio}>Nada por aqui ainda. Comece um novo jogo.</p>}
      <ul className={e.lista}>
        {sessoes.map((s) => (
          <Sessao key={s.id} s={s} />
        ))}
      </ul>
    </Folha>
  );
}

function Sessao({ s }: { s: ResumoSessao }) {
  const [excluindo, setExcluindo] = useState(false);
  const titulo = `${s.temperamento}, ${s.cena}, ${s.hora}`;
  const rever = async () => {
    await novela.abrirSessao(s.id);
    await novela.rever();
  };
  return (
    <li>
      <h3>
        {s.temperamento}{' '}
        <span>
          {s.cena}, {s.hora}
        </span>
      </h3>
      <p>
        {SITUACAO[s.situacao]}
        {!s.continuavel && s.situacao !== 'encerrada' && '; o mapa mudou, só dá para rever'} ·{' '}
        {quando(s.atualizada_em)}
      </p>
      <code>{s.id}</code>
      {excluindo ? (
        <div className={e.acoes} role="alertdialog" aria-label={`Excluir ${titulo}?`}>
          <span>Excluir esta sessão e os pontos salvos dela?</span>
          <button className={e.perigo} onClick={() => void novela.excluir(s.id)}>
            Excluir de vez
          </button>
          <button onClick={() => setExcluindo(false)}>Manter</button>
        </div>
      ) : (
        <div className={e.acoes}>
          {s.continuavel && (
            <button onClick={() => void novela.abrirSessao(s.id)}>Continuar</button>
          )}
          {s.tick > 0 && <button onClick={() => void rever()}>Rever</button>}
          <button onClick={() => void novela.reiniciar(s.id)}>Reiniciar</button>
          <button onClick={() => setExcluindo(true)}>Excluir</button>
        </div>
      )}
      {s.salvamentos.length > 0 && (
        <ul className={e.pontos}>
          {s.salvamentos.map((p) => (
            <li key={p.id}>
              <button onClick={() => void novela.carregarPonto(p.id)}>
                {p.nome}
                <small>
                  {p.cena}, {p.hora} · {quando(p.criado_em)}
                </small>
              </button>
              <button
                aria-label={`Excluir o ponto ${p.nome}`}
                onClick={() => void novela.excluirPonto(p.id)}
              >
                Excluir
              </button>
              <code>{p.id}</code>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
