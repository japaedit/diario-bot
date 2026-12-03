const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const { db, save } = require('../db');
const U = require('../util');
const H = require('../hierarquia');
const Setagem = require('./setagem');
const Parcerias = require('./parcerias');

const CANAIS = [
  ['Logs gerais', 'logs'],
  ['Aprovação de registro', 'aprovacao'],
  ['Ações (escalações)', 'acoes'],
];
const CARGOS = [
  ['Membro (cargo base da FAC)', 'membro'],
  ['Staff / Gerência', 'staff'],
  ['Inicial (ao entrar no servidor)', 'inicial'],
];
const PAINEIS = [
  ['Registro', 'setagem'],
  ['Hierarquia', 'hierarquia'],
  ['Parcerias', 'parcerias'],
];
const op = (l) => l.map(([name, value]) => ({ name, value }));

const configCmd = new SlashCommandBuilder()
  .setName('config')
  .setDescription('Configura os sistemas de Ação, Registro, Hierarquia e Parceria')
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .setDMPermission(false)
  .addSubcommand((s) =>
    s.setName('identidade').setDescription('Nome, cor, logo e banner da FAC')
      .addStringOption((o) => o.setName('nome').setDescription('Nome da FAC').setMaxLength(60))
      .addStringOption((o) => o.setName('cor').setDescription('Cor em hexadecimal, ex.: #C0392B'))
      .addStringOption((o) => o.setName('logo').setDescription('URL da logo (use "nenhum" para remover)'))
      .addStringOption((o) => o.setName('banner').setDescription('URL do banner (use "nenhum" para remover)'))
  )
  .addSubcommand((s) =>
    s.setName('canal').setDescription('Define um canal do sistema')
      .addStringOption((o) => o.setName('tipo').setDescription('Qual canal').setRequired(true).addChoices(...op(CANAIS)))
      .addChannelOption((o) => o.setName('canal').setDescription('Canal de texto').setRequired(true).addChannelTypes(ChannelType.GuildText))
  )
  .addSubcommand((s) =>
    s.setName('cargo').setDescription('Define um cargo do sistema')
      .addStringOption((o) => o.setName('tipo').setDescription('Qual cargo').setRequired(true).addChoices(...op(CARGOS)))
      .addRoleOption((o) => o.setName('cargo').setDescription('Cargo').setRequired(true))
  )
  .addSubcommand((s) =>
    s.setName('hierarquia-add').setDescription('Adiciona (ou atualiza) um cargo na hierarquia')
      .addRoleOption((o) => o.setName('cargo').setDescription('Cargo').setRequired(true))
      .addStringOption((o) => o.setName('tag').setDescription('Tag do apelido, ex.: [LÍDER]').setRequired(true).setMaxLength(12))
      .addIntegerOption((o) => o.setName('posicao').setDescription('Posição (1 = mais alto). Padrão: último').setMinValue(1))
  )
  .addSubcommand((s) =>
    s.setName('hierarquia-remover').setDescription('Remove um cargo da hierarquia')
      .addRoleOption((o) => o.setName('cargo').setDescription('Cargo').setRequired(true))
  )
  .addSubcommand((s) => s.setName('hierarquia-ver').setDescription('Mostra a ordem da hierarquia'))
  .addSubcommand((s) => s.setName('ver').setDescription('Mostra a configuração atual'));

const painelCmd = new SlashCommandBuilder()
  .setName('painel')
  .setDescription('Envia o painel de Registro, Hierarquia ou Parcerias neste canal')
  .setDMPermission(false)
  .addStringOption((o) => o.setName('tipo').setDescription('Qual painel').setRequired(true).addChoices(...op(PAINEIS)));

async function runConfig(i) {
  if (!i.memberPermissions?.has(PermissionFlagsBits.Administrator)) return U.responder(i, 'Apenas administradores podem configurar o bot.');
  const sub = i.options.getSubcommand();
  const c = db().config;

  if (sub === 'identidade') {
    const nome = i.options.getString('nome');
    const cor = i.options.getString('cor');
    const logo = i.options.getString('logo');
    const banner = i.options.getString('banner');
    if (cor) {
      if (!U.hexValido(cor)) return U.responder(i, '❌ Cor inválida. Use o formato `#RRGGBB`.');
      c.cor = '#' + cor.trim().replace('#', '').toUpperCase();
    }
    for (const [campo, valor] of [['logo', logo], ['banner', banner]]) {
      if (valor === null) continue;
      if (valor.toLowerCase() === 'nenhum') c[campo] = '';
      else if (U.isUrl(valor)) c[campo] = valor.trim();
      else return U.responder(i, `❌ URL de ${campo} inválida (precisa começar com https://).`);
    }
    if (nome) c.nome = nome;
    save();
    return i.reply({ embeds: [U.embed('🎨 Identidade atualizada', `**${c.nome}** • cor ${c.cor}`, { banner: true })], flags: MessageFlags.Ephemeral });
  }
  if (sub === 'canal') {
    const tipo = i.options.getString('tipo');
    const canal = i.options.getChannel('canal');
    c.canais[tipo] = canal.id;
    save();
    return U.responder(i, `✅ Canal **${tipo}** definido como <#${canal.id}>.`);
  }
  if (sub === 'cargo') {
    const tipo = i.options.getString('tipo');
    const cargo = i.options.getRole('cargo');
    c.cargos[tipo] = cargo.id;
    save();
    return U.responder(i, `✅ Cargo **${tipo}** definido como <@&${cargo.id}>.`);
  }
  if (sub === 'hierarquia-add') {
    const role = i.options.getRole('cargo');
    const tag = i.options.getString('tag');
    const posicao = i.options.getInteger('posicao');
    const atual = c.hierarquia.findIndex((x) => x.roleId === role.id);
    if (atual >= 0) c.hierarquia.splice(atual, 1);
    const pos = posicao ? Math.min(posicao - 1, c.hierarquia.length) : c.hierarquia.length;
    c.hierarquia.splice(pos, 0, { roleId: role.id, tag });
    save();
    H.agendarHierarquia(i.guild);
    return U.responder(i, `✅ <@&${role.id}> (${tag}) está na posição **${pos + 1}** da hierarquia.`);
  }
  if (sub === 'hierarquia-remover') {
    const role = i.options.getRole('cargo');
    const idx = c.hierarquia.findIndex((x) => x.roleId === role.id);
    if (idx < 0) return U.responder(i, 'Esse cargo não está na hierarquia.');
    c.hierarquia.splice(idx, 1);
    save();
    H.agendarHierarquia(i.guild);
    return U.responder(i, '✅ Cargo removido da hierarquia.');
  }
  if (sub === 'hierarquia-ver') {
    const txt = c.hierarquia.map((x, n) => `**${n + 1}.** <@&${x.roleId}> — \`${x.tag}\``).join('\n') || 'Vazia.';
    return i.reply({ embeds: [U.embed('📋 Ordem da hierarquia', txt)], flags: MessageFlags.Ephemeral });
  }
  if (sub === 'ver') {
    const canais = CANAIS.map(([nome, k]) => `**${nome}:** ${c.canais[k] ? `<#${c.canais[k]}>` : '❌ não definido'}`).join('\n');
    const cargos = CARGOS.map(([nome, k]) => `**${nome}:** ${c.cargos[k] ? `<@&${c.cargos[k]}>` : '❌ não definido'}`).join('\n');
    const e = U.embed('⚙️ Configuração atual')
      .addFields(U.campo('Identidade', `${c.nome} • ${c.cor}\nLogo: ${c.logo ? 'sim' : 'não'} • Banner: ${c.banner ? 'sim' : 'não'}`), U.campo('Canais', canais), U.campo('Cargos', cargos), U.campo('Hierarquia', `${c.hierarquia.length} cargo(s)`));
    return i.reply({ embeds: [e], flags: MessageFlags.Ephemeral });
  }
}

async function runPainel(i) {
  if (!(await U.exigirStaff(i))) return;
  const tipo = i.options.getString('tipo');
  const c = db().config;
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  if (tipo === 'hierarquia') {
    const msg = await i.channel.send({ embeds: [H.embedHierarquia(i.guild)] });
    c.paineis.hierarquia = { canalId: msg.channelId, msgId: msg.id };
    save();
    await H.atualizarHierarquia(i.guild);
    return i.editReply('✅ Painel de hierarquia enviado (atualiza sozinho a cada alteração).');
  }
  if (tipo === 'parcerias') {
    const msg = await i.channel.send(Parcerias.painel());
    c.paineis.parcerias = { canalId: msg.channelId, msgId: msg.id };
    save();
    return i.editReply('✅ Painel de parcerias enviado (atualiza com `/parceria`).');
  }
  await i.channel.send(Setagem.painel());
  return i.editReply('✅ Painel de registro enviado.');
}

async function runAjuda(i) {
  const e = U.embed('📖 Comandos do bot')
    .addFields(
      U.campo('Ação', '`/acao`'),
      U.campo('Registro', 'Use `/painel tipo:Registro` para publicar o formulário de entrada.'),
      U.campo('Hierarquia', '`/config hierarquia-add` • `/config hierarquia-remover` • `/config hierarquia-ver` • `/painel tipo:Hierarquia`'),
      U.campo('Parcerias', '`/parceria adicionar` • `/parceria remover` • `/parceria listar` • `/painel tipo:Parcerias`'),
      U.campo('Configuração', '`/config canal` • `/config cargo` • `/config identidade` • `/config ver`')
    );
  return i.reply({ embeds: [e], flags: MessageFlags.Ephemeral });
}

const comandos = [
  { data: configCmd, run: runConfig },
  { data: painelCmd, run: runPainel },
  { data: new SlashCommandBuilder().setName('ajuda').setDescription('Lista os comandos do bot').setDMPermission(false), run: runAjuda },
];

module.exports = { comandos };
