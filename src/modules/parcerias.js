const { SlashCommandBuilder } = require('discord.js');
const { db, save, registrar } = require('../db');
const U = require('../util');

function painel() {
  const lista = db().parcerias;
  const e = U.embed('🤝 Parcerias', lista.length ? 'Organizações parceiras da nossa FAC.' : '_Nenhuma parceria registrada ainda._', { banner: true });
  for (const p of lista.slice(0, 25)) {
    e.addFields(U.campo(p.nome, [`**Representante:** ${p.representante}`, p.contato ? `**Contato:** ${p.contato}` : null, p.descricao || null, `Desde ${U.quando(p.desde)}`].filter(Boolean).join('\n')));
  }
  return { embeds: [e] };
}

async function atualizarPainel(guild) {
  const ref = db().config.paineis.parcerias;
  if (!ref) return;
  const ch = await guild.channels.fetch(ref.canalId).catch(() => null);
  const msg = ch ? await ch.messages.fetch(ref.msgId).catch(() => null) : null;
  if (msg) await msg.edit(painel()).catch(() => {});
}

const comandos = [
  {
    data: new SlashCommandBuilder().setName('parceria').setDescription('Registro de parcerias').setDMPermission(false)
      .addSubcommand((s) =>
        s.setName('adicionar').setDescription('Registra uma parceria (staff)')
          .addStringOption((o) => o.setName('nome').setDescription('Nome da organização parceira').setRequired(true).setMaxLength(60))
          .addStringOption((o) => o.setName('representante').setDescription('Representante / líder').setRequired(true).setMaxLength(60))
          .addStringOption((o) => o.setName('contato').setDescription('Contato (ID, @, telefone do jogo...)').setMaxLength(60))
          .addStringOption((o) => o.setName('descricao').setDescription('Detalhes do acordo').setMaxLength(300))
      )
      .addSubcommand((s) =>
        s.setName('remover').setDescription('Remove uma parceria (staff)')
          .addStringOption((o) => o.setName('nome').setDescription('Nome exato da parceria').setRequired(true))
      )
      .addSubcommand((s) => s.setName('listar').setDescription('Lista as parcerias')),
    run: async (i) => {
      const sub = i.options.getSubcommand();
      if (sub === 'listar') return i.reply(painel());
      if (!(await U.exigirStaff(i))) return;
      const nome = i.options.getString('nome').trim();
      if (sub === 'adicionar') {
        if (db().parcerias.some((p) => p.nome.toLowerCase() === nome.toLowerCase())) return U.responder(i, 'Já existe uma parceria com esse nome.');
        if (db().parcerias.length >= 25) return U.responder(i, 'Limite de 25 parcerias atingido.');
        db().parcerias.push({
          nome,
          representante: i.options.getString('representante').trim(),
          contato: i.options.getString('contato') || '',
          descricao: i.options.getString('descricao') || '',
          desde: Date.now(),
          por: i.user.id,
        });
        save();
        registrar('parceria', { userId: i.user.id, resumo: `Adicionada: ${nome}` });
        await U.logar(i.guild, '🤝 Parceria registrada', [U.campo('Parceria', nome, true), U.campo('Por', `<@${i.user.id}>`, true)]);
        await atualizarPainel(i.guild);
        return U.responder(i, `✅ Parceria **${nome}** registrada.`);
      }
      const idx = db().parcerias.findIndex((p) => p.nome.toLowerCase() === nome.toLowerCase());
      if (idx < 0) return U.responder(i, 'Parceria não encontrada (use o nome exato).');
      db().parcerias.splice(idx, 1);
      save();
      registrar('parceria', { userId: i.user.id, resumo: `Removida: ${nome}` });
      await U.logar(i.guild, '🤝 Parceria removida', [U.campo('Parceria', nome, true), U.campo('Por', `<@${i.user.id}>`, true)]);
      await atualizarPainel(i.guild);
      return U.responder(i, `✅ Parceria **${nome}** removida.`);
    },
  },
];

module.exports = { comandos, painel };
