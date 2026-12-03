const {
  SlashCommandBuilder, ChannelType, MessageFlags, ContainerBuilder, TextDisplayBuilder,
  SeparatorBuilder, SeparatorSpacingSize, MediaGalleryBuilder, MediaGalleryItemBuilder,
} = require('discord.js');
const U = require('../util');
const { db } = require('../db');

const ids = ['cont'];

const comandos = [
  {
    data: new SlashCommandBuilder().setName('container').setDescription('Envia uma mensagem em formato de container (staff)').setDMPermission(false)
      .addChannelOption((o) => o.setName('canal').setDescription('Canal de destino (padrão: este)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),
    run: async (i) => {
      if (!(await U.exigirStaff(i))) return;
      const canal = i.options.getChannel('canal') || i.channel;
      return i.showModal(
        U.modal(`cont:enviar:${canal.id}`, 'Criar container', [
          { id: 'titulo', label: 'Título', max: 100, obrigatorio: false },
          { id: 'texto', label: 'Texto (aceita markdown)', longo: true, max: 3500 },
          { id: 'cor', label: 'Cor da barra (hex)', max: 7, ph: db().config.cor, obrigatorio: false },
          { id: 'imagem', label: 'URL de imagem (opcional)', max: 400, obrigatorio: false },
          { id: 'rodape', label: 'Rodapé (opcional)', max: 150, obrigatorio: false },
        ])
      );
    },
  },
];

async function componente(i, p) {
  const [acao, canalId] = p;
  if (!i.isModalSubmit() || acao !== 'enviar') return;
  if (!(await U.exigirStaff(i))) return;

  const titulo = i.fields.getTextInputValue('titulo').trim();
  const texto = i.fields.getTextInputValue('texto').trim();
  const cor = i.fields.getTextInputValue('cor').trim();
  const imagem = i.fields.getTextInputValue('imagem').trim();
  const rodape = i.fields.getTextInputValue('rodape').trim();
  if (cor && !U.hexValido(cor)) return U.responder(i, '❌ Cor inválida. Use o formato `#RRGGBB`.');
  if (imagem && !U.isUrl(imagem)) return U.responder(i, '❌ URL de imagem inválida.');

  const canal = await i.guild.channels.fetch(canalId).catch(() => null);
  if (!canal) return U.responder(i, '❌ Canal não encontrado.');

  const separador = () => new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small);
  const c = new ContainerBuilder().setAccentColor(U.corNumero(cor || db().config.cor));
  if (titulo) {
    c.addTextDisplayComponents(new TextDisplayBuilder().setContent(`# ${titulo}`));
    c.addSeparatorComponents(separador());
  }
  c.addTextDisplayComponents(new TextDisplayBuilder().setContent(texto));
  if (imagem) c.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(imagem)));
  if (rodape) {
    c.addSeparatorComponents(separador());
    c.addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${rodape}`));
  }

  try {
    await canal.send({ components: [c], flags: MessageFlags.IsComponentsV2 });
  } catch (e) {
    console.error(e.message);
    return U.responder(i, '❌ Não consegui enviar nesse canal (verifique as permissões do bot).');
  }
  return U.responder(i, `✅ Container enviado em <#${canal.id}>.`);
}

module.exports = { ids, comandos, componente };
