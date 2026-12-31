import { useEffect, useRef, useState } from 'react';
import { ligarSom, novela, palco, usarNovela, usarTela, voz } from '../app.ts';
import { usarPreferencias } from '../preferencias.ts';
import { Comandos } from './Comandos.tsx';
import { Configuracoes } from './Configuracoes.tsx';
import { Fim } from './Fim.tsx';
import { Roda } from './Roda.tsx';
import e from './Cena.module.css';

const PARADA_MS = 4000;

export function Cena({ pronta, aoComecar }: { pronta: boolean; aoComecar(): void }) {
  const lugar = useRef<HTMLDivElement>(null);
  const [configurando, setConfigurando] = useState(false);
  const desfecho = usarNovela((s) => s.desfecho);
  const parada = usarNovela((s) => s.modo === 'parado');
  const acordada = usarPresenca() || parada || configurando;
  useEffect(() => {
    lugar.current?.append(palco.tela3d);
    return () => palco.tela3d.remove();
  }, []);
  return (
    <main className={e.cena} data-acordada={acordada}>
      <div ref={lugar} className={e.quadro} />
      <Cartao />
      <Legenda />
      {!pronta && !desfecho && <Comecar aoComecar={aoComecar} />}
      {pronta && !desfecho && (
        <div className={e.interface} inert={!acordada}>
          <Onde />
          <Comandos aoConfigurar={() => setConfigurando(true)} />
          <Roda />
        </div>
      )}
      {desfecho && <Fim desfecho={desfecho} />}
      {configurando && (
        <div className={e.sobre}>
          <Configuracoes aoVoltar={() => setConfigurando(false)} voltar="Voltar à cena" />
        </div>
      )}
    </main>
  );
}

/** O primeiro clique é também o que libera o áudio do navegador. */
function Comecar({ aoComecar }: { aoComecar(): void }) {
  const [abrindo, setAbrindo] = useState(false);
  const nova = usarNovela((s) => s.exibida === 0);
  const revendo = usarNovela((s) => s.revendo);
  const comecar = async () => {
    setAbrindo(true);
    ligarSom();
    await voz.preparar();
    aoComecar();
    if (!novela.estado.getState().revendo) novela.correr();
  };
  // Rever já veio de um clique: a cena abre sozinha.
  useEffect(() => {
    if (!revendo) return;
    ligarSom();
    void voz.preparar().then(aoComecar);
  }, [revendo]);
  if (revendo) return null;
  return (
    <div className={e.comecar} data-nova={nova}>
      <button onClick={() => void comecar()} disabled={abrindo} autoFocus>
        {nova ? 'Começar' : 'Continuar'}
      </button>
      <p>Você não dá ordens a ela. Pode inspirar uma emoção, e ver o que ela faz com isso.</p>
    </div>
  );
}

function Onde() {
  const batida = usarNovela((s) => s.em_cena ?? s.ultima);
  const revendo = usarNovela((s) => s.revendo);
  if (!batida) return null;
  return (
    <p className={e.onde}>
      {revendo && <b>Revendo</b>}
      {batida.cena.titulo} <span>{batida.relogio}</span>
    </p>
  );
}

function Cartao() {
  const cartao = usarTela((s) => s.cartao);
  if (!cartao) return null;
  return (
    <div className={e.cartao} role="status">
      <h2>{cartao.titulo}</h2>
      <p>{cartao.hora}</p>
    </div>
  );
}

function Legenda() {
  const legenda = usarTela((s) => s.legenda);
  const quais = usarPreferencias((s) => s.legendas);
  if (!legenda || quais === 'nada' || (quais === 'vozes' && legenda.tipo === 'narracao'))
    return null;
  return (
    <p className={e.legenda} data-tipo={legenda.tipo} aria-live="polite">
      {legenda.nome && <b>{legenda.nome}</b>}
      <span>{legenda.texto}</span>
    </p>
  );
}

/** Verdadeiro enquanto o mouse, o teclado ou o toque deram sinal há pouco. */
function usarPresenca(): boolean {
  const [presente, setPresente] = useState(true);
  useEffect(() => {
    let relogio = 0;
    const dormir = () => {
      // Ponteiro parado sobre um comando ou foco de teclado: a pessoa ainda está usando.
      if (document.querySelector('[data-comando]:is(:hover, :has(:focus-visible))')) esperar();
      else setPresente(false);
    };
    const esperar = () => {
      clearTimeout(relogio);
      relogio = window.setTimeout(dormir, PARADA_MS);
    };
    const sinal = () => {
      setPresente(true);
      esperar();
    };
    esperar();
    const quais = ['pointermove', 'pointerdown', 'keydown'] as const;
    for (const t of quais) addEventListener(t, sinal);
    return () => {
      clearTimeout(relogio);
      for (const t of quais) removeEventListener(t, sinal);
    };
  }, []);
  return presente;
}
