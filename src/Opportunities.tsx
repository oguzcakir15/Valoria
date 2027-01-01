import {Crown,ChevronRight} from 'lucide-react'
import type {Sheet} from './Market'
import type {bidExample} from './contractPlan'
import type {guildEstimate} from './finish'
import {goods,money,Change} from './marketInfo'
import {Ware} from './Catalogue'

type Example=NonNullable<ReturnType<typeof bidExample>>
type Guild=ReturnType<typeof guildEstimate>
type Props={s:Sheet;example:Example|null;guild:Guild;buying:boolean;review:()=>void}

// Opening a comparison never edits a quote. A saved bid or a delivery
// already in progress takes priority over another example.
export function StandingOptions({s,example,guild,buying,review}:Props){
  const bonus=buying?0:guild?.bonus??0
  const tender=s.contracts.find(t=>t.status==='open')
  const active=s.contracts.find(t=>t.mine&&t.status==='active')
  const missing=active?active.qty-s.stock[active.good-1]:0
  return <>
    {active?<button className="standing-job" onClick={review}>
      <Ware id={active.good}/>
      <span><b>Your delivery · {active.qty} {goods[active.good-1]}</b>
        <span>Due {active.due===s.day?'today':'Day '+active.due} · {missing>0?missing+' missing':'Stock ready'}</span>
      </span><ChevronRight aria-hidden size={18}/>
    </button>:example&&tender&&<button className="standing-job" onClick={review}>
      <Ware id={tender.good}/>
      <span><b>Compare a bid · {tender.qty} {goods[tender.good-1]}</b>
        <span>{bonus?<>{example.gain===bonus?'Even':money(Math.abs(example.gain-bonus))+(example.gain>bonus?' ahead':' behind')} vs your Guild estimate</>:
          <>Possible gain {money(example.gain)} at today’s prices</>}</span>
      </span><ChevronRight aria-hidden size={18}/>
    </button>}
    {guild&&<details className="ledger-notes guild-estimate">
      <summary>Guild estimate · {money(guild.bonus)}{buying?' without purchase':''}</summary>
      <p>Private estimate at today’s prices. The final sale uses independent prices and may change your bonus.</p>
      <dl>
        <div><dt>Sales after fees</dt><dd>{money(guild.sales)}</dd></div>
        <div><dt>Stock at current prices</dt><dd>{money(guild.stock)}</dd></div>
        <div><dt>Purchases, fees &amp; auctions</dt><dd>{guild.spent?'−':''}{money(guild.spent)}</dd></div>
        <div><dt>Trading profit</dt><dd><Change value={guild.profit}/></dd></div>
      </dl>
      <p>The Guild matches profit up to {money(s.guild!.cap)} or your net sales, whichever is lower.
        {' '}{!guild.sales&&'You need a filled sale. '}Buying a business or winning a contract ends your eligibility.</p>
    </details>}
  </>
}

type QuoteProps={example:Example;guild:Guild;use:()=>void;selected:boolean;locked:boolean}
export function QuoteExample({example:e,guild,use,selected,locked}:QuoteProps){
  const bonus=guild?.bonus??0
  return <section className="bid-example" aria-label="Compare delivery costs">
    <h4><Crown size={17} aria-hidden/> A lower bid · {money(e.quote)}</h4>
    <p>{bonus>0?<>After giving up an estimated <b>{money(bonus)}</b> Guild bonus</>:'If you win and deliver'}</p>
    <p className="bid-line">At today’s prices <Change value={e.gain-bonus}/></p>
    {!!e.missing&&<p className="bid-line"><span>Buying {e.missing} at {money(e.higher)} each</span><Change value={e.cushion-bonus}/></p>}
    <p>{e.missing?'Assumes full fills and delivery. ':''}Owned goods count at today’s price. You can lose the bid or miss delivery.</p>
    {guild&&!bonus&&<p className="bid-guild">Winning ends Guild eligibility.</p>}
    <button disabled={locked||selected} onClick={use} type="button">{selected?'In quote field':'Try '+money(e.quote)+' in quote field'}</button>
  </section>
}
