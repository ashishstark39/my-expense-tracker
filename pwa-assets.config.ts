import { defineConfig, minimal2023Preset as preset } from '@vite-pwa/assets-generator/config'

export default defineConfig({
  preset: {
    ...preset,
    transparent: { ...preset.transparent, padding: 0 },
    maskable: { ...preset.maskable, padding: 0.12, resizeOptions: { ...preset.maskable.resizeOptions, background: '#0F6E56' } },
    apple: { ...preset.apple, padding: 0 },
  },
  images: ['assets/icon-source.svg'],
})
