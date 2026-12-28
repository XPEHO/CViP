/** Store of the skills created by consultants and waiting for a check: listed on the referential, counted in the menu. */
import { defineStore } from 'pinia'
import { listSkillsToReview } from '@/api/referentials/skills.api'
import { useWaitingList } from './waiting-list'

/** Skills to check, the oldest first. */
export const useSkillReviewsStore = defineStore('skill-reviews', () =>
  useWaitingList(() => listSkillsToReview()),
)
