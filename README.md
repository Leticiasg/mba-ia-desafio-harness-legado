# Balcão

O Balcão é uma central de chamados. O cliente abre um chamado e uma IA define a categoria e a prioridade em segundo plano. Um atendente assume o chamado, responde e marca como resolvido. O admin tem uma página com as estatísticas.

O repositório está dividido assim:

- `api/`: API em Express e Prisma. O worker que faz a triagem dos chamados também fica aqui, mas roda em um processo separado.
- `web/`: front em React e Vite.
- `blackbox/`: testes que chamam a API de fora e conferem se as respostas continuam as mesmas.
- `scripts/`: scripts que sobem e derrubam o ambiente e rodam os gates (as verificações automáticas do código).

Este projeto é um fork do [repositório base](https://github.com/devfullcycle/mba-ia-desafio-harness-legado) do desafio, que também tem o [enunciado](https://github.com/devfullcycle/mba-ia-desafio-harness-legado/blob/main/ENUNCIADO.md). As instruções para agentes de código estão no [AGENTS.md](AGENTS.md).

## Como rodar

### Pré-requisitos

- Linux ou macOS
- Docker em execução, com `docker compose`
- Git
- Node.js 22 ou superior

### Subir

Na raiz do projeto, rode:

```bash
npm run up
```

O comando instala as dependências, cria os arquivos `.env`, sobe o Postgres e aplica as migrations e a seed. Depois inicia a API, o worker e o front. Ele também configura o hook do Git que verifica o código antes de cada commit.

O comando pode ser executado de novo com o ambiente já rodando. Os serviços continuam funcionando e os dados da seed não são duplicados.

Quando termina, o comando mostra no terminal:

| Campo | Descrição |
|---|---|
| `API` | endereço da API |
| `Front` | endereço para abrir no navegador |
| `Banco` | URL de conexão do Postgres |
| `Anexos` | pasta onde ficam os arquivos enviados nos chamados |
| `Logs` | pasta com `api.log`, `worker.log` e `web.log` |

### Derrubar

```bash
npm run down
```

Os serviços param, mas o banco e os anexos continuam salvos para a próxima vez. Para apagar também os dados, use:

```bash
npm run down:clean
```

Esse comando mostra o que será apagado e só continua depois que o identificador da cópia, que aparece na tela, for digitado.

### Gates

```bash
npm run gates
```

Os gates usam as dependências instaladas pelo `npm run up`, então rode esse comando pelo menos uma vez antes. O banco não precisa estar rodando.

### Duas cópias ao mesmo tempo

Para trabalhar em duas versões do projeto em paralelo, crie uma worktree e suba o ambiente nela:

```bash
git worktree add ../copia-b
cd ../copia-b
npm run up
```

A nova cópia usa outras portas, outro banco e outra pasta de anexos, e tem o próprio worker. Nada é compartilhado com a primeira.

### Testes caixa-preta

Esses testes precisam do ambiente rodando. Substitua `<API>` pelo endereço da API que o `npm run up` mostrou:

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

Não é preciso ter uma chave da OpenAI para testar. Por padrão, a IA roda em modo fake e classifica os chamados por palavras-chave.

## Gates

O `npm run gates` executa todas as verificações da tabela, mesmo que alguma falhe no caminho. Se encontrar problemas, ele termina com erro e mostra uma lista com a regra violada, o arquivo e o motivo.

As regras G1 a G10 são do enunciado. A G11 e a G12 foram criadas neste projeto.

| ID | Regra | Ferramenta |
|---|---|---|
| G1 | `api/` e `web/` não podem ter erros de tipo | TypeScript (`tsc --noEmit`) |
| G2 | O lint não pode ter erros nem avisos. Ele acusa `any`, variáveis e imports sem uso e comentários que desligam regras | ESLint e typescript-eslint |
| G3 | Os testes unitários da API precisam passar | Vitest |
| G4 | O código de `api/src/http/` não pode importar o Prisma nem os repositórios | dependency-cruiser |
| G5 | Variáveis de ambiente só podem ser lidas em `api/src/config/` e `web/src/config/` | ESLint |
| G6 | Os serviços não podem importar o Express, o multer nem arquivos de `api/src/http/`, mesmo que seja só um tipo | dependency-cruiser e ESLint |
| G7 | O pacote `openai` só pode ser importado em `api/src/integrations/` | dependency-cruiser |
| G8 | O front não pode importar arquivos de `api/` | dependency-cruiser |
| G9 | Não pode haver imports circulares | dependency-cruiser |
| G10 | Não pode haver arquivos, exports ou dependências sem uso | knip e uma verificação com a API do TypeScript em `scripts/gates.mjs` |
| G11 | Endereços e portas só podem aparecer nas pastas `config/` | ESLint |
| G12 | Em `api/src/`, o cliente do Prisma só pode ser criado em `api/src/repositories/prisma.ts` | ESLint |

As regras são configuradas em `eslint.config.mjs`, `.dependency-cruiser.cjs`, `api/knip.json` e `web/knip.config.js`.

Antes de cada commit, o hook em `.githooks/pre-commit` verifica tipos, lint e imports no projeto inteiro. Se encontrar algum problema, o commit é bloqueado. Os testes e a busca por código sem uso ficam fora do hook para o commit não demorar.

### Exemplos das regras próprias

A pasta `docs/regras-proprias/` tem um exemplo de código que viola a G11 e outro que viola a G12. Para ver cada regra funcionando, copie o exemplo para dentro do projeto, rode os gates e depois apague a cópia.

Na G11, o resultado deve incluir `G11 web/src/utils/exemplo-g11.ts`:

```bash
cp docs/regras-proprias/G11-endereco-fixo.ts web/src/utils/exemplo-g11.ts
npm run gates
rm web/src/utils/exemplo-g11.ts
```

Na G12, deve incluir `G12 api/src/jobs/exemplo-g12.ts`:

```bash
cp docs/regras-proprias/G12-cliente-prisma.ts api/src/jobs/exemplo-g12.ts
npm run gates
rm api/src/jobs/exemplo-g12.ts
```

Os motivos que levaram à criação das duas regras estão em [docs/regras-proprias](docs/regras-proprias/README.md).

## Decisões

### Isolamento das cópias

Cada cópia do projeto recebe um identificador, formado pelo nome da pasta e por um hash do caminho. O hash evita conflito entre pastas que têm o mesmo nome.

As portas também dependem desse hash: ele define o número inicial, e o script testa a partir dali até encontrar uma porta livre. As portas escolhidas ficam salvas em `.balcao/`, uma pasta ignorada pelo Git, e são usadas de novo nas próximas vezes se ainda estiverem livres.

Cada cópia tem o próprio Postgres, em um projeto do Docker separado e com um volume só dela. Um Postgres compartilhado gastaria menos memória, mas com bancos separados dá para derrubar uma cópia sem afetar as outras.

O `npm run up` informa ao front o endereço da API da mesma cópia e configura o CORS da API para aceitar esse front. Os anexos, que antes iam todos para uma pasta em `/tmp`, agora ficam em `.balcao/uploads/`, dentro de cada cópia.

### Correção das violações

Os gates foram configurados antes da refatoração. Na primeira execução, eles encontraram 83 violações, que foram corrigidas em etapas. Os testes caixa-preta e a comparação de 60 respostas, de antes e depois da refatoração, serviram para conferir se a API continuava igual.

As principais mudanças foram:

- As rotas acessavam o banco e a OpenAI diretamente. Agora chamam os serviços de `api/src/services/index.ts`.
- Os serviços usavam tipos e erros da camada HTTP. Agora lançam um `DomainError`, e o status da resposta é definido em `api/src/http/errors.ts`.
- As variáveis de ambiente eram lidas em vários arquivos. Essa leitura passou para as pastas `config/` da API e do front.
- O front importava tipos da API e passou a ter os seus.
- Havia um import circular entre os serviços de notificações e de chamados, que foi removido.
- Os `any` foram substituídos por tipos específicos, e o código e as dependências sem uso foram apagados.

Nenhuma violação foi ignorada com comentários no código, e os gates verificam todos os arquivos de `api/src/` e `web/src/`.

### Documentação para agentes

O `CLAUDE.md` original tinha comandos e pastas que não existiam. Ele também recomendava usar `any` para contornar erros de tipo e `kill -9` para liberar portas ocupadas. Esse conteúdo foi removido, e o arquivo agora só direciona para o `AGENTS.md`.

O `AGENTS.md` tem no máximo 60 linhas, com os comandos principais, as contas da seed, as regras de cada camada e os caminhos para o restante da documentação. Um agente pode ignorar ou esquecer uma instrução escrita, por isso as regras mais importantes também são verificadas pelos gates.

### Testes de integração

Os testes de `api/test/integration/` não foram alterados e não fazem parte dos gates.

**Atenção:** eles apagam os dados de todas as tabelas do banco definido em `DATABASE_URL_TEST`. Use um banco só para isso, que o `npm run up` não cria. Os comandos abaixo criam esse banco no Postgres da cópia e rodam os testes. Substitua `<porta>` pela porta que aparece na URL do banco:

```bash
cd api
export DATABASE_URL_TEST="postgresql://balcao:balcao@localhost:<porta>/balcao_test"
DATABASE_URL="$DATABASE_URL_TEST" npx prisma migrate deploy
npm run test:integration
```

## Registro de incidentes

Durante o trabalho, os agentes cometeram alguns erros, como derrubar o banco de outro projeto da máquina. O arquivo [docs/incidentes.md](docs/incidentes.md) conta o que aconteceu em cada caso e o que mudou para evitar que se repita.
