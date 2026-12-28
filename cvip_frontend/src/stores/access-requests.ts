/** Store of the access requests waiting for a decision: listed on the page of the shares, counted in the menu. */
import { defineStore } from 'pinia'
import { listAccessRequests } from '@/api/shares/shares.api'
import { useWaitingList } from './waiting-list'

/** Requests waiting for a decision, the oldest first. */
export const useAccessRequestsStore = defineStore('access-requests', () =>
  useWaitingList(() => listAccessRequests()),
)
