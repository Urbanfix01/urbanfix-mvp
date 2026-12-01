import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { loadMobile } from './helpers/loadMobile.mjs';
import { brandAnimationMock } from './helpers/brandNativeMock.mjs';
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r});return{promise,resolve}};
function fixture(){
  const f=globalThis.__recoveryUI={requests:[],verifications:[],updates:[],disposals:0,closed:0,principal:{id:'principal-A'},web:[]};
  f.user={id:'recovered-B',email:'recover@example.invalid'};
  f.make=()=>({auth:{resetPasswordForEmail:async(...args)=>{f.requests.push(args);return{error:null}},verifyOtp:async input=>{f.verifications.push(input);return f.verifyError?{data:{user:null,session:null},error:f.verifyError}:{data:{user:f.user,session:{user:f.user,expires_at:Date.now()/1000+600,access_token:'synthetic',refresh_token:'synthetic-refresh'}},error:null}},updateUser:async input=>{f.updates.push(input);return f.pending?f.pending.promise:{data:{user:f.user},error:null}}},dispose:()=>{f.disposals++}});
  return f;
}
after(()=>{delete globalThis.__recoveryUI});
const {default:Dialog}=await loadMobile('src/screens/auth/PasswordRecoveryDialog.tsx',{
  'react-native':`export const KeyboardAvoidingView='KeyboardAvoidingView',Modal='Modal',ScrollView='ScrollView',Text='Text',TextInput='Input',View='View',Pressable='Button',TouchableOpacity='Button',ActivityIndicator='Spinner';export const Platform={OS:'android'},StyleSheet={create:x=>x},Linking={openURL:async url=>{globalThis.__recoveryUI.web.push(url)}};;export const Image='Image';${brandAnimationMock}`,
  'react-native-safe-area-context':`export const SafeAreaView='SafeAreaView';`,
  '@expo/vector-icons':`export const Ionicons='Icon';`,
  '@react-navigation/native':`export const useNavigation=()=>({});`,
  '../lib/supabase':`export const createRecoveryAuth=()=>globalThis.__recoveryUI.make();`,
  '../utils/config':`export const getWebApiUrl=path=>'https://example.invalid'+path;`,
  '../../utils/config':`export const getWebApiUrl=path=>'https://example.invalid'+path;`,
});
const render=async()=>{let tree;await act(async()=>{tree=create(React.createElement(Dialog,{email:'recover@example.invalid',onClose:()=>globalThis.__recoveryUI.closed++}))});return tree};
const button=(tree,label)=>tree.root.findAllByType('Button').find(n=>n.props.accessibilityLabel===label);
const input=(tree,label)=>tree.root.findAllByType('Input').find(n=>n.props.accessibilityLabel===label);
const press=async(tree,label)=>{await act(async()=>{void button(tree,label).props.onPress()})};
const type=async(tree,label,value)=>{await act(async()=>input(tree,label).props.onChangeText(value))};
const close=async tree=>{await act(async()=>tree.unmount())};

test('the recovery dialog requests once, handles an expired code and cancels without changing the principal account',async()=>{
  const f=fixture(),tree=await render();f.verifyError={code:'otp_expired',message:'private diagnostic'};
  try{
    await press(tree,'Solicitar recuperación');assert.equal(f.requests.length,1);assert.equal(f.requests[0][1].redirectTo,'https://example.invalid/reset-password');
    const resend=tree.root.findAllByType('Button').find(n=>String(n.props.accessibilityLabel).startsWith('Reenviar código'));assert.equal(resend.props.disabled,true);
    await type(tree,'Código de recuperación','12345678');await press(tree,'Verificar código');
    assert.equal(f.verifications[0].type,'recovery');assert.equal(f.updates.length,0);
    assert.ok(tree.root.findAllByType('Text').some(n=>String(n.props.children).includes('no es válido o venció')));
    assert.ok(!tree.root.findAllByType('Text').some(n=>String(n.props.children).includes('private diagnostic')));
    await press(tree,'Cancelar recuperación');assert.equal(f.closed,1);assert.equal(f.principal.id,'principal-A');
  }finally{await close(tree)}
});

test('new passwords remain masked, mismatch never updates, and a pending update cannot be dismissed or submitted twice',async()=>{
  const f=fixture(),tree=await render();
  try{
    await press(tree,'Solicitar recuperación');await type(tree,'Código de recuperación','12345678');await press(tree,'Verificar código');
    assert.equal(input(tree,'Nueva contraseña').props.secureTextEntry,true);
    await type(tree,'Nueva contraseña','Strong test 123!');await type(tree,'Confirmar nueva contraseña','Different 123!');await press(tree,'Guardar nueva contraseña');assert.equal(f.updates.length,0);
    await type(tree,'Confirmar nueva contraseña','Strong test 123!');f.pending=deferred();
    await act(async()=>{button(tree,'Guardar nueva contraseña').props.onPress();button(tree,'Guardar nueva contraseña').props.onPress()});
    assert.equal(f.updates.length,1);assert.equal(button(tree,'Cerrar recuperación').props.disabled,true);
    await act(async()=>tree.root.findByType('Modal').props.onRequestClose());assert.equal(f.closed,0);
    await act(async()=>f.pending.resolve({data:{user:f.user},error:null}));
    assert.equal(tree.root.findAllByType('Input').length,0);assert.equal(f.principal.id,'principal-A');
    await press(tree,'Volver al ingreso');assert.equal(f.closed,1);
  }finally{await close(tree)}
});
