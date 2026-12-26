(()=>{
 const line='输送皮带运行且无跑偏时允许给矿，在允许给矿、有给矿请求且给矿机无故障时启动给矿机，皮带跑偏或给矿机故障时报警。';
 const device=(id,name,type,pts)=>({id,name,type,station:'PLC1',points:pts.map(([id,name,io])=>({id,name,io,unit:''}))});
 const rule=(name,when,then,text)=>({name,when,then,text});
 const step=(inputs,expect,ticks=1)=>({ticks,inputs,expect});
 const normal={'Belt.Run':true,'Feed.Req':true};
 const test=(name,...steps)=>({name,station:'PLC1',req:[1],steps});
 window.OpenSamples.unshift({label:'给矿联锁',input:line,plan:{title:'选厂给矿联锁',process:'输送皮带提供给矿许可，给矿机根据请求和故障状态输出运行指令。任一异常点亮报警。',devices:[
 device('Belt','输送皮带','带式输送机',[['Run','皮带运行','DI'],['Drift','皮带跑偏','DI']]),
 device('Feed','给矿机','给料机',[['Req','给矿请求','DI'],['Fault','给矿机故障','DI'],['Ready','允许给矿','M'],['Start','给矿机启动','DO'],['Alarm','综合报警','DO']])],
 rules:[
 rule('给矿许可',[['Belt.Run','!Belt.Drift']],'Feed.Ready','皮带有运行反馈，且没有跑偏。'),
 rule('启动给矿机',[['Feed.Ready','Feed.Req','!Feed.Fault']],'Feed.Start','具备许可、收到请求且给矿机无故障时输出启动请求。'),
 rule('故障报警',[['Belt.Drift'],['Feed.Fault']],'Feed.Alarm','皮带跑偏或给矿机故障时报警。')],
 tests:[
 test('有请求但皮带未运行',step({'Feed.Req':true},{'Feed.Ready':false,'Feed.Start':false})),
 test('正常给矿',step(normal,{'Feed.Start':true,'Feed.Alarm':false})),
 test('运行中皮带跑偏',step(normal,{'Feed.Start':true},5),step({'Belt.Drift':true},{'Feed.Start':false,'Feed.Alarm':true})),
 test('给矿机故障',step(normal,{'Feed.Start':true},3),step({'Feed.Fault':true},{'Feed.Start':false,'Feed.Alarm':true})),
 test('撤销给矿请求',step(normal,{'Feed.Start':true},4),step({'Feed.Req':false},{'Feed.Start':false,'Feed.Alarm':false}))],
 automation:[],requirements:[{index:1,refs:['Belt.Run','Belt.Drift','Feed.Req','Feed.Fault','R1','R2','R3'],detail:'三段开关逻辑分别对应许可、给矿启动和报警。未设置保持，异常消失时若请求仍在，模拟启动信号会恢复。'}],questions:[]}});
})();

(()=>{const base={name:'故障补位',station:'PLC1',req:[5],steps:[
  {ticks:1,inputs:{'Group.Demand':true,'M1.OK':true,'M2.OK':true,'M3.OK':true},expect:{'M1.Req':true,'M2.Req':true}},
  {ticks:1,inputs:{'M1.OK':false},expect:{'M1.Req':false,'M3.Req':true}}
]};
const tests=[base,
  {name:'就绪确认',station:'PLC1',req:[4],steps:[
    {ticks:5,inputs:{'Feed.Ready':true},expect:{'Cell.Stable':false}},
    {ticks:1,inputs:{},expect:{'Cell.Stable':true}},
    {ticks:1,inputs:{'Feed.Ready':false},expect:{'Cell.After':true,'Cell.Stable':false}},
    {ticks:10,inputs:{},expect:{'Cell.After':false}}]},
  {name:'顺控中止',station:'PLC1',req:[1,3],steps:[
    {ticks:1,inputs:{'Cell.Start':true},expect:{'Feed.Enable':true}},
    {ticks:4,inputs:{'Cell.Start':false,'Feed.Ready':true},expect:{'Feed.Run':true}},
    {ticks:1,inputs:{'Cell.Fault':true},expect:{'Feed.Run':false,'Cell.Trip':true}}]},
  {name:'PID 许可与手动值',station:'PLC1',req:[6],steps:[
    {ticks:1,inputs:{'Loop.Manual':20.5},expect:{'Loop.Out':0}},
    {ticks:1,inputs:{'Loop.Enable':true},expect:{'Loop.Out':20.5}},
    {ticks:1,inputs:{'Loop.Auto':true},expect:{'Loop.Out':{min:20,max:21}}}]}];

window.OpenSamples.at(-1).plan.tests=tests;})();