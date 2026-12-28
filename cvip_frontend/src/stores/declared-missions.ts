/** Store of the running missions added by the consultants: listed on the page of the missions, counted in the menu. */
import { defineStore } from 'pinia'
import { listDeclaredMissions } from '@/api/missions/missions.api'
import { useWaitingList } from './waiting-list'

/** Missions to create or to dismiss, the oldest start first. */
export const useDeclaredMissionsStore = defineStore('declared-missions', () =>
  useWaitingList(() => listDeclaredMissions()),
)
