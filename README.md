# 矿山自动化工作台 · 通用分享版 V5.0

**[在线打开工作台 V5.1](https://bumfeng.github.io/mine-automation-workbench/)**　·　[下载电脑离线版 ZIP](https://bumfeng.github.io/mine-automation-workbench/MinePLC-V5.1.zip)　·　[打开博途综合示例](https://bumfeng.github.io/mine-automation-workbench/?program=1)　·　[示例程序包](public/MineAuto-V18-Demo.zip)

如果旧网址显示 “Sorry, you have been blocked”，请直接使用上面的 GitHub Pages 入口，或将 ZIP 全部解压后用 Edge 打开 `MinePLC-V5.1.html`。新网址与离线文件的本机记录各自保存，已有工程请用 JSON 导出后导入。

[在线版源码（gh-pages）](https://github.com/bumfeng/mine-automation-workbench/tree/gh-pages)　·　[原站（保留）](https://mine-auto-share-yf.soaringmuffin4.chatgpt.site/)

从中文工艺要求生成梯形图草案、控制逻辑表和 I/O 点表。用模拟开关、逐拍运行和时序图检查预期动作。在线及离线网页为 V5.1，main 主分支保留 V5.0 本地服务和源码。面向矿山自动化工程师，适用于选厂、通风、排水、尾砂干排等工艺的离线设计与交流。

## 一分钟试用

1. [打开选厂给矿示例](https://bumfeng.github.io/mine-automation-workbench/?trial=feed)，无需配置 API。若从工作台首页进入，默认显示三台风机，可点“试跑顺控”或从“示例工程”切换到选厂给矿。
2. 打开“皮带跑偏”。观察给矿许可、给矿机启动变为 0，综合报警变为 1。
3. 点输出值查看断开的条件。选择“验证程序”，核对预期和实际输出，回放有差异的步骤。
4. 切换“逻辑表”和“I/O 点表”查看信号关系。可保存工程 JSON、Excel、仿真报告和博途离线程序包。

## 在自己电脑运行

安装 Node.js 22 或更新版本，下载并解压本仓库，在根目录运行下面的命令。无需安装额外依赖。

```sh
node server.mjs
```

浏览器访问 [http://127.0.0.1:5175](http://127.0.0.1:5175)。仅监听本机。运行测试用 `node test/test.mjs`。静态页面也能从 public 目录提供，但没有对应服务端时仅使用浏览器直连模式。在线版的登录和平台部署环境不在源码中。

## 使用自己的大模型

在“API 设置”添加兼容 Chat Completions 的接口和模型，点“读取模型”或手填模型 ID，测试后保存。自定义 HTTPS 地址由浏览器直连，服务商须允许跨域访问。仅带服务端的版本支持预设接口中转，GitHub Pages 和离线文件使用浏览器直连。输入要求，点“AI 生成程序”并核对发送内容。模型按定义返回控制方案、测试输入和预期值，本地生成程序网络并仿真。缺失的参数需要人工补齐。

密钥只在使用者自己的页面配置。不要把密钥、真实点位、受限图纸或现场数据提交到仓库。第三方模型可能收到发送的说明并产生费用。分享按钮只分享公共网址，不发送个人工程。

## 源码结构

| 路径 | 内容 |
| --- | --- |
| public/index.html 与 public/g-studio.js | 网页入口、编程工作台与逐拍监视 |
| public/g-logic.js 与 public/api-protocol.js | 需求解析协议、模型调用和校验 |
| public/lad-compiler.js、lad-xml.js、lad-helpers.js | 控制网络、XML、定时与 PID 配套源码 |
| public/lab-*.js | 中文逻辑表、点表、预期结果和模块检查 |
| public/viewer/ 与 public/v1/ | 独立泵房三维预览和旧版兼容资源 |
| lib/ 与 server.mjs | 个人 API 转发、协议与本地服务器 |

## 适用范围

V5.0 支持布尔组合、步骤控制、轮换、定时与离散 PID 等既有控制定义。输出的 LAD 主块和 SCL 辅助块针对博途 V18 测试工程。未在博途上完成目标硬件编译或 PLCSIM 验收。仿真不连接任何真实 PLC，示例数据不能直接用于生产控制或安全功能。本版不含之后开发的 SemaPLC 运行工具。三维组件的第三方许可见 [Three.js 许可](public/viewer/LICENSE.txt)。

## 代码公开与授权

当前公开源码和在线体验链接，方便查看、交流和反馈。项目自有代码暂未授予开源许可。除适用法律及 GitHub 平台条款允许的范围外，复制、修改、再分发或商用请事先取得权利人授权。第三方组件继续依据其各自的许可证使用。
