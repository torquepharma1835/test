import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFile } from 'node:fs/promises'
import { createServer, transformWithEsbuild } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createRequire } from 'node:module'

const uiSource=await readFile(new URL('../src/ui.jsx',import.meta.url),'utf8')
const hookSource=uiSource.slice(uiSource.indexOf('const REFRESH_MS'),uiSource.indexOf('export const Note')).replace('export function','function')
const settle=()=>new Promise(resolve=>setImmediate(resolve))
function mountHook(fn,cached={fy:123},key='report') {
  let state,refresh,tick,cleanup
  const removed=[],written=[]
  const context={fn,key,useState:init=>{state=init();return[state,value=>{state=typeof value==='function'?value(state):value}]},
    useEffect:effect=>{cleanup=effect()},getCached:()=>cached?{data:cached,t:1}:undefined,
    putCached:(key,value)=>written.push([key,value]),removeCached:key=>removed.push(key),onRefresh:cb=>{refresh=cb;return()=>{}},
    setInterval:cb=>{tick=cb;return 1},clearInterval:()=>{},Date,JSON,
    document:{visibilityState:'visible',addEventListener:()=>{},removeEventListener:()=>{}}}
  vm.runInNewContext(hookSource+'\nuseLoad(fn, [], key)',context)
  return {state:()=>state,refresh:()=>refresh(),tick:()=>tick(),cleanup:()=>cleanup(),removed,written}
}

test('403 removes denied data; network and temporary server errors preserve offline reports',async()=>{
  for(const status of [0,503,403]) {
    const hook=mountHook(()=>Promise.reject({status,message:'Request failed'}))
    await settle()
    if(status===403) {
      assert.equal(hook.state().data,undefined)
      assert.equal(hook.state().status,403)
      assert.deepEqual(hook.removed,['report'])
    } else {
      assert.equal(hook.state().data.fy,123)
      assert.equal(hook.removed.length,0)
    }
    hook.cleanup()
  }
})

test('reports without a saved-copy key retry temporary failures on the next visible poll',async()=>{
  let available=false,calls=0
  const hook=mountHook(()=>{calls++;return available?Promise.resolve({fy:456}):Promise.reject({status:503,message:'Unavailable'})},null,null)
  await settle()
  assert.equal(hook.state().status,503)
  available=true
  await hook.tick()
  assert.equal(calls,2)
  assert.equal(hook.state().data.fy,456)
  hook.cleanup()
})

test('a user without primary or ERP grants gets an overview access message',async()=>{
  const original=globalThis.window
  globalThis.window={matchMedia:()=>({matches:true})}
  const id='\0no-access-overview-ui'
  const server=await createServer({plugins:[{name:'no-access-overview-test',enforce:'pre',resolveId(source,importer){
    if(source==='./ui' && importer?.endsWith('/src/Overview.jsx'))return id
  },load(source){if(source===id)return `export {DIV_COLORS,allows} from '/src/ui.jsx'; export const useLoad=(fn,deps,key)=>key==='erp:cur'?{status:403,err:'No access'}:key?.startsWith('ov2:')?{data:[]}:{data:null};`}}],server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'})
  try {
    const {default:Overview}=await server.ssrLoadModule('/src/Overview.jsx')
    const html=renderToStaticMarkup(React.createElement(Overview,{divisions:[],ready:true,onGo:()=>{},canAll:false}))
    assert.ok(html.includes('No sales data is available for your access.'))
  } finally {await server.close();globalThis.window=original}
})

test('old successful responses cannot restore data after a newer denial',async()=>{
  let resolveOld,calls=0
  const hook=mountHook(()=>++calls===1?new Promise(resolve=>{resolveOld=resolve}):Promise.reject({status:403,message:'No access'}))
  await hook.refresh()
  resolveOld({fy:999})
  await settle()
  assert.equal(hook.state().status,403)
  assert.equal(hook.state().data,undefined)
  assert.equal(hook.written.length,0)
  hook.cleanup()
})

test('an explicit refresh can recover after new access is assigned',async()=>{
  let allowed=false,calls=0
  const hook=mountHook(()=>{calls++;return allowed?Promise.resolve({fy:123}):Promise.reject({status:403,message:'No access'})})
  await settle()
  allowed=true
  await hook.refresh()
  assert.equal(hook.state().data.fy,123)
  const previous=calls
  await hook.tick()
  assert.equal(calls,previous+1)
  hook.cleanup()
})

test('denied report cache eviction preserves profile, tokens and other report keys',async()=>{
  const original=globalThis.localStorage
  const values=new Map()
  globalThis.localStorage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)}
  const server=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'})
  try {
    const cache=await server.ssrLoadModule('/src/cache.js')
    cache.setScope(999)
    cache.writeMe({id:999})
    globalThis.localStorage.setItem('tk','dummy token')
    cache.putCached('denied',{fy:123})
    cache.putCached('allowed',{fy:456})
    cache.removeCached('denied')
    assert.equal(cache.getCached('denied'),undefined)
    assert.equal(values.has('sd2:999:denied'),false)
    assert.equal(cache.getCached('allowed').data.fy,456)
    assert.equal(cache.readMe().id,999)
    assert.equal(globalThis.localStorage.getItem('tk'),'dummy token')
  } finally {await server.close();globalThis.localStorage=original}
})

const require=createRequire(import.meta.url)
const adminPath=new URL('../../admin-panel/src/components/DataRules.jsx',import.meta.url).pathname
const virtual='\0default-deny-admin-test:'
const stubUi=`import {createElement} from 'react';
const Block=({children})=>createElement('div',null,children);
export const Badge=Block,Button=Block,ErrorBox=()=>null,Field=Block,Loading=()=>null,Modal=Block,Notice=Block,Select=Block;
export const useAction=()=>[false,async()=>({ok:false})]; export const useConfirm=()=>async()=>false;
export const useApi=()=>globalThis.__defaultDenyAdminResults.shift();`

test('admin empty states and diagnostics show no access, inherited rules and super-admin accurately',async()=>{
  const original=globalThis.__defaultDenyAdminResults
  const server=await createServer({
    plugins:[{name:'default-deny-admin-test-stubs',enforce:'pre',resolveId(id,importer){
      if(id==='react'||id==='react/jsx-runtime'||id==='react/jsx-dev-runtime')return {id:require.resolve(id),external:true}
      if(importer===adminPath && ['../ui.jsx','../auth.jsx','../api.js','./EntityPicker.jsx','lucide-react'].includes(id))return virtual+id
    },load(id){if(!id.startsWith(virtual))return
      if(id.endsWith('../ui.jsx'))return stubUi
      if(id.endsWith('../auth.jsx'))return 'export const useAuth=()=>({can:()=>true});'
      if(id.endsWith('../api.js'))return 'export const get=()=>{},post=()=>{},del=()=>{};'
      if(id.endsWith('./EntityPicker.jsx'))return 'export default ()=>null;'
      return 'export const Plus=()=>null,ScanSearch=()=>null,ShieldOff=()=>null,Trash2=()=>null;'
    }}],server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'})
  try {
    const {DataRulesPanel,TestModal}=await server.ssrLoadModule('/@fs'+adminPath)
    const result=data=>({data,loading:false,reload:()=>{}})
    for(const kind of ['user','role']) {
      globalThis.__defaultDenyAdminResults=[result({sources:[]}),result([]),result([])]
      const html=renderToStaticMarkup(React.createElement(DataRulesPanel,{kind,id:10,who:'Test',roles:[]}))
      assert.ok(html.includes(kind==='user'?'No sales access assigned':'No sales access from this role'))
      assert.equal(html.includes('No limits yet'),false)
      assert.equal(html.includes('sees all sales data'),false)
    }
    const inherited={id:1,source:'LIFE_SCIENCE',so_code:'SO101',periods:['CURRENT'],detail:'TOTAL',_role:'SO'}
    globalThis.__defaultDenyAdminResults=[result({sources:[]}),result([]),result([])]
    const superRoleHtml=renderToStaticMarkup(React.createElement(DataRulesPanel,{kind:'role',id:1,who:'SUPER_ADMIN'}))
    assert.ok(superRoleHtml.includes('Super admin: full sales access'))
    assert.equal(superRoleHtml.includes('No sales access from this role'),false)
    globalThis.__defaultDenyAdminResults=[result({sources:[]}),result([]),result([inherited])]
    const inheritedHtml=renderToStaticMarkup(React.createElement(DataRulesPanel,{kind:'user',id:10,who:'Test',roles:[{id:3,name:'SO'}]}))
    assert.ok(inheritedHtml.includes('SO101'))
    assert.ok(inheritedHtml.includes('From the role'))
    assert.equal(inheritedHtml.includes('No sales access assigned'),false)
    for(const mode of ['no-access','secondary','super-admin']) {
      const d={roles:['SO'],rules:[],divisions:[],problems:[],is_super_admin:mode==='super-admin',no_data_access:mode==='no-access',field_only:mode==='secondary'}
      globalThis.__defaultDenyAdminResults=[result(d)]
      const html=renderToStaticMarkup(React.createElement(TestModal,{userId:10,who:'Test',onClose:()=>{}}))
      assert.ok(html.includes(mode==='no-access'?'No sales data access assigned.':mode==='secondary'?'Secondary sales access only.':'Super admin: sees everything.'))
    }
    const page=await readFile(new URL('../../admin-panel/src/pages/DataAccess.jsx',import.meta.url),'utf8')
    assert.ok((await transformWithEsbuild(page,'DataAccess.jsx',{loader:'jsx'})).code.includes('no sales data access'))
  } finally {await server.close();globalThis.__defaultDenyAdminResults=original}
})
