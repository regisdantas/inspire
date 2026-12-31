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

const frases = (t: string) => t.match(/[^.!?…]+[.!?…]+["”]?\s*|[^.!?…]+$/g) ?? [];
const nua = (t: string) =>
  t
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .trim();

/** Tira de um texto as frases que já foram ditas há instantes. */
export function semRepetir(texto: string, ditas: readonly string[]): string {
  const antes = new Set(ditas.flatMap(frases).map(nua));
  return frases(texto)
    .filter((f) => !antes.has(nua(f)))
    .join('')
    .trim();
}

const palavras = (t: string) =>
  new Set(
    nua(t)
      .split(' ')
      .filter((p) => p.length > 3),
  );

/** Verdadeiro se o gesto é quase o mesmo que alguém acabou de fazer nesta batida. */
export function copiaGesto(gesto: string, feitos: readonly string[]): boolean {
  const meu = palavras(gesto);
  if (meu.size < 2) return false;
  return feitos.some((f) => {
    const dele = palavras(f);
    const iguais = [...meu].filter((p) => dele.has(p)).length;
    return iguais / Math.min(meu.size, Math.max(2, dele.size)) >= 0.65;
  });
}

/** "Torçe" → "Torce": cedilha antes de E ou I nunca existe em português. */
export function acertarGrafia<T>(dados: T): T {
  if (typeof dados === 'string') {
    return dados.replace(/ç(?=[eiéêí])/g, 'c').replace(/Ç(?=[EIÉÊÍ])/g, 'C') as T;
  }
  if (Array.isArray(dados)) return dados.map(acertarGrafia) as T;
  if (dados && typeof dados === 'object') {
    return Object.fromEntries(Object.entries(dados).map(([k, v]) => [k, acertarGrafia(v)])) as T;
  }
  return dados;
}

const VAZIAS = new Set(
  (
    'para pelo pela pelos pelas como mais mesmo mesma isso isto esse essa esses essas este esta aqui ' +
    'dele dela deles delas quando onde quem qual porque ainda agora depois antes também cada nada tudo ' +
    'você vocês minha minhas meus seus suas nossa nosso eles elas numa num sobre entre sem com até ' +
    'está estou estava estão tenho tinha tem têm vou vai vamos foi fui era seria devia pode posso ' +
    'fazer fica ficar disse dizer então muito muita pouco outra outro alguém ninguém coisa'
  ).split(' '),
);
/** Porta e portas, aperta e apertou: o começo basta para saber que é a mesma palavra. */
const raiz = (p: string) => p.slice(0, Math.max(4, Math.min(5, p.length - 1)));

/** Palavras fortes que já estão em dois ou mais dos textos recentes, na forma mais nova. */
export function palavrasGastas(textos: readonly string[], minimo = 2): string[] {
  const vistas = new Map<string, { vezes: number; forma: string }>();
  for (const t of textos) {
    const doTexto = new Map(
      [...palavras(t)].filter((p) => !VAZIAS.has(p)).map((p) => [raiz(p), p] as const),
    );
    for (const [r, forma] of doTexto) {
      vistas.set(r, { vezes: (vistas.get(r)?.vezes ?? 0) + 1, forma });
    }
  }
  return [...vistas.values()].filter((v) => v.vezes >= minimo).map((v) => v.forma);
}
