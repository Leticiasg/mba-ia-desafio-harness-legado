# Balcão

Central de chamados. O cliente abre um chamado, uma IA define categoria e prioridade em segundo plano, o atendente assume, responde e resolve, e o admin acompanha as estatísticas.

- `api/`: API em Express e Prisma, mais o worker de triagem, que roda em processo separado.
- `web/`: front em React e Vite.
- `blackbox/`: testes caixa-preta, o contrato da API.
- `scripts/`: subida, derrubada e gates.

O projeto parte deste [repositório base](https://github.com/devfullcycle/mba-ia-desafio-harness-legado), onde está o [enunciado](https://github.com/devfullcycle/mba-ia-desafio-harness-legado/blob/main/ENUNCIADO.md). Agentes de código começam pelo [AGENTS.md](AGENTS.md).

## Como rodar

### Pré-requisitos

- Linux ou macOS
- Docker no ar, com `docker compose`
- Git
- Node.js 22 ou superior

### Subir

Na raiz do projeto:

```bash
npm run up
```

Esse comando instala as dependências, cria os arquivos `.env`, sobe o Postgres, aplica as migrations e a seed, inicia a API, o worker e o front e liga o hook do Git. Pode ser repetido sem derrubar antes: o que está no ar continua, e a seed não duplica nada.

No fim, a subida informa:

| Linha | O que é |
|---|---|
| `API` | endereço da API desta cópia |
| `Front` | endereço para abrir no navegador |
| `Banco` | URL do Postgres desta cópia |
| `Anexos` | pasta dos arquivos enviados nesta cópia |
| `Logs` | pasta com `api.log`, `worker.log` e `web.log` |

### Derrubar

```bash
npm run down
```

Para só o que esta cópia iniciou e guarda o banco e os anexos para a próxima subida. Para apagar também os dados:

```bash
npm run down:clean
```

Ele mostra o que vai apagar e pede o identificador da cópia para confirmar.

### Gates

```bash
npm run gates
```

Precisa das dependências instaladas pela subida. Não precisa do banco.

### Duas cópias ao mesmo tempo

```bash
git worktree add ../copia-b
cd ../copia-b
npm run up
```

A segunda cópia ganha portas, banco, pasta de anexos e worker próprios.

### Testes caixa-preta

Com a cópia no ar, troque `<API>` pelo endereço da linha `API` da subida:

```bash
cd blackbox
npm ci
API_URL=<API> npm test
```

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

A IA roda em modo fake por padrão: classifica por palavras-chave e não usa chave.

## Gates

`npm run gates` roda todas as verificações, mesmo quando uma delas falha. A saída termina com uma linha por violação, com o ID da regra, o arquivo e o motivo, e o comando sai com erro se houver alguma.

| ID | Regra | Ferramenta |
|---|---|---|
| G1 | `api/` e `web/` compilam sem erro de tipo | TypeScript (`tsc --noEmit`) |
| G2 | Lint sem erro nem aviso: sem `any`, sem variável sem uso, sem comentário de supressão | ESLint e typescript-eslint |
| G3 | Os testes unitários da API passam | Vitest |
| G4 | `api/src/http/` não acessa repositórios nem o Prisma | dependency-cruiser |
| G5 | Variável de ambiente só em `api/src/config/` e `web/src/config/` | ESLint |
| G6 | Serviço não importa Express nem nada de `api/src/http/`, nem só o tipo | dependency-cruiser e ESLint |
| G7 | `openai` só em `api/src/integrations/` | dependency-cruiser |
| G8 | `web/` não importa nada de `api/` | dependency-cruiser |
| G9 | Sem import circular | dependency-cruiser |
| G10 | Sem arquivo, export nem dependência sem uso | knip e uma checagem com a API do TypeScript em `scripts/gates.mjs` |
| G11 | Endereço e porta só em `config/` (regra própria) | ESLint |
| G12 | Um só cliente do Prisma, em `api/src/repositories/prisma.ts` (regra própria) | ESLint |

As configurações estão em `eslint.config.mjs`, `.dependency-cruiser.cjs`, `api/knip.json` e `web/knip.config.js`.

O hook em `.githooks/pre-commit` roda tipos, lint e imports no projeto inteiro e bloqueia o commit quando algo falha. Testes e código morto ficam só no comando completo, para o commit não demorar.

### Exemplos das regras próprias

Cada regra tem um arquivo de exemplo com a violação. Copie para o código, rode os gates, veja a falha e apague a cópia.

**G11**, que deve listar `G11 web/src/utils/exemplo-g11.ts`:

```bash
cp docs/regras-proprias/G11-endereco-fixo.ts web/src/utils/exemplo-g11.ts
npm run gates
rm web/src/utils/exemplo-g11.ts
```

**G12**, que deve listar `G12 api/src/jobs/exemplo-g12.ts`:

```bash
cp docs/regras-proprias/G12-cliente-prisma.ts api/src/jobs/exemplo-g12.ts
npm run gates
rm api/src/jobs/exemplo-g12.ts
```

O motivo de cada uma está em [docs/regras-proprias](docs/regras-proprias/README.md).

## Decisões

### Isolamento das cópias

- **Identidade:** cada cópia tem um identificador formado pelo nome da pasta e por um hash do caminho. Duas pastas com o mesmo nome não se confundem.
- **Portas:** a subida parte de um deslocamento tirado do hash, testa se a porta está livre e grava a escolha em `.balcao/`, que o Git ignora. As próximas subidas usam as mesmas portas, se continuarem livres.
- **Banco:** um Postgres por cópia, com projeto do Docker e volume próprios. Gasta mais memória que um Postgres compartilhado, mas derrubar uma cópia nunca mexe no banco da outra.
- **Front e API:** a subida passa ao front o endereço da API da mesma cópia, e à API a origem do front que o CORS deve aceitar.
- **Anexos:** ficam em `.balcao/uploads/`, dentro da cópia. Antes iam para uma pasta única em `/tmp`.

### Correção das violações

As regras vieram primeiro. A primeira rodada acusou 83 violações, e o código foi corrigido em grupos, com a suíte caixa-preta e a comparação de 60 respostas da API antes e depois da refatoração.

- As rotas deixaram de falar com o banco e com a OpenAI. Elas chamam serviços já montados em `api/src/services/index.ts`.
- Os serviços deixaram de conhecer o Express. Eles lançam `DomainError`, e `api/src/http/errors.ts` escolhe o status HTTP.
- A leitura de variáveis de ambiente foi para `config/`, na API e no front.
- O front ganhou os próprios tipos, em vez de importar os da API.
- O import circular entre notificações e chamados foi desfeito.
- Os `any` viraram tipos, e o código e as dependências sem uso saíram.

Nenhuma regra foi desligada por comentário, e nenhum arquivo de `api/src/` ou `web/src/` ficou fora da verificação.

### Documentação para agentes

O `CLAUDE.md` antigo citava comandos e pastas que não existiam, mandava usar `any` quando o tipo atrapalhasse e resolvia porta ocupada com `kill -9`. Ele foi trocado por um arquivo que só aponta para o `AGENTS.md`.

O `AGENTS.md` é um índice de até 60 linhas: ambiente, gates, contas, camadas e onde está o detalhe. O que uma ferramenta consegue cobrar virou gate ou script, porque instrução escrita pode ser esquecida.

### Testes de integração

Os testes de `api/test/integration/` continuam como estavam e não entram nos gates. Eles **apagam todas as tabelas** do banco em `DATABASE_URL_TEST`, e a subida não configura esse banco. Para rodar, use um banco separado no Postgres da cópia, trocando `<porta>` pela porta da linha `Banco`:

```bash
cd api
export DATABASE_URL_TEST="postgresql://balcao:balcao@localhost:<porta>/balcao_test"
DATABASE_URL="$DATABASE_URL_TEST" npx prisma migrate deploy
npm run test:integration
```

## Registro de incidentes

Os erros que os agentes cometeram neste trabalho, e a mudança que impede cada um de se repetir, estão em [docs/incidentes.md](docs/incidentes.md).
