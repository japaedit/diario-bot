const { SlashCommandBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { db, save, registrar } = require('../db');
const U = require('../util');

const ids = ['farm'];
const medalha = (n) => ['🥇', '🥈', '🥉'][n] || `**${n + 1}.**`;

function painel() {
  return {
    embeds: [
      U.embed(
        '🌾 Controle de Farms',
        'Registre aqui tudo o que você farmou — sem planilhas.\n\n• **Registrar Farm:** informe o item e a quantidade.\n• **Meu Farm:** veja o seu total no ciclo atual.\n• **Ranking:** veja quem mais farmou no ciclo.',
        { banner: true }
      ),
    ],
    components: [
      U.linha(
        U.botao('farm:abrir', 'Registrar Farm', ButtonStyle.Success, '🌾'),
        U.botao('farm:meu', 'Meu Farm', ButtonStyle.Primary, '📦'),
        U.botao('farm:ranking', 'Ranking', ButtonStyle.Secondary, '🏆')
      ),
    ],
  };
}

function totaisPorUsuario(desde) {
  const map = {};
  for (const f of db().farms) if (f.ts >= desde) map[f.userId] = (map[f.userId] || 0) + f.qtd;
  return Object.entries(map).sort((a, b) => b[1] - a[1]);
}

function embedRanking() {
  const c = db().config;
  const lista = totaisPorUsuario(c.cicloFarm);
  const linhas = lista.slice(0, 15).map(([id, q], n) => `${medalha(n)} <@${id}> — **${U.fmt(q)}**`).join('\n') || '_Nenhum farm registrado neste ciclo._';
  const porItem = {};
  for (const f of db().farms) if (f.ts >= c.cicloFarm) porItem[f.item] = (porItem[f.item] || 0) + f.qtd;
  const itens = Object.entries(porItem).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `• ${k}: **${U.fmt(v)}**`).join('\n');
  const e = U.embed('🏆 Ranking de Farms', `Ciclo iniciado em ${c.cicloFarm ? U.quando(c.cicloFarm) : 'o começo'}\n\n${linhas}`);
  if (itens) e.addFields(U.campo('Totais por item', itens));
  return e;
}

function embedMembro(userId) {
  const c = db().config;
  const meus = db().farms.filter((f) => f.userId === userId);
  const ciclo = meus.filter((f) => f.ts >= c.cicloFarm);
  const soma = (l) => l.reduce((s, f) => s + f.qtd, 0);
  const porItem = {};
  for (const f of ciclo) porItem[f.item] = (porItem[f.item] || 0) + f.qtd;
  const itens = Object.entries(porItem).sort((a, b) => b[1] - a[1]).map(([k, v]) => `• ${k}: **${U.fmt(v)}**`).join('\n') || '—';
  return U.embed(`📦 Farm de ${db().membros[userId]?.nome || 'membro'}`).addFields(
    U.campo('Ciclo atual', U.fmt(soma(ciclo)), true),
    U.campo('Total geral', U.fmt(soma(meus)), true),
    U.campo('Por item (ciclo)', itens)
  );
}

async function componente(i, p) {
  const [acao] = p;

  if (i.isButton() && acao === 'abrir') {
    const m = db().membros[i.user.id];
    if (!m || m.status === 'desligado') return U.responder(i, 'Você não está registrado como membro ativo.');
    return i.showModal(
      U.modal('farm:enviar', 'Registrar Farm', [
        { id: 'item', label: 'Item farmado', max: 40, ph: 'Ex.: Pólvora' },
        { id: 'qtd', label: 'Quantidade', max: 9, ph: 'Ex.: 250' },
        { id: 'obs', label: 'Observação', max: 200, obrigatorio: false },
      ])
    );
  }

  if (i.isModalSubmit() && acao === 'enviar') {
    const item = i.fields.getTextInputValue('item').trim();
    const qtd = U.inteiro(i.fields.getTextInputValue('qtd'));
    const obs = (i.fields.getTextInputValue('obs') || '').trim();
    if (!qtd) return U.responder(i, '❌ Quantidade inválida. Use apenas números inteiros maiores que zero.');
    db().farms.push({ userId: i.user.id, item, qtd, ts: Date.now() });
    save();
    registrar('farm', { userId: i.user.id, resumo: `${qtd}x ${item}` });
    const m = db().membros[i.user.id];
    await U.logar(
      i.guild,
      '🌾 Farm registrado',
      [U.campo('Membro', `<@${i.user.id}> (${m?.nome || '—'} | ${m?.gameId || '—'})`), U.campo('Item', item, true), U.campo('Quantidade', U.fmt(qtd), true), U.campo('Obs.', obs)],
      'farms'
    );
    const ciclo = db().config.cicloFarm;
    const totalItem = db().farms.filter((f) => f.userId === i.user.id && f.ts >= ciclo && f.item.toLowerCase() === item.toLowerCase()).reduce((s, f) => s + f.qtd, 0);
    return U.responder(i, `✅ Registrado: **${U.fmt(qtd)}x ${item}**. Seu total de ${item} no ciclo: **${U.fmt(totalItem)}**.`);
  }

  if (i.isButton() && acao === 'meu') return i.reply({ embeds: [embedMembro(i.user.id)], flags: MessageFlags.Ephemeral });
  if (i.isButton() && acao === 'ranking') return i.reply({ embeds: [embedRanking()], flags: MessageFlags.Ephemeral });
}

const comandos = [
  {
    data: new SlashCommandBuilder().setName('farms').setDescription('Gerenciamento de farms').setDMPermission(false)
      .addSubcommand((s) => s.setName('ranking').setDescription('Ranking de farms do ciclo atual'))
      .addSubcommand((s) => s.setName('membro').setDescription('Farms de um membro').addUserOption((o) => o.setName('membro').setDescription('Membro (padrão: você)')))
      .addSubcommand((s) => s.setName('zerar').setDescription('Inicia um novo ciclo de farms (o histórico é mantido)')),
    run: async (i) => {
      const sub = i.options.getSubcommand();
      if (sub === 'ranking') return i.reply({ embeds: [embedRanking()] });
      if (sub === 'membro') {
        const alvo = i.options.getUser('membro') || i.user;
        return i.reply({ embeds: [embedMembro(alvo.id)] });
      }
      if (!(await U.exigirStaff(i))) return;
      const fechado = embedRanking();
      db().config.cicloFarm = Date.now();
      save();
      registrar('farm_ciclo', { userId: i.user.id, resumo: 'Novo ciclo de farms iniciado' });
      await U.enviar(i.guild, 'farms', { content: '📅 **Ciclo de farms encerrado.** Resultado final:', embeds: [fechado] });
      return i.reply('✅ Novo ciclo de farms iniciado. O ranking do ciclo anterior foi enviado ao canal de farms.');
    },
  },
];

module.exports = { ids, comandos, componente, painel };
