// Only handwritten text can outlive a document. Suggestions and offers depend
// on the active round and must be created again against the current prices.
type Pending={body:string;nonce:string}
type Draft={text:string;pending:Pending|null}
const key='valoria:chat-draft:v1'

export function readChatDraft(room:string,guest:string):Draft{
  try{
    const saved=JSON.parse(sessionStorage.getItem(key)??'null')
    if(saved?.room===room&&saved.guest===guest&&typeof saved.text==='string'&&saved.text.length<=500){
      const text:string=saved.text
      const nonce=saved.nonce
      const pending=typeof nonce==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(nonce)?{body:text.trim(),nonce}:null
      return {text,pending}
    }
  }catch{/* Storage may be unavailable in a private browser. */}
  return {text:'',pending:null}
}

export function saveChatDraft(room:string,guest:string,text:string,pending:Pending|null){
  try{
    if(!text.trim()){sessionStorage.removeItem(key);return}
    const nonce=pending?.body===text.trim()?pending.nonce:undefined
    sessionStorage.setItem(key,JSON.stringify({room,guest,text,nonce}))
  }catch{/* The in-memory composer still works. */}
}
