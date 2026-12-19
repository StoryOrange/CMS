/* Supabase-backed StoryOrange CMS. Business data is never persisted in localStorage. */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],cfg=window.ORANGE_CMS_CONFIG||{};
const supabaseReady=!!(window.supabase&&cfg.SUPABASE_URL&&cfg.SUPABASE_PUBLISHABLE_KEY);
const db=supabaseReady?window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}):null;
let session=null,profile=null,page='dashboard',P=[],C=[],S={},pageRenderVersion=0,postsRenderSequence=0,profileNamesCache=null,profileNamesCacheAt=0;const roles=['Admin','Editor','Author','Viewer'];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=s=>DOMPurify.sanitize(s||'',{USE_PROFILES:{html:true}});
const safeHttpsUrl=value=>{try{const u=new URL(String(value||''));return u.protocol==='https:'?u.href:''}catch(_){return ''}};
const validYoutubeUrl=value=>{const u=safeHttpsUrl(value);if(!u)return '';try{const x=new URL(u);return ['youtube.com','www.youtube.com','m.youtube.com','youtu.be','www.youtu.be','music.youtube.com'].includes(x.hostname.toLowerCase())?x.href:''}catch(_){return ''}};
const can=(...r)=>!!profile&&r.includes(profile.role);
function toast(s){let t=$('#toast');t.textContent=s;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2800)}
function err(e){console.error(e);toast(e?.message||'Có lỗi. Kiểm tra RLS và Console.')}
window.addEventListener('error',e=>{console.error('StoryOrange runtime error',e.error||e.message);const m=$('#authMessage');if(m&&!session)m.textContent='Không tải được chức năng đăng nhập. Hãy tải lại trang hoặc mở Console để xem lỗi.'});
window.addEventListener('unhandledrejection',e=>{console.error('StoryOrange async error',e.reason)});
function loginView(m=''){profile=null;$('#app').classList.add('hidden');$('#login').classList.remove('hidden');if(m)$('#authMessage').textContent=m}
let profileLoadPromise=null,profileLoadUserId=null,activeUserId=null;
async function getProfile(userId=session?.user?.id){
 if(!userId)throw Error('Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.');
 const {data,error}=await db.from('profiles').select('id,display_name,role').eq('id',userId).single();
 if(error)throw error;
 if(!data)throw Error('Không tìm thấy hồ sơ tài khoản trong profiles');
 if(!roles.includes(data.role))throw Error('Tài khoản chưa được cấp role hợp lệ trong profiles');
 profile=data;
 return data;
}
async function activateSession(nextSession){
 if(!nextSession){session=null;profile=null;activeUserId=null;loginView();return}
 session=nextSession;
 const userId=nextSession.user.id;
 if(activeUserId===userId&&profile){return}
 if(profileLoadPromise&&profileLoadUserId===userId){
  try{await profileLoadPromise;if(session?.user?.id===userId&&activeUserId!==userId){activeUserId=userId;appView()}}catch(e){if(session?.user?.id===userId)loginView('Không tải được hồ sơ: '+(e?.message||e))}return;
 }
 profileLoadUserId=userId;
 profileLoadPromise=getProfile(userId);
 const pending=profileLoadPromise;
 try{
  await pending;
  if(session?.user?.id!==userId)return;
  if(activeUserId!==userId){activeUserId=userId;appView()}
 }catch(e){
  if(session?.user?.id===userId)loginView('Đăng nhập thành công nhưng không tải được hồ sơ: '+(e?.message||e));
  console.error('Supabase profile load failed',e);
 }finally{
  if(profileLoadPromise===pending){profileLoadPromise=null;profileLoadUserId=null}
 }
}
function appView(){ $('#login').classList.add('hidden');$('#app').classList.remove('hidden');$('#userBadge').textContent=session.user.email;$('#roleLabel').textContent='ROLE: '+profile.role;$$('#nav button').forEach(b=>b.classList.toggle('hidden',(b.dataset.page==='users'||b.dataset.page==='ads')&&!can('Admin')));go('dashboard')}
async function handleLogin(){if(!db){loginView('Không tải được kết nối Supabase. Hãy tải lại trang hoặc kiểm tra kết nối mạng.');return}const email=$('#username').value.trim(),password=$('#password').value,button=$('#loginBtn');if(!email||!password){toast('Nhập email và mật khẩu');return}button.disabled=true;button.textContent='Đang đăng nhập…';try{const {data,error}=await db.auth.signInWithPassword({email,password});if(error)throw error;if(!data.session)throw Error('Supabase không trả về phiên đăng nhập');await activateSession(data.session)}catch(e){session=null;profile=null;activeUserId=null;loginView('Đăng nhập thất bại: '+(e?.message||'Không xác định'));console.error('Supabase sign-in failed',e)}finally{button.disabled=false;button.textContent='Đăng nhập'}}
async function handleForgotPassword(){if(!db){toast('Không tải được kết nối Supabase. Hãy tải lại trang.');return}const email=$('#username').value.trim(),button=$('#forgotBtn');if(!email){toast('Nhập email trước');$('#username').focus();return}button.disabled=true;button.textContent='Đang gửi…';try{const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});if(error)throw error;toast('Nếu email tồn tại, hướng dẫn khôi phục đã được gửi.')}catch(e){err(e)}finally{button.disabled=false;button.textContent='Quên mật khẩu?'}}
$('#loginBtn').addEventListener('click',handleLogin);
$('#forgotBtn').addEventListener('click',handleForgotPassword);
$('#password').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();handleLogin()}});
$('#logout').onclick=async()=>{const {error}=await db.auth.signOut();if(error)err(error);session=null;loginView('Đã đăng xuất')};
if(db)db.auth.onAuthStateChange((event,s)=>{if(!s){if(event==='SIGNED_OUT'||event==='INITIAL_SESSION')activateSession(null);return}session=s;if(event==='SIGNED_IN'||event==='INITIAL_SESSION'){setTimeout(()=>activateSession(s),0)}});
$('#nav').onclick=e=>{let b=e.target.closest('[data-page]');if(!b||b.classList.contains('hidden'))return;if($('#modalBox').classList.contains('post-editor-modal'))closePostEditorForNavigation();else if(!$('#modal').classList.contains('hidden'))closeModal();go(b.dataset.page)};$('#themeBtn').onclick=()=>document.body.classList.toggle('light');
$('#modalClose').onclick=closeModal;$('#modal').onclick=e=>{if(e.target.id==='modal')closeModal()};function openModal(){$('#modal').classList.remove('hidden')}function closeModal(){$('#modal').classList.add('hidden')}
const names={dashboard:'Bảng điều khiển',posts:'Bài viết',categories:'Danh mục',media:'Thư viện phương tiện',users:'Người dùng & vai trò',settings:'Cài đặt chung',ads:'Quản lý quảng cáo',permissions:'Phân quyền tài khoản',tokens:'API Tokens',cache:'Xóa cache',password:'Đổi mật khẩu'};
function go(p){page=p;pageRenderVersion++;$$('#nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===p));$('#crumb').textContent=names[p];render()}
async function render(){try{if(page==='dashboard')await dashboard();else if(page==='posts')await posts();else if(page==='categories')await categories();else if(page==='media')await media();else if(page==='users')await users();else if(page==='settings')await settings();else if(page==='ads')await ads();else if(page==='permissions')await permissions();else if(page==='tokens')await tokens();else if(page==='cache')await cachePage();else password()}catch(e){err(e)}}
function permissions(){if(!can('Admin'))throw Error('Chỉ Admin được xem ma trận quyền');const rows=[['Bảng điều khiển','Có','Có','Có','Có'],['Xem bài đã xuất bản','Có','Có','Có','Có'],['Tạo bài nháp','Có','Có','Có','Không'],['Sửa bài người khác','Có','Có','Không','Không'],['Xuất bản bài','Có','Có','Không','Không'],['Xóa bài','Có','Có','Không','Không'],['Quản lý danh mục','Có','Có','Không','Không'],['Tải/xóa media','Có','Có','Không','Không'],['Quản lý người dùng và role','Có','Không','Không','Không'],['Cài đặt hệ thống','Có','Không','Không','Không']];$('#content').innerHTML='<h1>Phân quyền tài khoản</h1><p class="sub">Quyền thực tế được kiểm soát ở Supabase RLS; bảng dưới đây là mô tả giao diện.</p><div class="table-wrap"><table><thead><tr><th>CHỨC NĂNG</th><th>ADMIN</th><th>EDITOR</th><th>AUTHOR</th><th>VIEWER</th></tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((v,i)=>'<td>'+(i?'<span class="pill">'+v+'</span>':v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function tokens(){$('#content').innerHTML='<h1>API Tokens</h1><div class="form-card" style="max-width:900px"><p>Không lưu API token thô trong trình duyệt hoặc localStorage. Chức năng cấp, thu hồi và chỉ hiển thị token một lần cần Edge Function phía máy chủ cùng bảng lưu hash.</p><p class="hint">Chức năng này được giữ an toàn và chưa bật cho tới khi bổ sung dịch vụ quản lý token phía máy chủ.</p></div>'}
function cachePage(){$('#content').innerHTML='<h1>Xóa cache</h1><div class="form-card" style="max-width:700px"><p>Xóa bộ nhớ đệm giao diện của trình duyệt. Không xóa bài viết, ảnh hoặc dữ liệu Supabase.</p><button class="primary" onclick="clearUiCache()">Xóa cache giao diện</button></div>'}
function clearUiCache(){try{sessionStorage.clear();toast('Đã xóa cache phiên. Trang sẽ tải lại.');setTimeout(()=>location.reload(),700)}catch(e){err(e)}}
async function dashboard(){
 const viewAtStart=page,versionAtStart=pageRenderVersion;
 const [p,c,ch]=await Promise.all([
  db.from('posts').select('id,title,slug,category,status,views,published_at,created_at,scheduled_at,featured'),
  db.from('categories').select('id'),
  db.from('post_chapters').select('views')
 ]);
 if(p.error)throw p.error;if(c.error)throw c.error;if(ch.error)throw ch.error;
 const a=p.data||[],published=a.filter(x=>x.status==='published'),active=a.filter(x=>x.status!=='trash');
 const postViews=published.reduce((n,x)=>n+(Number(x.views)||0),0),chapterViews=(ch.data||[]).reduce((n,x)=>n+(Number(x.views)||0),0);
 const avg=published.length?Math.round(postViews/published.length):0;
 const top=[...published].sort((x,y)=>(Number(y.views)||0)-(Number(x.views)||0)).slice(0,8);
 const now=new Date(),from=new Date(now);from.setDate(now.getDate()-13);from.setHours(0,0,0,0);
 const daily=Array.from({length:14},(_,i)=>{const d=new Date(from);d.setDate(from.getDate()+i);return {label:d.toLocaleDateString('vi-VN',{day:'2-digit',month:'2-digit'}),count:0}});
 a.filter(x=>x.status==='published'&&x.published_at).forEach(x=>{const dt=new Date(x.published_at);dt.setHours(0,0,0,0);const i=Math.round((dt-from)/86400000);if(i>=0&&i<14)daily[i].count++});
 const max=Math.max(1,...daily.map(x=>x.count));
 const bars=daily.map(x=>'<div class="dash-bar-col" title="'+x.label+': '+x.count+' bài xuất bản"><div class="dash-bar" style="height:'+Math.max(3,x.count/max*100)+'%"></div><small>'+x.label+'</small></div>').join('');
 const scheduled=a.filter(x=>x.status==='draft'&&x.scheduled_at).length;
 if(page!=='dashboard'||viewAtStart!=='dashboard'||versionAtStart!==pageRenderVersion)return;
 $('#content').innerHTML='<div class="row between"><div><h1>Dashboard Tenant</h1><p class="sub">Tổng quan vận hành nội dung StoryOrange · dữ liệu đồng bộ trực tiếp từ Supabase</p></div><span class="pill success">● Supabase kết nối</span></div><div class="grid stats">'+[
  ['TỔNG BÀI VIẾT',active.length],['ĐANG XUẤT BẢN',published.length],['TỔNG LƯỢT XEM TRUYỆN',postViews.toLocaleString('vi-VN')],['LƯỢT XEM CHƯƠNG',chapterViews.toLocaleString('vi-VN')],['TRUNG BÌNH VIEW / BÀI',avg.toLocaleString('vi-VN')],['BÀI HẸN LỊCH',scheduled]
 ].map(x=>'<div class="stat"><small>'+x[0]+'</small><strong>'+x[1]+'</strong><div class="trend">● Dữ liệu thực</div></div>').join('')+'</div><div class="dashboard-grid"><section class="panel"><h3>Post Views Overview</h3><div class="dash-kpis"><div><small>PUBLISHED POSTS</small><strong>'+published.length.toLocaleString('vi-VN')+'</strong></div><div><small>TOTAL POST VIEWS</small><strong>'+postViews.toLocaleString('vi-VN')+'</strong></div><div><small>AVERAGE VIEWS / POST</small><strong>'+avg.toLocaleString('vi-VN')+'</strong></div></div><p class="hint">Lượt xem là tổng tích lũy hiện có trên từng bài viết và chương.</p></section><section class="panel"><div class="row between"><div><h3>Bài viết xuất bản theo ngày</h3><p class="hint">14 ngày gần nhất · đếm theo ngày xuất bản</p></div><button class="outline smallbtn" onclick="go(\'posts\')">Xem bài viết</button></div><div class="dash-chart">'+bars+'</div></section></div><section class="panel"><div class="row between"><h3>Top Viewed Posts</h3><button class="outline smallbtn" onclick="go(\'posts\')">Quản lý nội dung</button></div><div class="top-post-list">'+(top.length?top.map((x,i)=>'<div class="top-post"><span class="top-rank">'+(i+1)+'</span><div class="top-post-info"><b>'+esc(x.title)+'</b><small>/'+esc(x.slug)+'</small><div class="top-track"><i style="width:'+Math.max(2,(Number(x.views)||0)/(Number(top[0]?.views)||1)*100)+'%"></i></div></div><strong>'+Number(x.views||0).toLocaleString('vi-VN')+'</strong></div>').join(''):'<p class="hint">Chưa có dữ liệu.</p>')+'</div></section><section class="panel"><h3>Phiên đăng nhập</h3><p>'+esc(session.user.email)+' · Vai trò: <b>'+esc(profile.role)+'</b></p><p class="hint">Biểu đồ dùng số bài đã xuất bản theo ngày. Biểu đồ lượt xem theo ngày như StoryCore cần thêm bảng ghi nhận sự kiện view theo ngày ở website đọc truyện.</p></section>';
}

let postsCacheAt=0,categoriesCacheAt=0,postsRequest=null,categoriesRequest=null;
async function loadP(force=false){
 if(!force&&P.length&&Date.now()-postsCacheAt<12000)return P;
 if(postsRequest)return postsRequest;
 postsRequest=(async()=>{const {data,error}=await db.from('posts').select('*').order('created_at',{ascending:false});if(error)throw error;P=data||[];postsCacheAt=Date.now();return P})();
 try{return await postsRequest}finally{postsRequest=null}
}
async function loadC(force=false){
 if(!force&&C.length&&Date.now()-categoriesCacheAt<60000)return C;
 if(categoriesRequest)return categoriesRequest;
 categoriesRequest=(async()=>{const {data,error}=await db.from('categories').select('*').order('name');if(error)throw error;C=data||[];categoriesCacheAt=Date.now();return C})();
 try{return await categoriesRequest}finally{categoriesRequest=null}
}
function invalidatePostCache(){postsCacheAt=0}
function invalidateCategoryCache(){categoriesCacheAt=0}
function canEditPost(p){return can('Admin','Editor')||(can('Author')&&p.created_by===session.user.id&&p.status==='draft')}
function readerShareSlug(value){let slug=String(value||'').trim();if(slug.length<=180)return slug;let hash=2166136261;for(let i=0;i<slug.length;i++){hash^=slug.charCodeAt(i);hash=Math.imul(hash,16777619)}return slug.slice(0,160)+'-'+(hash>>>0).toString(36)}
async function copyPostUrl(id){
 const p=P.find(x=>x.id===id);
 if(!p)return;
 if(p.status!=='published')return toast('Bài viết chưa xuất bản nên chưa có URL công khai');
 const baseRaw=String(cfg.READER_SITE_URL||'https://storyorange.github.io/Web/');
 const base=baseRaw.endsWith('/')?baseRaw.slice(0,-1):baseRaw;
 const slug=readerShareSlug(p.slug);
 if(!slug)return toast('Bài viết chưa có slug');
 const url=base+'/story.html?slug='+encodeURIComponent(String(p.slug||'').trim());
 let copied=false;
 try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);copied=true}}catch(e){}
 if(!copied){
  const input=document.createElement('textarea');input.value=url;input.setAttribute('readonly','');input.style.position='fixed';input.style.opacity='0';document.body.appendChild(input);input.select();copied=document.execCommand('copy');input.remove();
 }
 toast(copied?'Đã sao chép URL truyện — mở thẳng trang đọc':'Không thể tự sao chép. Hãy thử lại');
}
let postMode='active',editing=null,lang='EN',autoSaveTimer=null,slugManuallyEdited=false,postPage=0,postListScrollY=0,chapterBatchSaving=false,postSortKey='created_at',postSortDir='desc';const postPageSize=25;
function postSortHeader(label,key){const active=postSortKey===key,mark=active?(postSortDir==='asc'?'↑':'↓'):'↕';return '<th><button type="button" class="table-sort'+(active?' active':'')+'" onclick="sortPostsBy(\''+key+'\')" aria-label="Sắp xếp theo '+label+'" title="Sắp xếp theo '+label+'">'+label+' <span aria-hidden="true">'+mark+'</span></button></th>'}
function sortPostsBy(key){if(postSortKey===key)postSortDir=postSortDir==='asc'?'desc':'asc';else{postSortKey=key;postSortDir=(key==='views'||key==='date')?'desc':'asc'}postPage=0;posts()}
async function posts(){
 const viewAtStart=page,versionAtStart=pageRenderVersion,postsRequestId=++postsRenderSequence;
 await loadP();await loadC();
 let creatorNames={};if(can('Admin')){if(profileNamesCache&&Date.now()-profileNamesCacheAt<60000)creatorNames=profileNamesCache;else{const pr=await db.from('profiles').select('id,display_name');if(!pr.error){creatorNames=Object.fromEntries((pr.data||[]).map(x=>[x.id,x.display_name||x.id.slice(0,8)]));profileNamesCache=creatorNames;profileNamesCacheAt=Date.now()}}}
 const q=window.postQuery||'',status=window.postStatus||'',cat=window.postCategory||'',type=window.postType||'';
 const arr=P.filter(p=>(postMode==='trash'?p.status==='trash':postMode==='all'?true:p.status!=='trash')&&(!q||(p.title+' '+p.slug).toLowerCase().includes(q.toLowerCase()))&&(!status||p.status===status)&&(!cat||p.category===cat)&&(!type||p.post_type===type));
 arr.sort((a,b)=>{let av,bv;switch(postSortKey){case'title':av=a.title||'';bv=b.title||'';break;case'creator':av=creatorNames[a.created_by]||(a.created_by===session.user.id?'Bạn':a.created_by||'');bv=creatorNames[b.created_by]||(b.created_by===session.user.id?'Bạn':b.created_by||'');break;case'category':av=a.category||'';bv=b.category||'';break;case'status':av=a.status||'';bv=b.status||'';break;case'views':av=Number(a.views)||0;bv=Number(b.views)||0;break;case'date':default:av=new Date(a.published_at||a.created_at||0).getTime()||0;bv=new Date(b.published_at||b.created_at||0).getTime()||0;break}const cmp=typeof av==='number'&&typeof bv==='number'?av-bv:String(av).localeCompare(String(bv),'vi',{numeric:true,sensitivity:'base'});return postSortDir==='asc'?cmp:-cmp});
 const pages=Math.max(1,Math.ceil(arr.length/postPageSize));if(postPage>=pages)postPage=pages-1;const pageRows=arr.slice(postPage*postPageSize,(postPage+1)*postPageSize);
 const rows=pageRows.map(p=>'<tr><td>'+(p.image_url?'<img class="thumb" src="'+esc(p.image_url)+'" alt="">':'<div class="thumb"></div>')+'</td><td><b>'+esc(p.title)+'</b><div class="hint">/'+esc(p.slug)+'</div></td><td><code>'+esc(creatorNames[p.created_by]||(p.created_by===session.user.id?'Bạn':(p.created_by||'').slice(0,8)))+'</code></td><td>'+esc(p.category||'Không có danh mục')+'</td><td><span class="pill '+(p.status==='published'?'success':'')+'">'+(p.status==='published'?'Đã xuất bản':p.status==='trash'?'Thùng rác':'Bản nháp')+'</span></td><td>'+(p.views||0).toLocaleString('vi-VN')+'</td><td>'+new Date(p.published_at||p.created_at).toLocaleDateString('vi-VN')+'</td><td class="actions">'+(canEditPost(p)?'<button class="icon-btn" aria-label="Xem bài viết" title="Xem bài viết" onclick="openReaderPost(\''+p.id+'\')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3h7v7M21 3l-9 9"/><path d="M19 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6"/></svg></button>':'')+(p.status==='published'?'<button class="icon-btn" aria-label="Sao chép URL" title="Sao chép URL" onclick="copyPostUrl(\''+p.id+'\')">⧉</button>':'')+(canEditPost(p)?'<button class="icon-btn" aria-label="Sửa bài viết" title="Sửa bài viết" onclick="editPost(\''+p.id+'\')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 4 1-4Z"/></svg></button>':'')+(can('Admin','Editor')?(p.status==='trash'?'<button class="icon-btn" title="Khôi phục" onclick="restorePost(\''+p.id+'\')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 8v5l3 2"/></svg></button>':'<button class="icon-btn danger" title="Chuyển vào thùng rác" onclick="trashPost(\''+p.id+'\')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/></svg></button>'):'')+'</td></tr>').join('');
 if(page!=='posts'||viewAtStart!=='posts'||versionAtStart!==pageRenderVersion||postsRequestId!==postsRenderSequence)return;
 $('#content').innerHTML='<div class="row between"><div><h1>Bài viết</h1><p class="sub">Quản lý bài viết, chương và phân phối nội dung.</p></div><div class="row"><input id="postSearch" placeholder="⌕ Tìm tiêu đề hoặc slug..." value="'+esc(q)+'" style="min-width:250px"><button class="outline" onclick="togglePostFilters()">☷ Bộ lọc</button>'+(can('Admin','Editor','Author')?'<button class="primary" onclick="editPost()">＋ Bài viết mới</button>':'')+'</div></div><div class="toolbar"><button class="outline" onclick="setPostMode(\'active\')">▣ Đang hoạt động</button><button class="outline" onclick="setPostMode(\'trash\')">▤ Thùng rác</button><button class="outline" onclick="setPostMode(\'all\')">Tất cả</button><span class="hint">'+arr.length+' mục</span></div><div id="postFilters" class="toolbar '+(window.filtersOpen?'':'hidden')+'"><select id="statusFilter"><option value="">Mọi trạng thái</option><option value="draft" '+(status==='draft'?'selected':'')+'>Bản nháp</option><option value="published" '+(status==='published'?'selected':'')+'>Đã xuất bản</option></select><select id="catFilter"><option value="">Mọi danh mục</option>'+C.map(x=>'<option value="'+esc(x.name)+'" '+(cat===x.name?'selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select><select id="typeFilter"><option value="">Mọi loại</option><option value="post" '+(type==='post'?'selected':'')+'>Bài thường</option><option value="chapter" '+(type==='chapter'?'selected':'')+'>Chương</option></select><button class="outline" onclick="clearPostFilters()">Xóa lọc</button></div><div class="table-wrap"><table><thead><tr><th>ẢNH</th>'+postSortHeader('TIÊU ĐỀ','title')+postSortHeader('NGƯỜI TẠO','creator')+postSortHeader('DANH MỤC','category')+postSortHeader('TRẠNG THÁI','status')+postSortHeader('LƯỢT XEM','views')+postSortHeader('NGÀY','date')+'<th>HÀNH ĐỘNG</th></tr></thead><tbody>'+(rows||'<tr><td colspan="8" style="text-align:center;padding:38px">Chưa có bài viết.</td></tr>')+'</tbody></table></div><div class="pagination"><button class="outline smallbtn" '+(postPage===0?'disabled':'')+' onclick="changePostPage(-1)">← Trước</button><span class="hint">Trang '+(postPage+1)+' / '+pages+'</span><button class="outline smallbtn" '+(postPage+1>=pages?'disabled':'')+' onclick="changePostPage(1)">Sau →</button></div>';
 $('#postSearch').onchange=e=>{window.postQuery=e.target.value;postPage=0;posts()};$('#postSearch').onkeydown=e=>{if(e.key==='Enter'){window.postQuery=e.target.value;postPage=0;posts()}};['statusFilter','catFilter','typeFilter'].forEach(id=>{const el=$('#'+id);if(el)el.onchange=()=>{window.postStatus=$('#statusFilter').value;window.postCategory=$('#catFilter').value;window.postType=$('#typeFilter').value;postPage=0;posts()}});
}
function changePostPage(delta){postPage=Math.max(0,postPage+delta);posts()}
function setPostMode(m){postMode=m;postPage=0;posts()}
function togglePostFilters(){window.filtersOpen=!window.filtersOpen;$('#postFilters').classList.toggle('hidden',!window.filtersOpen)}
function clearPostFilters(){window.postStatus='';window.postCategory='';window.postType='';window.postQuery='';postPage=0;posts()}
function slugify(v){return String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}
function editPost(id){
 if(page==='posts')postListScrollY=window.scrollY||document.documentElement.scrollTop||0;
 if(!can('Admin','Editor','Author'))return toast('Vai trò hiện tại không được tạo bài');
 let p=P.find(x=>x.id===id)||{title:'',slug:'',status:'published',category:'',content:'',image_url:'',seo_title:'',seo_description:'',lang:'EN',post_type:'post',aliases:[],translations:{},intro_content:'',audio_youtube_url:'',skip_intro:false,published_at:null};
 if(id&&!canEditPost(p))return toast('Bạn chỉ được sửa bản nháp của chính mình');
 editing=id||null;slugManuallyEdited=!!(id&&p.slug);lang=p.lang||'EN';window.postDraft={...p,translations:p.translations||{},aliases:p.aliases||[]};
 const tr=window.postDraft.translations[lang]||{},title=tr.title??p.title??'',content=tr.content??p.content??'';
 $('#modalBox').classList.add('post-editor-modal');
 $('#modalBody').innerHTML='<div class="clone-box"><label>NHẬP NỘI DUNG TỪ URL</label><div class="row"><input id="pUrl" placeholder="https://example.com/blog/post"><button class="outline" onclick="clonePostFromUrl()">▣ Nhập nội dung</button></div><p class="hint">Trang nguồn cần cho phép truy cập từ trình duyệt (CORS).</p></div><div class="post-editor-head"><div><h1>'+(id?'Sửa bài viết':'Bài viết mới')+'</h1><p class="sub">Soạn thảo, phân chương và tối ưu SEO</p></div><div class="row"><span class="hint" id="autosaveState">Chưa lưu</span><button class="primary" onclick="savePost()">▣ Lưu bài viết</button></div></div><div class="post-editor-layout"><main class="post-editor-main"><div class="row langtabs"><b>NGÔN NGỮ:</b>'+['EN','VI','ZH','KO'].map(x=>'<button class="outline '+(lang===x?'active':'')+'" onclick="switchPostLang(\''+x+'\')">'+x+'</button>').join('')+'</div><div class="field"><label>TIÊU ĐỀ CHIẾN DỊCH ('+lang+')</label><input id="pTitle" class="title-input" value="'+esc(title)+'" placeholder="Nhập tiêu đề..." oninput="autoSlug();updateSeoPreview();schedulePostAutosave()"></div><div class="field"><label>SLUG / ĐƯỜNG DẪN</label><div class="row"><input id="pSlug" value="'+esc(p.slug)+'" placeholder="ten-bai-viet" oninput="slugManuallyEdited=true;updateSeoPreview();schedulePostAutosave()"><button class="outline" onclick="autoSlug(true)">✦ Tạo lại URL</button></div></div><div class="alias-row"><label>SLUG THAY THẾ / ALIAS</label><div class="row"><input id="pAlias" placeholder="Nhập alias rồi nhấn Thêm"><button class="outline" onclick="addPostAlias()">＋ Thêm alias</button></div><div id="aliasList" class="alias-list">'+renderAliases()+'</div></div><div class="form-card" style="margin:14px 0"><label>GIỚI THIỆU / MÔ TẢ TRUYỆN</label><textarea id="pIntro" rows="4" placeholder="Mô tả truyện..." oninput="schedulePostAutosave()">'+esc(p.intro_content||'')+'</textarea><label>URL AUDIO YOUTUBE</label><input id="pAudio" value="'+esc(p.audio_youtube_url||'')+'" placeholder="https://www.youtube.com/watch?v=..." oninput="schedulePostAutosave()"><label style="display:flex;gap:9px;align-items:center"><input id="pSkipIntro" type="checkbox" '+(p.skip_intro?'checked':'')+'> Bỏ qua giới thiệu — chuyển thẳng tới Chương 1</label></div><div class="field"><label>CHẾ ĐỘ NỘI DUNG</label><div class="segmented"><button id="normalMode" class="'+(p.post_type!=='chapter'?'active':'')+'" onclick="setPostType(\'post\')">Bình thường</button><button id="chapterMode" class="'+(p.post_type==='chapter'?'active':'')+'" onclick="setPostType(\'chapter\')">Chương</button></div></div><div class="row between" style="margin:14px 0;flex-wrap:wrap"><b>PHÂN TÁCH NỘI DUNG THÀNH CHƯƠNG</b><div class="row"><button class="primary" onclick="splitChaptersFast()">⚡ Tách chương nhanh</button><button class="outline" onclick="analyzeChaptersAI()">✦ AI phân tích</button></div></div><div class="editor-tools">'+['↶','↷','B','I','U','≡','H1','H2','•','1.','🔗','❞','▧','▶','—'].map((x,i)=>'<button title="'+x+'" onclick="formatEditor('+i+')">'+x+'</button>').join('')+'</div><div id="pContent" class="editor post-content-editor" contenteditable="true" data-placeholder="Viết nội dung của bạn ở đây..." oninput="schedulePostAutosave()">'+clean(content)+'</div><div class="row between" style="margin-top:12px"><button class="outline" onclick="analyzeChapters()">▤ Phân tích chương</button><span class="hint">Kiểm tra thứ tự, chương trống, độ dài và thời gian đọc</span></div><div id="chapterAnalysis" class="analysis-panel hidden"></div><section id="chapterManager" class="form-card" style="margin-top:24px"><div class="row between" style="flex-wrap:wrap"><div><b>QUẢN LÝ CHƯƠNG</b><div class="hint">Lưu từng chương hoặc lưu hàng loạt. Chương mới mặc định xuất bản.</div></div><div class="row chapter-manager-actions"><button class="outline" onclick="saveAllChapters()">Lưu tất cả thay đổi</button><button class="outline" onclick="savePostKeepEditor()">Lưu truyện</button><button class="primary" onclick="addChapter()">＋ Thêm chương</button></div></div><div id="chapterList" style="margin-top:14px">Đang tải chương...</div><div class="row chapter-manager-bottom-actions" style="justify-content:flex-end;margin-top:16px;padding-top:14px;border-top:1px solid var(--line)"><button class="outline" onclick="savePostKeepEditor()">Lưu truyện</button><button class="primary" onclick="saveAllChapters()">Lưu tất cả chương</button></div></section></main><aside class="post-editor-side"><section class="form-card"><h3>ẢNH ĐẠI DIỆN</h3><div class="cover-preview" id="coverPreview">'+(p.image_url?'<img src="'+esc(p.image_url)+'">':'<span>▧<br>CHỌN ẢNH</span>')+'</div><div class="row"><button type="button" class="outline smallbtn" onclick="openMediaPicker()">Chọn từ thư viện</button><label class="outline upload-label">Tải ảnh từ máy<input id="pImageFile" type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onchange="uploadPostCover(this)"></label></div><label>HOẶC DÁN URL</label><input id="pImage" value="'+esc(p.image_url||'')+'" placeholder="https://..." oninput="updateCoverPreview();schedulePostAutosave()"></section><section class="form-card"><h3>THIẾT LẬP XUẤT BẢN</h3><label>TRẠNG THÁI HIỆN TẠI</label><select id="pStatus" onchange="schedulePostAutosave()"><option value="draft" '+(p.status==='draft'?'selected':'')+'>Bản nháp</option><option value="published" '+(p.status==='published'?'selected':'')+(can('Admin','Editor')?'':' disabled')+'>Đã xuất bản</option><option value="trash" '+(p.status==='trash'?'selected':'')+(can('Admin','Editor')?'':' disabled')+'>Thùng rác</option></select><label>NGÀY XUẤT BẢN</label><input id="pDate" type="datetime-local" value="'+(p.published_at?new Date(p.published_at).toISOString().slice(0,16):'')+'" onchange="schedulePostAutosave()"><label>LỊCH XUẤT BẢN (cần scheduler)</label><input id="pSchedule" type="datetime-local" value="'+(p.scheduled_at?new Date(p.scheduled_at).toISOString().slice(0,16):'')+'" onchange="schedulePostAutosave()"><label style="display:flex;gap:8px;align-items:center"><input id="pFeatured" type="checkbox" '+(p.featured?'checked':'')+'> Đánh dấu nổi bật</label><label>DANH MỤC</label><select id="pCategory"><option value="">Không có danh mục</option>'+C.map(x=>'<option '+(p.category===x.name?'selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select></section><section class="form-card"><div class="row between"><h3>CÀI ĐẶT SEO</h3><span class="pill">'+lang+'</span></div><label>TIÊU ĐỀ SEO <small id="seoTitleCount">0/60</small></label><input id="pSeo" maxlength="60" value="'+esc(p.seo_title||'')+'" placeholder="Mặc định: Dùng tiêu đề bài viết" oninput="updateSeoPreview()"><label>MÔ TẢ SEO <small id="seoDescCount">0/160</small></label><textarea id="pDesc" maxlength="160" placeholder="Mặc định: Tự trích đoạn từ nội dung" oninput="updateSeoPreview()">'+esc(p.seo_description||'')+'</textarea><div class="seo-preview"><small>XEM TRƯỚC TÌM KIẾM</small><b id="seoPreviewTitle">'+esc(p.seo_title||title||'Tiêu đề bài viết của bạn')+'</b><span id="seoPreviewUrl">storyorange.com/blog/'+esc(p.slug||'slug')+'</span><p id="seoPreviewDesc">'+esc(p.seo_description||'Nhập mô tả tùy chỉnh để xem trên Google...')+'</p></div></section><div class="row between"><button class="outline" onclick="closePostEditor()">Hủy</button><button class="primary" onclick="savePost()">Lưu bài viết</button></div><button type="button" class="outline live-preview-trigger" onclick="openLivePreview()">◉ Xem trước trên website</button></aside></div>';
 $('#modalBox').style.width='min(1500px,98vw)';$('#modalBox').style.maxHeight='96vh';$('#modalBox').style.padding='24px';openModal();updateSeoPreview();$('#chapterManager').classList.toggle('hidden',p.post_type!=='chapter');loadChapterManager();
}

let livePreviewTimer=null;
function buildLivePreviewDocument(){
 const title=$('#pTitle')?.value.trim()||'Untitled story';
 const category=$('#pCategory')?.value||'Story';
 const image=safeHttpsUrl($('#pImage')?.value||'');
 const intro=$('#pIntro')?.value||'';
 const isChapter=window.postDraft?.post_type==='chapter'||editorChapters.length>0;
 let chapterTitle='Chapter 1';
 let chapterContent=$('#pContent')?.innerHTML||'';
 let chapterImage='';
 if(isChapter&&editorChapters.length){
  const first=editorChapters[0];
  chapterTitle=$('#chapterTitle-'+first.id)?.value||first.title||'Chapter 1';
  chapterContent=$('#chapterContent-'+first.id)?.value??first.content??'';
  chapterImage=safeHttpsUrl($('#chapterImage-'+first.id)?.value||first.image_url||'');
 }
 const body=clean(chapterContent);
 const introHtml=intro?'<section class="story-intro">'+clean(intro)+'</section>':'';
 const cover=image?'<img class="reader-cover" src="'+esc(image)+'" alt="">':'';
 const chapterCover=chapterImage?'<img class="reader-cover" src="'+esc(chapterImage)+'" alt="">':'';
 const chapterList=isChapter&&editorChapters.length?'<section class="toc"><h3>Chapters</h3><div class="toc-list">'+editorChapters.map((c,i)=>'<span>'+esc($('#chapterTitle-'+c.id)?.value||c.title||('Chapter '+(i+1)))+'</span>').join('')+'</div></section>':'';
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+' — StoryOrange</title><link rel="stylesheet" href="https://storyorange.github.io/Web/assets/styles.css?v=20261218-responsive-seo-1"><style>body{background:#fff9f2}.preview-ribbon{position:sticky;top:0;z-index:30;padding:8px 14px;text-align:center;background:#fff0df;color:#a54d1d;border-bottom:1px solid #f0dfd1;font:700 11px system-ui}.reader-head h1{overflow-wrap:anywhere}.chapter-text{white-space:normal}.toc-list span{padding:8px;color:#88766b;font-size:12px;border-radius:7px}.preview-meta{font-size:11px;color:#88766b;text-align:center;margin-bottom:12px}</style></head><body><div class="preview-ribbon">LIVE PREVIEW · Bản xem trước, chưa xuất bản</div><header class="site-header"><div class="nav wrap"><a class="brand"><span class="brand-mark">O</span> StoryOrange</a><nav><a>Home</a><a>Latest stories</a><a>Blog</a></nav></div></header><main class="wrap reader-wrap"><div class="breadcrumbs">Home / '+esc(category)+' / '+esc(title)+'</div><header class="reader-head">'+cover+'<div class="preview-meta">'+esc(category)+' · '+esc(window.postDraft?.lang||'EN')+'</div><h1>'+esc(title)+'</h1>'+(intro?'<p>'+esc(intro.replace(/<[^>]*>/g,'').slice(0,240))+'</p>':'')+'</header>'+introHtml+chapterList+'<div class="chapter-nav"><span class="meta">'+esc(chapterTitle)+'</span><span class="meta">Preview</span></div><article class="chapter-text"><h2>'+esc(chapterTitle)+'</h2>'+chapterCover+body+'</article></main><footer class="site-footer"><div class="wrap footer-inner"><a class="brand"><span class="brand-mark">O</span> StoryOrange</a><small>© StoryOrange</small></div></footer></body></html>';
}
function refreshLivePreview(){
 const frame=$('#livePreviewFrame');if(!frame)return;
 frame.srcdoc=buildLivePreviewDocument();
}
function scheduleLivePreviewRefresh(){
 if(!$('#livePreviewFrame'))return;
 clearTimeout(livePreviewTimer);
 livePreviewTimer=setTimeout(refreshLivePreview,220);
}
function openLivePreview(){
 let overlay=$('#livePreviewOverlay');
 if(!overlay){
  overlay=document.createElement('div');overlay.id='livePreviewOverlay';overlay.className='live-preview-overlay';
  overlay.innerHTML='<div class="live-preview-window"><div class="live-preview-bar"><div><b>◉ Xem trước website</b><small>Đang lấy dữ liệu trực tiếp từ biểu mẫu CMS · Không lưu bài</small></div><button type="button" class="outline" onclick="closeLivePreview()">Đóng xem trước ×</button></div><iframe id="livePreviewFrame" title="Bản xem trước StoryOrange"></iframe></div>';
  document.body.appendChild(overlay);
  overlay.addEventListener('input',e=>{});
 }
 overlay.classList.add('show');
 refreshLivePreview();
}
function closeLivePreview(){
 clearTimeout(livePreviewTimer);
 $('#livePreviewOverlay')?.classList.remove('show');
}
document.addEventListener('input',e=>{
 if(!$('#livePreviewOverlay.show'))return;
 if(e.target.closest('#modalBody'))scheduleLivePreviewRefresh();
},true);

function closePostEditor(){clearTimeout(autoSaveTimer);$('#modalBox').classList.remove('post-editor-modal');$('#modalBox').style.width='';$('#modalBox').style.maxHeight='';$('#modalBox').style.padding='';closeModal()}
function closePostEditorForNavigation(){clearTimeout(autoSaveTimer);$('#modalBox').classList.remove('post-editor-modal');$('#modalBox').style.width='';$('#modalBox').style.maxHeight='';$('#modalBox').style.padding='';closeModal()}
function renderAliases(){return (window.postDraft?.aliases||[]).map((a,i)=>'<span class="alias-chip">'+esc(a)+' <button onclick="removePostAlias('+i+')">×</button></span>').join('')}
function addPostAlias(){let v=$('#pAlias').value.trim();if(!v)return;window.postDraft.aliases=window.postDraft.aliases||[];if(!window.postDraft.aliases.includes(v))window.postDraft.aliases.push(v);$('#pAlias').value='';$('#aliasList').innerHTML=renderAliases()}
function removePostAlias(i){window.postDraft.aliases.splice(i,1);$('#aliasList').innerHTML=renderAliases()}
function switchPostLang(l){let d=window.postDraft;d.translations=d.translations||{};d.translations[lang]={title:$('#pTitle').value,content:$('#pContent').innerHTML};lang=l;let t=d.translations[l]||{};$('#pTitle').value=t.title??(l===d.lang?d.title:'');$('#pContent').innerHTML=clean(t.content??(l===d.lang?d.content:''));$$('.langtabs button').forEach(b=>b.classList.toggle('active',b.textContent===l));updateSeoPreview()}
function setPostType(t){window.postDraft.content_mode=t;window.postDraft.post_type=t;$('#normalMode').classList.toggle('active',t==='post');$('#chapterMode').classList.toggle('active',t==='chapter');$('#chapterManager').classList.toggle('hidden',t!=='chapter');if(t==='chapter')loadChapterManager()}
function autoSlug(force=false){const el=$('#pSlug'),title=$('#pTitle')?.value||'';if(force||!slugManuallyEdited){const next=slugify(title);if(next)el.value=next}updateSeoPreview();return el?.value||''}
function formatEditor(i){const commands=['undo','redo','bold','italic','underline','justifyLeft','formatBlock','formatBlock','insertUnorderedList','insertOrderedList','createLink','formatBlock','insertImage','insertHTML','insertHorizontalRule'];if(i===6||i===7)document.execCommand('formatBlock',false,i===6?'H1':'H2');else if(i===10){let u=prompt('Nhập URL liên kết');if(u&&/^https?:\/\//i.test(u))document.execCommand('createLink',false,u)}else if(i===12){let u=prompt('URL ảnh');if(u&&/^https?:\/\//i.test(u))document.execCommand('insertImage',false,u)}else if(i===13){let u=prompt('URL video YouTube');if(u&&/^https?:\/\//i.test(u))document.execCommand('insertHTML',false,'<p><a href="'+esc(u)+'" target="_blank" rel="noopener">▶ Xem video</a></p>')}else document.execCommand(commands[i],false)}
function updateCoverPreview(){let u=safeHttpsUrl($('#pImage').value);$('#coverPreview').innerHTML=u?'<img src="'+esc(u)+'" alt="" onerror="this.parentElement.textContent=&quot;Không tải được ảnh&quot;">':'<span>▧<br>CHỌN ẢNH</span>'}
async function openMediaPicker(){
 try{
  const {data,error}=await db.storage.from('cms-media').list('',{limit:200,sortBy:{column:'created_at',order:'desc'}});
  if(error)throw error;
  const files=(data||[]).filter(f=>f.name&&!f.name.endsWith('/'));
  const html=files.map(f=>{const u=db.storage.from('cms-media').getPublicUrl(f.name).data.publicUrl;return '<button type="button" class="media-pick" onclick="chooseMediaImage('+JSON.stringify(u).replace(/"/g,'&quot;')+')"><img src="'+esc(u)+'" alt=""><small>'+esc(f.name)+'</small></button>'}).join('');
  $('#modalBox').classList.remove('post-editor-modal');$('#modalBox').style.width='min(1100px,96vw)';$('#modalBox').style.maxHeight='90vh';$('#modalBody').innerHTML='<div class="row between"><div><h2>Chọn ảnh từ thư viện</h2><p class="hint">Ảnh trong Supabase Storage · cms-media</p></div><button class="outline" onclick="closeModal()">Đóng</button></div><div class="media-picker-grid">'+(html||'<p>Thư viện chưa có ảnh.</p>')+'</div>';openModal();
 }catch(e){err(e)}
}
function chooseMediaImage(url){$('#pImage').value=url;updateCoverPreview();schedulePostAutosave();closeModal();$('#modalBox').classList.add('post-editor-modal')}
async function uploadPostCover(input){let f=input.files?.[0];if(!f)return;if(f.size>5*1024*1024||!/^image\/(jpeg|png|webp|gif)$/.test(f.type))return toast('Chỉ nhận JPG/PNG/WEBP/GIF tối đa 5MB');try{let path=session.user.id+'/'+crypto.randomUUID()+'-'+f.name.replace(/[^a-zA-Z0-9._-]/g,'_');let {error}=await db.storage.from('cms-media').upload(path,f,{contentType:f.type,upsert:false});if(error)throw error;let url=db.storage.from('cms-media').getPublicUrl(path).data.publicUrl;$('#pImage').value=url;updateCoverPreview();toast('Đã tải ảnh lên Storage')}catch(e){err(e)}}
function updateSeoPreview(){if(!$('#pTitle'))return;let t=$('#pSeo').value||$('#pTitle').value||'Tiêu đề bài viết của bạn',d=$('#pDesc').value||($('#pContent').innerText||'').slice(0,155),s=$('#pSlug').value||'slug';$('#seoPreviewTitle').textContent=t;$('#seoPreviewUrl').textContent=(cfg.READER_SITE_URL||'https://storyorange.github.io/Web/').replace(/\/$/,'')+'/story.html?slug='+encodeURIComponent(s);$('#seoPreviewDesc').textContent=d||'Nhập mô tả tùy chỉnh để xem trên Google...';$('#seoTitleCount').textContent=$('#pSeo').value.length+'/60';$('#seoDescCount').textContent=$('#pDesc').value.length+'/160'}
async function clonePostFromUrl(){const url=$('#pUrl').value.trim();if(!/^https?:\/\//i.test(url))return toast('Vui lòng nhập URL hợp lệ');try{toast('Đang tải nội dung URL...');const res=await fetch(url);if(!res.ok)throw Error('HTTP '+res.status);const doc=new DOMParser().parseFromString(await res.text(),'text/html'),title=doc.querySelector('h1')?.textContent||doc.title||'',desc=doc.querySelector('meta[name="description"]')?.content||'',img=doc.querySelector('meta[property="og:image"]')?.content||'',body=doc.querySelector('article')||doc.querySelector('main')||doc.body;$('#pTitle').value=title.trim();$('#pContent').innerHTML=clean(body.innerHTML);$('#pDesc').value=desc;if(img)$('#pImage').value=new URL(img,url).href;autoSlug(true);updateCoverPreview();updateSeoPreview();toast('Đã nhập nội dung từ URL')}catch(e){toast('Không thể lấy URL (có thể do CORS). Hãy tải nội dung và dán thủ công.')}}

let editorChapters=[];
async function loadChapterManager(){
 const host=$('#chapterList');if(!host)return;
 if(!editing){host.innerHTML='<p class="hint">Hãy lưu thông tin truyện trước, sau đó thêm các chương.</p>';return}
 host.textContent='Đang tải chương...';
 try{const {data,error}=await db.from('post_chapters').select('*').eq('post_id',editing).order('sort_order',{ascending:true}).order('chapter_number',{ascending:true});if(error)throw error;editorChapters=data||[];renderChapterManager();if(editorChapters.length){window.postDraft.content_mode='chapter';$('#normalMode')?.classList.remove('active');$('#chapterMode')?.classList.add('active');$('#chapterManager')?.classList.remove('hidden')}}catch(e){host.innerHTML='<p class="hint">Không tải được chương: '+esc(e.message)+'</p>';console.error(e)}
}
function renderChapterManager(){
 const host=$('#chapterList');if(!host)return;
 if(!editorChapters.length){host.innerHTML='<p class="hint">Chưa có chương. Nhấn “Thêm chương” hoặc dùng AI tách chương.</p>';return}
 host.innerHTML=editorChapters.map((c,i)=>'<details class="chapter-item" data-chapter-id="'+esc(c.id)+'" draggable="true" ondragstart="chapterDragStart(event,\''+c.id+'\')" ondragover="chapterDragOver(event)" ondrop="chapterDrop(event,\''+c.id+'\')" ondragend="chapterDragEnd(event)" style="border:1px solid var(--line);border-radius:12px;padding:12px;margin:10px 0"><summary style="cursor:grab;display:flex;gap:12px;align-items:center"><span title="Kéo để sắp xếp" class="chapter-drag-handle">⠿</span><span class="pill">'+String(c.chapter_number).padStart(2,'0')+'</span><b style="flex:1">'+esc(c.title)+'</b><span class="hint">👁 '+(c.views||0)+'</span><span class="pill">'+(c.status==='published'?'Đã xuất bản':c.status==='trash'?'Thùng rác':'Bản nháp')+'</span></summary><div style="padding-top:12px"><label>TIÊU ĐỀ CHƯƠNG</label><input id="chapterTitle-'+c.id+'" value="'+esc(c.title)+'" style="width:100%"><label>SLUG</label><input id="chapterSlug-'+c.id+'" value="'+esc(c.slug||'')+'" style="width:100%"><label>ẢNH ĐẦU CHƯƠNG</label><div class="row"><input id="chapterImage-'+c.id+'" value="'+esc(c.image_url||'')+'" placeholder="URL ảnh chương" style="flex:1;min-width:0"><label class="outline smallbtn" style="cursor:pointer">Tải ảnh<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" style="display:none" onchange="uploadChapterImage(this)"></label></div>'+(c.image_url?'<img src="'+esc(c.image_url)+'" alt="Ảnh đầu chương" style="display:block;max-width:220px;max-height:140px;object-fit:cover;border-radius:8px;margin:8px 0">':'')+'<label>NỘI DUNG CHƯƠNG</label><textarea id="chapterContent-'+c.id+'" rows="12" style="width:100%">'+esc(c.content||'')+'</textarea><label>TRẠNG THÁI</label><select id="chapterStatus-'+c.id+'"><option value="draft" '+(c.status==='draft'?'selected':'')+'>Bản nháp</option><option value="published" '+(c.status==='published'?'selected':'')+'>Đã xuất bản</option><option value="trash" '+(c.status==='trash'?'selected':'')+'>Thùng rác</option></select><div class="row between" style="margin-top:12px"><div class="row"><button class="outline smallbtn" onclick="moveChapter(\''+c.id+'\',-1)">↑ Lên</button><button class="outline smallbtn" onclick="moveChapter(\''+c.id+'\',1)">↓ Xuống</button></div><div class="row"><button class="danger smallbtn" onclick="deleteChapter(\''+c.id+'\')">Xóa chương</button><button class="primary smallbtn" onclick="saveChapter(\''+c.id+'\')">Lưu chương</button></div></div></div></details>').join('');
}
async function addChapter(){
 if(!editing){const saved=await savePost(true);if(!saved||!editing)return toast('Không thể tự lưu truyện. Hãy kiểm tra tiêu đề và URL.')}
 const next=editorChapters.reduce((m,c)=>Math.max(m,Number(c.chapter_number)||0),0)+1;
 const {data,error}=await db.from('post_chapters').insert({post_id:editing,chapter_number:next,title:'Chapter '+next+': Tiêu đề chương',slug:'chapter-'+next,content:'',status:'published',sort_order:editorChapters.length,created_by:session.user.id}).select('*').single();
 if(error)return err(error);editorChapters.push(data);renderChapterManager();toast('Đã thêm chương '+next);
}
async function uploadChapterImage(input){const file=input.files?.[0];if(!file)return;const card=input.closest('.chapter-item');const id=card?.dataset.chapterId;if(!id){input.value='';return toast('Không xác định được chương')}if(!can('Admin','Editor')){input.value='';return toast('Chỉ Admin và Editor được tải ảnh lên')}if(file.size>5*1024*1024||!/^image\/(jpeg|png|webp|gif)$/.test(file.type)){input.value='';return toast('Chỉ nhận JPG/PNG/WEBP/GIF tối đa 5MB')}try{const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,'_');const path=session.user.id+'/chapters/'+crypto.randomUUID()+'-'+safe;const {error}=await db.storage.from('cms-media').upload(path,file,{contentType:file.type,upsert:false});if(error)throw error;const url=db.storage.from('cms-media').getPublicUrl(path).data.publicUrl;const field=$('#chapterImage-'+id);if(field)field.value=url;toast('Đã tải ảnh chương lên Storage. Nhấn Lưu chương để lưu ảnh.')}catch(e){err(e)}finally{input.value=''}}
async function saveChapter(id){
 const c=editorChapters.find(x=>x.id===id);if(!c)return;
 const title=$('#chapterTitle-'+id).value.trim();if(!title)return toast('Nhập tiêu đề chương');
 const status=can('Admin','Editor')?'published':$('#chapterStatus-'+id).value;
 if(can('Author')&&!can('Admin','Editor')&&status!=='draft')return toast('Author chỉ được lưu chương ở trạng thái nháp');
 const payload={title,slug:slugify($('#chapterSlug-'+id).value||title),content:$('#chapterContent-'+id).value,image_url:$('#chapterImage-'+id)?.value.trim()||null,status,updated_at:new Date().toISOString()};
 const {error}=await db.from('post_chapters').update(payload).eq('id',id);if(error)return err(error);
 Object.assign(c,payload);renderChapterManager();toast('Đã lưu chương');
}
async function saveAllChapters(){
 if(!editing||!editorChapters.length)return toast('Chưa có chương để lưu');
 if(can('Author')&&!can('Admin','Editor'))return toast('Author không có quyền lưu hàng loạt chương');
 try{
  const updates=editorChapters.map(c=>{
   const title=$('#chapterTitle-'+c.id)?.value.trim()||c.title;
   const rawSlug=$('#chapterSlug-'+c.id)?.value.trim()||title;
   const status=can('Admin','Editor')?'published':($('#chapterStatus-'+c.id)?.value||c.status||'draft');
   if(!title)throw new Error('Có chương chưa nhập tiêu đề');
   return {id:c.id,payload:{title,slug:slugify(rawSlug),content:$('#chapterContent-'+c.id)?.value??c.content??'',image_url:$('#chapterImage-'+c.id)?.value.trim()||null,status,updated_at:new Date().toISOString()}};
  });
  const results=await Promise.all(updates.map(x=>db.from('post_chapters').update(x.payload).eq('id',x.id)));
  const failed=results.find(x=>x.error);if(failed?.error)throw failed.error;
  updates.forEach(x=>{const c=editorChapters.find(y=>y.id===x.id);if(c)Object.assign(c,x.payload)});
  renderChapterManager();toast('Đã lưu '+updates.length+' chương');
 }catch(e){err(e)}
}
async function deleteChapter(id){
 if(!confirm('Xóa vĩnh viễn chương này?'))return;
 const {error}=await db.from('post_chapters').delete().eq('id',id);if(error)return err(error);
 editorChapters=editorChapters.filter(x=>x.id!==id);renderChapterManager();toast('Đã xóa chương');
}
let draggedChapterId=null;
function chapterDragStart(event,id){draggedChapterId=id;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',id);event.currentTarget.classList.add('dragging')}
function chapterDragOver(event){event.preventDefault();event.dataTransfer.dropEffect='move';const card=event.currentTarget.closest('.chapter-item');if(card)card.classList.add('drag-over')}
function chapterDragEnd(event){$$('.chapter-item').forEach(x=>x.classList.remove('dragging','drag-over'));draggedChapterId=null}
async function chapterDrop(event,targetId){
 event.preventDefault();const sourceId=draggedChapterId||event.dataTransfer.getData('text/plain');$$('.chapter-item').forEach(x=>x.classList.remove('dragging','drag-over'));
 if(!sourceId||sourceId===targetId)return;
 const from=editorChapters.findIndex(x=>x.id===sourceId),to=editorChapters.findIndex(x=>x.id===targetId);if(from<0||to<0)return;
 const previous=[...editorChapters];const [item]=editorChapters.splice(from,1);editorChapters.splice(to,0,item);renderChapterManager();
 try{const {error}=await db.rpc('reorder_post_chapters',{p_post_id:editing,p_chapter_ids:editorChapters.map(x=>x.id)});if(error)throw error;editorChapters.forEach((c,i)=>{c.chapter_number=i+1;c.sort_order=i});renderChapterManager();toast('Đã cập nhật thứ tự chương')}
 catch(e){editorChapters=previous;renderChapterManager();err(e)}
}
async function moveChapter(id,delta){
 const i=editorChapters.findIndex(x=>x.id===id),j=i+delta;if(i<0||j<0||j>=editorChapters.length)return;
 const previous=[...editorChapters];[editorChapters[i],editorChapters[j]]=[editorChapters[j],editorChapters[i]];
 try{const {error}=await db.rpc('reorder_post_chapters',{p_post_id:editing,p_chapter_ids:editorChapters.map(x=>x.id)});if(error)throw error;editorChapters.forEach((c,k)=>{c.chapter_number=k+1;c.sort_order=k});renderChapterManager();toast('Đã đổi thứ tự chương')}
 catch(e){editorChapters=previous;renderChapterManager();err(e)}
}

function splitChaptersFast(){
 const source=$('#pContent')?.innerText?.replace(/\u00a0/g,' ')?.trim()||'';
 if(!source)return toast('Hãy dán nội dung truyện vào khung soạn thảo trước');
 const lines=source.split(/\r?\n/),heads=[];
 const headingPatterns=[
  /^(?:chapter|chap(?:ter)?|ch\.?|episode|ep\.?|chương|chuong)\s*([0-9]+|[ivxlcdm]+)\s*(?:[:：—–.\-)]\s*|\s+)?(.*)$/i,
  /^([0-9]{1,5})\s*[.：:\-)—–]\s*(.{2,140})$/
 ];
 const isHeading=line=>{
  const t=line.trim().replace(/^#+\s*/,'').replace(/^\[|\]$/g,'');
  for(const re of headingPatterns){const m=t.match(re);if(m){const title=(m[2]||'').trim();if(title.length<=140)return {number:m[1],title:title||('Chương '+m[1])}}}
  return null;
 };
 let current=null,preamble=[];
 for(const raw of lines){
  const line=raw.trim();
  const h=line&&isHeading(line);
  if(h){
   if(current)heads.push(current);
   current={sourceNumber:h.number,title:h.title,body:[]};
  }else if(current){current.body.push(raw)}else if(line){preamble.push(raw)}
 }
 if(current)heads.push(current);
 if(!heads.length){const panel=$('#chapterAnalysis');panel.classList.remove('hidden');panel.innerHTML='<b>Chưa tìm thấy tiêu đề chương.</b><p class="hint">Hỗ trợ dạng Chapter 1: Title, Chương 1 - Tiêu đề, Episode 1: Title hoặc 1. Tiêu đề. Mỗi tiêu đề nên nằm trên một dòng riêng.</p>';return}
 if(preamble.length)heads[0].body.unshift(...preamble,'');
 aiChapterDrafts=heads.map((h,i)=>({chapter_number:i+1,title:h.title,content:h.body.join('\n').trim()}));
 const panel=$('#chapterAnalysis');panel.classList.remove('hidden');
 panel.innerHTML='<div class="ai-chapter-result"><div class="row between"><div><b>Đã tách nhanh '+aiChapterDrafts.length+' chương</b><p class="hint">Tách tại trình duyệt, không cần AI. Kiểm tra tiêu đề và nội dung trước khi lưu.</p></div><span class="pill success">Sẵn sàng lưu</span></div>'+aiChapterDrafts.map((c,i)=>'<details class="ai-chapter-item" '+(i===0?'open':'')+'><summary><b>Chương '+(i+1)+': '+esc(c.title)+'</b><span class="hint"> · '+c.content.length.toLocaleString('vi-VN')+' ký tự</span></summary><label>TIÊU ĐỀ</label><input id="aiChapterTitle-'+i+'" value="'+esc(c.title)+'"><label>NỘI DUNG</label><textarea id="aiChapterContent-'+i+'" rows="7">'+esc(c.content)+'</textarea></details>').join('')+'<div class="row between" style="margin-top:14px;flex-wrap:wrap"><span class="hint">Khi lưu, chương sẽ được đặt trạng thái Đã xuất bản.</span><div class="row"><button class="outline" onclick="savePostKeepEditor()">Lưu truyện</button><button class="primary" onclick="saveAIChapters()">Lưu & xuất bản '+aiChapterDrafts.length+' chương</button></div></div></div>';
}
function analyzeChapters(){
 const source=$('#pContent')?.innerText?.replace(/\u00a0/g,' ')||'';
 const panel=$('#chapterAnalysis');panel.classList.remove('hidden');
 if(!source.trim()){panel.innerHTML='<b>Chưa có nội dung để phân tích</b><p class="hint">Dán nội dung truyện vào trình soạn thảo rồi thử lại.</p>';return}
 const lines=source.split(/\r?\n/),headingRe=/^\s*(?:chapter|chap\.?|ch\.?|episode|ep\.?|chương|chuong)\s*([0-9]+|[ivxlcdm]+)\s*(?:[:：—–.\-)]\s*|\s+)?(.*?)\s*$/i;
 const numericRe=/^\s*([0-9]{1,5})\s*[.：:\-)—–]\s*(.{2,140})\s*$/;
 const found=[];let current=null;
 const romanToNumber=v=>{if(/^\d+$/.test(v))return Number(v);const map={i:1,v:5,x:10,l:50,c:100,d:500,m:1000};let n=0,prev=0;for(const ch of v.toLowerCase().split('').reverse()){const x=map[ch]||0;n+=x<prev?-x:x;prev=Math.max(prev,x)}return n};
 for(let i=0;i<lines.length;i++){
  const raw=lines[i],t=raw.trim();if(!t)continue;
  const m=t.match(headingRe)||t.match(numericRe);
  if(m){
   if(current){current.content=current.body.join('\n').trim();delete current.body}
   current={sourceNumber:m[1],number:romanToNumber(m[1]),title:(m[2]||'').trim()||('Chương '+m[1]),line:i+1,body:[]};found.push(current);
  }else if(current)current.body.push(raw);
 }
 if(current){current.content=current.body.join('\n').trim();delete current.body}
 if(!found.length){panel.innerHTML='<b>Chưa nhận diện được tiêu đề chương</b><p class="hint">Hỗ trợ Chapter 1: Title, Chương 1 - Tiêu đề, Episode 1: Title và 1. Tiêu đề. Tiêu đề chương nên nằm riêng trên một dòng.</p>';return}
 const wordCount=t=>(t.match(/[\p{L}\p{N}]+/gu)||[]).length;
 aiChapterDrafts=found.map((c,i)=>({chapter_number:i+1,title:c.title,content:c.content||''}));
 const totalWords=wordCount(source),lengths=found.map(c=>wordCount(c.content)),totalChars=source.length;
 const empty=found.filter(c=>!c.content.trim()),short=found.filter(c=>wordCount(c.content)<80),long=found.filter(c=>wordCount(c.content)>8000);
 const seen=new Set(),duplicates=[];found.forEach(c=>{if(seen.has(c.number))duplicates.push(c);seen.add(c.number)});
 const missing=[];for(let n=1;n<=Math.max(...found.map(c=>c.number));n++)if(!seen.has(n))missing.push(n);
 const orderIssues=found.some((c,i)=>i>0&&c.number<=found[i-1].number);
 const avg= Math.round(totalWords/found.length),reading=Math.max(1,Math.ceil(totalWords/220));
 const fmt=n=>Number(n||0).toLocaleString('vi-VN');
 const warnings=[];
 if(empty.length)warnings.push('Có '+empty.length+' chương chưa có nội dung: '+empty.map(c=>c.number).join(', '));
 if(duplicates.length)warnings.push('Trùng số chương: '+duplicates.map(c=>c.number).join(', '));
 if(missing.length)warnings.push('Thiếu số chương: '+missing.slice(0,20).join(', ')+(missing.length>20?'…':''));
 if(orderIssues)warnings.push('Thứ tự chương trong nội dung chưa tăng dần.');
 if(short.length)warnings.push(short.length+' chương có dưới 80 từ, cần kiểm tra có bị tách nhầm hay thiếu nội dung không.');
 if(long.length)warnings.push(long.length+' chương có trên 8.000 từ, cân nhắc chia nhỏ.');
 panel.innerHTML='<div class="ai-chapter-result"><div class="row between" style="flex-wrap:wrap"><div><b>Báo cáo phân tích cấu trúc truyện</b><p class="hint">Phân tích tại trình duyệt · Không gửi nội dung lên dịch vụ bên ngoài</p></div><span class="pill '+(warnings.length?'':'success')+'">'+(warnings.length?'Cần rà soát':'Cấu trúc ổn định')+'</span></div><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:14px 0"><div class="form-card"><b>'+fmt(found.length)+'</b><div class="hint">Số chương</div></div><div class="form-card"><b>'+fmt(totalWords)+'</b><div class="hint">Tổng số từ</div></div><div class="form-card"><b>'+fmt(avg)+'</b><div class="hint">Từ/chương trung bình</div></div><div class="form-card"><b>'+reading+' phút</b><div class="hint">Thời gian đọc ước tính</div></div></div><p class="hint">Tổng ký tự: '+fmt(totalChars)+' · Tốc độ đọc giả định 220 từ/phút</p>'+(warnings.length?'<div class="form-card"><b>Điểm cần kiểm tra ('+warnings.length+')</b><ul>'+warnings.map(w=>'<li>'+esc(w)+'</li>').join('')+'</ul></div>':'<p class="hint">Không phát hiện lỗi cấu trúc phổ biến.</p>')+'<b>Chi tiết từng chương</b><div class="table-wrap"><table><thead><tr><th>Chương</th><th>Tiêu đề</th><th>Số từ</th><th>Đánh giá</th></tr></thead><tbody>'+found.map((c,i)=>'<tr><td>'+esc(c.sourceNumber)+'</td><td>'+esc(c.title)+'</td><td>'+fmt(lengths[i])+'</td><td>'+(empty.includes(c)?'<span class="pill danger">Trống</span>':short.includes(c)?'<span class="pill">Quá ngắn</span>':long.includes(c)?'<span class="pill">Rất dài</span>':'<span class="pill success">Có nội dung</span>')+'</td></tr>').join('')+'</tbody></table></div><div class="row between" style="margin-top:14px;flex-wrap:wrap"><span class="hint">Có thể chuyển kết quả phân tích sang chế độ quản lý chương.</span><div class="row"><button class="outline" onclick="splitChaptersFast()">⚡ Tách nhanh</button><button class="primary" onclick="switchAnalyzedToChapterMode()">Chuyển sang chế độ chương →</button></div></div></div>';
}

let aiChapterDrafts=[];
async function analyzeChaptersAI(){
 const source=$('#pContent')?.innerText?.trim()||'',title=$('#pTitle')?.value||'';
 if(!source)return toast('Hãy nhập hoặc dán nội dung truyện trước khi phân tích');
 if(source.length>60000)return toast('Nội dung quá dài. Hãy chia nhỏ dưới 60.000 ký tự mỗi lần phân tích.');
 const panel=$('#chapterAnalysis');panel.classList.remove('hidden');panel.innerHTML='<p class="hint">AI đang đọc nội dung và tách từng chương. Vui lòng chờ…</p>';
 try{
  const {data,error}=await db.functions.invoke('chapter-analyzer',{body:{content:source,title}});
  if(error)throw error;if(!Array.isArray(data?.chapters))throw Error(data?.error||'AI không trả về danh sách chương');
  aiChapterDrafts=data.chapters;
  const warnings=(data.warnings||[]).map(x=>'<li>'+esc(x)+'</li>').join('');
  panel.innerHTML='<div class="ai-chapter-result"><div class="row between"><b>AI nhận diện '+aiChapterDrafts.length+' chương</b><span class="pill">GPT-4o mini</span></div><p>'+esc(data.explanation||'Kiểm tra nội dung từng chương trước khi lưu.')+'</p>'+(warnings?'<b>Lưu ý</b><ul>'+warnings+'</ul>':'')+(aiChapterDrafts.length?aiChapterDrafts.map((c,i)=>'<details class="ai-chapter-item" open><summary><b>Chapter '+esc(c.chapter_number)+': '+esc(c.title)+'</b><span class="hint"> · '+String(c.content||'').length.toLocaleString('vi-VN')+' ký tự</span></summary><label>TIÊU ĐỀ</label><input id="aiChapterTitle-'+i+'" value="'+esc(c.title)+'"><label>NỘI DUNG</label><textarea id="aiChapterContent-'+i+'" rows="8">'+esc(c.content)+'</textarea></details>').join(''):'<p>Không tìm thấy ranh giới chương rõ ràng. Bạn có thể dùng phân tích nhanh hoặc chia nội dung thành phần nhỏ hơn.</p>')+(aiChapterDrafts.length?'<div class="row between" style="margin-top:14px"><span class="hint">Bạn có thể bỏ chọn chương không muốn tạo.</span><button class="primary" onclick="switchAnalyzedToChapterMode()">Chọn chương & chuyển sang chế độ chương →</button></div>':'')+'</div>';
 }catch(e){panel.innerHTML='<p class="hint">Không thể phân tích: '+esc(e.message||'Lỗi AI')+'</p>';err(e)}
}
async function switchAnalyzedToChapterMode(){
 if(!aiChapterDrafts.length)return toast('Chưa có kết quả phân tích để chuyển');
 const parentSaved=await savePost(true);
 if(!parentSaved||!editing)return toast('Chưa thể tự lưu truyện. Hãy kiểm tra tiêu đề và URL rồi thử lại.');
 window.postDraft.content_mode='chapter';window.postDraft.post_type='chapter';
 $('#normalMode')?.classList.remove('active');$('#chapterMode')?.classList.add('active');$('#chapterManager')?.classList.remove('hidden');
 await loadChapterManager();
 const host=$('#chapterList');if(!host)return;
 const preview=document.createElement('section');preview.id='analyzedChapterDrafts';preview.className='form-card';preview.style.marginTop='14px';
  preview.innerHTML='<div class="row between" style="flex-wrap:wrap"><div><b>CHƯƠNG TỪ KẾT QUẢ PHÂN TÍCH</b><p class="hint">Bỏ chọn những phần không muốn tạo thành chương. Có thể sửa tiêu đề và nội dung trước khi lưu.</p></div><div class="row"><button class="outline smallbtn" onclick="toggleAnalyzedChapterChecks(true)">Chọn tất cả</button><button class="outline smallbtn" onclick="toggleAnalyzedChapterChecks(false)">Bỏ chọn tất cả</button></div></div>'+aiChapterDrafts.map((c,i)=>'<details class="ai-chapter-item" '+(i===0?'open':'')+'><summary><label style="display:inline-flex;gap:8px;align-items:center"><input type="checkbox" class="analyzed-chapter-check" data-index="'+i+'" checked onclick="event.stopPropagation()"> <b>Chương '+(i+1)+': '+esc(c.title)+'</b></label><span class="hint"> · '+(c.content||'').length.toLocaleString('vi-VN')+' ký tự</span></summary><label>TIÊU ĐỀ</label><input id="aiChapterTitle-'+i+'" value="'+esc(c.title)+'"><label>NỘI DUNG</label><textarea id="aiChapterContent-'+i+'" rows="8">'+esc(c.content||'')+'</textarea></details>').join('')+'<div class="row between" style="margin-top:12px;flex-wrap:wrap"><span class="hint">Chỉ những chương được chọn mới được lưu. Truyện và chương sẽ được xuất bản khi lưu.</span><button class="primary" onclick="saveAnalyzedChaptersAsDrafts()">Lưu & xuất bản chương đã chọn</button></div>';
 host.appendChild(preview);
 preview.scrollIntoView({behavior:'smooth',block:'start'});
}
function toggleAnalyzedChapterChecks(checked){$$('.analyzed-chapter-check').forEach(el=>{el.checked=!!checked})}
async function persistChapterDrafts(drafts){
 if(chapterBatchSaving)throw new Error('Đang lưu chương, vui lòng đợi hoàn tất');
 chapterBatchSaving=true;
 try{
  const work=drafts.map((draft,index)=>{
   const n=Number(draft.chapter_number)||index+1;
   const title=String(draft.title||('Chương '+n)).trim();
   const content=String(draft.content||'');
   const payload={title,slug:'chapter-'+n+'-'+slugify(title).slice(0,80),content,status:'published',sort_order:n-1,updated_at:new Date().toISOString()};
   const existing=editorChapters.find(x=>Number(x.chapter_number)===n);
   return {n,existing,payload,insertPayload:{...payload,post_id:editing,chapter_number:n,created_by:session.user.id}};
  });
  const results=await Promise.all(work.map(async item=>{
   if(item.existing){
    const {error}=await db.from('post_chapters').update(item.payload).eq('id',item.existing.id);
    if(error)throw error;
    return {...item.existing,...item.payload,chapter_number:item.n};
   }
   const {data,error}=await db.from('post_chapters').insert(item.insertPayload).select('*').single();
   if(error)throw error;
   return data;
  }));
  const byNumber=new Map(editorChapters.map(c=>[Number(c.chapter_number),c]));
  results.forEach(c=>byNumber.set(Number(c.chapter_number),c));
  editorChapters=[...byNumber.values()].sort((a,b)=>Number(a.chapter_number)-Number(b.chapter_number));
  renderChapterManager();
  return {saved:results.length,updated:work.filter(x=>x.existing).length,created:work.filter(x=>!x.existing).length};
 }finally{chapterBatchSaving=false}
}
async function saveAnalyzedChaptersAsDrafts(){
 const selected=aiChapterDrafts.map((c,i)=>({c,i})).filter(x=>$('.analyzed-chapter-check[data-index="'+x.i+'"]')?.checked);
 if(!selected.length)return toast('Hãy chọn ít nhất một chương muốn tạo');
 try{
  const saved=await savePost(true);
  if(!saved||!editing)throw new Error('Không thể tự lưu truyện. Hãy kiểm tra thông tin bắt buộc và thử lại.');
  const drafts=selected.map(({c,i})=>({chapter_number:Number(c.chapter_number)||i+1,title:$('#aiChapterTitle-'+i)?.value.trim()||c.title,content:$('#aiChapterContent-'+i)?.value??c.content??''}));
  const result=await persistChapterDrafts(drafts);
  aiChapterDrafts=[];
  $('#chapterAnalysis').innerHTML='<p class="hint">Đã lưu '+result.saved+' chương. Chương trùng số đã được cập nhật, chương mới được thêm vào.</p>';
  toast('Đã lưu '+result.saved+' chương ('+result.updated+' cập nhật, '+result.created+' mới)');
 }catch(e){err(e)}
}

async function saveAIChapters(){
 if(!editing)return toast('Hãy lưu thông tin truyện trước, sau đó mới lưu chương AI');
 if(!aiChapterDrafts.length)return toast('Không có chương để lưu');
 if(!confirm('Lưu '+aiChapterDrafts.length+' chương theo số thứ tự? Chương cùng số sẽ được cập nhật nội dung, chỉ số chương chưa tồn tại mới được thêm.'))return;
 try{
  const drafts=aiChapterDrafts.map((c,i)=>({chapter_number:Number(c.chapter_number)||i+1,title:$('#aiChapterTitle-'+i)?.value.trim()||c.title||('Chương '+(i+1)),content:$('#aiChapterContent-'+i)?.value??c.content??''}));
  const result=await persistChapterDrafts(drafts);
  const {error}=await db.from('posts').update({post_type:'chapter',updated_at:new Date().toISOString()}).eq('id',editing);
  if(error)throw error;
  window.postDraft.post_type='chapter';
  $('#normalMode')?.classList.remove('active');$('#chapterMode')?.classList.add('active');$('#chapterManager')?.classList.remove('hidden');
  aiChapterDrafts=[];
  $('#chapterAnalysis').innerHTML='<p class="hint">Đã lưu chương. Các số chương trùng đã được cập nhật thay vì tạo bản sao mới.</p>';
  toast('Đã lưu '+result.saved+' chương ('+result.updated+' cập nhật, '+result.created+' mới)');
 }catch(e){err(e)}
}

function schedulePostAutosave(){clearTimeout(autoSaveTimer);if(!editing)return;$('#autosaveState').textContent='Có thay đổi chưa lưu';autoSaveTimer=setTimeout(()=>savePost(true),30000)}
async function savePostKeepEditor(){const ok=await savePost(true);if(ok){$('#autosaveState').textContent='Đã lưu truyện';toast('Đã lưu truyện. Bạn có thể tiếp tục chỉnh sửa chương.')}}
async function savePost(silent=false){try{if(!can('Admin','Editor','Author'))throw Error('Không có quyền lưu bài viết');let title=$('#pTitle').value.trim(),slug=$('#pSlug').value.trim().toLowerCase(),status=$('#pStatus').value;if(!title)throw Error('Vui lòng nhập tiêu đề');if(!slug||!slugManuallyEdited){slug=slugify(title);$('#pSlug').value=slug}if(!slug)throw Error('Không thể tạo URL từ tiêu đề. Hãy nhập tiêu đề có chữ hoặc số.');if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))throw Error('Slug chỉ gồm chữ thường, số và dấu gạch ngang');if(can('Author')&&!can('Admin','Editor'))status='draft';let slugQuery=db.from('posts').select('id').eq('slug',slug);if(editing)slugQuery=slugQuery.neq('id',editing);const slugCheck=await slugQuery.maybeSingle();if(slugCheck.error)throw slugCheck.error;if(slugCheck.data)throw Error('URL này đã được sử dụng. Hãy đổi slug khác.');let d=window.postDraft;d.translations=d.translations||{};d.translations[lang]={title,content:clean($('#pContent').innerHTML)};let img=$('#pImage').value.trim();if(img&&!safeHttpsUrl(img))throw Error('URL ảnh phải dùng HTTPS');let audioUrl=$('#pAudio')?.value.trim()||'';if(audioUrl&&!validYoutubeUrl(audioUrl))throw Error('Link audio phải là URL HTTPS từ YouTube hoặc youtu.be');let payload={title,slug,category:$('#pCategory').value||null,status,content:clean($('#pContent').innerHTML),lang,post_type:'post',intro_content:$('#pIntro')?.value||'',audio_youtube_url:audioUrl||null,skip_intro:!!$('#pSkipIntro')?.checked,aliases:d.aliases||[],translations:d.translations,image_url:img||null,seo_title:$('#pSeo').value.trim()||null,seo_description:$('#pDesc').value.trim()||null,published_at:status==='published'?($('#pDate').value?new Date($('#pDate').value).toISOString():new Date().toISOString()):null,featured:!!$('#pFeatured')?.checked,scheduled_at:$('#pSchedule')?.value?new Date($('#pSchedule').value).toISOString():null,updated_at:new Date().toISOString(),post_type:window.postDraft?.post_type||'post'};let q=editing?db.from('posts').update(payload).eq('id',editing):db.from('posts').insert({...payload,created_by:session.user.id});let {error}=await q;if(error)throw error;if(!editing){let {data,error:e}=await db.from('posts').select('id').eq('slug',slug).single();if(!e&&data)editing=data.id}if(!silent){closePostEditor();invalidatePostCache();await posts();requestAnimationFrame(()=>window.scrollTo({top:postListScrollY,behavior:'instant'}));toast('Đã lưu bài viết lên Supabase')}else $('#autosaveState').textContent='Đã tự lưu '+new Date().toLocaleTimeString('vi-VN');return true}catch(e){if(silent)$('#autosaveState').textContent='Tự lưu thất bại: '+e.message;else err(e);return false}}
async function trashPost(id){if(!confirm('Chuyển bài viết vào thùng rác?'))return;try{let {error}=await db.from('posts').update({status:'trash'}).eq('id',id);if(error)throw error;invalidatePostCache();await posts()}catch(e){err(e)}}
async function restorePost(id){try{let {error}=await db.from('posts').update({status:'draft'}).eq('id',id);if(error)throw error;invalidatePostCache();await posts()}catch(e){err(e)}}
function openReaderPost(id){const p=P.find(x=>x.id===id);if(!p)return;if(p.status!=='published'){previewPost(id);return}const base=(cfg.READER_SITE_URL||'https://storyorange.github.io/Web/').replace(/\/$/,'');window.open(base+'/story.html?slug='+encodeURIComponent(String(p.slug||'').trim()),'_blank','noopener,noreferrer')}
function previewPost(id){let p=P.find(x=>x.id===id);if(!p)return;$('#modalBody').innerHTML='<h2>'+esc(p.title)+'</h2><p class="hint">/'+esc(p.slug)+' · '+esc(p.status)+'</p>'+(p.image_url?'<img src="'+esc(p.image_url)+'" style="max-width:100%;max-height:220px">':'')+'<article class="preview-content">'+clean(p.content)+'</article>';$('#modalBox').style.width='min(1000px,95vw)';openModal()}
async function categories(){
 const viewAtStart=page;
 if(!can('Admin','Editor'))throw Error('Chỉ Admin và Editor được quản lý danh mục');
 await loadC();
 const rows=C.map(c=>`<tr><td>${esc(c.name)}</td><td>${esc(c.slug)}</td><td>${esc(c.scope)}</td><td><button class="outline smallbtn" onclick="editCat('${c.id}')">Sửa</button> ${can('Admin')?`<button class="danger smallbtn" onclick="delCat('${c.id}')">Xóa</button>`:''}</td></tr>`).join('');
 if(page!=='categories'||viewAtStart!=='categories'||versionAtStart!==pageRenderVersion)return;
 $('#content').innerHTML=`<div class="row between"><div><h1>Danh mục</h1><p class="sub">Lưu trong Supabase.</p></div><button class="primary" onclick="editCat()">＋ Danh mục mới</button></div><div class="table-wrap"><table><thead><tr><th>TÊN</th><th>SLUG</th><th>PHẠM VI</th><th>HÀNH ĐỘNG</th></tr></thead><tbody>${rows||'<tr><td colspan="4">Chưa có danh mục.</td></tr>'}</tbody></table></div>`;
}
function editCat(id){if(!can('Admin','Editor'))return toast('Chỉ Admin và Editor được sửa danh mục');let c=C.find(x=>x.id===id)||{name:'',slug:'',scope:'Global'};$('#modalBody').innerHTML='<h2>Danh mục</h2><label>Tên</label><input id="cName" value="'+esc(c.name)+'"><label>Slug</label><input id="cSlug" value="'+esc(c.slug)+'"><label>Phạm vi</label><select id="cScope"><option>Global</option><option '+(c.scope==='Tenant'?'selected':'')+'>Tenant</option></select><button class="primary" onclick="saveCat(\''+(id||'')+'\')">Lưu</button>';openModal()}
async function saveCat(id){try{if(!can('Admin','Editor'))throw Error('Không có quyền sửa danh mục');let name=$('#cName').value.trim(),slug=$('#cSlug').value.trim()||name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');if(!name||!slug)return toast('Nhập tên và slug');let q=id?db.from('categories').update({name,slug,scope:$('#cScope').value}).eq('id',id):db.from('categories').insert({name,slug,scope:$('#cScope').value});let {error}=await q;if(error)throw error;closeModal();await render()}catch(e){err(e)}}
async function delCat(id){if(!confirm('Xóa danh mục?'))return;try{let {error}=await db.from('categories').delete().eq('id',id);if(error)throw error;await render()}catch(e){err(e)}}
async function media(){
 const viewAtStart=page;let {data,error}=await db.storage.from('cms-media').list('',{limit:100});if(error)throw error;let rows=(data||[]).map(f=>{let u=db.storage.from('cms-media').getPublicUrl(f.name).data.publicUrl;return '<div class="media-item"><img src="'+esc(u)+'"><div>'+esc(f.name)+'</div>'+(can('Admin','Editor')?'<button class="danger smallbtn" onclick="delMedia(\''+esc(f.name)+'\')">Xóa</button>':'')+'</div>'}).join('');if(page!=='media'||viewAtStart!=='media'||versionAtStart!==pageRenderVersion)return;$('#content').innerHTML='<div class="row between"><div><h1>Thư viện phương tiện</h1><p class="sub">Supabase Storage · cms-media</p></div>'+(can('Admin','Editor')?'<label class="primary" style="cursor:pointer">＋ Tải ảnh<input id="mediaFile" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden></label>':'')+'</div><div class="grid media-grid">'+(rows||'<p>Chưa có ảnh.</p>')+'</div>';if($('#mediaFile'))$('#mediaFile').onchange=uploadMedia}
async function uploadMedia(e){try{for(let f of e.target.files){if(f.size>5*1024*1024||!/^image\/(jpeg|png|webp|gif)$/.test(f.type))throw Error('Chỉ nhận JPG/PNG/WEBP/GIF tối đa 5MB');let path=session.user.id+'-'+crypto.randomUUID()+'-'+f.name.replace(/[^a-zA-Z0-9._-]/g,'_');let {error}=await db.storage.from('cms-media').upload(path,f,{contentType:f.type,upsert:false});if(error)throw error}await render();toast('Đã tải ảnh lên')}catch(e){err(e)}}
async function delMedia(n){if(!confirm('Xóa ảnh?'))return;try{let {error}=await db.storage.from('cms-media').remove([n]);if(error)throw error;await render()}catch(e){err(e)}}
async function users(){
 const viewAtStart=page;if(!can('Admin'))throw Error('Chỉ Admin được quản lý vai trò');let {data,error}=await db.from('profiles').select('id,display_name,role,created_at').order('created_at',{ascending:false});if(error)throw error;if(page!=='users'||viewAtStart!=='users'||versionAtStart!==pageRenderVersion)return;$('#content').innerHTML='<h1>Người dùng & vai trò</h1><p class="sub">Tạo user trong Supabase Authentication → Users. Trang này chỉ cấp role cho tài khoản đã tồn tại.</p><div class="table-wrap"><table><thead><tr><th>USER ID</th><th>TÊN</th><th>ROLE</th><th>THAO TÁC</th></tr></thead><tbody>'+(data||[]).map(u=>'<tr><td><code>'+esc(u.id)+'</code></td><td>'+esc(u.display_name)+'</td><td><select id="r-'+u.id+'">'+roles.map(r=>'<option '+(u.role===r?'selected':'')+'>'+r+'</option>').join('')+'</select></td><td><button class="primary smallbtn" onclick="setRole(\''+u.id+'\')">Lưu</button></td></tr>').join('')+'</tbody></table></div>'}
async function setRole(id){if(!can('Admin'))return;let role=$('#r-'+id).value;if(id===session.user.id&&role!=='Admin')return toast('Không tự hạ quyền Admin hiện tại');try{let {error}=await db.from('profiles').update({role}).eq('id',id);if(error)throw error;toast('Đã cập nhật role');await users()}catch(e){err(e)}}
async function ads(){
 const viewAtStart=page;
 if(!can('Admin'))throw Error('Chỉ Admin được quản lý quảng cáo');
 const {data,error}=await db.from('ad_slots').select('*').order('slot_key');if(error)throw error;
 const slots=data||[];
 if(page!=='ads'||viewAtStart!=='ads'||versionAtStart!==pageRenderVersion)return;
 $('#content').innerHTML='<h1>Quản lý quảng cáo</h1><p class="sub">Cấu hình mã quảng cáo cho website người đọc. Chỉ Admin được thay đổi mã nhúng.</p><div class="panel"><p><b>Lưu ý:</b> Mã hiện được lưu trong Supabase để quản lý. Website đọc truyện hiện chưa nạp hoặc thực thi trường ad_code; không coi đây là vị trí quảng cáo đã triển khai. Chỉ bật tích hợp sau khi bổ sung bộ nạp an toàn ở Web.</p></div>'+slots.map(a=>'<div class="form-card" style="max-width:1000px;margin:16px 0"><div class="row between"><h3>'+esc(a.label)+'</h3><label><input type="checkbox" id="adEnabled-'+a.slot_key+'" '+(a.enabled?'checked':'')+'> Bật vị trí này</label></div><label>Tên vị trí</label><input id="adLabel-'+a.slot_key+'" value="'+esc(a.label)+'"><label>Chiều cao khung (px)</label><input type="number" min="50" max="1200" id="adHeight-'+a.slot_key+'" value="'+Number(a.height_px||120)+'"><label>Mã quảng cáo HTML / JavaScript</label><textarea id="adCode-'+a.slot_key+'" rows="7" spellcheck="false" style="width:100%;font-family:monospace">'+esc(a.ad_code||'')+'</textarea><p class="hint">Hiện chỉ lưu cấu hình. Mã chưa được thực thi trên website đọc truyện.</p><button class="primary" onclick="saveAdSlot(\''+a.slot_key+'\')">Lưu vị trí quảng cáo</button></div>').join('');
}
async function saveAdSlot(key){
 if(!can('Admin'))return toast('Chỉ Admin được quản lý quảng cáo');
 const label=$('#adLabel-'+key).value.trim(),height=Number($('#adHeight-'+key).value),ad_code=$('#adCode-'+key).value,enabled=$('#adEnabled-'+key).checked;
 if(!label)return toast('Nhập tên vị trí quảng cáo');if(!Number.isInteger(height)||height<50||height>1200)return toast('Chiều cao phải từ 50 đến 1200 px');
 const {error}=await db.from('ad_slots').update({label,height_px:height,ad_code,enabled,updated_at:new Date().toISOString()}).eq('slot_key',key);if(error)return err(error);toast('Đã lưu vị trí quảng cáo');
}
async function settings(){
 const viewAtStart=page;if(!can('Admin'))throw Error('Chỉ Admin');let {data,error}=await db.from('cms_settings').select('settings').eq('id',1).maybeSingle();if(error)throw error;S=data?.settings||{};if(page!=='settings'||viewAtStart!=='settings'||versionAtStart!==pageRenderVersion)return;$('#content').innerHTML='<h1>Cài đặt chung</h1><div class="form-card" style="max-width:800px"><label>Chế độ quảng cáo</label><input id="sAds" value="'+esc(S.ads||'')+'"><label>Ẩn quảng cáo ở quốc gia</label><input id="sCountries" value="'+esc(S.hiddenCountries||'')+'"><label>Analytics ID</label><input id="sAnalytics" value="'+esc(S.analytics||'')+'"><label>Favicon URL</label><input id="sFavicon" value="'+esc(S.favicon||'')+'"><button class="primary" style="margin-top:18px" onclick="saveSettings()">Lưu</button></div>'}
async function saveSettings(){try{let settings={...S,ads:$('#sAds').value,hiddenCountries:$('#sCountries').value,analytics:$('#sAnalytics').value,favicon:$('#sFavicon').value};let {error}=await db.from('cms_settings').upsert({id:1,settings,updated_at:new Date().toISOString()});if(error)throw error;toast('Đã lưu Supabase')}catch(e){err(e)}}
function password(){$('#content').innerHTML='<h1>Đổi mật khẩu</h1><div class="form-card" style="max-width:550px"><label>Mật khẩu mới</label><input id="newPass" type="password"><label>Xác nhận</label><input id="confirmPass" type="password"><button class="primary" style="margin-top:18px" onclick="changePass()">Cập nhật</button></div>'}
async function changePass(){let a=$('#newPass').value,b=$('#confirmPass').value;if(a.length<8)return toast('Tối thiểu 8 ký tự');if(a!==b)return toast('Mật khẩu không khớp');try{let {error}=await db.auth.updateUser({password:a});if(error)throw error;toast('Đã đổi mật khẩu')}catch(e){err(e)}}
$('#exportBtn').onclick=async()=>{try{let [p,c]=await Promise.all([db.from('posts').select('*'),db.from('categories').select('*')]);if(p.error)throw p.error;if(c.error)throw c.error;let a=document.createElement('a'),u=URL.createObjectURL(new Blob([JSON.stringify({exportedAt:new Date().toISOString(),posts:p.data,categories:c.data},null,2)],{type:'application/json'}));a.href=u;a.download='storyorange-backup.json';a.click();URL.revokeObjectURL(u)}catch(e){err(e)}};
if(db)(async()=>{try{const {data:{session:s},error}=await db.auth.getSession();if(error)throw error;await activateSession(s)}catch(e){loginView('Không khôi phục được phiên: '+(e?.message||e));console.error('Supabase session restore failed',e)}})();else loginView('Không tải được Supabase SDK hoặc cấu hình. Hãy tải lại trang.');
