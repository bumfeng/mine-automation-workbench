(function(){
 const dev=(id,name,pts,type='逻辑组')=>({id,name,type,station:'PLC1',points:pts.map(([id,name,io,unit=''])=>({id,name,io,unit}))});
 const devices=[
 dev('Cell','试验单元',[['Start','启动','DI'],['Stop','停止','DI'],['Fault','故障','DI'],['Skip','跳过中间步','DI'],['Complete','周期完成','M'],['Trip','超时或故障','M'],['Stable','稳定状态','M'],['After','断开保持','M'],['Pulse','完成提示','M']]),
 dev('Feed','送料模块',[['Enable','准备请求','DO'],['Ready','就绪','DI'],['Run','送料请求','DO'],['Finish','送料完成','DI']],'离线模型'),
 dev('Group','模拟机组',[['Demand','需要供给','DI'],['Short','数量不足','M']]),
 ...[1,2,3].map(i=>dev('M'+i,i+' 号模拟设备',[['OK','可用','DI'],['Req','值班请求','DO']],'模拟单元')),
 dev('Loop','模拟调节回路',[['Enable','调节许可','DI'],['Auto','自动模式','DI'],['SP','给定','AI','%'],['PV','测量','AI','%'],['Manual','手动设定','AI','%'],['Out','调节输出','AO','%'],['Error','参数异常','M']],'归一化模型')
 ];
 const automation=[
 {kind:'sequence',name:'试验顺控',req:[1,2,3],start:'Cell.Start',stop:'Cell.Stop',fault:'Cell.Fault',done:'Cell.Complete',trip:'Cell.Trip',steps:[
   {name:'准备',outputs:['Feed.Enable'],advance:'Feed.Ready',holdMs:300,timeoutMs:3000,jumpIf:'Cell.Skip',jumpTo:3},
   {name:'送料',outputs:['Feed.Enable','Feed.Run'],advance:'Feed.Finish',holdMs:0,timeoutMs:5000},
   {name:'收尾',outputs:['Feed.Enable'],advance:'',holdMs:500,timeoutMs:0}]},
 {kind:'timer',name:'就绪确认',req:[4],mode:'TON',input:'Feed.Ready',out:'Cell.Stable',ms:500},
 {kind:'timer',name:'延时撤销',req:[4],mode:'TOF',input:'Cell.Stable',out:'Cell.After',ms:1000},
 {kind:'timer',name:'完成提示',req:[4],mode:'TP',input:'Cell.Complete',out:'Cell.Pulse',ms:800},
 {kind:'rotation',name:'三台轮值',req:[5],demand:'Group.Demand',units:[1,2,3].map(i=>({available:'M'+i+'.OK',out:'M'+i+'.Req'})),duty:2,switchMs:5000,shortage:'Group.Short'},
 {kind:'pid',name:'模拟调节',req:[6],enable:'Loop.Enable',auto:'Loop.Auto',sp:'Loop.SP',pv:'Loop.PV',manual:'Loop.Manual',out:'Loop.Out',error:'Loop.Error',kp:1,ki:0.15,kd:0.02,sampleMs:100,min:0,max:100,invert:false}
 ];
 const lines=[
 ['PLC1 离线试验，启动沿进入准备，就绪连续 300 毫秒后送料，3 秒超时，跳步信号有效时直接收尾',['Feed.Enable','Feed.Ready','Cell.Skip'],'第一步确认反馈，满足后按跳步信号分支。'],
 ['送料期间保持准备，等完成信号，5 秒超时，收尾只保留准备 500 毫秒',['Feed.Run','Feed.Finish','Cell.Complete'],'收尾结束置一个周期的完成标记。'],
 ['停止取消步骤，故障和超时锁定直到复位',['Cell.Stop','Cell.Trip','Cell.Fault'],'重新启动需要新的启动沿。'],
 ['就绪延时 500 毫秒确认，确认消失后保持 1 秒，完成时发出 800 毫秒脉冲',['Cell.Stable','Cell.After','Cell.Pulse'],'依次生成 TON、TOF、TP 三个定时器实例。'],
 ['三台模拟设备两用一备，每次新需求及连续需求每 5 秒轮换，跳过不可用机组，数量不足提示',['Group.Short','M1.Req','M2.Req','M3.Req'],'以值班请求演示补位，未连接实际设备。'],
 ['独立模拟回路按 SP 减 PV 做 PID，100 毫秒一拍，Kp=1、Ki=0.15、Kd=0.02，输出 0 至 100，支持许可和手自动',['Loop.SP','Loop.PV','Loop.Out','Loop.Error'],'参数只为观察算法而设置，不适用于现场。']
 ];
 window.OpenSamples.push({label:'博途综合示例',input:lines.map(x=>x[0]).join('\n'),plan:{title:'顺控、轮换与 PID 联合试验',process:'同一 PLC 内的四类离线测试，所有时间与系数均为演示值。',devices,automation,rules:[],questions:['请核对真实项目的工艺、设备信号、故障状态与调节参数。'],requirements:lines.map((a,i)=>({index:i+1,refs:a[1],detail:a[2]}))}});
})();
