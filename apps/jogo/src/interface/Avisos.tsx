import { novela, usarNovela } from '../app.ts';
import e from './Avisos.module.css';

export function Avisos() {
  const aviso = usarNovela((s) => s.aviso);
  const gasto = usarNovela((s) => s.gasto);
  const ligacao = usarNovela((s) => s.ligacao);
  const sessao = usarNovela((s) => s.sessao);
  if (!aviso) {
    if (ligacao !== 'caida' || !sessao) return null;
    return (
      <div className={e.aviso} role="status">
        <p>A conexão com o servidor caiu. A cena continua assim que ela voltar.</p>
      </div>
    );
  }
  const limite = aviso.codigo === 'limite_de_gasto';
  return (
    <div className={e.aviso} role="alert">
      <p>
        {aviso.mensagem}
        {limite &&
          gasto &&
          ` Esta sessão já gastou US$ ${gasto.usd.toFixed(2).replace('.', ',')}; continuar autoriza mais US$ 1,00.`}
      </p>
      {limite && <button onClick={() => novela.confirmarGasto()}>Continuar gastando</button>}
      {!limite && aviso.tentar_de_novo && (
        <button onClick={novela.tentarDeNovo}>Tentar de novo</button>
      )}
      <button onClick={novela.fecharAviso}>Fechar</button>
    </div>
  );
}
