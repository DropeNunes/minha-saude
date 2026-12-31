// Guarda tudo no aparelho e sincroniza com um repositório privado do GitHub.
// Também leva os pedidos ao Claude: vão para fila/, uma tarefa na nuvem responde em respostas/.
(()=>{
const DONO='DropeNunes',REPO='minha-saude-dados',API=`https://api.github.com/repos/${DONO}/${REPO}`,KP='saude.perfil',KL='saude.perfis',KT='saude.chave';
let S={docs:{},jobs:{},sha:null,visto:0},tok='',on=false,erro='',tm=0,cb=null,denovo=false;const espera={};let PF='a',LP={l:[]},esc0=false;
try{esc0=!!localStorage.getItem(KP);PF=localStorage.getItem(KP)||'a';LP=JSON.parse(localStorage.getItem(KL)||'null')||LP}catch{}
// O perfil "a" usa os nomes antigos; os outros ganham um sufixo e um arquivo próprio.
const suf=PF=='a'?'':'.'+PF,K='saude.nuvem'+suf,ARQ=PF=='a'?'dados.json':`dados-${PF}.json`;
try{S={...S,...JSON.parse(localStorage.getItem(K)||'{}')};tok=localStorage.getItem(KT)||''}catch{}
const grava=()=>{try{localStorage.setItem(K,JSON.stringify(S))}catch{erro='cheio'}};
const avisa=()=>dispatchEvent(new Event('nuvem'));
const idb=(m,f)=>new Promise((ok,no)=>{const o=indexedDB.open('saude',1);o.onupgradeneeded=()=>o.result.createObjectStore('fotos');o.onerror=()=>no(o.error);o.onsuccess=()=>{const t=o.result.transaction('fotos',m),r=f(t.objectStore('fotos'));t.oncomplete=()=>{o.result.close();ok(r?.result)};t.onerror=t.onabort=()=>{o.result.close();no(t.error)}}});
const b64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)},b64t=t=>b64(new TextEncoder().encode(t));
async function gh(p,o={}){let r;try{r=await fetch(API+p,{method:o.m||'GET',cache:'no-store',headers:{Authorization:'Bearer '+tok,Accept:o.raw?'application/vnd.github.raw+json':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},body:o.b?JSON.stringify(o.b):undefined,signal:AbortSignal.timeout?.(40000)})}catch{throw{code:'rede'}}
  if(r.ok)return o.raw?r.text():r.status==204?null:r.json();
  if(r.status==404&&o.vazio!==undefined)return o.vazio;
  throw{code:r.status==401?'chave':r.status==403||r.status==404?'permissao':r.status==409||r.status==422?'conflito':'github',n:r.status}}
const emite=()=>cb?.({docs:Object.entries(S.docs).filter(([,x])=>x.d).map(([id,x])=>({id,data:()=>x.d})),metadata:{fromCache:false}});

async function dados(){for(let v=0;;v++){
  const L=await gh('/contents/'),f=L.find(x=>x.name==ARQ),pl=L.find(x=>x.name=='perfis.json');let R=null;
  if(pl&&pl.sha!=LP.sha){try{const l=JSON.parse(await gh('/git/blobs/'+pl.sha,{raw:1}));if(Array.isArray(l)){LP={sha:pl.sha,l:l.filter(x=>/^[a-z0-9]{1,12}$/.test(x?.id)&&x.nome)};localStorage.setItem(KL,JSON.stringify(LP))}}catch(e){if(e?.code)throw e}}
  if(f&&f.sha!=S.sha){try{R=JSON.parse(await gh('/git/blobs/'+f.sha,{raw:1})).docs}catch(e){if(e?.code)throw e;throw{code:'arquivo'}}
    const ini=!S.sha;let mudou=false;S.sujo=S.sujo||{};
    for(const id in R){const a=S.docs[id],r=R[id];if(!a||ini||r.t>a.t){if(!a||a.t!=r.t){S.docs[id]=r;mudou=true}delete S.sujo[id]}}
    for(const id in S.docs)if(!R[id]||S.docs[id].t>R[id].t)S.sujo[id]=1;
    S.sha=f.sha;grava();if(mudou)emite()}
  if(!f)S.sujo=Object.fromEntries(Object.keys(S.docs).map(i=>[i,1]));
  const s=Object.keys(S.sujo||{});if(!s.length)return;
  const foto=Object.fromEntries(s.map(i=>[i,S.docs[i]?.t]));
  try{const r=await gh('/contents/'+ARQ,{m:'PUT',b:{message:'Atualiza dados',content:b64t(JSON.stringify({v:1,docs:S.docs})),...(f?{sha:f.sha}:{})}});
    S.sha=r.content.sha;for(const i in foto)if(S.docs[i]?.t==foto[i])delete S.sujo[i];grava();return}
  catch(e){if(e.code!='conflito'||v>3)throw e;await new Promise(r=>setTimeout(r,600+v*900))}}}

async function pedidos(){const J=()=>Object.entries(S.jobs);let chama=false;
  for(const[id,j]of J()){if(j.est!='novo')continue;
    const im=j.n?await idb('readonly',s=>s.get(id)).catch(()=>null):[];if(j.n&&!im){j.res={ok:false,erro:'foto'};j.est='pronto';grava();continue}
    const sobe=async(n,c)=>{for(let v=0;;v++)try{return await gh(`/contents/fila/${id}/${n}`,{m:'PUT',b:{message:'Pedido',content:c}})}catch(e){if(e.code!='conflito'||v>3)throw e;const ja=await gh(`/contents/fila/${id}/${n}`,{vazio:null});if(ja)return;await new Promise(r=>setTimeout(r,700+v*900))}};
    for(let i=0;i<im.length;i++)await sobe(`${i+1}.jpg`,b64(new Uint8Array(im[i])));
    await sobe('pedido.json',b64t(JSON.stringify({id,imagens:im.map((_,i)=>`${i+1}.jpg`),pedido:j.prompt})));
    if(!S.jobs[id])continue;j.est='enviado';j.env=Date.now();S.chamar=true;grava();if(j.n)idb('readwrite',s=>s.delete(id)).catch(()=>{})}
  if(S.chamar){chama=true;const q=await gh('/issues',{m:'POST',b:{title:'Calcular',body:'Pedido do app Minha Saúde. Siga o CLAUDE.md deste repositório.'}});S.chamar=false;(S.iss??=[]).push(q.number);grava()}
  const env=J().filter(([,j])=>j.est=='enviado');
  if(env.length){const L=await gh('/contents/respostas',{vazio:[]});for(const[id,j]of env){const f=L.find(x=>x.name==id+'.json');if(!f)continue;
      const t=await gh('/git/blobs/'+f.sha,{raw:1});let r;try{r=JSON.parse(t)}catch{r={ok:false,erro:'resposta'}}j.res=r;j.est='pronto';grava();
      gh(`/contents/respostas/${id}.json`,{m:'DELETE',b:{message:'Resposta recebida',sha:f.sha}}).catch(()=>{})}}
  if(S.iss?.length&&!J().some(([,j])=>j.est=='enviado')){for(const n of S.iss)await gh('/issues/'+n,{m:'PATCH',b:{state:'closed'}}).catch(()=>{});S.iss=[];grava()}
  entrega()}
function entrega(){for(const[id,j]of Object.entries(S.jobs)){const w=espera[j.chave];if(j.est!='pronto'||!w)continue;delete espera[j.chave];delete S.jobs[id];grava();
  if(j.res?.ok===false)w.no({code:j.res.erro||'erro'});else w.ok(j.res?.r??j.res)}}

async function sinc(){if(!tok)return;if(on){denovo=true;return}on=true;avisa();
  try{await dados();await pedidos();erro='';S.visto=Date.now();grava()}catch(e){erro=e?.code||'github';if(!e?.code)console.error(e)}
  on=false;avisa();clearTimeout(tm);
  if(denovo){denovo=false;return agenda(1500)}
  if(erro=='chave'||erro=='permissao'||document.hidden)return;
  if(erro)agenda(30000);else if(Object.values(S.jobs).some(j=>j.est=='enviado'))agenda(Object.values(S.jobs).some(j=>Date.now()-j.env<18e4)?6000:30000)}
const agenda=ms=>{clearTimeout(tm);tm=setTimeout(sinc,ms)};
addEventListener('online',()=>agenda(300));document.addEventListener('visibilitychange',()=>{if(!document.hidden)agenda(300);else if(Object.keys(S.sujo||{}).length)sinc()});
const guarda=(p,d)=>{const id=p.split('/').pop();S.docs[id]={t:Date.now(),d};(S.sujo??={})[id]=1;grava();agenda(6000);if(erro=='cheio')throw 0};

window.nuvem={suf,perfil:PF,perfis:()=>LP.l,escolhido:()=>esc0,
  async troca(id,fica){localStorage.setItem(KP,id);esc0=true;if(fica)return;if(tok&&navigator.onLine&&(Object.keys(S.sujo||{}).length||Object.values(S.jobs).some(j=>j.est=='novo'))){for(let i=0;i<40&&on;i++)await new Promise(r=>setTimeout(r,200));await Promise.race([sinc(),new Promise(r=>setTimeout(r,8000))])}location.hash='inicio';location.reload()},ligado:()=>!!tok,estado:()=>({on,erro,visto:S.visto,falta:Object.keys(S.sujo||{}).length,fila:Object.values(S.jobs).length}),sinc,
  async liga(t){t=t.trim();const a=tok;tok=t;try{const r=await gh('');if(!r.private)throw{code:'publico'};await gh('/issues?per_page=1');localStorage.setItem(KT,t);erro='';navigator.storage?.persist?.();await sinc();if(erro)throw{code:erro}}catch(e){if(e.code!='rede'||!a)tok=a;if(!a)localStorage.removeItem(KT);throw e}},
  desliga(){tok='';localStorage.removeItem(KT);avisa()},
  job:c=>Object.values(S.jobs).find(j=>j.chave==c),
  cancela(c){for(const i in S.jobs)if(S.jobs[i].chave==c){delete S.jobs[i];idb('readwrite',s=>s.delete(i)).catch(()=>{})}delete espera[c];grava()},
  chama(){for(const j of Object.values(S.jobs))if(j.est=='enviado')j.env=Date.now();S.chamar=true;grava();agenda(100)}};

const ai={limits:async()=>({images:{maxCount:10}}),
  async json(prompt,o={}){const c=o.chave||'x'+Date.now();if(!nuvem.job(c)){const id=Date.now().toString(36)+Math.random().toString(36).slice(2,6),im=await Promise.all((o.images||[]).map(b=>b.arrayBuffer()));if(im.length)await idb('readwrite',s=>s.put(im,id));S.jobs[id]={chave:c,prompt,n:im.length,est:'novo',at:Date.now()};grava();agenda(400)}
    return new Promise((ok,no)=>{espera[c]={ok,no};setTimeout(entrega)})}};
const db={doc:p=>({set:async d=>guarda(p,JSON.parse(JSON.stringify(d))),delete:async()=>guarda(p,null)}),collection:()=>({onSnapshot(f){cb=f;emite();agenda(200)}})};
const downloads={async save({filename,data}){const f=new File([data],filename,{type:data.type||'application/pdf'});
  if(navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]});return}catch(e){throw{code:e.name=='AbortError'?'declined':'toque'}}}
  const a=document.createElement('a');a.href=URL.createObjectURL(data);a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}};
window.claude={use:async n=>n=='db'?db:n=='user'?{id:async()=>'eu'}:n=='downloads'?downloads:n=='sample'?ai:null};
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
