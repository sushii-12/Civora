import { createHmac } from 'node:crypto'
import { test, expect } from '@playwright/test'
import { addCitizen, adminEmail, apiURL, bearer, data, login, otherWorkerEmail, password, pointInput, unique, workerEmail } from './fixtures'

test.use({ baseURL: apiURL })

test('authenticates real roles, rejects invalid credentials and protects staff APIs', async ({ request }) => {
  const citizen = await addCitizen(request)
  const worker = await login(request, workerEmail)
  const admin = await login(request, adminEmail)
  for (const [token, role] of [[citizen, 'citizen'], [worker, 'worker'], [admin, 'admin']]) {
    expect((await data(await request.get('/auth/me', { headers: bearer(token) }))).role).toBe(role)
  }
  expect((await request.get('/auth/me')).status()).toBe(401)
  expect((await request.post('/auth/login', { data: { email: adminEmail, password: 'incorrect-password' } })).status()).toBe(401)
  expect((await request.get('/worker-assignments/my', { headers: bearer(citizen) })).status()).toBe(403)
  expect((await request.get('/collection-requests/', { headers: bearer(worker) })).status()).toBe(403)
  expect((await request.get('/auth/me', { headers: bearer(worker) })).status()).toBe(200)
  expect(await data(await request.get('/dumping-reports/my', { headers: bearer(citizen) }))).toEqual([])

  const registration = { full_name: 'Repeat Citizen', email: `e2e-repeat-${unique()}@example.com`, password }
  const duplicate = await Promise.all([
    request.post('/auth/register', { data: registration }),
    request.post('/auth/register', { data: registration }),
  ])
  expect(duplicate.map((response) => response.status()).sort()).toEqual([201, 409])
})

test('rejects a correctly signed expired test token', async ({ request }) => {
  const secret = process.env.CIVORA_E2E_JWT_SECRET
  test.skip(!secret, 'Set CIVORA_E2E_JWT_SECRET to the test API’s HS256 signing key.')
  const token = await login(request, adminEmail)
  const [header, claims] = token.split('.')
  const payload = { ...JSON.parse(Buffer.from(claims, 'base64url').toString()), exp: Math.floor(Date.now() / 1000) - 60 }
  const unsigned = `${header}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}`
  const signature = createHmac('sha256', secret!).update(unsigned).digest('base64url')
  const response = await request.get('/auth/me', { headers: bearer(`${unsigned}.${signature}`) })
  expect(response.status()).toBe(401)
  expect((await response.json()).detail).toMatch(/expired/i)
})

test('validates coordinates, returns nearby points and verifies QR without recording waste', async ({ request }) => {
  const admin = bearer(await login(request, adminEmail))
  const citizen = bearer(await addCitizen(request))
  const label = unique()
  const create = async (name: string, coords: { latitude: number | null; longitude: number | null }) =>
    data(await request.post('/collection-points/', { headers: admin, data: { ...pointInput, ...coords, name: `${label} ${name}` } }))
  const near = await create('Nearest', { latitude: 12.9716, longitude: 77.5946 })
  const far = await create('Farther', { latitude: 13.05, longitude: 77.63 })
  const unmapped = await create('Unmapped', { latitude: null, longitude: null })
  const inactive = await create('Inactive', { latitude: 12.98, longitude: 77.59 })
  await data(await request.patch(`/collection-points/${inactive.id}`, { headers: admin, data: { is_active: false } }))
  expect((await request.patch(`/collection-points/${near.id}`, { headers: admin, data: { latitude: 5 } })).status()).toBe(422)
  expect((await request.patch(`/collection-points/${near.id}`, { headers: admin, data: { latitude: 91, longitude: 5 } })).status()).toBe(422)
  expect((await request.patch(`/collection-points/${near.id}`, { headers: citizen, data: { is_active: false } })).status()).toBe(403)
  expect((await request.get('/collection-points/nearby?latitude=91&longitude=0', { headers: citizen })).status()).toBe(422)
  const nearby = await data(await request.get('/collection-points/nearby', {
    headers: citizen, params: { latitude: pointInput.latitude, longitude: pointInput.longitude },
  }))
  expect(nearby.filter((point: { name: string }) => point.name.startsWith(label)).map((point: { id: number }) => point.id))
    .toEqual([near.id, far.id])
  expect(nearby.find((point: { id: number }) => point.id === near.id).distance_km).toBeCloseTo(0)
  expect(nearby.find((point: { id: number }) => point.id === far.id).distance_km).toBeGreaterThan(5)
  const listing = await data(await request.get('/collection-points/', { headers: citizen }))
  expect(listing.find((point: { id: number }) => point.id === unmapped.id)?.latitude).toBeNull()
  expect(listing.find((point: { id: number }) => point.id === inactive.id)).toBeUndefined()

  const getQr = await request.get(`/collection-points/${near.id}/qr`, { headers: admin })
  await expect(getQr).toBeOK()
  expect(getQr.headers()['content-type']).toBe('image/svg+xml')
  expect(await getQr.text()).toContain('<svg')
  expect((await request.get(`/collection-points/${near.id}/qr`, { headers: citizen })).status()).toBe(403)
  const verify = (code: string) => request.post('/collection-points/verify-qr', { headers: citizen, data: { code } })
  expect((await verify('invalid code')).status()).toBe(400)
  expect((await verify('CIVORA-CP-2147483647')).status()).toBe(404)
  expect((await verify(`CIVORA-CP-${inactive.id}`)).status()).toBe(409)
  expect((await data(await verify(`civora-cp-${near.id}`))).id).toBe(near.id)
  expect(await data(await request.get('/waste-deposits/my', { headers: citizen }))).toEqual([])
  const cleared = await data(await request.patch(`/collection-points/${far.id}`, { headers: admin, data: { latitude: null, longitude: null } }))
  expect([cleared.latitude, cleared.longitude]).toEqual([null, null])
})

test('isolates worker assignments, serializes collection changes and tracks citizen reports', async ({ request }) => {
  const admin = bearer(await login(request, adminEmail))
  const worker = bearer(await login(request, workerEmail))
  const otherWorker = bearer(await login(request, otherWorkerEmail))
  const citizen = bearer(await addCitizen(request))
  const otherCitizen = bearer(await addCitizen(request))
  const point = await data(await request.post('/collection-points/', { headers: admin, data: { ...pointInput, name: `Workflow ${unique()}` } }))
  const deposit = () => request.post('/waste-deposits/', { headers: citizen, data: { collection_point_id: point.id, waste_type: 'wet', quantity: 30 } })
  const deposits = await Promise.all([deposit(), deposit()])
  expect(deposits.map((response) => response.status()).sort()).toEqual([201, 400])
  const openRequest = await data(await request.post('/collection-requests/', { headers: admin, data: { collection_point_id: point.id, notes: 'Use the service entrance' } }))
  const { id: workerId } = await data(await request.get('/auth/me', { headers: worker }))
  const assign = () => request.post('/worker-assignments/', { headers: admin, data: { collection_request_id: openRequest.id, worker_id: workerId } })
  const assignments = await Promise.all([assign(), assign()])
  expect(assignments.map((response) => response.status()).sort()).toEqual([201, 400])
  const assignment = await assignments.find((response) => response.status() === 201)!.json()
  const tasks = await data(await request.get('/worker-assignments/my', { headers: worker }))
  const task = tasks.find((candidate: { id: number }) => candidate.id === assignment.id)
  expect(task.collection_request).toMatchObject({ status: 'assigned', notes: 'Use the service entrance' })
  expect(task.collection_point).toMatchObject({ id: point.id, latitude: pointInput.latitude, current_fill_level: 135 })
  const otherTasks = await data(await request.get('/worker-assignments/my', { headers: otherWorker }))
  expect(otherTasks.some((candidate: { id: number }) => candidate.id === assignment.id)).toBe(false)
  const action = (step: string, headers = worker) => request.patch(`/worker-assignments/${assignment.id}/${step}`, { headers })
  expect((await action('start', otherWorker)).status()).toBe(404)
  expect((await action('complete')).status()).toBe(400)
  expect((await data(await action('start'))).collection_request.status).toBe('in_progress')
  const completions = await Promise.all([action('complete'), action('complete')])
  expect(completions.map((response) => response.status()).sort()).toEqual([200, 400])
  const completed = await completions.find((response) => response.status() === 200)!.json()
  expect(completed.collection_request.status).toBe('completed')
  expect(completed.collection_point.current_fill_level).toBe(0)
  expect((await data(await request.get(`/collection-points/${point.id}`, { headers: citizen }))).current_fill_level).toBe(0)
  const depositRecords = await data(await request.get('/waste-deposits/', { headers: admin }))
  expect(depositRecords).toEqual(
    expect.arrayContaining([expect.objectContaining({ collection_point_id: point.id, quantity: 30 })]),
  )

  const description = 'The collection point was missed by the scheduled service.'
  const report = (payload: object) => request.post('/dumping-reports/', { headers: citizen, data: { report_type: 'waste_not_collected', description, ...payload } })
  expect((await report({})).status()).toBe(422)
  expect((await report({ collection_point_id: point.id, image_path: '/tmp/arbitrary-path' })).status()).toBe(422)
  const submitted = await data(await report({ collection_point_id: point.id }))
  expect(submitted.collection_point_name).toBe(point.name)
  expect(await data(await request.get('/dumping-reports/my', { headers: otherCitizen }))).toEqual([])
  const update = (status: string) => request.patch(`/dumping-reports/${submitted.id}`, { headers: admin, data: { status } })
  expect((await update('resolved')).status()).toBe(400)
  expect((await data(await update('under_review'))).status).toBe('under_review')
  const resolved = await data(await update('resolved'))
  expect(resolved.resolved_at).toBeTruthy()
  expect((await data(await update('resolved'))).resolved_at).toBe(resolved.resolved_at)
  expect(await data(await request.get('/dumping-reports/my', { headers: citizen }))).toEqual(
    expect.arrayContaining([expect.objectContaining({ id: submitted.id, resolved_at: resolved.resolved_at })]),
  )
})
