/** Entities of the missions: the part a consultant takes in a project, and the skills they used there. */
import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm'

/** Mission of one consultant on one project (table `mission`). */
@Entity({ name: 'mission' })
export class Mission {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'project_id', type: 'uuid' })
  projectId!: string

  @Column({ name: 'consultant_id', type: 'uuid' })
  consultantId!: string

  @Column({ type: 'text' })
  role!: string

  /** Share of the working time, in percent. */
  @Column({ type: 'smallint' })
  occupancy!: number

  @Column({ name: 'start_on', type: 'date' })
  startOn!: string

  @Column({ name: 'planned_end_on', type: 'date', nullable: true })
  plannedEndOn!: string | null

  @Column({ name: 'actual_end_on', type: 'date', nullable: true })
  actualEndOn!: string | null

  /** Filled in by the consultant, like `achievements` and the skills. */
  @Column({ name: 'team_context', type: 'text', nullable: true })
  teamContext!: string | null

  /** Limited Markdown, empty until the consultant fills it in. */
  @Column({ type: 'text', default: '' })
  achievements!: string

  /** Place chosen by the consultant among the experiences of their CV; none yet, it goes by date. */
  @Column({ name: 'cv_position', type: 'smallint', nullable: true })
  cvPosition!: number | null

  /** Account that created the mission. */
  @Column({ name: 'created_by', type: 'uuid' })
  createdBy!: string

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date
}

/** Skill the consultant used during a mission (table `mission_skill`). */
@Entity({ name: 'mission_skill' })
export class MissionSkill {
  @PrimaryColumn({ name: 'mission_id', type: 'uuid' })
  missionId!: string

  @PrimaryColumn({ name: 'skill_id', type: 'uuid' })
  skillId!: string

  @Column({ type: 'smallint' })
  position!: number
}
