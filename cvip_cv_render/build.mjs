/**
 * Builds the renderer: the ESM bundle of the renderer (vendored reactive-resume code and fonts included), the light
 * bundle of the CV document format, and the declarations of the public API.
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
  // npm packages stay external (some load their WebAssembly from their own folder); the `@reactive-resume/*`
  // imports resolve to the vendored sources through the tsconfig `paths`.
  packages: 'external',
  // The fonts are bundled (as base64): rendering a CV never downloads one.
  loader: { '.json': 'json', '.ttf': 'base64' },
  logLevel: 'warning',
})

// Only the public API gets declarations: its types are CViP's own, so consumers never see reactive-resume types.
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
