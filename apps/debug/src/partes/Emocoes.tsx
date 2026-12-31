import { DADOS_EMOCAO, EMOCOES, type Emocao } from '@inspire/contratos';
import { usarNovela } from '../app.ts';
import { Prumo, Quadro, Vazio } from './Quadro.tsx';
import e from './Emocoes.module.css';

const LUZ = EMOCOES.slice(0, 6);

export function Emocoes() {
  const retrato = usarNovela((s) => s.retrato);
  const heroi = usarNovela((s) => s.cenario?.protagonista);
  const eu = retrato?.personagens.find((p) => p.id === heroi);
  return (
    <Quadro titulo="Emoções" nota="a personagem não sabe">
      {!retrato || !eu ? (
        <Vazio>Nada medido ainda.</Vazio>
      ) : (
        <div className={e.pares}>
          {LUZ.map((luz) => {
            const sombra = DADOS_EMOCAO[luz].oposta;
            const nivel = (x: Emocao) => ({
              nivel: eu.emocoes[x],
              extra: retrato.efetivas[x] ?? 0,
              cor: DADOS_EMOCAO[x].cor,
            });
            const forte = (x: Emocao) => ((retrato.efetivas[x] ?? 0) >= 4 ? e.forte : '');
            return (
              <div key={luz} className={e.par}>
                <span className={forte(sombra)}>{DADOS_EMOCAO[sombra].nome}</span>
                <Prumo {...nivel(sombra)} invertido />
                <Prumo {...nivel(luz)} />
                <span className={forte(luz)}>{DADOS_EMOCAO[luz].nome}</span>
              </div>
            );
          })}
          <p className={e.legenda}>Cheio: dela. Hachurado: vem da inspiração.</p>
        </div>
      )}
    </Quadro>
  );
}
