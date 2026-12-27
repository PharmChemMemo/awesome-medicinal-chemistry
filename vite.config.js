import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { colorRotations } from './scripts/color-rotations.mjs'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const oclDist = dirname(require.resolve('openchemlib'))
const fsrsDist = dirname(require.resolve('ts-fsrs'))
const kitDist = dirname(createRequire(require.resolve('ts-fsrs')).resolve('@open-spaced-repetition/srs-kit'))

// Sketching, layout and grading use 2D molecular graphs. Do not bundle the
// optional force field / conformer tables into every ABI of the universal APK.
const graphOnly = {
    name: 'openchemlib-graph-only',
    enforce: 'pre',
    transform(code, id) {
        if (!id.endsWith('/openchemlib/dist/openchemlib.js')) return
        return code.replace(/new URL\((['"])resources\.json\1,\s*import\.meta\.url\)/,
            'new URL(/* @vite-ignore */ "resources.json", import.meta.url)')
    },
    generateBundle() {
        this.emitFile({
            type: 'asset', fileName: 'licenses/OpenChemLib.txt',
            source: readFileSync(join(oclDist, '..', 'LICENSE')),
        })
    },
}

export default defineConfig({
    plugins: [react(), graphOnly, colorRotations(), {
        name: 'web-version',
        generateBundle(_, bundle) {
            for (const [name, license] of [
                ['ts-fsrs', join(fsrsDist, '..', 'LICENSE')],
                ['srs-kit', join(kitDist, '../..', 'LICENSE')],
            ]) this.emitFile({
                type: 'asset', fileName: `licenses/${name}.txt`, source: readFileSync(license),
            })
            const entry = Object.values(bundle).find(file => file.type === 'chunk' && file.isEntry)
            if (entry) this.emitFile({
                type: 'asset', fileName: 'version.json',
                source: JSON.stringify({ entry: entry.fileName }),
            })
        },
    }],
})
