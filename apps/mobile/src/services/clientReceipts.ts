import { randomUUID } from 'expo-crypto';

/** RAM-only receipts survive closing/reopening a view, partitioned by account.
 * Never send automatically, and never replace an ambiguous mutation's payload.
 */
export function createClientReceipt(newId:()=>string = randomUUID) {
  let receipt:{id:string;payload:Record<string,any>;fingerprint:string}|null=null;
  let flight:Promise<any>|null=null;
  return {
    get:()=>receipt,
    discard(id: string) { if (!flight && receipt?.id === id) receipt = null; },
    send<T>(payload:Record<string,any>,deliver:(id:string,saved:Record<string,any>)=>Promise<T>):Promise<T> {
      if(flight)return flight;
      const fingerprint=JSON.stringify(payload);
      if(receipt&&receipt.fingerprint!==fingerprint)return Promise.reject(Error('Hay un envío pendiente. Reintentá primero los mismos datos.'));
      if(!receipt)receipt={id:newId(),payload:JSON.parse(fingerprint),fingerprint};
      const captured=receipt;
      flight=Promise.resolve().then(()=>deliver(captured.id,captured.payload)).then(value=>{if(receipt===captured)receipt=null;return value}).finally(()=>{flight=null});
      return flight;
    },
  };
}
const receipts=new Map<string,ReturnType<typeof createClientReceipt>>();
export function clientReceipt(owner:string,target:string) {
  const key=`${owner}:${target}`;
  if(!receipts.has(key))receipts.set(key,createClientReceipt());
  return receipts.get(key)!;
}
