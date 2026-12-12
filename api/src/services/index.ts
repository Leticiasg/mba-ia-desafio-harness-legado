// Monta os serviços com os repositórios de verdade. As rotas importam daqui e não conhecem o banco.
import { env } from '../config/env'
import { attachmentRepository } from '../repositories/attachment-repository'
import { replyRepository } from '../repositories/reply-repository'
import { ticketRepository } from '../repositories/ticket-repository'
import { userRepository } from '../repositories/user-repository'
import { AttachmentService } from './attachment-service'
import { AuthService } from './auth-service'
import { SuggestionService } from './suggestion-service'
import { TicketService } from './ticket-service'

export const authService = new AuthService(userRepository)
export const ticketService = new TicketService(ticketRepository, replyRepository)
export const attachmentService = new AttachmentService(attachmentRepository, ticketService, env.UPLOAD_DIR)
export const suggestionService = new SuggestionService(ticketService, userRepository)
