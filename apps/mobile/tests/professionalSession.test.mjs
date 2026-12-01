import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { loadMobile } from './helpers/loadMobile.mjs';
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const owner='11111111-1111-4111-8111-111111111111';
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r});return{promise,resolve}};
function fixture(){
  const f=globalThis.__professionalSession={user:{id:owner,email:'qa@example.invalid'},writes:[],uploads:[],alerts:[],exits:[],deletions:[]};
  f.picker=async()=>({canceled:false,assets:[{uri:'file:///synthetic.png'}]});
  f.profile={id:owner,full_name:'Persona QA',business_name:'Taller QA',phone:'123456789',city:'Salta',working_hours:null,specialties:'Plomería',coverage_area:'Salta',service_radius_km:20,avatar_url:null,company_logo_url:null,banner_url:null,work_photo_urls:[],access_granted:false,profile_published:false};
  f.reads=0;
  f.from=()=>{const call={};const query={select:()=>query,eq:(_,value)=>{call.owner=value;return query},single:async()=>{f.reads++;if(f.read)await f.read.promise;return{data:f.loadError?null:f.profile,error:f.loadError?Error('synthetic load failure'):null}},update:fields=>{call.fields=fields;f.writes.push(call);return query},maybeSingle:async()=>{if(f.save)await f.save.promise;if(f.saveError)return{data:null,error:Error('synthetic save failure')};if(f.noSavedRow)return{data:null,error:null};f.profile={...f.profile,...call.fields};return{data:f.profile,error:null}},then:r=>Promise.resolve({error:null}).then(r)};return query};
  return f;
}
after(()=>{delete globalThis.__professionalSession});
const {default:Profile}=await loadMobile('src/screens/tabs/ProfileScreen.tsx',{
  'react-native':`export const View='View',Text='Text',TouchableOpacity='Button',Pressable='Pressable',ScrollView='ScrollView',ActivityIndicator='Spinner',Image='Image',RefreshControl='Refresh',TextInput='Input',KeyboardAvoidingView='KeyboardAvoidingView',Switch='Switch';export const Platform={OS:'android',select:x=>x.android||x.default},StyleSheet={create:x=>x},Alert={alert:(...args)=>globalThis.__professionalSession.alerts.push(args)};`,
  '@expo/vector-icons':`export const Ionicons='Icon';`,
  'react-native-safe-area-context':`export const SafeAreaView='SafeAreaView';`,
  '@react-navigation/native':`import React from'react';export const useNavigation=()=>({});export const useFocusEffect=callback=>React.useEffect(callback,[callback]);`,
  'expo-image-picker':`export const MediaTypeOptions={Images:'images'};export const launchImageLibraryAsync=()=>globalThis.__professionalSession.picker();`,
  'expo-constants':`export default{expoConfig:{version:'fixture'}};`,
  '../../lib/supabase':`const f=()=>globalThis.__professionalSession;export const supabase={auth:{getUser:async()=>({data:{user:f().user},error:null})},from:()=>f().from()};`,
  '../../components/molecules/ScreenHeader':`export const ScreenHeader='Header';`,
  '../components/molecules/ScreenHeader':`export const ScreenHeader='Header';`,
  '../../components/molecules/TechnicianLocationPicker':`export default 'LocationPicker';`,
  '../../services/StorageService':`export async function uploadImageToSupabase(uri,owner){const f=globalThis.__professionalSession;f.uploads.push({uri,owner});return f.upload?f.upload.promise:'https://example.invalid/photo.png'};`,
  '../../services/accountDeletion':`export const DELETION_WARNING='Fixture',DELETION_SUCCESS='Fixture';export async function deleteCurrentAccount(owner){globalThis.__professionalSession.deletions.push(owner)};`,
  '../../utils/audience':`export async function setStoredAudience(){};`,
  '../../projects/ProjectSession':`export const useProjectOwner=()=>globalThis.__professionalSession.contextOwner||'${owner}';`,
  '../../services/sessionDevices':`export const sessionDevices={signOut:async owner=>{const f=globalThis.__professionalSession;f.exits.push(owner);if(f.exit)await f.exit.promise;if(f.exitError)throw Error('No pudimos confirmar la salida')}};`,
});
const render=async(props={})=>{
  let tree;
  await act(async()=>{tree=create(React.createElement(Profile,{requiredCompletion:true,...props}))});
  const extras=button(tree,'Datos opcionales');
  if(extras) await act(async()=>extras.props.onPress());
  return tree;
};
const close=async tree=>{await act(async()=>tree.unmount())};
const button=(tree,label)=>tree.root.findAll(n=>n.type==='Button'||n.type==='Pressable')
  .find(n=>n.props.accessibilityLabel===label||n.findAllByType('Text').some(t=>t.props.children===label));

test('a gallery result from an unmounted account cannot upload or write into the next account',async()=>{
  const f=fixture(),pending=deferred();f.picker=()=>pending.promise;const tree=await render();
  await act(async()=>{void button(tree,'Cambiar foto de perfil').props.onPress()});await close(tree);
  f.user={...f.user,id:'other-owner'};await act(async()=>pending.resolve({canceled:false,assets:[{uri:'file:///old-owner.png'}]}));
  assert.equal(f.uploads.length,0);assert.equal(f.writes.length,0);
});
test('a mounted old profile refuses gallery and save actions when the SDK account has changed',async()=>{
  const f=fixture(),tree=await render();
  try{
    f.user={...f.user,id:'other-owner'};
    await act(async()=>button(tree,'Cambiar foto de perfil').props.onPress());
    const save=tree.root.findAllByType('Button').find(n=>n.findAllByType('Text').some(t=>/Guardar|Completar/i.test(String(t.props.children)))&&n.props.onPress);
    assert.ok(save);await act(async()=>save.props.onPress());
    assert.equal(f.uploads.length,0);assert.equal(f.writes.length,0);
  }finally{await close(tree)}
});
test('a session change during image upload cannot assign the returned URL to the new account',async()=>{
  const f=fixture(),tree=await render();f.upload=deferred();let task;
  try{
    await act(async()=>{task=button(tree,'Cambiar foto de perfil').props.onPress()});
    assert.equal(f.uploads.length,0);
    await act(async()=>tree.root.findAllByType('Switch').find(node=>node.props.accessibilityLabel==='Tengo autorización para compartir estas imágenes').props.onValueChange(true));
    await act(async()=>{task=button(tree,'Guardar y continuar').props.onPress()});
    assert.equal(f.uploads[0].owner,owner);f.user={...f.user,id:'other-owner'};
    await act(async()=>{f.upload.resolve('https://example.invalid/old.png');await task});assert.equal(f.writes.length,0);
  }finally{await close(tree)}
});
test('professional signout runs once with its original owner and a refusal stays visible for retry',async()=>{
  const f=fixture(),tree=await render();f.exit=deferred();f.exitError=true;
  try{
    await act(async()=>button(tree,'Cerrar sesión en este dispositivo').props.onPress());
    const confirm=f.alerts.at(-1)[2].find(b=>b.text==='Salir');let task;
    await act(async()=>{task=confirm.onPress();void confirm.onPress()});assert.deepEqual(f.exits,[owner]);
    await act(async()=>{f.exit.resolve();await task});
    assert.ok(tree.root.findAllByType('Text').some(node=>node.props.accessibilityRole==='alert'&&node.props.children==='No pudimos confirmar la salida'));
    assert.equal(button(tree,'Cerrar sesión en este dispositivo').props.disabled,false);
  }finally{await close(tree)}
});

const field=(tree,label)=>tree.root.findAllByType('Input').find(node=>node.props.accessibilityLabel===label);
const consent=tree=>tree.root.findAllByType('Switch').find(node=>node.props.accessibilityLabel==='Tengo autorización para compartir estas imágenes');

test('professional identity, specialties and coverage persist without GPS and never grant approval',async()=>{
  const f=fixture(),tree=await render();
  try{
    await act(async()=>{
      field(tree,'Nombre real').props.onChangeText('  Otra Persona  ');
      field(tree,'Nombre comercial').props.onChangeText(' Taller Nuevo ');
      field(tree,'Teléfono de contacto').props.onChangeText('+54 9 387 1234567');
      field(tree,'Especialidades').props.onChangeText('Plomería, Electricidad, Plomería');
      field(tree,'Zona de cobertura').props.onChangeText('Salta y alrededores');
      field(tree,'Localidad de cobertura').props.onChangeText('Salta');
      field(tree,'Provincia de cobertura').props.onChangeText('Salta');
      tree.root.findByType('LocationPicker').props.onQueryChange('');
    });
    await act(async()=>button(tree,'Guardar y continuar').props.onPress());
    assert.equal(f.writes.length,1);const payload=f.writes[0].fields;
    assert.equal(payload.full_name,'Otra Persona');assert.equal(payload.business_name,'Taller Nuevo');assert.equal(payload.specialties,'Plomería, Electricidad');
    assert.equal(payload.service_city,'Salta');assert.equal(payload.service_province,'Salta');assert.equal(payload.coverage_area,'Salta y alrededores');
    assert.equal(payload.service_lat,null);assert.equal(payload.service_lng,null);assert.equal(payload.default_discount,null);
    assert.ok(!['id','access_granted','profile_published','role','is_admin'].some(key=>Object.hasOwn(payload,key)));
    assert.equal(f.profile.profile_published,false);assert.match(f.alerts.at(-1)[1],/pendiente/);
  }finally{await close(tree)}
  const reopened=await render();try{assert.equal(field(reopened,'Nombre real').props.value,'Otra Persona');assert.equal(field(reopened,'Especialidades').props.value,'Plomería, Electricidad');}finally{await close(reopened)}
});

test('required identity and malformed specialties, radius, social links and hours block saving without discarding fields',async()=>{
  for(const mode of ['name','phone','specialties','radius','social','hours']){
    const f=fixture(),tree=await render();
    try{
      await act(async()=>{
        if(mode==='name')field(tree,'Nombre real').props.onChangeText(' ');
        if(mode==='phone')field(tree,'Teléfono de contacto').props.onChangeText('abc123');
        if(mode==='specialties')field(tree,'Especialidades').props.onChangeText('');
        if(mode==='radius')field(tree,'Radio de cobertura en kilómetros').props.onChangeText('999');
        if(mode==='social')tree.root.findAllByType('Input').find(node=>String(node.props.placeholder).includes('instagram')).props.onChangeText('https://instagram.com.evil.invalid/persona');
        if(mode==='hours')tree.root.findAllByType('Input').find(node=>node.props.value==='18:00').props.onChangeText('99:00');
      });
      await act(async()=>button(tree,'Guardar y continuar').props.onPress());assert.equal(f.writes.length,0);assert.equal(f.uploads.length,0);assert.equal(f.alerts.at(-1)[0],'Error');assert.ok(button(tree,'Guardar y continuar'));
    }finally{await close(tree)}
  }
});

test('refreshing an open professional form preserves unsaved fields and cancellation restores saved data',async()=>{
  const f=fixture(),tree=await render({requiredCompletion:false});
  try{
    await act(async()=>button(tree,'Editar perfil').props.onPress());await act(async()=>field(tree,'Nombre comercial').props.onChangeText('Borrador local'));
    const reads=f.reads;await act(async()=>tree.root.findByType('ScrollView').props.refreshControl.props.onRefresh());assert.equal(f.reads,reads);assert.equal(field(tree,'Nombre comercial').props.value,'Borrador local');
    await act(async()=>button(tree,'Cancelar').props.onPress());
    assert.equal(field(tree,'Nombre comercial'),undefined,'The overview does not render profile inputs');
    await act(async()=>button(tree,'Editar perfil').props.onPress());
    assert.equal(field(tree,'Nombre comercial').props.value,'Taller QA');assert.equal(f.writes.length,0);
  }finally{await close(tree)}
});

test('new images stay local until authorized saving; cancellation restores the published references',async()=>{
  const f=fixture();f.profile.avatar_url='https://assets.example.invalid/original.png';const tree=await render({requiredCompletion:false});
  try{
    await act(async()=>button(tree,'Editar perfil').props.onPress());
    await act(async()=>button(tree,'Imagen').props.onPress());
    await act(async()=>button(tree,'Cambiar foto de perfil').props.onPress());assert.equal(f.uploads.length,0);assert.equal(f.writes.length,0);
    await act(async()=>button(tree,'Guardar perfil').props.onPress());assert.equal(f.uploads.length,0);
    assert.ok(tree.root.findAllByType('Text').some(n=>n.props.accessibilityRole==='alert'&&/autorización/.test(n.props.children)));
    await act(async()=>button(tree,'Cancelar').props.onPress());assert.ok(tree.root.findAllByType('Image').some(n=>n.props.source.uri===f.profile.avatar_url));assert.equal(f.uploads.length,0);
    await act(async()=>button(tree,'Editar perfil').props.onPress());
    await act(async()=>button(tree,'Imagen').props.onPress());
    await act(async()=>button(tree,'Quitar foto de perfil').props.onPress());
    await act(async()=>button(tree,'Guardar perfil').props.onPress());assert.equal(f.profile.avatar_url,null);assert.equal(f.uploads.length,0);
  }finally{await close(tree)}
});

test('a failed profile save retains its form and staged image and retries without uploading the same bytes twice',async()=>{
  const f=fixture(),tree=await render();
  try{
    await act(async()=>button(tree,'Cambiar foto de perfil').props.onPress());await act(async()=>consent(tree).props.onValueChange(true));f.saveError=true;
    await act(async()=>button(tree,'Guardar y continuar').props.onPress());assert.equal(f.uploads.length,1);assert.equal(f.alerts.at(-1)[0],'Error');assert.ok(button(tree,'Guardar y continuar'));
    f.saveError=false;await act(async()=>button(tree,'Guardar y continuar').props.onPress());assert.equal(f.uploads.length,1);assert.equal(f.profile.avatar_url,'https://example.invalid/photo.png');assert.equal(f.alerts.at(-1)[0],'Éxito');
  }finally{await close(tree)}
});

test('a successful response with no saved row never claims success or discards the draft',async()=>{
  const f=fixture(),tree=await render();f.noSavedRow=true;
  try{
    await act(async()=>field(tree,'Nombre comercial').props.onChangeText('Sigue pendiente'));
    await act(async()=>button(tree,'Guardar y continuar').props.onPress());assert.equal(f.alerts.at(-1)[0],'Error');assert.equal(field(tree,'Nombre comercial').props.value,'Sigue pendiente');assert.ok(button(tree,'Guardar y continuar'));
  }finally{await close(tree)}
});

test('load errors show a retry instead of an empty editable profile',async()=>{
  const f=fixture();f.loadError=true;const tree=await render();
  try{assert.equal(tree.root.findAllByType('Input').length,0);f.loadError=false;await act(async()=>button(tree,'Volver a cargar mi perfil').props.onPress());assert.equal(field(tree,'Nombre real').props.value,'Persona QA');}
  finally{await close(tree)}
});

test('a gallery result arriving after Cancel cannot change the restored professional form',async()=>{
  const f=fixture(),pending=deferred(),tree=await render({requiredCompletion:false});f.picker=()=>pending.promise;let task;
  try{
    await act(async()=>button(tree,'Editar perfil').props.onPress());
    await act(async()=>button(tree,'Imagen').props.onPress());
    await act(async()=>{task=button(tree,'Cambiar foto de perfil').props.onPress()});await act(async()=>button(tree,'Cancelar').props.onPress());
    await act(async()=>{pending.resolve({canceled:false,assets:[{uri:'file:///late.png'}]});await task});assert.equal(f.uploads.length,0);assert.equal(f.writes.length,0);
    assert.equal(field(tree,'Nombre real'),undefined);
    await act(async()=>button(tree,'Editar perfil').props.onPress());
    assert.equal(field(tree,'Nombre real').props.value,'Persona QA');
    await act(async()=>button(tree,'Imagen').props.onPress());
    assert.equal(button(tree,'Quitar foto de perfil'),undefined,'The late image did not enter the next edit');
  }finally{await close(tree)}
});

test('the sectioned editor preserves the whole draft and takes the user to an invalid section on save',async()=>{
  const f=fixture(),tree=await render({requiredCompletion:false});
  const tap=label=>act(async()=>button(tree,label).props.onPress());
  const input=(label,value)=>act(async()=>field(tree,label).props.onChangeText(value));
  try{
    await tap('Editar perfil');
    await input('Nombre comercial','Taller editado');
    await tap('Horarios');
    await input('Lunes a viernes hasta','99:00');
    await act(async()=>field(tree,'Lunes a viernes hasta').props.onBlur());
    await tap('Zona');
    await input('Zona de cobertura','Salta y alrededores');
    const oldPicker=tree.root.findByType('LocationPicker').props;
    await tap('Guardar perfil');
    assert.equal(f.writes.length,0);
    assert.ok(button(tree,'Horarios').props.accessibilityState.selected);
    assert.equal(field(tree,'Lunes a viernes hasta').props.value,'99:00');
    assert.ok(tree.root.findAllByType('Text').some(n=>n.props.accessibilityRole==='alert'&&/HH:MM/.test(n.props.children)));
    await act(async()=>oldPicker.onChange({isValid:true,precision:'exact',lat:-24.79,lng:-65.41,displayName:'Dirección anterior'}));
    await input('Lunes a viernes hasta','17:30');
    await tap('Datos');
    assert.equal(field(tree,'Nombre comercial').props.value,'Taller editado');
    await tap('Guardar perfil');
    assert.equal(f.writes.length,1);
    assert.equal(f.profile.business_name,'Taller editado');
    assert.equal(f.profile.coverage_area,'Salta y alrededores');
    assert.equal(f.profile.service_lat,null);
    assert.match(f.profile.working_hours,/17:30/);
  }finally{await close(tree)}
});

test('changing the professional owner replaces its form and never saves A fields into B',async()=>{
  const f=fixture(),tree=await render();
  try{
    await act(async()=>field(tree,'Nombre comercial').props.onChangeText('PRIVATE DRAFT A'));
    f.contextOwner='22222222-2222-4222-8222-222222222222';f.user={id:f.contextOwner,email:'b@example.invalid'};f.profile={...f.profile,id:f.contextOwner,full_name:'Persona B',business_name:'Taller B'};
    await act(async()=>tree.update(React.createElement(Profile,{requiredCompletion:true})));
    assert.equal(field(tree,'Nombre comercial').props.value,'Taller B');
    await act(async()=>button(tree,'Guardar y continuar').props.onPress());assert.equal(f.writes.at(-1).owner,f.contextOwner);assert.doesNotMatch(JSON.stringify(f.writes),/PRIVATE DRAFT A/);
    const reads=f.reads;await act(async()=>tree.root.findByType('ScrollView').props.refreshControl.props.onRefresh());assert.equal(f.reads,reads+1);assert.equal(field(tree,'Nombre comercial').props.value,'Taller B');
  }finally{await close(tree)}
});
