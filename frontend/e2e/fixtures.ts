import { expect, type APIRequestContext, type APIResponse } from '@playwright/test'
import { randomUUID } from 'node:crypto'

export const apiURL = new URL(process.env.CIVORA_API_URL || 'http://127.0.0.1:8000').origin
export const password = process.env.CIVORA_E2E_PASSWORD || ''
export const adminEmail = process.env.CIVORA_E2E_ADMIN || 'e2e-admin@example.com'
export const workerEmail = process.env.CIVORA_E2E_WORKER || 'e2e-worker@example.com'
export const otherWorkerEmail = process.env.CIVORA_E2E_OTHER_WORKER || 'e2e-other-worker@example.com'
export const pointInput = {
  address: 'Waste collection entrance, Bengaluru',
  waste_type: 'mixed',
  capacity: 150,
  current_fill_level: 105,
  latitude: 12.9716,
  longitude: 77.5946,
}

export function unique() {
  return randomUUID().slice(0, 8)
}

export function bearer(token: string) {
  return { Authorization: `Bearer ${token}` }
}

export async function data(response: APIResponse) {
  await expect(response).toBeOK()
  return response.json()
}

export async function login(api: APIRequestContext, email: string) {
  const { access_token } = await data(await api.post('/auth/login', { data: { email, password } }))
  return access_token as string
}

export async function addCitizen(api: APIRequestContext, email = `e2e-citizen-${unique()}@example.com`) {
  const response = await api.post('/auth/register', { data: { full_name: 'Test Citizen', email, password, role: 'admin' } })
  expect(response.status()).toBe(201)
  expect((await response.json()).role).toBe('citizen')
  return login(api, email)
}
