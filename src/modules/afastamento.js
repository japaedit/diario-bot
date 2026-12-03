const { ButtonStyle, MessageFlags } = require('discord.js');
const { db, save, registrar } = require('../db');
const U = require('../util');
const H = require('../hierarquia');

const ids = ['afast'];

function painel() {
  return {
    embeds: [
      U.embed(
        '🏖️ Afastamento',
        'Vai ficar ausente? Informe aqui para a gerência saber.\n\n• **Solicitar Afastamento:** você recebe o cargo e a tag de afastado.\n• **Informar Retorno:** volta ao normal quando voltar a ficar ativo.',
        { banner: true }
      ),
    ],
    components: [
      U.linha(
        U.botao('afast:abrir', 'Solicitar Afastamento', ButtonStyle.Primary, '🏖️'),
        U.botao('afast:retorno', 'Informar Retorno', ButtonStyle.Success, '✅')
      ),
    ],
  };
}

async function componente(i, p) {
  const [acao] = p;
  const c = db().config;
  const m = db().membros[i.user.id];

  if (!m || m.status === 'desligado') return U.responder(i, 'Você não está registrado como membro ativo. Faça a setagem primeiro.');

  if (i.isButton() && acao === 'abrir') {
    if (m.status === 'afastado') return U.responder(i, 'Você já está afastado(a). Use **Informar Retorno** quando voltar.');
    return i.showModal(
      U.modal('afast:enviar', 'Solicitação de Afastamento', [
        { id: 'motivo', label: 'Motivo', longo: true, max: 300 },
        { id: 'retorno', label: 'Previsão de retorno', max: 40, ph: 'Ex.: 15/12' },
      ])
    );
  }

  if (i.isModalSubmit() && acao === 'enviar') {
    if (m.status === 'afastado') return U.responder(i, 'Você já está afastado(a).');
    const motivo = i.fields.getTextInputValue('motivo').trim();
    const retorno = i.fields.getTextInputValue('retorno').trim();
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    m.status = 'afastado';
    db().afastados[i.user.id] = { motivo, retorno, desde: Date.now() };
    m.historico.push({ tipo: 'afastamento', ts: Date.now(), motivo });
    save();
    const avisos = [];
    try {
      if (c.cargos.afastado) await i.member.roles.add(c.cargos.afastado);
    } catch {
      avisos.push('não consegui dar o cargo de afastado');
    }
    if (!(await H.atualizarNick(i.member))) avisos.push('não consegui alterar seu apelido');
    registrar('afastamento', { userId: i.user.id, resumo: `${motivo} (retorno: ${retorno})` });
    await U.logar(
      i.guild,
      '🏖️ Novo afastamento',
      [U.campo('Membro', `<@${i.user.id}> (${m.nome} | ${m.gameId})`), U.campo('Motivo', motivo), U.campo('Previsão de retorno', retorno, true)],
      'afastamentos'
    );
    return i.editReply(`✅ Afastamento registrado.${avisos.length ? `\n⚠️ ${avisos.join('; ')}.` : ''}`);
  }

  if (i.isButton() && acao === 'retorno') {
    if (m.status !== 'afastado') return U.responder(i, 'Você não está afastado(a).');
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const info = db().afastados[i.user.id];
    m.status = 'ativo';
    delete db().afastados[i.user.id];
    m.historico.push({ tipo: 'retorno', ts: Date.now() });
    save();
    try {
      if (c.cargos.afastado && i.member.roles.cache.has(c.cargos.afastado)) await i.member.roles.remove(c.cargos.afastado);
    } catch {}
    await H.atualizarNick(i.member);
    registrar('retorno', { userId: i.user.id, resumo: 'Retornou do afastamento' });
    await U.logar(
      i.guild,
      '✅ Retorno de afastamento',
      [U.campo('Membro', `<@${i.user.id}> (${m.nome} | ${m.gameId})`), U.campo('Afastado desde', info ? U.quando(info.desde) : '—')],
      'afastamentos'
    );
    return i.editReply('✅ Bem-vindo(a) de volta! Seus dados foram restaurados.');
  }
}

module.exports = { ids, componente, painel };
