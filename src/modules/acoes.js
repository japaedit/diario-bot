const { SlashCommandBuilder, ButtonStyle } = require('discord.js');
const { db, save, registrar } = require('../db');
const U = require('../util');

const ids = ['acao'];
const STATUS = { aberta: '🟢 Aberta', vitoria: '🏆 Vitória', derrota: '💀 Derrota', cancelada: '🚫 Cancelada' };

function render(a) {
  const lista = a.participantes.map((id, n) => `${n + 1}. <@${id}>`).join('\n') || '_Ninguém escalado ainda_';
  const reserva = a.reservas.length ? `\n\n**Reserva**\n${a.reservas.map((id, n) => `${n + 1}. <@${id}>`).join('\n')}` : '';
  const desc = `${a.descricao ? a.descricao + '\n\n' : ''}**Escalados**\n${lista}${reserva}`;
  const e = U.embed(`⚔️ ${a.nome}`, desc)
    .addFields(U.campo('🕒 Horário', a.horario || 'A definir', true), U.campo('👥 Vagas', `${a.participantes.length}/${a.vagas}`, true), U.campo('📌 Status', STATUS[a.status], true))
    .setFooter({ text: `${db().config.nome} • Ação #${a.id}` });
  const componentes =
    a.status === 'aberta'
      ? [
          U.linha(
            U.botao(`acao:entrar:${a.id}`, 'Entrar', ButtonStyle.Success, '✅'),
            U.botao(`acao:sair:${a.id}`, 'Sair', ButtonStyle.Secondary, '🚪'),
            U.botao(`acao:vitoria:${a.id}`, 'Vitória', ButtonStyle.Primary, '🏆'),
            U.botao(`acao:derrota:${a.id}`, 'Derrota', ButtonStyle.Danger, '💀'),
            U.botao(`acao:cancelar:${a.id}`, 'Cancelar', ButtonStyle.Secondary, '🚫')
          ),
        ]
      : [];
  return { embeds: [e], components: componentes };
}

async function criar(i) {
  if (!(await U.exigirStaff(i))) return;
  const nome = i.options.getString('nome');
  const vagas = i.options.getInteger('vagas');
  const horario = i.options.getString('horario') || '';
  const descricao = i.options.getString('descricao') || '';
  const id = ++db().contadores.acao;
  const a = { id, nome, vagas, horario, descricao, criador: i.user.id, participantes: [], reservas: [], status: 'aberta' };
  const configurado = db().config.canais.acoes ? await U.canal(i.guild, 'acoes') : null;
  const alvo = configurado || i.channel;
  const msg = await alvo.send(render(a)).catch(() => null);
  if (!msg) {
    db().contadores.acao--;
    return U.responder(i, '❌ Não consegui enviar a escalação nesse canal (verifique as permissões do bot).');
  }
  a.msgId = msg.id;
  a.canalId = msg.channelId;
  db().acoes[id] = a;
  save();
  registrar('acao_criada', { userId: i.user.id, resumo: `${nome} (${vagas} vagas)` });
  return U.responder(i, `✅ Ação **#${id}** criada em <#${msg.channelId}>.`);
}

async function componente(i, p) {
  const [acao, idStr] = p;
  const a = db().acoes[Number(idStr)];
  if (!a) return U.responder(i, 'Essa ação não existe mais.');
  if (a.status !== 'aberta') return U.responder(i, 'Essa ação já foi encerrada.');
  const uid = i.user.id;

  if (acao === 'entrar') {
    const m = db().membros[uid];
    if (!m || m.status !== 'ativo') return U.responder(i, 'Apenas membros ativos podem entrar nas ações.');
    if (a.participantes.includes(uid) || a.reservas.includes(uid)) return U.responder(i, 'Você já está na escalação.');
    if (a.participantes.length < a.vagas) a.participantes.push(uid);
    else a.reservas.push(uid);
    save();
    return i.update(render(a));
  }

  if (acao === 'sair') {
    const pos = a.participantes.indexOf(uid);
    const posR = a.reservas.indexOf(uid);
    if (pos < 0 && posR < 0) return U.responder(i, 'Você não está nessa escalação.');
    if (pos >= 0) {
      a.participantes.splice(pos, 1);
      if (a.reservas.length) a.participantes.push(a.reservas.shift());
    } else {
      a.reservas.splice(posR, 1);
    }
    save();
    return i.update(render(a));
  }

  if (['vitoria', 'derrota', 'cancelar'].includes(acao)) {
    if (!(await U.exigirStaff(i))) return;
    a.status = acao === 'cancelar' ? 'cancelada' : acao;
    save();
    if (a.status !== 'cancelada') {
      registrar('acao', { userId: a.criador, acaoId: a.id, resultado: a.status, participantes: [...a.participantes], resumo: `${a.nome} — ${STATUS[a.status]} (${a.participantes.length} pessoas)` });
    } else {
      registrar('acao_cancelada', { userId: i.user.id, resumo: a.nome });
    }
    await U.logar(i.guild, `⚔️ Ação encerrada: ${a.nome}`, [
      U.campo('Resultado', STATUS[a.status], true),
      U.campo('Encerrada por', `<@${i.user.id}>`, true),
      U.campo('Participantes', a.participantes.map((id) => `<@${id}>`).join(' ') || '—'),
    ], 'acoes');
    return i.update(render(a));
  }
}

const comandos = [
  {
    data: new SlashCommandBuilder().setName('acao').setDescription('Cria uma escalação de ação da FAC').setDMPermission(false)
      .addStringOption((o) => o.setName('nome').setDescription('Nome da ação (ex.: Joalheria)').setRequired(true).setMaxLength(60))
      .addIntegerOption((o) => o.setName('vagas').setDescription('Número de vagas').setRequired(true).setMinValue(1).setMaxValue(50))
      .addStringOption((o) => o.setName('horario').setDescription('Horário (ex.: 21h)').setMaxLength(40))
      .addStringOption((o) => o.setName('descricao').setDescription('Descrição / instruções').setMaxLength(500)),
    run: criar,
  },
];

module.exports = { ids, comandos, componente };
