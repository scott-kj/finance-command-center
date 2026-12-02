/** A mutation belongs to the identity that initiated it, even if another account signs in. */
export type ActionActor={userId:string;accessToken:string;generation:number};
export type CurrentActor={userId:string|null;generation:number};
export class StaleActionError extends Error {
 constructor(){super('Account changed while the action was in progress.');this.name='StaleActionError';}
}
export function isCurrentActor(actor:ActionActor,current:CurrentActor){return actor.userId===current.userId&&actor.generation===current.generation;}
export async function runPinnedAction<T>(actor:ActionActor,current:()=>CurrentActor,invoke:(headers:Record<string,string>)=>Promise<T>):Promise<T>{
 if(!isCurrentActor(actor,current()))throw new StaleActionError();
 // Explicit Authorization prevents the SDK's deferred token lookup from selecting a new account.
 const response=await invoke({Authorization:`Bearer ${actor.accessToken}`});
 if(!isCurrentActor(actor,current()))throw new StaleActionError();
 return response;
}
