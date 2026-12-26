# 第1章 概念和工具

本章介绍书中用到的有关 Windows 操作系统（Operating System，OS）的重要概念和术语，如 Windows API、进程、线程、虚拟内存、内核模式和用户模式、对象、句柄、安全性以及注册表等。本章还将介绍可供读者了解 Windows 内部原理的工具，如内核模式调试器、性能监视器以及 Windows Sysinternals 提供的各类工具。此外本章还将介绍如何通过 Windows 驱动程序开发包（Windows Driver Kit，WDK）和 Windows 软件开发包（Software Development Kit，SDK）进一步查找有关 Windows 内部原理的更多信息。

请务必首先理解本章提到的所有内容，后续章节将以此为基础。

## 1.1 Windows 操作系统的版本

本书主要面向 Windows 10（x86 和 ARM 架构的 32 位版本，以及 x64 架构的 64 位版本）和 Windows Server 2016（仅包含 x64 版本）。除非特别说明，本书所有内容将适用于全部版本。作为背景信息，表 1-1 列出了 Windows 操作系统不同版本的产品名称、内部版本号和首发日期。

表 1-1 Windows 操作系统的不同版本

| 产品名称 | 内部版本号 | 首发日期 |
| --- | --- | --- |
| Windows NT 3.1 | 3.1 | 1993年7月 |
| Windows NT 3.5 | 3.5 | 1994年9月 |
| Windows NT 3.51 | 3.51 | 1995年5月 |
| Windows NT 4.0 | 4.0 | 1996年7月 |
| Windows 2000 | 5.0 | 1999年12月 |
| Windows XP | 5.1 | 2001年8月 |
| Windows Server 2003 | 5.2 | 2003年3月 |
| Windows Server 2003 R2 | 5.2 | 2005年12月 |
| Windows Vista | 6.0 | 2007年1月 |
| Windows Server 2008 | 6.0 (Service Pack 1) | 2008年3月 |
| Windows 7 | 6.1 | 2009年10月 |
| Windows Server 2008 R2 | 6.1 | 2009年10月 |
| Windows 8 | 6.2 | 2012年10月 |
| Windows Server 2012 | 6.2 | 2012年10月 |
| Windows 8.1 | 6.3 | 2013年10月 |
| Windows Server 2012 R2 | 6.3 | 2013年10月 |
| Windows 10 | 10.0 (编译版本10240) | 2015年7月 |
| Windows 10 版本 1511 | 10.0(编译版本 10586) | 2015 年 11 月 |
| Windows 10 版本 1607(年度更新) | 10.0(编译版本 14393) | 2016 年 7 月 |
| Windows Server 2016 | 10.0(编译版本 14393) | 2016 年 10 月 |

从 Windows 7 开始，版本号看似与以往有了较大差异。Windows 7 的版本号为 6.1，而非 7.0。Windows XP 极为流行，以至于当 Windows Vista 使用 6.0 版本号后，一些应用程序无法正确检测出操作系统的版本，因为开发者会检查大版本号是否大于等于 5、小版本号是否大于等于 1，但这种方法并不适用于 Windows Vista。为了尽可能避免此类兼容性问题，接受教训后微软决定继续使用 6 作为大版本号，并使用 2（大于 1）作为小版本号，然而 Windows 10 的版本号已更新至 10.0。

![](images/page_20_image_5.webp)

注意 从 Windows 8 开始，无论实际操作系统的版本是什么，Windows API 函数 GetVersionEx 默认返回的操作系统版本号均为 6.2（Windows 8）。（该函数声明已过时。）这是为了尽可能避免兼容性问题，然而这也意味着大部分情况下，检查操作系统版本并不是首选做法。这是因为一些组件是可以单独安装的，并不一定与正式的 Windows 版本一致。如果要了解真实操作系统版本，可间接通过 VerifyVersionInfo 函数获得，或使用新版帮助程序（helper）API 获得，如 IsWindows8OrGreate、IsWindows8Point1OrGreater、IsWindows10OrGreater、IsWindowsServer 等。此外，还可通过可执行文件的清单声明操作系统的兼容性，这种方式可改变该函数返回的结果（详情见 3.8 节）。

若要查看 Windows 版本信息，可使用命令行工具 ver 或图形界面工具 winver。在 Windows 10 Enterprise 版本 1511 上运行 winver 会显示图 1-1 所示的结果。

![](images/page_20_image_8.webp)

<details>
<summary>text_image</summary>

About Windows
Windows10
Microsoft Windows
Version 1511 (OS Build 10586.218)
© 2015 Microsoft Corporation. All rights reserved.
The Windows 10 Enterprise operating system and its user interface are
protected by trademark and other pending or existing intellectual property
rights in the United States and other countries/regions.

This product is licensed under the Microsoft Software License
Terms to:
Microsoft Corp.
Microsoft IT

OK
</details>

图 1-1 查看 Windows 的版本信息

图 1-1 还显示了 Windows 的编译版本（本例为 10586.218），Windows Insider 成员（注册获得早期预览版 Windows 的用户）会比较关注这些信息。这些信息还有助于管理安全更新，因为可以显示当前安装的补丁级别。

## 1.1.1 Windows 10 和未来的 Windows 版本

微软曾公开宣称:从 Windows 10 开始，将使用比以往更快的节奏更新 Windows。以后不会有官方的 “Windows 11”，而是会通过 Windows Update（或其他企业服务模式）将现有 Windows 10 更新为最新版。截至撰写本文时，Windows 已进行过两次这样的更新:2015 年 11 月（也叫版本 1511，代表发布年份和月份），以及 2016 年 7 月（版本 1607，对外宣传为 “年度更新”）。

![](images/page_21_image_4.webp)

注意 微软内部依然在通过不同的批次编译 Windows 版本。例如 Windows 10 首发版的开发代号为 Threshold 1，2015 年 11 月更新的代号为 Threshold 2，接下来的 3 次更新分别叫作 Redstone 1（版本 1607）、Redstone 2 和 Redstone 3。

## 1.1.2 Windows 10 和 OneCore

过去多年来，Windows 曾衍生出多种 “变体”。除了最普遍、运行于计算机上的 Windows，还有在 Xbox 360 游戏机上运行的 Windows 2000 分支，以及在 Windows Phone 7 上所运行的 Windows CE（微软的实时操作系统）变体。维护并扩展所有这些基本代码（base code）无疑是很困难的，因此微软决定收敛所有内核，将为不同平台提供支持的二进制文件合并为一套基本代码。首先从 Windows 8 和 Windows Phone 8 开始，这两个系统共用同一个内核（Windows 8.1 和 Windows Phone 8.1 实现了 Windows 运行时 API 的收敛）。在 Windows 10 中收敛工作彻底完成，这个共用的平台叫作 OneCore，可以运行在计算机、手机、Xbox One 游戏机、HoloLens，以及诸如树莓派（Raspberry Pi）2 的物联网（Internet of Things，IoT）设备上。

显然，所有这些设备的种类形态各异，某些设备完全无法支持一些功能。例如，HoloLens 设备就没必要支持鼠标或物理键盘，因此面向此类设备的 Windows 10 版本自然也就无法支持相应的功能。但是内核、驱动程序和基本平台的二进制文件是完全相同的（不过出于性能或其他因素考虑，可能会提供基于注册表或策略的设置）。例如在第 3 章介绍的“API 集”策略就是这样的一个例子。

本书将深入介绍各种设备上运行的 OneCore 内核的内部原理。然而从方便的角度考虑，本书的实验内容主要面向可支持鼠标和键盘的台式计算机，毕竟要在手机或 Xbox One 游戏机等设备上执行这样的实验可并不容易（甚至完全不可行）。

## 1.2 基本概念和术语

下面主要介绍 Windows 的基本概念，这些概念是理解后续章节内容的前提条件。后续章节还将深入探讨进程、线程、虚拟内存等概念。

## 1.2.1 Windows API

Windows 应用程序编程接口（Application Programming Interface，API）是 Windows操作系统家族的用户模式系统编程接口。64 位 Windows 发布前，32 位 Windows 的编程接口也被称为 Win32 API。这主要是为了将其与最初的 16 位 Windows API 区分开来，后者表示的是 16 位 Windows 的编程接口。本书中 Windows API 这个称呼同时指代 32 位和 64 位 Windows 的编程接口。

![](images/page_22_image_3.webp)

注意 有时本书会使用 Win32 API 代表 Windows API，但无论如何称呼，均代表 32 位和 64 位变体。

![](images/page_22_image_5.webp)

注意 Windows SDK 文档中描述了 Windows API（见 1.3.3 节）。该文档包含在所有级别的微软开发者网络（Microsoft Developer Network，MSDN）订阅中。MSDN 是微软为开发者提供的一种支持项目。如果希望了解如何通过 Windows 基础 API 编程，建议阅读 Jeffrey Richter 与 Christophe Nasarre 合著的 Windows via C/C++, Fifth Edition 一书（Microsoft Press, 2007）。

## 1. Windows API 的风格

Windows API 最初只包含 C 语言风格的函数。目前，已有数千种此类函数可供开发者使用。在 Windows 诞生之日，C 语言是最自然的选择，因为它可以被视为一个最小公分母（也就是说，也可以通过其他语言访问），并且足够底层，足以用来暴露操作系统服务。但 C 语言的不足之处是函数的绝对数量少以及缺少命名一致性和逻辑分组（如 C++ 命名空间）。这些难题造成的后果之一便是一些较新的 API 使用了不同的 API 机制:组件对象模型（Component Object Model, COM）。

COM 最初是为了让 Microsoft Office 应用程序能够在文档之间通信并交换数据（例如将 Excel 图表嵌入 Word 文档或 PowerPoint 演示文稿）。这种能力也叫作对象链接和嵌入（Object Linking and Embedding，OLE）。OLE 最初使用一种古老的 Windows 消息传递机制——动态数据交换（Dynamic Data Exchange，DDE）实现。DDE 有一些固有局限，因此人们开发了新的通信方式:COM。实际上 COM 最初被称为 OLE 2，大概在 1993 年正式发布。

COM 基于两个基本原则。第一个原则是，客户端可通过接口与对象（有时也叫作 COM 服务器对象）通信。接口是一种明确定义的“合约”，由一系列在逻辑上互相关联的方法组成，并按照虚拟表调度机制分组。这也是一种 C++ 编译器实现虚拟表调度的通用方法。借此可实现二进制兼容性，避免编译器名称重整（mangling）问题，并可通过很多语言（和编译器）调用这些方法，例如 C、C++、Visual Basic、.NET、Delphi 等。第二个原则是，组件的实现可动态加载，无须静态链接到客户端。

COM 服务器这个称呼通常代表用于实现 COM 类的动态链接库（Dynamic Link Library，DLL）或可执行文件（Executable，EXE）。COM 还提供了与安全性、跨进程排列（marshalling）、线程模型等有关的重要功能。对 COM 的详细介绍已超出了本书范畴，相关信息推荐阅读 Don Box 撰写的 Essential COM（Addison-Wesley, 1998）一书。

![](images/page_22_image_12.webp)

注意 通过 COM 访问的 API 范例包括 DirectShow、Windows Media Foundation、DirectX、DirectComposition、Windows 图像处理组件（Windows Imaging Component，WIC）以及后台智能传输服务（Background Intelligent Transfer Service，BITS）。

## 2. Windows 运行时

Windows 8 新增了一种名叫 Windows 运行时的全新 API 和支持运行时（有时也简称为 WinRT，但和基于 ARM 架构的 Windows 操作系统版本——Windows RT 是两回事）。Windows 运行时由平台服务组成，主要面向 Windows 应用（曾被称为 Metro 应用、Modern 应用、Immersive 应用以及 Windows 商店 App）的应用开发者。Windows 应用可运行在不同类型和规格的设备上，从小型的物联网设备到手机、平板电脑、笔记本电脑、台式机，甚至 Xbox One 和 HoloLens 等设备均可支持。

从 API 的角度来看，WinRT 是在 COM 的基础上构建出来的，并对基本的 COM 基础架构增加了各种扩展。例如，WinRT 可使用完整的类型元数据（存储在 WINMD 文件中，基于 .NET 元数据格式）在 COM 中扩展出一种名为类型库的类似概念。从 API 设计的角度来看，它比经典 Windows API 函数更内敛，可提供命名空间、层次结构、一致的命名以及编程模式。

Windows 应用沿袭了一系列新规则，这一点与普通的 Windows 应用程序（现在可称为 Windows 桌面应用程序或经典 Windows 应用程序）截然不同。卷 2 第 9 章将详细介绍这些规则。

各种 API 与应用程序间的关系并不那么直白。桌面应用可以使用 WinRT API 的子集，而 Windows 应用也可以使用 Win32 和 COM API 的子集。有关不同应用程序平台可用 API 的详细信息请参阅 MSDN 文档。然而也要注意，从最基础的二进制层面来看，WinRT API 依然基于遗留的 Windows 二进制文件和 API，不过某些 API 的可用性也许并未公开或获得支持。对系统来说，WinRT API 并不是新增的“原生”API，而有点类似使用传统 Windows API 的 .NET。

使用 C++、C#（或其他.NET 语言）以及 JavaScript 编写的应用程序可以非常轻松地使用 WinRT API，这要归功于面向这些平台开发的语言项目。对于 C++，微软开发了一个名为 C++/CX 的非标准扩展，可以让 WinRT 类型的使用变得更容易。.NET 的常规 COM 互操作层（配合一些可支持的运行时扩展）可供所有 .NET 语言像纯粹的 .NET 那样以自然简单的方式使用 WinRT API。JavaScript 开发者可使用一个名为 WinJS 的扩展访问 WinRT，不过他们依然需要使用 HTML 构建应用的用户界面。

![](images/page_23_image_8.webp)

注意 虽然 Windows 应用中可以使用 HTML，但这依然是一种本地客户端应用，而非从 Web 服务器获取数据的 Web 应用程序。

## 3. .NET Framework

.NET Framework 是 Windows 的一部分。表 1-2 列出了不同版本 Windows 默认安装的 .NET Framework 版本。新版 .NET Framework 也可以安装在旧版本操作系统中。

表 1-2 不同版本 Windows 默认安装的.NET Framework 版本

| Windows 版本 | .NET Framework 版本 |
| --- | --- |
| Windows 8 | 4.5 |
| Windows 8.1 | 4.5.1 |
| Windows 10 | 4.6 |
| Windows 10 版本 1511 | 4.6.1 |
| Windows 10 版本 1607 | 4.6.2 |

.NET Framework 包含两个主要组件。

（1）公共语言运行时（Common Language Runtime，CLR）。这是.NET的运行时引擎，其中包含的即时（Just Im Time，JIT）编译器可将公共中间语言（Common Intermediate Language，CIL）指令转换为底层硬件CPU机器语言、垃圾回收器、类型验证、代码访问安全性等内容。它是作为一种COM进程内服务器（DLL）实现的，可使用Windows API提供的各类设施。
(2).NET Framework 类库（Framework Class Library，FCL）。这是一个庞大的类型集合，用于实现客户端和服务器应用程序通常可能需要的功能，例如用户界面服务、网络、数据库访问等。

通过提供以上功能以及新的高级编程语言（C#、Visual Basic、F#）和支持工具，.NET Framework 可以帮助开发者提升目标应用程序的开发效率并提高安全性和可靠性。.NET Framework 和 Windows 操作系统之间的关系如图 1-2 所示。

![](images/page_24_image_7.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph User Modes
  A["用户模式\n(托管代码)"] --> B["NET应用 (EXE)"]
  A --> C["FCL (.NET程序集) (DLL)"]
  end

  subgraph Internalization Mode
  D["用户模式\n(原生代码)"] --> E["CLR (COM DLL服务器)"]
    F["Windows API DLL"] -.-> E
  G["内核模式"] --> H["Windows内核"]
  end
```
</details>

图 1-2 .NET Framework 和 Windows 操作系统之间的关系

## 1.2.2 服务、函数和例程

在 Windows 用户文档和编程文档中，很多术语在不同语境下有着不同的含义。例如，“服务”这个词可以代表操作系统中可调用的例程、设备驱动程序，也可以代表某个服务器进程。下文列出了不同术语在本书中的含义。

（1）Windows API 函数。Windows API 中已公开且可调用的子例程，如 CreateProcess、CreateFile 和 GetMessage。
(2) 原生系统服务（或系统调用）。操作系统中未公开，但可从用户模式调用的底层服务。例如，Windows 的 CreateProcess 函数调用 NtCreateUserProcess 这个内部系统服务可新建一个进程。
（3）内核支持函数（或例程）。在 Windows 操作系统内部，只能从内核模式（详见本章下文介绍）调用的子例程。例如，设备驱动程序可以调用 ExAllocatePoolWithTag 例程从 Windows 系统堆（也叫作池）中分配内存。
（4）Windows 服务。由 Windows 服务控制管理器启动的进程。例如，运行在用户模式进程中的 Task Scheduler 服务也可支持 schtasks 命令（类似于 UNIX 中的 at 和 cron 命令）。（注意:虽然注册表将 Windows 设备驱动程序定义为“服务”，但本书并不会这样称呼它。）
(5) 动态链接库 (DLL)。可调用的子例程相互链接成的二进制文件，使用该子例程的应用程序可动态地加载这样的文件，例如 Msvcrt.dll（C 运行时库）和 Kernel32.dll（Windows API 子系统库之一）。Windows 用户模式组件和应用程序大量使用了 DLL。相比静态库，DLL 的优势在于应用程序可以共享 DLL，Windows 可确保多个应用程序使用的同一个 DLL 只在内存中存在一个副本。注意，.NET 程序集库也会编译为 DLL，但不具备任何非托管的导出的子例程。CLR 会解析编译后的元数据以访问相应的类型和成员。

## 1.2.3 进程

虽然表面上程序和进程看起来较为类似，但其实存在本质差异。程序是一种静态指令序列，而进程是一种容器，其中包含了执行程序实例时会用到的一系列资源。从最高层的抽象来看，一个 Windows 进程可包含下列元素:

(1) 一块私有的虚拟地址空间。可供该进程使用的一系列虚拟内存地址。
(2) 一个可执行的程序。定义了初始代码和数据，会映射至进程的虚拟地址空间。
（3）一个已打开句柄的列表。句柄会映射至各种系统资源，例如信号量（semaphore）、同步对象以及可被进程中所有线程访问的文件。
（4）一个安全上下文。用于确定与进程相关用户、安全组、特权、属性、声明、能力、用户账户控制（User Account Control，UAC）虚拟化状态、会话、受限用户账户状态身份的访问令牌，此外还可包含 AppContainer 标识符和相关沙箱信息。
(5) 一个进程 ID。唯一标识符，从内部来说属于客户端 ID 标识符的一部分。
(6) 至少一个执行线程。虽然可以创建 “空的” 进程，但（大部分情况下）全无用处。

很多工具可以帮助我们查看（甚至修改）进程和进程信息。下文实验会演示使用这些工具获得各种进程信息。其中很多工具是 Windows 自带的，一些可通过 Windows 调试工具和 Windows SDK 获取，还有一些可从 Sysinternals 单独下载。很多此类工具可以显示核心进程和线程信息间相互重叠的子集，有时可通过不同的名称来区分。

任务管理器可能是使用最广泛的进程活动查看工具。（其实 Windows 内核中并不存在“任务”这个概念，这个工具起名叫“任务管理器”感觉有些奇怪。）下列实验将介绍任务管理器的一些基本功能。

## 实验:使用任务管理器查看进程信息

Windows 自带的任务管理器可快速显示系统中运行的进程列表。我们可以通过下列任何一种方式启动该工具。

按快捷键 Ctrl+Shift+Esc。
右击任务栏并选择 Start Task Manager。
按快捷键 Ctrl+Alt+Delete 并单击 Start Task Manager 按钮。
运行可执行文件 Taskmgr.exe。

任务管理器首次启动会打开 “精简模式”，其中只显示顶级可见窗口对应的进程，如图 1-3 所示。

此时可执行的操作很少,因此可单击 More details 按钮展开任务管理器的完整视图。随后会默认打开图 1-4 所示的 Processes 选项卡。

![](images/page_26_image_2.webp)

<details>
<summary>text_image</summary>

Task Manager
Microsoft Edge
Microsoft Outlook (32 bit)
Microsoft Word (32 bit)
Paint
Windows GUI symbolic debugger
More details
End task
</details>

图 1-3 显示进程

![](images/page_26_image_4.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Name"] --> B["2% CPU"]
  B --> C["36% Memory"]
  C --> D["0% Disk"]
  D --> E["0% Network"]
  
  subgraph Apps (7)
    F["Microsoft Edge"]
    G["Microsoft Outlook (32 bit)"]
    H["Microsoft Word (32 bit)"]
    I["Paint"]
    J["Task Manager"]
    K["Windows Explorer (7)"]
    L["Windows GUI symbolic debugger"]
  end
  
  subgraph Background processes (49)
    M["Application Frame Host"]
    N["Bonjour Service"]
    O["Browser_Broker"]
    P["Calculator"]
  end
  
  style A fill:#f9f9f9,stroke:#333,stroke-width:2px
  style B fill:#f9f9f9,stroke:#333,stroke-width:2px
  style C fill:#f9f9f9,stroke:#333,stroke-width:2px
  style D fill:#f9f9f9,stroke:#333,stroke-width:2px
  style E fill:#f9f9f9,stroke:#333,stroke-width:2px
  style F fill:#f9f9f9,stroke:#333,stroke-width:2px
  style G fill:#f9f9f9,stroke:#333,stroke-width:2px
  style H fill:#f9f9f9,stroke:#333,stroke-width:2px
  style I fill:#f9f9f9,stroke:#333,stroke-width:2px
  style J fill:#f9f9f9,stroke:#333,stroke-width:2px
  style K fill:#f9f9f9,stroke:#333,stroke-width:2px
  style L fill:#f9f9f9,stroke:#333,stroke-width:2px
  style M fill:#f9f9f9,stroke:#333,stroke-width:2px
  style N fill:#f9f9f9,stroke:#333,stroke-width:2px
  style O fill:#f9f9f9,stroke:#333,stroke-width:2px
  style P fill:#f9f9f9,stroke:#333,stroke-width:2px
  style Q fill:#f9f9f9,stroke:#333,stroke-width:2px
```
</details>

图 1-4 Processes 选项卡

Processes 选项卡显示了 4 列信息:CPU、Memory、Disk 和 Network。右击表头后可以选择显示更多列。可显示的列包括进程（映像）名称、进程 ID、类型、状态、发布者以及命令行。一些进程可以展开，展开后会显示该进程创建的顶级可见窗口。

如果想查看更多进程详情, 可打开 Details 选项卡, 或右击一个进程并选择 Go to Details, 随后即可切换至 Details 选项卡, 并选中指定的进程, 如图 1-5 所示。

![](images/page_26_image_8.webp)

注意 Windows 7 任务管理器的 Processes 选项卡约等于 Windows 8 以上操作系统任务管理器的 Details 选项卡。严格来说，Windows 7 任务管理器的 Application 选项卡显示的是顶级可见窗口而非进程。这些信息现已包含在 Windows 8 以上操作系统任务管理器的 Processes 选项卡中。

![](images/page_27_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Task Manager"] --> B["File Options View"]
  B --> C["Processes Performance App history Startup Users Details Services"]
  C --> D["Name PID Status User name CPU Memory (p... Description"]
  D --> E["ApplicationFrameHo... 1100 Running Administr... 00 3,000 K Application ..."]
  E --> F["audiodg.exe 840 Running LOCAL SE... 00 3,696 K Windows A..."]
  F --> G["crrss.exe 404 Running SYSTEM 00 512 K Client Serve..."]
  G --> H["crrss.exe 492 Running SYSTEM 00 244 K Client Serve..."]
  H --> I["crrss.exe 2404 Running SYSTEM 00 472 K Client Serve..."]
  I --> J["dwm.exe 904 Running DWM-1 00 1,644 K Desktop Wi..."]
  J --> K["dwm.exe 2680 Running DWM-2 00 18,936 K Desktop Wi..."]
  K --> L["explorer.exe 1320 Running Administr... 00 24,352 K Windows Ex..."]
  L --> M["LogonUI.exe 896 Running SYSTEM 00 4,748 K Windows Lo..."]
  M --> N["Isass.exe 612 Running SYSTEM 00 3,744 K Local Securi..."]
  N --> O["MBAMAgent.exe 1944 Running SYSTEM 00 712 K MBAMAgent"]
  O --> P["MpCmdRun.exe 1356 Running NETWORK... 00 1,328 K Microsoft M..."]
  P --> Q["MsMpEng.exe 2100 Running SYSTEM 00 48,800 K Antimalwar..."]
  Q --> R["MSOIDSVC.EXE 2020 Running SYSTEM 00 1,360 K Microsoft® ..."]
  R --> S["MSOIDSVCM.EXE 2520 Running SYSTEM 00 264 K Microsoft® ..."]
  S --> T["mspaint.exe 5464 Running Administr... 00 22,276 K Paint"]
  T --> U["NisSrv.exe 3028 Running LOCAL SE... 00 92 K Microsoft N..."]
  U --> V["OfficeClickToRun.exe 1712 Running SYSTEM 00 14,444 K Microsoft O..."]
  V --> W["OneDrive.exe 4224 Running Administr... 00 1,756 K Microsoft O..."]
  W --> X["rdpclip.exe 352 Running Administr... 00 1,312 K RDP Clipbo..."]
  X --> Y["RuntimeBroker.exe 4016 Running Administr... 00 6,436 K Runtime Br..."]
  Y --> Z["SearchFilterHost.exe 5064 Running SYSTEM 00 1,124 K Microsoft W..."]
  Z --> AA["SearchIndexer.exe 3780 Running SYSTEM 00 9,820 K Microsoft W"]
```
</details>

图 1-5 Details 选项卡

Details 选项卡也可以显示进程信息，但会以更紧凑的方式显示。这里不会显示进程创建的窗口，但提供了更多不同类型的信息列。

注意，进程是通过实例所对应映像文件的名称区分的。与 Windows 中的某些对象不同，进程无法获得全局名称。若要显示更多信息，可右击表头并选择 Select Columns，随后可看到图 1-6 所示的列表。

![](images/page_27_image_6.webp)

<details>
<summary>text_image</summary>

Select columns
Select the columns that will appear in the table.
Package name
PID
Status
User name
Session ID
CPU
CPU time
Cycle
Working set (memory)
Peak working set (memory)
Working set delta (memory)
OK	Cancel
</details>

图 1-6 列表

一些重要的列包括以下几项。

(1) Threads。Threads列显示了每个进程中的线程数量。通常数值至少应该为1，因为无法直接创建不包含任何线程的进程（并且这样的进程本来也毫无用处）。如果某个进程显示为包含零个线程，通常意味着因为一些情况该进程无法删除，这很可能是因为驱动程序的代码有瑕疵。

(2) Handles。Handles 列显示了该进程内部的线程所打开的内核对象句柄数量。（详见本章下文以及卷 2 第 8 章。）
(3) Status。Status 列有些难理解。对于不提供任何用户界面的进程, 通常会显示为 “Running”, 不过其中的线程可能正在等待其他操作, 例如内核对象正在等待信号,或等待其他 I/O 操作完成。此外, 这里还可能显示为 “Suspended”, 这意味着进程中的所有线程都处于挂起状态。进程本身通常不太可能处于这种状态, 但可通过编程的方式,对进程调用未公开的 NtSuspendProcessnative API 实现, 此时通常可以使用某些工具 (例如下文将要介绍的 Process Explorer 就提供了相应选项)。对于创建了用户界面的进程,“Running” 状态意味着界面是可响应的。换句话说, 线程创建的窗口正在等待 UI (从技术角度来说, 其实是线程所关联的消息队列) 输入。“Suspended” 状态意味着与非 UI 时的情况相同。但是对 Windows 应用 (承载了 Windows 运行时) 而言, “Suspended”通常意味着由于被用户最小化, 应用丢失了自己的 “前端” 状态。此类进程会在最小化 5s 之后挂起, 随后便不再消耗 CPU 和网络资源, 进而可以让其他前端应用获得计算机的所有资源。对于平板电脑和手机等由电池驱动的设备这一点非常重要。卷 2 第 9 章将详细介绍这个机制以及其他相关机制。状态还有可能显示为 “Not Responding”, 这可能是因为创建了用户界面的进程中的线程已经至少 5s 没有在自己的消息队列中检查与 UI 有关的活动。进程 (实际上是拥有该窗口的线程) 可能正在忙于执行某些 CPU 密集型工作,或完全停下等待其他操作 (例如等待 I/O 操作完成)。无论什么原因, 此时界面会冻结,Windows 会将对应的窗口褪色显示, 并在标题栏添加 “(Not Responding)” 的字样。

每个进程还会指向自己的父进程（父进程可以是创建者进程，但也并非总是如此）。如果父进程已经不存在，这些信息将不再更新。因此进程有可能指向不存在的父进程。但这并不会造成问题，因为任何进程的运行都不依赖父进程信息的有效与否。Process Explorer 会考虑父进程的启动时间，以避免将子进程附加到重用的进程 ID 上。下列实验将演示这一行为。

![](images/page_28_image_6.webp)

注意 父进程为何会不同于创建者进程？某些情况下，一些进程看似是由某个用户应用程序创建的，创建过程中可能用到了代理（broker）或帮助程序（helper），此时由进程负责调用进程创建 API。这种情况下，将代理进程显示为创建者进程可能会造成混淆（甚至有时是错误的，例如需要集成句柄或地址空间时），此时会“重新认父”，详情可参阅第 7 章中的例子。

## 实验:查看进程树

大部分工具不会显示进程的父进程或创建者进程的 ID 这个属性。我们可以使用性能监视器（或以编程的方式）查询 Creating Process ID 来获得这些信息。例如可以使用 Windows 调试工具中的 Tlist.exe 工具并配合/t 开关显示进程树。例如，运行 tlist/t 后可以看到下列结果。

```txt
System Process (0)
System (4)
  smss.exe (360)
csrss.exe (460)
wininit.exe (524)
  services.exe (648)
    svchost.exe (736)
      unsecapp.exe (2516)
```

```vba
WmiPrvSE.exe (2860)
WmiPrvSE.exe (2512)
RuntimeBroker.exe (3104)
SkypeHost.exe (2776)
ShellExperienceHost.exe (3760) Windows Shell Experience Host
ApplicationFrameHost.exe (2848) OleMainThreadWndName
SearchUI.exe (3504) Cortana
WmiPrvSE.exe (1576)
TiWorker.exe (6032)
wuapihost.exe (5088)
svchost.exe (788)
svchost.exe (932)
svchost.exe (960)
svchost.exe (976)
svchost.exe (68)
svchost.exe (380)
VSSVC.exe (1124)
svchost.exe (1176)
sihost.exe (3664)
taskhostw.exe (3032) Task Host Window
svchost.exe (1212)
svchost.exe (1636)
spoolsv.exe (1644)
svchost.exe (1936)
OfficeClickToRun.exe (1324)
MSOIDSVC.EXE (1256)
MSOIDSVCM.EXE (2264)
MBAMAgent.exe (2072)
MsMpEng.exe (2116)
SearchIndexer.exe (1000)
SearchProtocolHost.exe (824)
svchost.exe (3328)
svchost.exe (3428)
svchost.exe (4400)
svchost.exe (4360)
svchost.exe (3720)
TrustedInstaller.exe (6052)
lsass.exe (664)
csrss.exe (536)
winlogon.exe (600)
dwm.exe (1100) DWM Notification Window
explorer.exe (3148) Program Manager
OneDrive.exe (4448)
cmd.exe (5992) C:\windows\system32\cmd.exe - tlist /t
conhost.exe (3120) CicMarshalWnd
tlist.exe (5888)
SystemSettingsAdminFlows.exe (4608)
```

列表会通过缩进的方式体现进程的父子关系。父进程不存在的进程会左对齐（例如上述例子中的explorer.exe），这是因为就算祖父进程此时还存在，也无法找到它们之间的关系。Windows只维持创建者进程的ID，无法链接到创建者进程的创建者进程并以此类推逐层链接回去。

进程末尾添加的数字是进程 ID，某些进程 ID 后面的文字是进程所创建窗口的标题。

若要证明 Windows 只记录父进程 ID，不再向上记录祖父进程，可进行下列实验。

（1）按快捷键 Win 键+R，输入 cmd 并按 Enter 键，打开命令提示符窗口。

(2) 输入 title Parent 将窗口的标题改为 Parent。

（3）输入 start cmd 打开第二个命令提示符窗口。

（4）在第二个命令提示符窗口中输入 title Child。

（5）在第二个命令提示符窗口中输入 mspaint，启动画图工具。

(6) 返回第二个命令提示符窗口，输入 exit。注意，画图工具并不会退出。

(7) 按快捷键 Ctrl+Shift+Esc 打开任务管理器。

（8）如果任务管理器处于精简模式，单击 More details 按钮。

(9) 打开 Processes 选项卡。

（10）找到 Windows 命令处理程序并展开该节点，随后可以看到 Parent 这个标题，如图 1-7 所示。

![](images/page_30_image_12.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["Task Manager"] --> B["File Options View"]
  C["Processes Performance App history Startup Users Details Services"] --> D["Name"]
  D --> E["6% CPU 32% Memory 2% Disk 0% Network"]
  E --> F["Microsoft Edge 0% 22.3 MB 0 MB/s 0 Mbps"]
  F --> G["Microsoft Outlook (32 bit) 0% 153.6 MB 0.1 MB/s 0 Mbps"]
  G --> H["Microsoft Word (32 bit) 0.1% 100.2 MB 0 MB/s 0 Mbps"]
  H --> I["Paint 0% 9.5 MB 0 MB/s 0 Mbps"]
  I --> J["Settings 0% 15.2 MB 0 MB/s 0 Mbps"]
  J --> K["Skype (32 bit) 0% 91.5 MB 0 MB/s 0 Mbps"]
  K --> L["Task Manager 0.2% 14.8 MB 0 MB/s 0 Mbps"]
  L --> M["Windows Command Processor 0% 0.4 MB 0 MB/s 0 Mbps"]
  M --> N["Parent"]
  N --> O["Windows Explorer (3) 0.1% 523.7 MB 0 MB/s 0 Mbps"]
  O --> P["Background processes (123)"]
  P --> Q["64-bit Synaptics Pointing Enhance... 0% 0.8 MB 0 MB/s 0 Mbps"]
  Q --> R["Adobe® Flash® Player Utility 0% 2.4 MB 0 MB/s 0 Mbps"]
  R --> S["Alarms & Clock 0% 0.5 MB 0 MB/s 0 Mbps"]
  
  style A fill:#f9f9f9,stroke:#333,stroke-width:2px
  style D fill:#f9f9f9,stroke:#333,stroke-width:2px
  style F fill:#f9f9f9,stroke:#333,stroke-width:2px
  style G fill:#f9f9f9,stroke:#333,stroke-width:2px
  style H fill:#f9f9f9,stroke:#333,stroke-width:2px
  style I fill:#f9f9f9,stroke:#333,stroke-width:2px
  style J fill:#f9f9f9,stroke:#333,stroke-width:2px
  style K fill:#f9f9f9,stroke:#333,stroke-width:2px
  style L fill:#f9f9f9,stroke:#333,stroke-width:2px
  style M fill:#f9f9f9,stroke:#333,stroke-width:2px
  style N fill:#f9f9f9,stroke:#333,stroke-width:2px
  style O fill:#f9f9f9,stroke:#333,stroke-width:2px
  style P fill:#f9f9f9,stroke:#333,stroke-width:2px
  style Q fill:#f9f9f9,stroke:#333,stroke-width:2px
  style R fill:#f9f9f9,stroke:#333,stroke-width:2px
  style S fill:#f9f9f9,stroke:#333,stroke-width:2px
  style T fill:#f9f9f9,stroke:#333,stroke-width:2px
```
</details>

图 1-7 显示 Parent 标题

(11) 右击 Windows Command Processor，选择 Go to Details。
(12) 右击 cmd.exe 进程并选择 End Process Tree。
（13）在任务管理器的 Confirmation 对话框中单击 End Process Tree。

第一个命令提示符窗口会自动消失，但依然可以看到画图工具的窗口，因为画图工具是被我们终止的命令提示符进程的孙进程。由于中间进程（画图工具的父进程）已被终止，因此父进程和孙进程之间没有链接。

Sysinternals 的 Process Explorer 可以显示比其他类似工具更详细的进程和线程信息，因此本书的大部分实验都使用了这个工具。Process Explorer 可以显示或实现的一些独特功能如下。

（1）进程安全令牌，例如组和特权列表以及虚拟化状态。
（2）通过高亮强调显示进程、线程、DLL和句柄列表中的变化。
（3）服务承载进程内的服务列表，包括服务的显示名和描述。

（4）其他进程属性列表，例如缓解策略和进程保护级别。

(5) 包含在作业中的进程以及作业细节。

(6) 承载.NET 应用程序的进程以及与 .NET 相关的细节, 如 AppDomain 列表、加载的程序集, 以及 CLR 性能计数器。

(7) 承载 Windows 运行时的进程（沉浸式进程）。

(8) 进程和线程的启动时间。

(9) 内存映射文件的完整列表（不仅仅是 DLL）。

(10) 挂起进程或线程的能力。

(11) 终止特定线程的能力。

（12）轻松辨别一段时间内 CPU 资源消耗量最大的进程。

注意 性能监视器可以显示一组指定进程的 CPU 利用率，但无法自动显示性能监视器会话启动后创建的进程信息。只有通过手动方式创建的二进制输出格式，才可以包含这样的信息。

Process Explorer 还可以帮助用户在一个位置轻松访问下列各类信息:

（1）进程树，并能将树的部分内容折叠。

(2) 进程中打开的句柄，包括未命名句柄。

（3）进程中的 DLL（以及内存映射文件）列表。

(4) 进程中的线程活动。

（5）用户模式和内核模式的线程栈，包括使用 Windows 调试工具提供的 Dbghelp.dll 将地址映射到的名称。

利用线程的周期计数（cycle count）更精确地计量 CPU 百分比，这是一种更精确的 CPU 活动表达方式，详情可参阅第 4 章。

完整性级别。

（6）内存管理器详细信息，例如内存提交量峰值、内核内存换页限制，以及非换页内存池限制（其他工具只能显示当前大小）。

随后可以通过下列实验了解 Process Explorer 的用法。

## 实验:使用 Process Explorer 查看进程详情

从 Sysinternals 网站下载最新版 Process Explorer 并启动。我们可以使用标准用户特权来运行，或者可以右击可执行文件并选择 Run as Administrator。使用管理员特权运行 Process Explorer 的过程中会安装一个可提供更多功能的驱动程序。无论用哪种方式启动 Process Explorer，均可完成下列操作。

首次运行 Process Explorer 时需要配置符号。如果不配置，在双击进程并打开 Threads 选项卡时，会看到一则信息说符号配置有误。如果配置正确，Process Explorer 可以访问符号信息，并显示线程启动函数和线程调用栈中的函数的符号名。这些信息可以帮助我们了解进程中的每个线程正在做什么。若要访问符号信息，必须首先安装 Windows 调试工具（本章下文将要介绍）。随后打开 Options 并选择 Configure Symbols，输入 Debugging Tools 文件夹下 Dbghelp.dll 文件的路径以及有效的符号文件路径。例如，在 64 位系统中，如果将 Windows 调试工具作为 WDK 的一部分安装到默认位置，正确的配置如图 1-8 所示。

![](images/page_32_image_2.webp)

<details>
<summary>text_image</summary>

Continue Symbols
Process Explorer uses symbols to resolve function names when displaying thread start addresses and thread stack locations on the Threads tab of a process' properties dialog.
If you do not require that information you do not need to configure symbols.
Dbghelp.dll path:
C:\Program Files (x86)\Windows Kits\T0\Debuggers\x64\dbghelp.dll
Symbols path:
srv*c:\symbols
OK	Cancel
</details>

图 1-8 正确的配置

在上述示例中，使用按需符号服务器访问符号信息，符号文件的副本会存储在本地计算机的 C:\symbols 目录下。（该文件夹的位置可更改，例如，如果硬盘空间不足，可改为其他分区。）

![](images/page_32_image_5.webp)

窍门 我们还可以通过设置环境变量的方式配置微软的符号服务器，为此可将 \_NT\_SYMBOL\_PATH 环境变量设置为图 1-8 所示的值。包括 Process Explorer、Windows 调试工具中包含的调试器，以及 Visual Studio 在内的很多工具会自动查找这个变量，这样就不用分别配置每个工具了。

Process Explorer 启动后默认显示进程树视图，如图 1-9 所示。展开底部窗格可显示打开的句柄或映射的 DLL，以及内存映射文件。（这些内容可详见第 5 章和卷 2 的第 8 章。）将鼠标指针悬停在进程名称上方后，可通过工具提示看到进程的命令行和路径。对于某些类型的进程，工具提示还会显示下列信息。

![](images/page_32_image_8.webp)

<details>
<summary>text_image</summary>

Process
P1D	CPU	Start Time	Private Bytes	Working Set	Description
services.exe	920	< 0.01	13:31:17 08-Feb-16	7,248 K	12,916 K Services and Controller app
SettingSyncHost.exe	7720		13:51:54 08-Feb-16	2,448 K	5,408 K Host Process for Setting Synchronization
shellExperienceNet.exe	2496	Suspended	13:51:04 08-Feb-16	35,100 K	83,280 K Windows Shell Experience Host
shost.exe	5380		13:49:41 08-Feb-16	8,296 K	25,912 K Shell Infrastructure Host
skypehost.exe	9536	Suspended	14:14:25 08-Feb-16	5,988 K	1,312 K Microsoft Slope
slack.exe	10960	< 0.01	13:53:06 08-Feb-16	49,148 K	79,972 K Slack
slack.exe	6956		13:53:19 08-Feb-16	24,900 K	36,336 K Slack
slack.exe	11184		13:53:19 08-Feb-16	3,848 K	11,764 K Slack
slack.exe	6028		13:53:28 08-Feb-16	60,180 K	76,900 K Slack
slack.exe	10800	< 0.01	13:53:41 08-Feb-16	91,628 K	116,100 K Slack
smss.exe	524		13:30:47 08-Feb-16	368 K	1,220 K Windows Session Manager
SnippingTool.exe	21836		14:52:49 09-Feb-16	3,756 K	34,024 K Snipping Tool
splwow64.exe	24100		12:11:14 09-Feb-16	4,952 K	16,552 K Print driver host for applications
spoolsy.exe	1348		13:31:42 08-Feb-16	13,024 K	25,424 K Spooler SubSystem App
sqlwriter.exe	2440		13:31:48 08-Feb-16	1,764 K	8,232 K SQL Server VSS Writer - 64 Bit
StandardCollector.Service.exe	15176		15:56:40 08-Feb-16	6,456 K	13,976 K Microsoft (R) Visual Studio Standard Collector
sublime_text.exe	11284		16:02:34 08-Feb-16	20,508 K	35,840 K Sublime Text
svchost.exe	104	< 0.01	13:31:22 08-Feb-16	9,848 K	23,996 K Host Process for Windows Services
svchost.exe	616	0.01	13:31:22 08-Feb-16	9,460 K	15,740 K Host Process for Windows Services
svchost.exe	1032	0.15	13:31:25 08-Feb-16	226,756 K	264,820 K Host Process for Windows Services
svchost.exe	1080	0.07	13:31:26 08-Feb-16	97,484 K	109,568 K Host Process for Windows Services
svchost.exe	1320	< 0.01	13:31:31 08-Feb-16	226,108 K	244,060 K Host Process for Windows Services
svchost.exe	1352		13:31:31 08-Feb-16	14,764 K	37,568 K Host Process for Windows Services
svchost.exe	1528	< 0.01	13:31:35 08-Feb-16	3,288 K	10,972 K Host Process for Windows Services
Command Line:
C:\WINDOWS\system32\svchost.exe + LocalService (LocalService)
Services:
COM= Event System [Event System]
Diagnostic Service Host [WolServiceHost]
Network Store Interface Service [net]
Network List Service [netprofm]
Secure Socket Tunneling Protocol Service [SstpSvc]
Windows Font Cache Service [FontCache]
WebClient [WebClient]
WinHTTP Web Proxy Auto-Discovery Service [WinHttpAutoProxySvc]
Windows License Manager Service [LicenseManager]
CPU Usage: 9.92%
</details>

图 1-9 默认显示进程树视图

（1）服务承载进程（例如 Svchost.exe）中运行的服务。

(2) 任务承载进程（例如 TaskHostw.exe）中运行的任务。
(3) 控制面板项和其他功能所用 Rundll32.exe 进程的目标。
(4) 承载于 Dllhost.exe 进程内的 COM 类信息（也叫作默认 COM+代理）。
(5) Windows Management Instrumentation (WMI) 承载进程, 例如 WMIPrvSE.exe 提供的程序信息 (WMI 的相关内容参见卷 2 的第 8 章)。
(6) Windows 应用进程（承载 Windows 运行时的进程，见 1.2.1 节中的 “Windows 运行时” 部分）的软件包信息。

我们可以通过下列操作简要尝试 Process Explorer 的功能。

(1) 注意, 承载服务的进程默认会以粉色高亮显示, 用户启动的进程会以蓝色高亮显示。若要更改颜色设置, 可打开 Options 菜单并选择 Configure Colors。
(2) 将鼠标指针悬停在进程的映像名称上方, 随后可通过工具提示看到完整路径。此外, 一些类型的进程会在工具提示中显示额外信息。

(3) 打开 View 下拉菜单并选择 Select Columns，随后添加 Image Path 列。

(4) 单击 Process 列头对进程排序。注意, 随后树形图会消失。(树形图和列排序这两个视图无法共存。) 再次单击 Process 列头可从 Z 到 A 逆序排序, 第三次单击可切换回树形图。

(5) 打开 View 菜单并反选 Show Processes from All Users, 即可只显示当前用户的进程。

(6) 打开 Options 菜单并选择 Difference Highlight Duration, 将数值改为 3s。随后启动一个 (任意的) 新进程, 注意, 新进程会以绿色高亮显示, 并持续 3s。退出这个新进程, 注意, 该进程会以红色高亮显示, 并持续 3s 后消失。这样可以方便地查看系统中进程的创建和退出。

(7) 双击进程并通过不同选项卡查看进程的属性信息。(下文不同实验将详细介绍此处显示的各类信息。)

## 1.2.4 线程

线程是位于进程中、供 Windows 调度执行的一种实体。如果没有线程，进程的程序将无法运行。线程包含下列基本要素。

（1）代表进程状态的一系列 CPU 寄存器内容。
（2）两个栈:一个供线程在内核模式下执行使用，另一个供线程在用户模式下执行使用。
（3）一个供子系统、运行时库以及 DLL 使用，名为线程本地存储（Thread-local Storage, TLS）的私有存储区域。
（4）一个名为线程 ID 的唯一标识符（该 ID 也是客户端 ID 的一部分，进行 ID 和线程 ID 是从同一个命名空间中生成的，因此绝对不会重叠）。

此外，线程有时也有自己的安全上下文，这也叫作令牌，主要被多线程服务器应用程序用于模仿所服务的客户端的安全上下文。

易失和非易失的寄存器以及私有存储区域组合在一起形成了线程的上下文。由于这些信息在不同架构的计算机上运行的 Windows 中都是不同的，因此从本质上来说，这种结构是和特定架构相关的。Windows 的 GetThreadContext 函数可供我们访问这种与架构有关的信息（也叫作 CONTEXT 块）。此外，每个线程还有自己的栈（由线程上下文中的栈寄存器部分指向）。

将执行过程从一个线程切换至另一个线程需要内核调度器的参与，这可能是一个高开销的操作，尤其是在两个线程需要频繁相互切换时。为了减少开销，Windows 实现了两种机制:纤程（fiber）和用户模式调度（User-mode Scheduling，UMS）线程。

![](images/page_34_image_4.webp)

注意 64 位版 Windows 中所运行 32 位应用程序的线程同时包含 32 位和 64 位上下文，并在需要时使用 Wow64（Windows on Windows 64-bit）将应用程序从 32 位模式切换为 64 位模式。这些线程会有两个用户栈和两个 CONTEXT 块，常规的 Windows API 函数会返回 64 位上下文，而 Wow64GetThreadContext 函数会返回 32 位上下文。Wow64 的相关内容参见卷 2 的第 8 章。

## 1. 纤程

纤程可以让应用程序不借助 Windows 内置的基于优先级的调度机制直接安排自己的线程的执行。纤程通常也可以叫作轻量线程（lightweight thread）。在调度方面，纤程对内核是不可见的，因为纤程是通过 Kernel32.dll 在用户模式下实现的。若要使用纤程，首先需要调用 Windows 的 ConvertThreadToFiber 函数，该函数会将线程转换为运行中的纤程。随后新转换的纤程可通过 CreateFiber 函数创建更多纤程。（每个纤程可以有自己的一组纤程。）但是与线程不同，纤程只有在调用 SwitchToFiber 函数并手动选择之后才能开始执行。新建的纤程将持续运行，直到退出或再次调用 SwitchToFiber 函数并选择运行其他纤程。有关纤程函数的详情可参阅 Windows SDK 文档。

![](images/page_34_image_8.webp)

注意 通常不建议使用纤程，因为它们对内核是不可见的。此外还有其他问题，例如由于同一个进程可以运行多个纤程，因此会共享线程本地存储（TLS）。虽然纤程也可以有纤程本地存储（Fiber-local Storage，FLS），但无法避免所有共享问题，并且 I/O 受限的纤程执行性能会非常差。此外纤程无法在多个进程上并发运行，因此仅限对多任务进行协调。大部分情况下，最好让 Windows 内核使用适合任务的不同线程处理调度问题。

## 2. 用户模式调度线程

用户模式调度（UMS）线程仅适用于64位Windows，提供了与纤程类似的基本用途，但避免了纤程的大部分不足之处。UMS线程有自己的内核线程状态，因此对内核可见，借此多个UMS线程即可发出阻塞的系统调用，并可共享或竞争资源。或者，当两个或更多UMS线程需要在用户模式下执行操作时，还可定期切换执行上下文（由一个线程将执行权让给另一个线程），这个过程可在用户模式下进行，无须调度器参与。从内核的角度来看，此时依然运行了相同的内核线程，没有任何变化。当UMS线程执行的操作需要进入内核（例如系统调用）时，可切换至它自己的专属内核模式线程（这一过程叫作定向上下文切换，即directed context switch）。虽然并发的UMS线程依然无法通过多个进程运行，但它们符合一种预抢占（pre-emptible）模式，所以并不是完全合作的关系。

虽然线程有自己的执行上下文,甚至一个进程中的每个线程都共享了该进程的虚拟地址空间（以及同属于该进程的其他资源），但一个进程中的所有线程都可完全读写访问该进程的虚拟地址空间。不过线程无法无意中引用到其他进程的地址空间，除非其他进程将自己的部分私有地址空间变成共享内存区（在 Windows API 中这叫作文件映射对象），或者除非一个进程有权打开另一个进程以使用跨进程内存函数，例如 ReadProcessMemory 和 WriteProcessMemory 函数（此时进程必须运行在同一个用户账户下，没有位于 AppContainer 或其他类型的沙箱中，并且除非目标进程有某种保护机制，否则默认即可访问）。

除了私有地址空间和一个或多个线程，每个进程还有自己的安全上下文，以及到文件、共享内存区，或互斥体（mutexes）、事件、信号量等同步对象等内核对象的打开的句柄列表，如图 1-10 所示。

![](images/page_35_image_4.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["进程"] --> B["VAD"]
  A --> C["线程"]
  A --> D["访问令牌"]
  
  subgraph sg["\"句柄表\""]
    direction TB
    E["对象"]
    F["对象"]
  end
  
  B --> E
  B --> F
  C --> F
  
  style A fill:#f9f9f9,stroke:#333,stroke-width:2px
  style E fill:#f9f9f9,stroke:#333,stroke-width:2px
```
</details>

图 1-10 进程及其资源

每个进程的安全上下文存储在一个名为访问令牌的对象中。进程访问令牌包含了进程的安全标识和凭据。默认情况下，线程没有自己的访问令牌，但可获取令牌以便让自己模仿另一个进程（包括远程 Windows 系统中的进程）的安全上下文，这一过程不会影响进程中的其他线程（进程和线程安全性的相关内容参见第 7 章）。

虚拟地址描述符（VAD）是一种数据结构，内存管理器用它追踪进程使用的虚拟地址，详见本书第5章。

## 1.2.5 作业

Windows 为进程模型提供了一种名为 “作业” 的扩展。作业对象的主要功能是将一组资源作为整体进行管理和操作。作业对象可用于控制某些属性，并对作业所关联的一个或多个进程加以限制。此外还可以为作业关联的所有进程，以及作业所关联但关联之后已经终止的所有进程记录基本的账户信息。在一定程度上，作业对象弥补了 Windows 在结构化进程树上的不足，同时很多时候它比 UNIX 那样的进程树更强大。

![](images/page_35_image_10.webp)

注意 Process Explorer 默认可使用棕色显示通过作业管理的进程，但该功能默认未启用（若要启用该功能，可打开 Options 菜单，选择 Configure Colors）。此类进程的属性页还提供了一个 Job 选项卡，可以显示有关作业对象自身的信息。

本书第 3 章将深入介绍进程和作业的内部结构，第 4 章将深入介绍线程和线程的调度算法。

## 1.2.6 虚拟内存

Windows 实现了一种基于平面（线性）地址空间的虚拟内存系统，让每个进程可以“觉得”自己能够获得一个极大的私有地址空间。虚拟内存为内存提供的逻辑视图可能与物理布局并不一致。在运行时，内存管理器可以（在硬件的协助下）对虚拟地址进行转换，即映射至实际存储了数据的物理地址。通过对保护和映射过程加以控制，操作系统即可确保进程之间不会相互影响，也不会覆写操作系统的数据。

由于大部分系统的物理内存数远少于进程运行过程中所需的虚拟内存总数,内存管理器需要对一些内存内容进行转换,即分页到磁盘上。将数据分页到磁盘上可以将物理内存释放给其他进程或操作系统自身使用。当线程需要访问被分页到磁盘上的虚拟地址时,虚拟内存管理器会将相关信息从磁盘重新加载到物理内存中。

应用程序无须专门调整即可利用分页功能所提供的好处,因为硬件的支持使得内存管理器可以在进程或线程不知道,也无须它们协助的情况下分页。在两个进程所使用的虚拟内存(见图1-11)中,部分依然映射在物理内存(Physical Memory RAM)中,另一部分则已被分页到磁盘上。注意,连续的虚拟内存块可能被映射到不连续的物理内存块。这些块也叫作页(page),每个页的默认大小为4 KB。

![](images/page_36_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph VirtualMem [虚拟内存]
  A1["Top Layer"] --> B1["Middle Layer"]
  A2["Bottom Layer"] --> B2["Bottom Layer"]
  A3["Top Layer"] --> C1["Middle Layer"]
  A4["Bottom Layer"] --> C2["Bottom Layer"]
  A5["Top Layer"] --> D1["Middle Layer"]
  A6["Bottom Layer"] --> D2["Bottom Layer"]
  A7["Top Layer"] --> E1["Middle Layer"]
  A8["Bottom Layer"] --> E2["Bottom Layer"]
  A9["Top Layer"] --> F1["Middle Layer"]
  A10["Bottom Layer"] --> F2["Bottom Layer"]
  A11["Top Layer"] --> G1["Middle Layer"]
  A12["Bottom Layer"] --> G2["Bottom Layer"]
  A13["Top Layer"] --> H1["Middle Layer"]
  A14["Bottom Layer"] --> H2["Bottom Layer"]
  A15["Top Layer"] --> I1["Middle Layer"]
  A16["Bottom Layer"] --> I2["Bottom Layer"]
  A17["Top Layer"] --> J1["Middle Layer"]
  A18["Bottom Layer"] --> J2["Bottom Layer"]
  A19["Top Layer"] --> K1["Middle Layer"]
  A20["Bottom Layer"] --> K2["Bottom Layer"]
  A21["Top Layer"] --> L1["Middle Layer"]
  A22["Bottom Layer"] --> L2["Bottom Layer"]
  A23["Top Layer"] --> M1["Middle Layer"]
  A24["Bottom Layer"] --> M2["Bottom Layer"]
  A25["Top Layer"] --> N1["Middle Layer"]
  A26["Bottom Layer"] --> N2["Bottom Layer"]
  A27["Top Layer"] --> O1["Middle Layer"]
  A28["Bottom Layer"] --> O2["Bottom Layer"]
  A29["Top Layer"] --> P1["Middle Layer"]
  A30["Bottom Layer"] --> P2["Bottom Layer"]
  A31["Top Layer"] --> Q1["Middle Layer"]
  A32["Bottom Layer"] --> Q2["Bottom Layer"]
  A33["Top Layer"] --> R1["Middle Layer"]
  A34["Bottom Layer"] --> R2["Bottom Layer"]
  A35["Top Layer"] --> S1["Middle Layer"]
  A36["Bottom Layer"] --> S2["Bottom Layer"]
  A37["Top Layer"] --> T1["Middle Layer"]
  A38["Bottom Layer"] --> T2["Bottom Layer"]
  A39["Top Layer"] --> U1["Middle Layer"]
  A40["Bottom Layer"] --> U2["Bottom Layer"]
  A41["Top Layer"] --> V1["Middle Layer"]
  A42["Bottom Layer"] --> V2["Bottom Layer"]
  A43["Top Layer"] --> W1["Middle Layer"]
  A44["Bottom Layer"] --> W2["Bottom Layer"]
  A45["Top Layer"] --> X1["Middle Layer"]
  A46["Bottom Layer"] --> X2["Bottom Layer"]
  A47["Top Layer"] --> Y1["Middle Layer"]
  A48["Bottom Layer"] --> Y2["Bottom Layer"]
  A49["Top Layer"] --> Z1["Middle Layer"]
  A50["Bottom Layer"] --> Z2["Bottom Layer"]
  end

  subgraph PhysicalMem [物理内存]
    B1
    B2
    B3
    B4
    B5
    B6
    B7
    B8
    B9
    B10
    B11
    B12
    B13
    B14
    B15
    B16
    B17
    B18
    B19
    B20
    B21
    B22
    B23
    B24
    B25
    B26
    B27
    B28
    B29
    B30
    B31
    B32
    B33
    B34
    B35
    B36
    B37
    B38
    B39
    B40
    B41
    B42
    B43
    B44
    B45
    B46
    B47
    B48
    B49
    B50
  end

  subgraph InferenceMem [进程A]
  I1["Start Node"] --> J1["End Node"]
  end

  subgraph InferenceMem [过程B]
  K1["Start Node"] --> L1["End Node"]
  end
```
</details>

图 1-11 通过分页将虚拟内存映射至物理内存

每种硬件平台的虚拟地址空间大小各异。在32位x86系统中，虚拟地址空间总数的理论最大值为4GB。默认情况下，Windows会将这一地址空间中较低的一半（从0x00000000到0x7FFFFFFF）分配给进程，作为进程独有的私有存储，并将较高的一半（从0x80000000到0xFFFFFFF）分配给自己作为受保护的操作系统内存使用。较低一半的映射会通过变化体现当前执行进程的虚拟地址空间，但较高一半的（大部分）映射总是由操作系统的虚拟内存组成的。Windows支持的启动选项，例如引导配置数据库（详见第6章）中的increaseuserva修饰符可以让运行带有特殊标记程序的进程最多使用3GB的私有地址空间，仅为操作系统保留1GB。（这里的“特殊标记”是指必须在可执行文件映像的头部设置大地址空间感知标记。）该方式可以让数据库服务器等应用程序将大部分数据库内容保留在进程的地址空间中，减少将数据库视图的子集映射至磁盘的需求，进而改善整体运行性能(不过在某些情况下，系统缺少 1 GB 空间可能导致更严重、影响整个系统的性能问题)。32 位 Windows 支持的两种典型的虚拟地址空间布局如图 1-12 所示。(increaseuserva 选项可以让带有大地址空间感知标记的可执行映像使用介于 2 GB～3 GB 内的任意数量的虚拟内存。)

![](images/page_37_image_3.webp)

<details>
<summary>text_image</summary>

高位地址
32位默认值
32位可选值
低位地址
1 GB
系统空间
2 GB
用户进程
空间
3 GB
用户进程
空间
</details>

图 1-12 32 位 Windows 支持的两种典型的虚拟地址空间布局

虽然 3 GB 的虚拟地址空间好过 2 GB，但依然不足以映射非常大（数吉比特的规模）的数据库。为了在 32 位系统上解决这一问题，Windows 提供了一种名为地址窗口化扩展（Address Windowing Extension，AWE）的机制，可以让 32 位应用程序最多分配 64 GB 的物理内存，随后将视图或窗口映射至自己的 2 GB 虚拟地址空间中。虽然 AWE 将虚拟内存到物理内存的映射关系的管理负担转移到了开发者身上，但确实满足了直接访问更多物理内存的需求，具体数量甚至超过了 32 位进程地址空间一次可以容纳的上限。

64 位 Windows 为进程提供了更大的地址空间:在 Windows 8.1、Windows Server 2012 R2 以及后续系统中最大可达 128 TB。图 1-13 展示了简化后的 64 位系统地址空间布局结构图（见第 5 章）。注意，这个大小并不代表平台架构自身的局限。64 位系统地址空间是 2 的 64 次方，即 16 EB（1 EB=1024 PB，即 1048576 TB），但目前的 64 位硬件本身存在局限，限制了地址空间的大小。图 1-13 中的未映射区域远远大于已映射区域（在 Windows 8 上大了约 100 万倍），因此该图（远远）不是按比例呈现的。

![](images/page_37_image_7.webp)

<details>
<summary>text_image</summary>

高位地址
64位 (Windows 8)
8 TB
系统空间
未映射空间
8 TB
用户进程
空间
64位 (Windows 8.1+)
128 TB
系统空间
未映射空间
128 TB
用户进程
空间
低位地址
</details>

图 1-13 简化后的 64 位系统地址空间布局结构图

有关内存管理器实现的具体细节，包括地址转换的工作原理和 Windows 管理物理内存的方法，请参阅第 5 章。

## 1.2.7 内核模式和用户模式

为防止用户应用程序访问或修改操作系统的重要数据，Windows 使用了两种处理器访问模式（其实运行 Windows 的处理器可能支持更多模式）:用户模式和内核模式。用户应用程序代码运行在用户模式下，而操作系统代码（如系统服务和设备驱动程序）运行在内核模式下。内核模式这种处理器执行模式允许访问所有的系统内存和 CPU 指令。一些处理器会使用代码特权级（code privilege level）或 Ring 级这样的术语区分不同的模式，但也有处理器使用诸如监管模式（supervisor mode）和应用程序模式这样的术语加以区分。无论如何称呼，通过为操作系统内核提供高于用户模式应用程序的特权级，处理器可以为操作系统的设计者提供必要的基础，确保行为不端的应用程序不会影响到整个系统的可靠性。

![](images/page_38_image_4.webp)

注意 为保护系统代码和数据不被低特权代码无意或恶意覆写，x86 和 x64 处理器架构定义了 4 个特权级（Ring）。Windows 为内核模式使用了特权级 0（Ring 0），为用户模式使用了特权级 3（Ring 3）。Windows 只使用两个特权级，原因在于一些硬件架构，例如目前的 ARM 以及以前的 MIPS/Alpha 仅实现了两个特权级。选择这样的“最低标杆”有助于获得更高效、可移植性更高的架构，尤其是考虑到 x86/x64 架构的其他 Ring 级无法提供与 Ring 0/Ring 3 相同程度的保障和区分。

虽然每个 Windows 进程都有自己的私有内存空间，但是内核模式的操作系统和设备驱动程序代码共享了同一个虚拟地址空间。虚拟内存中的每个页都会通过标签指明处理器必须用哪种访问模式读取或写入该页。系统空间中的内存页只能从内核模式访问，而用户地址空间中的所有页可以从用户模式和内核模式访问。只读页（如包含静态数据的页）在任何模式下都不可写入。此外，对于支持不可执行内存保护功能的处理器，Windows 会将页包含的数据标记为不可执行，这样可以防止疏忽或恶意代码在数据区域中执行 [前提是数据执行保护（Data Execution Prevention，DEP）功能已启用]。

对于在内核模式下运行的组件，Windows 对它们使用的私有读/写系统内存不提供任何保护。换句话说，一旦处于内核模式，操作系统和设备驱动程序代码就可以完整访问系统空间内存，并可绕过 Windows 安全机制访问各种对象。因为 Windows 操作系统有大量代码运行在内核模式下，所以运行于内核模式的组件必须仔细设计和测试，以确保不会违反系统安全机制或导致系统不稳定。

这种缺乏保护的特性也使得我们在加载第三方设备驱动程序时需要更加慎重，尤其是第三方设备驱动程序不包含数字签名，因为一旦进入内核模式，驱动程序就可以完整访问操作系统的所有数据。这也是从 Windows 2000 开始进行驱动程序签名机制的原因之一。如果用户试图安装不带签名的即插即用驱动程序，该机制会警告（如果修改了默认设置，还可以阻止）用户（驱动程序签名的相关内容参见第 6 章），但该机制不会影响其他类型的驱动程序。此外还有一种名为驱动程序验证程序的机制可以帮助设备驱动程序开发者查找 bug，例如可能导致安全或稳定性问题的缓冲区溢出和内存泄露（第 6 章也介绍了驱动程序验证程序）。

在 64 位和 ARM 版本的 Windows 8.1 中，内核模式代码签名（Kernel Mode Code Signing, KMCS）策略会要求所有设备驱动程序（不光是即插即用驱动程序）必须包含数字签名，且签名所用的加密密钥必须来自大型证书颁发机构。用户无法明确强制安装不包含签名的驱动程序，哪怕以管理员身份也无法安装。然而这其中存在一个例外:该限制可手动禁用。这是为了让开发者自行签名并测试驱动程序，但这种模式下的桌面墙纸会带有“测试模式”字样的水印，同时某些数字化版权管理（Digital Rights Management，DRM）功能会被禁用。

在 Windows 10 中，微软还实现了更重大的改动，这一改动会在 Windows 10 首发一年后通过 7 月年度更新（版本 1607）强制应用。从这次更新开始，所有新的 Windows 10 驱动程序必须使用两家指定证书颁发机构之一提供的证书进行数字签名，同时必须使用 SHA-2 扩展验证（Extended Validation，EV）硬件证书，不能继续使用基于文件的普通 SHA-1 证书及其 20 个授权。一旦进行 EV 签名，硬件驱动程序必须通过 System Device（SysDev）门户提交给微软并进行认证签名（attestation signing），借此驱动程序将获得微软的数字签名。因此内核将只接受带有微软签名的 Windows 10 驱动程序，除了前文提到的测试模式外全无例外。在 Windows 10（2015 年 7 月）发布之前签名的驱动程序可以继续使用普通签名加载，至少目前还允许。

对于 Windows Server 2016，这个操作系统采取了更严格的要求。在前文提到的 EV 要求的基础上，仅仅提供认证签名还不够。如果服务器系统要加载 Windows 10 驱动程序，驱动程序必须通过严格的 Windows 硬件质量实验室（Windows Hardware Quality Labs, WHQL）认证。这一认证已包含在硬件兼容性工具包（Hardware Compatibility Kit, HCK）中，目前已可接受正式评估。只有包含 WHQL 签名的驱动程序（对系统管理员来说，这样的驱动程序在兼容性、安全性、性能和可靠性方面更有保障）可以在此类系统中加载。总而言之，减少允许载入内核模式内存的第三方驱动程序数量有助于大幅提升系统的稳定性和安全性。

某些供应商、平台甚至企业配置的 Windows 可以配置任意数量的此类定制化签名策略，例如可以使用 Device Guard 技术，我们会在 7.3.2 节简要介绍该技术。因此哪怕对于 Windows 10 客户端系统，企业也可能需要 WHQL 签名的驱动程序，否则可能需要忽略 Windows Server 2016 对这一属性的需求。

第 2 章会提到，用户应用程序在调用系统服务时，必须从用户模式切换至内核模式。例如，Windows 的 ReadFile 函数最终需要调用 Windows 中实际负责从一个文件中读取数据的内部例程。由于该例程需要访问内部的系统数据结构，因此必须运行在内核模式下。此时可以使用一个专门的处理器指令触发器从用户模式切换至内核模式，借此让处理器进入内核中的系统服务分发代码。随后需要调用 Ntoskrnl.exe 或 Win32k.sys 中相应的内部函数。在将控制权返回给用户线程前，处理器模式会重新切换到用户模式。这样操作系统就可以保护自己及其数据不被用户进程读取和修改。

![](images/page_39_image_7.webp)

注意 从用户模式到内核模式（以及反向的）的切换严格来说不会影响线程的调度。模式转换并非上下文切换。系统服务分发的相关内容参见第2章。

因此，在用户线程的完整执行过程中，部分时间处于用户模式、部分时间处于内核模式是正常现象。实际上，由于图形和窗口系统的大部分时间也运行在内核模式下，因此图形密集型应用程序处于内核模式的时间远远超过处于用户模式的时间。这个特性很好测试:运行微软画图等图形密集型应用程序，并使用表 1-3 列出的某个性能计数器观察该程序在用户模式和内核模式下的时间分配。更高级的应用程序也许会使用其他新技术，如 Direct2D 和 DirectComposition，这些技术可以在用户模式下执行大部分计算，只将原始的画面数据发送到内核，借此减少在用户和内核模式之间切换所需的时间。

表 1-3 与不同模式有关的性能计数器

| 对象:计数器 | 功能 |
| --- | --- |
| Processor:% Privileged Time | 在指定间隔内,单个CPU(或所有CPU)在内核模式下运行的时间所占百分比 |
| Processor:% User Time | 在指定间隔内,单个CPU(或所有CPU)在用户模式下运行的时间所占百分比 |
| Process:% Privileged Time | 在指定间隔内,进程中的线程在内核模式下运行的时间所占百分比 |
| Process:% User Time | 在指定间隔内,进程中的线程在用户模式下运行的时间所占百分比 |
| Thread:% Privileged Time | 在指定间隔内,线程在内核模式下运行的时间所占百分比 |
| Thread:% User Time | 在指定间隔内,线程在用户模式下运行的时间所占百分比 |

## 实验:内核模式和用户模式

我们可以使用性能监视器查看系统分别在内核模式和用户模式下执行花了多少时间。其具体步骤如下。

（1）在 Start 菜单中输入 Run Performance Monitor（输入完成前应该就可以显示出建议）启动性能监视器。
（2）在左侧树形图中的 Performance/Monitoring Tools 下选择 Performance Monitor 节点。
（3）若要删除显示 CPU 运行总时间的默认计数器，可单击工具栏上的 Delete 按钮，或按 Delete 键。
(4) 单击工具栏上的 Add 按钮。
（5）展开 Processor Monitor 选项，单击% Privileged Time 计数器，随后在按住 Ctrl 键的同时单击% User Time 计数器。
(6) 单击 Add 按钮，然后单击 OK 按钮。
(7) 打开命令提示符窗口, 输入 dir \\%computername%\c\$ /s, 对 C 盘进行目录扫描, 如图 1-14 所示。
(8) 操作完成后关闭该工具。

我们也可以通过任务管理器快速查看相关信息。选择 Performance 选项卡，右击 CPU 图表，并在弹出的菜单中选择 Show Kernel Times，随后 CPU 用量图会通过浅蓝色阴影显示内核模式使用的 CPU 时间。

若要查看性能监视器自己对内核时间和用户时间的使用量, 可再次运行该工具, 但这次为系统中的每个进程添加进程计数器% User Time 和% Privileged Time。

（1）如果尚未运行，请再次启动性能监视器。（如果已经运行，可右击图表区域并选择 Remove All Counters，将其恢复为空白界面。）
(2) 单击工具栏上的 Add 按钮。
(3) 在可用计数器选区中展开 Process 选项。
(4) 选择% Privileged Time 和% User Time 计数器。

![](images/page_41_chart_2.webp)

<details>
<summary>line</summary>

| Metric | Value |
| --- | --- |
| Last | 18.743 |
| Average | 24.653 |
| Minimum | 15.472 |
| Maximum | 40.988 |
| Duration | 1:40 |
</details>

图 1-14 对 C 盘进行目录扫描

（5）在实例对话框中选中几个进程（如mmc、csrss和Idle）。
(6) 单击 Add 按钮，随后单击 OK 按钮。
(7) 快速来回移动鼠标指针。
(8) 按快捷键 Ctrl+H 打开高亮模式，随后选中的计数器将以黑色线条显示。
(9) 滚动到计数器列表尾部, 找出在移动鼠标指针时线程正运行的进程, 并留意它们是运行在用户模式还是内核模式。

移动鼠标指针时，应该可以在性能监视器中看到，mmc 进程的实例列对应的内核模式和用户模式时间都有所增加。这是因为该进程的应用程序代码是在用户模式下执行的，但需要调用运行在内核模式的 Windows 函数。此外还可以看到，移动鼠标指针的同时，csrss 进程会产生内核模式的线程活动，这是因为负责处理键盘和鼠标输入的 Windows 子系统的内核模式原始输入线程实际上是附加到该进程的。（有关系统线程和子系统的详细信息可参阅第 2 章。）最后，还可以看到 Idle 进程将近 100% 的时间都用在了内核模式，但这并不是一个真正的进程，而是一个用于统计 CPU 空闲周期的假进程。从 Idle 进程的线程运行模式可以看到，当 Windows 不执行任何操作时，它将运行在内核模式下。

## 1.2.8 虚拟机监控程序

近些年，应用程序和软件开发模式方面有了很大变化，例如云服务的出现和无处不在的物联网设备。这些新趋势推动着操作系统和硬件供应商必须设法以更高效的方式通过宿主机硬件实现来宾操作系统的虚拟化，例如可能需要通过服务器场托管多个租户，用一台服务器运行100个相互隔离的网站，甚至让开发者无须购买专属硬件即可测试几十种不同的操作系统。用户对虚拟化技术的速度、效率和安全性提出了更高的要求，进而催生了新的计算模式和软件理论。实际上，当今的一些软件，例如Docker，本身就得到了Windows 10和Server 2016的支持，可以运行在容器中，进而获得全面隔离的虚拟机环境，借此运行同一个应用程序栈或框架来实现来宾/宿主机模式的革新。

为了提供此类虚拟化服务，几乎所有现代化的解决方案都会用到虚拟机监控程序（hypervisor），这是一种特殊的高特权组件，可对计算机的所有资源，从虚拟内存和物理内存到设备中断，甚至到PCI和USB设备实现虚拟化和隔离。Hyper-V就是这样的一种虚拟机监控程序，Windows 8.1以及后续版本中的Hyper-V客户端功能就是通过这项技术实现的。该技术的其他竞争产品，例如Xen、KVM、VMware和VirtualBox也都实现了自己的虚拟机监控程序，并且各有优劣。

由于高特权的本质特征和能够比系统内核获得更广泛的访问权，虚拟机监控程序除了可以运行其他操作系统组成的多个来宾实例外，还提供了另一个重要价值:保护并监视单一主机实例，借此提供比内核更完善的担保和保障。在 Windows 10 中，微软就使用 Hyper-V 虚拟机监控程序提供了一系列基于虚拟化的安全性（Virtualization Based Security，VBS）的新服务。

Device Guard（设备防护）。相比仅使用 KMCS，通过虚拟机监控程序代码完整性（HVCI）可提供更强大的代码签名保证，并可对 Windows 操作系统的用户模式和内核模式代码提供定制的签名策略。
Hyper Guard（超防护）。可保护与内核及虚拟机监控程序有关的重要数据结构和代码。
Credential Guard（凭据防护）。可防止未经授权访问域账户的凭据和密文，并可与生物验证机制配合使用。
Application Guard（应用程序防护）。可为 Microsoft Edge 浏览器提供更强大的沙箱机制。
Host Guardian（主机保护者）和 Shielded Fabric（受防护的构造）。可借助虚拟 TPM（v-TPM）保护虚拟机，防范来自基础设施的威胁。

另外，Hyper-V 虚拟机监控程序还可针对漏洞以及其他类型的攻击提供重要的内核级缓解措施。所有这些技术最重要的优势在于，与以往基于内核的安全措施不同，这些技术更不易于受到恶意或质量不佳的驱动程序（无论驱动程序是否带有数字签名）的威胁。因此面对日新月异的攻击方式，这些功能的适应性更强。这一切要归功于虚拟机监控程序所实现的虚拟信任级别（Virtual Trust Level，VTL）。由于常规操作系统及其组件都运行在 VTL 0（较低特权）模式下，但这些 VBS 技术运行在 VTL 1（更高特权）模式下，因此就算在内核模式下运行的代码也不会威胁到这些技术。因此，相关代码会在 VTL 0 特权空间中获得妥善保护。对于这种方式，可以将 VTL 看作与处理器的特权级别形成了正交关系:内核模式和用户模式都位于自己的 VTL 中，虚拟机监控程序负责管理不同 VTL 的特权。本书第 2 章将进一步介绍得到虚拟机监控程序辅助的系统架构，第 7 章将详细介绍这些 VBS 安全机制。

## 1.2.9 固件

Windows 组件对操作系统和系统内核的安全程度的依赖性与日俱增，而系统内核的安全性取决于虚拟机监控程序所提供的保护。那么这就会产生一个问题:如何确保虚拟机监控程序组件可以安全地加载并验证其内容。通常这是启动加载程序（boot loader）的职责，但启动加载程序本身也需要获得同等程度的验证检查，导致不同组件间的信任关系日趋复杂。

那么又该如何通过根信任链保证启动过程是可靠且不受影响的？在现代化的 Windows 8 和后续系统中，这是通过系统固件实现的，但前提是必须使用基于 UEFI 且获得了认证的系统。作为 Windows 的一项规定，同时也是 UEFI 标准的一部分，必须通过安全启动对与启动有关的软件的签名质量提供强保证和要求。通过这样的验证过程，即可确保从启动过程的一开始，Windows 组件就能以安全的方式加载。此外诸如受信任平台模块（Trusted Platform Module，TPM）等技术也可以度量整个启动过程，并提供相应的证明（本地或远程证明）。通过业内合作，微软负责解决 UEFI 安全启动组件中有关启动软件出错或被攻陷的黑、白名单的问题，同时 Windows Update 现在也可以提供固件更新。虽然有关固件的介绍要留在卷 2 第 11 章介绍，但在此至少有必要通过这些技术所能提供的保障，理解它们对现代化 Windows 架构起到的重要作用。

## 1.2.10 终端服务和多会话

终端服务是指 Windows 通过一个系统为多个交互式用户会话提供支持的能力。远程用户可以借助 Windows 终端服务在其他计算机上建立会话，登录服务器并运行应用程序。随后服务器会将图形用户界面（Graphical User Interface，GUI）传输给客户端（以及其他可配置的资源，如音频和剪贴板），客户端会将用户输入回传给服务器。（类似于 X Window 系统，Windows 允许在服务器系统上运行特定应用程序，并将显示画面传输给远程客户端，但不需要将整个桌面传输到远端。）

第一个会话通常是服务会话，即会话0，其中包含系统服务承载进程（详见卷2第9章）。在计算机上通过控制台物理登录建立的第一个会话是会话1，随后可通过远程桌面连接程序（Mstsc.exe）或快速用户切换功能建立更多会话。

Windows 客户端版本只允许一个远程用户连接到计算机，如果连接时已经有人登录控制台，则工作站会被锁定。也就是说，谁都可以通过本地或远程的方式使用计算机，但不能同时使用。包含 Windows Media Center 的 Windows 版本可允许一个交互式会话以及最多 4 个 Windows Media Center 扩展器会话。

Windows 服务器系统支持两个并发远程连接。这是为了便于进行远程管理，例如所用的管理工具可能要求用户登录到被管理的计算机。如果具备必要的许可并且配置为终端服务器，则可支持更多远程会话。

所有 Windows 客户端版本可支持多个会话，这些会话可在本地通过名为快速用户切换的功能创建，但一次只能使用一个会话。当用户选择断开自己的会话而不是注销时（例如打开 Start 菜单，单击当前用户，然后在子菜单中单击 Switch Account，或在按住 Windows 键的同时按 L 键，然后从屏幕底部中间选择另一个账户），当前会话（即会话中运行的所有进程，以及用于描绘该会话的所有进程级数据结构）依然会在系统中保持活跃，此时系统会返回登录界面（如果尚不位于该界面的话）。如果是新用户登录，随后将创建一个新的会话。

对于希望感知自己是否在终端服务会话中运行的应用程序，可以通过一系列 Windows API 以编程的方式检测，并能对终端服务的不同方面进行控制。（详情可参阅 Windows SDK 文档和远程桌面服务 API。）

本书第 2 章将简要介绍会话的创建方式，并通过几个实验告诉大家如何使用包括内核模式调试器在内的各种工具查看会话信息。卷 2 第 8 章将介绍系统对象名称空间是如何以会话为基础建立实例的，以及应用程序如何才能知道自己在同一个系统中是否运行有其他实例。最后，本书第 5 章将介绍内存管理器如何建立并管理会话数据。

## 1.2.11 对象和句柄

在 Windows 操作系统中，内核对象是指某个静态定义的对象类型的单个运行时实例。对象类型由一个系统定义的数据类型、针对该数据类型执行操作的函数，以及一组对象属性构成。如果需要开发 Windows 应用程序，可能会遇到很多概念，例如进程、线程、文件、事件对象等。这些对象都是基于 Windows 创建和管理的底层对象。在 Windows 中，进程实际上是进程对象类型的实例，文件是文件对象类型的实例，以此类推。

对象属性是对象中的数据字段，这些字段定义了对象的部分状态。例如，进程类型的对象就会通过属性包含进程 ID、基本调度优先级，以及访问令牌对象的指针。对象方法是指操作对象的手段，通常可用于读取或更改对象属性。例如，某个进程的 Open 方法可接受进程标识符作为输入，并将返回到对象的指针作为输出。

![](images/page_44_image_8.webp)

注意 使用内核对象管理器创建对象时，调用方需要提供一个名为 ObjectAttribute 的参数，该参数与本书中一般意义上的“对象属性”其实是两回事。

对象和普通数据结构之间最本质的差异在于对象的内部结构是不透明的。我们必须调用对象服务才能获得对象中存储的数据，或将外部数据放入对象，而不能直接读取或更改对象内部的数据。这个差异将对象的底层实现与单纯只是使用这些对象的代码有效地区分开了，借此就可以随时很轻松地更改对象的具体实现。

借助对象管理器这个内核组件，对象拥有可以方便地完成下列四大重要操作系统任务的能力。

为系统资源提供易于理解的名称。
跨越进程共享资源和数据。
保护资源免遭未经授权的访问。
引用跟踪，借此系统可以识别某个对象什么时候不再使用，以便自动释放。

Windows 操作系统中并非所有数据结构都是对象。只有需要共享、保护、命名或（通过系统服务）对用户模式程序可见的数据才有必要放在对象中。只由操作系统的一个组件来实现内部函数的数据结构不能叫作对象。对象和句柄（指向对象的引用）将在卷 2 第 8 章详细介绍。

## 1.2.12 安全性

Windows 从设计之初就充分考虑了安全性，可满足政府与业界各类正式的安全评级需求，如 Common Criteria for Information Technology Security Evaluation（CCITSE）规范。达到政府认可的安全评级，可以让操作系统在相关领域内更有竞争力。当然，其中的很多功能能为任何多用户系统带来好处。

Windows 的核心安全功能包括以下几个方面。

为文件、目录、进程、线程等所有可共享的系统对象提供酌情决定（按需获知）并且强制应用的保护。
针对主体或用户，以及他们发起的操作执行安全审核与问责。
登录时的用户身份验证。
防止用户未经授权访问其他用户已经撤销分配的资源，例如空闲内存或磁盘。

Windows 针对对象提供了 3 种形式的访问控制。

酌情决定的访问控制。大多数人在想到操作系统的安全性时，首先会想到这种保护机制。通过这种方法，对象（例如文件或打印机）的所有者可以允许或拒绝他人访问。用户登录时可以获得一系列的安全凭据，也叫作安全上下文。当用户试图访问某个对象时，系统会将他们的安全上下文与所要访问对象的访问控制列表进行对比，进而判断该用户是否有权执行所请求的操作。在 Windows Server 2012 和 Windows 8 中，这种酌情决定的控制机制还通过基于属性的访问控制（也叫作动态访问控制）进一步加强。不过资源的访问控制列表并不一定要识别个别用户和组，还可以识别允许访问资源所需具备的属性或声明，例如“许可级别:顶级机密”或“资历:10 年”。通过借助 Active Directory 解析 SQL 数据库和架构自动获得这样的属性，这种更优雅、灵活的安全模型可以帮助组织摆脱手动管理组以及组层次结构的烦琐工作。

特权访问控制。在酌情决定的访问控制无法完全满足需求时，这也是种必要机制。这种方法可以确保在所有者不可用时，他人依然可以访问受保护的对象。例如，如果某位员工离职，管理员需要通过某种方式访问以前只能被该员工访问的文件，此时管理员可以在 Windows 中获取文件的所有权，随后即可按需管理文件的访问权。
强制完整性控制。如果需要为同一个用户账户访问的受保护对象提供额外的安全控制，此时就需要使用这种机制。很多技术都用到了这一机制，例如为 Windows 应用提供的沙箱机制（参阅下文讨论），通过用户配置为受保护模式的 Internet Explorer（以及其他浏览器）提供隔离，以及保护提权后的管理员账户创建的对象不被未经提权的管理员账户访问等（有关用户账户控制的详情可参阅第 7 章）。

从 Windows 8 开始，系统会使用一种名为 AppContainer 的沙箱承载 Windows 应用，这种技术可以在不同 AppContainer 之间，以及 AppContainer 与非 Windows 应用进程之间实现隔离。AppContainer 中的代码可以通过 Broker（使用用户凭据运行的未隔离进程）通信，有时候还可以与其他 AppContainer 或进程通过 Windows 运行时所提供的完善定义的协定通信。例如 Microsoft Edge 浏览器就是一个完全符合这些措施的例子，它运行在 AppContainer 中，因此可防止自己边界范围内运行的恶意代码，从而提供更好的保护。此外第三方开发者也可以通过类似方法，利用 AppContainer 隔离自己开发的非 Windows 应用类型的应用程序。相比传统编程范式，AppContainer 模型有了巨大变化，从传统的多线程单进程的应用程序实现转变为多进程的实现。

Windows API 接口全面融入了各种安全机制。Windows 子系统通过与操作系统类似的做法实现了基于对象的安全模型:为共享的 Windows 对象设置 Windows 安全描述符，防止未经授权访问。当应用程序首次试图访问一个共享对象时，Windows 子系统会验证应用程序的权限。如果安全检查通过，Windows 子系统将允许应用程序继续访问。

有关 Windows 安全性的详细介绍请参阅第 7 章。

## 1.2.13 注册表

只要用过 Windows 操作系统，那么肯定听说过甚至使用过注册表。谈到 Windows 内部原理免不了会提到注册表，因为注册表这个系统数据库中包含了启动和配置系统必需的信息、控制 Windows 运行的系统级软件设置、安全数据库，以及要使用的屏幕保护程序等每个用户配置信息。注册表还为内存中的易失数据提供了访问接口，例如系统当前的硬件状态（加载了哪些设备驱动程序、驱动程序使用了哪些资源等）。此外还有 Windows 性能计数器。性能计数器实际上并不真正位于注册表中，但可通过注册表函数访问（其实还有一个更新、更好用的 API 可用来访问性能计数器）。有关如何通过注册表访问性能计数器的详细信息可参阅卷 2 第 9 章。

虽然很多 Windows 用户和管理员永远不需要直接面对注册表（因为大部分配置选项都可通过标准的管理工具查看或更改），但注册表依然是一个很实用的 Windows 内部信息来源，其中包含了很多可以影响系统性能和行为的设置。本书在介绍不同系统组件时，也会涉及相关注册表键的介绍。本书涉及的大部分注册表键都位于系统级的配置根键 HKEY\_LOCAL\_MACHINE 下，该根键通常可简称为 HKLM。

![](images/page_46_image_7.webp)

警告 直接更改注册表设置时必须非常小心，任何改动都可能对系统性能产生不利影响，甚至可能导致系统无法正常启动。

有关注册表及其内部结构的详细信息请参阅卷2第9章。

## 1.2.14 Unicode

Windows 与大部分其他操作系统有一个巨大的不同:Windows 中大部分内部文本字符串是以 16 位宽的 Unicode 字符串（从技术上来看其实使用了 UTF-16LE，本书中提到的 “Unicode” 若无另行说明均指 UTF-16LE）存储和处理的。Unicode 是一种国际化的字符集标准，为全世界大部分已知字符集定义了唯一值，可为每种字符提供 8 位、16 位，甚至 32 位的编码。

由于很多应用程序处理的是 8 位（单字节）的 ANSI 字符串，因此很多 Windows 函数可通过两个入口点接受字符串参数:一个 Unicode（16 位宽字符）版本，以及一个 ANSI（8 位窄字符）版本。如果调用窄字符版本的 Windows 函数，则可能会对性能有微弱影响，因为输入的字符串参数需要先转换为 Unicode，然后才能被系统处理，并将输出参数从 Unicode 转换为 ANSI，最后才返回给应用程序。因此，如果需要在 Windows 上运行老版本的服务或代码，但相关代码是使用 ANSI 字符串编写的，Windows 会将 ANSI 字符转换为 Unicode 以供自己使用。然而 Windows 绝对不会转换文件内部的数据，需要由应用程序决定数据需要存储为 Unicode 还是 ANSI 的形式。

无论什么语言，任何版本的 Windows 都包含相同的函数。但 Windows 并未提供不同语言的版本,而是使用了一套全球统一的二进制代码,因此一次安装即可支持多种语言(需要额外安装语言包)。应用程序也可以利用同一套 Windows 函数,让同一份全球统一的应用程序二进制代码支持多种语言。

![](images/page_47_image_3.webp)

注意 旧的 Windows 9x 操作系统无法原生支持 Unicode。而这也是为函数创建 ANSI 和 Unicode 两个版本的另一个原因。例如，Windows API 函数 CreateFile 根本不是函数，而是一种可扩展为 CreateFileA（ANSI）或 CreateFileW [Unicode，其中 “W” 代表 “Wide”（宽）] 两个函数的宏。具体扩展为哪一个取决于一个名为 UNICODE 的编译常数。该常数默认是在 Visual Studio C++ 项目中定义的，因为 C++ 在使用 Unicode 函数时可以获得更多好处。然而也可以使用显式函数名称代替相应的宏。下列实验将展示函数之间的这种配对关系。

## 实验:查看导出的函数

在这个实验中，我们将使用 Dependency Walker 工具查看 Windows 子系统 DLL 导出的函数。

（1）下载 Dependency Walker。如果使用 32 位系统，请下载 32 位版本的 Dependency；如果使用 64 位系统，请下载 64 位版本的 Dependency。随后将下载的 ZIP 文件解压缩到方便的位置。
（2）运行该工具（depends.exe），随后打开 File 菜单并选择 Open，浏览到 C:\Windows\System32 目录（假设 Windows 安装在 C 盘），选中 kernel32.dll 文件并单击 Open 按钮。
(3) Dependency Walker 可能会显示一条警告信息，忽略即可。
(4) 出现一系列横向和纵向分隔的视图, 然后在左上角的视图中选中 kernel32.dll。
(5) 留意顶部右侧的第二个视图, 该视图列出了 kernel32.dll 导出的所有可用函数。单击 Function 列表头按照名称对函数排序。随后找到 CreateFileA 函数, 还可以在下方较近的位置找到 CreateFileW 函数, 如图 1-15 所示。

![](images/page_47_image_13.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["KERNEL32.DLL"] --> B["PI"]
  B --> C["Ordinal^"]
  C --> D["Hint"]
  D --> E["Function^"]
  E --> F["Entry Point"]
  subgraph Processing_1
  G["E"] --> H["Ordinal"]
  H --> I["Hint"]
  I --> J["Function^"]
  J --> K["Entry Point"]
  end
  
  subgraph Processing_2
  L["C"] --> M["182 (0x00B6)"]
  M --> N["181 (0x00B5)"]
  N --> O["CreateFiber"]
  O --> P["0x0002DEF0"]
  P --> Q["C"]
  Q --> R["183 (0x00B7)"]
  R --> S["182 (0x00B6)"]
  S --> T["CreateFiberEx"]
  T --> U["0x0002DF00"]
  U --> V["C"]
  V --> W["184 (0x00B8)"]
  W --> X["183 (0x00B7)"]
  X --> Y["CreateFile2"]
  Y --> Z["0x0002D890"]
  end
  
  subgraph Processing_3
  AA["C"] --> AB["185 (0x00B9)"]
  AB --> AC["184 (0x00B8)"]
  AC --> AD["CreateFileA"]
  AD --> AE["0x0002D870"]
  AE --> AF["C"]
  AF --> AG["186 (0x00BA)"]
  AG --> AH["185 (0x00B9)"]
  AH --> AI["CreateFileMappingA"]
  AI --> AJ["0x00021810"]
  end
  
  subgraph Processing_4
  AK["C"] --> AL["187 (0x00BB)"]
  AL --> AM["186 (0x00BA)"]
  AM --> AN["CreateFileMappingFromApp"]
  AN --> AO["api-ms-win-core-memory-Il-1-1.Create"]
  AO --> AP["C"]
  AP --> AQ["188 (0x00BC)"]
  AQ --> AR["187 (0x00BB)"]
  AR --> AS["CreateFileMappingNumaA"]
  AS --> AT["0x00040C70"]
  end
  
  subgraph Processing_5
  AU["C"] --> AV["189 (0x00BD)"]
  AV --> AW["188 (0x00BC)"]
  AW --> AX["CreateFileMappingNumaW"]
  AX --> AY["0x00045930"]
  end
  
  subgraph Processing_6
  AZ["C"] --> BA["190 (0x00BE)"]
  BA --> BZ["189 (0x00BD)"]
  BZ --> BX["CreateFileMappingW"]
  BX --> BY["0x00023AF0"]
  end
  
  subgraph Processing_7
  BA --> BC["191 (0x00BF)"]
  BC --> BD["188 (0x00BC)"]
  BD --> BE["CreateFileTransactedA"]
  BE --> BF["0x00042020"]
  end
  
  subgraph Processing_8
  BC --> BFZ["192 (0x00CD)"]
  BFZ --> BFX["191 (0x00BF)"]
  BFX --> BFY["CreateFileTransactedW"]
  BFY --> BFX
  BFX --> BFY
  BFY --> BFY
  BFY --> BFY
  end
  
  subgraph Processing_9
  BFZ["C"] --> BFY["193 (0x00C1)"]
  BFY --> BFY["CreateFileW"]
  BFY --> BFY
  BFY --> BFY
  BFY --> BFY
  BFY --> BFY
  end
```
</details>

图 1-15 找到 CreateFileW 函数

（6）从图 1-15 可知，大部分函数至少包含一组针对两种字符串类型成对出现的函数，如 CreateFileMappingA/W、CreateFileTransactedA/W、CreateFileMappingNumaA/W 函数。
(7) 可以滚动列表查看其他函数, 也可以打开其他系统文件查看, 例如 user32.dll 和 advapi32.dll。

![](images/page_48_image_2.webp)

注意 Windows 中基于 COM 的 API 通常使用 Unicode 字符串，有时可表示为 BSTR。这实际上是一种空值终止（null-terminated）的 Unicode 字符数组，字符串长度以字节为单位存储在内存中字符数组开始位置的前 4 字节处。Windows 运行时 API 只使用 Unicode 字符串，可表示为 HSTRING，这是一种不可变的 Unicode 字符数组。

有关 Unicode 的详情可参阅 Unicode 官方网站，以及 MSDN Library 中的编程文档。

## 1.3 深入了解 Windows 内部原理

虽然本书的很多内容源自阅读 Windows 源代码，以及与开发者的交流，但这些内容也不能尽信。有关 Windows 内部原理的很多细节可以使用各种工具了解并证实，例如 Windows 自带的工具以及 Windows 调试工具。下文将简要介绍这些工具。

为了鼓励大家探索 Windows 内部原理，我们会在书中安排不同的“实验”，向大家介绍探索 Windows 内部行为的操作步骤。（前文已经包含了几个这样的实验了。）建议大家亲自执行这些操作，亲自体验本书涉及的各种内部细节。

表 1-4 列出了本书主要使用的各类工具以及它们的来源。

表 1-4 探索 Windows 内部原理需要用到的工具及其来源

| 工具 | 映像名 | 来源 |
| --- | --- | --- |
| Startup Programs Viewer | AUTORUNS | Sysinternals |
| Access Check | ACCESSCHK | Sysinternals |
| Dependency Walker | DEPENDS | — |
| Global Flags | GFLAGS | 调试工具 |
| Handle Viewer | HANDLE | Sysinternals |
| Kernel debuggers | WINDBG、KD | WDK、Windows SDK |
| Object Viewer | WINOBJ | Sysinternals |
| 性能监视器 | PERFMON.MSC | Windows 自带工具 |
| Pool Monitor | POOLMON | WDK |
| Process Explorer | PROCEXP | Sysinternals |
| Process Monitor | PROCMON | Sysinternals |
| Task (Process) List | TLIST | 调试工具 |
| 任务管理器 | TASKMGR | Windows 自带工具 |

## 1.3.1 性能监视器和资源监视器

本书中经常用到的性能监视器可以从控制面板中的“管理工具”文件夹启动，或直接在运行对话框中输入 perfmon 启动。我们主要会用到性能监视器和资源监视器。

![](images/page_48_image_13.webp)

注意 性能监视器有 3 个主要功能:监视系统、查看性能计数器日志、设置警报（使用数据收集器集，其中也包含了性能计数器日志以及数据追踪和配置功能）。简化起见，在提到性能监视器时，实际是指该工具中的系统监视功能。

相比其他工具，性能监视器可提供更多有关系统运行情况的信息。该工具针对各种对象提供了数百种基本计数器和扩展计数器。对于本书涉及的每个主要计数器类别，都提供了相关 Windows 性能计数器表格。性能监视器还为每个计数器提供了简单描述。如果要查看描述信息，可在添加计数器窗口中选中一个计数器，然后选中 Show Description 选项。

本书涉及的所有底层系统监视都可通过性能监视器完成，而 Windows 提供的资源监视器工具（可通过 Start 菜单或任务管理器的 Performance 选项卡启动）可以显示 CPU、Disk、Network 和 Memory 这 4 种主要资源的使用情况。在基本状态下，针对这些资源显示的信息与通过任务管理器看到的类似，不过资源监视器还可扩展显示更丰富的信息。例如，图 1-16 所示的是资源监视器提供的一个典型视图。

![](images/page_49_image_4.webp)

<details>
<summary>text_image</summary>

File Monitor Help
Overview CPU Memory Disk Network
CPU 8% CPU Usage 37% Maximum Frequency
□ Image PID Descrip... Status Threads CPU Averag... Operating Syste... Platform
□ System.exe 4200 Windows Expes 11 0 5,000 - 62 Bit
□ System.exe/Windows.exe 18,16 Windows Expes 17 0 5,000 - 64 Bit
□ System.exe 8200 Windows Expes 83 0 5,000 - 64 Bit
□ System.exe Settings Expes 28 0 5,000 - 64 Bit
□ System.exe 8200 Windows Expes 29 0 5,000 - 61 Bit
□ WINWORD.EXE 6204 Micros... Runni... 46 1 2,43 - 32 Bit
Disk 25 KB/sec Disk I/O 2% Highest Active Time
Image PID File Read ... Write... Total ... I/O Pr... Response ...
WINWORD.EXE 6204 CASLogFile (NTFS Volume Log) 0 100 100 Nor... 17
MSMpEng.exe 2640 CSUsers\Pavel\AppData\Roaming\Micr... 768 0 768 Nor... 16
System 4 CASLogFile (NTFS Volume Log) 0 5,642 5,642 Nor... 13
System 4 CSProgramData\Microsoft\Windows...\ 0 4,274 4,274 Nor... 10
System 4 CS\Windows\System\SLogFiles\WILLT...\ 0 118 118 Nor... 1
Network 1 Kbps Network I/O 0% Network Utilization
Memory 6 Hard Faults/sec 40% Used Physical Memory
Image PID Hard Faults/sec Commit (KB) Shareable... Working Set (KB) Private (KB)
MicrosoftEdgeCP.exe 9040 0 209,220 62,128 242,892 180,764
OneDrive.exe 6740 0 153,120 25,156 171,524 146,363
WINWORD.EXE 6204 0 154,828 110,116 219,932 109,816
MicrosoftEdgeCP.exe 5695 0 118,892 75,268 168,848 93,580
dwm.exe 403 0 100,884 29,544 106,168 78,624
SearchUI.exe 5308 0 81,575 63,716 135,900 70,184
MSMpEng.exe 2640 4 113,934 44,820 106,992 64,172
MicrosoftEdgeCP.exe 8355 0 54,908 49,416 92,172 42,756
explorer.exe 5615 0 68,704 58,824 101,184 42,360
C:\WINDOWS.EXE
</details>

图 1-16 典型视图示例

展开之后的 CPU 选项卡可以像任务管理器那样显示每个进程的 CPU 用量信息。不过这里还提供了一个代表平均 CPU 用量的列，借此可以更好地了解哪些进程最为活跃。CPU 选项卡还会分别显示每个服务以及相关的 CPU 用量和平均值。每个服务承载进程可通过所承载的服务组加以区分。与 Process Explorer 类似，选中一个进程（选中相应的选项）即可显示该进程打开的命名句柄列表，以及进程地址空间中所加载的模块（如 DLL）列表。此外还可以使用搜索句柄框搜索哪个进程打开了到特定资源的句柄。

Memory 选项卡显示了与任务管理器大致相同的信息，不过所有信息针对整个系统进行了整理。物理内存柱状图按照为硬件保留的内存、使用中的内存、已修改的内存、备用内存以及可用内存分别显示了物理内存的当前使用情况。有关这些术语的具体含义可参阅第5章。

Disk 选项卡显示了每个文件的 I/O 信息，借此可以轻松识别出系统中访问最频繁、执行写入操作最多，或读取操作最多的文件。这些结果还可以进一步按照每个进程查看。

Network 选项卡显示了活跃网络连接、拥有这些网络连接的进程、通过连接传输的数据总量。这些信息可以帮助我们了解难以通过其他方式得知的后台网络活动。此外这里还可以显示系统中的活跃 TCP 连接，并可按照进程加以整理，其中包括远程与本地的端口和地址、包延迟等信息。最后，这里还可以显示每个进程正在监听的端口，管理员可以通过这些信息看到哪些服务或应用程序正在等待来自特定端口的连接。针对每个端口和进程配置的协议和防火墙策略也会显示在这里。

![](images/page_50_image_3.webp)

注意 所有 Windows 性能监视器可以通过编程的方式访问。详情请在 MSDN 文档中搜索“性能计数器”。

## 1.3.2 内核调试

内核调试是指检查内部的内核数据结构和/或跟踪内核中的函数。这是一种探查 Windows 内部原理的有效方法，因为可以了解无法通过其他工具查看的系统内部信息，并可以更清晰地了解内核中的代码流。在介绍内核调试的不同方法前，首先一起来看看执行内核调试时需要用到的文件。

## 1. 内核调试所需的符号

符号文件包含了函数和变量的名称以及数据结构的布局和格式。这种文件是由链接器生成的，在进行调试的过程中，调试器可以使用它们引用和显示这些名称。通常来说这些信息并不存储在二进制映像中，因为代码的执行并不需要这些信息。不包含这些信息可以让二进制文件更小，运行速度更快。但在调试时，就需要确保调试器可以访问调试过程中引用的映像文件以及相关的符号文件。

在使用任何内核调试工具检查 Windows 内核的内部数据结构（如进程列表、线程块、已加载驱动程序列表、内存用量信息等）前，至少必须为内核映像 Ntoskrnl.exe（有关该文件的详情参见 2.3 节）提供恰当的符号文件。符号文件必须与所用映像的版本完全匹配。举例来说，如果为 Windows 安装的某个 Service Pack 或热修复程序更新了内核，那么就必须提供相匹配的更新后的符号文件。

虽然可以为不同版本的 Windows 下载并安装符号文件，但并非总能针对每个热修复程序获得新版符号文件。为调试工作提供正确版本的符号文件，最简单的做法是使用微软提供的按需获取符号服务器，为此只需在调试器中使用一个特殊的语法来指定符号路径即可。例如，下列符号路径可以让调试器工具通过互联网上的符号服务器获取所需符号，并将其存储在本地 C:\symbols 文件夹中。

```txt
srv*c:\symbols*
```

## 2. Windows 调试工具

Windows 调试工具包中包含了很多高级调试工具，本书在挖掘 Windows 内部原理的过程中大量使用了这些工具。该工具的最新版包含在 Windows SDK 文档中。这些工具可用于调试用户模式和内核模式的进程。

工具中提供了 4 个调试器:cdb、ntsd、kd 和 WinDbg。所有这些调试器均基于 DbgEng.dll 中实现的同一个调试引擎，工具的帮助文件对这些情况已经进行了细致的说明。这些调试器的概括介绍如下。

(1) cdb 和 ntsd 是基于控制台用户界面的用户模式调试器。两者的差异在于，如果从现有控制台窗口激活，ntsd 会打开一个新的控制台窗口，而 cdb 不会打开新的控制合窗口。
(2) kd 是基于控制台用户界面的内核模式调试器。
(3) WinDbg 可用作用户模式或内核模式调试器, 但不能同时支持两种模式。该工具还为用户提供了图形界面。
（4）用户模式调试器（cdb、ntsd 以及运行在该模式下的 WinDbg）的作用基本相同，可根据喜好自行选择一个使用。
(5) 内核模式调试器（kd 和运行在该模式下的 WinDbg）的作用也是相同的。

用户模式调试。调试工具可附加到用户模式进程上，然后检查或更改进程的内存。附加到进程的时候有两种选项，如下。

（1）侵入式。除非明确指定，否则在附加到运行中的进程时，将使用 DebugActiveProcess 这个 Windows 函数在调试器和被调试目标之间建立连接。随后即可查看或更改进程的内存、设置断点，以及执行其他调试功能。Windows 允许我们在不终止目标进程的前提下停止调试，只要将调试器断开即可，无须终止进程。
(2) 非侵入式。通过这种方式, 调试器可以直接使用 OpenProcess 函数打开进程, 但并不作为调试器附加至进程。通过这种方式, 我们可以查看或更改目标进程的内存, 但无法设置断点。这也意味着如果其他调试器已经通过侵入式的方法附加到进程, 此时还可以通过非侵入式的方法再次附加。

我们还可以用调试工具打开用户模式进程转储文件。用户模式进程转储文件的详情参见卷2第8章。

内核模式调试。如前所述，内核模式调试可以使用两个调试器:命令行版本的调试器（kd）和图形界面版本的调试器（Windbg）。我们可以通过这些工具执行下列类型的内核模式调试。

（1）打开 Windows 系统崩溃后创建的崩溃转储文件（有关内核崩溃转储的详细信息可参阅卷 2 第 15 章）。
(2) 连接到正在运行的系统并查看系统状态（如果要调试设备驱动程序的代码，还可设置断点）。这个操作需要两台计算机:一台目标计算机（被调试的系统），以及一台控制主机（运行调试器的系统）。目标系统可通过非调制解调器线缆（null modem cable）、IEEE 1394 线缆、USB 2.0/3.0 调试线缆或本地网络连接至控制主机。目标系统必须引导至调试模式，为此可使用 Bcdedit.exe 或 Msconfig.exe。（注意，可能需要先在 UEFI BIOS 设置中禁用安全启动。）另外也可以通过命名管道建立连接，在通过诸如 Hyper-V、Virtual Box 或 VMWare Workstation 等虚拟机产品调试 Windows 7 或更早版本的系统时，这种方式较为有用，此时可将来宾操作系统的串口暴露为命名管道设备。对于 Windows 8 以及后续版本的来宾系统，可以使用本地网络调试，使用来宾操作系统中的虚拟网卡暴露出一个仅供宿主机访问的网络。这种方式可以让性能提升上千倍。
（3）Windows 系统还可以让我们连接到本地系统并查看系统的状态，这种做法叫作本地内核调试。若要通过 WinDbg 发起本地内核调试，首先要将系统引导至调试模式。（例如运行 msconfig.exe，切换到 Boot 选项卡，单击 Advanced Options 按钮，随后选中 Debug 选项，然后重新启动 Windows。）接着使用管理员身份启动 WinDbg，打开 File 菜单，选择 Kernel Debug，单击 Local 选项卡，随后单击 OK 按钮（或者使用 bcdedit.exe）。图 1-17 展示了在 64 位 Windows

10 的按钮计算机上运行后的界面。本地内核调试模式下无法使用某些内核模式调试器命令，例如设置断点或使用.dump 命令创建内存转储，不过后者可通过下文介绍的 LiveKd 工具实现。

![](images/page_52_image_3.webp)

<details>
<summary>text_image</summary>

Microsoft (R) Windows Debugger Version 10.0.10240.9 AMD64
Copyright (c) Microsoft Corporation. All rights reserved.
Connected to Windows 10 10586 x64 target at (Thu Feb 11 17:41:56.379 2016 (UTC + 2:00)). ptr64 TRUE
************************** Symbol Path validation summary **************************
Response          Time (ms)      Location
Deferred                          srv*c:\symbols*# # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #
Symbol search path is: srv*c:\symbols*# # # # # # # # # # # # # # # # # # # # # # # # # # # # # # # #
Executable search path is:
*** ERROR: Symbol file could not be found. Defaulted to export symbols for ntkralmp.exe -
Windows 10 Kernel Version 10586 MP (4 procs) Free x64
Product: WinNt, suite: TerminalServer SingleUserTS
Built by: 10586.103.amd64fre.th2_release.160126-1819
Machine Name:
Kernel base = 0xffff800`c1803000 PsLoadedModuleList = 0xffff800`c1selcf0
Debug session time: Thu Feb 11 17:41:56.535 2016 (UTC + 2:00)
System Uptime: 0 days 6:30:31:302
No .natvis files found at C:\Program Files (x86)\Windows Kits\10\Debuggers\x64\Visualizers.
</details>

图 1-17 本地内核调试

一旦连接到内核调试模式，即可使用众多调试器扩展命令，如 bang 命令，这些命令的名称以感叹号（!）开头，可显示诸如线程、进程、I/O 请求包、内存管理信息等内部数据结构的内容。在本书中，介绍相关话题时会提供相应的内核模式调试器命令和输出结果。WinDbg 安装文件夹内的 Debugger.chm 帮助文件提供了详细的参考信息，并包含了与所有内核模式调试器功能和扩展有关的文档。此外还可以使用 dt（display type，显示类型）命令对上千个内核结构进行格式化，Windows 内核符号文件包含了这些类型信息，调试器可以通过这些信息对数据结构进行格式化。

## 实验:显示内核结构的类型信息

为了显示内核符号文件中所包含类型信息的内核结构列表，可在内核模式调试器中输入 dt nt!\_\*命令。输出结果的部分内容如下所示。（ntkrnlmp 是 64 位内核的内部文件名，详情可参阅第 2 章。

```txt
lkd> dt nt!_* 
    ntkrnlmp!_KSYSTEM_TIME 
    ntkrnlmp!_NT_PRODUCT_TYPE 
    ntkrnlmp!_ALTERNATIVE_ARCHITECTURE_TYPE 
    ntkrnlmp!_KUSER_SHARED_DATA 
    ntkrnlmp!_ULARGE_INTEGER 
    ntkrnlmp!_TP_POOL 
    ntkrnlmp!_TP_CLEANUP_GROUP 
    ntkrnlmp!_ACTIVATION_CONTEXT 
    ntkrnlmp!_TP_CALLBACK_INSTANCE 
    ntkrnlmp!_TP_CALLBACK_PRIORITY 
    ntkrnlmp!_TP_CALLBACK_ENVIRON_V3 
    ntkrnlmp!_TEB
```

此外也可以使用 dt 命令以及通配符查询功能搜索特定结构。例如，如果要查找某个中断对象的结构名称，可输入 dt nt!\_\*interrupt\*，如下所示。

```txt
lkd> dt nt!_*interrupt*
        ntkrnlmp!_KINTERRUPT_MODE
        ntkrnlmp!_KINTERRUPT_POLARITY
        ntkrnlmp!_PEP ACPI_INTERRUPT_RESOURCE
        ntkrnlmp!_KINTERRUPT
        ntkrnlmp!_UNEXPECTED_INTERRUPT
        ntkrnlmp!_INTERRUPT_CONNECTION_DATA
        ntkrnlmp!_INTERRUPT_VECTOR_DATA
        ntkrnlmp!_INTERRUPT_HT_INTR_INFO
        ntkrnlmp!_INTERRUPT_REMAPPING_INFO
```

随后即可使用 dt 命令对特定结构进行格式化，如下所示（调试器对数据结构是不区分大小写的）。

```csv
lkd> dt nt!_KINTERRUPT
+0x000 Type : Int2B
+0x002 Size : Int2B
+0x008 InterruptListEntry : _LIST_ENTRY
+0x018 ServiceRoutine : Ptr64 unsigned char
+0x020 MessageServiceRoutine : Ptr64 unsigned char
+0x028 MessageIndex : Uint4B
+0x030 ServiceContext : Ptr64 Void
+0x038 SpinLock : Uint8B
+0x040 TickCount : Uint4B
+0x048 ActualLock : Ptr64 Uint8B
+0x050 DispatchAddress : Ptr64 void
+0x058 Vector : Uint4B
+0x05c Irql : UChar
+0x05d SynchronizeIrql : UChar
+0x05e FloatingSave : UChar
+0x05f Connected : UChar
+0x060 Number : Uint4B
+0x064 ShareVector : UChar
+0x065 EmulateActiveBoth : UChar
+0x066 ActiveCount : Uint2B
+0x068 InternalState : Int4B
+0x06c Mode : _KINTERRUPT_MODE
+0x070 Polarity : _KINTERRUPT_POLARITY
+0x074 ServiceCount : Uint4B
+0x078 DispatchCount : Uint4B
+0x080 PassiveEvent : Ptr64 _KEVENT
+0x088 TrapFrame : Ptr64 _KTRAP_FRAME
+0x090 DisconnectData : Ptr64 Void
+0x098 ServiceThread : Ptr64 _KTHREAD
+0x0a0 ConnectionData : Ptr64 _INTERRUPT_CONNECTION_DATA
+0x0a8 IntTrackEntry : Ptr64 Void
+0x0b0 IsrDpcStats : _ISRDCSTATS
+0x0f0 RedirectObject : Ptr64 Void
+0x0f8 Padding : [8] UChar
```

注意，使用 dt 命令默认并不显示子结构（数据结构内部的数据结构）。若要显示子结构，可使用 -r 或 -b 开关。例如，可以使用这些开关显示内核中断对象，借此可得到存储在 InterruptListEntry 字段中的\_LIST\_ENTRY 结构格式（有关 -r 和 -b 开关的区别请参阅相关文档）。

```erlang
lkd> dt nt!_KINTERRUPT -r
+0x000 Type : Int2B
+0x002 Size : Int2B
+0x008 InterruptListEntry : _LIST_ENTRY
+0x000 Flink : Ptr64 _LIST_ENTRY
+0x000 Flink : Ptr64 _LIST_ENTRY
+0x008 Blink : Ptr64 _LIST_ENTRY
+0x008 Blink : Ptr64 _LIST_ENTRY
+0x000 Flink : Ptr64 _LIST_ENTRY
+0x008 Blink : Ptr64 _LIST_ENTRY
+0x018 ServiceRoutine : Ptr64 unsigned char
```

dt 命令甚至可以让我们为-r 开关提供数字，借此指定结构的递归级别。例如，下面的命令可进行一级递归。

```txt
lkd> dt nt!_KINTERRUPT -r1
```

Windows 调试工具的帮助文件介绍了配置和使用内核模式调试器的方法。有关设备驱动程序开发者使用内核模式调试器的详细信息请参阅 WDK 文档。

## 3. LiveKd 工具

LiveKd 是 Sysinternals 提供的免费工具，可帮助我们在无须将系统引导至调试模式的前提下，使用标准的微软内核模式调试器查看运行中的系统。如果要对没有引导至调试模式的计算机进行内核级别的调试，这种方法较为有用。某些问题很难可靠地重现，因此使用调试选项重启操作系统可能无法重现错误。

LiveKd 的运行方式与 WinDbg 和 kd 相同。LiveKd 可将指定的所有命令行选项传递给所选的调试器。默认情况下，LiveKd 会运行命令行版本的内核模式调试器（kd）。如果要运行 WinDbg，可使用 -w 开关；如果要查看与 LiveKd 的开关有关的帮助文件，可使用 -? 开关。

LiveKd 会为调试器提供模拟的崩溃转储文件，因此我们可以像操作崩溃转储那样通过 LiveKd 执行任何操作。由于 LiveKd 依赖物理内存支持模拟的崩溃转储，因此内核模式调试器可能面临这样的情况:数据结构正处于被系统修改的过程中，因此导致不一致。每次启动调试器时，都将获得系统状态的最新视图。如果要刷新快照，可运行 q 命令退出调试器，随后 LiveKd 会询问是否想要重新开始。如果调试器进入输出的循环中，可按快捷键 Ctrl+C 中断输出并退出。如果调试器挂起，可按快捷键 Ctrl+Break 终止调试器的进程。随后 LiveKd 会询问是否要重新运行调试器。

## 1.3.3 Windows 软件开发包

Windows 软件开发包（SDK）可通过 MSDN 订阅获取，也可从下面的地址免费下载:https://developer.microsoft.com/en-US/windows/downloads/windows-10-sdk。在安装 Visual Studio 的过程中，也可通过相应选项安装 SDK。Windows SDK 包含的文件版本始终与 Windows 操作系统的最新版本保持一致，但 Visual Studio 包含的版本可能较老（仅为 Visual Studio 发布时的最新版）。除了 Windows 调试工具，其中还包含了 C 头文件以及编译和链接 Windows 应用程序所需的库。从 Windows 内部原理的角度来看，需要关注的 Windows SDK 内容包括 Windows API 头文件[例如 C:\Program Files (x86)\Windows Kits\10\Include]以及 SDK 工具（可搜索 Bin 文件夹）。此外可能还需要用到相关文档。文档可在线查看或下载后脱机阅读，其中部分工具的源代码也包含在 Windows SDK 和 MSDN Library 中。

## Windows 驱动程序开发包

Windows 驱动程序开发包（WDK）可通过 MSDN 订阅获取。与 Windows SDK 类似，也可免费下载。WDK 文档也包含在 MSDN Library 中。

虽然 WDK 主要面向设备驱动程序开发者，但也可以帮助我们了解 Windows 内部原理。例如，虽然本书的第 6 章将介绍 I/O 系统架构、驱动程序模型以及基本的设备驱动程序数据结构，但并未涉及具体的内核支持函数的细节。WDK 文档通过教程和参考文档的方式全面介绍了设备驱动程序使用的所有 Windows 内核支持函数和机制。

除了附带文档，WDK 还包含头文件（尤其是 ntddk.h、ntifs.h 和 wdm.h），这些文件定义了重要的内部数据结构和常量，以及很多系统内部例程的接口。如果要通过内核模式调试器探索 Windows 内部数据结构，这些文件可以提供很大的帮助。尽管本书介绍了这些数据结构的一般性布局和内容，但并不包含详细的字段级别的描述（例如大小和数据类型）。WDK 为很多此类数据结构（如对象分发器头、等待块、事件、突变体、信号量等）提供了详细的描述。

如果想在本书的基础上进一步深入了解 I/O 系统和驱动程序模型，建议阅读 WDK 文档，尤其是内核模型驱动程序架构设计指南和内核模型驱动程序参考手册。此外还推荐阅读 Walter Oney 撰写的 Programming the Microsoft Windows Driver Model, Second Edition (Microsoft Press, 2002) 和 Penny Orwick 与 Guy Smith 合著的 Developing Drivers with the Windows Driver Foundation (Microsoft Press, 2007)。

## 1.3.4 Sysinternals 工具

本书中的很多实验使用了 Sysinternals 提供的免费工具，大部分工具由本书作者 Mark Russinovich 开发，其中最受欢迎的工具包括 Process Explorer 和 Process Monitor。注意，这些工具中很多需要安装并运行处于内核模式下的设备驱动程序，因此需要管理员或类似级别的特权。不过一些工具在不具备这些权限或使用标准账户时也可以运行，但功能可能会受限。

Sysinternals 工具的更新很频繁，请确保自己使用了最新版。若想在版本更新后获得通知，可关注 Sysinternals 官网博客（提供了 RSS 源）。如果要了解所有工具的详细介绍、使用方法说明以及解决的问题实例，可阅读 Mark Russinovich 与 Aaron Margosis 合著的 Windows Sysinternals Administrator's Reference（Microsoft Press, 2011） $^{①}$ 。关于这些工具的其他问题和讨论，欢迎访问 Sysinternals 论坛。

## 1.4 小结

本章介绍了本书将要用到的各种重要 Windows 技术概念和术语，同时还介绍了各种用于了解 Windows 内部原理的实用工具。接下来，我们将一起探索系统的内部设计，首先从系统整体架构和重要的组件着手。

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">① 译注:本书中文版《Windows Sysinternals 实战指南》已由人民邮电出版社出版发行，网址是 https://www.epubit.com/book/detail/3411。</span></small>