import { test as base, expect, request as http, type APIRequestContext, type Page } from '@playwright/test'
import { adminEmail, apiURL, bearer, data, login, otherWorkerEmail, password, pointInput, unique, workerEmail } from './fixtures'

const test = base.extend<{ api: APIRequestContext; protectBrowserWrites: void }>({
  protectBrowserWrites: [async ({ context }, use) => {
    await context.route('**/*', (route) => {
      const request = route.request()
      const readOnly = ['GET', 'HEAD', 'OPTIONS'].includes(request.method())
      return readOnly || new URL(request.url()).origin === apiURL ? route.fallback() : route.abort('blockedbyclient')
    })
    await use()
  }, { auto: true }],
  api: async ({}, use) => {
    const api = await http.newContext({ baseURL: apiURL })
    try { await use(api) } finally { await api.dispose() }
  },
})

async function signIn(page: Page, email: string, providedPassword = password) {
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(providedPassword)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}

test('public links, citizen registration, session restoration and logout', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const links = page.getByRole('navigation', { name: 'Sign in options' })
  await expect(links.getByRole('link')).toHaveCount(3)
  await expect(page.getByRole('heading', { name: /Making waste management/ })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.getByRole('navigation', { name: 'Site navigation' }).getByRole('link', { name: 'How It Works' }).click()
  await expect(page).toHaveURL(/#how-it-works$/)
  for (const role of ['Worker', 'Admin', 'Citizen']) {
    await links.getByRole('link', { name: `${role} Login` }).click()
    await expect(page.getByRole('heading', { name: `${role} sign in` })).toBeVisible()
    if (role !== 'Citizen') await page.getByRole('link', { name: 'Back to Civora' }).click()
  }
  const email = `e2e-browser-${unique()}@example.com`
  await signIn(page, email, 'incorrect-password')
  await expect(page.getByText('Invalid email or password.')).toBeVisible()
  await page.getByRole('link', { name: 'Create a citizen account' }).click()
  await page.getByLabel('Full name').fill('Browser Citizen')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name: 'Welcome, Browser Citizen' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Welcome, Browser Citizen' })).toBeVisible()
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/citizen$/)
  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(page).toHaveURL(/\/login\/citizen$/)
})

test('citizen discovers a mapped point, verifies its camera QR and follows a report', async ({ page, api }) => {
  const admin = bearer(await login(api, adminEmail))
  const point = await data(await api.post('/collection-points/', {
    headers: admin, data: { ...pointInput, name: `Browser collection point ${unique()}` },
  }))
  const image = await api.get(`/collection-points/${point.id}/qr`, { headers: admin })
  await expect(image).toBeOK()
  const imageUrl = 'data:image/svg+xml;base64,' + (await image.body()).toString('base64')
  await page.addInitScript(({ latitude, longitude, imageUrl }) => {
    Object.defineProperty(navigator.geolocation, 'getCurrentPosition', {
      value: (success: (position: unknown) => void) => success({ coords: { latitude, longitude } }),
    })
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => {
        const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 480 })
        const drawing = canvas.getContext('2d')!
        const qr = new Image()
        qr.src = imageUrl
        await qr.decode()
        const draw = () => {
          drawing.fillStyle = 'white'
          drawing.fillRect(0, 0, 640, 480)
          drawing.imageSmoothingEnabled = false
          drawing.drawImage(qr, 120, 40, 400, 400)
        }
        draw()
        const stream = canvas.captureStream(15)
        const timer = window.setInterval(() => { if (stream.active) draw(); else clearInterval(timer) }, 65)
        return stream
      },
    })
  }, { latitude: pointInput.latitude, longitude: pointInput.longitude, imageUrl })
  const email = `e2e-browser-${unique()}@example.com`
  await data(await api.post('/auth/register', { data: { full_name: 'Map Tester', email, password } }))
  await page.goto('/login/citizen')
  await signIn(page, email)
  await page.getByRole('searchbox').fill(point.name)
  await expect(page.getByText('0 km away', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: point.name, exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Scan QR code' }).click()
  const scanner = page.getByRole('dialog')
  await scanner.getByLabel('Collection point code').fill('invalid code')
  await scanner.getByRole('button', { name: 'Verify code' }).click()
  await expect(scanner.getByText(/Enter a valid Civora/)).toBeVisible()
  await scanner.getByLabel('Collection point code').fill(`CIVORA-CP-${point.id}`)
  await scanner.getByRole('button', { name: 'Verify code' }).click()
  await expect(scanner.getByText('Collection point verified', { exact: true })).toBeVisible()
  await scanner.getByRole('button', { name: 'Open camera' }).click()
  await expect(scanner.getByText('Collection point verified', { exact: true })).toBeVisible({ timeout: 15_000 })
  await scanner.getByRole('link', { name: 'View collection point' }).click()
  await page.getByRole('link', { name: 'Report a problem' }).click()
  await page.getByLabel('Report category').selectOption('waste_not_collected')
  await page.getByLabel('Description').fill('Browser integration test for missed collection.')
  await page.getByRole('button', { name: 'Submit report' }).click()
  await expect(page.getByRole('heading', { name: 'Waste not collected' })).toBeVisible()
})

test('worker starts and completes an Admin assignment on mobile', async ({ page, api }) => {
  const admin = bearer(await login(api, adminEmail))
  const worker = bearer(await login(api, workerEmail))
  const workerId = (await data(await api.get('/auth/me', { headers: worker }))).id
  const point = await data(await api.post('/collection-points/', {
    headers: admin, data: { ...pointInput, name: `Browser worker point ${unique()}` },
  }))
  const request = await data(await api.post('/collection-requests/', {
    headers: admin, data: { collection_point_id: point.id, notes: 'Use service gate' },
  }))
  await data(await api.post('/worker-assignments/', {
    headers: admin, data: { collection_request_id: request.id, worker_id: workerId },
  }))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/login/worker')
  await signIn(page, workerEmail)
  const card = page.getByRole('article', { name: `Assignment at ${point.name}` })
  await expect(card.getByText('70% full')).toBeVisible()
  await card.getByRole('button', { name: 'Navigate' }).click()
  const navigate = page.getByRole('dialog')
  await expect(navigate.getByRole('link', { name: 'Open in Google Maps' })).toHaveAttribute('href', /destination=12\.9716%2C77\.5946/)
  await navigate.getByRole('button', { name: 'Close dialog' }).click()
  await card.getByRole('button', { name: 'Start collection' }).click()
  await expect(card.getByText('In progress')).toBeVisible()
  await card.getByRole('button', { name: 'Complete collection' }).click()
  await page.getByRole('button', { name: 'Confirm completion' }).click()
  await expect(card.getByText('0% full')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

test('worker distinguishes an unexpected API response from an empty assignment list', async ({ page }) => {
  await page.route(`${apiURL}/worker-assignments/my`, async (route) => {
    await route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>SPA fallback</title>' })
  }, { times: 1 })
  await page.goto('/login/worker')
  await signIn(page, otherWorkerEmail)
  await expect(page.getByRole('alert')).toContainText('unexpected response')
  await expect(page.getByText('No current assignments')).toHaveCount(0)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('No current assignments')).toBeVisible()
})
