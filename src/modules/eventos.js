const { Events } = require('discord.js');
const { db, save, registrar } = require('../db');
const U = require('../util');
const H = require('../hierarquia');

async function recepcao(member) {
  const c = db().config;
  if (member.user.bot) return;
  if (c.cargos.inicial) await member.roles.add(c.cargos.inicial).catch(() => {});
  if (c.canais.recepcao) {
    const texto =
      c.textoRecepcao ||
      `Olá, <@${member.id}>! Seja bem-vindo(a) à **${c.nome}**.\nPara ter acesso ao servidor, faça a sua **setagem** no canal indicado pela gerência.`;
    const e = U.embed(`👋 Bem-vindo(a) à ${c.nome}!`, texto.replace(/\{usuario\}/gi, `<@${member.id}>`), { banner: true }).setThumbnail(member.displayAvatarURL());
    await U.enviar(member.guild, 'recepcao', { content: `<@${member.id}>`, embeds: [e] });
  }
  await U.logar(member.guild, '📥 Membro entrou', [U.campo('Usuário', `<@${member.id}> (${member.user.tag})`), U.campo('Conta criada', U.quando(member.user.createdTimestamp))]);
}

function iniciar(client) {
  client.on(Events.GuildMemberAdd, (m) => recepcao(m).catch(console.error));

  client.on(Events.GuildMemberRemove, async (member) => {
    const reg = db().membros[member.id];
    await U.logar(member.guild, '📤 Membro saiu', [U.campo('Usuário', `<@${member.id}> (${member.user?.tag || member.id})`), U.campo('Registrado na FAC', reg ? `Sim — ${reg.nome} | ${reg.gameId}` : 'Não')]);
    if (reg && reg.status !== 'desligado') {
      reg.status = 'desligado';
      reg.cargoId = null;
      reg.desligadoEm = Date.now();
      reg.historico.push({ tipo: 'saiu_do_servidor', ts: Date.now() });
      delete db().afastados[member.id];
      save();
      registrar('saida', { userId: member.id, resumo: 'Saiu do servidor' });
      H.agendarHierarquia(member.guild);
    }
  });

  client.on(Events.MessageDelete, async (msg) => {
    if (!msg.guild || msg.author?.bot) return;
    const conteudo = msg.partial ? '_(conteúdo indisponível)_' : msg.content || '_(sem texto)_';
    await U.logar(msg.guild, '🗑️ Mensagem apagada', [
      U.campo('Autor', msg.author ? `<@${msg.author.id}>` : 'Desconhecido', true),
      U.campo('Canal', `<#${msg.channelId}>`, true),
      U.campo('Conteúdo', conteudo),
    ]);
  });

  client.on(Events.GuildMemberUpdate, async (antes, depois) => {
    if (antes.partial) return;
    const add = depois.roles.cache.filter((r) => !antes.roles.cache.has(r.id));
    const rem = antes.roles.cache.filter((r) => !depois.roles.cache.has(r.id));
    const campos = [];
    if (add.size) campos.push(U.campo('Cargos adicionados', add.map((r) => `<@&${r.id}>`).join(' ')));
    if (rem.size) campos.push(U.campo('Cargos removidos', rem.map((r) => `<@&${r.id}>`).join(' ')));
    if (antes.nickname !== depois.nickname) campos.push(U.campo('Apelido', `${antes.nickname || '—'} → ${depois.nickname || '—'}`));
    if (!campos.length) return;
    await U.logar(depois.guild, '🛠️ Membro alterado', [U.campo('Usuário', `<@${depois.id}>`), ...campos]);
    if (add.size || rem.size) H.agendarHierarquia(depois.guild);
  });

  client.on(Events.ChannelDelete, (ch) => {
    if (db().tickets[ch.id]) {
      delete db().tickets[ch.id];
      save();
    }
  });

  // Atualiza o painel de hierarquia a cada 10 minutos
  setInterval(() => {
    for (const g of client.guilds.cache.values()) H.atualizarHierarquia(g).catch(() => {});
  }, 10 * 60 * 1000);
}

module.exports = { iniciar };
