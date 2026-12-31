import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import {
  criarMensagemCliente,
  DADOS_EMOCAO,
  EMOCOES,
  MensagemCliente,
  nivelIntensidade,
  nivelPeso,
  nomeIntensidade,
  nomePeso,
  ORIGEM_SENSACAO,
  SENSACOES,
  INTENSIDADES,
  PESOS,
} from '../src/index.ts';
import { gerarEsquemas } from '../src/gerar-esquemas.ts';

describe('escalas', () => {
  it('convertem entre número e palavra sem perda', () => {
    INTENSIDADES.forEach((nome, i) => {
      expect(nivelIntensidade(nome)).toBe(i);
      expect(nomeIntensidade(i)).toBe(nome);
    });
    PESOS.forEach((nome, i) => {
      expect(nivelPeso(nome)).toBe(i + 1);
      expect(nomePeso(i + 1)).toBe(nome);
    });
  });
});

describe('domínio', () => {
  it('coloca emoções opostas em lados opostos da roda', () => {
    EMOCOES.forEach((emocao, i) => {
      expect(DADOS_EMOCAO[emocao].oposta).toBe(EMOCOES[(i + 6) % 12]);
    });
  });

  it('tem 21 sensações e toda emoção chega ao corpo por alguma', () => {
    expect(SENSACOES).toHaveLength(21);
    const alcancadas = new Set(Object.values(ORIGEM_SENSACAO).flat());
    expect([...alcancadas].sort()).toEqual([...EMOCOES].sort());
  });
});

describe('mensagens', () => {
  it('aceita o que o próprio construtor cria', () => {
    const m = criarMensagemCliente('inspiracao.enviar', { emocao: 'medo', intensidade: 3 });
    expect(MensagemCliente.parse(m)).toMatchObject({ tipo: 'inspiracao.enviar' });
  });

  it.each([
    ['tipo desconhecido', { tipo: 'helena.mandar' }],
    ['versão futura', { v: 2 }],
    ['intensidade ausente', { dados: { emocao: 'medo', intensidade: 0 } }],
    ['emoção fora da lista', { dados: { emocao: 'tédio', intensidade: 2 } }],
  ])('recusa %s', (_nome, troca) => {
    const m = criarMensagemCliente('inspiracao.enviar', { emocao: 'medo', intensidade: 3 });
    expect(MensagemCliente.safeParse({ ...m, ...troca }).success).toBe(false);
  });
});

describe('JSON Schema', () => {
  it('os arquivos gravados estão em dia com o Zod', async () => {
    for (const [arquivo, texto] of Object.entries(gerarEsquemas())) {
      const gravado = await readFile(new URL(`../esquemas/${arquivo}`, import.meta.url), 'utf8');
      expect(gravado, `rode pnpm contratos:gerar (${arquivo})`).toBe(texto);
    }
  });
});
