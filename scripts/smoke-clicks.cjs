const { chromium } = require('playwright')

async function main() {
  const browser = await chromium.launch()
  const page = await browser.newPage()

  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' })

  await page.getByLabel('Notifications').click()
  await page.getByText('Activity').waitFor()

  await page.getByLabel('Filters').click()
  await page.getByText('Sort').waitFor()

  await page.getByRole('button', { name: 'Vouchers' }).click()
  await page.getByText('Delivery Details').waitFor()

  const nav = page.getByRole('navigation', { name: 'Primary' })

  await nav.getByRole('button', { name: 'Seller', exact: true }).click()
  await page.getByText('Seller Centre').waitFor()

  await nav.getByRole('button', { name: 'Chat', exact: true }).click()
  await page.getByText('Shop Chat').waitFor()

  await nav.getByRole('button', { name: 'Me', exact: true }).click()
  await page.getByText('Recent Orders').waitFor()

  await browser.close()
  console.log('UI smoke clicks passed')
}

main().catch(async (error) => {
  console.error(error)
  process.exit(1)
})
