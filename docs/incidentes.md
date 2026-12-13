# Registro de incidentes

Erros reais dos agentes durante a instalação do harness do Balcão. Cada entrada diz o que aconteceu, o que mudou no harness para não se repetir e o commit dessa mudança.

## 1. A subida derrubou o banco de outro projeto da máquina

- **O que aconteceu:** para medir o comportamento de antes, o agente seguiu o README antigo e rodou `docker compose up -d` na pasta `projeto/`. O `docker-compose.yml` não definia nome de projeto, então o Docker usou o nome da pasta. Outro projeto da mesma máquina, também numa pasta `projeto/` e no ar, tinha um container com o mesmo nome (`projeto-db-1`). O `up` destruiu e recriou esse container; em seguida o compose do outro projeto derrubou o Postgres recém-criado. Os volumes de dados não foram apagados, mas os dois ambientes caíram. Logo depois, o agente rodou as migrations sem esperar o banco ficar pronto e levou `P1001: Can't reach database server`.
- **Mudança no harness:** a subida (`npm run up`, em `scripts/ambiente.mjs`) sempre chama o compose com `-p balcao-<id-da-cópia>`, onde o id junta o nome da pasta e um hash do caminho; duas pastas com o mesmo nome viram projetos diferentes. O `docker-compose.yml` ganhou healthcheck e um aviso no topo, e a subida usa `up --wait` antes das migrations.
- **Commit:** `f19a43e`

## 2. A segunda subida falhou com a máquina ocupada

- **O que aconteceu:** o agente escreveu a subida e só a testou com a máquina folgada. Com outros processos pesados rodando, a segunda `npm run up` seguida aplicou as migrations e quebrou logo depois, na seed, com `Can't reach database server`, embora o Postgres estivesse no ar. A URL do banco gerada pela subida não definia prazo de conexão, e o padrão do Prisma desistia cedo demais. Um proxy que atrasa a conexão em 8 segundos reproduziu o mesmo erro.
- **Mudança no harness:** a URL que a subida gera em `scripts/ambiente.mjs` leva `connect_timeout=30`. Com o mesmo atraso de 8 segundos, a seed passa.
- **Commit:** `798f0a4`

## 3. O agente apagou os dados da cópia de trabalho sem perguntar

- **O que aconteceu:** antes de refatorar a API, o agente queria um ambiente limpo e rodou `npm run down:clean` na cópia de trabalho de outra pessoa, quando bastava `npm run up`. O comando apagou na hora o banco e os anexos daquela cópia, sem dizer o que ia sumir. A seed recriou as contas e os chamados de exemplo, mas o que tivesse sido criado ali à mão estaria perdido.
- **Mudança no harness:** `down:clean` (em `scripts/ambiente.mjs`) mostra o banco e a quantidade de anexos que vai apagar e só continua se a pessoa digitar o identificador da cópia. Sem terminal, que é como um agente roda, ele se recusa, não apaga nada e manda perguntar antes; a opção `--sim` existe para depois dessa resposta.
- **Commit:** `f7c1d4f`

## 4. O gate de código morto deixava passar tipo, enum e classe sem uso

- **O que aconteceu:** o knip não acusa um export usado só na assinatura de outro export do mesmo arquivo. O agente percebeu a falha com `export type` e a compensou com uma busca de texto, que só lia `export type` e `export interface` no começo da linha e aceitava como uso qualquer nome igual em outro arquivo. Uma revisão da entrega plantou outras formas do mesmo erro e seis passaram com código 0, entre elas `export enum`, `export class` e `export type { Nome }` separado da declaração.
- **Mudança no harness:** a checagem da G10 em `scripts/gates.mjs` usa a API do TypeScript para saber qual export cada nome cita. Só vale o uso do próprio export em outro arquivo; importar, reexportar ou repetir o nome não conta.
- **Commit:** `a22519c`
