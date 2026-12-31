// Duas levas, para os testes de banco não disputarem a máquina com os compiladores.
// Só termina bem se tudo passar.
import { spawn } from 'node:child_process';

const levas = [
  ['teste', 'mapa:validar'],
  ['lint', 'tipos', 'build'],
];
const rodar = (passo) =>
  new Promise((pronto) => {
    const inicio = Date.now();
    const p = spawn('pnpm', ['--silent', 'run', passo], {
      env: { ...process.env, FORCE_COLOR: '0' },
    });
    let saida = '';
    p.stdout.on('data', (d) => (saida += d));
    p.stderr.on('data', (d) => (saida += d));
    p.on('close', (codigo) => {
      const segundos = ((Date.now() - inicio) / 1000).toFixed(1);
      console.log(`${codigo === 0 ? 'ok   ' : 'FALHA'} ${passo} (${segundos} s)`);
      pronto({ passo, codigo, saida });
    });
  });

const resultados = [];
for (const leva of levas) resultados.push(...(await Promise.all(leva.map(rodar))));
const falhas = resultados.filter((r) => r.codigo !== 0);
for (const f of falhas) console.log(`\n--- ${f.passo} ---\n${f.saida}`);
if (falhas.length === 0) console.log(resultados.find((r) => r.passo === 'teste').saida.trim());
process.exit(falhas.length ? 1 : 0);
