# Registro de incidentes

Erros reais dos agentes durante a instalação do harness do Balcão. Cada entrada diz o que aconteceu, o que mudou no harness para não se repetir e o commit dessa mudança.

## 1. A subida derrubou o banco de outro projeto da máquina

- **O que aconteceu:** para medir o comportamento de antes, o agente seguiu o README antigo e rodou `docker compose up -d` na pasta `projeto/`. O `docker-compose.yml` não definia nome de projeto, então o Docker usou o nome da pasta. Outro projeto da mesma máquina, também numa pasta `projeto/` e no ar, tinha um container com o mesmo nome (`projeto-db-1`). O `up` destruiu e recriou esse container; em seguida o compose do outro projeto derrubou o Postgres recém-criado. Os volumes de dados não foram apagados, mas os dois ambientes caíram. Logo depois, o agente rodou as migrations sem esperar o banco ficar pronto e levou `P1001: Can't reach database server`.
- **Mudança no harness:** a subida (`npm run up`, em `scripts/ambiente.mjs`) sempre chama o compose com `-p balcao-<id-da-cópia>`, onde o id junta o nome da pasta e um hash do caminho; duas pastas com o mesmo nome viram projetos diferentes. O `docker-compose.yml` ganhou healthcheck e um aviso no topo, e a subida usa `up --wait` antes das migrations.
- **Commit:** _pendente_
