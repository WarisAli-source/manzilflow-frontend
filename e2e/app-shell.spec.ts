import { expect, test } from '@playwright/test'

test('operations app responds with its application shell', async ({ page }) => {
  const response = await page.goto('/')
  expect(response?.ok()).toBeTruthy()
  await expect(page.locator('body')).not.toBeEmpty()
  await expect(page.locator('#root')).toBeVisible()
})
