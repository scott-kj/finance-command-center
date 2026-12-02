import {describe,it,expect,vi} from 'vitest';
import {runPinnedAction,isCurrentActor,StaleActionError,type CurrentActor} from './pinnedAction';
const actor={userId:'account-A',accessToken:'token-A',generation:1};
function deferred<T>(){let resolve!:(value:T)=>void;const promise=new Promise<T>(done=>{resolve=done;});return{promise,resolve};}
describe('account-pinned mutations',()=>{
 it('pins the initiating token when SDK dispatch is delayed until after an account switch',async()=>{
  let current:CurrentActor={userId:'account-A',generation:1};let singletonToken='token-A';
  const gate=deferred<void>();let effectiveAuthorization='';
  const result=runPinnedAction(actor,()=>current,async headers=>{await gate.promise;effectiveAuthorization=headers.Authorization||`Bearer ${singletonToken}`;return {saved:true};});
  current={userId:'account-B',generation:2};singletonToken='token-B';gate.resolve();
  await expect(result).rejects.toBeInstanceOf(StaleActionError);
  expect(effectiveAuthorization).toBe('Bearer token-A');
 });
 it('does not dispatch a stale account action',async()=>{
  const invoke=vi.fn();await expect(runPinnedAction(actor,()=>({userId:'account-B',generation:2}),invoke)).rejects.toBeInstanceOf(StaleActionError);expect(invoke).not.toHaveBeenCalled();
 });
 it('does not run deletion cleanup after the account changes during invocation',async()=>{
  let current:CurrentActor={userId:'account-A',generation:1};const response=deferred<{deleted:boolean}>();const cleanup=vi.fn();
  const deletion=runPinnedAction(actor,()=>current,()=>response.promise).then(value=>{if(isCurrentActor(actor,current))cleanup();return value;});
  current={userId:'account-B',generation:2};response.resolve({deleted:true});
  await expect(deletion).rejects.toBeInstanceOf(StaleActionError);expect(cleanup).not.toHaveBeenCalled();
 });
 it('discards an old action after the same user signs out and back in',async()=>{
  const invoke=vi.fn();await expect(runPinnedAction(actor,()=>({userId:'account-A',generation:3}),invoke)).rejects.toBeInstanceOf(StaleActionError);expect(invoke).not.toHaveBeenCalled();
 });
 it('allows token refresh without changing the initiating account',async()=>{
  const invoke=vi.fn(async headers=>({authorization:headers.Authorization}));const result=await runPinnedAction(actor,()=>({userId:'account-A',generation:1}),invoke);
  expect(result.authorization).toBe('Bearer token-A');
 });
});
