import type {SupabaseClient} from '@supabase/supabase-js'

const url=import.meta.env.VITE_SUPABASE_URL as string|undefined
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string|undefined
export const isConfigured=Boolean(url&&key&&URL.canParse(url)&&url.startsWith('https://'))

// A solo visit needs neither a multiplayer download nor a guest account.
// Other game modules use this same live binding after the seat is established.
export let supabase:SupabaseClient|null=null
export async function connect(){
  if(!isConfigured)return null
  if(supabase)return supabase
  const {createClient}=await import('@supabase/supabase-js')
  return supabase??=createClient(url!,key!,{
    // App-level snapshot retries are bounded and never repeat a write.
    db:{timeout:10000,retry:false},
    auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false},
    realtime:{params:{eventsPerSecond:5}}
  })
}
