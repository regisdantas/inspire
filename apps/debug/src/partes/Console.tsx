import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIAS_REGISTRO, type CategoriaRegistro, type Registro } from '@inspire/contratos';
import { usarNovela } from '../app.ts';
import { usarPreferencias } from '../preferencias.ts';
import { Quadro, Vazio } from './Quadro.tsx';
import { TabelaDePesos } from './TabelaDePesos.tsx';
import e from './Console.module.css';

const NOMES: Record<CategoriaRegistro, string> = {
  historia: 'História',
  percepcao: 'Percepção',
  emocao: 'Emoção',
  sensacao: 'Sensação',
  pensamento: 'Pensamento',
  decisao: 'Decisão',
  acao: 'Ação',
  fala: 'Fala',
  memoria: 'Memória',
  npc: 'NPC',
  gatilho: 'Gatilho',
  direcao: 'Direção',
  inspiracao: 'Inspiração',
  ia: 'IA',
  sistema: 'Sistema',
};

export function Console() {
  const registros = usarNovela((s) => s.registros);
  const personagens = usarNovela((s) => s.cenario?.personagens);
  const { visiveis, alternar, cursor, lendo } = usarPreferencias();
  const lista = useRef<HTMLOListElement>(null);
  const [seguir, setSeguir] = useState(true);
  const linhas = useMemo(
    () =>
      registros.filter(
        (r) =>
          visiveis.includes(r.categoria) &&
          (r.tick < cursor.tick || (r.tick === cursor.tick && r.ordem <= cursor.ordem)),
      ),
    [registros, visiveis, cursor],
  );
  useEffect(() => {
    if (seguir && lista.current) lista.current.scrollTop = lista.current.scrollHeight;
  }, [linhas.length, seguir]);
  const nomes = useMemo(
    () => new Map(personagens?.map((p) => [p.id, p.nome]) ?? []),
    [personagens],
  );
  return (
    <Quadro
      titulo="Console"
      nota={`${linhas.length} linhas`}
      corpo={e.corpo}
      acoes={
        !seguir && (
          <button className={e.seguir} onClick={() => setSeguir(true)}>
            Voltar ao fim
          </button>
        )
      }
    >
      <div className={e.filtros} role="group" aria-label="Categorias visíveis e lidas em voz alta">
        {CATEGORIAS_REGISTRO.map((c) => (
          <button
            key={c}
            data-cat={c}
            aria-pressed={visiveis.includes(c)}
            onClick={() => alternar(c)}
          >
            {NOMES[c]}
          </button>
        ))}
      </div>
      {!linhas.length && (
        <div className={e.vazio}>
          <Vazio>Nada a mostrar com estes filtros.</Vazio>
        </div>
      )}
      <ol
        ref={lista}
        className={e.linhas}
        onScroll={(ev) => {
          const x = ev.currentTarget;
          setSeguir(x.scrollHeight - x.scrollTop - x.clientHeight < 60);
        }}
      >
        {linhas.map((r) => (
          <Linha
            key={r.id}
            r={r}
            nome={r.personagem ? (nomes.get(r.personagem) ?? r.personagem) : ''}
            lendo={lendo === r.id}
          />
        ))}
      </ol>
    </Quadro>
  );
}

const Linha = memo(function Linha(p: { r: Registro; nome: string; lendo: boolean }) {
  const { r } = p;
  const texto = (
    <>
      <span className={e.tick}>{r.tick}</span>
      <span className={e.cat}>{NOMES[r.categoria]}</span>
      <span className={e.texto}>
        {p.nome && <b>{p.nome}</b>}
        {r.texto}
      </span>
    </>
  );
  return (
    <li data-cat={r.categoria} className={p.lendo ? e.lendo : ''}>
      {r.decisao ? (
        <details>
          <summary>{texto}</summary>
          <TabelaDePesos tabela={r.decisao} />
        </details>
      ) : (
        <div className={e.simples}>{texto}</div>
      )}
    </li>
  );
});
