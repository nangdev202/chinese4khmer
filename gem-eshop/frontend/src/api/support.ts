import type { SupportThread, SupportTicket } from '../types/admin'
import { apiRequest, jsonBody } from './client'

export type NewTicket = { name: string; email: string; subject: string; message: string; orderId?: string }

/** /api/support: customer support tickets. Guests can open tickets; signed-in customers see their threads. */
export const supportApi = {
  async create(ticket: NewTicket) {
    return (await apiRequest<{ ticketId: string }>('/support/tickets', jsonBody('POST', ticket))).ticketId
  },
  async list() {
    return (await apiRequest<{ tickets: SupportTicket[] }>('/support/tickets')).tickets
  },
  thread(ticketId: string) {
    return apiRequest<SupportThread>(`/support/tickets/${encodeURIComponent(ticketId)}`)
  },
  reply(ticketId: string, body: string) {
    return apiRequest<SupportThread>(`/support/tickets/${encodeURIComponent(ticketId)}/replies`, jsonBody('POST', { body }))
  },
  close(ticketId: string) {
    return apiRequest<SupportThread>(`/support/tickets/${encodeURIComponent(ticketId)}/close`, { method: 'POST' })
  },
}
