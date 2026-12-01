import { supportTicketRepository } from '../repositories/supportTicketRepository.js'

export const supportService = {
  create(ticket: {
    name: string
    email: string
    subject: string
    message: string
  }) {
    return supportTicketRepository.create(ticket)
  },
}
