/** Entity of the settings of the application. */
import { Column, Entity, PrimaryColumn } from 'typeorm'

/** Settings of the application (table `app_setting`, a single row). */
@Entity({ name: 'app_setting' })
export class AppSetting {
  @PrimaryColumn({ type: 'boolean' })
  id!: boolean

  @Column({ name: 'stale_after_days', type: 'integer' })
  staleAfterDays!: number

  @Column({ name: 'retention_days', type: 'integer' })
  retentionDays!: number
}
