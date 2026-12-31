import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DADOS_EMOCAO, EMOCOES } from '@inspire/contratos';
import type { Repositorio } from '../../src/banco/repositorio.ts';
import type { NomeAgente } from '../../src/ia/provedor.ts';
import { mare } from '../apoio/mapa.ts';
import { repositorioDeTeste, sessaoDeTeste } from '../apoio/sessao.ts';

let repo: Repositorio;
let fechar: () => Promise<void>;
beforeAll(async () => {
  ({ repo, fechar } = await repositorioDeTeste());
});
afterAll(() => fechar());

const CEGOS: NomeAgente[] = ['pensamentos', 'decisao', 'reflexao'];
const PROIBIDAS = [
  /emoç(ão|ões)/i,
  /inspiraç(ão|ões)/i,
  /espectador/i,
  /estranhamento/i,
  /instinto/i,
  /pode contar agora/i,
  /como está por dentro/i,
  /confiança nos outros agora/i,
];

/** Partes do contexto escritas pelo mapa ou pela história, não pelo estado interno. */
function estruturado(entrada: string): string {
  return entrada
    .split(/^## /m)
    .filter((s) => !/^(Quem é|Exemplos de fala|Crenças|O que (sabe|lembra|quer))/.test(s))
    .join('## ');
}

describe('regra 4: quem decide é cego para as emoções', () => {
  it('nenhum contexto traz emoção, instinto, inspiração, segredo alheio ou final', async () => {
    const s = await sessaoDeTeste(repo, { semente: 'isolamento' });
    // Estado interno no máximo: se vazasse, apareceria.
    const estado = s.estado();
    for (const p of Object.values(estado.personagens)) {
      for (const e of EMOCOES) p.emocoes[e] = 5;
    }
    estado.personagens.helena!.estranhamento = 5;
    for (let n = 0; n < 14; n++) {
      await s.inspirar(EMOCOES[n % 12]!, 5);
      await s.tick();
    }
    const nomes = EMOCOES.map((e) => DADOS_EMOCAO[e].nome);
    const niveis = new RegExp(
      `\\b(${nomes.join('|')})\\b\\s*(:|,|→|\\()?\\s*(muito baixa|baixa|média|alta|muito alta)`,
      'i',
    );
    const revelados = s.estado().mundo.segredos_revelados;
    const segredos = mare.mapa.personagens.flatMap((p) =>
      p.segredos.filter((x) => !revelados.includes(x.id)).map((x) => ({ dono: p.id, ...x })),
    );
    const cegos = s.ia.vistos.filter((v) => CEGOS.includes(v.agente));
    expect(cegos.length).toBeGreaterThan(28);
    for (const { agente, entrada } of cegos) {
      for (const proibida of PROIBIDAS) expect(estruturado(entrada), agente).not.toMatch(proibida);
      expect(estruturado(entrada), agente).not.toMatch(niveis);
      for (const x of segredos) expect(entrada, agente).not.toContain(x.texto);
      for (const f of mare.mapa.finais) expect(entrada, agente).not.toContain(f.titulo);
    }
    // O Inconsciente, ao contrário, vê tudo isso: prova que o teste não passa por acaso.
    const inconsciente = s.ia.vistos.filter((v) => v.agente === 'inconsciente');
    expect(inconsciente.some((v) => niveis.test(v.entrada))).toBe(true);
    expect(inconsciente.some((v) => /inspiração ativa/i.test(v.entrada))).toBe(true);
  });

  it('cada NPC só recebe os próprios segredos e nunca os pensamentos de Helena', async () => {
    const canario = 'Canário amarelo no fundo da mina.';
    const s = await sessaoDeTeste(repo, {
      semente: 'npcs',
      responder: (p) => (p.agente === 'pensamentos' ? { pensamentos: [canario] } : undefined),
    });
    for (let n = 0; n < 10; n++) await s.tick();
    const npcs = s.ia.vistos.filter((v) => v.agente === 'npc');
    expect(npcs.length).toBeGreaterThan(5);
    for (const { entrada } of npcs) {
      expect(entrada).not.toContain(canario);
      const eu = mare.mapa.personagens.find((p) => entrada.startsWith(`## Quem é ${p.nome}`))!;
      for (const outro of mare.mapa.personagens) {
        if (outro.id === eu.id) continue;
        for (const x of outro.segredos) {
          if (!s.estado().mundo.segredos_revelados.includes(x.id)) {
            expect(entrada).not.toContain(x.texto);
          }
        }
      }
    }
  });

  it('a causa de uma sensação chega como coisa ou pessoa, nunca como emoção', async () => {
    const s = await sessaoDeTeste(repo, {
      responder: (p) => {
        if (p.agente !== 'inconsciente') return;
        return {
          instintos: [],
          emocoes: [
            {
              emocao: 'medo',
              sentido: 'sobe',
              niveis: 1,
              causa_ref: 'fato:1',
              porque: 'medo de perder',
            },
          ],
          rebote: null,
          sensacoes: [{ nome: 'coracao_acelerado', intensidade: 3, causa_ref: 'fato:1' }],
        };
      },
    });
    for (let n = 0; n < 3; n++) await s.tick();
    const { sensacoes } = s.estado().personagens.helena!;
    const coracao = sensacoes.find((x) => x.nome === 'coracao_acelerado');
    expect(coracao?.causa).toBeTruthy();
    expect(coracao?.causa).not.toMatch(/medo/i);
  });
});
