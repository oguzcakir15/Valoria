// Run after the Vite production build, with any Pages base path.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {basename} from 'node:path'

const dist = new URL('../dist/',import.meta.url)
const html = readFileSync(new URL('index.html',dist),'utf8')
const files = new Set(Array.from(html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g), m=>basename(m[1])))
const asset = name=>readFileSync(new URL('assets/'+name,dist))
const entry = [...files].find(name=>/^index-.*\.js$/.test(name))
assert(entry,'Missing Vite entry script')
const market = asset(entry).toString().match(/import\(["']\.\/(Market-[^"']+\.js)["']\)/)?.[1]
assert(market && asset(market).length,'Expected a separate exchange download')
assert(!files.has(market),'The landing page must not preload the exchange')
const client = asset(entry).toString().match(/import\(["']\.\/(supabase-[^"']+\.js)["']\)/)?.[1]
assert(client && asset(client).length,'Expected a separate multiplayer client')
assert(!files.has(client),'The menu must not preload multiplayer')
for(const name of files)if(name.endsWith('.css')){
  assert(!/@import[^;]*https?:/.test(asset(name).toString()),'An external stylesheet blocks the menu')
}
const bytes = [...files].reduce((sum,name)=>sum+gzipSync(asset(name)).length,0)
console.log('Initial scripts and styles (gzip):',bytes,'bytes')
assert(bytes<=135*1024,'Startup exceeds 135 KiB gzip. Review the entry bundle and its dependencies.')
