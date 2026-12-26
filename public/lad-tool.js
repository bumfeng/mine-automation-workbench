// Local Windows import helper templates. No external libraries are embedded.
(function (root) {
  'use strict';
  const sources = {
    'Run_Offline.cmd': String.raw`@echo off
setlocal EnableExtensions DisableDelayedExpansion
set "BASE=%~dp0"
if "%BASE:~0,2%"=="\\" goto failed
cd /d "%BASE%" || goto failed
set "CSC=%SystemRoot%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
set "TIADLL=%ProgramW6432%\Siemens\Automation\Portal V@V@\PublicAPI\V@V@\Siemens.Engineering.dll"
if defined MINE_TIA_DLL set "TIADLL=%MINE_TIA_DLL%"
if not exist "%TIADLL%" (
  echo Siemens TIA V@V@ Openness not found. Check installation or set MINE_TIA_DLL.
  goto failed
)
if not exist "%CSC%" (
  echo Missing .NET Framework x64 C# compiler.
  goto failed
)
set "OUT=checks\V@V@_%RANDOM%_%RANDOM%_%RANDOM%"
mkdir "%OUT%" || goto failed
echo Building offline checker with Siemens TIA V@V@ Openness ...
"%CSC%" /nologo /target:exe /platform:x64 /out:"%OUT%\Offline.exe" /r:System.Core.dll /r:System.Xml.dll /r:System.Windows.Forms.dll /r:"%TIADLL%" "tool\Offline.cs" >"%OUT%\build.log" 2>&1
if errorlevel 1 (
  type "%OUT%\build.log"
  goto failed
)
"%OUT%\Offline.exe" "%TIADLL%"
set "STATUS=%ERRORLEVEL%"
echo Results folder: "%CD%\%OUT%"
pause
exit /b %STATUS%
:failed
echo Build stopped. Read the instructions in the package.
pause
exit /b 1
`,
    'tool/Offline.cs': String.raw`using System;
using System.IO;
using System.Text;
using System.Collections.Generic;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Text.RegularExpressions;
using System.Xml;
using System.Windows.Forms;
using Siemens.Engineering;
using Siemens.Engineering.Compiler;
using Siemens.Engineering.HW;
using Siemens.Engineering.HW.Features;
using Siemens.Engineering.SW;
using Siemens.Engineering.SW.Blocks;

// 只通过新启动的、没有用户界面的 TIA 实例打开新建的本机工程副本。
internal static class Offline
{
    const string Ext = ".ap@V@";
    const string Title = "TIA V@V@  离线导入与编译";
    static readonly string Output = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Package = Path.GetFullPath(Path.Combine(Output, @"..\.."));
    static readonly StringComparer Names = StringComparer.OrdinalIgnoreCase;
    static readonly Encoding Utf8 = new UTF8Encoding(true, true);
    static readonly List<Part> Parts = new List<Part>();
    static readonly HashSet<string> Planned = new HashSet<string>(Names);
    static StreamWriter log;

    class Part
    {
        internal string Name, PathName;
        internal bool IsScl;
    }

    static void Report(string s)
    {
        log.WriteLine(DateTime.Now.ToString("HH:mm:ss") + "  " + s);
        Console.WriteLine(s);
    }
    static void Require(bool ok, string why)
    {
        if (!ok) throw new InvalidOperationException(why);
    }
    static void Local(string path)
    {
        string full = Path.GetFullPath(path);
        Require(!full.StartsWith(@"\\") && new DriveInfo(Path.GetPathRoot(full)).DriveType == DriveType.Fixed,
                "请在本机固定磁盘上操作。");
        for (DirectoryInfo d = new DirectoryInfo(full); d != null; d = d.Parent)
            Require((File.GetAttributes(d.FullName) & FileAttributes.ReparsePoint) == 0, "拒绝链接或同步占位路径 " + d.FullName);
    }
    static void CopyTree(DirectoryInfo src, string dest)
    {
        Require(!Directory.Exists(dest), "不复用现有目录 " + dest);
        Directory.CreateDirectory(dest);
        foreach (FileSystemInfo item in src.GetFileSystemInfos())
        {
            Require((item.Attributes & FileAttributes.ReparsePoint) == 0, "工程包含链接或占位文件 " + item.FullName);
            string path = Path.Combine(dest, item.Name);
            DirectoryInfo sub = item as DirectoryInfo;
            if (sub != null) CopyTree(sub, path);
            else
            {
                using (FileStream read = File.Open(item.FullName, FileMode.Open, FileAccess.Read, FileShare.Read))
                using (FileStream write = File.Open(path, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                    read.CopyTo(write);
            }
        }
    }
    static string PickCopy()
    {
        using (OpenFileDialog dialog = new OpenFileDialog())
        {
            dialog.Title = "请选择已关闭的本机空白测试工程，禁止选择现场工程";
            dialog.Filter = "TIA V@V@ 测试工程|*" + Ext;
            dialog.RestoreDirectory = true;
            dialog.DereferenceLinks = false;
            if (dialog.ShowDialog() != DialogResult.OK) return null;
            FileInfo project = new FileInfo(dialog.FileName);
            Local(project.FullName);
            DirectoryInfo dir = project.Directory;
            Require(Names.Equals(project.Extension, Ext) && dir.Parent != null && dir.GetFiles("*.ap@V@").Length == 1,
                    "请选择与此包同版本的、单独目录内的测试工程。");
            Require(!Output.StartsWith(dir.FullName + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase),
                    "请将解压包放到测试工程目录以外。");
            string target = Path.Combine(Output, "copy", dir.Name);
            string copy = Path.Combine(target, project.Name);
            string ask = "请确认这是已关闭的空白测试工程或其副本，只有一台匹配的 PLC。禁止选择现场项目。\r\n\r\n" +
                project.FullName + "\r\n\r\n将复制整个工程目录，只在以下新副本中导入和编译。\r\n" + copy +
                "\r\n\r\n确认继续？";
            if (MessageBox.Show(ask, Title, MessageBoxButtons.YesNo, MessageBoxIcon.Question,
                                MessageBoxDefaultButton.Button2) != DialogResult.Yes) return null;
            Report("复制测试工程至 " + copy);
            CopyTree(dir, target);
            return copy;
        }
    }
    static string ReadScl(string path)
    {
        string code = File.ReadAllText(path, Utf8);
        Require(!Regex.IsMatch(code, @"[^\x09\x0A\x0D\x20-\x7E]"), "SCL 应为 ASCII 文本。");
        string visible = Regex.Replace(code, @"//[^\r\n]*", "");
        Match header = Regex.Match(visible, @"(?i)^\s*FUNCTION_BLOCK\s+(?:""([A-Za-z_]\w*)""|([A-Za-z_]\w*))(?=\s)");
        Require(header.Success && Regex.IsMatch(visible, @"(?i)\bEND_FUNCTION_BLOCK\s*;?\s*\z") &&
                Regex.Matches(visible, @"(?i)\b(?:FUNCTION_BLOCK|FUNCTION|DATA_BLOCK|ORGANIZATION_BLOCK|TYPE|END_FUNCTION_BLOCK)\b").Count == 2,
                "只接受每份文件声明一个具名功能块的 SCL。");
        string name = header.Groups[1].Value + header.Groups[2].Value;
        Require(Names.Equals(name, "MA_PID") || Names.Equals(name, "MA_Timer"), "未知的 SCL 辅助块 " + name);
        return name;
    }
    static string ReadLad(string path)
    {
        XmlDocument x = new XmlDocument();
        x.XmlResolver = null;
        using (XmlReader r = XmlReader.Create(path, new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null }))
            x.Load(r);
        const string fb = "/Document/SW.Blocks.FB";
        XmlNode n = x.SelectSingleNode(fb + "/AttributeList/Name");
        Require(n != null && x.SelectNodes(fb).Count == 1 &&
                x.SelectNodes("/Document/*[starts-with(name(),'SW.')]").Count == 1 &&
                x.SelectSingleNode(fb + "/AttributeList[ProgrammingLanguage='LAD']") != null,
                "只接受每份文件一个 LAD 功能块的 XML。");
        XmlNode ver = x.SelectSingleNode("/Document/Engineering/@version");
        Require(ver == null || Names.Equals(ver.Value, "V@V@"), "XML 版本与工具不匹配。");
        return n.InnerText;
    }
    static void Stage(bool scl)
    {
        string folder = scl ? "source" : "lad";
        string input = Path.Combine(Package, folder);
        if (scl && !Directory.Exists(input)) return;
        Local(input);
        string[] files = Directory.GetFiles(input, scl ? "*.scl" : "*.xml");
        Array.Sort(files, Names);
        Require(scl || files.Length != 0, "没有找到 lad 目录下的 XML。");
        string staging = Path.Combine(Output, folder);
        Require(!Directory.Exists(staging), "拒绝重用旧数据。");
        Directory.CreateDirectory(staging);
        foreach (string file in files)
        {
            Local(file);
            Report("核验 " + folder + "/" + Path.GetFileName(file));
            string path = Path.Combine(staging, Path.GetFileName(file));
            File.Copy(file, path, false);
            string name = scl ? ReadScl(path) : ReadLad(path);
            Require(Regex.IsMatch(name, @"^[A-Za-z_][A-Za-z0-9_]{0,124}$") && Planned.Add(name),
                    "重名或无效的功能块名称 " + name);
            if (scl) File.WriteAllText(path, File.ReadAllText(path, Utf8), Encoding.ASCII);
            Parts.Add(new Part { Name = name, PathName = path, IsScl = scl });
            Report("待导入 " + (scl ? "SCL " : "LAD ") + name);
        }
    }

    [STAThread]
    static int Main(string[] args)
    {
        Application.EnableVisualStyles();
        string report = Path.Combine(Output, "report.txt");
        try
        {
            Local(Output);
            using (log = new StreamWriter(new FileStream(report, FileMode.CreateNew, FileAccess.Write), Utf8))
            {
                log.AutoFlush = true;
                try
                {
                    Report(Title + "   " + DateTime.Now.ToString("yyyy-MM-dd"));
                    string dll = Path.GetFullPath(args[0]);
                    Local(dll);
                    AssemblyName api = AssemblyName.GetAssemblyName(dll);
                    Require(api.Name == "Siemens.Engineering" && api.Version.Major == @V@ &&
                            BitConverter.ToString(api.GetPublicKeyToken()) == "D2-9E-C8-9B-AC-04-8F-84",
                            "请选择本机 TIA V@V@ 对应的官方 Openness 程序库。");
                    AppDomain.CurrentDomain.AssemblyResolve += delegate(object sender, ResolveEventArgs e) {
                        return e.Name == api.FullName ? Assembly.LoadFrom(dll) : null;
                    };
                    Report(api.FullName);
                    Stage(true);
                    Stage(false);
                    string copy = PickCopy();
                    if (copy == null) { Report("已取消，未调用 TIA。"); return 2; }
                    Execute(copy);
                    Report("副本已保存并关闭 " + copy);
                    Report("只完成 PLC 软件离线编译，未建立调用链，未仿真，未连接或下载至 PLC。");
                    MessageBox.Show("副本已保存。请复核报告中的警告和梯形图。\r\n" + report, Title);
                    return 0;
                }
                catch (Exception ex)
                {
                    Report("中止。请勿使用本次副本。\r\n" + ex.ToString());
                    MessageBox.Show(ex.Message + "\r\n详细报告见 " + report, Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
                    return 1;
                }
            }
        }
        catch (Exception ex) { MessageBox.Show(ex.Message, Title); return 1; }
    }

    static void Messages(CompilerResultMessageComposition messages, string indent)
    {
        foreach (CompilerResultMessage m in messages)
        {
            Report(indent + m.State + " | " + m.Path + " | " + m.Description +
                   "  [错误 " + m.ErrorCount + "，警告 " + m.WarningCount + "]");
            Messages(m.Messages, indent + "   ");
        }
    }
    static PlcSoftware TestPlc(Project p)
    {
        Require(p.DeviceGroups.Count == 0 && p.Devices.Count == 1 && p.UngroupedDevicesGroup.Devices.Count == 0,
                "请新建仅含一台 PLC 的空白测试工程，不建分组，不添加其他设备。");
        List<PlcSoftware> found = new List<PlcSoftware>();
        foreach (Device device in p.Devices)
            foreach (DeviceItem item in device.DeviceItems)
            {
                SoftwareContainer sw = item.GetService<SoftwareContainer>();
                if (sw != null && sw.Software is PlcSoftware) found.Add((PlcSoftware)sw.Software);
            }
        Require(found.Count == 1, "工程必须只有一个可用 PLC 软件目标。");
        PlcSoftware plc = found[0];
        Report("测试目标 " + plc.Name);
        Require(plc.BlockGroup.Groups.Count == 0 && plc.ExternalSourceGroup.ExternalSources.Count == 0,
                "请使用没有用户分组和外部源的空白测试工程。");
        foreach (PlcBlock b in plc.BlockGroup.Blocks)
        {
            Require(!Planned.Contains(b.Name), "已有同名程序块 " + b.Name);
            Require(b is OB && b.Number == 1, "请只保留默认的空白 OB1。已有块 " + b.Name);
        }
        return plc;
    }
    [MethodImpl(MethodImplOptions.NoInlining)]
    static void Execute(string copy)
    {
        Report("启动独立的 TIA 离线实例。若出现授权提示，请核对本次 Offline.exe 路径。");
        using (TiaPortal portal = new TiaPortal(TiaPortalMode.WithoutUserInterface))
        {
            Project p = portal.Projects.Open(new FileInfo(copy));
            try
            {
                PlcSoftware plc = TestPlc(p);
                var blocks = plc.BlockGroup.Blocks;
                foreach (Part part in Parts)
                {
                    Report("处理 " + part.Name + "   " + Path.GetFileName(part.PathName));
                    Require(blocks.Find(part.Name) == null, "拒绝覆盖 " + part.Name);
                    int before = blocks.Count;
                    if (part.IsScl)
                    {
                        var sources = plc.ExternalSourceGroup.ExternalSources;
                        string filename = part.Name + ".scl";
                        Require(sources.Find(filename) == null, "外部源重名 " + filename);
                        var src = sources.CreateFromFile(filename, part.PathName);
                        src.GenerateBlocksFromSource();
                    }
                    else blocks.Import(new FileInfo(part.PathName), ImportOptions.None);
                    PlcBlock created = blocks.Find(part.Name);
                    Require(created is FB && blocks.Count == before + 1, "未能确认新增功能块 " + part.Name);
                    Report("已创建 " + created.Name + "   FB" + created.Number);
                }
                Report("开始编译 PLC 软件。");
                CompilerResult r = plc.GetService<ICompilable>().Compile();
                Report("编译状态 " + r.State + "   错误 " + r.ErrorCount + "   警告 " + r.WarningCount);
                Messages(r.Messages, "  ");
                Require(r.ErrorCount == 0 && !Regex.IsMatch(r.State.ToString(), "(?i)error|fail|abort|cancel"),
                        "编译未通过，停止保存。请阅读上述消息。");
                if (r.WarningCount != 0) Report("仍有警告，请逐项复核。");
                p.Save();
            }
            finally { p.Close(); }
        }
    }
}
`,
    '离线导入说明.txt': String.raw`TIA Portal V@V@ ｜ 在电脑上导入梯形图并检查编译结果

这份包提供 LAD（梯形图）和可选的 SCL（文本编程语言）辅助块。它需要本机 TIA Portal 生成工程副本。这里提供的是待验证的源文件和工具，尚未在安装西门子软件的电脑上实测，也没有完成硬件验证。

一、准备一份空白工程
1. 使用 64 位 Windows，安装 TIA Portal V@V@、适用的 STEP 7 许可、同版本 Openness 组件和 .NET Framework 4.8。Openness 是西门子提供给本机程序调用博途的接口。请确认 Windows 账户已加入“Siemens TIA Openness”本地用户组，新增成员后需注销再登录。
2. 在博途中新建本机单用户测试工程，添加一台型号和固件匹配的 S7-1200 或 S7-1500。设备放在根目录，只保留空白主程序 OB1。不添加用户分组、其他设备或外部源。不要使用生产工程、现场工程、带保护或多用户工程。
3. 在“语言和资源 → 项目语言”中启用简体中文（zh-CN），避免导入中文网络标题时提示语言未启用。保存并关闭该工程。工程文件应以 .ap@V@ 结尾，不能直接选归档压缩包。
4. 把导出包完整解压到本机可写的独立短路径，例如 D:\MineTest\Export。请把测试工程放在另一个目录，例如 D:\MineTest\Blank。不要使用网盘、链接或网络共享目录，保留解压后的目录结构。

二、双击根目录的 Run_Offline.cmd
1. 脚本会用 Windows 的 C# 编译器和本机西门子组件构建工具。选择刚才保存并关闭的空白 .ap@V@ 文件，核对复制位置，再确认。工具复制整个工程文件夹，只在副本上操作。测试工程目录请不要混放其他文件。
2. 如果博途显示 Openness 访问确认框，请核对所示程序正是本次 checks 子目录中的 Offline.exe，确认来源可信后仅允许本次。工具不要求输入 PLC 密码，不扫描设备、不上线、不下载。请保持测试环境与现场设备隔离。
3. 工具先核对块名，按文件名顺序生成 source 中的 SCL 辅助功能块，再导入 lad 中的 LAD XML。FB 是能保留内部状态的功能块。遇到已有用户块、同名块、无效文件或编译错误会停止。每次运行都创建独立目录，不覆盖已有结果。

三、在哪里看结果
打开解压目录下 checks 中本次新建的文件夹。
• build.log 是工具本身的构建日志，不代表 PLC 编译结果。
• report.txt 是离线报告。查找“编译状态”“错误”“警告”及“副本已保存并关闭”。只有错误数为 0 且副本保存并关闭后，才可用博途打开报告所列的副本进行检查。逐条复核警告。失败时保留现场便于排查，不使用该副本。修正后仍从原空白工程开始。
• copy 下是测试工程副本，打开其中的 .ap@V@，在“程序块”中双击 LAD 功能块，检查触点、线圈、支路及各网络参数。
• 编译只检查 PLC 软件是否能被博途接受，不会调用这些块或验证实际控制行为。工具不改写 OB1，不分配现场地址，也不创建主调用及实例数据块。实例数据块是保存一次功能块调用状态的存储区。需由工程师按设计在其他离线测试副本中安排调用周期、建立实例、映射测试变量并仿真，核对断电恢复、联锁、故障及边界条件。不得把本包作为安全程序或现场投用依据。

四、常见问题
• 提示找不到 Siemens TIA V@V@ Openness 时，先确认已安装该版本及组件。自定义安装位置可在解压目录打开 Windows 命令提示符，按实际安装路径设置以下变量后再运行，不需要更改系统设置。
  set "MINE_TIA_DLL=D:\Siemens\Automation\Portal V@V@\PublicAPI\V@V@\Siemens.Engineering.dll"
  Run_Offline.cmd
• 提示版本、结构或 XML 导入错误时，核对导出版本、软件版本、工程后缀、项目语言和 CPU 固件。不要手改后缀或仅替换 XML 版本号。其他版本的博途需要经过适配和单独验证的导入包。
• 提示同名或已有块时，请新建空白工程重试。不要删除现有程序来绕过检查。西门子接口从外部源生成同名块时可能直接覆盖，工具因此只接受空白测试工程。
• 没有 Openness 时，本工具不能运行。可在全新空白测试工程的“外部源文件”中手工添加 SCL 并生成块。图形 LAD XML 需要适配本版的 Openness 导入工具，不能放进 SCL 编辑器。

接口核对依据
Siemens《TIA Portal Openness: API for automation of engineering workflows》V20 中关于 Adding an external file、Generating blocks from source、Importing configuration data、Importing block、Compiling a project 的章节。本包的目标版本为 V@V@。版本兼容性和实际导入效果须以本机验证为准。
`,
  };
  root.MineTool = Object.freeze({
    files(version) {
      const v = String(version || 'V18').trim().toUpperCase().replace(/^V/, '');
      if (!/^(17|18|19|20)$/.test(v)) throw new RangeError('请选择 TIA V17 到 V20。');
      const data = {};
      for (const [name, value] of Object.entries(sources)) {
        const bom = name.endsWith('.cmd') ? '' : '\uFEFF';
        data[name] = bom + value.replace(/@V@/g, v).replace(/\r?\n/g, '\r\n');
      }
      return data;
    }
  });
})(typeof window === 'object' ? window : globalThis);
