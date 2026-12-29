// node testes/testar.js  -> sai 0 se tudo passar. Não mostra segredo: tudo aqui é inventado.
const assert = require('assert'), path = require('path'), cp = require('child_process');
const passwash = require('../passwash.js'), { medir, ler } = require('./medir.js'), t = require('./treino.js');
let n = 0; const ok = (nome, f) => { try { f(); n++; } catch (e) { console.log('FALHOU', nome, '\n  ', e.message.split('\n')[0]); process.exitCode = 1; } };
const notas = [...t.com.map(x => x[0]), ...t.limpas];

ok('frases de treino', () => { const it = t.com.map(([texto, segredos], i) => ({ classe: 'segredo', tipo: 't', texto, segredos })).concat(t.limpas.map(texto => ({ classe: 'limpo', tipo: 't', texto, segredos: [] })));
  const m = medir(it, x => passwash(x).texto); assert.equal(m.notasQueVazaram, 0); assert.equal(m.estragadas, 0); });
ok('rodar duas vezes não muda nada', () => { for (const x of notas) { const a = passwash(x).texto; assert.equal(passwash(a).texto, a); } });
ok('o retorno não carrega o valor', () => { for (const [x, segs] of t.com) { const r = JSON.stringify(passwash(x)); for (const s of segs) assert(!r.includes(JSON.stringify(s).slice(1, -1)), 'valor no retorno'); } });
ok('posição e tamanho batem com o original', () => { for (const [x] of t.com) for (const a of passwash(x).achados) assert(a.inicio >= 0 && a.inicio + a.tamanho <= x.length); });
ok('entrada torta não derruba', () => { for (const x of [undefined, null, '', 0, 42, {}, [], '\u0000', '😀 senha 😀', 'senha:', 'senha é', '\ud800']) assert.equal(typeof passwash(x).texto, 'string'); });
ok('emoji e acento passam inteiros', () => assert.equal(passwash('✅ Publicação ok às 15h, ação concluída 🎉').texto, '✅ Publicação ok às 15h, ação concluída 🎉'));
const nas = '1-' + 'aB3dE6gH'.repeat(8);   // desenho da chave de API do TrueNAS: número, traço e 64 letras e números
ok('chave do TrueNAS sem nenhuma palavra que avise', () => { for (const x of [nas, '- `' + nas + '`', 'criei no NAS (' + nas + '), testar', '{"id": 2, "x": "' + nas + '"}']) assert(!passwash(x).texto.includes('aB3dE6gH'), x.slice(0, 12)); });
ok('parecido com a do TrueNAS e não é', () => { for (const x of ['1-' + '9f86d081'.repeat(8), nas.slice(0, -6), nas + 'xyz', 'arquivo-' + nas + '.log', '2026-' + 'abcdefgh'.repeat(8)]) assert.equal(passwash(x).texto, x); });
ok('senha no -pw do plink e do pscp', () => { for (const x of ['plink -ssh -pw Trovao88 root@10.0.0.1', "C:\\PuTTY\\plink.exe' -ssh -pw 'Trovao88' -batch", 'echo y | plink.exe -batch -P 22 -pw "Trovao88" a@b uptime', 'pscp -pw Trovao88 a.txt b@c:/tmp', 'plink -pw "lua Trovao88 sol" a@b']) assert(!passwash(x).texto.includes('Trovao88'), x);
  for (const x of ['plink -ssh -pw <senha> root@10.0.0.1', 'plink -pw $SENHA a@b', 'plink -pw senha a@b', 'o plink aceita -pw e -i', 'ls -pw pasta123']) assert.equal(passwash(x).texto, x); });
ok('CRLF', () => assert(!passwash('usuario: ana\r\nsenha: Trovao@88\r\nfim').texto.includes('Trovao')));
ok('8 mil letras em menos de 1 s, mesmo em texto feito pra travar', () => {
  for (const x of ['senha ', 'a@a:', 'eyJ', 'senha é `', 'login a / ', '-----BEGIN ' + 'PRIVATE KEY-----', 'a=a=', '| senha | a |\n', 'passphrase: ab ', '${', '<a', 'http://a:']) {
    const s = x.repeat(Math.ceil(8000 / x.length)), t0 = Date.now(); passwash(s); assert(Date.now() - t0 < 1000, JSON.stringify(x) + ' ' + (Date.now() - t0) + ' ms'); } });

// ---- as provas e o nó do n8n
ok('provas: nenhuma piorou', () => { const teto = { 1: [8, 0], 2: [31, 1], 3: [6, 1], 4: [9, 1], 5: [15, 2] };
  for (const k in teto) { const m = medir(ler(path.join(__dirname, '../provas/prova' + k + '.jsonl')), x => passwash(x).texto);
    assert(m.notasQueVazaram <= teto[k][0] && m.estragadas <= teto[k][1], 'prova ' + k + ': passaram ' + m.notasQueVazaram + ', estragou ' + m.estragadas); } });
const no = (campo, itens) => new Function('$input', cp.execFileSync('node', [path.join(__dirname, '../n8n/gerar-no.js'), campo], { encoding: 'utf8' }))({ all: () => itens });
ok('nó: tira a senha e mantém o resto do item', () => { const itens = [{ json: { body: { conteudo: 'a senha do painel é Trovao@88', outro: 1 } } }, { json: { body: { conteudo: 'a senha é obrigatória' } } }];
  const r = no('body.conteudo', itens); assert(!JSON.stringify(r).includes('Trovao')); assert.deepEqual(r[0].json.segredos_removidos, ['senha']); assert.equal(r[0].json.body.outro, 1);
  assert.equal(r[1].json.body.conteudo, 'a senha é obrigatória'); assert.deepEqual(r[1].json.segredos_removidos, []); assert(itens[0].json.body.conteudo.includes('Trovao')); });
ok('nó: sem o campo, para em vez de deixar passar', () => assert.throws(() => no('texto', [{ json: { conteudo: 'a senha é Trovao@88' } }]), e => /não tem texto/.test(e.message) && !/Trovao/.test(e.message)));
ok('varrer.js não mostra texto nem valor', () => { const r = cp.execFileSync('node', [path.join(__dirname, '../varrer.js'), '--ids'], { input: JSON.stringify({ result: { points: [{ id: 'n1', payload: { conteudo: 'a senha do painel é Trovao@88' } }, { id: 'n2', payload: { text: 'nota limpa' } }] } }), encoding: 'utf8' });
  assert(!/Trovao|painel|limpa/.test(r)); assert(/n1/.test(r) && !/n2/.test(r)); assert(/"notas":2/.test(r)); });

// ---- no terminal
const cli = (entrada, args = []) => cp.spawnSync('node', [path.join(__dirname, '../cli.js'), ...args], { input: entrada, encoding: 'utf8' });
ok('terminal: limpa o que entra e não mexe no resto', () => { const r = cli('oi\nDB_PASSWORD=Trovao88x\n\ttab e  espaço\n'); assert.equal(r.status, 0); assert.equal(r.stdout, 'oi\nDB_PASSWORD=[SEGREDO REMOVIDO: senha]\n\ttab e  espaço\n'); assert.equal(r.stderr, ''); });
ok('terminal: entrada vazia sai vazia', () => { const r = cli(''); assert.deepEqual([r.status, r.stdout], [0, '']); });
ok('terminal: --contar diz quantos, sem valor', () => { const r = cli('DB_PASSWORD=Trovao88x\n', ['--contar']); assert(/1 segredo/.test(r.stderr) && !/Trovao/.test(r.stderr + r.stdout)); });
ok('terminal: opção errada para antes de mostrar qualquer coisa', () => { const r = cli('DB_PASSWORD=Trovao88x\n', ['--conta']); assert.equal(r.status, 2); assert(!/Trovao|DB_/.test(r.stdout + r.stderr)); });
ok('terminal: motor com erro não deixa passar', () => { const fs = require('fs'), d = fs.mkdtempSync(path.join(require('os').tmpdir(), 'pw-')); fs.copyFileSync(path.join(__dirname, '../cli.js'), d + '/cli.js'); fs.copyFileSync(path.join(__dirname, '../package.json'), d + '/package.json');
  fs.writeFileSync(d + '/passwash.js', 'module.exports = t => { throw new Error(t); };'); const r = cp.spawnSync('node', [d + '/cli.js'], { input: 'senha Trovao88x', encoding: 'utf8' }); fs.rmSync(d, { recursive: true }); assert.equal(r.status, 1); assert(!/Trovao/.test(r.stdout + r.stderr)); });
console.log(process.exitCode ? 'COM FALHA' : 'OK', n, 'testes');
