/** Entity of a consultant of the company. */
import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm'

/** Consultant (table `consultant`), owner of one master CV. */
@Entity({ name: 'consultant' })
export class Consultant {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'first_name', type: 'text' })
  firstName!: string

  @Column({ name: 'last_name', type: 'text' })
  lastName!: string

  @Column({ type: 'text' })
  email!: string

  @Column({ type: 'text', nullable: true })
  city!: string | null

  @Column({ type: 'boolean' })
  active!: boolean

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date
}
