import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';
import assert from 'node:assert/strict';
globalThis.window=globalThis;
for(const name of ['pack','g-logic','g-examples','lad-demo','lad-tool','lad-xml','lad-helpers','lad-compiler','lab-rows','lab-cases','lab-expect','lab-sample']){
  runInThisContext(readFileSync(new URL('../public/'+name+'.js',import.meta.url),'utf8'),{filename:name+'.js'})
}
let total=0;
for(const sample of OpenSamples){
  const plan=OpenLogic.normalize(sample.plan,sample.input);
  for(const station of MinePLC.prepare(plan).stations){
    const spec=MinePLC.compile(plan,station),cases=[...PLCExpect.run(spec,plan),...PLCChecks.run(spec,plan).cases];
    assert.equal(cases.length>0,true);
    for(const t of cases) assert.equal(t.pass,true,t.name+' '+t.actual);
    total+=cases.length;
    assert.ok(MinePLC.files(spec,plan)['lad/'+spec.fb.name+'.xml'].includes('ProgrammingLanguage>LAD'));
    console.log(sample.label,station,cases.length)
  }
}
assert.equal(total,37);console.log('37 项离线测试通过。尚需博途编译和仿真验证。')
