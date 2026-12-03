const { db, save, registrar } = require('./db');
const U = require('./util');

const cfg = () => db().config;
const timers = new Map();

async function atualizarNick(gm) {
  const m = db().membros[gm.id];
  if (!m) return true;
  const c = cfg();
  const tag = m.status === 'afastado' ? c.tagAfastado : c.hierarquia.find((x) => x.roleId === m.cargoId)?.tag || '';
  const novo = U.nick(tag, m.nome, m.gameId);
  if (gm.nickname === novo) return true;
  try {
    await gm.setNickname(novo, 'Bot FAC');
    return true;
  } catch {
    return false; // dono do servidor ou cargo acima do bot
  }
}

// Coloca o membro no cargo da hierarquia de índice idx (e tira os outros da hierarquia).
async function aplicarCargo(gm, idx) {
  const h = cfg().hierarquia;
  const m = db().membros[gm.id];
  const alvo = h[idx];
  const remover = h.map((x) => x.roleId).filter((r) => r !== alvo?.roleId && gm.roles.cache.has(r));
  if (remover.length) await gm.roles.remove(remover, 'Bot FAC: alteração de cargo');
  if (alvo && !gm.roles.cache.has(alvo.roleId)) await gm.roles.add(alvo.roleId, 'Bot FAC: alteração de cargo');
  m.cargoId = alvo ? alvo.roleId : null;
  save();
  const ok = await atualizarNick(gm);
  agendarHierarquia(gm.guild);
  return ok;
}

async function desligarMembro(guild, userId, motivo, por) {
  const m = db().membros[userId];
  const c = cfg();
  const avisos = [];
  if (!m) return { ok: false, erro: 'Esse usuário não está registrado no sistema.' };
  const gm = await guild.members.fetch(userId).catch(() => null);
  if (gm) {
    try {
      const remover = [...c.hierarquia.map((x) => x.roleId), c.cargos.membro, c.cargos.afastado].filter(
        (r) => r && gm.roles.cache.has(r)
      );
      if (remover.length) await gm.roles.remove(remover, 'Bot FAC: desligamento');
      if (c.cargos.desligado) await gm.roles.add(c.cargos.desligado, 'Bot FAC: desligamento');
    } catch {
      avisos.push('Não consegui alterar todos os cargos (o cargo do bot precisa ficar acima deles).');
    }
    try {
      await gm.setNickname(null, 'Bot FAC: desligamento');
    } catch {
      avisos.push('Não consegui resetar o apelido.');
    }
  } else {
    avisos.push('O membro não está mais no servidor.');
  }
  m.status = 'desligado';
  m.desligadoEm = Date.now();
  m.cargoId = null;
  delete db().afastados[userId];
  m.historico.push({ tipo: 'desligamento', ts: Date.now(), por, motivo });
  save();
  registrar('desligamento', { userId, por, motivo, resumo: `Desligado: ${motivo}` });
  await U.logar(guild, '🚪 Desligamento', [
    U.campo('Membro', `<@${userId}> (${m.nome} | ${m.gameId})`),
    U.campo('Responsável', por ? `<@${por}>` : 'Sistema', true),
    U.campo('Motivo', motivo),
  ]);
  agendarHierarquia(guild);
  return { ok: true, avisos };
}

function juntar(ids, max = 1000) {
  let out = '';
  let usados = 0;
  for (const id of ids) {
    const t = `<@${id}>\n`;
    if ((out + t).length > max - 15) {
      out += `+${ids.length - usados} …`;
      return out.trim();
    }
    out += t;
    usados++;
  }
  return out.trim() || '—';
}

function embedHierarquia(guild) {
  const h = cfg().hierarquia.slice(0, 25);
  const e = U.embed(
    '📋 Hierarquia',
    h.length ? 'Membros organizados por cargo.' : 'A hierarquia ainda não foi configurada (`/config hierarquia-add`).',
    { banner: true }
  );
  for (const x of h) {
    const role = guild.roles.cache.get(x.roleId);
    const ids = role ? [...role.members.filter((m) => !m.user.bot).keys()] : [];
    e.addFields(U.campo(`${x.tag ? x.tag + ' ' : ''}${role?.name || 'cargo removido'} (${ids.length})`, juntar(ids)));
  }
  return e;
}

async function atualizarHierarquia(guild) {
  const ref = cfg().paineis.hierarquia;
  if (!ref) return;
  const ch = await guild.channels.fetch(ref.canalId).catch(() => null);
  const msg = ch ? await ch.messages.fetch(ref.msgId).catch(() => null) : null;
  if (!msg) return;
  await guild.members.fetch().catch(() => {});
  await msg.edit({ embeds: [embedHierarquia(guild)] }).catch(() => {});
}

function agendarHierarquia(guild) {
  clearTimeout(timers.get(guild.id));
  timers.set(guild.id, setTimeout(() => atualizarHierarquia(guild).catch(() => {}), 4000));
}

module.exports = { atualizarNick, aplicarCargo, desligarMembro, embedHierarquia, atualizarHierarquia, agendarHierarquia };
