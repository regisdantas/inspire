import { novela, usarNovela } from '../app.ts';
import e from './Avisos.module.css';

export function Avisos() {
  const aviso = usarNovela((s) => s.aviso);
  const gasto = usarNovela((s) => s.gasto);
  const desfecho = usarNovela((s) => s.desfecho);
  const revendo = usarNovela((s) => s.revendo);
  const sessao = usarNovela((s) => s.sessao);
  if (aviso) {
    const limite = aviso.codigo === 'limite_de_gasto';
    return (
      <div className={e.aviso} role="alert">
        <p>
          {aviso.mensagem}
          {limite &&
            gasto &&
            ` Continuar autoriza mais US$ 1,00 (gasto: US$ ${gasto.usd.toFixed(2)}).`}
        </p>
        {limite ? (
          <button onClick={() => novela.confirmarGasto()}>Continuar gastando</button>
        ) : (
          aviso.tentar_de_novo && <button onClick={novela.tentarDeNovo}>Tentar de novo</button>
        )}
        <button className={e.quieto} onClick={novela.fecharAviso}>
          Fechar
        </button>
      </div>
    );
  }
  if (desfecho && sessao) {
    return (
      <div className={`${e.aviso} ${e.fim}`} role="status">
        <p>
          <strong>Fim do episódio: {desfecho.titulo}.</strong> {desfecho.escolhas.join(' ')}
          {desfecho.aprendeu.length > 0 && ` Aprendeu: ${desfecho.aprendeu.join('; ')}.`}
          {desfecho.crencas.map((c) => ` "${c.antes}" virou "${c.depois ?? 'nada'}".`)}
        </p>
        <button onClick={() => void novela.rever()}>{revendo ? 'Rever outra vez' : 'Rever'}</button>
        <button onClick={() => void novela.reiniciar(sessao.id)}>Reiniciar</button>
      </div>
    );
  }
  return null;
}
