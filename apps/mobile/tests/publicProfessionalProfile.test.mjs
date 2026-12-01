import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { loadMobile } from './helpers/loadMobile.mjs';
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const owner='11111111-1111-4111-8111-111111111111';
const rn=`const f=()=>globalThis.__publicProfessional;export const View='View',Text='Text',TouchableOpacity='Button',ScrollView='ScrollView',ActivityIndicator='Spinner',Image='Image',RefreshControl='Refresh';export const Platform={OS:'android',select:x=>x.android||x.default},StyleSheet={create:x=>x},Share={share:async x=>f().shares.push(x)},Linking={openURL:async x=>f().links.push(x)};`;
const navigation=`import React from'react';export const useFocusEffect=callback=>React.useEffect(callback,[callback]);`;
const common={'react-native':rn,'@expo/vector-icons':`export const Ionicons='Icon';`,'@react-navigation/native':navigation,'../../components/molecules/ScreenHeader':`export const ScreenHeader='Header';`,'../molecules/ScreenHeader':`export const ScreenHeader='Header';`};
const {default:OwnerPreview}=await loadMobile('src/screens/flow/TechnicianPublicProfileScreen.tsx',{
  ...common,'../../components/organisms/PublicTechnicianProfileView':`export default 'PublicView';`,
  '../../projects/ProjectSession':`export const useProjectOwner=()=> '${owner}';`,
  '../../lib/supabase':`const f=()=>globalThis.__publicProfessional;export const supabase={auth:{getUser:async()=>({data:{user:{id:f().user}},error:null})},from:()=>{const q={select:()=>q,eq:(_,id)=>{if(id!=='${owner}')throw Error('wrong owner');return q},maybeSingle:async()=>{if(f().read)await f().read;return{data:f().profile,error:f().error}}};return q}};`,
});
const {default:PublicView}=await loadMobile('src/components/organisms/PublicTechnicianProfileView.tsx',{
  ...common,'../../utils/config':`export const getPublicTechnicianProfileUrl=id=>'https://urbanfix.example.invalid/tecnico/'+id;`,
  '../../api/client':`const f=()=>globalThis.__publicProfessional;export const fetchClientTechnicianProfile=async id=>{f().fetches.push(id);return f().fetchProfile(id)},fetchTechnicianProfileLikes=async id=>({likesCount:0,liked:false}),toggleTechnicianProfileLike=async id=>{f().likes.push(id);return{likesCount:1,liked:true}};`,
});
function fixture(){
  const f=globalThis.__publicProfessional={user:owner,fetches:[],likes:[],links:[],shares:[],profile:{id:owner,full_name:'Persona QA',business_name:'Taller QA',phone:'123456789',city:'Salta',specialties:'Plomería',company_address:'SECRET ADDRESS',bank_alias:'SECRET BANK',tax_id:'SECRET DOCUMENT',internal_notes:'SECRET INTERNAL',service_lat:-24.7,service_lng:-65.4,profile_published:false,access_granted:false}};
  f.fetchProfile=async id=>({technician:{id,name:'Publicado '+id,business_name:'Publicado '+id,city:'Salta',specialty:'Plomería',phone:'123456789',work_photo_urls:[],instagram_profile_url:'https://instagram.com.evil.invalid/test'}});
  return f;
}
const render=async(Component,props={})=>{let tree;await act(async()=>{tree=create(React.createElement(Component,props))});return tree};
const close=async tree=>{await act(async()=>tree.unmount())};
const props=(id=owner)=>({technicianId:id,headerTitle:'Perfil',headerSubtitle:'Vista'});
const button=(tree,label)=>tree.root.findAllByType('Button').find(n=>String(n.props.accessibilityLabel||'').includes(label)||n.findAllByType('Text').some(t=>String(t.props.children).includes(label)));
const visibleText=tree=>tree.root.findAllByType('Text').flatMap(node=>[node.props.children].flat(Infinity)).filter(value=>typeof value==='string'||typeof value==='number').join(' ');
after(()=>{delete globalThis.__publicProfessional});

test('an unpublished owner preview projects only commercial data and disables public sharing',async()=>{
  const f=fixture(),tree=await render(OwnerPreview);
  try{const p=tree.root.findByType('PublicView').props;assert.equal(p.privatePreview,true);assert.equal(p.shareProfileId,'');assert.match(p.headerSubtitle,/privada/);assert.doesNotMatch(JSON.stringify(p.technicianFallback),/SECRET/);assert.equal(p.technicianFallback.lat,null);}
  finally{await close(tree)}
});
test('only a profile with both publication and approval uses the public endpoint without a private fallback',async()=>{
  for(const approved of [false,true]){
    const f=fixture();f.profile.profile_published=true;f.profile.access_granted=approved;const tree=await render(OwnerPreview);
    try{const p=tree.root.findByType('PublicView').props;assert.equal(p.privatePreview,!approved);assert.equal(p.shareProfileId,approved?owner:'');if(approved)assert.equal(p.technicianFallback,null);}
    finally{await close(tree)}
  }
});
test('an owner read failure and a mid-read account switch show retry without rendering private data',async()=>{
  for(const mode of ['error','changed']){
    const f=fixture();let finish;if(mode==='error')f.error=Error('private SDK detail');else f.read=new Promise(resolve=>{finish=resolve});
    const tree=await render(OwnerPreview);
    try{
      if(finish){f.user='other-owner';await act(async()=>{finish();await new Promise(resolve=>setImmediate(resolve))});}
      assert.equal(tree.root.findAllByType('PublicView').length,0);assert.match(visibleText(tree),/Volver a intentar/);assert.doesNotMatch(visibleText(tree),/SECRET|private SDK detail/);
    }finally{await close(tree)}
  }
});
test('private preview never fetches public data, likes or a share link even when handlers are invoked directly',async()=>{
  const f=fixture(),tree=await render(PublicView,{...props(),privatePreview:true,shareProfileId:'',technicianFallback:{id:owner,name:'Borrador QA',business_name:'Borrador QA',city:'Salta'}});
  try{
    assert.equal(f.fetches.length,0);assert.match(visibleText(tree),/privada/);
    const share=button(tree,'Compartir'),like=button(tree,'Me gusta');assert.ok(share);assert.equal(share.props.disabled,true);
    await act(async()=>share.props.onPress());if(like)await act(async()=>like.props.onPress());
    assert.equal(f.shares.length,0);assert.equal(f.likes.length,0);
  }finally{await close(tree)}
});
test('a public profile error never falls back to private owner data or another returned identity',async()=>{
  for(const mode of ['failure','other']){
    const f=fixture();f.fetchProfile=async()=>{if(mode==='failure')throw Error('synthetic offline');return{technician:{id:'other-owner',name:'WRONG PERSON'}}};
    const tree=await render(PublicView,{...props(),technicianFallback:{id:owner,name:'SECRET DRAFT'}});
    try{assert.doesNotMatch(visibleText(tree),/SECRET DRAFT|WRONG PERSON/);assert.ok(!button(tree,'Compartir'));}
    finally{await close(tree)}
  }
});
test('a delayed public response for A cannot replace the newly requested profile B',async()=>{
  const f=fixture();let finish;const pending=new Promise(resolve=>{finish=resolve});f.fetchProfile=id=>id===owner?pending:Promise.resolve({technician:{id,name:'Profile B',city:'Salta',specialty:'Plomería'}});
  const tree=await render(PublicView,props());
  try{
    await act(async()=>tree.update(React.createElement(PublicView,props('profile-B'))));
    await act(async()=>{finish({technician:{id:owner,name:'STALE PROFILE A'}});await new Promise(resolve=>setImmediate(resolve))});
    const json=visibleText(tree);assert.match(json,/Profile B/);assert.doesNotMatch(json,/STALE PROFILE A/);
  }finally{await close(tree)}
});
