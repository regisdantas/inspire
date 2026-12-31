import e from './Menu.module.css';

export function SemPlaca() {
  return (
    <main className={e.capa}>
      <div className={e.coluna}>
        <h1>Inspire</h1>
        <p className={e.premissa}>
          Este navegador está sem WebGL2, e a cena é toda em 3D. Abra no Microsoft Edge e confira se
          a aceleração de hardware está ligada em Configurações → Sistema.
        </p>
      </div>
    </main>
  );
}
