import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const source = (await readFile(new URL('../src/api.js', import.meta.url), 'utf8')).replace('import.meta.env.VITE_API_URL', "'https://example.test'")
let instance = 0
const response = (status, body = {}) => ({ status, ok: status >= 200 && status < 300, json: async () => body })

async function withApi(run) {
  const original = { localStorage: globalThis.localStorage, window: globalThis.window, fetch: globalThis.fetch }
  const storage = new Map([['tk', JSON.stringify({ access_token: 'expired', refresh_token: 'saved-refresh' })]])
  const events = []
  globalThis.localStorage = { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) }
  globalThis.window = { dispatchEvent: e => events.push(e.type) }
  try {
    const api = await import('data:text/javascript;base64,' + Buffer.from(source + '\n// instance ' + instance++).toString('base64'))
    await run(api, storage, events)
  } finally { Object.assign(globalThis, original) }
}

test('reopening restores saved tokens and refreshes an expired access token', async () => withApi(async (api, storage) => {
  assert.equal(api.hasToken(), true)
  globalThis.fetch = async (url, options) => {
    if (url.endsWith('/auth/refresh')) {
      assert.equal(JSON.parse(options.body).refresh_token, 'saved-refresh')
      return response(200, { access_token: 'renewed', refresh_token: 'new-refresh' })
    }
    return options.headers.Authorization === 'Bearer renewed' ? response(200, { id: 1 }) : response(401)
  }
  assert.deepEqual(await api.api('/auth/me'), { id: 1 })
  assert.equal(JSON.parse(storage.get('tk')).refresh_token, 'new-refresh')
}))

test('network and temporary server failures preserve the saved session', async () => withApi(async (api, storage, events) => {
  for (const status of [0, 500, 503]) {
    globalThis.fetch = async url => {
      if (!url.endsWith('/auth/refresh')) return response(401)
      if (status === 0) throw new Error('offline')
      return response(status)
    }
    await assert.rejects(api.api('/auth/me'), e => e.status === status)
    assert.equal(api.hasToken(), true)
    assert.ok(storage.has('tk'))
    assert.deepEqual(events, [])
  }
}))

test('invalid refresh tokens clear the saved session', async () => withApi(async (api, storage, events) => {
  globalThis.fetch = async () => response(401)
  await assert.rejects(api.api('/auth/me'), e => e.status === 401)
  assert.equal(api.hasToken(), false)
  assert.equal(storage.has('tk'), false)
  assert.deepEqual(events, ['logout'])
}))

test('concurrent requests share one refresh', async () => withApi(async (api) => {
  let refreshes = 0
  globalThis.fetch = async (url, options) => {
    if (url.endsWith('/auth/refresh')) {
      refreshes++
      return response(200, { access_token: 'renewed', refresh_token: 'new-refresh' })
    }
    return options.headers.Authorization === 'Bearer renewed' ? response(200, { ok: true }) : response(401)
  }
  await Promise.all([api.api('/auth/me'), api.api('/sales/erp/segments'), api.api('/sales/divisions')])
  assert.equal(refreshes, 1)
}))
