const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'data');
const FILE = path.join(DIR, 'db.json');
const BACKUP_DIR = path.join(DIR, 'backups');
const MAX_BACKUPS = 7;
const BACKUP_INTERVAL = 24 * 60 * 60 * 1000;

const padrao = () => ({
  config: {
    nome: 'Minha FAC', cor: '#C0392B', logo: '', banner: '', tagAfastado: '[AFAST]',
    textoRecepcao: '', canais: {}, cargos: {}, hierarquia: [],
    ticketTipos: ['Suporte', 'Denúncia', 'Parceria', 'Outros'], cicloFarm: 0, paineis: {},
  },
  membros: {}, setagens: {}, desligamentos: {}, afastados: {}, farms: [], baus: {},
  acoes: {}, parcerias: [], tickets: {}, registros: [], contadores: { acao: 0, ticket: 0 },
});

let dados;
let timer;
let ultimoBackup = 0;

function garantirEstrutura(lido) {
  const base = padrao();
  if (!lido || typeof lido !== 'object' || Array.isArray(lido)) throw new Error('Formato da base inválido');
  for (const [k, v] of Object.entries(base)) {
    if (lido[k] === undefined || lido[k] === null) lido[k] = v;
  }
  if (typeof lido.config !== 'object' || Array.isArray(lido.config)) lido.config = base.config;
  for (const [k, v] of Object.entries(base.config)) if (lido.config[k] === undefined || lido.config[k] === null) lido.config[k] = v;
  if (typeof lido.contadores !== 'object' || Array.isArray(lido.contadores)) lido.contadores = base.contadores;
  for (const [k, v] of Object.entries(base.contadores)) if (lido.contadores[k] === undefined) lido.contadores[k] = v;
  return lido;
}

function load() {
  fs.mkdirSync(DIR, { recursive: true });
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  if (!fs.existsSync(FILE)) {
    dados = padrao();
    salvarAgora();
    return;
  }
  try {
    dados = garantirEstrutura(JSON.parse(fs.readFileSync(FILE, 'utf8')));
  } catch (e) {
    const recuperacao = `${FILE}.corrompido-${Date.now()}`;
    fs.copyFileSync(FILE, recuperacao);
    console.error(`⚠️ Base inválida. Cópia preservada em ${recuperacao}. Iniciando com estrutura vazia.`, e.message);
    dados = padrao();
    salvarAgora();
  }
}

const db = () => dados;

function backupSeNecessario() {
  if (!fs.existsSync(FILE) || Date.now() - ultimoBackup < BACKUP_INTERVAL) return;
  const destino = path.join(BACKUP_DIR, `db-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.copyFileSync(FILE, destino);
  ultimoBackup = Date.now();
  const backups = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith('.json')).sort().reverse();
  for (const antigo of backups.slice(MAX_BACKUPS)) fs.unlinkSync(path.join(BACKUP_DIR, antigo));
}

function salvarAgora() {
  if (!dados) return;
  fs.mkdirSync(DIR, { recursive: true });
  backupSeNecessario();
  const tmp = `${FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(dados, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, FILE);
}

function save() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try { salvarAgora(); } catch (e) { console.error('❌ Falha ao salvar a base:', e); }
  }, 200);
}

function registrar(tipo, info = {}) {
  dados.registros.push({ tipo, ts: Date.now(), ...info });
  if (dados.registros.length > 5000) dados.registros.splice(0, dados.registros.length - 5000);
  save();
}

function encerrar() {
  clearTimeout(timer);
  try { salvarAgora(); } catch (e) { console.error('❌ Falha ao salvar ao encerrar:', e); }
}

for (const sinal of ['SIGINT', 'SIGTERM']) {
  process.on(sinal, () => { encerrar(); process.exit(0); });
}
process.on('beforeExit', encerrar);

module.exports = { load, db, save, registrar, encerrar };
