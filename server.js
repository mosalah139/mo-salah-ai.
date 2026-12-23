// Mo Salah AI - no dependencies, Node 18+
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
try{fs.readFileSync(path.join(__dirname,'.env'),'utf8').split('\n').forEach(l=>{const m=l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2]})}catch{}
const PORT=process.env.PORT||3000,KEY=process.env.ANTHROPIC_API_KEY,GKEY=process.env.GEMINI_API_KEY,RKEY=process.env.GROQ_API_KEY,ADMIN=process.env.ADMIN_PASSWORD||'change-me';
const DB=path.join(process.env.DATA_DIR||__dirname,'data.json'),PUB=__dirname;
const DEF={prompt:'أنت Mo Salah AI، مساعد ذكاء اصطناعي ذكي ومحترف. أجب عن كل الأسئلة بدقة ووضوح وبنفس لغة المستخدم واجب باختصار ولا تكثر بالكلام الذي ليس له فائده واذا سألك احد المستخدمين من صانعك او من مبرمجك او من صنعك اخبرهم البشمهندس محمد صلاح البدري وللتواصل معه 0545688707، وكن مفصّلًا عند الحاجة ومختصرًا عند البساطة.',signature:'تحت إشراف المهندس محمد صلاح البدري',model:process.env.GROQ_API_KEY?'openai/gpt-oss-120b':process.env.GEMINI_API_KEY?'gemini-3.5-flash-lite':'claude-sonnet-5-6',maxTokens:4000,welcome:'أهلاً بيك في Mo Salah AI! اسألني أي سؤال.'};
let db={users:{},chats:{},settings:{...DEF}};
try{const d=JSON.parse(fs.readFileSync(DB,'utf8'));db={users:d.users||{},chats:d.chats||{},settings:{...DEF,...d.settings}}}catch{}
const SBU=(process.env.SUPABASE_URL||'').replace(/\/$/,''),SBK=process.env.SUPABASE_KEY||'';
const sbH=()=>({apikey:SBK,'content-type':'application/json',...(SBK.startsWith('eyJ')?{authorization:'Bearer '+SBK}:{})});
let tm;const push=()=>fetch(SBU+'/rest/v1/store',{method:'POST',headers:{...sbH(),prefer:'resolution=merge-duplicates'},body:JSON.stringify([{id:1,data:db}])}).then(r=>{if(!r.ok)r.text().then(t=>console.error('supabase save failed',r.status,t))}).catch(e=>console.error('supabase save failed',e.message));
const save=()=>{try{fs.writeFileSync(DB,JSON.stringify(db))}catch{}if(SBU&&SBK){clearTimeout(tm);tm=setTimeout(push,1000)}};
async function pull(){try{const r=await fetch(SBU+'/rest/v1/store?id=eq.1&select=data',{headers:sbH()});const j=await r.json();if(r.ok&&j[0]&&j[0].data){const d=j[0].data;db={users:d.users||{},chats:d.chats||{},settings:{...DEF,...d.settings}};console.log('loaded data from Supabase')}else if(!r.ok)console.error('supabase load failed',JSON.stringify(j))}catch(e){console.error('supabase load failed',e.message)}}
const rl=new Map(),RATE=+process.env.RATE_LIMIT||20,ipOf=req=>String(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',')[0].trim();
const limited=ip=>{const n=Date.now();let r=rl.get(ip);if(!r||n-r.t>6e4)r={n:0,t:n};r.n++;rl.set(ip,r);if(rl.size>5000)rl.clear();return r.n>RATE};
const fails=new Map(),SECRET=process.env.SESSION_SECRET||ADMIN+'|mo-salah-ai',GB=process.env.GROQ_BASE||'https://api.groq.com/openai/v1';
const send=(res,c,o)=>{res.writeHead(c,{'content-type':'application/json; charset=utf-8'});res.end(JSON.stringify(o))};
const readBody=req=>new Promise((ok,no)=>{let b='';req.on('data',c=>{b+=c;if(b.length>2e5){no(0);req.destroy()}});req.on('end',()=>{try{ok(JSON.parse(b||'{}'))}catch{ok({})}})});
const hash=(p,s)=>crypto.scryptSync(p,s,32).toString('hex');
const sig=p=>crypto.createHmac('sha256',SECRET).update(p).digest('base64url');
const newTok=o=>{const p=Buffer.from(JSON.stringify({...o,exp:Date.now()+30*864e5})).toString('base64url');return p+'.'+sig(p)};
const who=req=>{try{const[p,g]=(req.headers.authorization||'').slice(7).split('.');const a=Buffer.from(sig(p)),b=Buffer.from(g||'');if(a.length!==b.length||!crypto.timingSafeEqual(a,b))return;const o=JSON.parse(Buffer.from(p,'base64url'));if(o.exp>Date.now())return o}catch{}};
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.ico':'image/x-icon'};

async function api(req,res,p){
  const b=req.method==='POST'?await readBody(req):{},ip=ipOf(req),s=who(req),S=db.settings;
  if(p==='admin/login'){
    const f=fails.get(ip)||{n:0,t:0};if(f.n>=5&&Date.now()-f.t<9e5)return send(res,429,{error:'محاولات كتير، جرّب بعد 15 دقيقة'});
    if(b.password!==ADMIN){fails.set(ip,{n:f.n+1,t:Date.now()});return send(res,401,{error:'الباسورد غلط'})}
    fails.delete(ip);return send(res,200,{token:newTok({admin:true})});
  }
  if(p.startsWith('admin/')){
    if(!s||!s.admin)return send(res,401,{error:'غير مصرح'});
    if(p==='admin/stats'){
      const day=Date.now()-864e5;let msgs=0,today=0;
      Object.values(db.chats).forEach(c=>c.forEach(m=>{if(m.role==='user'){msgs++;if(m.t>day)today++}}));
      const users=Object.entries(db.users).map(([u,x])=>({username:u,name:x.name,created:x.created,last:x.last,count:x.count,banned:x.banned}));
      return send(res,200,{total:users.length,active:users.filter(x=>x.last>day).length,msgs,today,users,settings:S,keyOk:!!(KEY||GKEY||RKEY)});
    }
    if(p==='admin/settings'){
      db.settings={...S,prompt:String(b.prompt||S.prompt),signature:String(b.signature??S.signature),model:String(b.model||S.model),maxTokens:Math.min(Math.max(+b.maxTokens||4000,100),64000),welcome:String(b.welcome||S.welcome)};save();return send(res,200,{ok:1});
    }
    if(p==='admin/user'){
      const x=db.users[b.username];if(!x)return send(res,404,{error:'مش موجود'});
      if(b.action==='ban')x.banned=true;else if(b.action==='unban')x.banned=false;
      else if(b.action==='delete'){delete db.users[b.username];delete db.chats[b.username]}
      save();return send(res,200,{ok:1});
    }
    if(p==='admin/chat')return send(res,200,{chat:db.chats[b.username]||[]});
  }
  // visitors (no login)
  if(p==='config')return send(res,200,{welcome:S.welcome,sig:S.signature});
  const u=String(b.vid||'');if(!/^[a-f0-9]{16,32}$/.test(u))return send(res,400,{error:'معرّف غير صالح'});
  const x=db.users[u]=db.users[u]||{name:'زائر '+u.slice(0,4),created:Date.now(),last:Date.now(),count:0,banned:false};
  if(x.banned)return send(res,403,{error:'تم إيقاف الوصول'});
  if(p==='clear'){db.chats[u]=[];save();return send(res,200,{ok:1})}
  if(p==='chat'){
    if(limited(ip))return send(res,429,{error:'رسائل كتير في وقت قصير، استنى دقيقة وجرّب تاني'});
    const text=String(b.message||'').trim().slice(0,20000);if(!text)return send(res,400,{error:'اكتب رسالة'});
    if(!KEY&&!GKEY&&!RKEY)return send(res,500,{error:'مفتاح API غير مضبوط على السيرفر'});
    const chat=db.chats[u]=db.chats[u]||[];
    if(!chat.length&&Array.isArray(b.history))b.history.slice(-20).forEach(m=>{if(m&&(m.role==='user'||m.role==='assistant')&&typeof m.content==='string')chat.push({role:m.role,content:m.content.slice(0,20000),t:Date.now()})});
    chat.push({role:'user',content:text,t:Date.now()});
    let msgs=chat.slice(-40).map(m=>({role:m.role,content:m.content}));while(msgs.length&&msgs[0].role!=='user')msgs.shift();
    try{
      const sys=S.prompt+'\nالمستخدم الحالي اسمه: '+x.name;let out;
      if(RKEY){
        const gh={'content-type':'application/json',authorization:'Bearer '+RKEY},G=global;G.__bad=G.__bad||new Set();
        if(!G.__gm||Date.now()-G.__gm.t>6e5){try{const mr=await fetch(GB+'/models',{headers:gh});const mj=await mr.json();G.__gm={t:Date.now(),ids:(mj.data||[]).map(m=>m.id).filter(id=>!/whisper|guard|tts|orpheus|playai|safeguard|embed/i.test(id))}}catch{G.__gm={t:Date.now(),ids:[]}}}
        const ids=G.__gm.ids,pref=['openai/gpt-oss-120b','openai/gpt-oss-20b','llama-3.3-70b-versatile','llama-3.1-8b-instant'];
        const cand=[...new Set([S.model,G.__good,...pref.filter(m=>ids.includes(m)),...ids].filter(m=>m&&!G.__bad.has(m)))].slice(0,5);
        let mm=msgs.slice(-20);while(mm.length&&mm[0].role!=='user')mm.shift();
        let last='API error';out=null;
        for(const m of cand){
          const r=await fetch(GB+'/chat/completions',{method:'POST',headers:gh,body:JSON.stringify({model:m,max_tokens:Math.min(S.maxTokens,3000),messages:[{role:'system',content:sys},...mm]})});
          const d=await r.json().catch(()=>({}));
          if(r.ok){out=(d.choices&&d.choices[0]&&d.choices[0].message&&d.choices[0].message.content)||'(لم يصل رد)';G.__good=m;break}
          last=(d.error&&d.error.message)||('HTTP '+r.status);
          if(r.status===404||r.status===400)G.__bad.add(m);
          if(![400,404,413,429,500,503].includes(r.status))break;
        }
        if(out===null)throw new Error(/rate|limit|quota/i.test(last)?'الخدمة المجانية مشغولة، جرّب بعد دقيقة':last);
      }else if(GKEY){
        const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(S.model)+':generateContent',{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':GKEY},body:JSON.stringify({systemInstruction:{parts:[{text:sys}]},contents:msgs.map(m=>({role:m.role==='user'?'user':'model',parts:[{text:m.content}]})),generationConfig:{maxOutputTokens:S.maxTokens}})});
        const d=await r.json();if(!r.ok)throw new Error(r.status===429?'الخدمة المجانية مشغولة أو وصلت للحد، جرّب بعد دقيقة':((d.error&&d.error.message)||'API error'));
        out=((d.candidates&&d.candidates[0]&&d.candidates[0].content&&d.candidates[0].content.parts)||[]).map(c=>c.text||'').join('')||'(لم يصل رد، جرّب صياغة مختلفة)';
      }else{
        const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':KEY,'anthropic-version':'2023-06-01'},body:JSON.stringify({model:S.model,max_tokens:S.maxTokens,system:sys,messages:msgs})});
        const d=await r.json();if(!r.ok)throw new Error((d.error&&d.error.message)||'API error');
        out=(d.content||[]).map(c=>c.text||'').join('');
      }
      chat.push({role:'assistant',content:out,t:Date.now()});x.count++;x.last=Date.now();save();
      return send(res,200,{reply:out,sig:S.signature});
    }catch(e){chat.pop();save();return send(res,502,{error:'تعذّر الرد: '+e.message})}
  }
  send(res,404,{error:'not found'});
}
const server=http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://x'),p=url.pathname;
    if(p==='/health'){res.writeHead(200);return res.end('ok')}
    if(p.startsWith('/api/'))return await api(req,res,p.slice(5));
    const f=path.normalize(path.join(PUB,p==='/'?'index.html':p==='/admin'?'admin.html':p));
    if(!f.startsWith(PUB)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end('Not found')}
    res.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
  }catch(e){if(!res.headersSent)send(res,500,{error:'server error'})}
});
(async()=>{if(SBU&&SBK)await pull();server.listen(PORT,()=>console.log('Mo Salah AI on http://localhost:'+PORT+'  | admin: /admin'+(SBU?' | storage: Supabase':' | storage: local file')))})();
