# 第3章 进程和作业

本章将介绍 Windows 在处理进程和作业时涉及的数据结构与算法。首先将概括介绍进程的创建过程，随后介绍进程的内部结构，接下来还会介绍进程的保护机制，以及受保护进程和不受保护进程的区别。在概括介绍创建进程（及其初始线程）所涉及的步骤后，本章最后还会介绍作业这个概念。

由于进程涉及 Windows 的诸多组件，本章会涉及大量术语和数据结构（如工作集、线程、对象和句柄、系统内存堆等），这些概念将在本书的其他章节详细介绍。为了更好地理解本章内容，读者应先熟悉第 1 章和第 2 章中的术语和概念，例如进程和线程的区别、Windows 虚拟地址空间布局，以及用户模式和内核模式的区别。

## 3.1 创建进程

Windows API 提供了很多用于创建进程的函数。其中最简单的是 CreateProcess，该函数会尝试使用与创建者相同的访问令牌新建一个进程。如果需要不同的令牌，可以使用 CreateProcessAsUser 函数，该函数可接受一个额外的参数（第一个参数），即已经通过其他方式（如调用 LogonUser 函数）获取的令牌对象句柄。

其他可创建进程的函数还有 CreateProcessWithTokenW 和 CreateProcessWithLogonW(均属于 advapi32.Dll 的一部分)。CreateProcessWithTokenW 与 CreateProcessAsUser 类似，但两者对调用方的特权要求有所差异。(具体规范可参阅 Windows SDK 文档。) 如果希望快速用特定用户凭据登录并使用所获得的令牌创建进程，此时使用 CreateProcessWithLogonW 是最方便的做法。这两个函数均会调用辅助登录服务 (seclogon.dll，承载于一个 SvcHost.Exe 中)，通过远程过程调用 (RPC) 创建出实际进程。SecLogon 会在自己的 SlrCreateProcessWithLogon 内部函数中执行该调用，如果一切顺利，最终将调用 CreateProcessAsUser。SecLogon 服务默认会被配置为手动启动，因此 CreateProcessWithTokenW 或 CreateProcessWithLogonW 首次被调用时才会启动该服务。如果该服务启动失败（例如被管理员禁用），这些函数也将运行失败。大家熟悉的 Runas 命令行工具就用到了这些函数。

图 3-1 展示了前文介绍的调用关系图。

上述所有已经文档化的函数都需要提供恰当的可移植可执行（Portable Executable，PE）文件（但并不严格要求只能使用扩展名为.exe的文件）、批处理文件或16位COM应用程序。除此之外，它们对如何将某一扩展名（例如.txt）的文件连接至对应的可执行文件（例如“记事本”）完全不知情。这一工作通常是由Windows Shell 使用 ShellExecute 和 ShellExecuteEx 等函数实现的。这些函数可以接受任何文件（并非仅可执行文件）并试图找到运行这些扩展名的文件所需的可执行文件，以及 HKEY\_CLASSES\_ROOT 下对应的注册表设置（见卷2第9章“管理机制”）。最终，ShellExecute(Ex)使用恰当的可执行文件调用 CreateProcess 并在命令行附加必要参数，进而实现用户意图（例如将文件名附加到 Notepad.exe 中，进而编辑 TXT 文件）。

![](images/page_104_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph sg["\"创建进程\""]
    K1["Kernel32.DII"]
    K2["Advapi32.DII"]
    K3["SecLogon.DII"]
  end

  subgraph sg_2["\"执行体\""]
    U1["NtCreateUserProcess"]
    U2["NtCreateUserProcess"]
  end

  subgraph sg_3["\"内核模式\""]
  U1 -->|"NtCreateUserProcess"| U1
  U2 -->|"NtCreateUserProcess"| U2
  end

  subgraph sg_4["\"用户模式\""]
  K1 -->|"CreateProcessInternal"| K2
  K2 -->|"NtCreateUserProcess"| K1
  end

  subgraph RPC_RPC_K3["\"RPC\" -->|\"RPC\"| K3"]
  K3 -->|"NtCreateUserProcess"| U1
  K3 -->|"NtCreateUserProcess"| U2

  %% Logic Flow from RPC to SecLogon.DII
  K3 -.->|"Kernel32.DII"| K2
  K2 -.->|"NtCreateUserProcess"| U1
```
</details>

图 3-1 进程创建函数（虚线框内的函数为内部函数）

总的来说，这些执行路径都涉及一个通用的内部函数——CreateProcessInternal，该函数将启动创建用户模式 Windows 进程的实际工作。最终（如果一切顺利），CreateProcessInternal 会调用 Ntdll.dll 中的 NtCreateUserProcess 函数切换至内核模式，并在执行体中所包含的同名函数（NtCreateUserProcess）中继续执行进程创建过程中需要在内核模式下执行的工作。

## 3.1.1 CreateProcess\*函数的参数

首先我们有必要讨论一下 CreateProcess\*函数的参数，因为本节介绍的 CreateProcess 函数中就用到了其中的某些参数。用户模式下创建的进程在创建时始终会在其中包含一个线程，这个线程最终将执行可执行文件的主函数。CreateProcess\*函数的一些重要参数如下:

（1）CreateProcessAsUser 和 CreateProcessWithTokenW 需要提供执行新进程所需的令牌句柄。类似地，CreateProcessWithLogonW 则需要用户名、域名和密码。

(2) 可执行文件的路径和命令行参数。

（3）应用于新进程的可选安全属性以及即将创建的线程对象。

（4）代表当前（创建方）进程中，标记为可继承的所有句柄是否应该继承（复制）到新进程的布尔标记。（有关句柄和句柄继承的内容见卷2第8章。）

（5）影响进程创建过程的其他多种标志，例如下列标志。（完整列表请参阅 Windows SDK 文档。）

CREATE\_SUSPENDED。用挂起状态在新进程中创建初始线程。随后可调用 Resume Thread 执行该线程。

DEBUG\_PROCESS。将创建的进程宣告为调试器，并在其控制下新建进程。

EXTENDED\_STARTUPINFO\_PRESENT。提供扩展的 STARTUPINFOEX 结构将代替 STARTUPINFO（见下文）。

(6) 新进程的可选环境块（用于指定环境变量）。如果不指定，则会从创建方进程处继承。

(7) 新进程的可选当前目录。(如果不指定, 则会使用创建方进程的当前目录。) 随后创建出的进程可调用 SetCurrentDirectory 设置其他当前目录。进程的当前目录可用于多种非完整路径的搜索工作 (例如仅通过文件名加载 DLL)。

(8) 为进程创建过程提供更多配置所需的 STARTUPINFO 或 STARTUPINFOEX 结构。STARTUPINFOEX 包含一个额外的不透明 (opaque) 字段, 从本质上来看, 可通过键值对数组代表与进程和线程有关的一系列属性。在需要每个属性时, 可调用 UpdateProcThreadAttributes 来填充这些属性。其中一些属性尚未文档化, 仅供内部使用, 例如可在按照下一节的介绍创建商店应用时使用。

（9）在进程创建成功后，用于提供输出的 PROCESS\_INFORMATION 结构。该结构包含了新产生的唯一进程 ID、新产生的唯一线程 ID，以及新进程的一个句柄和新线程的一个句柄。如果希望在创建成功后通过某种形式操作新建的进程或线程，就可以使用这些句柄。

## 3.1.2 创建 Windows “现代化” 进程

本书第 1 章介绍了自 Windows 8 和 Windows Server 2012 新增的一种应用程序类型。一段时间以来，这类应用的名称曾多次变更，我们将其称为现代化应用、UWP 应用或沉浸式应用，借此与传统的桌面应用程序加以区分。

创建现代化应用程序进程除了要通过正确的可执行文件路径调用 CreateProcess 外，还要执行其他工作。例如要提供必需的命令行参数，此外还要（使用 UpdateProcThreadAttribute）添加一个未文档化的进程属性，并提供一个名为 PROC\_THREAD\_ATTRIBUTE\_PACKAGE\_FULL\_NAME 的键，通过该键的值设置完整的商店应用包名称。虽然该属性尚未文档化，但（从 API 的角度来看）我们也可以通过其他方式执行商店应用。例如，Windows API 中包含了一种名为 IApplicationActivationManager 的 COM 接口，它是通过 COM 类以及名为 CLSID\_ApplicationActivationManager 的 CLSID 实现的。该接口提供的 ActivateApplication 方法可用于在通过调用 GetPackageApplicationIds 从商店应用完整包名称中获取到名为 AppUserModelId 的信息后启动商店应用。（关于这些 API 的详细信息，请参阅 Windows SDK 文档。）

包名称以及商店应用的典型创建方式，从用户单击现代化应用的磁贴开始，最终还将交由 CreateProcess 处理，详细过程将在卷 2 第 9 章讨论。

## 3.1.3 创建其他类型的进程

虽然 Windows 应用程序可以启动传统或现代化应用程序，但执行体还可支持绕过 Windows API 启动其他类型的进程，如原生进程、最小进程或 Pico 进程。例如，在第 2 章中我们介绍过的会话管理器（Smss）就是一种原生映像。由于该进程是由内核直接创建的，很明显并未使用 CreateProcess API，而是直接调用了 NtCreateUserProcess。类似地，在 Smss 创建 Autochk（磁盘检查工具）或 Csrss（Windows 子系统进程）时，Windows API 也是不可用的，此时必须使用 NtCreateUserProcess。此外 Windows 应用程序无法创建原生进程，因为 CreateProcessInternal 函数会拒绝类型为“原生子系统”的映像。为了解决类似这样的并发问题，原生库 Ntdll.dll 包含了一个名为 RtlCreateUserProcess 的导出助手函数，为 NtCreateUserProcess 提供更简单的包装。

顾名思义，NtCreateUserProcess 可用于创建用户模式的进程。然而正如在第 2 章介绍的那样，Windows 还包含一系列内核模式进程，如 System 进程和 Memory Compression 进程（这些均属于最小进程），此外可能还包含由适用于 Linux 的 Windows 子系统等提供程序管理的 Pico 进程。而此类进程的创建是通过 NtCreateProcessEx 系统调用提供的，并专为内核模式调用方保留了某些能力（例如创建最小进程的能力）。

最后，Pico 提供程序可调用助手函数 PspCreatePicoProcess，随后由该函数负责最小进程的创建以及 Pico 提供程序上下文的初始化工作。该函数是不可导出的，仅供 Pico 提供程序通过自己的专用接口使用。

本章下文很快会介绍，虽然 NtCreateProcessEx 和 NtCreateUserProcess 是不同的系统调用，但都使用了 PspAllocateProcess 和 PspInsertProcess 这两个相同的内部例程来执行工作。从 WMI PowerShell cmdlet 到内核驱动程序，目前为止创建进程的所有可行方式，以及可以想象到的各种方式就是这些了。

## 3.2 进程的内部构造

本节将介绍由系统的不同部件所维护的 Windows 进程重要数据结构，以及查看这些数据的各种方法和工具。

每个 Windows 进程都可以用一种执行体进程（EPROCESS）结构来表示。除了包含与进程有关的众多属性，EPROCESS 还包含并指向其他一系列相关数据结构。例如，每个进程会有一个或多个线程，每个线程都可以用一个执行体线程（ETHREAD）结构来表示。线程数据结构的内容见第 4 章。

EPROCESS 及其大部分相关数据结构都位于系统地址空间中。唯一的例外是进程环境块（Process Environment Block，PEB），它位于进程（用户）地址空间中（因为它包含了由用户模式代码访问的信息）。另外，内存管理机制中使用的一些进程数据结构，如工作集列表，仅在当前进程的上下文中有效，因为它们被保存在进程相对应的系统空间中。进程地址空间的内容见第 5 章。

对于每个执行了 Windows 程序的进程，Windows 子系统进程（Csrss）维护了一种名为 CSR\_PROCESS 的平行结构。另外，Windows 子系统（Win32k.sys）的内核模式部分还为每个进程维护了一种名为 W32PROCESS 的数据结构，这是在线程首次调用 Windows 并在内核模式中实现 USER 或 GDI 函数时创建的。该操作会在加载 User32.dll 库时执行。一般来说，需要加载该库的函数主要是 CreateWindow(Ex) 和 GetMessage。

由于内核模式 Windows 子系统大量使用基于 DirectX 的硬件提升图形处理能力，图形设备接口（GDI）组件基础架构会导致 DirectX 图形内核（Dxgkrnl.sys）初始化自己的结构 DXGPROCESS。该结构中包含了有关 DirectX 对象（如表面、阴影等）的信息，以及与计算和内存管理有关调度机制相关的 GPGPU 计数器和策略设置。

除了 Idle 进程，每个 EPROCESS 结构都会被执行体对象管理器（见卷 2 第 8 章）封装为进程对象。进程并不是命名对象，因此无法通过（Sysinternals 提供的）WinObj 工具查看，但我们可以（使用 WinObj）在 ObjectTypes 目录下看到名为 Process 的类型对象。通过使用与进程有关的 API，我们可以通过进程句柄访问 EPROCESS 结构以及它的一些相关结构中的某些数据。

通过注册进程创建通知，很多其他驱动程序和系统组件可以选择创建自己的数据结构，借此针对每个进程跟踪自己所存储的信息。（执行体函数 PsSetCreateProcessNotifyRoutine(Ex,Ex2)可以实现这一点，详见 WDK 文档。）在讨论进程的总体开销时，通常也必须考虑到类似这样的数据结构尺寸，只不过几乎不可能获得精确的数值。另外，一些此类函数还可以让某些组件拒绝或阻止创建进程。这为反恶意软件供应商提供了一种源自架构的方法，借此通过基于散列的黑名单或其他机制提高操作系统的安全性。

首先我们一起来看看 Process 对象。图 3-2 展示了一个 EPROCESS 结构中的重要字段。

![](images/page_107_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["PsActiveProcessHead"] --> B["进程控制块 (PCB)"]
  A --> C["保护锁"]
  B --> D["进程ID和父进程ID"]
  B --> E["活动进程链接"]
  B --> F["进程标志"]
  B --> G["进程创建和退出时间"]
  B --> H["配额信息"]
  B --> I["会话进程链接"]
  I --> J["安全/异常/调试端口"]
  J --> K["主访问令牌"]
  K --> L["该进程所属的作业"]
  L --> M["句柄表"]
  L --> N["进程环境块 (PEB)"]
  L --> O["映像文件名"]
  L --> P["映像基址"]
  P --> Q["进程计数器 (内存、I/O……)"]
  Q --> R["线程列表头"]
  R --> S["序列号"]
  S --> T["Win32K进程结构"]
  T --> U["Wow64进程结构 (仅限64位)"]
  U --> V["Trustlet标识 (Win 10 x64)"]
  U --> W["能耗值 (Win 10)"]
  W --> X["Pico上下文 (Win 10)"]
  X --> Y["保护级别和签名"]
  Y --> Z["DirectX进程"]
  Z --> AA["工作集"]
  AA --> AB["节对象"]
  B --> AC["EPROCESS"]
  AC --> AD["ETHREAD"]
  D --> AE["TOKEN"]
  E --> AF["EJOB"]
  F --> AG["HANDLE_TABLE"]
  G --> AH["PEB"]
  R --> AI["ETHREAD"]
  AI --> AJ["ETHREAD"]
  K --> AK["W32PROCESS"]
  K --> AL["EWOW64PROCESS"]
  U --> AM["DXGPROCESS"]
  U --> AN["MMSUPPORT_FULL"]
  Z --> AO["SECTION"]
```
</details>

图 3-2 EPROCESS 结构中的重要字段

内核 API 和组件被划分为隔离且分层的模块，有着各自的命名规范，进程的树结构也沿袭了类似的设计。执行体进程结构的第一个成员名为进程控制块（Process Control Block, PCB），如图 3-2 所示。这是一种 KPROCESS 类型的结构，专用于内核进程。虽然执行体中的例程将信息存储在 EPROCESS 中，但分发器、调度器及中断/时间记账代码（作为操作系统内核的一部分）使用了 KPROCESS。这样即可在执行体的高层功能和下方底层特定函数的实现之间存在一种抽象层，这有助于避免不同层之间产生不必要的依赖关系。KPROCESS 结构中的重要字段如图 3-3 所示。

![](images/page_108_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["KPROCESS"] --> B["分发器头\n进程页面目录基"]
  A --> C["内核时间\n用户时间\n周期时间\n上下文切换\n线程列表头\n进程锁\n进程相关性\n进程标志\n理想节点\n线程种子\n基准优先级\n进程列表项\nInstrumentation回调\n安全进程ID"]
  B --> D["页目录"]
  C --> E["KTHREAD"]
  E --> F["KPROCESS"]
  B --> F
  C -.-> E
  E -.-> F
  F --> G["KPROCESS"]
```
</details>

图 3-3 KPROCESS 结构中的重要字段

## 实验:展示 EPROCESS 结构的格式

若要查看组成 EPROCESS 结构的字段列表以及它们的十六进制偏移量，可在内核模式调试器中执行 dt nt!\_eprocess 命令。（有关内核模式调试器的详细信息以及对本地系统进行内核调试的方法见第 1 章。）在 64 位 Windows 10 系统中，该命令的输出结果如下所示（版面有限，有所删减）。

```asm
1kd> dt nt!_eprocess
    +0x000 Pcb                  : _KPROCESS
    +0x2d8 ProcessLock          : _EX_PUSH_LOCK
    +0x2e0 RundownProtect       : _EX_RUNDOWN_REF
    +0x2e8 UniqueProcessId        : Ptr64 Void
    +0x2f0 ActiveProcessLinks : _LIST_ENTRY
...
    +0x3a8 Win32Process         : Ptr64 Void
    +0x3b0 Job                   : Ptr64 _EJOB
...
    +0x418 ObjectTable           : Ptr64 _HANDLE_TABLE
    +0x420 DebugPort             : Ptr64 Void
    +0x428 WoW64Process          : Ptr64 _EWOW64PROCESS
...
    +0x758 SharedCommitCharge  : Uint8B
    +0x760 SharedCommitLock     : _EX_PUSH_LOCK
    +0x768 SharedCommitLinks   : _LIST_ENTRY
    +0x778 AllowedCpuSets       : Uint8B
    +0x780 DefaultCpuSets          : Uint8B
    +0x778 AllowedCpuSetsIndirect  : Ptr64 Uint8B
    +0x780 DefaultCpuSetsIndirect  : Ptr64 Uint8B
```

该结构（Pcb）的第一个成员是一种 KPROCESS 类型的嵌入式结构，这里存储了与调度和时间记账有关的信息。我们可以使用与 EPROCESS 相同的方法查看内核进程结构的格式。

```txt
lkd> dt nt!_kprocess
+0x000 Header : _DISPATCHER_HEADER
+0x018 ProfileListHead : _LIST_ENTRY
+0x028 DirectoryTableBase : Uint8B
+0x030 ThreadListHead : _LIST_ENTRY
+0x040 ProcessLock : Uint4B
...
+0x26c KernelTime : Uint4B
+0x270 UserTime : Uint4B
+0x274 LdtFreeSelectorHint : Uint2B
+0x276 LdtTableLength : Uint2B
+0x278 LdtSystemDescriptor : _KGDTENTRY64
+0x288 LdtBaseAddress : Ptr64 Void
+0x290 LdtProcessLock : _FAST_MUTEX
+0x2c8 InstrumentationCallback : Ptr64 Void
+0x2d0 SecurePid : Uint8B
```

dt 命令也可查看一个或多个字段中的内容，只需输入其名称，后跟结构名称即可。例如，输入 dt nt!\_eprocess UniqueProcessId 可以查看进程 ID 字段。对于代表某种结构的字段，例如 EPROCESS 的 Pcb 字段，其中包含了 KPROCESS 子结构，此时在字段名后面添加一个英文句号即可让调试器显示出子结构。例如，另一种查看 KPROCESS 的方法是输入 dt nt!\_eprocess Pcb。这种方式还可以继续递归，添加（KPROCESS 内部的）更多字段名。最后，dt 命令的 -r 开关可供我们在所有子结构中递归，在该开关后面添加一个数字即可控制命令要递归的深度。

前文介绍的 dt 命令可以展示指定结构的格式，但不能展示该结构类型特定实例中所包含的内容。如果要查看某个进程的实例，可以指定 EPROCESS 结构的地址作为 dt 命令的参数。使用!process 0 0 命令即可获得系统中几乎所有 EPROCESS 结构的地址 (System Idle 进程除外)。由于 KPROCESS 位于 EPROCESS 的首位，EPROCESS 的地址通常也可以作为 KPROCESS 的地址用于 dt\_kprocess 中。

## 实验:使用内核模式调试器的!process 命令

内核模式调试器的!process 命令会显示进程对象及其相关结构中所含信息的子集。对于每个进程，该命令的输出结果会分为两部分。首先可以看到类似下方所示的进程信息。如果不指定进程地址或 ID，执行!process 命令会列出当前在 CPU 0 上运行的线程所属的进程信息。对于单处理器系统，将显示 WinDbg 自身的信息（如果配合 WinDbg 使用，则会显示 livekd 的信息）。

```txt
1kd> !process
PROCESS ffffe0011c3243c0
    SessionId: 2 Cid: 0e38 Peb: 5f2f1de000 ParentCid: 0f08
    DirBase: 38b3e000 ObjectTable: ffffc000a2b22200 HandleCount: <Data Not Accessible>
    Image: windbg.exe
    VadRoot ffffe0011badae60 Vads 117 Clone 0 Private 3563. Modified 228. Locked 1.
    DeviceMap ffffc000984e4330
    Token                                      ffffc000a13f39a0
    ElapsedTime                                      00:00:20.772
```

```txt
UserTime                          00:00:00.000
KernelTime                          00:00:00.015
QuotaPoolUsage[PagedPool]        299512
QuotaPoolUsage[NonPagedPool]       16240
Working Set Sizes (now,min,max) (9719, 50, 345) (38876KB, 200KB, 1380KB)
PeakWorkingSetSize                   9947
VirtualSize                           2097319 Mb
PeakVirtualSize                   2097321 Mb
PageFaultCount                        13603
MemoryPriority                    FOREGROUND
BasePriority                       8
CommitCharge                     3994
Job                            ffffe0011b853690
```

在最基本的进程输出信息之后，还会输出进程中的线程列表。这部分内容将在第4章“实验:使用内核模式调试器的!thread命令”中详细介绍。

其他可以显示进程信息的命令还有!handle，该命令可转储进程句柄表（见卷2第8章）。有关进程和线程安全结构的详情可参阅第7章。

请注意输出结果中显示的 PEB 地址。我们可以将该地址与下文实验中提到的!peb 命令配合使用，以更友好的视图查看任意进程的 PEB，或将普通的 dt 命令与\_PEB 结构配合使用。然而由于 PEB 位于用户模式地址空间中，因此仅在自己的进程上下文内有效。若要查看其他进程的 PEB，需要首先切换 WinDbg 到目标进程。为此可使用.process /P 命令，后跟 EPROCESS 指针。

如果使用最新的 Windows 10 SDK，新版 WinDbg 会在 PEB 地址下包含一个更直观的超链接，单击即可自动同时执行.process 命令与!peb 命令。

PEB 位于它所描述的进程的用户模式地址空间，其中包含了映像加载程序、堆管理器，以及其他 Windows 组件需要从用户模式访问的信息。通过系统调用暴露所有这些信息是一种开销非常大的做法，而 EPROCESS 和 KPROCESS 结构只能从内核模式访问。PEB 的重要字段如图 3-4 所示，本章下文将提供更详细的介绍。

![](images/page_110_image_8.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["映像基址"] --> B["PEB_LDR_DATA"]
  C["加载器数据库"] --> B
  D["线程本地存储数据"] --> C
  E["进程标志"] --> F["RTL_USER_PROCESS_PARAMETERS"]
  G["进程创建参数"] --> F
  H["进程堆（指针）"] --> I["进程堆"]
  J["NT全局标志"] --> K["GDI共享句柄表 (指针)"]
  L["GDI共享句柄表"] --> K
  M["处理器数量"] --> K
  N["进程堆信息"] --> M
  O["加载器锁"] --> P["RTL_CRITICAL_SECTION"]
  Q["OS版本信息"] --> P
  R["AppCompact数据"] --> P
  S["填充码数据"] --> P
  T["会话ID"] --> P
  U["纤程本地存储数据"] --> P
  V["程序集和激活上下文"] --> P
  W["CSRSS共享内存（指针）"] --> P
  X["线程池信息"] --> P
```
</details>

图 3-4 PEB 的重要字段

## 实验:查看 PEB

我们可以使用内核模式调试器的!peb 命令转储 PEB，该命令可显示 CPU 0 上当前运行的线程及其所属进程的 PEB。利用上一个实验中得到的信息，我们也可以使用 PEB 指针作为命令参数。

```asm
lkd> .process /P ffffe0011c3243c0 ; !peb 5f2f1de000
PEB at 0000003561545000
    InheritedAddressSpace:      No
    ReadImageFileExecOptions: No
    BeingDebugged:            No
    ImageBaseAddress:          00007ff64fa70000
    Ldr                          00007ffdf52f5200
    Ldr.Initialized:         Yes
    Ldr.InInitializationOrderModuleList: 000001d3d22b3630 . 000001d3d6cddb60
    Ldr.InLoadOrderModuleList:           000001d3d22b3790 . 000001d3d6cddb40
    Ldr.InMemoryOrderModuleList:       000001d3d22b37a0 . 000001d3d6cddb50
        Base TimeStamp                  Module
        7ff64fa70000 56ccafdd Feb 23 21:15:41 2016 C:\dbg\x64\windbg.exe
        7ffdf51b0000  56cbf9dd Feb 23 08:19:09 2016 C:\WINDOWS\SYSTEM32\ntdll.dll
        7ffdf2c10000 5632d5aa Oct 30 04:27:54 2015 C:\WINDOWS\system32\
        KERNEL32.DLL
```

CSR\_PROCESS 结构包含了专用于 Windows 子系统（Csrss）的进程信息，因此仅 Windows 应用程序才有相关联的 CSR\_PROCESS 结构（例如 Smss 就没有）。此外因为每个会话都有自己的 Windows 子系统实例，所以 CSR\_PROCESS 结构是由每个会话的 Csrss 进程维护的。CSR\_PROCESS 的基本结构如图 3-5 所示，本章下文还将详细介绍。

![](images/page_111_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["客户端ID"] --> B["CSR_PROCESS"]
  A --> C["进程链接"]
  C --> D["线程列表头"]
  D --> E["客户端端口句柄"]
  E --> F["进程句柄"]
  F --> G["客户端视图数据"]
  G --> H["会话数据"]
  H --> I["进程标志"]
  I --> J["引用计数"]
  J --> K["消息数据"]
  K --> L["关闭级别"]
  L --> M["标志"]
  M --> N["进程组数据"]
  N --> O["服务器数据"]
  O --> P["CSR_THREAD"]
  P --> Q["CSR_NT_SESSION"]
  R["每个CSR_SERVER_DLL对应一个"] -.-> S[""]
```
</details>

图 3-5 CSR\_PROCESS 的基本结构

## 实验:查看 CSR\_PROCESS

Csrss 进程是受保护的（有关受保护进程的详情请参阅本章下文），因此无法将用户模式调试器连接至 Csrss 进程（甚至提权后的调试器或非侵入式调试器也不行）。此时

需要使用内核模式调试器。

首先列出现有的 Csrss 进程，如下所示。

```asm
lkd> !process 0 0 csrss.exe
PROCESS ffffe00077ddf080
    SessionId: 0  Cid: 02c0     Peb: c4e3fc0000  ParentCid: 026c
    DirBase:   ObjectTable: fffffc0004d15d040  HandleCount: 543.
    Image: csrss.exe

PROCESS ffffe00078796080
    SessionId: 1  Cid: 0338     Peb: d4b4db4000  ParentCid: 0330
    DirBase:   ObjectTable: fffffc0004ddff040  HandleCount: 514.
    Image: csrss.exe
```

随后选择任何一个进程并更改调试器的上下文, 指向所选进程, 使其用户模式的模块可见。

```txt
lkd> .process /r /P ffffe00078796080
Implicit process is now ffffe000'78796080
Loading User Symbols
...
```

/p 开关可以将调试器的进程上下文更改为所提供的进程对象（EPROCESS，最主要用于实时调试），/r 开关可以请求加载用户模式符号。随后即可使用 lm 命令查看模块本身，或查看 CSR\_PROCESS 结构。

```txt
lkd> dt csrss!_csr_process
+0x000 ClientId          : _CLIENT_ID
+0x010 ListLink           : _LIST_ENTRY
+0x020 ThreadList       : _LIST_ENTRY
+0x030 NtSession         : Ptr64 _CSR_NT_SESSION
+0x038 ClientPort            : Ptr64 Void
+0x040 ClientViewBase   : Ptr64 Char
+0x048 ClientViewBounds  : Ptr64 Char
+0x050 ProcessHandle      : Ptr64 Void
+0x058 SequenceNumber    : Uint4B
+0x05c Flags             : Uint4B
+0x060 DebugFlags       : Uint4B
+0x064 ReferenceCount   : Int4B
+0x068 ProcessGroupId   : Uint4B
+0x06c ProcessGroupSequence : Uint4B
+0x070 LastMessageSequence : Uint4B
+0x074 NumOutstandingMessages  : Uint4B
+0x078 ShutdownLevel     : Uint4B
+0x07c ShutdownFlags     : Uint4B
+0x080 Luid             : _LUID
+0x088 ServerDllPerProcessData : [1] Ptr64 Void
```

W32PROCESS 结构是我们要介绍的最后一个与进程有关的数据结构，其中包含了内核（Win32k）中 Windows 图形和窗口管理代码维护 GUI 进程状态信息（这些信息是在进程进行过至少一次 USER/GDI 系统调用时就已定义好的）所需的全部信息。W32PROCESS 的基本结构如图 3-6 所示。但由于 Win32k 结构的类型信息未在公开的符号中提供，我们无法通过简单的实验展示这些信息。此外，与图形有关的数据结构和概念的介绍也已超出了本书范围。

![](images/page_113_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  Input["Input Data"] --> Process1["进程"]
  Process1 --> EPROCESS["EPROCESS"]
  Process1 --> GDIList["GDI列表"]
  Process1 --> DirectXData["DirectX进程数据"]
  Process1 --> DirectComposition["DirectComposition进程数据"]
  GDIList --> DirectXData
  DirectXData --> DXGPROCESS["DXGPROCESS (singleton)"]
  DirectComposition --> DXGPROCESS
  DXGPROCESS --> W32PROCESS["W32PROCESS"]
  W32PROCESS --> W32PROCESS
```
</details>

图 3-6 W32PROCESS 的基本结构

## 3.3 受保护进程

在 Windows 安全模型中，任何进程运行时所用的令牌只要包含调试权限（例如使用管理员账户运行）即可向计算机上运行的任何其他进程请求所有访问权限。例如，可以读写任意进程内存、注入代码、挂起并恢复线程，以及查询其他进程的信息。诸如 Process Explorer 和任务管理器等工具需要并会请求这些访问权限，借此向用户提供所需功能。

但是这种逻辑行为（保证了管理员始终可以完整控制系统中运行的代码）与媒体行业对使用计算机操作系统播放先进的高质量数字化内容（例如蓝光光盘）所提出的、保护数字化版权管理机制所需的系统行为相冲突了。为了以可靠、受保护的形式播放此类内容，Windows Vista 和 Windows Server 2008 引入了受保护进程这一概念。此类进程能够与普通 Windows 进程并存，但会对系统中其他进程（哪怕是使用管理员特权运行的进程）向此类进程请求访问权限的过程添加很多限制。

任何应用程序均可创建受保护进程，然而只有映像文件使用一种特殊的 Windows Media 证书添加了数字签名后，操作系统才会对进程提供保护。Windows 中的受保护媒体路径（Protected Media Path，PMP）可以通过受保护进程为高价值媒体提供保护，诸如 DVD 播放软件等应用程序的开发者则能通过媒体基础（Media Foundation，MF）API 使用受保护进程这个功能。

音频设备图形进程（Audiodg.exe）就是一种受保护进程，受保护的音乐内容可通过该进程解码。类似的还有媒体基础受保护管道（Mfpmp.exe），出于类似原因，这也是一种受保护进程（不过默认不运行）。同理，Windows 错误报告（Windows Error Reporting, WER，将在卷 2 第 8 章介绍）客户端进程（Werfaultsecure.exe）也能以受保护的方式运行，因为一旦其他受保护进程崩溃，它需要能访问这些进程。最后，System 进程本身也是受保护的，因为 Ksecdd.sys 驱动程序生成的解密所需的某些信息会存储在该进程的用户模式内存中。System 进程受保护的另一个原因在于，借此可以保护所有内核句柄的完整性（因为 System 进程的句柄表包含了系统中的所有内核句柄）。其他驱动程序有时可能会映射 System 进程用户模式地址空间的内存（例如代码完整性证书和编录数据），这也是需要保护该进程的另一个原因。

在内核层面上，对受保护进程的支持分为两方面。首先，为避免注入攻击，大部分进程创建过程是在内核模式下进行的。（下一节将分别详细介绍受保护进程和标准进程的创建过程。）其次，受保护进程［及其扩展后的“表亲”——受保护进程轻型（Protected Processes Light, PPL）］会在自己的 EPROCESS 结构中设置一个特殊位，借此修改进程管理器中与安全有关的例程的行为，进而拒绝通常会授予管理员的某些访问权限。实际上，受保护进程仅能获得 PROCESS\_QUERY/SET\_LIMITED\_INFORMATION、PROCESS\_TERMINATE 和 PROCESS\_SUSPEND\_RESUME 访问权限。受保护进程中运行的线程也会被禁止获得某些访问权限。这些访问权限的相关内容参见 4.2 节。

Process Explorer 会使用标准的用户模式 Windows API 查询进程内部的信息，因此无法针对此类进程执行某些操作。然而，类似 WinDbg 这样的工具运行在内核调试模式下时，会使用内核模式基础架构获取所需信息，因此可以获得完整信息。有关使用 Process Explorer 操作诸如 Audiodg.exe 等受保护进程时该工具实际行为的具体介绍，可参阅 4.2 节中的实验。

![](images/page_114_image_4.webp)

注意 正如第 1 章所述,为了进行本地内核调试,我们需要将操作系统引导至调试模式(可通过 bcdedit /debug on 启用,或使用 Msconfig 的高级引导选项启用。)这种做法可以减少针对受保护进程和 PMP 进行的基于调试器的攻击。在引导至调试模式后,将无法播放高清内容。

对访问权限的限制，使得内核可以可靠地将受保护进程放置在能避免用户模式访问的沙盒中。另外，因为受保护进程是通过 EPROCESS 结构中的一个标志标识的，管理员依然可以加载禁用该标志的内核模式驱动程序。然而这会违反 PMP 模型的要求且会被认为是恶意操作，能实现此类功能的驱动程序最终可能会被 64 位系统禁止加载，因为内核模式代码签名策略严禁为恶意代码签名。此外内核模式补丁保护（又名 PatchGuard，将在第 7 章介绍）以及受保护环境和身份验证驱动程序（Peauth.sys）也会识别并报告此类尝试。即便在 32 位系统中，驱动程序也必须获得 PMP 策略的认可，否则播放将停止。该策略由微软实施，但并未使用任何内核探测机制。被阻止之后，需要由微软通过人工操作将签名标记为恶意的签名，并更新内核。

## 3.3.1 受保护进程轻型（PPL）

如上所述，受保护进程最初的模型主要围绕数字版权管理（Digital Rights Management, DRM）内容展开。从 Windows 8.1 和 Windows Server 2012 R2 开始，引入了受保护进程模型扩展——受保护进程轻型（Protected Process Light, PPL）。

PPL 可以受到与传统受保护进程相同的保护，即用户模式代码（哪怕提权后运行）无法通过注入线程的方式渗透进此类进程，也无法获取有关已加载 DLL 的详细信息。而 PPL 模型对可实现的保护增加了一个新的维度——属性值。不同签名方（signer）的信任程度各不相同，因此一个 PPL 可以实现比其他 PPL 更严格或更宽松的保护。

随着 DRM 从单纯的多媒体内容 DRM 逐渐演化为 Windows 许可 DRM 及 Windows 应用商店 DRM，标准的受保护进程机制也要根据签名方值的差异区别对待。最终，各种获得认可的签名方还可定义对于受保护程度较低的进程需要拒绝哪些访问权限。一般来说，唯一允许的访问掩码（access mask）包括 PROCESS\_QUERY/SET\_LIMITED\_INFORMATION 和 PROCESS\_SUSPEND\_RESUME，某些 PPL 签名方可以不允许 PROCESS\_TERMINATE。

表 3-1 列出了 EPROCESS 结构中所存储的保护标记可用的值。

表 3-1 EPROCESS 结构中所存储的保护标记可用的值

| 内部保护进程级别符号 | 保护类型 | 签名方 |
| --- | --- | --- |
| PS_PROTECTED_SYSTEM (0x72) | 受保护 | WinSystem |
| PS_PROTECTED_WINTCB (0x62) | 受保护 | WinTcb |
| PS_PROTECTED_WINTCB_LIGHT (0x61) | 受保护轻型 | WinTcb |
| PS_PROTECTED_WINDOWS (0x52) | 受保护 | Windows |
| PS_PROTECTED_WINDOWS_LIGHT (0x51) | 受保护轻型 | Windows |
| PS_PROTECTED_LSA_LIGHT (0x41) | 受保护轻型 | Lsa |
| PS_PROTECTED_ANTIMALWARE_LIGHT (0x31) | 受保护轻型 | Anti-malware |
| PS_PROTECTED_AUTHENTICODE (0x21) | 受保护 | Authenticode |
| PS_PROTECTED_AUTHENTICODE_LIGHT (0x11) | 受保护轻型 | Authenticode |
| PS_PROTECTED_NONE (0x00) | 无 | 无 |

表 3-1 显示了签名方及其级别。根据能力的大小，这里定义了多种签名方。WinSystem 是最高优先级的签名方，主要供 System 进程以及 Memory Compression 进程等最小进程使用。对于用户模式进程，WinTCB（Windows Trusted Computer Base）是最高优先级的签名方，可用于保护关键进程。内核可能对此类进程有非常深入的了解，因而可能会降低其安全边界。在理解进程能力时需要注意:首先，受保护进程的能力始终胜过 PPL；其次，高值签名方签名的进程可以访问低值签名方签名的进程，但这一原则反之不成立。表 3-2 列出了签名方的不同级别（数值越大，能力越大）及说明。我们也可以在调试器中使用 PS\_PROTECTED\_SIGNER 类型转储出这些信息。

表 3-2 签名方的不同级别及说明

| 签名方名称(PS_PROTECTED_SIGNER) | 级别 | 说明 |
| --- | --- | --- |
| PsProtectedSignerWinSystem | 7 | System 和最小进程(包括 Pico 进程) |
| PsProtectedSigncrWinTcb | 6 | 关键 Windows 组件。PROCESS_TERMINATE 将被拒绝 |
| PsProtectedSignerWindows | 5 | 处理敏感数据的重要 Windows 组件 |
| PsProtectedSignerLsa | 4 | Lsass.exe(如果配置为在受保护模式下运行) |
| PsProtectedSignerAntimalware | 3 | 反恶意软件服务和进程,包括第三方。PROCESS_TERMINATE 将被拒绝 |
| PsProtectedSignerCodecGen | 2 | NGEN(.NET 原生代码生成) |
| PsProtectedSignerAuthenticode | 1 | 承载 DRM 内容或加载用户模式字体 |
| PsProtectedSignerNone | 0 | 无效(无保护) |

至此大家可能会好奇，如何禁止恶意进程宣称自己为受保护进程并借此保护自己躲避反恶意软件（Anti Malware，AM）应用程序的检查。因为 Windows Media DRM 证书已不再是运行受保护进程所必需的，微软对代码完整性模块进行了扩展，借此可以理解两个特殊的增强型密钥用法（Enhanced Key Usage，EKU）OID，并可将其编码至数字化代码签名证书 1.3.6.1.4.1.311.10.3.22 和 1.3.6.1.4.1.311.10.3.20 中。只要出现一个此类 EKU，证书中硬编码的签名方和颁发方（issuer）字符串将与其他可能的 EKU 相结合，随后关联至不同的 Protected Signer 值。例如，Microsoft Windows 颁发方可以授予 PsProtectedSignerWindows 这个受保护的签名方值，但前提是 Windows 系统组件验证 EKU（1.3.6.1.4.1.311.10.3.6）

同时存在。例如，图 3-7 显示的 Smss.exe 的证书就可以作为 WinTcb-Light 运行。

最后还需注意，进程的受保护级别还会影响进程可加载的DLL，否则无论通过逻辑bug还是简单的文件替换或伪装，都可让合法的受保护进程被迫加载第三方或恶意库，并用与受保护进程相同的保护级别执行这些内容。为了实现这种检查，要为每个进程提供一个“签名级别”（signature level），该信息存储在EPROCESS的SignatureLevel字段中，随后会使用一个内部查询表在EPROCESS的SectionSignatureLevel中查找对应的“DLL签名级别”。进程加载的任何DLL都必须和主可执行文件一样经过代码完整性组件的检查。例如，可执行文件的签名方为“WinTcb”的进程就只能加载“Windows”或更高签名级别的DLL。

![](images/page_116_image_4.webp)

<details>
<summary>text_image</summary>

General Details Certification Path
Show: <A1>
Field	Value
Public key parameters	05 00
Subject Key Identifier	71 8F ba Be 97 70 20 bc 55 ba...
Subject Alternative Name	Directory Address:SEFJAU.RL
Authority Key Identifier	KeyIDw49 28 02 29 Be 16 14 9...
CRL Distribution Points	[1]CRL Distribution Point: Data...
Authority Information Access	[1]Authentry Info Access: Acc...
Basic Constraints	Subject Type=End Entity: Set
Code Signing (1.3.6.1.5.5.7.3)
Windows System Component Verification (1.3.6.1.4.1.311.10.3.2)
Protected Process Light Verification (1.3.6.1.4.1.311.10.3.22)
Windows TCB Component (1.3.6.1.4.1.311.10.3.23)
Copy to File...	Copy to File...
OK
</details>

图 3-7 Smss.exe 的证书

在 Windows 10 和 Windows Server 2016 中，Smss.exe、

Csrss.exe、Services.exe 和 Wininit.exe 进程使用 WinTcb-Lite 进行了 PPL 签名。在 ARM 架构的 Windows（例如 Windows Mobile 10）中，Lsass.exe 也是以 PPL 的方式运行的，该进程在 x86/x64 架构的系统中可通过注册表或策略配置（见第 7 章）以 PPL 的方式运行。此外某些服务也可配置为以 Windows PPL 或受保护进程的方式运行，如 Sppsvc.exe（软件保护平台）。我们可能还会注意到，某些服务承载进程（Svchost.exe）也会用一定的受保护级别运行，因此很多服务（例如 AppX Deployment Service 和 Windows Subsystem for Linux 服务）也可以运行在受保护模式下。有关此类受保护服务的详细信息可参阅卷 2 第 9 章。

实际上，此类核心系统二进制文件以 TCB 的方式运行，这是实现系统安全性的重要途径。例如，Csrss.exe 可以访问窗口管理器（Win32k.sys）实现的某些私有 API，而具备管理员权限的攻击者可以借此访问内核中的敏感部分。类似地，Smss.exe 和 Wininit.exe 所实现的系统启动和管理逻辑也是二进制文件在无须管理员介入的前提下正常运行的关键。Windows 需要保证这些二进制文件始终以 WinTcb-Lite 的方式运行，只有这样别人才无法在调用 CreateProcess 时不在进程属性中指定正确的进程保护级别就直接运行。这种保护措施又名最小 TCB 列表，可迫使名称与表 3-3 中所列的相同，且位于 System 路径下的任何进程，无论由谁调用，均可获得最小保护级别或签名级别。

表 3-3 最小化 TCB

| 进程名称 | 最小签名级别 | 最小保护级别 |
| --- | --- | --- |
| Smss.exe | 从保护级别推测 | WinTcb-Lite |
| Csrss.exe | 从保护级别推测 | WinTcb-Lite |
| Wininit.exe | 从保护级别推测 | WinTcb-Lite |
| Services.exe | 从保护级别推测 | WinTcb-Lite |
| Werfaultsecure.exe | 从保护级别推测 | WinTcb-Full |
| Sppsvc.exe | 从保护级别推测 | Windows-Full |
| Genvalobj.exe | 从保护级别推测 | Windows-Full |
| Lsass.exe | SE_SIGNING_LEVEL_WINDOWS | 0 |
| Userinit.exe | SE_SIGNING_LEVEL_WINDOWS | 0 |
| Winlogon.exe | SE_SIGNING_LEVEL_WINDOWS | 0 |
| Autochk.exe | SE_SIGNING_LEVEL_WINDOWS* | 0 |

\*符号的签名级别仅适用于使用 UEFI 固件的系统。

## 实验:在 Process Explorer 中查看受保护进程

在这个实验中，我们将看到如何使用 Process Explorer 查看（不同类型的）受保护进程。运行 Process Explorer 并在 Process Image 选项卡中选中 Protection 选项，选中 Protection 复选框，如图 3-8 所示。

随后针对 Protection 列降序排列所有进程，并拖动至顶部。接下来即可看到所有受保护进程及其保护类型。例如，在 64 位 Windows 10 计算机上可以看到类似图 3-9 所示的内容。

![](images/page_117_image_5.webp)

<details>
<summary>text_image</summary>

Select Columns
Process Network	Process Desk	Process Memory
Process GPU	Handle	DLLNET	Status Bar
Process Image	Process Performance	Process I/O
Select the columns that will appear on the Process view of
Process Explorer.
Process Name	Window Title
PID (Process Identifier)	Window Status
User Name	Session
Description	Command Line
Company Name	Comment
Verified Signer	Autostart Location
Version	VmaxTotal
Image Path	DEP Status
Image Type (64 vs 32-bit)	Integrity Level
Package Name	Vinseized
DPI Averageless	ASLR Evolved
Protection	UI Access
Control Flow Guard
OK	Cancel
</details>

图 3-8 选中 Protection 选项

![](images/page_117_image_7.webp)

<details>
<summary>text_image</summary>

File Options View Process Find Handle Users Help
Process PID CPU Protection
System 4 0.19 PsProtectedSignorWinTcb
Minimal.exe 784 PsProtectedSignorWinTcb-Light
Stress.exe 493 PsProtectedSignorWinTcb-Light
Services.exe 868 PsProtectedSignorWinTcb-Light
Canss.exe 643 PsProtectedSignorWinTcb-Light
Canss.exe 752 0.06 PsProtectedSignorWinTcb-Light
NkSiv.exe 4583 PsProtectedSignorAntimalware-Light
MapUpEng.exe 3284 0.05 PsProtectedSignorAntimalware-Light
WUDFHost.exe 2652
WUDFHost.exe 2808
WUDFHost.exe 2892
WudfNSF.exe 5787 0.01
</details>

图 3-9 64 位 Windows 10 计算机上的所有受保护进程及其保护类型

如果在选中一个受保护进程并在配置为查看 DLL 后查看界面底部的区域，会发现这里什么都不会显示。这是因为 Process Explorer 使用用户模式 API 查询已加载的模块时，无法访问受保护进程的此类信息。但 System 进程是一个明显的例外，虽然这也是受保护进程，但 Process Explorer 可以显示已加载的内核模块（主要为驱动程序）列表，因为 System 进程中不包含 DLL。这是通过 EnumDeviceDrivers 这个无须访问进程句柄的系统 API 实现的。

如果切换至句柄视图，则可看到完整的句柄信息。因为 Process Explorer 使用了一个未文档化的 API 返回系统中的所有句柄，所以并不需要特定进程的句柄。Process Explorer 能够识别不同进程的原因是这些信息可以返回每个句柄所关联的 PID。

## 3.3.2 对第三方PPL的支持

借助 PPL 机制，系统对进程的保护能力可扩展至由微软创建的可执行文件的范围之外。例如反恶意软件（AM）程序也能获得这样的保护。典型的 AM 产品通常包含下列三大组件。

(1) 内核驱动程序: 负责拦截文件系统或网络 I/O 请求, 并使用对象、进程和线程回调实现阻止功能。
（2）用户模式的服务（通常用特权账户运行）:配置驱动程序的配置文件，从驱动程序处接收有关“值得关注”事件（例如有文件被感染）的通知，并可能要与本地服务器或互联网通信。

（3）用户模式的 GUI 进程:向用户告知相关信息，让用户在必要时做出处理决策（可选）。

而恶意软件攻击系统的一种可行方式为设法将代码注入使用高特权运行的进程中，甚至直接将代码注入 AM 服务的内部，借此修改甚至完全禁用反恶意软件。然而，如果 AM 服务能够以 PPL 的方式运行，则代码注入将不再可行，且 AM 进程将无法终止，借此 AM 服务能更好地防范针对内核级漏洞的恶意软件。

为了实现这种做法，上述 AM 内核驱动程序必须具备相应的预先启动反恶意软件（Early-Launch Anti Malware, ELAM）驱动程序。本书第 7 章将详细介绍 ELAM。而此类驱动程序最大的特点在于，它需要微软（在对软件发行商进行仔细查验后）提供的一种特殊反恶意软件证书。一旦安装了此类驱动程序，即可在自己的主可执行（PE）文件中包含一个名为 ELAMCERTIFICATEINFO 的自定义资源节。该资源节可描述 3 个额外的签名方（由其公钥加以区分），每个签名方最多可以具备 3 个额外的 EKU（由 OID 加以区分）。当代码完整性系统确认由 3 个签名方中任何一个签名过的任何文件中包含 3 个 EKU 中的任意一个 EKU 后，即可允许该进程请求 PS\_PROTECTED\_ANTIMALWARE\_LIGHT (0x31) 这个 PPL。微软自己的 AM 产品 Windows Defender 就是这样做的，该产品在 Windows 10 上的服务（MsMpEng.exe）使用反恶意软件证书进行了签名，借此可以更好地防范针对 AM 本身发起的攻击，Network Inspection Server（NisSvc.exe）服务也采取了类似做法。

## 3.4 最小进程和 Pico 进程

目前我们所讨论的进程类型及其数据结构似乎都暗指它们的用途是为了执行用户模式的代码，并且为此它们会在内存中包含大量相关数据结构。然而并非所有进程的用途都是如此。例如，System 进程仅仅只是充当大量系统线程的容器，借此这些线程的执行时间才不会污染其他用户模式的进程。该进程还可充当驱动程序句柄（也叫作内核句柄）的容器，以确保这些句柄最终不会被任何应用程序所拥有。

## 3.4.1 最小进程

在为 NtCreateProcessEx 函数设置一个特殊的标志，并且其调用方位于内核模式的情况下，该函数的行为会略有差异，并会导致执行 PsCreateMinimalProcess API，进而导致进程在创建时缺乏前文提到的很多结构。这些缺乏的结构主要如下。

（1）不再设置用户模式地址空间，因此不存在 PEB 和相关结构。
（2）进程不会有映射的 NTDLL，也不会有任何加载程序/API 集的信息。
（3）进程不会绑定区域对象（section object），也就意味着进程的执行或其名称（名称可能为空，或为任意字符串）不具备相关的可执行映像文件。
（4）EPROCESS 标志中会设置 Minimal 标志，导致所有线程成为最小线程，同时可以避免任何用户模式的分配，例如 TEB 或用户模式栈(有关 TEB 的详细信息参见第 4 章)。

如本书第 2 章所述，Windows 10 至少具备两个最小进程:System 进程和 Memory Compression 进程。如果启用基于虚拟化的安全性（见第 2 章和第 7 章），可能还会有第三个最小进程——Secure System 进程。

最后，在 Windows 10 系统中还可以通过其他方式运行最小进程:启用适用于 Linux的 Windows 子系统（WSL）这一可选功能（见第 2 章）。借此即可安装由 Lxss.sys 和 LxCore.sys 驱动程序组成且系统自带的 Pico 提供程序。

## 3.4.2 Pico 进程

在允许从内核组件访问用户模式虚拟地址空间并对其进行保护方面，最小进程的用途较为有限。Pico 进程则在这方面扮演了更重要的角色，可以让一种名为 Pico 提供程序的特殊组件控制（从操作系统的角度来看）其执行过程中的大部分操作。这种程度的控制最终使得此类提供程序可以模拟与操作系统内核截然不同的行为，并确保底层用户模式库无法察觉自己正在 Windows 操作系统中运行。从本质上来说，这是微软研究院 Drawbridge 项目的一种实现，也被用于通过类似方式让 SQL Server 支持 Linux（尽管在 Linux 内核的基础上使用了一种基于 Windows 库的操作系统）。

为了让系统支持 Pico 进程，我们必须首先具备提供程序。此类提供程序可以注册至 PsRegisterPicoProvider API，但必须遵守一个非常特殊的规则:Pico 提供程序必须先于任何第三方驱动程序加载（包括引导驱动程序）。实际上，在有限的十几个核心驱动程序中，只有一个可以在该功能被禁用前调用这个 API，且这些核心驱动程序必须使用微软签名方证书和 Windows 组件 EKU 签名。在启用了可选 WSL 组件的 Windows 系统中，这个核心驱动程序为 Lxss.sys，可在另一个驱动程序（LxCore.sys）稍后加载之前充当存根（stub）驱动程序，随后将由 LxCore.sys 接管 Pico 提供程序，进而将多种分派表转移给自己。另外注意，在撰写本书时，唯有这一个核心驱动程序可将自己注册为 Pico 提供程序。

当 Pico 提供程序调用注册 API 时，我们会收到一系列函数指针，进而借此创建并管理 Pico 进程。

（1）用一个函数创建 Pico 进程，用另一个函数创建 Pico 线程。
（2）用一个函数获取 Pico 进程的上下文（一种可供提供程序用于存储特定数据的属性指针），用另一个函数设置上下文，并对 Pico 线程用另一组函数执行类似操作，借此可为 ETHREAD 或 EPROCESS 的 PicoContext 字段填充数据。
（3）用一个函数获取 Pico 线程的 CPU 上下文结构（CONTEXT），用另一个函数设置该结构。
（4）用一个函数更改 Pico 线程的 FS 或 GS 段，这些段通常被用户模式代码用于指向某些线程的本地结构（例如 Windows 中的 TEB）。
(5) 用一个函数终止 Pico 线程，并用另一个函数终止 Pico 进程。

(6) 用一个函数挂起 Pico 线程，并用另一个函数恢复。

如上所述，Pico 提供程序可以借助这些函数创建完整的自定义进程和线程，并自行控制初始启动阶段、段注册以及相关数据。然而仅仅这样并不能模拟另一个操作系统。这还需要转移另一组函数指针，但这次是从提供程序转移至内核，当 Pico 线程或进程执行某些值得关注的活动后充当回调函数。

（1）当 Pico 线程使用 SYSCALL 指令发起系统调用时对应的回调函数。
(2) 当 Pico 线程抛出异常时的回调函数。
（3）当 Pico 线程内部针对内存描述符列表（Memory Descriptor List，MDL）执行探测和锁操作出错时的回调函数。

(4) 当调用方请求 Pico 进程名称时的回调函数。
(5) 当 Windows 事件跟踪（ETW）请求 Pico 进程用户模式栈跟踪时的回调函数。
(6) 当应用程序视图打开到 Pico 进程或 Pico 线程句柄时的回调函数。
(7) 当请求终止 Pico 进程时的回调函数。
(8) 当 Pico 线程或 Pico 进程意外终止时的回调函数。

Pico 提供程序还可以利用内核补丁保护（Kernel Patch Protection，KPP）机制（见第7章）保护自己的回调和系统调用，并防止欺骗性或恶意 Pico 提供程序将自己注册到合法 Pico 提供程序之上。

显然，借助这种前所未有的方式访问用户-内核间可能的转换，以及 Pico 进程/线程和其余系统组件间可见的内核-用户交互，Pico 提供程序（以及相关的用户模式的库）可以通过完整封装的方式对 Windows 之外其他完全不同的内核实现进行彻底的包装（当然还有一些例外，线程调度规则和“提交”等内存管理规则依然适用）。正确编写的应用程序对此类内部算法应该是不敏感的，因为就算在通常执行所用的操作系统中执行，这些算法也有可能出现改动。

Pico 提供程序本质上是一种自定义开发的内核模块，通过实现必要的回调响应 Pico 进程可能产生或抛出的各种可能事件（见前文）。因此 WSL 能够在用户模式下运行未经修改的 Linux ELF 二进制文件，这一过程仅受制于系统调用模拟工作和相关功能的完善程度。

将最小进程、Pico 进程和常规 NT 进程结合在一起来看，我们可以用图 3-10 代表它们之间的不同结构。

![](images/page_120_image_12.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph NT_Process["NT进程"]
  A["System"] --> B["User mode"]
  C["System (EVB)"] --> D["内核模式"]
  E["User mode & User class"] --> F["执行体和内核"]
  G["System (DL)"] --> H["syscalls"]
  end

  subgraph Minimum_Process["最小进程"]
  I["System"] --> J["syscalls"]
  K["System"] --> L["执行体和内核"]
  end

  subgraph Pico_Process["Pico进程"]
  M["System"] --> N["syscalls"]
  O["System"] --> P["Pico提供程序\n(Lxss/LXCore)"]
  end

  %% Flow from NT to Minimum Process
  %% Flow from Minimum Process to Pico Process
```
</details>

图 3-10 进程之间的不同结构

## 3.5 Trustlet（安全进程）

第 2 章提到，Windows 提供了一系列基于虚拟化的安全性（VBS）功能，例如 Device Guard 和 Credential Guard。这些功能可以借助虚拟机监控程序提高操作系统和用户数据的安全性。我们还简要介绍了 Credential Guard（见第 7 章）是如何运行在一个全新的隔离用户模式环境中，在无特权（Ring 3）的情况下具备 VTL 1 的虚拟信任级别，因而可以同时为常规 VTL 0 环境中运行的 NT 内核（Ring 0）和应用程序（Ring 3）提供保护的。接下来我们一起看看内核是如何设置并执行此类进程的，以及此类进程使用的不同数据结构。

## 3.5.1 Trustlet的构造

首先注意，尽管 Trustlet 也是常规的 Windows 可移植可执行（PE）文件，但它们包含了某些与 IUM 有关的属性。

（1）由于 Trustlet 可用的系统调用数量有限，因此只能从有限的 Windows 系统 DLL（C/C++运行时、KernelBase、Advapi、RPC 运行时、CNG Base Crypto 以及 NTDLL）中导入。注意，只作用于数据结构（例如 NTML、ASN.1 等）的数学性 DLL 也是可用的，因为它们不执行任何系统调用。
（2）可以从自己可用的、与 IUM 有关的系统 DLL（也叫作 Iumbase）中调用，这些 DLL 提供了 Base IUM 系统 API，并对邮件槽（mailslot）、存储框（storage box）、加密（cryptography）等提供了支持。最终这个库会调用至 Iumdll.dll（VTL 1 版本的 Ntdll.dll）

的内部，并可包含安全系统调用（指由安全内核实现的、不会被传递给常规 VTL 0 内核的系统调用）。

（3）可以包含一个名为.tPolicy的PE节，以及一个名为s\_IumPolicyMetadata的导出的全局变量。借此为安全内核围绕对Truselet允许的VTL0访问（例如允许调试、崩溃转储支持等）实现策略设置提供所需的元数据。

（4）对使用包含隔离用户模式 EKU（1.3.6.1.4.1.311.10.3.37）的证书进行签名。图 3-11 显示了 LsaIso.exe 的证书数据以及其中的 IUM EKU。

此外在使用 CreateProcess 请求在 IUM 中执行，或指定启动属性时，必须用一个特定的进程属性启动 Trustlet。下文将分别介绍此处涉及的策略元数据和进程属性。

![](images/page_121_image_12.webp)

<details>
<summary>text_image</summary>

Certificate
General Details Certification Path
Show: <ALL>
Field	Value
Issuer	Microsoft Development PCA 2...
Valid from	August 11, 2016 9:18:39 PM
Valid to	May 15, 2017 9:18:39 PM
Subject	Microsoft Windows, Microsoft ...
Public key	R5A (2048 Bits)
Public key parameters	05 00
Enhanced Key Usage	Code Signing (1.3.6.1.5.5.7.3...
Submit Key Identifier	28.60.06.26.6:11.4:39.69.99
Code Signing (1.3.6.1.5.5.7.3.3)
Windows System Component Verification (1.3.6.1.4.1.311.10.3.6)
Isolated User Mode (LVM) (1.3.6.1.4.1.311.10.3.37)
Protected Process Verification (1.3.6.1.4.1.311.10.3.24)
Lifetime Signing (1.3.6.1.4.1.311.10.3.13)
Preview Build Signing (1.3.6.1.4.1.311.10.3.27)
Edit Properties...	Copy to File...
OK
</details>

图 3-11 LsaIso.exe 的证书数据以及其中的 Trustlet EKU

## 3.5.2 Trustlet 策略元数据

策略元数据包含了多种选项，可用于配置 Trustlet 在 VTL 0 模式下的“可访问性”。这是通过之前提到的 s\_IumPolicyMetadata 导出结构描述的，其中可包含一个版本号（目前设置为“1”）以及 Trustlet ID。后者具备唯一性，可用于在各种已知 Trustlet 中区分指定的那一个（例如 BioIso.exe 的 Trustlet ID 为 4）。最后，元数据也提供了一组策略选项，目前可支持的选项见表 3-4。显而易见，这些策略是已签名可执行文件数据的一部分，对其进行改动将导致 IUM 签名失效，进而无法执行。

表 3-4 目前可支持的 Trustlet 策略选项

| 策略 | 含义 | 详情 |
| --- | --- | --- |
| ETW | 启用或禁用 ETW |  |
| Debug | 配置调试 | 调试可随时启用,但前提是 SecureBoot 已禁用,或使用按需质询/回应机制 |
| Crash Dump | 启用或禁用崩溃转储 |  |
| Crash Dump Key | 指定崩溃转储加密所用的公钥 | 转储文件可提交给微软产品团队,他们有解密所需的私钥 |
| Crash Dump GUID | 指定崩溃转储密钥的标识符 | 借此产品团队即可使用/识别多个密钥 |
| Parent Security Descriptor | SDDL 格式 | 用于验证所有者/父进程是否符合预期 |
| Parent Security Descriptor Revision | SDDL 格式修订 ID | 用于验证所有者/父进程是否符合预期 |
| SVN | 安全版本 | 具备唯一性的数字,可被 Trustlet 用于(以自己的身份)加密 AES256/GCM 消息 |
| Device ID | 安全设备 PCI 标识符 | Trustlet 只能与 PCI ID 匹配的安全设备通信 |
| Capability | 启用强大的 VTL 1 能力 | 可允许访问 Create Secure Section API、DMA 以及对安全设备和安全存储 API 进行用户模式 MMIO 访问 |
| Scenario ID | 为此二进制文件指定场景 ID | 编码为 GUID,为确保可用于已知场景,必须在创建安全映像节时由 Trustlet 指定 |

## 3.5.3 Trustlet 的属性

启动 Trustlet 需要正确使用 PS\_CP\_SECURE\_PROCESS 属性，该属性首先可用于验证调用方是否真正希望创建一个 Trustlet，并可验证所执行的 Trustlet 是否确实是调用方真正希望执行的 Trustlet。这是通过在属性中嵌入 Trustlet 标识符实现的，该标识符必须与策略元数据所包含的 Trustlet ID 一致。随后可以指定一个或多个属性，见表 3-5。

表 3-5 Trustlet 的属性

| 属性 | 含义 | 详情 |
| --- | --- | --- |
| Mailbox Key | 用于检索邮箱(mailbox)数据 | 邮箱可供 Trustlet 与 VTL 0 环境共享数据,前提是 Trustlet 密钥必须是已知的 |
| Collaboration ID | 设置在使用安全存储IUM API时要使用的合作 ID | 安全存储可供 Trustlet 在相互之间共享数据,前提是它们具备相同的合作 ID。如果合作 ID 不存在,可用 Trustlet 实例 ID 代替 |
| TK Session ID | 标识会在 Crypto 中使用的会话 ID | — |

## 3.5.4 系统内置的 Trustlet

在撰写本书时，Windows 10 包含 5 个 Trustlet，它们分别具备自己的标识号（见表 3-6）。请注意 Trustlet ID 0 代表安全内核本身。

表 3-6 系统内置的 Trustlet

| 二进制名称(Trustlet ID) | 描述 | 策略选项 |
| --- | --- | --- |
| LsaIso.exe (1) | Credential Guard 和 Key Guard Trustlet | 允许 ETW、禁用调试、允许崩溃转储加密 |
| Vmsp.exe (2) | 安全虚拟机工作进程(vTPM Trustlet) | 允许 ETW、禁用调试、禁用崩溃转储、启用安全存储能力、验证父安全描述符是否为 S-1-5-83-0(NT VIRTUAL MACHINE\\Virtual Machines) |
| Unknown (3) | vTPM 密钥登记 Trustlet | 未知 |
| BioIso.exe (4) | 安全生物特征 Trustlet | 允许 ETW、禁用调试、允许崩溃转储加密 |
| FsIso.exe (5) | 安全框架服务器 Trustlet | 禁用 ETW、允许调试、启用创建安全区域能力、使用场景 ID{AE53FC6E-8D89-4488-9D2E-4D008731C5FD} |

## 3.5.5 Trustlet 的标识

Trustlet 具备多种形式的标识，下列这些标识均可在系统中使用。

（1）Trustlet 标识符或 Trustlet ID。存储在 Trustlet 策略元数据中的一种硬编码整数，同时也必须用于 Trustlet 的进程创建属性中。它确保了系统了解数量有限的 Trustlet，并且调用方启动的 Trustlet 恰好是自己需要的。

（2）Trustlet 实例。由安全内核生成，在密码学层面上可保证安全的 16 字节随机数。在不使用合作 ID 的情况下，可以使用 Trustlet 实例保证安全存储 API 只允许这一个实例的 Trustlet 在自己的存储 Blob 中读取/存储数据。

（3）合作 ID。如果一个 Trustlet 需要允许使用相同 ID 的其他 Trustlet，或同一个 Trustlet 的其他实例以共享方式访问同一个安全存储 Blob，此时将需要使用该 ID。具备该 ID 的情况下调用 Get 或 Put API 时，Trustlet 的实例 ID 将会被忽略。

（4）安全版本号（Security Version Number，SVN）。可供 Trustlet 通过强密码证明的方式了解已签名或已加密数据的来源。Credential Guard 和 Key Guard 加密 AES256/GCM 数据时会使用该标识，Cryptography Report 服务也会用到该标识。

(5) 场景 ID。可供 Trustlet 创建（基于标识的）命名安全内核对象，例如安全区域。这个 GUID 会验证 Trustlet 是否是在事先确定的场景中创建此类对象，这是通过在命名空间中使用该 GUID 添加标记的方式实现的。因此其他 Trustlet 如果希望打开同一个命名对象，就必须具备相同的场景 ID。注意，有可能会存在多个场景 ID，但目前的 Trustlet 都只能使用一个。

## 3.5.6 隔离用户模式服务

以 Trustlet 的方式运行，这种做法的好处不仅在于可以防范来自常规（VTL 0）环境的攻击，而且可以访问安全内核专门为 Trustlet 提供的特权和受保护安全系统调用。此类服务包括安全设备、安全区域、邮箱、标识密钥、加密服务和安全存储。

(1) 安全设备 (IumCreateSecureDevice、IumDmaMapMemory、IumGetDmaEnabler、IumMapSecureIo、IumProtectSecureIo、IumQuerySecureDeviceInformation、IopUnmap SecureIo、IumUpdateSecureDeviceState)。可用于访问原本无法从 VTL 0 访问且专属于安全内核 (及附属安全 HAL 和安全 PCI 服务) 的安全 ACPI 或 PCI 设备。具备相关能力的 Trustlet (见 3.5.2 节) 可以将此类设备的寄存器映射至 VTL 1 IUM, 并有可能执行直接内存访问 (DMA) 传输。此外, Trustlet 使用 SDFHost.dll 中的安全设备框架 (Secure Device Framework, SDF) 作为此类硬件的用户模式设备驱动程序。Windows Hello 中的安全生物验证就利用了这样的能力, 例如安全 USB 智能卡 (通过 PCI) 或摄像头/指纹传感器 (通过 ACPI)。

（2）安全区域（IumCreateSecureSection、IumFlushSecureSectionBuffers、IumGetExposed SecureSection、IumOpenSecureSection）。可用于与 VTL 0 驱动程序（需要使用 VslCreateSecure Section）通过暴露的安全区域共享物理内存页，也可用于在 VTL 1 中以命名安全区域（利用了 3.5.5 节中基于标识的机制）的方式与其他 Trustlet，或同一 Trustlet 的其他实例共享数据。为了使用这些功能，Trustlet 需要具备 3.5.2 节所介绍的安全区域能力。

（3）邮箱（IumPostMailbox）。可供 Trustlet 与常规（VTL 0）内核中的组件通过最多 8 个邮件槽（slot）共享最多 4KB 的数据，并可调用 VslRetrieveMailbox 传递槽标识符和邮箱密钥。例如 VTL 0 中的 Vid.sys 可以借此从 Vmsp.exe 这个 Trustlet 中获取 vTPM 功能所用的各种机密。
(4) 标识密钥 (IumGetIdk)。可供 Trustlet 获取具备标识唯一性的解密密钥或签名密钥。该密钥在每台计算机上是唯一的，且仅能通过 Trustlet 获取。它也是 Credential Guard 功能的重要组成部分，可以对计算机及来自 IUM 的凭据的唯一性进行验证。
（5）加密服务（IumCrypto）。可供 Trustlet 使用本地或由安全内核生成、仅供 IUM 使用的预引导会话密钥加密和解密数据、获取 TPM 绑定句柄、获取安全内核的 FIPS 模式，或获取安全内核为 IUM 生成的随机数生成器（Random Number Generator，RNG）种子。无论是否曾连接至调试器，或曾请求过任何其他 Trustlet 控制的数据，它都可以让 Trustlet 使用该 Trustlet 的标识和 SVN 生成“使用 IDK 进行签名，使用 SHA-2 创建散列，并包含时间戳”的报告，或生成策略元数据的转储。Trustlet 可将其用作一种类似 TPM 的测量措施来证明自己未经篡改。
(6) 安全存储（IumSecureStorageGet、IumSecureStoragePut）。可供具备安全存储能力（见 3.5.2 节）的 Trustlet 存储任意大小的存储 Blob，并在稍后通过自己的唯一 Trustlet 实例或与其他 Trustlet 共享相同的合作 ID 从 Blob 中检索内容。

## 3.5.7 Trustlet 可访问的系统调用

为了通过安全内核将攻击面和暴露范围降至最小，对于数百个系统调用，常规（VTL 0）应用程序只能使用其中的一少部分（不到 50 个）。这些系统调用与 Trustlet 可以使用的系统 DLL（具体可使用的系统调用见 3.5.1 节）相兼容，并提供 RPC 运行时（Rpcrt4.dll）和 ETW 追踪所需服务的最低要求。

（1）Worker Factory 和线程 API。用于支持 RPC 所用的线程池 API 和加载程序所用的 TLS 槽。
（2）进程信息 API。用于支持 TLS 槽和线程栈分配。
（3）事件、信号量、等待和完成 API。用于支持线程池和同步。
（4）高级本地过程调用（ALPC）API。用于支持通过ncalrpc传输的本地RPC。
（5）系统信息 API。用于支持读取安全引导信息、用于 Kernel32.dll 和线程池缩放的基本和 NUMA 系统信息、性能信息，以及时间信息的子集。
(6) 令牌 API。为 RPC 模拟提供了最小支持。
（7）虚拟内存分配 API。用于支持由用户模式堆管理器进行的分配。
（8）节 API。用于支持（DLL 映像的）加载程序以及安全区域功能（在通过前文提到的安全系统调用创建/暴露后）。
(9) 追踪控制 API。用于支持 ETW。
（10）异常和继续 API。用于支持结构化异常处理（Structured Exception Handling，SHE）。

上述内容足以证明，Trustlet 对设备 I/O 等操作的支持（无论是针对文件还是实际的物理设备）都是不可行的（例如，根本不支持 CreateFile API），对于注册表 I/O 也是如此。此外，也不支持其他进程的创建或使用任何类型的图形 API（VTL 1 中不具备 Win32k.sys驱动程序)。因此 Trustlet 实际上可以理解成一种为复杂前端（位于 VTL 0 中）执行工作任务，但被隔离的后端“工人”（位于 VTL 1 中），只能使用 ALPC 这一种通信机制，或暴露出安全区域（安全区域的句柄也只能通过 ALPC 来传递）。在第 7 章中，我们将详细介绍一种特殊的 Trustlet——LsaIso.exe 的具体实现，该 Trustlet 提供了 Credential Guard 和 Key Guard 功能。

## 实验:识别安全进程

安全进程除了可以通过名称加以识别,还可以通过两种方法在内核模式调试器中识别出来。首先,每个安全进程都有一个安全 PID,该 ID 代表了这个进程在安全内核的句柄表中的句柄。常规(VTL 0)内核在进程中创建线程或请求将其终止时会用到该 ID。其次,线程本身有个相关联的线程 Cookie,代表了线程在安全内核线程表中的索引。

我们可以尝试在内核模式调试器中执行如下操作。

```asm
lkd> !for_each_process .if @@(((nt!_EPROCESS*)${@#Process})->Pcb.SecurePid) {
.printf "Trustlet: %ma (%p)\n", @@(((nt!_EPROCESS*)${@#Process})->ImageFileName),
#@Process }
Trustlet: Secure System (ffff9b09d8c79080)
Trustlet: LsaIso.exe (ffff9b09e2ba9640)
Trustlet: BioIso.exe (ffff9b09e61c4640)
lkd> dt nt!_EPROCESS ffff9b09d8c79080 Pcb.SecurePid
    +0x000 Pcb          :
        +0x2d0 SecurePid      : 0x00000001'40000004
lkd> dt nt!_EPROCESS ffff9b09e2ba9640 Pcb.SecurePid
    +0x000 Pcb          :
        +0x2d0 SecurePid      : 0x00000001'40000030
lkd> dt nt!_EPROCESS ffff9b09e61c4640 Pcb.SecurePid
    +0x000 Pcb          :
        +0x2d0 SecurePid      : 0x00000001'40000080
lkd> !process ffff9b09e2ba9640 4
PROCESS ffff9b09e2ba9640
    SessionId: 0 Cid: 0388 Peb: 6cdc62b000 ParentCid: 0328
    DirBase: 2f254000 ObjectTable: ffffc607b59b1040 HandleCount: 44.
    Image: LsaIso.exe
        THREAD ffff9b09e2ba2080 Cid 0388.038c Teb: 0000006cdc62c000 Win32Thread:
00000000000000 WAIT
lkd> dt nt!_ETHREAD ffff9b09e2ba2080 Tcb.SecureThreadCookie
    +0x000 Tcb          :
        +0x31c SecureThreadCookie     : 9
```

## 3.6 CreateProcess 的流程

我们之前介绍了多种可以在进程状态操作和管理过程中使用的数据结构，以及如何用不同工具和调试器命令查看这些信息。本节将介绍这些数据结构是如何以及何时创建并填充的，以及进程背后的整体创建和终止行为。大家将会看到，所有已经文档化的进程创建函数最终将调用 CreateProcessInternalW，因此我们也会从这里着手。

创建一个 Windows 进程需要执行多个步骤，共涉及操作系统的 3 个部分:Windows客户端库 Kernel32.dll（CreateProcessInternalW 实际开始执行工作的地方）、Windows 执行体，以及 Windows 子系统进程（Csrss）。由于 Windows 采用了多环境子系统的架构，以及创建执行体进程对象（以便供其他子系统使用）与创建 Windows 子系统进程这两个工作是分开进行的，因此尽管下文介绍的 CreateProcess 函数的工作流程非常复杂，但实际上其中的部分工作是与 Windows 子系统加入的语义有关的，而非创建执行体进程对象必需的核心工作。

下面的内容概括汇总了使用 Windows 的 CreateProcess\*函数创建进程的主要步骤。每一步执行的操作将在后续章节进一步详细介绍。

![](images/page_126_image_4.webp)

注意 CreateProcess 执行的很多步骤都与进程虚拟地址空间的建立有关，因此涉及很多与内存管理有关的术语和结构，这些内容将在第 5 章详细介绍。

（1）验证参数，将 Windows 子系统标志和选项转换为原生形式，解析、验证并转换属性列表为原生形式。

（2）打开要在进程中执行的映像文件 (.exe)。

（3）创建 Windows 执行体进程对象。

（4）创建初始线程（栈、上下文、Windows执行体线程对象）。

（5）执行创建之后需要的、与 Windows 子系统有关的进程初始化操作。

(6) 开始执行初始线程（除非指定了 CREATE\_SUSPENDED 标志）。

（7）在新进程和线程的上下文中完成地址空间的初始化操作（如加载所需的 DLL），并开始执行程序的入口点。

图 3-12 概括展现了 Windows 创建进程的全过程。

![](images/page_126_image_14.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph sg["\"创建进程\""]
  A["转换并验证参数和标志"] --> B["打开EXE并创建节对象"]
  B --> C["创建Windows进程和线程对象"]
  C --> D["执行Windows子系统指定的进程初始化任务"]
  D --> E["设置新的进程和线程"]
  E --> F["开始执行初始线程"]
  F --> G("完成")
  end

  subgraph Windows["\"Windows子系统\""]
    H["Windows子系统"] -.-> I["设置新的进程和线程"]
  I --> F
  end

  subgraph sg_2["\"新进程\""]
  J["最终的进程初始化"] --> K["开始执行入口点"]
  K --> L["阶段7"]
  L --> M["阶段6"]
  M --> N["阶段6"]
  end
```
</details>

图 3-12 Windows 创建进程的全过程

## 3.6.1 第 1 阶段:转换并验证参数和标志

在打开要运行的可执行映像前，CreateProcessInternalW 需要执行下列操作。

(1) 新进程的优先级类是通过 CreateProcess\*函数中 CreationFlags 参数内的独立位指定的, 因此我们可以为一个 CreateProcess\*调用指定多个优先级类。Windows 会选择所设置的最低优先级类, 借此确定最终要为进程分配哪个优先级类。

Windows 共定义了 6 个进程优先级类，每个值对应一个数字。

“空闲”或“低”（4），如任务管理器中所示。
■ 低于正常（6）。
正常（8）。
高于正常（10）。
高(13)。
实时（24）。

优先级类可作为进程中所创建线程的基础优先级。该数值不会直接影响进程本身，只会影响进程中的线程。有关进程优先级类及其对线程调度的影响详见本书第4章。

(2) 如果新进程未指定优先级类, 则会默认使用 “正常” 优先级类。如果新进程指定了 “实时” 优先级类, 且该进程的调用方不具备 Increase Scheduling Priority 特权 (SE\_INC\_BASE\_PRIORITY\_NAME), 此时将使用高优先级类代替。换句话说, 进程的创建过程不会仅仅因为调用方的特权不足以创建 “实时” 优先级类的进程而失败, 这样创建出来的进程只是无法获得 “实时” 那么高的优先级而已。

（3）如果创建时使用的标志指定了进程需要被调试，Kernel32会调用DbgUiConnectToDbg发起到Ntdll.dll中原生调试代码的连接，并从当前线程的环境块（TEB）中获取调试对象句柄。

(4) 如果创建时使用的标志有指定，Kernel32.dll 将设置默认的硬错误模式。

(5) 与用户有关的属性列表会从 Windows 子系统格式转换为原生格式，并会添加内部属性。可添加到属性列表中的可能属性（如果存在的话，还包括其文档化的 Windows API 形式）见表 3-7。

![](images/page_127_image_16.webp)

注意 CreateProcess\*调用传递的属性列表允许把复杂度超过简单状态代码的信息传回给调用方，例如初始线程的 TEB 地址或有关映像节的信息。这是保护进程所必需的，因为在创建了子进程后，父进程将无法查询这些信息。

表 3-7 可添加到属性列表中的可能属性

| 原生属性 | 等价的 Win32 属性 | 类型 | 描述 |
| --- | --- | --- | --- |
| PS_CP_PARENT_PROCESS | PROC_THREAD_ATTRIBUTE_PARENT_PROCESS,也可用于提权 | 输入 | 指向父进程的句柄 |
| PS_CP_DEBUG_OBJECT | 不可用,可在使用 DEBUG_PROCESS 标志时使用 | 输入 | 如果进程以调试模式启动,可作为调试对象 |
| PS_CP_PRIMARY_TOKEN | 不可用,可在使用 CreateProcess AsUser/WithTokenW 时使用 | 输入 | 如果使用 CreateProcessAsUser,可作为进程令牌 |
| PS_CP_CLIENT_ID | 不可用,可由 Win32 API 作为参数返回(PROCESS_INFORMATION) | 输出 | 返回初始线程和进程的 TID 与 PID |
| PS_CP_TEB_ADDRESS | 不可用,内部使用不公开 | 输出 | 返回初始线程的 TEB 地址 |
| PS_CP_FILENAME | 不可用,可作为 CreateProcess API 的参数 | 输入 | 即将创建的进程的名称 |
| PS_CP_IMAGE_INFO | 不可用,内部使用不公开 | 输出 | 返回SECTION_IMAGE_INFORMATION,其中包含了有关可执行文件版本、标志和子系统的信息,以及栈大小和入口点 |
| PS_CP_MEM_RESERVE | 不可用,仅供SMSS 和 CSRSS 内部使用 | 输入 | 在初始进程地址空间创建过程中要保留的虚拟内存块数组,可保证在没有进行其他分配的情况下依然有可用内存 |
| PS_CP_PRIORITY_CLASS | 不可用,可作为CreateProcess API的参数传入 | 输入 | 进程将要获得的优先级类 |
| PS_CP_ERROR_MODE | 不可用,可通过CREATE_DEFAULT_ERROR_MODE 标志传入 | 输入 | 进程的硬错误处理模式 |
| PS_CP_STD_HANDLE_INFO | 不可用,仅限内部使用 | 输入 | 指定是否要复制标准句柄或新建句柄 |
| PS_CP_HANDLE_LIST | PROC_THREAD_ATTRIBUTE_HANDLE_LIST | 输入 | 属于父进程,且需要被新进程继承的句柄列表 |
| PS_CP_GROUP_AFFINITY | PROC_THREAD_ATTRIBUTE_GROUP_AFFINITY | 输入 | 可用于运行线程的一个或多个进程组 |
| PS_CP_PREFERRED_NODE | PROC_THREAD_ATTRIBUTES_PRFERRED_NODE | 输入 | 与进程关联的首选(理想)NUMA节点,会影响将在哪个节点上创建初始进程堆和线程栈(见第5章) |
| PS_CP_IDEAL_PROCESSOR | PROC_THREAD_ATTRIBUTE_IDEAL_PROCESSOR | 输入 | 将线程调度到的首选(理想)处理器 |
| PS_CP_UMS_THREAD | PROC_THREAD_ATTRIBUTE_UMS_THREAD | 输入 | 包含 UMS 属性、完成列表和上下文 |
| PS_CP_MITIGATION_OPTIONS | PROC_THREAD_MITIGATION_POLICY | 输入 | 包含为进程启用/禁用哪些缓解措施(SEHOP、ATL 模拟、NX)的信息 |
| PS_CP_PROTECTION_LEVEL | PROC_THREAD_ATTRIBUTE_PROTECTION_LEVEL | 输入 | 必须指向表3-1列出的某个允许的进程保护值,或指向PROTECT_LEVEL_SAME的值,以代表与父进程相同程度的保护 |
| PS_CP_SECURE_PROCESS | 不可用,仅限内部使用 | 输入 | 代表需要以隔离用户模式(IUM)Trustlet形式运行的进程,详见卷2第8章 |
| PS_CP_JOB_LIST | 不可用,仅限内部使用 | 输入 | 将进程分配至作业列表 |
| PS_CP_CHILD_PROCESS_POLICY | PROC_THREAD_ATTRIBUTE_CHILD_PROCESS_POLICY | 输入 | 指定新进程是否允许直接或间接(如使用WMI)创建子进程 |
| PS_CP_ALL_APPLICATION_PACKAGES_POLICY | PROC_THREAD_ATTRIBUTE_ALL_APPLICATION_PACKAGES_POLICY | 输入 | 指定包含ALL APPLICATION PACKAGES组的ACL检查是否排除AppContainer令牌,并使用ALL RESTRICTED APPLICATIONPACKAGES组代替 |
| PS_CP_WIN32K_FILTER | PROC_THREAD_ATTRIBUTE_WIN32K_FILTER | 输入 | 指定进程到Win32k.sys 的大部分GDI/ USER系统调用是否需要筛选(阻止),或者允许但需要审核。Microsoft Edge 使用这种方式减小攻击面 |
| PS_CP_SAFE_OPEN_PROMPT_ORIGIN_CLAIM | None. Used internally. | 输入 | Web 标记(mark of the Web)功能用于代表文件来源不可信 |
| PS_CP_BNO_ISOLATION | PROC_THREAD_ATTRIBUTE_BNO_ISOLATION | 输入 | 可让进程的主令牌关联至隔离的Base-NamedObjects目录。有关命名对象的详情请参阅卷2第8章 |
| PS_CP_DESKTOP_APP_POLICY | PROC_THREAD_ATTRIBUTE_DESKTOP_APP_POLICY | 输入 | 指定是否允许现代化应用程序启动传统的桌面软件。如果允许,以何种方式启动 |
| 无——内部使用 | PROC_THREAD_ATTRIBUTE_SECURITY_CAPABILITIES | 输入 | 指定一个到SECURITY_CAPABILITIES结构的指针,可用于在调用NtCreateUser-Process前为进程创建AppContainer令牌 |

（6）如果进程是作业对象的一部分，但创建标志请求创建单独的 DOS 虚拟机（VDM），则该标志会被忽略。

(7) 由 CreateProcess 函数提供的进程和初始线程安全属性会被转换为相应的内部表现 (OBJECT ATTRIBUTES 结构, WDK 中提供了相关文档)。

(8) CreateProcessInternalW 会检查是否要将进程创建为 “现代化” 形态。如果由属性 (PROC\_THREAD\_ATTRIBUTE\_PACKAGE\_FULL\_NAME) 明确指定并提供了完整的包名称，或创建方本身就是现代化应用（且父进程未通过 PROC\_THREAD\_ATTRIBUTE\_PARENT\_PROCESS 属性明确指定），则会将进程创建为现代化形态。这种情况下，需要调用内部的 BasepAppXExtension，获取由 APPX\_PROCESS\_CONTEXT 结构描述的现代化应用参数中包含的详细上下文信息。该结构包含了诸如包名称 [内部可称为包名字对象 (package moniker)]、应用需要的能力、进程当前目录、应用是否具备完整信任等信息。创建完整信任现代化应用的选项尚未公开，因此这是专门为从外观和体验来看是现代化应用，但实际上执行系统级操作的应用 [例如 Windows 10 中的 “设置” 应用 (SystemSettings.exe)] 保留的。

(9) 如果进程创建为现代化形态, 通过调用 BasepCreateLowBox 内部函数创建的初始令牌中将包含对应的安全能力 (前提是 PROC\_THREAD\_ATTRIBUTE\_SECURITY\_CAPABILITIES 提供了这些信息)。“LowBox” 这个术语代表执行进程所用的沙盒 (AppContainer)。注意, 虽然不支持通过调用 CreateProcess 直接创建现代化进程 (此时应使用前文提到的 COM 接口), Windows SDK 和 MSDN 中确实介绍了通过传递该属性创建 AppContainer 传统桌面应用程序的做法。

（10）如果创建现代化进程，则随后需要设置一个标志让内核跳过嵌入清单检测操作。现代化进程绝不会具备嵌入清单，因为根本不需要。（现代化应用有自己的清单，但与此处提到的嵌入清单无关。）

（11）如果指定了调试标志（DEBUG\_PROCESS），那么可执行文件的映像文件执行选项（Image File Execution Options，IFEO将在下文介绍）注册表键下的Debugger值会标记为跳过。否则调试器将永远无法创建自己的调试对象（debuggee）进程，因为创建过程将进入无尽的循环（试图反复不断创建调试器进程）。

（12）将所有窗口关联给桌面（此处的“桌面”是指对工作空间提供的图形化呈现）。如果 STARTUPINFO 结构未指定桌面，进程会关联至调用方的当前桌面。

![](images/page_129_image_9.webp)

注意 Windows 10 虚拟桌面功能（在内核对象层面上）并未使用多个桌面对象。实际上依然只有一个桌面，但窗口可按需显示或隐藏。Sysinternals 的 desktops.exe 工具采取了截然不同的方法，可以真正创建最多 4 个桌面对象。如果试图将窗口从一个桌面移动到另一个桌面，就可以感受到这其中的差异。在使用 desktops.exe 的情况下是无法这样做的，因为 Windows 不支持这样的操作。但 Windows 10 的虚拟桌面支持这样做，毕竟此时并没有真正“移动”窗口。

（13）分析传递给 CreateProcessInternalW 的应用程序和命令行参数。可执行文件的路径名称会转换为 NT 内部名称（例如，c:\temp\a.exe 会转换为类似\device\harddiskvolume1\temp\a.exe 的名称），因为某些函数需要这样的格式。

（14）收集到的大部分信息会被转换为一个类型为 RTL\_USER\_PROCESS\_PARAMETERS 的大型结构。

上述操作完成后，CreateProcessInternalW 会首次调用 NtCreateUserProcess，并试图创建进程。由于 Kernel32.dll 此时还不知道应用程序映像名称到底是真正的 Windows 应用程序还是批处理文件（.bat 或 .cmd）、16 位或 DOS 应用程序，此时调用会失败，随后 CreateProcessInternalW 会查看错误原因并尝试加以纠正。

## 3.6.2 第2阶段:打开要执行的映像

在这一阶段，正在创建的线程将切换至内核模式，并在 NtCreateUserProcess 系统调用实现中继续完成自己的工作。

（1）NtCreateUserProcess 首先会验证参数并构建一个保存所有创建信息的内部结构。再次验证参数的原因在于要确保对执行体的调用并非源自某种不当手段（hack），并恰好通过这种手段使用伪造或恶意的参数模拟了 Ntdll.dll 转换至内核的方法。

(2) NtCreateUserProcess 下一阶段的工作是找到运行调用方指定的可执行文件对应的 Windows 映像，并创建区域对象，随后将其映射至新进程的地址空间，如图 3-13 所示。如果调用因为任何情况失败了，会为 CreateProcessInternalW 返回失败状态（见表 3-8），随后 CreateProcessInternalW 会试图重新执行。

![](images/page_130_image_7.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Windows"] --> B["Win16"]
  C["运行NtVdm.exe"] --> B
  D["运行Cmd.exe"] --> E["DOS.bat 或 .cmd"]
  F["直接运行EXE"] --> G["Windows"]
  H["DOS.exe、.com 或 .pif"] --> I["运行NtVdm.exe"]
  J["什么类型的应用程序?"] --> A
  J --> K["Winds to Windows"]
  J --> L["Winds to Win16"]
  J --> M["Winds to DOS.bat 或 .cmd"]
```
</details>

图 3-13 选择要激活的 Windows 映像（如果需要创建受保护进程，则还会检查签名策略）

（4）如果要创建现代化进程，还需要通过许可检查来确保其具备许可并且允许运行。对于内置（Windows 自带）应用，无论许可检查的结果如何均可运行；如果允许侧面加载应用（通过“设置”应用配置），那么除了来自应用商店的应用，任何带签名的应用均可运行。

（5）如果要创建 Trustlet 进程，必须使用一个特殊标志创建区域对象以供安全内核使用。

（6）如果指定的可执行文件是 Windows EXE 文件，NtCreateUserProcess 会试图打开该文件并为其创建区域对象。此时该对象虽已打开但尚未映射至内存。成功创建区域对象并不一定意味着文件是有效的 Windows 映像，也可能是 DLL 或 POSIX 可执行文件。对于 POSIX 可执行文件，此时调用会失败，因为 POSIX 已不被支持。对于 DLL 文件，CreateProcessInternalW 也会失败。

(7) 注意, 当 NtCreateUserProcess 使用下文介绍的进程创建代码找到有效的 Windows 可执行映像后, 还会检查注册表 HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Image File Execution Options, 并在这里查看是否有子键包含了可执行映像的文件名和扩展（但不检查目录和路径信息，例如仅仅会查找“Notepad.exe”）。如果存在这样的子键，会通过PspAllocateProcess在该子键下查找Debugger值。如果存在该值，将要运行的映像会成为该值中的字符串，随后CreateProcessInternalW将重新执行第1阶段的操作。

![](images/page_131_image_3.webp)

窍门 我们可以利用创建进程这个行为,在实际启动之前调试 Windows 服务进程的启动代码,而不需要在启动服务后再连接调试器,这种方式无法调试启动代码。

(8) 此外, 如果映像不是 Windows EXE 文件 (例如可能是 MS-DOS 或 Win16 应用程序), CreateProcessInternalW 会通过一系列步骤找到可用于运行的 Windows 支持映像。该过程是必要的, 因为非 Windows 应用程序并不能直接运行。相反, Windows 会使用几个特殊的支持映像来运行它们, 并由这些支持映像负责非 Windows 程序的实际执行工作。举例来说, 如果试图 (在 32 位 Windows 下) 运行 MS-DOS 或 Win16 可执行文件, 实际运行的映像会是 Windows 可执行文件 Ntvdm.exe。简而言之, 我们无法直接创建非 Windows 进程类型的进程。如果 Windows 无法通过某种方法将要激活的映像解析为 Windows 进程 (见表 3-8), CreateProcessInternalW 将会失败。

表 3-8 CreateProcess 第 1 阶段的决策树

| 如果映像...... | 创建状态码 | 将要运行的映像...... | 接下来会发生的事...... |
| --- | --- | --- | --- |
| 是MS-DOS应用程序,扩展名为.ex、.com或.pif | PsCreateFailOnSection Create | Ntvdm.exe | CreateProcessInternalW重新执行第1阶段的任务 |
| 是Win16应用程序 | PsCreateFailOnSection Create | Ntvdm.exe | CreateProcessInternalW重新执行第1阶段的任务 |
| 是32位系统上运行的Win64应用程序(或是PPC、MIPS或Alpha二进制文件) | PsCreateFailMachine Mismatch | 不可用 | CreateProcessInternalW失败 |
| Debugger值设置为另一个映像名称 | PsCreateFailExeName | Debugger值指定的名称 | CreateProcessInternalW重新执行第1阶段的任务 |
| 是无效或损坏的Windows EXE | PsCreateFailExeFormat | 不可用 | CreateProcessInternalW失败 |
| 无法打开 | PsCreateFailOnFileOpen | 不可用 | CreateProcessInternalW失败 |
| 是命令行程序(使用.bat或.cmd扩展的应用程序) | PsCreateFailOnSection Create | Cmd.exe | CreateProcessInternalW重新执行第1阶段的任务 |

需要特别注意，运行映像的过程中，CreateProcessInternalW 将经历如下的决策树。

（1）对于 x86 架构的 32 位 Windows，如果映像为 MS-DOS 应用程序且扩展名为 .exe、.com 或 .pif，则会向 Windows 子系统发送一条消息，并检查是否已经为该会话创建了 MS-DOS 支持进程（由 HKLM\SYSTEM\CurrentControlSet\Control\WOW\cmdline 注册表值指定的 Ntvdm.exe）。如果支持进程已创建，则将用它来运行该 MS-DOS 应用程序。Windows 子系统会将消息发送至运行新映像的 DOS 虚拟机（VDM）。随后会运行 CreateProcessInternalW。如果尚未创建支持进程，则会转为运行 Ntvdm.exe 映像，随后 CreateProcessInternalW 会重新开始第 1 阶段的工作。

（2）如果要运行的文件使用了.bat 或.cmd 扩展，则要运行 Cmd.exe 映像（Windows 命令提示符），随后 CreateProcessInternalW 会重新开始第 1 阶段的工作。（批处理文件的名称是作为/c 开关之后的第二个参数传递给 Cmd.exe 的。）

(3) 对于 x86 架构的 Windows 系统, 如果映像为 Win16 (Windows 3.1) 可执行文件, CreateProcessInternalW 必须决定是新建一个 VDM 进程来运行, 还是使用整个会话默认的共享 VDM 进程来运行 (此时该进程可能尚未创建)。CreateProcess 的 CREATE\_SEPARATE\_WOW\_VDM 和 CREATE\_SHARED\_WOW\_VDM 这两个标志决定了最终的决策。如果未设置这些标志, 将由 HKLM\SYSTEM\CurrentControlSet\Control\WOW\DefaultSeparateVDM 注册表值决定默认行为。如果应用程序需要在单独的 VDM 中运行, 则随后将要运行的映像是包含一些配置参数的 Ntvdm.exe, 后跟 16 位进程的名称, 接着 CreateProcessInternalW 会重新开始第 1 阶段的工作。其他情况下, Windows 子系统会发送一条消息, 以确定共享的 VDM 进程是否存在以及是否可以使用。(如果该 VDM 进程运行在不同桌面上, 或使用了与调用方不同的安全上下文, 则无法使用, 此时必须新建一个 VDM 进程。) 如果这个共享的 VDM 进程可以使用, Windows 子系统会向其发送一条消息, 进而运行新映像并返回 CreateProcessInternalW。如果该 VDM 进程尚未创建 (或虽然存在但无法使用), 随后将运行的映像会改为 VDM 支持映像, 并由 CreateProcessInternalW 重新开始第 1 阶段的工作。

## 3.6.3 第 3 阶段:创建 Windows 执行体进程对象

至此，NtCreateUserProcess 已经打开了有效的 Windows 可执行文件，创建了区域对象，并将其映射至新进程的地址空间。随后需要调用 PspAllocateProcess 这个内部系统函数，创建用于运行该映像的 Windows 执行体进程对象。执行体进程对象的创建（由创建线程来执行）涉及下列几个子阶段。

(1) 阶段 3A: 设置 EPROCESS 对象。
(2) 阶段 3B: 创建初始进程地址空间。
(3) 阶段 3C: 初始化内核进程结构 (KPROCESS)。
(4) 阶段 3D: 结束进程地址空间的设置。
(5) 阶段 3E: 设置 PEB。
(6) 阶段 3F: 完成执行体进程对象的设置工作。

![](images/page_132_image_12.webp)

注意 只有一种情况不存在父进程:系统初始化（即创建 System 进程的）过程中。在这之后，始终需要由父进程为新进程提供安全上下文。

## 1. 阶段 3A: 设置 EPROCESS 对象

这一子步骤涉及下列步骤。

(1) 继承父进程的处理器相关性, 除非在进程创建过程中 (通过属性列表) 明确设置。
(2) 如果属性列表指定了理想 NUMA 节点，则选择该节点。
(3) 继承父进程的 I/O 和页面优先级。如果没有父进程，则使用默认的页面优先级 (5) 和 I/O 优先级（正常）。

(4) 将新进程的退出状态设置为 STATUS PENDING。

(5) 选择由属性列表决定的硬错误处理模式。如果未指定, 则继承父进程的处理模式; 如果没有父进程, 则使用默认处理模式, 即显示所有错误。

(6) 将父进程的 ID 存储到新进程对象的 InheritedFromUniqueProcessId 字段中。

（7）除非进程在 Wow64 下运行，此时无法使用大页面，否则将查询 Image File Execution Options（IFEO）键，检查是否要使用大页面（IFEO 键的 UseLargePages 值）映射该进程。此外还会查询该键来确定 NTDLL 是否被列为需要在该进程中使用大页面映射的 DLL 之一。

（8）查询 IFEO 的性能选项键（PerfOptions，如果存在的话），其中可能包含任意数量的下列可用值:IoPriority、PagePriority、CpuPriorityClass 及 WorkingSetLimitInKB。

(9) 如果进程要在 Wow64 下运行, 则随后会分配 Wow64 辅助结构 (EWOW64PROCESS), 并将其设置到 EPROCESS 结构的 WoW64Process 成员中。

（10）如果进程要创建到 AppContainer 内部（大部分情况下，现代化应用需要这样做），则需要验证令牌是否由 LowBox 创建（AppContainer 的详情可参阅第 7 章）。

（11）尝试获取创建该进程所需的全部特权。选择进程优先级类为“实时”，为新进程分配令牌，使用大页面映射进程，在新会话中创建进程，这些操作均需要相应的特权。

（12）创建进程的主访问令牌（其父进程主令牌的副本）。新进程可以继承父进程的安全配置文件。如果使用 CreateProcessAsUser 函数为新进程指定不同的访问令牌，则该令牌也会酌情调整。这一改动只在父进程令牌的完整性级别能够支配子进程访问令牌的完整性级别，并且该访问令牌是父令牌真正的子令牌或兄令牌的情况下才会进行。注意，如果父进程具备 SeAssignPrimaryToken 特权，则会绕过上述检查。

（13）随后检查新进程令牌的会话 ID，以确定是否在进行跨会话创建。如果是，父进程会临时附加到目标会话，以便正确处理配额和地址空间的创建。

(14) 将新进程的配额块设置为其父进程配额块的地址，并增加父进程配额块的引用计数。如果使用 CreateProcessAsUser 创建新进程，将不执行这一步操作。这种情况下将创建默认配额，或与所选用户配置文件相符的配额。

（15）将进程工作集大小的最小值和最大值分别设置为 PspMinimumWorkingSet 和 PspMaximumWorkingSet 的值。如果 Image File Execution Options 下的 PerfOptions 键指定了性能选项，这些值可能会被覆盖，此时将从性能选项中获得工作集的最大值。注意，默认的工作集大小限制其实是一种软限制，或者说是一种提示，而 PerfOptions 设置的工作集最大值是一种硬限制（也就是说，工作集的上限不能超过这个值）。

(16) 初始化进程的地址空间（参阅阶段 3B）。如果涉及不同会话，则从目标会话分离。

(17) 如果未使用继承的组相关性, 则随后要为进程设置组相关性。默认的组相关性可以在事先设置过 NUMA 节点传播 (使用拥有 NUMA 节点的组) 的情况下从父进程继承, 或按照轮询的方式分配。如果系统运行于强制的组感知模式下, 并且选择算法选择了组 0 , 则将选择组 1 来使用 (如果存在的话)。

(18) 初始化进程对象中的 KPROCESS 部分（参阅阶段 3C）。

（19）设置进程的令牌。

（20）将进程优先级类设置为“正常”，除非父进程的优先级为“空闲”或“低于正常”，此时将继承父进程的优先级。

（21）初始化进程句柄表。如果已经设置了父进程的继承句柄标志，那么所有可继承的句柄会从父进程的句柄表复制给新进程。（有关对象句柄表的详情，请参阅卷2第8章。）此外可以使用一个进程属性指定句柄子集，如果要使用CreateProcessAsUser限制子进程可继承的对象，这将是一种很实用的方法。

(22) 如果通过 PerfOptions 注册表键指定了性能选项，此时将应用这些选项。PerfOptions

键包含了有关进程的工作集限制覆盖值、I/O 优先级、页面优先级、CPU 优先级类等设置。

（23）计算并设置最终的进程优先级类及其线程的默认量程（quantum）。

（24）从 IFEO 注册表键读取并应用各种缓解选项（一个名为 Mitigation 的 64 位值）。如果进程运行在 AppContainer 中，则会添加名为 TreatAsAppContainer 的缓解标志。

(25) 应用其他缓解标志。

## 2. 阶段 3B: 创建初始进程地址空间

初始进程地址空间包含下列页。

（1）页目录（对于超过两级页表的系统，例如 PAE 模式的 x86 系统或 64 位系统，可能有多个页目录）。

(2) 超空间（hyperspace）页。
(3) VAD 位图页。
(4) 工作集列表。

要创建这些页，请执行下列步骤。

（1）在相应的页表中创建页表项，并映射至初始页。
（2）从内核变量 MmTotalCommittedPages 中扣除页的数量，并添加到 MmProcess Commit 中。
（3）从 MmResidentAvailablePages 中扣除系统范围内默认的进程最小工作集尺寸 (PsMinimumWorkingSet)。
（4）创建全局系统空间（除前文提到的与进程有关的页，以及与特定会话有关内存之外的其他空间）的页表页。

## 3. 阶段 3C:初始化内核进程结构（KPROCESS）

PspAllocateProcess 的下个阶段是初始化 KPROCESS 结构（EPROCESS 的 Pcb 成员）。该工作是由 KeInitializeProcess 进行的，将执行下列操作。

（1）对用于连接进程中所有线程（最初为空）的双重链接列表（doubly linked list）进行初始化。
（2）在稍后使用 PspComputeQuantumAndPriority 完成初始化之前，进程默认量程（quantum，见 4.4 节）的初始值（或重置值）临时被硬编码为 “6”。

![](images/page_134_image_24.webp)

注意 Windows 客户端和服务器系统的默认初始量程有所差异。有关线程量程的详细信息，请参阅 4.4 节。

（3）根据阶段 3A 的计算结果设置进程的基本优先级。
（4）以组相关性的方式为进程中的线程设置默认处理器相关性。组相关性可通过阶段3A计算得出，或从父进程继承。
（5）将进程交换状态设置为常驻（resident）。
（6）线程种子基于内核为该进程选择的理想处理器（理想处理器的选择取决于之前创建进程所用的理想处理器，最终效果类似于通过轮询方式进行随机化选择。）新建进程将更新KeNodeBlock（初始NUMA节点块）种子，因此下个进程将获得一个不同的理想处理器种子。

（7）如果进程是安全进程（Windows 10 和 Windows Server 2016），将调用 HvlCreateSecure Process 为其创建安全 ID。

## 4. 阶段 3D: 结束进程地址空间的设置

为新进程创建地址空间的过程有些复杂，因此我们将逐个介绍整个过程涉及的不同步骤。若要充分理解这部分内容，必须对 Windows 内存管理器的原理有所了解（见第 5 章）。

在创建地址空间的过程中，大部分工作都是由 MmInitializeProcessAddressSpace 例程负责处理的。该例程还可以从其他进程克隆地址空间。在实现 POSIX 的 Fork 系统调用时，这种能力非常实用。未来还可能会通过这种能力支持其他 UNIX 风格的 Fork（这也是目前处于里程碑 1 阶段的、适用于 Linux 的 Windows 子系统中实现 Fork 的方式）。下列步骤并未涉及地址空间的克隆，只专注于常规的进程地址空间初始化过程。

(1) 虚拟内存管理器将进程的最后裁剪（trim）时间值设置为当前时间。工作集管理器（运行于平衡集管理器系统线程的上下文中）使用该值确定何时进行工作集裁剪。

(2) 内存管理器初始化进程的工作集列表，至此已经可以处理页面错误了。

(3) (在打开映像文件时创建的) 区域已经可以映射至新进程的地址空间, 进程区域的基址将设置为映像的基址。

(4) 创建并初始化进程环境块（PEB）（可参阅阶段 3E）。

(5) Ntdll.dll 被映射至进程。对于 Wow64 进程，还将映射 32 位的 Ntdll.dll。

（6）如果请求，还将为该进程创建新会话。这一特殊步骤主要是为了方便会话管理器（Smss）初始化新会话。

(7) 为标准句柄创建副本，并将新值写入进程的参数结构中。

(8) 处理属性列表中列出的所有内存保留。此外可以使用两个标志对地址空间头部的 1MB 或 16MB 内存进行大块保留。这些标志是内部使用的，例如用于映射实模式下的向量和 ROM 代码（它们必须位于虚拟地址空间的低范围，通常用于放置堆或其他进程结构的地方）。

(9) 将用户进程参数写入进程, 复制并固定 (也就是说会从绝对形式转换为相对形式, 这样只需要一个内存块)。

(10) 将相关性信息写入 PEB。

(11) 将 MinWin API 重定向集映射至进程，并将其指针存储至 PEB。

（12）确定并存储进程唯一 ID。内核并不能区分进程 ID、线程 ID 和句柄之间的唯一性。进程 ID 和线程 ID（句柄）会存储在一个与任何进程均无关的全局句柄表（PspCidTable）中。

(13) 对于安全进程（在 IUM 下运行），将初始化安全进程并关联给内核进程对象。

## 5. 阶段 3E: 设置 PEB

NtCreateUserProcess 调用 MmCreatePeb，首先将系统范围内的国家语言支持（National Language Support，NLS）表映射至进程的地址空间，随后调用 MiCreatePebOrTeb 为 PEB 分配一个页，并初始化一系列字段，其中大部分字段基于通过注册表配置的内部变量，如 MmHeap\*值、MmCriticalSectionTimeout 和 MmMinimumStackCommitInBytes；部分字段可使用链接的可执行映像中的设置覆盖，例如 PE 头中的 Windows 版本，或 PE 头加载配置目录中的相关性掩码。

如果映像头特征中的 IMAGE\_FILE\_UP\_SYSTEM\_ONLY 标志已设置（意味着该映像只能在单处理器系统中运行），则会为这个新进程所运行的全部线程选择同一个 CPU (MmRotatingUniprocessorNumber)。选择过程很简单，会直接循环使用所有可用处理器，每次此类映像运行时，都将使用下一颗处理器。借此，这类映像就可以均匀地分配到所有处理器上。

## 6. 阶段 3F: 完成执行体进程对象的设置工作

在返回新进程的句柄前，还需要完成一些最终的设置工作，这些工作是由 PspInsertProcess 及其辅助函数完成的。

(1) 如果对进程启用了系统范围内的审核（也许来自本地策略设置或域控制器提供的组策略设置），进程的创建会写入安全事件日志。
(2) 如果父进程包含在作业中, 则会从父进程作业级别的集合中恢复该作业, 随后将其绑定至新建进程的会话中。最终, 新进程也会被加入该作业。
（3）新进程对象插入 Windows 活动进程列表的末尾（PsActiveProcessHead），随后即可通过诸如 EnumProcesses 和 OpenProcess 等函数访问该进程。
（4）除非设置了 NoDebugInherit 标志（可在创建进程时请求该标志），否则父进程的进程调试端口将复制给新建的子进程。如果指定了调试端口，则该端口会附加到新进程上。
(5) 作业对象可以做出限制, 指定作业内的进程中的线程可以在哪个或哪些组中运行。因此 PspInsertProcess 必须保证进程的组相关性不会违反作业的组相关性。另外还有个值得注意的问题: 作业的访问权限是否可以修改进程的相关性权限, 因为低特权作业对象可能会干扰到高特权进程的相关性要求。
(6) PspInsertProcess 调用 ObOpenObjectByPointer 为新进程创建句柄，随后将该句柄返回给调用方。注意，在进程中创建出第一个线程之前不会发出进程创建回调函数，并且代码始终会在发送基于对象管理的回调之前，先发送基于进程的回调。

## 3.6.4 第 4 阶段:创建初始线程及其栈和上下文

至此，Windows 执行体进程对象已经创建完成，然而其中依然不具备线程，因此还无法开始工作。接下来需要创建所需线程。一般来说，可以通过 PspCreateThread 例程处理与线程创建有关的工作，例如在创建新线程时调用 NtCreateThread。然而，由于初始线程是内核在无须用户模式输入的情况下在内部创建的，此时 PspCreateThread 需要依靠两个辅助例程:PspAllocateThread 和 PspInsertThread。PspAllocateThread 承担了执行体线程对象本身的创建和初始化工作，PspInsertThread 承担了线程句柄和安全属性的创建工作，并负责调用 KeStartThread 将执行体对象转换为系统中可调度的线程。然而目前线程还无法开始工作，因为在创建时就处于挂起状态，只有在进程全面初始化（可参阅第 5 阶段）之后才会恢复。

![](images/page_136_image_14.webp)

注意 线程参数（无法通过 CreateProcess 指定，但可通过 CreateThread 指定）是 PEB 的地址。该参数可被新线程上下文内运行的初始化代码使用（可参阅第 6 阶段）。

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">PspAllocateThread 将执行下列操作。</span></small>

（1）可避免在 Wow64 进程中创建出用户模式调度（UMS）线程，并避免用户模式的调用放在系统进程中创建线程。

(2) 创建并初始化一个执行体线程对象。

（3）如果系统启用了能耗估算（energy estimation，Xbox 会始终禁用），则会分配并初始化一个指向 ETHREAD 对象的 THREAD\_ENERGY\_VALUES 结构。

(4) 初始化被 LPC、I/O 管理以及执行体使用的各种列表。

(5) 设置线程的创建时间并创建线程 ID（TID）。

（6）线程在执行之前需要栈和上下文方能运行，此时将设置这些东西。初始线程的栈大小来自映像文件，无法修改为其他大小。对于 Wow64 进程，还会初始化 Wow64 线程上下文。

(7) 为新线程分配线程环境块（TEB）。

（8）用户模式线程的起始地址将保存在 ETHREAD（的 StartAddress 字段）中。这是系统提供的线程启动函数，位于 Ntdll.dll 内（RtlUserThreadStart）。用户指定的 Windows 启动地址将保存在 ETHREAD 中一个不同的位置（Win32StartAddress 字段），因此诸如 Process Explorer 等调试工具才可以显示此类信息。

（9）调用 KeInitThread 设置 KTHREAD 结构。线程的初始和当前基准优先级将设置为进程的基准优先级，相关性和量程也会设置为与进程相符。随后 KeInitThread 会为线程分配一个内核栈，并为线程初始化与计算机相关的硬件上下文，包括上下文、陷阱和异常帧。设置了上下文的线程即可开始在内核模式的 KiThreadStartup 中启动。最终，KeInitThread 会将线程的状态设置为“已初始化”并返回给 PspAllocateThread。

（10）对于 UMS 线程，将调用 PspUmsInitThread 来初始化 UMS 状态。

上述工作完成后，NtCreateUserProcess 将调用 PspInsertThread 来执行下列步骤。

(1) 如果通过属性指定, 将对线程的理想处理器进行初始化。

(2) 如果通过属性指定, 将对线程的组相关性进行初始化。

（3）如果进程是某个作业的一部分，将通过检查确保线程的组相关性不会违背作业本身的限制（见前文）。

（4）检查进程是否已终止、线程是否已终止，以及线程是否根本没能开始运行。如果遇到上述任何一种情况，线程的创建将失败。

（5）如果线程是安全进程（IUM）的一部分，则会创建并初始化安全线程对象。

(6) 调用 KeStartThread 初始化线程对象中的 KTHREAD 部分。这一过程需要从拥有者进程继承调度器设置, 设置理想节点和处理器, 更新组相关性, 设置基本和动态优先级 (从进程中复制), 设置线程量程, 将线程插入由 KPROCESS 维护的进程列表 (与 EPROCESS 不同的另一个列表) 中。

(7) 如果进程处于深度冻结状态（此时任何线程都无法运行，包括新建的线程），则该线程也将被冻结。

(8) 在非 x86 系统中, 如果该线程是进程中的第一个线程 (且该进程不是 Idle 进程), 随后该进程会被插入由全局变量 KiProcessListHead 维护的、在另一个系统范围内的进程列表中。

（9）递增进程对象中的线程计数，并继承拥有者进程的 I/O 优先级和页面优先级。如果该线程是进程中序号最高的线程，线程计数高水印（high watermark）也会同步更新。

如果是进程中的第二个线程，则主令牌将被冻结（即无法再更改）。

（10）线程将被插入进程的线程列表，如果创建方进程请求，该线程会被挂起。
（11）线程对象会被插入进程句柄表。
(12) 如果是进程中创建的第一个线程（即线程创建操作是在 CreateProcess\*函数调用过程中进行的），还将调用所有已注册的进程创建回调函数，随后还会调用所有已注册的线程回调函数。如果有任何回调函数拒绝创建操作，线程创建将失败，并会向调用方返回相应的状态信息。
（13）如果（使用属性）提供作业列表，且这是进程中的第一个线程，那么该进程会被分配给作业列表中的所有作业。
（14）该线程已经可以调用 KeReadyThread 来执行了。它将进入延迟就绪状态。（有关线程状态的介绍参见第 5 章）。

## 3.6.5 第 5 阶段:执行与 Windows 子系统有关的初始化工作

当 NtCreateUserProcess 返回了成功代码后，必要的执行体进程和线程对象就已创建完成。随后将由 CreateProcessInternalW 执行多种与 Windows 子系统有关的操作，借此完成进程的初始化。

（1）通过多种检查确定 Windows 是否允许该可执行文件。这些检查包括验证文件头中的映像版本，以及检查 Windows 应用程序证书是否（通过组策略）禁止了该进程。在特殊版本的 Windows Server 2012 R2（例如 Windows Storage Server 2012 R2）中，还将通过额外的检查确定应用程序是否导入了不允许的 API。
（2）如果软件限制策略有指示，则将为新进程创建一个受限令牌。随后会查询应用程序兼容性数据库，以确认注册表或系统应用程序数据库中是否有关于该进程的任何记录。此时还不会应用兼容性填充码（shim），相关信息会保存在 PEB 中并在初始线程开始执行时（第 6 阶段）应用。
(3) CreateProcessInternalW 调用一些内部函数（针对非受保护进程）以获取 SxS 信息（有关并行执行的详情见 3.8.2 节），例如清单文件和 DLL 重定向路径，以及诸如 EXE 文件所在介质是否为可移动存储介质、安装程序检测标志等其他信息。对于沉浸式进程（UWP 应用的“现代化”进程），还将返回通过包清单获取的版本和目标平台信息。
（4）根据收集到的上述信息创建一条要发送给 Windows 子系统（Csrss）的消息，该消息包含下列信息:

路径名称和 SxS 路径名称;
■ 进程和线程句柄；
区域句柄；
■ 访问令牌句柄；
■ 媒体信息；
AppCompat 和填充码数据;
■ 沉浸式进程信息；
PEB 地址;
■ 各种标志，如是否为受保护进程、是否需要在提权后运行等；

代表该进程是否属于某个 Windows 应用程序（Csrss 借此决定是否显示启动光标）的标志；

UI 语言信息;

■ DLL 重定向和.local 标志（见 3.8 节）;

清单文件信息。

收到该消息后，Windows 子系统将执行下列步骤。

(1) CsrCreateProcess 复制进程和线程的句柄。在这一步中，进程和线程的使用计数会从（创建时设置的）1 递增到 2。

(2) 分配 Csrss 进程结构 (CSR\_PROCESS)。

（3）新进程的异常端口将设置为 Windows 子系统的通用功能端口，借此 Windows 子系统能在进程中发生第二次异常（second-chance exception）时收到消息。（有关异常处理的内容参见卷 2 第 8 章。）

（4）如果要新建进程组，且该新进程会成为进程组的根（在 CreateProcess 中使用了 CREATE\_NEW\_PROCESS\_GROUP 标志），则会在 CSR\_PROCESS 中设置。进程组可用于将控制事件发送给一组共享了同一个控制台的进程。有关 CreateProcess 和 Generate ConsoleCtrlEvent 的详情，请参阅 Windows SDK 文档。

(5) 分配并初始化 Csrss 线程结构 (CSR\_THREAD)。
(6) CsrCreateThread 将该线程插入进程的线程列表。
(7) 递增会话中的进程计数。
（8）进程的关机级别（shutdown level）设置为 0x280，这是默认的进程关机级别。（详情请参阅 Windows SDK 文档中有关 SetProcessShutdownParameters 的介绍。）
(9) 新建的 Csrss 进程结构被插入 Windows 子系统范围内的进程列表。

Csrss 执行完这些步骤后，CreateProcessInternalW 将检查进程是否需要先提权再运行（这意味着需要通过 ShellExecute 执行，并当用户在 UAC 对话框中选择“同意”后通过 AppInfo 服务进行提权）。这一过程中需要检查该进程是否为安装程序。如果是，则会打开进程的令牌并开启虚拟化标志，借此实现该应用程序的虚拟化（有关 UAC 和虚拟化的介绍参见第 7 章）。如果该应用程序包含需要提权的填充码或在清单中请求了提升级别，此时将销毁进程并将提权请求发送给 AppInfo 服务。

注意，受保护进程无须进行大部分此类检查，因为受保护进程必须是专为 Windows Vista 及后续版本操作系统设计的，没理由需要对其进行提权、虚拟化或应用程序兼容性检查和处理。此外，如果允许使用诸如填充码引擎等机制对受保护进程使用常规的挂钩和内存补丁技术，当有人发现如何插入任意填充码进而修改受保护进程时，这将会产生安全漏洞。最后，因为填充码引擎是由父进程安装的，所以可能无法访问受保护的子进程，甚至合法的填充码也可能无法生效。

## 3.6.6 第 6 阶段:初始线程的启动执行

至此，进程环境已确定，线程运行所需的资源已分配，进程中包含了线程，Windows 子系统也了解了新进程。除非调用方指定了 CREATE\_SUSPENDED 标志，否则初始线程已经恢复并开始运行，可以在新进程的上下文中执行后续的进程初始化工作（第 7 阶段）。

## 3.6.7 第 7 阶段:在新进程的上下文中执行进程初始化工作

新线程的生命始于内核模式线程启动例程 KiStartUserThread。KiStartUserThread 会将线程的 IRQL 级别从延迟过程调用（DPC）级别降低至 APC 级别，随后调用系统初始线程例程 PspUserThreadStartup。与用户相关的线程启动地址将作为参数传递给该例程。PspUserThreadStartup 将执行下列操作。

（1）在 x86 系统中，将安装一个异常链。（这方面其他架构的行为有所差异，详见卷 2 第 8 章。）
（2）将 IRQL 降低至 PASSIVE\_LEVEL（具体来说是降低至 “0”，这是唯一可运行 IRQL 用户代码的级别）。
（3）禁止在运行过程中交换主进程令牌。
（4）如果线程在启动过程中（因为任何情况）被关闭，则线程会被终止且不采取任何后续操作。
（5）根据内核模式数据结构中提供的信息，在 TEB 中设置区域 ID 和理想处理器，并检查线程的实际创建是否失败。
（6）调用 DbgkCreateThread，由它来检查是否为新进程发送了映像通知。如果未发送且启用了通知，将首次为该进程发送映像通知，并为 Ntdll.dll 的映像加载发送通知。

![](images/page_140_image_11.webp)

注意 上述操作在这一阶段内进行，而非在首次映射映像时进行的原因在于（内核外调所需的）进程 ID 在那时还不可用。

（7）上述检查完成后，还需要执行另一个检查来确定该进程是否为被调试者(debuggee)。如果是且尚未发送调试器通知，随后将通过调试对象（debug object，如果存在的话）发送进程创建消息，以便将进程启动调试事件（CREATE\_PROCESS\_DEBUG\_INFO）发送给相应的调试器进程。随后还将发送一个类似的线程启动调试事件和一个Ntdll.dll映像加载调试事件。接着DbgkCreateThread会等待来自调试器（通过ContinueDebug Event函数给出）的回应。
（8）检查系统是否启用了应用程序预取（prefetching）功能，如果启用了，则会调用预取器（以及 Superfetch）处理预取指令文件（如果有的话），并将该进程上次运行前 10s 内引用的内存页预取到内存中。（有关预取器和 Superfetch 的详情，请参阅第 5 章。）
（9）检查是否已经在 SharedUserDatastructure 中设置了系统范围的 Cookie。如果尚未设置，则会根据某些系统信息（例如已处理的中断数、DPC 递交数、页错误、中断时间以及一个随机数）的散列生成这些数据。这种系统范围的 Cookie 可用于指针的内部编码和解码，例如堆管理器用它防范某些类型的非法利用。（有关堆管理器安全性的详情，请参阅第 5 章。）
（10）对于安全进程（IUM 进程），随后会调用 HvlStartSecureThread 将控制转移给安全内核，进而开始执行线程。该函数只会在线程已存在时反馈。
（11）设置初始形式转换（thunk）上下文，以便运行映像加载程序初始化例程（Ntdll.dll 中的 LdrInitializeThunk），以及系统范围内的线程启动存根（stub，Ntdll.dll 中的 RtlUserThreadStart）。这些步骤是通过在原编辑进程的上下文并从系统服务的操作中退出这种方式完成的，借此加载特别修改过的用户上下文。随后 LdrInitializeThunk 例程会初初始化加载程序、堆管理器、NLS 表、线程本地存储（TLS）和纤程本地存储（FLS）数组，以及关键的区域结构。接着它会加载任何必要的 DLL 并使用 DLL\_PROCESS\_ATTACH 函数代码调用 DLL 入口点。

该函数返回后，NtContinue 会还原新的用户上下文并返回到用户模式。线程可以开始真正执行了。

RtlUserThreadStart 会使用实际映像入口点的地址和启动参数调用应用程序的入口点。这两个参数应该已经由内核推送至栈中。进行这一系列复杂操作的目的主要有如下两个。

（1）可以让 Ntdll.dll 中的映像加载程序在内部、幕后设置进程，进而顺利运行其他用户模式代码。（否则将不具备堆、线程本地存储之类的东西。）

（2）让所有线程从一个通用例程开始，即可将其包装到异常处理机制中。这样一旦崩溃，Ntdll.dll 将获知这一情况并可调用 Kernel32.dll 中的未处理异常筛选器。此外也可以在线程从启动例程返回后协调线程的退出操作，并执行各种清理工作。应用程序开发者也可以调用 SetUnhandledExceptionFilter 添加自己的未处理异常处理代码。

## 实验:跟踪进程的启动

在详细介绍了进程的启动过程以及执行应用程序所需的不同操作后，我们将使用Process Monitor看看这一过程中产生的一些文件I/O和注册表键访问操作。

虽然该实验无法展示前文介绍的完整内部操作步骤，但可以从中观察到系统的很多部分参与了这些操作，尤其是预取和 Superfetch、映像文件执行选项和兼容性检查，以及映像加载程序的 DLL 映射。

我们会以一个非常简单的可执行文件 Notepad.exe 为例，并从命令提示符窗口 (Cmd.exe) 中启动它。重要的是，我们会分别观察 Cmd.exe 和 Notepad.exe 中进行的操作。毕竟很多用户模式的工作是由 CreateProcessInternalW 进行的，而在内核创建新进程对象之前，它是由父进程调用的。

为了准确执行所需步骤，请执行下列操作。

(1) 在 Process Monitor 中添加两个筛选器, 一个针对 Cmd.exe, 另一个针对 Notepad.exe。只需要包含这两个进程即可。但请尽量不要运行这两个进程的其他实例, 这样才能更好地看到正确的事件。筛选器窗口中的配置如图 3-14 所示。

![](images/page_141_image_13.webp)

<details>
<summary>text_image</summary>

Process Monitor Filter
Filters were in effect the last time you exited Process Monitor:
Display entries matching these conditions:
Process Name is notepad.exe then Include
Reset Add Remove
Column Relation Value Action
Process N... is cmd.exe Include
Process N... is notepad.exe Include
Process N... is Proexp.exe Exclude
Process N... is Autoruns.exe Exclude
Process N... is Procmon64.exe Exclude
Process N... is Progms64.exe Exclude
OK Cancel Apply
</details>

图 3-14 筛选器窗口中的配置

(2) 先禁用 Process Monitor 的事件日志 (打开 File 菜单并取消选中 Capture Events), 随后启动命令提示符。

（3）重新启用事件日志（打开 File 菜单并选择 Event Logging，按快捷键 Ctrl+E，或单击工具栏中的放大镜图标），然后输入 Notepad.exe 并按 Enter 键。在典型的 Windows 系统中，随后应该可以看到 500～3500 条事件。
（4）停止捕获并隐藏 Sequence 和 Time of Day 列，以便将注意力放在值得注意的列。此时窗口中显示的内容应该与图 3-15 所示的类似。

![](images/page_142_image_5.webp)

<details>
<summary>text_image</summary>

Process Monitor - Systemmail.sci@notepad.exe
File Edit Event Filter Tools Options Help
Process Name PID Operation Path
cmd.exe 14524 CreateFile C:\Users\pavely
cmd.exe 14524 QueryDirectory C:\Users\pavely\notepad.*
cmd.exe 14524 CreateFile C:\Program Files\Common Files\microsoft shared\Microsoft Online Servic
cmd.exe 14524 QueryDirectory C:\Program Files\Common Files\microsoft shared\Microsoft Online Servic
cmd.exe 14524 CreateFile C:\Program Files (x88)\Common Files\Microsoft Shared\Microsoft Online
cmd.exe 14524 QueryDirectory C:\Program Files (x86)\Common Files\Microsoft Shared\Microsoft Online
cmd.exe 14524 CreateFile C:\Windows\System32
cmd.exe 14524 QueryDirectory C:\Windows\System32\notepad.*
cmd.exe 14524 CreateFile C:\Windows\System32
cmd.exe 14524 QueryDirectory C:\Windows\System32\notepad.COM
cmd.exe 14524 CreateFile C:\Windows\System32
cmd.exe 14524 QueryDirectory C:\Windows\System32\notepad.EXE
cmd.exe 14524 CreateFile C:\Users\pavely
cmd.exe 14524 CreateFile C:\Windows\System32\notepad.exe
cmd.exe 14524 RegOpenKey HKLM\SOFTWARE\MICROSOFT\WINDOWS NT\CURRENT\VERSION!<nl>cmd.exe 14524 QueryName Information File C:\Windows\System32\notepad.exe
cmd.exe 14524 RegOpenKey HKLM\SOFTWARE\Microsoft\UEV-Agent\Processes\notepad.exe
cmd.exe 14524 Process Create C:\WINDOWS\system32\notepad.exe
notepad.exe 12276 Process Start
Showing 3,428 of 235,903 events (1.4%) Backed by virtual memory
</details>

图 3-15 窗口中显示的内容

正如 CreateProcess 流程的第 1 阶段所述，首先要注意的是，在进程启动并创建第一个线程前，Cmd.exe 读取了注册表 HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Image File Execution Options\Notepad.exe 这个位置，因为 Notepad.exe 没有相关联的映像执行选项，进程照常创建了。

与这条事件类似, Process Monitor 日志中的其他事件也可以看出进程创建流程的每个部分到底是在用户模式, 还是在内核模式下进行的, 通过查看事件的栈还可以了解分别由哪个例程执行。为此请双击 RegOpenKey 事件并切换至 Stack 选项卡。图 3-16 展示了 64 位 Windows 10 计算机的标准栈。

![](images/page_142_image_9.webp)

<details>
<summary>text_image</summary>

Event Properties
Event Process Stack
Frame Module Location Address Path
K 0 ntoekml.exe CmpCallCallsBacks + 0x3b0 0xffff803f048f640 C:\WINDOWS\system32\ntoskml
K 1 ntoekml.exe CmpParseKey + 0x24e 0xffff803f048283e C:\WINDOWS\system32\ntoskml
K 2 ntoekml.exe ObpLockupObjectName + 0x776 0xffff803f048c516 C:\WINDOWS\system32\ntoskml
K 3 ntoekml.exe ObOpenObjectByNameEx + 0x1ec 0xffff803f048b31c C:\WINDOWS\system32\ntoskml
K 4 ntoekml.exe CmOpenKey + 0x2aS 0xffff803f04796e6 C:\WINDOWS\system32\ntoskml
K 5 ntoekml.exe NtOpenKey + 0x12 0xffff803f04789d2 C:\WINDOWS\system32\ntoskml
K 6 ntoekml.exe KISystemServiceCopyEnd + 0x13 0xffff803f01cfa3 C:\WINDOWS\system32\ntoskml
K 7 ntoekml.exe KIServiceLinkage 0xffff803f01c5650 C:\WINDOWS\system32\ntoskml
K 8 ntoekml.exe RftpOpenImageFileOptionsKey + 0xb0 0xffff803f04a9c C:\WINDOWS\system32\ntoskml
K 9 ntoekml.exe PspAllocateProcess + 0x4e1 0xffff803f04c8481 C:\WINDOWS\system32\ntoskml
K 10 ntoekml.exe NtCreateUserProcess + 0x620 0xffff803f04ae18c C:\WINDOWS\system32\ntoskml
K 11 ntoekml.exe KISystemServiceCopyEnd + 0x13 0xffff803f01cfa3 C:\WINDOWS\system32\ntoskml
U 12 ntdl.dll NtCreateUserProcess + 0x14 0x7ffa252c6824 C:\WINDOWS\SYSTEM32\ntdl.dll
U 13 KERNELBASE.dll CreateProcessInternalW + 0x14e1 0x7ffa21f7e541 C:\WINDOWS\system32\KERNE
U 14 KERNELBASE.dll CreateProcessYV + 0x66 0x7ffa21f7c9e6 C:\WINDOWS\system32\KERNE
U 15 KERNEL32 DLL CreateProcessWSub + 0x53 0x7ffa236a3b53 C:\WINDOWS\system32\KERNE
U 16 cmd.exe ExecPgm + 0x228 0x7ff633b4e2d8 C:\WINDOWS\system32\cmd.exe
U 17 cmd.exe ECWork + 0xa3 0x7ff633b5ga4b C:\WINDOWS\system32\cmd.exe
U 18 cmd.exe FindFixAndRun + 0x36d 0x7ff633b4b7cd C:\WINDOWS\system32\cmd.exe
U 19 cmd.exe Dispatch + 0xa5 0x7ff633b4e45 C:\WINDOWS\system32\cmd.exe
U 20 cmd.exe CmpType + 0x21a1 0x7ff633b58191 C:\WINDOWS\system32\cmd.exe
U 21 cmd.exe _delayLoadHelper2 + 0x2dc 0x7ff633b5536c C:\WINDOWS\system32\cmd.exe
U 22 KERNEL32.DLL BaseThreadInitThunk + 0x22 0x7ffa23698102 C:\WINDOWS\system32\KERNE
U 23 ntdl.dll RtlUserThreadStart + 0x34 0x7ffa2527c5b4 C:\WINDOWS\SYSTEM32\ntdl.dll
</details>

图 3-16 64 位 Windows 10 计算机的标准栈

从该栈中可以看出，我们已经到达了进程创建过程中（通过 NtCreateUserProcess）在内核模式下执行的部分，并且由辅助例程 PspAllocateProcessis 进行检查。

继续向下拖动并找到线程和进程创建完成之后的事件，会发现这些事件被分为如下3组。

(1) 检查应用程序兼容性标志, 借此让用户模式的进程创建代码知道是否要通过填充码引擎在应用程序兼容性数据库内部进行检查。
(2) 多次读取 SxS（搜索并行）、清单和 MUI/语言键，这也是前文提到的程序集框架的一部分。
(3) 针对一个或多个.sdb 文件（即系统中的应用程序兼容性数据库）产生的文件 I/O。该 I/O 意味着正在通过额外的检查来确定是否需要对该应用程序调用填充码引擎。由于记事本是微软的一个正常程序，因此无须任何填充码。

图 3-17 展示了接下来的一系列事件，这些事件都发生在 Notepad 进程内部。这些操作是由用户模式线程启动包装器发起、在内核模式中进行的，借此执行了前文提到的相关操作。前两条是 Notepad.exe 和 Ntdll.dll 映像加载调试通知信息，只有当代码正在 Notepad 进程的上下文内部运行，而非在命令提示符的上下文中运行时才会产生。

![](images/page_143_image_9.webp)

<details>
<summary>text_image</summary>

Process Monitor - Systemternals - www.mcrmsnet.exe
File Edit Event Filter Tools Options Help
Process Name PID Operation Path Result Detail
cmd.exe 17548 RegCloseKey HKLM\SOFTWARE\Microsoft\Window... SUCCESS
cmd.exe 17548 CloseFile C:\Windows\System32\notepad.exe SUCCESS
notepad.exe 16128 Load Image C:\Windows\System32\ntdll.dll SUCCESS Image Base: Dx7fb...
notepad.exe 16128 RegOpenKey HKLM\SYSTEM\CurrentControlSet\Con... REPARSE Desired Access: Q...
notepad.exe 16128 RegOpenKey HKLM\System\CurrentControlSet\Contr... NAME NOT FOUND Desired Access: Q...
notepad.exe 16128 CreateFile C:\Users\pavely SUCCESS Desired Access: E...
notepad.exe 16128 QuerySecurityFile C:\Users\pavely SUCCESS Information: Attribute
notepad.exe 16128 Load Image C:\Windows\System32\kemel32.dll SUCCESS Image Base: Dx7fb...
notepad.exe 16128 Load Image C:\Windows\System32\KernelBase.dll SUCCESS Image Base: Dx7fb...
notepad.exe 16128 RegQueryValue HKLM\System\CurrentControlSet\Contr... NAME NOT FOUND Length: 524
notepad.exe 16128 RegOpenKey HKLM\System\CurrentControlSet\Contr... REPARSE Desired Access: Q...
notepad.exe 16128 RegOpenKey HKLM\System\CurrentControlSet\Contr... NAME NOT FOUND Desired Access: Q...
notepad.exe 16128 RegOpenKey HKLM\System\CurrentControlSet\Contr... REPARSE Desired Access: R...
notepad.exe 16128 RegOpenKey HKLM\System\CurrentControlSet\Contr... NAME NOT FOUND Desired Access: R...
notepad.exe 16128 RegOpenKey HKLM\Software\Policies\Microsoft\Win... SUCCESS Desired Access: Q...
notepad.exe 16128 RegQueryValue HKLM\SOFTWARE\Policies\Microsoft... NAME NOT FOUND Length: 80
notepad.exe 16128 RegCloseKey HKLM\SOFTWARE\Policies\Microsoft... SUCCESS
notepad.exe 16128 RegOpenKey HKCU\Software\Policies\Microsoft\Win... NAME NOT FOUND Desired Access: Q...
notepad.exe 16128 CreateFile C:\Program Files\Microsoft User Experi... SUCCESS Desired Access: R...
notepad.exe 16128 QueryBasicInformationFile C:\Program Files\Microsoft User Experi... SUCCESS Creation Time: 25-J...
notepad.exe 16129 CloseFile C:\Program Files\Microsoft User Experi... SUCCESS
Showing 3,631 of 398,169 events (0.91%) Backed by virtual memory
</details>

图 3-17 发生在 Notepad 进程内部的一系列事件

随后轮到了预取器，它开始寻找为 Notepad 生成的预取数据库文件（有关预取器的详细信息参见第 5 章）。在一个至少运行过一次记事本的系统中会存在这样的数据库，预取器会开始执行数据库中指定的命令。对于这种情况，继续向下拖动可以看到读取并查询了多个 DLL。在常规 DLL 加载过程中，会由用户模式的映像加载程序在导入表中查找，或由应用程序手动加载 DLL。但对于由预取器生成的这些事件，可以看到预取器已经感知到 Notepad 会需要的库文件。随后对必要的 DLL 执行常规的映像加载，我们可以看到类似图 3-18 所示的事件。

这些事件由用户模式运行的代码生成，并会在内核模式包装器函数完成工作之后调用。因此这些事件也是来自 LdrInitializeProcess 的第一批事件，是由进程中的第一个线程调用 LdrInitializeThunk 产生的。为了确认这一点，可以查看这些事件的栈，例如 kernel32.dll 映像加载事件，如图 3-19 所示。

![](images/page_144_image_2.webp)

<details>
<summary>text_image</summary>

Process Monitor: C:\Temp\Createprocess.PML
File Edit Event Filter Tools Options Help
Process Name PID Operation Path
cmd.exe 14524 RepQueryValue HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer\Shell Folders\Cache
cmd.exe 14524 RegOpenKey HKCU\SOFTWARE\Microsoft\Windows NT\CurrentVersion\AppCompat Page\Layers
cmd.exe 14524 RegQueryValue HKCU\SOFTWARE\Microsoft\Windows NT\CurrentVersion\AppCompat Flags\Layers\C:\WINDOWS\Sys
cmd.exe 14524 CreateFile C:\Windows\AppPatch\sysmain.sdb
cmd.exe 14524 CreateFile C:\Windows\AppPatch\apppatch64\sysmain.sdb
cmd.exe 14524 RegOpenKey HKLM\Software\Microsoft\Windows\Current Version\SideBySide
cmd.exe 14524 RegQueryValue HKLM\SOFTWARE\MICROSOFT\Windows\Current Version\Side BySide\PreferExternalManifest
notepad.exe 12276 Load Image C:\Windows\System32\notepad.exe
notepad.exe 12276 Load Image C:\Windows\System32\ntdll.dll
notepad.exe 12276 CreateFile C:\Windows\Prefetch\NOTEPAD.EXE-D8414F87.pf
notepad.exe 12276 ReadFile C:\Windows\Prefetch\NOTEPAD.EXE-D8414F87.pf
notepad.exe 12276 RegOpenKey HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Segment Heap
notepad.exe 12276 RegOpenKey HKLM\System\CurrentControlSet\Control Session Manager\Segment Heap
notepad.exe 12276 CreateFile C:\Users\pavelly
notepad.exe 12276 Load Image C:\Windows\System32\KemelBase.dll
notepad.exe 12276 RegQueryValue HKLM\System\CurrentControlSet\Control\WMI\Security\s0595efe-775-49c7-e894-60a55cc05571
notepad.exe 12276 RegOpenKey HKLM\System\CurrentControlSet\Control SafeBoot Option
notepad.exe 12276 RegOpenKey HKLM\System\CurrentControlSet\Control SafeBoot Option
notepad.exe 12276 RegOpenKey HKLM\System\CurrentControlSet\Control Sp\GP\dLL
notepad.exe 12276 RegOpenKey HKLM\System\CurrentControlSet\Control Sp\GP\dLL
notepad.exe 12276 RegOpenKey HKLM\Software\Policies\Microsoft\Windows\SafeCodeIdentifiers
notepad.exe 12276 RegQueryValue HKLM\SOFTWARE\Policies\Microsoft\Windows\safeCodeidentifiers\TransparentEnabled
notepad.exe 12276 RegOpenKey HKCU\Software\Policies\Microsoft\Windows\safeCodeIdentifiers
notepad.exe 12276 CreateFile C:\Program Files\Microsoft User Experience Virtualization Agent\s64\Microsoft.Uev.AppAgent.dll
notepad.exe 12276 CreateFile C:\Program Files\Microsoft User Experience Virtualization Agent\s64\Microsoft.Uev.AppAgent.dll
notepad.exe 12276 Load Image C:\Program Files\Microsoft User Experience Virtualization Agent\s64\Microsoft.Uev.AppAgent.dll
notepad.exe 12276 Thread Create
notepad.exe 12276 Load Image C:\Windows\System32\user32.dll
notepad.exe 12276 RegOpenKey HKLM\System\CurrentControlSet\Control Session Manager
notepad.exe 12276 RegOpenKey HKLM\System\CurrentControlSet\Control Session Manager
notepad.exe 12276 RegQueryValue HKLM\System\CurrentControlSet\Control SESSION MANAGER\SafeDlSearchMode
notepad.exe 12276 Load Image C:\Windows\System32\gda32.dll
<
</details>

图 3-18 对必要的 DLL 执行常规的映像加载

![](images/page_144_image_4.webp)

<details>
<summary>text_image</summary>

Event Properties
Event Process Stack
Frame	Module	Location	Address	Path
K_0	nitokml.exe	PaCellImageNotifyRoutines + 0x123	Cdfff803C45e1e3	C:\WINDOWS\System32\nK_1	nitokml.exe	MiMapViewOfImageSection + 0x8fc	Cdfff803C24e140c	C:\WINDOWS\System32\nK_2	nitokml.exe	MiMapViewOfSection + 0x336	Cdfff803C45e66C	C:\WINDOWS\System32\nK_3	nitokml.exe	MiMapViewOfSection + 0x2d5	Cdfff803C24e9605	C:\WINDOWS\System32\nK_4	nitokml.exe	MISystemServiceCoopEnd + 0x13	Cdfff803C01cda3	C:\Windows\System32\nt
U_5	nidl.dll	NiMapViewOfSection + 0x14	Cx7f4a252c55d4	C:\Windows\System32\nt
U_6	nidl.dll	LdrpMapViewOfSection + 0bbe	Cx7f4a252c0aas6	C:\Windows\System32\nt
U_7	nidl.dll	LdrpMapImage + 0x72	Cx7f4a252c77e	C:\Windows\System32\nt
U_8	nidl.dll	LdrpMapDiffWithSectionHandls + 0...	Cx7f4a252c5ed5	C:\Windows\System32\nt
U_9	nidl.dll	LdrpLoadKnownDiff + 0x3	Cx7f4a252C6b3	C:\Windows\System32\nt
U_10	nidl.dll	LdrpFindDrPrepareLoadingModule ...	Cx7f4a252c58a	C:\Windows\System32\nt
U_11	nidl.dll	LdrpLoadDillInternal + 0x12	Cx7f4a252C1e5b	C:\Windows\System32\nt
U_12	nidl.dll	LdrpLoadDiff + 0x2	Cx7f4a252C19fe	C:\Windows\System32\nt
U_13	nidl.dll	LdrLoadDiff + 0x14	Cx7f4a252C0c44	C:\Windows\System32\nt
U_14	nidl.dll	LdrInitializeProcess + 0x137b	Cx7f4a252c4af	C:\Windows\System32\nt
U_15	nidl.dll	_LdrInitialize + 0x4s8c9	Cx7f4a252c168d	C:\Windows\System32\nt
U_16	nidl.dll	LdrInitializeThunk - Dse	Cx7f4a252C6d5e	C:\Windows\System32\nt
</details>

图 3-19 kernel32.dll 映像加载事件

该例程及其辅助函数还会生成一系列事件，直到最终看到 Notepad 中 WinMain 函数生成的事件。从这里开始，就可以执行由开发者控制的代码了。对于进程执行过程中的所有事件和用户模式组件，限于篇幅无法详细介绍，因此不妨将其作为练习，还请读者们自行探索。

## 3.7 进程的终止

进程可以看作一种容器或边界。这意味着被一个进程使用的资源无法自动被其他进程可见，需要使用某些进程间通信机制在不同进程间传递信息。因此一个进程无法无意间将任意数据写入其他进程的内存中。为此必须明确调用诸如 WriteProcessMemory 等函数。然而这就必须明确打开一个具备相应访问掩码（PROCESS\_VM\_WRITE）的句柄，但这一访问句柄可能被允许，也可能被拒绝。进程间这种与生俱来的隔离特性也意味着，一个进程中出现异常并不会影响到其他进程。此时最糟糕的情况无非是这个进程崩溃，但系统的其他部分依然不受影响。

进程可以调用 ExitProcess 函数，从而“优雅地”退出。对于大部分进程 [取决于其链接器（linker）设置]，当进程的第一个线程从其主函数返回时，该线程的进程启动代码会代表该进程调用 ExitProcess。“优雅地”这个词意味着载入该进程的 DLL 将有机会在接获进程即将退出的通知后，使用 DLL\_PROCESS\_DETACH 调用自己的 DllMain 函数执行一些工作。

ExitProcess 只能由自己要求退出的进程调用。但如果用 TerminateProcess 函数，也可以以“不优雅”的方式终止进程，该函数还可从进程外部调用。（Process Explorer 和任务管理器会在接到此类请求时使用该方法。）TerminateProcess 要求使用 PROCESS\_TERMINATE 访问掩码打开一个到进程的句柄，该句柄可能被允许，也可能被拒绝。这也是某些进程（如 Csrss）很难（甚至无法）终止的原因——发出请求的用户无法获得具备所需访问掩码的句柄。

此处“不优雅”意味着 DLL 将没机会执行代码（因为没有发送 DLL\_PROCESS\_DETACH），并且所有线程会被突然终止。某些情况下可能导致数据丢失，例如客户端缓存没机会将其中的数据写回到目标文件。

无论进程以何种方式退出，都不会出现任何泄露。也就是说，进程的所有专用内存会被内核自动释放、地址空间会被销毁、到内核对象的所有对象会被关闭等。如果到进程的句柄依然打开（EPROCESS 结构依然存在），那么其他进程将依然能够访问该进程的某些进程管理信息，例如进程的退出代码（GetExitCodeProcess）。当这些线程关闭后，EPROCESS 才能被正确销毁，关于该进程的一切才会“烟消云散”。然而如果第三方驱动程序代表该进程在内核内存中进行了分配，例如因为 IOCTL 或仅仅因为进程通知而这样做的话，此时就需要由第三方驱动程序负责自行释放此类内存池，Windows 并不跟踪或清理进程所拥有的内核内存（对象由于进程创建的句柄所占用的内存除外）。这通常是通过由 IRP\_MJ\_CLOSE 或 IRP\_MJ\_CLEANUP 通知告诉驱动程序到设备对象的句柄已关闭，或通过进程终止通知实现的（有关 IOCTL 的内容见第 6 章）。

## 3.8 映像加载程序

如上所述，当系统中启动一个进程时，内核会创建一个代表该进程的进程对象，并执行多种与内核相关的初始化任务。然而这些任务并不能让应用程序开始执行，只是为应用程序的执行准备好了所需的上下文和环境。实际上，与由内核模式代码组成的驱动程序不同，应用程序是在用户模式下执行的。因此真正的初始化工作大部分都在内核之外进行。这些工作由映像加载程序（在内部可用 Ldr 代表）负责。

映像加载程序位于 Ntdll.dll 这个用户模式系统 DLL 中，不在内核库中。因此其行为与包含在 DLL 中的标准代码无异，并在内存访问和安全权限方面也受到相同限制。但这些代码的特殊之处在于，可以确保始终存在于运行中的进程内部（始终需要加载 Ntdll.dll），而这也是每个新进程在用户模式下运行的第一段代码。

由于加载程序会先于实际的应用程序代码运行，因此它通常对用户和开发者是不可见的。此外，虽然加载程序的初始化任务是隐藏的，但程序在运行过程中通常需要与其接口交互，例如是否要加载或卸载某个 DLL，或查询某个 DLL 的基址。加载程序负责的一部分主要任务如下。

（1）为应用程序初始化用户模式状态，例如创建初始堆、设置线程本地存储（TLS）和纤程本地存储（FLS）槽。
（2）解析应用程序的导入地址表（Import Address Table, IAT），查找所需的全部 DLL（随后递归地解析每个 DLL 的 IAT），接着解析 DLL 的导出表，以确保函数确实存在。[还可通过特殊的转发器项（Forwarder entry）将导出表重定向至另一个 DLL。]
(3) 在运行时或者需要时加载和卸载 DLL, 维护包含所有已加载模块的列表 (模块数据库)。
（4）处理 Windows 并行（Side-by-Side，SxS）支持所需的清单文件，以及多语言用户界面（Multiple Language User，MUI）文件和资源。
（5）读取应用程序兼容性数据库中的填充码，并在需要时加载填充码引擎 DLL。
（6）启用对 API 集和 API 重定向的支持，这也是 One Core 功能的核心部件，可用于创建通用 Windows 平台（Universal Windows Platform，UWP）应用程序。
（7）通过 SwitchBack 机制启用动态运行时兼容性缓解措施，并与填充码引擎和应用程序验证器机制交互。

如上所述，大部分此类任务对应用程序最终运行自己的代码是至关重要的。如果不执行这些任务，从调用外部函数到使用堆，所有工作都会立即失败。当进程成功创建后，加载程序会调用 NtContinuespecial 这个原生 API，像异常句柄那样根据栈中的异常帧（exception frame）继续执行。这个异常帧由内核创建，并且如前所述，其中包含了应用程序真正的入口点。由于加载程序未使用标准调用或跳转进入运行中的应用程序，因此我们绝对无法在线程的栈痕迹中看到加载程序的初始化函数出现在调用树中。

## 实验:观察映像加载程序

在这个实验中，我们将使用全局标志启用一种名为加载程序快照（loader snap）的调试功能，借此在调试应用程序启动的过程中查看映像加载程序的输出。

（1）在安装 WinDbg 的目录下启动 Gflags.exe 应用程序，随后打开 Image File 选项卡。
（2）在 Image 字段中输入 Notepad.exe，随后按 Tab 键。这将启用多种选项，请选中 Show Loader Snaps 选项并单击 OK 或 Apply 按钮。
（3）随后启动 WinDbg，打开 File 菜单，选择 Open Executable，浏览至 c:\windows\system32\notepad.exe 并将其启动。随后应该能看到类似下文所示的输出信息。

```txt
0f64:2090 @ 02405218 - LdrpInitializeProcess - INFO: Beginning execution of notepad.exe (C:\WINDOWS\notepad.exe)
    Current directory: C:\Program Files (x86)\Windows Kits\10\Debuggers\
    Package directories: (null)
0f64:2090 @ 02405218 - LdrLoadDll - ENTER: DLL name: KERNEL32.DLL
0f64:2090 @ 02405218 - LdrpLoadDllInternal - ENTER: DLL name: KERNEL32.DLL
0f64:2090 @ 02405218 - LdrpFindKnownDll - ENTER: DLL name: KERNEL32.DLL
0f64:2090 @ 02405218 - LdrpFindKnownDll - RETURN: Status: 0x00000000
0f64:2090 @ 02405218 - LdrpMinimalMapModule - ENTER: DLL name: C:\WINDOWS\
```

```batch
System32\KERNEL32.DLL
ModLoad: 00007fff'5b4b0000 00007fff'5b55d000 C:\WINDOWS\System32\KERNEL32.DLL
Of64:2090 @ 02405218 - LdrpMinimalMapModule - RETURN: Status: 0x00000000
Of64:2090 @ 02405218 - LdrpPreprocessDllName - INFO: DLL api-ms-win-
corertlsupport-11-2-0.dll was redirected to C:\WINDOWS\SYSTEM32\ntdll.dll by API set
Of64:2090 @ 02405218 - LdrpFindKnownDll - ENTER: DLL name: KERNELBASE.dll
Of64:2090 @ 02405218 - LdrpFindKnownDll - RETURN: Status: 0x00000000
Of64:2090 @ 02405218 - LdrpMinimalMapModule - ENTER: DLL name: C:\WINDOWS\
System32\KERNELBASE.dll
ModLoad: 00007fff'58b90000 00007fff'58dc6000 C:\WINDOWS\System32\KERNELBASE.dll
Of64:2090 @ 02405218 - LdrpMinimalMapModule - RETURN: Status: 0x00000000
Of64:2090 @ 02405218 - LdrpPreprocessDllName - INFO: DLL api-ms-win-
eventing-provider-11-1-0.dll was redirected to C:\WINDOWS\SYSTEM32\
kernelbase.dll by API set
Of64:2090 @ 02405218 - LdrpPreprocessDllName - INFO: DLL api-ms-win-core-
apiquery-11-1-0.dll was redirected to C:\WINDOWS\SYSTEM32\ntdll.dll by API set
```

(4) 最终, 调试器会在加载程序代码内部的某个位置中断, 在这个位置上, 映像加载程序会检查是否连接了调试器并激发了一个断点。如果按 G 键继续执行, 会看到来自加载程序的更多信息, 并且 Notepad 会开始运行。
(5) 尝试使用 Notepad, 随后可以看到其中涉及了与加载程序有关的一些操作。例如可以打开 Notepad 的 Save/Open 对话框。这个操作证明了加载程序不仅会在启动时运行, 也会持续响应涉及延迟加载其他模块 (这些模块可在使用完毕后卸载)的线程请求。

## 3.8.1 进程初始化的早期工作

由于加载程序位于 Ntdll.dll 中，而后者是一个不属于任何特定子系统的原生 DLL，因此所有进程都遵循相同的加载程序行为（但也有些细微差别）。之前我们曾专门介绍过在内核模式下创建进程所涉及的步骤，以及由 CreateProcess 这个 Windows 函数执行的某些工作。本节我们将介绍用户模式下进行的所有其他工作，只要用户模式的第一条指令开始执行，这些工作将不依赖任何子系统。

当进程启动时，加载程序将执行下列步骤。

（1）检查 LdrpProcessInitialized 是否已设置为 1，或 TEB 中是否已设置了 SkipLoaderInit 标志。对于后一种情况，会跳过所有初始化任务，并等待 3s，由其他东西调用 LdrpProcess InitializationComplete。这种做法常见于 Windows 错误报告使用进程反射（process reflection）时，或其他进程企图创建分叉（fork）进而不需要初始化加载程序时。
（2）将 LdrInitState 设置为 0，这意味着加载程序尚未初始化。此外会将 PEB 的 ProcessInitializing 标志设置为 1，并将 TEB 的 RanProcessInit 设置为 1。
(3) 在 PEB 中初始化加载程序锁。
（4）初始化动态函数表，JIT 代码可使用该表获得展开（unwind）/异常（exception）支持。
(5) 初始化可变只读堆区域（Mutable Read Only Heap Section, MRDATA），该区域可用于存储与安全性有关、不应被漏洞利用所修改的全局变量（详见第 7 章）。

（6）在 PEB 中初始化加载程序数据库。

（7）为进程初始化国家语言支持（National Language Support，NLS）表（借此实现国际化支持）。

（8）为应用程序构建映像路径名称。

(9) 从.pdata 区域获取 SHE 异常句柄并构建内部异常表。

（10）为 5 个关键的加载程序函数获取系统调用形式转换（thunk），这 5 个函数分别为 NtCreateSection、NtOpenFile、NtQueryAttributesFile、NtOpenSection 和 NtMapViewOfSection。

（11）读取应用程序的缓解选项（由内核通过 LdrSystemDllInitBlock 这个导出变量传入），详见第 7 章。

（12）查询应用程序的映像文件执行选项（IFEO）注册表键。其中包含了诸如全局标志（存储于 GlobalFlags 中）、堆调试选项（DisableHeapLookaside、ShutdownFlags 以及 FrontEndHeapDebugOptions）、加载程序设置（UnloadEventTraceDepth、MaxLoaderThreads、UseImpersonatedDeviceMap）、ETW 设置（TracingFlags）等选项。其他选项则包括 Minimum StackCommitInBytes 和 MaxDeadActivationContexts。在这部分工作中，应用程序验证器包和相关的验证器 DLL 将被初始化，并从 CFGOptions 读取控制流防护（Control Flow Guard, CFG）选项。

（13）在可执行文件的文件头中检查这是否是.NET 应用程序（取决于是否存在与.NET相关的映像目录），以及是否是 32 位映像。此外，还会查询内核以验证这是否为 Wow64 进程。如果有必要，将处理一个 32 位的仅 IL 映像，而不需要 Wow64。

（14）加载可执行文件的映像加载配置目录中指定的任何配置选项。开发者可以在编译应用程序时定义这些选项，编译器和链接器也可以使用这些选项实现某些安全和缓解功能，例如 CFG，借此控制可执行文件的行为。

（15）对 FLS 和 TLS 进行最低限度的初始化。

（16）为关键区域设置调试选项，如果启用相应的全局标志，还将创建用户模式栈跟踪数据库，并从映像文件执行选项中查询 StrackTraceDatabaseSizeInMb。

（17）为进程初始化堆管理器，并创建首个进程堆。这一过程会使用多种加载配置、映像文件执行、全局标志以及可执行文件头选项来设置必要的参数。

（18）如果启用，则会在堆损坏缓解措施中启用终止进程。

（19）如果启用相应的全局标志，则会初始化异常分发日志。

（20）初始化支持线程池 API 所需的线程池包。为此需要查询并处理 NUMA 信息。

（21）初始化并转换环境块和参数块，需要着重强调的是这是支持 Wow64 进程所必需的。

（22）打开\KnownDlls 对象目录并构建已知 DLL 的路径。对于 Wow64 进程，则会使用\KnownDlls32。

（23）对于商店应用，将读取应用程序模型策略选项，这些信息已经被编码至令牌的WIN://PKG和WP://SKUID声明中（见7.9节）。

（24）判断进程的当前目录、系统路径及默认加载路径（用于加载映像和打开文件），以及有关默认 DLL 搜索顺序的规则。此时还需要为通用 Windows 平台（UWP）、Desktop Bridge（Centennial）以及 Silverlight（Windows Phone 8）读取打包应用程序（或服务）的当前策略设置。

(25) 为 Ntdll.dll 构建第一个加载程序数据表项，并将其插入模块数据库。
(26) 构建展开（unwind）历史表。
（27）初始化并行加载程序，它将使用线程池和并发线程加载所有（不具备交叉依赖的）依赖项。

(28) 为主可执行文件构建下一个加载程序数据表项，并将其插入模块数据库。

（29）如果需要，将重新定位主可执行文件映像。

（30）如果启用，将初始化应用程序验证器。

（31）对于 Wow64 进程，将初始化 Wow64 引擎。此时 64 位加载程序将完成自己的初始化工作，并由 32 位加载程序接手控制，重新启动从此处向前提到的大部分操作。

（32）对于.NET 映像，将进行验证并加载 Mscoree.dll (.NET 运行时填充码)，同时会获取主可执行文件入口点 (\_CorExeMain)，覆盖异常记录，将它设置为入口点并取代常规的主函数。

(33) 为进程初始化 TLS 槽。

（34）对于 Windows 子系统应用程序，无论进程的实际导入是什么，都将手动加载 Kernel32.dll 和 Kernelbase.dll。如果需要，还将使用这些库初始化 SRP/Safer（软件限制策略）机制，并捕获 Windows 子系统线程初始化形式转换（thunk）函数。最后，将解析这两个库中明确存在的任何 API 集依赖项。

(35) 初始化填充码引擎并解析填充码数据库。
（36）只要核心加载程序函数之前的扫描未发现任何系统调用挂钩或附加了“便道”，将根据通过策略和映像文件执行选项配置的加载程序线程数量启用并行映像加载程序。
(37) 将 LdrInitState 变量设置为 1，意味着 “正在进行导入加载”。

至此，映像加载程序已经准备好开始解析应用程序可执行文件的导入表，并开始加载应用程序编译过程中动态链接的任何 DLL。无论是 .NET 映像（通过调用 .NET 运行时来处理自己的导入）还是普通映像，都将进行该操作。导入的每个 DLL 可能还有自己的导入表，因此该操作会持续递归，直到所有 DLL 均已成功导入并且所有要导入的函数均已找到。随着加载每个 DLL，加载程序会维持其状态信息并构建模块数据库。

在较新版本的 Windows 中，加载程序会事先构建依赖项映射图，并通过具体的节点来描述每一个 DLL 及其依赖性关系图，构建可并行加载的单独节点。如果在任何时候需要进行序列化，线程池工作队列将被“排空”进而充当同步点。其中有一个同步点会先于调用所有静态导入的所有 DLL 初始化例程存在，这也是加载程序需要执行的最后一个步骤。该步骤完成后，将调用所有静态 TLS 的初始化。最终，对于 Windows 应用程序，在这两个步骤之间还要在最开始调用 Kernel32 线程初始化形式转换函数（BaseThreadInitThunk），并在最终结束前调用 Kernel32 进程初始化后的例程。

## 3.8.2 DLL 名称解析和重定向

名称解析的处理过程为:当调用方未指定或无法指定唯一文件标识时，系统会将 PE 格式二进制文件的名称转换为物理文件。这样做是因为多个目录（如应用程序目录、系统目录等）的位置无法在链接时以硬编码的方式确定，此外这一过程还包括解析所有二进制依赖项，以及在调用方未指定完整路径时执行的 LoadLibrary 操作。

在解析二进制依赖项时，最基本的 Windows 应用程序模型会通过搜索路径查找文件。搜索路径是一种位置列表，系统会在该列表中按顺序搜索与基本名称匹配的文件。然而各种系统组件为了扩展默认应用程序模型，会覆盖这一搜索路径机制。搜索路径这一概念是早期命令行时代的遗留产物，应用程序的当前目录在当时是一种有意义的概念，但对于现代化 GUI 应用程序，这个概念已经略显过时了。

以这样的顺序安排当前目录时，如果将使用相同基本名称的恶意二进制文件放置在应用程序的当前目录中，会使系统二进制文件的加载操作被覆盖，这种技术通常也被叫作二进制植入（binary planting）。为了避免这种行为可能导致的安全风险，路径搜索计算过程中加入了一个名为安全 DLL 搜索模式的功能，该功能默认会对所有进程启用。在安全搜索模式下，当前目录会被移动到 3 个系统目录之后，并产生如下的路径顺序:

（1）启动应用程序时的来源目录；
(2) 原生 Windows 系统目录（如 C:\Windows\System32);
(3) 16 位 Windows 系统目录（如 C:\Windows\System);
(4) Windows 目录（如 C:\Windows);
(5) 应用程序启动时的当前目录;
(6) %PATH%环境变量指定的任何目录。

后续的每个 DLL 加载操作都会重新计算 DLL 搜索路径。计算该路径所用的算法与计算默认搜索路径所用的算法相同，但应用程序可使用 SetEnvironmentVariable API 更改 %PATH%变量，进而改变特定的路径元素。使用 SetCurrentDirectory API 更改当前目录，或使用 SetDllDirectory API 为进程指定 DLL 目录。如果指定了 DLL 目录，指定的这个目录将取代搜索路径中的当前目录，加载程序会忽略进程的安全 DLL 搜索模式设置。

调用方也可以为 LoadLibraryEx API 提供 LOAD\_WITH\_ALTERED\_SEARCH\_PATH 标志，借此修改特定加载操作的 DLL 搜索路径。如果提供了该标志并且提供给 API 的 DLL 名称指定了完整的路径字符串，在计算该操作的搜索路径时，将使用包含该 DLL 文件的路径取代应用程序目录。注意，如果提供的是相对路径，该行为将是“未定义”的，并且可能存在危险。如果加载的是 Desktop Bridge（Centennial）应用程序，该标志会被忽略。

应用程序还可使用 LOAD\_LIBRARY\_SEARCH\_DLL\_LOAD\_DIR、LOAD\_LIBRARY\_SEARCH\_APPLICATION\_DIR、LOAD\_LIBRARY\_SEARCH\_SYSTEM32 和 LOAD\_LIBRARY\_SEARCH\_USER\_DIRS 这几个标志指定 LoadLibraryEx，它们均可用于替代 LOAD\_WITH\_ALTERED\_SEARCH\_PATH 标志。上述每个标志均会修改搜索顺序，仅搜索标志所指定的一个或多个特定目录，或者可以结合使用这些标志搜索多个所需位置。例如，LOAD\_LIBRARY\_SEARCH\_DEFAULT\_DIRS 可用于同时搜索应用程序、System32 和用户目录。此外这些标志还可使用 SetDefaultDllDirectories API 进行全局设置，这会影响设置之后的所有二进制加载操作。

如果应用程序是打包的应用程序、未打包的服务，或遗留的 Silverlight 8.0 Windows Phone 应用程序，搜索路径顺序可能会受到影响。对于这些情况，DLL 搜索顺序将不再使用传统的机制或 API，而是限制为基于软件包进行图（graph）搜索。如果使用 LoadPackagedLibrary API 而非普通的 LoadLibraryEx 函数，也会出现类似情况。基于软件包的图是根据 UWP 应用程序清单文件中&lt;Dependencies&gt;下的&lt;PackageDependency&gt;项计算而来的，这样可以保证不会有任何 DLL 被无意载入软件包中。

此外，在加载打包的应用程序时，只要所加载的并非 Desktop Bridge 应用程序，所有可以在应用程序中配置的 DLL 搜索路径顺序 API（例如前文提到的那些 API）都将被禁用，此时将仅使用系统的默认行为（此外也会按照前文所述的方法，仅通过大部分 UWP 应用程序的依赖项进行查找）。

然而尽管有安全搜索模式和面向遗留应用程序的默认路径搜索算法，通常还是会首先包含应用程序本身的目录，二进制文件依然有可能从自己的常规位置复制到用户可访问的位置（例如从 c:\windows\system32\notepad.exe 复制到 c:\temp\notepad.exe，这一操作并不需要管理员权限）。这种情况下，攻击者即可将一个特别准备的 DLL 放入应用程序所在目录，随后由于前文提到的顺序问题，让这个 DLL 先于系统 DLL 被处理。借此即可常驻或影响应用程序，而这个应用程序可能还具备一定的特权（在用户不知道这一变化的情况下，甚至可能通过 UAC 提升自己的权限）。为了防范这种问题，进程或管理员可以使用一个名为 Prefer System32 Images（优先使用 System32 映像）的进程缓解策略（见 7.12.1 节）。顾名思义，该策略可以逆转前文所述的第一个和第二个位置的顺序。

## DLL名称重定向

在尝试将 DLL 名称字符串解析为文件之前，加载程序会试着应用 DLL 名称重定向规则。这些重定向规则可用于扩展或覆盖 DLL 命名空间（通常相当于 Win32 文件系统命名空间）的部分区域，借此对 Windows 应用程序模型进行扩展。按照应用的先后顺序，这些规则如下。

（1）MinWin API 集重定向。API 集这套机制的设计目标是让不同版本的 Windows 能够用对应用程序来说透明的方式，通过合约（contract）这一概念更改可以导出特定系统 API 的二进制文件。本书第 2 章已简要介绍过这种机制，下文还将进一步详细介绍。
(2).LOCAL 重定向。.LOCAL 重定向机制可以让应用程序忽略所指定的完整路径,对某一特定 DLL 基名称的所有加载操作重定向至应用程序目录下的 DLL 本地副本,具体方法则有两种: 使用相同基本名称后跟“.LOCAL”创建 DLL 副本 (如 MyLibrary.dll.local);在应用程序目录下创建名为“.LOCAL”的文件夹,随后将 DLL 的本地副本保存在该文件夹中 (如 C:\\MyApp\\.LOCAL\\MyLibrary.dll)。通过.LOCAL 机制重定向的 DLL,其处理方式与 SxS 重定向的 DLL 相同 (参阅下一条介绍)。但只有在可执行文件不包含对应的 (嵌入式或外部)清单的情况下,加载程序才会为 DLL 使用.LOCAL 重定向。该功能默认并未启用。为了全局启用该功能,可在基本 IFEO 注册表 (HKLM\Software\Microsoft\WindowsNT\CurrentVersion\Image File Execution Options) 键下创建名为 DevOverrideEnable 的 DWORD 值,并将其设置为 1。

(3) Fusion (SxS) 重定向。Fusion（也叫作并行，即 SxS）是对 Windows 应用程序模型的扩展，可以让组件嵌入名为清单的二进制资源，借此表达更详细的二进制依赖信息（通常为版本信息）。Fusion 机制最初的用途在于让应用程序能够加载正确版本的 Windows 公共控件包（comctl32.dll），因为这个二进制文件可以被拆分为不同版本，并且多版本共存。此后，其他二进制文件也开始通过类似的方式进行版本管理。到了 Visual Studio 2005 版本，使用微软链接器构建的应用程序可以通过 Fusion 机制定位正确版本的 C 运行时库，而 Visual Studio 2015 和后续版本可以使用 API 集重定向机制实现通用 CRT 的理念。

Fusion 运行时工具可使用 Windows 资源加载程序，从二进制文件的资源区域读取嵌入的依赖项信息，并可将这些依赖项信息打包为一种名为激活上下文（activation context）的查找结构。系统分别会在系统引导和进程启动时，在系统和进程层面创建默认激活上下文。此外，每个线程也有相应的激活上下文栈，栈顶端的激活上下文结构通常会被认为是活跃的。每个线程的激活上下文栈可通过 ActivateActCtx 和 DeactivateActCtx API 进行显式管理，或由系统在特定点上隐式管理，例如当调用嵌入了依赖项信息的二进制文件 DLL 主例程时。在进行 Fusion DLL 名称重定向查找的过程中，系统会在线程激活上下文栈头部的激活上下文中搜索重定向信息，随后会搜索进程和系统的激活上下文。如果发现了重定向信息，则会在加载操作中使用激活上下文所指定的文件。

（4）已知 DLL 重定向。已知 DLL 机制意在将特定 DLL 的基本名称映射至系统目录中的文件，从而避免 DLL 被其他位置的不同版本所替换。

DLL 路径搜索算法中的一种极端情况是这样的: 针对 64 位 Wow64 应用程序执行 DLL 版本检查。如果找到了基本名称相符的 DLL，但随后发现该文件是针对另一种体系结构的计算机编译的，例如 32 位应用程序中找到了 64 位映像，加载程序会忽略这些错误并恢复路径搜索操作，从导致找到错误文件的路径元素开始继续向下查找。按照设计，这种行为是为了让应用程序能够在全局%PATH%环境变量中同时指定 64 位和 32 位项。

## 实验:观察 DLL 的加载搜索顺序

我们可以使用 Sysinternals Process Monitor 工具观察加载程序搜索 DLL 的方式。当加载程序试图解析某个 DLL 依赖时，我们可以看到它会执行 CreateFile 调用以探测搜索序列中的每个位置，直到找到所需 DLL，或加载失败。

图 3-20 展示了 OneDrive.exe 可执行文件的加载搜索顺序。若要重现该结果，可执行下列操作。

![](images/page_152_image_8.webp)

<details>
<summary>text_image</summary>

Time of Day Process Name PID TID Operation Path Result Detail
13:37.03.5745968 OneDrive.exe 6206 28772 CreateFile C:\Windows\System32\wov64log.dll NAME NOT FOUND Desired Access
13:37.03.5767135 OneDrive.exe 6206 28772 CreateFile C:\Windows SUCCESS SUSSCESS Desired Access
13:37.03.5805647 OneDrive.exe 6206 28772 CreateFile C:\Users\ADMIN\AppData\Local\Microsoft\OneDrive SUCCESS SUSSCESS Desired Access
13:37.03.6215721 OneDrive.exe 6206 28772 CreateFile C:\Windows\SysWOW64\wmn32.dll SUCCESS SUSSCESS Desired Access
13:37.03.6227309 OneDrive.exe 6206 28772 CreateFile C:\Windows\SysWOW64\wmn32.dll SUCCESS SUSSCESS Desired Access
13:37.03.6257126 OneDrive.exe 6206 28772 CreateFile C:\Windows\SysWOW64\wmn32.dll SUCCESS SUSSCESS Desired Access
13:37.03.6273460 OneDrive.exe 6206 28772 CreateFile C:\Windows\SysWOW64\wmn32.dll SUCCESS SUSSCESS Desired Access
13:37.03.6816494 OneDrive.exe 6206 28772 CreateFile C:\Windows\SysWOW64\wovout32.dll SUCCESS SUSSCESS Desired Access
13:37.03.6841086 OneDrive.exe 6206 28772 CreateFile C:\Windows\SysWOW64\wole32.dll SUCCESS SUSSCESS Desired Access
13:37.03.6955727 OneDrive.exe 6206 28772 CreateFile C:\Users\ADMIN\AppData\Local\Microsoft\OneDrive\17.3.6743.1212\LoggingPlatform.dll SUCCESS SUSSCESS Desired Access
13:37.03.6967504 OneDrive.exe 6206 28772 CreateFile C:\Users\ADMIN\AppData\Local\Microsoft\OneDrive\17.3.6743.1212\LoggingPlatform.dll SUCCESS SUSSCESS Desired Access
13:37.03.6995755 OneDrive.exe 6206 11532 CreateFile C:\Users\ADMIN\AppData\Local\Microsoft\OneDrive\MSVCRI120.dll NAME NOT FOUND Desired Access
13:37.03.7001021 OneDrive.exe 6206 27406 CreateFile C:\Users\ADMIN\AppData\Local\Microsoft\OneDrive\MSVCP120.dll NAME NOT FOUND Desired Access
13:37.03.7001950 OneDrive.exe 6206 20776 CreateFile C:\Users\ADMIN\AppData\Local\Microsoft\OneDrive\WSOCK32.dll NAME NOT FOUND Desired Access
13:37.03.7008826 OneDrive.exe 6206 20776 CreateFile C:\Users\ADMIN\AppData\Local\Microsoft\OneDrive\17.3.6743.1212\WSOCK32.dll NAME NOT FOUND Desired Access
13:37.03.7055284 OneDrive.exe 6206 11532 CreateFile C:\Users\ADMIN\AppData\Local\Microsoft\OneDrive\17.3.6743.1212\msvcrt120.dll SUCCESS SUSSCESS Desired Access
13:37.02.7017280 OneDrive.exe 6206 27406 CreateFile C:\Users\ADMIN\AppData\Local\Microsoft\OneDrive\17.3.6743.1212\msvcpt120.dll SUCCESS SUSSCESS Desired Access
13:37.03.7022642 OneDrive.exe 6206 20776 CreateFile C:\Windows\SysWOW64\swosck32.dll SUCCESS SUSSCESS Desired Access
13:37.03.7032316 OneDrive.exe 6206 11532 CreateFile C:\Users\ADMIN\AppData\Local\Microsoft\OneDrive\17.3.6743.1212\msvcrt120.dll SUCCESS SUSSCESS Desired Access
13:37.03.7032997 OneDrive.exe 6206 20776 CreateFile C:\Windows\SysWOW64\swosck32.dll SUCCESS SUSSCESS Desired Access
13:37.03.7007254 OneDrive.exe 6206 27406 CreateFile C:\Users\ADMIN\AppData\Local\Microsoft\OneDrive\17.3.6743.1212\msvcpt120.dll SUCCESS SUSSCESS Desired Access
13:37.03.7168720 OneDrive.exe 6206 25772 CreateFile C:\Users\ADMIN\AppData\Local\Microsoft\OneDrive\CRYPTSP.dll NAME NOT FOUND Desired Access
13:37.02.7178335 OneDrive.exe 6206 28772 CreateFile C:\Users\ADMIN\AppData\Local\Microsoft\OneDrive\17.3.6743.1212\CRYPTSP.dll NAME NOT FOUND Desired Access
13:37.02.7184700 OneDrive.exe 6206 28772 CreateFile C:\Windows\SysWOW64\cryptsp.dll SUCCESS SUSSCESS Desired Access
13:37.02.7205504 OneDrive.exe 6206 28772 CreateFile C:\Windows\SysWOW64\scryptsp.dll SUCCESS SUSSCESS Desired Access
13:37.03.7314342 OneDrive.exe 6206 28772 CreateFile C:\Windows\SysWOW64\sasenh.dll SUCCESS SUSSCESS Desired Access
13:37.03.7335288 OneDrive.exe 6206 28772 CreateFile C:\Windows\SysWOW64\sasenh.dll SUCCESS SUSSCESS Desired Access
13:37.02.7385513 OneDrive.exe 6206 27406 CreateFile C:\Users\ADMIN\AppData\Local\Microsoft\OneDrive\bonyt.dll NAME NOT FOUND Desired Access
13:37.03.7376186 OneDrive.exe 6206 27406 CreateFile C:\Users\ADMIN\AppData\Local\Microsoft\OneDrive\17.3.6743.1212\bonyt.dll NAME NOT FOUND Desired Access
13:37.03.7380785 OneDrive.exe 6206 27406 CreateFile C:\Windows\SysWOW64\bpypt.dll SUCCESS SUSSCESS Desired Access
13:37.02.7397927 OneDrive.exe 6206 27406 CreateFile C:\Windows\SysWOW64\bpypt.dll SUCCESS SUSSCESS Desired Access
13:37.03.7545528 OneDrive.exe 6206 28772 CreateFile C:\Windows\Globalization\Syston\SetDefa.dn.dll SUCCESS SUSSCESS Desired Access
Showing all 558 events Backed by G:Temp\OneDrive.PML
</details>

图 3-20 OneDrive.exe 可执行文件的加载搜索顺序

(1) 如果 OneDrive 已运行，请通过托盘图标将其关闭。随后关闭所有展示了 OneDrive 内容的资源管理器窗口。
（2）打开 Process Monitor 添加筛选器，只显示 OneDrive.exe 进程的信息。这里可设置只显示 CreateFile 操作。

(3) 访问%LocalAppData%\Microsoft\OneDrive 并启动 OneDrive.exe 或 OneDrive Personal.cmd（可启动“个人”版而非“商业”版 OneDrive）。随后可看到类似图 3-20 所示的内容（注意，OneDrive 是 32 位进程，运行在 64 位系统中）。

与前文描述的搜索顺序有关的调用如下所示。

(1) 已知 DLL: 从系统位置加载的 DLL (如图中的 ole32.dll)。
（2）LoggingPlatform.Dll:从多个子目录加载，可能是因为 OneDrive 调用了 SetDll Directory，所以将搜索重定向至最新版本（图中的 17.3.6743.1212 版）。
（3）在可执行文件所在目录搜索 MSVCR120.dll（第 12 版 MSVC 运行时）但未找到，随后在版本子目录中搜索并找到。
（4）在可执行文件的路径下搜索 Wsock32.Dll（WinSock），随后搜索版本子目录，最终在系统目录（SysWow64）下找到。请注意该 DLL 也是已知 DLL。

## 3.8.3 已加载模块数据库

加载程序会维持进程已加载全部模块（DLL 以及主可执行文件）的列表。这些信息存储在 PEB 中，主要位于由 Ldr 标识的一个名为 PEB\_LDR\_DATA 的子结构中。在该结构中，加载程序维护了 3 个双向链表，其中均包含了相同信息，但顺序有所差异（按照加载顺序、内存位置或初始化顺序）。这些列表中包含的结构也叫作加载程序数据表项（LDR\_DATA\_TABLE\_ENTRY），存储了有关每个模块的信息。

另外，由于对链表进行查找在算法上需要巨大开销（以线性时间的方式完成），加载程序还维持了两个红黑树（red-black tree），这是一种在二进制查找方面更高效的树。第一个树按照基址排序，第二个树按照模块名的散列排序。通过这些树，搜索算法即可以“对数时间”的方式进行，这种措施大幅提升了 Windows 8 和后续版本的进程创建效率和速度。此外，作为一种安全措施，与链表不同，这两个树的根不能在 PEB 中访问。这确保了它们更难被 Shell 代码定位，因为 Shell 代码通常是在启用了地址空间布局随机化（Address Space Layout Randomization，ASLR，见第 5 章）的环境中运行的。

表 3-9 列出了每个加载程序数据表项中维持的各类信息。

表 3-9 加载程序数据表项中维持的各类信息

| 字段 | 含义 |
| --- | --- |
| BaseAddressIndexNode | 将该项作为节点链接至按照基址排序的红黑树中 |
| BaseDllName/BaseNameHashValue | 模块本身的名称,不包含完整路径。第二个字段存储了使用 RtlHashUnicodeString 获得的散列 |
| DdagNode/NodeModuleLink | 到数据结构的指针,用于跟踪分布式依赖项关系图,可通过工作进程线程池实现依赖项的并行加载。第二个字段可将结构链接至所关联的 LDR_DATA_TABLE_ENTRY(同一个图中的一部分) |
| DllBase | 保存了模块加载时的基址 |
| EntryPoint | 包含模块的初始例程(如 DllMain) |
| EntryPointActivationContext | 包含调用初始化时的 SxS/Fusion 激活上下文 |
| Flags | 该模块的加载程序状态标志(标志的介绍可参阅表 3-10) |
| ForwarderLinks | 该模块的导出表前向链接之后所加载的模块列表 |
| FullDllName | 模块的完全限定路径名 |
| HashLinks | 进程启动和关闭过程中为了快速查找所用的链表 |
| ImplicitPathOptions | 用于存储可通过LdrSetImplicitPathOptions API设置的路径查找标志,或根据DLL路径继承的路径查找标志 |
| List Entry Links | 将该项链接至加载程序数据库内3个排序后的列表 |
| LoadContext | 到DLL当前加载信息的指针,除非正在被加载,否则一般为NULL |
| ObsoleteLoadCount | 模块的引用计数(即该模块已经加载了多少次)。该数值已经不再准确,因此被移动至DDAG节点结构中 |
| LoadReason | 包含一个枚举值,解释了DLL的加载原因(如动态、静态、作为转发器、作为延迟加载依赖项等) |
| LoadTime | 存储了加载该模块时的系统时间值 |
| MappingInfoIndexNode | 将该项作为节点链接至按照名称排序的红黑树 |
| OriginalBase | 存储了该模块的原始基址(由链接器设置),在ASLR或重新定位前,可更快速地处理重定位后的导入项 |
| ParentDllBase | 对于静态(或转发器、延迟加载)依赖项,存储了依赖该项的其他DLL的地址 |
| SigningLevel | 存储了该映像的签名级别(有关代码完整性基础架构的详情,请参阅卷2第8章) |
| SizeOfImage | 模块在内存中的大小 |
| SwitchBackContext | 被SwitchBack(介绍见下文)用于存储该模块关联的当前Windows上下文GUID以及其他数据 |
| TimeDateStamp | 模块被链接时由链接器写入的时间戳,加载程序可从模块的映像PE文件头中获得该信息 |

查看进程加载程序数据库的一种方法是使用 WinDbg 来查看 PEB 的格式化输出。下面的实验将介绍如何做到这一点，以及如何自行查看 LDR\_DATA\_TABLE\_ENTRY 结构。

## 实验:转储已加载模块数据库

在开始实验前，请按照上面两个实验中的操作步骤，用 WinDbg 作为调试器启动 Notepad.exe。在遇到初始断点（调试器会要求输入 g 继续执行）后，执行下列操作。

(1) 使用!peb 命令查看当前进程的 PEB。目前我们只需要关心显示出来的 Ldr 数据。

```txt
0:000> !peb
PEB at 000000dd4c901000
    InheritedAddressSpace:      No
    ReadImageFileExecOptions: No
    BeingDebugged:            Yes
    ImageBaseAddress:          00007ff720b60000
    Ldr                          00007ffe855d23a0
    Ldr.Initialized:         Yes
    Ldr.InInitializationOrderModuleList: 0000022815d23d30 . 0000022815d24430
    Ldr.InLoadOrderModuleList:           0000022815d23ee0 . 0000022815d31240
    Ldr.InMemoryOrderModuleList:        0000022815d23ef0 . 0000022815d31250

        Base TimeStamp                  Module
        7ff720b60000 5789986a Jul 16 05:14:02 2016 C:\Windows\System32\
notepad.exe
        7ffe85480000 5825887f Nov 11 10:59:43 2016 C:\WINDOWS\SYSTEM32\
ntdll.dll
        7ffe84bd0000 57899a29 Jul 16 05:21:29 2016 C:\WINDOWS\System32\
KERNEL32.DLL
```

```txt
7ffe823c0000 582588e6 Nov 11 11:01:26 2016 C:\WINDOWS\System32\
KERNELBASE.dll
...
```

(2) Ldr 行所示地址是到前文介绍过的 PEB\_LDR\_DATA 结构的指针。注意, WinDbg 还会显示 3 个链表的地址, 并转储出初始化顺序列表, 此外还会显示每个模块的完整路径、时间戳和基址。

（3）我们也可以分析每个模块对应的项，为此只需要遍历模块列表，然后使用LDR\_DATA\_TABLE\_ENTRY结构的格式转储出每个地址的数据。不过并不需要对每一项都执行该操作，使用!list扩展并配合下列语法，即可让WinDbg完成大部分操作。

```txt
!list -x "dt ntdll!_LDR_DATA_TABLE_ENTRY" @@C++(&@$peb->Ldr->InLoadOrderModuleList)
```

（4）即可看到每个模块对应的项。

```diff
+0x000_InLoadOrderLinks : _LIST_ENTRY [ 0x00000228'15d23d10 -
0x00007ffe'855d23b0 ]
+0x010 InMemoryOrderLinks : _LIST_ENTRY [ 0x00000228'15d23d20 -
0x00007ffe'855d23c0 ]
+0x020 InInitializationOrderLinks : _LIST_ENTRY [ 0x00000000'00000000 -
0x00000000'00000000 ]
+0x030 DllBase : 0x00007ff7'20b60000 Void
+0x038 EntryPoint : 0x00007ff7'20b787d0 Void
+0x040 SizeOfImage : 0x41000
+0x048 FullDllName : _UNICODE_STRING "C:\Windows\System32\notepad.
exe"
+0x058 BaseDllName : _UNICODE_STRING "notepad.exe"
+0x068 FlagGroup : [4] "???"
+0x068 Flags : 0xa2cc
```

虽然本节介绍了 Ntdll.dll 中用户模式的加载程序，但别忘了，内核也会通过自己的加载程序来处理驱动程序和依赖的 DLL，并使用了一个类似的加载程序项结构，名为 KLDR\_DATA\_TABLE\_ENTRY。类似地，内核模式的加载程序也会用自己的数据库保存每个项，该数据库可通过 PsLoadedModuleList 全局数据变量直接访问。若要转储内核的已加载模块数据库，也可以使用类似上述实验中的!list 命令，但需要将命令末尾的指针替换为 nt!PsLoadedModuleList，并使用新的结构/模块名称!list -x "dt nt!\_kldr\_data\_table\_entry" nt!PsLoadedModuleList。

以原始格式查看该列表，还可以对加载程序的内部原理获得额外认识，例如 Flags 字段，其中包含的状态信息是只使用!peb 命令时无法看到的。这些信息的含义见表 3-10。由于内核和用户模式的加载程序都使用了该结构，因此标志的含义并非总是相同。在该表中，我们主要介绍了这些标志在用户模式下的含义（其中某些可能也适用于内核模式下的结构）。

表 3-10 加载程序数据表项的标志

| 标志 | 含义 |
| --- | --- |
| Packaged Binary (0x1) | 该模块是打包应用程序的一部分(只能为 AppX 软件包的主模块设置) |
| Marked for Removal (0x2) | 当所有引用(例如从执行工作线程引用)被丢弃后,该模块将被卸载 |
| Image DLL (0x4) | 该模块是映像 DLL(而非数据 DLL 或可执行文件) |
| Load Notifications Sent (0x8) | 已经向该映像告知了已注册的 DLL 通知 |
| Telemetry Entry Processed (0x10) | 该映像的遥测数据已处理 |
| Process Static Import (0x20) | 该模块是应用程序主二进制文件的静态导入 |
| In Legacy Lists (0x40) | 该映像的项位于加载程序的双向链表中 |
| In Indexes (0x80) | 该映像的项位于加载程序的红黑树中 |
| Shim DLL (0x100) | 该映像的项代表填充码引擎/应用程序兼容性数据库中的 DLL 部分 |
| In Exception Table (0x200) | 该模块的.pdata 异常句柄已捕获至加载程序的反转函数表中 |
| Load In Progress (0x800) | 该模块正在加载 |
| Load Config Processed (0x1000) | 该模块的映像加载配置目录已找到并已处理 |
| Entry Processed (0x2000) | 加载程序已经全面完成了对该模块的所有处理 |
| Protect Delay Load (0x4000) | 该二进制文件的控制流防护功能已请求保护延迟加载的 IAT。详情请参阅第 7 章 |
| Process Attach Called (0x20000) | 已向 DLL 发送了 DLL_PROCESS_ATTACH 通知 |
| Process Attach Failed (0x40000) | DLL 的 DllMain 例程处理 DLL_PROCESS_ATTACH 通知失败 |
| Don't Call for Threads (0x80000) | 不要向该 DLL 发送 DLL_THREAD_ATTACH/DETACH 通知。可通过 Disable ThreadLibraryCalls 设置 |
| COR Deferred Validate (0x100000) | 通用对象运行时(Common Object Runtime, COR)将于稍后验证该.NET 映像 |
| COR Image (0x200000) | 该模块是一个.NET 应用程序 |
| Don't Relocate (0x400000) | 该映像不应重定位或随机化 |
| COR IL Only (0x800000) | 这是一个.NET 仅中间语言(Intermediate-langage, IL)的库,不包含原生汇编码 |
| Compat Database Processed (0x40000000) | 填充码引擎已经处理过该 DLL |

## 3.8.4 导入解析

在介绍完导入程序对进程中所有已加载模块进行跟踪的方式后，我们还可以继续分析加载程序所执行的启动初始化任务。在这一阶段，加载程序将执行下列工作。

（1）加载进程可执行映像导入表中引用的每个 DLL。
（2）查询模块数据库检查该 DLL 是否已加载。如果在列表中未找到，加载程序会打开该 DLL 并将其映射至内存。
(3) 在映射操作中, 加载程序首先会在多个路径下尝试找到该 DLL, 并确定该 DLL 是否为已知 DLL (已知 DLL 是指系统启动时已经加载过的 DLL, 此时可通过全局内存映射文件访问它)。有些时候的做法可能会与标准查找算法有所差异, 例如使用.local 文件 (可以迫使加载程序使用本地路径下的 DLL), 或使用清单文件指定重定向的 DLL, 借此确保使用特定的版本。
（4）找到磁盘上的 DLL 并成功映射后，加载程序会检查内核是否已将其载入其他地方（即重定位）。如果加载程序检测到重定位，将解析 DLL 中的重定位信息并执行所需操作。如果不存在重定位信息，DLL 会加载失败。
（5）加载程序会为该 DLL 创建加载程序数据表项，并将其插入数据库。
（6）DLL 成功映射后，针对该 DLL 重复这个过程，以便解析其导入表和所有依赖项。
(7) 每个 DLL 均载入后，加载程序将解析 IAT 以查找已经导入的函数。通常这是通过名称来进行的，但也可以按照序号（索引编号）进行。对于每个名称，加载程序会解析已导入 DLL 的导出表，并尝试着找到匹配的结果。如果未找到匹配结果，操作将终止。

（8）映像的导入表可能已经被绑定。这意味着在链接时，开发者已经通过分配静态地址指向了外部 DLL 中的导入函数。此时就无须对每个名称进行查找，但这样做的前提是应用程序将要用到的 DLL 始终位于相同地址下。由于 Windows 使用了地址空间随机化（ASLR 的内容见第 5 章），系统应用程序和库通常无法这样做。
(9) 已导入 DLL 的导出表还可以使用转发项, 这意味着实际函数是在另一个 DLL 中实现的。但另一个函数必须被视作导入项或依赖项, 因此解析完导出表后, 转发项引用的每个 DLL 也需要加载, 所以需要回到第 (1) 步再次执行。

当所有导入的 DLL（及其依赖项或导入项）均已成功加载、所有需要的函数已经查找过并已找到，并且所有转发项也已加载并处理后，导入解析操作就完成了，即应用程序及其各种 DLL 在编译时所定义的依赖性均已满足。在执行过程中，延迟依赖项（也叫作延迟加载）以及运行时操作（例如调用 LoadLibrary）可以调用至加载程序中，而本质上

它们所做的工作是相同的。不过需要注意，上述过程如果是在应用程序启动进程的过程中进行的，那么所遇到的失败操作会导致应用程序启动错误。例如，如果试图运行一个应用程序，但该应用程序所需的某个函数在当前版本的操作系统中不存在，此时就会遇到类似图 3-21 所示的错误。

![](images/page_157_image_8.webp)

<details>
<summary>text_image</summary>

notepad.exe - Entry Point Not Found

The procedure entry point CreateDialogParamm could not be located
in the dynamic link library USER32.dll.

OK
</details>

图 3-21 当 DLL 中不存在所需（导入）
函数时显示的错误信息

## 3.8.5 导入过程初始化的后处理

所需依赖项加载完毕后，必须执行一系列初始化任务，最终完成应用程序的启动操作。在这一阶段，加载程序将执行下列工作。

（1）将 LdrInitState 变量设置为 2，意味着导入项已加载。
(2) 如果使用 WinDbg 等调试器, 将抵达初始调试器断点。前文实验中必须输入 g 以继续执行, 就是因为到达了这个阶段。
（3）检查应用程序是否为 Windows 子系统应用程序。如果是，那么早期的进程初始化步骤中应该捕获到 BaseThreadInitThunk 函数。此时将调用该函数并检查是否成功。类似的还有 TermsrvGetWindowsDirectoryW 函数，早期应该已经捕获了该函数（前提是系统支持终端服务），接着将调用该函数以重置系统和 Windows 目录路径。

(4) 使用分布式关系图递归所有依赖项并对映像的所有静态导入进行初始化。这一步需要调用每个 DLL 的 DllMain 例程（借此让每个 DLL 执行自己的初始化工作，甚至在运行时载入新的 DLL）并处理每个 DLL 的 TLS 初始化。此时也是应用程序加载可能失败的最后一个环节。如果在 Dllmain 例程运行完毕后，加载的所有 DLL 没能返回成功返回代码，加载程序会终止应用程序的启动。

（5）如果映像使用了任何 TLS 槽，则会进行 TLS 的初始化。
(6) 如果模块通过填充码实现兼容性，则运行初始化后填充码引擎回调。

（7）运行 PEB 中注册的相关子系统 DLL 后处理初始化例程。例如对于 Windows 应用程序，此时还将进行与终端服务相关的检查。
(8) 写入一条 ETW 事件，代表进程已成功加载。
(9) 如果存在最低限度的栈提交，则强制线程栈进行已提交页面的页面换入操作。
（10）将 LdrInitState 设置为 3，意味着初始化已完成。将 PEB 的 ProcessInitializing 字段重新设置为 0，随后更新 LdrpProcessInitialized 变量。

## 3.8.6 SwitchBack

随着每个新版 Windows 陆续修复现有 API 函数中诸如竞争条件和错误的参数验证检查等 bug，或大或小的变化都可能导致应用程序出现兼容性问题。Windows 在加载程序中实现了一种名为 SwitchBack 的技术，该技术可以帮助软件开发者在可执行文件相关联的清单中嵌入目标版本 Windows 对应的 GUID。

举例来说，如果开发者希望某一 API 能够全面利用 Windows 10 中增强的功能，即可在自己的清单中包含 Windows 10 的 GUID；如果开发者的遗留应用程序依赖 Windows 7 中的某些行为，则可在清单中包含 Windows 7 的 GUID。

SwitchBack 会解析这些信息，并将其与 SwitchBack 兼容 DLL 中内嵌的信息（位于映像的 .sb\_data 区域）结合在一起，进而确定该模块的受影响 API 应当调用哪个版本。由于 SwitchBack 工作在已加载模块的层面上，因此进程可以同时具备遗留和最新的 DLL，它们可以调用相同 API 但产生不同的结果。

## 1. SwitchBack 的 GUID

Windows 目前定义了从 Windows Vista 以来每一版 Windows 兼容性设置所对应的 GUID。

(1) Windows Vista: {e2011457-1546-43c5-a5fe-008deee3d3f0}。
(2) Windows 7: {35138b9a-5d96-4fbd-8e2d-a2440225f93a}。
(3) Windows 8: {4a2f28e3-53b9-4441-ba9c-d69d4a4a6e38}。
(4) Windows 8.1: {1f676c76-80e1-4239-95bb-83d0f6d0da78}。
(5) Windows 10: {8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}。

这些 GUID 必须放在应用程序清单文件的兼容性属性项下 ID 属性的&lt;SupportedOS&gt;元素中。（如果应用程序清单不包含 GUID，默认使用 Windows Vista 作为兼容性模式。）我们可以在任务管理器的 Details 选项卡下启用 Operating System Context 列，通过该列可以看到每个应用程序是否运行在某一特定操作系统上下文中。（如果此列显示为空值，通常意味着运行在 Windows 10 模式下。）图 3-22 显示了几个此类应用程序范例，尽管都运行在 Windows 10 系统中，但它们运行于 Windows Vista 和 Windows 7 模式下。

下面这个例子展示了为 Windows 10 设置兼容性的清单项范例。

```xml
<compatibility xmlns="urn:schemas-microsoft-com:compatibility.v1">
  <application>
    <!-- Windows 10 -->
    <supportedOS Id="{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}" />
  </application>
</compatibility>
```

![](images/page_159_image_2.webp)

<details>
<summary>flowchart</summary>

This image displays a Java project execution log for 'Service', detailing the execution sequence from Name to End task, including CPU and Memory IP settings.
</details>

图 3-22 一些运行在兼容性模式下的进程

## 2. SwitchBack 兼容性模式

为了说明 SwitchBack 的作用，我们以运行在 Windows 7 上下文中所获得的效果为例进行介绍。

(1) RPC 组件使用 Windows 线程池，而非私有实现。

(2) 主缓冲区上无法获得 DirectDraw Lock。

(3) 如果不具备裁剪窗口，无法对桌面进行位图复制操作。

(4) GetOverlappedResult 中的竞争条件被修复。

（5）到 CreateFile 的调用可以传递 “降级” 标志并以独占方式打开文件，哪怕调用方并不具备写特权。这会导致 NtCreateFile 无法收到 FILE\_DISALLOW\_EXCLUSIVE 标志。

然而在 Windows 10 模式下的运行则会对低碎片堆（Low Fragmentation Heap，LFH）行为产生一些微妙影响，迫使 LFH 子片段完全提交并使用头块（header block）填充所有分配，除非具备 Windows 10 GUID。此外在 Windows 10 中，对无效句柄关闭缓解措施（见第 7 章）抛出异常将导致 CloseHandle 和 RegCloseKey 等行为。另外，在以前的操作系统中，如果未连接调试器，在调用 NtClose 前该行为将被禁用，并在调用之后重新启用。

另一个例子:对于不具备拼写检查器的语言，Spell Checking Facility 将返回 NULL，但在 Windows 8.1 中会返回 “空的” 拼写检查器。类似地，当在 Windows 8 兼容性模式下运行时，如果提供相对路径，IShellLink::Resolve 函数的实现会返回 E\_INVALIDARG，但在 Windows 7 模式下并不包含该检查。

此外，调用 GetVersionEx 或 NtDll 中的其他等价函数（例如 RtlVerifyVersionInfo）可以返回所指定 SwitchBack 上下文 GUID 中的最大版本号。

![](images/page_159_image_14.webp)

注意 这些 API 已被弃用，如果未提供更高版本的 SwitchBack GUID，那么在所有版本的 Windows 8 和后续版本中，调用 GetVersionEx 都将返回 6.2。

## 3. SwitchBack 的行为

当一个 Windows API 受到其他改变的影响并可能破坏兼容性时，相关函数的入口代码便会调用 SbSwitchProcedure 进而调用 SwitchBack 逻辑。随后会将一个指针传递到 SwitchBack 模块表，其中包含了该模块所用的 SwitchBack 机制的相关信息。该表还包含另一个指针，指向由每个 SwitchBack 点组成的入口数组。同时这个表中包含的有关每个分支点的描述可用于识别其符号名称和完整描述信息，以及相关的缓解标签。一般来说，一个模块中会包含多个分支点，例如一个对应 Windows Vista 行为、一个对应 Windows 7 行为。

对于每个分支点，还会提供所需的 SwitchBack 上下文，这个上下文决定了运行时要采用哪两个（或更多的）分支。最终，这些描述符中的每一个都包含了到每个分支应该执行的实际代码的函数指针。如果应用程序在运行时使用了 Windows 10 的 GUID，那么该 GUID 就会成为 SwitchBack 上下文和 SbSelectProcedure API 的一部分，随后会根据模块表的解析执行匹配的操作。在为该上下文找到模块入口描述符后，便开始调用描述符所包含的函数指针。

SwitchBack 使用 ETW 跟踪特定 SwitchBack 上下文和分支点的选择，随后将这些数据发送至 Windows AIT（应用程序影响遥测）记录程序。微软可以定期收集这些数据，借此确定每个兼容性入口的使用范围，识别使用这些入口的应用程序（日志中提供了完整的栈跟踪），并将相关情况告知第三方供应商。

如前所述，应用程序的兼容性级别信息存储在自己的清单中。在加载应用程序时，加载器会分析清单文件、创建上下文数据结构，并将其缓存在 PEB 的 pShimData 成员中。该上下文数据包含了执行该进程时所用的兼容性 GUID，并能用于确定对所调用的、使用了 SwitchBack 机制的 API 需要执行哪个版本的分支点。

## 3.8.7 API集

在某些特定的应用程序兼容性场景中，SwitchBack 用到了 API 重定向，而实际上，Windows 还会为所有应用程序使用一种更普遍的、名为 “API 集”（API set）的重定向机制。API 集的目的在于通过更细化的分类，将 Windows API 分为多种子 DLL，而无须跨越近千种目前以及未来 Windows 系统可能并不完全需要的 API 使用大量多用途 DLL。该技术的开发原本主要是对 Windows 架构的最底层进行重构，将其与高层分开，进而将 Kernel32.dll 和 Advapi32.dll（以及其他 DLL）拆分为多个虚拟的 DLL 文件。

例如，图 3-23 显示了 Dependency Walker 的截图，其中 Kernel32.dll 这个 Windows 核心库就是从很多其他 DLL 导入的，首先是 API-MS-WIN。这些 DLL 中的每一个都包含原本由 Kernel32 提供的大量 API 的一个小子集，结合在一起组成 Kernel32.dll 所提供的完整 API 平面。例如，其中的 CORE-STRING 库就只提供 Windows 基本字符串函数。

将函数分散到不同文件中可以实现两个目标。首先，这样做使得以后的应用程序只需链接至提供了自己所需功能的 API 库。其次，如果微软打算创建一个不支持某些功能的 Windows 版本，例如不支持本地化（例如一种并非面向用户的、仅支持英文的嵌入式系统），只需简单地移除相应的子 DLL 并修改 API 集的架构即可实现。这样可以获得更小的 Kernel32 库，而任何不需要本地化的应用程序就可以继续运行。

![](images/page_161_image_2.webp)

<details>
<summary>text_image</summary>

Dependency Walker - Kernel32.dll
File Edit View Options Profile Window Help
□ KERNEL32.DLL
  ① API-MS-WIN-CORE-RTLSUPPORT-L1-2-0.DLL
  □ NTDLL.DLL
□ kernelleBASE.DLL
  ② API-MS-WIN-CORE-PROCESSTHREADS-L1-1-2.DLL
  ③ API-MS-WIN-CORE-PROCESSTHREADS-L1-1-2.DLL
  ④ API-MS-WIN-CORE-REGISTRY-L1-1-0.DLL
  ⑤ API-MS-WIN-CORE-HEAP-L1-2-0.DLL
  ⑥ API-MS-WIN-CORE-HEAP-L2-1-0.DLL
  ⑦ API-MS-WIN-CORE-MEMORY-L1-1-2.DLL
  ⑧ API-MS-WIN-CORE-ENCLAVE-L1-1-0.DLL
  ⑨ API-MS-WIN-CORE-HANDLE-L1-1-0.DLL
  ⑩ API-MS-WIN-CORE-SYNCH-L1-2-0.DLL
  ⑪ API-MS-WIN-CORE-SYNCH-L1-2-1.DLL
  ⑫ API-MS-WIN-CORE-FLE-L1-2-1.DLL
  ⑬ API-MS-WIN-CORE-FLE-L1-2-2.DLL
  ⑭ API-MS-WIN-CORE-DELAYLOAD-L1-1-1.DLL
  ⑮ API-MS-WIN-CORE-IO-L1-1-1.DLL
  ⑯ API-MS-WIN-CORE-JOB-L1-1-0.DLL
  ⑰ API-MS-WIN-CORE-THREADPOOL-LEGACY-L1-1-0.DLL
  ⑱ API-MS-WIN-CORE-THREADPOOL-PRIVATE-L1-1-0.DLL
  ⑲ API-MS-WIN-CORE-LIBRAFYLOADER-L1-2-2.DLL
  ⑳ API-MS-WIN-CORE-LIBRAFYLOADER-L1-2-0.DLL
  ⑰ API-MS-WIN-CORE-LIBRAFYLOADER-L2-1-0.DLL
  ⑲ API-MS-WIN-CORE-NAMEDPIPE-L1-2-2.DLL
  ⑰ API-MS-WIN-CORE-NAMEDPIPE-L1-2-0.DLL
  ⑶ API-MS-WIN-CORE-DATETIME-L1-1-1.DLL
  ⑰ API-MS-WIN-CORE-DATETIME-L1-1-2.DLL
  ⑲ API-MS-WIN-CORE-SYSINFO-L1-2-1.DLL
  ⑰ API-MS-WIN-CORE-SYSINFO-L1-2-2.DLL
□ kernelleBASE.DLL
  ⑤ API-MS-WIN-CORE-LOCALIZATION-L1-2-1.DLL
  ④ API-MS-WIN-CORE-PROCESSSNAPSHOT-L1-1-0.DLL
  ② API-MS-WIN-CORE-PROCESSENVIRONMENT-L1-2-0.DLL
  ① API-MS-WIN-CORE-SYNCH-L1-1-DLL
  ⑦ API-MS-WIN-CORE-DEBUG-L1-1-DLL
  ⑦ API-MS-WIN-CORE-FRORHANDLING-L1-1-1.DLL
</details>

图 3-23 Dependency Walker

借助这样的技术，我们就定义出了一种名为 MinWin 的“基准” Windows 系统，并（在源代码层面可以）构建出最小化的服务集，其中可以只包含内核、核心驱动程序（包括文件系统、诸如 CSRSS 等基本系统进程、服务控制管理器，以及少量 Windows 服务）。Windows Embedded 及其 Platform Builder 就提供了类似这样的技术。借助 System Builder，我们可以移除不需要的“Windows 组件”，例如 Shell 或网络栈。然而从 Windows 中移除某些组件会导致棘手的依赖性问题，某些代码可能由于所依赖的组件被移除而执行失败。不过 MinWin 的依赖性是完全自包含的。

进程管理器初始化后会调用 PspInitializeApiSetMap 函数，该函数负责用%SystemRoot%\System32\ApiSetSchema.dll 中存储的 API 集重定向表创建节对象。该 DLL 不包含可执行代码，但其中有一个名为.apiset 的节中包含的 API 集映射数据可将虚拟 API 集 DLL 映射至实现该 API 所需的逻辑 DLL。当新进程启动后，进程管理器便会将该节对象映射至进程的地址空间，并设置进程 PEB 的 ApiSetMap 字段，使其指向节对象所映射到的基址。

随后，如果（以动态或静态方式）加载的新导入库的名称以“API-”开头，如前所述，通常负责处理.local 和 SxS/Fusion 清单重定向的加载器 LdrpApplyFileNameRedirection 函数还会检查 API 集重定向数据。API 集表会按照库进行整理，每个入口均描述了可以在哪个逻辑 DLL 中找到相关函数，随后会加载这些 DLL。虽然架构数据是二进制格式，但我们可以使用 Sysinternals Strings 工具转储其字符串并查看目前定义的 DLL。

```batch
C:\Windows\System32>strings apisetschema.dll
...
api-ms-onecoreuap-print-render-11-1-0
printrenderapihost.dllapi-ms-onecoreuap-settingsync-status-11-1-0
settingsynccore.dll
api-ms-win-appmodel-identity-11-2-0
kernel.appcore.dllapi-ms-win-appmodel-runtime-internal-11-1-3
api-ms-win-appmodel-runtime-11-1-2
api-ms-win-appmodel-state-11-1-2
```

```txt
api-ms-win-appmodel-state-l1-2-0
api-ms-win-appmodel-unlock-l1-1-0
api-ms-win-base-bootconfig-l1-1-0
advapi32.dllapi-ms-win-base-util-l1-1-0
api-ms-win-composition-redirection-l1-1-0
...
api-ms-win-core-com-midlproxystub-l1-1-0
api-ms-win-core-com-private-l1-1-1
api-ms-win-core-comm-l1-1-0
api-ms-win-core-console-ansi-l2-1-0
api-ms-win-core-console-l1-1-0
api-ms-win-core-console-l2-1-0
api-ms-win-core-crt-l1-1-0
api-ms-win-core-crt-l2-1-0
api-ms-win-core-datetime-l1-1-2
api-ms-win-core-debug-l1-1-2
api-ms-win-core-debug-minidump-l1-1-0
...
api-ms-win-core-firmware-l1-1-0
api-ms-win-core-guard-l1-1-0
api-ms-win-core-handle-l1-1-0
api-ms-win-core-heap-l1-1-0
api-ms-win-core-heap-l1-2-0
api-ms-win-core-heap-l2-1-0
api-ms-win-core-heap-obsolete-l1-1-0
api-ms-win-core-interlocked-l1-1-1
api-ms-win-core-interlocked-l1-2-0
api-ms-win-core-io-l1-1-1
api-ms-win-core-job-l1-1-0
...
```

## 3.9 作业

作业是一种可命名、可保护、可共享的内核对象，借此可以用“组”的方式控制一个或多个进程。作业对象的基本功能在于，可以将一组进程作为一个单元加以管理和操作。一个进程可以是任意数量个作业的成员，不过通常只会是一个作业的成员。进程与作业对象的关联无法打断，由一个进程及其后代创建的所有进程会关联至相同作业对象（除非使用 CREATE\_BREAKAWAY\_FROM\_JOB 标志创建子进程并且作业本身对此无限制）。作业对象还会记录与作业相关联的所有进程（包括所有曾经与该作业关联，但后来被终止的进程）的基本审计信息。

作业还可以关联至 I/O 完成端口对象，而此时可能还有其他线程正在等待此对象，为此需要使用 Windows 的 GetQueuedCompletionStatus 函数，或使用线程池 API（原生函数 TpAllocJobNotification）。借此可以让对此有兴趣的其他方（通常为作业的创建者）监视对各种限制的违反情况，以及可能影响到作业安全性的事件，例如新进程的创建或进程的异常退出。

作业在很多系统机制中扮演了重要的角色，如下。

(1) 管理现代化应用 (UWP 进程), 详见卷 2 第 9 章。实际上, 每个现代化应用都是在一个作业中运行的。如果想验证这一点, 可使用 Process Explorer 按照本章下文 “查看

作业对象”实验中的方法来验证。

(2) 借助一种名为 Server Silo 的机制，可实现 Windows 对容器的支持，详见本节下文。
（3）是 Desktop Activity Moderator（DAM）为 Win32 应用程序和服务管理限制（throttling）、计时器虚拟化、计时器冻结以及其他闲置行为的主要方式。DAM 相关内容详见卷 2 第 8 章。

（4）可用于为第 4 章介绍的动态公平共享调度（Dynamic Fair-Share Scheduling，DFSS）定义并管理调度组。

(5) 可用于实现自定义内存分区，进而实现第 5 章介绍的内存分区 API。

（6）用于实现诸如 Run As（辅助登录）、应用程序装箱（boxing）和程序兼容性助手等功能。

（7）为诸如 Google Chrome 和 Microsoft Office 文档转换器等应用程序提供安全沙盒的部分功能，并可通过 Windows Management Instrumentation（WMI）请求针对拒绝服务（DoS）攻击提供缓解措施。

## 3.9.1 作业的限制

我们可以为作业指定如下这些与 CPU、内存以及 I/O 有关的限制。

(1) 活动进程最大数量。限制了作业中可同时包含的进程数量。如果达到该限制，将无法继续创建分配给该作业的进程。
（2）作业范围内的用户模式 CPU 时间限制。限制了作业中进程（包括曾运行但已退出的进程）可使用的用户模式 CPU 时间最大值。一旦达到该限制，默认情况下作业中的所有进程将被终止并返回错误代码，该作业中无法继续创建新进程（除非该限制被重置）。作业对象是有信号的，因此此时任何等待该作业的线程都将被释放。若要更改这一默认行为，可调用 SetInformationJobObject 设置 JOBOBJECT\_END\_OF\_JOB\_TIME\_INFORMATION 结构的 EndOfJobTimeAction 成员，为其传递 JobObjectEndOfJobTimeInformation 信息类，并请求通过作业的完成端口发送通知。

(3) 每个进程的用户模式 CPU 时间限制。可以限制作业中的每个进程总共最多只能使用固定数量的用户模式 CPU 时间。当达到该限制后，进程将被终止（没有进行清理的机会）。

（4）作业的处理器相关性。可以为作业中的每个进程设置处理器相关性掩码。（单个线程可以将自己的相关性调整为作业相关性的任何子集，但进程无法调整自己的进程相关性设置。）

(5) 作业组的相关性。用于设置作业中进程可分配到的组列表。随后, 相关性的任何变化都将受到该限制所决定的组选择方式的影响。该限制也被视为作业处理器相关性限制 (老版本) 的一种可以感知组的新版本, 可用于取代老版本的限制。

（6）作业进程优先级类。可为作业中的每个进程设置优先级类。线程无法增加自己相对于该类的优先级（通常是可以的）。增加线程优先级的企图会被忽略。（调用 SetThreadPriority 时不返回错误信息，但优先级无法提高。）

(7) 默认工作集的最小值和最大值。定义了作业中每个进程的工作集最小值和最大值。（该设置无法用于整个作业范围，每个进程都有自己的工作集最小值和最大值。）

（8）进程和作业已提交虚拟内存的限制。定义了一个进程或整个作业可提交的虚拟地

址空间数量最大值。

（9）CPU 速率控制。定义了在被强制限制（throttling）前，作业可以使用的 CPU 时间数量最大值。该控制也被用于第 4 章介绍的调度组。
（10）网络带宽速率控制。定义了在进行限制前，整个作业可使用的出站带宽最大值。为了实现 QoS，还可借此为作业所发送的每个网络数据包设置区分服务代码点（Differentiated Services Code Point，DSCP）标志，但只能按照层次结构为整个作业设置，并且会影响到该作业及其全部子作业。
（11）磁盘 I/O 带宽速率控制。与网络带宽速率控制类似，但影响的是磁盘 I/O，可用于控制带宽本身，或每秒执行的 I/O 操作数量（Input/Output Operations Per Second, IOPS）。可针对系统中的特定磁盘卷或全部卷进行设置。

对于上述很多限制, 作业的所有者可以设定指定的阈值, 借此在到达阈值后发送通知 (或者如果没有注册通知的话, 则会直接终止该作业)。此外还可通过速率控制实现一定的容差范围和容差区间, 例如每 5min 里, 允许一个进程的网络带宽用量超限 20% 并最多持续 10s。这样的通知是通过将相应的消息在作业 I/O 完成端口上排队实现的, 详见 Windows SDK 文档。

最后，我们还可以通过作业对进程施加用户界面方面的限制。例如禁止作业中的进程打开指向该作业之外其他线程所拥有的窗口句柄，禁止读取或写入剪贴板，禁止通过Windows的SystemParametersInfo函数更改各种用户界面系统参数等。此类用户接口方面的限制是由Windows子系统GDI/USER驱动程序Win32k.sys管理的，并通过注册到进程管理器中一个特殊的调出——“作业调出”来强制实现。通过调用UserHandleGrantAccess函数，即可允许作业中的所有进程访问特定的用户句柄（例如窗口句柄），但该函数仅限目标作业之外的其他进程调用（显而易见）。

## 3.9.2 使用作业

我们可以用 CreateJobObject API 创建作业对象。刚创建好的作业不包含任何进程。若要将进程加入某个作业，需要调用 AssignProcessToJobObject，通过多次调用即可将多个进程加入同一个作业，或将同一个进程加入多个作业。后一种情况可以创建出嵌套的作业，详见 3.9.3 节。将进程加入作业的另一种方法是使用本章前文介绍过的进程创建属性 PS\_CP\_JOB\_LIST 手动指定到作业对象的句柄。我们可以指定到作业对象的一个或多个句柄，进而实现连接。

对于作业来说，最有趣的 API 是 SetInformationJobObject，该 API 可用于设置前文提到的多种限制和设置，并可借此包含供诸如容器（silo）、DAM 或 Windows UWP 应用程序等机制使用的内部信息类。这些值可使用 QueryInformationJobObject 重新读回，进而让相关方了解有关该作业的各种限制。为了让调用方精确了解到底违反了哪些限制，还有必要调用所设置的限制通知（见 3.9.1 节）。另一个较为有用的函数是 TerminateJobObject，它可以终止作业中的所有进程（等同于对每个进程调用了 TerminateProcess）。

## 3.9.3 嵌套的作业

直到 Windows 7 和 Windows Server 2008 R2 版本，一个进程都只能关联到一个作业，这也削弱了作业机制本身的实用性，因为某些情况下一个应用程序不可能提前知道自己所需管理的某个进程是否恰好位于某个作业中。从 Windows 8 和 Windows Server 2012 开始，一个进程可以关联给多个作业，进而让作业产生层次结构。

子作业包含父作业的进程子集。一旦一个进程被添加至多个作业中，系统便会尽可能尝试着产生层次结构。这方面目前有一个限制:如果有任何一个作业被设置有任何 UI 方面的限制（SetInformationJobObject 配合 JobObjectBasicUIRestrictions 参数），那么就无法用这样的作业产生层次结构。

子作业的作业限制，在宽容度方面不能超过其父作业的限制，但可比父作业的限制更严格。举例来说，如果某个父作业设置了内存限制为 100MB，那么任何子作业都无法设置更大的内存限制（这种请求会直接失败）。然而此时子作业可为自己的进程（及其任何子作业）设置更严格的限制，如 80MB。任何以该作业 I/O 完成端口为目标的通知都将发送给该作业，及其全部的祖先作业。（如果只需要向祖先作业发送通知，则该作业本身可以不具备 I/O 完成端口。）

对父作业进行的资源记账也会包含由其直接管理的进程, 以及子作业中的所有进程使用的资源。当作业被终止（TerminateJobObject）后, 该作业及其子作业中的所有进程均

会被终止，并且此时会按照层次结构从最底层的子作业开始终止。由一个作业层次结构管理的4个进程如图3-24所示。

若要创建这样的层次结构，可从根作业开始逐级添加进程。为此，可执行以下操作创建层次结构。

![](images/page_165_image_8.webp)

<details>
<summary>text_image</summary>

作业1
P4
作业3
P2
作业2
P1
P3
</details>

图 3-24 由一个作业层次结构管理的 4 个进程

（1）将进程 P1 添加至作业 1。
（2）将进程 P1 添加至作业 2，这将创建第一个嵌套。

(3) 将进程 P2 添加至作业 1。

（4）将进程 P2 添加至作业 3，这将创建第二个嵌套。

(5) 将进程 P3 添加至作业 2。

(6) 将进程 P4 添加至作业 1。

## 实验:查看作业对象

我们可以使用性能监视器工具查看命名作业对象。（具体需要查看 Job Object 和 Job Object Details 这两个类别。）若要查看未命名的作业对象，则需要使用内核模式调试器的!job 或 dt nt!\_ejob 命令。

要查看某个进程是否与作业相关联，可以使用内核模式调试器!process 命令或 Process Explorer 工具。请使用如下步骤创建并查看未命名的作业对象。

（1）在命令提示符中使用 runas 命令创建一个命令提示符（Cmd.exe）运行进程，例如可输入 runas /user:&lt;domain&gt;\&lt;username&gt; cmd。
(2) 随后需要输入密码。输入密码后会打开一个新的命令提示符窗口。执行 runas 命令的 Windows 服务会创建一个包含所有进程的未命名作业（这样才可以在注销时终止所有进程）。

(3) 运行 Process Explorer, 打开 Options 菜单, 选择 Configure Colors, 选中 Jobs 项。请留意 Cmd.exe 进程及其子进程 ConHost.exe 都被作为作业的一部分高亮显示了, 如图 3-25 所示。
(4) 双击 Cmd.exe 或 ConHost.exe 进程打开其属性窗口。随后打开 Job 选项卡即可看到该进程所属作业的信息，如图 3-26 所示。

![](images/page_166_image_5.webp)

<details>
<summary>text_image</summary>

Process Explorer - Systematic management software (MIDDLEFAST.pptv)
File Options View Process Find Users Help
Process PID CPU Working Set Description Private Bytes Company Name S.
Tasking zone 12460 0.11 37.253 K Task Manager 17.556 K Microsoft Corporation
CPU Usage: 12.31% Commit Charge: 50.50% Processes: 167 Physical Usage: 51.08%
</details>

图 3-25 Cmd.exe 进程及其子进程 ConHost.exe

![](images/page_166_image_7.webp)

<details>
<summary>text_image</summary>

cmd.exe 901 Properties
Image	Performance	Performance Graph	Disk and Network
GPU Graph	Threads	TCP/IP	Security	Environment	Job	Signs
Job Name:
<Unnamed Job>
Processes in Job
Process	PID
conhost.exe	1613S
<
Job Limits:
Limit	Value
</details>

图 3-26 该进程所属作业的信息

（5）通过命令提示符运行 Notepad.exe。

(6) 打开 Notepad 进程并查看其 Job 选项卡。可以看到 Notepad 也在同一个作业中运行, 这是因为 cmd.exe 并未使用 CREATE\_BREAKAWAY\_FROM\_JOB 创建标志。对于嵌套的作业, Job 选项卡会显示该进程所属直接作业中的进程信息, 以及所有子作业中的进程信息。
(7) 在运行中的系统中直接运行内核模式调试器并输入!process 命令查找 notepad.exe, 可以看到如下基本信息。

```txt
lkd> !process 0 1 notepad.exe
PROCESS ffffe001eacf2080
    SessionId: 1  Cid: 3078     Peb: 7f4113b000   ParentCid: 05dc
    DirBase: 4878b3000   ObjectTable: fffffc0015b89fd80   HandleCount: 188.
    Image: notepad.exe
    ...
    BasePriority                          8
    CommitCharge                          671
    Job                           ffffe00189aec460
```

(8) 请留意该作业的指针是非零的。若要查看该作业的摘要信息，可输入!job 调试器命令。

```yaml
lkd> !job ffffe00189aec460
Job at ffffe00189aec460
  Basic Accounting Information
    TotalUserTime:                  0x0
    TotalKernelTime:               0x0
    TotalCycleTime:                0x0
    ThisPeriodTotalUserTime:   0x0
    ThisPeriodTotalKernelTime: 0x0
    TotalPageFaultCount:           0x0
    TotalProcesses:                   0x3
    ActiveProcesses:              0x3
    FreezeCount:                    0
    BackgroundCount:                0
    TotalTerminatedProcesses:  0x0
```

```txt
PeakJobMemoryUsed:      0x10db
PeakProcessMemoryUsed: 0xa56
Job Flags
Limit Information (LimitFlags: 0x0)
Limit Information (EffectiveLimitFlags: 0x0)
```

(9) 注意, ActiveProcesses 成员被设置为 3 (cmd.exe、conhost.exe 和 notepad.exe)。我们可以在!job 命令后使用标志 2 查看该作业包含的进程列表。

```txt
lkd> !job ffffe00189aec460 2
...
Processes assigned to this job:
    PROCESS ffff8188d84dd780
        SessionId: 1 Cid: 5720 Peb: 43bedb6000 ParentCid: 13cc
        DirBase: 707466000 ObjectTable: ffffbe0dc4e3a040 HandleCount:
<Data Not Accessible>
        Image: cmd.exe

    PROCESS ffff8188ea077540
        SessionId: 1 Cid: 30ec Peb: dd7f17c000 ParentCid: 5720
        DirBase: 75a183000 ObjectTable: ffffbe0dafb79040 HandleCount:
<Data Not Accessible>
        Image: conhost.exe

    PROCESS ffffe001eacf2080
        SessionId: 1 Cid: 3078 Peb: 7f4113b000 ParentCid: 05dc
DirBase: 4878b3000 ObjectTable: ffffc0015b89fd80 HandleCount: 188.
Image: notepad.exe
```

(10) 还可以使用 dt 命令显示作业对象并查看有关该作业的其他字段, 例如其成员级别, 对于嵌套作业, 还可查看该作业与其他作业的关系 (父作业、兄作业和根作业)。

```asm
1kd> dt nt!_ejob ffffe00189aec460
    +0x000 Event          : _KEVENT
    +0x018 JobLinks         : _LIST_ENTRY [ 0xfffffe001'8d93e548 -
0xfffffe001'df30f8d8 ]
    +0x028 ProcessListHead     : _LIST_ENTRY [ 0xfffffe001'8c4924f0 -
0xfffffe001'eacf24f0 ]
    +0x038 JobLock         : _ERESOURCE
    +0x0a0 TotalUserTime      : _LARGE_INTEGER 0x0
    +0x0a8 TotalKernelTime   : _LARGE_INTEGER 0x2625a
    +0x0b0 TotalCycleTime     : _LARGE_INTEGER 0xc9e03d
    ...
    +0x0d4 TotalProcesses     : 4
    +0x0d8 ActiveProcesses     : 3
    +0x0dc TotalTerminatedProcesses : 0
...
    +0x428 ParentJob         : (null)
    +0x430 RootJob             : 0xfffffe001'89aec460 _EJOB
...
    +0x518 EnergyValues       : 0xfffffe001'89aec988 _PROCESS_ENERGY_VALUES
    +0x520 SharedCommitCharge : 0x5e8
```

## 3.9.4 Windows 容器 (Server Silo)

无处不在又价格低廉的云计算技术的崛起催生了一场重大的互联网革命。时至今日，为在线服务或后端服务器开发移动应用的过程已经大幅简化，甚至在很多云提供商的服务中，点几个按钮就能实现。但随着云供应商之间竞争的加剧，以及在不同云平台之间迁移、从云平台迁移到数据中心，或从数据中心迁移到高端个人服务器等需求的日益增加，后端的便携性愈加重要。目前的后端不仅要能按需部署并转移，并且成本方面也必须要能比在虚拟机中运行的做法进一步降低。

为了迎合此类需求，逐渐产生了诸如 Docker 这样的技术。从本质上来看，这样的技术可以让我们将“装箱的应用程序”部署到不同的 Linux 发行版中，但完全不需要考虑复杂的本地安装或虚拟机相对较高的资源消耗等问题。这种技术最初仅支持 Linux，但微软已经通过年度更新让 Windows 10 能够支持 Docker。目前该技术支持两种模式。

（1）将应用程序部署到较重但完全隔离的 Hyper-V 容器中，可同时支持客户端和服务器场景。
（2）将应用程序部署到较轻、可实现操作系统隔离的服务器 Silo 内，但由于许可，该模式目前仅支持服务器场景。

本节将详细介绍第二种技术。这种技术对操作系统的支持能力已经产生了非常重大的变化。注意，如前所述，客户端系统创建这种服务器 Silo 的能力依然存在，但目前被禁用了。与使用真正的虚拟化环境的 Hyper-V 容器不同，服务器 Silo 在相同内核和驱动程序的基础上提供了所有用户模式组件的第二个“实例”。以一定的安全性为代价，这种做法可以提供更轻巧的容器环境。

## 1. 作业对象和 Silo

创建 Silo 的能力主要与 SetJobObjectInformation API 中一系列未文档化的子类有关。换句话说，Silo 其实是一种超级作业（super-job），除了前文介绍过的规则和能力外，还有一些额外的其他规则与能力。实际上，作业对象可用于实现我们介绍过的隔离和资源管理能力，并可用于创建 Silo。此类作业被系统称为混合作业（hybrid job）。

在实践中，作业对象实际上可承载应用程序 Silo（目前被用于实现将在卷 2 第 9 章介绍的 Desktop Bridge）和服务器 Silo 这两类 Silo，而对 Docker 容器的支持就是通过服务器 Silo 实现的。

## 2. Silo 的隔离

服务器 Silo 的第一个基本要素是必须具备自定义的对象管理器根目录（\）。（对象管理器的相关内容见卷 2 第 8 章。）虽然我们尚未介绍过该机制，但目前完全可以说，所有对应用程序可见的命名对象（例如文件、注册表键、事件、互斥体、RPC 端口等）都承载于根命名空间中，借此应用程序就可以创建、定位，并在相互之间共享这些对象。

服务器 Silo 有自己的根，这意味着对任何命名对象的访问均可加以控制。这是通过下列 3 种方式之一实现的。

（1）创建现有对象的新副本，借此供 Silo 内部进行替代访问。
（2）创建到现有对象的符号链接，借此提供直接访问。

(3) 创建仅在 Silo 内部存在的全新对象，例如可供容器化的应用程序使用的对象。

随后，这些基本能力与（Docker 所用的）Virtual Machine Compute（Vmcompute）服务相结合，并与其他组件相互交互，就提供了完整隔离的下列层。

（1）称为基准 OS 的基准 Windows 映像（Windows Image，WIM）文件。提供了操作系统的单独副本。目前微软提供了 Server Core 映像以及 Nano Server 映像。
（2）主机 OS 的 Ntdll.dll 库。用于覆盖基准 OS 映像中的对应内容。这样的做法源自前文提到的情况:服务器 Silo 需要使用相同的主机内核和驱动程序，但因为要由 Ntdll.dll 处理系统调用，所以这个用户模式的组件必须从主机操作系统中实现复用。
（3）由 Wcifs.sys 筛选器驱动程序提供的沙盒虚拟文件系统。借此，容器对文件系统进行的临时改动才不会影响到底层的 NTFS 驱动器，并可在容器关闭后将改动彻底清除。
（4）由 VReg 内核组件提供的沙盒虚拟注册表。借此提供临时使用的注册表根键（以及额外的一个命名空间层隔离，因为对象管理器根命名空间只能隔离注册表根，无法隔离注册表根键本身）。
（5）会话管理器（Smss.exe）。可以用它创建额外的服务会话或控制台会话，这是为了支持容器所需的全新能力。该机制对 SMSS 进行了扩展，使其不仅可以处理额外的用户会话，还可以处理每个已启动容器所需的会话。

此类容器和相关组件的架构如图 3-27 所示。

![](images/page_169_image_11.webp)

<details>
<summary>flowchart</summary>

This diagram illustrates the architecture and data flow of a Windows system, showing interactions between components like master management, server services, hardware systems (WICM), and virtual memory interfaces.
</details>

图 3-27 容器和相关组件的架构

## 3. Silo 的隔离边界

上述组件提供了用户模式的隔离环境。然而因为使用了主机中的 Ntdll.dll 组件，需要与主机内核与驱动程序通信，所以还必须创建额外的隔离边界，借此由内核提供给不同的 Silo。因此每个服务器 Silo 还包含下列这些相互隔离的内容。

（1）微共享（micro shared）的用户数据（符号中的 SILO\_USER\_SHARED\_DATA）。包含自定义系统路径、会话 ID、前台 PID 以及产品类型/套件。这些均为原始 KUSER\_SHARED\_DATA 的组成要素，但无法从主机提供，因为主机提供的此类信息引用了与主机 OS 映像有关的信息，而非与基准 OS 有关的信息，所以需要单独提供。在查找此类数据时，各种组件与 API 通过修改将能读取 Silo 共享的数据，而非用户共享的数据。注意，原始 KUSER\_SHARED\_DATA 依然存在于原地址中，并借此呈现了主机的相关细节信息，而主机状态也可通过这种方式“泄露”到容器状态中。

（2）对象目录根命名空间。具备自己专用的\SystemRoot符号链接、\Device目录（所有用户模式组件正是通过这种方式间接访问设备驱动程序的）、设备地图以及DOS设备映射（举例来说，用户模式应用程序正是通过这种方式访问网络映射驱动器的）、\Sessions目录等。

(3) API 集映射。基于基准 OS WIM 的 API 集架构，而非主机 OS 文件系统中所存储的架构。加载程序会使用 API 集映射来判断是否需要，以及需要使用哪个 DLL 来实现某些函数。但不同 SKU 中的这些信息可能有所差异，因此应用程序必须通过基准 OS 的 SKU，而非主机的 SKU 来做此判断。

（4）登录会话。主要与 SYSTEM 和 Anonymous 本地唯一 ID（Local Unigue ID, LUID），以及用于在 Silo 中描述用户的虚拟服务账户的 LUID 有关。从本质上来说，这代表了将要在 Smss 所创建的容器服务会话中运行的服务和应用程序所用的令牌。有关 LUID 和登录会话的详细信息请参阅本书第 7 章。

（5）ETW 跟踪和日志记录上下文。主要用于将 ETW 操作隔离在 Silo 内部，确保不会在容器或主机 OS 本身之间暴露或泄露状态信息（有关 ETW 的详情请参阅卷 2 第 9 章）。

## 4. Silo 的上下文

虽然主机操作系统内核本身提供了隔离边界，但内核中的其他组件以及驱动程序（包括第三方驱动程序）依然可以使用 PsCreateSiloContext API 设置与 Silo 有关的自定义数据，或将现有对象与 Silo 关联，借此为 Silo 添加上下文数据。每个此类 Silo 上下文会使用一种 Silo 插槽索引（slot index），并将其插入所有运行中的，以及随后创建的服务器 Silo 中，借此存储到上下文的指针中。系统本身提供了 32 个内置的系统级存储插槽索引，外加 256 个扩展插槽，借此可实现更大的扩展性。

在创建每个服务器 Silo 时，Silo 会收到自己的 Silo 本地存储（Silo-local Storage，SLS）数组，这有些类似于线程所具有的线程本地存储（TLS）。在这个数组中，会有不同项对应于已分配的、用于存储 Silo 上下文的插槽索引。对于相同的插槽索引，每个 Silo 会有不同指针，但索引中始终存储了相同的上下文。（例如驱动程序 “Foo” 拥有所有 Silo 的索引 5，可以用它来存储每个 Silo 的不同指针/上下文）。某些情况下，诸如对象管理器、安全引用监视器（SRM）和配置管理器等内置内核组件会使用一些此类插槽，而其他插槽主要会被内置驱动程序（如 WinSock 的辅助功能驱动程序 Afd.sys）所使用。

与处理服务器 Silo 共享的用户数据时的做法类似，各种组件和 API 通过更新已经可以通过从相关 Silo 的上下文，而非原本使用的全局内核变量来获取数据，借此访问所需数据。例如，因为每个容器都承载了自己的 Lsass.exe 进程，并且内核的 SRM 需要拥有到 Lsass.exe 进程的句柄（有关 Lsass 和 SRM 的详细内容参见第 7 章），所以已经无法继续使用全局变量中包含的单一实例（singleton）。因此现在可由 SRM 查询活跃服务器 Silo 的 Silo 上下文来访问句柄，进而从返回的数据结构中得到变量。

而这就引出了几个有趣的问题。主机操作系统本身所运行的 Lsass.exe 会怎样？SRM该如何访问句柄？毕竟这一组进程和会话（即会话 0 本身）并没有对应的服务器 Silo。为了解决这个问题，内核开始实现一个根主机 Silo。换句话说，主机本身也被认定为是 Silo 的一部分！但这并不是真正意义上的 Silo，而是为了可以对当前运行的 Silo（哪怕当前没有运行 Silo）正确查询上下文所使用的一种小技巧。这是通过存储一种名为 PspHostSiloGlobals 的全局内核变量实现的，该变量有自己的插槽本地存储数组，以及被内置内核组件使用的其他 Silo 上下文。当使用 NULL 指针调用不同 Silo API 时，这个 “NULL” 会被视作 “无 Silo”，即使用主机 Silo。

## 实验:转储主机 Silo 的 SRM Silo 上下文

如上所述，尽管 Windows 10 系统可能并未承载任何服务器 Silo，甚至可能是单纯的客户端操作系统，但它依然具备主机 Silo，其中包含了被内核使用的，可感知 Silo 隔离的上下文。Windows 调试器提供的!silo 扩展可配合-g Host 参数，使用!silo -g Host 这样的命令获得类似下列的输出结果。

```txt
lkd> !silo -g Host
Server silo globals fffff801b73bc580:
Default Error Port: fffffb30f25b48080
ServiceSessionId : 0
Root Directory : 00007fff00000000 ''
State : Running
```

在输出结果中，到全局 Silo 的指针应该会包含超级链接，单击即可看到类似下列命令执行和输出结果。

```ocaml
lkd> dx -r1 (*((nt!_ESERVERSILO_GLOBALS *)0xfffff801b73bc580))
(*((nt!_ESERVERSILO_GLOBALS *)0xfffff801b73bc580)) [Type: _
ESERVERSILO_GLOBALS]
    [+0x000] ObSiloState     [Type: _OBP_SILODRIVERSTATE]
    [+0x2e0] SeSiloState     [Type: _SEP_SILOSTATE]
    [+0x310] SeRmSiloState  [Type: _SEP_RM_LSA_CONNECTION_STATE]
    [+0x360] CmSiloState      : 0xffffc308870931b0 [Type: _CMP_SILO_CONTEXT *]
    [+0x368] EtwSiloState      : 0xffffb30f236c4000 [Type: _ETW_SILODRIVERSTATE *]
```

随后单击 SeRmSiloState 字段，展开后可以显示大量信息，以及到 Lsass.exe 进程的指针。

```txt
lkd> dx -r1 ((ntkrnlmp!_SEP_RM_LSA_CONNECTION_STATE *)0xfffff801b73bc890)
((ntkrnlmp!_SEP_RM_LSA_CONNECTION_STATE *)0xfffff801b73bc890) :
0xfffff801b73bc890 [Type: _SEP_RM_LSA_CONNECTION_STATE *]
    [+0x000] LsaProcessHandle : 0xffffffff80000870 [Type: void *]
    [+0x008] LsaCommandPortHandle : 0xffffffff8000087c [Type: void *]
    [+0x010] SepRmThreadHandle : 0x0 [Type: void *]
    [+0x018] RmCommandPortHandle : 0xffffffff80000874 [Type: void *]
```

## 5. Silo 监视器

如果内核驱动程序有能力添加自己的 Silo 上下文，那么它最开始又该如何知道哪些 Silo 正在执行，并且在启动容器之后又创建了哪些新的 Silo？这是通过 Silo 监视器实现的，Silo 监视器提供的一组 API 可以接收通知信息，进而了解什么时候创建或终止了服务器 Silo（PsRegisterSiloMonitor、PsStartSiloMonitor、PsUnregisterSiloMonitor），以及有哪些已经存在的 Silo。随后，每个 Silo 监视器可以调用 PsGetSiloMonitorContextSlot 获取自己的插槽索引，并按需将其与 PsInsertSiloContext、PsReplaceSiloContext 和 PsRemoveSiloContext 函数配合使用。借助 PsAllocSiloContextSlot 还可分配更多插槽，但只有当某个组件由于某些情况需要存储两个上下文时才有必要这样做。另外，驱动程序也可以借助 PsInsertPermanentSiloContext 或 PsMakeSiloContextPermanent API 来使用“永久”的 Silo 上下文，但并不进行引用计数，也不会与服务器 Silo 的寿命或所获得的 Silo 上下文数量绑定。一旦被插入，即可使用 PsGetSiloContext 或 PsGetPermanentSiloContext 获取此类 Silo 上下文。

## 实验:Silo 监视器和上下文

为了解 Silo 监视器的使用方式以及 Silo 上下文的存储方式，我们可以通过使用 WinSock 的辅助功能驱动程序（Afd.sys）及其监视器为例一起来看看。首先转储代表监视器的数据结构。然而，由于未包含在符号文件中，我们只能阅读原始数据。

```csv
lkd> dps poi(afd!AfdPodMonitor)
fffffe387'a79fc120 ffffe387'a7d760c0
fffffe387'a79fc128 ffffe387'a7b54b60
fffffe387'a79fc130 00000009'00000101
fffffe387'a79fc138 fffff807'be4b5b10 afd!AfdPodSiloCreateCallback
fffffe387'a79fc140 fffff807'be4bee40 afd!AfdPodSiloTerminateCallback
```

随后从主机 Silo 获取插槽（本例中为 “9”）。Silo 会将自己的 SLS 存储在一个名为 Storage 的字段中，其中包含了数据结构（插槽项）数组，每个数组保存为一个指针以及一些标志。将索引号乘以 2 获得正确插槽项的偏移量，随后访问第二个字段（+1）获取到上下文指针的指针。

```txt
lkd> r? @\$t0 = (nt!_ESERVERSILO_GLOBALS*)@@masm(nt!PspHostSiloGlobals)
lkd> ?? ((void***)@\$t0->Storage)[9 * 2 + 1]
void ** 0xffff988f'ab815941
```

注意, 永久标志(0x2)在指针中进行了 OR 运算, 使其被屏蔽, 随后可以使用!object 扩展来确认这确实是真正的 Silo 上下文。

```txt
1kd> !object (0xffff988f'ab815941 & -2)
Object: ffff988fab815940 Type: (ffff988faaac9f20) PsSiloContextNonPaged
```

## 6. 服务器 Silo 的创建

在创建服务器 Silo 时，首先会使用一个作业对象，因为如前所述，Silo 是作业对象的一个功能。这是通过标准的 CreateJobObject API 实现的，通过年度更新所进行的更改，该 API 可以关联作业 ID，即 JID。JID 与进程和线程的 ID（PID 和 TID）来自同一个“数据池”，即客户端 ID（Client ID，CID）表。因此 JID 不仅在作业间可确保唯一性，还能保证与其他进程和线程 ID 的唯一性。此外还会自动创建容器 GUID。

随后将使用 SetInformationJobObject API 创建 Silo 信息类。借此即可在代表该作业的 EJOB 执行体对象内部设置 Siloflag，并分配之前我们在 EJOB 的 Storage 成员中看到的 SLS插槽数组。至此我们就有了一个应用程序 Silo。

随后将使用另一个信息类创建根对象目录命名空间并调用至 SetInformationJobObject。这个新类需要具备 Trusted Computing Base (TCB) 特权。由于 Silo 通常只能由 Vmcompute 服务创建，因此这确保了虚拟对象命名空间不会被恶意地用于让应用程序产生混淆并造成潜在破坏。当该命名空间创建完成后，对象管理器会在真正的主机根（\）下创建或打开一个新的 Silo 目录，并附加 JID 进而创建新的虚拟根（如\Silos\148\）。随后还会创建 KernelObjects、ObjectTypes、GLOBALROOT 和 DosDevices 对象。接着会将该根存储为 Silo 上下文，并使用 PsObjectDirectorySiloContextSlot 中定义的任何插槽索引，该索引是由对象管理器在启动时分配的。

接下来需要将该 Silo 转换为服务器 Silo，这是通过再次调用 SetInformationJobObject 并使用另一个信息类实现的。随后会运行内核中的 PspConvertSiloToServerSilo 函数，初始化我们之前通过实验使用!silo 命令转储 PspHostSiloGlobals 时看到的 ESERVERSILO\_GLOBALS 结构。借此将初始化 Silo 的共享用户数据、API 集映射、SystemRoot 以及各种 Silo 上下文，例如 SRM 用于识别 Lsass.exe 进程的上下文。进行这个转换的同时，Silo 监视器将完成注册操作并开始回调，进而准备好接收通知，这一过程也可能添加自己的 Silo 上下文数据。

最后一步，需要“启动”这个服务器 Silo，为此需要为它初始化一个新的服务会话。这个会话可以看作该服务器 Silo 的会话 0。这是通过向 Smss SmApiPort 发送 ALPC 消息实现的，消息中包含了到 Vmcompute 所创建作业对象的句柄，当然该对象现在已经成为一个服务器 Silo 作业对象。和创建真正的用户会话时类似，Smss 会为自己创建一个克隆的副本，不过这次会在创建时将副本关联给作业对象。借此即可将新的 Smss 副本附加给服务器 Silo 内所有容器化的元素。Smss 会认为这就是会话 0，并开始承担自己的本职工作，例如启动 Csrss.exe、Wininit.exe、Lsass.exe 等。“启动”过程将照常进行，先启动 Wininit.exe，随后启动服务控制管理器（Services.exe），接着启动所有自动启动的服务，以此类推。随后就可以通过服务器 Silo 执行新应用程序了，应用程序将使用与虚拟服务账户 LUID 关联的下个登录会话来运行，详见前文介绍。

## 7. 辅助功能

你可能已经注意到了，截至目前的简短介绍还不足以涵盖实际成功“启动”的完整过程。例如，在初始化的过程中，需要创建命名管道ntsvcs，因而这需要与\Device\NamedPipe通信，或者需要让Services.exe能够看到\Silos\JID\Device\NamedPipe。但根本不存在这样的设备对象！

因此, 为了让设备驱动程序能够正常访问, 驱动程序还必须了解并注册自己的 Silo 监视器, 随后使用通知创建自己的每 Silo 设备对象。内核提供的 API——PsAttachSiloToCurrentThread (以及对应的 PsDetachSiloFromCurrentThread) 可以暂时设置 Silo 的 ETHREAD 对象字段传入作业对象。但这会导致所有访问, 包括对象管理器的访问, 都被视作来自 Silo 本身。例如命名管道驱动程序可以使用这种功能在\Device 命名空间下创建 NamedPipe 对象, 但实际上会被包含在\Silos\JID\中。

另一个问题在于，如果启动的应用程序实际上是一种“服务”会话，那么又该如何与之交互并处理输入和输出？首先有一个很重要的问题，Windows 容器中启动的应用程序不能也无法提供 GUI，并且不能通过远程桌面（Remote Desktop，RDP）来访问容器。因此只能执行命令行应用程序。但这类应用程序通常也需要“交互式”会话。这又是如何做到的？秘密在于 CExecSvc.exe 这个特殊的主机进程，它实现了容器执行服务。该服务可以使用命名管道与主机中运行的 Docker 和 Vmcompute 服务通信，并用于在会话中启动真正的容器化应用程序。它还可以模拟通常由 Conhost.exe 提供的控制台功能，通过管道的方式将输入和输出传递至一开始在主机上执行 Dock 命令时所用命令提示符（或 PowerShell）窗口的命名管道。我们在使用诸如 dockercp 等命令跨越容器传输文件时也用到了这个服务。

## 8. 容器模板

在创建 Silo 时，就算已经考虑到驱动程序可能创建的所有设备对象，内核以及其他组件依然可能创建数不胜数的其他对象，会话 0 中运行的服务需要能与其通信，反之亦然。在用户模式下，并不存在能够满足组件这种需求的 Silo 监视器系统，而迫使每个驱动程序创建特殊的设备对象来代表每个 Silo，这种做法意义不大。

如果某个 Silo 需要通过声卡来播放声音，此时并不需要用不同的设备对象来代表每个其他 Silo 以及主机自己可以使用的声卡。只有在某些情况下这样做才是有必要的，例如在需要对每个 Silo 对象进行音频隔离时。AFD 也是类似的例子，虽然它使用了 Silo 监视器，但其目的在于确定承载 DNS 客户端的用户模式服务，进而为内核模式 DNS 请求提供服务，这也是为了实现每个 Silo 隔离，而非为了创建独立的\Silos\JID\Device\Afd 对象，因为系统中只有一个网络/Winsock 栈。

除了驱动程序和对象，注册表同样包含大量全局信息，必须能跨 Silo 可见和存在，并在此基础上由 VReg 组件实现所需的沙盒隔离。

为了支持这些需求，你可使用一种特殊容器模板文件来定义 Silo 命名空间、注册表和文件系统。在通过添加/删除 Windows 功能对话框启用 Windows 容器功能后，该文件将默认保存在 %SystemRoot%\System32\Containers\wsc.def 目录下。该文件描述了对象管理器、注册表命名空间以及相关规则，并可按需定义到主机上真实对象的符号链接。此外该文件还描述了要使用的作业对象、卷挂载点和网络隔离策略。理论上，Windows 操作系统未来对 Silo 对象的使用还可支持通过不同模板文件提供其他类型的容器化环境。下列例子展示了启用容器功能的系统中的 wsc.def 文件摘要片段。

```xml
<!-- This is a silo definition file for cmdserver.exe -->
<container>
    <namespace>
        <ob shadow="false">
            <symlink name="FileSystem" path="\FileSystem" scope="Global" />
            <symlink name="PdcPort" path="\PdcPort" scope="Global" />
            <symlink name="SeRmCommandPort" path="\SeRmCommandPort" scope="Global" />
            <symlink name="Registry" path="\Registry" scope="Global" />
            <symlink name="Driver" path="\Driver" scope="Global" />
            <objdir name="BaseNamedObjects" clonesd="\BaseNamedObjects" shadow="false"/>
            <objdir name="GLOBAL??" clonesd="\GLOBAL??" shadow="false">
                <!-- Needed to map directories from the host -->
                <symlink name="ContainerMappedDirectories" path="\ContainerMappedDirectories" scope="Local" />
```

```txt
<!-- Valid links to \Device -->
        <symlink name="WMIDataDevice" path="\Device\WMIDataDevice" scope=
"Local"/>
        <symlink name="UNC" path="\Device\Mup" scope="Local" />
    ...
    </objdir>
    <objdir name="Device" clonesd="\Device" shadow="false">
        <symlink name="Afd" path="\Device\Afd" scope="Global" />
        <symlink name="ahcache" path="\Device\ahcache" scope="Global" />
        <symlink name="CNG" path="\Device\CNG" scope="Global" />
        <symlink name="ConDrv" path="\Device\ConDrv" scope="Global" />
    ...
    <registry>
        <load
            key="\$SiloHivesRoot\$\Silo\$TopLayerName\$Software_Base"
            path="\$TopLayerPath\$\Hives\Software_Base"
            ReadOnly="true"
            />
        ...
        <mkkey
            name="ControlSet001"
            clonesd="\REGISTRY\Machine\SYSTEM\ControlSet001"
            />
            <mkkey
            name="ControlSet001\Control"
            clonesd="\REGISTRY\Machine\SYSTEM\ControlSet001\Control"
            />
```

## 3.10 小结

本章介绍了进程结构，包括创建和销毁进程的方式。我们还了解了如何使用作业将一组进程作为一个单位进行管理，以及如何使用服务器 Silo 拓展 Windows Server 对容器的支持。第 4 章将深入介绍线程，你将了解到线程的结构和运作，线程的执行调度，以及操作和使用线程的不同方式。