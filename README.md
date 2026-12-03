# BOT FAC PLUS — pacote preparado para implantação

Bot de gerenciamento de organização/FAC para Discord, com comandos slash, painéis interativos e armazenamento local em JSON.

## O que está incluído

- Recepção e logs de entrada/saída, alteração de cargos/apelidos e mensagens apagadas (o conteúdo de mensagens apagadas pode não estar disponível sem a intent privilegiada de conteúdo).
- Setagem com solicitação por modal, aprovação/recusa da gerência e atribuição de cargos.
- Hierarquia configurável, atualização de apelidos e painel de membros por cargo.
- Ficha de membros, atualização cadastral, promoção, rebaixamento, advertências, desligamento e solicitação de desligamento.
- Afastamento e retorno.
- Farms, ranking, consulta individual e ciclos com histórico.
- Controle de baús, depósitos, retiradas, saldo e ajuste administrativo.
- Escalação de ações com vagas, reservas e registro de resultado.
- Negociações de compra, venda, troca e encomenda.
- Parcerias.
- Tickets privados com responsável, fechamento e transcrição TXT.
- Métricas gerais e individuais.
- Mensagens personalizadas em Components V2.

## Requisitos

- Node.js 20.11 ou superior (recomendado Node 22 LTS).
- Aplicação e bot criados no [Discord Developer Portal](https://discord.com/developers/applications).
- Um servidor Discord onde você tenha permissão para adicionar bots e configurar cargos/canais.

## 1. Criar e convidar o bot

1. No Developer Portal, crie uma aplicação e abra a aba **Bot**.
2. Crie/reset o token e guarde-o em local privado. **Nunca envie o token para ninguém nem publique em prints/códigos.** Se ele vazar, gere outro imediatamente.
3. Em **Bot → Privileged Gateway Intents**, habilite **Server Members Intent**. É necessário para eventos e gestão de membros.
4. Em **OAuth2 → URL Generator**, selecione os escopos `bot` e `applications.commands`.
5. Conceda somente as permissões necessárias:
   - View Channels
   - Send Messages
   - Embed Links
   - Attach Files
   - Read Message History
   - Manage Roles
   - Manage Nicknames
   - Manage Channels (para criar/apagar tickets)
6. Abra o link gerado e convide o bot ao servidor.
7. No servidor, mova o cargo do bot para cima de todos os cargos que ele precisará atribuir/remover e dos membros que ele precisará gerenciar. O Discord não permite que o bot gerencie cargos acima do próprio cargo nem o dono do servidor.

> Não é necessário dar Administrator ao bot. A gerência humana que configura o bot precisa ser administradora do servidor ou ter a permissão exigida pelos comandos.

## 2. Instalar e iniciar no Windows

1. Extraia o ZIP para uma pasta permanente, por exemplo `C:\Bots\bot-fac-plus`.
2. Abra o Prompt de Comando dentro dessa pasta.
3. Instale as dependências:

```bat
npm install
```

4. Crie seu arquivo de configuração:

```bat
copy .env.example .env
```

5. Abra `.env` no Bloco de Notas e preencha:
   - `DISCORD_TOKEN`: token do bot.
   - `GUILD_ID`: ID numérico do servidor. Para copiar, ative o Modo Desenvolvedor do Discord, clique com o botão direito no ícone/nome do servidor e escolha **Copiar ID**.
6. Inicie:

```bat
npm start
```

Se estiver tudo certo, o console mostrará o nome da conta do bot e a quantidade de comandos registrados. Mantenha essa janela aberta enquanto quiser o bot online.

## 3. Configuração inicial dentro do Discord

Execute os comandos como administrador do servidor.

### Identidade visual

```text
/config identidade nome:Minha FAC cor:#C0392B
```

Opcionalmente, informe `logo` e `banner` com URLs públicas `https://`. Use `nenhum` para remover uma imagem. Também é possível configurar `tag-afastado` e `texto-recepcao`.

### Canais

Configure os canais que serão usados. O Discord mostrará as opções disponíveis em `tipo`:

```text
/config canal tipo:Logs gerais canal:#logs
/config canal tipo:Recepção (boas-vindas) canal:#boas-vindas
/config canal tipo:Aprovação de setagem canal:#aprovacoes
```

Configure também, conforme os canais criados no seu servidor, os destinos de desligamentos, afastamentos, farms, baús, negociações, ações e transcrições de tickets.

### Cargos

```text
/config cargo tipo:Membro (cargo base da FAC) cargo:@Membro
/config cargo tipo:Staff / Gerência cargo:@Gerência
/config cargo tipo:Afastado cargo:@Afastado
/config cargo tipo:Desligado cargo:@Ex-membro
/config cargo tipo:Inicial (ao entrar no servidor) cargo:@Visitante
```

O cargo inicial é opcional. O cargo de desligado também pode ser omitido se não quiser mantê-lo no servidor.

### Hierarquia

Adicione os cargos na ordem do mais alto para o mais baixo. Exemplo:

```text
/config hierarquia-add cargo:@Líder tag:[LÍDER] posicao:1
/config hierarquia-add cargo:@Gerente tag:[GER] posicao:2
/config hierarquia-add cargo:@Recruta tag:[REC] posicao:3
```

O último cargo da lista será usado como cargo inicial da setagem. A tag e o apelido respeitam o limite de 32 caracteres do Discord.

### Tickets

```text
/config ticket categoria:#CATEGORIA-DE-TICKETS tipos:Suporte, Denúncia, Recrutamento, Parceria
```

O parâmetro `categoria` deve ser uma categoria do Discord, não um canal de texto.

### Conferir configuração

```text
/config ver
```

Confira se os canais e cargos obrigatórios estão definidos. A configuração é específica para o servidor onde você usa os comandos; configure cada servidor separadamente se adicionar o bot a mais de um.

## 4. Publicar os painéis

No canal em que cada painel deve ficar, use `/painel` e escolha o tipo:

- Setagem
- Afastamento
- Desligamento
- Farms
- Baús
- Negociações
- Tickets
- Hierarquia
- Parcerias

Os painéis devem ser publicados novamente se você apagar a mensagem original. O painel de hierarquia e o de parcerias guardam a referência da mensagem para atualização.

## 5. Comandos disponíveis

| Comando | Uso |
|---|---|
| `/ajuda` | Mostra a lista de comandos |
| `/config` | Configura identidade, canais, cargos, hierarquia e tickets |
| `/painel` | Publica os painéis interativos |
| `/atualizar` | Cadastra/atualiza um membro |
| `/ficha` | Consulta uma ficha |
| `/promover` e `/rebaixar` | Altera posição na hierarquia |
| `/advertir` e `/advertencia-remover` | Gerencia advertências |
| `/desligar` | Desliga um membro |
| `/farms ranking` | Mostra o ranking do ciclo atual |
| `/farms membro` | Consulta farms de um membro |
| `/farms zerar` | Inicia um novo ciclo, preservando o histórico |
| `/bau saldo` | Consulta saldo dos itens |
| `/bau ajustar` | Corrige saldo (staff) |
| `/acao` | Cria uma escalação |
| `/parceria` | Adiciona, remove e lista parcerias |
| `/metricas` | Consulta métricas e registros |
| `/container` | Envia mensagem personalizada Components V2 |

Os botões e menus dos painéis completam os fluxos de setagem, afastamento, desligamento, farms, baús, negociações e tickets.

## 6. Deixar 24 horas online com PM2

Em uma VPS Linux ou Windows com Node instalado:

```bash
npm install
npm install -g pm2
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

Execute também o comando que `pm2 startup` imprimir, se houver. Para acompanhar:

```bash
pm2 status
pm2 logs bot-fac-plus
```

Para reiniciar após atualizar o código:

```bash
pm2 restart bot-fac-plus
```

O bot também inclui um `Dockerfile` para hospedagem por Docker. O arquivo `.env` e a pasta `data` devem ser fornecidos como segredo/volume persistente da plataforma; não coloque token dentro da imagem.

## 7. Dados, backup e manutenção

- Os dados ficam em `data/db.json`.
- O bot cria cópias de segurança rotativas em `data/backups` (até 7 arquivos, com intervalo de até 24 horas entre cópias).
- Faça também backup externo periódico da pasta `data`, especialmente antes de atualizar o código ou trocar de hospedagem.
- Para migrar de computador/host, pare o bot, copie a pasta `data` para a nova instalação e inicie novamente.
- Não execute duas instâncias do bot usando a mesma pasta `data` ao mesmo tempo: o armazenamento JSON é local e não é um banco multi-instância.

## 8. Verificação antes de abrir para todos

```bash
npm run check
```

Esse comando verifica a sintaxe dos arquivos JavaScript. Depois, faça um teste real no servidor:

1. Verifique `/config ver`.
2. Teste uma solicitação de setagem com uma conta de teste e aprove/recuse.
3. Teste promoção, rebaixamento, advertência e desligamento com membros de teste.
4. Teste afastamento e retorno.
5. Teste depósito/retirada de baú e registro de farm.
6. Crie uma ação e teste entrada, saída e reserva.
7. Abra e feche um ticket e confira a transcrição no canal configurado.
8. Reinicie o bot e confirme que os cadastros continuam salvos.

## Limitações conhecidas

- O pacote não cria nem configura automaticamente o servidor Discord: IDs de cargos, canais, categoria de tickets e hierarquia dependem do seu servidor.
- Não há painel web, integração direta com o banco do FiveM, gateway de pagamento ou banco de dados externo.
- A base JSON é adequada para uma instalação simples em uma única instância. Para alta escala, múltiplas instâncias ou maior resiliência, migre para PostgreSQL.
- A disponibilidade do conteúdo de mensagens apagadas depende das permissões/intents e dos dados efetivamente enviados pelo Discord.
- Não consigo testar a operação real sem o seu bot/token e sem acesso ao seu servidor. O teste de sintaxe não substitui os testes funcionais listados acima.

## Hospedagem 24/7 na Discloud

O projeto inclui `discloud.config` para facilitar o deploy como bot Node.js.

1. Crie sua conta em https://discloud.com/ e escolha um plano que mantenha aplicações ativas continuamente. O plano gratuito pode suspender aplicações por políticas anti-ghost; consulte os limites atuais antes de depender dele para 24/7.
2. No painel da Discloud, crie a aplicação e configure a variável `DISCORD_TOKEN` com o token do bot. Configure também `GUILD_ID` com o ID do servidor para registrar os comandos imediatamente (opcional, mas recomendado). Nunca publique o token nem envie o arquivo `.env` para terceiros.
3. Envie o ZIP com `discloud.config` na raiz. O arquivo principal é `index.js` e o comando de inicialização é `npm run start`.
4. Aguarde a instalação das dependências e confira os logs até aparecer `Online como ...` e a confirmação de registro dos comandos.
5. Configure cargos e canais no Discord usando os comandos do próprio bot.

**Atenção aos dados:** esta versão usa `data/db.json` no disco local da aplicação. Antes de usar em produção, confirme com a Discloud como o armazenamento da sua aplicação é preservado entre reinicializações e novos deploys. Para não correr risco de perder cadastros ao atualizar a aplicação, mantenha backups externos da pasta `data` ou migre a base para um banco externo persistente. O backup local rotativo não substitui backup externo.

A configuração de hospedagem não garante disponibilidade absoluta: quedas da plataforma, manutenção, limites do plano, falta de memória ou erros do processo podem deixar o bot offline.

## Antes de enviar para a Discloud

1. Abra o arquivo `.env` que fica na mesma pasta de `discloud.config`.
2. Substitua `COLE_SEU_TOKEN_AQUI` pelo token do bot do Discord.
3. (Opcional, recomendado) Preencha `GUILD_ID` com o ID numérico do servidor Discord.
4. Salve o arquivo e compacte o conteúdo desta pasta, mantendo `discloud.config`, `.env`, `package.json` e `index.js` na raiz do ZIP.
5. Envie o ZIP para a Discloud. Nunca compartilhe o ZIP depois de inserir seu token.

**Segurança:** não envie seu token em conversas, prints ou repositórios públicos. Se ele vazar, gere outro no Discord Developer Portal.


## Versão enxuta: sistemas ativos

Esta versão registra somente os sistemas **Ação, Registro, Hierarquia e Parceria** como comandos e painéis disponíveis. Os módulos antigos que não são carregados não aparecem no Discord.

- **Ação:** `/acao` cria escalação com vagas, horário e botões para entrar/sair e registrar resultado.
- **Registro:** `/painel tipo:Registro` publica o formulário; a gerência aprova ou recusa no canal configurado em `/config canal`.
- **Hierarquia:** configure cargos com `/config hierarquia-add`, consulte com `/config hierarquia-ver` e publique com `/painel tipo:Hierarquia`.
- **Parceria:** `/parceria adicionar`, `/parceria remover` e `/parceria listar`; publique com `/painel tipo:Parcerias`.

Configure também os cargos e canais necessários usando `/config cargo`, `/config canal` e `/config identidade`.
