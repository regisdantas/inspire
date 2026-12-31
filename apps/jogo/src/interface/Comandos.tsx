import { useEffect, useState } from 'react';
import { ANGULOS, type Angulo } from '@inspire/contratos';
import { VELOCIDADE } from '@inspire/cliente';
import { novela, usarNovela, usarTela } from '../app.ts';
import { usarPreferencias } from '../preferencias.ts';
import { tela } from '../tela.ts';
import e from './Comandos.module.css';

const NOMES: Record<Angulo, string> = {
  olhos: 'Olhos dela',
  ombro: 'Ombro',
  medio: 'Médio',
  geral: 'Geral',
  detalhe: 'Detalhe',
};
const CICLO: (Angulo | null)[] = [null, ...ANGULOS];

export function Comandos({ aoConfigurar }: { aoConfigurar(): void }) {
  const modo = usarNovela((s) => s.modo);
  const revendo = usarNovela((s) => s.revendo);
  const conducao = usarNovela((s) => s.conducao);
  const esperando = usarNovela((s) => s.esperando);
  const angulo = usarTela((s) => s.angulo);
  const { velocidade, mudar } = usarPreferencias();
  const [menu, setMenu] = useState(false);
  const andando = modo !== 'parado';
  const deOutro = conducao.condutor !== null && !conducao.voce;

  useEffect(() => {
    const tecla = (ev: KeyboardEvent) => {
      if (ev.target instanceof HTMLElement && ev.target.closest('input, textarea, select')) return;
      if (
        ev.key === ' ' &&
        !(ev.target instanceof HTMLElement && ev.target.closest('button, [role=radio]'))
      ) {
        ev.preventDefault();
        if (novela.estado.getState().modo === 'parado') novela.correr();
        else novela.pausar();
      }
      if (ev.key === 'p') novela.passo();
      if (ev.key === 'c') {
        const i = CICLO.indexOf(tela.getState().angulo);
        tela.setState({ angulo: CICLO[(i + 1) % CICLO.length]! });
      }
    };
    addEventListener('keydown', tecla);
    return () => removeEventListener('keydown', tecla);
  }, []);

  return (
    <div className={e.comandos} role="toolbar" aria-label="Condução" data-comando>
      {andando ? (
        <button className={e.principal} onClick={novela.pausar} title="Espaço">
          Pausar
        </button>
      ) : (
        <button className={e.principal} onClick={novela.correr} title="Espaço">
          {deOutro ? 'Assumir e correr' : 'Correr'}
        </button>
      )}
      {!revendo && (
        <button onClick={novela.passo} disabled={andando} title="P">
          Uma cena
        </button>
      )}
      <label>
        <span>Câmera</span>
        <select
          value={angulo ?? ''}
          title="C"
          onChange={(ev) => tela.setState({ angulo: (ev.target.value || null) as Angulo | null })}
        >
          <option value="">Automático</option>
          {ANGULOS.map((a) => (
            <option key={a} value={a}>
              {NOMES[a]}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>Voz</span>
        <input
          type="range"
          aria-label="Velocidade da voz"
          min={VELOCIDADE.minima}
          max={VELOCIDADE.maxima}
          step={0.1}
          value={velocidade}
          onChange={(ev) => mudar({ velocidade: Number(ev.target.value) })}
        />
        <output>{velocidade.toFixed(1).replace('.', ',')}×</output>
      </label>
      <button aria-expanded={menu} onClick={() => setMenu(!menu)}>
        Menu
      </button>
      {menu && <MenuDaCena aoConfigurar={aoConfigurar} aoFechar={() => setMenu(false)} />}
      {esperando && <p className={e.espera}>a próxima cena está sendo escrita</p>}
    </div>
  );
}

function MenuDaCena({ aoConfigurar, aoFechar }: { aoConfigurar(): void; aoFechar(): void }) {
  const sessao = usarNovela((s) => s.sessao);
  const revendo = usarNovela((s) => s.revendo);
  const [nome, setNome] = useState('');
  const [salvo, setSalvo] = useState('');
  const [reiniciando, setReiniciando] = useState(false);
  if (!sessao) return null;
  const salvar = async () => {
    const titulo = nome.trim() || `${sessao.cena}, cena ${sessao.tick}`;
    await novela.salvar(titulo);
    if (!novela.estado.getState().aviso) setSalvo(titulo);
    setNome('');
  };
  return (
    <div className={e.menu}>
      {!revendo && sessao.tick > 0 && (
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            void salvar();
          }}
        >
          <input
            aria-label="Nome do ponto salvo"
            placeholder="Nome do ponto"
            maxLength={80}
            value={nome}
            onChange={(ev) => setNome(ev.target.value)}
          />
          <button>Salvar</button>
          {salvo && <p role="status">Salvo: {salvo}</p>}
        </form>
      )}
      <button onClick={aoConfigurar}>Configurações</button>
      {reiniciando ? (
        <p>
          Começar outra história com o mesmo temperamento?
          <button onClick={() => void novela.reiniciar(sessao.id)}>Reiniciar</button>
          <button onClick={() => setReiniciando(false)}>Continuar esta</button>
        </p>
      ) : (
        <button onClick={() => setReiniciando(true)}>Reiniciar</button>
      )}
      <button
        onClick={() => {
          aoFechar();
          novela.sair();
        }}
      >
        Sair para o menu
      </button>
    </div>
  );
}
