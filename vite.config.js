import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const oclDist = dirname(createRequire(import.meta.url).resolve('openchemlib'))

// Only SMILES parsing and canonical 2D graph IDs are used. Do not bundle the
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
    plugins: [react(), graphOnly, {
        name: 'web-version',
        generateBundle(_, bundle) {
            const entry = Object.values(bundle).find(file => file.type === 'chunk' && file.isEntry)
            if (entry) this.emitFile({
                type: 'asset', fileName: 'version.json',
                source: JSON.stringify({ entry: entry.fileName }),
            })
        },
    }],
})
