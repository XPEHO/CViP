/** Store of the access requests waiting for a decision: listed on the page of the shares, counted in the menu. */
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { listAccessRequests } from '@/api/shares/shares.api'
import type { AccessRequest } from '@/api/shares/shares.api'

/** Requests waiting for a decision, the oldest first. */
export const useAccessRequestsStore = defineStore('access-requests', () => {
  const items = ref<AccessRequest[]>([])
  /** Number of the latest reading: a slower answer to an earlier one must not bring back a request decided since. */
  let latest = 0

  /** Reads the requests; a failure is left to the caller. */
  async function load(): Promise<void> {
    const ticket = ++latest
    const list = await listAccessRequests()
    if (ticket === latest) items.value = list
  }

  /** Forgets the requests, when the user leaves. */
  function clear(): void {
    latest += 1
    items.value = []
  }

  return { items, load, clear }
})
