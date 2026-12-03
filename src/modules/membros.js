const { SlashCommandBuilder, ButtonStyle, EmbedBuilder, MessageFlags } = require('discord.js');
const { db, save, registrar } = require('../db');
const U = require('../util');
const H = require('../hierarquia');

const ids = ['deslig'];
const cfg = () => db().config;

function painelDesligamento() {
  return {
    embeds: [
      U.embed(
        '🚪 Solicitação de Desligamento',
        'Quer sair da organização? Clique no botão abaixo e informe o motivo.\nSua solicitação será analisada pela gerência.',
        { banner: true }
      ),
    ],
    components: [U.linha(U.botao('deslig:abrir', 'Solicitar Desligamento', ButtonStyle.Danger, '🚪'))],
  };
}

async function mover(i, dir) {
  if (!(await U.exigirStaff(i))) return;
  const alvo = i.options.getMember('membro');
  const motivo = i.options.getString('motivo') || 'Não informado';
  const h = cfg().hierarquia;
  if (!alvo) return U.responder(i, 'Membro não encontrado no servidor.');
  if (!h.length) return U.responder(i, 'Configure a hierarquia primeiro com `/config hierarquia-add`.');
  const m = db().membros[alvo.id];
  if (!m || m.status === 'desligado') return U.responder(i, 'Esse membro não está ativo no sistema.');

  const atual = h.findIndex((x) => x.roleId === m.cargoId);
  let novo;
  if (atual < 0) {
    if (dir > 0) return U.responder(i, 'Esse membro ainda não tem cargo na hierarquia.');
    novo = h.length - 1;
  } else {
    novo = atual + dir;
  }
  if (novo < 0) return U.responder(i, 'Esse membro já está no cargo mais alto.');
  if (novo >= h.length) return U.responder(i, 'Esse membro já está no cargo mais baixo. Para removê-lo, use `/desligar`.');

  await i.deferReply();
  const de = m.cargoId;
  let nickOk;
  try {
    nickOk = await H.aplicarCargo(alvo, novo);
  } catch {
    return i.editReply('❌ Não consegui alterar os cargos. Coloque o cargo do bot **acima** dos cargos da hierarquia.');
  }
  const tipo = dir < 0 ? 'promocao' : 'rebaixamento';
  m.historico.push({ tipo, ts: Date.now(), por: i.user.id, de, para: h[novo].roleId, motivo });
  save();
  registrar(tipo, { userId: alvo.id, por: i.user.id, motivo, resumo: `${dir < 0 ? 'Promovido' : 'Rebaixado'} para ${h[novo].tag || ''}` });

  const e = U.embed(dir < 0 ? '⬆️ Promoção' : '⬇️ Rebaixamento').addFields(
    U.campo('Membro', `<@${alvo.id}>`, true),
    U.campo('Por', `<@${i.user.id}>`, true),
    U.campo('De → Para', `${de ? `<@&${de}>` : '—'} → <@&${h[novo].roleId}>`),
    U.campo('Motivo', motivo)
  );
  if (!nickOk) e.setFooter({ text: 'Apelido não alterado (sem permissão)' });
  await U.enviar(i.guild, 'logs', { embeds: [e] });
  return i.editReply({ embeds: [e] });
}

async function advertir(i) {
  if (!(await U.exigirStaff(i))) return;
  const alvo = i.options.getUser('membro');
  const motivo = i.options.getString('motivo');
  const m = db().membros[alvo.id];
  if (!m || m.status === 'desligado') return U.responder(i, 'Esse membro não está ativo no sistema.');
  m.advertencias.push({ motivo, por: i.user.id, ts: Date.now() });
  m.historico.push({ tipo: 'advertencia', ts: Date.now(), por: i.user.id, motivo });
  save();
  registrar('advertencia', { userId: alvo.id, por: i.user.id, motivo, resumo: motivo });
  const e = U.embed('⚠️ Advertência').addFields(
    U.campo('Membro', `<@${alvo.id}>`, true),
    U.campo('Por', `<@${i.user.id}>`, true),
    U.campo('Total de advertências', String(m.advertencias.length), true),
    U.campo('Motivo', motivo)
  );
  await U.enviar(i.guild, 'logs', { embeds: [e] });
  await alvo.send(`⚠️ Você recebeu uma advertência na **${cfg().nome}**.\nMotivo: ${motivo}\nTotal: ${m.advertencias.length}`).catch(() => {});
  return i.reply({ embeds: [e] });
}

async function removerAdvertencia(i) {
  if (!(await U.exigirStaff(i))) return;
  const alvo = i.options.getUser('membro');
  const n = i.options.getInteger('numero');
  const m = db().membros[alvo.id];
  if (!m || !m.advertencias[n - 1]) return U.responder(i, 'Advertência não encontrada. Veja os números em `/ficha`.');
  const [rem] = m.advertencias.splice(n - 1, 1);
  save();
  registrar('advertencia_removida', { userId: alvo.id, por: i.user.id, resumo: rem.motivo });
  await U.logar(i.guild, '🧹 Advertência removida', [U.campo('Membro', `<@${alvo.id}>`, true), U.campo('Por', `<@${i.user.id}>`, true), U.campo('Era', rem.motivo)]);
  return U.responder(i, `✅ Advertência #${n} de <@${alvo.id}> removida.`);
}

async function desligar(i) {
  if (!(await U.exigirStaff(i))) return;
  const alvo = i.options.getUser('membro');
  const motivo = i.options.getString('motivo') || 'Não informado';
  await i.deferReply();
  const r = await H.desligarMembro(i.guild, alvo.id, motivo, i.user.id);
  if (!r.ok) return i.editReply(`❌ ${r.erro}`);
  return i.editReply(`🚪 <@${alvo.id}> foi desligado(a).${r.avisos.length ? `\n⚠️ ${r.avisos.join(' ')}` : ''}`);
}

async function atualizar(i) {
  if (!(await U.exigirStaff(i))) return;
  const alvo = i.options.getMember('membro');
  if (!alvo) return U.responder(i, 'Membro não encontrado no servidor.');
  const nome = i.options.getString('nome');
  const gameId = i.options.getString('id');
  const role = i.options.getRole('cargo');
  const c = cfg();
  let m = db().membros[alvo.id];
  if (!m) {
    if (!nome || !gameId) return U.responder(i, 'Esse membro ainda não está no sistema. Informe `nome` e `id` para registrá-lo.');
    m = db().membros[alvo.id] = { nome, gameId, cargoId: null, status: 'ativo', entrada: Date.now(), advertencias: [], historico: [] };
  }
  let idx = -1;
  if (role) {
    idx = c.hierarquia.findIndex((x) => x.roleId === role.id);
    if (idx < 0) return U.responder(i, 'Esse cargo não faz parte da hierarquia configurada.');
  }
  await i.deferReply();
  if (nome) m.nome = nome;
  if (gameId) m.gameId = gameId;
  const avisos = [];
  try {
    if (m.status === 'desligado') {
      m.status = 'ativo';
      if (c.cargos.desligado && alvo.roles.cache.has(c.cargos.desligado)) await alvo.roles.remove(c.cargos.desligado);
    }
    if (c.cargos.membro && !alvo.roles.cache.has(c.cargos.membro)) await alvo.roles.add(c.cargos.membro);
    const ok = role ? await H.aplicarCargo(alvo, idx) : await H.atualizarNick(alvo);
    if (!ok) avisos.push('Não consegui alterar o apelido.');
  } catch {
    avisos.push('Não consegui alterar os cargos (o cargo do bot precisa ficar acima deles).');
  }
  m.historico.push({ tipo: 'atualizacao', ts: Date.now(), por: i.user.id });
  save();
  registrar('atualizacao', { userId: alvo.id, por: i.user.id, resumo: `${m.nome} | ${m.gameId}` });
  await U.logar(i.guild, '🔄 Membro atualizado', [
    U.campo('Membro', `<@${alvo.id}>`, true),
    U.campo('Por', `<@${i.user.id}>`, true),
    U.campo('Dados', `${m.nome} | ${m.gameId}${role ? `\nCargo: <@&${role.id}>` : ''}`),
  ]);
  return i.editReply(`✅ <@${alvo.id}> atualizado: **${m.nome} | ${m.gameId}**${avisos.length ? `\n⚠️ ${avisos.join(' ')}` : ''}`);
}

async function ficha(i) {
  const alvo = i.options.getUser('membro') || i.user;
  if (alvo.id !== i.user.id && !(await U.exigirStaff(i))) return;
  const m = db().membros[alvo.id];
  if (!m) return U.responder(i, 'Esse usuário não está registrado no sistema.');
  const advs = m.advertencias.length
    ? m.advertencias.map((a, n) => `**${n + 1}.** ${a.motivo} — ${U.quando(a.ts)}`).slice(-5).join('\n')
    : 'Nenhuma';
  const hist = m.historico.slice(-5).map((x) => `• ${x.tipo} — ${U.quando(x.ts)}`).join('\n') || '—';
  const e = U.embed(`📇 Ficha de ${m.nome}`)
    .setThumbnail(alvo.displayAvatarURL())
    .addFields(
      U.campo('Usuário', `<@${alvo.id}>`, true),
      U.campo('ID', m.gameId, true),
      U.campo('Status', m.status, true),
      U.campo('Cargo', m.cargoId ? `<@&${m.cargoId}>` : '—', true),
      U.campo('Entrada', U.quando(m.entrada), true),
      U.campo(`Advertências (${m.advertencias.length})`, advs),
      U.campo('Últimos eventos', hist)
    );
  return i.reply({ embeds: [e], flags: MessageFlags.Ephemeral });
}

const comandos = [
  {
    data: new SlashCommandBuilder().setName('promover').setDescription('Promove um membro ao próximo cargo da hierarquia').setDMPermission(false)
      .addUserOption((o) => o.setName('membro').setDescription('Membro').setRequired(true))
      .addStringOption((o) => o.setName('motivo').setDescription('Motivo da promoção')),
    run: (i) => mover(i, -1),
  },
  {
    data: new SlashCommandBuilder().setName('rebaixar').setDescription('Rebaixa um membro ao cargo anterior da hierarquia').setDMPermission(false)
      .addUserOption((o) => o.setName('membro').setDescription('Membro').setRequired(true))
      .addStringOption((o) => o.setName('motivo').setDescription('Motivo do rebaixamento')),
    run: (i) => mover(i, 1),
  },
  {
    data: new SlashCommandBuilder().setName('advertir').setDescription('Aplica uma advertência a um membro').setDMPermission(false)
      .addUserOption((o) => o.setName('membro').setDescription('Membro').setRequired(true))
      .addStringOption((o) => o.setName('motivo').setDescription('Motivo').setRequired(true).setMaxLength(300)),
    run: advertir,
  },
  {
    data: new SlashCommandBuilder().setName('advertencia-remover').setDescription('Remove uma advertência de um membro').setDMPermission(false)
      .addUserOption((o) => o.setName('membro').setDescription('Membro').setRequired(true))
      .addIntegerOption((o) => o.setName('numero').setDescription('Número da advertência (veja em /ficha)').setRequired(true).setMinValue(1)),
    run: removerAdvertencia,
  },
  {
    data: new SlashCommandBuilder().setName('desligar').setDescription('Desliga um membro (remove cargos e apelido, sem expulsar)').setDMPermission(false)
      .addUserOption((o) => o.setName('membro').setDescription('Membro').setRequired(true))
      .addStringOption((o) => o.setName('motivo').setDescription('Motivo do desligamento').setMaxLength(300)),
    run: desligar,
  },
  {
    data: new SlashCommandBuilder().setName('atualizar').setDescription('Atualiza nome, ID ou cargo de um membro (e registra se for novo)').setDMPermission(false)
      .addUserOption((o) => o.setName('membro').setDescription('Membro').setRequired(true))
      .addStringOption((o) => o.setName('nome').setDescription('Novo nome').setMaxLength(40))
      .addStringOption((o) => o.setName('id').setDescription('Novo ID no jogo').setMaxLength(12))
      .addRoleOption((o) => o.setName('cargo').setDescription('Novo cargo (da hierarquia)')),
    run: atualizar,
  },
  {
    data: new SlashCommandBuilder().setName('ficha').setDescription('Mostra a ficha de um membro').setDMPermission(false)
      .addUserOption((o) => o.setName('membro').setDescription('Membro (padrão: você)')),
    run: ficha,
  },
];

async function componente(i, p) {
  const [acao, uid] = p;

  if (i.isButton() && acao === 'abrir') {
    const m = db().membros[i.user.id];
    if (!m || m.status === 'desligado') return U.responder(i, 'Você não está registrado como membro ativo.');
    if (db().desligamentos[i.user.id]) return U.responder(i, '⏳ Você já tem uma solicitação pendente.');
    return i.showModal(U.modal('deslig:enviar', 'Solicitação de Desligamento', [{ id: 'motivo', label: 'Motivo', longo: true, max: 400 }]));
  }

  if (i.isModalSubmit() && acao === 'enviar') {
    if (!cfg().canais.desligamentos) return U.responder(i, '⚠️ O canal de desligamentos ainda não foi configurado. Avise a gerência.');
    const m = db().membros[i.user.id];
    const motivo = i.fields.getTextInputValue('motivo').trim();
    const e = U.embed('🚪 Solicitação de desligamento')
      .addFields(U.campo('Membro', `<@${i.user.id}>`, true), U.campo('Dados', `${m.nome} | ${m.gameId}`, true), U.campo('Motivo', motivo))
      .setThumbnail(i.user.displayAvatarURL());
    const msg = await U.enviar(i.guild, 'desligamentos', {
      embeds: [e],
      components: [U.linha(U.botao(`deslig:aprovar:${i.user.id}`, 'Aprovar', ButtonStyle.Success, '✅'), U.botao(`deslig:recusar:${i.user.id}`, 'Recusar', ButtonStyle.Danger, '❌'))],
    });
    if (!msg) return U.responder(i, '⚠️ Não consegui enviar a solicitação. Avise a gerência.');
    db().desligamentos[i.user.id] = { motivo, msgId: msg.id };
    save();
    return U.responder(i, '✅ Solicitação enviada para a gerência.');
  }

  if (i.isButton() && (acao === 'aprovar' || acao === 'recusar')) {
    if (!(await U.exigirStaff(i))) return;
    const s = db().desligamentos[uid];
    if (!s) return U.responder(i, 'Essa solicitação já foi processada.');
    await i.deferUpdate();
    const base = EmbedBuilder.from(i.message.embeds[0]);
    delete db().desligamentos[uid];
    save();
    if (acao === 'aprovar') {
      const r = await H.desligarMembro(i.guild, uid, `Solicitado pelo próprio membro: ${s.motivo}`, i.user.id);
      const extra = r.ok && r.avisos.length ? `\n⚠️ ${r.avisos.join(' ')}` : '';
      return i.editReply({ embeds: [base.setColor(0x2ecc71).addFields(U.campo('Status', `✅ Aprovado por <@${i.user.id}>${extra}`))], components: [] });
    }
    return i.editReply({ embeds: [base.setColor(0xe74c3c).addFields(U.campo('Status', `❌ Recusado por <@${i.user.id}>`))], components: [] });
  }
}

module.exports = { ids, comandos, componente, painelDesligamento };
