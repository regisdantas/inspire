import { useState } from 'react';
import { novela, usarNovela } from '../app.ts';
import { Carregar } from './Carregar.tsx';
import { Configuracoes } from './Configuracoes.tsx';
import { NovoJogo } from './NovoJogo.tsx';
import e from './Menu.module.css';

type Pagina = 'inicio' | 'novo' | 'carregar' | 'configurar';

export function Menu() {
  const [pagina, setPagina] = useState<Pagina>('inicio');
  const mapa = usarNovela((s) => s.mapas[0]);
  const ligacao = usarNovela((s) => s.ligacao);
  const ultima = usarNovela((s) => s.sessoes.find((x) => x.continuavel));
  const voltar = () => setPagina('inicio');
  if (!mapa) {
    return (
      <main className={e.capa}>
        <div className={e.coluna}>
          <h1>Inspire</h1>
          <p className={e.premissa} role="status">
            {ligacao === 'aberta'
              ? 'Abrindo a novela…'
              : 'O servidor não está no ar. Rode "pnpm dev" na pasta do projeto; esta tela volta sozinha.'}
          </p>
        </div>
      </main>
    );
  }
  return (
    <main className={e.capa} data-pagina={pagina}>
      {pagina === 'inicio' && (
        <div className={e.coluna}>
          <p className={e.episodio}>{mapa.episodio}</p>
          <h1>{mapa.titulo}</h1>
          <p className={e.premissa}>{mapa.premissa}</p>
          <nav aria-label="Menu">
            {ultima && (
              <button onClick={() => void novela.abrirSessao(ultima.id)}>
                Continuar
                <small>
                  {ultima.temperamento}, {ultima.cena}, {ultima.hora}
                </small>
              </button>
            )}
            <button onClick={() => setPagina('novo')}>Novo jogo</button>
            <button onClick={() => setPagina('carregar')}>Carregar</button>
            <button onClick={() => setPagina('configurar')}>Configurações</button>
          </nav>
        </div>
      )}
      {pagina === 'novo' && <NovoJogo mapa={mapa} aoVoltar={voltar} />}
      {pagina === 'carregar' && <Carregar aoVoltar={voltar} />}
      {pagina === 'configurar' && <Configuracoes aoVoltar={voltar} />}
    </main>
  );
}
