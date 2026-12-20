// 所有绘图锚点是画布百分比，绝不能用作经纬度。
const Trip = (() => {
  const months=Array.from({length:12},(_,i)=>i+1)
  const season=m=>Math.floor((m+9)%12/3), seasons=['春','夏','秋','冬']
  const localMonth=()=>new Date().getMonth()+1
  const kunmingMonth=iso=>+new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Shanghai',month:'numeric'}).format(new Date(iso))
  const code=n=>'C'+String(n).padStart(2,'0')
  const raw=[
    ['翠湖公园','五华区',46,48,'柳岸新芽|荷花映水|银杏映亭|红嘴鸥越冬','沿着柳堤慢慢走，隔着一池碧水，望向飞檐翘角的湖心亭。','莲花禅院 水月轩 九龙池 观鱼楼 观鸥区域'],
    ['教场中路','五华区',23.5,36,'蓝花楹花海|林荫漫步|梧桐秋影|冬日街景','漫步街边，抬头看枝叶在城市上空交织成拱顶。','花街南口 林荫步道 花廊转角 树影长椅 花街北口'],
    ['盘龙江','盘龙区',56.5,33,'蓝花楹河岸|江畔晚风|金色河湾|冬阳水岸','顺着水流，从桥上看两岸的树影和老街烟火。','滨河入口 迎水台 河畔老桥 树荫长廊 亲水平台'],
    ['大观公园','西山区',21,62,'春日花堤|荷塘长联|菊香满园|大观观鸥','从临水的大观楼望出去，把楼阁与远山一同收入画面。','大观楼 近华浦 观荷堤 长联碑 临水亭'],
    ['海埂大坝','西山区',36.7,70,'湖畔春风|滇池云影|西山落日|海鸥归来','站在滇池岸边，沿着长堤欣赏湖面与西山的轮廓。','观鸥台 湖畔步道 西山远眺 长堤广场 落日平台'],
    ['昆明植物园','盘龙区',32.5,17.7,'山茶花开|绿荫秘境|枫香红叶|冬樱绽放','沿林间小径寻访云南植物，留心叶色和花形的细微变化。','山茶园 枫香大道 杜鹃园 百草园 林间亭'],
    ['西山风景区','西山区',14,79,'春山踏青|云雾山林|层林尽染|冬日远眺','在山间亭阁停一停，眺望滇池水面随天光变换的颜色。','龙门 华亭寺 太华寺 观景台 林间古道'],
    ['官渡古镇','官渡区',61,55,'古巷花影|塔前夏日|古镇秋色|暖阳老街','沿着石板街，循着古塔的影子认识官渡。','金刚塔 老街入口 妙湛寺 古戏台 石板巷'],
    ['斗南花市','呈贡区',73.8,68,'鲜花集市|绣球花季|秋菊花束|冬日花房','从一束云南鲜花开始，探索缤纷又热闹的花市。','花市入口 鲜切花厅 玫瑰花廊 多肉区 花艺广场'],
    ['海晏村','呈贡区',53.5,83,'春堤晚霞|湖边日落|渔村夕照|冬日余晖','顺着村巷走向湖岸，看落日的金光在水面铺开。','老村口 石板路 古码头 湖边小径 夕阳观景台'],
    ['古滇名城','晋宁区',65.5,88,'樱花烂漫|湖滨湿地|芦苇金秋|湿地候鸟','从临湖建筑向水边漫步，静静观察湿地里的飞鸟。','临湖广场 观鸟台 水上栈道 湿地入口 湖心亭'],
    ['石林风景区','石林县',85,81,'石峰春绿|雨后石林|石径秋光|岩峰冬晴','穿过高低错落的石峰，寻找岩石被水塑造的纹理。','石林胜境 阿诗玛 望峰亭 剑峰池 小石林'],
    ['九乡风景区','宜良县',85,51,'峡谷春水|溶洞探幽|洞口秋色|幽谷流泉','一路听着水声，观察岩壁的褶皱与洞穴的光影。','荫翠峡 雄狮大厅 神田 雌雄双瀑 卧龙洞'],
    ['东川红土地','东川区',64,15,'田野春耕|彩色田畴|红土丰收|高原光影','远望连绵的红土地，看农田拼出柔和的彩色线条。','落霞沟 七彩坡 锦绣园 千年老树 乐谱凹'],
    ['轿子雪山','禄劝县',14,22,'高山杜鹃|山间飞瀑|高山秋色|雪峰云海','山峰从云层间探出，山谷与天际交叠成画。','下坪子 花溪 天池 观景台 雪山远眺'],
    ['安宁青龙峡','安宁市',10.5,45,'溪畔春色|峡谷清凉|山林秋色|冬溪静谷','沿山谷听溪水流过石滩，感受树荫里的清凉。','峡谷入口 溪水桥 山间栈道 观瀑台 林中小亭'],
    ['昆明世博园','盘龙区',70.5,37,'春日花展|夏花缤纷|秋日花园|温室花境','从花坛走到展馆，在不同园林之间寻找季节的颜色。','迎宾广场 大温室 中国馆 国际馆 花园大道'],
    ['云南陆军讲武堂','五华区',32.7,51.5,'黄墙春绿|庭院绿荫|银杏黄墙|冬阳门楼','看明黄墙面与拱形门洞组成的秩序，读一段春城往事。','南门楼 中央庭院 西楼 东楼 北楼'],
    ['云南大学东陆校区','五华区',41.5,29,'校园春樱|林下书香|银杏大道|冬日会泽院','沿着树影与石阶，寻找历史建筑和校园风景。','会泽院 九十五阶 银杏道 映秋院 钟楼'],
    ['金殿风景区','盘龙区',81,22,'山茶盛放|松林避暑|铜殿秋光|冬日金殿','在松柏之间，从不同角度欣赏铜殿屋顶的光泽。','金殿 太和宫 钟楼 山茶园 古道']
  ]
  const monthly=['鸥舞冬阳','鸥影春信','柳堤初绿','海棠春色','新荷初露','碧叶连天','荷花映水','荷香满湖','秋水映亭','黄叶临湖','银杏初黄','红嘴鸥越冬']
  const lakeCopy=['海鸥掠过水面，白色的羽翼映着冬日暖阳。','湖上还有远方的来客，柳枝先透出一点绿意。','柳枝在湖面轻拂，新叶把长堤染绿。','沿着花影穿过小桥，听枝头的鸟鸣。','新荷冒出尖尖的嫩芽，水面铺开一圈圈涟漪。','绿叶高低错落，湖边正适合乘凉。','粉色荷花从碧绿的荷叶间探出，与湖心亭一同映入水中。','早晨沿荷塘漫步，闻一缕清浅的荷香。','秋水澄澈，亭台与蓝天倒映在湖心。','树叶渐黄，一阵风把秋色送到水面。','金黄银杏点亮湖畔，远方的候鸟陆续归来。','红嘴鸥从远方飞来，掠过碧水与亭台。在湖畔静静等候，捕捉白羽翻飞的瞬间。']
  const picks=[[1,5,15],[1,6,20],[6,11,17],[2,3,17],[2,3,9],[1,4,16],[1,4,16],[1,9,13],[10,11,14],[4,6,14],[6,18,19],[1,5,15]]
  const sites=raw.map(([name,district,x,y,titles,copy,points],i)=>{
    const id=code(i+1)
    const landscape=months.map(m=>{
      const s=season(m),title=i?titles.split('|')[s]:monthly[m-1]
      const tags=[seasons[s]+'季',title]
      if(/鸥/.test(title))tags.push('观鸥','红嘴鸥','海鸥','候鸟')
      if(/荷/.test(title))tags.push('荷花','赏荷')
      if(/花|樱|楹/.test(title))tags.push('赏花')
      if(/霞|落日|夕|日落/.test(title))tags.push('日落','夕阳')
      return {siteId:id,month:m,title,copy:i?copy:lakeCopy[m-1],tags,featured:picks[m-1].includes(i+1),
        art:i?id:'lake'+s,photos:[],source:i?'景点插画 · 演示':'季节示意 · 手绘'}
    })
    const xy=[[40,21],[61,39],[78,22],[24,38],[31,66],[78,72],[50,63],[18,79]]
    const poi=[...points.split(' '),'卫生间','景观小课堂','小吃店'].map((name,j)=>({
      id:id+'-P'+(j+1),siteId:id,kind:Math.max(0,j-4),name,xy:xy[j],verified:false,geo:null,radiusM:50
    }))
    return {name,id,n:i+1,x,y,district,copy,landscape,poi,entry:null,pieceId:'K'+id.slice(1)}
  })
  const site=id=>sites.find(s=>s.id===id)
  const defaults=()=>({marks:[],favorites:[],visits:[],history:[],profile:{},draft:null,feedback:null,layers:[true,true,false,true],motion:true,posts:[],friends:[]})
  const progress=(db,id)=>{
    const visits=db.visits.filter(v=>v.siteId===id)
    const points=[...new Set(visits.map(v=>v.pointId))]
    const stamps=[...new Set(visits.map(v=>v.season))]
    return {visits,points,stamps,count:points.length,unlocked:points.length===5}
  }
  const pieces=db=>sites.filter(s=>progress(db,s.id).unlocked)
  const ranks={1:'初识春城',5:'春城漫游者',10:'春城寻境家',15:'春城探索家',20:'春城全域探索者'}
  const title=db=>Object.keys(ranks).reverse().map(Number).filter(n=>pieces(db).length>=n).map(n=>ranks[n])[0]||'旅行者'
  function validate(p,sample,now=Date.now(),demo=false){
    if(!p||p.kind!==0||(!p.verified&&!demo))return '点位尚未核验'
    if(!sample||!Number.isFinite(sample.time)||sample.time>now||now-sample.time>30000)return '定位已过期，请重新定位'
    if(!Number.isFinite(sample.accuracy)||sample.accuracy>30||sample.accuracy<0)return '定位精度不足'
    if(!Number.isFinite(sample.distance)||sample.distance<0||sample.distance>p.radiusM)return '暂未到达'
    return ''
  }
  // 演示适配器。仅在本机模拟确认，不把插画锚点或测试记录用于正式打卡。
  function demoVisit(db,{requestId,point,sample},now=Date.now()){
    const existing=db.visits.find(v=>v.requestId===requestId)
    if(existing)return {repeat:true,visit:existing,rewards:[]}
    const error=validate(point,sample,now,true)
    if(error)return {error}
    const s=site(point.siteId)
    if(!s?.poi.some(p=>p.id===point.id&&p.kind===0))return {error:'未知点位'}
    const confirmedAt=new Date(now).toISOString()
    const stamp=season(kunmingMonth(confirmedAt)),previous=progress(db,s.id)
    const old=previous.visits.find(v=>v.pointId===point.id&&v.season===stamp)
    if(old)return {repeat:true,visit:old,rewards:[]}
    const visit={requestId,siteId:s.id,pointId:point.id,confirmedAt,season:stamp}
    db.visits.push(visit)
    const after=progress(db,s.id),rewards=[]
    if(!previous.unlocked&&after.unlocked){
      rewards.push('收藏地图','拼图 '+s.pieceId)
      const rank=ranks[pieces(db).length]
      if(rank)rewards.push(rank)
    }
    if(previous.stamps.length===3&&after.stamps.length===4)rewards.push('四季限定画')
    return {visit,rewards}
  }
  function search(q,m){
    q=q.trim().toLowerCase()
    const exact=sites.filter(s=>(s.name+s.district+s.id).toLowerCase().includes(q))
    if(exact.length)return exact.map(s=>({s,m}))
    const preferred={'蓝花楹':5,'荷花':7,'观鸥':12,'红嘴鸥':12,'银杏':11,'落日':10,'海鸥':12,'赏花':4}
    return sites.flatMap(s=>{
      const hits=s.landscape.filter(a=>a.tags.some(t=>t.includes(q)))
      const best=hits.find(a=>a.month===preferred[q])||hits.find(a=>a.featured)||hits[0]
      return best?[{s,m:best.month}]:[]
    })
  }
  const products={'CAL-C01-12':{id:'C01',month:12},'POST-C01':{id:'C01'}}
  // AR 讲解点：每个景点三处，每处都对应插画的一个局部画面
  const arPoints={
    C01:[['莲花禅院','黄墙灰瓦的禅院藏在柳荫后面，香火与鸟鸣一起落在湖面上。'],['水月轩','临水的小轩推开窗就是湖，夜里月光和灯影一起浮在水面。'],['九龙池','相传这里曾有九处泉眼，池水终年清冽，也是翠湖得名的由来。']],
    C02:[['花街南口','蓝花楹从街口一路铺到街尾，五月的风一吹就落成紫色花雨。'],['林荫步道','枝叶在头顶合拢成一道拱，正午走过也只落下一地碎光。'],['花廊转角','转角处的花枝压得最低，抬手就能碰到整串花。']],
    C03:[['滨河入口','沿江步道从这里开始，水声一路陪着你往前走。'],['迎水台','伸向水面的平台，看两岸树影在江心慢慢合拢。'],['河畔老桥','石拱老桥横在江上，桥洞里正好框住一整段河湾。']],
    C04:[['大观楼','三层飞檐临水而立，天下第一长联就悬在楼下门柱两旁。'],['近华浦','荷塘最密的一段，夏天绿云一直漫到岸边石阶。'],['观荷堤','沿堤走过去，西山的轮廓正好落在荷叶尽头。']],
    C05:[['观鸥台','冬天红嘴鸥聚在堤上，翅膀几乎擦着人的肩头掠过。'],['湖畔步道','长堤笔直伸进滇池，两侧都是没有遮挡的开阔水面。'],['西山远眺','对岸的西山像一道卧着的影子，日落时边缘会亮起来。']],
    C06:[['山茶园','冬末的山茶一朵接一朵开，花瓣厚得像打了蜡。'],['枫香大道','秋天枫香从绿转红，落叶铺满整条小径。'],['杜鹃园','四月杜鹃成片，山坡被染成深浅不同的粉。']],
    C07:[['龙门','石壁上的龙门凿在悬崖之间，脚下就是整片滇池。'],['华亭寺','古寺藏在松林里，钟声隔着山谷能传很远。'],['太华寺','殿前的玉兰开在春天，白得几乎透光。']],
    C08:[['金刚塔','砂石砌成的塔立在街心，塔身被岁月磨得温润。'],['老街入口','青石板从街口铺到巷尾，两侧都是木格门窗。'],['妙湛寺','寺里的古柏比街道还老，树影落在红墙上。']],
    C09:[['花市入口','凌晨四点开始，整条街都是刚剪下来的鲜花。'],['鲜切花厅','成捆的玫瑰和洋桔梗码成小山，论把卖。'],['玫瑰花廊','花廊两侧爬满藤本玫瑰，走过去衣角都带着香。']],
    C10:[['老村口','村口的土墙被晒得发白，渔船还系在老树下。'],['石板路','石板顺着坡势走到湖边，两边是低矮的院墙。'],['古码头','旧码头伸进滇池，是看日落最好的位置。']],
    C11:[['临湖广场','广场临着水，风一起就能听见芦苇沙沙作响。'],['观鸟台','冬天候鸟落在浅滩，望远镜里能看清成群的野鸭。'],['水上栈道','木栈道贴着水面延伸，一直走进湿地深处。']],
    C12:[['石林胜境','石峰从地面直起，缝隙里只漏下一线天光。'],['阿诗玛','那块侧身而立的石峰，被称作阿诗玛的化身。'],['望峰亭','登亭回望，整片石海像凝固的灰绿色浪。']],
    C13:[['荫翠峡','峡中水色泛青，两岸岩壁几乎要贴在一起。'],['雄狮大厅','洞厅高得能装下一座楼，钟乳从顶上垂落。'],['神田','层层钙华像梯田，被灯光照成浅金色。']],
    C14:[['落霞沟','夕阳把红土照得更红，沟壑的阴影拉得很长。'],['七彩坡','不同作物把坡地分成色块，像打翻的调色盘。'],['锦绣园','这块坡地线条最柔，四季轮作颜色都不同。']],
    C15:[['下坪子','山脚的缓坡是远望雪线的地方，风大得站不稳。'],['花溪','融雪汇成溪流，五六月两岸开满高山杜鹃。'],['天池','山顶的湖面安静得像一块镜子，倒映着云影。']],
    C16:[['峡谷入口','入口的树荫很密，走进去立刻凉下来。'],['溪水桥','木桥跨在溪上，桥下的石头被水磨得发亮。'],['山间栈道','栈道贴着岩壁走，一侧始终是水声。']],
    C17:[['迎宾广场','花坛按季节换花，进门就是一大片颜色。'],['大温室','玻璃温室里常年湿润，蕨类和兰花挤在一起。'],['中国馆','院落有大屋顶，檐下挂着成排的红灯笼。']],
    C18:[['南门楼','明黄的门楼和拱形门洞，是讲武堂最标志的角度。'],['中央庭院','四面围合的内院，操练声曾经在这里回响。'],['西楼','西楼的长廊光影分明，适合慢慢走一遍。']],
    C19:[['会泽院','会泽院前的大台阶正对校园中轴，石阶被踩得发亮。'],['九十五阶','九十五级台阶向上，两侧是冬青与石栏。'],['银杏道','秋天银杏把整条路染成金色，落叶铺了厚厚一层。']],
    C20:[['金殿','整座殿宇用铜铸成，阳光下沉甸甸地发亮。'],['太和宫','殿前的山茶冬末开得最盛，花大得像碗口。'],['钟楼','钟楼里悬着大钟，敲响后余音很久才散。']]
  }
  // 实景照片见 photos.js（PhotoSets），此处只保留文案与锚点
  return {sites,site,months,season,seasons,localMonth,kunmingMonth,defaults,progress,pieces,ranks,title,validate,demoVisit,search,products,arPoints}
})()
if(typeof module!=='undefined')module.exports=Trip
