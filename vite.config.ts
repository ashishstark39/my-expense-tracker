import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: '/my-expense-tracker/',
  plugins: [react()],
})
