// 샘플 원문 PDF 4개의 검증 결과를 samples/sample-result.json으로 미리 만들어 둔다 (첫 화면을 바로 띄우기 위함)
// 사용: node tools/build-sample.js <추출 텍스트 폴더>  — 폴더에는 사업명세서(2-1).txt 등 (===== PAGE n ===== 구분) 이 있어야 함
const fs=require('fs'), path=require('path'), crypto=require('crypto');
const P=require('../parser-busan.js');
const dir=process.argv[2], root=path.join(__dirname,'..');
const SPEC=['2027_사업명세서_2-1','2027_사업명세서_2-2'], DESC=['2027_주요사업설명서_2-1','2027_주요사업설명서_2-2'];
const txt=n=>path.join(dir, n.replace(/^2027_/,'').replace(/_(2-\d)$/,'($1)')+'.txt');
const load=n=>({name:n+'.pdf', pages:fs.readFileSync(txt(n),'utf8').split(/\n===== PAGE \d+ =====\n/).slice(1).map(p=>p.split('\n'))});
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const one=list=>{ const hs=list.map(n=>sha(fs.readFileSync(path.join(root,'samples',n+'.pdf'))).slice(0,32)); return hs.length===1?hs[0]:sha(hs.join('|')).slice(0,32); };
const res=P.run(SPEC.map(load), DESC.map(load));
const slim=r=>r&&{kind:r.kind, file:r.file, page:r.page, printed:r.printed, printedEnd:r.printedEnd, name:r.name, dept:r.dept, policy:r.policy, unit:r.unit, mok:r.mok,
  specPage:r.specPage, joseo:r.joseo||undefined, amount:r.amount, lines:r.lines, linePages:r.linePages};
const items=res.items.map(it=>{ const skip=it.status==='skip';
  const o={idx:it.idx, name:it.name, code:it.code, dept:it.dept, policy:it.policy, status:it.status, note:it.note||'', key:it.key,
    spec:slim(it.spec), desc:slim(it.desc),
    issues:it.issues.map(({item,...is})=>is)};
  if(skip && o.desc){ o.desc.lines=o.desc.lines.slice(0,8); o.desc.linePages=o.desc.linePages.slice(0,8); }
  return o; });
const sl=res.sInfo.label;
const out={version:1, key:one(SPEC)+'-'+one(DESC),
  meta:{label:`${sl} · ${res.mainDept?res.mainDept+' ':''}사업명세서 2권 × 주요사업설명서 2권 (샘플 원문)`, specName:SPEC.map(n=>n+'.pdf').join(', '), descName:DESC.map(n=>n+'.pdf').join(', '),
    specCount:res.specCount, descCount:res.descCount, busan:true, warn:''},
  pdfs:{spec:SPEC.map(n=>'samples/'+n+'.pdf'), desc:DESC.map(n=>'samples/'+n+'.pdf')}, items};
fs.writeFileSync(path.join(root,'samples','sample-result.json'), JSON.stringify(out));
const st={}; items.forEach(i=>st[i.status]=(st[i.status]||0)+1);
console.log('key', out.key, st, (fs.statSync(path.join(root,'samples','sample-result.json')).size/1024).toFixed(0)+'KB');
