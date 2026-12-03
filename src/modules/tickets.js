const { ButtonStyle, StringSelectMenuBuilder, ChannelType, PermissionFlagsBits, AttachmentBuilder, MessageFlags } = require('discord.js');
const { db, save, registrar } = require('../db');
const U = require('../util');

const ids = ['ticket'];

function painel() {
  const tipos = db().config.ticketTipos.slice(0, 25);
  const select = new StringSelectMenuBuilder()
    .setCustomId('ticket:abrir')
    .setPlaceholder('Selecione o motivo do atendimento...')
    .addOptions(tipos.map((t) => ({ label: t.slice(0, 100), value: t.slice(0, 100) })));
  return {
    embeds: [U.embed('🎫 Central de Atendimento', 'Precisa falar com a gerência? Escolha o motivo no menu abaixo e um canal privado será criado para você.', { banner: true })],
    components: [U.linha(select)],
  };
}

async function transcricao(canal) {
  const todas = [];
  let antes;
  for (let n = 0; n < 10; n++) {
    const lote = await canal.messages.fetch({ limit: 100, ...(antes ? { before: antes } : {}) });
    if (!lote.size) break;
    todas.push(...lote.values());
    antes = lote.last().id;
    if (lote.size < 100) break;
  }
  todas.reverse();
  return todas
    .map((m) => {
      const hora = new Date(m.createdTimestamp).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
      const anexos = m.attachments.size ? ' ' + [...m.attachments.values()].map((a) => a.url).join(' ') : '';
      const emb = !m.content && m.embeds.length ? '[embed]' : '';
      return `[${hora}] ${m.author.tag}: ${m.content || ''}${emb}${anexos}`;
    })
    .join('\n');
}

async function abrir(i) {
  const c = db().config;
  const tipo = i.values[0];
  const guild = i.guild;
  // reseta o menu
  i.message.edit(painel()).catch(() => {});

  for (const [chId, t] of Object.entries(db().tickets)) {
    if (t.userId !== i.user.id) continue;
    if (guild.channels.cache.has(chId)) return U.responder(i, `Você já tem um ticket aberto: <#${chId}>`);
    delete db().tickets[chId];
  }

  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const n = ++db().contadores.ticket;
  const nome = `${U.semAcento(tipo).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20) || 'ticket'}-${String(n).padStart(4, '0')}`;
  const perms = [
    { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
    { id: i.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] },
    { id: i.client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.AttachFiles] },
  ];
  if (c.cargos.staff) perms.push({ id: c.cargos.staff, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] });

  let canal;
  try {
    canal = await guild.channels.create({
      name: nome,
      type: ChannelType.GuildText,
      parent: c.canais.ticketCategoria || null,
      permissionOverwrites: perms,
      topic: `Ticket #${n} • ${tipo} • ${i.user.tag}`,
    });
  } catch (e) {
    db().contadores.ticket--;
    console.error('Erro ao criar ticket:', e.message);
    return i.editReply('❌ Não consegui criar o canal do ticket. Avise a gerência (o bot precisa da permissão **Gerenciar Canais**).');
  }
  db().tickets[canal.id] = { userId: i.user.id, tipo, numero: n, aberto: Date.now(), assumidoPor: null };
  save();
  registrar('ticket_aberto', { userId: i.user.id, resumo: `#${n} ${tipo}` });

  await canal.send({
    content: `<@${i.user.id}>${c.cargos.staff ? ` <@&${c.cargos.staff}>` : ''}`,
    embeds: [U.embed(`🎫 Ticket #${n} — ${tipo}`, `Olá, <@${i.user.id}>! Descreva o seu assunto com o máximo de detalhes e aguarde um membro da gerência.`)],
    components: [U.linha(U.botao('ticket:assumir', 'Assumir', ButtonStyle.Primary, '🙋'), U.botao('ticket:fechar', 'Fechar', ButtonStyle.Danger, '🔒'))],
  });
  await U.logar(guild, '🎫 Ticket aberto', [U.campo('Membro', `<@${i.user.id}>`, true), U.campo('Tipo', tipo, true), U.campo('Canal', `<#${canal.id}>`, true)], 'tickets');
  return i.editReply(`✅ Ticket criado: <#${canal.id}>`);
}

async function componente(i, p) {
  const [acao] = p;
  if (i.isStringSelectMenu() && acao === 'abrir') return abrir(i);

  const t = db().tickets[i.channelId];
  if (!t) return U.responder(i, 'Este canal não é um ticket registrado.');

  if (i.isButton() && acao === 'assumir') {
    if (!U.isStaff(i.member)) return U.responder(i, '🚫 Apenas a staff pode assumir tickets.');
    if (t.assumidoPor) return U.responder(i, `Este ticket já foi assumido por <@${t.assumidoPor}>.`);
    t.assumidoPor = i.user.id;
    save();
    return i.reply(`🙋 <@${i.user.id}> assumiu este ticket.`);
  }

  if (i.isButton() && acao === 'fechar') {
    if (i.user.id !== t.userId && !U.isStaff(i.member)) return U.responder(i, '🚫 Só o dono do ticket ou a staff pode fechá-lo.');
    await i.reply('🔒 Fechando o ticket e salvando a transcrição... o canal será apagado em instantes.');
    const texto = await transcricao(i.channel).catch(() => '(não foi possível gerar a transcrição)');
    await U.enviar(i.guild, 'tickets', {
      embeds: [
        U.embed(`🔒 Ticket #${t.numero} fechado`).addFields(
          U.campo('Dono', `<@${t.userId}>`, true),
          U.campo('Tipo', t.tipo, true),
          U.campo('Assumido por', t.assumidoPor ? `<@${t.assumidoPor}>` : '—', true),
          U.campo('Fechado por', `<@${i.user.id}>`, true)
        ),
      ],
      files: [new AttachmentBuilder(Buffer.from(texto || '(vazio)', 'utf8'), { name: `ticket-${String(t.numero).padStart(4, '0')}.txt` })],
    });
    registrar('ticket_fechado', { userId: t.userId, por: i.user.id, resumo: `#${t.numero} ${t.tipo}` });
    delete db().tickets[i.channelId];
    save();
    setTimeout(() => i.channel.delete().catch(() => {}), 5000);
  }
}

module.exports = { ids, componente, painel };
