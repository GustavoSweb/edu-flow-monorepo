# EduFlow

Plataforma de cursos para concursos públicos — **Do edital à aprovação.**

Monorepo com pnpm workspaces e Turborepo.

```
apps/
  web/          Frontend Next.js 16 (Feature-Sliced Design)
  api/          Backend NestJS (monólito modular)
packages/
  contracts/    Esquemas Zod e tipos compartilhados entre web e api
  tokens/       Tokens de design da marca (cores, tipografia, espaços)
  config/       tsconfig base compartilhado
```

## Requisitos

- Node.js 22.12 ou superior
- pnpm 10 (`corepack enable`)

## Como rodar

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local
pnpm dev:web
```

O frontend abre em http://localhost:3000. Use `NEXT_PUBLIC_USE_MOCKS=true` para navegar pelo protótipo
com dados de exemplo (T01–T41).

### Testar os três perfis

Em `/entrar`, os botões **Aluno**, **Instrutor** e **Admin** abrem uma sessão de exemplo. Pelo formulário, o e-mail
decide o perfil: começando com `admin` → admin; com `ana` ou contendo `instrutor` → instrutor; qualquer outro → aluno.
O `proxy.ts` protege as rotas por perfil: sem sessão vai para `/entrar`, perfil errado recebe a tela 403 (T05).

| Perfil | Começa em | Telas |
|---|---|---|
| Aluno | `/meus-cursos` | T10–T19, T40–T41, checkout T08–T11 |
| Instrutor | `/instrutor` | T20–T27 (assistente em `/instrutor/cursos/novo`) |
| Admin | `/admin` | T30–T38 |

No checkout, o cartão `4000 0000 0000 0002` simula recusa (T09e); qualquer outro aprova. Cupons: `EDITAL30`, `PRIMEIRA10`.

## Scripts

### API e autenticação

Para executar a API em desenvolvimento, suba PostgreSQL, Mailpit, MinIO e Redis com `docker compose up -d`.
Copie `apps/api/.env.example` para `apps/api/.env` e preencha `JWT_SECRET` com um valor aleatório de pelo menos
32 caracteres. Gere um segredo local com `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
Em seguida, rode:

```bash
pnpm --filter @eduflow/api db:migrate
pnpm --filter @eduflow/api dev
```

A API fica em `http://localhost:3333/api/v1`, com Swagger UI em `http://localhost:3333/api/docs`.
Use `NEXT_PUBLIC_USE_MOCKS=false` no `apps/web/.env.local`, inicie o frontend e acesse `/cadastro`.
Abra a confirmação em `http://localhost:8025` e entre com a conta criada. O login real leva a `/minha-conta`
enquanto os módulos de catálogo, aprendizagem e operação ainda dependem do backend.

Com a API e o Mailpit locais em execução, `pnpm --filter @eduflow/api test:e2e` valida o fluxo e cria um usuário
de teste no banco configurado na API.

### Candidatura de instrutor

No console local do MinIO (`http://localhost:9001`), entre com as credenciais do Compose e crie o bucket privado
`eduflow-private`. Configure uma regra de expiração para o prefixo `instructor-samples/pending/` para remover
uploads temporários. Em S3, libere `POST` na configuração CORS para a origem do frontend. Use o endpoint S3
público nos links assinados e credenciais do ambiente AWS em produção.

Uma conta de aluno confirmada pode enviar uma candidatura com vídeo. A revisão administrativa exige uma
conta com perfil `ADMIN`. Para provisionar uma conta administrativa local, confirme o e-mail normalmente
e, como operador do banco local, execute no PostgreSQL
`UPDATE users SET role = 'ADMIN' WHERE email = 'EMAIL_CONFIRMADO' AND email_verified_at IS NOT NULL;`.
As decisões ficam acessíveis em `/quero-ser-instrutor/status`; a fila de revisão está em `/admin/solicitacoes`.

Para incluir o teste de candidatura em `pnpm --filter @eduflow/api test:e2e`, configure
`EDUFLOW_TEST_DATABASE_URL` com a URL de um banco de teste isolado usado pela API. O teste cria
contas, provisiona um administrador de teste e usa o bucket configurado. Com
`EDUFLOW_TEST_WEB` apontando para o Next.js em modo real, o teste verifica também as páginas integradas.

### Criação e publicação de cursos

Com uma conta de instrutor, abra `/instrutor/cursos`, crie o curso e salve sua estrutura para liberar os editores
das aulas. Use texto, link, PDF ou vídeo MP4. Depois de preencher todas as aulas e definir o preço, envie
o curso para revisão. O administrador revisa em `/admin/cursos?aba=revisao`. O curso aprovado aparece
em `/cursos`. Uma alteração em curso publicado o devolve à fila de revisão.

Os materiais ficam privados. Configure também a expiração do prefixo `course-materials/pending/`
no bucket local ou de produção. O teste de catálogo usa o mesmo ambiente isolado configurado para o teste de candidatura.

### Checkout e matrículas

No modo real, o instrutor configura cupons por curso na etapa **Preço**. Um pedido com total zero libera
a matrícula imediatamente. O pagamento por Pix ou cartão precisa das chaves de teste da Stripe
na API (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`) e no frontend
(`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`), além da fila BullMQ no Redis (`REDIS_URL`).
Ative Pix e cartão para a conta de teste no Dashboard da Stripe.

Para receber webhooks no ambiente local, execute:

```bash
stripe listen --events payment_intent.succeeded,payment_intent.canceled,payment_intent.payment_failed,refund.created,refund.updated,refund.failed,invoice.paid,customer.subscription.deleted,checkout.session.expired --forward-to localhost:3333/api/v1/webhooks/stripe
```

Use o segredo informado pela CLI em `STRIPE_WEBHOOK_SECRET` e reinicie a API. A confirmação vem do
webhook assinado e cria a matrícula junto com a baixa do pedido. Em **Meus pedidos**, o aluno pode
retomar ou cancelar um pedido pendente. O acesso ao curso matriculado dura 12 meses.

### Assinaturas de cursos

Em **Instrutor → Cursos → Preço**, a mensalidade é opcional e passa pela mesma revisão
do preço avulso. O aluno inicia a assinatura em cartão no Stripe Checkout e pode cancelar
a renovação em **Meus pedidos**, mantendo o acesso até o fim do período pago.
Pix e cupons continuam disponíveis na compra avulsa. A integração brasileira faz
cobranças avulsas no cartão à vista. O parcelamento citado no manual precisa de um
meio de pagamento elegível e homologação própria.

Cada fatura paga é conciliada uma única vez, gera um pedido com matrícula até o fim do
período faturado, preserva o progresso acadêmico e agenda o repasse em D+8.
Falhas de cobrança deixam de estender a matrícula. Configure na Stripe as tentativas
de cobrança e o encerramento de assinaturas inadimplentes. Cadastre os eventos de
assinatura no mesmo webhook do checkout. Solicitações de reembolso tratam o pedido da
fatura específica. O cancelamento das cobranças futuras é feito na assinatura.

### Reembolsos e repasses

Aplique as migrações antes de iniciar a API. A fila de pagamentos reconcilia estornos
e repasses pendentes pelo PostgreSQL, mesmo quando uma notificação da Stripe atrasa.
O aluno solicita e acompanha o reembolso em **Meus pedidos**. O administrador decide
os casos manuais em **Reembolsos** e vincula as contas brasileiras habilitadas para
transferência em **Repasses D+8**. Use o ID de uma conta Connect já vinculada à plataforma Stripe.

O prazo de oito dias começa na confirmação do pagamento. O valor transferido à
conta Connect corresponde ao total cobrado menos a comissão de 20% e a taxa efetiva
da Stripe. O crédito posterior na conta bancária segue o calendário da conta Connect.
Enquanto houver análise ou estorno pendente, a plataforma retém o repasse.

Para testar a compra gratuita no banco isolado, execute `node --test test/commerce.test.mjs` em
`apps/api` com `EDUFLOW_TEST_DATABASE_URL` e `EDUFLOW_TEST_JWT_SECRET`. O segredo deve corresponder
ao `JWT_SECRET` da API de teste. Para incluir Pix, cartão e webhook no teste automatizado, execute
`node test/support/stripe-fixture.mjs` e inicie a API com `NODE_ENV=test`,
`STRIPE_TEST_API_URL=http://127.0.0.1:53434`, `STRIPE_SECRET_KEY=sk_test_eduflow_fixture` e um
segredo local `STRIPE_WEBHOOK_SECRET`. Configure esse mesmo segredo em
`EDUFLOW_TEST_STRIPE_FIXTURE_WEBHOOK_SECRET` no processo de teste. Esse cenário simula a Stripe e usa
PostgreSQL e Redis reais. Se `EDUFLOW_TEST_API` apontar para o proxy do Next.js, use
`EDUFLOW_TEST_WEBHOOK_API` para apontar diretamente para a API NestJS. Para incluir estornos e
repasses, configure também `EDUFLOW_TEST_STRIPE_FIXTURE_URL=http://127.0.0.1:53434`.

### Progresso e certificados

Em **Meus cursos**, o aluno pode marcar cada aula como concluída. Aulas em vídeo também são concluídas
automaticamente quando o player registra pelo menos 90% assistidos. O progresso é calculado pelo número de
aulas concluídas na matrícula.

Ao concluir todas as aulas, a API registra uma emissão e gera o PDF no bucket privado. Com `REDIS_URL`
configurado, o BullMQ processa a emissão e retoma as pendências. Em **Certificados**, apenas o titular
baixa o PDF, enquanto o código permite verificar a emissão em `/certificado/<código>`. O certificado
guarda o nome, o curso, a carga horária e a data da conclusão, e continua disponível após o prazo de acesso.

O teste `test/progress.test.mjs` usa o mesmo banco e segredo JWT de teste do checkout. Defina
`EDUFLOW_TEST_CERTIFICATE_PDF` com um caminho de teste caso queira salvar o PDF de exemplo para inspeção.

### Exercícios de código

No modo real, o instrutor seleciona **Exercício de código (Python)** ao editar uma
aula e informa o código inicial e os casos de teste, com entrada padrão e saída
esperada. O aluno matriculado edita o programa no Monaco, vê a saída e os erros
no terminal e pode restaurar o código de uma submissão anterior.

O Pyodide executa o Python 3.12 em um Web Worker isolado no navegador, com tempo
máximo de cinco segundos por execução. O navegador carrega o runtime do próprio
EduFlow antes de iniciar o sandbox. A API registra o código e o resultado declarado
pelo navegador para acompanhamento formativo. Aplique as migrações para habilitar
o histórico de submissões.

O teste em `apps/api/test/practice.test.mjs` cobre publicação, matrícula e histórico.
Para incluir a execução real em Chromium, configure `EDUFLOW_TEST_WEB`,
`EDUFLOW_TEST_PLAYWRIGHT` com a URL de arquivo do módulo `playwright-core/index.mjs`
e `EDUFLOW_TEST_BROWSER` com o caminho do executável do navegador.

### Painéis de métricas

Em **Métricas**, o administrador consulta a plataforma. Em **Resultados**, o
instrutor consulta seus cursos. Os filtros de período e curso afetam os
indicadores, gráficos e tabelas.

Vendas e receita bruta usam a data da confirmação do pagamento. A receita após
estornos deduz os reembolsos confirmados no período, inclusive de compras
anteriores. Comissão, taxas e repasses são exibidos no histórico de repasses.
Progresso médio e conclusão usam as matrículas abertas no período, incluindo as
gratuitas e excluindo as revogadas. A conclusão exige todas as aulas do curso.

### Notificações e e-mails transacionais

O menu **Notificações** mostra os avisos da conta e permite marcar itens como
lidos. O EduFlow registra a confirmação de compra ou matrícula, a decisão sobre a
candidatura de instrutor, a revisão de curso, o reembolso e a emissão do certificado.

O registro do evento acompanha a transação original no PostgreSQL. A API entrega
os e-mails pelo SMTP configurado em `SMTP_URL`, com remetente em `EMAIL_FROM` e
links baseados em `WEB_ORIGIN`. Se o SMTP recusar a entrega, o e-mail permanece na
fila para nova tentativa. Use o Mailpit local para validar a entrega sem enviar a
destinatários reais.

### Gestão administrativa de usuários e pedidos

Em **Usuários**, filtre por nome, e-mail, perfil ou situação da conta. O bloqueio
e a mudança de perfil encerram as sessões anteriores. A reativação libera um
novo login. Para bloquear outra conta administradora, altere primeiro o perfil
dessa conta. Alterações no próprio acesso exigem outra conta administradora.

Em **Pedidos**, filtre por situação, método, data de criação ou texto. A linha
do tempo mostra os fatos registrados. Assine também o evento
`payment_intent.payment_failed` na Stripe para visualizar tentativas recusadas.
O pedido continua aberto para nova tentativa até ser confirmado ou cancelado.
O reenvio de comprovantes de pedidos confirmados reutiliza a fila de e-mail.

### Privacidade e dados pessoais

Em **Minha conta → Privacidade e dados pessoais**, o titular baixa o arquivo JSON
da conta ou solicita a exclusão com confirmação da senha. O pedido gera um
protocolo e pode ser cancelado enquanto aguarda análise.

Em **Solicitações de privacidade**, a aprovação encerra as sessões, elimina os
dados da conta que não precisam ser conservados e preserva as referências
internas dos pedidos, estornos, repasses e do protocolo. Pedidos, estornos e
repasses em aberto precisam de conciliação. Cursos precisam de um instrutor
sucessor ativo para preservar o acesso de outros alunos.

O protocolo fica em **Executando** até o worker remover os arquivos privados
e as versões no bucket. A espera inicial permite expirar as autorizações de
upload emitidas antes da aprovação. A identidade histórica de emissão dos
certificados de outros alunos é preservada. O controlador gerencia os prazos
de conservação e a verificação do descarte nos backups e provedores externos.

### Retenção e descarte após aprovação

Em **Admin → Privacidade → Retenção e descarte**, cada nova aprovação abre verificações
de backup e e-mail transacional. A fila inclui a Stripe quando há um pagamento vinculado
ou uma conta Connect. O estado da exclusão na aplicação acompanha a limpeza local.
A fila de retenção acompanha a confirmação de cada serviço e exige um identificador de
evidência. A conservação obrigatória exige registro da base aplicável e da revisão
futura na evidência operacional. Informe no painel somente o identificador dessa
evidência. Ao confirmar o descarte ou a ausência de registros, a EduFlow apaga as
referências usadas para localizar o titular no prestador.

| Escopo | Política operacional |
| --- | --- |
| PostgreSQL gerenciado | Backup diário criptografado e janela de recuperação de sete dias. Confirmar o descarte após verificar que a janela de restauração já começa depois da aprovação e que não há cópias anteriores em snapshots manuais, réplicas, exportações ou cofres de backup. |
| S3 | A exclusão local remove versões dos objetos privados do titular no bucket configurado. Verificar separadamente os destinos se houver replicação ou backup do bucket. |
| E-mail transacional | Solicitar ao prestador o descarte da atividade do destinatário, incluindo mensagens e logs identificáveis sob controle do serviço. Registrar a confirmação ou exceção com o protocolo retornado. O transporte SMTP serve para entrega, e a execução do descarte depende do painel ou do canal de privacidade do prestador contratado. |
| Stripe e Connect | Usar os IDs de PaymentIntent e da conta Connect para encaminhar o descarte de dados acessórios pelo canal de privacidade aplicável. Preservar transações, estornos, repasses e dados sujeitos à conservação obrigatória. Registrar o protocolo do prestador e a data de nova revisão quando houver retenção. |

O prazo de sete dias é da janela de backup. Registros financeiros permanecem no banco
operacional com referência pseudonimizada pelo prazo aplicável a cada obrigação. A
configuração do projeto não define um prazo fiscal único. A evidência da conservação
deve indicar a categoria, fundamento, prazo aplicável e responsável pela revisão.

Em uma instância PostgreSQL no Amazon RDS, execute o script com AWS CLI autenticado e
com a região correta selecionada. O modo padrão consulta o estado e inventaria os
snapshots manuais da instância. Use `-Apply` para solicitar a configuração de sete dias
na próxima janela de manutenção e execute a consulta novamente após a aplicação.

```powershell
./apps/api/ops/rds-backup-retention.ps1 -Instance eduflow
```

Em uma recuperação, mantenha a restauração isolada de tráfego e filas. Use uma referência
confiável, atualizada após as últimas exclusões, com a migração de retenção aplicada no
ambiente de referência e no restaurado. Informe as duas conexões por variáveis de
ambiente (`EDUFLOW_PRIVACY_BASELINE_URL` e `EDUFLOW_PRIVACY_RESTORE_URL`) e execute
`pnpm --filter @eduflow/api exec node ops/verify-privacy-restore.mjs`. Um resultado
negativo bloqueia a publicação. Reaplique as exclusões posteriores ao snapshot mantendo
os registros obrigatórios, reconcilie a fila dos prestadores e repita a verificação
antes de reabrir o acesso. Sem uma referência pós-exclusão confiável, mantenha a
restauração isolada até reconciliar as exclusões com os registros operacionais.
Protocolos concluídos antes desta migração exigem conferência pelo histórico operacional
dos backups e prestadores.

### Comandos do monorepo

| Comando | O que faz |
|---|---|
| `pnpm dev` | Sobe todos os apps em modo de desenvolvimento |
| `pnpm build` | Build de produção |
| `pnpm lint` | ESLint e Steiger (regras do FSD) |
| `pnpm typecheck` | Checagem de tipos |

## Teste de carga do catálogo

Com a API de homologação em execução, configure `NEXT_PUBLIC_API_URL` e
`NEXT_PUBLIC_USE_MOCKS=false`, gere o build de produção do frontend e, em
`apps/web`, execute `node test/catalog-load.mjs`. O teste abre temporariamente
o build em loopback. Para testar uma implantação, informe
`EDUFLOW_CATALOG_ORIGIN` com a URL desse ambiente.

O teste simula 50 usuários simultâneos. Cada usuário abre o catálogo e uma
consulta filtrada, totalizando 100 respostas HTTP. O relatório mostra média,
p95, máximo e erros. O limite de p95 do catálogo é de 1.500 ms por padrão e
pode ser configurado em `EDUFLOW_CATALOG_P95_MS`. Esse limite operacional é
específico do teste. A meta documental de 3 segundos se refere ao painel
administrativo sob carga normal. Separe execuções locais pela janela do
limitador da API ou utilize uma instância de homologação sem tráfego anterior.

## Frontend: Feature-Sliced Design

```
apps/web/
  app/          Só rotas do Next.js; cada page.tsx reexporta uma página de src/_pages
  src/
    _app/       Providers, fontes, estilos globais
    _pages/     Telas agrupadas por área: publico/, aluno/, instrutor/, admin
    widgets/    Blocos grandes (cabeçalho, rodapé, card de compra)
    features/   Ações do usuário (entrar, criar conta, filtrar catálogo, aplicar cupom)
    entities/   Conceitos do negócio (curso, matrícula, questão, pedido, certificado, sessão…)
    shared/     UI base, cliente HTTP, utilitários, configuração
```

Uma camada só importa das camadas abaixo dela, sempre pela API pública (`index.ts`) de cada slice.
As camadas `app` e `pages` do FSD usam o prefixo `_` porque esses nomes são reservados pelo Next.js.

## Commits

Conventional Commits (`feat(web): adiciona catálogo`), versões com SemVer.
