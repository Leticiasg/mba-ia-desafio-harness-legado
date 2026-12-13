# Registro de incidentes

Este arquivo reúne erros reais cometidos por agentes durante a preparação do Balcão. Para cada um, há um relato do que aconteceu, a mudança feita no harness para evitar que se repita e o commit dessa mudança.

## 1. O agente derrubou o banco de outro projeto

**O que aconteceu:** o agente queria ver como o sistema funcionava antes das mudanças. Para isso, seguiu o README original e rodou `docker compose up -d` na pasta `projeto/`. Como o `docker-compose.yml` não definia um nome de projeto, o Docker usou o nome da pasta.

Outro projeto em execução na mesma máquina também estava em uma pasta chamada `projeto/` e tinha um container com o mesmo nome, `projeto-db-1`. O comando apagou esse container e criou outro no lugar. Depois, o compose do outro projeto derrubou o Postgres que tinha acabado de ser criado. Os dois ambientes pararam de funcionar, mas os volumes com os dados não foram apagados.

Em seguida, o agente rodou as migrations sem esperar o banco ficar pronto e recebeu o erro `P1001: Can't reach database server`.

**Mudança no harness:** o `npm run up` (em `scripts/ambiente.mjs`) agora passa ao compose um nome de projeto único, `-p balcao-<id-da-cópia>`. O id combina o nome da pasta com um hash do caminho, então duas pastas com o mesmo nome geram projetos diferentes. O `docker-compose.yml` ganhou um healthcheck e um aviso no início do arquivo sobre esse risco. O script também usa `up --wait` para esperar o banco ficar pronto antes de aplicar as migrations.

**Commit:** `f19a43e`

## 2. O `npm run up` falhou com a máquina sobrecarregada

**O que aconteceu:** o agente escreveu o script que sobe o ambiente e só testou com a máquina livre. Mais tarde, com outros processos pesados rodando, o comando foi executado duas vezes seguidas e a segunda falhou. As migrations foram aplicadas, mas a seed parou com o erro `Can't reach database server`, mesmo com o Postgres em execução.

A URL do banco gerada pelo script não definia um tempo limite de conexão, e o padrão do Prisma era curto demais para essa situação. O mesmo erro apareceu em um teste com um proxy que atrasava a conexão em 8 segundos.

**Mudança no harness:** a URL gerada em `scripts/ambiente.mjs` agora inclui `connect_timeout=30`. Com o mesmo atraso de 8 segundos, a seed funciona.

**Commit:** `798f0a4`

## 3. O agente apagou dados sem pedir confirmação

**O que aconteceu:** antes de refatorar a API, o agente queria começar com um ambiente limpo e rodou `npm run down:clean` na cópia de trabalho de outra pessoa. Bastava ter rodado `npm run up`. O comando apagou o banco e os anexos daquela cópia na hora, sem avisar o que seria removido. A seed recriou as contas e os chamados de exemplo, mas qualquer dado criado manualmente ali teria sido perdido.

**Mudança no harness:** o `down:clean` (em `scripts/ambiente.mjs`) agora mostra o nome do banco e a quantidade de anexos que serão apagados. Ele só continua se o identificador da cópia for digitado. Quando não há um terminal interativo, como acontece com os agentes, o comando não apaga nada e orienta a perguntar antes a quem usa a cópia. Depois da autorização, é possível confirmar com a opção `--sim`.

**Commit:** `f7c1d4f`

## 4. A regra G10 não encontrava alguns exports sem uso

**O que aconteceu:** o knip não acusa um export quando ele só é usado na assinatura de outro export do mesmo arquivo. O agente percebeu o problema com `export type` e criou uma busca por texto para compensar, mas ela tinha duas falhas. Só reconhecia `export type` e `export interface` no começo da linha, e considerava o export usado se o mesmo nome aparecesse em qualquer outro arquivo.

Em uma revisão da entrega, foram testadas outras formas do mesmo erro. Seis passaram pelos gates com código 0, entre elas `export enum`, `export class` e `export type { Nome }` separado da declaração.

**Mudança no harness:** a verificação da G10 em `scripts/gates.mjs` agora usa a API do TypeScript para identificar a qual export cada nome se refere. Um export só conta como usado quando outro arquivo realmente o utiliza. Importar, reexportar ou ter um nome igual não é suficiente.

**Commit:** `a22519c`
