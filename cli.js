#!/usr/bin/env node
// passwash no terminal: comando 2>&1 | passwash
// Lê tudo da entrada, tira senha e chave, escreve o resto igual. Se algo der errado, não mostra nada e sai com erro.
const AJUDA = `uso: comando 2>&1 | passwash [--contar]
  --contar   diz na saída de erro quantos segredos cobriu, por tipo
  --versao   mostra a versão
Espera o comando terminar pra mostrar a saída. Chave solta, sem nada em volta que diga o que é, passa.
`;
const opcoes = process.argv.slice(2), errada = opcoes.find(o => !['--contar', '--versao', '--ajuda', '-h', '--help'].includes(o));
if (errada) { process.stderr.write('passwash: opção desconhecida: ' + errada + '\n' + AJUDA); process.exit(2); }
if (opcoes.includes('--versao')) { console.log(require('./package.json').version); process.exit(0); }
if (process.stdin.isTTY || opcoes.some(o => ['--ajuda', '-h', '--help'].includes(o))) { process.stdout.write(AJUDA); process.exit(0); }
process.stdout.on('error', e => process.exit(e.code === 'EPIPE' ? 0 : 1));   // | head fecha antes
const pedacos = [];
process.stdin.on('error', () => { process.stderr.write('passwash: não consegui ler a entrada\n'); process.exit(1); });
process.stdin.on('data', c => pedacos.push(c)).on('end', () => {
  let r;
  try { r = require('./passwash.js')(Buffer.concat(pedacos).toString('utf8')); }
  catch { process.stderr.write('passwash: parei com erro e não mostrei a saída\n'); process.exit(1); }   // sem o texto no erro
  process.stdout.write(r.texto);
  if (!opcoes.includes('--contar')) return;
  const tipos = {}; for (const a of r.achados) tipos[a.tipo] = (tipos[a.tipo] || 0) + 1;
  const n = r.achados.length, lista = Object.entries(tipos).map(t => t.join(': ')).join(', ');
  process.stderr.write(`passwash: ${n} segredo${n === 1 ? '' : 's'} coberto${n === 1 ? '' : 's'}${n ? ' (' + lista + ')' : ''}\n`);
});
