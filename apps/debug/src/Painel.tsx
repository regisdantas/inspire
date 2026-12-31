import { Abas } from './partes/Abas.tsx';
import { Avisos } from './partes/Avisos.tsx';
import { Barra } from './partes/Barra.tsx';
import { Console } from './partes/Console.tsx';
import { Emocoes } from './partes/Emocoes.tsx';
import { Faixas } from './partes/Faixas.tsx';
import { Inspiracao } from './partes/Inspiracao.tsx';
import { Mapa2D } from './partes/Mapa2D.tsx';
import { PensamentosEAcoes } from './partes/PensamentosEAcoes.tsx';
import { Sensacoes } from './partes/Sensacoes.tsx';
import { Sessoes } from './partes/Sessoes.tsx';
import { usarNovela } from './app.ts';
import e from './Painel.module.css';

export function Painel() {
  const aberta = usarNovela((s) => s.sessao !== null);
  return (
    <div className={e.painel}>
      <Barra />
      <Avisos />
      {aberta ? (
        <Faixas>
          <div className={e.tres}>
            <Emocoes />
            <Sensacoes />
            <Inspiracao />
          </div>
          <div className={e.duas}>
            <PensamentosEAcoes />
            <Abas />
          </div>
          <div className={e.duas}>
            <Console />
            <Mapa2D />
          </div>
        </Faixas>
      ) : (
        <Sessoes />
      )}
    </div>
  );
}
