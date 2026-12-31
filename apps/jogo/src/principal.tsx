import '@fontsource/alegreya/400.css';
import '@fontsource/alegreya/400-italic.css';
import '@fontsource/alegreya/500.css';
import '@fontsource/alegreya/800.css';
import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/500.css';
import '@fontsource/alegreya-sans/700.css';
import './estilos/base.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Abertura } from './interface/Abertura.tsx';
import { Jogo } from './interface/Jogo.tsx';
import { SemPlaca } from './interface/SemPlaca.tsx';

const raiz = createRoot(document.getElementById('raiz')!);

/** Sem WebGL2 não há cena: diz o que falta em vez de uma tela preta. */
const temPlaca = Boolean(document.createElement('canvas').getContext('webgl2'));
if (temPlaca) {
  raiz.render(<Abertura fracao={0} />);
  const [{ novela, palco }, { carregarAcervo }] = await Promise.all([
    import('./app.ts'),
    import('./arte/acervo.ts'),
  ]);
  try {
    palco.vestir(await carregarAcervo((fracao) => raiz.render(<Abertura fracao={fracao} />)));
  } catch (erro) {
    // Sem a arte ainda há história: as formas simples assumem.
    console.error('A arte não carregou; a cena segue com formas simples.', erro);
  }
  novela.abrir();
  raiz.render(
    <StrictMode>
      <Jogo />
    </StrictMode>,
  );
} else raiz.render(<SemPlaca />);
