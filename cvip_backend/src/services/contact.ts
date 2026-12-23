/** Business engineer shown on a rendered CV. */
import type { CvContact } from 'cvip_cv_render/document'
import type { VersionRepository } from '../repositories/version.repository.ts'

/** Reader of the business engineer of a CV, as rendering options: the given account, when it still exists. */
export const createContactReader =
  (versions: Pick<VersionRepository, 'findContact'>) =>
  async (userId: string | null): Promise<{ contact?: CvContact }> => {
    const contact = userId ? await versions.findContact(userId) : null
    return contact ? { contact } : {}
  }
