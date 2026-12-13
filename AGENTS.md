# Balcão: guia para agentes

Central de chamados: API (Express e Prisma), worker de triagem e front (React e Vite).
Este arquivo é o índice. O detalhe fica nos caminhos citados.

## Ambiente

Rode na raiz. Precisa de Docker no ar, Git e Node.js 22 ou superior.

- `npm run up`: instala o que falta, sobe banco, API, worker e front e liga o hook. Pode repetir sem derrubar.
- `npm run down`: para só esta cópia e guarda os dados.
- `npm run down:clean`: apaga banco e anexos desta cópia. Só com o sim de quem usa a cópia.

Portas, banco e anexos mudam em cada cópia: use o que a subida informa, nunca um endereço decorado.
Para trabalhar em paralelo, crie outra worktree e rode `npm run up` nela.
API e front recarregam sozinhos. Depois de mudar o worker, rode `npm run down` e `npm run up`.
Logs da cópia, depois da subida: `.balcao/logs/`.

## Antes de terminar

1. `npm run gates`: tipos, lint, testes, imports e código morto. Termina com uma linha `ID arquivo` por violação.
2. Se mexeu na API: `cd blackbox && npm ci && API_URL=<API> npm test`, com o endereço da linha `API:` da subida no lugar de `<API>`.

- O hook roda tipos, lint e imports antes do commit. Não o pule.
- Corrija o código, não a regra: nada de comentário de supressão nem de arquivo fora da verificação.
- Rotas, corpos, status e erros da API não mudam. Não altere `blackbox/` nem `kit-gates/`.

## Contas da seed

- admin: `admin@balcao.dev` / `Admin@123`
- atendente: `agente@balcao.dev` / `Agente@123`
- cliente: `cliente@balcao.dev` / `Cliente@123`

## Camadas

- `api/src/http/`: rotas. Chamam serviços de `api/src/services/index.ts`, sem tocar no banco (G4).
- `api/src/services/`: regra de negócio, sem Express (G6). Falham com `DomainError`, de `api/src/domain/errors.ts`; o status HTTP sai de `api/src/http/errors.ts`.
- `api/src/repositories/`: acesso ao banco, com um só cliente do Prisma, em `api/src/repositories/prisma.ts` (G12).
- `api/src/integrations/`: único lugar da OpenAI (G7). O padrão é o modo fake, sem chave.
- `api/src/config/` e `web/src/config/`: únicos lugares de variável de ambiente (G5), endereço e porta (G11).
- `api/src/jobs/triage-worker.ts`: worker, em processo separado da API.
- `web/src/`: front. Não importa nada de `api/` (G8).
- Em todo o código: tipos certos (G1), sem `any` nem variável sem uso (G2), testes passando (G3), sem import circular (G9) nem código sem uso (G10).

## Onde está o detalhe

- `README.md`: uso, ferramenta de cada gate e decisões.
- `docs/regras-proprias/README.md`: G11 e G12, com motivação e exemplos.
- `docs/incidentes.md`: erros de agentes e a mudança que evita cada um. Errou? Corrija o harness e registre ali.
- `eslint.config.mjs`, `.dependency-cruiser.cjs`, `api/knip.json`, `web/knip.config.js`: configuração dos gates.
- `scripts/ambiente.mjs` e `scripts/gates.mjs`: subida, derrubada e gates.
