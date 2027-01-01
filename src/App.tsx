import {conversation,type Proposal} from './parley';
import {Bargain,CallChoices,CallClose,RivalCalls,RoundLine} from './RoundChat';
import {callText,directions,settledCalls,type Round,type Call} from './priceCalls';
import {queueReads,watchPage} from './sync';
import {readChatDraft,saveChatDraft} from './chatDraft';
import {SoundButton,useDismissSoundSettings,useSignal} from './Soundscape';
import {lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {BellOff, Bell, BookOpen, Check, ChevronDown, Ship, ArrowRight, Crown, Expand, LogOut, MessageCircle, Moon, Send, Shield, Sun, Users, Wifi, WifiOff, X} from 'lucide-react';
import type {RealtimeChannel} from '@supabase/supabase-js';
import {connect,isConfigured,supabase} from './client';
import type {ChatMessage,ChatView,Member,Room} from './types';
import {validCode,safeError,validNickname} from './types';

import {recent} from './finish';
import {playTime} from './campaign';
import {Invitation} from './Welcome';
import {TitleScreen} from './TitleScreen';
import {Guide,type GuideMode} from './Guide';

// A stale tab can outlive a Pages deployment. Keep chat available if the new
// match bundle cannot be fetched and let the player resume via the saved room.
const Market=lazy(()=>import('./Market').catch(()=>({default:MarketUnavailable})));
function MarketUnavailable(){
  return <div className="parchment" role="alert">
    <p>The exchange couldn’t load. Check your connection and reload to rejoin.</p>
    <button className="primary-action" onClick={()=>window.location.reload()}>Reload game</button>
  </div>;
}

const storageKey='valoria:last-room:v1';
const limit=500;

function useStoredTheme(){
  const [dark,setDark]=useState(()=>localStorage.getItem('valoria:theme')!=='light');
  useEffect(()=>{localStorage.setItem('valoria:theme',dark?'dark':'light');document.documentElement.dataset.theme=dark?'dark':'light'},[dark]);
  return [dark,setDark] as const;
}
function isActiveRoom(v:unknown):v is Room {return Boolean(v&&typeof v==='object'&&'id' in v&&'code' in v)}

export default function App(){
  const signal=useSignal();
  const [dark,setDark]=useStoredTheme();
  const [userId,setUserId]=useState<string|null>(null);
  const [booting,setBooting]=useState(()=>isConfigured&&!!localStorage.getItem(storageKey));
  // Only a returning seat or a previous finish needs a session at the title.
  const [multiplayer,requestMultiplayer]=useState(()=>booting||
    Object.keys(localStorage).some(key=>key.startsWith('valoria:finishes:')));
  const [connecting,setConnecting]=useState(multiplayer&&isConfigured);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [room,setRoom]=useState<Room|null>(null);
  const [members,setMembers]=useState<Member[]>([]);
  const [messages,setMessages]=useState<ChatMessage[]>([]);
  const [legacy,setLegacy]=useState(false);
  const [roomCode,setRoomCode]=useState('');
  const [nickname,setNickname]=useState(()=>localStorage.getItem('valoria:nickname')??'');
  const [days,setDays]=useState<10|15|30>(10);
  const [entering,setEntering]=useState(false);
  useEffect(()=>{if(room)setEntering(false)},[room]);
  const [createMode,setCreateMode]=useState(true);
  const [chatView,setChatView]=useState<ChatView>('compact');
  // Keep the same composer and desktop preference while the tablet or
  // landscape phone uses the conversation dialog instead of a sidebar.
  const [narrowGame,setNarrowGame]=useState(false);
  useLayoutEffect(()=>{
    const screen=matchMedia('(max-width: 960px)');
    const resize=()=>setNarrowGame(screen.matches);
    resize();
    screen.addEventListener('change',resize);
    return ()=>screen.removeEventListener('change',resize);
  },[]);
  const dialogChat=narrowGame&&!!room;
  const visibleChat=dialogChat&&chatView==='compact'?'closed':chatView;
  const chatOpener=useRef<HTMLButtonElement|null>(null);
  const priorChat=useRef<ChatView>('compact');
  function expandChat(event:React.MouseEvent<HTMLButtonElement>){
    priorChat.current=chatView;
    chatOpener.current=event.currentTarget;
    setChatView('expanded');
  }
  useLayoutEffect(()=>{
    if(chatView==='expanded'||!chatOpener.current)return;
    const opener=chatOpener.current;
    chatOpener.current=null;
    // Switching panels replaces the inline expand button. Rotation can also
    // hide the header shortcut, so return to a visible chat control.
    const fallback=document.querySelector<HTMLButtonElement>(chatView==='closed'?'.floating-chat':'.chat-expand');
    const pocket=document.querySelector<HTMLButtonElement>('.pocket-chat');
    [opener,fallback,pocket].find(button=>button?.getClientRects().length)?.focus({preventScroll:true});
  },[chatView]);
  const [unread,setUnread]=useState(0);
  const [muted,setMuted]=useState(false);
  const [connection,setConnection]=useState('Disconnected');
  const [guide,setGuide]=useState<GuideMode|null>(null);
  const practice=()=>setGuide('practice');
  const closeGuide=useCallback(()=>setGuide(null),[]);
  const [mapOpen,setMapOpen]=useState(false);
  const [market,setMarket]=useState<Round|null>(null);
  const publishRound=useCallback((next:Round)=>{
    setMarket(old=>{
      if(!old||old.room!==next.room||old.day!==next.day)return next;
      // Prices and completed days stay fixed within the trading phase.
      // Short event snapshots omit the history until the next morning.
      if(next.endsAt!=null)return {...next,history:old.history};
      return old.phase===next.phase&&old.ready===next.ready&&old.count===next.count?old:next;
    });
  },[]);
  const round=room&&room.phase!=='lobby'&&market?.room===room.id?market:null;
  const calls=useMemo(()=>settledCalls(round?.history??[]),[round?.history]);
  const myMessages=useMemo(()=>messages.filter(m=>m.sender_id===userId),[messages,userId]);
  const previousCall=round?.topic?myMessages.slice().reverse().map(m=>calls.get(m.body))
    .find(c=>c?.day===round.day-1):undefined;
  const question=round?.topic;
  const posted=useMemo(()=>!!question&&directions.some(d=>{
    const text=callText(question,d);
    return myMessages.some(m=>m.body===text);
  }),[question,myMessages]);
  const dismissSettings=useDismissSoundSettings();
  const interrupt=useCallback(()=>{
    dismissSettings();
    setGuide(null);
    setChatView(view=>view==='expanded'?priorChat.current:view);
  },[dismissSettings]);
  const currentRoomRef=useRef<string|null>(null);
  const userRef=useRef<string|null>(null);
  const chatOpenRef=useRef(true);
  const mutedRef=useRef(false);
  const lastMessageId=useRef(0);
  const [online,setOnline]=useState(navigator.onLine);
  const [restoreFailed,setRestoreFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  const [syncFailed,setSyncFailed]=useState(false);
  useEffect(()=>{
    const update=()=>setOnline(navigator.onLine);
    window.addEventListener('online',update);
    window.addEventListener('offline',update);
    return ()=>{
      window.removeEventListener('online',update);
      window.removeEventListener('offline',update);
    };
  },[]);
  const messagesLoaded=useRef(false);
  const roomRead=useRef(0);

  const loadRoom=useCallback(async(roomId:string,abort?:AbortSignal)=>{
    if(!supabase||currentRoomRef.current!==roomId)return;
    const read=++roomRead.current;
    const info=supabase.from('valoria_rooms').select('id,code,host_id,phase,game_days,created_at,market_revision').eq('id',roomId);
    const seats=supabase.from('valoria_members').select('room_id,user_id,nickname,joined_at').eq('room_id',roomId).order('joined_at',{ascending:true});
    if(abort){info.abortSignal(abort);seats.abortSignal(abort)}
    const [r,m]=await Promise.all([info.maybeSingle(),seats]);
    if(abort?.aborted||read!==roomRead.current||currentRoomRef.current!==roomId)return;
    if(r.error)throw r.error;if(m.error)throw m.error;
    if(!isActiveRoom(r.data)){
      currentRoomRef.current=null;setRoom(null);localStorage.removeItem(storageKey);return;
    }
    // Avoid rebuilding every panel for an unchanged heartbeat.
    const next=r.data as Room,players=(m.data??[]) as Member[];
    setRoom(old=>old?.id===next.id&&old.phase===next.phase&&old.market_revision===next.market_revision&&
      old.host_id===next.host_id&&old.game_days===next.game_days&&old.code===next.code?old:next);
    setMembers(old=>old.length===players.length&&players.every((m,i)=>
      m.user_id===old[i].user_id&&m.nickname===old[i].nickname&&m.room_id===old[i].room_id&&m.joined_at===old[i].joined_at)?old:players);
  },[]);
  const loadMessages=useCallback(async(roomId:string,abort?:AbortSignal,probe=false)=>{
    if(!supabase||currentRoomRef.current!==roomId)return;
    // On an idle fallback poll, check just the newest ID. Real notifications
    // and resumes fetch the full window directly, including missed messages.
    if(probe&&messagesLoaded.current){
      const head=supabase.from('valoria_messages').select('id').eq('room_id',roomId).order('id',{ascending:false}).limit(1);
      if(abort)head.abortSignal(abort);
      const {data,error}=await head;
      if(abort?.aborted||currentRoomRef.current!==roomId)return;
      if(error)throw error;
      if((data?.[0]?.id??0)<=lastMessageId.current)return;
    }
    const history=supabase.from('valoria_messages')
      .select('id,room_id,sender_id,body,created_at,client_nonce')
      .eq('room_id',roomId).order('id',{ascending:false}).limit(100);
    if(abort)history.abortSignal(abort);
    const {data,error:loadError}=await history;
    if(abort?.aborted||currentRoomRef.current!==roomId)return;
    if(loadError)throw loadError;
    const sorted=((data??[]) as ChatMessage[]).reverse();
    const newest=sorted.at(-1)?.id??0;
    if(messagesLoaded.current&&newest<=lastMessageId.current)return;
    if(messagesLoaded.current && !chatOpenRef.current && !mutedRef.current){
      const missed=sorted.filter(m=>m.id>lastMessageId.current&&m.sender_id!==userRef.current).length;
      if(missed){
        setUnread(v=>v+missed);
        signal({sound:'wood',text:missed===1?'New room message':missed+' new room messages'});
      }
    }
    lastMessageId.current=newest;messagesLoaded.current=true;
    setMessages(sorted);
  },[signal]);
  const attachRoom=useCallback(async(id:string)=>{
    setSyncFailed(false);currentRoomRef.current=id;localStorage.setItem(storageKey,id);
    lastMessageId.current=0;messagesLoaded.current=false;setMessages([]);setUnread(0);setError('');
    try{await loadRoom(id)}
    catch(err){
      // Create/join succeeded. Keep the returned ID and retry the read only.
      if(currentRoomRef.current===id){setRoom(null);setMembers([]);setRestoreFailed(true)}
      throw err;
    }
  },[loadRoom]);

  useEffect(()=>{
    if(!multiplayer||!isConfigured)return;
    setConnecting(true);
    // Avoid caching a failed dynamic import when opening a room form offline.
    if(!navigator.onLine||document.hidden){
      return watchPage(()=>setRetry(n=>n+1),()=>{});
    }
    let live=true,unsubscribe=()=>{};
    setRestoreFailed(false);setError('');
    (async()=>{
      try{
        const client=await connect();
        if(!client||!live)return;
        const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{
          if(live&&session){userRef.current=session.user.id;setUserId(session.user.id)}
        });
        unsubscribe=()=>subscription.unsubscribe();
        let {data:{session},error:sessionError}=await client.auth.getSession();
        if(!live)return;
        if(sessionError)throw sessionError;
        if(!session){
          const anon=await client.auth.signInAnonymously();
          if(anon.error)throw anon.error;
          session=anon.data.session;
        }
        if(!live)return;
        if(!session)throw new Error('Unable to start guest session');
        userRef.current=session.user.id;setUserId(session.user.id);
        await client.realtime.setAuth(session.access_token);
        const cached=localStorage.getItem(storageKey);
        if(live&&cached){await attachRoom(cached)}
      }catch(e){
        if(live){
          setRestoreFailed(true);
          setError(supabase?safeError((e as Error).message||'Could not connect'):'Multiplayer could not load. Reload the game when online.');
        }
      }finally{if(live){setBooting(false);setConnecting(false)}}
    })();
    return()=>{live=false;unsubscribe()};
  },[attachRoom,multiplayer,retry]);
  useEffect(()=>{
    if(!restoreFailed||room||!supabase)return;
    let timer=0;
    const retryNow=()=>{
      if(!document.hidden&&navigator.onLine)setRetry(n=>n+1);
    };
    // A saved seat can be read again. Never repeat a create, join or send.
    if(userId&&navigator.onLine&&!document.hidden)timer=window.setTimeout(retryNow,10000);
    const stop=watchPage(retryNow,()=>window.clearTimeout(timer));
    return ()=>{stop();window.clearTimeout(timer)};
  },[restoreFailed,room,userId]);

  useEffect(()=>{
    if(!supabase||!room?.id)return;
    const client=supabase;
    const id=room.id;
    let alive=true,paused=false,subscribed=false,probe=false;
    const canRead=()=>alive&&!paused&&currentRoomRef.current===id&&!document.hidden&&navigator.onLine;
    const failures=new Set<string>();
    function reader(key:string,load:(signal:AbortSignal)=>Promise<void>){
      return queueReads(async signal=>{
        try{await load(signal);if(!signal.aborted)failures.delete(key)}
        catch{if(!signal.aborted)failures.add(key)}
        if(!signal.aborted&&alive&&currentRoomRef.current===id)setSyncFailed(failures.size>0);
      },canRead);
    }
    const syncRoom=reader('room',signal=>loadRoom(id,signal));
    const syncChat=reader('chat',signal=>loadMessages(id,signal,probe));
    let chatTimer=0,poll=0;
    const onMessage=()=>{
      if(!canRead()||chatTimer)return;
      chatTimer=window.setTimeout(()=>{chatTimer=0;probe=false;void syncChat()},200);
    };
    const wake=()=>{
      if(!canRead())return;
      window.clearTimeout(chatTimer);chatTimer=0;probe=false;
      void syncRoom();void syncChat();
    };
    const startPoll=()=>{
      window.clearInterval(poll);
      poll=window.setInterval(()=>{
        if(!canRead())return;
        void syncRoom();
        if(!chatTimer){probe=true;void syncChat()}
      },15000);
    };
    const suspend=()=>{
      paused=true;
      window.clearInterval(poll);window.clearTimeout(chatTimer);chatTimer=0;
      syncRoom.cancel();syncChat.cancel();
    };
    startPoll();
    const stop=watchPage(()=>{paused=false;wake();startPoll()},suspend);
    const channel:RealtimeChannel=client.channel('valoria-room:'+id,{config:{private:true}})
      .on('postgres_changes',{event:'*',schema:'public',table:'valoria_members',filter:`room_id=eq.${id}`},syncRoom)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'valoria_messages',filter:`room_id=eq.${id}`},onMessage)
      .on('postgres_changes',{event:'UPDATE',schema:'public',table:'valoria_rooms',filter:`id=eq.${id}`},syncRoom)
      .subscribe(status=>{
        if(!alive)return;
        setConnection(status);
        if(status==='SUBSCRIBED'){subscribed=true;wake()}
      });
    if(!subscribed)void syncChat();
    return()=>{
      alive=false;stop();suspend();
      void client.removeChannel(channel);
    };
  },[room?.id,loadRoom,loadMessages]);
  useLayoutEffect(()=>{
    chatOpenRef.current=visibleChat==='expanded'||visibleChat==='compact'&&!mapOpen;
    if(chatOpenRef.current)setUnread(0);
  },[visibleChat,mapOpen]);
  useEffect(()=>{mutedRef.current=muted;if(muted)setUnread(0)},[muted]);
  useEffect(()=>{if(room?.phase==='lobby')setChatView('compact')},[room?.phase]);

  const act=async(f:()=>Promise<void>)=>{
    setBusy(true);setError('');
    try{await f()}catch(e){setError(safeError((e as Error)?.message??'Request failed'))}
    finally{setBusy(false)}
  };
  const create=()=>void act(async()=>{
    if(!validNickname(nickname))throw new Error('Choose a nickname: 2–24 letters, numbers or simple punctuation');
    if(!supabase)throw new Error('Connect Supabase first');
    const {data,error:rpcError}=await supabase.rpc('valoria_create_room',{p_nickname:nickname.trim(),p_days:days});
    if(rpcError)throw rpcError;
    if(!data)throw new Error('Cannot enter. Check the code, available seats and nickname.');
    localStorage.setItem('valoria:nickname',nickname.trim());
    await attachRoom(data as string);
  });
  const join=()=>void act(async()=>{
    if(!validNickname(nickname))throw new Error('Choose a nickname: 2–24 letters, numbers or simple punctuation');
    if(!validCode(roomCode,legacy))throw new Error(legacy?'Enter all 10 characters':'Enter exactly four digits');
    if(!supabase)throw new Error('Connect Supabase first');
    const {data,error:rpcError}=await supabase.rpc('valoria_join_room',{p_code:roomCode,p_nickname:nickname.trim()});
    if(rpcError)throw rpcError;
    if(!data)throw new Error('Cannot enter. Check the code, available seats and nickname.');
    localStorage.setItem('valoria:nickname',nickname.trim());
    await attachRoom(data as string);
  });
  const leave=()=>void act(async()=>{
    if(!supabase||!room)return;
    if(room.phase!=='lobby')throw new Error('Active game rooms are saved; reconnect rather than leaving');
    const {error:rpcError}=await supabase.rpc('valoria_leave_room',{p_room:room.id});
    if(rpcError)throw rpcError;
    currentRoomRef.current=null;localStorage.removeItem(storageKey);setRoom(null);setMessages([]);setMembers([]);setConnection('Disconnected');
  });
  const start=()=>void act(async()=>{
    if(!supabase||!room)return;
    const {error:rpcError}=await supabase.rpc('valoria_start_room',{p_room:room.id});
    if(rpcError)throw rpcError;
    await loadRoom(room.id);
  });
  const send=async(body:string,nonce:string)=>{
    if(!supabase||!room)throw new Error('Not in a room');
    const {error:rpcError}=await supabase.rpc('valoria_send_message',{p_room:room.id,p_body:body,p_nonce:nonce});
    if(rpcError)throw rpcError;
    await loadMessages(room.id);
  };
  const canStart=room?.host_id===userId && members.length>=2;
  const isHost=room?.host_id===userId;
  const myName=members.find(x=>x.user_id===userId)?.nickname??nickname;
  const roomTitle=room?.phase==='lobby'?'The Merchant’s Inn':'The Kingdom of Valoria';
  const previous=useRef<{id:string;phase:string;count:number}|null>(null);
  // Release lobby dialogs before the exchange checks whether to open the map.
  useLayoutEffect(()=>{
    const old=previous.current;
    previous.current=room?{id:room.id,phase:room.phase,count:members.length}:null;
    if(!room||old?.id!==room.id||old.phase!=='lobby')return;
    if(room.phase==='in_game'){
      interrupt()
      // The phone already shows the day. A toast would cover the order ticket.
      signal({sound:'bell',text:narrowGame?null:'The market is open · Day 1'})
    }
    else if(room.phase==='lobby'&&members.length>old.count)signal({sound:'wood',text:'A merchant joined the lobby'});
  },[room?.id,room?.phase,members.length,signal,interrupt,narrowGame]);
  const connected=online&&!syncFailed&&connection==='SUBSCRIBED';
  const playerCount=members.length;
  const headerActions=<div className="top-actions">
      {room&&<span className="connection" title={online?'Realtime connection · '+connection:'Offline'}>{connected?<Wifi size={15}/>:<WifiOff size={15}/>}<span>{!online?'Offline':connected?'Connected':'Syncing'}</span></span>}
      {room&&<button className="icon-button pocket-chat" aria-label="Show room conversation" aria-haspopup="dialog" onClick={expandChat}>
        <MessageCircle size={18}/>{room.phase==='lobby'&&<span className="chat-label">Chat</span>}{unread>0&&<span className="unread-bubble">{Math.min(unread,99)}</span>}</button>}
      <SoundButton round={round}/>
      <button className="icon-button" aria-label="Toggle light or dark theme" onClick={()=>setDark(!dark)} title="Change theme">{dark?<Sun size={19}/>:<Moon size={19}/>}</button>
      <button className="icon-button" onClick={()=>setGuide('rules')} aria-label="Help and controls" title="Help"><BookOpen size={19}/></button>
    </div>;
  const lastFinish=!room&&userId?recent(userId)[0]:null;
  const visibleNames=useMemo(()=>new Map(members.map(m=>[m.user_id,m.nickname])),[members]);

  const title=!room&&!entering&&!booting;
  // The painted menu already includes its type. A slow font host must never
  // block the first frame, practice or a restored game.
  useEffect(()=>{
    if((title&&!guide)||document.getElementById('valoria-faces'))return;
    const faces=document.createElement('link');
    faces.id='valoria-faces';faces.rel='stylesheet';
    faces.href='https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500;600;700;800&family=Crimson+Text:wght@400;600;700&display=swap';
    document.head.append(faces);
  },[title,guide]);
  return <div className={'app-shell '+(room?'inside'+(dialogChat?' dialog-chat':'')+(room.phase==='lobby'?' at-inn':''):title?'arrival at-title':'arrival at-inn')}>
    {!booting&&<div className="stars" aria-hidden="true"/>}
    <header className="header">
      <div className="brand" role="banner"><span className="brand-mark"><Ship aria-hidden/></span><span className="brand-word">VALORIA</span><span className="brand-sub">MERCHANTS OF THE KINGDOM</span></div>
      <span className="header-center">{room?roomTitle:''}</span>
      {headerActions}
    </header>
    {!online?<div className="sync-banner" role="status"><WifiOff size={17}/>Offline · Reconnecting when your connection returns. Live timers continue.</div>:
      restoreFailed&&!room?<div className="sync-banner" role="alert">Couldn’t restore your session. {error}
        {supabase?<button onClick={()=>setRetry(n=>n+1)}>Retry connection</button>:
          <button onClick={()=>window.location.reload()}>Reload game</button>}</div>:
      room&&syncFailed?<div className="sync-banner" role="status">Room updates delayed. Retrying automatically.</div>:null}
    {error&&!restoreFailed&&<div className="error-banner" role="alert"><Shield size={16}/><span>{error}</span><button onClick={()=>setError('')} aria-label="Dismiss error"><X size={16}/></button></div>}
    {guide&&<Guide round={round} initial={guide} close={closeGuide} live={room?.phase==='in_game'}/>}
    {!isConfigured&&<div className="setup-banner" role="status"><Shield size={18}/> Supabase is not configured. Add the public URL and publishable key to <code>.env</code> to activate rooms and chat. No live multiplayer connection is available in this preview.</div>}
    {booting?<main className="center-stage"><div className="crest-large">✦</div><h1>Opening the kingdom gates…</h1><p>Preparing your guest identity.</p></main>:
      title?<TitleScreen dark={dark} toggle={()=>setDark(!dark)} guide={practice}
        enter={mode=>{requestMultiplayer(true);setCreateMode(mode);setEntering(true);if(!restoreFailed)setError('')}}
        resume={lastFinish&&!busy&&!connecting&&!restoreFailed&&online?()=>void act(()=>attachRoom(lastFinish.id)):undefined}/>:
      !room?<main className="entry-layout" onKeyDown={event=>{
        if(event.key==='Escape'&&!busy){setEntering(false);setError('')}
      }}>
        <form className="parchment entry-panel" onSubmit={event=>{
          event.preventDefault()
          if(!online||restoreFailed||connecting||busy||!userId||!isConfigured)return
          if(createMode)create()
          else if(validCode(roomCode,legacy))join()
        }}>
          <button type="button" className="inn-back" disabled={busy} onClick={()=>{setEntering(false);setError('')}}>‹ Main menu</button>
          <div className="inn-mark" aria-hidden><span/><Crown size={24}/><span/></div>
          <h2>The Merchant’s Inn</h2>
          <div className="tab-line">{[true,false].map(mode=>
            <button type="button" key={String(mode)} aria-pressed={createMode===mode}
              className={createMode===mode?'selected':''} disabled={busy}
              onClick={()=>{setCreateMode(mode);setError('')}}>{mode?'Create room':'Join room'}</button>)}</div>
          <div className="inn-name">
            <label className="field-label" htmlFor="nickname">Your merchant name</label>
            <input autoFocus={!matchMedia('(pointer: coarse)').matches} id="nickname" maxLength={24}
              autoComplete="nickname" enterKeyHint={createMode?'go':'next'} placeholder="e.g. The Golden Fox"
              value={nickname} onChange={e=>setNickname(e.target.value)}
              onKeyDown={event=>{
                if(!createMode&&event.key==='Enter'&&!event.nativeEvent.isComposing){
                  event.preventDefault()
                  document.getElementById('invite')?.focus()
                }
              }}/>
          </div>
          {createMode?<fieldset className="campaigns">
            <legend className="field-label">Campaign length</legend>
            <div>{([10,15,30] as const).map((length,i)=>
              <label key={length}>
                <input type="radio" name="days" value={length} checked={days===length} onChange={()=>setDays(length)}/>
                <span><b>{length} days</b>{['Short','Standard','Grand'][i]}</span>
              </label>)}</div>
            <p aria-live="polite">{playTime(days)} at 1–2 min/day. {days===10?'Good for your first game.':days===15?'More time to grow.':'Upkeep every fifth morning.'}</p>
          </fieldset>:
          <div className="inn-code">
            <label className="field-label" htmlFor="invite">{legacy?'Older invitation':'Four-digit room code'}</label>
            <input id="invite" type="text" enterKeyHint="go" inputMode={legacy?'text':'numeric'} autoComplete="off"
              value={roomCode} onChange={e=>{
                const value=e.target.value.trim().toUpperCase();
                if(/^[A-F0-9]{10}$/.test(value)){setLegacy(true);setRoomCode(value)}
                else if(!legacy&&/^\d(?:[ -]?\d){3}$/.test(value))setRoomCode(value.replace(/[ -]/g,''))
                else if((legacy?/^[A-F0-9]{0,10}$/:/^[0-9]{0,4}$/).test(value))setRoomCode(value)
              }} placeholder={legacy?'A1B2C3D4E5':'0427'} autoCapitalize="characters" spellCheck={false}/>
            <button type="button" className="switch-code" onClick={()=>{setLegacy(!legacy);setRoomCode('');setError('')}}>{legacy?'Use a four-digit code':'Have a 10-character code?'}</button>
          </div>}
          <button type="submit" disabled={!online||restoreFailed||connecting||busy||!userId||!isConfigured||(!createMode&&!validCode(roomCode,legacy))} className="primary-action full">
            {connecting&&isConfigured?'Connecting…':busy?'Opening the gates…':createMode?'Create a Private Room':'Enter the Room'}<ArrowRight size={18}/></button>
          <div className="inn-return">
            {lastFinish&&!connecting&&!restoreFailed&&online&&<button type="button" className="last-finish" disabled={busy}
              onClick={()=>void act(()=>attachRoom(lastFinish.id))}>View last results &amp; rematch</button>}
            <div className="security-note"><Shield size={15}/>Guest · Return in this browser.</div>
          </div>
        </form>
      </main>:
      <main className={`room-layout ${room.phase==='lobby'?'is-lobby':'is-game'}`}>
        <section className="game-main">
          {room.phase==='lobby'?<>
            <div className="section-strap"><span>Private lobby</span><span>{room.game_days} days · {playerCount}/4 seats filled</span></div>
            <div className="room-heading"><div><span className="kicker">WELCOME, {myName.toUpperCase()}</span><h1>The Merchant’s Inn</h1><p>{playerCount<2?'Invite at least one more merchant to begin.':isHost?'Start once everyone has joined.':'The host will start the game.'}</p></div><button className="tutorial-link" onClick={practice}><BookOpen size={17}/> Learn to play</button></div>
            <div className="lobby-columns" data-guide="Lobby">
              <section className="parchment room-card"><div className="card-title"><Users size={19}/> <h2>The Merchant Council</h2><span className="pill">{playerCount} / 4</span></div>
                <div className="player-list">{members.map((m,i)=><div className="player-entry" key={m.user_id}><span className={`avatar avatar-${i}`} aria-hidden="true">{['I','II','III','IV'][i]}</span><div className="player-descriptor"><strong>{m.nickname}</strong><small>{m.user_id===userId&&'You · '}{m.user_id===room.host_id?'Guild master':m.user_id===userId?'Merchant':'Fellow merchant'}</small></div>{m.user_id===room.host_id?<Crown size={17} className="gold"/>:<Check size={16}/>}</div>)}{Array.from({length:Math.max(0,4-playerCount)}).map((_,i)=><div className="waiting-player" key={i}><span className="waiting-avatar">+</span><span>Awaiting a merchant…</span></div>)}</div>
              </section>
              <section className="parchment invite-card"><div className="card-title"><Shield size={19}/><h2>Room Charter</h2></div><span className="field-label">INVITATION CODE</span>
                <div className="inn-invitation"><strong>Private code</strong><span>{room.game_days} days · {playTime(room.game_days)}</span></div>
                <Invitation key={room.code} code={room.code}/><div className="charter-line"><span>Campaign</span><strong>{room.game_days} days · {playTime(room.game_days)}</strong></div><div className="charter-line"><span>Participation</span><strong>{playerCount} of 4 merchants</strong></div><div className="charter-line"><span>Room privacy</span><strong>Invitation only</strong></div><div className="charter-actions">{isHost?<button disabled={!online||busy||!canStart} className="primary-action" onClick={start}>{busy?'Opening…':'Begin the Journey'}<ArrowRight size={16} aria-hidden/></button>:<div className="muted waiting-text">Waiting for the guild master to begin…</div>}<button disabled={!online||busy} className="text-action" onClick={leave}><LogOut size={15}/> Leave the Inn</button></div></section>
            </div>
          </>:
          <Suspense fallback={<p role="status">Opening the exchange…</p>}>
          <Market pocket={narrowGame} seats={members.map(m=>m.nickname)} chat={expandChat} online={online} key={room.id+':'+room.code+':'+userId} enter={attachRoom} practice={practice}
            onTimed={interrupt} onRound={publishRound} onMap={setMapOpen} unread={unread}
            previousCall={previousCall} posted={posted} room={room} userId={userId!} home={()=>{
            currentRoomRef.current=null;localStorage.removeItem(storageKey);setRoom(null);
            setMessages([]);setMembers([]);setConnection('Disconnected');setUnread(0)
          }}/>
          </Suspense>}
        </section>
        <ChatPanel key={room.id+':'+userId} round={round} calls={calls} posted={posted} online={online} view={visibleChat} room={room} myId={userId!} names={visibleNames} messages={messages} onSend={send} onExpand={expandChat} onCompact={dialogChat&&room.phase==='lobby'?undefined:()=>setChatView('compact')} onCancel={()=>setChatView(priorChat.current)} onClose={event=>{chatOpener.current??=event.currentTarget;setChatView('closed')}} muted={muted} onMute={()=>setMuted(v=>!v)}/>
        {!dialogChat&&chatView==='closed'&&<button className="floating-chat" onClick={event=>{chatOpener.current=event.currentTarget;setChatView('compact')}} aria-label={`Open room chat${unread?' '+unread+' unread messages':''}`}><MessageCircle size={22}/>{unread>0&&<span className="unread-bubble">{Math.min(unread,99)}</span>}</button>}
      </main>}
    <footer className="footer"><span>✦ THE GUILD OF VALORIA ✦</span><span className="footer-controls">{room?<><span>{room.phase==='lobby'?'THE INN · '+room.code:'THE REALM'}</span><button className="footer-chat" aria-haspopup="dialog" onClick={expandChat}><MessageCircle size={15}/> Chat{unread?` (${unread})`:''}</button></>:<span>MERCHANTS OF THE KINGDOM</span>}</span></footer>
  </div>;
}

interface ChatProps {round:Round|null;calls:Map<string,Call>;posted:boolean;online:boolean;room:Room; myId:string;names:Map<string,string>;messages:ChatMessage[];view:ChatView;onSend:(body:string,nonce:string)=>Promise<void>;onExpand:React.MouseEventHandler<HTMLButtonElement>;onCompact?:()=>void;onCancel:()=>void;onClose:React.MouseEventHandler<HTMLButtonElement>;muted:boolean;onMute:()=>void}
function ChatPanel({round,calls,posted,online,room,myId,names,messages,view,onSend,onExpand,onCompact,onCancel,onClose,muted,onMute}:ChatProps){
  const [restored]=useState(()=>readChatDraft(room.id,myId));
  const [draft,setDraft]=useState(restored.text);
  const [template,setTemplate]=useState<{day:number;body:string;offer:Proposal|null}|null>(null);
  const [proposal,setProposal]=useState<Proposal|null>(null);
  const {replies,debates}=useMemo(()=>conversation(round,messages,names,myId,calls),[round,messages,names,myId,calls]);
  const offer=proposal&&proposal.day===round?.topic?.day?proposal:null;
  useEffect(()=>setProposal(null),[round?.topic?.day]);
  // An untouched suggestion belongs to one trading day. Never discard typed text.
  const expired=!!template&&draft===template.body&&template.day!==round?.topic?.day;
  function suggest(body:string){
    setProposal(null);
    setTemplate(body&&round?.topic?{day:round.day,body,offer}:null);
    setDraft(body);
    setSendError('');
  }
  const [sending,setSending]=useState(false);
  const [sendError,setSendError]=useState('');
  const logRef=useRef<HTMLDivElement|null>(null);
  const following=useRef(true);
  const scrollPosition=useRef(0);
  const logSize=useRef({width:0,height:0});
  const dialog=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const modal=dialog.current;
    if(!modal)return;
    modal.showModal();
    return ()=>modal.close();
  },[view]);
  useLayoutEffect(()=>{
    const log=logRef.current;
    if(!log)return;
    if(!following.current)log.scrollTop=scrollPosition.current;
    // Rotation and the on-screen keyboard can resize the log without a new message.
    const resize=new ResizeObserver(()=>{
      logSize.current={width:log.clientWidth,height:log.clientHeight};
      if(following.current)log.scrollTop=log.scrollHeight;
    });
    resize.observe(log);
    return ()=>resize.disconnect();
  },[view]);
  const retry=useRef(restored.pending);
  const typed=useRef('');
  useLayoutEffect(()=>{
    typed.current=template?'':draft;
    if(document.hidden)saveChatDraft(room.id,myId,typed.current,retry.current);
  },[draft,template,room.id,myId]);
  useLayoutEffect(()=>{
    // Save on suspension, never on each keystroke. A normal return keeps React
    // state, while a discarded tab can recover the draft and original send ID.
    const save=()=>saveChatDraft(room.id,myId,typed.current,retry.current);
    const clear=()=>saveChatDraft(room.id,myId,'',null);
    const visibility=()=>document.hidden?save():clear();
    visibility();
    window.addEventListener('pagehide',save);
    document.addEventListener('visibilitychange',visibility);
    return ()=>{
      window.removeEventListener('pagehide',save);
      document.removeEventListener('visibilitychange',visibility);
      clear();
    };
  },[room.id,myId]);
  const latest=messages.at(-1);
  useLayoutEffect(()=>{
    const log=logRef.current;
    if(!log){following.current=true;return}
    if(following.current||latest?.sender_id===myId)log.scrollTop=log.scrollHeight;
  },[latest?.id,view,myId]);
  useLayoutEffect(()=>{
    const log=logRef.current;
    if(log&&following.current)log.scrollTop=log.scrollHeight;
  },[round?.day,round?.phase,posted,!!draft,!!offer]);
  // A send can reach the room even when its response is lost.
  useEffect(()=>{
    const pending=retry.current;
    if(!pending||!messages.some(m=>m.sender_id===myId&&m.client_nonce===pending.nonce))return;
    retry.current=null;
    setSendError('');
    setDraft(current=>current.trim()===pending.body?'':current);
  },[messages,myId]);
  const submit=async()=>{
    const message=draft.trim();if(!online||!message||sending||expired)return;
    setSending(true);setSendError('');
    if(retry.current?.body!==message)retry.current={body:message,nonce:crypto.randomUUID()};
    try{
      await onSend(message,retry.current.nonce);
      retry.current=null;
      setDraft(current=>current===draft?'':current);
    }
    catch(e){if(retry.current)setSendError(safeError((e as Error).message))}
    finally{setSending(false)}
  };
  if(view==='closed')return null;
  const canOffer=!draft&&!sending&&!offer;
  const topic=round?.topic;
  const panel='chat-panel '+(room.phase==='lobby'?'chat-lobby':'chat-game');
  const content=<>
    <div className="chat-header"><div className="chat-header-title"><MessageCircle size={20}/><div><strong>Room Chat</strong><small>THE GUILD'S CONVERSATION</small></div></div><div className="chat-tools"><button onClick={onMute} title={muted?'Unmute chat indicators':'Mute chat indicators'} aria-label={muted?'Unmute chat':'Mute chat'}>{muted?<BellOff size={18}/>:<Bell size={18}/>}</button>
      {!onCompact?<button onClick={onCancel} aria-label="Close chat"><X size={19}/></button>:
        <button className="chat-expand" aria-haspopup={view==='expanded'?undefined:'dialog'} onClick={view==='expanded'?onCompact:onExpand} title={view==='expanded'?'Compact chat':'Expand chat'} aria-label={view==='expanded'?'Compact chat':'Expand chat'}>{view==='expanded'?<ChevronDown size={19}/>:<Expand size={16}/>}</button>}
      {room.phase!=='lobby'&&<button onClick={onClose} aria-label="Close chat"><X size={18}/></button>}</div></div>
    {round?<RoundLine round={round} expanded={view==='expanded'} back={onCancel}
      haggle={canOffer&&topic?()=>setProposal({...topic,side:'buy'}):undefined}/>:
      <div className="chat-rule"><span>✦</span> ONE CONVERSATION THROUGHOUT THE MATCH <span>✦</span></div>}
    <div className="messages" ref={logRef} onScroll={e=>{
      const log=e.currentTarget;
      // The browser can scroll to an anchor before the resize callback runs.
      if(following.current&&(logSize.current.width!==log.clientWidth||logSize.current.height!==log.clientHeight))return;
      scrollPosition.current=log.scrollTop;
      following.current=log.scrollHeight-log.scrollTop-log.clientHeight<48;
    }} tabIndex={0} aria-label="Room messages" role="log" aria-live="polite" aria-relevant="additions text">
      {messages.length===0?<div className="chat-empty"><span>❦</span><h3>The tavern awaits its first tale.</h3><p>Greet your fellow merchants.</p></div>:<>
        {messages.length===100&&<p className="history-note">Showing the newest 100 messages; older history remains saved.</p>}
        {messages.map((msg,i)=>{
          const mine=msg.sender_id===myId,call=calls.get(msg.body);
          const reply=replies.get(msg.id),debate=debates.get(msg.id);
          return <div className={`chat-message ${mine?'mine':''}`} key={msg.id}>
            <div className={`chat-avatar chat-avatar-${i%4}`}>{mine?'✦':names.get(msg.sender_id)?.[0]?.toUpperCase()??'?'}</div>
            <div className="chat-message-content">
              <div className="message-meta"><strong>{mine?'You':names.get(msg.sender_id)??'Former merchant'}</strong>
                <time dateTime={msg.created_at}>{new Date(msg.created_at).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'})}</time>
              </div>
              <p>{msg.body}</p>
              {call&&<CallClose call={call}/>}
              {debate&&<RivalCalls group={debate} names={names} me={myId}/>}
              {reply&&<button className="counter-price" disabled={!canOffer} onClick={()=>setProposal(reply)}>Counter offer</button>}
            </div>
          </div>
        })}</>}
    </div>
    {offer&&round?.quotes?<Bargain offer={offer} quotes={round.quotes} change={setProposal} edit={suggest}/>:
    <form className="chat-compose" onSubmit={e=>{e.preventDefault();void submit()}}>
      {round&&<CallChoices round={round} posted={posted} draft={draft} edit={suggest} sending={sending}
        offer={template?.body===draft?template.offer:null} expired={expired}/>}
      <div className="compose-line"><input value={draft} onChange={e=>{setTemplate(null);setDraft(e.target.value.slice(0,limit))}} aria-label="Chat message" placeholder="Speak to the guild…" maxLength={limit} autoComplete="off"/><button type="submit" disabled={!online||sending||expired||!draft.trim()} className="send-button" aria-label="Send chat message"><Send size={17}/></button></div><div className="compose-hint"><span>{sendError?<span className="chat-error" role="alert">{sendError}</span>:"Messages are visible only to room members"}</span><span>{draft.length}/{limit}</span></div></form>
    }
  </>;
  return view==='expanded'
    ? <dialog ref={dialog} className={panel+' expanded'} aria-label="Room chat"
        onCancel={event=>{event.preventDefault();onCancel()}}>{content}</dialog>
    : <aside className={panel} aria-label="Room chat">{content}</aside>;
}
