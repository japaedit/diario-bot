const { SlashCommandBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { db, save, registrar } = require('../db');
const U = require('../util');

const ids = ['bau'];

function painel() {
  return {
    embeds: [
      U.embed(
        '🧰 Controle de Baús',
        'Registre toda movimentação do baú da organização.\n\n• **Depositar:** guardou algo no baú.\n• **Retirar:** pegou algo do baú.\n• **Saldo:** veja o que o sistema registra no baú.',
        { banner: true }
      ),
    ],
    components: [
      U.linha(
        U.botao('bau:dep', 'Depositar', ButtonStyle.Success, '📥'),
        U.botao('bau:ret', 'Retirar', ButtonStyle.Danger, '📤'),
        U.botao('bau:saldo', 'Saldo', ButtonStyle.Secondary, '📊')
      ),
    ],
  };
}

function embedSaldo() {
  const itens = Object.values(db().baus).sort((a, b) => a.nome.localeCompare(b.nome));
  const linhas = itens.map((x) => `${x.qtd < 0 ? '⚠️' : '•'} **${x.nome}:** ${U.fmt(x.qtd)}`).join('\n') || '_Nada registrado ainda._';
  return U.embed('📊 Saldo do baú', linhas.slice(0, 4000));
}

async function componente(i, p) {
  const [acao, tipo] = p;

  if (i.isButton() && (acao === 'dep' || acao === 'ret')) {
    const m = db().membros[i.user.id];
    if (!m || m.status === 'desligado') return U.responder(i, 'Você não está registrado como membro ativo.');
    return i.showModal(
      U.modal(`bau:enviar:${acao}`, acao === 'dep' ? 'Depositar no baú' : 'Retirar do baú', [
        { id: 'item', label: 'Item', max: 40, ph: 'Ex.: Colete' },
        { id: 'qtd', label: 'Quantidade', max: 9 },
        { id: 'obs', label: 'Observação', max: 200, obrigatorio: false },
      ])
    );
  }

  if (i.isButton() && acao === 'saldo') return i.reply({ embeds: [embedSaldo()], flags: MessageFlags.Ephemeral });

  if (i.isModalSubmit() && acao === 'enviar') {
    const item = i.fields.getTextInputValue('item').trim();
    const qtd = U.inteiro(i.fields.getTextInputValue('qtd'));
    const obs = (i.fields.getTextInputValue('obs') || '').trim();
    if (!qtd) return U.responder(i, '❌ Quantidade inválida.');
    const dep = tipo === 'dep';
    const chave = item.toLowerCase();
    const reg = (db().baus[chave] ||= { nome: item, qtd: 0 });
    reg.qtd += dep ? qtd : -qtd;
    save();
    registrar('bau', { userId: i.user.id, resumo: `${dep ? 'Depositou' : 'Retirou'} ${qtd}x ${item}` });
    const m = db().membros[i.user.id];
    await U.logar(
      i.guild,
      dep ? '📥 Depósito no baú' : '📤 Retirada do baú',
      [
        U.campo('Membro', `<@${i.user.id}> (${m?.nome || '—'} | ${m?.gameId || '—'})`),
        U.campo('Item', item, true),
        U.campo('Quantidade', U.fmt(qtd), true),
        U.campo('Saldo registrado', `${U.fmt(reg.qtd)}${reg.qtd < 0 ? ' ⚠️ negativo' : ''}`, true),
        U.campo('Obs.', obs),
      ],
      'baus'
    );
    return U.responder(i, `✅ ${dep ? 'Depósito' : 'Retirada'} registrado: **${U.fmt(qtd)}x ${item}**. Saldo: **${U.fmt(reg.qtd)}**.${reg.qtd < 0 ? '\n⚠️ O saldo ficou negativo — avise a gerência para conferir.' : ''}`);
  }
}

const comandos = [
  {
    data: new SlashCommandBuilder().setName('bau').setDescription('Controle de baús').setDMPermission(false)
      .addSubcommand((s) => s.setName('saldo').setDescription('Mostra o saldo registrado do baú'))
      .addSubcommand((s) =>
        s.setName('ajustar').setDescription('Define o saldo exato de um item (staff)')
          .addStringOption((o) => o.setName('item').setDescription('Item').setRequired(true).setMaxLength(40))
          .addIntegerOption((o) => o.setName('quantidade').setDescription('Saldo correto').setRequired(true).setMinValue(0))
      ),
    run: async (i) => {
      if (i.options.getSubcommand() === 'saldo') return i.reply({ embeds: [embedSaldo()] });
      if (!(await U.exigirStaff(i))) return;
      const item = i.options.getString('item').trim();
      const qtd = i.options.getInteger('quantidade');
      const reg = (db().baus[item.toLowerCase()] ||= { nome: item, qtd: 0 });
      const antes = reg.qtd;
      reg.qtd = qtd;
      save();
      registrar('bau_ajuste', { userId: i.user.id, resumo: `${item}: ${antes} → ${qtd}` });
      await U.logar(i.guild, '🛠️ Ajuste de baú', [U.campo('Por', `<@${i.user.id}>`, true), U.campo('Item', item, true), U.campo('Saldo', `${U.fmt(antes)} → ${U.fmt(qtd)}`)], 'baus');
      return U.responder(i, `✅ Saldo de **${item}** ajustado para **${U.fmt(qtd)}**.`);
    },
  },
];

module.exports = { ids, comandos, componente, painel };
