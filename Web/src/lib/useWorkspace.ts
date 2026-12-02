'use client';
import { useCallback,useEffect,useRef,useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {createEmptyWorkspace,createDemoWorkspace,validateWorkspace,type WorkspaceData} from '@finance/core';
import {getSupabase} from './supabase';
import {runPinnedAction,isCurrentActor,StaleActionError,type ActionActor} from './pinnedAction';
export type Remote={schema_version:number;revision:number;data:WorkspaceData;updated_at:string};
export type ServiceError={code:string;message:string};
const emptyRemote=():Remote=>({schema_version:1,revision:0,data:createEmptyWorkspace(),updated_at:''});
export const MAX_DOCUMENT_BYTES=1024*1024;
export const documentBytes=(data:WorkspaceData)=>new TextEncoder().encode(JSON.stringify(data)).byteLength;
export function useWorkspace(){
 const [session,setSession]=useState<Session|null|undefined>(undefined);
 const [data,setDataState]=useState<WorkspaceData|null>(null);
 const [base,setBase]=useState('');
 const [revision,setRevision]=useState(0);
 const [updatedAt,setUpdatedAt]=useState('');
 const [demo,setDemo]=useState(false);
 const [allowed,setAllowed]=useState<boolean|null>(null);
 const [loading,setLoading]=useState(false);
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState<ServiceError|null>(null);
 const [conflict,setConflict]=useState<Remote|null>(null);
 const [accountDeleted,setAccountDeleted]=useState(false);
 const generation=useRef(0);
 const owner=useRef<string|null>(null);
 const sessionRef=useRef<Session|null>(null);
 const dataRef=useRef<WorkspaceData|null>(null);
 const baseRef=useRef('');
 const savingRef=useRef(false);
 const writeOperation=useRef<symbol|null>(null);
 const deletedOwners=useRef(new Set<string>());
 const currentActor=()=>({userId:owner.current,generation:generation.current});
 const dirty=!!data&&JSON.stringify(data)!==base;
 const setData=useCallback((next:WorkspaceData)=>{dataRef.current=next;setDataState(next);setError(null);},[]);
 const accept=useCallback((remote:Remote)=>{const valid=validateWorkspace(remote.data);dataRef.current=valid;setDataState(valid);baseRef.current=JSON.stringify(valid);setBase(baseRef.current);setRevision(remote.revision);setUpdatedAt(remote.updated_at);setConflict(null);},[]);
 useEffect(()=>{
  const supabase=getSupabase();
  if(!supabase){setSession(null);return;}
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,value)=>{
   // A late refresh from a deleted identity must not reopen its workspace.
   const effective=value&&deletedOwners.current.has(value.user.id)?null:value;
   sessionRef.current=effective;
   const nextOwner=effective?.user.id??null;
   if(owner.current!==nextOwner){
    owner.current=nextOwner;generation.current++;dataRef.current=null;writeOperation.current=null;savingRef.current=false;setSaving(false);setDataState(null);setBase('');setConflict(null);setError(null);setDemo(false);
   }
   if(nextOwner)setAccountDeleted(false);
   setSession(effective);
  });
  const params=new URLSearchParams(window.location.search);
  if(params.has('error_description')){setError({code:'AUTH_ERROR',message:params.get('error_description')||'Sign-in failed'});window.history.replaceState(null,'',window.location.pathname);}
  return()=>subscription.unsubscribe();
 },[]);
 const readRemote=useCallback(async()=>{
  const supabase=getSupabase();if(!supabase)throw new Error('Service is not configured.');
  const {data:row,error:failure}=await supabase.from('finance_workspaces').select('schema_version,revision,data,updated_at').maybeSingle();
  if(failure)throw failure;
  if(!row)return emptyRemote();
  if(row.schema_version!==1)throw new Error('This workspace needs a newer version of the app. Refresh before editing.');
  return {...row,data:validateWorkspace(row.data)} as Remote;
 },[]);
 const load=useCallback(async()=>{
  const current=++generation.current;
  setLoading(true);setError(null);setAllowed(null);
  try{
   const supabase=getSupabase();if(!supabase)throw new Error('Service is not configured.');
   const {data:access,error:failure}=await supabase.rpc('beta_access');
   if(failure)throw failure;
   if(current!==generation.current)return;
   if(!access?.allowed){setAllowed(false);return;}
   setAllowed(true);
   const remote=await readRemote();if(current===generation.current)accept(remote);
  }catch(failure){if(current===generation.current)setError({code:'LOAD_ERROR',message:failure instanceof Error?failure.message:'Unable to load your workspace.'});}
  finally{if(current===generation.current)setLoading(false);}
 },[accept,readRemote]);
 const refreshIfClean=useCallback(async()=>{
  const captured=dataRef.current;
  if(demo||!owner.current||savingRef.current||!captured||JSON.stringify(captured)!==baseRef.current)return;
  const current=generation.current;
  try{
   const latest=await readRemote();
   // Never replace a draft that changed while the read was in flight.
   if(current===generation.current&&dataRef.current===captured&&!savingRef.current&&JSON.stringify(dataRef.current)===baseRef.current&&latest.revision!==revision)accept(latest);
  }catch{/* Background refresh failures leave the visible workspace intact. */}
 },[demo,readRemote,revision,accept]);
 useEffect(()=>{
  generation.current++;setDemo(false);setAllowed(null);setDataState(null);dataRef.current=null;setBase('');setRevision(0);setUpdatedAt('');setConflict(null);
  if(session?.user.id)void load();
 // The user identity is the boundary: refresh events must not replace unsaved edits.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[session?.user.id]);
 useEffect(()=>{
  const guard=(event:BeforeUnloadEvent)=>{if(dirty){event.preventDefault();event.returnValue='';}};
  window.addEventListener('beforeunload',guard);return()=>window.removeEventListener('beforeunload',guard);
 },[dirty]);
 const beginDemo=()=>{generation.current++;setDemo(true);setAllowed(true);setError(null);accept({...emptyRemote(),data:createDemoWorkspace()});};
 const leaveDemo=()=>{generation.current++;setDemo(false);setAllowed(null);setDataState(null);dataRef.current=null;setBase('');setConflict(null);if(session?.user.id)void load();};
 const save=useCallback(async(expected=revision)=>{
  if(!dataRef.current||demo||savingRef.current)return false;
  const activeSession=sessionRef.current;
  if(!activeSession||activeSession.user.id!==owner.current){setError({code:'UNAUTHORIZED',message:'Sign in before saving your workspace.'});return false;}
  const actor:ActionActor={userId:activeSession.user.id,accessToken:activeSession.access_token,generation:generation.current};
  const captured=validateWorkspace(dataRef.current);
  if(documentBytes(captured)>MAX_DOCUMENT_BYTES){setError({code:'PAYLOAD_TOO_LARGE',message:'Workspace exceeds 1 MiB. Export a backup and reduce the number of records before saving.'});return false;}
  const current=generation.current;const operation=Symbol('save');writeOperation.current=operation;savingRef.current=true;setSaving(true);setError(null);
  try{
   const supabase=getSupabase();if(!supabase)throw new Error('Service is not configured.');
   const {data:response,error:failure}=await runPinnedAction(actor,currentActor,headers=>supabase.functions.invoke('workspace-save',{headers,body:{schema_version:1,expected_revision:expected,data:captured}}));
   let payload=response;
   let status=0;
   if(failure&&'context'in failure&&failure.context instanceof Response){status=failure.context.status;payload=await failure.context.json().catch(()=>null);}
   if(current!==generation.current)return false;
   if(failure||!payload?.success){
    if(payload?.error?.code==='CONFLICT'){
     const latest=await readRemote();if(current!==generation.current)return false;setConflict(latest);
     setError({code:'CONFLICT',message:'Another device saved a newer version. Your draft is still here.'});return false;
    }
    setError(payload?.error||(status===401?{code:'UNAUTHORIZED',message:'Your session has expired. Download your draft, then sign out and sign in again.'}:{code:'NETWORK_ERROR',message:'Could not save. Your draft remains in this tab. Retry or download a backup.'}));return false;
   }
   const remote=payload.data as Remote;
   setRevision(remote.revision);setUpdatedAt(remote.updated_at);baseRef.current=JSON.stringify(captured);setBase(baseRef.current);setConflict(null);
   return true;
  }catch(failure){if(!(failure instanceof StaleActionError)&&isCurrentActor(actor,currentActor()))setError({code:'NETWORK_ERROR',message:failure instanceof Error?failure.message:'Could not save. Download your draft before leaving.'});return false;}
  finally{if(writeOperation.current===operation){writeOperation.current=null;savingRef.current=false;setSaving(false);}}
 },[demo,revision,readRemote]);
 const signIn=async()=>{
  const supabase=getSupabase();if(!supabase){setError({code:'NOT_CONFIGURED',message:'Account sign-in is not configured for this preview.'});return;}
  setError(null);const {error:failure}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo:window.location.origin+'/'}});
  if(failure)setError({code:'AUTH_ERROR',message:failure.message});
 };
 const signOut=async()=>{
  const initiatingOwner=owner.current;const current=generation.current;
  const {error:failure}=await getSupabase()!.auth.signOut({scope:'local'});
  // The SDK removes A locally before awaiting its server request. B may sign in meanwhile.
  if(owner.current&&(owner.current!==initiatingOwner||generation.current!==current))return;
  if(failure){setError({code:'AUTH_ERROR',message:failure.message});return;}
  setDataState(null);dataRef.current=null;setDemo(false);setBase('');setAccountDeleted(false);
 };
 const deleteAccount=async()=>{
  const supabase=getSupabase();if(!supabase)return false;
  const activeSession=sessionRef.current;
  if(!activeSession||activeSession.user.id!==owner.current||savingRef.current)return false;
  const actor:ActionActor={userId:activeSession.user.id,accessToken:activeSession.access_token,generation:generation.current};
  const operation=Symbol('delete');writeOperation.current=operation;savingRef.current=true;setSaving(true);setError(null);
  try{
   const {data:response,error:failure}=await runPinnedAction(actor,currentActor,headers=>supabase.functions.invoke('account-delete',{headers,body:{confirmation:'DELETE'}}));
   let payload=response;
   if(failure&&'context'in failure&&failure.context instanceof Response)payload=await failure.context.json().catch(()=>null);
   if(!isCurrentActor(actor,currentActor()))return false;
   if(failure||!payload?.success){setError(payload?.error||{code:'DELETE_ERROR',message:'Account deletion did not complete. Please retry.'});return false;}
   // Do not auto-call singleton auth.signOut here: its delayed session lookup could
   // select a newly signed-in account. The server has already revoked/deleted A.
   // Local SDK cleanup is an explicit user action on the deletion-success screen.
   deletedOwners.current.add(actor.userId);generation.current++;owner.current=null;sessionRef.current=null;
   setSession(null);setAccountDeleted(true);setDataState(null);dataRef.current=null;setBase('');setConflict(null);setDemo(false);return true;
  }catch(failure){if(!(failure instanceof StaleActionError)&&isCurrentActor(actor,currentActor()))setError({code:'DELETE_ERROR',message:'Account deletion did not complete. Check your connection and retry.'});return false;}finally{if(writeOperation.current===operation){writeOperation.current=null;savingRef.current=false;setSaving(false);}}
 };
 return {session,data,setData,dirty,revision,updatedAt,demo,allowed,loading,saving,error,setError,conflict,accountDeleted,accept,load,refreshIfClean,save,signIn,signOut,deleteAccount,beginDemo,leaveDemo,configured:!!getSupabase()};
}
