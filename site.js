/* komanbe.com の共通の動き。このファイルが動かなくても、文章と写真はすべて読める */
(function(){
'use strict';
const root=document.documentElement;
const still=matchMedia('(prefers-reduced-motion: reduce)');
const $=(s,p)=>(p||document).querySelector(s);
const $$=(s,p)=>[...(p||document).querySelectorAll(s)];
const isEn=()=>root.lang==='en';

/* Safari では、CSS が届く前にこのファイルが動くことがある。画面に使う CSS が1つでも残っていると、どの CSS も効いていない。
   大きさと位置を測って使うので、全部の CSS が届いてから始める。届かないときも、読み込みの終わりには始める。
   書体の一覧だけは待たない。大きくて遅いので、HTML で media="print" にして、届いてから画面に効かせている */
const parsed=new Promise(done=>document.addEventListener('DOMContentLoaded',done,{once:true}));
const loaded=new Promise(done=>addEventListener('load',done,{once:true}));
const styled=$$('link[rel=stylesheet]').filter(link=>!link.sheet&&link.media!=='print').map(link=>new Promise(done=>{link.onload=link.onerror=done}));
Promise.race([loaded,Promise.all(styled)]).then(start);

function start(){

// 開いた直後は目的の場所へすぐ着き、そのあとの移動だけをなめらかにする
loaded.then(()=>setTimeout(()=>root.classList.add('ready'),600));

/* ===== 最初に出る名前を、左上のロゴと右下の署名の場所へ動かす =====
   文字が消え始めるときに動かし始める。間に合わなければ何もしない。CSS だけで消える。
   地の色は、動かし始めてから 0.5 秒後に消し始める（site.css の splash-clear）。遅れて始まっても、名前だけが中身の上に残らない */
(function(){
  const name=$('.splash-name'), from=$('.splash-kanji'), sign=$('.hero-sign'), logo=$('.nav-logo');
  if(!name||!from||!sign||!logo||!root.classList.contains('has-splash'))return;
  from.addEventListener('animationstart',function start(e){
    if(e.animationName!=='splash-out')return;
    from.removeEventListener('animationstart',start);
    const out=from.getAnimations?from.getAnimations().find(a=>a.animationName==='splash-out'):null;
    if(root.classList.contains('splash-done')||!out||out.currentTime-out.effect.getTiming().delay>120)return;
    const how={duration:750,easing:'cubic-bezier(.5,0,.1,1)',fill:'both'}, move=(dx,dy,s)=>`translate(${dx}px,${dy}px) scale(${s})`;
    const a=from.getBoundingClientRect(), k=a.width/from.viewBox.baseVal.width, n=name.getBoundingClientRect(), l=logo.getBoundingClientRect();
    root.classList.add('splash-fly');
    const fly=[name.animate([{transform:'none'},{transform:move(l.left-n.left,l.top+(l.height-n.height*l.width/n.width)/2-n.top,l.width/n.width)}],how),
      // 一字ずつ、中央に出ていた同じ字の場所と大きさから動かす。右下へ向かうので、右の字から先に出すと重ならない
      ...[...sign.children].map((ji,i)=>{
        const b=ji.getBoundingClientRect(), v=ji.viewBox.baseVal;
        return ji.animate([{transform:move(a.left+v.x*k-b.left,a.top+v.y*k-b.top,v.width*k/b.width)},{transform:'none'}],{...how,delay:(3-i)*40});
      })];
    const end=()=>{root.classList.add('splash-over');root.classList.remove('splash-fly');fly.forEach(f=>f.cancel())};
    Promise.all(fly.map(f=>f.finished)).then(end,end);
    setTimeout(end,1600);
    ['pointerdown','keydown','scroll'].forEach(t=>addEventListener(t,end,{once:true,passive:true}));
  });
})();

/* ===== 時刻で変わる色。地と線が一日かけて少しずつ変わる。最初の色は、HTML の先頭で描く前に決めている ===== */
if(window.paintDay)setInterval(paintDay,60000);

/* ===== ナビ。下へ動かすと隠れ、上へ戻すと出る ===== */
const nav=$('.nav'), menu=$('.nav-menu'), mobile=$('.nav-mobile');
let lastY=scrollY;
addEventListener('scroll',()=>{
  const y=scrollY;
  if(nav&&!(mobile&&mobile.classList.contains('open')))nav.classList.toggle('hidden',y>lastY&&y>140);
  lastY=y;
},{passive:true});
if(nav)nav.addEventListener('focusin',()=>nav.classList.remove('hidden'));
function setMenu(open){
  if(!menu)return;
  mobile.classList.toggle('open',open);
  menu.setAttribute('aria-expanded',String(open));
}
if(menu){
  menu.addEventListener('click',()=>setMenu(!mobile.classList.contains('open')));
  mobile.addEventListener('click',e=>{if(e.target.closest('a'))setMenu(false)});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&mobile.classList.contains('open')){setMenu(false);menu.focus()}});
}

/* ===== 今いる節に印を付ける ===== */
const lists=$$('.nav-links,.nav-mobile,.sec-index').map(box=>$$('a[href^="#"]',box).map(a=>({a,to:document.getElementById(a.hash.slice(1))})).filter(x=>x.to)).filter(list=>list.length);
let marking=false;
function mark(){
  marking=false;
  const line=innerHeight*.4;
  lists.forEach(list=>{
    let now=null;
    list.forEach(x=>{if(x.to.getBoundingClientRect().top<=line)now=x});
    list.forEach(x=>{if(x===now)x.a.setAttribute('aria-current','true');else x.a.removeAttribute('aria-current')});
  });
}
function askMark(){if(!marking){marking=true;requestAnimationFrame(mark)}}
if(lists.length){addEventListener('scroll',askMark,{passive:true});addEventListener('resize',askMark);mark()}

/* 目次の帯の高さだけ、飛んだ先の位置を下げる */
function jumpHeights(){
  $$('.sec-index').forEach(el=>{
    const band=getComputedStyle(el).position==='sticky';
    el.closest('section').style.setProperty('--jump-h',(band?el.offsetHeight:0)+'px');
  });
}
jumpHeights();
addEventListener('resize',jumpHeights);
if(document.fonts)document.fonts.addEventListener('loadingdone',jumpHeights);

/* ===== 言語の切り替え =====
   日本語は /、英語は /en/ という別々のページで、ボタンはただのリンク。
   ここでは読み込み直さずに文章だけを入れ替え、読んでいた所を保ったままアドレスも替える。
   もう片方の言語は、どちらのページでも data-en か data-ja（属性は data-en-alt など）に入っている */
const langLink=$('.lang-toggle');
const ATTRS=['alt','href','content','aria-label'];
const JA=/[\u3040-\u30ff\u3400-\u9fff]/;
function setLang(to){
  const from=to==='en'?'ja':'en';
  const at=document.elementFromPoint(innerWidth*.6,Math.min(innerHeight*.3,240));
  const keep=at&&at.closest('.pub-item,.media-item,.timeline-item,.work-card,.theme,.row-list li,section,.hero');
  const before=keep&&keep.getBoundingClientRect().top;
  document.dispatchEvent(new Event('beforelangchange'));
  $$('[data-'+to+']').forEach(el=>{
    const next=el.getAttribute('data-'+to);
    el.setAttribute('data-'+from,el.innerHTML);
    el.removeAttribute('data-'+to);
    el.innerHTML=next;
  });
  ATTRS.forEach(name=>$$('[data-'+to+'-'+name+']').forEach(el=>{
    const key='data-'+to+'-'+name, next=el.getAttribute(key);
    el.setAttribute('data-'+from+'-'+name,el.getAttribute(name)||'');
    el.removeAttribute(key);
    el.setAttribute(name,next);
  }));
  root.lang=to;
  // 英語の画面に残る日本語の題や会場名は、日本語として読み上げられるようにする
  $$('.pub-authors,.pub-title,.pub-note,.pub-venue').forEach(el=>{
    if(to==='en'&&JA.test(el.textContent))el.lang='ja';else el.removeAttribute('lang');
  });
  setMenu(false);
  document.dispatchEvent(new Event('langchange'));
  jumpHeights();
  if(keep&&scrollY>10)scrollBy({top:keep.getBoundingClientRect().top-before,behavior:'instant'});
}
if(langLink)langLink.addEventListener('click',e=>{
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();
  const to=langLink.getAttribute('hreflang'), here=location.pathname, there=langLink.pathname;
  setLang(to);
  history.replaceState(history.state,'',there+location.hash);
  langLink.setAttribute('href',here);
  langLink.setAttribute('hreflang',to==='en'?'ja':'en');
  langLink.lang=to==='en'?'ja':'en';
  langLink.textContent=to==='en'?'日本語':'English';
});

/* ===== 縦書きの一文。スクロールすると一文字ずつ現れる ===== */
(function(){
  const el=$('.tategaki');
  if(!el)return;
  function split(){
    if($('.char',el))return;
    const text=el.textContent.trim();
    const read=document.createElement('span'), look=document.createElement('span');
    read.className='sr-only';read.textContent=text;
    look.setAttribute('aria-hidden','true');
    [...text].forEach((c,i)=>{
      const s=document.createElement('span');
      s.className='char';s.textContent=c;s.style.transitionDelay=(i*.08)+'s';
      look.append(s);
    });
    el.replaceChildren(read,look);
  }
  split();
  document.addEventListener('beforelangchange',()=>{const t=$('.sr-only',el);if(t)el.textContent=t.textContent});
  document.addEventListener('langchange',split);
  const fixed=()=>getComputedStyle(el).position==='fixed';
  function check(){
    const r=el.getBoundingClientRect();
    if(fixed()?scrollY>150:r.top<innerHeight*.85){el.classList.add('revealed');removeEventListener('scroll',check)}
  }
  addEventListener('scroll',check,{passive:true});
  check();
})();

/* ===== 節の題の上を、黒い帯が一度だけ通る。題は初めから読める ===== */
(function(){
  const io=new IntersectionObserver(es=>es.forEach(e=>{
    if(e.isIntersecting){e.target.classList.add('wiped');io.unobserve(e.target)}
  }),{threshold:1,rootMargin:'0px 0px -12% 0px'});
  $$('main:not(.work) .sec-title').forEach(el=>io.observe(el));
})();

/* ===== 同じ年、同じ名前が続くときは最初の一件だけに出す ===== */
$$('.pub-list,.media-list,.row-list').forEach(list=>{
  let last='';
  $$('.pub-year,.media-tag,.row-year',list).forEach(el=>{
    const t=el.textContent.trim();
    el.classList.toggle('same',t!==''&&t===last);
    last=t;
  });
});

/* 「DOI」「Web」だけのリンクに、読み上げ用の行き先の名前を付ける */
function nameLinks(){
  $$('.pub-link').forEach(a=>{
    const t=$('.pub-title,.pub-venue',a.closest('.pub-item'));
    if(t)a.setAttribute('aria-label',a.textContent.trim()+' '+t.textContent.trim());
  });
}
nameLinks();
document.addEventListener('langchange',nameLinks);

/* ===== 折り返しの位置。途中で切れると読みにくい語をひとまとまりにする ===== */
const UNIT=/\d{4}[–〜-]\d{2,4}年?(?!\d)|\d{4}年(?:\d{1,2}月(?:\d{1,2}日)?)?(?:〜(?:\d{1,2}(?:月(?:\d{1,2}日)?|日))?)?|(?:pp\.)?[A-Za-z0-9]*\d-[A-Za-z]*\d+|Hack-1グランプリ|(?:Jan|Feb|Mar|Apr|May|June?|July?|Aug|Sept?|Oct|Nov|Dec)[a-z]* (?:\d{1,2}(?:[–-]\d{1,2})?, )?\d{4}|株式会社[A-Za-z][A-Za-z0-9 ]*[A-Za-z0-9]/g;
const KATAKANA=/[ァ-ヶー]{4,}[とのやをはがにで]?/g;
const COUNT=/[ァ-ヶー一-龠]{0,8}\d+(?:件|本)?/g;
const NAME=/渡邉英徳(?:研究室|教授)?|情報学環|茂木健一郎|竹下隆一郎|中村純典|デザインエンジニア|リアルタイム/g;
const WORD=/[一-龠々ァ-ヶーA-Za-z0-9]{2,}/g, PART=/第?\d+[一-龠々]+|[一-龠々]{2,}|[ァ-ヶー]{2,}/g;
/* 漢字やカタカナの語。9字までは続いた全体を、それより長いものは漢字とカタカナの変わり目で分けて、ひとまとまりにする。
   狭い画面で行が短くなりすぎないように、漢字は9字、カタカナは13字まで */
const words=s=>[...s.matchAll(WORD)].flatMap(m=>m[0].length<10?[[m.index,m[0]]]:[...m[0].matchAll(PART)].map(p=>[m.index+p.index,p[0]])).filter(([,t])=>/[一-龠ァ-ヶ]/.test(t)&&t.length<(/[^ァ-ヶー]/.test(t)?10:14));
function group(node,at,len){
  const d=node.splitText(at), s=document.createElement('span');
  d.splitText(len);
  s.className='nb';d.replaceWith(s);s.append(d);
}
function textNodes(el){
  const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT), out=[];
  while(w.nextNode())if(w.currentNode.data.trim()&&!w.currentNode.parentElement.closest('.nb'))out.push(w.currentNode);
  return out;
}
/* その文字が、段落や見出しの一番初めか、改行のすぐあとにあるか */
function startsLine(node){
  const inline=el=>getComputedStyle(el).display.startsWith('inline');
  for(let e=node;;e=e.parentElement){
    let p=e.previousSibling;
    while(p&&p.nodeType!==1&&!p.data.trim())p=p.previousSibling;
    if(p)return p.nodeType===1&&(p.nodeName==='BR'||!inline(p));
    if(!inline(e.parentElement))return true;
  }
}
function keepTogether(){
  /* 段落の最後の行に「ます。」だけが残らないようにする */
  if(!isEn())$$('.about-body,.theme p,.work-body>p,.work-lead,.sec-body>p,.steps p,.uses p,.contact-main p').forEach(el=>{
    const n=textNodes(el).pop(), m=n&&el.textContent.length>24&&n.data.match(/^(.*[をはがにでとものへや、・])([^。]{5,13}。)\s*$/s);
    if(m)group(n,m[1].length,m[2].length);
  });
  const run=(sel,re,skip)=>$$(sel).forEach(el=>textNodes(el).forEach(n=>[...n.data.matchAll(re)].reverse().forEach(m=>{if(!skip||!skip(m[0],n,m.index))group(n,m.index,m[0].length)})));
  /* 日付、ページ番号、会社名。行の初めにあれば途中で折れないので、そのままにする。まとめると、Safari が会社名の前にわずかな空きを足す */
  run('.pub-title,.pub-venue,.media-info,.timeline-title,.timeline-desc,.work-body,.work-title,.theme,.about-body,.video-item,.row-text,.facts,.work-lead,.sec-body>p,.steps,.uses,.contact-main',UNIT,(t,n,at)=>!n.data.slice(0,at).trim()&&startsLine(n));
  /* 目立つ文章のカタカナの語。題は、文節で折り返せないブラウザ（Safari など）でだけまとめる。長すぎる語は狭い画面からはみ出すので除く */
  run('.about-body,.work-lead,.sec-body>p,.contact-main p'+(CSS.supports('word-break','auto-phrase')?'':',.sec-title,.theme h3,.work-body h4,.work-title,.facts dd'),KATAKANA,t=>t.length>13);
  /* 人の名前。文の中にあっても途中で折らない */
  run('.about-body,.theme,.work-body,.work-lead,.sec-body>p,.pub-title,.pub-venue,.media-info,.timeline-title,.timeline-desc,.video-item,.row-text,.profile p,.profile li',NAME);
  /* 一覧の題と細かい行。語（名前、会場、役割）を途中で折らない。行は、ひらがなや記号のあとで折れる */
  $$('.pub-content>span,.media-info :is(h3,h4,p),.timeline-title,.timeline-desc,.video-item p,.work-meta,.row-text,figcaption,.profile :is(p,li)').forEach(el=>textNodes(el).forEach(n=>words(n.data).reverse().forEach(w=>group(n,w[0],w[1].length))));
  /* 「ポスター3」「著書2件」のような、名前と数 */
  if(!isEn())run('.pub-count .sub',COUNT);
}
keepTogether();
document.addEventListener('langchange',keepTogether);

/* ===== 写真の並びにある動画。音を出さずに流し続ける =====
   見えている間だけ動かし、右下のボタンで止められる。ファイルも、見えるまで読み込まない。
   動きを減らす設定、通信量を抑える設定、自動で流せないとき（省電力の iPhone など）は、押すまで流さない */
$$('.play').forEach(b=>{
  // 波が毎回読んでいる still には、設定が変わった知らせが届かないことがあるので、別に持つ
  const v=$('video',b.closest('figure')), net=navigator.connection, calm=matchMedia(still.media);
  let on=!calm.matches&&!(net&&net.saveData), seen=false;
  const label=()=>{b.classList.toggle('on',on);b.setAttribute('aria-label',isEn()?(on?'Pause video':'Play video'):(on?'動画を止める':'動画を再生'))};
  const run=()=>{
    if(on&&seen)v.play().catch(e=>{if(e.name!=='AbortError'){on=false;label()}});else v.pause();
    label();
  };
  const press=()=>{on=!on;if(on)seen=true;run()};
  v.controls=false;b.hidden=false;label();
  b.addEventListener('click',press);
  v.addEventListener('click',press);
  new IntersectionObserver(es=>{seen=es.pop().intersectionRatio>=.25;run()},{threshold:.25}).observe(v);
  calm.addEventListener('change',()=>{on=!calm.matches;run()});
  // ほかのタブや前のページから戻ったときに、止まったままにしない
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)run()});
  addEventListener('pageshow',run);
  document.addEventListener('langchange',label);
});

/* ===== 詳しいプロフィール ===== */
(function(){
  const box=$('#profile-modal');
  if(!box||!box.showModal)return;
  $$('[data-open-profile]').forEach(b=>b.addEventListener('click',()=>box.showModal()));
  box.addEventListener('click',e=>{if(e.target===box||e.target.closest('[data-close]'))box.close()});
})();

/* ===== スマホ。長い一覧は最初の数件だけを見せ、「もっと見る」で開く。
         #リンク先が隠れていれば自動で開く ===== */
(function(){
  const mq=matchMedia('(max-width: 700px)');
  const SPECS=[['.pub-list','.pub-item',4,10],['.media-list','.media-item',4,10],['.works-grid','.work-card',3,6]];
  const toggles=[];
  function render(t){
    const open=!t.list.classList.contains('is-collapsed');
    t.btn.textContent=open?(isEn()?'Show less':'閉じる'):(isEn()?`Show ${t.rest} more`:`もっと見る（残り${t.rest}件）`);
    t.btn.setAttribute('aria-expanded',String(open));
  }
  function openFor(el){
    const item=el&&el.closest('.fold-item');
    if(!item)return false;
    toggles.forEach(t=>{
      if(t.list.contains(item)&&t.list.classList.contains('is-collapsed')){t.list.classList.remove('is-collapsed');render(t)}
    });
    return true;
  }
  const target=h=>h.length>1?document.getElementById(decodeURIComponent(h.slice(1))):null;
  function reveal(){
    const el=target(location.hash);
    if(openFor(el))setTimeout(()=>el.scrollIntoView({block:'start'}),60);
  }
  document.addEventListener('click',e=>{
    const a=e.target.closest&&e.target.closest('a[href^="#"]');
    if(a)openFor(target(a.getAttribute('href')));
  },true);
  loaded.then(()=>setTimeout(reveal,300));
  addEventListener('hashchange',reveal);
  document.addEventListener('langchange',()=>toggles.forEach(render));
  function setup(){
    if(!mq.matches||toggles.length)return;
    SPECS.forEach(([box,one,show,from])=>$$(box).forEach(list=>{
      const items=[...list.children].filter(c=>c.matches(one));
      if(items.length<from)return;
      items.slice(show).forEach(el=>el.classList.add('fold-item'));
      list.classList.add('is-collapsed');
      const btn=document.createElement('button');
      btn.type='button';btn.className='fold-toggle';
      const t={list,btn,rest:items.length-show};
      btn.addEventListener('click',()=>{
        const closing=!list.classList.contains('is-collapsed');
        list.classList.toggle('is-collapsed');render(t);
        if(closing)scrollTo({top:list.getBoundingClientRect().top+scrollY-180,behavior:'instant'});
      });
      list.after(btn);
      toggles.push(t);render(t);
    }));
    reveal();
  }
  mq.addEventListener('change',setup);
  setup();
})();

/* ===== 波。最初の画面とお問い合わせの後ろだけで動き、見えていない間は描かない ===== */
parsed.then(()=>{
  const el=$('#vanta-bg');
  if(!el||!window.VANTA||!VANTA.WAVES)return;
  let waves;
  try{
    waves=VANTA.WAVES({el,mouseControls:true,touchControls:true,gyroControls:false,minHeight:200,minWidth:200,scale:1,scaleMobile:1,
      color:0x65717e,shininess:40,waveHeight:15,waveSpeed:.8,zoom:.78});
  }catch(e){return}
  const seen=new Set();
  const io=new IntersectionObserver(es=>es.forEach(e=>e.isIntersecting?seen.add(e.target):seen.delete(e.target)));
  $$('.hero,#contact').forEach(z=>io.observe(z));
  let left=3;
  addEventListener('resize',()=>{left=3});
  // 動きを減らす設定では、最初の数枚だけを描いて止める
  waves.isOnScreen=()=>seen.size>0&&(!still.matches||left-->0);
});

/* ===== レンズと泡。波の見える所だけに出る ===== */
(function(){
  const zone=e=>e.target.closest&&e.target.closest('.hero,#contact');
  const lens=document.createElement('div');
  lens.className='cursor-lens';
  if(matchMedia('(hover:hover) and (pointer:fine)').matches){
    document.body.append(lens);
    let mx=0,my=0,x=0,y=0,going=false;
    const step=()=>{
      x+=(mx-x)*.15;y+=(my-y)*.15;
      lens.style.translate=`${x}px ${y}px`;
      if(Math.abs(mx-x)+Math.abs(my-y)>.3)requestAnimationFrame(step);else going=false;
    };
    document.addEventListener('pointermove',e=>{
      if(still.matches||e.pointerType!=='mouse'){lens.classList.remove('active');return}
      const on=zone(e)&&!e.target.closest('a,button');
      if(on&&!lens.classList.contains('active')){x=e.clientX;y=e.clientY}
      lens.classList.toggle('active',!!on);
      mx=e.clientX;my=e.clientY;
      if(on&&!going){going=true;requestAnimationFrame(step)}
    },{passive:true});
    root.addEventListener('pointerleave',()=>lens.classList.remove('active'));
    addEventListener('scroll',()=>{if(!$('.hero:hover,#contact:hover'))lens.classList.remove('active')},{passive:true});
  }
  let last=0;
  function bubble(e){
    const now=Date.now();
    if(still.matches||now-last<120||!zone(e))return;
    last=now;
    for(const t of e.touches){
      const b=document.createElement('div'), size=Math.random()*35+20;
      b.className='touch-bubble';
      b.style.cssText=`width:${size}px;height:${size}px;left:${t.clientX-size/2+Math.random()*20-10}px;top:${t.clientY-size/2}px`;
      b.addEventListener('animationend',()=>b.remove());
      document.body.append(b);
    }
  }
  document.addEventListener('touchstart',bubble,{passive:true});
  document.addEventListener('touchmove',bubble,{passive:true});
})();
}
})();
