import { contarPalavras } from '../motor/acoes.ts';

const EMOCAO_ROTULADA =
  /\b(estou|tô|to|sinto|senti|tenho|fico|estava)\s+(muit[oa]\s+)?(com\s+)?(uma?\s+)?(medo|raiva|culpa|saudades?|triste(za)?|alegria|feliz|ternura|esperança|coragem|curiosidade|curiosa|aversão|nojo|serenidade|culpada|assustad[ao]|com medo)\b/i;

/** Aponta o que fere a seção 8.1 e dá para medir por código. Null se o texto passa. */
export function problemaDeTexto(texto: string, maximo: number): string | null {
  const t = texto.trim();
  if (!t) return 'texto vazio';
  if (contarPalavras(t) > maximo) return `passa de ${maximo} palavras`;
  if (EMOCAO_ROTULADA.test(t)) return 'nomeia a própria emoção como rótulo';
  return null;
}

/** Tira aspas, travessão inicial e o nome de quem fala, que às vezes a IA acrescenta. */
export function limparFala(texto: string): string {
  return texto
    .trim()
    .replace(/^[A-ZÀ-Ú][a-zà-ú]+:\s+/, '')
    .replace(/^[—–-]\s*/, '')
    .replace(/^["“'](.*)["”']$/s, '$1')
    .trim();
}

export const semColchetes = (ref: string) => ref.trim().replace(/^\[|\]$/g, '');
