'use strict'
const {sites,site,months,season,seasons,localMonth,progress,pieces}=Trip
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)]
const html=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const icon=(n,size=21,cls='')=>`<svg aria-hidden="true" class="icon ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${icons[n]||''}</svg>`
const assetPath=name=>window.offlineAssets?.[name]||'./'+name+'.webp'
// 实景照片索引来自 photos.js；没有照片的景点才回退到手绘插图
const photosOf=id=>(window.PhotoSets?.[id]||[]).filter(p=>p&&p.src)
const photoPick=(s,m=month)=>{const list=photosOf(s.id);if(!list.length)return null;return list.find(p=>Array.isArray(p.months)&&p.months.includes(m))||list[0]}
const photoSrc=(s,i=null)=>{const list=photosOf(s.id);if(!list.length)return null;return (i==null?list[0]:list[i%list.length]).src}
const photoThumb=(s,i=0)=>{const p=photosOf(s.id)[i];return p?(p.th||p.src):null}
const photoCredit=p=>'实景 · '+html(p?.lic||'CC')
const shotFor=(s,cls='',i=0)=>{const src=photoThumb(s,i);return src?`<img src="${src}" class="${cls}" alt="${html(s.name+' 实景照片')}" decoding="async" onerror="if(!this.dataset.r){this.dataset.r=1;this.src=this.src.split('?')[0]+'?r='+Date.now()}">`:img(s.id,cls,s.name)}
const thumbFor=s=>shotFor(s,'thumb')
const img=(name,cls='',alt='')=>`<img src="${assetPath(name)}" draggable="false" class="${cls}" alt="${html(alt)}" ${/terrain|welcome|cover|single|landmark|photo/.test(cls)?'':'loading="lazy" '}decoding="async" onerror="if(!this.dataset.r){this.dataset.r=1;this.src=this.src.split('?')[0]+'?r='+Date.now()}">`
const motif=m=>img('motif'+season(m),'motif')
const btn=(a,c,cls='',title='',attrs='')=>`<button type="button" data-act="${a}" class="${cls}" ${title?`aria-label="${title}" title="${title}"`:''} ${attrs}>${c}</button>`
const ib=(a,i,t,cl='round',size=22)=>btn(a,icon(i,size),cl,t)
const back=()=>ib('back','ChevronLeft','返回')
const closeBtn=()=>ib('back','X','关闭','round plain')
const primary=(a,label,i='')=>btn(a,(i?icon(i,19):'')+label,'primary')
const secondary=(a,label,i='')=>btn(a,(i?icon(i,18):'')+label,'secondary')
const uid=()=>crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)
const stamp=iso=>new Date(iso).toLocaleString('zh-CN',{month:'numeric',day:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Shanghai'})
const day=iso=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date(iso))
const storageKey='chuncheng.web.demo.v1'
const load=key=>{try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
let account=load(storageKey+'.session')||uid()
let db={...Trip.defaults(),...load(storageKey+'.'+account)}
let R={type:'city',cam:{x:0,y:0,z:1}},stack=[],modal=null,month=localMonth(),timer=null,paused=false,toastTimer,loc=null,stream=null,scanSeq=0
const save=()=>{try{localStorage.setItem(storageKey+'.session',JSON.stringify(account));localStorage.setItem(storageKey+'.'+account,JSON.stringify(db));return true}catch{toast('本机存储空间不足，请减少图片后重试');return false}}
// 分享：把一条足迹打包进链接，拿到链接的人能直接看到（照片不上传，只分享文字与地点）
const encShare=s=>{try{const bytes=new TextEncoder().encode(s);let bin='';for(const b of bytes)bin+=String.fromCharCode(b);return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}catch{return ''}}
const decShare=s=>{try{const bin=atob(String(s).replace(/-/g,'+').replace(/_/g,'/'));const arr=Uint8Array.from(bin,c=>c.charCodeAt(0));return new TextDecoder().decode(arr)}catch{return ''}}
const shareText=m=>(m.text||'').slice(0,280)
function sharePayload(m){
  return {t:shareText(m),p:(m.geo&&m.geo.name)||'',d:m.lockedAt||new Date().toISOString(),n:(db.profile&&db.profile.name)||'旅行者'}
}
function shareLink(m){
  return location.origin+location.pathname+'?post='+encShare(JSON.stringify(sharePayload(m)))
}
function parseShare(v){
  try{const o=JSON.parse(decShare(v));return o&&typeof o.t==='string'?o:null}catch{return null}
}
const chosen=()=>site(R.id),current=(s=chosen(),m=month)=>s.landscape[m-1]
const favorite=(id,m=month)=>db.favorites.some(f=>f.id===id&&f.m===m)
const heart=(s,m=month)=>ib('favorite:'+s.id+':'+m,'Heart',favorite(s.id,m)?'取消收藏':'收藏','round heart '+(favorite(s.id,m)?'loved':''))
const narrow=()=>innerWidth<820||innerWidth/innerHeight<1.13
const standalone=()=>(!!window.matchMedia&&(matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches)||navigator.standalone===true)
// 兼容没有 structuredClone 的旧浏览器
const clone=o=>{try{return typeof structuredClone==='function'?structuredClone(o):JSON.parse(JSON.stringify(o))}catch{return JSON.parse(JSON.stringify(o))}}
const isIOS=()=>/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
let installEvent=null
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;refreshInstall()})
addEventListener('appinstalled',()=>{installEvent=null;refreshInstall();toast('已添加到桌面，可全屏离线使用')})
function refreshInstall(){const el=$('#install-row');if(el)el.outerHTML=installRow()}
function installRow(){
  const dl=row('download','下载 App','安卓 · iOS · Windows 安装包与说明',tile('Download'))
  if(standalone())return '<div class="install-row" id="install-row">'+icon('CircleCheck',18)+'已添加到桌面 · 全屏与离线可用</div>'+dl
  return row('install','添加到桌面',isIOS()?'加到主屏幕，全屏离线使用':'一次安装，断网也能打开',tile('Download'))+dl
}
const initialCam=()=>({x:0,y:0,z:1})
const inMap=()=>['city','focus','park'].includes(R.type)
function toast(txt,action='',label=''){
  clearTimeout(toastTimer)
  $('#toast').innerHTML=html(txt)+(action?btn(action,label,'toast-btn'):'')
  $('#toast').className='visible'
  toastTimer=setTimeout(()=>{$('#toast').className='';$('#toast').replaceChildren()},action?4500:2400)
}
function leave(){
  stopPlay()
  stopCamera()
  stopSpeak()
  R.ar=null;arHold=false
  if(R.type==='feedback')persistFeedback()
  R.scroll=$('.scroll')?.scrollTop||0
  modal=null
  $('#toast').replaceChildren();$('#toast').className=''
}
function go(type,props={}){
  if(R.type==='mark'&&dirty()&&type==='me'){openModal('exit',{toMe:true});return}
  if(modal?.type==='point')R.restorePoint={...modal}
  leave()
  stack.push(R)
  R={type,...props}
  render()
}
function pop(){
  if(modal){
    if(modal.type==='point'&&R.previousCam){
      R.cam=R.previousCam;delete R.previousCam;moveCamera(true)
    }
    dismiss();return
  }
  if(R.type==='mark'&&dirty()){openModal('exit',{home:false});return}
  if(!stack.length)return
  leave()
  R=stack.pop()
  if(R.restorePoint){modal=R.restorePoint;delete R.restorePoint}
  render()
}
function home(force=false){
  if(!force&&R.type==='mark'&&dirty()){openModal('exit',{home:true});return}
  leave();stack=[];month=localMonth();paused=false
  R={type:'city',cam:initialCam()}
  render()
}
function openModal(type,props={}){
  stopPlay();modal={type,...props};paintModal()
}
function dismiss(){
  modal=null;$('#app').inert=false;$('#overlay').innerHTML=''
}
function focus(id,m=month){
  if(!site(id)){toast('这个景点暂时无法查看');return}
  month=m;paused=false
  if(R.type==='focus'){
    R.id=id;R.photo=0;dismiss();setFocusCam();render()
  }else{
    const cam=R.type==='city'?{...R.cam}:initialCam()
    go('focus',{id,cam})
    $('.world')?.getBoundingClientRect();setFocusCam();moveCamera(true)
  }
}
function park(id){go('park',{id,cam:initialCam(),kinds:[true,false,false,false]})}
history.replaceState({start:true},'')
history.pushState({app:true},'')
addEventListener('popstate',()=>{
  if(modal||stack.length){history.pushState({app:true},'');pop()}
  else history.back()
})
addEventListener('keydown',e=>{if(e.key==='Escape')pop()})

function footer(){
  const my=['me','achievements','footprints','favorites','album','support','settings','routes','feedback','profile','achievement','entry','sync','auth'].includes(R.type)
  return `<nav aria-label="底部导航">
  ${btn('moments',icon('Users',23)+'足迹广场',R.type==='moments'?'active':'')}
  ${btn('mark',icon('MapPinPlus',23)+'标记',R.type==='mark'?'active':'')}
  ${btn('home',icon('House',24)+'主页',inMap()?'active':'')}
  ${btn('me',icon('UserRound',23)+'我的',my?'active':'')}
  </nav>`
}
function timeline(){
  return `<section class="timeline" aria-label="月份时间轴">
    <div class="time-inner">
      <div class="month-title">${motif(month)}<strong>${month}</strong>月<span class="season-stamp">${seasons[season(month)]}</span></div>
      ${ib('play',timer?'Pause':'Play',timer?'暂停':'播放全年','play',19)}
      <div class="track" aria-label="预览月份">
      ${months.map(m=>btn('month:'+m,`<span>${m}<small>月</small></span><i></i>`,'tick s'+season(m)+(month===m?' active':''),m+'月',month===m?'aria-pressed="true"':'')).join('')}
      </div>
      ${btn('today',icon('RotateCcw',17)+'<span>回到当月</span>','today','回到当月')}
    </div></section>`
}
function stopPlay(){
  if(timer){clearInterval(timer);timer=null;paused=true;refreshTime()}
}
function refreshTime(){if($('.timeline'))$('.timeline').outerHTML=timeline()}
function setMonth(m,manual=true){
  if(manual){stopPlay();paused=false}
  if(month===m)return
  month=m;R.hot=null;R.photo=0
  if(!manual&&R.type==='city'){
    document.body.dataset.season=season(m)
    const t=$('.timeline')
    if(t)t.outerHTML=timeline()
    return
  }
  render()
}
function play(){
  if(timer){stopPlay();return}
  if(!paused||month===12)setMonth(1,false)
  paused=false
  timer=setInterval(()=>{if(month===12){stopPlay();paused=false;return}setMonth(month+1,false)},2000)
  refreshTime()
}
function render(){
  if(window.ccxBoot)window.ccxBoot()
  document.body.dataset.season=season(month)
  document.body.classList.toggle('still',!db.motion)
  document.body.classList.toggle('smallmap',narrow())
  const type=R.type
  $('#app').className='view-'+type
  $('#app').innerHTML=inMap()?mapPage()+timeline()+footer():type==='immerse'?immersive()+timeline():type==='detail'?details():type==='scan'?scanPage():personal()+footer()
  if(inMap())moveCamera(false)
  // 进入标记页后自动识别一次地点，失败则等用户重试
  if(R.type==='mark'&&R.form&&!R.form.geo&&!R.locating&&!R.locateFailed)setTimeout(locatePlace,320)
  if(R.scroll&&$('.scroll'))$('.scroll').scrollTop=R.scroll
  paintModal()
}
const groups=[
 [18,21,15,16],[46,23,6,19],[76,19,14,20],
 [17,39,2,18],[46,42,1],[71,36,3,17],
 [16,56,4],[64,55,8,9],[84,66,12,13],
 [16,76,7],[42,68,5],[67,82,10,11]
]
function anchor(n,expand=false){
  const s=sites[n-1]
  if(!narrow())return [s.x,s.y]
  const [x,y,a,b]=groups.find(g=>g.slice(2).includes(n))
  return expand&&b?[x+(n===b?6:-6),y+(n===b?4.8:-4.8)]:[x,y]
}
function setFocusCam(){
  const [x,y]=anchor(chosen().n,true)
  const z=narrow()?1.85:1.48
  R.cam={x:(50-x)*z,y:(50-y)*z-(narrow()?23:18),z}
}
function pos(x,y){return `style="left:${x}%;top:${y}%"`}
function spot(s,group=null){
  const sel=R.type==='focus'&&R.id===s.id
  const [x,y]=anchor(s.n,!group),rec=current(s).featured&&db.layers[3],fav=favorite(s.id)&&db.layers[2]
  const label=s.name
  if(!(db.layers[0]||rec||fav||sel||group))return ''
  const star=rec?icon('Sparkles',15,'star'):''
  return `<div class="anchor ${sel?'selected':''} ${rec?'rec':''}" ${pos(x,y)}>
    ${btn(group?'group:'+group.join(','):'site:'+s.id,
    shotFor(s,'landmark photo')+`<span class="placename">${fav?icon('Heart',14,'filled'):star}${label}${group?'<b>'+group.length+'</b>':''}</span>`,'spot',group?group.map(n=>sites[n-1].name).join('、'):label)}
    ${sel?`<span class="hint">再点进入园内地图</span>${btn('immerse',icon('Sparkles',17)+'沉浸体验','float-imm')}`:''}
  </div>`
}
function spots(){
  if(narrow()&&R.type==='city'&&R.cam.z<1.72){
    return groups.map(([x,y,...ns])=>{
      const visible=ns.map(n=>sites[n-1]).filter(s=>db.layers[0]||(db.layers[3]&&current(s).featured)||(db.layers[2]&&favorite(s.id)))
      const lead=visible.find(s=>db.layers[2]&&favorite(s.id))||visible.find(s=>db.layers[3]&&current(s).featured)||visible[0]
      return lead?spot(lead,visible.length>1?ns:null):''
    }).join('')
  }
  return sites.map(s=>spot(s)).join('')
}
const districts=[['禄劝县',22,13],['寻甸县',50,19],['东川区',72,14],['富民县',16,33],['嵩明县',81,36],['盘龙区',63,31],['五华区',36.5,39],['西山区',26,74],['官渡区',69,53],['安宁市',7,61],['呈贡区',62,70],['宜良县',79,57],['石林县',77,87],['晋宁区',40,91]]
function terrain(){
  return `<svg class="bounds" viewBox="0 0 1000 560" preserveAspectRatio="none" aria-hidden="true">
   <path class="outline" d="M40 310 Q11 260 74 186 L94 137 151 70 234 42 320 65 374 37 452 51 529 40 574 55 627 26 688 39 730 73 768 64 853 89 888 169 856 188 932 254 905 329 926 387 870 482 745 494 713 531 646 517 586 546 513 511 406 526 327 477 223 513 116 497 65 438 89 395Z"/>
   <path class="districts" d="M87 150l100 42 68 -23 88 38 52 -48 18 -56 -38 -60M255 172l-8 -50 43 -60M531 41l33 51 119 31 50 -52M564 92l-38 65 69 49 34 -39 91 16 40 -115M722 177l36 39 106 -23M759 216l-44 84 -66 30 -101 -21 -61 -49 -39 -17 -62 35 -67 4 -42 62 -85 -10 -19 55 -84 9M187 191l-22 41 59 45 -25 52M224 277l92 5M343 205l40 4 11 61M383 210l66 -46 75 -5M445 166l14 37 36 1 25 45 78 -42M715 298l72 52 113 -21M785 351l-30 57 32 44 -31 42M650 331l-4 50 -75 29M645 380l58 23 52 6M703 404l-66 53 13 57M222 508l36 -65 93 -42M189 336l45 61 24 49"/>
  </svg>${districts.map(([n,x,y])=>`<span class="district" ${pos(x,y)}>${n}</span>`).join('')}<span class="lake-label">滇 池</span>`
}
function particles(){
  return db.motion?`<div class="air">${Array.from({length:11},(_,i)=>`<i style="left:${(i*17+month*3)%98}%;animation-delay:-${i*2.6}s;animation-duration:${13+i%6}s"></i>`).join('')}</div>`:''
}
function locPin(mark=false){
  const p=mark?mark.geo:loc
  if(!p||R.type!=='city')return ''
  const x=49+(p.longitude-102.71)*70,y=46-(p.latitude-25.04)*56
  if(x<0||x>100||y<0||y>100)return ''
  return `<div class="anchor private" ${pos(x,y)}>${mark?ib('entry:'+mark.id,'MapPin','查看私人足迹','pin'):btn('loc-info','<i></i>','position-dot','我的位置 · 估算')}</div>`
}
function compass(){
  return `<div class="compass"><b>N</b><svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="22" fill="#fffdf0" fill-opacity=".62" stroke="#426e62"/><circle cx="30" cy="30" r="19" stroke="#527762" stroke-width="3" stroke-dasharray="0.65 3" fill="none"/><path d="M4 30L25 26 30 3 35 26 56 30 35 34 30 57 25 34Z" fill="#fffbea" stroke="#346856"/><path d="M4 30H30V26L30 3 25 26M30 57V30H56L35 34Z" fill="#226959"/><path d="M30 3V30L35 26Z" fill="#c05d45"/></svg></div>`
}
function tools(isPark){
  return `<div class="tools">
  ${btn(isPark?'filter':'layers',icon('Layers',24)+'<span>图层</span>','tool','管理图层')}
  ${btn('scan',icon('ScanQrCode',24)+'<span>AR 讲解</span>','tool','扫码或点击讲解')}
  </div>
  <div class="zoom"><div>${ib('zoom-in','Plus','放大','')}${ib('zoom-out','Minus','缩小','')}</div>${ib('locate','LocateFixed','回到位置','round locate',23)}</div>`
}
function mapPage(){
  const isPark=R.type==='park',s=chosen(),focus=R.type==='focus'
  const upper=isPark?`<div class="top-left park-title">${back()}<div><strong>${s.name}</strong><small>已探索 ${progress(db,s.id).count}/5</small></div></div>
  <div class="top-right">${ib('park-search','Search','搜索园内点位')}${ib('point-list','List','园内点位列表')}</div>`:
  `<div class="top-left">${focus?back():''}<div class="search-pill">${btn('search',icon('Search',21)+'<span>搜索景点、景观或月份</span>','search','搜索')}${ib('calendar','CalendarDays','全年日历','cal-quick',20)}</div></div>
  ${focus?'':img('brand','brand','春城寻境')}<div class="top-right">${btn('mapmode',icon('Map',21)+'<span>手绘地图</span>'+icon('ChevronDown',16),'mode-btn','切换地图')}</div>`
  return `<div class="map ${R.type}" aria-label="${isPark?s.name+'园内导览图':'昆明全市手绘地图'}">
    <div class="plane"><div class="world">
      ${isPark?`<img src="${s.id==='C01'?(narrow()?'./garden.webp':'./park.webp'):'./gen-park/park-'+s.id+'.jpg'}" class="terrain park-terrain" alt="${html(s.name)}园内导览手绘图" draggable="false" onerror="this.src='./park.webp'" decoding="async">`:img(narrow()?'portrait':'atlas','terrain')}<div class="tint"></div>
      ${isPark?'':terrain()}
      <div class="markers">${isPark?pointPins():spots()}</div>
      ${isPark?'':(db.layers[1]?db.marks.map(locPin).join(''):'')+locPin()}
    </div></div>${particles()}
    ${upper}
    ${tools(isPark)}
    ${!focus&&!isPark?`<div class="map-foot">${compass()}<div>${db.layers[3]?btn('recommend',icon('Sparkles',16,'star')+'当季推荐','legend'):''}<small>手绘示意 · 演示数据</small></div></div>`:''}
    ${focus?focusCard():''}
    ${isPark?'<div class="park-filters">'+filters()+'</div>':''}
  </div>`
}
function moveCamera(animate){
  const world=$('.world')
  if(!world)return
  const {x,y,z}=R.cam
  world.classList.toggle('ease',animate)
  world.style.transform=`translate(${x}%,${y}%) scale(${z})`
  world.style.setProperty('--inv',1/z)
  if(narrow()&&R.type==='city'&&world.dataset.expanded!==String(z>=1.72)){
    world.dataset.expanded=String(z>=1.72)
    $('.markers').innerHTML=spots()
  }
}
function zoom(factor,x=0,y=0){
  const c=R.cam,v=Math.max(1,Math.min(4,c.z*factor)),ratio=v/c.z
  c.x=x+(c.x-x)*ratio;c.y=y+(c.y-y)*ratio;c.z=v
  clampCamera();moveCamera(true)
}
function clampCamera(){
  const c=R.cam,b=(c.z-1)*50+(R.type==='focus'?40:0)
  for(const k of ['x','y'])c[k]=Math.min(b,Math.max(-b,c[k]))
}
function photo(s,m=month,cls=''){
  const a=current(s,m),p=photoPick(s,m)
  if(!p)return `<div class="art ${s.id==='C01'?'lake-art':''} ${cls}" data-season="${season(m)}">${img(a.art,'',s.name+' '+a.title)}<small>${a.source}</small></div>`
  return `<div class="art real ${cls}" data-season="${season(m)}"><img src="${p.src}" alt="${html(s.name+' '+a.title)}" decoding="async" onerror="if(!this.dataset.r){this.dataset.r=1;this.src=this.src.split('?')[0]+'?r='+Date.now()}"><small>${photoCredit(p)}</small></div>`
}
function shotTitle(p,i){const t=(p.title||'').replace(/^\s*(File|Image):/,'');return t?t:`实景照片 ${i+1}`}
function gallery(s){
  const list=photosOf(s.id)
  if(!list.length)return '<p class="note">该景点暂无实景照片，仍以手绘插图代替。</p>'
  return `<div class="gallery">${list.map((p,i)=>`<figure>${btn('view-photo:'+i,`<img src="${p.th||p.src}" alt="${html(s.name+' 实景照片 '+(i+1))}" decoding="async" onerror="if(!this.dataset.r){this.dataset.r=1;this.src=this.src.split('?')[0]+'?r='+Date.now()}">`,'shot',shotTitle(p,i))}<figcaption>${i+1} · ${html(p.lic||'CC')}</figcaption></figure>`).join('')}</div>
  <p class="credit">${icon('Camera',14)} ${list.length} 张实景照片 · 来源 ${html(window.PhotoInfo?.source||'Wikimedia Commons')} · 作者与许可见图片详情</p>`
}
function focusCard(){
  const s=chosen(),a=current()
  return `<article class="focus-card">
    <div class="handle"></div>
    <div class="card-title"><h2>${s.name}</h2><b>${month}月</b><small>${icon('MapPin',14)} 距离待核验</small>${heart(s)}</div>
    <div class="card-info">${btn('photo:'+month,photo(s),'preview','预览图片')}${btn('detail','<strong>'+a.title+'</strong><p>'+a.copy+'</p>','intro')}</div>
    <div class="card-actions">${primary('detail','查看详情','BookOpen')}${secondary('nav','导航','Navigation')}</div>
  </article>`
}
// 园内图和点位
const kinds=['打卡点','卫生间','科普点','美食'],kindIcons=['Flag','Accessibility','BookOpen','Utensils']
function filters(){return kinds.map((v,i)=>btn('kind:'+i,icon(kindIcons[i],17)+v,R.kinds[i]?'on':'',v,'aria-pressed="'+R.kinds[i]+'"')).join('')}
function pointXY(i){
  return narrow()?[[34,18],[61,34],[73,19],[30,45],[36,65],[76,74],[56,51],[20,78]][i]:chosen().poi[i].xy
}
function pointPins(){
  const s=chosen(),done=progress(db,s.id).points
  return s.poi.map((p,i)=>R.kinds[p.kind]?`<div class="anchor poi" ${pos(...pointXY(i))}>
    ${btn('point:'+i,'<i>'+icon(done.includes(p.id)?'Check':kindIcons[p.kind],20)+'</i><span>'+p.name+'</span>',done.includes(p.id)?'done':'kind'+p.kind)}
  </div>`:'').join('')
}
function row(action,name,sub='',visual='',right=icon('ChevronRight',17)){
  return btn(action,visual+'<span><strong>'+html(name)+'</strong>'+(sub?'<small>'+html(sub)+'</small>':'')+'</span>'+right,'row')
}
function tile(i){return '<i class="tile">'+icon(i,21)+'</i>'}
function poiRows(q='',allKinds=true){
  const s=chosen(),done=progress(db,s.id).points
  return s.poi.map((p,i)=>(allKinds||R.kinds[p.kind])&&(p.name+kinds[p.kind]).includes(q)?row('point:'+i,p.name,done.includes(p.id)?'已完成':kinds[p.kind],tile(done.includes(p.id)?'CircleCheck':kindIcons[p.kind])):'').join('')||'<p class="empty">园内暂无该点位</p>'
}
function showPoint(i){
  R.previousCam={...R.cam};R.kinds[chosen().poi[i].kind]=true
  const [x,y]=pointXY(i)
  R.cam={x:(50-x)*1.75,y:(50-y)*1.75-18,z:1.75};clampCamera()
  modal=null;render();openModal('point',{i})
}
function science(){
  const s=chosen(),a=current()
  if(s.id==='C01'){
    if(season(month)===1)return ['荷叶为何不沾水','荷叶表面有许多微小凸起，上面还覆盖着蜡质。水珠很难完全贴住叶面，滚动时还会带走灰尘。']
    if(season(month)===3)return ['红嘴鸥越冬','冬天，红嘴鸥来到昆明越冬。留意它们的红嘴、红脚和黑色翼尖，隔一点距离，安静观察。']
  }
  return [a.title,a.copy+' 试着从枝叶、水色和光影的变化里，找一找这个季节独有的细节。']
}
function pointContent(){
  const {i,ready,success}=modal,s=chosen(),p=s.poi[i],pr=progress(db,s.id)
  const done=pr.points.includes(p.id),checked=pr.visits.some(v=>v.pointId===p.id&&v.season===season(Trip.kunmingMonth(Date.now())))
  const note='<p class="note">演示点位，位置未经现场核验。</p>'
  if(p.kind===1)return '<p>园区东南侧 · 无障碍信息待核验</p>'+note+primary('back','查看位置','MapPin')
  if(p.kind===3)return '<p>西南侧入口附近 · 地方小吃</p><p>资料更新于 2026 年 12 月 · 演示</p>'+note+primary('back','查看位置','MapPin')
  if(p.kind===2)return photo(s)+'<h3>'+science()[0]+'</h3><p>'+science()[1]+'</p><small>来源 · 春城寻境演示科普文字</small>'
  return `<div class="point-status ${done?'done':ready?'ready':''}">${icon(done?'CircleCheck':ready?'Flag':'CircleDot',28)}<div><strong>${success?'打卡成功':checked?'本季已完成':done?'已完成 · 本季可再访':ready?'已进入演示范围':'暂未到达'}</strong><small>${current().title} · ${ready?'模拟距离 12 米':'距离未核验'} · 范围 ${p.radiusM} 米</small></div></div>
  <p>${s.name} · 已探索 ${pr.count}/5</p>
  ${success?.length?`<div class="award">${icon('Award',30)} 获得 ${success.join('、')}</div>`:''}
  <p class="note">点位待核验，实地打卡未开放。模拟到达只记录本机演示进度，按昆明实际日期计算季节。</p>
  <div class="actions">${checked?secondary('back','继续探索','MapPin'):ready?primary('confirm','确认打卡','Check'):primary('simulate','模拟到达','Flag')}${checked?primary('achievements','我的成就','Award'):secondary('achievements','我的成就','Award')}</div>`
}
let visiting=false
async function submitVisit(){
  if(visiting||!modal?.ready)return
  visiting=true
  const m=modal,point=chosen().poi[m.i]
  m.requestId??=uid()
  try{
    if(!navigator.onLine){toast('当前离线，联网后请重试');return}
    const old=db.visits.slice()
    const result=Trip.demoVisit(db,{requestId:m.requestId,point,sample:m.sample})
    if(result.error){m.ready=false;paintModal();toast(result.error);return}
    if(!save()){db.visits=old;return}
    m.success=result.rewards;render()
  }finally{visiting=false}
}
// 搜索和弹层
function inputBox(ph,q=''){return `<div class="inputbox">${icon('Search')}<input type="search" id="query" placeholder="${ph}" value="${html(q)}" autocomplete="off">${ib('clear','X','清空','',18)}</div>`}
function searchRows(list){
  return list.map(({s,m})=>row('choose:'+s.id+':'+m,s.name,m+'月 · '+current(s,m).title,thumbFor(s))).join('')
}
function parseMonth(q){
  const r=q.trim().match(/^(0?[1-9]|1[0-2])\s*月?份?$/)
  return r?+r[1]:0
}
function searchResults(q=''){
  q=q.trim()
  if(!q)return `${row('calendar','全年日历','按月份发现春城风景',tile('CalendarDays'))}
   ${db.history.length?`<h4>最近搜索 ${ib('clear-history','Trash2','清空记录','',16)}</h4><div class="chips">${db.history.map((t,i)=>btn('history:'+i,html(t))).join('')}</div>`:''}
   <h4>热门景观</h4><div class="chips">${['蓝花楹','荷花','观鸥','银杏','日落'].map(q=>btn('tag:'+q,q)).join('')}</div>
   <h4>${month}月推荐</h4>${searchRows(sites.filter(s=>current(s).featured).map(s=>({s,m:month})))}
   <h4>更多景点</h4>${searchRows(sites.filter(s=>!current(s).featured).map(s=>({s,m:month})))}`
  const m=parseMonth(q)
  if(m)return row('goto-month:'+m,'查看 '+m+'月','切换地图月份',motif(m))
  return searchRows(Trip.search(q,month))||'<div class="empty">没有匹配的景点或景观<br>'+secondary('clear','清空重试')+'</div>'
}
function rememberQ(){
  const q=$('#query')?.value.trim()
  if(q){db.history=[q,...db.history.filter(x=>x!==q)].slice(0,6);save()}
}
function toggleItem(a,label,checked){
  return btn(a,label+'<i></i>','toggle '+(checked?'on':''),label,'role="switch" aria-checked="'+checked+'"')
}
function paintModal(){
  let title='',body='',cls=''
  if(!modal){dismiss();return}
  const {type,i,m}=modal,s=chosen()
  switch(type){
    case 'search':case 'park-search':
      const park=type==='park-search'
      title=park?'搜索园内点位':'搜索';cls='search-sheet'
      body=inputBox(park?'仅查'+s.name:'景点、景观或月份',modal.q)+`<div id="results">${park?poiRows(modal.q):searchResults(modal.q)}</div>`
      break
    case 'calendar':
      title='全年景观日历'
      body=`<div class="month-grid">${months.map(n=>btn('calendar:'+n,n+'月',m===n?'active':'')).join('')}</div>
      <h3>${m}月 · ${seasons[season(m)]}日推荐</h3>${searchRows(sites.filter(s=>current(s,m).featured).map(s=>({s,m})))}
      <p class="note">演示月历，花期与候鸟到访以实地情况为准。</p>${secondary('goto-month:'+m,'在地图上查看 '+m+'月','Map')}`
      break
    case 'group':title='附近景点';body=searchRows(modal.ns.map(n=>({s:sites[n-1],m:month})));break
    case 'recommend':title=month+'月当季推荐';body=searchRows(sites.filter(s=>current(s).featured).map(s=>({s,m:month})));break
    case 'layers':title='管理图层';body=['官方景点','个人标记','我的收藏','当季推荐'].map((t,j)=>toggleItem('layer:'+j,t,db.layers[j])).join('')+'<p class="note">仅显示带位置的私人标记。金色星光表示当季推荐。</p>';break
    case 'filter':title='园内图层';body=kinds.map((k,i)=>toggleItem('kind:'+i,k,R.kinds[i])).join('');break
    case 'point-list':title='园内点位';body=poiRows();break
    case 'point':title=s.poi[i].name;body=pointContent();cls='point-sheet';break
    case 'mapmode':title='切换地图';body=row('back','手绘地图','当前地图 · 演示',tile('Brush'),icon('Check'))+row('road','用地图应用导航','在高德 / 腾讯 / 百度地图中打开当前景点',tile('Map'));break
    case 'nav':title='导航到 '+s.name;body=navSheet(s);break
    case 'photo':title=s.name+' · '+m+'月';body=photo(s,m)+'<h3>'+current(s,m).title+'</h3>';cls='viewer';break
    case 'photo-view':{
      const list=photosOf(s.id),i=Math.max(0,Math.min(list.length-1,modal.i||0)),p=list[i]
      if(!p){title='实景照片';body='<p>该景点暂无实景照片。</p>';break}
      title=s.name+' · 实景照片 '+(i+1)+'/'+list.length
      body=`<img class="picture" src="${p.src}" alt="${html(s.name+' 实景照片 '+(i+1))}">
      <h3>${html(shotTitle(p,i))}</h3>
      <p class="note">${icon('Camera',15)} 摄影 ${html(p.author||'见原图页面')} · ${html(p.lic||'CC')}</p>
      <p class="note">${icon('Share2',15)} 原图页面 ${html(p.page||'Wikimedia Commons')}</p>
      <div class="actions">${list.length>1?secondary('view-photo:'+((i-1+list.length)%list.length),'上一张','ChevronLeft'):''}${list.length>1?primary('view-photo:'+((i+1)%list.length),'下一张','ChevronRight'):''}</div>`
      cls='viewer';break
    }
    case 'view-image':title='照片预览';body='<img class="picture" src="'+modal.src+'" alt="照片">';cls='viewer';break
    case 'locate':title='使用当前位置';body='<p>用于在示意地图上查看大致位置。仅在本设备使用，地图不用于导航。</p><div class="actions">'+secondary('back','暂不使用')+primary('grant-location','请求定位','LocateFixed')+'</div>';break
    case 'loc-error':title='未能获取位置';body='<p>请允许浏览器使用定位，或稍后重试。仍可浏览地图、收藏和保存文字。</p><div class="actions">'+secondary('back','知道了')+primary('grant-location','重试')+'</div>';break
    case 'place-manual':title='地点没识别准确？';body=`<p>自动识别到的是「${html(modal.guess||'未知')}」。如果不对，可以改成更具体的地点名称。</p>
      <input id="place-input" class="place-input" maxlength="40" placeholder="例如：云南大学（呈贡校区）格物楼" value="${html(modal.guess||'')}">
      <p class="note">常用地点</p>
      <div class="place-chips" id="place-chips">${sites.map(s=>`<button type="button" data-place="${html(s.place||s.name)}">${html(s.place||s.name)}</button>`).join('')}</div>
      <div class="actions">${secondary('back','取消')}${primary('save-place','用这个地点','Check')}</div>`;break
    case 'share':title='分享这条足迹';body=`<p>链接里只包含文字和地点，照片不会上传。</p>
      <div class="share-box">${html((modal.text||'').slice(0,90)||'（无文字）')}${modal.place?'<small>'+html(modal.place)+'</small>':''}</div>
      <div class="button-stack">${primary('share-system','用系统分享（微信、微博等）','Share2')}${secondary('share-weibo','直接打开微博分享','Share2')}${secondary('copy-share','复制分享链接','Link')}</div>`;break
    case 'share-code':title='复制分享链接';body=`<p>浏览器没允许自动复制，请长按下面的链接后复制。</p><textarea id="share-code-text" class="code-area" readonly>${html(modal.link||'')}</textarea><div class="actions">${secondary('back','关闭')}</div>`;break
    case 'exit':title='保留这条标记吗？';body='<p>草稿仅保存在本机，下次可以继续编辑。</p><div class="button-stack">'+primary('keep','保存草稿','Save')+secondary('discard','放弃编辑')+btn('back','继续编辑','text-btn')+'</div>';break
    case 'draft':title='有一条未完成的标记';body='<p>'+stamp(db.draft.lockedAt)+' · '+html(db.draft.text.slice(0,45)||'图片标记')+'</p><div class="actions">'+secondary('new-mark','新建并替换')+primary('resume','继续编辑')+'</div>';break
    case 'delete':title='删除这条足迹？';body='<p>删除后将从地图和列表中移除，打卡与收藏不变。</p><div class="actions">'+secondary('back','取消')+primary('delete-entry','确认删除')+'</div>';break
    case 'logout':title='结束本机访客会话？';body='<p>没有接入账号服务。退出后将以新访客开始，无法找回本机访客的收藏、进度与足迹。</p><div class="actions">'+secondary('back','取消')+primary('logout-yes','确认退出')+'</div>';break
    case 'ar-guide':title='AR 讲解怎么用';body=`<div class="ar-guide-steps">
      <div class="ar-guide-step">${shotFor(site('C01'),'ar-guide-pic')}<div><b>① 对准识别</b><p>对着景点二维码，或点下方示例，相机画面里会浮出这个景点的实景照片。</p></div></div>
      <div class="ar-guide-step">${shotFor(site('C04'),'ar-guide-pic')}<div><b>② 点光点听讲解</b><p>画面上的三个光点对应园内三处，点开就是该处的照片、文字和语音。</p></div></div>
      <div class="ar-guide-step">${shotFor(site('C12'),'ar-guide-pic')}<div><b>③ 换照片与合影</b><p>底部可在多张实景照片之间切换，也能把相机画面与照片合成一张 AR 合影。</p></div></div>
      </div>${primary('ar-guide-ok','开始体验')}`;break
    case 'sync-paste':title='粘贴同步码';body=`<p>粘贴另一台设备复制的同步码。导入会覆盖本机的收藏、足迹与进度。</p><textarea id="sync-text" class="code-area" placeholder="CCX1-…" aria-label="同步码"></textarea><div class="actions">${secondary('back','取消')}${primary('apply-code','开始导入','Check')}</div>`;break
    case 'sync-code':title='复制同步码';body=`<p>浏览器未允许自动复制，请长按选中下面的代码后复制。</p><textarea id="sync-code-text" class="code-area" readonly>${html(modal.code)}</textarea><div class="actions">${secondary('back','关闭')}</div>`;break
    case 'install-help':title='添加到桌面';body=`<p>${isIOS()?'在 Safari 中点击底部「分享」按钮，选择「添加到主屏幕」，确认添加。':'打开浏览器菜单，选择「安装应用」或「添加到主屏幕」；桌面版可点击地址栏右侧的安装图标。'}</p><p>添加后会以独立窗口全屏打开，并缓存地图与插画，断网也能浏览已看过的内容。</p>${primary('back','知道了')}`;break
    case 'info':title=modal.heading;body=(Array.isArray(modal.text)?modal.text:[modal.text]).map(t=>'<p>'+html(t)+'</p>').join('')+primary('back','知道了');break
    case 'poster':title=modal.title;body=`<img class="poster" src="${modal.src}" alt="海报预览"><div class="actions">${secondary('back','返回')}${primary('download','保存图片','Download')}</div>`;break
  }
  $('#app').inert=true
  $('#overlay').innerHTML=`<div class="veil" data-act="back"></div><section class="sheet ${cls}" role="dialog" aria-label="${html(title)}"><header><h2>${html(title)}</h2>${closeBtn()}</header><div class="sheet-body">${body}</div></section>`
  if($('#query'))$('#query').focus({preventScroll:true})
  else if($('#sync-text'))$('#sync-text').focus({preventScroll:true})
  else if($('#sync-code-text')){$('#sync-code-text').focus();$('#sync-code-text').select()}
  else $('.sheet header button')?.focus({preventScroll:true})
  // 地点输入：点常用地点直接填入，回车即确认
  const place=$('#place-input')
  if(place){
    const chips=$('#place-chips')
    if(chips)chips.onclick=e=>{
      const b=e.target.closest('[data-place]')
      if(!b)return
      place.value=b.dataset.place
      place.focus()
    }
    place.onkeydown=e=>{
      if(e.key==='Enter'){e.preventDefault();e.target.blur();commitPlace()}
    }
  }
}
function info(heading,text){openModal('info',{heading,text})}
// 可用导航：交给手机/电脑上已安装的地图应用按景点名检索
const mapLinks=s=>{
  const name=s.name,city='昆明',full=city+name
  return [
    ['高德地图','https://uri.amap.com/search?keyword='+encodeURIComponent(name)+'&city='+encodeURIComponent(city)+'&view=map&callnative=1','手机优先唤起 App'],
    ['腾讯地图','https://apis.map.qq.com/uri/v1/search?keyword='+encodeURIComponent(name)+'&region='+encodeURIComponent(city)+'&referer=chuncheng','微信里也能打开'],
    ['百度地图','https://api.map.baidu.com/geocoder?address='+encodeURIComponent(full)+'&output=html&src=chunchengxunjing','网页版直接定位'],
    ['Apple 地图','https://maps.apple.com/?q='+encodeURIComponent(full),'iPhone / Mac 自带'],
    ['Google 地图','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(full),'需要境外网络'],
    ['系统地图','geo:0,0?q='+encodeURIComponent(full),'安卓默认地图']
  ]
}
function navSheet(s){
  return `<p class="note">选择一个地图应用，会用「${html(s.name)}」在昆明范围内检索并规划路线。</p>
  <div class="link-list">${mapLinks(s).map(([t,u,d])=>`<a class="link-row" href="${u}" target="_blank" rel="noopener noreferrer"><span><strong>${t}</strong><small>${d}</small></span>${icon('ChevronRight',17)}</a>`).join('')}</div>
  <p class="note">${icon('Info',15)} 景区入口坐标尚未现场核验，实际出入口与停车点请以地图应用结果为准。</p>
  <div class="actions">${secondary('copy-name:'+s.id,'复制地点名称','Share2')}${primary('park','园内导览','Map')}</div>`
}
async function copyText(text,ok='已复制'){
  try{await navigator.clipboard.writeText(text);toast(ok);return true}
  catch{
    const ta=document.createElement('textarea')
    ta.value=text;ta.style.position='fixed';ta.style.opacity='0'
    document.body.appendChild(ta);ta.select()
    let done=false
    try{done=document.execCommand('copy')}catch{}
    ta.remove()
    toast(done?ok:'复制失败，请长按选择文本')
    return done
  }
}
function header(title,right=''){
  return `<header class="page-head">${back()}<h2>${title}</h2>${right||'<i></i>'}</header>`
}
function tabs(names,index=R.tab||0,a='tab'){return '<div class="tabs">'+names.map((t,i)=>btn(a+':'+i,t,index===i?'active':'')).join('')+'</div>'}
function details(){
  const s=chosen(),a=current()
  return `<div class="scroll details">
    <div class="cover">${btn('photo:'+month,photo(s),'','预览封面')}${back()}${heart(s)}</div>
    <section class="detail-main content"><small>${s.district}　/　${month}月</small><h1>${s.name}</h1>
    ${tabs(['景观探索','实用攻略'])}
    ${R.tab?`<h3>出行参考</h3><p>开放时间、门票与交通信息待核实，出行前请查看景区公告。</p>
    <div class="actions">${primary('park','园内导览','Map')}${secondary('nav','导航','Navigation')}</div>
    <h3>推荐路线</h3><p>游览路径尚未核验，可先查看园内点位。</p>
    <h3>同区景点</h3>${searchRows(sites.filter(t=>t!==s&&t.district===s.district).map(s=>({s,m:month})))||'<p>暂无同区景点</p>'}`:
    `<h2>${a.title}</h2><p>${a.copy}</p><div class="actions">${primary('immerse','沉浸体验','Sparkles')}</div>
    <h3>实景图集</h3>${gallery(s)}
    <h3>${science()[0]}</h3><p>${science()[1]}</p>
    <h3>景点故事</h3><p>${s.id==='C01'?'沿湖寻访九龙池。相传这里曾有九处泉眼，翠湖因而也有了“九龙池”的旧称。':s.copy}</p>
    <h3>观赏位置</h3><p>${s.poi.slice(0,5).map(p=>p.name).join('、')}。点位为演示资料，待现场核验。</p>${primary('park','进入园内地图','Map')}`}
    </section></div>`
}
const mainMonths=[4,7,10,12]
function immersive(){
  const s=chosen(),a=current(),list=photosOf(s.id),p0=list[0],p1=list[1]||p0,p2=list[2]||p0
  const shot=p=>p?`<img src="${p.src}" alt="${html(s.name)}" decoding="async" onerror="if(!this.dataset.r){this.dataset.r=1;this.src=this.src.split('?')[0]+'?r='+Date.now()}">`:img(s.id,'single')
  return `<div class="immersion" style="--shift:${R.shift||0}px">
  <div class="parallax far">${p1?shot(p1):img('atlas')}</div>
  <div class="parallax mid">${p0?shot(p0).replace('<img','<img class="single"'):img(s.id,'single')}${btn('hot:1',icon('Plus'),'hot building','探索建筑')}</div>
  ${particles()}
  <div class="parallax near">${p2?`<span class="near-shot">${shot(p2)}<i class="near-tag">${a.title}</i></span><i class="near-plus">${icon('Plus')}</i>`:btn('hot:2',motif(month)+'<i>'+icon('Plus')+'</i>','hot object','探索季节')}${btn('hot:2',icon('Plus'),'near-hit','再看一张')}</div>
  <div class="top-left">${back()}<span class="imm-name">${s.name} · ${a.title}</span></div>
  <span class="art-note">实景照片 · 分层呈现</span>
  ${R.hot?`<div class="hot-note">${ib('hot:0','X','收起','')}<h3>${R.hot===2?science()[0]:s.name}</h3><p>${R.hot===2?science()[1]:s.copy}</p></div>`:''}</div>`
}
// AR 实景讲解：相机实时画面 + 插画叠加 + 多点讲解 + 语音 + 合影
let arHold=false,speaking=null,arTilt={x:0,y:0},arGyroBound=false
const arFrames=[[1.12,'28% 30%'],[1.38,'62% 52%'],[1.66,'46% 74%']]
const arSpot=[[34,30],[66,46],[47,68]]
const arArt=(s,m=month)=>{
  const list=photosOf(s.id)
  const p=list.length?list[((R.arPhoto||0)%list.length+list.length)%list.length]:null
  return p?{src:p.src,real:true,photo:p}:{src:assetPath(current(s,m).art),real:false}
}
function scanPage(){
  return `<div class="ar no-cam">
    <video id="ar-video" playsinline muted autoplay></video>
    <div class="ar-veil"></div>
    <header class="ar-head">${back()}<div><strong>AR 实景讲解</strong><small>对准景点二维码，或直接选下方示例</small></div>${ib('ar-help','Info','使用说明')}</header>
    <div class="ar-frame"><i></i><i></i><i></i><i></i><span class="ar-laser"></span></div>
    <p class="ar-note" id="scan-note">正在开启相机…</p>
    <div class="ar-foot">
      <div class="inputbox">${icon('QrCode',19)}<input id="code" placeholder="也可输入编号，如 C01" aria-label="景点或文创编号">${btn('product','识别','text-btn')}</div>
      <div class="ar-direct">${primary('ar-direct','点击进入科普讲解','Sparkles')}<small>不用相机：选一个景点，直接看实景照片、光点讲解和语音。扫码功能仍保留在上方。</small></div>
      <div class="chips">${['C01','C02','C04','C07','C12','C15','C18','C20'].map(id=>btn('product:'+id,site(id).name)).join('')}</div>
      <p class="note">${icon('WifiOff',15)} 相机不可用时，示例景点同样有完整的 AR 讲解与合影。</p>
    </div>
    <div id="ar-stage"></div>
    <div id="ar-layer"></div>
  </div>`
}
function stopCamera(){
  scanSeq++;stream?.getTracks().forEach(t=>t.stop());stream=null
}
function cameraFail(msg){
  stopCamera()
  $('.ar')?.classList.add('no-cam')
  setNote(msg)
}
function setNote(txt){const el=$('#scan-note');if(el)el.textContent=txt}
async function startCamera(){
  stopCamera()
  const seq=scanSeq,video=$('#ar-video')
  if(!video)return
  setNote('正在开启相机…')
  if(!navigator.mediaDevices?.getUserMedia){cameraFail('此浏览器不支持相机，可选择下方示例');return}
  const guard=setTimeout(()=>{if(seq===scanSeq&&!stream)cameraFail('没有获得相机画面，可选择下方示例')},6500)
  try{
    const cam=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:960}}})
    if(scanSeq!==seq){cam.getTracks().forEach(t=>t.stop());return}
    stream=cam
    clearTimeout(guard)
    video.srcObject=cam
    $('.ar')?.classList.remove('no-cam')
    await video.play().catch(()=>{})
    if(!window.BarcodeDetector){setNote('此浏览器不支持扫码，可选择下方示例景点');return}
    const detector=new BarcodeDetector({formats:['qr_code']})
    setNote('对准二维码，识别后自动讲解')
    async function check(){
      if(seq!==scanSeq)return
      if(arHold){setTimeout(check,320);return}
      try{
        const [hit]=video.readyState>=2?await detector.detect(video):[]
        if(seq!==scanSeq)return
        if(hit&&arExplain(hit.rawValue))return
        setTimeout(check,320)
      }catch{setNote('识别中断，可点下方示例继续')}
    }
    check()
  }catch{if(seq===scanSeq)cameraFail('相机不可用，可选择下方示例景点')}
}
function parseAr(raw){
  const text=String(raw||'').trim()
  if(!text)return null
  if(Object.hasOwn(Trip.products,text.toUpperCase()))return {id:Trip.products[text.toUpperCase()].id,month:Trip.products[text.toUpperCase()].month||0}
  let id='',m=0
  if(text.startsWith('{')){
    try{const o=JSON.parse(text);id=String(o.site||o.id||o.siteId||'');m=+o.month||0}catch{}
  }
  if(!id){
    const hit=text.match(/(?:^|[^A-Za-z0-9])[Cc](\d{1,2})(?:[^0-9]|$)/)
    if(hit)id='C'+String(+hit[1]).padStart(2,'0')
  }
  const s=site(id)
  if(!s)return null
  return {id:s.id,month:m>0&&m<13?m:0}
}
function arScene(){
  const s=site(R.ar)
  if(!s)return ''
  const a=current(s),pts=Trip.arPoints[s.id]||[],art=arArt(s)
  return `<div class="ar-live" id="ar-live">
    <div class="ar-bb" id="ar-bb">
      <div class="ar-art ${art.real?'real':''}" data-season="${season(month)}"><img src="${art.src}" class="ar-img" alt="${html(s.name)}实景">${art.real?'':'<span class="ar-real-tag">手绘插画</span>'}<i class="ar-tint"></i></div>
      <span class="ar-label">${s.name}<small>${month}月 · ${a.title}</small></span>
      ${pts.map((p,i)=>btn('ar-point:'+i,'<i></i><b>'+p[0]+'</b>','ar-spot h'+i+(R.arPoint===i?' on':''),p[0],`style="--px:${arSpot[i][0]}%;--py:${arSpot[i][1]}%"`)).join('')}
    </div>
    <p class="ar-tip">拖动环视 · 点光点听讲解</p>
  </div>
  <div class="ar-bar">
    ${btn('ar-speak',icon(speaking?'Pause':'Music',18)+(speaking?'停止':'语音'),'ar-tool')}
    ${btn('ar-season',icon('Leaf',18)+'换图','ar-tool')}
    ${btn('ar-shot',icon('Camera',18)+'合影','ar-tool')}
    ${btn('ar-gyro',icon('Compass',18)+'体感','ar-tool')}
    ${btn('ar-exit',icon('X',18)+'退出','ar-tool')}
  </div>`
}
function arPointCard(){
  const s=site(R.ar),a=current(s),pts=Trip.arPoints[s.id]||[['景点讲解',a.copy]]
  const p=pts[R.arPoint]||pts[0],[z,pos]=arFrames[R.arPoint]||arFrames[0],art=arArt(s)
  const list=photosOf(s.id)
  return `<article class="ar-card" role="dialog" aria-label="${html(p[0])}">
    <div class="ar-shot-pic ${art.real?'real':''}" style="--z:${z};--pos:${pos}"><img src="${art.src}" class="ar-pic" alt="${html(p[0])}">${art.real?'':'<span class="ar-real-tag">手绘插画</span>'}<span class="ar-badge">${month}月 ${seasons[season(month)]}</span></div>
    <div class="ar-head-card"><div><small>${s.name} · ${R.arPoint+1}/${pts.length} 处</small><h2>${html(p[0])}</h2></div>${ib('ar-back','X','回到画面','plain')}</div>
    <p class="ar-copy">${html(p[1])}</p>
    ${list.length?`<div class="ar-real-row"><small>实景照片</small>${list.map((ph,i)=>btn('ar-real:'+i,'实景 '+(i+1),(R.arPhoto||0)===i?'on':'')).join('')}</div>`:''}
    <div class="ar-actions">${btn('ar-speak',icon(speaking?'Pause':'Music',18)+(speaking?'停止朗读':'听讲解'),'secondary')}${btn('ar-next',icon('ArrowRight',18)+'下一处','primary')}</div>
  </article>`
}
function arExplain(raw){
  const hit=parseAr(raw)
  if(!hit)return false
  if(hit.month)month=hit.month
  R.ar=hit.id;R.arPoint=null;arHold=true;arTilt={x:0,y:0}
  const stage=$('#ar-stage')
  if(!stage)return false
  $('.ar')?.classList.add('live')
  stage.innerHTML=arScene()
  const layer=$('#ar-layer')
  if(layer){layer.innerHTML='';layer.classList.remove('on')}
  arApplyTilt()
  if(!load(storageKey+'.ar-seen'))setTimeout(()=>{if(R.ar&&modal===null)openModal('ar-guide')},500)
  return true
}
function refreshAr(){
  const stage=$('#ar-stage'),layer=$('#ar-layer')
  if(stage&&R.ar)stage.innerHTML=arScene()
  if(layer&&R.ar&&R.arPoint!=null)layer.innerHTML=arPointCard()
  arApplyTilt()
}
function arApplyTilt(){
  const bb=$('#ar-bb')
  if(!bb)return
  const x=Math.max(-90,Math.min(90,arTilt.x)),y=Math.max(-70,Math.min(70,arTilt.y))
  bb.style.transform=`translate(-50%,-50%) translate3d(${(x*.55).toFixed(1)}px,${(y*.45).toFixed(1)}px,0) rotateY(${(x*.14).toFixed(2)}deg) rotateX(${(-y*.12).toFixed(2)}deg)`
  bb.style.setProperty('--shadow',`${(-x*.5).toFixed(0)}px`)
}
function stopSpeak(){
  try{if(window.speechSynthesis)window.speechSynthesis.cancel()}catch{}
  speaking=null
}
function arSpeech(){
  const s=site(R.ar)
  if(!s)return ''
  const a=current(s)
  if(R.arPoint!=null){
    const p=(Trip.arPoints[s.id]||[])[R.arPoint]
    if(p)return `${p[0]}。${p[1]}`
  }
  const [q,ans]=science()
  return `${s.name}，${month}月，${a.title}。${a.copy}${q}。${ans}`
}
// 有些安卓浏览器没有语音合成，用能力判断代替直接调用，避免整页脚本中断
const canSpeak=()=>!!(window.speechSynthesis&&typeof window.SpeechSynthesisUtterance==='function')
if(canSpeak()){
  try{window.speechSynthesis.getVoices()}catch{}
  try{window.speechSynthesis.addEventListener('voiceschanged',()=>{try{window.speechSynthesis.getVoices()}catch{}})}catch{}
}
function softVoice(){
  const list=(canSpeak()?window.speechSynthesis.getVoices():[])||[]
  const zh=list.filter(v=>/zh|cmn/i.test(v.lang||''))
  const prefer=['xiaoxiao','xiaoyi','xiaomo','xiaohan','yaoyao','huihui','tingting','tian','mei-jia','sin-ji','lili','female','女']
  const hit=zh.find(v=>prefer.some(k=>(v.name||'').toLowerCase().includes(k)))
  return hit||zh.find(v=>/female|女/i.test(v.name||''))||zh[0]||null
}
function speakAr(){
  if(!R.ar)return
  if(speaking){stopSpeak();refreshAr();return}
  if(!canSpeak()){toast('当前浏览器不支持语音朗读，可看下方文字讲解');return}
  const u=new window.SpeechSynthesisUtterance(arSpeech())
  u.lang='zh-CN';u.rate=.86;u.pitch=1.05;u.volume=.92
  const v=softVoice()
  if(v)u.voice=v
  u.onend=()=>{if(speaking===u){speaking=null;refreshAr()}}
  u.onerror=()=>{if(speaking===u){speaking=null;refreshAr()}}
  try{
    window.speechSynthesis.cancel();window.speechSynthesis.speak(u);speaking=u;refreshAr()
  }catch{toast('语音朗读启动失败')}
}
function showArPoint(i){
  if(!R.ar)return
  const pts=Trip.arPoints[R.ar]||[]
  if(!pts.length)return
  R.arPoint=(i+pts.length)%pts.length
  const layer=$('#ar-layer')
  if(!layer)return
  layer.innerHTML=arPointCard();layer.classList.add('on')
  const spot=$('.ar-spot.h'+R.arPoint)
  all('.ar-spot').forEach(el=>el.classList.remove('on'))
  spot?.classList.add('on')
}
function closeArPoint(){
  stopSpeak();R.arPoint=null
  const layer=$('#ar-layer')
  if(layer){layer.innerHTML='';layer.classList.remove('on')}
  all('.ar-spot').forEach(el=>el.classList.remove('on'))
}
async function arGyro(){
  const DOE=window.DeviceOrientationEvent
  if(!DOE){toast('当前设备不支持方向感应，拖动画面也能环视');return}
  try{
    if(typeof DOE.requestPermission==='function'){
      const res=await DOE.requestPermission()
      if(res!=='granted'){toast('未获得体感权限，可继续拖动环视');return}
    }
  }catch{toast('体感权限不可用，可继续拖动环视');return}
  if(!arGyroBound){
    arGyroBound=true
    addEventListener('deviceorientation',e=>{
      if(!R.ar||document.hidden)return
      arTilt={x:(e.gamma||0)*1.7,y:(e.beta||0)*1.1-12}
      arApplyTilt()
    })
  }
  toast('体感已开启，举着手机慢慢环视')
}
async function arShot(){
  const s=site(R.ar)
  if(!s){toast('请先识别景点');return}
  const a=current(s),video=$('#ar-video')
  const W=1080,H=1440
  const cv=document.createElement('canvas');cv.width=W;cv.height=H
  const ctx=cv.getContext('2d')
  const cover=(image)=>{
    const w=image.width||image.videoWidth,h=image.height||image.videoHeight
    const k=Math.max(W/w,H/h)
    ctx.drawImage(image,(W-w*k)/2,(H-h*k)/2,w*k,h*k)
  }
  try{
    if(video&&video.readyState>=2&&video.videoWidth)cover(video)
    else{ctx.fillStyle='#0b201e';ctx.fillRect(0,0,W,H);cover(await readImage(assetPath('atlas')))}
    const shade=ctx.createLinearGradient(0,0,0,H)
    shade.addColorStop(0,'rgba(7,24,22,.34)');shade.addColorStop(.45,'rgba(7,24,22,0)');shade.addColorStop(1,'rgba(7,24,22,.72)')
    ctx.fillStyle=shade;ctx.fillRect(0,0,W,H)
    const art=await readImage(arArt(s).src)
    const aw=760,ah=aw*art.height/art.width,ax=(W-aw)/2,ay=H*.30
    ctx.save()
    ctx.shadowColor='rgba(4,20,18,.55)';ctx.shadowBlur=48;ctx.shadowOffsetY=18
    ctx.fillStyle='#fffdf4'
    ctx.beginPath()
    if(ctx.roundRect)ctx.roundRect(ax-14,ay-14,aw+28,ah+28,28)
    else ctx.rect(ax-14,ay-14,aw+28,ah+28)
    ctx.fill();ctx.restore()
    ctx.save()
    ctx.beginPath()
    if(ctx.roundRect)ctx.roundRect(ax,ay,aw,ah,18)
    else ctx.rect(ax,ay,aw,ah)
    ctx.clip();ctx.drawImage(art,ax,ay,aw,ah);ctx.restore()
    ctx.fillStyle='#fffdf2';ctx.textAlign='center'
    ctx.font='bold 62px "Kaiti SC",serif'
    ctx.fillText(s.name,W/2,H*.16)
    ctx.font='30px "PingFang SC",sans-serif'
    ctx.fillStyle='#dcefe4'
    ctx.fillText(`${month}月 · ${a.title} · ${seasons[season(month)]}季`,W/2,H*.16+52)
    ctx.fillStyle='#fffdf2';ctx.font='bold 44px "Kaiti SC",serif'
    ctx.fillText('春城寻境 · AR 合影',W/2,H-96)
    ctx.font='24px "PingFang SC",sans-serif';ctx.fillStyle='#b9d8cb'
    ctx.fillText(day(new Date().toISOString()),W/2,H-52)
    openModal('poster',{src:cv.toDataURL('image/jpeg',.9),title:s.name+' · AR 合影'})
  }catch{toast('合影生成失败，请重试')}
}
function closeAr(){
  stopSpeak();arHold=false;R.ar=null;R.arPoint=null
  $('.ar')?.classList.remove('live')
  const stage=$('#ar-stage');if(stage)stage.innerHTML=''
  const layer=$('#ar-layer');if(layer){layer.innerHTML='';layer.classList.remove('on')}
  setNote('对准二维码，识别后进入 AR 讲解')
}
function product(code){
  const raw=String(code||'').trim()
  if(!raw){toast('请输入编号，例如 C01');return}
  if(!arExplain(raw))toast('未识别的编号，试试 C01')
}
// 云端账号与足迹广场（Supabase）：登录后所有人可见的动态时间线
const CLOUD={url:'https://wusbknzzduarzkiswnvm.supabase.co',key:'sb_publishable_2dRSARWPsRaGAIIAkTtLBg_kA7Ii4vh'}
const cloudKey=storageKey+'.cloud'
let cloud=load(cloudKey)||null
let wall={list:[],likes:[],comments:[],loading:false,error:''}
const cloudOn=()=>!!(cloud&&cloud.access&&cloud.uid)
const cloudNick=()=>cloud&&(cloud.nick||(cloud.email||'').split('@')[0])||'旅行者'
function cloudStore(){try{if(cloud)localStorage.setItem(cloudKey,JSON.stringify(cloud));else localStorage.removeItem(cloudKey)}catch{}}
async function cloudFetch(path,opt={},retry=true){
  const headers={apikey:CLOUD.key,'Content-Type':'application/json',...(opt.headers||{})}
  if(cloud&&cloud.access)headers.Authorization='Bearer '+cloud.access
  const res=await fetch(CLOUD.url+path,{...opt,headers})
  if(res.status===401&&retry&&cloud&&cloud.refresh){
    if(await cloudRefresh())return cloudFetch(path,opt,false)
  }
  const text=await res.text()
  let data=null
  try{data=text?JSON.parse(text):null}catch{data=text}
  if(!res.ok){
    const msg=data&&(data.message||data.msg||data.error_description||data.error)
    throw new Error(typeof msg==='string'?msg:'请求失败 '+res.status)
  }
  return data
}
async function cloudRefresh(){
  try{
    const r=await fetch(CLOUD.url+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:CLOUD.key,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:cloud.refresh})})
    if(!r.ok)return false
    const d=await r.json()
    cloud={...cloud,access:d.access_token,refresh:d.refresh_token||cloud.refresh,uid:d.user&&d.user.id||cloud.uid}
    cloudStore()
    return true
  }catch{return false}
}
async function cloudAuth(kind){
  const email=($('#c-email')&&$('#c-email').value||'').trim()
  const pass=$('#c-pass')&&$('#c-pass').value||''
  const nick=($('#c-nick')&&$('#c-nick').value||'').trim()
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){toast('请输入有效邮箱');return}
  if(pass.length<6){toast('密码至少 6 位');return}
  R.busy=true;render()
  try{
    const up=kind==='up'
    const res=await fetch(CLOUD.url+'/auth/v1/'+(up?'signup':'token?grant_type=password'),{
      method:'POST',
      headers:{apikey:CLOUD.key,'Content-Type':'application/json'},
      body:JSON.stringify(up?{email,password:pass,data:{nickname:nick||email.split('@')[0]}}:{email,password:pass})
    })
    const d=await res.json().catch(()=>null)
    if(!res.ok)throw new Error(d&&(d.msg||d.message||d.error_description)||'登录失败，请检查邮箱和密码')
    if(!d.access_token)throw new Error('这个账号还需要邮箱验证，请查收邮件后再登录')
    const u=d.user||{}
    cloud={access:d.access_token,refresh:d.refresh_token,uid:u.id,email:u.email||email,nick:nick||(u.user_metadata&&u.user_metadata.nickname)||(u.email||email).split('@')[0]}
    cloudStore()
    try{await cloudFetch('/rest/v1/profiles',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({id:cloud.uid,nickname:cloud.nick})})}catch{ }
    R.busy=false
    toast(up?'注册成功，已登录':'已登录，欢迎回来')
    stack=[];R={type:'moments',cam:initialCam()}
    render();syncWall()
  }catch(err){
    R.busy=false;render()
    toast('✕ '+(err.message||'网络异常'))
  }
}
function cloudOut(){
  cloud=null;cloudStore()
  wall={list:[],likes:[],comments:[],loading:false,error:''}
  toast('已退出登录')
  render()
}
async function syncWall(){
  if(wall.loading)return
  wall.loading=true;wall.error=''
  if(R.type==='moments'||R.type==='auth')render()
  try{
    const [list,likes,comments]=await Promise.all([
      cloudFetch('/rest/v1/moments?select=*&order=created_at.desc&limit=60'),
      cloudFetch('/rest/v1/moment_likes?select=moment_id,user_id'),
      cloudFetch('/rest/v1/moment_comments?select=*&order=created_at.asc&limit=300')
    ])
    wall.list=list||[];wall.likes=likes||[];wall.comments=comments||[]
  }catch(err){
    wall.error=err.message||'网络异常'
  }
  wall.loading=false
  if(R.type==='moments'||R.type==='auth')render()
}
async function publishMoment(){
  if(!cloudOn()){go('auth',{mode:'in'});return}
  const body=($('#m-body')&&$('#m-body').value||'').trim()
  if(!body){toast('先写点内容再发布');return}
  const place=($('#m-place')&&$('#m-place').value||'').trim()
  const send=$('#m-send')
  if(send){send.disabled=true;send.textContent='发布中…'}
  try{
    await cloudFetch('/rest/v1/moments',{
      method:'POST',
      headers:{Prefer:'return=representation'},
      body:JSON.stringify({user_id:cloud.uid,nickname:cloudNick(),body,place,site:R.mSite||'',month:R.mSite?month:null})
    })
    R.mDraft='';R.mPlace='';R.mSite=''
    toast('已发布，所有使用者都能看到')
    render();syncWall()
  }catch(err){
    toast('发布失败：'+(err.message||'网络异常'))
    render()
  }
}
async function toggleLike(id){
  if(!cloudOn()){go('auth',{mode:'in'});return}
  const mine=wall.likes.some(l=>l.moment_id===id&&l.user_id===cloud.uid)
  try{
    if(mine)await cloudFetch('/rest/v1/moment_likes?moment_id=eq.'+id+'&user_id=eq.'+cloud.uid,{method:'DELETE',headers:{Prefer:'return=minimal'}})
    else await cloudFetch('/rest/v1/moment_likes',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({moment_id:id,user_id:cloud.uid})})
    wall.likes=mine?wall.likes.filter(l=>!(l.moment_id===id&&l.user_id===cloud.uid)):[...wall.likes,{moment_id:id,user_id:cloud.uid}]
    render()
  }catch(err){toast('操作失败：'+(err.message||'网络异常'))}
}
async function sendComment(id){
  if(!cloudOn()){go('auth',{mode:'in'});return}
  const el=$('#cm-'+id)
  const body=(el&&el.value||'').trim()
  if(!body){toast('写点评论再发');return}
  try{
    await cloudFetch('/rest/v1/moment_comments',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({moment_id:id,user_id:cloud.uid,nickname:cloudNick(),body})})
    el.value=''
    toast('评论已发布')
    syncWall()
  }catch(err){toast('评论失败：'+(err.message||'网络异常'))}
}
async function submitFeedback(){
  const form=R.form||{}
  const body=($('#feedback')&&$('#feedback').value||'').trim()
  const contact=($('#fb-contact')&&$('#fb-contact').value||'').trim()
  if(body.length<4){toast('请把问题写清楚一点，至少 4 个字');return}
  const send=$('[data-act="send-feedback"]')
  if(send){send.disabled=true;send.textContent='提交中…'}
  try{
    await cloudFetch('/rest/v1/feedback',{
      method:'POST',
      headers:{Prefer:'return=minimal'},
      body:JSON.stringify({category:form.category||'其他',body,contact,device:(navigator.userAgent||'').slice(0,180)})
    })
    db.feedback=null;save()
    R.form={category:'功能建议',text:'',contact:'',images:[]}
    toast('反馈已提交，感谢你的建议')
    render()
  }catch(err){
    db.feedback={category:form.category||'其他',text:body,contact,images:[]}
    save()
    toast('提交失败，已存为本机草稿：'+(err.message||'网络异常'))
    render()
  }
}
async function deleteMoment(id){
  try{
    await cloudFetch('/rest/v1/moments?id=eq.'+id,{method:'DELETE',headers:{Prefer:'return=minimal'}})
    wall.list=wall.list.filter(m=>m.id!==id)
    toast('已删除动态')
    render()
  }catch(err){toast('删除失败：'+(err.message||'网络异常'))}
}
function momentCard(m){
  const likeN=wall.likes.filter(l=>l.moment_id===m.id).length
  const liked=cloudOn()&&wall.likes.some(l=>l.moment_id===m.id&&l.user_id===cloud.uid)
  const cm=wall.comments.filter(c=>c.moment_id===m.id)
  const mine=cloudOn()&&m.user_id===cloud.uid
  const s=m.site?site(m.site):null
  return `<article class="moment">
  <header><span class="mava">${html((m.nickname||'旅行者').slice(0,1))}</span><div><strong>${html(m.nickname||'旅行者')}</strong><small>${stamp(m.created_at)}${m.place?' · '+html(m.place):''}</small></div>${mine?btn('m-del:'+m.id,icon('Trash2',17),'round plain','删除这条动态'):''}</header>
  <p class="mtext">${html(m.body).replace(/\n/g,'<br>')}</p>
  ${s?`<div class="msite">${shotFor(s,'thumb')}<span>${html(s.name)} · ${m.month||'当'}月</span></div>`:''}
  <div class="macts">${btn('m-like:'+m.id,`<span class="${liked?'loved':''}">${icon('Heart',18)}</span>赞${likeN?' '+likeN:''}`,'text-btn')}<small>评论 ${cm.length}</small></div>
  ${cm.length?`<div class="mcms">${cm.map(c=>`<p><b>${html(c.nickname||'旅行者')}</b>${html(c.body)}</p>`).join('')}</div>`:''}
  ${cloudOn()?`<div class="cbar"><input id="cm-${m.id}" maxlength="120" placeholder="写评论…">${btn('m-cm:'+m.id,icon('Send',17),'round plain','发送评论')}</div>`:`<p class="note">登录后可以点赞和评论</p>`}
  </article>`
}
function momentsBody(){
  if(!cloudOn())return `<div class="wall-intro">${icon('Users',46)}
  <h2>足迹广场</h2>
  <p>登录后可以发布你在昆明四季里的见闻，<b>所有使用这个软件的人都能看到</b>；也能看到别人发的动态。</p>
  <div class="button-stack">${primary('auth-up','注册账号','UserPlus')}${secondary('auth-in','已有账号，去登录','LogIn')}</div>
  <p class="note">账号只用于这个软件的足迹广场，不收集手机号。</p></div>`
  const list=wall.list
  return `<div class="compose">
  <textarea id="m-body" maxlength="300" placeholder="此刻在昆明，想说点什么…">${html(R.mDraft||'')}</textarea>
  <input id="m-place" maxlength="40" placeholder="地点（如 翠湖公园）" value="${html(R.mPlace||'')}">
  <div class="chips">${sites.map(s=>btn('m-site:'+s.id,html(s.name),'chip '+(R.mSite===s.id?'on':''))).join('')}</div>
  <div class="compose-row"><small>${html(cloudNick())} 发布 · ${R.mSite?html(site(R.mSite)?.name||''):'未选景点'}</small>${primary('m-send','发布','Send')}</div>
  </div>
  ${wall.loading?'<p class="note center">正在同步足迹广场…</p>':''}
  ${wall.error?`<p class="note center errline">同步失败：${html(wall.error)}　${btn('wall-refresh','重试','text-btn')}</p>`:''}
  ${list.length?list.map(momentCard).join(''):(wall.loading?'':'<p class="note center">还没有人发布，来发第一条吧。</p>')}`
}
function authBody(){
  const up=R.mode==='up'
  return `<div class="authbox">
  <h2>${up?'注册账号':'登录'}</h2>
  <p class="note">${up?'注册后即可发布和查看足迹广场':'登录后回到你的足迹广场'}</p>
  <label>邮箱<input id="c-email" type="email" autocomplete="email" placeholder="you@example.com" value="${html(R.email||'')}"></label>
  ${up?`<label>昵称<input id="c-nick" maxlength="16" placeholder="别人看到的名字" value="${html(db.profile.name||'')}"></label>`:''}
  <label>密码<input id="c-pass" type="password" autocomplete="${up?'new-password':'current-password'}" placeholder="至少 6 位"></label>
  ${primary(up?'cloud-up':'cloud-in',up?'注册并登录':'登录',up?'UserPlus':'LogIn')}
  ${up?secondary('auth-in','已有账号，去登录','LogIn'):secondary('auth-up','还没有账号，去注册','UserPlus')}
  <p class="note">内容存在云端，换手机登录同一账号也能看到自己的动态。</p>
  </div>`
}
// 个人中心
const myName=()=>db.profile.name||'旅行者'
function personal(){
  const titles={me:'我的',profile:'个人资料',achievements:'我的成就',achievement:chosen()?.name,footprints:'我的足迹',entry:'足迹详情',favorites:'我的收藏',album:'我的纪念册',support:'我的客服',feedback:'意见反馈',settings:'设置',routes:'我的路线',mark:'标记此刻',sync:'跨设备迁移',shared:'分享的足迹',moments:'足迹广场',auth:'登录 / 注册'}
  const right=R.type==='me'?ib('settings','Settings','设置'):null
  return `${header(titles[R.type],right)}<div class="scroll"><section class="content compact">${personalBody()}</section></div>`
}
function personalBody(){
  const {profile,marks,favorites}=db
  const total=pieces(db).length
  switch(R.type){
    case 'me':return `<div class="profile">
     ${btn('profile',profile.avatar?'<img src="'+profile.avatar+'" alt="">':motif(12),'avatar','编辑头像')}<div><h2>${html(profile.name||'旅行者')} ${ib('profile','Pencil','编辑个人资料','',16)}</h2><p>${html(profile.bio||'在昆明，收集四季的风景。')}</p></div>
     </div>
     ${btn('achievements','<small>我的成就　·　'+Trip.title(db)+'</small><h2>已解锁 '+total+'/20</h2><progress value="'+total+'" max="20"></progress>','profile-art')}
     <div class="block">${[['moments','足迹广场','Users'],['achievements','我的成就','Award'],['footprints','我的足迹','Footprints'],['favorites','我的收藏','Heart'],['album','我的纪念册','BookOpen'],['routes','我的路线','Route'],['support','我的客服','Headset'],['settings','设置','Settings']].map(([a,n,i])=>row(a,n,'',tile(i))).join('')}</div>
     <div class="block">${cloudOn()?row('cloud-account','已登录：'+cloudNick(),'点此退出登录',tile('UserCheck')):row('auth-in','登录 / 注册','登录后可使用足迹广场',tile('LogIn'))}</div>
     <p class="note center">${cloudOn()?'足迹与收藏保存在本机，广场内容存在云端':'本机访客 · 演示数据'}</p>`
    case 'moments':return momentsBody()
    case 'auth':return authBody()
    case 'profile':return `<div class="edit-form"><label class="avatar">${(R.avatar||profile.avatar)?'<img src="'+(R.avatar||profile.avatar)+'" alt="">':icon('Camera',35)}<input hidden type="file" id="avatar" accept="image/*"></label>
      <label>昵称<input id="nick" maxlength="20" value="${html(R.name??profile.name)}" placeholder="旅行者"></label><label>简介<textarea id="bio" maxlength="80" placeholder="写一句个人简介">${html(R.bio??profile.bio)}</textarea></label>${primary('save-profile','保存')}</div>`
    case 'mark':return markEditor()
    case 'footprints':{
      const list=marks.filter(m=>!R.date||day(m.lockedAt)===R.date)
      return `${tabs(['时间轴','足迹地图'])}<div class="date"><input type="date" id="date" value="${R.date||''}">${btn('date-clear','全部日期','text-btn')}</div>
      ${!list.length?empty('还没有这段时间的足迹','mark','标记此刻','Footprints'):R.tab?`<div class="private-map">${img('atlas')}${list.map(m=>{
        if(!m.geo||typeof m.geo.latitude!=='number')return ''
        const x=49+(m.geo.longitude-102.71)*70,y=46-(m.geo.latitude-25.04)*56
        return x>0&&x<100&&y>0&&y<100?btn('entry:'+m.id,icon('MapPin',24),'private-marker','查看足迹',pos(x,y)):''
      }).join('')}</div><p class="note">地图只显示旧数据里的估算坐标；新足迹按地点名称记录</p>`:list.map(m=>row('entry:'+m.id,m.text||'图片标记',(m.geo&&m.geo.name?html(m.geo.name)+' · ':'')+stamp(m.lockedAt),m.images.length?'<img class="thumb" src="'+m.images[0]+'">':tile('MapPin'))).join('')}`
    }
    case 'entry':{
      const m=marks.find(m=>m.id===R.markId)
      return m?`<p>${stamp(m.lockedAt)}　·　仅自己可见</p>${markLocation(m)}<p class="journal">${html(m.text)}</p><div class="pics">${m.images.map((src,i)=>btn('view-mark:'+i,'<img src="'+src+'" alt="足迹照片">')).join('')}</div>${secondary('share-entry','分享这条足迹','Share2')}${secondary('delete','删除足迹','Trash2')}`:'<p>该记录已删除</p>'
    }
    case 'shared':{
      const p=R.post||{}
      return `<h2>朋友分享的足迹</h2><p>${html(p.n||'旅行者')}　·　${stamp(p.d||Date.now())}</p>
      ${p.p?`<div class="mark-location">${img('atlas')}<div>${icon('MapPin',18)}${html(p.p)}</div></div>`:''}
      <p class="journal">${html(p.t||'')}</p>
      <div class="button-stack">${primary('open-app','打开春城寻境','Compass')}${secondary('save-shared','存到我的足迹','Save')}</div>`
    }
    case 'favorites':return favorites.length?favorites.map(f=>{
      const s=site(f.id)
      return s?`<div class="fav-row">${row('choose:'+f.id+':'+f.m,s.name,f.m+'月 · '+current(s,f.m).title,thumbFor(s),'')}${heart(s,f.m)}</div>`:''
    }).join(''):empty('收藏喜欢的景点和月份','home','去看四季','Heart')
    case 'achievements':return `<h2>昆明四季拼图 <b>${total}/20</b></h2><p>当前称号 · ${Trip.title(db)}　/　本机演示</p>
    <div class="puzzle">${sites.map((s,i)=>btn('achievement:'+s.id,'',progress(db,s.id).unlocked?'lit':'',s.name,`style="background-position:${i%5*25}% ${Math.floor(i/5)*100/3}%"`)).join('')}</div>
    ${total===20?primary('panorama','预览保存全景','Download'):db.visits.length?'':secondary('explore','寻找第一个打卡点','Flag')}
    <h3>景区收藏图</h3><div class="collection">${sites.map(s=>{
      const pr=progress(db,s.id)
      const ph=shotFor(s)
      return btn('achievement:'+s.id,`<div class="collect-img">${ph}${ph.replace('class=""','class="color" style="clip-path:inset(0 '+(100-pr.count*20)+'% 0 0)"')}</div><strong>${s.name}</strong><small>${pr.count}/5</small>`)
    }).join('')}</div>`
    case 'achievement':{
      const s=chosen(),pr=progress(db,s.id)
      return `<div class="center">${shotFor(s,'big-art '+(pr.unlocked?'':'muted'))}<h2>${pr.unlocked?'已解锁收藏地图':'已探索 '+pr.count+'/5'}</h2>
      <div class="stamps">${seasons.map((v,i)=>`<span class="${pr.stamps.includes(i)?'lit':''}">${v}</span>`).join('')}</div>
      <p>${pr.stamps.length===4?'四季限定画已解锁':'在四个实际季节到访，解锁四季限定画'}</p>${pr.stamps.length===4?secondary('limited','查看限定画'):''}${pr.unlocked?secondary('collect','收藏图','Image'):''}</div>
      ${s.poi.slice(0,5).map((p,i)=>row('explore:'+i,p.name,pr.points.includes(p.id)?'已完成':'未完成',tile(pr.points.includes(p.id)?'Check':'Flag'))).join('')}${primary('park','园内导览','Map')}`
    }
    case 'album':return album()
    case 'routes':return empty('多景点路线规划将在第二期开放','home','浏览地图','Route')
    case 'support':return `<h3>常见问题</h3>${[['为什么不能实地打卡？','候选点位尚待核验。可进入园内点位体验本机模拟打卡。'],['怎样解锁拼图？','同一景区完成 5 个不同点位，就能解锁对应的收藏图和一块拼图。'],['更改月份会影响成就吗？','不会。足迹和到访仅记录实际时间。'],['足迹会公开吗？','不会。足迹与照片只保存在本机；只有你在足迹广场主动发布的内容才对所有人可见。']].map(([q,a])=>'<details><summary>'+q+'</summary><p>'+a+'</p></details>').join('')}${primary('feedback','意见反馈','MessageSquareText')}`
    case 'feedback':return `<div class="edit-form">
      <div class="chips">${['功能建议','内容纠错','使用问题','其他'].map(t=>btn('fb-cat:'+t,html(t),'chip '+(R.form.category===t?'on':''))).join('')}</div>
      <label>问题或建议<textarea id="feedback" placeholder="请描述你遇到的问题，或希望增加的功能（最多 500 字）" maxlength="500">${html(R.form.text)}</textarea></label>
      <label>联系方式（选填）<input id="fb-contact" maxlength="60" placeholder="微信 / QQ / 邮箱，方便回访" value="${html(R.form.contact||'')}"></label>
      <p class="note">反馈直接发送到开发者后台，不公开显示；会附带设备信息用于定位问题。</p>
      ${primary('send-feedback','提交反馈','Send')}
    </div>`
    case 'settings':return `<div class="block">${installRow()}${toggleItem('motion','减少动效',!db.motion)}${row('locate','定位权限','仅用于地图定位',tile('LocateFixed'))}${row('camera-info','相机权限','只在扫码讲解时申请',tile('Camera'))}${row('howto','使用方法','扫码、地图与 AR 三步上手',tile('Info'))}${row('about','关于春城寻境','项目简介与素材说明',tile('Info'))}${row('sync','跨设备迁移','导出、导入或同步码',tile('RefreshCw'))}${row('privacy','隐私与数据','仅保存在此浏览器',tile('LockKeyhole'))}${row('cache','清理图片缓存','保留足迹、草稿与成就',tile('Trash2'))}${row('logout','退出访客会话','建议先导出备份',tile('LogOut'))}</div>`
    case 'sync':return `<h3>同步码</h3>
      <p>把收藏、足迹文字、打卡进度打包成一串代码。复制后发到另一台设备，粘贴即可接续；不含照片。</p>
      <div class="button-stack">${primary('copy-code','复制同步码','Share2')}${secondary('paste-code','粘贴同步码','Save')}</div>
      <p class="note">${icon('LockKeyhole',15)} 同步码等同本机数据的钥匙，请只发给自己。</p>
      <h3>数据文件</h3>
      <p>导出完整备份（含足迹照片与头像），适合换设备时整体迁移。</p>
      <div class="button-stack">${primary('export-data','导出数据文件','Download')}${secondary('import-data','导入数据文件','RefreshCw')}</div>
      <input id="importFile" type="file" accept="application/json,.json" hidden>
      <p class="note">${icon('WifiOff',15)} 尚未接入云端同步：需要手动搬运，数据不会自动上传。</p>`
  }
}
function empty(label,a,cta,i){return '<div class="empty">'+icon(i,48)+'<p>'+label+'</p>'+primary(a,cta)+'</div>'}
function dirty(){return R.form.text.trim()||R.form.images.length||R.failures?.length}
// 地点识别：先取设备定位（尽量取高精度），再按 POI→街道→城区逐级反查地名，查不到就说查不到，不猜地名
function bestFix(ms=14000){
  return new Promise(resolve=>{
    if(!navigator.geolocation){resolve(null);return}
    let best=null,id=null,done=false
    const finish=()=>{
      if(done)return
      done=true
      if(id!=null){try{navigator.geolocation.clearWatch(id)}catch{}}
      resolve(best)
    }
    const timer=setTimeout(finish,ms)
    try{
      id=navigator.geolocation.watchPosition(p=>{
        if(!best||p.coords.accuracy<best.coords.accuracy)best=p
        if(p.coords.accuracy<=50){clearTimeout(timer);finish()}
      },()=>{clearTimeout(timer);finish()},{enableHighAccuracy:true,maximumAge:0,timeout:ms})
    }catch{clearTimeout(timer);finish()}
  })
}
async function fetchJson(url,ms=6500){
  try{
    const ctrl=new AbortController()
    const timer=setTimeout(()=>ctrl.abort(),ms)
    const res=await fetch(url,{signal:ctrl.signal,headers:{Accept:'application/json'}})
    clearTimeout(timer)
    return res.ok?await res.json():null
  }catch{return null}
}
async function placeName(lat,lon){
  const ph=await fetchJson('https://photon.komoot.io/reverse?limit=1&lat='+lat+'&lon='+lon)
  const feats=(ph&&ph.features)||[]
  const haveName=f=>!!(f.properties&&f.properties.name)
  const poi=f=>{
    const k=f.properties&&f.properties.osm_key
    return !!k&&['building','amenity','university','school','office','shop','tourism','leisure','historic'].includes(k)
  }
  const f=feats.find(x=>haveName(x)&&poi(x))||feats.find(haveName)
  if(f){
    const p=f.properties||{}
    const parts=[p.name]
    if(p.street&&p.street!==p.name)parts.push(p.street)
    if(p.district&&p.district!==p.name&&p.district!==p.street)parts.push(p.district)
    const name=parts.filter(Boolean).slice(0,3).join(' · ')
    if(name)return name
  }
  const os=await fetchJson('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=zh-CN&lat='+lat+'&lon='+lon)
  if(os){
    const a=os.address||{}
    const main=os.name||a.building||a.amenity||a.university||a.road||''
    const area=a.suburb||a.city_district||a.town||a.county||''
    const name=[main,area&&area!==main?area:''].filter(Boolean).join(' · ')
    if(name)return name
  }
  const bd=await fetchJson('https://api.bigdatacloud.net/data/reverse-geocode-client?localityLanguage=zh&latitude='+lat+'&longitude='+lon)
  if(bd){
    const name=[bd.locality||bd.city,(bd.city&&bd.locality!==bd.city)?bd.city:''].filter(Boolean).join(' · ')
    if(name)return name
  }
  return null
}
function locatePlace(){
  if(!R.form)return
  R.locating=true;R.locateFailed=false
  render()
  bestFix().then(async fix=>{
    if(!R.form){R.locating=false;return}
    if(!fix){R.locating=false;R.locateFailed=true;render();toast('没能获取定位，请检查定位权限');return}
    const lat=fix.coords.latitude,lon=fix.coords.longitude
    const acc=Math.round(fix.coords.accuracy||0)
    const name=await placeName(lat,lon)
    R.locating=false
    if(!name){R.locateFailed=true;render();toast('已定位，但没查到地名，可手动填写');return}
    R.form.geo={name,time:Date.now(),accuracy:acc,lat,lon}
    render();toast('已记录地点：'+name)
  })
}
function markLocation(m){
  const name=m.geo&&m.geo.name?m.geo.name:(m.geo?'已记录位置（旧数据）':'')
  const acc=m.geo&&m.geo.accuracy?m.geo.accuracy:0
  const accText=acc?(acc>=1000?'精度约 '+(acc/1000).toFixed(1)+' 公里':'精度约 '+acc+' 米'):''
  const state=R.locating?'正在获取精确定位…':(name?html(name):'未识别到地点')
  const sub=R.locating?'请允许浏览器使用定位，约需几秒':(name?['地点 · '+stamp(m.geo.time),accText,'地名来自 OpenStreetMap'].filter(Boolean).join(' · ')+(acc>1000?'（精度较低，可能不是当前位置）':''):'允许定位后会自动识别')
  const acts=R.locating?'':
    (ib('relocate','LocateFixed','重新识别')+btn('place',icon('Pencil',17)+'手动填写','text-btn'))
  return `<div class="mark-location">${img('atlas')}<div>${icon('MapPin',18)}${state}<small>${sub}</small></div>${acts}</div>`
}
function commitPlace(){
  const input=$('#place-input')
  const name=(input?input.value:'').trim().replace(/\s+/g,' ')
  if(!name){toast('先填写地点名称');if(input)input.focus();return}
  if(!R.form){dismiss();return}
  R.form.geo={name,time:Date.now()}
  dismiss();render();toast('已添加地点：'+name)
}
function pictures(form,limit=9){
  return `<div class="pics">${form.images.map((src,j)=>`<div><img src="${src}" alt="图片 ${j+1}">${ib('remove:'+j,'X','删除图片','remove',16)}${j?ib('earlier:'+j,'ArrowLeft','前移','earlier',16):''}</div>`).join('')}
  ${form.images.length<limit?`<label>${icon('ImagePlus',25)}<small>${form.images.length}/${limit}</small><input id="images" type="file" multiple hidden accept="image/*"></label>`:''}</div>${(R.failures||[]).map((f,j)=>secondary('retry-image:'+j,'重试 '+html(f.name))).join('')}`
}
function markEditor(){
  const m=R.form
  return `<div class="edit-form"><small>${stamp(m.lockedAt)} · 昆明时间</small>${markLocation(m)}
    <textarea maxlength="500" id="journal" placeholder="写下此刻的心情与风景…">${html(m.text)}</textarea>
    ${pictures(m)}<div class="note">${icon('LockKeyhole',16)} 仅自己可见 · 本机保存</div>
    ${primary('save-mark','保存到我的足迹','Check')}</div>`
}
function album(){
  const visited=sites.filter(s=>progress(db,s.id).count)
  if(!visited.length&&!db.marks.length)return empty('打卡或标记，留下第一段旅程','mark','标记此刻','BookOpen')
  return `<p>选择到访和足迹，生成不含精确位置的纪念海报。</p>${visited.map(s=>{
    const v=progress(db,s.id)
    return `<label class="album-entry"><input type="checkbox" value="${s.id}" checked>${thumbFor(s)}<div><h3>${s.name}</h3><p>${v.visits.map(t=>day(t.confirmedAt)+' · '+seasons[t.season]+' · '+s.poi.find(p=>p.id===t.pointId).name).join('，')}</p></div></label>`
  }).join('')}
  ${db.marks.length?'<h3>私人足迹</h3>':''}${db.marks.map(m=>`<label class="album-entry"><input type="checkbox" value="${m.id}">${m.images.length?'<img class="thumb" src="'+m.images[0]+'">':''}${day(m.lockedAt)} · ${html(m.text||'照片')}</label>`).join('')}${primary('poster','生成海报','Images')}`
}
// 本地照片及海报
async function readImage(src){
  return new Promise((resolve,reject)=>{
    const image=new Image()
    image.onload=()=>resolve(image)
    image.onerror=()=>reject(new Error('image load failed: '+src))
    image.src=src
    if(image.complete&&image.naturalWidth)resolve(image)
  })
}
async function importImages(files,avatar=false){
  const page=R
  for(const f of files){
    if(!avatar&&page.form.images.length>=(page.type==='mark'?9:3))break
    const url=URL.createObjectURL(f)
    try{
      const image=await readImage(url),limit=avatar?200:900,k=Math.min(1,limit/Math.max(image.width,image.height))
      const cv=document.createElement('canvas');cv.width=image.width*k;cv.height=image.height*k
      cv.getContext('2d').drawImage(image,0,0,cv.width,cv.height)
      const src=cv.toDataURL('image/jpeg',0.74)
      if(avatar)page.avatar=src;else page.form.images.push(src)
    }catch{toast('图片读取失败');if(!avatar)(page.failures??=[]).push(f)}
    finally{URL.revokeObjectURL(url)}
  }
  if(R===page)render()
}
async function makePoster(type){
  const page=R
  const entries=[]
  if(type==='poster'){
    for(const el of all('.album-entry input:checked')){
      const s=site(el.value),m=db.marks.find(m=>m.id===el.value)
      if(s)entries.push({src:photoSrc(s)||assetPath(s.id),name:s.name,copy:progress(db,s.id).visits.map(v=>day(v.confirmedAt)+' · '+seasons[v.season]+' · '+s.poi.find(p=>p.id===v.pointId).name).join('　')})
      if(m)entries.push({src:m.images[0],name:day(m.lockedAt),copy:m.text||'旅行留影'})
    }
    if(!entries.length){toast('请先选择要收录的内容');return}
  }
  const title={poster:'我的春城纪念册',panorama:'昆明四季全景',collect:chosen()?.name+' · 收藏地图',limited:chosen()?.name+' · 四季限定画'}[type]
  const cv=document.createElement('canvas'),ctx=cv.getContext('2d')
  ctx.font='24px sans-serif'
  for(const e of entries){
    e.lines=[]
    for(const text of e.copy.split(/[\n　]/)){
      let line=''
      for(const character of text){
        if(ctx.measureText(line+character).width>590){e.lines.push(line);line=''}
        line+=character
      }
      e.lines.push(line)
    }
    e.height=Math.max(236,112+e.lines.length*36)
  }
  cv.width=900;cv.height=800+entries.reduce((n,e)=>n+e.height,0)
  if(cv.height>16000){toast('所选内容过多，请分成几张海报保存');return}
  try{
    ctx.fillStyle='#fffcf2';ctx.fillRect(0,0,900,cv.height)
    const draw=async (id,...loc)=>ctx.drawImage(await readImage(assetPath(id)),...loc)
    if(type==='limited'){
      for(let i=0;i<4;i++){
        await draw(chosen().n===1?'lake'+i:'atlas',i%2*450,Math.floor(i/2)*270,450,270)
        await draw('motif'+i,20+i%2*450,120+Math.floor(i/2)*270,135,135)
      }
    }else await draw(type==="collect"&&chosen().n===1?"park":"panorama",0,0,900,540)
    if(type==='collect'||(type==='limited'&&chosen().n!==1))await draw(chosen().id,300,120,300,300)
    await draw('brand',295,570,310,96)
    ctx.fillStyle='#17534b';ctx.textAlign='center';ctx.font='bold 36px serif';ctx.fillText(title,450,715)
    ctx.font='20px sans-serif';ctx.fillText('昆 明   ·   手 绘 演 示',450,760)
    let y=800
    for(const e of entries){
      if(e.src){
        const image=await readImage(e.src),a=Math.min(image.width,image.height)
        ctx.drawImage(image,(image.width-a)/2,(image.height-a)/2,a,a,40,y+12,180,180)
      }
      ctx.textAlign='left';ctx.font='bold 32px serif';ctx.fillText(e.name,255,y+48)
      ctx.font='24px sans-serif'
      e.lines.forEach((line,i)=>ctx.fillText(line,255,y+96+36*i))
      y+=e.height
    }
    if(page===R)openModal('poster',{src:cv.toDataURL('image/png'),title})
  }catch{toast('无法生成图片，请通过本地 HTTP 服务访问并重试')}
}
function persistFeedback(){db.feedback=R.form;save()}
function fresh(p){return p&&Date.now()-p.time<=30000}
function requestLocation(){
  const page=R
  dismiss()
  if(!navigator.geolocation){openModal('loc-error');return}
  let done=false
  const fail=()=>{
    if(done)return
    done=true
    if(page===R)openModal('loc-error')
  }
  const watchdog=setTimeout(fail,13000)
  try{
    navigator.geolocation.getCurrentPosition(p=>{
      clearTimeout(watchdog)
      if(done){return}
      done=true
      if(page!==R)return
      loc={longitude:p.coords.longitude,latitude:p.coords.latitude,accuracy:p.coords.accuracy,time:p.timestamp}
      if(page.type==='mark'){openModal('use-loc',{geo:{...loc}});return}
      if(page.type==='park'){toast('景区边界未核验，无法确定园内位置','recenter','回到景区');return}
      if(page.type!=='city'){toast('已获取位置');return}
      const x=49+(loc.longitude-102.71)*70,y=46-(loc.latitude-25.04)*56
      if(x<0||x>100||y<0||y>100){toast('已超出手绘范围','mapmode','切换地图');return}
      R.cam={x:2*(50-x),y:2*(50-y),z:2};clampCamera();render();toast('示意图位置为估算，仅供浏览')
    },()=>{clearTimeout(watchdog);fail()},{maximumAge:30000,timeout:9000,enableHighAccuracy:true})
  }catch{clearTimeout(watchdog);fail()}
}
function newMark(){
  const form={id:uid(),lockedAt:new Date().toISOString(),geo:fresh(loc)?{...loc}:null,text:'',images:[]}
  if(db.draft)openModal('draft',{form})
  else go('mark',{form})
}
function finishEdit(homeAfter){
  if(homeAfter)home(true)
  else{leave();R=stack.pop();render()}
}
function toggleFavorite(id,m){
  const has=favorite(id,m),old=[...db.favorites]
  db.favorites=has?db.favorites.filter(f=>f.id!==id||f.m!==m):[{id,m,savedAt:new Date().toISOString()},...old]
  if(!save()){db.favorites=old;return}
  R.scroll=$('.scroll')?.scrollTop;render();toast(has?'已取消收藏':'已收藏 '+site(id).name+' · '+m+'月')
}
let lastSpot=-500
function act(key){
  const [a,b,c]=key.split(':'),j=+b
  if(!['play','month','today'].includes(a))stopPlay()
  switch(a){
    case 'back':pop();break
    case 'copy-name':{const t=site(b);if(t)copyText(t.name+' '+t.district+' 昆明','已复制地点名称');break}
    case 'home':home();break
    case 'skip':finishGuide();break
    case 'me':if(R.type!=='me')go('me');break
    case 'site':
      if(R.type==='focus'&&R.id===b){
        if(performance.now()-lastSpot>330)park(b)
      }else{lastSpot=performance.now();focus(b)}
      break
    case 'choose':rememberQ();focus(b,+c);break
    case 'group':openModal('group',{ns:b.split(',').map(Number)});break
    case 'kind':R.kinds[j]=!R.kinds[j];render();break
    case 'layer':db.layers[j]=!db.layers[j];save();render();break
    case 'calendar':openModal('calendar',{m:j||month});break
    case 'clear-history':db.history=[];save();paintModal();break
    case 'clear':case 'tag':case 'history':
      modal.q=a==='tag'?b:a==='history'?db.history[j]:''
      paintModal();break
    case 'goto-month':rememberQ();dismiss();setMonth(j);break
    case 'play':play();break
    case 'month':setMonth(j);break
    case 'today':setMonth(localMonth());break
    case 'road':{
      const target=R.type==='city'?site(R.id):chosen()
      if(!target){toast('先点选一个景点，再用地图应用导航');break}
      openModal('nav');break
    }
    case 'zoom-in':zoom(1.32);break
    case 'zoom-out':zoom(1/1.32);break
    case 'recenter':R.cam=initialCam();moveCamera(true);break
    case 'loc-info':toast('当前位置 · 示意图估算');break
    case 'photo':openModal('photo',{m:j});break
    case 'view-photo':openModal('photo-view',{i:j});break
    case 'favorite':toggleFavorite(b,+c);break
    case 'detail':case 'immerse':go(a,{id:R.id});break
    case 'park':park(R.id);break
    case 'point':showPoint(j);break
    case 'simulate':modal.ready=true;modal.sample={time:Date.now(),accuracy:5,distance:12};paintModal();break
    case 'confirm':submitVisit();break
    case 'hot':R.hot=j;render();break
    case 'tab':R.tab=j;R.scroll=$('.scroll')?.scrollTop;render();break
    case 'scan':go('scan');startCamera();break
    case 'ar-direct':{const ok=arExplain('C01');toast(ok?'已进入翠湖公园讲解，可点下方景点切换':'当前页面无法进入，请返回重试');break}
    case 'product':product(b||$('#code').value.trim());break
    case 'ar-point':showArPoint(j);break
    case 'ar-next':showArPoint((R.arPoint??-1)+1);break
    case 'ar-back':closeArPoint();break
    case 'ar-speak':speakAr();break
    case 'ar-season':{
      const list=photosOf(site(R.ar)||{})
      if(list.length<2){toast('该景点只有 1 张实景照片');break}
      R.arPhoto=((R.arPhoto||0)+1)%list.length
      refreshAr()
      toast('实景照片 '+(R.arPhoto+1)+' / '+list.length)
      break
    }
    case 'ar-real':R.arPhoto=+b;refreshAr();toast('实景照片 '+(+b+1));break
    case 'ar-shot':arShot();break
    case 'ar-gyro':arGyro();break
    case 'ar-exit':closeAr();break
    case 'ar-help':openModal('ar-guide');break
    case 'ar-guide-ok':
      try{localStorage.setItem(storageKey+'.ar-seen','true')}catch{}
      dismiss();break
    case 'ar-open-site':{const id=R.ar;closeAr();go('detail',{id});break}
    case 'install':installApp();break
    case 'download':location.href='./download.html';break
    case 'moments':if(R.type!=='moments')go('moments');else render();syncWall();break
    case 'auth-in':go('auth',{mode:'in'});break
    case 'auth-up':go('auth',{mode:'up'});break
    case 'cloud-in':cloudAuth('in');break
    case 'cloud-up':cloudAuth('up');break
    case 'cloud-account':toast('当前账号：'+cloudNick(),'cloud-out','退出登录');break
    case 'cloud-out':cloudOut();break
    case 'wall-refresh':syncWall();break
    case 'm-send':R.mDraft=($('#m-body')&&$('#m-body').value)||'';R.mPlace=($('#m-place')&&$('#m-place').value)||'';publishMoment();break
    case 'm-site':R.mDraft=($('#m-body')&&$('#m-body').value)||'';R.mPlace=($('#m-place')&&$('#m-place').value)||'';R.mSite=R.mSite===b?'':b;render();break
    case 'm-like':toggleLike(b);break
    case 'm-cm':sendComment(b);break
    case 'm-del':deleteMoment(b);break
    case 'sync':go('sync');break
    case 'copy-code':copySyncCode();break
    case 'paste-code':openModal('sync-paste');break
    case 'apply-code':applySyncCode($('#sync-text')?.value);break
    case 'export-data':exportData();break
    case 'import-data':$('#importFile')?.click();break
    case 'achievement':go(a,{id:b});break
    case 'explore':park(R.id||'C01');if(b)showPoint(j);break
    case 'mark':if(R.type!=='mark')newMark();break
    case 'new-mark':db.draft=null;save();go('mark',{form:modal.form});break
    case 'resume':go('mark',{form:clone(db.draft)});break
    case 'keep':case 'discard':db.draft=a==='keep'?R.form:null;if(save()){const me=modal.toMe;finishEdit(modal.home);if(me)go('me')}break
    case 'remove':R.form.images.splice(j,1);render();break
    case 'earlier':R.form.images.splice(j-1,0,...R.form.images.splice(j,1));render();break
    case 'retry-image':importImages(R.failures.splice(j,1));break
    case 'save-mark':{
      const m=R.form
      if(!m.text.trim()&&!m.images.length){toast('请写下文字或添加照片');break}
      const old=db.marks
      db.marks=[m,...old.filter(e=>e.id!==m.id)].sort((a,b)=>b.lockedAt.localeCompare(a.lockedAt))
      db.draft=null
      if(save()){finishEdit(false);toast('已保存到我的足迹','footprints','查看')}
      else db.marks=old
      break
    }
    case 'entry':go('entry',{markId:b});break
    case 'share-entry':{
      const m=db.marks.find(e=>e.id===R.markId)
      if(!m){toast('这条足迹已删除');break}
      openModal('share',{link:shareLink(m),text:shareText(m),place:(m.geo&&m.geo.name)||''})
      break
    }
    case 'share-system':{
      const link=(modal&&modal.link)||'',text=(modal&&modal.text)||''
      if(navigator.share){navigator.share({title:'春城寻境 AR',text,url:link}).then(()=>dismiss()).catch(()=>{});break}
      if(navigator.clipboard&&navigator.clipboard.writeText){
        navigator.clipboard.writeText(link).then(()=>{dismiss();toast('链接已复制，可粘贴给别人')}).catch(()=>openModal('share-code',{link}));break
      }
      openModal('share-code',{link});break
    }
    case 'share-weibo':{
      const link=(modal&&modal.link)||'',text=(modal&&modal.text)||''
      const u='https://service.weibo.com/share/share.php?url='+encodeURIComponent(link)+'&title='+encodeURIComponent(text+' #春城寻境#')
      window.open(u,'_blank','noopener')
      break
    }
    case 'copy-share':{
      const link=(modal&&modal.link)||''
      if(navigator.clipboard&&navigator.clipboard.writeText){
        navigator.clipboard.writeText(link).then(()=>{dismiss();toast('分享链接已复制')}).catch(()=>openModal('share-code',{link}))
      }else openModal('share-code',{link})
      break
    }
    case 'open-app':{
      try{history.replaceState({app:true},'',location.pathname)}catch{}
      stack=[];R={type:'city',cam:initialCam()};render();break
    }
    case 'save-shared':{
      const p=R.post||{}
      const entry={id:uid(),lockedAt:p.d||new Date().toISOString(),geo:p.p?{name:p.p,time:Date.now()}:null,text:p.t||'',images:[]}
      const old=db.marks
      db.marks=[entry,...old]
      if(save())toast('已存到我的足迹');else db.marks=old
      break
    }
    case 'view-mark':openModal('view-image',{src:db.marks.find(m=>m.id===R.markId).images[j]});break
    case 'delete-entry':{
      const old=db.marks
      db.marks=old.filter(m=>m.id!==R.markId)
      if(save()){dismiss();pop();toast('已删除足迹')}else db.marks=old
      break
    }
    case 'date-clear':R.date='';render();break
    case 'grant-location':requestLocation();break
    case 'relocate':locatePlace();break
    case 'place':openModal('place-manual',{guess:R.form?.geo?.name||''});break
    case 'save-place':commitPlace();break
    case 'profile':case 'achievements':case 'footprints':case 'favorites':case 'album':case 'support':case 'settings':case 'routes':go(a);break
    case 'save-profile':{
      const old=db.profile
      db.profile={name:$('#nick').value.trim(),bio:$('#bio').value.trim(),avatar:R.avatar||old.avatar}
      if(save())pop();else db.profile=old;break
    }
    case 'feedback':go(a,{form:db.feedback||{category:'功能建议',text:'',contact:'',images:[]}});break
    case 'fb-cat':R.form.text=($('#feedback')&&$('#feedback').value)||R.form.text||'';R.form.contact=($('#fb-contact')&&$('#fb-contact').value)||R.form.contact||'';R.form.category=b;render();break
    case 'send-feedback':submitFeedback();break
    case 'motion':db.motion=!db.motion;save();render();break
    case 'camera-info':info('相机权限','仅在扫码讲解时使用，离开页面立即停止。可在浏览器的网站设置中随时撤销。');break
    case 'privacy':info('隐私与数据','收藏、足迹与打卡进度仅保存在当前浏览器。跨设备迁移需要手动复制同步码或导出数据文件，本应用不上传任何内容。');break
    case 'about':info('关于春城寻境',[
      '春城寻境：基于 AR 交互的昆明四季景观数字叙事体验软件。以昆明四季景观为特色，融合 AR 技术、四季动态交互与季节地图，形成「时间轴切换 + AR 沉浸体验 + 地图联动」的互动方式，实现同地异季、同季异景的动态展示。',
      '面向研学学生：用同地异季、同季异景的对照理解物候变化、候鸟迁徙与地方文化；面向来昆游客与本地市民：按月份查找代表观赏点位与游览提示。',
      'AR 素材：各景点均使用实景照片。除翠湖夏、冬两张为项目组拍摄外，其余照片来自 Wikimedia Commons，按 CC BY / CC BY-SA 许可使用并在图片详情中标明作者与许可。花期、候鸟到达时间仍为示意，可能与当年实际观测存在偏差，出行前请以现场情况为准。',
      '开发成员：李知锐、孟诗炜、曹山炜、王润泽、周昊阳。'
    ]);break
    case 'howto':info('使用方法',[
      '① 进入：用手机浏览器打开本页，可「添加到桌面」全屏使用，无需安装；即使拒绝摄像头权限，也能浏览全部图文与四季地图。',
      '② 查看季节地图：拖动底部月份时间轴，地图点位与景观素材同步切换；点选点位进入景点，查看介绍与观赏提示。',
      '③ 体验 AR：在地图右侧点「AR 讲解」，或扫描二维码（内容为景点编号 C01–C20，或本站 ?ar=C01 链接）。相机画面中会浮出该景点的实景照片，点画面上的光点听取讲解，底部可切换照片、生成 AR 合影。',
      '④ 做一张二维码：用任意二维码工具把 https://m394786049-ai.github.io/chuncheng-xunjing/?ar=C01 生成二维码，把 C01 换成其他编号即可对应其他景点，印在图卡或指示牌上就能扫码使用。'
    ]);break
    case 'cache':clearImageCache();break
    case 'logout-yes':
      try{localStorage.removeItem(storageKey+'.session')}catch{}
      account=uid();db=Trip.defaults();loc=null;save();home(true);break
    case 'limited':case 'collect':case 'panorama':case 'poster':makePoster(a);break
    case 'download':{
      const link=document.createElement('a');link.href=modal.src;link.download=modal.title+'.png';link.click();break
    }
    default:openModal(a)
  }
}
async function clearImageCache(){
  try{
    const keys=window.caches?await caches.keys():[]
    const mine=keys.filter(k=>k.startsWith('chuncheng-xunjing'))
    await Promise.all(mine.map(k=>caches.delete(k)))
    toast(mine.length?'已清理离线缓存，联网后会重新缓存':'暂无离线缓存')
  }catch{toast('缓存由浏览器管理，无法在这里清理')}
}
// 跨设备迁移：同步码（文字）与数据文件（含照片）
const SYNC_TAG='CCX1-'
function textDb(withImages){
  const copy=clone({...db,feedback:db.feedback||null})
  copy.marks=(copy.marks||[]).map(m=>({...m,images:withImages?(m.images||[]):[]}))
  copy.posts=(copy.posts||[]).map(p=>({...p,photo:withImages?(p.photo||null):null}))
  if(!withImages){
    copy.profile={...(copy.profile||{}),avatar:undefined}
    if(copy.feedback)copy.feedback={...copy.feedback,images:[]}
  }
  return copy
}
function encodeCode(text){
  const bytes=new TextEncoder().encode(text)
  let bin=''
  for(const b of bytes)bin+=String.fromCharCode(b)
  return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
}
function decodeCode(code){
  const bin=atob(code.trim().replace(/[\r\n\s]/g,'').replace(/-/g,'+').replace(/_/g,'/'))
  return new TextDecoder().decode(Uint8Array.from(bin,c=>c.charCodeAt(0)))
}
function applyPayload(payload,labels){
  const data=payload?.db||payload
  if(!data||!Array.isArray(data.marks)||!Array.isArray(data.visits)||!Array.isArray(data.favorites))throw new Error('shape')
  db={...Trip.defaults(),...data}
  if(!save())return false
  dismiss();home(true);toast(labels)
  return true
}
async function copySyncCode(){
  const payload={app:'chuncheng-xunjing',v:1,kind:'sync',exportedAt:new Date().toISOString(),db:textDb(false)}
  const code=SYNC_TAG+encodeCode(JSON.stringify(payload))
  try{
    await navigator.clipboard.writeText(code)
    toast('同步码已复制，去另一台设备粘贴')
  }catch{openModal('sync-code',{code})}
}
function applySyncCode(raw){
  const text=String(raw||'').trim()
  if(!text){toast('请先粘贴同步码');return}
  try{
    const body=text.startsWith(SYNC_TAG)?text.slice(SYNC_TAG.length):text
    const payload=JSON.parse(text.startsWith('{')?text:decodeCode(body))
    applyPayload(payload,'已导入同步码 · 照片需用数据文件迁移')
  }catch{toast('同步码无法识别，请重新复制完整的代码')}
}
function exportData(){
  const payload={app:'chuncheng-xunjing',v:1,kind:'backup',exportedAt:new Date().toISOString(),account,db:textDb(true)}
  const blob=new Blob([JSON.stringify(payload)],{type:'application/json'})
  const url=URL.createObjectURL(blob)
  const link=document.createElement('a')
  link.href=url;link.download='春城寻境-数据-'+day(new Date().toISOString())+'.json'
  document.body.appendChild(link);link.click();link.remove()
  setTimeout(()=>URL.revokeObjectURL(url),5000)
  toast('已导出数据文件')
}
async function importData(file){
  if(!file)return
  try{
    const payload=JSON.parse(await file.text())
    applyPayload(payload,'已导入数据文件')
  }catch{toast('文件无法识别，请选择本应用导出的 JSON')}
}
function installApp(){
  if(installEvent){
    installEvent.prompt()
    installEvent.userChoice?.then(r=>{if(r?.outcome==='accepted')installEvent=null})
    return
  }
  if(standalone()){toast('已在桌面应用中运行');return}
  openModal('install-help')
}
document.addEventListener('input',e=>{
  const {id,value}=e.target
  if(id==='query'){
    modal.q=value
    $('#results').innerHTML=modal.type==='search'?searchResults(value):poiRows(value)
  }
  if(id==='journal'||id==='feedback')R.form.text=value
  if(id==='category')R.form.category=value
  if(id==='nick')R.name=value
  if(id==='bio')R.bio=value
})
document.addEventListener('keydown',e=>{
  if(e.key!=='Enter'||e.isComposing)return
  if(e.target.id==='code')act('product')
  if(e.target.id==='query'){
    const first=$('#results .row')
    if(first&&(parseMonth(e.target.value)||modal.type==='park-search'))first.click()
  }
})
document.addEventListener('change',e=>{
  const {id,value,files}=e.target
  if(id==='date'){R.date=value;render()}
  if(id==='images'||id==='avatar')importImages([...files],id==='avatar')
  if(id==='importFile'){const f=files[0];e.target.value='';if(f)importData(f)}
})
// 指针手势。时间轴与地图各自拥有指针，不向底层发送点击。
let gesture=null,suppress=0
const pointers=new Map()
const distance=()=>{const [a,b]=[...pointers.values()];return Math.hypot(a.x-b.x,a.y-b.y)}
function pickTick(x,r){setMonth(1+Math.round(Math.max(0,Math.min(1,(x-r.left)/r.width))*11))}
document.addEventListener('pointerdown',e=>{
  if(e.button!==0||modal)return
  suppress=0
  const target=e.target
  const x=e.clientX,y=e.clientY
  if(target.closest('#ar-stage')){gesture={type:'ar',x,y,base:{...arTilt}};return}
  if(target.closest('.track')){
    $('#app').setPointerCapture?.(e.pointerId)
    const ticks=all('.tick'),left=ticks[0].getBoundingClientRect(),right=ticks[11].getBoundingClientRect()
    gesture={type:'time',left:left.left+left.width/2,width:right.left-left.left}
    stopPlay();pickTick(x,gesture);return
  }
  if(target.closest('.focus-card')){gesture={type:'card',x,y};return}
  if(target.closest('.immersion')&&!target.closest('.top-left,.hot-note')){gesture={type:'scene',x,y,start:R.shift||0};return}
  if(!target.closest('.plane'))return
  pointers.set(e.pointerId,{x,y})
  if(pointers.size===2){gesture={type:'pinch',d:distance(),z:R.cam.z,moved:true};return}
  gesture={type:'map',x,y,cam:{...R.cam}}
})
document.addEventListener('pointermove',e=>{
  const g=gesture;if(!g)return
  const x=e.clientX,y=e.clientY,dx=x-g.x,dy=y-g.y
  if(pointers.has(e.pointerId))pointers.set(e.pointerId,{x,y})
  if(g.type==='time'){pickTick(x,g);return}
  if(g.type==='ar'){arTilt={x:g.base.x+dx,y:g.base.y+dy};arApplyTilt();return}
  if(g.type==='pinch'){if(pointers.size===2)zoom(g.z*distance()/Math.max(1,g.d)/R.cam.z);return}
  if(Math.hypot(dx,dy)<8&&!g.moved)return
  g.moved=true
  if(g.type==='map'){
    const w=$('.plane');if(!w)return
    const z=R.cam.z
    R.cam.x=g.cam.x+dx*100/w.offsetWidth;R.cam.y=g.cam.y+dy*100/w.offsetHeight
    const limit=Math.max((z-1)*50+9,Math.abs(g.cam.x),Math.abs(g.cam.y))
    for(const k of ['x','y'])R.cam[k]=Math.max(-limit,Math.min(limit,R.cam[k]))
    moveCamera(false)
  }
  if(g.type==='scene'){
    R.shift=Math.max(-innerWidth*.32,Math.min(innerWidth*.32,g.start+dx))
    $('.immersion')?.style.setProperty('--shift',R.shift+'px')
  }
})
function endGesture(e){
  pointers.delete(e.pointerId)
  const g=gesture;if(!g)return
  if(g.moved||g.type==='time')suppress=performance.now()+240
  if(g.type==='card'&&Math.abs(e.clientY-g.y)>56&&Math.abs(e.clientX-g.x)<Math.abs(e.clientY-g.y)){
    if(e.clientY>g.y)pop();else act('detail')
  }
  if(g.type==='map'&&g.moved){
    if(g.cam.z===1)zoom(1.35)
    clampCamera();moveCamera(true)
  }
  if(!pointers.size)gesture=null
}
document.addEventListener('pointerup',endGesture)
document.addEventListener('pointercancel',endGesture)
document.addEventListener('click',e=>{
  if(performance.now()<suppress&&e.detail&&(e.target.closest('.track,.plane,.immersion,.focus-card,#ar-stage'))){suppress=0;return}
  const el=e.target.closest('[data-act]')
  if(el){act(el.dataset.act);return}
  if(e.target.closest('.plane')&&R.type==='focus')pop()
})
document.addEventListener('wheel',e=>{
  if(!e.target.closest('.plane')||modal)return
  e.preventDefault()
  const r=$('.plane').getBoundingClientRect()
  zoom(Math.exp(-e.deltaY*.002),e.clientX/r.width*100-50,e.clientY/r.height*100-50)
},{passive:false})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    stopPlay();stopCamera();stopSpeak();document.body.classList.add('away')
    if(R.type==='scan')setNote('已暂停，回到页面会重新开启相机')
    if(R.type==='feedback')persistFeedback()
    loc=null
  }else{
    document.body.classList.remove('away')
    if(R.type==='scan'&&!R.ar)startCamera()
    if(inMap())render()
  }
})
addEventListener('resize',()=>{
  if(!inMap()||modal?.type?.includes('search'))return
  if(R.type==='focus')setFocusCam()
  render()
})
function finishGuide(){
  $('.guide')?.remove()
  try{localStorage.setItem(storageKey+'.seen','true')}catch{}
}
save()
render()
const params=new URLSearchParams(location.search),arParam=params.get('ar'),viewParam=params.get('view')
if(arParam){
  go('scan')
  if(arParam==='1')startCamera()
  else if(!arExplain(arParam)){toast('二维码内容无法识别');startCamera()}
}else if(['me','footprints','favorites','album','achievements','settings','sync'].includes(viewParam)){
  go(viewParam)
}
const postParam=params.get('post')
if(postParam){
  const shared=parseShare(postParam)
  if(shared){R={type:'shared',post:shared};render()}
  else toast('分享链接已损坏，可让分享的人重新生成')
}
if(!arParam&&!load(storageKey+'.seen')){
  document.body.insertAdjacentHTML('beforeend',`<section class="guide">${img('brand','welcome','春城寻境')}<div>${mainMonths.map(m=>motif(m)).join('')}</div><p>拖动月份　·　点选景点　·　扫码听讲解</p>${btn('skip','跳过','secondary')}</section>`)
  setTimeout(finishGuide,2100)
}
