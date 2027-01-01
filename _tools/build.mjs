// komanbe.com の、手で直さないファイルをつくる
//
//   node _tools/build.mjs           つくり直す
//   node _tools/build.mjs --check   つくり直しが要るかだけを調べる（要れば終了コード 1）
//
// 手で直すのは index.html、vrdtx/index.html、wardamagevr/index.html、oldphotovr/index.html と
// _tools/profile.json だけ。英語は各ページの data-en（属性は data-en-alt など）に書く。
// ここから次のものができる。
//   - en/index.html、en/vrdtx/index.html   英語のページ
//   - 各ページの構造化データ（JSON-LD）と、site.css と site.js の番号（?v=）
//   - sitemap.xml、llms.txt
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import {fileURLToPath} from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'), SITE='https://komanbe.com';
const P=JSON.parse(fs.readFileSync(path.join(ROOT,'_tools/profile.json'),'utf8'));
const DATES=path.join(ROOT,'_tools/dates.json');
const dates=fs.existsSync(DATES)?JSON.parse(fs.readFileSync(DATES,'utf8')):{};
const check=process.argv.includes('--check');
const JA=/[\u3040-\u30ff\u3400-\u9fff]/;
const die=m=>{console.error('止めました：'+m);process.exit(1)};

/* ---------- HTML の小さな部品 ---------- */
const ENT={amp:'&',quot:'"',lt:'<',gt:'>','#x27':"'",'#39':"'",apos:"'"};
const dec=s=>s.replace(/&(amp|quot|lt|gt|#x27|#39|apos);/g,(_,k)=>ENT[k]);
const enc=s=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const NAMED={times:'×',mdash:'—',ndash:'–',rarr:'→',copy:'©',nbsp:' ',hellip:'…'};
const plain=s=>dec(s.replace(/<(script|style)\b[^]*?<\/\1>/g,'').replace(/<wbr>/g,'').replace(/<[^>]+>/g,' ')).replace(/&(\w+);/g,(m,k)=>NAMED[k]??m).replace(/\s+/g,' ').trim();
const OPEN=/<([a-zA-Z][\w-]*)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*>/g;
const attr=(a,n)=>{const m=a.match(new RegExp('\\s'+n+'="([^"]*)"'));return m?m[1]:null};

function endOf(html,name,from){            // 開いたタグに対応する閉じタグを探す
  const re=new RegExp('<(/?)'+name+'(?=[\\s>])[^>]*>','g');re.lastIndex=from;
  let depth=1,m;
  while((m=re.exec(html))){depth+=m[1]?-1:1;if(!depth)return [m.index,re.lastIndex]}
  die(`<${name}> が閉じていません：`+html.slice(from-80,from+80));
}

/* ---------- 英語のページ ---------- */
function toEnglish(html,url){
  let out='',pos=0,m;OPEN.lastIndex=0;
  const swapAttrs=a=>{
    for(const [,name] of a.matchAll(/\sdata-en-([\w-]+)="/g)){
      const en=attr(a,'data-en-'+name), ja=attr(a,name)??'';
      if(!en)die(`data-en-${name} が空です：`+a);
      a=a.replace(new RegExp('(\\s)'+name+'="[^"]*"'),()=>` ${name}="${en}"`).replace(new RegExp('\\sdata-en-'+name+'="[^"]*"'),()=>` data-ja-${name}="${ja}"`);
    }
    return a;
  };
  while((m=OPEN.exec(html))){
    let [whole,name,a]=m;
    const en=attr(a,'data-en'), next=swapAttrs(a);
    if(en===null){
      // 英訳のない日本語（論文や行事の正式な題など）には、日本語だと印を付ける
      if(/class="(pub-authors|pub-title|pub-note|pub-venue)"/.test(a)||name==='p'&&html.lastIndexOf('<dialog',m.index)>html.lastIndexOf('</dialog>',m.index)){
        const [s]=endOf(html,name,OPEN.lastIndex);
        if(JA.test(html.slice(OPEN.lastIndex,s))){out+=html.slice(pos,m.index)+`<${name}${next} lang="ja">`;pos=OPEN.lastIndex;continue}
      }
      if(next!==a){out+=html.slice(pos,m.index)+`<${name}${next}>`;pos=OPEN.lastIndex}
      continue;
    }
    const [s,e]=endOf(html,name,OPEN.lastIndex), inner=html.slice(OPEN.lastIndex,s);
    if(!en.trim())die('data-en が空です：'+whole);
    if(/\sdata-en=/.test(inner))die('data-en が入れ子になっています：'+whole);
    out+=html.slice(pos,m.index)+`<${name}${next.replace(/\sdata-en="[^"]*"/,()=>` data-ja="${enc(inner)}"`)}>${dec(en)}</${name}>`;
    pos=e;OPEN.lastIndex=e;
  }
  out+=html.slice(pos);
  return out.replace('<html lang="ja">','<html lang="en">')
    .replace(/<a class="lang-toggle"[^>]*>.*?<\/a>/,`<a class="lang-toggle" href="${url}" hreflang="ja" lang="ja">日本語</a>`)
    .replace('<!DOCTYPE html>','<!DOCTYPE html>\n<!-- このファイルは _tools/build.mjs がつくる。直すときは日本語のページを直す -->');
}

/* ---------- 構造化データ ---------- */
const ID={site:SITE+'/#website',person:SITE+'/#person'};
const meta=(html,k)=>{const m=html.match(new RegExp('<meta (?:name|property)="'+k+'" content="([^"]*)"'));return m?dec(m[1]):die(k+' がありません')};
const title=html=>plain(html.match(/<title[^>]*>(.*?)<\/title>/)[1]);
function person(l,html){
  return {'@type':'Person','@id':ID.person,name:P.name[l],alternateName:P.alternateName[l],url:SITE+(l==='en'?'/en/':'/'),
    description:meta(html,'description'),
    jobTitle:P.jobTitle.map(x=>x[l]),
    affiliation:P.affiliation.map(x=>({'@type':'Organization',name:x[l]})),
    alumniOf:P.alumniOf.map(x=>({'@type':'CollegeOrUniversity',name:x[l]})),
    award:P.award.map(x=>x[l]),knowsAbout:P.knowsAbout,sameAs:P.sameAs};
}
const website={'@type':'WebSite','@id':ID.site,url:SITE+'/',name:'小松尚平 / Shohei Komatsu',alternateName:['Komanbe','komanbe.com'],inLanguage:['ja','en'],publisher:{'@id':ID.person}};
function data(page,l,html,modified){
  const url=SITE+(l==='en'?'/en':'')+page.path, base={url,name:title(html),inLanguage:l,isPartOf:{'@id':ID.site},primaryImageOfPage:{'@type':'ImageObject',url:meta(html,'og:image')}};
  const graph=page.path==='/'?
    [website,{'@type':'ProfilePage','@id':url+'#page',...base,dateCreated:page.created,dateModified:modified,mainEntity:person(l,html)}]:
    [{'@type':'WebPage','@id':url+'#page',...base,description:meta(html,'description'),datePublished:page.created,dateModified:modified,
      author:{'@type':'Person','@id':ID.person,name:P.name[l],url:SITE+(l==='en'?'/en/':'/')}},
     {'@type':'BreadcrumbList',itemListElement:[
      {'@type':'ListItem',position:1,name:P.name[l],item:SITE+(l==='en'?'/en/':'/')},
      {'@type':'ListItem',position:2,name:plain(html.match(/<h1[^>]*>(.*?)<\/h1>/s)[1]),item:url}]}];
  return JSON.stringify({'@context':'https://schema.org','@graph':graph}).replace(/</g,'\\u003c');
}
const LD=/(<script type="application\/ld\+json">)[^]*?(<\/script>)/;
const withData=(html,json)=>LD.test(html)?html.replace(LD,(_,a,b)=>a+json+b):die('構造化データを入れる <script> がありません');

/* site.css と site.js を直したときに、ブラウザに残った古いファイルが使われないよう、中身から出した番号を付ける */
const VER=Object.fromEntries(['site.css','site.js'].map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT,f))).digest('hex').slice(0,8)]));
const stamp=html=>html.replace(/\/(site\.(?:css|js))\?v=\w*/g,(_,f)=>`/${f}?v=${VER[f]}`);

/* ---------- つくる ---------- */
const files={}, today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
const built=[];
for(const page of P.pages){
  const file=page.path.slice(1)+'index.html', src=stamp(fs.readFileSync(path.join(ROOT,file),'utf8'));
  // 中身が変わったときだけ更新日を今日にする
  const hash=crypto.createHash('sha256').update(src.replace(LD,'').replace(/\?v=\w*"/g,'"')).digest('hex').slice(0,16);
  const modified=dates[page.path]?.hash===hash?dates[page.path].modified:today;
  dates[page.path]={hash,modified};
  files[file]=withData(src,data(page,'ja',src,modified));
  built.push({...page,html:src,modified});
  if(page.en){const en=toEnglish(src,page.path);files['en/'+file]=withData(en,data(page,'en',en,modified))}
}

/* 肩書きなどを片方だけ直したときに気づけるよう、profile.json の語がページにあるかを確かめる */
const top=built[0].html, flat=s=>s.replace(/[\s,]/g,'');
const jaText=flat(plain(top)), enText=flat([...top.matchAll(/data-en="([^"]*)"/g)].map(m=>plain(dec(m[1]))).join(' '));
for(const k of ['jobTitle','affiliation','alumniOf','award'])for(const x of P[k]){
  if(!jaText.includes(flat(x.ja)))die(`profile.json の「${x.ja}」が index.html にありません。片方だけ直していませんか`);
  if(!enText.includes(flat(x.en)))die(`profile.json の "${x.en}" が index.html の data-en にありません。片方だけ直していませんか`);
}
for(const u of P.sameAs.filter(u=>!/instagram/.test(u)))if(!top.includes(`href="${u}"`))die(`profile.json の ${u} が index.html にありません`);

/* ---------- sitemap.xml ---------- */
const alt=p=>p.en?['ja','en','x-default'].map(l=>`\n    <xhtml:link rel="alternate" hreflang="${l}" href="${SITE}${l==='ja'?'':'/en'}${p.path}"/>`).join(''):'';
files['sitemap.xml']='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'+
  built.flatMap(p=>(p.en?['','/en']:['']).map(l=>`  <url>\n    <loc>${SITE}${l}${p.path}</loc>\n    <lastmod>${p.modified}</lastmod>${alt(p)}\n  </url>\n`)).join('')+'</urlset>\n';

/* ---------- llms.txt。AI の道具がサイトの中身をつかむための案内 ---------- */
const part=id=>{const i=top.indexOf(`id="${id}"`);return top.slice(i,top.indexOf('<div class="cat"',i))};
const papers=['pub-journal','pub-intl'].flatMap(id=>[...part(id).matchAll(/<div class="pub-item">([^]*?)<\/div><\/div>/g)].map(m=>{
  const g=c=>{const x=m[1].match(new RegExp(`<span class="${c}"[^>]*>(.*?)</span>`));return x?plain(x[1]).replace(/ ,/g,','):''};
  const link=m[1].match(/<a [^>]*href="(https:\/\/doi\.org[^"]*)"/), t=g('pub-title').replace(/^["“「]|["”」]$/g,'');
  return `- ${link?`[${t}](${link[1]})`:t}: ${g('pub-authors')}. ${g('pub-venue')}`;
}));
if(papers.length<5)die('論文の一覧を読み取れません');
const en0=files['en/index.html'];
files['llms.txt']=`# 小松尚平 / Shohei Komatsu

> ${meta(top,'description')}
>
> ${meta(en0,'description')}

- 肩書き: ${P.jobTitle.map(x=>x.ja).join('、')}
- Titles: ${P.jobTitle.map(x=>x.en).join('; ')}
- 受賞: ${P.award.map(x=>x.ja).join('、')}
- 取材、登壇、研究の相談: https://x.com/komanbe の DM
- 最終更新: ${built[0].modified}

## ページ / Pages

- [小松尚平（日本語）](${SITE}/): プロフィール、研究テーマ、研究業績、プロジェクト、経歴、受賞、委員、メディア
- [Shohei Komatsu (English)](${SITE}/en/): profile, research themes, achievements, projects, career, awards, committees and media
${built.slice(1).flatMap(p=>[p.html,...(p.en?[files['en'+p.path+'index.html']]:[])].map((h,i)=>`- [${plain(h.match(/<h1[^>]*>(.*?)<\/h1>/s)[1])}](${SITE}${i?'/en':''}${p.path}): ${meta(h,'description')}`)).join('\n')}

## 査読付きの論文 / Peer-reviewed papers

${papers.join('\n')}

## 外部のプロフィール / Profiles

${P.sameAs.map(u=>`- [${({'x.com':'X','www.linkedin.com':'LinkedIn','researchmap.jp':'researchmap','scholar.google.com':'Google Scholar','www.instagram.com':'Instagram','www.facebook.com':'Facebook','note.com':'note','www.threads.com':'Threads'})[new URL(u).host]}](${u})`).join('\n')}
`;
files['_tools/dates.json']=JSON.stringify(dates,null,1)+'\n';

/* ---------- 書き出す ---------- */
const changed=Object.entries(files).filter(([f,s])=>{const p=path.join(ROOT,f);return !fs.existsSync(p)||fs.readFileSync(p,'utf8')!==s});
if(check){console.log(changed.length?'つくり直しが要ります：'+changed.map(x=>x[0]).join('、'):'そろっています');process.exit(changed.length?1:0)}
for(const [f,s] of changed){const p=path.join(ROOT,f);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,s)}
console.log(changed.length?'書き直したファイル：'+changed.map(x=>x[0]).join('、'):'変わったファイルはありません');
