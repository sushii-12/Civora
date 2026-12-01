import { apiURL, password } from './fixtures'

export default async function setup() {
  if (password.length < 8) {
    throw new Error('Set CIVORA_E2E_PASSWORD to the test staff password before running integration tests.')
  }
  const response = await fetch(new URL('/health', apiURL), {
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(5_000),
  })
  if (!response.ok || response.headers.get('X-Civora-Environment') !== 'test') {
    throw new Error('Integration tests require a Civora API running with CIVORA_ENV=test.')
  }
  const readiness = await fetch(new URL('/ready', apiURL), {
    redirect: 'error',
    signal: AbortSignal.timeout(5_000),
  })
  if (!readiness.ok) {
    throw new Error('The isolated test database is unavailable.')
  }
}
