import { test as base, expect } from '@playwright/test'

// Every test starts on a fresh page and fails if the page logs an error or throws.
export const test = base.extend<{ watchErrors: void }>({
  watchErrors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
      page.on('pageerror', (error) => errors.push(String(error)))
      // Listening from the start: when a test first listens right before a key opens a file window, the
      // window can open before the browser is told about it.
      page.on('filechooser', () => {})
      await page.goto('/')
      await use()
      expect(errors, 'console errors').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
