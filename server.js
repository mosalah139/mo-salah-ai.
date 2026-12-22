// Mo Salah AI - no dependencies, Node 18+
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
try{fs.readFileSync(path.join(__dirname,'.env'),'utf8').split('\n').forEach(l=>{const m=l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2]})}catch{}
const PORT=process.env.PORT||3000,KEY=process.env.ANTHROPIC_API_KEY,GKEY=process.env.GEMINI_API_KEY,RKEY=process.env.GROQ_API_KEY,ADMIN=process.env.ADMIN_PASSWORD||'change-me';
const DB=path.join(process.env.DATA_DIR||__dirname,'data.json'),PUB=path.join(__dirname,'public');
const DEF={prompt:'أنت Mo Salah AI، مساعد ذكاء اصطناعي ذكي ومحترف. أجب عن كل الأسئلة بدقة ووضوح وبنفس لغة المستخدم، وكن مفصّلًا عند الحاجة ومختصرًا عند البساطة.',signature:'تحت إشراف المهندس محمد صلاح البدري',model:process.env.GROQ_API_KEY?'llama-3.3-70b-versatile':process.env.GEMINI_API_KEY?'gemini-3.5-flash-lite':'claude-sonnet-5-6',maxTokens:4000,welcome:'أهلاً بيك في Mo Salah AI! اسألني أي سؤال.'};
let db={users:{},chats:{},settings:{...DEF}};
try{const d=JSON.parse(fs.readFileSync(DB,'utf8'));db={users:d.users||{},chats:d.chats||{},settings:{...DEF,...d.settings}}}catch{}
const save=()=>fs.writeFileSync(DB,JSON.stringify(db));
const sessions=new Map(),fails=new Map();
const send=(res,c,o)=>{res.writeHead(c,{'content-type':'application/json; charset=utf-8'});res.end(JSON.stringify(o))};
const readBody=req=>new Promise((ok,no)=>{let b='';req.on('data',c=>{b+=c;if(b.length>2e5){no(0);req.destroy()}});req.on('end',()=>{try{ok(JSON.parse(b||'{}'))}catch{ok({})}})});
const hash=(p,s)=>crypto.scryptSync(p,s,32).toString('hex');
const newTok=(o)=>{const t=crypto.randomBytes(24).toString('hex');sessions.set(t,o);return t};
const who=req=>sessions.get((req.headers.authorization||'').slice(7));
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.ico':'image/x-icon'};

async function api(req,res,p){
  const b=req.method==='POST'?await readBody(req):{},ip=req.socket.remoteAddress,s=who(req),S=db.settings;
  if(p==='signup'){
    const u=String(b.username||'').trim().toLowerCase(),n=String(b.name||'').trim().slice(0,40);
    if(!/^[a-z0-9_.]{3,20}$/.test(u))return send(res,400,{error:'اسم المستخدم 3-20 حرف إنجليزي أو أرقام'});
    if(String(b.password||'').length<6)return send(res,400,{error:'كلمة المرور 6 أحرف على الأقل'});
    if(db.users[u])return send(res,400,{error:'اسم المستخدم مستخدم قبل كده'});
    const salt=crypto.randomBytes(8).toString('hex');
    db.users[u]={name:n||u,salt,hash:hash(b.password,salt),created:Date.now(),last:Date.now(),count:0,banned:false};save();
    return send(res,200,{token:newTok({user:u}),name:db.users[u].name,welcome:S.welcome});
  }
  if(p==='login'){
    const u=String(b.username||'').trim().toLowerCase(),x=db.users[u];
    if(!x||hash(String(b.password||''),x.salt)!==x.hash)return send(res,401,{error:'بيانات الدخول غلط'});
    if(x.banned)return send(res,403,{error:'تم إيقاف هذا الحساب'});
    x.last=Date.now();save();return send(res,200,{token:newTok({user:u}),name:x.name,welcome:S.welcome});
  }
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
  // user endpoints
  const u=s&&s.user,x=u&&db.users[u];
  if(!x)return send(res,401,{error:'سجّل دخولك الأول'});
  if(x.banned)return send(res,403,{error:'تم إيقاف هذا الحساب'});
  if(p==='history')return send(res,200,{name:x.name,welcome:S.welcome,sig:S.signature,chat:(db.chats[u]||[]).map(m=>({role:m.role,content:m.content}))});
  if(p==='clear'){db.chats[u]=[];save();return send(res,200,{ok:1})}
  if(p==='chat'){
    const text=String(b.message||'').trim().slice(0,20000);if(!text)return send(res,400,{error:'اكتب رسالة'});
    if(!KEY&&!GKEY&&!RKEY)return send(res,500,{error:'مفتاح API غير مضبوط على السيرفر'});
    const chat=db.chats[u]=db.chats[u]||[];chat.push({role:'user',content:text,t:Date.now()});
    let msgs=chat.slice(-40).map(m=>({role:m.role,content:m.content}));while(msgs.length&&msgs[0].role!=='user')msgs.shift();
    try{
      const sys=S.prompt+'\nالمستخدم الحالي اسمه: '+x.name;let out;
      if(RKEY){
        const r=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+RKEY},body:JSON.stringify({model:S.model,max_tokens:Math.min(S.maxTokens,8000),messages:[{role:'system',content:sys},...msgs]})});
        const d=await r.json();if(!r.ok)throw new Error(r.status===429?'الخدمة المجانية مشغولة أو وصلت للحد، جرّب بعد دقيقة':((d.error&&d.error.message)||'API error'));
        out=(d.choices&&d.choices[0]&&d.choices[0].message&&d.choices[0].message.content)||'(لم يصل رد)';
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
http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://x'),p=url.pathname;
    if(p.startsWith('/api/'))return await api(req,res,p.slice(5));
    const f=path.normalize(path.join(PUB,p==='/'?'index.html':p==='/admin'?'admin.html':p));
    if(!f.startsWith(PUB)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end('Not found')}
    res.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
  }catch(e){if(!res.headersSent)send(res,500,{error:'server error'})}
}).listen(PORT,()=>console.log('Mo Salah AI on http://localhost:'+PORT+'  | admin: /admin'));
