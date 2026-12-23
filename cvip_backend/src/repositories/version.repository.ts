/** Access to the commercial versions of the consultants. */
import { CV_DOCUMENT_FORMAT } from 'cvip_cv_render/document'
import type { CvContact } from 'cvip_cv_render/document'
import type { DataSource, EntityManager } from 'typeorm'
import { Consultant } from '../entities/Consultant.ts'
import { CvVersion } from '../entities/CvVersion.ts'
import { User } from '../entities/User.ts'
import { VersionInvalidReferenceError, VersionNotFoundError } from '../services/cv.errors.ts'
import { isClientActive } from './client-lock.ts'
import { revokeActiveShares } from './share-revocation.ts'
import { inCurrentFormat, lockConsultant, lockVersion } from './version-lock.ts'
import type { ConsultantGuard, ConsultantState, VersionGuard } from './version-lock.ts'

/** Values of a new version. */
export type NewVersion = Pick<
  CvVersion,
  | 'consultantId'
  | 'clientId'
  | 'name'
  | 'content'
  | 'layout'
  | 'sourceContent'
  | 'sourceUpdatedAt'
  | 'createdBy'
>

/** Version as listed: with the contents that tell whether it is outdated, without its layout. */
export type VersionListItem = Omit<CvVersion, 'layout' | 'documentFormat'>

/** Persistence operations of the versions. */
export interface VersionRepository {
  listByConsultant: (consultantId: string) => Promise<VersionListItem[]>
  findById: (id: string) => Promise<CvVersion | null>
  /** Whether the consultant is still active, read without a lock: the first check before a write. */
  consultantState: (consultantId: string) => Promise<ConsultantState>
  /**
   * Creates a draft in one transaction, after the guard run under a shared lock on the consultant. Its client must
   * be active (`VersionInvalidReferenceError` otherwise), unless it is `keptClientId`, the client of the version copied.
   */
  create: (
    values: NewVersion,
    guard: ConsultantGuard,
    keptClientId?: string | null,
  ) => Promise<CvVersion>
  /**
   * Updates the version under a lock on its row, after the guard. Moving it to archived revokes its active
   * shares and recipients, in the name of the user `by`, in the same transaction. A new client must be active (`VersionInvalidReferenceError`).
   */
  update: (
    id: string,
    values: Partial<
      Pick<
        CvVersion,
        'name' | 'status' | 'clientId' | 'content' | 'layout' | 'sourceContent' | 'sourceUpdatedAt'
      >
    >,
    guard: VersionGuard,
    by: string,
  ) => Promise<CvVersion | null>
  /** Deletes the version, its shares and their views, after the guard; `false` when it does not exist. */
  remove: (id: string, guard: VersionGuard) => Promise<boolean>
  /** Business engineer details of an account (name, e-mail, phone), or `null` if it no longer exists or is disabled. */
  findContact: (userId: string) => Promise<CvContact | null>
}

/** Refuses a client unknown or archived. */
const requireActiveClient = async (manager: EntityManager, id: string): Promise<void> => {
  if (!(await isClientActive(manager, id))) throw new VersionInvalidReferenceError()
}

/** Version with its client and the master content it is compared to. */
const findWithClient = async (manager: EntityManager, id: string): Promise<CvVersion | null> => {
  const version = await manager
    .createQueryBuilder(CvVersion, 'v')
    .addSelect('v.sourceContent')
    .leftJoin('v.client', 'client')
    .addSelect(['client.id', 'client.name'])
    .where('v.id = :id', { id })
    .getOne()
  return version && inCurrentFormat(version)
}

/** Creates the version repository. */
export const createVersionRepository = (dataSource: DataSource): VersionRepository => {
  const versions = dataSource.getRepository(CvVersion)

  return {
    listByConsultant: (consultantId) =>
      versions.find({
        select: {
          id: true,
          consultantId: true,
          clientId: true,
          client: { id: true, name: true },
          name: true,
          status: true,
          content: true,
          sourceContent: true,
          sourceUpdatedAt: true,
          createdBy: true,
          createdAt: true,
          updatedAt: true,
        },
        where: { consultantId },
        relations: { client: true },
        order: { updatedAt: 'DESC' },
      }),
    consultantState: (consultantId) =>
      dataSource.getRepository(Consultant).findOneOrFail({
        select: { id: true, active: true },
        where: { id: consultantId },
      }),
    findById: (id) => findWithClient(dataSource.manager, id),
    create: (values, guard, keptClientId = null) =>
      dataSource.transaction(async (manager) => {
        guard(await lockConsultant(manager, values.consultantId))
        const { clientId } = values
        if (clientId && clientId !== keptClientId) await requireActiveClient(manager, clientId)
        const { id } = await manager.save(
          manager.create(CvVersion, {
            ...values,
            status: 'draft',
            documentFormat: CV_DOCUMENT_FORMAT,
          }),
        )
        const version = await findWithClient(manager, id)
        if (!version) throw new VersionNotFoundError()
        return version
      }),
    update: (id, values, guard, by) =>
      dataSource.transaction(async (manager) => {
        const stored = await lockVersion(manager, id, guard)
        if (!stored) return null
        if (values.clientId && values.clientId !== stored.clientId) {
          await requireActiveClient(manager, values.clientId)
        }
        const written =
          values.content || values.layout ? { documentFormat: CV_DOCUMENT_FORMAT } : {}
        await manager.update(CvVersion, { id }, { ...values, ...written })
        if (values.status === 'archived' && stored.status !== 'archived') {
          await revokeActiveShares(manager, [id], by)
        }
        return findWithClient(manager, id)
      }),
    remove: (id, guard) =>
      dataSource.transaction(async (manager) => {
        if (!(await lockVersion(manager, id, guard))) return false
        await manager.delete(CvVersion, { id })
        return true
      }),

    findContact: async (userId) => {
      const user = await dataSource.getRepository(User).findOne({
        where: { id: userId, active: true },
        select: { email: true, name: true, phone: true },
      })
      return user && { name: user.name, email: user.email, phone: user.phone }
    },
  }
}
