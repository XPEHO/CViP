/** Entities of the projects carried out for the clients, and of their technical context. */
import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm'

/** States of a project or of a mission, deduced from its dates. */
export const PERIOD_STATUSES = ['upcoming', 'ongoing', 'ended'] as const

/** State of a project or of a mission. */
export type PeriodStatus = (typeof PERIOD_STATUSES)[number]

/** Project of a client (table `project`). */
@Entity({ name: 'project' })
export class Project {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'client_id', type: 'uuid' })
  clientId!: string

  /** Unique for the client, whatever its case. */
  @Column({ type: 'text' })
  name!: string

  /** Limited Markdown, empty when not given. */
  @Column({ type: 'text' })
  description!: string

  @Column({ name: 'start_on', type: 'date' })
  startOn!: string

  @Column({ name: 'end_on', type: 'date', nullable: true })
  endOn!: string | null

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date
}

/** Skill of the technical context of a project (table `project_skill`). */
@Entity({ name: 'project_skill' })
export class ProjectSkill {
  @PrimaryColumn({ name: 'project_id', type: 'uuid' })
  projectId!: string

  @PrimaryColumn({ name: 'skill_id', type: 'uuid' })
  skillId!: string

  @Column({ type: 'smallint' })
  position!: number
}
