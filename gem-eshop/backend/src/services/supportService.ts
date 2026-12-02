import { HttpError } from '../errors/httpError.js'
import { orderRepository } from '../repositories/orderRepository.js'
import { supportTicketRepository, type TicketStatus } from '../repositories/supportTicketRepository.js'
import { userRepository } from '../repositories/userRepository.js'
import { formatSupportAlert } from './notifications/alertMessages.js'
import { queueAdminAlert } from './notifications/adminAlerts.js'

/** Logs instead of failing the request when an alert cannot be queued. */
function alertQuietly(promise: Promise<unknown>) {
  promise.catch((error) => console.error('Support alert could not be queued:', error instanceof Error ? error.message : error))
}

async function ownedThread(ticketId: string, userId: string) {
  const thread = await supportTicketRepository.findThread(ticketId)
  if (!thread || thread.ticket.userId !== userId) throw new HttpError(404, 'Ticket not found')
  return thread
}

export const supportService = {
  /** Creates a ticket. Signed-in customers can link one of their orders. */
  async create(ticket: { name: string; email: string; subject: string; message: string; orderId?: string }, userId?: string) {
    if (userId && await userRepository.status(userId) === 'suspended') throw new HttpError(403, 'This account is suspended')
    let orderId: string | undefined
    if (ticket.orderId) {
      if (!userId) throw new HttpError(401, 'Sign in to link an order to your request')
      if (!await orderRepository.findOwnedOrder(ticket.orderId, userId)) throw new HttpError(404, 'Order not found')
      orderId = ticket.orderId
    }
    const ticketId = await supportTicketRepository.create({ ...ticket, orderId, userId })
    alertQuietly(queueAdminAlert('support.created', formatSupportAlert('support.created', { ...ticket, id: ticketId, orderId }, ticket.message)))
    return ticketId
  },

  listMine(userId: string) {
    return supportTicketRepository.listByUser(userId)
  },

  threadForCustomer(ticketId: string, userId: string) {
    return ownedThread(ticketId, userId)
  },

  async customerReply(ticketId: string, userId: string, body: string) {
    const { ticket } = await ownedThread(ticketId, userId)
    await supportTicketRepository.reply(ticketId, { userId, isStaff: false, body })
    alertQuietly(queueAdminAlert('support.reply', formatSupportAlert('support.reply', ticket, body)))
    return ownedThread(ticketId, userId)
  },

  async closeForCustomer(ticketId: string, userId: string) {
    await ownedThread(ticketId, userId)
    await supportTicketRepository.setStatus(ticketId, 'Closed')
    return ownedThread(ticketId, userId)
  },

  search: supportTicketRepository.search,

  async thread(ticketId: string) {
    const thread = await supportTicketRepository.findThread(ticketId)
    if (!thread) throw new HttpError(404, 'Ticket not found')
    return thread
  },

  async staffReply(ticketId: string, staffUserId: string, body: string) {
    await this.thread(ticketId)
    await supportTicketRepository.reply(ticketId, { userId: staffUserId, isStaff: true, body })
    return this.thread(ticketId)
  },

  async setStatus(ticketId: string, status: TicketStatus) {
    if (!await supportTicketRepository.setStatus(ticketId, status)) throw new HttpError(404, 'Ticket not found')
    return this.thread(ticketId)
  },
}
