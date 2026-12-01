import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadMobile } from './helpers/loadMobile.mjs';
const owner='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';
const {createOfferDraftRepository,emptyOfferDraft}=await loadMobile('src/services/professionalDrafts.ts',{'@react-native-async-storage/async-storage':`export default{};`});
const {professionalFinancials,quoteBreakdown}=await loadMobile('src/services/professionalFinance.ts');
const {historyItems,historySections}=await loadMobile('src/hooks/useHistory.ts',{'../offline/useQuoteReads':`export const useQuoteReads=()=>{throw Error('No real reads')};`});
test('offer drafts survive repository reopening and stay separate for each account and request',async()=>{
 const data=new Map(),storage={getItem:async k=>data.get(k)||null,setItem:async(k,v)=>{data.set(k,v)},removeItem:async k=>data.delete(k)};const drafts=createOfferDraftRepository(storage),draft={...emptyOfferDraft(),message:'Alcance pendiente',priced:true,price_ars:'1500'};
 await drafts.save(owner,id,draft);assert.deepEqual(await createOfferDraftRepository(storage).read(owner,id),draft);assert.equal(await drafts.read(other,id),null);assert.equal(await drafts.read(owner,other),null);await drafts.remove(other,id);assert.deepEqual(await drafts.read(owner,id),draft);
});
test('unreadable or mismatched stored drafts cannot overwrite another pending proposal',async()=>{
 let written=0;const drafts=createOfferDraftRepository({getItem:async()=>JSON.stringify({owner:other,request:id,draft:emptyOfferDraft()}),setItem:async()=>{written++},removeItem:async()=>{}});await assert.rejects(drafts.read(owner,id));await assert.rejects(drafts.save(owner,id,{...emptyOfferDraft(),message:'x'.repeat(1501)}));assert.equal(written,0);
});
test('approved estimates are separate from actual dated partial receipts; historical balances get no invented month',()=>{
 const quote={id,user_id:owner,status:'approved',created_at:'2026-01-01T12:00:00Z',total_amount:200,paid_amount:100},cash={quotes:[quote],receipts:[{id:'r1',quote_id:id,amount:40,received_on:'2026-10-01'},{id:'r2',quote_id:id,amount:20,received_on:'2026-11-24'}]};
 const value=professionalFinancials([quote],cash,new Date(2026,10,24,12));assert.equal(value.approvedAmount,200);assert.equal(value.paidAmount,20);assert.equal(value.undated,40);assert.equal(value.totalAmount,200);
 assert.equal(professionalFinancials([quote],null).paidAmount,null);
});
test('unknown values stay unknown and contradictory collected balances reject the summary',()=>{
 const row={id,user_id:owner,status:'approved',created_at:'2026-11-24T12:00:00Z',total_amount:null};assert.equal(professionalFinancials([row],null).approvedAmount,null);
 assert.throws(()=>professionalFinancials([],{quotes:[{id,total_amount:10,paid_amount:1}],receipts:[{id:'r',quote_id:id,amount:5,received_on:'2026-11-24'}]}),/acumulado/);
});
test('history keeps unconfirmed closure dates unknown and does not confuse collected with completed work',()=>{
 const rows=[{id,user_id:owner,status:'completed',created_at:'2026-01-01',total_amount:null},{id:other,user_id:owner,status:'paid',created_at:'2026-01-02',total_amount:100}];const items=historyItems(rows);assert.equal(items.length,1);assert.equal(items[0].history_date,'');const [section]=historySections(items);assert.match(section.title,/Sin fecha/);assert.equal(section.totalAmount,null);
});

test('quote detail preserves the stored agreed total and never manufactures totals for missing item prices',()=>{
 const value=quoteBreakdown({total_amount:155,discount_percent:10,tax_rate:0.21,quote_items:[{unit_price:100,quantity:2}]});assert.equal(value.subtotal,200);assert.equal(value.discountAmount,20);assert.equal(value.tax,37.8);assert.equal(value.total,155);
 const missing=quoteBreakdown({total_amount:null,quote_items:[{unit_price:null,quantity:2}]});assert.equal(missing.subtotal,null);assert.equal(missing.total,null);assert.equal(missing.tax,null);
});

test('approved work stays in the active estimate when scheduled or in progress, without implying collection',()=>{
 const quotes=['approved','scheduled','in_progress'].map((status,index)=>({id:String(index),status,total_amount:100,created_at:'2026-11-24'}));const value=professionalFinancials(quotes,null);assert.equal(value.approvedAmount,300);assert.equal(value.totalAmount,300);assert.equal(value.paidAmount,null);
});
