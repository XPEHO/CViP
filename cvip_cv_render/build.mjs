/**
 * Builds the renderer: the ESM bundle of the renderer (fonts and logo included), the light bundle of the CV document
 * format, and the declarations of the public API.
 */
import { execFileSync } from 'node:child_process'
import { rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { build } from 'esbuild'

rmSync('dist', { recursive: true, force: true })

await build({
  // `document` holds the CV format alone, so its users do not load the renderer.
  entryPoints: { index: 'src/index.ts', document: 'src/cv-document.ts' },
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node26',
  jsx: 'automatic',
  sourcemap: true,
  // npm packages stay external: Forme loads its WebAssembly from its own folder.
  packages: 'external',
  // The fonts and the logo are bundled (as base64): rendering a CV never downloads anything.
  loader: { '.ttf': 'base64', '.png': 'base64' },
  logLevel: 'warning',
})

// Declarations of the public API, for the backend's type checks.
const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc')
execFileSync(
  process.execPath,
  [
    tsc,
    '--noEmit',
    'false',
    '--emitDeclarationOnly',
    '--declaration',
    '--outDir',
    'dist/types',
    '-p',
    '.',
  ],
  { stdio: 'inherit' },
)
