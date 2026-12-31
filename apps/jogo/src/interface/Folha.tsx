import { useEffect, useRef, type ReactNode } from 'react';
import e from './Folha.module.css';

/** Página do menu: título, conteúdo e volta. Esc também volta. */
export function Folha(p: {
  titulo: string;
  aoVoltar(): void;
  voltar?: string;
  children: ReactNode;
}) {
  const { aoVoltar } = p;
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titulo.current?.focus();
    const tecla = (ev: KeyboardEvent) => ev.key === 'Escape' && aoVoltar();
    addEventListener('keydown', tecla);
    return () => removeEventListener('keydown', tecla);
    // Só ao abrir: refazer o foco a cada desenho roubaria o cursor de quem digita.
  }, []);
  return (
    <section className={e.folha} aria-labelledby="titulo-da-folha">
      <header>
        <h2 id="titulo-da-folha" ref={titulo} tabIndex={-1}>
          {p.titulo}
        </h2>
        <button className={e.voltar} onClick={aoVoltar}>
          {p.voltar ?? 'Voltar'}
        </button>
      </header>
      <div className={e.corpo}>{p.children}</div>
    </section>
  );
}
