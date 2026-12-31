import e from './Abertura.module.css';

/** Enquanto personagens, cenários e sons chegam. */
export function Abertura({ fracao }: { fracao: number }) {
  return (
    <main className={e.abertura}>
      <h1>Inspire</h1>
      <div
        className={e.fio}
        role="progressbar"
        aria-label="Carregando a cena"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(fracao * 100)}
      >
        <span style={{ transform: `scaleX(${fracao})` }} />
      </div>
      <p>Acendendo as luzes…</p>
    </main>
  );
}
