const { ButtonStyle, EmbedBuilder } = require('discord.js');
const { db, save, registrar } = require('../db');
const U = require('../util');
const H = require('../hierarquia');

const ids = ['setagem'];

function painel() {
  return {
    embeds: [
      U.embed(
        '📝 Solicitação de Setagem',
        'Quer fazer parte da organização?\n\nClique no botão abaixo, informe seu **nome** e seu **ID no jogo** e aguarde a aprovação da gerência.\nAo ser aprovado, você recebe seus cargos e seu apelido é ajustado automaticamente.',
        { banner: true }
      ),
    ],
    components: [U.linha(U.botao('setagem:abrir', 'Solicitar Setagem', ButtonStyle.Success, '📝'))],
  };
}

async function componente(i, p) {
  const [acao, uid] = p;
  const c = db().config;

  if (i.isButton() && acao === 'abrir') {
    const m = db().membros[i.user.id];
    if (m && m.status !== 'desligado') return U.responder(i, '✅ Você já está registrado no sistema.');
    if (db().setagens[i.user.id]) return U.responder(i, '⏳ Você já tem uma solicitação aguardando aprovação.');
    return i.showModal(
      U.modal('setagem:enviar', 'Solicitação de Setagem', [
        { id: 'nome', label: 'Nome do personagem', max: 40, ph: 'Ex.: João Silva' },
        { id: 'gameid', label: 'ID no jogo', max: 12, ph: 'Ex.: 1234' },
        { id: 'recrutador', label: 'Quem te recrutou?', max: 60, obrigatorio: false },
      ])
    );
  }

  if (i.isModalSubmit() && acao === 'enviar') {
    if (!c.canais.aprovacao) return U.responder(i, '⚠️ O canal de aprovação ainda não foi configurado. Avise a gerência.');
    const nome = i.fields.getTextInputValue('nome').trim();
    const gameId = i.fields.getTextInputValue('gameid').trim();
    const recrutador = (i.fields.getTextInputValue('recrutador') || '').trim() || '—';
    const e = U.embed('📝 Nova solicitação de setagem')
      .addFields(
        U.campo('Usuário', `<@${i.user.id}>`, true),
        U.campo('Nome', nome, true),
        U.campo('ID', gameId, true),
        U.campo('Recrutador', recrutador)
      )
      .setThumbnail(i.user.displayAvatarURL());
    const msg = await U.enviar(i.guild, 'aprovacao', {
      embeds: [e],
      components: [
        U.linha(
          U.botao(`setagem:aprovar:${i.user.id}`, 'Aprovar', ButtonStyle.Success, '✅'),
          U.botao(`setagem:recusar:${i.user.id}`, 'Recusar', ButtonStyle.Danger, '❌')
        ),
      ],
    });
    if (!msg) return U.responder(i, '⚠️ Não consegui enviar a solicitação. Avise a gerência.');
    db().setagens[i.user.id] = { nome, gameId, recrutador, msgId: msg.id, canalId: msg.channelId };
    save();
    return U.responder(i, '✅ Solicitação enviada! Aguarde a aprovação da gerência.');
  }

  if (i.isButton() && acao === 'aprovar') {
    if (!(await U.exigirStaff(i))) return;
    const s = db().setagens[uid];
    if (!s) return U.responder(i, 'Essa solicitação já foi processada.');
    await i.deferUpdate();
    const gm = await i.guild.members.fetch(uid).catch(() => null);
    const base = EmbedBuilder.from(i.message.embeds[0]);
    if (!gm) {
      delete db().setagens[uid];
      save();
      return i.editReply({ embeds: [base.setColor(0x95a5a6).addFields(U.campo('Status', '⚠️ O usuário saiu do servidor.'))], components: [] });
    }
    const antigo = db().membros[uid];
    db().membros[uid] = {
      nome: s.nome,
      gameId: s.gameId,
      cargoId: null,
      status: 'ativo',
      entrada: Date.now(),
      advertencias: antigo?.advertencias || [],
      historico: [...(antigo?.historico || []), { tipo: 'setagem', ts: Date.now(), por: i.user.id }],
    };
    const avisos = [];
    try {
      if (c.cargos.desligado && gm.roles.cache.has(c.cargos.desligado)) await gm.roles.remove(c.cargos.desligado);
      if (c.cargos.membro) await gm.roles.add(c.cargos.membro);
      const ok = c.hierarquia.length ? await H.aplicarCargo(gm, c.hierarquia.length - 1) : await H.atualizarNick(gm);
      if (!ok) avisos.push('apelido não alterado');
    } catch {
      avisos.push('não consegui dar os cargos (o cargo do bot precisa ficar acima deles)');
    }
    delete db().setagens[uid];
    save();
    registrar('setagem', { userId: uid, por: i.user.id, resumo: `${s.nome} | ${s.gameId}` });
    await U.logar(i.guild, '✅ Setagem aprovada', [
      U.campo('Membro', `<@${uid}>`, true),
      U.campo('Aprovado por', `<@${i.user.id}>`, true),
      U.campo('Dados', `${s.nome} | ${s.gameId}`),
    ]);
    const status = `✅ Aprovado por <@${i.user.id}>${avisos.length ? `\n⚠️ ${avisos.join('; ')}` : ''}`;
    return i.editReply({ embeds: [base.setColor(0x2ecc71).addFields(U.campo('Status', status))], components: [] });
  }

  if (i.isButton() && acao === 'recusar') {
    if (!(await U.exigirStaff(i))) return;
    if (!db().setagens[uid]) return U.responder(i, 'Essa solicitação já foi processada.');
    return i.showModal(U.modal(`setagem:recusarmodal:${uid}`, 'Recusar setagem', [{ id: 'motivo', label: 'Motivo da recusa', longo: true, max: 300 }]));
  }

  if (i.isModalSubmit() && acao === 'recusarmodal') {
    if (!(await U.exigirStaff(i))) return;
    const s = db().setagens[uid];
    if (!s) return U.responder(i, 'Essa solicitação já foi processada.');
    const motivo = i.fields.getTextInputValue('motivo').trim();
    delete db().setagens[uid];
    save();
    registrar('setagem_recusada', { userId: uid, por: i.user.id, resumo: motivo });
    const alvo = await i.client.users.fetch(uid).catch(() => null);
    if (alvo) await alvo.send(`❌ Sua solicitação de setagem na **${c.nome}** foi recusada.\nMotivo: ${motivo}`).catch(() => {});
    const base = EmbedBuilder.from(i.message.embeds[0]);
    return i.update({
      embeds: [base.setColor(0xe74c3c).addFields(U.campo('Status', `❌ Recusado por <@${i.user.id}>\nMotivo: ${motivo}`))],
      components: [],
    });
  }
}

module.exports = { ids, componente, painel };
