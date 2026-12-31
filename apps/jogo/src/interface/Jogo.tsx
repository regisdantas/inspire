import { useState } from 'react';
import { usarNovela } from '../app.ts';
import { Avisos } from './Avisos.tsx';
import { Cena } from './Cena.tsx';
import { Menu } from './Menu.tsx';

export function Jogo() {
  const sessao = usarNovela((s) => s.sessao?.id);
  const [aberta, setAberta] = useState<string | null>(null);
  return (
    <>
      {sessao ? (
        <Cena key={sessao} pronta={aberta === sessao} aoComecar={() => setAberta(sessao)} />
      ) : (
        <Menu />
      )}
      <Avisos />
    </>
  );
}
