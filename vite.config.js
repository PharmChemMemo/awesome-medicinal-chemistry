import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
    plugins: [react(), {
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
