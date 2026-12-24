/* =====================================================================
   교육청 실제 양식 파서 (사업명세서 · 주요사업설명서)
   - 명세서: "02 - 01 - 01  세부사업  ○○" 머리 → "1. 사업명  금액  금액  금액" → 가/나/다·1)·가) 하위 항목
             (산출기초: 단가원×수량×횟수=금액(천원), 편성목: 210운영비·420건설비 등)
   - 설명서: "주요 경상/투자사업 설명서" 한 건씩 → 부서명·세부사업·사업명(+사업명세서 ○쪽)·예산안·산출기초
   - 설명서 한 건을 기준으로 명세서의 같은 사업을 찾아 대조한다 (모든 명세서 사업에 설명서가 있는 것은 아님)
   브라우저(window.BusanParser)와 Node(module.exports) 양쪽에서 동작.
   ===================================================================== */
(function(root){
  'use strict';
  const UF = {'원':1,'천원':1e3,'백만원':1e6};
  const LV2 = '가나다라마바사아자차카타파하거너더러머버서어저처커터퍼허고노도로모보소오조초코토포호';
  const toNum = s => { if(s==null) return null; const neg=/^\s*[△-]/.test(s); const v=parseFloat(String(s).replace(/[△,\-\s]/g,'')); return isNaN(v)?null:(neg?-v:v); };
  const fmt = n => (n==null||isNaN(n)) ? '-' : Math.round(n).toLocaleString('ko-KR');
  const sgn = n => n<0 ? '△'+fmt(-n) : fmt(n);
  const fk = k => sgn(k)+'천원';                       // 천원 단위 숫자 표시
  const normB = s => String(s||'').replace(/\(\s*가칭\s*\)|가칭/g,'').replace(/[\s·ㆍ・\.\(\)\[\]_\-,:：'"`‘’“”]/g,'').replace(/및/g,'').toLowerCase();
  function lev(a,b){ const m=a.length,n=b.length; if(!m) return n; if(!n) return m; let p=Array.from({length:n+1},(_,i)=>i);
    for(let i=1;i<=m;i++){ const c=[i]; for(let j=1;j<=n;j++) c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1)); p=c; } return p[n]; }
  const simB = (a,b) => { a=normB(a); b=normB(b); if(!a||!b) return 0; if(a===b) return 1;
    const base=1-lev(a,b)/Math.max(a.length,b.length);
    const inc=(a.includes(b)||b.includes(a)) ? Math.min(a.length,b.length)/Math.max(a.length,b.length)*0.5+0.45 : 0;
    return Math.max(base, inc); };
  const isUnitRatio = r => [1e3,1e-3,1e6,1e-6].find(x=>Math.abs(r/x-1)<0.002);
  const deptShort = s => {
    // 공동 소관(‘A과,/B청 C과’)이면 첫 부서로 본다
    const t=String(s||'').split(/[,，\/]/).map(x=>x.trim()).filter(Boolean).concat([''])[0].replace(/[\[\]]/g,' ').replace(/^\s*부산광역시(?:교육청)?\s*/,'').replace(/^(?:교육|기획|행정|안전)국\s*/,'').trim();
    let m=t.match(/^([가-힣A-Za-z0-9]+?교육지원청)\s*([가-힣]+과)?/); if(m) return m[2]?`${m[1]} ${m[2]}`:m[1];
    m=t.match(/([가-힣A-Za-z0-9]+(?:과|원|청|관|실|단|소|센터))(?:\s|$|\/)/); return m?m[1]:t; };
  /* 같은 부서인지: 짧은 이름끼리 같거나, 한쪽이 다른 쪽을 포함 (예: 북부교육지원청 ↔ 북부교육지원청 중등교육지원과) */
  const sameDept = (a,b) => { if(!a||!b) return false; const x=normB(deptShort(a)), y=normB(deptShort(b)), nx=normB(a), ny=normB(b);
    return x===y || ny.includes(x) || nx.includes(y); };

  /* ---------- 문서 머리(회계연도·예산구분) ---------- */
  function docInfo(files){
    const t = files.map(f=>f.pages.slice(0,3).flat().join(' ')).join(' ').replace(/\s+/g,' ');
    const y = (t.match(/(\d{4})\s*년도/)||[])[1] || '';
    const supp = /추가경정|추\s*경/.test(t);
    const nm = t.match(/(\d)\s*차\s*추경|제\s*(\d)\s*회\s*추가경정|추가경정예산안\s*(\d)/);
    const n = nm ? (nm[1]||nm[2]||nm[3]) : '';
    return {year:y, supp, round:n, label: y ? `${y}년도 ${supp?(n?`제${n}회 `:'')+'추경예산':'본예산'}` : ''};
  }
  /* 파일 한 개가 사업명세서('spec')인지 주요사업설명서('desc')인지 — 어느 칸에 올렸든 내용으로 판별 */
  function sniff(file){
    const t=file.pages.flat().join('\n');
    const sp=(t.match(/\d{2}\s*-\s*\d{2}\s*-\s*\d{2}\s+세부사업\s+\S/g)||[]).length;
    const de=(t.match(/주요\s*(?:경상|투자)\s*사업\s*설명서/g)||[]).length;
    return sp||de ? (de>sp?'desc':'spec') : null;
  }
  function detect(specFiles, descFiles){
    return specFiles.length>0 && descFiles.length>0 && specFiles.every(f=>sniff(f)==='spec') && descFiles.every(f=>sniff(f)==='desc');
  }

  /* ---------- 명세서 ---------- */
  const SPEC_HEADER = /^(예산|전년도|기\s*정|예산액|산출기초\s+금액|사업내역\s+(목\s+)?(증\s*감|합계)|\d\s*차\s*추경예산|\(단위\s*:\s*천원\))$/;
  const CALC_RE = /(△?[\d,]+(?:\.\d+)?)원\s*((?:[×xX]\s*[\d,.]+\s*[^×xX=\d\s]*\s*)*)=\s*(△?[\d,]+)\s*$/;
  const MOK_RE = /(?:^|\s)([1-9]\d{2})([가-힣]{2,})(?=\s|$)/g;
  function entryName(t){
    let s = t.replace(/^(\(\d+\)|\d+\)|[가-힣]\)|\d+\.|[가-힣][.\s])\s*/,'');
    s = s.split(/\s{2,}|(?:^|\s)[1-9]\d{2}[가-힣]{2,}|△?[\d,]+원|\s△?[\d,]+\s*$/)[0] || '';
    return s.replace(/\s*\[?\s*(?:특교|비법정)\s*\]?\s*\.?\s*(?:\[\s*\]?)?\s*$/,'').replace(/\[[^\]]*\]?/g,'').replace(/[.\s]+$/,'').trim();
  }
  /* 재원 표시: 명세서 줄의 [특교]·[비법정], 설명서 금액 뒤의 (특교 20,000, 자체 26,400) */
  const tagOf = t => (t.match(/\[\s*(특교|비법정)\s*\]/)||t.match(/(특교|비법정)\s*\.?\s*\[\s*\]/)||[])[1]||'';
  function parseFund(txt, total){
    const f={}; for(const m of txt.matchAll(/(?<![가-힣])(특교|비법정|자체)\s*[:：]?\s*(△?\d[\d,]*)/g)) f[m[1]]=toNum(m[2]);
    if(!Object.keys(f).length){ const m=txt.match(/^\s*(특교|비법정|자체)\s*(?:,|$)/); if(m) f[m[1]]=total; }
    return Object.keys(f).length ? f : null;
  }
  const normI = s => normB(String(s||'').replace(/특교|성립전|\[|\]/g,''));
  /* vals 중 일부의 합이 target(±1)이 되는지 */
  function subsetHit(vals, target){
    let sums=new Set([0]);
    for(const v of vals.slice(0,18)){ const nx=new Set(sums); sums.forEach(s=>nx.add(s+v)); sums=nx; if(sums.size>20000) break; }
    for(const s of sums) if(s!==0 && Math.abs(s-target)<=1) return true;
    return false;
  }
  /* 계속비사업 조서: "… 사업명  총액 … 당해연도예산액  다음해  그다음해" 행에서 당해연도 예산액(뒤에서 세 번째 숫자) */
  function joseoRow(pg, name){
    const key=normB(name).slice(0,8);
    for(let i=0;i<pg.lines.length;i++){
      if(!normB(pg.lines[i]).includes(key)) continue;
      for(let j=i;j<=Math.min(i+1,pg.lines.length-1);j++){
        const m=pg.lines[j].match(/((?:\s+△?[\d,]+){8,})\s*$/);
        if(m){ const nums=m[1].trim().split(/\s+/); const raw=nums[nums.length-3];
          return {raw, amount:toNum(raw), lines:pg.lines.slice(i,j+1), hit:j-i}; }
      }
    }
    return null;
  }
  function parseSpec(files){
    const recs=[], pagesSeen=new Set(), joseo=new Map();
    files.forEach((f,fi)=>{
      let ctx={seb:'',code:'',policy:'',unit:''}, cur=null, pending=null, lv2=null, lastPP=null;
      f.pages.forEach((lines,pi)=>{
        const nonEmpty = lines.map((l,i)=>[l.trim(),i]).filter(x=>x[0]);
        const lastL = nonEmpty[nonEmpty.length-1];
        const pp = lastL && /^\d{1,4}$/.test(lastL[0]) ? +lastL[0] : null;
        if(pp) pagesSeen.add(pp);
        // 부서별 발췌본처럼 쪽이 건너뛰면, 새 쪽의 이어지는 줄은 앞 사업이 아니라 빠진 다른 사업의 것이다
        if(pp && lastPP && pp>lastPP+1){ cur=null; pending=null; lv2=null; }
        if(pp) lastPP=pp;
        if(pp && nonEmpty.slice(0,3).some(x=>/계속비\s*사업\s*조서/.test(x[0]))) joseo.set(pp,{file:fi, fileName:f.name, page:pi+1, printed:pp, lines:nonEmpty.map(x=>x[0])});
        lines.forEach((raw,li)=>{
          const t=raw.trim(); if(!t) return;
          if(pp && lastL && li===lastL[1]) return;
          let m;
          if((m=t.match(/^(\d{2})\s*-\s*(\d{2})\s*-\s*(\d{2})\s+세부사업\s+(.+)$/))){ ctx={...ctx, code:`${m[1]}-${m[2]}-${m[3]}`, seb:m[4].trim()}; cur=null; return; }
          if((m=t.match(/\(정책사업\s*(.+?)\)\s*\(단위사업\s*(.+?)\)/))){ ctx.policy=m[1].trim(); ctx.unit=m[2].trim(); return; }
          if((m=t.match(/^\(정책\)\s*(.+?)\s*\(단위\)\s*(.+?)\s*\(세부\)\s*(.+?)\s*(?:\(단위\s*:.*)?$/))){
            ctx.policy=m[1].trim(); ctx.unit=m[2].trim(); if(m[3].trim()!==ctx.seb) cur=null; ctx.seb=m[3].trim(); return; }
          if(!ctx.seb || SPEC_HEADER.test(t)) return;
          if((m=t.match(/^(\d{1,3})\.\s*(.+?)\s+(△?[\d,]+)\s+(△?[\d,]+)\s+(△?[\d,]+)$/)) && /[가-힣A-Za-z]/.test(m[2])){
            cur={kind:'spec', file:fi, fileName:f.name, page:pi+1, printed:pp, printedEnd:pp, no:+m[1], name:m[2].trim(),
              seb:ctx.seb, code:ctx.code, policy:ctx.policy, unit:ctx.unit, dept:'', mok:'',
              a:[toNum(m[3]),toNum(m[4]),toNum(m[5])], raws:[m[3],m[4],m[5]], lines:[], linePages:[], entries:[], lv2:[], calc:[], segs:[], f:{name:0}};
            cur.amount={won:cur.a[0]*1000, rawNum:m[3], unit:'천원', line:0};
            recs.push(cur); pending=null; lv2=null;
          }
          if(!cur) return;
          const idx=cur.lines.push(t)-1; cur.linePages.push(pi+1); if(pp) cur.printedEnd=pp;
          if(idx===0) return;
          if((m=t.match(/^\[([^\]]+)\]\s+(△?[\d,]+)/))){ if(!cur.dept) cur.dept=m[1].trim(); cur.segs.push({dept:m[1].trim(), amount:toNum(m[2]), raw:m[2], line:idx}); lv2=null; return; }
          const seg=cur.segs.length-1;
          for(const mm of t.matchAll(MOK_RE)){ const mk=mm[1]+mm[2]; if(lv2) lv2.moks.add(mm[1]); if(!cur.mok) cur.mok=mk; }
          const isLv2 = LV2.includes(t[0]) && /^[가-힣][.\s]/.test(t) && !/^[가-힣]\)/.test(t);
          const cm = t.match(CALC_RE);
          const endNum = (t.match(/(?:^|\s|=)(△?[\d,]+)\s*$/)||[])[1];
          let name = entryName(t);
          if(isLv2){ lv2={name, amount:null, line:idx, seg, moks:new Set()}; cur.lv2.push(lv2); for(const mm of t.matchAll(MOK_RE)) lv2.moks.add(mm[1]); }
          if(cm){
            const price=toNum(cm[1]), factors=[...cm[2].matchAll(/[×xX]\s*([\d,.]+)\s*([^×xX=\d\s]*)/g)].map(x=>({n:toNum(x[1]), u:x[2]}));
            const computed=factors.reduce((a,x)=>a*x.n*(/^%/.test(x.u)?0.01:1), price)/1000, stated=toNum(cm[3]);
            cur.calc.push({name:name||(pending&&pending.name)||'', price, factors, computed, stated, totalRaw:cm[3], line:idx, seg, text:t});
          }
          if(endNum!=null && /\d/.test(endNum)){
            const nm = name && !/^[\d,△]+원?/.test(name) ? name : (pending ? pending.name : '');
            if(nm){ cur.entries.push({name:nm, amount:toNum(endNum), raw:endNum, line:idx, seg, tag:tagOf(t)||(nm!==name&&pending&&pending.tag)||''}); }
            if(isLv2 || (lv2 && pending && pending===lv2.__p)) { if(lv2 && lv2.amount==null) lv2.amount=toNum(endNum); }
            pending=null;
          } else if(name){ pending={name, tag:tagOf(t)}; if(isLv2) lv2.__p=pending; }
        });
      });
    });
    return {recs, pagesSeen, joseo};
  }

  /* ---------- 설명서 ---------- */
  function parseDesc(files){
    const recs=[];
    files.forEach((f,fi)=>{
      let cur=null, inCalc=false, lastLvl=1, open=null; // open: 재원 괄호가 다음 줄로 이어지는 항목
      f.pages.forEach((lines,pi)=>{
        let pp=null; lines.forEach(l=>{ const m=l.trim().match(/^-\s*(\d{1,4})\s*-$/); if(m) pp=+m[1]; });
        lines.forEach(raw=>{
          const t=raw.trim(); if(!t || /^-\s*\d{1,4}\s*-$/.test(t)) return;
          let m;
          if((m=t.match(/주요\s*(경상|투자)\s*사업\s*설명서/))){
            cur={kind:'desc', inv:m[1]==='투자', file:fi, fileName:f.name, page:pi+1, printed:pp, lines:[], linePages:[], items:[], f:{}, name:'', dept:'', seb:'', specPage:null, amount:null};
            recs.push(cur); inCalc=false; lastLvl=1;
          }
          if(!cur) return;
          const li=cur.lines.push(t)-1; cur.linePages.push(pi+1);
          if(!cur.printed && pp) cur.printed=pp;
          if(!cur.dept && (m=t.match(/부\s*서\s*명\s*(.+?)\s+담\s*당\s*자/))){ cur.dept=m[1].trim(); cur.f.dept=li; return; }
          if(!cur.seb && (m=t.match(/^세부사업\s+(.+?)(?:\s{2,}.*)?$/))){ cur.seb=m[1].trim(); cur.f.seb=li; return; }
          if(!cur.name && (m=t.match(/사\s*업\s*명\s*(.+?)\s*사업명세서\s*(\d+)\s*쪽/))){ cur.name=m[1].trim(); cur.specPage=+m[2]; cur.f.name=li; return; }
          if(!cur.amount && (m=t.match(/예\s*산\s*[안액]\s*[:：]\s*(△?[\d,]+)\s*(백만원|천원|원)/))){
            cur.amount={won:toNum(m[1])*UF[m[2]], k:toNum(m[1])*UF[m[2]]/1000, rawNum:m[1], unit:m[2], line:li}; return; }
          if(/^[○-]\s*산출\s*(기초|근거)/.test(t)){ inCalc=true; return; }
          if(inCalc && (/^[○□【]/.test(t))){ inCalc=false; }
          if(!inCalc){ open=null; return; }
          if(open){ const o=open; open=null;
            const rest = o.txt==null ? (t.match(/^\(([^()]*)\)/)||[])[1] : (t.match(/^([^()]*)\)/)||[])[1];
            if(rest!=null) o.it.fund=parseFund((o.txt==null?'':o.txt+' ')+rest, o.it.amount); }
          const nItems=cur.items.length;
          let lvl = /^-/.test(t)?1 : /^[·•]/.test(t)?2 : /^[▹▸►>]/.test(t)?3 : 0;
          if(lvl===0) lvl=lastLvl; else lastLvl=lvl;
          const clean = t.replace(/^[-·•▹▸►>\s]+/,'').replace(/\([^)]*\)/g,'');
          for(const mm of clean.matchAll(/([^,:：]*?)\s*[:：]?\s*(△?[\d,]+)\s*천원/g)){
            const name=mm[1].replace(/^[\s,]+|[\s,]+$/g,'');
            if(!name || /^(특교|자체|비법정|국고)/.test(name)) continue;
            cur.items.push({lvl, name, amount:toNum(mm[2]), raw:mm[2], line:li});
          }
          if(cur.items.length>nItems){ const e=cur.items[cur.items.length-1], at=t.lastIndexOf(e.raw), tail=t.slice(at+e.raw.length).replace(/^\s*천원\s*/,''), p=tail.match(/^\(([^()]*)(\)?)/);
            if(p && p[2]) e.fund=parseFund(p[1], e.amount); else if(p) open={it:e, txt:p[1]}; else if(!tail) open={it:e, txt:null}; }
        });
      });
    });
    return recs.filter(r=>r.name);
  }
  /* 설명서 산출기초 안의 합계 점검 (상위 = 하위 합) */
  function descSumProblems(d){
    const probs=[], marks=[]; const it=d.items; if(!it.length) return {probs,marks};
    const minL=Math.min(...it.map(x=>x.lvl));
    const top=it.filter(x=>x.lvl===minL);
    if(d.amount){
      const sum=top.reduce((a,x)=>a+x.amount,0), diff=sum-d.amount.k;
      if(Math.abs(diff)>1 && !isUnitRatio(d.amount.k/(sum||1))){
        // 쪽이 넘어가며 같은 줄이 두 번 인쇄된 경우를 알려 준다
        const dup = top.find((x,i)=>Math.abs(x.amount-diff)<=1 && top.some((y,j)=>j!==i && normB(y.name)===normB(x.name) && Math.abs(y.amount-x.amount)<=1));
        if(dup){ probs.push(`‘${dup.name}’ ${fk(dup.amount)}이 두 번 기재되어 산출기초 합계(${fk(sum)})가 예산안(${fk(d.amount.k)})보다 큼 — 중복 줄 삭제 필요`);
          top.filter(y=>normB(y.name)===normB(dup.name)).forEach(y=>marks.push({line:y.line, term:y.raw})); }
        else { probs.push(`산출기초 합계 ${fk(sum)} ≠ 예산안 ${fk(d.amount.k)}`); marks.push({line:d.amount.line, term:d.amount.rawNum}); }
      }
    }
    it.forEach((p,i)=>{
      const kids=[]; for(let j=i+1;j<it.length && it[j].lvl>p.lvl;j++) if(it[j].lvl===p.lvl+1) kids.push(it[j]);
      if(kids.length>=2){ const s=kids.reduce((a,x)=>a+x.amount,0);
        if(Math.abs(s-p.amount)>1){ probs.push(`‘${p.name}’ ${fk(p.amount)} ≠ 세부 항목 합 ${fk(s)}`); marks.push({line:p.line, term:p.raw}); } }
    });
    return {probs, marks};
  }

  /* ---------- 매칭 · 검증 ---------- */
  function run(specFiles, descFiles){
    const sInfo=docInfo(specFiles), dInfo=docInfo(descFiles);
    const {recs:specs, pagesSeen, joseo} = parseSpec(specFiles);
    const descs = parseDesc(descFiles);
    const items=[];
    /* 부서별 발췌본인지: 한 부서가 명세서 사업의 40% 이상에 나오면 그 부서용 발췌본으로 본다 */
    const dc={}; specs.forEach(x=>new Set([x.dept,...x.segs.map(g=>g.dept)].filter(Boolean)).forEach(k=>dc[k]=(dc[k]||0)+1));
    const top=Object.entries(dc).sort((a,b)=>b[1]-a[1])[0];
    const mainDept = top && specs.length>=5 && top[1]>=specs.length*0.4 ? top[0] : '';
    descs.forEach((d,di)=>{
      let s=null, pageOff=false;
      /* 투자사업: 설명서가 가리키는 쪽이 '계속비사업 조서'면 조서의 당해연도 예산액과 비교 */
      const jp = joseo.get(d.specPage);
      if(jp){
        const row=joseoRow(jp, d.name);
        if(row){
          s={kind:'spec', joseo:true, file:jp.file, fileName:jp.fileName, page:jp.page, printed:jp.printed, printedEnd:jp.printed, name:d.name,
             seb:'', code:'', policy:'', unit:'', dept:'', mok:'', a:[row.amount,null,null], raws:[row.raw], lines:row.lines, linePages:row.lines.map(()=>jp.page),
             entries:[], lv2:[], calc:[], segs:[], f:{name:0}, amount:{won:row.amount*1000, rawNum:row.raw, unit:'천원', line:row.hit}};
        }
        const it={idx:di, spec:s, desc:d, name:d.name, code:'', dept:deptShort(d.dept||'미상'), policy:d.seb||'-', key:`${normB(d.name)}|${d.specPage||''}|투자`, issues:[], note:s?`계속비사업 조서의 ${sInfo.year?sInfo.year+'년':'당해연도'} 예산액과 비교`:''};
        items.push(it); return;
      }
      const onPage = specs.filter(x=>x.printed!=null && d.specPage>=x.printed && d.specPage<=x.printedEnd);
      let best=null, bv=0; onPage.forEach(x=>{ const v=simB(x.name,d.name); if(v>bv){bv=v;best=x;} });
      // 그 쪽이 명세서에 실제로 있을 때만 쪽 범위 매칭(이름 유사도 0.5)을 쓴다
      if(best && (bv>=0.85 || (bv>=0.5 && pagesSeen.has(d.specPage)))) s=best;
      else { let gb=null, gv=0; specs.forEach(x=>{ const v=simB(x.name,d.name); if(v>gv){gv=v;gb=x;} }); if(gb && gv>=0.85){ s=gb; pageOff=true; } }
      const it={idx:di, spec:s, desc:d, name:d.name, code:s?s.code:'', dept:deptShort(d.dept||(s&&s.dept)||'미상'), policy:(s&&s.policy)||d.seb||'-',
        key:`${normB(d.name)}|${d.specPage||''}|${d.inv?'투자':'경상'}`, issues:[], note:''};
      if(!s && !pagesSeen.has(d.specPage)){ it.status='skip'; it.note=`명세서 ${d.specPage}쪽이 올린 명세서 파일에 없어 비교에서 제외 (다른 권의 명세서 필요)`; }
      else if(mainDept && d.dept && !sameDept(mainDept,d.dept) && (!s || (s.segs.length && !s.segs.some(g=>sameDept(g.dept,d.dept)) && Math.abs(s.segs.reduce((a,g)=>a+g.amount,0)-s.a[0])>1))){
        it.status='skip'; it.note=`올린 명세서가 ‘${deptShort(mainDept)}’ 발췌본이라 ‘${deptShort(d.dept)}’ 몫이 실려 있지 않아 비교에서 제외`; }
      it.pageOff=pageOff;
      items.push(it);
    });
    // 같은 명세서 사업을 가리키는 설명서(경상+투자 등) 묶음
    const bySpec=new Map(); items.forEach(it=>{ if(it.spec){ if(!bySpec.has(it.spec)) bySpec.set(it.spec,[]); bySpec.get(it.spec).push(it); } });
    items.forEach(it=>validate(it, bySpec));
    return {items, specCount:specs.length, descCount:descs.length, sInfo, dInfo, specs, mainDept:mainDept?deptShort(mainDept):''};
  }
  function validate(it, bySpec){
    if(it.status==='skip') return it;
    const s=it.spec, d=it.desc;
    const add=(type,sev,o)=>it.issues.push({id:`${it.key}|${type}|${o.title}`, item:it, type, sev, marks:{spec:[],desc:[]}, diffWon:null, ...o});
    if(!s){
      add('TEXT','severe',{title:'명세서에서 해당 사업을 찾지 못함', specText:`(${d.specPage}쪽에 없음)`, descText:d.name,
        reason:`설명서가 가리키는 명세서 ${d.specPage}쪽에서 같은 이름의 사업을 찾지 못했습니다 — 사업명 변경·누락 또는 쪽 번호 확인 필요`,
        marks:{spec:[],desc:[{line:d.f.name,term:d.name}]}});
      return fin(it);
    }
    /* 4) 사업명 · 세부사업 · 부서 · 쪽 번호 */
    if(normB(s.name)!==normB(d.name)){
      add('TEXT','warn',{title:'사업명 표기 상이', specText:s.name, descText:d.name, reason:`명세서 ‘${s.name}’ ↔ 설명서 ‘${d.name}’`,
        marks:{spec:[{line:0,term:s.name}], desc:[{line:d.f.name,term:d.name}]}});
    }
    if(s.joseo){
      if(d.amount && Math.abs(s.a[0]-d.amount.k)>1)
        add('AMOUNT','severe',{title:'예산액 불일치(계속비 조서)', specText:`조서 당해연도 ${fk(s.a[0])}`, descText:`설명서 ${fk(d.amount.k)}`,
          reason:`차액 ${fk(d.amount.k-s.a[0])} — 명세서 ${s.printed}쪽 계속비사업 조서의 당해연도 예산액과 설명서 예산안이 다릅니다 (부서 분담분인지 확인)`,
          diffWon:Math.abs(d.amount.k-s.a[0])*1000, marks:{spec:[{line:s.amount.line,term:s.raws[0]}], desc:[{line:d.amount.line,term:d.amount.rawNum}]}});
      const ds=descSumProblems(d);
      if(ds.probs.length) add('CALC','severe',{title:'설명서 산출기초 합계 오류', specText:'-', descText:`${ds.probs.length}건 합계 불일치`, reason:'[설명서] '+ds.probs.join(' / '), marks:{spec:[], desc:ds.marks}});
      return fin(it);
    }
    /* 한 사업을 여러 부서가 나눠 가진 경우: 설명서 부서의 몫만 비교 */
    // 부서 몫이 여럿이거나, 발췌본이라 몫 합계가 사업 총액과 다르면 이 부서 몫과 비교
    const segPart = s.segs.length>1 || (s.segs.length===1 && Math.abs(s.segs[0].amount-s.a[0])>1);
    const segIdx = segPart ? s.segs.findIndex(g=>sameDept(g.dept,d.dept)) : -1;
    const inSeg = x => segIdx<0 || x.seg===segIdx;
    if(segIdx>=0) it.segNote=`명세서 사업(${fk(s.a[0])}) 중 ${deptShort(s.segs[segIdx].dept)} 몫 ${fk(s.segs[segIdx].amount)}과 비교`;
    if(d.seb && s.seb && !d.seb.split(/[,，]/).some(x=>normB(x)===normB(s.seb))){
      add('TEXT','severe',{title:'세부사업 불일치', specText:`세부사업 ${s.seb} (${s.code})`, descText:`세부사업 ${d.seb}`, reason:'두 문서의 세부사업명이 다릅니다 — 사업 분류 확인 필요',
        marks:{spec:[], desc:[{line:d.f.seb,term:d.seb}]}});
    }
    if(d.dept && s.dept && !sameDept(s.dept,d.dept) && !s.segs.some(g=>sameDept(g.dept,d.dept))){
      add('TEXT','warn',{title:'소관부서 상이', specText:s.dept, descText:d.dept, reason:'명세서와 설명서의 소관부서가 다릅니다',
        marks:{spec:[{line:(s.lines.findIndex(l=>l.startsWith('[')))||1}], desc:[{line:d.f.dept,term:d.dept}]}});
    }
    if(it.pageOff){
      add('TEXT','warn',{title:'명세서 쪽 번호 불일치', specText:`실제 ${s.printed}${s.printedEnd!==s.printed?'~'+s.printedEnd:''}쪽`, descText:`사업명세서 ${d.specPage}쪽`,
        reason:`설명서에 적힌 쪽(${d.specPage}쪽)과 명세서의 실제 위치(${s.printed}쪽)가 다릅니다`, marks:{spec:[{line:0}], desc:[{line:d.f.name,term:String(d.specPage)}]}});
    }
    /* 1)·2) 예산액 */
    if(!d.amount) add('AMOUNT','warn',{title:'설명서 예산안 금액 미확인', specText:`예산액 ${fk(s.a[0])}`, descText:'(예산안 줄 없음)',
      reason:'설명서에서 ‘○ 예 산 안: …천원’ 줄을 찾지 못해 금액을 대조하지 못했습니다 (학교별 표 형식 등) — 직접 확인 필요',
      marks:{spec:[{line:0,term:s.raws[0]}], desc:[{line:d.f.name||0}]}});
    if(d.amount){
      const A=segIdx>=0 ? s.segs[segIdx].amount : s.a[0], D=d.amount.k, group=bySpec.get(s)||[it];
      const groupSum=group.reduce((a,g)=>a+(g.desc.amount?g.desc.amount.k:0),0);
      const L2=s.lv2.filter(inSeg);
      const lv2amts=L2.map(x=>x.amount).filter(x=>x!=null);
      const cap=L2.filter(x=>[...x.moks].some(c=>c[0]==='4')).reduce((a,x)=>a+(x.amount||0),0);
      const cur=L2.filter(x=>x.moks.size && ![...x.moks].some(c=>c[0]==='4')).reduce((a,x)=>a+(x.amount||0),0);
      const near=(x,y)=>Math.abs(x-y)<=1;
      if(near(A,D)) { if(it.segNote) it.note=it.segNote; }
      else if(group.length>1 && near(groupSum,A)) it.note=`명세서 사업 1건을 설명서 ${group.length}건(경상·투자)으로 나누어 설명 — 합계 일치`;
      else if(lv2amts.some(x=>near(x,D)) || (cap && near(cur,D)) || (cap && near(cap,D))){
        const part = L2.find(x=>near(x.amount,D));
        it.note=`설명서 예산안은 명세서 사업(${fk(A)}) 중 ${part?`‘${part.name}’`:(near(cur,D)?'경상분':'자본분')} 금액과 일치`;
      }
      else {
        const r=D/A, u=A?isUnitRatio(r):null;
        const sg=segIdx>=0?s.segs[segIdx]:null;
        const mk={spec:[sg?{line:sg.line,term:sg.raw}:{line:0,term:s.raws[0]}], desc:[{line:d.amount.line,term:d.amount.rawNum}]};
        if(u) add('UNIT','warn',{title:'금액 단위 혼용', specText:`예산액 ${sg?sg.raw:s.raws[0]}천원`, descText:`예산안 ${d.amount.rawNum}${d.amount.unit}`,
          reason:`설명서 금액이 ${u>=1?fmt(u)+'배':'1/'+fmt(1/u)} — 원·천원·백만원 단위 혼용 추정`, marks:mk});
        else add('AMOUNT','severe',{title:'예산액 불일치', specText:`명세서 ${fk(A)}`, descText:`설명서 ${fk(D)}`,
          reason:`차액 ${fk(D-A)} (설명서 − 명세서)`, diffWon:Math.abs(D-A)*1000, marks:mk});
      }
    }
    /* 3) 산출기초 계산 (명세서: 단가×수량=금액, 설명서: 상위=하위 합) */
    const sp=[], sm=[]; let sdiff=0;
    s.calc.filter(inSeg).forEach(c=>{ if(c.stated!=null && Math.abs(c.computed-c.stated)>1){
      sp.push(`${c.name||'산출'}: ${[fmt(c.price)+'원',...c.factors.map(f=>fmt(f.n)+f.u)].join('×')} = ${fk(c.computed)}인데 ${fk(c.stated)}로 표기`);
      sm.push({line:c.line, term:c.totalRaw}); sdiff=Math.max(sdiff,Math.abs(c.computed-c.stated)*1000); }});
    if(sp.length) add('CALC','severe',{title:'명세서 산출기초 계산 오류', specText:`${sp.length}개 항목 계산 불일치`, descText:'-', reason:'[명세서] '+sp.join(' / '), diffWon:sdiff, marks:{spec:sm, desc:[]}});
    const ds=descSumProblems(d);
    if(ds.probs.length) add('CALC','severe',{title:'설명서 산출기초 합계 오류', specText:'-', descText:`${ds.probs.length}건 합계 불일치`, reason:'[설명서] '+ds.probs.join(' / '), marks:{spec:[], desc:ds.marks}});
    /* 산출기초 항목별 금액 대조 (이름이 거의 같은 항목끼리) */
    const xp=[], xm={spec:[],desc:[]};
    const SE=s.entries.filter(inSeg);
    const simI=(a,b)=>simB(normI(a),normI(b));
    // 여러 하위사업에 공통으로 쓰이는 일반 경비명은 어느 항목끼리 맞춰야 할지 알 수 없어 대조하지 않는다
    const GENERIC=/^(업무협의회|협의회|강사수당|강사료|자료제작|교재제작|심의수당|관외여비|관내여비|국내여비|여비|운영비|행사운영|회의비|수당|사무용품|홍보|홍보비|원고료|자문료|위원수당|소모품|임차료|인쇄비|다과비)$/;
    const dCount={}; d.items.forEach(e=>{ const k=normI(e.name); dCount[k]=(dCount[k]||0)+1; });
    const minL=d.items.length?Math.min(...d.items.map(x=>x.lvl)):0, dTop=d.items.filter(x=>x.lvl===minL).reduce((a,x)=>a+x.amount,0);
    const segAmt = segIdx>=0 ? s.segs[segIdx].amount : s.a[0];
    const totalOk = d.items.length>0 && Math.abs(dTop-segAmt)<=1;   // 설명서 산출기초 합계 = 명세서 사업(부서 몫) 예산
    const regroup=[], fundOk=[];
    d.items.forEach(e=>{
      const k=normI(e.name);
      if(GENERIC.test(k) || k.length<=3 || dCount[k]>1) return;
      const c=SE.filter(x=>simI(x.name,e.name)>=0.9);
      if(!c.length) return;
      // 재원별(특교·자체)로 나뉜 줄, 공립·사립 등 하위 줄의 합으로도 맞으면 일치로 본다
      const pool=SE.filter(x=>simI(x.name,e.name)>=0.75).map(x=>x.amount);
      if(!c.some(x=>Math.abs(x.amount-e.amount)<=1) && !subsetHit(pool, e.amount)){
        // 명세서 줄이 [특교]·[비법정]이면 설명서의 전체 금액이 아니라 같은 재원의 금액과 비교
        let fundBad=null;
        const tg=c.filter(x=>x.tag && e.fund && e.fund[x.tag]!=null);
        if(tg.length){
          const tags=[...new Set(tg.map(x=>x.tag))], of=k=>tg.filter(x=>x.tag===k), rest=c.filter(x=>!x.tag), restAmt=e.amount-tags.reduce((a,k)=>a+e.fund[k],0);
          const hit=(xs,v)=>xs.some(x=>Math.abs(x.amount-v)<=1)||subsetHit(xs.map(x=>x.amount),v);
          const bad=tags.filter(k=>!hit(of(k), e.fund[k]));
          if(!bad.length && (!rest.length || hit(rest, restAmt))){
            fundOk.push(`‘${e.name}’ ${tags.map(k=>k+' '+fk(e.fund[k])).join('·')}${!rest.length&&restAmt>1?` (그 밖의 재원 ${fk(restAmt)}은 명세서에서 같은 이름의 줄을 찾지 못함)`:''}`); return; }
          fundBad = !bad.length ? null : ()=>{
            xp.push(bad.map(k=>`‘${e.name}’ ${k} 금액 설명서 ${fk(e.fund[k])} ↔ 명세서 [${k}] ${of(k).map(x=>fk(x.amount)).join('·')}`).join(' / '));
            xm.desc.push({line:e.line, term:e.raw}); bad.forEach(k=>of(k).forEach(x=>xm.spec.push({line:x.line, term:x.raw}))); };
        }
        // 묶음만 다른 경우: 설명서 산출기초 합계가 사업 예산과 같고, 차액이 명세서의 다른 줄(들) 금액으로 설명되면 정상
        //   예) 명세서 ‘활성화’ 575,500 = 설명서 ‘활성화’ 165,300 + 명세서 하위 ‘시도분담금’ 410,200 (설명서는 시도분담금을 따로 묶음)
        const rg = totalOk && c.map(x=>{ const gap=Math.abs(x.amount-e.amount);
            const cand=SE.filter(y=>y!==x && y.amount>0 && y.amount<=gap+1).map(y=>y.amount).sort((p,q)=>q-p).slice(0,18);
            const one=SE.find(y=>y!==x && Math.abs(y.amount-gap)<=1); return one ? {x,gap,part:one.name} : subsetHit(cand,gap) ? {x,gap} : null; }).find(Boolean);
        if(rg){ regroup.push(`‘${e.name}’ 설명서 ${fk(e.amount)} ↔ 명세서 ${fk(rg.x.amount)} — 차이 ${fk(rg.gap)}은 명세서의 ${rg.part?`‘${rg.part}’ 줄`:'다른 줄들'} 금액`); return; }
        if(fundBad){ fundBad(); return; }
        xp.push(`‘${e.name}’ 설명서 ${fk(e.amount)} ↔ 명세서 ${c.map(x=>fk(x.amount)).join('·')}`);
        xm.desc.push({line:e.line, term:e.raw}); c.forEach(x=>xm.spec.push({line:x.line, term:x.raw}));
      }
    });
    if(regroup.length) it.note=[it.note, `산출기초 항목 묶음이 명세서와 다르지만 합계(${fk(segAmt)})는 일치 — ${regroup.join(' / ')}`].filter(Boolean).join(' · ');
    if(fundOk.length) it.note=[it.note, `재원별 금액 일치 — ${fundOk.join(' / ')}`].filter(Boolean).join(' · ');
    if(xp.length) add('AMOUNT','warn',{title:'산출기초 항목 금액 확인 필요', specText:`${xp.length}개 항목`, descText:`${xp.length}개 항목`, reason:xp.join(' / '), marks:xm});
    return fin(it);
  }
  function fin(it){ if(it.status==='skip') return it; it.status = it.issues.some(i=>i.sev==='severe')?'severe' : it.issues.length?'warn':'ok'; return it; }

  const api={detect, sniff, run, docInfo, parseSpec, parseDesc, normB, simB};
  if(typeof module!=='undefined' && module.exports) module.exports=api; else root.BusanParser=api;
})(typeof window!=='undefined'?window:globalThis);
