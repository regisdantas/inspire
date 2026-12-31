import { useEffect, useMemo, useRef } from 'react';
import type { Registro } from '@inspire/contratos';
import { usarNovela } from '../app.ts';
import { usarPreferencias } from '../preferencias.ts';
import { Quadro, Vazio } from './Quadro.tsx';
import e from './PensamentosEAcoes.module.css';

const DA_CENA: Registro['categoria'][] = ['pensamento', 'acao', 'fala', 'historia'];

/** O roteiro como foi vivido: o que se pensou, fez e disse, sem os números. */
export function PensamentosEAcoes() {
  const registros = usarNovela((s) => s.registros);
  const nomes = usarNovela((s) => s.cenario?.personagens);
  const { cursor, lendo } = usarPreferencias();
  const fim = useRef<HTMLDivElement>(null);
  const linhas = useMemo(
    () =>
      registros
        .filter(
          (r) =>
            DA_CENA.includes(r.categoria) &&
            (r.tick < cursor.tick || (r.tick === cursor.tick && r.ordem <= cursor.ordem)),
        )
        .slice(-60),
    [registros, cursor],
  );
  useEffect(() => {
    void fim.current?.scrollIntoView({ block: 'end' });
  }, [linhas.length]);
  const nome = (id: string | null) => nomes?.find((p) => p.id === id)?.nome ?? '';
  return (
    <Quadro titulo="Pensamentos e ações">
      {!linhas.length && <Vazio>A história ainda não começou. Aperte Step.</Vazio>}
      <div className={e.roteiro}>
        {linhas.map((r) => (
          <p key={r.id} className={`${e[r.categoria]} ${lendo === r.id ? e.agora : ''}`}>
            {r.categoria !== 'historia' && <b>{nome(r.personagem)}</b>}
            {r.categoria === 'acao' ? r.texto.replace(/^[a-z_]+:\s*/, '') : r.texto}
          </p>
        ))}
      </div>
      <div ref={fim} />
    </Quadro>
  );
}
