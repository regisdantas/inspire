import { useState } from 'react';
import { VELOCIDADE } from '@inspire/cliente';
import type { EtapaTick } from '@inspire/contratos';
import { narrador, novela, usarNovela } from '../app.ts';
import { usarPreferencias } from '../preferencias.ts';
import e from './Barra.module.css';

const ETAPAS: Record<EtapaTick, string> = {
  cenario: 'o lugar',
  subconsciente: 'lembranças',
  inconsciente: 'emoções',
  pensamentos: 'pensamentos',
  decisao: 'decisão',
  aprofundamento: 'olhando melhor',
  execucao: 'ação',
  npcs: 'os outros',
  retroalimentacao: 'memória',
  direcao: 'câmera',
  batida: 'gravação',
};

export function Barra() {
  const s = usarNovela((x) => x);
  const { velocidade, voz, mudar } = usarPreferencias();
  const [copiado, setCopiado] = useState<'' | 'copiando' | 'pronto' | 'falhou'>('');
  const { sessao, gasto, modo, calculando } = s;
  const tocar = async (acao: () => void) => {
    // As vozes só carregam e tocam depois de um clique.
    await narrador.voz.preparar();
    acao();
  };
  const copiar = async () => {
    setCopiado('copiando');
    try {
      await navigator.clipboard.writeText(await novela.exportar());
      setCopiado('pronto');
    } catch {
      setCopiado('falhou');
    }
    setTimeout(() => setCopiado(''), 2500);
  };
  const travado = !sessao || Boolean(s.desfecho && !s.revendo);
  const ia =
    s.ligacao !== 'aberta'
      ? { texto: 'sem servidor', cor: e.mal }
      : calculando
        ? { texto: `calculando ${ETAPAS[calculando]}`, cor: e.ativo }
        : s.aviso?.codigo === 'ia_indisponivel'
          ? { texto: 'IA sem resposta', cor: e.mal }
          : { texto: 'IA pronta', cor: e.bem };

  return (
    <header className={e.barra}>
      <h1>
        Inspire <small>livro de bordo</small>
      </h1>
      <div className={e.conducao}>
        <button
          disabled={travado || modo !== 'parado'}
          onClick={() => void tocar(novela.passo)}
          title="Calcula uma batida, exibe e para"
        >
          Step
        </button>
        <button
          disabled={travado || modo === 'corrida' || modo === 'replay'}
          className={modo === 'corrida' || modo === 'replay' ? e.ligado : ''}
          onClick={() => void tocar(novela.correr)}
        >
          Run
        </button>
        <button disabled={modo === 'parado'} onClick={novela.pausar}>
          Pause
        </button>
      </div>
      <label className={e.campo}>
        Velocidade
        <input
          type="range"
          min={VELOCIDADE.minima}
          max={VELOCIDADE.maxima}
          step={0.1}
          value={velocidade}
          onChange={(ev) => mudar({ velocidade: Number(ev.target.value) })}
        />
        <output>{velocidade.toFixed(1)}×</output>
      </label>
      <label className={e.campo}>
        <input type="checkbox" checked={voz} onChange={(ev) => mudar({ voz: ev.target.checked })} />
        Voz
      </label>
      <div className={e.direita}>
        {sessao && (
          <span className={e.sessao} title={sessao.id}>
            {sessao.temperamento} · {sessao.cena} · batida {s.em_cena?.numero ?? s.exibida}
            {sessao.tick > (s.em_cena?.numero ?? s.exibida) && <em> (+1 pronta)</em>}
          </span>
        )}
        {gasto && (
          <span
            className={gasto.usd >= gasto.aviso_usd ? e.caro : e.gasto}
            title={`Limite autorizado: US$ ${gasto.limite_usd.toFixed(2)}`}
          >
            US$ {gasto.usd.toFixed(4)}
          </span>
        )}
        <span className={`${e.ia} ${ia.cor}`} role="status">
          {ia.texto}
        </span>
        {sessao && (
          <>
            <button onClick={() => void copiar()} disabled={copiado === 'copiando'}>
              {
                {
                  '': 'Copiar tudo',
                  copiando: 'Copiando',
                  pronto: 'Copiado',
                  falhou: 'Não copiou',
                }[copiado]
              }
            </button>
            <button onClick={() => novela.sair()}>Sessões</button>
          </>
        )}
      </div>
    </header>
  );
}
