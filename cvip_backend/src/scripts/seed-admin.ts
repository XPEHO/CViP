/** Creates the first administrator (`SEED_ADMIN_PASSWORD=… npm run seed:admin -- email`) with the password the operator chose. */
import { AppDataSource } from '../db/data-source.ts'
import { createServices } from '../composition.ts'
import { AdministratorExistsError, WeakPasswordError } from '../services/auth.errors.ts'

const email = process.argv[2]
// The operator chooses the password: the script never generates one, so it never has to print one.
const password = process.env.SEED_ADMIN_PASSWORD
if (!email || !password) {
  console.error(
    'Usage : SEED_ADMIN_PASSWORD=<mot de passe> npm run seed:admin -w cvip_backend -- admin@exemple.fr',
  )
  process.exit(1)
}

await AppDataSource.initialize()
try {
  await createServices(AppDataSource).auth.bootstrapAdministrator(
    email.trim().toLowerCase(),
    password,
  )
  console.log(`Compte administrateur créé : ${email}`)
} catch (err) {
  if (err instanceof AdministratorExistsError) {
    console.error(
      'Un administrateur existe déjà : les autres comptes se créent dans l’application.',
    )
  } else if (err instanceof WeakPasswordError) {
    console.error(`SEED_ADMIN_PASSWORD refusé : ${err.message}`)
  } else {
    throw err
  }
  process.exitCode = 1
} finally {
  await AppDataSource.destroy()
}
