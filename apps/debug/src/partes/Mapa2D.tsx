import { useMemo, useState } from 'react';
import type { Cenario } from '@inspire/contratos';
import { usarNovela } from '../app.ts';
import { Quadro, Vazio } from './Quadro.tsx';
import e from './Mapa2D.module.css';

type Lugar = Cenario['lugares'][number];
interface Caixa {
  x: number;
  z: number;
  l: number;
  a: number;
}

function envolver(lugares: readonly Lugar[], folga: number): Caixa {
  const x0 = Math.min(...lugares.map((l) => l.limites.minimo[0])) - folga;
  const x1 = Math.max(...lugares.map((l) => l.limites.maximo[0])) + folga;
  const z0 = Math.min(...lugares.map((l) => l.limites.minimo[2])) - folga;
  const z1 = Math.max(...lugares.map((l) => l.limites.maximo[2])) + folga;
  return { x: x0, z: z0, l: x1 - x0, a: z1 - z0 };
}

/** Mesmo andar e parede com parede: é o que se vê de perto. */
function vizinhos(a: Lugar, b: Lugar): boolean {
  const [x, y, z] = [0, 1, 2].map((i) =>
    Math.max(
      a.limites.minimo[i]! - b.limites.maximo[i]!,
      b.limites.minimo[i]! - a.limites.maximo[i]!,
    ),
  ) as [number, number, number];
  return x < 2 && z < 2 && y < 0 && Math.abs(a.limites.minimo[1] - b.limites.minimo[1]) < 1.5;
}

/** Planta vista de cima: X para a direita, Z (o mar) para baixo. */
export function Mapa2D() {
  const cenario = usarNovela((s) => s.cenario);
  const retrato = usarNovela((s) => s.retrato);
  const [perto, setPerto] = useState(true);
  const heroi = retrato?.personagens.find((p) => p.id === cenario?.protagonista);
  const aqui = cenario?.lugares.find((l) => l.id === heroi?.posicao.lugar);
  const quadro = useMemo(() => {
    if (!cenario) return null;
    if (!perto || !aqui) return envolver(cenario.lugares, 6);
    return envolver(
      cenario.lugares.filter((l) => vizinhos(l, aqui)),
      1.2,
    );
  }, [cenario, aqui, perto]);
  if (!cenario || !retrato || !quadro) {
    return (
      <Quadro titulo="Mapa">
        <Vazio>Sem mapa.</Vazio>
      </Quadro>
    );
  }
  const u = Math.max(quadro.l, quadro.a) / 100;
  const visivel = (l: Lugar) => !perto || !aqui || vizinhos(l, aqui);
  const objetos = cenario.objetos.flatMap((o) => {
    const v = o.estados[retrato.mundo.objetos[o.id] ?? ''];
    const lugar = v?.lugar ?? o.lugar;
    const l = cenario.lugares.find((x) => x.id === lugar);
    if (!v || v.oculto || v.portador || !l || !visivel(l)) return [];
    return [
      {
        id: o.id,
        nome: o.nome,
        estado: retrato.mundo.objetos[o.id]!,
        pos: v.posicao ?? o.posicao,
        aceso: v.aceso,
      },
    ];
  });
  // De longe, um nome por conjunto: a planta da vila não tem espaço para cada cômodo.
  const primeiros = new Map([...cenario.lugares].reverse().map((l) => [l.conjunto, l.id]));
  const rotulado = (l: Lugar) => l.id === aqui?.id || primeiros.get(l.conjunto) === l.id;
  // Quem divide o mesmo ponto aparece lado a lado.
  const vistos = new Map<string, number>();
  const gente = retrato.personagens.flatMap((p) => {
    const l = cenario.lugares.find((x) => x.id === p.posicao.lugar);
    const ponto = l?.pontos.find((x) => x.id === p.posicao.ponto);
    if (!l || !ponto || !visivel(l)) return [];
    const chave = `${l.id}:${ponto.id}`;
    const n = vistos.get(chave) ?? 0;
    vistos.set(chave, n + 1);
    return [{ p, x: ponto.posicao[0] + n * u * 7, z: ponto.posicao[2], rotacao: ponto.rotacao }];
  });
  return (
    <Quadro
      titulo="Mapa"
      nota={`${aqui?.nome ?? ''}, ${retrato.relogio}`}
      corpo={e.corpo}
      acoes={
        <button className={e.troca} onClick={() => setPerto(!perto)}>
          {perto ? 'Ver a vila' : 'Ver de perto'}
        </button>
      }
    >
      <svg
        viewBox={`${quadro.x} ${quadro.z} ${quadro.l} ${quadro.a}`}
        role="img"
        aria-label={`Mapa visto de cima. ${heroi?.nome} está em ${aqui?.nome}.`}
        style={{ fontSize: u * 4, strokeWidth: u * 0.35 }}
      >
        {cenario.lugares.filter(visivel).map((l) => {
          const { minimo: a, maximo: b } = l.limites;
          return (
            <g key={l.id} className={l.id === aqui?.id ? e.aqui : e.lugar}>
              <rect x={a[0]} y={a[2]} width={b[0] - a[0]} height={b[2] - a[2]} />
              {(perto || rotulado(l)) && (
                <text x={a[0] + u * 1.4} y={b[2] - u * 1.6}>
                  {l.nome}
                </text>
              )}
              {perto &&
                l.pontos.map((p) => (
                  <circle key={p.id} cx={p.posicao[0]} cy={p.posicao[2]} r={u * 0.7}>
                    <title>{p.nome}</title>
                  </circle>
                ))}
            </g>
          );
        })}
        {perto &&
          objetos.map((o) => (
            <g key={o.id} className={o.aceso ? e.aceso : e.objeto}>
              <rect
                x={o.pos[0] - u}
                y={o.pos[2] - u}
                width={u * 2}
                height={u * 2}
                transform={`rotate(45 ${o.pos[0]} ${o.pos[2]})`}
              >
                <title>{`${o.nome}: ${o.estado.replaceAll('_', ' ')}`}</title>
              </rect>
              <text x={o.pos[0] + u * 2} y={o.pos[2] + u} style={{ fontSize: u * 2.7 }}>
                {o.nome}
              </text>
            </g>
          ))}
        {gente.map(({ p, x, z, rotacao }) => (
          <g key={p.id} className={p.id === heroi?.id ? e.heroi : e.npc}>
            <path
              d={`M ${x} ${z + u * 4.4} l ${-u * 1.5} ${-u * 2.4} h ${u * 3} z`}
              transform={`rotate(${-rotacao} ${x} ${z})`}
            />
            <circle cx={x} cy={z} r={u * 2.4} />
            <text x={x} y={z - u * 3.4} textAnchor="middle">
              {p.nome}
            </text>
          </g>
        ))}
      </svg>
    </Quadro>
  );
}
