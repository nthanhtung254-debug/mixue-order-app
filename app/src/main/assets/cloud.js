// Firebase REST API; no service account or administrator secret in the APK.
const apiKey='AIzaSyAxFIPUuclUXsD5JtPM7hT22-kLV4yD9As';
const base='https://firestore.googleapis.com/v1/projects/mixue-order-quang-trung/databases/(default)/documents/';
let ordersReady=false, loggingIn=false;
let nextPull=0, nextConfig=0, retryAfter=0, failures=0;
const PULL_MS=300000, CONFIG_MS=300000;
let lastCloudStatus='Đang kết nối', syncSoon;
let cloudUser=null, cloudReady=false, role='', busy=false, baseline=new Map(), configBaseline='', pending={}, timer;
let storeId='', storeName='', storeAddress='';
const isAdmin=()=>['manager','admin'].includes(role);
const prefix=()=>storeId==='2636PVC'?'':'stores/'+storeId+'/';
const scoped=p=>prefix()+p;
const cacheKey=k=>k+'_'+storeId;
const pendingKey=()=>cacheKey('mx_pending_'+cloudUser.uid);
function resetStore(){products=[];toppings=[];orders=[];cart=[];qrImage='';Object.assign(bankConfig,{bank:'',account:'',owner:''});configBaseline='';baseline=new Map();ordersReady=false;cloudReady=false;window.cloudReady=false;discount=cash=0;method='cash';category='Tất cả';search='';reportData=null;}
async function selectStore(id){if(!['2635NAT','2636PVC'].includes(id))throw Error('Mã cửa hàng không hợp lệ');storeId=id;const f=(await db('stores/'+id)).fields;if(f.active?.booleanValue!==true)throw Error('Cửa hàng chưa hoạt động');storeName=f.name.stringValue;storeAddress=f.address?.stringValue||(id==='2636PVC'?'47 Phạm Văn Chiêu':'');resetStore();document.getElementById('storeTitle').textContent=storeName;document.getElementById('storeAddress').textContent=storeAddress?'Địa chỉ CH: '+storeAddress:'';pending=load(pendingKey(),{});if(id==='2636PVC'&&role!=='admin'){const old=load('mx_pending_'+cloudUser.uid,{});if(Object.keys(old).length)throw Error('Còn dữ liệu V6.4 chưa đồng bộ. Hãy đồng bộ bằng bản cũ trước khi nâng cấp.');}nextPull=nextConfig=retryAfter=failures=0;await sync();}
async function switchStore(){if(busy||checkoutBusy||printing||Object.keys(pending).length||cart.length){alert('Hoàn tất đơn và đồng bộ trước khi đổi cửa hàng');return;}logout();}

const authUrl='https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+apiKey;
async function req(url,method='GET',body,token){const r=await fetch(url,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});const d=await r.json();if(!r.ok)throw Error(d.error?.message||r.status);return d;}
async function token(){if(Date.now()<cloudUser.exp)return cloudUser.idToken;const d=await req('https://securetoken.googleapis.com/v1/token?key='+apiKey,'POST',{grant_type:'refresh_token',refresh_token:cloudUser.refreshToken});Object.assign(cloudUser,{idToken:d.id_token,refreshToken:d.refresh_token,exp:Date.now()+Number(d.expires_in)*1000-60000});return cloudUser.idToken;}
async function db(path,method='GET',body){return req(base+path,method,body,await token());}
const pack=x=>({fields:{payload:{stringValue:JSON.stringify(x)},...(x.id?{status:{stringValue:x.status},createdBy:{stringValue:x.createdBy||cloudUser.uid}}:{})}});
const unpack=x=>JSON.parse(x.fields.payload.stringValue);
const config=()=>({products,toppings,bankConfig,qrImage});
function queueSave(){localStorage.setItem(pendingKey(),JSON.stringify(pending));}
function cloudSave(){if(!cloudReady)return;for(const o of (ordersReady?orders:[])){const v=JSON.stringify(o);if(baseline.get(o.id)!==v){pending['orders/'+o.id]=JSON.parse(v);baseline.set(o.id,v);}}if(isAdmin()){const c=config(),v=JSON.stringify(c);if(v!==configBaseline){pending['store/config']=JSON.parse(v);configBaseline=v;}}queueSave();clearTimeout(syncSoon);syncSoon=setTimeout(sync,300);}
window.cloudSave=cloudSave;
function cloudPanel(){return `<div class="card account-card"><b>${esc(cloudUser.email)} (${role==='admin'?'Admin':isAdmin()?'Quản lý':'Nhân viên'} · ${esc(storeId)})</b><p class="muted" id="cloudStatus">${esc(lastCloudStatus)}</p>${role==='admin'?'<button class="light" onclick="switchStore()">Đổi cửa hàng (đăng nhập lại)</button>':''}<button class="light" onclick="logout()">Đăng xuất</button></div>`;}
function statusCloud(s){lastCloudStatus=s;const e=$('cloudStatus');if(e)e.textContent=s;const b=$('cloudBanner');if(b)b.textContent=s;}
async function sync(){if(busy||!cloudUser||Date.now()<retryAfter)return;busy=true;try{for(const [path,value] of Object.entries(pending)){await db(scoped(path),'PATCH',pack(value));if(pending[path]===value)delete pending[path];queueSave();}if(Date.now()>=nextConfig||!cloudReady){let c;try{c=unpack(await db(scoped('store/config')));}catch(e){if(storeId!=='2635NAT'||!/not found|NOT_FOUND|No document/i.test(e.message))throw e;c={products:[],toppings:[],bankConfig:{bank:'',account:'',owner:''},qrImage:''};if(isAdmin())await db(scoped('store/config'),'PATCH',pack(c));}const menuChanged=JSON.stringify(products)!==JSON.stringify(c.products);if(!pending['store/config']){products=c.products;toppings=c.toppings;Object.assign(bankConfig,{bank:'',account:'',owner:''},c.bankConfig);qrImage=c.qrImage||'';configBaseline=JSON.stringify(config());}nextConfig=Date.now()+CONFIG_MS;if(menuChanged&&page==='sale'&&$('products'))showProducts();}if(!cloudReady){cloudReady=true;window.cloudReady=true;document.querySelector('nav').style.display='';document.querySelectorAll('nav button').forEach(b=>{b.style.display=b.dataset.page==='stats'&&!isAdmin()?'none':'';});pageHistory=[];page='sale';render();statusCloud('Đang tải lịch sử đơn hàng…');}if(Date.now()>=nextPull||!ordersReady){let remote=[],next='';do{const d=await db(scoped('orders?pageSize=300'+(next?'&pageToken='+encodeURIComponent(next):'')));remote.push(...(d.documents||[]).map(unpack));next=d.nextPageToken;}while(next);for(const [path,o] of Object.entries(pending))if(path.startsWith('orders/')){remote=remote.filter(x=>x.id!==o.id);remote.push(o);}ordersReady=true;orders=remote.sort((a,b)=>b.date.localeCompare(a.date));baseline=new Map(orders.map(o=>[o.id,JSON.stringify(o)]));localStorage.setItem(cacheKey('mx_orders'),JSON.stringify(orders));cloudReady=true;window.cloudReady=true;if(document.querySelector('nav').style.display!=='none'&&(page==='orders'||page==='stats'))render();nextPull=Date.now()+PULL_MS;}failures=0;retryAfter=0;statusCloud('Cloud: đã đồng bộ '+new Date().toLocaleTimeString('vi-VN'));}catch(e){failures++;retryAfter=Date.now()+(/quota|resource.exhausted/i.test(e.message)?900000:Math.min(300000,15000*2**Math.min(failures,4)));statusCloud('Cloud: '+e.message+' (chờ thử lại)');if(!cloudReady)throw e;}finally{busy=false;}}
function loginScreen(){document.getElementById('storeTitle').textContent='';document.getElementById('storeAddress').textContent='';document.querySelector('nav').style.display='none';$('cartbar').classList.add('hidden');$('app').innerHTML=`<div class="card"><h2>MIXUE POS ORDER</h2><input id="email" type="email" placeholder="Email"><select id="adminStore"><option value="2635NAT">2635NAT</option><option value="2636PVC">2636PVC</option></select><p class="muted">Chọn cửa hàng chỉ dành cho Admin</p><input id="password" type="password" placeholder="Mật khẩu"><button id="loginButton" class="btn full" onclick="login()">Đăng nhập</button><p id="loginError"></p></div>`;}
async function login(){if(loggingIn)return;loggingIn=true;const btn=$('loginButton');btn.disabled=true;btn.textContent='Đang đăng nhập…';const email=$('email').value.trim(),password=$('password').value;try{const d=await req(authUrl,'POST',{email,password,returnSecureToken:true});cloudUser={uid:d.localId,email,idToken:d.idToken,refreshToken:d.refreshToken,exp:Date.now()+Number(d.expiresIn)*1000-60000};const u=await db('users/'+cloudUser.uid);role=u.fields.role.stringValue;if(u.fields.active?.booleanValue!==true||!['admin','manager','staff'].includes(role))throw Error('Tài khoản chưa hoạt động hoặc chưa được phân quyền');await selectStore(role==='admin'?$('adminStore').value:u.fields.storeId?.stringValue);timer=setInterval(()=>{if(!document.hidden)sync().catch(()=>{});},15000);}catch(e){cloudUser=null;cloudReady=false;window.cloudReady=false;loginScreen();$('loginError').textContent=e.message;}finally{loggingIn=false;}}
function logout(){if(Object.keys(pending).length||busy||checkoutBusy||printing){alert('Đợi đồng bộ hoàn tất trước khi đăng xuất');return;}clearInterval(timer);clearTimeout(syncSoon);cloudUser=null;role='';ordersReady=false;pageHistory=[];cloudReady=false;window.cloudReady=false;resetStore();storeId=storeName=storeAddress='';document.getElementById('storeTitle').textContent='';document.getElementById('storeAddress').textContent='';loginScreen();}
if(!localStorage.getItem('mx_v5_migration')){localStorage.setItem('mx_v5_migration',JSON.stringify({products,toppings,orders,cart,qrImage,bankConfig}));}
loginScreen();

// Allocate the daily number and create the order in one atomic Firestore commit.
async function issueNumber(o){
 if(Date.now()<retryAfter)throw Error('Cloud đang tạm nghỉ do lỗi đồng bộ; vui lòng thử lại sau');
 const day=vnDay(o.date), path=scoped('invoiceCounters/'+day);
 const root=base.split('/documents/')[0]+'/documents/';
 const name=root.split('https://firestore.googleapis.com/v1/')[1];
 for(let attempt=0;attempt<8;attempt++){
  let counter=null;
  try{counter=await db(path);}catch(e){if(!/not found|NOT_FOUND|No document/i.test(e.message))throw e;}
  const n=Number(counter?.fields?.last?.integerValue||0)+1;
  o.number=String(n).padStart(3,'0');
  try{
   await req(root.slice(0,-1)+':commit','POST',{writes:[
    {update:{name:name+path,fields:{last:{integerValue:String(n)}}},currentDocument:counter?{updateTime:counter.updateTime}:{exists:false}},
    {update:{name:name+scoped('orders/'+o.id),...pack(o)},currentDocument:{exists:false}}
   ]},await token());return;
  }catch(e){
   try{const existing=unpack(await db(scoped('orders/'+o.id)));Object.assign(o,existing);return;}catch(check){if(!/not found|NOT_FOUND|No document/i.test(check.message))throw e;}
   if(!/precondition|already exists|aborted|concurrent|version/i.test(e.message))throw e;
  }
 }
 throw Error('Máy bán hàng đang bận, vui lòng thử lại');
}
