/** Steps of the view of the missions. */
import { Then } from '@cucumber/cucumber'
import assert from 'node:assert/strict'
import type { CvipWorld } from '../support/world.ts'

Then(
  'la vue des missions montre le consultant {string} sur le projet {string}',
  function (this: CvipWorld, consultant: string, project: string) {
    const { consultants, missions } = this.response.body as {
      consultants: { id: string }[]
      missions: { consultant_id: string; project_id: string }[]
    }
    const consultantId = this.fill(consultant)
    assert.ok(
      consultants.some(({ id }) => id === consultantId),
      'Le consultant devrait être dans la vue',
    )
    assert.ok(
      missions.some(
        (mission) =>
          mission.consultant_id === consultantId && mission.project_id === this.idOf(project),
      ),
      `Une mission sur « ${project} » est attendue : ${JSON.stringify(missions)}`,
    )
  },
)
