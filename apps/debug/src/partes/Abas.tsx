import {
  ATRIBUTOS_TEMPERAMENTO,
  DADOS_EMOCAO,
  EMOCOES,
  INSTINTOS,
  NOMES_INSTINTO,
  NOMES_PERSONALIDADE,
  NOMES_TEMPERAMENTO,
  TRACOS_PERSONALIDADE,
  type ItemMente,
  type RetratoDebug,
} from '@inspire/contratos';
import type { ReactNode } from 'react';
import { usarNovela } from '../app.ts';
import { usarPreferencias } from '../preferencias.ts';
import { Prumo, Quadro, Vazio } from './Quadro.tsx';
import e from './Abas.module.css';

interface Dados {
  r: RetratoDebug;
  heroi: string;
}
const PESOS = ['', 'baixo', 'médio', 'alto'];

const ABAS: { id: string; nome: string; ver(d: Dados): ReactNode }[] = [
  {
    id: 'temperamento',
    nome: 'Temperamento',
    ver: (d) => (
      <Pesos
        linhas={ATRIBUTOS_TEMPERAMENTO.map((a) => [NOMES_TEMPERAMENTO[a], eu(d).temperamento[a]])}
      />
    ),
  },
  {
    id: 'personalidade',
    nome: 'Personalidade',
    ver: (d) => (
      <Pesos
        linhas={TRACOS_PERSONALIDADE.map((t) => [NOMES_PERSONALIDADE[t], eu(d).personalidade[t]])}
      />
    ),
  },
  { id: 'curta', nome: 'Memória curta', ver: (d) => <Itens {...d} especie="curta" /> },
  { id: 'longa', nome: 'Memória longa', ver: (d) => <Itens {...d} especie="longa" /> },
  { id: 'crencas', nome: 'Crenças', ver: (d) => <Itens {...d} especie="crenca" /> },
  {
    id: 'conhecimentos',
    nome: 'Conhecimentos',
    ver: (d) => <Itens {...d} especie="conhecimento" />,
  },
  {
    id: 'instintos',
    nome: 'Instintos',
    ver: (d) => (
      <ul className={e.medidas}>
        {INSTINTOS.map((i) => (
          <li key={i}>
            {NOMES_INSTINTO[i]} <Prumo nivel={eu(d).instintos[i]} cor="#d8a64a" />
          </li>
        ))}
      </ul>
    ),
  },
  { id: 'npcs', nome: 'NPCs', ver: (d) => <Npcs {...d} /> },
  { id: 'relacoes', nome: 'Relações', ver: ({ r }) => <Relacoes r={r} /> },
  { id: 'mundo', nome: 'Mundo', ver: ({ r }) => <Mundo r={r} /> },
];

const eu = ({ r, heroi }: Dados) => r.personagens.find((p) => p.id === heroi)!;

export function Abas() {
  const retrato = usarNovela((s) => s.retrato);
  const heroi = usarNovela((s) => s.cenario?.protagonista);
  const { aba, mudar } = usarPreferencias();
  const atual = ABAS.find((a) => a.id === aba) ?? ABAS[0]!;
  const andar = (passo: number) => {
    const i = (ABAS.indexOf(atual) + passo + ABAS.length) % ABAS.length;
    mudar({ aba: ABAS[i]!.id });
    document.getElementById(`aba-${ABAS[i]!.id}`)?.focus();
  };
  return (
    <Quadro titulo="Por dentro" corpo={e.corpo}>
      <div className={e.abas} role="tablist" aria-label="Personagem e mundo">
        {ABAS.map((a) => (
          <button
            key={a.id}
            id={`aba-${a.id}`}
            role="tab"
            aria-selected={a === atual}
            tabIndex={a === atual ? 0 : -1}
            onClick={() => mudar({ aba: a.id })}
            onKeyDown={(ev) => {
              if (ev.key === 'ArrowRight') andar(1);
              if (ev.key === 'ArrowLeft') andar(-1);
            }}
          >
            {a.nome}
          </button>
        ))}
      </div>
      <div className={e.conteudo} role="tabpanel" aria-labelledby={`aba-${atual.id}`}>
        {retrato && heroi ? atual.ver({ r: retrato, heroi }) : <Vazio>Sem dados.</Vazio>}
      </div>
    </Quadro>
  );
}

const Pesos = ({ linhas }: { linhas: [string, number][] }) => (
  <ul className={e.medidas}>
    {linhas.map(([nome, peso]) => (
      <li key={nome}>
        {nome} <b data-peso={peso}>{PESOS[peso]}</b>
      </li>
    ))}
  </ul>
);

function Itens({ r, heroi, especie, de }: Dados & { especie: ItemMente['especie']; de?: string }) {
  const lista = (r.itens[de ?? heroi] ?? []).filter((i) => i.especie === especie);
  if (!lista.length) return <Vazio>Nada guardado aqui.</Vazio>;
  return (
    <ul className={e.itens}>
      {(especie === 'curta' ? [...lista].reverse() : lista).map((i) => (
        <li key={i.id} title={i.id}>
          <span>{i.texto}</span>
          <small>
            {i.especie === 'curta' ? i.origem : `peso ${PESOS[i.importancia]}`}
            {i.criada_no_tick > 0 && ` · batida ${i.criada_no_tick}`}
            {i.versao > 1 && ` · versão ${i.versao}`}
            {i.trauma && ` · trauma: ${i.trauma.gatilhos.join(', ')}`}
            {i.motivo && ` · ${i.motivo}`}
          </small>
        </li>
      ))}
    </ul>
  );
}

function Npcs({ r, heroi }: Dados) {
  return (
    <div className={e.npcs}>
      {r.personagens
        .filter((p) => p.id !== heroi)
        .map((p) => {
          const fortes = EMOCOES.filter((x) => p.emocoes[x] > 0).sort(
            (a, b) => p.emocoes[b] - p.emocoes[a],
          );
          return (
            <section key={p.id}>
              <h3>
                {p.nome}{' '}
                <small>
                  {r.rotulos[p.posicao.lugar]}
                  {p.fazendo && `, ${p.fazendo}`}
                </small>
              </h3>
              {fortes.slice(0, 4).map((x) => (
                <p key={x}>
                  {DADOS_EMOCAO[x].nome} <Prumo nivel={p.emocoes[x]} cor={DADOS_EMOCAO[x].cor} />
                </p>
              ))}
              <h4>Crenças</h4>
              <Itens r={r} heroi={heroi} de={p.id} especie="crenca" />
            </section>
          );
        })}
    </div>
  );
}

function Relacoes({ r }: { r: RetratoDebug }) {
  return (
    <table className={e.relacoes}>
      <thead>
        <tr>
          <th scope="col">Quem confia</th>
          {r.personagens.map((p) => (
            <th scope="col" key={p.id}>
              em {p.nome}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {r.personagens.map((de) => (
          <tr key={de.id}>
            <th scope="row">{de.nome}</th>
            {r.personagens.map((em) => (
              <td key={em.id}>
                {de.id === em.id ? '' : <Prumo nivel={de.confianca[em.id] ?? 0} cor="#74b394" />}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Mundo({ r }: { r: RetratoDebug }) {
  const { mundo: m } = r;
  const nome = (id: string) => r.rotulos[id] ?? id.replaceAll('_', ' ');
  const linhas: [string, string][] = [
    ['Cena', `${nome(m.cena)}, há ${m.ticks_na_cena} batidas`],
    ['Relógio', r.relogio],
    [
      'Tempo',
      `chuva ${m.ambiente.chuva}, vento ${m.ambiente.vento}, mar ${m.ambiente.mar}, luz ${m.ambiente.luz}${m.ambiente.trovoada ? ', trovoada' : ''}`,
    ],
    ['Peças da verdade', m.pecas.map(nome).join(', ') || 'nenhuma'],
    ['Segredos revelados', m.segredos_revelados.map(nome).join(', ') || 'nenhum'],
    ['Apoios', m.apoios.map(nome).join(', ') || 'nenhum'],
    ['Marcadores', m.marcadores.map(nome).join(', ') || 'nenhum'],
    ['Já observou', m.observados.map((o) => nome(o.split(':').at(-1)!)).join(', ') || 'nada'],
  ];
  return (
    <>
      <dl className={e.mundo}>
        {linhas.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <h4 className={e.sub}>Objetos</h4>
      <ul className={e.medidas}>
        {Object.entries(m.objetos).map(([id, estado]) => (
          <li key={id}>
            {nome(id)} <b>{estado.replaceAll('_', ' ')}</b>
          </li>
        ))}
      </ul>
    </>
  );
}
