/** Entities of the clients of the company and of their contacts. */
import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm'

/** Client company (table `client`), followed by one business owner. */
@Entity({ name: 'client' })
export class Client {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  /** Company name, unique whatever its case. */
  @Column({ type: 'text' })
  name!: string

  /** 14 digits, unique when present. */
  @Column({ type: 'text', nullable: true })
  siret!: string | null

  @Column({ name: 'sector_id', type: 'uuid', nullable: true })
  sectorId!: string | null

  @Column({ type: 'text', nullable: true })
  address!: string | null

  @Column({ name: 'postal_code', type: 'text', nullable: true })
  postalCode!: string | null

  @Column({ type: 'text', nullable: true })
  city!: string | null

  @Column({ type: 'text', nullable: true })
  country!: string | null

  /** Lowercase domain of the e-mail addresses of the company, without `@`. */
  @Column({ name: 'email_domain', type: 'text', nullable: true })
  emailDomain!: string | null

  /** Account of the commercial who follows the client. */
  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId!: string

  /** Date of the archiving; `null` while the client is active. */
  @Column({ name: 'archived_at', type: 'timestamptz', nullable: true })
  archivedAt!: Date | null

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date
}

/** Person to contact at a client (table `client_contact`): personal data, deleted with the client. */
@Entity({ name: 'client_contact' })
export class ClientContact {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'client_id', type: 'uuid' })
  clientId!: string

  @Column({ type: 'text' })
  name!: string

  @Column({ name: 'job_title', type: 'text', nullable: true })
  jobTitle!: string | null

  @Column({ type: 'text', nullable: true })
  email!: string | null

  @Column({ type: 'text', nullable: true })
  phone!: string | null

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date
}
