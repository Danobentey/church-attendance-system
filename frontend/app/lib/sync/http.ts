/** Bound public sync requests even when a caller omits Content-Length. */
export async function readJson(request:Request,maximum:number):Promise<unknown>{
 if(Number(request.headers.get('content-length')??0)>maximum)throw new Error('Sync request is too large.');
 if(!request.body)throw new Error('Missing sync request.');
 const reader=request.body.getReader();const decoder=new TextDecoder();let bytes=0,text='';
 try{
  while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>maximum){await reader.cancel();throw new Error('Sync request is too large.');}text+=decoder.decode(value,{stream:true});}
  text+=decoder.decode();return JSON.parse(text);
 }finally{reader.releaseLock();}
}
