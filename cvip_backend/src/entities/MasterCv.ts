/** Entities of the master CV and of its sections (relational model, one row per entry). */
import {
  Column,
  Entity,
  JoinTable,
  ManyToMany,
  PrimaryColumn,
  PrimaryGeneratedColumn,
} from 'typeorm'
import { EXPERIENCE_CONTRACTS, EXPERIENCE_KINDS } from 'cvip_cv_render/document'
import type { ExperienceContract, ExperienceKind } from 'cvip_cv_render/document'
import { Skill } from './Skill.ts'

/** Master CV of a consultant (table `master_cv`); its sections reference it by `cv_id`. */
@Entity({ name: 'master_cv' })
export class MasterCv {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'consultant_id', type: 'uuid' })
  consultantId!: string

  @Column({ name: 'job_title_fr', type: 'text', nullable: true })
  jobTitleFr!: string | null

  @Column({ name: 'years_of_experience', type: 'smallint', nullable: true })
  yearsOfExperience!: number | null

  @Column({ name: 'summary_fr', type: 'text', nullable: true })
  summaryFr!: string | null

  @Column({ name: 'interests_fr', type: 'text', nullable: true })
  interestsFr!: string | null

  @Column({ name: 'ai_expertise_fr', type: 'text', nullable: true })
  aiExpertiseFr!: string | null

  @Column({ name: 'photo_key', type: 'text', nullable: true })
  photoKey!: string | null

  // Maintained by the `touch_master_cv` trigger: any section change moves it.
  @Column({ name: 'updated_at', type: 'timestamptz', insert: false, update: false })
  updatedAt!: Date

  @Column({ name: 'confirmed_at', type: 'timestamptz', nullable: true })
  confirmedAt!: Date | null
}

/** Skill of a CV with its level and years of practice (table `cv_skill`). */
@Entity({ name: 'cv_skill' })
export class CvSkillRow {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'cv_id', type: 'uuid' })
  cvId!: string

  @Column({ name: 'skill_id', type: 'uuid' })
  skillId!: string

  @Column({ name: 'level_id', type: 'uuid', nullable: true })
  levelId!: string | null

  @Column({ type: 'smallint', nullable: true })
  years!: number | null

  @Column({ type: 'smallint' })
  position!: number
}

/** Spoken language of a CV (table `cv_language`). */
@Entity({ name: 'cv_language' })
export class CvLanguageRow {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'cv_id', type: 'uuid' })
  cvId!: string

  @Column({ name: 'language_code', type: 'char', length: 2 })
  languageCode!: string

  @Column({ type: 'enum', enum: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], enumName: 'cefr_level' })
  level!: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'

  @Column({ type: 'smallint' })
  position!: number
}

/** Business sector highlighted on a CV (table `cv_sector`). */
@Entity({ name: 'cv_sector' })
export class CvSectorRow {
  @PrimaryColumn({ name: 'cv_id', type: 'uuid' })
  cvId!: string

  @PrimaryColumn({ name: 'sector_id', type: 'uuid' })
  sectorId!: string

  @Column({ type: 'smallint' })
  position!: number
}

/** Initial education entry (table `cv_education`). */
@Entity({ name: 'cv_education' })
export class CvEducationRow {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'cv_id', type: 'uuid' })
  cvId!: string

  @Column({ name: 'degree_fr', type: 'text' })
  degreeFr!: string

  @Column({ type: 'text', nullable: true })
  school!: string | null

  @Column({ type: 'smallint', nullable: true })
  year!: number | null

  @Column({ type: 'smallint' })
  position!: number
}

/** Certification of a CV, linked to the referential when it exists (table `cv_certification`). */
@Entity({ name: 'cv_certification' })
export class CvCertificationRow {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'cv_id', type: 'uuid' })
  cvId!: string

  @Column({ name: 'certification_id', type: 'uuid', nullable: true })
  certificationId!: string | null

  @Column({ type: 'text' })
  title!: string

  @Column({ type: 'text', nullable: true })
  organization!: string | null

  @Column({ name: 'obtained_on', type: 'date', nullable: true })
  obtainedOn!: string | null

  @Column({ name: 'expires_on', type: 'date', nullable: true })
  expiresOn!: string | null

  @Column({ type: 'smallint' })
  position!: number
}

/** Professional experience of a CV and its technical environment (table `cv_experience`). */
@Entity({ name: 'cv_experience' })
export class CvExperienceRow {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'cv_id', type: 'uuid' })
  cvId!: string

  @Column({ type: 'enum', enum: EXPERIENCE_KINDS, enumName: 'experience_kind' })
  kind!: ExperienceKind

  @Column({
    type: 'enum',
    enum: EXPERIENCE_CONTRACTS,
    enumName: 'experience_contract',
    nullable: true,
  })
  contract!: ExperienceContract | null

  @Column({ type: 'text' })
  company!: string

  @Column({ name: 'title_fr', type: 'text' })
  titleFr!: string

  @Column({ name: 'start_date', type: 'date' })
  startDate!: string

  @Column({ name: 'end_date', type: 'date', nullable: true })
  endDate!: string | null

  @Column({ name: 'description_fr', type: 'text', nullable: true })
  descriptionFr!: string | null

  @Column({ type: 'smallint' })
  position!: number

  @ManyToMany(() => Skill)
  @JoinTable({
    name: 'cv_experience_skill',
    joinColumn: { name: 'experience_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'skill_id', referencedColumnName: 'id' },
  })
  skills!: Skill[]
}
