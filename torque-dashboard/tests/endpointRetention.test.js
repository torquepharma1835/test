import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

test('endpoint snapshots survive failures, retry, recover and respect user scope and denials', async () => {
  const original = { window: globalThis.window, localStorage: globalThis.localStorage, handler: globalThis.__retentionApi }
  const storage = new Map(), calls = []
  globalThis.window = { matchMedia: () => ({ matches: true }) }
  globalThis.localStorage = { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) }
  const id = '\0endpoint-retention-api'
  const server = await createServer({ plugins: [{ name: 'endpoint-retention-api', enforce: 'pre',
    resolveId(source, importer) { if (source === './api' && importer?.endsWith('/src/cache.js')) return id },
    load(source) { if (source === id) return 'export const api = path => globalThis.__retentionApi(path);' },
  }], server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' })
  try {
    const cache = await server.ssrLoadModule('/src/cache.js')
    const { get, K } = await server.ssrLoadModule('/src/loaders.js')
    let status = 200, revision = 1
    globalThis.__retentionApi = async path => {
      calls.push(path)
      if (status !== 200) throw { status, message: 'Unavailable' }
      return { revision }
    }
    cache.setScope(29)
    assert.equal((await cache.fetchOnce('/test')).revision, 1)
    const savedTime = cache.getCached('api:/test').t
    for (const failure of [0, 404, 500, 503]) {
      status = failure
      cache.refreshAll()
      const before = calls.length
      assert.equal((await cache.fetchOnce('/test')).revision, 1)
      assert.equal((await cache.fetchOnce('/test')).revision, 1)
      assert.equal(calls.length, before + 2, 'Failed endpoints keep retrying instead of becoming fresh')
      assert.equal(cache.getCached('api:/test').t, savedTime)
    }
    status = 200; revision = 2
    assert.equal((await cache.fetchOnce('/test')).revision, 2)
    assert.equal(cache.getCached('api:/test').data.revision, 2)
    for (const denial of [403, 401]) {
      status = 200; cache.refreshAll(); await cache.fetchOnce('/denied')
      status = denial; cache.refreshAll()
      await assert.rejects(cache.fetchOnce('/denied'), e => e.status === denial)
      assert.equal(cache.getCached('api:/denied'), undefined)
    }
    cache.setScope(30); status = 503
    await assert.rejects(cache.fetchOnce('/test'), e => e.status === 503)
    cache.setScope(29)
    assert.equal((await cache.fetchOnce('/test')).revision, 2)
    status = 200; cache.refreshAll()
    globalThis.__retentionApi = async () => []
    assert.deepEqual(await cache.fetchOnce('/test'), [])
    assert.deepEqual(cache.getCached('api:/test').data, [], 'A successful empty result replaces old data')

    const d = { code: 'LIFE_CARE', slug: 'life-care', name: 'Life Care' }
    const old = { d, o: { group_by: 'zone', total: { month_net: 10 } }, m: { group_by: 'zone', months: ['2026-10'] } }
    cache.putCached(K.ov(d.slug), [old])
    cache.putCached(K.bd(d.slug, 'zone'), { ov: old.o, mon: old.m, structure: { zones: ['Old zone'] } })
    cache.putCached(K.erpmon, { months: ['2026-10'] })
    status = 503
    globalThis.__retentionApi = async path => {
      calls.push(path)
      if (status !== 200) throw { status, message: 'Unavailable' }
      return path.includes('/overview') ? { group_by: 'zone', total: { month_net: 20 } } : { group_by: 'zone', months: ['2026-11'] }
    }
    assert.equal((await get.ovDiv([d]))[0].o.total.month_net, 10, 'Legacy saved overview survives first endpoint failure')
    const bd = await get.bd(d, 'zone')()
    assert.equal(bd.ov.total.month_net, 10)
    assert.deepEqual(bd.mon.months, ['2026-10'])
    assert.deepEqual((await get.erpmon()).months, ['2026-10'])
    status = 200; cache.refreshAll()
    assert.equal((await get.ovDiv([d]))[0].o.total.month_net, 20)
    status = 503; cache.refreshAll()
    assert.equal((await get.ovDiv([d]))[0].o.total.month_net, 20, 'A later failure retains the latest successful endpoint data')
    cache.putCached(K.seg('Exports Sales'), { past: { revision: 10 }, segs: [{ name: 'Exports Sales' }], det: { revision: 11 }, mon: { revision: 12 } })
    globalThis.__retentionApi = async path => {
      if (path === '/sales/erp/current-month') return { revision: 20 }
      throw { status: 503 }
    }
    cache.refreshAll()
    const segment = await get.seg('Exports Sales', true)
    assert.equal(segment.cur.revision, 20)
    assert.equal(segment.past.revision, 10)
    assert.equal(segment.det.revision, 11)
    globalThis.__retentionApi = async path => { throw { status: path.includes('/overview') || path.includes('/monthly') ? 403 : 503 } }
    cache.refreshAll()
    assert.equal((await get.ovDiv([d]))[0].o, undefined, 'Denied division data must not be retained')
    await assert.rejects(get.bd(d, 'zone')(), e => e.status === 403, 'Main denial takes precedence over a structure outage')

    let resolveOld
    globalThis.__retentionApi = () => new Promise(resolve => { resolveOld = resolve })
    const pending = cache.fetchOnce('/old-user')
    cache.setScope(31)
    resolveOld({ private: true })
    await pending
    assert.equal(cache.getCached('api:/old-user'), undefined, 'Old-user responses cannot populate a new-user cache')
  } finally {
    await server.close()
    globalThis.window = original.window
    globalThis.localStorage = original.localStorage
    globalThis.__retentionApi = original.handler
  }
})
