// 每条原始需求和对应的引用放在同一行，避免修改文案或顺序时串行。
(() => {
  "use strict";

  function device(id, name, type, signals, station = "PLC1") {
    const points = signals.map(([id, name, io, unit = ""]) => ({ id, name, io, unit }));
    return { id, name, type, station, points };
  }

  function sample(label, title, process, devices, rules, lines, questions) {
    const input = lines.map(([line]) => line).join("\n");
    const requirements = lines.map(([, refs, detail], i) => ({ index: i + 1, refs, detail }));
    return { label, input, plan: { title, process, devices, rules, requirements, questions } };
  }

  const motorSignals = [
    ["Run", "运行反馈", "DI"],
    ["Fault", "故障反馈", "DI"]
  ];

  window.OpenSamples = [
    sample("通风", "回风井双风机监视", "通风", [
      device("F1", "1 号主扇", "风机", motorSignals),
      device("F2", "2 号主扇", "风机", motorSignals),
      device("Duct", "回风道", "风道监测", [
        ["Speed", "风速", "AI", "m/s"],
        ["Pressure", "静压", "AI", "Pa"],
        ["OneRunning", "单机运行", "M"],
        ["AnyFault", "主扇故障汇总", "M"]
      ])
    ], [
      { name: "单机运行", when: [["F1.Run", "!F2.Run"], ["!F1.Run", "F2.Run"]], then: "Duct.OneRunning", text: "只有一台主扇有运行反馈时，显示单机运行" },
      { name: "主扇故障汇总", when: [["F1.Fault"], ["F2.Fault"]], then: "Duct.AnyFault", text: "任一台主扇报故障时，点亮故障提示" }
    ], [
      ["回风井有两台主扇，分别看运行和故障", ["F1", "F2", "F1.Run", "F1.Fault", "F2.Run", "F2.Fault"], "两台主扇各列出运行和故障反馈"],
      ["回风道要看风速和静压", ["Duct.Speed", "Duct.Pressure"], "已列出风速和静压测点"],
      ["只开了一台时显示单机运行", ["R1", "Duct.OneRunning"], "已限定仅一台有运行反馈时显示"],
      ["哪台主扇有故障都要在总览上提示", ["R2", "Duct.AnyFault"], "已合并两台主扇的故障信号"],
      ["风速持续偏低再提醒，短时波动别报", [], "未实现，缺少风速下限和持续时间"]
    ], ["风速低于多少米每秒、连续多久才提示？"]),

    sample("选厂", "选厂给矿与输送监视", "选厂", [
      device("FD1", "给矿机", "给料机", [
        ["Run", "运行反馈", "DI"],
        ["Mismatch", "给矿与输送状态不符", "M"]
      ]),
      device("CV1", "上料皮带", "带式输送机", [
        ["Run", "运行反馈", "DI"],
        ["Left", "左侧跑偏", "DI"],
        ["Right", "右侧跑偏", "DI"],
        ["Drift", "皮带跑偏汇总", "M"]
      ]),
      device("WT1", "皮带秤", "计量仪表", [
        ["Rate", "瞬时给矿量", "AI", "t/h"]
      ])
    ], [
      { name: "给矿与输送状态不符", when: [["FD1.Run", "!CV1.Run"]], then: "FD1.Mismatch", text: "给矿机在运行、皮带没有运行反馈时显示提示" },
      { name: "皮带跑偏汇总", when: [["CV1.Left"], ["CV1.Right"]], then: "CV1.Drift", text: "左右任一侧有跑偏信号时显示跑偏" }
    ], [
      ["选厂给矿机和上料皮带都要看运行状态", ["FD1.Run", "CV1.Run"], "已列出两路运行反馈"],
      ["皮带秤上看每小时给多少吨矿", ["WT1.Rate"], "已列出瞬时给矿量，单位为吨每小时"],
      ["给矿机在转但皮带没运行反馈，画面上提示一下", ["R1", "FD1.Mismatch"], "已按两路反馈判断状态是否相符"],
      ["皮带左右两边的跑偏开关合成一个提示", ["CV1.Left", "CV1.Right", "R2", "CV1.Drift"], "已合并左右跑偏信号"],
      ["每班结束还想看这班一共过了多少吨", [], "未实现，缺少班次时间和累计量来源"]
    ], ["各班几点交接？皮带秤能直接提供累计吨数吗？"]),

    sample("尾砂干排", "尾砂压滤与滤饼输送监视", "尾砂干排", [
      device("FP1", "压滤机", "压滤机", [
        ["Feed", "进料中", "DI"],
        ["Unload", "卸饼中", "DI"],
        ["Pressure", "进料压力", "AI", "MPa"],
        ["Feeding", "进料状态确认", "M"]
      ]),
      device("P1", "进料泵", "渣浆泵", [["Run", "运行反馈", "DI"]]),
      device("CV1", "滤饼皮带", "带式输送机", [
        ["Run", "运行反馈", "DI"],
        ["Mismatch", "卸饼时皮带无运行反馈", "M"]
      ])
    ], [
      { name: "进料状态确认", when: [["FP1.Feed", "P1.Run"]], then: "FP1.Feeding", text: "压滤机处于进料阶段且泵有运行反馈时，显示正在进料" },
      { name: "卸饼状态核对", when: [["FP1.Unload", "!CV1.Run"]], then: "CV1.Mismatch", text: "压滤机卸饼时，若皮带没有运行反馈则显示提示" }
    ], [
      ["尾砂干排这边要看压滤机的进料、卸饼信号和进料压力", ["FP1.Feed", "FP1.Unload", "FP1.Pressure"], "已列出两个阶段信号和进料压力测点"],
      ["压滤机给出进料信号而且进料泵在转，才显示正在进料", ["P1.Run", "R1", "FP1.Feeding"], "已同时核对进料信号和泵运行反馈"],
      ["卸饼时滤饼皮带没运行反馈，给个提示", ["CV1.Run", "R2", "CV1.Mismatch"], "已加入卸饼与皮带状态核对"],
      ["想知道每次进料用了多久，时间太长就提醒", [], "未实现，尚未计时或判断超时"]
    ], ["进料计时从压滤机发信号开始，还是从泵也运行时开始？超过几分钟提示？"]),

    sample("排水", "井下水仓双泵监视", "排水", [
      device("P1", "1 号排水泵", "排水泵", motorSignals),
      device("P2", "2 号排水泵", "排水泵", motorSignals),
      device("Sump", "井下水仓", "水仓监测", [
        ["Level", "水位", "AI", "m"],
        ["BothRun", "双泵运行", "M"],
        ["OneFault", "仅一台泵报故障", "M"]
      ])
    ], [
      { name: "双泵运行", when: [["P1.Run", "P2.Run"]], then: "Sump.BothRun", text: "两台泵都有运行反馈时，显示双泵运行" },
      { name: "单泵故障", when: [["P1.Fault", "!P2.Fault"], ["!P1.Fault", "P2.Fault"]], then: "Sump.OneFault", text: "只有一台泵报故障时，显示单泵故障" }
    ], [
      ["井下水仓有两台排水泵，运行和故障分开看", ["P1", "P2", "P1.Run", "P1.Fault", "P2.Run", "P2.Fault"], "两台泵分别列出运行和故障反馈"],
      ["水仓液位计读数用米显示", ["Sump.Level"], "已列出水位测点，单位为米"],
      ["两台泵一起转时标个双泵运行", ["R1", "Sump.BothRun"], "已核对两台泵的运行反馈"],
      ["只有一台报故障时单独标出来", ["R2", "Sump.OneFault"], "已排除两台同时报故障的情况"],
      ["每天统计两台泵各自跑了几个小时", [], "未实现，尚未累计运行时间或按日结算"]
    ], ["按零点还是交班时间分日？跨天连续运行时是否按分界时间拆分？"]),

    sample("空压站", "空压站与选厂用气监视", "空压站与选厂", [
      device("AC1", "空压机", "螺杆空压机", [
        ["Run", "运行反馈", "DI"],
        ["Load", "加载反馈", "DI"],
        ["Pressure", "供气总管压力", "AI", "MPa"],
        ["Idle", "空载运行", "M"]
      ], "PLC1"),
      device("Air", "选厂用气支路", "用气监测", [
        ["Demand", "用气请求", "DI"],
        ["ValveOpen", "支路阀开到位反馈", "DI"],
        ["Flow", "支路流量", "AI", "m³/h"],
        ["NoOpen", "用气时未见阀开到位", "M"]
      ], "PLC2")
    ], [
      { name: "空载运行", when: [["AC1.Run", "!AC1.Load"]], then: "AC1.Idle", text: "空压机在运行且未收到加载反馈时，显示空载运行" },
      { name: "选厂支路阀状态核对", when: [["Air.Demand", "!Air.ValveOpen"]], then: "Air.NoOpen", text: "选厂有用气请求但未收到支路阀开到位反馈时，显示提示" }
    ], [
      ["空压站 PLC1 看空压机运行、加载和供气总管压力", ["AC1.Run", "AC1.Load", "AC1.Pressure"], "已在 PLC1 列出两路反馈和总管压力"],
      ["选厂 PLC2 看用气请求和支路流量", ["Air.Demand", "Air.Flow"], "已在 PLC2 列出请求信号和流量测点"],
      ["空压机在转却没加载时显示空载", ["R1", "AC1.Idle"], "已按运行和加载反馈判断空载状态"],
      ["选厂要气时，支路阀没给开到位反馈就提示", ["Air.ValveOpen", "R2", "Air.NoOpen"], "只核对 PLC2 本地的用气请求和阀门反馈"],
      ["把加载信号从 PLC1 传到 PLC2，选厂要气但空压机没加载时也提示", [], "待确认，站间通信未实现，未画出跨站判断。需明确加载信号的传输方式和数据失效时的提示"]
    ], ["两站用什么方式交换数据？通信中断时，选厂画面如何标明数据已失效？"])
  ];
})();
