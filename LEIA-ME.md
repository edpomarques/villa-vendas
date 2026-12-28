# App de Vendas Externo – Villa Crocante
Versão definitiva: um app que o vendedor instala no celular e que grava tudo numa planilha Google da Villa.
São quatro peças:

| Peça | Onde fica | Arquivos |
|---|---|---|
| App do vendedor | GitHub Pages (grátis) | raiz do repositório (exceto a pasta `apps-script/`) |
| Dados | Planilha Google: abas KM, CLIENTES, VISITAS, RESUMO_DIARIO, VENDEDORES e CONFIG | criadas automaticamente |
| Fotos | Pasta do Google Drive "Villa Crocante – Fotos App Vendas", separada por vendedor e por mês | criada automaticamente |
| Servidor e relatório D-1 | Apps Script ligado à planilha | `apps-script/Code.gs` |

Tempo total: cerca de 30 minutos, uma única vez. Faça tudo logado na **conta Google da empresa**, que será a dona dos dados.

---

## Parte 1 – Planilha e servidor (Google)
1. Acesse sheets.new e crie uma planilha chamada **Villa Crocante – App Vendas**.
2. Na planilha, abra o menu **Extensões > Apps Script**.
3. Apague o conteúdo do arquivo `Código.gs`, cole todo o conteúdo de `apps-script/Code.gs` e clique em **Salvar** (ícone de disquete).
4. No topo do editor, escolha a função **setup** e clique em **Executar**.
   - O Google pede autorização: clique em **Revisar permissões**, escolha a conta da empresa, depois **Avançado > Acessar (não seguro)** e **Permitir**. O aviso aparece porque o script é seu e não passou por verificação do Google.
5. Volte à planilha. As abas foram criadas, e o menu **App Vendas** aparece a partir da próxima vez que a planilha for aberta.

## Parte 2 – Login com Google (Google Cloud, 1 vez)
1. Acesse console.cloud.google.com, logado na mesma conta, e crie um projeto chamado **Villa Vendas**.
2. Vá em **APIs e serviços > Tela de consentimento OAuth** (ou **Google Auth Platform**):
   - Tipo: **Externo**. Nome do app: *Villa Crocante Vendas*. E-mail de suporte: o seu.
   - Em **Público-alvo**, clique em **Publicar app**. Sem isso, você precisa cadastrar cada vendedor como "usuário de teste". O app só pede nome e e-mail, então o Google não exige verificação.
3. Vá em **Credenciais > Criar credenciais > ID do cliente OAuth**:
   - Tipo: **Aplicativo da Web**.
   - Em **Origens JavaScript autorizadas**, informe exatamente `https://edpomarques.github.io`, sem barra no final.
   - Clique em **Criar** e copie o **ID do cliente**, que termina em `.apps.googleusercontent.com`.
4. Na planilha, aba **CONFIG**, cole esse ID no valor de `GOOGLE_CLIENT_ID`.

## Parte 3 – Publicar o servidor
1. No editor do Apps Script, clique em **Implantar > Nova implantação**.
2. Clique na engrenagem e escolha **App da Web**. Preencha:
   - Executar como: **Eu**
   - Quem pode acessar: **Qualquer pessoa**
3. Clique em **Implantar** e copie a **URL do app da Web**, que termina em `/exec`.

> Isso não deixa os dados abertos: o servidor só grava para quem entra com um e-mail cadastrado na aba VENDEDORES.
> Se você alterar o `Code.gs` depois, use **Implantar > Gerenciar implantações > editar (lápis) > Versão: Nova versão**. Assim a URL continua a mesma.

## Parte 4 – Publicar o app (GitHub Pages)
1. No GitHub, clique em **+ > New repository**. Nome: `villa-vendas`, visibilidade **Public**, e clique em **Create repository**.
2. Clique em **uploading an existing file** e arraste os arquivos do app (`index.html`, `app.js`, `styles.css`, `sw.js`, `config.js`, `manifest.webmanifest`) e a pasta `icons`. A pasta `apps-script/` guarda só uma cópia do servidor e não é usada pelo app. Depois clique em **Commit changes**.
3. Abra o arquivo `config.js` no GitHub e clique no lápis para editar:
   - `API_URL`: a URL `/exec` da Parte 3
   - `GOOGLE_CLIENT_ID`: o ID da Parte 2
   - Clique em **Commit changes**.
4. Vá em **Settings > Pages**. Em Source, escolha **Deploy from a branch**, branch **main**, pasta **/(root)**, e clique em **Save**.
5. Em 1 a 2 minutos o app fica no ar em: `https://edpomarques.github.io/villa-vendas/`

## Parte 5 – Cadastrar vendedores e ativar o relatório
1. Na aba **VENDEDORES**, preencha uma linha por pessoa: e-mail Gmail, nome e **SIM** na coluna ativo. Para bloquear alguém, troque para **NÃO**; o bloqueio vale em até 5 minutos.
   Para representante comercial **PJ**, escreva **PJ** na coluna `vinculo` (coluna E). Em branco = CLT. Veja "Representantes PJ (versão 8)". Para distribuidor, veja "Distribuidor (versão 9)".
2. No menu **App Vendas**, clique em **2. Ativar relatório (seg a sex, exceto feriados)**. O relatório chega todo dia às 7h para os e-mails da aba CONFIG (`RELATORIO_EMAILS`). Para incluir o sócio, separe os e-mails com vírgula. Para mudar o horário, altere `HORA_RELATORIO` e ative de novo.
3. Para testar: **App Vendas > Enviar relatório de HOJE (teste)**. Mostra os registros feitos hoje até o momento, com "[TESTE]" no assunto, e não grava na aba RESUMO_DIARIO. **Enviar relatório D-1 agora** reenvia o relatório de ontem.

## Parte 6 – Instalar no celular do vendedor
- **Android (Chrome):** abra o link, toque nos ⋮ e depois em **Instalar app** ou **Adicionar à tela inicial**.
- **iPhone (Safari):** abra o link, toque em **Compartilhar** e depois em **Adicionar à Tela de Início**.
- No primeiro uso: toque em **Fazer login com o Google** e **permita a localização**. A câmera abre pelo botão "Tirar foto".

---

## Como o app funciona
- **Login:** pelo Gmail cadastrado. A sessão dura 30 dias. Cada vendedor só vê e grava os próprios dados, e o servidor bloqueia alterações em registros de outro vendedor.
- **Sem internet:** os registros e as fotos ficam guardados no celular e são enviados sozinhos quando o sinal volta. Enquanto houver pendências, aparece um aviso no topo, e o vendedor não consegue sair da conta.
- **Provas da visita:** as fotos recebem uma marca com vendedor, data e hora. Cada visita grava a localização GPS, com link para o mapa na planilha. Visitas sem GPS aparecem como alerta no relatório.
- **Relatório D-1:** KM rodados, visitas, vendas, degustações, negociações, não vendas, conversão, horário da primeira e da última visita, alertas (KM não encerrado, sem GPS, agenda atrasada), motivos de não venda e preços da concorrência. Todo dia o histórico também é gravado na aba RESUMO_DIARIO.

## Calendário do relatório gerencial
- Envio às `HORA_RELATORIO` (CONFIG), **de segunda a sexta, exceto feriados**.
- Cada envio cobre os dias desde o último dia de envio até ontem: na segunda, sexta + sábado + domingo; depois de um feriado, o feriado também. Nenhum dia fica de fora.
- Feriados já incluídos: nacionais (01/01, 21/04, 01/05, 07/09, 12/10, 02/11, 15/11, 20/11, 25/12), Carnaval (segunda e terça), Sexta-feira Santa e Corpus Christi.
- Feriados municipais ou folgas da empresa: chave **FERIADOS** na aba CONFIG, separados por vírgula. `31/08` vale todo ano; `24/12/2026` vale só naquele ano.
- **App Vendas > Ver próximos disparos** mostra os 10 próximos envios e o período de cada um.
- A aba RESUMO_DIARIO continua com uma linha por vendedor e por dia (fins de semana e feriados só entram se houve atividade).

## Pedido na visita
- Ao marcar **Venda – negócio fechado**, aparece o cartão **Pedido**: o vendedor escolhe a tabela (**Especial 1**, **Padrão** ou **Especial 2**) e marca os volumes de cada produto. O total é calculado na hora.
- Ao salvar, o pedido vai para a aba **PEDIDOS**, uma linha por item, e a tela final mostra os botões **Enviar pedido ao cliente (WhatsApp)** e **Enviar pedido ao comercial**.
- O pedido aparece no histórico do cliente, com botão para reenviar, e o valor entra no relatório D-1.
- A aba PEDIDOS é criada sozinha no primeiro pedido; não é preciso rodar a configuração de novo.

## Gestão: painel, metas e retornos
- **Perfil gestor:** na aba VENDEDORES, escreva **GESTOR** na coluna `perfil` (D) da sua linha. No app, a aba **KM** do rodapé vira **Equipe**, com o painel da equipe. Quem tem perfil GESTOR não entra no ranking.
- **Metas:** menu **App Vendas > 3. Criar linhas de metas do mês** cria uma linha por vendedor na aba METAS. Preencha `meta_valor_rs`, `meta_visitas` e `meta_clientes_novos`. O vendedor vê a própria meta na tela Hoje; o gestor vê todas no painel.
- **Projeção:** realizado ÷ dias úteis passados × dias úteis do mês (segunda a sábado).
- **Periodicidade de pedido:** Diário, 2x por semana, Semanal, Quinzenal ou Mensal, no cadastro do cliente (obrigatória na venda).
- **Retornos:** prazo do próximo contato. Ordem da regra: compromisso agendado > periodicidade (último pedido + período) > degustação ou negociação (7 dias) > venda sem periodicidade (30 dias) > não venda (reativar em 60 dias). **Retornos em dia** = clientes acompanhados que não estão atrasados ÷ total.
- **Repetir pedido:** na visita com venda, o botão copia o último pedido do cliente para ajustar.

## Rota da semana e pontos (versão 7)
- **Aba ROTEIRO:** uma linha por parada (preenchida pela tarefa semanal de prospecção). O app lê as paradas do vendedor pelo e-mail da coluna `email`.
- **Vendedor, aba Hoje:** placar (pontos hoje, na semana e dias seguidos na meta) e "Minha rota de hoje", com as pendentes de dias anteriores no topo. Em cada parada: **Como chegar**, **Ligar**, **Registrar visita** (cadastro já preenchido) e **Não consegui** (motivo + foto da fachada).
- **Abordagem válida:** visita da rota com GPS a até `RAIO_GPS_M` metros da parada (mais a precisão do GPS, até 200 m), ou visita fora da rota com GPS. "Não consegui" com GPS no local tira a parada da conta da meta do dia.
- **Pontos (aba CONFIG):** `PONTOS_VISITA` (visita válida), `PONTOS_REGISTRO_COMPLETO` (cargo + próximo passo, ou não venda), `PONTOS_VENDA`, `PONTOS_ROTA_100` (todas as paradas do dia resolvidas). Meta diária: `META_ABORDAGENS_DIA`.
- **Gestor:** bloco "Rota e pontos da semana" no painel Equipe, alertas em "Onde agir", tabela "Rota e pontos" no relatório D-1 e colunas novas na RESUMO_DIARIO. Menu **App Vendas > Ver rota e pontos da semana**.
- **Férias:** chave `FERIAS_VENDEDORES` (ex.: `email: 28/12/2026 a 10/01/2027`). Quem está de férias não gera alerta de "sem visitas".
- **ROTEIRO_VENDEDORES:** uma linha só, com os vendedores separados por ";".

## Representantes PJ (versão 8)
Quem tem **PJ** na coluna `vinculo` da aba VENDEDORES usa o app como ferramenta comercial, sem nada que pareça controle de jornada. O objetivo é não criar provas de vínculo de emprego com o representante.

| | CLT (em branco) | PJ |
|---|---|---|
| KM diário e fotos do hodômetro | Sim | **Não aparece** (o servidor recusa) |
| Rota da semana, meta de abordagens, placar e pontos | Sim | **Não aparece** (fica fora da tarefa semanal e de `ROTEIRO_VENDEDORES`) |
| GPS na visita e "Não consegui" | Sim | **Não**: o app não pega a localização e a planilha não guarda |
| Fotos de fachada e vitrine | Obrigatórias na 1ª visita | **Opcionais** |
| Clientes, pedido com a tabela, WhatsApp, agenda e retornos | Sim | Sim |
| Aba Hoje | KM, rota, placar, meta | "Meu mês": pedidos e valor dos pedidos |
| 5º botão do menu | KM | **Preços** (tabela de preços, 3 tabelas) |
| Metas automáticas (menu 3) | Sim | Não |
| Painel Equipe | Ranking, Onde agir, Rota e pontos | Bloco separado **Representantes PJ**, só com vendido, pedidos, ticket e clientes novos |
| Relatório D-1 e RESUMO_DIARIO | Tabela por vendedor, alertas, rota | Bloco **Representantes PJ · resultado** (pedidos, valor, clientes novos). Não grava na RESUMO_DIARIO |

> O app ajuda, mas não substitui o contrato de representação comercial (Lei 4.886/65), o registro no CORE e a nota fiscal de comissão. Valide com o advogado trabalhista.

### Atualizar da versão 7 para a 8 (nesta ordem)
1. **Servidor:** abra a planilha > **Extensões > Apps Script**, apague o conteúdo do `Code.gs`, cole o `apps-script/Code.gs` desta versão e salve. Depois **Implantar > Gerenciar implantações > lápis > Versão: Nova versão > Implantar**. A URL `/exec` continua a mesma.
2. **App:** publique os arquivos da raiz no GitHub (branch `main`). O topo do app passa a mostrar "v8".
3. **Planilha:** a coluna `vinculo` aparece sozinha na aba VENDEDORES no primeiro acesso de alguém ao app (ou pelo menu **App Vendas > Atualizar estrutura da planilha**).
4. **Cadastrar o representante:** nova linha em VENDEDORES com e-mail Gmail, nome, **SIM** em ativo e **PJ** em vinculo.

## Distribuidor (versão 9)
Quem tem **DISTRIBUIDOR** na coluna `vinculo` vê o mesmo app do representante PJ, com uma diferença: o pedido fechado vai para a **central dele**, e não para o comercial da Villa.

- Coluna `central_whatsapp` (F) da aba VENDEDORES: número com DDD, **só dígitos**, ex.: `16999998888`.
- O botão passa a ser **Enviar pedido para a minha central**. O mesmo envio fica no histórico do cliente. O botão de envio ao cliente continua igual.
- Sem número, ou com número incompleto, o app mostra um aviso e **não** usa a central da Villa. O pedido fica salvo e pode ser enviado depois pelo histórico do cliente.
- O pedido continua indo para a aba **PEDIDOS**, e o resultado aparece no painel Equipe e no relatório D-1, no bloco de representantes PJ e distribuidores.
- Para trocar o número, basta alterar a planilha: vale em até 5 minutos, na próxima abertura do app.

### Atualizar da versão 8 para a 9 (nesta ordem)
1. **Servidor:** cole o `apps-script/Code.gs` novo e publique com **Implantar > Gerenciar implantações > lápis > Nova versão**.
2. **App:** publique os arquivos da raiz na branch `main`. O topo passa a mostrar "v9".
3. **Planilha:** menu **App Vendas > Atualizar estrutura da planilha** cria a coluna `central_whatsapp`.
4. **Cadastro:** linha nova em VENDEDORES com e-mail Gmail, nome, **SIM**, perfil em branco, **DISTRIBUIDOR** e o número da central. Só depois dos passos 1 e 2: o servidor antigo trataria o distribuidor como CLT, e o app antigo mandaria o pedido para o comercial da Villa.

## Cadastro do cliente e envio à Central (versão 10)
- Vale para CLT e PJ. Na tela do cliente, o cartão **Cadastro na Central** abre o cadastro completo: nome fantasia, CNPJ, razão social, responsável, CPF, endereço de entrega, cidade, horário de recebimento, telefone, e-mail, Instagram e Facebook.
- Pode ser salvo incompleto. Quando não falta nenhum campo obrigatório, aparece **Enviar cadastro à Central**, que abre o WhatsApp do número `whatsappComercial` (`precos.js`) com os dados, o nome do vendedor e a data. O vendedor ainda precisa tocar em enviar no WhatsApp.
- Na primeira venda de um cliente, a tela final da visita também leva ao cadastro.
- **Código do cliente:** quando a Central devolve o código, o vendedor registra no mesmo cartão. O servidor grava código, data, vendedor, tipo de venda e nome na base de comissão, a mesma aba que recebe as respostas do formulário de clientes. Assim o formulário deixa de ser necessário para clientes.
- **Regras da gravação:** o cálculo usa a primeira linha de cada código. Se o código já existe, o app não grava de novo e avisa quando ele é de outro vendedor. Só altera linhas que o próprio app criou (marca `APP VENDAS` em OBSERVAÇÕES). O nome gravado é o da aba VENDEDORES, em maiúsculas: use o mesmo nome que já aparece na base.
- **Distribuidor:** o cadastro vai para a central dele (`central_whatsapp`), nunca para a da Villa. Não há código do cliente nem gravação na base de comissão.
- Os dados do cadastro ficam na coluna oculta `json` da aba CLIENTES. São dados pessoais (CPF): restrinja quem acessa a planilha.

### Atualizar para a versão 10 (nesta ordem)
1. **Servidor:** cole o novo `apps-script/Code.gs` em **Extensões > Apps Script**, salve e vá em **Implantar > Gerenciar implantações > lápis > Versão: Nova versão > Implantar**.
2. **Planilha:** recarregue, use **App Vendas > Atualizar estrutura da planilha** e, na aba CONFIG, cole em `BASE_COMISSAO` o link da planilha que recebe as respostas do formulário. Vazia, nada é gravado na base e os códigos ficam pendentes.
3. **App Vendas > Testar ligação com a base de comissão** (só leitura).
4. **App:** publique os arquivos da raiz na branch `main`. O topo passa a mostrar "v10".
5. Se algum código foi digitado antes disso: **App Vendas > Registrar códigos pendentes na base de comissão**.

## Atualizar preços
Os preços ficam só no arquivo **`precos.js`**, espelho do *Simulador de Pedidos Vendedores*:
- `precos: [Especial 1, Padrão, Especial 2]`: preço por unidade, pedaço, kg ou pacote de 800 g.
- `mult`: quantas vezes o preço cabe na embalagem (pct 5 un = 5; pão de queijo 2 kg = 2,5; mini salgado 800 g = 0,8).
- Troque `vigencia` e publique. Os celulares recebem a tabela nova na próxima abertura com internet.

## Problemas comuns
| Sintoma | Causa e solução |
|---|---|
| "App ainda não configurado" | `config.js` está sem `API_URL` ou sem `GOOGLE_CLIENT_ID`. |
| Botão Google não aparece ou dá erro de origem | A origem `https://edpomarques.github.io` não foi cadastrada no Google Cloud (Parte 2.3). |
| "Este login não pertence ao app" | O `GOOGLE_CLIENT_ID` da aba CONFIG é diferente do que está no `config.js`. |
| "E-mail não autorizado" | Cadastre o e-mail na aba VENDEDORES com SIM. Pode levar 1 minuto para valer. |
| Fotos não aparecem no app | A conta da empresa bloqueia compartilhamento por link no Drive. As fotos continuam salvas na pasta, e os links estão na planilha. |
