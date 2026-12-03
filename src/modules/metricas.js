const { SlashCommandBuilder } = require('discord.js');
const { db } = require('../db');
const U = require('../util');

const DIA = 24 * 60 * 60 * 1000;
const TIPOS = [
  ['setagem', 'Setagens'], ['promocao', 'Promoções'], ['rebaixamento', 'Rebaixamentos'], ['advertencia', 'Advertências'],
  ['desligamento', 'Desligamentos'], ['afastamento', 'Afastamentos'], ['farm', 'Farms'], ['acao', 'Ações'],
  ['bau', 'Baús'], ['negociacao', 'Negociações'], ['ticket_aberto', 'Tickets'], ['parceria', 'Parcerias'],
];

function geral() {
  const d = db();
  const ms = Object.values(d.membros);
  const conta = (s) => ms.filter((m) => m.status === s).length;
  const desde30 = Date.now() - 30 * DIA;
  const acoes = d.registros.filter((r) => r.tipo === 'acao' && r.ts >= desde30);
  const vit = acoes.filter((r) => r.resultado === 'vitoria').length;
  const farmCiclo = d.farms.filter((f) => f.ts >= d.config.cicloFarm).reduce((s, f) => s + f.qtd, 0);
  const negs = d.registros.filter((r) => r.tipo === 'negociacao' && r.ts >= desde30);
  const porTipo = (t) => negs.filter((r) => r.subtipo === t).length;
  const advAtivas = ms.reduce((s, m) => s + m.advertencias.length, 0);
  return U.embed('📊 Métricas da FAC').addFields(
    U.campo('👥 Membros', `Ativos: **${conta('ativo')}**\nAfastados: **${conta('afastado')}**\nDesligados: **${conta('desligado')}**`, true),
    U.campo('⚠️ Advertências ativas', `**${advAtivas}**`, true),
    U.campo('🌾 Farms', `Ciclo atual: **${U.fmt(farmCiclo)}**\nTotal: **${U.fmt(d.farms.reduce((s, f) => s + f.qtd, 0))}**`, true),
    U.campo('⚔️ Ações (30 dias)', `Total: **${acoes.length}**\nVitórias: **${vit}**\nDerrotas: **${acoes.length - vit}**`, true),
    U.campo('🤝 Negociações (30 dias)', `Compras: **${porTipo('compra')}** • Vendas: **${porTipo('venda')}**\nTrocas: **${porTipo('troca')}** • Encomendas: **${porTipo('encomenda')}**`, true),
    U.campo('🎫 Outros', `Tickets abertos: **${Object.keys(d.tickets).length}**\nParcerias: **${d.parcerias.length}**`, true)
  );
}

function doMembro(userId) {
  const d = db();
  const m = d.membros[userId];
  if (!m) return null;
  const farmsMeus = d.farms.filter((f) => f.userId === userId);
  const ciclo = farmsMeus.filter((f) => f.ts >= d.config.cicloFarm).reduce((s, f) => s + f.qtd, 0);
  const acoes = d.registros.filter((r) => r.tipo === 'acao' && r.participantes?.includes(userId));
  const vit = acoes.filter((r) => r.resultado === 'vitoria').length;
  const meus = d.registros.filter((r) => r.userId === userId);
  const cont = (t) => meus.filter((r) => r.tipo === t).length;
  return U.embed(`📈 Métricas de ${m.nome}`).addFields(
    U.campo('Status', m.status, true),
    U.campo('Cargo', m.cargoId ? `<@&${m.cargoId}>` : '—', true),
    U.campo('Entrada', U.quando(m.entrada), true),
    U.campo('🌾 Farms', `Ciclo: **${U.fmt(ciclo)}**\nTotal: **${U.fmt(farmsMeus.reduce((s, f) => s + f.qtd, 0))}**`, true),
    U.campo('⚔️ Ações', `Participações: **${acoes.length}**\nVitórias: **${vit}**`, true),
    U.campo('📋 Registros', `Advertências: **${m.advertencias.length}**\nBaú: **${cont('bau')}** • Negociações: **${cont('negociacao')}**\nTickets: **${cont('ticket_aberto')}**`, true)
  );
}

const comandos = [
  {
    data: new SlashCommandBuilder().setName('metricas').setDescription('Métricas e registros de atividade da equipe').setDMPermission(false)
      .addSubcommand((s) => s.setName('geral').setDescription('Resumo geral da FAC'))
      .addSubcommand((s) => s.setName('membro').setDescription('Métricas de um membro').addUserOption((o) => o.setName('membro').setDescription('Membro (padrão: você)')))
      .addSubcommand((s) =>
        s.setName('registros').setDescription('Últimos registros de atividade (staff)')
          .addStringOption((o) => o.setName('tipo').setDescription('Filtrar por tipo').addChoices(...TIPOS.map(([value, name]) => ({ name, value }))))
          .addUserOption((o) => o.setName('membro').setDescription('Filtrar por membro'))
      ),
    run: async (i) => {
      const sub = i.options.getSubcommand();
      if (sub === 'geral') return i.reply({ embeds: [geral()] });
      if (sub === 'membro') {
        const alvo = i.options.getUser('membro') || i.user;
        if (alvo.id !== i.user.id && !(await U.exigirStaff(i))) return;
        const e = doMembro(alvo.id);
        return e ? i.reply({ embeds: [e] }) : U.responder(i, 'Esse usuário não está registrado no sistema.');
      }
      if (!(await U.exigirStaff(i))) return;
      const tipo = i.options.getString('tipo');
      const alvo = i.options.getUser('membro');
      const lista = db().registros.filter((r) => (!tipo || r.tipo === tipo) && (!alvo || r.userId === alvo.id)).slice(-15).reverse();
      const txt = lista.map((r) => `<t:${Math.floor(r.ts / 1000)}:d> \`${r.tipo}\` ${r.userId ? `<@${r.userId}>` : ''} ${r.resumo ? `— ${String(r.resumo).slice(0, 80)}` : ''}`).join('\n') || '_Nenhum registro encontrado._';
      return i.reply({ embeds: [U.embed('🗂️ Registros de atividade', txt)] });
    },
  },
];

module.exports = { comandos };
