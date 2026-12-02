import { parseWorkbook, restoreJsonBackup } from '@finance/core';
self.onmessage=(event: MessageEvent<{buffer:ArrayBuffer,name:string}>)=>{
  try{
    const {buffer,name}=event.data;
    if(buffer.byteLength>5*1024*1024) throw new Error('Maximum file size is 5 MiB.');
    const result=name.toLowerCase().endsWith('.json') ? {input:restoreJsonBackup(new TextDecoder().decode(buffer)),issues:[],counts:{},sheetsFound:['JSON backup']} : parseWorkbook(buffer,name);
    self.postMessage({ok:true,result});
  }catch(error){self.postMessage({ok:false,error:error instanceof Error?error.message:'Import failed.'});}
};
