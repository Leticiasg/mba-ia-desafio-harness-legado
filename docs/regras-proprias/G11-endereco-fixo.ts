// Exemplo de violação da G11. Como aplicar: README.md desta pasta.
const API = 'http://localhost:4000'

export function linkDoChamado(id: string) {
  return `${API}/api/tickets/${id}`
}
