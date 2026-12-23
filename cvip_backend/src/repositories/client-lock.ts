/** Shared lock on a client that a write refers to. */
import type { EntityManager } from 'typeorm'
import { Client } from '../entities/Client.ts'

/** Whether the client exists and is not archived, read under a shared lock: an archiving in progress is waited for, then seen. */
export const isClientActive = async (manager: EntityManager, id: string): Promise<boolean> => {
  const client = await manager.findOne(Client, {
    select: { id: true, archivedAt: true },
    where: { id },
    lock: { mode: 'pessimistic_read' },
  })
  return client !== null && client.archivedAt === null
}
