import { VELOCIDADE } from '@inspire/cliente';
import type { ReactNode } from 'react';
import type { Qualidade } from '../cena/pos.ts';
import { usarPreferencias, type Legendas } from '../preferencias.ts';
import { Folha } from './Folha.tsx';
import e from './Configuracoes.module.css';

const LEGENDAS: Record<Legendas, string> = {
  tudo: 'Vozes e ações',
  vozes: 'Só vozes',
  nada: 'Nenhuma',
};
const QUALIDADES: Record<Qualidade, string> = { baixa: 'Baixa', media: 'Média', alta: 'Alta' };

export function Configuracoes({ aoVoltar, voltar }: { aoVoltar(): void; voltar?: string }) {
  const p = usarPreferencias();
  return (
    <Folha titulo="Configurações" aoVoltar={aoVoltar} {...(voltar ? { voltar } : {})}>
      <div className={e.linhas}>
        <Regua
          nome="Velocidade da voz"
          valor={p.velocidade}
          minimo={VELOCIDADE.minima}
          maximo={VELOCIDADE.maxima}
          passo={0.1}
          mostrar={(n) => `${n.toFixed(1).replace('.', ',')}×`}
          aoMudar={(velocidade) => p.mudar({ velocidade })}
        />
        <Regua
          nome="Volume da voz"
          valor={p.volume_voz}
          aoMudar={(volume_voz) => p.mudar({ volume_voz })}
        />
        <Regua
          nome="Volume do ambiente"
          valor={p.volume_ambiente}
          aoMudar={(v) => p.mudar({ volume_ambiente: v })}
        />
        <Regua
          nome="Volume da trilha"
          valor={p.volume_trilha}
          aoMudar={(v) => p.mudar({ volume_trilha: v })}
        />
        <Escolha
          nome="Legendas"
          opcoes={LEGENDAS}
          valor={p.legendas}
          aoMudar={(legendas) => p.mudar({ legendas })}
        />
        <Escolha
          nome="Qualidade da imagem"
          opcoes={QUALIDADES}
          valor={p.qualidade}
          aoMudar={(qualidade) => p.mudar({ qualidade })}
        />
        <Chave nome="Vozes" valor={p.vozes} aoMudar={(vozes) => p.mudar({ vozes })}>
          Desligadas, cada fala fica na tela o tempo de ler.
        </Chave>
        <Chave
          nome="Movimento reduzido"
          valor={p.reduzido}
          aoMudar={(reduzido) => p.mudar({ reduzido })}
        >
          Sem tremor, oscilação nem pulsos na imagem.
        </Chave>
      </div>
    </Folha>
  );
}

function Regua(p: {
  nome: string;
  valor: number;
  minimo?: number;
  maximo?: number;
  passo?: number;
  mostrar?(n: number): string;
  aoMudar(n: number): void;
}) {
  const mostrar = p.mostrar ?? ((n: number) => `${Math.round(n * 100)}%`);
  return (
    <label className={e.linha}>
      <span>{p.nome}</span>
      <input
        type="range"
        min={p.minimo ?? 0}
        max={p.maximo ?? 1}
        step={p.passo ?? 0.05}
        value={p.valor}
        onChange={(ev) => p.aoMudar(Number(ev.target.value))}
      />
      <output>{mostrar(p.valor)}</output>
    </label>
  );
}

function Escolha<T extends string>(p: {
  nome: string;
  opcoes: Record<T, string>;
  valor: T;
  aoMudar(v: T): void;
}) {
  return (
    <div className={e.linha} role="radiogroup" aria-label={p.nome}>
      <span>{p.nome}</span>
      <div className={e.opcoes}>
        {(Object.entries(p.opcoes) as [T, string][]).map(([id, nome]) => (
          <button key={id} role="radio" aria-checked={p.valor === id} onClick={() => p.aoMudar(id)}>
            {nome}
          </button>
        ))}
      </div>
    </div>
  );
}

function Chave(p: {
  nome: string;
  valor: boolean;
  aoMudar(v: boolean): void;
  children: ReactNode;
}) {
  return (
    <div className={e.linha}>
      <span>{p.nome}</span>
      <button
        role="switch"
        aria-checked={p.valor}
        aria-label={p.nome}
        className={e.chave}
        onClick={() => p.aoMudar(!p.valor)}
      />
      <small>{p.children}</small>
    </div>
  );
}
