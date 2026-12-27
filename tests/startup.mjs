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
const bytes = [...files].reduce((sum,name)=>sum+gzipSync(asset(name)).length,0)
console.log('Initial scripts and styles (gzip):',bytes,'bytes')
assert(bytes<=180*1024,'Startup exceeds 180 KiB gzip. Review the entry bundle and its dependencies.')
