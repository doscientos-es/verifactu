import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    errors: 'src/aeat-errors.ts',
    durable: 'src/durable.ts',
    nif: 'src/nif-validation.ts',
  },
  format: ['esm', 'cjs'],
  target: 'node20',
  platform: 'node',
  dts: true,
  fixedExtension: false,
  sourcemap: true,
  clean: true,
  shims: true,
  outExtensions({ format }) {
    return { js: format === 'cjs' ? '.cjs' : '.js' }
  },
})
