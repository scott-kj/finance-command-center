import {buildPortfolioSnapshot,validateWorkspace,type WorkspaceData} from '@finance/core';
import {fields,profileFields,type Collection} from './fields';
export type RecordRow=Record<string,unknown>;
export type EditorCollection=Collection|'profile';
/** Render stored decimal/legacy-percent rates as an unambiguous percentage. */
export function prepareEditorRow(collection:EditorCollection,input:RecordRow):RecordRow{
 const row={...input};
 for(const field of collection==='profile'?profileFields:fields[collection]){
  if(field.kind==='percent'&&row[field.key]!=null){const value=Number(row[field.key]);row[field.key]=Math.abs(value)>1?value:Number((value*100).toPrecision(12));}
 }
 if(collection==='milestones'&&typeof row.keyActions==='string'){
  try{const actions=JSON.parse(row.keyActions);if(Array.isArray(actions))row.keyActions=actions.join('\n');}catch{/* Existing free text remains editable. */}
 }
 return row;
}
/** Preserve unknown values and hidden canonical fields; the shared schema owns validation. */
export function applyRecordEdit(workspace:WorkspaceData,collection:EditorCollection,input:RecordRow,isNew:boolean):WorkspaceData{
 const row={...input};
 for(const field of collection==='profile'?profileFields:fields[collection]){
  const value=row[field.key];
  if(value===''&&!field.required){delete row[field.key];continue;}
  if(value!==null&&value!==undefined&&value!==''&&(field.kind==='number'||field.kind==='percent'))row[field.key]=Number(value)/(field.kind==='percent'?100:1);
  if(typeof row[field.key]==='string'&&field.kind!=='textarea')row[field.key]=String(row[field.key]).trim();
 }
 if(collection==='profile')return validateWorkspace({...workspace,userSettings:row});
 if(collection==='milestones'&&typeof row.keyActions==='string')row.keyActions=row.keyActions.split('\n').filter(Boolean);
 if(collection==='rentalFees'){
  const previous=workspace.rentalFees.find(item=>item.id===row.id);
  if(isNew||previous?.unitNumber!==row.unitNumber){
   const property=workspace.properties.find(item=>item.unitNumber===row.unitNumber||item.roomNumber===row.unitNumber);
   row.propertyId=property?.id??null;
  }
 }
 const records=isNew?[...workspace[collection],row]:workspace[collection].map(existing=>existing.id===row.id?row:existing);
 return validateWorkspace({...workspace,[collection]:records});
}

/** A reviewable draft only: matching follows the shared engine's symbol/name rules. */
export function reconcileLinkedHoldings(workspace:WorkspaceData){
 const snapshot=buildPortfolioSnapshot(workspace);
 const targets=new Map<string,{value:number;cost:number}>();
 const unlinkedHoldings:string[]=[];
 for(const link of snapshot.investments.links){
  if(link.asset)targets.set(link.asset.id,{value:link.holding.marketValueThb,cost:link.holding.costAmountThb});
  else unlinkedHoldings.push(link.holding.symbol);
 }
 const cash=snapshot.investments.cash;
 if(cash.asset)targets.set(cash.asset.id,{value:cash.holdingsCash,cost:cash.holdingsCash});
 else unlinkedHoldings.push(...snapshot.investments.holdings.filter(holding=>holding.section==='Cash').map(holding=>holding.symbol));
 const changes:Array<{assetId:string;assetName:string;before:number;after:number;purchaseBefore:number;purchaseAfter:number}>=[];
 const assets=workspace.assets.map(asset=>{
  const target=targets.get(asset.id);
  if(!target||(asset.currentValue===target.value&&asset.purchaseValue===target.cost))return asset;
  changes.push({assetId:asset.id,assetName:asset.name,before:asset.currentValue,after:target.value,purchaseBefore:asset.purchaseValue,purchaseAfter:target.cost});
  return {...asset,currentValue:target.value,purchaseValue:target.cost};
 });
 return {data:validateWorkspace({...workspace,assets}),changes,unlinkedHoldings};
}
