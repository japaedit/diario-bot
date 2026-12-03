const {
  EmbedBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder,
  ButtonBuilder, PermissionFlagsBits, MessageFlags,
} = require('discord.js');
const { db, registrar } = require('./db');

const cfg = () => db().config;

function isUrl(s) {
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

const hexValido = (s) => /^#?[0-9a-f]{6}$/i.test(String(s || '').trim());

function corNumero(hex) {
  const n = parseInt(String(hex || '').replace('#', ''), 16);
  return Number.isNaN(n) ? 0xc0392b : n;
}

function embed(titulo, descricao, opcoes = {}) {
  const c = cfg();
  const e = new EmbedBuilder().setColor(corNumero(c.cor)).setFooter({ text: c.nome || 'FAC' }).setTimestamp();
  if (titulo) e.setTitle(String(titulo).slice(0, 256));
  if (descricao) e.setDescription(String(descricao).slice(0, 4000));
  if (c.logo && isUrl(c.logo)) e.setThumbnail(c.logo);
  if (opcoes.banner && c.banner && isUrl(c.banner)) e.setImage(c.banner);
  return e;
}

const campo = (name, value, inline = false) => ({
  name: String(name).slice(0, 256),
  value: String(value === undefined || value === null || value === '' ? '—' : value).slice(0, 1024),
  inline,
});

function isStaff(member) {
  if (!member) return false;
  const p = member.permissions;
  if (p.has(PermissionFlagsBits.Administrator) || p.has(PermissionFlagsBits.ManageGuild)) return true;
  const r = cfg().cargos.staff;
  return !!r && member.roles.cache.has(r);
}

const responder = (i, content) => i.reply({ content, flags: MessageFlags.Ephemeral });

async function exigirStaff(i) {
  if (isStaff(i.member)) return true;
  await responder(i, '🚫 Apenas a gerência/staff pode usar isso.');
  return false;
}

async function canal(guild, chave) {
  const id = cfg().canais[chave] || cfg().canais.logs;
  if (!id) return null;
  return guild.channels.cache.get(id) || (await guild.channels.fetch(id).catch(() => null));
}

async function enviar(guild, chave, payload) {
  const ch = await canal(guild, chave);
  if (!ch) return null;
  return ch.send(payload).catch((e) => {
    console.error(`Falha ao enviar em #${chave}:`, e.message);
    return null;
  });
}

const logar = (guild, titulo, campos = [], chave = 'logs') => {
  const e = embed(titulo);
  if (campos.length) e.addFields(campos);
  return enviar(guild, chave, { embeds: [e] });
};

function botao(id, label, estilo, emoji) {
  const b = new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(estilo);
  if (emoji) b.setEmoji(emoji);
  return b;
}

const linha = (...componentes) => new ActionRowBuilder().addComponents(...componentes);

function modal(id, titulo, campos) {
  const m = new ModalBuilder().setCustomId(id).setTitle(String(titulo).slice(0, 45));
  for (const c of campos) {
    const t = new TextInputBuilder()
      .setCustomId(c.id)
      .setLabel(String(c.label).slice(0, 45))
      .setStyle(c.longo ? TextInputStyle.Paragraph : TextInputStyle.Short)
      .setRequired(c.obrigatorio !== false)
      .setMaxLength(c.max || 100);
    if (c.ph) t.setPlaceholder(c.ph);
    m.addComponents(new ActionRowBuilder().addComponents(t));
  }
  return m;
}

function nick(tag, nome, id) {
  const prefixo = tag ? `${tag} ` : '';
  const sufixo = id ? ` | ${id}` : '';
  const sobra = Math.max(32 - prefixo.length - sufixo.length, 1);
  return `${prefixo}${String(nome).slice(0, sobra)}${sufixo}`.slice(0, 32);
}

const fmt = (n) => Number(n).toLocaleString('pt-BR');
const quando = (ms) => `<t:${Math.floor(ms / 1000)}:f>`;
const semAcento = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function inteiro(s) {
  const n = Number(String(s).trim().replace(/\./g, ''));
  return Number.isInteger(n) && n > 0 ? n : null;
}

module.exports = {
  cfg, isUrl, hexValido, corNumero, embed, campo, isStaff, responder, exigirStaff, canal, enviar,
  logar, botao, linha, modal, nick, fmt, quando, semAcento, inteiro, registrar,
};
