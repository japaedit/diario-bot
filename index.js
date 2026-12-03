require('dotenv').config();
const { Client, GatewayIntentBits, Partials, Events, MessageFlags, PermissionFlagsBits } = require('discord.js');
const { load, db, encerrar } = require('./src/db');

const token = process.env.DISCORD_TOKEN?.trim();
if (!token || token === 'cole_o_token_aqui') {
  console.error('❌ Configure DISCORD_TOKEN no arquivo .env usando o token do Discord Developer Portal.');
  process.exit(1);
}
if (process.env.GUILD_ID && !/^\d{17,20}$/.test(process.env.GUILD_ID.trim())) {
  console.error('❌ GUILD_ID inválido. Informe o ID numérico do servidor ou deixe em branco.');
  process.exit(1);
}

load();
const modulos = [
  require('./src/modules/config'),
  require('./src/modules/setagem'),
  require('./src/modules/acoes'),
  require('./src/modules/parcerias'),
  require('./src/modules/eventos'),
];

const comandos = new Map();
const componentes = new Map();
for (const m of modulos) {
  for (const c of m.comandos || []) {
    if (comandos.has(c.data.name)) throw new Error(`Comando duplicado: /${c.data.name}`);
    comandos.set(c.data.name, c);
  }
  for (const id of m.ids || []) {
    if (componentes.has(id)) throw new Error(`Roteador de componente duplicado: ${id}`);
    componentes.set(id, m);
  }
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages],
  partials: [Partials.Message, Partials.Channel],
});

client.once(Events.ClientReady, async () => {
  console.log(`✅ Online como ${client.user.tag}`);
  try {
    const defs = [...comandos.values()].map((c) => c.data.toJSON());
    if (process.env.GUILD_ID) await client.application.commands.set(defs, process.env.GUILD_ID.trim());
    else await client.application.commands.set(defs);
    console.log(`📌 ${defs.length} comandos registrados${process.env.GUILD_ID ? ' no servidor de teste' : ' globalmente'}.`);
  } catch (e) {
    console.error('❌ Erro ao registrar comandos:', e);
  }
  for (const guild of client.guilds.cache.values()) {
    const me = await guild.members.fetchMe().catch(() => null);
    if (!me) {
      console.warn(`⚠️ Não consegui verificar permissões em ${guild.name}.`);
      continue;
    }
    const faltando = [];
    if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) faltando.push('Gerenciar Cargos');
    if (!me.permissions.has(PermissionFlagsBits.ManageNicknames)) faltando.push('Gerenciar Apelidos');
    if (!me.permissions.has(PermissionFlagsBits.ManageChannels)) faltando.push('Gerenciar Canais (tickets)');
    if (!me.permissions.has(PermissionFlagsBits.ViewChannel)) faltando.push('Ver Canais');
    if (!me.permissions.has(PermissionFlagsBits.SendMessages)) faltando.push('Enviar Mensagens');
    if (faltando.length) console.warn(`⚠️ ${guild.name}: permissões ausentes: ${faltando.join(', ')}.`);
    if (!db().config.canais.logs) console.warn(`⚠️ ${guild.name}: configure o canal de logs com /config canal.`);
  }
  for (const m of modulos) if (m.iniciar) m.iniciar(client);
});

client.on(Events.InteractionCreate, async (i) => {
  try {
    if (!i.inGuild()) return;
    if (i.isChatInputCommand()) {
      const c = comandos.get(i.commandName);
      if (c) await c.run(i);
      return;
    }
    if (i.isButton() || i.isModalSubmit() || i.isStringSelectMenu()) {
      const [mod, ...partes] = i.customId.split(':');
      const m = componentes.get(mod);
      if (m) await m.componente(i, partes, mod);
    }
  } catch (e) {
    console.error(`Erro na interação ${i.commandName || i.customId || 'desconhecida'}:`, e);
    const msg = { content: '❌ Ocorreu um erro ao executar essa ação. A gerência pode consultar o console do bot.', flags: MessageFlags.Ephemeral };
    if (i.deferred || i.replied) await i.followUp(msg).catch(() => {});
    else await i.reply(msg).catch(() => {});
  }
});

client.on(Events.Error, (e) => console.error('Erro do cliente Discord:', e));
process.on('unhandledRejection', (e) => console.error('Promise rejeitada sem tratamento:', e));
process.on('uncaughtException', (e) => { console.error('Erro não tratado:', e); encerrar(); process.exit(1); });

client.login(token).catch((e) => {
  console.error('❌ Não foi possível conectar ao Discord. Confira o token, a conexão e as configurações do bot.', e.message);
  encerrar();
  process.exit(1);
});
