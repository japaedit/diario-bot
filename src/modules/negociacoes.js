const { ButtonStyle, StringSelectMenuBuilder, EmbedBuilder } = require('discord.js');
const { db, registrar } = require('../db');
const U = require('../util');

const ids = ['neg'];
const TIPOS = {
  compra: { nome: 'Compra', emoji: '🛒', parte: 'Vendedor' },
  venda: { nome: 'Venda', emoji: '💰', parte: 'Comprador' },
  troca: { nome: 'Troca', emoji: '🔁', parte: 'Com quem' },
  encomenda: { nome: 'Encomenda', emoji: '📦', parte: 'Cliente' },
};

function painel() {
  const select = new StringSelectMenuBuilder()
    .setCustomId('neg:tipo')
    .setPlaceholder('Escolha o tipo de negociação...')
    .addOptions(Object.entries(TIPOS).map(([value, t]) => ({ label: t.nome, value, emoji: t.emoji })));
  return {
    embeds: [U.embed('🤝 Negociações', 'Registre compras, vendas, trocas e encomendas da organização.\nEscolha o tipo no menu abaixo e preencha os dados.', { banner: true })],
    components: [U.linha(select)],
  };
}

async function componente(i, p) {
  const [acao, extra, autorId] = p;

  if (i.isStringSelectMenu() && acao === 'tipo') {
    const m = db().membros[i.user.id];
    if (!m || m.status === 'desligado') {
      await U.responder(i, 'Você não está registrado como membro ativo.');
    } else {
      const t = TIPOS[i.values[0]];
      await i.showModal(
        U.modal(`neg:enviar:${i.values[0]}`, `Registrar ${t.nome}`, [
          { id: 'item', label: 'Item', max: 60 },
          { id: 'qtd', label: 'Quantidade', max: 9 },
          { id: 'valor', label: 'Valor total', max: 20, ph: 'Ex.: 50.000' },
          { id: 'parte', label: t.parte, max: 60 },
          { id: 'obs', label: 'Observação', max: 300, longo: true, obrigatorio: false },
        ])
      );
    }
    // reseta a seleção do menu
    return i.message.edit(painel()).catch(() => {});
  }

  if (i.isModalSubmit() && acao === 'enviar') {
    const t = TIPOS[extra];
    const item = i.fields.getTextInputValue('item').trim();
    const qtd = U.inteiro(i.fields.getTextInputValue('qtd'));
    const valor = i.fields.getTextInputValue('valor').trim();
    const parte = i.fields.getTextInputValue('parte').trim();
    const obs = (i.fields.getTextInputValue('obs') || '').trim();
    if (!qtd) return U.responder(i, '❌ Quantidade inválida.');
    const pendente = extra === 'encomenda';
    const m = db().membros[i.user.id];
    const e = U.embed(`${t.emoji} ${t.nome}`).addFields(
      U.campo('Responsável', `<@${i.user.id}> (${m?.nome || '—'} | ${m?.gameId || '—'})`),
      U.campo('Item', item, true),
      U.campo('Quantidade', U.fmt(qtd), true),
      U.campo('Valor', valor, true),
      U.campo(t.parte, parte),
      U.campo('Obs.', obs),
      U.campo('Status', pendente ? '🟡 Em andamento' : '✅ Concluída')
    );
    const payload = { embeds: [e] };
    if (pendente) {
      payload.components = [
        U.linha(
          U.botao(`neg:concluir:x:${i.user.id}`, 'Concluir', ButtonStyle.Success, '✅'),
          U.botao(`neg:cancelar:x:${i.user.id}`, 'Cancelar', ButtonStyle.Danger, '❌')
        ),
      ];
    }
    const msg = await U.enviar(i.guild, 'negociacoes', payload);
    if (!msg) return U.responder(i, '⚠️ Configure o canal de negociações (ou o de logs) com `/config canal`.');
    registrar('negociacao', { userId: i.user.id, subtipo: extra, resumo: `${t.nome}: ${qtd}x ${item} (${valor})` });
    return U.responder(i, `✅ ${t.nome} registrada em <#${msg.channelId}>.`);
  }

  if (i.isButton() && (acao === 'concluir' || acao === 'cancelar')) {
    if (i.user.id !== autorId && !U.isStaff(i.member)) return U.responder(i, '🚫 Só o responsável ou a staff pode alterar esta negociação.');
    const e = EmbedBuilder.from(i.message.embeds[0]);
    const idx = (e.data.fields || []).findIndex((f) => f.name === 'Status');
    const novo = acao === 'concluir' ? `✅ Concluída por <@${i.user.id}>` : `❌ Cancelada por <@${i.user.id}>`;
    if (idx >= 0) e.spliceFields(idx, 1, U.campo('Status', novo));
    registrar('negociacao_status', { userId: i.user.id, resumo: acao });
    return i.update({ embeds: [e], components: [] });
  }
}

module.exports = { ids, componente, painel };
