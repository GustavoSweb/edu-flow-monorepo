# Backend da EduFlow na AWS

O Terraform prepara uma EC2 Ubuntu 24.04 x86, um volume raiz gp3 de 20 GiB
criptografado e um Elastic IP. O Compose instala API, PostgreSQL, Redis,
MinIO e Caddy na mesma instância. O frontend é servido pela Vercel.

## Condição de custo

Antes de criar recursos, confirme no faturamento da mesma conta a elegibilidade
da EC2 e da AMI na região selecionada, 20 GiB de EBS disponíveis e a franquia
remanescente de tráfego de internet. Inclua o tráfego de vídeo e PDF na estimativa.
A franquia de saída para a internet é compartilhada na conta, e o tráfego pode
ultrapassá-la. Créditos expirados, esgotados ou insuficientes bloqueiam este deploy
quando a conta depende deles. O plano precisa prever somente um IPv4 público.

O projeto não solicita NAT Gateway, load balancer, RDS, S3 ou zona paga de DNS.
O tipo T3 usa créditos de CPU padrão para evitar cobrança de excedentes.
Certificados HTTPS são emitidos pelo Caddy via ACME. Use domínios e SMTP já
disponíveis, dentro da cobertura confirmada para o período. O PostgreSQL e o MinIO
usam o disco local. Backup externo, retenção e restauração precisam ser
homologados antes de receber dados pessoais em produção.

## Preparação

Copie `terraform.tfvars.example` para `terraform.tfvars`. Informe o ID exato da
AMI elegível, o IPv4 de administração e a chave SSH pública. O valor de
`coverage_confirmed` vem desabilitado. Ative-o somente depois da verificação
da conta. Use o perfil AWS previamente autorizado, fora do Terraform.

```sh
terraform init
terraform validate
terraform plan -out=eduflow.tfplan
```

Revise a lista de recursos do plano e o custo no console. Com a cobertura
confirmada, aplique somente o plano revisado. Obtenha o endereço com
`terraform output -raw backend_ipv4` e configure os registros A dos dois domínios
no DNS já existente.

## Publicação do backend

Use o commit versionado que contém `apps/api` e esta pasta. Após o término do
cloud-init, copie `.env.example` para `.env` na EC2 e configure as credenciais
diretamente no host, com permissão `0600`. Use senha em hexadecimal para o
PostgreSQL (a URI de conexão é montada pelo Compose), uma chave JWT de pelo
menos 32 caracteres, SMTP com TLS em porta suportada e credenciais do MinIO.
O bucket é criado privado. Mantenha os segredos fora do Git, do Terraform e
do user data da instância.

Em `infra/aws` na EC2:

```sh
sudo cloud-init status --wait
sudo docker compose config --quiet
sudo docker compose up -d --build
sudo docker compose ps
curl --fail https://api.example.com/api/v1/health
```

A inicialização da API aplica as migrações Prisma. Para habilitar pagamentos,
configure os segredos e o webhook Stripe descritos no README principal.
O volume criptografado é preservado durante reinicializações. A proteção do
Terraform impede a destruição da instância por engano.

Na Vercel, configure `NEXT_PUBLIC_USE_MOCKS=false` e
`NEXT_PUBLIC_API_URL=https://api.example.com/api/v1` no ambiente desejado e
republique o commit correspondente. Aponte `WEB_ORIGIN` do backend para a
origem HTTPS exata da Vercel. Valide login, catálogo e upload de material
com URLs assinadas.
