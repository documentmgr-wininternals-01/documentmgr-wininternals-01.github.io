# 第4章 线程

本章将介绍 Windows 中与线程和线程调度有关的数据结构与算法。首先介绍如何创建线程，随后介绍线程的内部机理和线程调度。最后，本章还将讨论线程池这个概念。

## 4.1 创建线程

在讨论用于管理线程的内部结构之前，首先来看看如何从 API 的角度创建线程，以及这一过程所涉及的步骤和参数。

用户模式下，最简单的线程创建函数是 CreateThread。该函数可以在当前进程中创建线程，并可以接受下列参数。

（1）可选的安全属性结构。决定了要附加给新建线程的安全描述符，此外还决定了是否以可继承的方式创建线程句柄（句柄的继承详见卷2第8章）。
（2）可选的栈大小。如果指定为零，将采用可执行文件文件头的默认大小。这一点将始终适用于用户模式下进程中创建的第一个线程。（线程的栈的相关内容见第5章。）
（3）一个函数指针。将充当新线程执行所需的入口点。
（4）一个可选参数。将传递给线程的函数。
（5）可选标志。可用一个标志控制该线程是否以挂起的状态（CREATE\_SUSPENDED）启动，其他标志控制了有关栈大小参数的解释（初始已提交大小或最大保留大小）。

一旦创建完成，系统会为这个新线程返回非零句柄，并且如果调用方请求，还将返回唯一的线程 ID。

CreateRemoteThread 则是一种扩展的线程创建函数。该函数可接受一个额外的参数（第一个），该参数是一种句柄，指向要将该线程创建到的目标进程。我们可以使用该函数将线程注入其他进程。这种技术的一种常见用法是供调试器强制中断被调试的进程。调试器注入该线程，即可立即调用 DebugBreak 函数产生断点。该技术的另一种常见用法是让一个进程获得其他进程的内部信息，如果该进程在目标进程的上下文中运行（例如整个地址空间都是可见的），这一点将更容易实现。这种方式将可以用在合法和恶意用途中。

为了让 CreateRemoteThread 能够正常工作，进程句柄必须已经具备执行此类操作所需的足够访问权限。作为一种极端范例，受保护进程就无法通过这种方式注入，因为所获得的到此类进程的句柄只能提供非常有限的权限。

最后还有个CreateRemoteThreadEx函数值得一提, 它是CreateThread和CreateRemoteThread的超集。其实CreateThread和CreateRemoteThread也是通过相应默认值调用CreateRemoteThreadEx实现的。CreateRemoteThreadEx额外增加了提供属性列表（类似于STARTUPINFOEX结构的角色，但在创建进程时除了STARTUPINFO还有一个额外成员）的能力。这类属性的范例包括设置理想处理器和组相关性（均在本章下文讨论）。

如果一切顺利，CreateRemoteThreadEx 最终将调用 Ntdll.dll 中的 NtCreateThreadEx。通常这会导致转换至内核模式，并继续在执行体函数 NtCreateThreadEx 中执行。在这里，会执行线程创建过程中内核模式的工作（见 4.2.2 节）。

在内核模式创建线程是通过 PsCreateSystemThread 函数（WDK 中提供了文档）实现的。对于需要在系统进程中以独立方式（即不与任何特定进程相关联）工作的驱动程序，该函数非常有用。从技术上来看，该函数可用于在任何进程中创建线程，不过这一点对驱动程序而言并不是很有用。

内核线程的退出函数并不能自动销毁线程对象。相反，驱动程序必须在线程函数中调用 PsTerminateSystemThread 才能正确地终止线程。因此该函数永远不会返回任何结果。

## 4.2 线程的内部机理

本节将讨论内核（以及某些情况下在用户模式状态中）中管理线程所用的内部结构。除非明确说明，否则可以假设本节的所有内容均同时适用于用户模式的线程和内核模式的系统线程。

## 4.2.1 数据结构

在操作系统层面上，Windows 线程可以由执行体线程对象代表。该执行体线程对象的内部封装了一个 ETHREAD 结构，该结构所包含的第一个成员便是 KTHREAD 结构。具体情况如图 4-1（ETHREAD）和图 4-2（KTHREAD）所示。ETHREAD 结构和它指向的其他结构均位于系统地址空间内。唯一的例外是线程环境块(Thread Environment Block, TEB)，它位于进程地址空间内（类似于 PEB，因为用户模式组件需要访问它）。

![](images/page_177_image_9.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["ETHREAD"] --> B["线程控制块 (TCB)"]
  A --> C["线程创建和退出时间"]
  A --> D["线程ID和父进程ID"]
  A --> E["该线程所属的进程"]
  A --> F["线程标志"]
  A --> G["访问令牌"]
  A --> H["线程起始地址"]
  A --> I["模拟信息"]
  A --> J["未处理的I/O请求"]
  A --> K["计时器信息"]
  A --> L["ALPC消息信息"]
  A --> M["线程列表项"]
  A --> N["线程锁"]
  A --> O["退出代码"]
  A --> P["能耗值 (Windows 10)"]
  A --> Q["CPU集信息 (Windows 10)"]
  B --> R["EPROCESS"]
  E --> S["令牌"]
  J --> T["IRP"]
  L --> T
  M --> U["ETHREAD"]
  N --> U
  O --> U
  P --> U
  T --> V["IRP"]
  U --> W["ETHREAD"]
```
</details>

图 4-1 执行体线程结构（ETHREAD）中的重要字段

Windows 子系统进程（Csrss）为 Windows 子系统应用程序中创建的每个线程维护了一种名为 CSR\_THREAD 的并行结构。对于已经调用了 Windows 子系统 USER 或 GDI 函数的线程，Windows 子系统的内核模式部分（Win32k.sys）还维护了一种每个线程数据结构（W32THREAD），KTHREAD 结构会指向该数据结构。

![](images/page_178_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["KTHREAD"] --> B["线程列表项"]
  B --> C["未处理的APC列表"]
  C --> D["线程正在等待的对象列表"]
  D --> E["等待块"]
  E --> F["同步信息"]
  F --> G["陷阱帧"]
  G --> H["调度信息"]
  H --> I["栈信息"]
  I --> J["父进程"]
  J --> K["Win32线程对象"]
  K --> L["冻结计数和挂起计数"]
  L --> M["系统服务表指针 (x86)"]
  M --> N["内核时间和用户时间"]
  N --> O["线程环境块 (TEB)"]
  O --> P["分发器头"]
  P --> Q["TEB"]
  R["KTHREAD"] --> S["KTHREAD"]
```
</details>

图 4-2 内核线程结构（KTHREAD）中的重要字段

![](images/page_178_image_5.webp)

注意 执行体、高级、图形相关 Win32k 线程结构由 KTHREAD 指向，而非由 ETHREAD 指向，这看起来更像是对层级关系的违反，或标准内核抽象架构的疏忽。调度器和其他底层组件并不使用该字段。

图 4-1 所示的大部分字段的含义都很明确。ETHREAD 的第一个成员是线程控制块 (Thread Control Block, TCB)，这是一种类型为 KTHREAD 的结构。随后是线程标识信息、进程标识信息（包含了到所有者进程的指针，这样才可以访问环境信息）、指针形式的安全信息（用于访问令牌并模拟信息）、与异步本地过程调用（ALPC）消息有关的字段、挂起的 I/O 请求（I/O Request Packet, IRP）、Windows 10 独有的与电源管理有关的字段（见第 6 章）以及 CPU 集。本书其他章节会详细介绍上述部分重要字段。如果希望了解 ETHREAD 结构内部构造的更多细节，可使用内核模式调试器的 dt 命令查看该结构的格式。

随后，我们进一步看看前文提到的 ETHREAD 和 KTHREAD 这两个重要的线程数据结构。KTHREAD 结构（是 ETHREAD 的 Tcb 成员）包含了 Windows 内核执行线程调度、同步和计时功能所需的信息。

## 实验:显示 ETHREAD 和 KTHREAD 结构

我们可以在内核模式调试器中使用 dt 命令显示 ETHREAD 和 KTHREAD 结构。下列输出显示了 64 位 Windows 10 系统中 ETHREAD 的格式。

```asm
1kd> dt nt!_ethread
    +0x000 Tcb          : _KTHREAD
    +0x5d8 CreateTime     : _LARGE_INTEGER
    +0x5e0 ExitTime         : _LARGE_INTEGER
...
    +0x7a0 EnergyValues   : Ptr64 _THREAD_ENERGY_VALUES
```

```diff
+0x7a8 CmCellReferences : Uint4B
+0x7b0 SelectedCpuSets  : Uint8B
+0x7b0 SelectedCpuSetsIndirect : Ptr64 Uint8B
+0x7b8 Silo           : Ptr64 _EJOB
```

我们也可以用类似命令显示 KTHREAD 的结构，或像第 3 章中的“展示 EPROCESS 结构的格式”实验那样使用 dt nt!\_ETHREAD Tcb 命令。

```csv
1kd> dt nt!_kthread
+0x000 Header : _DISPATCHER_HEADER
+0x018 SListFaultAddress : Ptr64 Void
+0x020 QuantumTarget : Uint8B
+0x028 InitialStack : Ptr64 Void
+0x030 StackLimit : Ptr64 Void
+0x038 StackBase : Ptr64 Void
+0x040 ThreadLock : Uint8B
+0x048 CycleTime : Uint8B
+0x050 CurrentRunTime : Uint4B
...
+0x5a0 ReadOperationCount : Int8B
+0x5a8 WriteOperationCount : Int8B
+0x5b0 OtherOperationCount : Int8B
+0x5b8 ReadTransferCount : Int8B
+0x5c0 WriteTransferCount : Int8B
+0x5c8 OtherTransferCount : Int8B
+0x5d0 QueuedScb : Ptr64 _KSCB
```

## 实验:使用内核模式调试器的!thread 命令

内核模式调试器的!thread 命令可转储线程数据结构中的信息子集。内核模式调试器所输出的一些关键信息元素是任何工具都无法显示的，这些信息如下。

(1) 内部结构地址。
(2) 优先级细节。
(3) 栈信息。
(4) 挂起的 I/O 请求列表。
(5) 对于等待状态的线程正在等待线程对象列表。

若要显示这些线程信息，可使用!process 命令（可在显示了进程信息后，显示该进程中的所有线程）或使用!thread 命令并附加线程对象地址，以显示特定线程的信息。

例如，可以试着显示 explorer.exe 的所有实例。

```txt
lkd> !process 0 0 explorer.exe
PROCESS ffffe00017f3e7c0
    SessionId: 1 Cid: 0b7c     Peb: 00291000 ParentCid: 0c34
    DirBase: 19b264000 ObjectTable: fffffc00007268cc0 HandleCount: 2248.
    Image: explorer.exe
```

```txt
PROCESS ffffe00018c817c0
    SessionId: 1  Cid: 23b0     Peb: 00256000   ParentCid: 03f0
    DirBase: 2d4010000   ObjectTable: ffffc0001aef0480   HandleCount: 2208.
    Image: explorer.exe
```

随后选中一个实例并显示它的所有线程。

```txt
1kd> !process ffffe00018c817c0 2
PROCESS ffffe00018c817c0
    SessionId: 1 Cid: 23b0     Peb: 00256000 ParentCid: 03f0
    DirBase: 2d4010000 ObjectTable: fffffc0001aef0480 HandleCount: 2232.
    Image: explorer.exe
        THREAD ffffe0001ac3c080 Cid 23b0.2b88 Teb: 0000000000257000 Win32Thread:
ffffe0001570ca20 WAIT: (UserRequest) UserMode Non-Alertable
        ffffe0001b6eb470 SynchronizationEvent

        THREAD ffffe0001af10800 Cid 23b0.2f40 Teb: 0000000000265000 Win32Thread:
ffffe000156688a0 WAIT: (UserRequest) UserMode Non-Alertable
        ffffe000172ad4f0 SynchronizationEvent
        ffffe0001ac26420 SynchronizationEvent

        THREAD ffffe0001b69a080 Cid 23b0.2f4c Teb: 0000000000267000 Win32Thread:
ffffe000192c5350 WAIT: (UserRequest) UserMode Non-Alertable
        ffffe00018d83c00 SynchronizationEvent
        ffffe0001552ff40 SynchronizationEvent
...
        THREAD ffffe00023422080 Cid 23b0.3d8c Teb: 0000000003cf000 Win32Thread:
ffffe0001eccd790 WAIT: (WrQueue) UserMode Alertable
        ffffe0001aec9080 QueueObject

        THREAD ffffe00023f23080 Cid 23b0.3af8 Teb: 0000000003d1000 Win32Thread:
00000000000000 WAIT: (WrQueue) UserMode Alertable
        ffffe0001aec9080 QueueObject

        THREAD ffffe000230bf800 Cid 23b0.2d6c Teb: 0000000003d3000 Win32Thread:
0000000000000 WAIT: (WrQueue) UserMode Alertable
        ffffe0001aec9080 QueueObject

        THREAD ffffe0001fOb580Cid 23bO.3398 Teb: 00000000E3e3OOWin32Thread:
00000000E3e3e3OOWin32Thread:
    WAIT: (UserRequest) UserMode Alertable
    ffffeOooId19d79o SynchronizationEvent
    ffffeOoo22b4266o SynchronizationTimer
```

为了节约篇幅，线程列表已进行了截断。每个线程都显示了可传递给!thread 命令的地址（ETHREAD），以及客户端 ID（CID），即进程 ID 和线程 ID（上述所有线程的进程 ID 均相同，因为它们都属于同一个 explorer.exe 进程）、线程环境块（TEB，随后介绍）以及线程状态（大部分应处于等待状态，等待原因会显示在括号内）。随后一行可能会显示该线程等待的同步对象列表。

要查看与特定线程有关的更多信息，请将其地址传递给!thread 命令。

```txt
lkd> !thread ffffe0001d45d800
THREAD ffffe0001d45d800 Cid 23b0.452c Teb: 000000000026d000 Win32Thread:
ffffe0001aace630 WAIT: (UserRequest) UserMode Non-Alertable
    ffffe00023678350 NotificationEvent
    ffffe00022aeb370~ Semaphore Limit 0xffff
    ffffe000225645b0 SynchronizationEvent
Not impersonating
DeviceMap                 ffffc00004f7ddb0
Owning Process           ffffe00018c817c0      Image:     explorer.exe
Attached Process          N/A             Image:       N/A
```

```txt
Wait Start TickCount          7233205            Ticks: 270 (0:00:00:04.218)
Context Switch Count         6570                IdealProcessor: 7
UsageTime                          00:00:00.078
KernelTime                          00:00:00.046

Win32 Start Address 0c
Stack Init ffffd000271d4c90 Current ffffd000271d3f80
Base ffffd000271d5000 Limit ffffd000271cf000 Call 000000000000000
Priority 9 BasePriority 8 PriorityDecrement 0 IoPriority 2 PagePriority 5
GetContextState failed, 0x80004001
Unable to get current machine context, HRESULT 0x80004001
Child-SP               RetAddr           : Args to Child             : Call Site
ffffd000'271d3fc0 fffff803'bef086ca : 00000000'00000000 00000000'0000001
00000000'00000000 00000000'00000000 : nt!KiSwapContext+0x76
ffffd000'271d4100 fffff803'bef08159 : ffffe000'1d45d800 fffff803'0000000
fffffe000'1aec9080 00000000'000000f : nt!KiSwapThread+Ox15a
ffffd000'271d41bO fffff8O3'befO9cfe : 0000OOOO'OOOOOOOO OOOOOOOO'OOOOOOO
fffffeOOO'OOOOOOOF  1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1) 1)
```

关于线程的信息还有很多，例如其优先级、堆详细信息、用户和内核时间等。本章以及后续的第5章和第6章还将详细介绍这些概念。

## 实验:使用 tlist 查看线程信息

下列输出结果来自 Windows 调试工具中的 tlist 工具所生成的进程信息。(请务必运行与目标进程相同“位数”的 tlist 工具。) 请注意线程列表中显示的 Win32StartAddr, 这是由应用程序传递给 CreateThread 函数的地址。所有其他能够显示线程启动地址的工具（Process Explorer 除外）都会显示真正的启动地址（Ntdll.dll 中的一个函数），而非应用程序指定的启动地址。

下列输出来自针对 Word 2016 运行 tlist 的结果（有截断）。

```batch
C:\Dbg\x86>tlist winword
 120 WINWORD.EXE      Chapter04.docm - Word
    CWD:     C:\Users\pavely\Documents\
    CmdLine: "C:\Program Files (x86)\Microsoft Office\Root\Office16\WINWORD.EXE" /n
"D:\OneDrive\WindowsInternalsBook\7thEdition\Chapter04\Chapter04.docm
    VirtualSize:   778012 KB   PeakVirtualSize:   832680 KB
    WorkingSetSize:185336 KB   PeakWorkingSetSize:227144 KB
    NumberOfThreads: 45
    12132 Win32StartAddr:0x00921000 LastErr:0x00000000 State:Waiting
    15540 Win32StartAddr:0x6cc2fdd8 LastErr:0x00000000 State:Waiting
    7096 Win32StartAddr:0x6cc3c6b2 LastErr:0x00000006 State:Waiting
    17696 Win32StartAddr:0x77c1c6d0 LastErr:0x00000000 State:Waiting
    17492 Win32StartAddr:0x77c1c6d0 LastErr:0x00000000 State:Waiting
```

```txt
4052 Win32StartAddr:0x70aa5cf7 LastErr:0x00000000 State:Waiting
14096 Win32StartAddr:0x70aa41d4 LastErr:0x00000000 State:Waiting
6220 Win32StartAddr:0x70aa41d4 LastErr:0x00000000 State:Waiting
7204 Win32StartAddr:0x77c1c6d0 LastErr:0x00000000 State:Waiting
1196 Win32StartAddr:0x6ea016c0 LastErr:0x00000057 State:Waiting
8848 Win32StartAddr:0x70aa41d4 LastErr:0x00000000 State:Waiting
3352 Win32StartAddr:0x77c1c6d0 LastErr:0x00000000 State:Waiting
11612 Win32StartAddr:0x77c1c6d0 LastErr:0x00000000 State:Waiting
17420 Win32StartAddr:0x77c1c6d0 LastErr:0x00000000 State:Waiting
13612 Win32StartAddr:0x77c1c6d0 LastErr:0x00000000 State:Waiting
15052 Win32StartAddr:0x77c1c6d0 LastErr:0x00000000 State:Waiting
...
12080 Win32StartAddr:0x77c1c6d0 LastErr:0x00000000 State:Waiting
9456 Win32StartAddr:0x77c1c6d0 LastErr:0x0002f94 State:Waiting
9808 Win32StartAddr:0x77c1c6d0 LastErr:0x00000000 State:Waiting
16208 Win32StartAddr:0x77c1c6d0 LastErr:0x00000000 State:Waiting
9396 Win32StartAddr:0x77c1c6d0 LastErr:0x00000000 State:Waiting
2688 Win32StartAddr:0x70aa41d4 LastErr:0x00000000 State:Waiting
9100 Win32StartAddr:0x70aa41d4 LastErr:0x00000000 State:Waiting
18364 Win32StartAddr:0x70aa41d4 LastErr:0x00000000 State:Waiting
11180 Win32StartAddr:0x70aa41d4 LastErr:0x00000000 State:Waiting
16.0.6741.2037 shp 0x00920000 C:\Program Files (x86)\Microsoft Office\Root\
Office16\WINWORD.EXE
10.0.10586.122 shp 0x77BF0000 C:\windows\SYSTEM32\ntdll.dll
10.0.10586.0 shp 0x75540000 C:\windows\SYSTEM32\KERNEL32.DLL
10.0.10586.162 shp 0x77850000 C:\windows\SYSTEM32\KERNELBASE.dll
10.0.10586.63 shp 0x75AF0000 C:\windows\SYSTEM32\ADVAPI32.dll
...
10.0.10586.0 shp 0x68540000 C:\Windows\SYSTEM32\VssTrace.DLL
10.0.10586.0 shp 0x5C390000 C:\Windows\SYSTEM32\adsldpc.dll
10.0.10586.122 shp 0x5DE60000 C:\Windows\SYSTEM32\taskschd.dll
10.0.10586.0 shp 0x5E3F0000 C:\Windows\SYSTEM32\srmstormod.dll
10.0.10586.0 shp 0x5DCA0000 C:\Windows\SYSTEM32\srmscan.dll
10.0.10586.0 shp 0x5D2E0000 C:\Windows\SYSTEM32\msdrm.dll
10.0.10586.0 shp 0x711E0000 C:\Windows\SYSTEM32\srm_ps.dll
10.0.10586.0 shp 0x56680000 C:\windows\System32\OpcServices.dll
    0x5D240000 C:\Program Files (x86)\Common Files\Microsoft
Shared\Office16\WXPNSE.DLL
16.0.6701.1023 shp 0x77E80000 C:\Program Files (x86)\Microsoft Office\Root\
Office16\GROOVEEX.DLL
10.0.10586.0 shp 0x693F0000 C:\windows\system32\dataexchange.dll
```

图 4-3 所示的 TEB 是本节介绍的一种，位于进程地址空间（而非系统空间）中的数据结构。从内部来看，它有一个名为线程信息块（Thread Information Block，TIB）的头部，TIB 的存在主要是为了实现与 OS/2 和 Win9x 应用程序的兼容性。在使用初始 TIB 创建新线程时，还可以借助它将异常和栈信息保存在一个较小的结构中。

TEB 存储了映像加载器和各种 Windows DLL 使用的上下文信息。由于这些组件运行在用户模式下，因此需要一种在用户模式下可写的数据结构。所以该结构存在于进程地址空间，而非系统空间中，毕竟只有从内核模式才可以写入系统空间。我们可以使用内核模式调试器的!thread 命令找到 TEB 的地址。

![](images/page_183_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["线程信息块 (TIB)"] --> B["栈基"]
  A --> C["栈限制"]
  A --> D["子系统TIB"]
  A --> E["纤程数据"]
  A --> F["异常列表"]
  A --> G["自指针"]
  A --> H["PEB"]
```
</details>

图 4-3 线程环境块（TEB）中的重要字段

## 实验:查看 TEB

我们可以在内核或用户模式调试器中使用!teb 命令转储 TEB 结构。该命令可单独使用以转储调试器中当前线程的 TEB，或配合 TEB 地址使用以转储其他线程的 TEB。对于内核模式调试器，必须在针对 TEB 地址使用该命令前设置当前进程，这样才能提供正确的进程上下文。

要使用用户模式调试器查看 TEB，请执行如下步骤。（下一个实验将介绍如何通过内核模式调试器查看 TEB。）

(1) 打开 WinDbg。
(2) 打开 File 菜单并选择 Run Executable。
(3) 浏览至 C:\windows\system32\Notepad.exe。调试器会在初始断点处中断。
(4) 运行!teb 命令查看当前存在线程的 TEB（下列范例来自 64 位 Windows）。

```yaml
0:000> !teb
TEB at 000000ef125c1000
    ExceptionList:          0000000000000000
    StackBase:            000000ef12290000
    StackLimit:            000000ef1227f000
    SubSystemTib:        0000000000000000
    FiberData:            000000000001e00
    ArbitraryUserPointer: 000000000000000
    Self:                000000ef125c1000
    EnvironmentPointer:   000000000000000
    ClientId:             000000000021bc .  00000000001b74
    RpcHandle:            00000000000000
```

```txt
Tls Storage:          00000266e572b600
PEB Address:         000000ef125c0000
LastErrorValue:       0
LastStatusValue:       0
Count Owned Locks:     0
HardErrorMode:        0
```

(5) 输入 g 命令或按 F5 键继续运行 Notepad。

（6）在 Notepad 中打开 File 菜单，选择 Open，随后单击 Cancel 按钮，以关闭 Open File 对话框。

(7) 按快捷键 Ctrl+Break 或打开 Debug 菜单并选择 Break 以强制中断该进程。

（8）输入～（浪纹线）命令显示进程中的所有线程，应该可以看到类似下列的输出结果。

```yaml
0:005> ~
  0 Id: 21bc.1b74 Suspend: 1 Teb: 000000ef'125c1000 Unfrozen
  1 Id: 21bc.640 Suspend: 1 Teb: 000000ef'125e3000 Unfrozen
  2 Id: 21bc.1a98 Suspend: 1 Teb: 000000ef'125e5000 Unfrozen
  3 Id: 21bc.860 Suspend: 1 Teb: 000000ef'125e7000 Unfrozen
  4 Id: 21bc.28e0 Suspend: 1 Teb: 000000ef'125c9000 Unfrozen
  5 Id: 21bc.23e0 Suspend: 1 Teb: 000000ef'12400000 Unfrozen
  6 Id: 21bc.244c Suspend: 1 Teb: 000000ef'125eb000 Unfrozen
  7 Id: 21bc.168c Suspend: 1 Teb: 000000ef'125ed000 Unfrozen
  8 Id: 21bc.1c90 Suspend: 1 Teb: 000000ef'125ef000 Unfrozen
  9 Id: 21bc.1558 Suspend: 1 Teb: 000000ef'125f1000 Unfrozen
 10 Id: 21bc.a64 Suspend: 1 Teb: 000000ef'125f3000 Unfrozen
 11 Id: 21bc.20c4 Suspend: 1 Teb: 000000ef'125f5000 Unfrozen
 12 Id: 21bc.1524 Suspend: 1 Teb: 000000ef'125f7000 Unfrozen
 13 Id: 21bc.1738 Suspend: 1 Teb: 000000ef'125f9000 Unfrozen
 14 Id: 21bc.f48 Suspend: 1 Teb: 000000ef'125fb000 Unfrozen
 15 Id: 21bc.17bc Suspend: 1 Teb: 000000ef'125fd000 Unfrozen
```

(9) 每个线程都显示了自己的 TEB 地址。我们可以为!teb 命令指定 TEB 地址来查看对应的线程信息。例如，对上述结果中的线程 9 进一步查看可获得如下信息。

```yaml
0:005> !teb 000000ef'125f1000
TEB at 000000ef125f1000
    ExceptionList:          0000000000000000
    StackBase:            000000ef13400000
    StackLimit:        000000ef133ef000
    SubSystemTib:       000000000000000
    FiberData:        000000000001e00
    ArbitraryUserPointer: 000000000000000
    Self:                000000ef125f1000
    EnvironmentPointer:   000000000000000
    ClientId:           000000000021bc .  00000000001558
    RpcHandle:            00000000000000
    Tls Storage:         0000266ea1af280
    PEB Address:        00000ef125c000
    LastErrorValue:      0
    LastStatusValue:     c000034
    Count Owned Locks:     0
    HardErrorMode:      0
```

(10) 当然, 我们也可以使用 TEB 地址查看实际的结构 (版面有限, 下列内容有截断)。

```diff
0:005> dt ntdll!_teb 000000ef'125f1000
+0x000 NtTib          : _NT_TIB
+0x038 EnvironmentPointer : (null)
+0x040 ClientId         : _CLIENT_ID
+0x050 ActiveRpcHandle  : (null)
+0x058 ThreadLocalStoragePointer : 0x00000266'ea1af280 Void
+0x060 ProcessEnvironmentBlock : 0x000000ef'125c0000 _PEB
+0x068 LastErrorValue   : 0
+0x06c CountOfOwnedCriticalSections : 0
...
+0x1808 LockCount       : 0
+0x180c WowTebOffset     : 0n0
+0x1810 ResourceRetValue : 0x00000266'ea2a5e50 Void
+0x1818 ReservedForWdf   : (null)
+0x1820 ReservedForCrt    : 0
+0x1828 EffectiveContainerId : _GUID {0000000-000-000-000-000-0000000000}
```

## 实验:使用内核模式调试器查看 TEB

若要用内核模式调试器查看 TEB，可执行如下操作。

(1) 找到所关注的线程 TEB 对应的进程。例如查看 explorer.exe 进程并列出其所有线程的基本信息后可看到如下所示的内容（有截断）。

```txt
lkd> !process 0 2 explorer.exe
PROCESS ffffe0012bea7840
    SessionId: 2 Cid: 10d8     Peb: 00251000 ParentCid: 10bc
    DirBase: 76e12000 ObjectTable: ffffc000elca0c80 HandleCount: <Data Not Accessible>
    Image: explorer.exe

    THREAD ffffe0012bf53080 Cid 10d8.10dc Teb: 0000000000252000
Win32Thread: ffffe0012c1532f0 WAIT: (WrUserRequest) UserMode Non-Alertable
        ffffe0012c257fe0 SynchronizationEvent

    THREAD ffffe0012a30f080 Cid 10d8.114c Teb: 0000000000266000
Win32Thread: ffffe0012c2e9a20 WAIT: (UserRequest) UserMode Alertable
        ffffe0012bab85d0 SynchronizationEvent

    THREAD ffffe0012c8bd080 Cid 10d8.1178 Teb: 000000000026c000
Win32Thread: ffffe0012a801310 WAIT: (UserRequest) UserMode Alertable
        ffffe0012bfd9250 NotificationEvent
        ffffe0012c9512f0 NotificationEvent
        ffffe0012c876b80 NotificationEvent
        ffffe0012c010fe0 NotificationEvent
        ffffe0012d0ba7e0 NotificationEvent
        ffffe0012cf9d1e0 NotificationEvent

...

    THREAD ffffe0012c8be080 Cid 10d8.1180 Teb: 0000000000270000
Win32Thread: 000000000000000 WAIT: (UserRequest) UserMode Alertable
        fffff80156946440 NotificationEvent

    THREAD ffffe0012afd4040 Cid 10d8.1184 Teb: 0000000000272000
Win32Thread: ffffe0012c7c53a0 WAIT: (UserRequest) UserMode Non-Alertable
```

```txt
fffffe0012a3dafe0 NotificationEvent
fffffe0012c2lee70 Semaphore Limit 0xffff
fffffe0012c8db6f0 SynchronizationEvent

THREAD ffffe0012c88a080 Cid 10d8.1188 Teb: 0000000000274000
Win32Thread: 000000000000000 WAIT: (UserRequest) UserMode Alertable
fffffe0012afd4920 NotificationEvent
fffffe0012c87b480 SynchronizationEvent
fffffe0012c87b400 SynchronizationEvent
```

（2）如果存在多个 explorer.exe 进程，请随意选择一个并执行下列操作。
(3) 每个线程会显示出自己的 TEB 地址。由于该 TEB 位于用户空间中，因此这些地址仅在相关进程的上下文内部才有意义。我们需要切换至调试器所见的进程/线程。选择 explorer 的第一个线程，因为其内核栈很可能就位于物理内存中，否则会出错。

```txt
lkd> .thread /p ffffe0012bf53080
Implicit thread is now ffffe001'2bf53080
Implicit process is now ffffe001'2bea7840
```

(4) 借此即可将上下文切换至指定线程（并可引申至进程）。随后即可为线程显示的 TEB 地址使用!teb 命令。

```yaml
1kd> !teb 0000000000252000
TEB at 0000000000252000
    ExceptionList:          0000000000000000
    StackBase:            00000000000d0000
    StackLimit:            0000000000c2000
    SubSystemTib:        000000000000000
    FiberData:            000000000001e00
    ArbitraryUserPointer:  000000000000000
    Self:                000000000252000
    EnvironmentPointer:   000000000000000
    ClientId:            000000000010d8 .  00000000010dc
    RpcHandle:            00000000019f73f30
    Tls Storage:         155649999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999
    PEB Address:           1556499999991511111111111111111111111111111111111111111111111111111111111111111111111111111111111111111
    LastErrorValue:      25564999999255649999925564999925564999925564999925564999925564999925564999925564999925564999
    LastStatusValue:      c255648888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888
    Count Owned Locks:     255647777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777777
    HardErrorMode:      2556430000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
```

图 4-4 所示的 CSR\_THREAD 结构类似于 CSR\_PROCESS 的数据结构，但 CSR\_THREAD 是适用于线程的。大家可能会回想到，这是由会话中的每个 Csrss 进程维护的，可用于标识其中运行的每个 Windows 子系统线程。CSR\_THREAD 存储了 Csrss 为该线程维护的句柄、各种标志、客户端 ID（线程 ID 和进程 ID）以及线程创建时间的副本。注意，如果某些 API 需要向 Csrss 告知某种操作或状况，那么线程需要向 Csrss 发送消息，且首次发送时要向 Csrss 注册。

![](images/page_186_image_10.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["创建时间"] --> B["线程链接"]
  B --> C["哈希链接"]
  C --> D["客户端ID"]
  D --> E["线程句柄"]
  E --> F["标志"]
  F --> G["引用计数"]
  G --> H["模拟计数"]
  B --> I["CSR_THREAD"]
  I --> J[""]
```
</details>

图 4-4 CSR 线程中的字段

## 实验:查看 CSR\_THREAD

在内核模式调试器中将调试器上下文设置为 Csrss 进程, 随后即可使用 dt 命令转储 CSR\_THREAD 结构。若要执行该操作, 请参考第 3 章的实验 “查看 CSR\_PROCESS”。在 Windows 10 x64 系统上的输出结果范例如下。

```txt
1kd> dt csrss!_csr_thread
+0x000 CreateTime : _LARGE_INTEGER
+0x008 Link : _LIST_ENTRY
+0x018 HashLinks : _LIST_ENTRY
+0x028 ClientId : _CLIENT_ID
+0x038 Process : Ptr64 _CSR_PROCESS
+0x040 ThreadHandle : Ptr64 Void
+0x048 Flags : Uint4B
+0x04c ReferenceCount : Int4B
+0x050 ImpersonateCount : Uint4B
```

最后，图 4-5 所示的 W32THREAD 结构类似于 W32PROCESS 的数据结构，但 W32THREAD 是适用于线程的。该结构主要包含对 GDI 子系统（笔刷和设备上下文属性）、DirectX，以及硬件供应商开发用户模式打印机驱动时所用的用户模式打印机驱动（User Mode Print Driver，UMPD）框架有用的信息。最后，它还包含了用于桌面合成和抗走样所需的渲染状态数据。

![](images/page_187_image_7.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["线程"] --> B["ETHREAD"]
  C["引用计数"] --> A
  D["笔刷/DC属性"] --> A
  E["用户模式绘制数据"] --> A
  F["Sprite状态"] --> A
  G["标志"] --> A
  H["渲染/AA数据"] --> A
  I["线程锁"] --> A
  J["DirectX线程"] --> K["DXGTHREAD"]
```
</details>

图 4-5 Win32k 线程中的字段

## 4.2.2 线程的诞生

线程的生命周期始于进程（在某些线程的上下文中，例如运行主函数的线程）创建新线程时。线程创建请求被传送至 Windows 执行体，进程管理器在这里为线程对象分配空间并调用内核初始化线程控制块（KTHREAD）。如前所述，各种线程创建函数最终都将归结于 CreateRemoteThreadEx。创建 Windows 进程的过程中，Kernel32.dll 内部的该函数将执行如下步骤。

（1）该函数将 Windows API 参数转换为原生标志，并构建描述对象参数（OBJECT\_ATTRIBUTE 属性）的原生结构，详见卷 2 第 8 章。
（2）构建包含客户端 ID 和 TEB 地址这两个项的属性列表。（有关属性列表的详细介绍见 3.6 节。）
（3）确定该线程是否要创建在调用进程的内部，或是创建到由句柄传入的另一个进程内部。如果该句柄等于GetCurrentProcess 所返回的伪（pseudo）句柄（值为“-1”），那么就意味着是同一个进程。如果进程句柄不同，此时依然有可能是同一个进程的有效句柄，因此需要调用 NtQueryInformationProcess（位于 Ntdll 中）以确定是否属于这种情况。

（4）调用 NtCreateThreadEx（位于 Ntdll 中）转换至内核模式执行体，并在使用相同名称和参数的函数内继续运行。
（5）NtCreateThreadEx（位于执行体中）创建并初始化用户模式线程上下文（其结构取决于具体架构），随后调用PspCreateThread创建一个处于挂起状态的执行体线程对象。（有关该函数所执行步骤的详细介绍，可见3.6节中有关第3和第5阶段的介绍。）随后该函数返回，最终回到用户模式的CreateRemoteThreadEx。
(6) CreateRemoteThreadEx 为线程分配并行程序集支持所需的激活上下文。随后查询激活栈，以确定是否需要激活，并在需要时进行激活。该激活栈的指针会保存在新线程的 TEB 中。
（7）除非调用方在创建该线程时设置了 CREATE\_SUSPENDED 标志，否则至此该线程将恢复，进而可以通过调度参与执行。当线程开始运行后，便会执行 3.6.7 节中所描述的步骤，随后调用实际用户指定的启动地址。
（8）线程句柄和线程 ID 会被返回给调用方。

## 4.3 查看线程的活动

如果试图判断为何某些运行中的进程（例如 Svchost.exe、Dllhost.exe 或 Lsass.exe）承载了多个服务，或者为何某个进程停止响应了，此时查看线程活动是一种重要的调查手段。

有多种工具可以帮助我们了解 Windows 线程状态的各种元素，例如 WinDbg（用户模式附加和内核调试模式）、性能监视器，以及 Process Explorer。（可显示线程调度信息的工具参见 4.4 节。）

若要使用 Process Explorer 查看进程中的线程，请选择一个进程，双击打开其属性对话框。或者右击进程，并选择 Properties。

随后打开 Threads 选项卡。该选项卡列出了进程中的所有线程，每个线程会显示如下 4 列信息:线程 ID、CPU 占用百分比（基于所配置的刷新间隔）、为线程记录的周期数、线程启动地址。我们可以根据这 4 列进行排序。

新线程会用绿色高亮显示，已退出线程则会用红色高亮显示。（若要配置高亮显示的时间长度，可打开 Options 菜单并选择 Difference Highlight Duration。）如果需要发现进程中不必要的线程创建操作，这将是一种很有用的方法。（一般来说，进程启动时会创建线程，但每次进程内部处理请求时通常不会新建线程。）

选中列表中的线程后，Process Explorer 会显示线程 ID、启动时间、状态、CPU 时间计数、已记录周期数、上下文切换次数、理想处理器和处理器组、I/O 优先级、内存优先级、基准和当前（动态）优先级信息。此外还会显示一个 Kill 按钮，通过该按钮可终止特定线程，但该按钮的使用必须非常慎重。此外还有一个 Suspend 按钮，可阻止该线程继续执行，借此可避免失控的线程继续消耗 CPU 时间。然而该按钮也可能导致死锁，因此与 Kill 按钮一样，使用时必须慎重。最后还可单击 Permissions 按钮查看线程的安全描述符。（有关安全描述符的详细信息请参阅第 7 章。）

与任务管理器和其他所有进程/处理器监视工具不同，Process Explorer 使用了专为统计线程运行时间而设计的时钟周期计数器（具体介绍请参阅本章下文），而非时钟间隔计时器，因此在 Process Explorer 中看到的 CPU 用量会与在其他工具中看到的有较大差异。这是因为很多线程只运行非常短的时间，以至于当时钟间隔计时器发生中断时，它们很难（甚至不可能）恰好成为当前线程。因此它们所使用的大部分 CPU 时间无法准确记录，导致基于时钟的工具只能检测到 CPU 使用量为 0。另一方面，时钟周期总数代表了进程中每个线程实际使用的处理器周期数量，这个数值与时钟间隔计时器的精度无关，因为该数值是由处理器在每个周期内部维持的，并会由 Windows 在每个中断入口进行更新。（并会在上下文切换之前进行最终的累积。）

线程启动地址会显示为 module!function 的形式，其中的 module 是.EXE 或.DLL 的名称。函数名取决于对该模块符号文件的访问情况（可参阅第 1 章中的“实验:使用 Process Explorer 查看进程详情”）。如果不确定模块具体是什么，可以单击 Module 按钮打开资源管理器文件属性对话框，其中会显示包含该线程启动地址的模块（例如可能是.EXE 或.DLL）。

注意 对于使用 Windows 的 CreateThread 函数创建的线程, Process Explorer 会显示传递给 CreateThread 的函数, 而非真正的线程启动函数。这是因为所有 Windows 线程都是从一个公用的线程启动封装函数 (Ntdll.dll 中的 RtlUserThreadStart) 启动的。如果 Process Explorer 显示实际的启动地址, 则进程中的大部分线程看起来都将是从同一个地址启动的, 这对于理解线程所执行的代码没有任何帮助。然而, 如果 Process Explorer 无法查询用户定义的启动地址 (例如对于受保护进程), 则会显示封装函数, 此时会看到所有线程都是从 RtlUserThreadStart 启动的。

显示的线程启动地址所提供的信息可能还不足以用来确定线程在做什么，以及进程中的哪些组件导致该线程消耗了 CPU 时间。如果线程启动地址为通用启动函数，例如，函数名完全无法指出该线程实际做了什么时，情况尤为如此。此时可能需要检查线程栈。要查看线程的栈，请双击目标线程（或单击选中并单击 Stack 按钮），Process Explorer 会显示该线程的栈信息（如果线程位于内核模式下，此时会同时显示用户模式和内核模式栈）。

注意 虽然用户模式调试器（WinDbg、Ntsd 和 Cdb）允许我们附加到进程并显示线程的用户栈，但 Process Explorer 可以通过一键单击同时显示用户和内核栈。我们也可以在本地内核调试模式下使用 WinDbg 查看用户和内核栈，随后的两个实验会演示具体做法。

当在 64 位系统上查看以 Wow64 进程（有关 Wow64 的详情请参阅卷 2 第 8 章）方式运行的 32 位进程时，Process Explorer 会同时显示线程的 32 位和 64 位栈。由于在真正的（64 位）系统调用发生时，线程已经切换至 64 位栈和上下文，因此只查看线程的 64 位栈只能了解到一半的实际情况（线程的 64 位部分）以及 Wow64 的形式转换（thunking）代码。因此在检查 Wow64 进程时，请务必同时考虑 32 位和 64 位栈。

## 实验:使用用户模式调试器查看线程栈

执行下列操作即可将 WinDbg 附加到进程并查看其线程信息和栈。

(1) 运行 notepad.exe 和 WinDbg.exe。
(2) 在 WinDbg 中打开 File 菜单，选择 Attach to Process。

（3）找到 notepad.exe 实例，单击 OK 按钮以附加。此时调试器会中断 Notepad 的运行。
(4) 使用\~命令列出进程中的现有线程。每个线程会显示出自己的调试器 ID、客户端 ID（进程 ID 和线程 ID）、挂起计数（大部分时候该数值应该为 1，这是因为断点而挂起的）、TEB 地址，以及是否因为使用了调试器命令而被冻结（frozen）。

```yaml
0:005> ~
  0 Id: 612c.5f68 Suspend: 1 Teb: 00000022'41da2000 Unfrozen
  1 Id: 612c.5564 Suspend: 1 Teb: 00000022'41da4000 Unfrozen
  2 Id: 612c.4f88 Suspend: 1 Teb: 00000022'41da6000 Unfrozen
  3 Id: 612c.5608 Suspend: 1 Teb: 00000022'41da8000 Unfrozen
  4 Id: 612c.cf4 Suspend: 1 Teb: 00000022'41daa000 Unfrozen
  5 Id: 612c.9f8 Suspend: 1 Teb: 00000022'41db0000 Unfrozen
```

(5) 请注意输出结果中第 5 个线程前面的 “句点”。这是当前的调试器线程, 此时执行 $\mathrm{k}$ 命令即可查看调用栈。

```txt
0:005> k
# Child-SP RetAddr Call Site
00 00000022'421ff7e8 00007ff8'504d9031 ntdll!DbgBreakPoint
01 00000022'421ff7f0 00007ff8'501b8102 ntdll!DbgUiRemoteBreakin+0x51
02 00000022'421ff820 00007ff8'5046c5b4 KERNEL32!BaseThreadInitThunk+0x22
03 00000022'421ff850 00000000'00000000 ntdll!RtlUserThreadStart+0x34
```

(6). 调试器将线程注入执行断点指令 (DbgBreakPoint) 的 Notepad 的进程中。若要查看其他线程的调用栈，请使用\~nk 命令，其中 n 是 WinDbg 显示的线程编号。(该操作不会更改当前调试器线程。) 例如，对第 2 个线程执行的结果如下。

```txt
0:005> ~2k
# Child-SP RetAddr Call Site
00 00000022'41f7f9e8 00007ff8'5043b5e8 ntdll!ZwWaitForWorkViaWorkerFactory+0x14
01 00000022'41f7f9f0 00007ff8'501b8102 ntdll!TppWorkerThread+0x298
02 00000022'41f7fe00 00007ff8'5046c5b4 KERNEL32!BaseThreadInitThunk+0x22
03 00000022'41f7fe30 00000000'00000000 ntdll!RtlUserThreadStart+0x34
```

(7) 要将调试器切换至另一个线程，请使用\~ns 命令（n 是线程编号）。让我们试着切换到线程 0 并查看它的栈。

```txt
0:005> ~0s
USER32!ZwUserGetMessage+0x14:
00007ff8'502e21d4 c3          ret
0:000> k
# Child-SP          RetAddr          Call Site
00 00000022'41e7f048 00007ff8'502d3075 USER32!ZwUserGetMessage+0x14
01 00000022'41e7f050 00007ff6'88273bb3 USER32!GetMessageW+0x25
02 00000022'41e7f080 00007ff6'882890b5 notepad!WinMain+0x27b
03 00000022'41e7f180 00007ff8'341229b8 notepad!__mainCRTStartup+0x1ad
04 00000022'41e7f9f0 00007ff8'5046c5b4 KERNEL32!BaseThreadInitThunk+0x22
05 00000022'41e7fa20 00000000'00000000 ntdll!RtlUserThreadStart+0x34
```

(8) 注意, 尽管线程此时可能位于内核模式下, 但用户模式调试器依然可以显示它在用户模式时最后使用的函数 (上例中的 ZwUserGetMessage)。

## 实验:使用本地内核模式调试器查看线程栈

在这个实验中, 我们将使用本地内核模式调试器查看线程的栈 (用户模式和内核模式栈)。该实验将使用资源管理器的一个线程, 但也可以用其他进程或线程自行尝试。

(1) 显示 explorer.exe 映像运行的所有进程。(注意, 如果在资源管理器选项中启用了 Launch Folder Windows in a Separate Process 选项, 可能会看到多个 Explorer 实例。其中一个进程管理桌面和任务栏, 其他进程管理资源管理器窗口。)

```asm
lkd> !process 0 0 explorer.exe
PROCESS ffffe00197398080
    SessionId: 1 Cid: 18a0     Peb: 00320000 ParentCid: 1840
    DirBase: 17c028000   ObjectTable: fffffc000bd4aa880 HandleCount: <Data
Not Accessible>
    Image: explorer.exe

PROCESS ffffe00196039080
    SessionId: 1 Cid: 1f30     Peb: 00290000 ParentCid: 0238
    DirBase: 24cc7b000   ObjectTable: fffffc000bbbef740 HandleCount: <Data
Not Accessible>
    Image: explorer.exe
```

(2) 选择一个实例并显示其线程摘要信息。

```txt
lkd> !process ffffe00196039080 2
PROCESS ffffe00196039080
    SessionId: 1 Cid: 1f30     Peb: 00290000 ParentCid: 0238
    DirBase: 24cc7b000 ObjectTable: ffffc000bbbef740 HandleCount: <Data
Not Accessible>
    Image: explorer.exe

    THREAD ffffe0019758f080 Cid 1f30.0718 Teb: 0000000000291000
Win32Thread: ffffe001972e3220 WAIT: (UserRequest) UserMode Non-Alertable
        ffffe00192c08150 SynchronizationEvent

    THREAD ffffe00198911080 Cid 1f30.1aac Teb: 00000000002a1000
Win32Thread: ffffe001926147e0 WAIT: (UserRequest) UserMode Non-Alertable
        ffffe00197d6e150 SynchronizationEvent
        ffffe001987bf9e0 SynchronizationEvent

    THREAD ffffe00199553080 Cid 1f30.1ad4 Teb: 00000000002b1000
Win32Thread: ffffe0019263c740 WAIT: (UserRequest) UserMode Non-Alertable
        ffffe0019ac6b150 NotificationEvent
        ffffe0019a7da5e0 SynchronizationEvent

    THREAD ffffe0019b6b2800 Cid 1f30.1758 Teb: 00000000002bd000
Win32Thread: 00000000000000 WAIT: (Suspended) KernelMode Non-Alertable
SuspendCount 1
        ffffe0019b6b2aeO NotificationEvent
...
```

(3) 切换至进程中第一个线程的上下文 (也可以选择其他线程)。

```txt
lkd> .thread /p /r ffffe0019758f080
Implicit thread is now ffffe001'9758f080
Implicit process is now ffffe001'96039080
Loading User Symbols
```

(4) 随后查看该线程以显示其详细信息和调用栈（输出内容中的地址信息有截断）。

```asm
lkd> !thread ffffe0019758f080
THREAD ffffe0019758f080  Cid 1f30.0718  Teb: 0000000000291000 Win32Thread :
ffffe001972e3220 WAIT : (UserRequest)UserMode Non - Alertable
ffffe00192c08150 SynchronizationEvent
Not impersonating
DeviceMap                  ffffc000b77f1f30
Owning Process               ffffe00196039080      Image : explorer.exe
Attached Process           N / A             Image : N / A
Wait Start TickCount       17415276        Ticks : 146 (0:00 : 00 : 02.281)
Context Switch Count       2788            IdealProcessor : 4
UserTime                          00 : 00 : 00.031
KernelTime                          00 : 00 : 00.000
*** WARNING : Unable to verify checksum for C : \windows\explorer.exe
Win32 Start Address explorer!wWinMainCRTStartup(0x00007ff7b80de4a0)
Stack Init ffffd0002727cc90 Current ffffd0002727bf80
Base ffffd0002727d000 Limit ffffd00027277000 Call 000000000000000
Priority 8 BasePriority 8 PriorityDecrement 0 IoPriority 2 PagePriority 5

... Call Site
... nt!KiSwapContext + 0x76
... nt!KiSwapThread + 0x15a
... nt!KiCommitThreadWait + 0x149
... nt!KeWaitForSingleObject + 0x375
... nt!ObWaitForMultipleObjects + 0x2bd
... nt!NtWaitForMultipleObjects + 0xf6
... nt!KiSystemServiceCopyEnd + 0x13 (TrapFrame @ ffffd000'2727cb00)
... ntdll!ZwWaitForMultipleObjects + 0x14
... KERNELBASE!WaitForMultipleObjectsEx + 0xef
... USER32!RealMsgWaitForMultipleObjectsEx + 0xdb
... USER32!MsgWaitForMultipleObjectsEx + 0x152
... explorerframe!SHProcessMessagesUntilEventsEx + 0x8a
... explorerframe!SHProcessMessagesUntilEventEx + 0x22
... explorerframe!CExplorerHostCreator::RunHost + 0x6d
... explorer!wWinMain + 0xa04fd
... explorer!__wmainCRTStartup + 0x1d6
```

## 有关受保护进程中线程的限制

本书第 3 章提到，受保护进程（经典保护或 PPL 保护）在可获得的访问权限方面存在诸多限制，甚至系统中具备最高特权的用户同样会受制于这些限制。这些限制也同样适用于此类进程中运行的线程。这样可以确保受保护进程中实际运行的代码无法被劫持，或通过其他途径被标准 Windows 函数所影响（受保护进程的线程无法获得这些函数所需的访问权限）。实际上，此时唯一可提供的权限为 THREAD\_SUSPEND\_RESUME 和 THREAD\_SET/QUERY\_LIMITED\_INFORMATION。

## 实验:使用 Process Explorer 查看受保护进程的线程信息

在这个实验中，我们将查看受保护进程的线程信息。实验步骤如下。

（1）在进程列表中选择任何一个受保护进程或 PPL 进程，例如 Audiodg.exe 或 Csrss.exe 进程。
(2) 打开进程的 Properties 对话框, 单击 Threads 选项卡, 如图 4-6 所示。
(3) 此时 Process Explorer 并不显示 Win32 线程启动地址，而是会显示 Ntdll.dll 中的标准线程启动封装函数。如果单击 Stack 按钮，此时会出现错误信息，因为 Process Explorer 需要读取受保护进程内部的虚拟内存，但针对受保护进程无法执行该操作。

![](images/page_193_image_3.webp)

<details>
<summary>text_image</summary>

Image: Performance Performance Graph Disk and Network
CPU Graph Threads TCP/IP Security Environment Storage
Count: 10
TID CPU CSwitch D... Start Address
876 < 0.01 2 IFAllUser ThreadStart
733 < 0.01 1 IFAllUser ThreadStart
854
1354
IFAllUser ThreadStart
853 IFAllUser ThreadStart
782 IFAllUser ThreadStart
795 Do 0
820 IFAllUser ThreadStart
652 IFAllUser ThreadStart
Thread IDs: 3324 Stack Module
Start Time: 17:05:32 16:45:16
Status: Default/WriteReceive Basic Priority: 13
Kernel Time: 0:00:00,609 Dynamic Priority: 14
User Time: 0:00:00,187 I/O Priority: n/a
Content Statches: 38,871 Memory Priority: n/a
Cycles: n/a Ideal Processor: 0
Permissions KB Suspend
OK Cancel
</details>

图 4-6 Threads 选项卡

(4) 注意, 虽然此处显示了基本和动态优先级, 但并未显示 I/O 和内存优先级 (也未显示 Cycles 信息), 这也证明了 THREAD\_QUERY\_LIMITED\_INFORMATION 相对于完整的查询信息访问权限 (THREAD\_QUERY\_INFORMATION), 在访问权限方面受到了限制。
(5) 试着终止受保护进程中的线程。执行该操作时会注意到出现了另一个访问被拒绝的错误信息，类似于缺乏 THREAD\_TERMINATE 访问权限的情况。

## 4.4 线程的调度

本节将介绍 Windows 调度策略和算法。4.4.1 节将概括介绍 Windows 中调度机制的工作方式和关键术语。随后将分别从 Windows API 和 Windows 内核角度介绍 Windows 的优先级级别。在介绍了与调度有关的 Windows 实用工具后，还将介绍构成 Windows 调度系统的数据结构和算法，并介绍常见的调度场景以及线程选择和进程选择的进行方式。

## 4.4.1 Windows 调度概述

Windows 实现了一种由优先级驱动的抢占式调度系统。在这个系统中，最高优先级的可运行（就绪）线程将始终运行，但是也要注意，某些做好运行准备的高优先级线程实际可以（或者首选）在哪些处理器上运行，这一点可能会受到某些限制，这种现象也叫作处理器相关性（processor affinity）。处理器相关性是基于特定处理器组来定义的，每个处理器组最多可包含64颗处理器。默认情况下，线程只能在进程相关处理器组中的可用处理器上运行。（这是为了维持与老版本 Windows 的兼容性，因为老版 Windows 最多只支持64颗处理器。）开发者可以使用相应 API 或在映像头部设置相关性掩码来调整处理器相关性设置，用户也可以通过各种工具在运行或创建进程时更改相关性。然而，虽然一个进程中的多个线程可以关联到不同处理器组，但一个线程本身只能在所分配的处理器组内可用的处理器上运行。此外，开发者可以创建能够感知处理器组的应用程序，借此通过扩展的调度 API，把不同处理器组中的逻辑处理器关联到线程的相关性中。这样做可将进程转换为多处理器组（multigroup）进程，理论上将能在计算机中任何可用处理器上运行其线程。

当一个线程被选中准备运行后，它将可以运行一段长度的时间，这段时间也叫作量程（quantum）。量程是指在轮到其他具备相同优先级的线程运行前，线程可以运行的时间长度。对于不同系统或不同进程，量程的值可能各不相同，主要原因为下列3点之一。

(1) 系统配置设置（量程的长短、可变或固定的量程、优先级分离）。

(2) 进程的前台或后台状态。

(3) 使用作业对象更改量程。

具体情况参见 4.4.5 节。

由于 Windows 实现了一种抢占式调度器，线程可能无法完整用完自己的量程。也就是说，如果另一个优先级更高的线程已经就绪可以运行，当前运行的线程很可能会在用完自己的时间片（time slice）之前就被抢占。实际上，对于被选择接下来运行的线程，很可能在它的量程真正开始之前就被抢占。

Windows 调度代码是在内核中实现的。然而并不存在单独的“调度器”模块或例程。调度代码分散在整个内核中与调度相关的事件各处。

执行这些工作的例程总称为内核的调度程序（dispatcher）。下列事件可能需要线程调度程序的参与。

(1) 线程变为执行就绪状态, 例如已经新建完成的线程, 或刚从等待状态释放的线程。
(2) 量程到期、线程终止、线程放弃执行或进入等待状态，导致线程离开运行状态。
(3) 线程优先级发生变化, 这可能源自系统服务调用, 或 Windows 自己更改了优先级值。
(4) 线程的处理器相关性发生变化, 以至于无法在当前处理器上继续运行。

在上述每个交叉点时，Windows 必须决定（如果适用的话）在原本运行该线程的逻辑处理器上接下来要运行哪个线程，或者决定接下来用哪颗逻辑处理器运行该线程。逻辑处理器在选择运行一个新线程后，还需要通过上下文切换来切换到新线程。在上下文切换过程中，会保存当前运行中线程所关联的易失性（volatile）处理器状态信息，加载另一个线程的易失性状态信息，然后开始执行新线程。

如前所述，Windows 的调度是在线程粒度上进行的。如何理解这种做法的合理性？可以这样想:进程本身并不运行，它只是提供了自己所包含的线程运行所需的资源和上下文。由于调度决策是严格针对线程进行的，因此完全无须考虑这些线程到底归属于哪个进程。举例来说，如果进程 A 有 10 个可运行线程，进程 B 有 2 个可运行线程，这 12 个线程的优先级相同，那么理论上，每个线程都可以使用 CPU 时间总数的 1/12。也就是说，Windows 并不是将 CPU 时间总量平均分配给进程 A 和进程 B。

## 4.4.2 优先级级别

为了理解线程调度算法，首先必须理解 Windows 所用的优先级级别。Windows 内部使用了从 0 到 31 这 32 个优先级级别（31 是最高优先级），如图 4-7 所示。这些值进行了如下划分。

![](images/page_194_image_20.webp)

<details>
<summary>text_image</summary>

31
16
15
1
0
实时
动态（正常）
零页面线程
</details>

图 4-7 线程优先级级别

(1) 16个实时级别（16到31）。

(2) 16 个可变级别 (0 到 15), 其中级别 0 是为零页面 (zero page) 线程保留的 (见第 5 章)。

线程优先级级别可以从 Windows API 和 Windows 内核这两个角度来分配。Windows API 首先根据创建时所分配的优先级类别将线程进行如下分组（数字代表能被内核识别的内部 PROCESS\_PRIORITY\_CLASS 索引）。

(1) 实时 (4)。
(2) 高 (3)。
(3) 高于正常 (6)。
(4) 正常 (2)。
(5) 低于正常 (5)。
(6) 空闲 (1)。

我们可以使用 SetPriorityClass 这个 Windows API 将进程的优先级类更改为上述一种级别。

随后需要为这些进程中的每个线程分配相对优先级。此时用下列数字代表将要给进程基本优先级应用的优先级增量。

(1) 时间关键 (15)。
(2) 最高 (2)。
(3) 高于正常 (1)。
(4) 正常 (0)。
(5) 低于正常 (-1)。
(6) 最低 (-2)。
(7) 空闲 (-15)。

“时间关键”和“空闲”级别（+15 和-15）也叫作饱和值，它们代表着真正要应用的级别，而非偏移量。这些值可传递给 SetThreadPriority 这个 Windows API，进而更改线程的相对优先级。

因此在 Windows API 中，每个线程都有基本优先级，这个优先级也是其进程优先级类和相对线程优先级综合作用后的结果。在内核中，进程优先级类会使用 PspPriorityTable 全局数组以及前文提到的 PROCESS\_PRIORITY\_CLASS 索引转换为基本优先级，进而分别获得 4、8、13、24、6 和 10 这样的优先级。（这是一种无法更改的固定映射。）随后相对线程优先级将作为“差值”应用给基本优先级。例如，一个最高优先级的线程将获得比其进程的基本优先级高两级的线程基本优先级。

这种从 Windows 优先级到内部 Windows 数值优先级之间的映射关系如图 4-8 和表 4-1 所示。

![](images/page_195_chart_23.webp)

<details>
<summary>bar</summary>

| 优先级类别 | 正常 (动态)优先级::1~6 | 实时优先级::1~31 |
| --- | --- | --- |
| 高优先级类 | 1, 10, 11, 12, 13, 14 | — |
| 高于正常优先级类 | 1, 8, 9, 10, 11 | 15 |
| 正常优先级类 | 1, 6, 7, 8, 9, 10 | 15 |
| 低于正常优先级类 | 1, 4, 5, 6, 7, 8 | 15 |
| 空闲优先级类 | 1, 2, 3, 4, 5, 6 | 15 |
</details>

图 4-8 从 Windows API 角度来看，可用线程优先级的图形化展示

表 4-1 Windows 内核优先级到 Windows API 的映射关系

| 优先级类相对优先级 | 实时 | 高 | 高于正常 | 正常 | 低于正常 | 空闲 |
| --- | --- | --- | --- | --- | --- | --- |
| 时间关键(+饱和) | 31 | 15 | 15 | 15 | 15 | 15 |
| 最高(+2) | 26 | 15 | 12 | 10 | 8 | 6 |
| 高于正常(+1) | 25 | 14 | 11 | 9 | 7 | 5 |
| 正常(0) | 24 | 13 | 10 | 8 | 6 | 4 |
| 低于正常(-1) | 23 | 12 | 9 | 7 | 5 | 3 |
| 最低(-2) | 22 | 11 | 8 | 6 | 4 | 2 |
| 空闲(-饱和) | 16 | 1 | 1 | 1 | 1 | 1 |

无论进程优先级类是什么，时间关键和空闲这两种相对线程优先级的值会始终不变（除非是实时优先级），见表4-1。这是因为Windows API会向内核请求优先级饱和值，为此会传入+16或-16作为所请求的相对优先级。用于计算该值的公式如下（HIGH\_PRIORITY等于31）。

```txt
If Time-Critical: (HIGH_PRIORITY+1) / 2
If Idle: -(HIGH_PRIORITY+1) / 2
```

随后内核会将这些值视作对饱和值的请求，并在 KTHREAD 中设置 Saturation 字段。对于正数饱和值，这会导致线程在自己的优先级类（动态或实时）的基础上获得可能的最高优先级值；对于负数饱和值，则会获得可能的最低优先级值。此外如果随后通过请求更改了进程的基本优先级，将不会影响到这些线程的基本优先级，因为进程代码中的饱和线程会被跳过。

从 Windows API 的角度来看，线程可以设置 7 种级别的优先级（“高”优先级类可设置 6 个类别），见表 4-1。“实时”优先级类实际上可以设置介于 16 和 31 之间的任何优先级类别（见图 4-7）。表中未涉及的标准常数值可通过 -7、-6、-5、-4、-3、3、4、5 和 6 这几个值，将其作为 SetThreadPriority 的参数来指定（见 4.4.2 节中的“实时优先级”）。

无论通过 Windows API（将进程优先级类与相对线程优先级相结合）设置了怎样的线程优先级，对调度器来说，只需要关注最终结果即可。例如，优先级级别 10 可通过两种方式获得:“正常”优先级类进程（8）与线程相对优先级“最高”（+2）相结合，或“高于正常”优先级类进程（10）与线程相对优先级“正常”（0）相结合。从调度器的角度来看，这些设置可以获得相同的优先级值（10），因此这些线程在优先级方面是完全平等的。

虽然一个进程只能有一个基本优先级值，但其中的每个线程可以有两个优先级值:当前值（动态）和基本值。调度决策将基于当前优先级来进行。4.4.6节将介绍，在某些情况下，系统可能会在短时间里提高线程优先级（在从1到15的动态范围内提高）。但Windows绝对不会在“实时”范围（16到31）内调整线程优先级，因此确保了始终可以获得相同的基本和当前优先级。

线程的初始基本优先级是从进程基本优先级继承而来的。默认情况下，进程会从创建自己的进程处继承基本优先级。这种行为可通过 CreateProcess 函数改变，或也可以使用命令行中的 Start 命令来改变。我们还可以在进程创建完成后，使用 SetPriorityClass 函数或各种提供该功能的工具（如任务管理器或 Process Explorer）来更改进程优先级。（右击进程，选择新的优先级类。）例如，可以降低 CPU 密集型进程的优先级，使其不至于影响到常规系统操作。更改进程的优先级可以增大或降低线程优先级，但线程的相对设置始终保持不变。

通常来说，用户应用程序和服务会以“正常”基本优先级启动，因此其中的初始线程通常会在优先级级别8下执行。然而有些Windows系统进程（如会话管理器、服务控制管理器、本地安全身份验证进程）的基本进程优先级略高于默认的“正常”类（8）。这个较高的默认值确保了这些进程中的线程启动时会获得比8这个默认值更高的优先级。

## 1. 实时优先级

对于任何应用程序，我们都可以在一个动态范围内提高或降低线程优先级。然而必须具备提高调度优先级特权（SeIncreaseBasePriorityPrivilege）才能在“实时”范围内调整。注意，很多重要的 Windows 内核模式系统线程都运行在“实时”优先级范围内，因此如果有线程在该范围内运行了很长的时间，可能会阻碍到重要的系统功能（例如内存管理器、缓存管理器，或某些设备驱动程序）。

在使用标准 Windows API 的情况下，一旦某个进程进入实时范围，它的所有线程（哪怕空闲线程）也必须运行在这个实时优先级级别下。因此我们不可能通过标准接口将实时和动态线程混合包含在同一个进程中。这是因为 SetThreadPriority API 需要使用 ThreadBasePriority 信息类调用原生 NtSetInformationThread API，而这个信息类只允许在同一个范围内设置优先级。此外，除非请求来自 CSRSS 或另一个实时进程，否则这个信息类只允许在公认的 Windows API 差值-2 到 2（或时间关键和空闲）之间更改优先级。换句话说，这意味着实时进程可以选择介于 16 到 13 之间的任何线程优先级，而（根据前文表格中所示的情况，）标准 Windows API 相对线程优先级的选择会受到一定限制。

如前所述，使用这种特殊值调用 SetThreadPriority 会导致通过 ThreadActualBasePriority 信息类调用 NtSetInformationThread，而该线程的内核基本优先级可直接设置，并可包含实时进程的动态范围。

![](images/page_197_image_8.webp)

注意 “实时” 这个词并不意味着 Windows 是一种常规意义上的实时操作系统。这是因为 Windows 并未提供真正的实时操作系统基础构造，例如有保障的中断延迟，或让线程获得有保障的执行时间的方式。此处的 “实时” 仅仅意味着 “高于其他一切”。

## 2. 使用工具更改优先级

我们可以使用任务管理器和 Process Explorer 更改（并查看）进程的基本优先级。此外还可以使用 Process Explorer 终止进程中的某个线程（当然，这种操作必须非常慎重）。

借助性能监视器、Process Explorer 或 WinDbg，我们可以查看每个线程的优先级。调整进程优先级有时候会非常有用，但通常来说，我们没必要调整进程中某个特定线程的优先级，因为只有完全了解某个程序的人（也就是该程序的开发者）才能理解进程中各个线程之间的相对重要性。

为进程指定启动优先级类的唯一方法是在 Windows 命令提示符下使用 Start 命令。如果希望某个程序每次都以特定优先级启动，可以创建一个快捷方式，借此使用 Start 命令并配合 cmd /c 来启动该程序。这样即可运行命令提示符，在命令行下执行命令，随后终止命令提示符。例如，若要以“空闲进程”优先级运行 Notepad，可以使用 cmd /c start /low Notepad.exe 这样的快捷方式。

## 实验:查看并指定进程和线程的优先级

若要查看并指定进程和线程的优先级，请执行如下操作。

（1）按照正常方式运行 notepad.exe，例如在命令行窗口中输入 Notepad。
（2）打开任务管理器并切换至 Details 选项卡。
（3）添加 Base Priority 列。任务管理器会使用该列显示优先级类。
（4）在列表中找到 Notepad，此时应该能看到类似图 4-9 所示的界面。
(5) 可以看到, Notepad 进程运行在正常优先级类 (8) 下, 并且任务管理器将空闲优先级类显示为 “低”。
(6) 打开 Process Explorer。
(7) 双击 Notepad 进程打开其属性对话框，随后选择 Threads 选项卡。
(8) 选中第一个线程（如果有多个线程的话），随后可以看到类似图 4-10 所示的界面。

![](images/page_198_image_13.webp)

<details>
<summary>text_image</summary>

File Options View
Processes Performance App history Startup Users Details Services
Name PID Status User name CPU Memory (p... Base priority De ^
MSOIDSVCME.EXE 4144 Running SYSTEM 00 716 K Normal Mi
mipaint.exe 14596 Running pavelly 00 42,712 K Normal Pa
NetworkUXBroker.exe 5248 Running pavelly 00 5,096 K Above nor... Nk
NicSrv.exe 5040 Running LOCAL SERV... 00 7,788 K Normal Mi
inetepad.exe 5348 Running pavelly 00 1,992 K Normal Nk
OfficeClickToRun.exe 3480 Running SYSTEM 00 28,804 K Normal Mi
OneDrive.exe 8912 Running pavelly 00 7,106 K Normal Mi
OneDrive.exe 8952 Running pavelly 00 168,552 K Normal Mi
OUTLOOK.EXE 10930 Running pavelly 00 117,716 K Normal Mi
POWERPNT.EXE 1124 Running pavelly 00 78,000 K Normal Mi
powershell.exe 12926 Running pavelly 00 49,972 K Normal Wi
Powerchart.exe 6956 Running LOCAL SERV 00 4,166 K Normal Pw
Fewer details End task
</details>

图 4-9 在列表中找到 Notepad 所示的界面

![](images/page_198_image_15.webp)

<details>
<summary>text_image</summary>

Performance Graph
Disk and Network
CPU Graph
Performance
Performance Graph
Disk and Network
Count: 4
TID	CPU	Cycle Delta	Start Address
16108	MICROS-2.DLU_threadstation
15632	nddl.dtlTppWorkerThread
16492	nddl.dtlTppWorkerThread
< Backlock
Thread ID:	31940	Sick	Module
Start Time:	09:14:52	27-May-16
Status:	WattUserRequest Ease Priority:	8
Kernel Time:	0:00:00,312	Dynamic Priority:	10
User Time:	0:00:00,125	I/O Priority:	Normal
Context Switches:	10,020	Memory Priority:	5
Cycles:	1,228,064,470	Ideal Processors:	0
Previsions:	KB	Singend
OK	Cancel
</details>

图 4-10 选中第一个线程

（9）注意该线程的优先级。其基本优先级为8，但当前（动态）优先级为10。（4.4.6节将讨论优先级增加的原因）。
(10) 如果愿意, 可以在这里挂起并终止该线程。(当然这两类操作都应慎重。)
（11）在任务管理器中右击 Notepad 进程，选择 Set Priority，随后设置为 High，如图 4-11 所示。
（12）接受确认对话框的提示，返回 Process Explorer。请注意线程的优先级已经变为高（13）这个新类别。其动态优先级也相应有所提高，如图 4-12 所示。

![](images/page_198_image_22.webp)

<details>
<summary>text_image</summary>

C:\WINDOWS\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\DATA\Data
NisService 5040 Running pavery 00
Inotepad.exe 5348 Running pavery 00
Office End task SYSTEM 00
OneD End process tree pavery 00
OneD Set priority Realtime
OUTL Set affinity High
Analyze wait chain Above normal
Fev Debug Normal Below normal Low
UAC virtualization
Create dump file
</details>

图 4-11 设置优先级

![](images/page_198_image_24.webp)

<details>
<summary>text_image</summary>

Image Performance Performance Graph Disk and Network
CPU Graph Threads TOP/TP Security Environment Strings
Count: 4
TID CPU Cycles Delta Start Address
18107 18107 18107 18107 18107 18107
18108 MICPOS-2.DLL Threaddensity
15632 rfdB dftTipoWorkerThread
16492 rfdB dftTipoWorkerThread
Thread #: 18107
Start Times: 05:14:52 27-May-15
Stats: WaltWriterRequest Base Priority: 15
Kernel Time: 0:00:00..312 Dynamic Priority: 15
User Time: 0:00:00..125 U/O Priority: Normal
Context Switches: 10,821 Memory Priority: 5
Cycles: 1,247,417,631 Ideal Processor: 0
Block Module
Premisions ER Spacing
OK Cancel
</details>

图 4-12 动态优先级也相应有所提高

(13) 在任务管理器中将优先级类改为 Realtime。(必须是本机管理员才能执行该操作。此外也可以在 Process Explorer 中执行该改动。)

（14）在 Process Manager 中可以发现，该线程的基本和动态优先级都已变为 24，如图 4-13 所示。别忘了，内核永远不会对实时优先级范围内的线程应用优先级提升。

![](images/page_199_image_4.webp)

<details>
<summary>text_image</summary>

Figure 5346 Properties
Image
GPU Graph
Performance
Threads
Performance Graph
Disk and Network
TCP/DP
Security
Environment
Strings
Count: 4
TIO
CPU
Cycles Delta
Start Address:
10108
MICROS-2.DLLJ_threadstarter:
15632
ndtl.dllTypWorker Thread
16432
ndtl.dllTypWorker Thread
< >
Thread ID:
11940
Start Time:
09:14:52 27-May-16
State:
WarmWr.UserRequest
Base Priority:
24
Kernel Time:
0:00:00.312
Dynamic Priority:
24
User Time:
0:00:00.125
I/O Priority:
Normal
Context Switches:
11,902
Memory Priority:
5
Cycles:
1,277,393,678
Ideal Processor:
0
Permissions
Fill
Surgend
OK
Cancel
</details>

图 4-13 该线程的基本和动态优先级已变为 24

## Windows 系统资源管理器

Windows Server 2012 R2 Standard Edition 和更高版本的 SKU 包含一个名为 Windows 系统资源管理器（Windows System Resource Manager，WSRM）的可选安装组件。该组件可供管理员配置策略，进而为进程设置 CPU 利用率、相关性和内存限制（物理和虚拟内存）。WSRM 还可以创建资源利用率报表，这种报表可供用户统计并检查服务级别协议。

这种策略可以应用给特定应用程序(在包含或不包含命令行参数的情况下进行映像文件名匹配)、用户或组。策略可以根据计划在特定时间内生效，或始终生效。

在设置好管理特定进程的资源分配策略后，WSRM 服务会监视被管理进程的 CPU 用量，并在进程不符合目标 CPU 分配方案时调整进程的基本优先级。

物理内存限制会使用 SetProcessWorkingSetSizeEx 函数为工作集设置硬性最大值。虚拟内存限制则是通过由该服务检查进程所用私有虚拟内存实现的。（有关这些内存限制的解释请参阅第 5 章。）当超出限制后，WSRM 根据配置可以终止进程，或将事件日志写入事件。该行为可用于检测进程的内存泄露，以避免此类进程耗尽系统中所有可用的已提交内存。注意，WSRM 的内存限制无法适用于地址窗口扩展（Address Windowing Extension，AWE）内存、大页面内存或内核内存（非换页或换页内存池）。（有关这些术语的介绍请参阅第 5 章。）

## 4.4.3 线程的状态

在介绍线程调度算法前，首先必须理解线程可能所处的不同执行状态。线程的状态如下。

(1) 就绪 (ready)。处于就绪状态的线程正在等待执行, 或在等待完成后被换入 (in-swapped)。在查找要执行的线程时, 调度程序将仅考虑处于就绪状态的线程。

（2）延迟就绪（deferred ready）。该状态代表线程已被选择在特定处理器上运行，但尚未开始运行。该状态的存在，使得内核能够保持调度数据库被每颗处理器锁锁定的时间长度维持在最小范围内。
（3）待命（standby）。处于该状态的线程已被选中，随后在特定处理器上运行。在满足正确条件后，调度程序将针对该线程执行上下文切换。系统中每颗处理器只能有一个处于待命状态的线程。注意，线程真正开始执行前，可能会在处于待命模式时就被抢占掉（例如在待命线程开始执行前，有更高优先级的线程变得可以运行了）。
（4）运行中（running）。调度程序针对线程执行上下文切换后，线程将进入运行中状态并开始执行。线程的执行将持续进行，直到量程到期（随后将执行相同优先级并且已经就绪的其他线程）、被更高优先级的线程抢占、该线程终止、该线程放弃执行，或该线程自愿进入等待中状态为止。
(5) 等待中 (waiting)。线程可通过多种方式进入等待中状态, 例如线程自愿等待一个对象以便与其同步执行, 操作系统代表线程进行等待 (例如为了处理分页 I/O), 或某个环境子系统可以让线程自行挂起。当线程的等待结束后, 根据其优先级, 线程可能立即开始运行, 或重新恢复为就绪状态。
(6) 转换 (transition)。如果线程已执行就绪, 但其内核栈从内存中被换出, 此时线程将处于转换状态。在内核栈重新换入内存后, 线程将进入就绪状态。(线程栈的详细讨论请参阅第 5 章)。
(7) 已终止 (terminated)。执行完毕的线程将进入该状态。线程被终止后，执行体线程对象（用于在系统内存中描述该线程的数据结构）可能会被释放，或者也可能不释放。对象管理器可通过策略决定何时删除该对象。例如，如果还有指向该线程的未关闭句柄，对象将继续保留。如果被其他线程明确终止（例如调用 TerminateThread 这个 Windows API），线程也可以从其他状态直接进入已终止状态。
（8）已初始化（initialized）。当线程创建完成后，内部将使用该状态。

线程在不同状态之间转换的过程如图 4-14 所示。图中的数值代表每个状态的内部值，该数值可通过诸如性能监视器等工具查看。就绪和延迟就绪状态在图中表示为同一种状态。这也反映了这样一种事实:延迟就绪状态充当了调度例程的临时占位符。待命状态同样适用于这种情况。这些状态通常始终只能持续很短的时间。处于这些状态的线程始终会快速在就绪、运行中或等待中状态之间转换。

![](images/page_200_image_11.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Init (0)"] --> B["Ready, (1)\nDeferred Ready (7)"]
  B --> C["Standby (3)"]
  C --> D["Ruling (2)"]
  D --> E["Terminate (4)"]
  D --> F["Waiting (5)"]
  F --> G["Transition (6)"]
  G -->|"内核栈换入"| B
  C -->|"抢占"| B
  D -->|"抢占，量程结束"| B
  F -->|"内核栈换出"| G
```
</details>

图 4-14 线程在不同状态之间转换的过程

## 实验:线程调度状态的改变

我们可以通过 Windows 性能监视器工具查看线程调度状态的改变。如果要对多线程应用程序进行调试，但不确定进程中所运行的线程的状态，该工具将提供很大的帮助。若要使用性能监视器工具查看线程调度状态的改变，请执行如下操作。

(1) 下载 CPU Stress 工具。
(2) 运行 CPUSTRES.exe。此时线程 1 将被激活。

(3) 从列表中选择线程 2, 单击 Activate 按钮, 或右击并从上下文菜单中选择 Activate, 借此激活线程 2。此时该工具应显示类似图 4-15 所示的界面。

![](images/page_201_image_8.webp)

<details>
<summary>text_image</summary>

File Process Thread Options Help
Process Affinity: 11111111
Process Priority Class: Normal
# ID	Active?	Activity	Priority	Ideal CPU	Affinity
1	2708.Yes	Low	Normal	3	11111111
2	14852.Yes	Low	Normal	5	11111111
3	16848	.Low	Normal	7	11111111
4	14084	.Low	Normal	0	11111111
</details>

图 4-15 激活线程 2 所示的界面

(4) 单击 Start 按钮，输入 perfmon 启动性能监视器工具。
(5) 如果有必要, 请选择图表视图。随后移除原有的 CPU 计数器。
(6) 右击图表，并在弹出的菜单中选择 Properties。
(7) 单击 Graph 选项卡, 将图表的垂直比例最大值改为 7。(图 4-14 所示的不同状态会关联从 0 到 7 的不同数值。) 随后单击 OK 按钮。
(8) 单击工具栏上的 Add 按钮打开 Add Counters 对话框。
(9) 选择 Thread 性能对象，随后选择 Thread State 计数器。
(10) 选中 Show description 选项，以便查看有关该值的定义，如图 4-16 所示。

![](images/page_201_image_18.webp)

<details>
<summary>text_image</summary>

Show description
OK	Cancel
Description:
Thread State is the current state of the thread. It is 0 for Initialized, 1 for Ready, 2 for Running, 3 for Standby, 4 for Terminated, 5 for Wait, 6 for Transition, 7 for Unknown. A Running thread is using a processor; a Standby thread is about to use one. A Ready thread wants to use a processor, but is waiting for a processor because none are free. A thread in Transition is waiting for a resource in order to execute, such as waiting for its execution stack to be paged in from disk. A Waiting thread has no use for the processor because it is
</details>

图 4-16 选中 Show description 选项

(11) 在实例框中选择&lt;All instances&gt;，随后输入 cpustres 并单击 Search 按钮。
(12) 选中前 3 个 cpustres 线程 (cpustres/0、cpustres/1 和 cpustres/2)，并单击 Add 按钮，如图 4-17 所示。单击 OK 按钮。线程 0 应处于状态 5（等待中），因为这是 GUI 线程，正等待用户输入。线程 1 和线程 2 应在状态 2 和状态 5（运行中和等待中）之间切换。（线程 1 可能隐藏在线程 2 之后，因为它们的运行使用了相同活动级别和优先级。）
(13) 重新回到 CPU Stress, 右击线程 2, 从上下文菜单中选择 Busy。随后应该可以看到, 线程 2 比线程 1 更频繁地处于状态 2 (运行中) 下, 如图 4-18 所示。

![](images/page_202_chart_2.webp)

<details>
<summary>line</summary>

| Time | Thread State (1) | Thread State (2) |
| --- | --- | --- |
| 10:52:53 | 1.0 | 1.0 |
| 10:53:05 | 1.0 | 1.0 |
| 10:51:35 | 1.0 | 1.0 |
| 10:51:45 | 1.0 | 1.0 |
| 10:51:55 | 1.0 | 1.0 |
| 10:52:05 | 1.0 | 1.0 |
| 10:52:15 | 1.0 | 1.0 |
| 10:52:25 | 1.0 | 1.0 |
| 10:52:35 | 1.0 | 1.0 |
| ... | N/A | N/A |
| Last | N/A | N/A |
</details>

图 4-17 选中前 3 个 cpustres 线程

![](images/page_202_chart_4.webp)

<details>
<summary>line</summary>

| Time | Thread State (1) | Thread State (2) |
| --- | --- | --- |
| 10:54:33 | 1.0 | 1.0 |
| 10:54:45 | 1.0 | 1.0 |
| 10:54:55 | 1.0 | 1.0 |
| 10:55:05 | 1.0 | 1.0 |
| 10:55:15 | 1.0 | 1.0 |
| 10:55:25 | 1.0 | 1.0 |
| 10:55:35 | 1.0 | 1.0 |
| 10:54:05 | N/A | N/A |
| 10:54:15 | N/A | N/A |
| ... | N/A | N/A |
| 10:54:32 | N/A | N/A |
</details>

图 4-18 线程 2 比线程 1 更频繁地处于状态 2

(14) 右击线程 1，并在弹出的菜单中选择活动级别为 Maximum。随后对线程 2 重复该操作。现在这两个线程都将更频繁地处于状态 2 下，因为它们实际上是以无限循环的方式运行的，如图 4-19 所示。

![](images/page_202_chart_7.webp)

<details>
<summary>line</summary>

| Time | Value (Left) | Value (Right) |
| --- | --- | --- |
| 10:57:53 | 5.00 | 5.00 |
| 10:58:15 | 2.0 | 2.0 |
| 10:56:45 | — | 5.00 |
| 10:56:55 | — | 5.00 |
| 10:57:25 | — | 5.00 |
| 10:57:52 | — | 5.00 |
</details>

图 4-19 这两个线程都将更频繁地处于状态 2 下

如果在单处理器系统上执行上述操作, 那么情况将有所不同。因为只有一颗处理器, 同一时间只能执行一个线程, 所以会看到这两个线程在状态 1 (就绪) 和状态 2 (运行中) 之间轮流切换, 如图 4-20 所示。

![](images/page_203_chart_3.webp)

<details>
<summary>line</summary>

| Time | Thread State |
| --- | --- |
| 11:01:13 | 1.0 |
| 11:01:25 | 1.0 |
| 10:59:55 | 1.0 |
| 11:00:05 | 1.0 |
| 11:00:15 | 1.0 |
| 11:00:25 | 1.0 |
| 11:00:35 | 1.0 |
| 11:00:45 | 1.0 |
| 11:00:55 | 1.0 |
| ... | 1.0 |
</details>

图 4-20 这两个线程在状态 1（就绪）和状态 2（运行中）之间轮流切换

(15) 如果使用多处理器系统 (概率很高), 则可以这样操作以看到相同的结果: 打开任务管理器, 右击 CPUSTRES 进程, 在弹出的菜单中选择 Set Affinity, 然后只选择一颗处理器 (具体选择哪颗不重要), 如图 4-21 所示。(或者也可以在 CPU Stress 中打开 Process 菜单, 然后选择 Affinity 即可实现相同效果。)

(16) 还可以做另外一个尝试。在现有设置下返回 CPU Stress, 右击线程 1, 选择优先级为 Above Normal。随后可以看到线程 1 开始连续运行 (处于状态 2), 线程 2 始终处于就绪状态 (状态 1), 如图 4-22 所示。这是因为只有一颗处理器, 所以一般来说优先级更高的线程将总是胜出。然而我们可能会不时地看到线程 1 的状态变为就绪。这是因为每 4s 左右, “忍饥挨饿” 的线程将获得提升, 使其可以短暂运行片刻。(通常图表中无法体现这个变化, 因为性能监视器的粒度最细只能到 1s, 精度不足无法体现。) 4.4.6 小节将进一步介绍这个话题。

![](images/page_203_image_7.webp)

<details>
<summary>text_image</summary>

Procesors affinity
Which processors are allowed to run "CPUSTRES.EXE?"
□ <All Processors>
☑ CPU 0
□ CPU 1
□ CPU 2
□ CPU 3
□ CPU 4
□ CPU 5
□ CPU 6
□ CPU 7
OK	Cancel
</details>

图 4-21 选择一颗处理器

![](images/page_203_chart_9.webp)

<details>
<summary>line</summary>

| Metric | Value |
| --- | --- |
| Last | 5.000 |
| Average | 5.000 |
| Minimum | 5.000 |
| Maximum | 5.000 |
| Duration | 1:40 |
</details>

图 4-22 线程的状态不时地发生变化

## 4.4.4 调度程序数据库

为了做出线程调度决策，内核维护了一组总称为调度程序数据库（dispatcher database）的数据结构。调度程序数据库会跟踪哪些线程正等待执行，以及哪颗处理器正在执行哪些线程。

为了提高可缩放性以及线程调度的并发性，Windows 多处理器系统为每颗处理器提供了一个调度程序就绪队列，以及一个共享的处理器组队列，如图 4-23 所示。借此，每颗 CPU 即可检查共享给自己的就绪队列，进而了解接下来需要执行的线程，而无须锁定整个系统范围的就绪队列。

![](images/page_204_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Group1["组1\n(CPU 0、1、2)\n就绪队列"]
    direction TB
  P1["P1"] --> T1["T1"]
  T1 --> T2["T2"]
  T2 --> T3["T3"]
  P2["P2"] --> T4["T4"]
  T4 --> T5["T5"]
  T5 --> T6["T6"]
  end

  subgraph Group2["组2\n(CPU 3、4、5)\n就绪队列"]
    direction TB
  P2 --> T4
  T4 --> T5
  T5 --> T6
  end

  subgraph Note1["就绪摘要"]
    direction TB
    P1 -.-> Note1
    T2 -.-> Note1
    T3 -.-> Note1
    P2 -.-> Note2
  end

  Note1 --> Note2
  Note2 --> Note3
  Note3 --> Note4
  Note4 --> Note5
  Note5 --> Note6
```
</details>

图 4-23 Windows 多处理器调度程序数据库（此图以有 6 颗处理器的系统为例。
P 代表处理器，T 代表线程）

Windows 8 和 Windows Server 2012 之前版本的 Windows 使用每颗处理器就绪队列和每颗处理器就绪摘要，这些信息都存储在处理器控制块（Processor Control Block，PRCB）结构中。（若要查看 PRCB 中的字段，请在内核模式调试器中运行 dt nt!\_kprcb。）从 Windows 8 和 Windows Server 2012 开始，为处理器组提供了共享的就绪队列和就绪摘要。这样系统即可更好地决定，对于处理器组中的众多处理器，接下来具体要使用哪一颗。（每 CPU 就绪队列依然存在，主要用于具备相关性约束的线程。）

![](images/page_204_image_8.webp)

注意 这种共享的数据结构必须受到保护 [使用旋转锁（spinlock）], 因此处理器组不能太大。通过这种方式, 队列的争用就不那么重要了。在当前的实现中, 处理器组最多可包含 4 颗逻辑处理器。如果逻辑处理器数量超过 4 颗, 那么将创建多个处理器组, 并将所有可用处理器平分给所有处理器组。例如, 在包含 6 颗处理器的系统中, 将创建两个处理器组, 每个组包含 3 颗处理器。

就绪队列、就绪摘要以及其他相关信息都存储在 PRCB 中一个名为 KSHARED\_READY\_QUEUE 的内核结构中。虽然每颗处理器都具备该数据结构，但每颗处理器中仅第一颗处理器会使用该数据结构，并将其与同一个组中的其他处理器共享。

调度程序就绪队列（KSHARED\_READY\_QUEUE 中的 ReadListHead）包含处于就绪状态，等待调度执行的线程信息。总共有 32 个优先级级别，每个级别有一个队列。为了更快速地选择要运行或抢占的线程，Windows 维护了一种名为就绪摘要（ReadySummary）的 32 位掩码。该掩码中设置的每个位均代表该优先级级别下，就绪队列中的一个或多个线程（位 0 代表优先级 0，位 1 代表优先级 1，以此类推）。

系统并不会扫描每个就绪列表以查看它是否为空(这会让调度决策所需的时间取决于不同优先级线程的数量)，而是会以原生处理器命令的方式执行单个位的扫描，借此找到所设置的最高位。这样无论就绪队列中包含多少个线程，都可以用固定时长完成操作。

调度程序数据库可通过将 IRQL 提升至 DISPATCH\_LEVEL(2)进行同步。（有关中断优先级级别，即 IRQL 的详细介绍，参见第 6 章。）使用这种方式提升 IRQL 可以防止其他线程打断处理器的线程调度过程，因为正常情况下，线程都运行在 IRQL 0 或 IRQL 1 下。然而除了提升 IRQL，还有其他工作需要完成，因为其他处理器也可以同时提升至相同 IRQL 并试图根据自己的调度程序数据库来运行。Windows 通过何种方式对调度程序数据库进行同步访问？相关内容参见 4.4.13 节。

## 实验:查看就绪的线程

我们可以使用内核模式调试器的!ready 命令查看就绪线程列表。该命令可显示每个优先级级别下已经就绪可以运行的线程或线程列表。在包含 4 颗逻辑处理器的 32 位计算机上，该命令的输出结果如下所示。

```txt
0: kd> !ready
KSHARED_READY_QUEUE 8147e800: (00) ******
SharedReadyQueue 8147e800: Ready Threads at priority 8
    THREAD 80af8bc0 Cid 1300.15c4 Teb: 7ffdb000 Win32Thread: 00000000 READY on processor 80000002
    THREAD 80b58bc0 Cid 0454.0fc0 Teb: 7f82e000 Win32Thread: 00000000 READY on processor 80000003
SharedReadyQueue 8147e800: Ready Threads at priority 7
    THREAD a24b4700 Cid 0004.11dc Teb: 00000000 Win32Thread: 00000000 READY on processor 80000001
    THREAD albad040 Cid 0004.096c Teb: 00000000 Win32Thread: 00000000 READY on processor 80000001
SharedReadyQueue 8147e800: Ready Threads at priority 6
    THREAD albad4c0 Cid 0004.0950 Teb: 00000000 Win32Thread: 00000000 READY on processor 80000002
    THREAD 80b5e040 Cid 0574.12a4 Teb: 7fc33000 Win32Thread: 00000000 READY on processor 80000000
SharedReadyQueue 8147e800: Ready Threads at priority 4
    THREAD 80b09bc0 Cid 0004.12dc Teb: 00000000 Win32Thread: 00000000 READY on processor 80000003
SharedReadyQueue 8147e800: Ready Threads at priority 0
    THREAD 82889bcO Cid 0004.0008 Teb: 000000OWin32Thread: 0OOOOOOO READY on processor 8OOOOOOO
Processor 0: No threads in READY state
Processor 1: No threads in READY state
Processor 2: No threads in READY state
Processor 3: No threads in READY state
```

处理器的编号前添加了“0x8000000”的字样，不过其实际编号依然非常直观。第一行显示了KSHARED\_READY\_QUEUE的地址，并用括号显示了处理器组的编号（输出结果中的“00”），随后用图形的方式（4个星号）显示了特定组中的处理器。

最后 4 行输出结果看起来比较奇怪，似乎没有任何线程处于就绪状态，感觉与前文的输出结果自相矛盾。其实这几行代表了相对于 PRCB 中较老的 DispatcherReadyListHead 成员已经就绪的线程，因为每颗处理器就绪队列仅限在相关性方面受到限制（被设置为只能使用处理器组中的部分处理器运行）的线程使用。

我们还可以使用!ready 命令提供的地址对 KSHARED\_READY\_QUEUE 进行转储。

```txt
0: kd> dt nt!_KSHARED_READY_QUEUE 8147e800
+0x000 Lock          : 0
+0x004 ReadySummary     : 0x1d1
+0x008 ReadyListHead    : [32] _LIST_ENTRY [ 0x82889c5c - 0x82889c5c ]
+0x108 RunningSummary   : [32] "???"
+0x128 Span             : 4
+0x12c LowProcIndex    : 0
+0x130 QueueIndex      : 1
+0x134 ProcCount         : 4
+0x138 Affinity       : 0xf
```

ProcCount 成员显示了共享处理器组中的处理器数量（本例中为 “4”）。另外，请注意 ReadySummary 值 0x1d1。该值可转换为二进制数 111010001。从右边第一位开始向左阅读该二进制值，这个值代表线程分别处于优先级 0、4、6、7、8 下，这也与前文的输出结果相符。

## 4.4.5 量程

前文提到，量程（quantum）是指在 Windows 检查是否有相同优先级的其他线程等待运行前，一个线程可运行的时间长度。如果一个线程的量程已结束，并且该优先级下没有其他线程，Windows 将允许该线程继续运行一个量程。

在客户端版本 Windows 中，默认情况下线程可运行两个时钟间隔。在服务器系统中，默认情况下线程可运行 12 个时钟间隔（更改这些值的方法见 4.4.5 节的“量程的控制”）。服务器系统默认使用更大的默认值，这是为了尽可能减少上下文切换次数。通过使用更长的量程，服务器应用程序一旦在收到客户端请求被唤醒后，会有更大可能在量程时段内完成请求并重新进入等待状态。

不同硬件平台的时钟间隔长度有所不同。时钟中断的频率取决于 HAL 而非内核。例如，大部分 x86 单处理器的时钟间隔约为 10ms（不过要注意，Windows 已不再支持此类计算机，此处仅仅是用作示例），大部分 x86 和 x64 多处理器的时钟间隔约为 15ms。时钟间隔信息以纳秒为单位存储在内核变量 KeMaximumIncrementas 中。

虽然线程会以时钟间隔作为单位来运行，但系统并不使用时钟计数来衡量线程到底运行了多久，以及量程是否已到期。这是因为线程的运行时间统计是基于处理器周期进行的。系统启动时，会将以赫兹（Hz）为单位的处理器速度（每秒的CPU周期数）乘以单个时钟周期的秒数（基于前文提到的KeMaximumIncrement值），借此计算出每个量程的等效时钟周期数。该值会存储在内核变量KiCyclesPerClockQuantum中。

这种记账方式导致线程的量程长短并不取决于时钟周期数，而是要运行一个量程目标(target)，这种估计值代表了运行过程中，线程可以使用的CPU周期数。该目标应等于和时钟间隔等价的处理器周期数。这是因为如前所述，每个量程所对应的时钟周期数量的计算是基于时钟间隔计时器频率的，这一点可通过下文的实验证实。不过也要注意，处理中断所用的周期并不会记录为线程时间，因此实际的时钟周期可能会更长一些。

## 实验:确定时钟间隔频率

Windows 的 GetSystemTimeAdjustment 函数可以返回时钟间隔。若要确定时钟间隔，请运行 Sysinternals 提供的 Clockres 工具。在四核 64 位 Windows 10 系统中，该工具的输出结果如下。

```txt
C:\>clockres

ClockRes v2.0 - View the system clock resolution
Copyright (C) 2009 Mark Russinovich
SysInternals - www.sysinternals.com

Maximum timer interval: 15.600 ms
Minimum timer interval: 0.500 ms
Current timer interval: 1.000 ms
```

由于多媒体计时器（multimedia timer），当前间隔可能低于最大（默认）时钟间隔。多媒体计时器主要被诸如timeBeginPeriod和timeSetEvent等函数用于接收回调，最佳情况下这种回调的间隔为1ms。这导致需要对内核间隔计时器进行全局重编程，因此调度器会以更高频率的间隔唤醒，这可能会降低系统性能，但在任何情况下都不会影响到量程的长度。

此外还可以使用内核全局变量 KeMaximumIncrement 读取该值，如下所示（下列输出和前文的输出并非来源于同一个系统）。

```txt
0: kd> dd nt!KeMaximumIncrement L1
814973b4 0002625a
0: kd> ? 0002625a
Evaluate expression: 156250 = 0002625a
```

该值也对应于默认的 15.6ms。

## 1. 量程的计算

每个进程都在进程控制块（KPROCESS）中有一个量程重置值。在进程中新建线程时，会使用该值并将其复制到线程控制块（KTHREAD）中，并用它为新线程设置新的量程目标。量程重置值会存储为量程单元（下文会介绍），随后将其与每个量程的时钟周期数量相乘，即可得到量程目标。

线程运行过程中，会针对诸如上下文切换、中断、某些调度决策等不同事件统计所用的 CPU 时钟周期。如果在某个时钟间隔计时器中断发生时，所统计的 CPU 时钟周期数已经达到（或超过）量程目标，将触发量程结束处理。如果有其他相同优先级的线程正等待运行，将通过上下文切换开始处理就绪队列中的下一个线程。

从内部来看，一个量程单元等于一个时钟计时周期（clock tick）的三分之一。也就是说，一个时钟计时周期等于3个量程。这意味着在客户端Windows系统中，线程的量程重置值为 $6(2 \times 3)$，而服务器系统的量程重置值为 $36(12 \times 3)$。因此对于前文提到的KiCyclesPerClockQuantum 值，计算过程中最后要除以 3，因为原始值只能代表每个时钟间隔计时器计时周期内 CPU 时钟周期的数量。

在内部将量程存储为时钟计时周期的分数倍，而非整数倍，这种做法的原因在于，要在 Windows Vista 之前版本的 Windows 中实现减少等待完成时的部分量程。之前版本的系统使用时钟间隔计时器决定量程是否到期。如果不进行这样的调整，线程的量程很有可能永远无法减少。举例来说，如果线程已经运行并进入等待状态，随后再次运行并再次进入等待状态，但每次在时钟间隔计时器触发时该线程都不是当前运行的线程，那么该线程运行过程中将永远无法从量程中扣减实际运行的时间。但由于现在线程的运行时间将使用 CPU 时钟周期而非量程来进行计算，并且这一过程不再依赖时钟间隔计时器，因此这个调整也就不再需要了。

## 实验:确定每个量程的时钟周期数

Windows 无法通过任何函数暴露每个量程的时钟周期数。不过通过给出的计算方式和相关介绍，我们可以使用下列方法，通过诸如 WinDbg 等内核模式调试器的本地调试模式自行确定。

(1) 获取 Windows 检测到的处理器频率。为此可以使用 PRCB 的 MHz 字段所存储的值, 该值可通过!cpuinfo 命令查看。例如在一台四核处理器, 运行于 2794 兆赫兹 (MHz) 频率下的系统中, 可以看到如下输出结果。

```txt
lkd> !cpuinfo

CP F/M/S Manufacturer MHz PRCB Signature MSR 8B Signature Features
0 6,60,3 GenuineIntel 2794 ffffffff00000000 >ffffffff00000000<a3cd3fff
1 6,60,3 GenuineIntel 2794 ffffffff00000000 a3cd3fff
2 6,60,3 GenuineIntel 2794 ffffffff00000000 a3cd3fff
3 6,60,3 GenuineIntel 2794 ffffffff00000000 a3cd3fff
```

（2）将该数值转换为赫兹（Hz）数。这也是系统中的处理器每秒钟产生的CPU时钟周期数。本例中为每秒2794000000个周期。

（3）使用 Clockres 获取系统中的时钟间隔。该数值衡量了时钟被触发前等待的时长。在本例所用的系统中，这个间隔为 15.625ms。

(4) 将该数值转换为每秒产生的时钟间隔计时器触发的次数。1s 等于 1000ms，因此将第 (3) 步得到的数字除以 1000。那么可知本例中计时器每 0.015625s 触发一次。

(5) 将这个数字与在第 (2) 步得到的每秒产生的周期数相乘。那么本例中每个时钟间隔将经过 43656250 个周期。

(6) 别忘了, 每个量程单元是一个时钟间隔的三分之一, 因此要将周期数除以 3。这就得到了 14528083, 即十六进制的 $0 \times \mathrm{DE0C} 13$ 。对于运行在 $2794 \mathrm{MHz}$ 频率下, 时钟间隔约为 $15.6 \mathrm{~ms}$ 的系统, 每个量程单位将对应 14528083 个时钟周期。

(7) 若要验证计算结果, 可转储系统中的 KiCyclesPerClockQuantum 值。结果应该完全匹配 (或由于舍入误差而极为接近)。

```txt
1kd> dd nt!KiCyclesPerClockQuantum L1
8149755c 00de0c10
```

## 2. 量程的控制

所有进程的线程量程都可更改，但只能选择如下两种设置之一:短设置（2个时钟计时周期，客户端系统的默认值）；长设置（12个时钟计时周期，服务器系统的默认值）。

![](images/page_209_image_4.webp)

注意 如果在长设置量程系统中使用作业对象，还可以为作业中的进程选择其他量程值。

若要更改该设置，请右击桌面上的此电脑图标。或者在 Windows 资源管理器中选择

Properties, 单击 Advanced System Settings, 单击 Advanced 选项卡, 随后单击 Performance 选项下的 Settings 按钮, 然后再次打开另一个 Advanced 选项卡。随后将看到图 4-24 所示的对话框。

该对话框包含两个关键选项。

（1）Programs。该设置将使用短的可变量程，是客户端版本 Windows（以及其他类客户端版本，如移动设备、Xbox、HoloLens 等）的默认值。如果在服务器系统上安装终端服务并将该服务器配置为应用程序服务器，那么也将使用该设置，这样使用终端服务器的用户就可以获得与桌面或客户端系统相同的量程设置。如果使用 Windows Server 作为桌面操作系统，也可以手动选择该选项。

(2) Background services。该设置将使用长的固定量程，是服务器系统的默认值。唯有在将工作站充当服

![](images/page_209_image_11.webp)

<details>
<summary>text_image</summary>

Performance Options
Visual Effects Advanced Data Execution Prevention
Processor scheduling
Choose how to allocate processor resources.
Adjust for best performance of:
● Programs ○ Background services
Virtual memory
A paging file is an area on the hard disk that Windows uses as if it were RAM.
Total paging file size for all drives: 1024 MB
Change...
OK Cancel 20%
</details>

图 4-24 Performance Options 对话框中的量程配置

服务器系统的时候,才有必要对工作站系统选择该选项。不过由于该选项的改动会立刻生效,因此也可以在计算机需要运行后端或服务器类的工作负载时再选择该选项。例如,如果需要长时间运行计算、编码或建模模拟等任务,甚至可能需要彻夜运行时,即可在夜间选择Background services选项,并在白天重新设置为Programs模式。

## 3. 可变量程

如果启用可变量程，此时会将可变量程表（PspVariableQuantums）中存储的，由6个量程成员组成的数组载入由PspComputeQuantum函数使用的PspForegroundQuantum表（一种三元素数组）中。其算法会根据进程是否为前台进程（也就是说，是否包含拥有桌面前台窗口的线程）来选择最合适的量程索引。如果不是这种情况，将选择索引0，该索引值对应了前文介绍的默认线程量程。对于前台进程，该量程索引将等同于优先级分离值。

该优先级分离值决定了调度器应用给前台线程的优先级提升（见 4.4.6 节），因此可与量程的相应扩展实现配对。每额外增加一个优先级级别（最多 2 级），线程即可额外获得一个量程。举例来说，如果线程获得了一个优先级级别的提升，那么也将额外获得一个量程。默认情况下，Windows 会对前台线程设置可行的最大优先级提升，这意味着其优先级分离值为 2，因而会选择可变量程表中的量程索引 2。结合起来，这会导致线程额外获得两个量程，共有 3 个可用量程。

表 4-2 描述了根据量程索引和不同量程配置，可以额外获得的量程值（别忘了，这些数值均以一个时钟计时周期的 1/3 为单位）。

表 4-2 量程值

<table><tr><td></td><td colspan="3">短量程索引</td><td colspan="3">长量程索引</td></tr><tr><td>可变</td><td>6</td><td>12</td><td>18</td><td>12</td><td>24</td><td>36</td></tr><tr><td>固定</td><td>18</td><td>18</td><td>18</td><td>36</td><td>36</td><td>36</td></tr></table>

因此在客户端系统中将一个窗口切换到前台后，包含了该前台窗口所属线程的进程中的所有线程将获得3倍的量程。前台进程中的线程可运行6个时钟计时周期的量程，而其他进程中的线程依然只能获得默认客户端量程，即两个时钟计时周期。通过这种方式，当我们从CPU密集型进程切出后，新的前台进程将按比例获得更多CPU时间。这是因为当它的线程运行时，将获得比后台线程更长的轮流运行时间（这里依然需要假设前台和后台进程的优先级相同）。

## 4. 与量程设置有关的注册表值

前文介绍过，在图形界面下修改量程设置的选项实际上修改了注册表 HKLM\SYSTEM\CurrentControlSet\Control\PriorityControl 键下的 Win32PrioritySeparation 值。除了指定线程量程的相对长度（长或短），该注册表值还决定了是否使用可变量程和优先级分离（如你所见，启用可变量程后进而决定了要使用的量程索引）。该值包含 6 个位，分为 3 个 2 位字段，如图 4-25 所示。

图 4-25 所示的字段可按照下列方式定义。

（1）短或长。该值设置为“1”代表长量程，“2”代表短量程，“0”或“3”

![](images/page_210_image_10.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["长或短"] --> B["可变或固定"]
  B --> C["优先级分离"]
```
</details>

图 4-25 Win32PrioritySeparation 注册表值对应的字段

代表采用适合当前系统的默认值（客户端系统为短，服务器系统为长）。

（2）可变或固定。该值设置为“1”代表根据4.4.5节中的“可变量程”介绍的算法启用可变量程表，设置为“0”或“3”代表采用适合当前系统的默认值（客户端系统为可变，服务器系统为固定）。
（3）优先级分离。该字段（存储在内核变量 PsPrioritySeparation 中）决定了优先级分离（最多可设置为 “2”），详见 4.4.5 节中的 “可变量程”。

在图 4-24 所示的 Performance Options 对话框中，只能从短量程以及 3 倍的前台量程，或者前台线程不变的长量程这两个选项中择一使用。不过只要直接修改 Win32PrioritySeparation 注册表值即可选择其他的组合。

对于处于 “空闲” 进程优先级类的进程，其中运行的线程将始终收到一个线程量程，并会忽略其他任何（由默认值或通过注册表设置的）量程配置设置。

在配置为应用程序服务器的 Windows Server 系统中，Win32PrioritySeparation 注册表值的初始值为十六进制的 26，通过性能选项对话框中针对程序进行的性能优化选项也会设置为该值。该值所选择的量程和优先级提升行为与 Windows 客户端类似，主要适合承载用户应用程序的服务器使用。

在 Windows 客户端系统，以及未配置为应用程序服务器的服务器系统中，Win32Priority Separation 注册表值的初始值为 2。该值可为 “短或长” 以及 “可变或固定” 位提供值 “0”，借此针对这些选项提供默认行为（具体行为取决于这是客户端系统还是服务器系统）。该注册表值还可为“优先级分离”字段提供值“2”。通过性能选项对话框更改该注册表值后，除了直接修改注册表，将无法通过其他方式将其恢复为初始值。

## 实验:更改量程配置所产生的效果

我们可以通过本地内核模式调试器查看 Programs 和 Background Services 这两个量程配置设置，以及修改系统中线程的 QuantumReset 值之后，对 PsPrioritySeparation 和 PspForegroundQuantum 表所产生的影响。请执行如下操作。

(1) 在控制面板中打开系统工具，或右击桌面上的此电脑图标并选择 Properties。
(2) 单击 Advanced System Settings 选项，并打开 Advanced 选项卡，随后单击性能选项下的 Settings 按钮，再次单击 Advanced 选项卡。
(3) 选择 Programs 选项并单击 Apply 按钮。在实验过程中不要关闭该对话框。
(4) 转储 PsPrioritySeparation 和 PspForegroundQuantum 的值, 如下所示。此处看到的这些值是执行上述步骤 (1) \~ (3) 操作之后的结果。请留意可变短量程表的使用方式, 以及针对前台应用程序进行的优先级提升级别 2。

```csv
lkd> dd nt!PsPrioritySeparation L1
fffff803'75e0e388 00000002
lkd> db nt!PspForegroundQuantum L3

fffff803'76189d28 06 0c 12
```

(5) 查看系统中任意进程的 QuantumReset 值。如上所述，这是系统中每个线程重新“注满”后默认的完整量程。该值会被缓存到进程的每个线程中，不过相对来说 KPROCESS 结构更易于观察。注意，本例中它的值是 6，因为 WinDbg 与大部分其他应用程序一样，会通过 PspForegroundQuantum 表中的第一项获取量程设置。

```txt
lkd> .process
Implicit process is now ffffe001'4f51f080
lkd> dt nt!_KPROCESS ffffe001'4f51f080 QuantumReset
+0x1bd QuantumReset : 6 ''
```

(6) 在第 (1) 和第 (2) 步打开的对话框中更改为 Background Services。

(7) 重复运行第 (4) 和第 (5) 步的命令, 可以看到这些值发生了变化, 并且变化方式与之前讨论的一致。

```csv
lkd> dd nt!PsPrioritySeparation L1
fffff803'75e0e388 00000000
lkd> db nt!PspForegroundQuantum L3
fffff803'76189d28 24 24 24
lkd> dt nt!_KPROCESS ffffe001'4f51f080 QuantumReset
+0x1bd QuantumReset : 36 '\$'
```

## 4.4.6 优先级提升

Windows 调度器会借助内部优先级提升（priority boost）机制周期性地调整进程的当前（动态）优先级。很多情况下，这是为了减少各种延迟（即为了让线程更快速响应正在等待的事件）并提高响应能力。其他情况下，这样做则可能是为了避免倒置（inversion）和饥饿（starvation）等情况。本小节将介绍如下一些优先级提升场景（及其用途）。

（1）由于调度器/调度程序事件而进行提升（减少延迟）。
(2) 由于 I/O 操作完成而提升（减少延迟）。
（3）由于用户界面（UI）输入而提升（减少延迟/提高响应性）。
（4）由于线程长时间等待执行体资源（ERESOURCE）而提升（避免饥饿）。
(5) 运行就绪的线程一段时间内没有运行而进行提升（避免饥饿和优先级倒置）。

然而与任何调度算法类似，这些措施并不完美，可能无法让所有应用程序从中获益。

## #

注意 Windows 绝对不会提升实时范围（16～31）内的线程的优先级。因此对于此范围内的其他线程来说，调度将始终是可预测的。Windows 会假设如果已经使用实时线程优先级，那么你肯定完全清楚自己在做什么。

客户端版本的 Windows 还包含一种适用于多媒体播放过程的伪提升机制。与其他优先级提升机制不同，多媒体播放提升是由名为 Multimedia Class Scheduler Service（mmcss.sys）的内核模式驱动程序管理的。然而这并不是真正的优先级提升。该驱动程序仅仅只是在需要时为线程设置新的优先级，因此与优先级提升有关的规则对它均不适用。接下来我们首先介绍典型的、由内核管理的优先级提升，随后介绍 MMCSS 以及它所执行的“提升”。

## 1. 由于调度器/调度程序事件而进行提升

发生调度程序事件时，将调用 KiExitDispatcher 例程。该例程的任务是调用 KiProcess ThreadWaitList 处理延迟就绪列表，随后调用 KzCheckForThreadDispatch 检查当前处理器上是否有任何线程不应被调度。当此类事件发生时，调用方还可以指定要对线程进行哪种类型的优先级提升，以及与提升相关联的优先级增量。下列场景会被视作 AdjustUnwait 调度程序事件，因为它们需要处理正在进入信号（signaled）状态的调度程序（同步）对象，这可能导致唤醒一个或多个线程。

（1）异步过程调用（APC，第6章有介绍，更详细的介绍请参阅卷2第8章）被加入线程队列。

(2) 事件被设置或触发 (pulsed)。

（3）计时器被设置，或系统时间有变化并且计时器必须重置。

（4）互斥体（mutex）被释放或放弃。

(5) 进程退出。

（6）项被插入队列（KQUEUE），或队列被清空。

(7) 信号量（semaphore）被释放。

(8) 线程被警告、挂起、恢复、冻结或解冻。

(9) UMS 主线程正等待切换至已调度的 UMS 线程。

对于关联至公共 API 的调度事件（如 SetEvent），所用的优先级提升增量是由调用方决定的。Windows 会为开发者提供一些推荐使用的值，下文会进行介绍。对于警告，所用提升增量为 2（除非调用 KeAlertThreadByThreadId 将线程置于警告等待状态，此时所用提升增量为1)，因为警告API并没有提供调用方可用于设置自定义增量的参数。

调度器还有两个特殊的 AdjustBoost 调度程序事件, 它们是锁拥有权(lock-ownership)优先级机制的一部分。这些提升会试图解决这样的情况: 调用方以优先级 $x$ 拥有一个锁, 随后将该锁释放给优先级小于等于 $x$ 的另一个线程。这种情况下, 新的所有者线程必须等待以轮到自己运行 (如果以优先级 $x$ 运行的话); 或者更糟糕的情况, 如果其优先级小于 $x$, 可能完全没机会运行。这意味着释放锁的线程可以继续执行, 尽管实际上它应该让新的所有者线程被唤醒并接管处理器的控制权。下列两种调度程序事件会导致 AdjustBoost 调度程序退出。

（1）通过 KeSetEventBoostPriority 接口设置一个事件，并被 ERESOURCE 读取者-写入者内核锁使用。
（2）通过 KeSignalGate 接口设置一个门（gate），并在释放入口锁后被各种内部机制使用。

## 2. 等待后提升

等待后（unwait）提升会试图降低如下两个环节之间的延迟:线程因为对象发送了信号而被唤醒（进而进入就绪状态），以及线程实际开始执行等待后需要处理的任务（因而进入运行中状态）。一般来说，我们都希望从等待状态唤醒的线程能够尽可能快速地开始运行。

各种 Windows 头文件指定了内核模式 API，如 KeReleaseMutex、KeSetEvent 和 KeRelease Semaphore 等的调用方应当使用的推荐值，这些值也符合诸如 MUTANT\_INCREMENT、SEMAPHORE\_INCREMENT 和 EVENT\_INCREMENT 等的定义。这 3 个定义在头文件中总是会被设置为 1，因此可以安全地假设，针对此类对象的大部分 Unwait 会导致增量为 1 的提升。对于用户模式 API，不仅无法指定增量，也无法让诸如 NtSetEvent 等原生系统调用通过参数指定增量。实际上，当此类 API 调用底层 Ke 接口时，会自动使用默认的\_INCREMENT 定义。当互斥体被放弃或计时器因为系统时间变化而被重置时，也是类似的情况，即系统将使用默认提升，类似于通常在互斥体被释放后所应用的提升。最后，APC 提升则完全取决于调用方。稍后我们将在下文介绍与 I/O 完成有关的 APC 提升使用场景。

![](images/page_213_image_10.webp)

注意 一些调度程序对象没有相关联的提升，例如，当计时器被设置或过期时，或当进程发送了信号时，将不会应用提升。

所有这些增量为 1 的提升，在试图解决最初问题时都会假设释放和等待的线程均运行在相同优先级下。通过将等待的线程优先级提升一个级别，等待的线程将在操作完成后立即抢占释放的线程。然而在单处理器系统中，如果该假设不成立，提升将起不到太大的效果。举例来说，如果等待的线程为优先级 4，释放的线程为优先级 8，那么在优先级 5 上的等待并不能在减少延迟和强制抢占方面起到多大作用。不过在多处理器系统中，由于窃取（stealing）和平衡算法的存在，更高优先级的线程将有更大可能被另一颗逻辑处理器选中。这种情况要归结于 NT 架构最初的一个设计选择，即不跟踪锁的所有权（但少数锁除外）。这意味着调度器无法确定事件到底归谁所有，以及它是否真的被当作锁来使用。即使对锁的所有权进行追踪，除非与执行体资源有关，否则为了避免护航问题（convoy issue），通常也不会传递所有权。

某些类型的锁对象会使用事件或门作为自己的底层同步对象，而锁所有权提升解决了这种两难的问题。此外在多处理器系统中，就绪线程可能会被其他处理器选中（原因可能是下文将要介绍的处理器分布和负载平衡架构），而此时高优先级可能会增加它在其他处理器上运行的概率。

## 3. 锁所有权提升

由于执行体资源（ERESOURCE）和关键节的锁使用了底层的调度程序对象，释放这些锁会导致前文介绍过的等待后提升。另外，因为这些对象的高层实现会跟踪锁的所有者，所以在决定要应用的提升时，内核通过使用 AdjustBoost 将可以做出更适合的决策。在此类提升中，AdjustIncrement 会被设置为:所释放（或设置）的线程的当前优先级，减去任何图形用户界面（GUI）前台分离提升。此外在调用 KiExitDispatcher 函数前，事件和门代码会先调用 KiRemoveBoostThread 以便让释放的线程返回正常优先级。为避免锁护航（lock-convoy）问题，即两个线程相互之间反复传递锁进而得到不断增长的提升，这一步必不可少。

![](images/page_214_image_5.webp)

注意 推锁（pushlock）是一种很不公平的锁，因为在争夺获取路径上，此类锁的所有权是不可预测的（与自旋锁相似，是随机的），优先级不会因为锁的拥有权而获得提升。这样做只能加重抢占和优先级扩散的情况，而这些情况并非必须，因为锁会在释放后立即可用（绕过了常规的等待/等待后路径）。

锁所有权提升和等待后提升,这两种机制之间的其他差异还体现在调度器实际应用提升的方式中。下文将介绍这个话题。

## 4. I/O 操作完成后的优先级提升

当某些 I/O 操作完成时，Windows 会提供临时的优先级提升，借此等待这些 I/O 的线程将有更大机会可以立即运行以便处理正在等待的任务。虽然 Windows 驱动程序开发包（WDK）头文件提供了推荐的提升值（请在 Wdm.h 或 Ntddk.h 中搜索#define IO\_），但实际使用的提升值（具体值请见表 4-3）取决于设备驱动程序。设备驱动程序完成 I/O 请求后，会在对内核函数 IoCompleteRequest 的调用中指定提升值。在表 4-3 中可以看到，越是对响应性要求高的 I/O 请求，越是能获得更高的提升值。

表 4-3 推荐的提升值

| 设备 | 提升值 |
| --- | --- |
| 磁盘、CD-ROM、并口、视频 | 1 |
| 网络、邮件槽、命名管道、串口 | 2 |
| 键盘、鼠标 | 6 |
| 声卡 | 8 |

![](images/page_214_image_12.webp)

注意 很多人可能凭直觉认为显卡或磁盘需要比提升值1更高的响应性。然而内核实际上是在尽可能对延迟进行优化，因为某些设备（以及人类的感官输入）比另一些设备更敏感。为了形象地理解，可以这样看:为了在播放音乐的过程中不让人感觉到“卡顿”，声卡需要每1ms均能获得数据；而显卡每秒钟只需要输出24帧画面，也就是说每帧画面约持续42ms，超过这个时间才会产生可察觉的跳帧。

正如前所述，这些 I/O 完成提升依赖于之前提到的等待后提升。第 6 章会深入介绍 I/O 完成机制。目前我们只需要注意，IoCompleteRequest 这个 API 中信号发送代码的内核实现方式为:使用 APC（针对异步 I/O），或使用事件（针对同步 I/O）。举例来说，当驱动程序将异步磁盘读取的 IO\_DISK\_INCREMENT 传入 IoCompleteRequest 时，内核会调用 KeInsertQueueApc，并将提升参数设置为 IO\_DISK\_INCREMENT。随后当该线程的等待因为 APC 而被打断后，即可得到值为 1 的提升。

然而也要注意，表 4-3 中列出的提升值仅仅是微软的建议。驱动程序的开发者可以放心将其忽略，甚至一些特殊的驱动程序还可以使用自己的提升值。例如一个处理医疗设备超声波数据的驱动程序，当收到新数据后必须通过用户模式可视化应用程序发送通知，为了实现足够低的延迟，可能就需要像声卡那样使用 8 这个提升值。然而大部分情况下由于 Windows 驱动程序栈的构建方式（详情请参阅第 6 章），驱动程序开发者通常会编写迷你驱动程序（minidriver），借此调用一个微软私有的驱动程序，进而将自己的提升值提供给 IoCompleteRequest。例如 RAID 或 SATA 控制器卡的开发者通常就会调用 StorPortCompleteRequest 来处理自己的请求。这种调用并不能通过任何参数提供提升值，因为 Storport.sys 驱动程序会在调用内核时提供适合的值。此外，当任何文件系统驱动程序（可通过将自己的设备类型设置为 FILE\_DEVICE\_DISK\_FILE\_SYSTEM 或 FILE\_DEVICE\_NETWORK\_FILE\_SYSTEM 加以识别）完成了自己的请求后，如果驱动程序传入了 IO\_NO\_INCREMENT(0)，那么将始终对 IO\_DISK\_INCREMENT 进行提升。因此这个提升值已经不太像是一种建议，而更像是内核的强制要求。

## 5. 等待执行体资源时的提升

当线程试图获取执行体资源（ERESOURCE，有关内核同步对象的详细信息，请参阅卷2第8章），而该资源已经被另一个线程独占拥有时，该线程必须进入等待状态，直到其他线程释放了该资源。为降低死锁风险，执行体会以500ms为间隔进行等待，而不会无限制地等待该资源。

每当 500ms 的等待结束后，如果该资源依然被独占，为了防止 CPU 饥饿，执行体会尝试获取调度程序锁，将独占该资源的一个或多个线程的优先级提升至 15（如果原所有者线程的优先级低于等待者线程，并且小于 15），重置其量程，然后开始下一次等待。

由于执行体资源可被共享也可被独占，内核首先会提升独占的所有者，随后检查共享的所有者并提升所有这些所有者。当等待的线程再次进入等待状态后，调度器有可能调度一个或多个所有者线程，这些线程将有足够的时间完成自己的工作并释放资源。但是要注意，只有在资源未设置 Disable Boost（禁止提升）标志时才会使用这种提升机制。开发者可以选择设置该标志，但前提是此处描述的优先级反转机制必须能与资源的使用方式良好配合。

此外，这种机制也并不完美。举例来说，如果资源有多个共享的所有者，执行体会将所有这些线程的优先级提升至15。这会导致系统中突然激增大量高优先级线程，并且所有线程都具备完整量程。虽然最初的所有者线程会优先运行（因为它是被第一个提升的，所以会处于就绪列表首位），但其他共享的所有者会随后运行，因为等待线程的优先级并未提升。只有在所有共享的所有者都有机会运行，并且它们的优先级被降低到低于等待线程后，等待线程才能最终有机会获取资源。由于在原本的独占所有者释放资源后，共享的所有者可将自己的所有权从共享所有提升或转换为独占所有，因此该机制可能无法取得预期效果。

## 6. 前台线程等待之后的提升

下文很快会提到，无论何时，当前台进程中的线程针对内核对象的等待操作完成后，内核会将自己的当前（而非基本）优先级提升为 PsPrioritySeparation 的当前值。（窗口系统负责决定哪些进程是前台进程。）正如 4.4.5 节中的“量程的控制”部分所述，PsPrioritySeparation 反映了在为前台应用程序中的线程选择量程时所用的量程表索引。不过在这种情况下，它会被用于充当优先级的提升值。

进行这种提升是为了提高交互式应用程序的响应性。通过为完成了一次等待的前台应用程序提供少量提升，该应用程序将更有可能立即运行，尤其是在后台还有相同基本优先级的其他进程正在运行时。

## 实验:观察前台优先级的提升和降低

通过使用 CPU Stress 工具，我们可以实际观察到优先级提升的过程。为此请执行如下操作。

（1）在控制面板中打开系统工具，或右击桌面上的此电脑图标，随后选择 Properties。
(2) 单击 Advanced System Settings 选项, 单击 Advanced 选项卡, 随后单击性能选项下的 Settings 按钮, 并再次单击 Advanced 选项卡。
（3）选择 Programs 选项。该选项会将 PsPrioritySeparationa 的值设置为 2。
（4）运行 CPU Stress，右击线程 1，从上下文菜单中选择 Busy。
(5) 启动性能监视器工具。
（6）单击工具栏上的 Add Counter 按钮，或按快捷键 Ctrl+I，打开 Add Counters 对话框。
(7) 选择 Thread 对象，随后选择 Priority Current 计数器。
（8）在实例框中选择&lt;All Instances&gt;并单击 Search 按钮。
(9) 向下拖动找到 CPUSTRES 进程, 选择第二个线程 (线程 1, 第一个线程为 GUI 线程), 并单击 Add 按钮, 随后可以看到图 4-26 所示的界面。

![](images/page_216_image_17.webp)

<details>
<summary>text_image</summary>

Add Counters
Available counters
Select counters from computer:
<Local computer >
Browse...
All Insged Time
% Processor Time
% User Time
Context Switches/sec
Elapsed Time
ID Process
ID Thread
Priority Base
Priority Current
Start Address
Instances of selected object:
conhost/3
conhost/3=1
conhost/3=2
CPUSTRES/0
CPUSTRES/0
CPUSTRES/2
CPUSTRES/3
CPUSTRES/4
<All instances>
Search
Add >>
Added counters
Counter	Parent	Inst...	Computer
Thread
Priority Current	CPU...	1
Remove <>
Show description	OK	Cancel
</details>

图 4-26 添加线程

(10) 单击 OK 按钮。

(11) 右击该计数器，并在弹出的菜单中选择 Properties。

(12) 选择 Graph 选项卡，将垂直比例的最大值改为 16，随后单击 OK 按钮。

(13) 将 CPUSTRES 进程切换至前台。随后应该可以看到，CPUSTRES 线程的优先级先被提升了 2，随后又降低至基本优先级。CPUSTRES 会周期性地获得 2 级的提升，这是因为我们所监视的线程在 $25\%$ 的时间里处于睡眠状态，随后会被唤醒。（这也是该线程的 Busy 活动级别。）该线程被唤醒时便会被提升。如果将活动级别设置为 Maximum，将完全不被提升，因为 CPUSTRES 的 Maximum 级别会让线程进入无限循环，所以该线程将不调用任何等待函数，因而不会获得任何提升，如图 4-27 所示。

![](images/page_217_chart_6.webp)

<details>
<summary>line</summary>

| Time | Value |
| --- | --- |
| 19:22:54 | 8 |
| 19:23:05 | 10 |
| 19:23:15 | 8 |
| 19:23:25 | 10 |
| 19:23:35 | 8 |
| 19:23:45 | 10 |
| 19:23:55 | 8 |
| 19:24:05 | 10 |
| 19:24:15 | 8 |
| 19:24:25 | 10 |
| 19:24:33 | 8 |
</details>

图 4-27 线程状态

(14) 操作完成后，退出 Performance Monitor 和 CPU Stress 窗口。

## 7. GUI 线程被唤醒后的优先级提升

拥有窗口的线程，在被某些窗口活动（例如收到窗口消息）唤醒后将获得额外的提升值 2。当窗口系统（Win32k.sys）调用 KeSetEvent 以设置用于唤醒 GUI 线程的事件时，便会进行这样的提升。进行这种提升的原因与上一种提升类似，都是为了更好地支持交互式应用程序。

## 实验:观察 GUI 线程的优先级提升

通过在监视 GUI 应用程序当前优先级的过程中，在窗口内部移动鼠标指针，即可观察到窗口系统对被唤醒以处理窗口消息的 GUI 线程应用的提升值 2。为此，执行如下操作。

（1）在控制面板中打开系统工具。

(2) 单击 Advanced System Settings 选项, 单击 Advanced 选项卡, 随后单击性能选项下的 Settings 按钮, 并再次单击 Advanced 选项卡。
（3）选择 Programs 选项。该选项会将 PsPrioritySeparationa 的值设置为 2。
(4) 运行 Notepad。
(5) 启动性能监视器工具。
（6）单击工具栏上的 Add Counter 按钮，或按快捷键 Ctrl+I，打开 Add Counters 对话框。
(7) 选择 Thread 对象，随后选择 Priority Current 计数器。
（8）在实例框中输入 Notepad 并单击 Search 按钮。
(9) 向下拖动至 Notepad/0 项，单击该项，随后单击 Add 按钮，并单击 OK 按钮。
（10）与上一个实验类似，将垂直比例的最大值改为 16。随后会看到 Notepad 中线程 0 的优先级为 8 或 10。（因为 Notepad 前台进程中的线程在收到提升 2 的消息后快速进入等待状态，可能还来不及由 10 降低为 8。）
（11）将性能计数器放在前台，在 Notepad 窗口上移动鼠标指针。（确保这两个窗口在桌面上均可见。）此时可以观察到，优先级有时候保持为 10，有时候保持为 9，原因如上所述。

![](images/page_218_image_13.webp)

注意 实验时很可能根本观察不到优先级为 8 的 Notepad。这是因为在收到 GUI 线程提升 2 的消息后，它只运行了极短时间，而在被再次唤醒前，（由于额外的窗口活动以及再次收到提升 2 的消息而）根本来不及经历超过一次的优先级降低。

(12) 将 Notepad 切换至前台。随后会看到它的优先级被提升至 12 并保持不变。这是因为线程收到了两个提升:被唤醒并处理窗口输入时应用于 GUI 线程的提升 2，以及因为 Notepad 位于前台而额外获得的提升 2。（或者可能会看到其优先级降低为 11，这是当量程终止后，被提升线程正常的优先级降低行为。）
(13) 当 Notepad 处于前台时在它的窗口上移动鼠标指针。可以看到优先级被降低至 11（甚至 10），这也是正常运行完成后，被提升线程正常的优先级降低行为。然而只要 Notepad 依然处于前台，作为前台进程它依然会被应用提升值 2。
（14）退出性能监视器和Notepad。

## 8. CPU 饥饿导致的优先级提升

请假设这样一种情况:一个优先级为 7 的线程正在运行，导致一个优先级为 4 的线程无法获得 CPU 时间。然而一个优先级为 11 的线程正在等待被优先级为 4 的线程锁定的某些资源。但由于位于中间的，优先级为 7 的线程耗尽了所有 CPU 时间，优先级为 4 的线程将永远无法获得完成自己工作所需的时间，进而也就无法释放出优先级为 11 的线程正在等待的资源。这种情况也叫作优先级反转（priority inversion）。

Windows 如何解决这种情况？理想的解决方案（至少在理论上是理想的）应该是跟踪锁和它的所有者，并酌情对需要的线程进行提升以便进一步处理。这种理念是通过一种名为自动提升（autoboost）的功能实现的，有关该功能的详细介绍参见 4.4.6 节中的“自动提升”。不过对于一般的饥饿场景，会使用下列缓解措施。

我们已经介绍过，执行体资源对于这种情况会对所有者线程进行提升，使其有机会开始运行进而释放资源。然而执行体资源仅仅是开发者可以使用的众多同步结构中的一种，但这种提升技术无法适用于任何其他基元（primitive）。因此 Windows 还提供了一种通用的 CPU 饥饿缓解机制，该机制包含在平衡集管理器（balance-set manager）线程中。（这是一个系统线程，主要目的在于执行内存管理功能，详见第 5 章。）该线程会以每秒一次的频率扫描就绪队列，在其中查找已经处于就绪状态（也就是说，尚未运行）并持续了约 4s 的线程。如果找到这样的线程，平衡集管理器会将该线程的优先级提升至 15，并将量程目标设置为与 3 个量程单元相等的 CPU 时钟周期数。该量程到期后，线程的优先级会立即降低至最初的基本优先级。如果该线程还没有运行完毕并且更高优先级的线程已经准备好运行，优先级降低后的进程会返回就绪队列；如果继续维持这种状态 4s，则再次经历上述提升过程。

平衡集管理器并不会在每次运行时扫描所有已就绪线程。为了将自己所用的 CPU 时间降至最低，它只扫描 16 个就绪线程，如果在该优先级级别上还有更多线程，它会记住自己上次扫描到的位置，并在下次扫描时从这个位置继续进行。此外，每次运行只能提升 10 个线程。如果找到了超过 10 个线程适合进行此类提升（也意味着整个系统真的是非常繁忙），下次运行时会停止扫描并直接提升。

![](images/page_219_image_4.webp)

注意 如前所述，Windows 的调度决策不受线程数量影响，并且每次所需的时间都是固定不变的。由于平衡集管理器必须手动扫描就绪队列，该操作取决于系统中的线程数量，线程越多扫描所需的时间就越长。然而平衡集管理器及其算法并不算调度器的一部分，只是一种为了提高可靠性而采用的扩展机制。此外，因为要扫描的线程和队列存在上限，所以可保证平衡集管理器对性能的影响维持最低，并且在最糟糕的情况下也依然是可预测的。

## 实验:观察 CPU 饥饿导致的优先级提升

我们可以使用 CPU Stress 工具观察到优先级提升的过程。在这个实验中，我们将观察线程优先级提升后 CPU 用量的变化。请执行如下操作。

(1) 运行 CPUSTRES.exe。
(2) 线程 1 的活动级别为 Low，将其改为 Maximum。
(3) 线程 1 的线程优先级为 Normal，将其改为 Lowest。
(4) 单击线程 2。其活动级别为 Low，将其改为 Maximum。

(5) 将处理器相关性掩码改为单一逻辑处理器。为此请打开 Process 菜单并选择 Affinity（具体改为哪颗处理器无所谓），或者请使用任务管理器进行该改动。随后应该能看到图 4-28 所示的界面。

![](images/page_219_image_14.webp)

<details>
<summary>text_image</summary>

CPU Stress - Systematic execution mode
File Process Thread Options Help
Process Affinity: 1000000
Process Priority Class: Normal
# ID Active? Activity Priority Ideal CPU Affinity
1 11724 Yes Maximum Lowest 6 1111111
2 6660 Yes Maximum Normal 4 1111111
3 8652 Low Normal 6 1111111
4 14260 Low Normal 1 1111111
</details>

图 4-28 将处理器相关性掩码改为单一逻辑处理器

(6) 启动性能监视器工具。

（7）单击工具栏上的 Add Counter 按钮，或按快捷键 Ctrl+I，打开 Add Counters 对话框。

(8) 选择 Thread 对象，随后选择 Priority Current 计数器。

(9) 在实例框中输入 CPUSTRES 并单击 Search 按钮。

(10) 选择线程 1 和线程 2（线程 0 为 GUI 线程），单击 Add 按钮，接着单击 OK 按钮。

（11）将所有计数器的垂直比例最大值改为16。

(12) 由于性能监视器每秒刷新一次, 因此可能会错过优先级提升过程。为了解决此问题, 请按快捷键 Ctrl+F 冻结显示结果。随后按快捷键 Ctrl+U 并保持不松手, 借此强制用更高频率进行刷新。如果运气好的话, 你可能会看到优先级较低的线程被提升至优先级 15, 如图 4-29 所示。

![](images/page_220_chart_9.webp)

<details>
<summary>line</summary>

| Metric | Value |
| --- | --- |
| Last | 6.000 |
| Average | 6.000 |
| Minimum | 6.000 |
| Maximum | 8.000 |
| Duration | 1:49 |
</details>

图 4-29 优先级较低的线程被提升至优先级 15

（13）关闭 Performance Monitor 和 CPU Stress 窗口。

## 9. 应用提升

继续回到 KiExitDispatcher，我们已经介绍过，可以调用 KiProcessThreadWaitList 来处理延迟就绪列表中的线程。而调用方传递的提升信息也是在这里处理的。为此需要循环遍历每个 DeferredReady 线程，解除到等待块的链接（仅 Active 和 Bypassed 块会被解除链接），并在内核的线程控制块中设置两个重要值:AdjustReason 和 AdjustIncrement。具体原因可能是前文提到的两个 Adjust 可能性之一，而增量对应着提升值。随后将调用 KiDeferredReadyThread，并通过运行两个算法让该线程做好运行准备，这两个算法为:量程和优先级选择算法（将分为两部分进行介绍），以及处理器选择算法（见 4.4.15 节）。

首先看看该算法何时应用提升，要注意，该提升仅在线程未处于实时优先级范围内时才会生效。AdjustUnwait 提升的应用存在这样的前提要求:线程并未处于任何非正常提升过程，且该线程未通过调用 SetThreadPriorityBoost 在 KTHREAD 中设置 DisableBoost 标志以禁用提升。此外还有一种情况会禁用提升:内核意识到线程已经耗尽了自己的量程（但“记账”所需的时钟中断尚未被触发），并且线程刚从不超过两个时钟计时周期的等待中脱离出来。

如果不符合上述任何情况，则会通过将 AdjustIncrement 与线程当前基本优先级相加的方式计算该线程的新优先级。此外，如果线程已知是某个前台进程的一部分（意味着其内存优先级被设置为 MEMORY\_PRIORITY\_FOREGROUND，这是由 Win32k.sys 在焦点改变时设置的），此时将应用优先级分离提升（PsPrioritySeparation），将该提升值增加到新优先级的基础上。这种做法也叫作前台优先级提升，下文会详细介绍。

最后，内核会检查新计算出来的优先级是否高于线程的当前优先级，为避免新优先级进入实时优先级范围，还会限制该优先级不超过 15。随后内核会将这个值设置为线程最新的当前优先级。如果应用了任何前台分离提升，那么内核会在 KTHREAD 的 ForegroundBoost 字段中设置该值，使得 PriorityDecrement 值与分离提升值相等。

对于 AdjustBoost 提升，内核会检查线程的当前优先级是否低于 AdjustIncrement 值（根据前文介绍可知，这是负责进行设置的线程对应的优先级）以及线程的当前优先级是否低于 13。如果情况相符，并且线程并未禁用优先级提升，则会使用 AdjustIncrement 优先级作为新的当前优先级，但该值最高只能达到 13。同时 KTHREAD 的 UnusualBoost 字段还包含了提升值，这也会导致 PriorityDecrement 值与锁所有权提升值相等。

在所有情况下，只要存在 PriorityDecrement 值，线程的量程都会基于 KiLockQuantumTarget 值重新计算，使其等同于一个时钟计时周期。这确保了前台和非正常提升会在一个时钟计时周期（而非通常的两个，或配置的其他个数的时钟计时周期）后被移除。如果请求了 AdjustBoost 但线程已经在优先级 13 或 14 下运行，或提升被禁用，也会发生这种情况。

上述工作完成后，AdjustReason 将被设置为 AdjustNone。

## 10. 移除提升

提升的移除是在 KiDeferredReadyThread 中应用重新计算出的提升值和量程的同时进行的。算法首先会检查所做调整的类型。

对于 AdjustNone 场景，意味着线程可能是因为抢占而变为就绪状态，如果量程已耗尽但时钟中断尚未发现这种情况，此时将重新计算该线程的量程，但前提是该线程运行在动态优先级级别下。此外线程的优先级也会重新计算。对于非实时线程的 AdjustUnwait 或 AdjustBoost 场景，内核会检查线程是否已经悄悄用完了自己的量程。如果是，或如果该线程的基本优先级为 14 或更高，或如果不存在 PriorityDecrement 并且该线程已经完成了超过两个时钟计时周期的等待，该线程的量程和优先级都会重新计算。

非实时线程可以重新计算优先级。为此需要获得线程的当前优先级，减去非正常前台提升值（后面这两项的组合便是 PriorityDecrement），最后再减 1。随后对于这个新优先级值，再使用基本优先级作为下限进行界定，并将当前存在的所有优先级降低量进行清零（借此清除非正常提升和前台提升）。这意味着对于锁所有权提升或前文介绍过的任何其他非正常提升，所有提升值均已丢弃。另外，对于常规的 AdjustUnwait 提升，由于需要减 1，其优先级自然会降低一级。由于下界检查的存在，这种降低最终会止于基本优先级。

还有一种情况会导致提升移除，这种移除是由 KiRemoveBoostThread 函数进行的。这是一种锁所有权提升规则导致的提升移除特例。该规则决定了设置线程在将自己当前优先级提供给被唤醒线程时，为避免“锁护航”，必须失去自己的提升。这种机制也被用于撤销定向延迟过程调用（DPC）以及针对 ERESOURCE 锁饥饿引起的提升而导致的提升。这个例程唯一的特殊之处在于，在计算新优先级时，会通过特别谨慎的处理来区分PriorityDecrement 的 ForegroundBoost 和 UnusualBoost 组件，以便为任何 GUI 前台分离提升维持线程的累积。这种行为是从 Windows 7 引入的，确保了依赖锁所有权提升的线程在前台运行，或不在前台运行时均不会产生异常行为。

图 4-30 展示了当线程量程结束时，移除常规提升过程的范例。

![](images/page_222_chart_4.webp)

<details>
<summary>state_timeline</summary>

| Phase | State |
| --- | --- |
| 运行 (Start) | 基准优先级 |
| 等待 (Wait) | 量程结束后提升 |
| 运行 (End) | 量程结束后优先级降低 |
| 运行 (End) | 抢占 (在量程结束前) |
| 运行 (End) | 以基准优先级进行循环 |
</details>

图 4-30 优先级提升和降低

## 11. 多媒体应用程序和游戏的优先级提升

虽然 Windows 的 CPU 饥饿优先级提升可能已经足以让线程脱离长得离谱的等待状态或潜在死锁，但依然无法应对诸如 Windows Media Player 或 3D 游戏这类 CPU 密集型应用程序对资源的需求。

跳音和音频卡顿曾经是很多 Windows 用户最头疼的问题之一，而 Windows 用户模式的音频栈也让这个问题变得更严重，因为该栈提供了更多抢占机会。为了解决这个问题，客户端版本的 Windows 引入了 MMCSS 驱动程序（本章前文曾介绍过），该驱动程序是通过 %SystemRoot% \System32\Drivers\MMCSS.sys 实现的，其目的在于确保注册了该驱动程序的应用程序可以实现无卡顿的多媒体播放。

![](images/page_222_image_9.webp)

注意 Windows 7 将 MMCSS 实现为服务（而非驱动程序），这会导致潜在风险。如果 MMCSS 管理线程由于任何情况被阻塞，它所管理的线程将继续维持自己的实时优先级，这可能导致整个系统范围内的饥饿。解决方法为将相关代码移动至管理线程（及 MMCSS 用到的其他资源）无法碰触的内核中。将其实现为内核驱动程序还有其他好处，例如可获得到进程和线程对象（而非到 ID 或句柄）的直接指针，进而绕过根据 ID 或句柄进行搜索的过程，借此更快速地与调度器和电源管理器通信。

客户端应用程序可通过调用 AvSetMmThreadCharacteristics 向 MMCSS 注册, 注册时还必须提供一个与注册表 HKLM\SOFTWARE\Microsoft\WindowsNT\CurrentVersion\Multimedia\SystemProfile\tasks 键下任何一个子键相符的任务名称。(OEM 厂商可以修改这个列表以便包含需要的其他任务。) 出厂状态的 Windows 包含下列任务。

(1) 音频 (audio)。
(2) 捕获 (capture)。
(3) 分配 (distribution)。
(4) 游戏(games)。

(5) 低延迟 (low latency)。

(6) 回放（playback）。

(7) 专业音频 (pro audio)。

(8) 窗口管理器（window manager）。

上述每个任务都包含一些信息，可用于区分不同任务的各种属性。对调度来说，最重要的一条属性是调度分类（scheduling category），这是确定向 MMCSS 注册的线程的优先级时主要的考虑因素。表 4-4 列出了各种调度分类。

表 4-4 调度分类

| 分类 | 优先级 | 描述 |
| --- | --- | --- |
| 高 | 23~26 | 除了关键系统线程,优先级比系统中任何其他线程更高的专业音频线程 |
| 中 | 16~22 | 诸如 Windows Media Player 等前台应用程序的线程 |
| 低 | 8~15 | 所有不属于上述分类的其他线程 |
| 已耗尽 | 4~6 | 已耗尽自己的 CPU 份额,只有在没有其他更高优先级进程已经准备好运行时才能继续运行的线程 |

MMCSS 的主要机制会将已注册进程内的线程优先级提升至与其调度分类相符的优先级级别和该类别的相对优先级，并将这一状态维持一段可保证的时间。随后它会将这些线程的优先级降低至已耗尽分类，这样系统中其他非多媒体线程也将能获得执行的机会。

默认情况下，多媒体线程会获得 80% 的可用 CPU 时间，其他线程获得剩余的 20%。（基于 10ms 采样，分别为其提供 8ms 和 2ms 时间。）修改注册表 HKLM\SOFTWARE\Microsoft\WindowsNT\CurrentVersion\Multimedia\SystemProfile 键下的 SystemResponsiveness 注册表值可以更改这个比例。该值的范围基于 10% 到 100% 之间（20% 为默认值，设置低于 10% 的值，最终效果等同于 10%），决定了系统（而非所注册的音频应用）可获得的有保障的 CPU 时间比例。MMCSS 调度线程会以优先级 27 运行，因为它需要能抢占任何专业音频线程，以便将其优先级降低至已耗尽分类。

如上所述，更改进程中线程的相对优先级通常是无意义的，并且没有工具会提供这样的功能，因为只有开发者本人才能理解自己程序中不同线程的重要性。另外，因为应用程序必须手动向 MMCSS 注册并提供与自己的线程类型有关的信息，所以 MMCSS 可以获得更改这些线程相对优先级所需的数据，而开发者也会明确得知将发生这样的事情。

## 实验:MMCSS 优先级提升

通过这个实验，我们可以观察到 MMCSS 优先级提升的效果。

（1）运行 Windows Media Player (wmplayer.exe)。(其他播放软件可能无法从需要向 MMCSS 注册的 API 调用中获益。)

(2) 播放一些音频内容。

(3) 使用任务管理器或 Process Explorer 设置 Wmplayer.exe 进程的相关性, 使其仅在一颗 CPU 上运行。

(4) 启动性能监视器工具。

(5) 使用任务管理器将性能监视器的优先级类改为 Realtime, 使其有更大概率能够记录相关活动。

(6) 单击工具栏上的 Add Counter 按钮，或按快捷键 Ctrl+I 打开 Add Counters 对话框。
(7) 选择 Thread 对象，随后选择 Priority Current。
（8）在实例框中输入 Wmplayer，单击 Search 按钮，随后选择它的所有线程。
(9) 单击 Add 按钮并单击 OK 按钮。
(10) 打开 Action 菜单并选择 Properties。
(11) 在 Graph 选项卡中, 将垂直比例最大值设置为 32。随后应该可以在 Wmplayer 中看到一个或多个优先级为 16 的线程, 除非这些线程被放入已耗尽分类后, 有其他更高优先级的线程需要使用 CPU, 否则这些线程将持续运行。
(12) 启动 CPU Stress。
（13）将线程 1 的活动级别设置为 Maximum。
（14）线程 1 的优先级为 Normal，将其改为 Time Critical。
(15) 将 CPUSTRES 的优先级类更改为 High。
(16) 更改 CPUSTRES 的相关性, 让它与 Wmplayer 使用同一颗 CPU。随后系统的运行速度将大幅降低, 但音频的播放并不受影响。而尽管此时我们依然可以从系统的其他部分获得一些响应。
(17) 在性能监视器中可以看到, Wmplayer 优先级为 16 的线程, 其优先级会时不时降低, 如图 4-31 所示。

![](images/page_224_chart_15.webp)

<details>
<summary>line</summary>

| Show | Color | Scale | Counter | Instance | Parent | Object | Computer |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 1.0 | Priority Current | 0 | wmplayer | Thread | PAVELY-LAP4 | PAVELY-LAP4 |
| 2 | 1.0 | Priority Current | 1 | wmplayer | Thread | PAVELY-LAP4 | PAVELY-LAP4 |
| 3 | 1.0 | Priority Current | 10 | wmplayer | Thread | PAVELY-LAP4 | PAVELY-LAP4 |
| 4 | 1.0 | Priority Current | 11 | wmplayer | Thread | PAVELY-LAP4 | PAVELY-LAP4 |
| 5 | 1.0 | Priority Current | 12 | wmplayer | Thread | PAVELY-LAP4 | PAVELY-LAP4 |
| 6 | 1.0 | Priority Current | 13 | wmplayer | Thread | PAVELY-LAP4 | PAVELY-LAP4 |
| 7 | 1.0 | Priority Current | 14 | wmplayer | Thread | PAVELY-LAP4 | PAVELY-LAP4 |
| 8 | 1.0 | Priority Current | 15 | wmplayer | Thread | PAVELY-LAP4 | PAVELY-LAP4 |
| 9 | 1.0 | Priority Current | — | — | — | — | — |
| 10 | 1.0 | Priority Current | — | — | — | — | — |
| 11 | 1.0 | Priority Current | — | — | — | — | — |
| 12 | 1.0 | Priority Current | — | — | — | — | — |
| 13 | 1.0 | Priority Current | — | — | — | — | — |
| 14 | 1.0 | Priority Current | — | — | — | — | — |
| 15 | 1.0 | Priority Current | — | — | — | — | — |
| 16 | 1.0 | Priority Current | — | — | — | — | — |
| 17 | 1.0 | Priority Current | — | — | — | — | — |
| 18 | 1.0 | Priority Current | — | — | — | — | — |
| 19 | 1.0 | Priority Current | — | — | — | — | — |
| 20 | 1.0 | Priority Current | — | — | — | — | — |
| 21 | 1.0 | Priority Current | — | — | — | — | — |
| 22 | 1.0 | Priority Current | — | — | — | — | — |
| 23 | 1.0 | Priority Current | — | — | — | — | — |
| 24 | 1.0 | Priority Current | — | — | — | — | — |
| 25 | 1.0 | Priority Current | — | — | — | — | — |
| 26 | 1.0 | Priority Current | — | — | — | — | — |
| 27 | 1.0 | Priority Current | — | — | — | — | — |
| 28 | 1.0 | Priority Current | — | — | — | — | — |
| 29 | 1.0 | Priority Current | — | — | — | — | — |
| 30 | 1.0 | Priority Current | — | — | — | — | — |
| 31 | 1.0 | Priority Current | — | — | — | — | — |
| 32 | 1.0 | Priority Current | — | — | — | — | — |
| 33 | 1.0 | Priority Current | — | — | — | — | — |
| 34 | 1.0 | Priority Current | — | — | — | — | — |
| 35 | 1.0 | Priority Current | — | — | — | — | — |
| 36 | 1.0 | Priority Current | — | — | — | — | — |
| 37 | 1.0 | Priority Current | — | — | — | — | — |
| 38 | 1.0 | Priority Current | — | — | — | — | — |
| 39 | 1.0 | Priority Current | — | — | — | — | — |
| 40 | 1.0 | Priority Current | — | — | — | — | — |
| 41 | 1.0 | Priority Current | — | — | — | — | — |
| 42 | 1.0 | Priority Current | — | — | — | — | — |
| 43 | 1.0 | Priority Current | — | — | — | — | — |
| 44 | 1.0 | Priority Current | — | — | — | — | — |
| 45 | 1.0 | Priority Current | — | — | — | — | — |
| 46 | 1.0 | Priority Current | — | — | — | — | — |
| 47 | 1.0 | Priority Current | — | — | — | — | — |
| 48 | 1.0 | Priority Current | — | — | — | — | — |
| 49 | 1.0 | Priority Current | — | — | — | — | — |
| 50 | 1.0 | Priority Current | — | — | — | — | — |
| 51 | 1.0 | Priority Current | — | — | — | — | — |
| 52 | 1.0 | Priority Current | — | — | — | — | — |
</details>

图 4-31 Wmplayer 优先级为 16 的线程，其优先级会时不时降低

MMCSS 的功能不仅是简单的优先级提升。由于 Windows 网络驱动程序和 NDIS 栈的本质特性，在收到来自网卡的中断后，DPC 是一种常见的延迟处理机制。但 DPC 运行在高于用户模式代码的 IRQL 级别上（有关 DPC 和 IRQL 的内容第 6 章），长时间运行的网卡驱动程序代码依然可能打断媒体播放，例如在网络传输或玩游戏时。

MMCSS 会向网络栈发送一个特殊命令，借此让网络栈在媒体播放过程中对网络数据包进行限流（throttle）。按照设计，这种限流可以实现最大化播放性能，但代价是牺牲少量网络吞吐量（不过在执行播放工作，例如玩在线游戏时，吞吐量的这种少量损失对网络操作造成的影响并不容易察觉）。由于这背后的具体机制并不属于调度器的范畴，因此这里不打算详细介绍。

MMCSS 还支持一种名为截止期限调度（deadline scheduling）的功能。该功能的思路在于:音频播放程序并非总是需要自己所属分类的最高优先级，如果此类程序使用了缓冲区机制（从磁盘或网络获取音频数据），随后在构建下一个缓冲区的同时播放上一个缓冲区中的数据，截止期限调度即可让客户端线程指定一个时间，代表为了避免卡顿，自己必须在这个时间获得足够高的优先级级别，不过在这个时间到来之前依然可以用相对较低（但依然位于自己所属分类）的优先级。线程可以使用 AvTaskIndexYield 函数指定自己必须能够运行的下一个时间，并借此指定获得自己所属分类最高优先级的时间。在这个时间到达前，线程可以继续用自己所属分类中最低的优先级运行，因此也就可以为系统留出更多 CPU 时间。

## 12. 自动提升

自动提升（autoboost）是一种以解决前文提到的优先级反转问题为目标的框架。它的想法在于:使用一种能够对相应线程的优先级（如果需要还可用于 I/O 优先级）进行提升的方式来追踪锁的所有者和锁的等待者，借此实现对线程的进一步处理。有关锁的信息存储在 KTHREAD 结构内部由 KLOCK\_ENTRY 对象组成的静态数组中。该机制的当前实现最多可使用 6 个项。每个 KLOCK\_ENTRY 维持两个二叉树:一个用于由线程所拥有的锁，另一个用于正在被线程等待的锁。这些树可通过优先级进行键控（keyed），因此需要通过恒定的时间来判断每个提升需要应用的最高优先级。如果需要提升，会将所有者的优先级设置为等待者的优先级。如果优先级过低会造成问题，该机制还可提升 I/O 的优先级。（I/O 优先级的详情请参阅第 6 章。）与所有优先级提升机制类似，自动提升可实现的最大优先级为 15。（实时线程的优先级永远不会被提升。）

该机制当前的实现会为推锁（pushlock）和受保护的互斥体同步基元使用自动提升框架，它们只会暴露给内核代码。（有关这些对象的内容见卷2第8章。）该框架还会被一些执行体组件用于某些特殊情况。后续版本的 Windows 可能会为具备所有权概念的用户模式可访问对象，例如关键部分（critical section）实现自动提升。

## 4.4.7 上下文切换

线程的上下文以及上下文切换过程随着处理器体系结构的不同而有较大差异。典型的上下文切换需要保存并加载下列数据:指令指针、内核栈指针以及指向线程运行所在地址空间（进程页表目录）的指针。

内核会将来自老线程的这些信息存储起来，具体过程为:将其推送给当前（老线程的）内核模式栈，更新栈指针，将栈指针保存到老线程的 KTHREAD 结构。随后该内核栈指针会被设置给新线程的内核栈，并加载新线程的上下文。如果新线程位于不同进程中，还会将该进程的页表目录载入一个特殊的处理器寄存器中，这样新进程的地址空间就可用了。（有关地址转换的介绍请参阅第 5 章。）如果需要交付的内核 APC 正处于挂起状态，随后还会请求 IRQL 为 1 的中断。（有关 APC 的详情请参阅卷 2 第 8 章。）否则，控制权会被传递给新线程中被还原的指令指针，随后新线程会恢复执行。

## 直接切换

Windows 8 和 Windows Server 2012 引入了一种名为直接切换（direct switch）的优化

机制，可以让线程让渡出自己的量程并提升给另一个线程，随后接受让渡的线程可以立即

调度到同一颗处理器上运行。在同步客户端/服务器场景中，这种方式可大幅提高吞吐量，因为客户端/服务器线程无法迁移至其他可能闲置或休止（parked）的处理器上远行。这种机制还可以这样理解:在任何特定时间里，只能运行客户端或服务器线程，因此线程调度器应当将其视作一个单一的逻辑线程。图4-32展示了使用直接切换后的效果。

调度器无法得知第一个线程（图 4-32 中的 T1）在发送出信号后即将进入等待状态，而这个信号涉及的一些同步对象恰恰是第二个线程（T2）正在等待的。因此必须调用一个特殊函数让调度器知道这种情况（原子信号和等待）。

如果可行，KiDirectSwitchThread 函数会真正执行切换。如果通过传递标志指出要尽可能使用直接切换，KiExitDispatcher 会调用这个函数。如果 KiExitDispatcher

![](images/page_226_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph Top["不使用直接切换"]
  T1["T1进入等待并唤醒T2"] --> T1
  T1 --> T2
  end

  subgraph Bottom["使用直接切换"]
  T1 --> T1
  T1 --> T2
  end
```
</details>

图 4-32 使用直接切换后的效果

通过另一个位标志做出了指示，还将应用优先级让渡，此时第一个线程的优先级会被“让渡”给第二个线程（前提是后者的优先级低于前者）。在当前实现中，这两个标志总是会配合使用（全部使用，或全部不使用），这意味着在任何直接切换尝试中，都会同时尝试进行优先级让渡。直接切换也可能失败，举例来说，目标线程的相关性可能会阻止它在当前处理器上运行。然而只要成功，第一个线程的量程就会传递给目标线程，第一个线程将失去自己的剩余量程。

直接切换目前主要用在下列场景中。

（1）线程调用了 SignalObjectAndWait 这个 Windows API（或内核等价的 NtSignalAndWaitForSingleObject）。
(2) ALPC（见卷2第8章）。
(3) 同步远程过程调用 (RPC)。
（4）COM 远程调用 [目前仅支持多线程单元（multithreaded apartment，MTA）之间的调用]。

## 4.4.8 调度场景

Windows 可以根据线程优先级告诉我们 “谁占用了 CPU”，但这种方法又是如何实现的？本小节将从线程层面介绍优先级驱动的抢占式多任务的实现原理。

## 1. 自愿切换

线程可以调用 WaitForSingleObject 或 WaitForMultipleObjects 等 Windows 等待函数，进而等待某些对象（如事件、互斥体、信号量、I/O 完成端口、进程、线程、窗口消息等），从而让自己进入等待状态，自愿放弃对处理器的使用。（有关等待对象的内容见第 8 章。）

图 4-33 演示了一个线程进入等待状态, 随后 Windows 选择一个新线程来运行的过程。在图 4-33 中, 顶部的方块 (线程) 自愿放弃处理器, 这样就绪队列中的下一个线程就可以运行了。(在图中使用 “运行中” 列中的光圈来代表。) 虽然从图中看来, 自愿放弃处理器的线程的优先级被降低了，但其实并非如此。该线程只是被放入了它正在等待的对象所

对应的等待队列中。

## 2. 抢占

在这种调度场景中，当高优先级线程做好准备就绪后，低优先级的线程会被抢占。出现这种情况的原因有多种，如高优先级线程的等待已完成（另一个线程所等待的事件发生了）、一个线程的优先级被提高或降低了。

无论任何一种情况，Windows 都必须决定当前运行中的线程是否需要继续运行，还是被抢占，以便运行优先级更高的线程。

![](images/page_227_chart_7.webp)

<details>
<summary>state_timeline</summary>

| Stage | Level |
| --- | --- |
| 到等待状态 | 14 |
| (Intermediate) | ~17.2 |
| 就绪 | ~17.2 |
</details>

图 4-33 自愿切换

![](images/page_227_image_9.webp)

注意 运行于用户模式的线程可以抢占运行于内核模式的线程。线程具体在哪种模式下运行并不重要，此时线程优先级是决定性因素。

当一个线程被抢占后，会被放置到所处优先级对应的就绪队列的最顶部（见图4-34）。

在图 4-34 中，优先级为 18 的线程从等待状态中恢复，重新控制了 CPU，导致当时正在运行的线程（优先级为 16）被放置到就绪队列的顶部。注意，这个被放置的线程并不会出现在队列尾部，而是会放在顶部。当发起抢占的线程运行完毕后，被放置的线程即可继续在自己的量程内运行。

## 3. 量程结束

当运行中的线程耗尽了自己的 CPU 量程后，Windows 必须决定是否要降低该线程的优先级，以及是否要将另一个线程调度到这颗处理器上。

如果线程的优先级被降低（例如因为之前获得的某些提升而被降低），Windows 会寻找另一个更适合的线程来调度，例如位于就绪队列中，并且比当前运行中的线程的新优先级更高的另一个线程。如果该线程的优先级未被降低，并且就绪队列中还有相同优先级的其他线程，Windows 会选择就绪队列中相同优先级的下一个线程来运行，随后还会将前一个线程移动到队列尾部，为其分配一个新的量程值，并将其状态由运行中改为就绪。这一过程如图 4-35 所示。如果没有其他已经就绪的相同优先级的线程，则原先的线程可以继续运行一个量程。

![](images/page_227_chart_16.webp)

<details>
<summary>state_timeline</summary>

| Level | State |
| --- | --- |
| 16 | Run Mid |
| 16 | Ready |
| 15 | Ready |
</details>

图 4-34 抢占式线程调度

![](images/page_227_image_18.webp)

图 4-35 量程结束时的线程调度

如上所述，Windows 并不会简单地依赖基于时钟间隔计时器的量程来调度线程，而是会使用精确的 CPU 时钟周期计数来维持量程目标。Windows 还会使用该计数器来确定当前是否适合终止线程的量程，这种情况之前可能就已经发生过，因此有必要详细讨论。

如果使用仅仅依赖时钟间隔计时器的调度模型，可能会出现下列情况。

(1) 线程 A 和线程 B 在一个时钟间隔期间变为就绪状态。(调度代码并非只能在每个时钟间隔运行, 因此这种情况很常见。)
(2) 线程 A 开始运行但中断了一段时间。处理该中断所用时间被记账给该线程。
(3) 中断处理完成后线程 A 再次开始运行, 但很快遇到了下一个时钟间隔。调度器只能假设线程 A 在这段时间里一直在运行, 因此就切换到了线程 B。
(4) 线程 B 开始运行并恰好运行了一个完整的时钟间隔（除非遇到抢占或中断处理）。

在上述场景中，线程 A 遭遇了两种方式的不公平对待。首先，处理设备中断所用的

时间被算在它使用的 CPU 时间里，但实际上这个线程可能与中断没有任何关系。（中断的处理会在处理那一刻运行中的任何线程的上下文中进行，详见第 6 章。）其次在线程 A 被调度的那个时钟周期里，实际调度前所经历的时间也被算在了它的 CPU 时间里。图 4-36 展示了这样的场景。

Windows 会精确记录所调度线程运行过程中使用的 CPU 时钟周期数量（不包含中断处理）。此外 Windows 还会记录在线程量程结束时，线程应该使用掉的时钟周

![](images/page_228_image_12.webp)

<details>
<summary>text_image</summary>

线程A和线程B
准备好运行
空闲
线程A
中断
间隔1
间隔2
</details>

图 4-36 在 Vista 之前版本 Windows 中不公平的时间切片

期数量程目标。因此上述针对线程 A 的那些不公平决策在 Windows 中将不再出现。此时会发生下列情况，如图 4-37 所示。

![](images/page_228_image_15.webp)

<details>
<summary>text_image</summary>

线程A和线程B
准备好运行
空闲
中断
线程A
线程B
间隔1
间隔2
间隔3
</details>

图 4-37 对上述场景的示意

（1）线程 A 和线程 B 在一个时钟间隔期间变为就绪状态。
(2) 线程 A 开始运行但中断了一段时间。处理该中断所用的时间不会被记账给该线程。
(3) 中断处理完成后线程 A 再次开始运行, 但很快遇到了下一个时钟间隔。调度器检查为线程 A 记账的 CPU 时钟周期数, 并将其与量程计数时预计记账的 CPU 时钟周期数进行对比。
（4）由于前一个数值远小于预期值，因此调度器会假设线程 A 是在一个时钟间隔的期间内运行的，并且可能遇到了额外的中断。
(5) 线程 A 的量程额外增加一个时钟间隔, 量程目标重新计算。这样, 线程 A 就有机会运行一个完整时钟间隔了。
(6) 在下一个时钟间隔，线程 A 用完了自己的量程，线程 B 得到机会开始运行。

## 4. 终止

当一个线程运行完成（可能是因为它从主例程返回时调用了 ExitThread，或被 TerminateThread 终止）后，它会从运行中状态转换为已终止状态。如果该线程对象上没有打开的句柄，该线程会被从进程线程列表中删除，相关数据结构也会被撤销分配并释放。

## 4.4.9 空闲线程

如果 CPU 上不存在可运行的线程，Windows 会调度该 CPU 的空闲线程。每颗 CPU 都有自己专用的空闲线程。这是因为在多处理器系统中，当一颗 CPU 正在执行线程时，其他 CPU 可能没有任何线程需要执行。每颗 CPU 的空闲线程均可通过该 CPU 的 PRCB 中的指针找到。

所有空闲线程都属于空闲进程。从很多方面来看，空闲进程和空闲线程都是一种特殊的情况。当然，它们可以用 EPROCESS/KPROCESS 和 ETHREAD/KTHREAD 结构来表示，但它们并非执行体管理器进程和线程对象。空闲进程也不会出现在系统进程列表中。（因此它不会出现在内核模式调试器!process 0 0 命令的输出结果中。）然而空闲线程或线程及其进程可通过其他方式找到。

## 实验:查看空闲线程和空闲进程的结构

我们可以在内核模式调试器中使用!pcr 命令找到空闲线程和进程结构。(PCR 的英文全称是 processor control region, 中文名为处理器控制区域。) 该命令可显示来自 PCR 和相关 PRCB 的信息子集。!pcr 命令可接受一个数字参数, 该数字代表了要显示的 PCR 对应的 CPU 编号。引导处理器为处理器 0, 该处理器是始终存在的, 因此!pcr 0 命令总是可以生效。下列输出显示了在一个 64 位八核处理器系统中通过本地内核调试会话运行该命令后的输出结果。

```python
lkd> !pcr
KPCR for Processor 0 at fffff80174bd0000:
    Major 1 Minor 1
    NtTib.ExceptionList: fffff80176b4a000
        NtTib.StackBase: fffff80176b4b070
        NtTib.StackLimit: 000000000108e3f8
    NtTib.SubSystemTib: fffff80174bd0000
        NtTib.Version: 0000000074bd0180
    NtTib.UserPointer: fffff80174bd07f0
        NtTib.SelfTib: 00000098af072000

        SelfPcr: 0000000000000000
            Prcb: fffff80174bd0180
            Irql: 0000000000000000
            IRR: 000000000000000
            IDR: 000000000000000
        InterruptMode: 000000000000000
            IDT: 00000000000000
            GDT: 00000000000000
            TSS: 00000000000000

        CurrentThread: fffffb882fa27c08
        NextThread: 00000000000000
```

IdleThread: fffff80174c4c940

DpcQueue:

从上述输出结果中可知，在获取该内存转储的那一刻，CPU 0 正在执行的线程并非其空闲线程，因为 CurrentThread 和 IdleThread 指针是不同的。在多 CPU 系统中，可以尝试运行!pcr 1、!pcr 2 命令，以此类推，直到针对所有处理器运行完毕。随后就会观察到每个 IdleThread 指针都是不同的。

随后针对所发现的空闲线程地址运行!thread 命令。

```txt
lkd> !thread fffff80174c4c940
THREAD fffff80174c4c940  Cid 0000.0000 Teb: 0000000000000000 Win32Thread:
0000000000000000 RUNNING on processor 0
Not impersonating
DeviceMap                       ffff800a52e17ce0
Owning Process               fffff80174c4b940      Image:       Idle
Attached Process               fffffb882e7ec7640      Image:       System
Wait Start TickCount        1637993          Ticks: 30 (0:00:00:00.468)
Context Switch Count       25908837         IdealProcessor: 0
UserTime                           00:00:00.000
KernelTime                           05:51:23.796
Win32 Start Address nt!KiIdleLoop (0xffff801749e0770)
Stack Init fffff80176b52c90 Current fffff80176b52c20
Base fffff80176b53000 Limit fffff80176b4d000 Call 000000000000000
Priority 0 BasePriority 0 PriorityDecrement 0 IoPriority 0 PagePriority 5
```

最后，针对上述输出结果中所示的拥有进程运行!process 命令。简单起见；我们添加第二个参数值 3，这会导致!processto 命令只针对每个线程显示最少量的信息。

```txt
lkd> !process fffff80174c4b940 3
PROCESS fffff80174c4b940
    SessionId: none Cid: 0000     Peb: 00000000   ParentCid: 0000
    DirBase: 001aa000 ObjectTable: ffff800a52e14040  HandleCount: 2011.
    Image: Idle
    VadRoot ffffb882e7elae70 Vads 1 Clone 0 Private 7. Modified 1627. Locked 0.
    DeviceMap 0000000000000000
    Token                             ffff800a52e17040
    ElapsedTime                          07:07:04.015
    UserTime                          00:00:00.000
    KernelTime                          00:00:00.000
    QuotaPoolUsage[PagedPool]        0
    QuotaPoolUsage[NonPagedPool]      0
    Working Set Sizes (now,min,max) (7, 50, 450) (28KB, 200KB, 1800KB)
    PeakWorkingSetSize                   1
    VirtualSize                          0 Mb
    PeakVirtualSize                   0 Mb
    PageFaultCount                          2
    MemoryPriority                    BACKGROUND
    BasePriority                        0
    CommitCharge                        0
```

```txt
THREAD fffff80174c4c940 Cid 0000.0000 Teb: 0000000000000000
Win32Thread: 000000000000000 RUNNING on processor 0
THREAD ffff9d81e230ccc0 Cid 0000.0000 Teb: 000000000000000
Win32Thread: 000000000000000 RUNNING on processor 1
```

```sql
THREAD ffff9d81elbd9cc0 Cid 0000.0000 Teb: 0000000000000000
Win32Thread: 0000000000000000 RUNNING on processor 2
THREAD ffff9d81e2062cc0 Cid 0000.0000 Teb: 0000000000000000
Win32Thread: 0000000000000000 RUNNING on processor 3
THREAD ffff9d81e21a7cc0 Cid 0000.0000 Teb: 000000000000000
Win32Thread: 0000000000000000 RUNNING on processor 4
THREAD ffff9d81e22ebcc0 Cid 0000.0000 Teb: 000000000000000
Win32Thread: 000000000000000 RUNNING on processor 5
THREAD ffff9d81e2428cc0 Cid 0000.0000 Teb: 00000000000000
Win32Thread: 00000000000000O RUNNING on processor 6
THREAD ffff9d81e256bccO Cid 0OOO.OOOO Teb: 0OOOOOOOOOOOOOOO
Win32Thread: 0OOOOOOOOOOOOOOOO RUNNING on processor 7
```

这些进程和线程地址还可配合 dt nt!\_EPROCESS、dt nt!\_KTHREAD 以及其他此类命令使用。

上述实验展示了与空闲进程及其线程有关的一些反常情况。调试器显示的映像名为“Idle”（该名称来自 EPROCESS 结构的 ImageFileName 成员），但各种 Windows 实用工具会将该空闲进程显示为不同名称。任务管理器和 Process Explorer 将其称为 System Idle Process，Tlist 工具将其称作 System Process。它的进程 ID 和线程 ID（即客户端 ID，或调试器输出结果中所示的 Cid）均为 0，其 PEB 和 TEB 指针也是 0，空闲进程或其线程的很多其他字段也是 0。因为空闲进程没有用户模式地址空间，其线程不执行任何用户模式代码，所以也不需要用于管理用户模式环境所需的各类数据。此外，空闲进程并非一种对象管理器进程对象，其空闲线程也不是对象管理器线程对象。相反，初始空闲线程和空闲进程结构是静态分配的，可用于在进程管理器和对象管理器被初始化之前实现系统自举。后续的空闲线程结构则是在系统中更多处理器上线后动态分配的（简单地从非换页池中分配，无须对象管理器参与）。一旦进程管理初始化完成，就会使用一个特殊变量 PsIdleProcess 指向空闲进程。

对于空闲进程，最有趣的一个反常之处可能在于，Windows 会将空闲线程的优先级报告为 0。然而实际上，空闲线程的优先级成员值是没有意义的，因为这些线程只有在没有其他线程运行时才会选中并进行分配。它们的优先级从不需要与其他线程的优先级进行比较，也不需要将空闲线程放入就绪队列，因为空闲线程从来不会成为任何就绪队列的一部分。（每个 Windows 系统中只有一个线程真正运行在优先级 0 下，即零页面线程，见第 5 章。）

正如空闲线程对于选择执行是一种特例，对于抢占，它们也是一种特例。空闲线程的例程 KiIdleLoop 会执行一系列操作，以避免自己被常规方式运行的其他线程抢占。当处理器上不存在可运行的非空闲线程时，该处理器会在自己的 PRCB 中被标记为空闲。随后，如果有线程被选中在该空闲处理器上执行，该线程的地址会存储到空闲处理器的 PRCB 中的 NextThread 指针内。在每一次循环过程中，空闲线程都会检查该指针。

虽然不同体系结构之间的流程细节有所差异（这也是少数用汇编语言，而非 C 语言编写的例程之一），但空闲线程的基本操作步骤如下。

（1）空闲线程短暂开启中断，进而让任何挂起的中断顺利交付，随后（使用 x86 和 x64 处理器的 STI 和 CLI 指令）关闭中断。这是必需的，因为空闲线程执行过程中的大部分时间里中断都是关闭的。
(2) 在某些体系结构的调试版系统（debug build）中，空闲线程会检查是否有内核模

式调试器正试图打断系统的执行。如果有，则会提供这样的访问。

（3）空闲线程会检查处理器上是否有任何挂起的 DPC（详见第 6 章）。如果 DPC 在加入队列时没有生成 DPC 中断，那么该 DPC 会被挂起。如果 DPC 正在挂起，空闲循环会调用 KiRetireDpcList 来交付 DPC。这样做还会执行计时器到期处理以及延迟就绪处理，后者将在 4.4.13 节详细介绍。KiRetireDpcList 必须在中断关闭的情况下进入，因此第 1 步结束时中断会关闭。KiRetireDpcList 退出时，中断依然处于关闭状态。
（4）空闲线程检查是否请求了量程终止处理。如果有，则调用 KiQuantumEnd 处理该请求。
（5）空闲线程检查是否有线程被选中随后在该处理器上运行。如果有，则会分配该线程。出现这种情况的原因有多种，例如第3步所处理的DPC或计时器过期解决了等待线程的等待状态，或其他正处于空闲循环的处理器为该处理器选择了一个线程来运行。
（6）如果接到请求，空闲线程会检查已就绪要在其他处理器上运行的线程，并且在可行的情况下，会将其中一个线程放在本地进行调度。（该操作的详细解释见4.4.12节。）
(7) 空闲线程调用已注册的电源管理处理器空闲例程（如果需要执行任何电源管理功能的话），该例程可能位于处理器的电源驱动程序（例如 intelppm.sys）中，如果此类驱动程序不可用，也可能位于 HAL 中。

## 4.4.10 线程的挂起

线程可分别使用 SuspendThread 和 ResumeThread API 函数显式挂起和恢复。每个线程有一个挂起计数，每次挂起会导致该计数增加，恢复会导致该计数减少。如果数值为 0，意味着线程可以自由执行，否则将无法执行。

为了实现挂起，该线程需要在内核 APC 中排队。当线程切换为执行状态时，会首先执行该 APC，这会让线程处于等待状态，只有在获得事件信号后线程才能最终恢复。

如果处于等待状态的线程收到了挂起请求，这种挂起机制将产生显而易见的缺陷，因为这意味着为了挂起该线程，反而要首先将其唤醒。这可能会导致内核栈换入（如果该线程的内核栈之前处于换出状态）。Windows 8.1 和 Windows Server 2012 R2 增加了一种名为轻型挂起（lightweight suspend）的机制，可以在不使用 APC 机制的前提下将处于等待状态的线程直接挂起，此时会直接操作线程在内存中的对象将其标记为已挂起。

## 4.4.11 （深度）冻结

在冻结机制中，进程会进入挂起状态，并且无法通过针对进程中的线程调用ResumeThread更改这种状态。如果系统需要挂起UWP应用，这种机制将非常有用。当一个Windows应用切换到前台就会发生这种情况，例如在平板模式下有另一个应用被切换到前台，或在桌面模式下有应用被最小化。在这种情况下，系统会为应用提供大约5s的时间来完成工作，通常这段时间可以用来保存应用程序的状态。保存状态的操作很重要，因为如果内存资源变得非常低，Windows应用可能会在不事先通知的情况下被终止。如果应用被终止，那么还可在下次启动时重新加载其状态，在用户感觉中，这个应用就好像从来不曾被关闭一样。冻结一个进程，意味着同样以无法通过ResumeThread唤醒的方式挂起进程中的所有线程。KTHREAD结构中的一个标志可以用来表示某个线程是否被冻结。为了让线程可以执行，其挂起计数必须为0，并且必须清除该冻结标志。

深度冻结增加了一个额外约束:进程中新建的线程同样无法启动。举例来说，如果通过调用 CreateRemoteThreadEx 在深度冻结的进程中新建了线程，线程在实际启动前也会被冻结。这也是冻结功能最典型的用法。

进程和线程冻结功能并未直接暴露到用户模式。它们主要被进程状态管理器（Process State Manager，PSM）服务在内部使用，该服务负责向内核发出请求以便进行深度冻结和解冻。

我们也可以使用作业进行进程冻结。冻结和解冻作业的能力尚未公开文档化，但只需使用标准的 NtSetInformationJobObject 系统调用即可实现。这一能力主要被 Windows 应用所用，毕竟所有 Windows 应用的处理都是通过作业的方式进行的。此类作业可能包含一个进程（Windows 应用本身），但也可能包含与该 Windows 应用有关的后台任务承载进程，因此可通过一步操作冻结或解冻这种作业下的所有进程。（Windows 应用详见卷 2 第 8 章。）

## 实验:深度冻结

在这个实验中，我们会通过对虚拟机进行调试来观察深度冻结的发生。

(1) 使用管理员特权打开 WinDbg，并将其附加到运行 Windows 10 的虚拟机。
(2) 按快捷键 Ctrl+Break 让虚拟机中断。
(3) 当深度冻结开始时设置一个断点，并使用命令显示被冻结的进程:

```txt
bp nt!PsFreezeProcess "!process -1 0; g"
```

(4) 输入 g(go) 命令或按 F5 键, 应该会看到出现了很多深度冻结。

(5) 从任务栏打开 Cortana 界面, 随后关闭该界面。大约 5s, 应该可以看到类似下列的内容。

```txt
PROCESS 8f518500 SessionId: 2 Cid: 12c8 Peb: 03945000 ParentCid: 02ac
DirBase: 054007e0 ObjectTable: b0a8a040 HandleCount: 988.
Image: SearchUI.exe
```

(6) 随后在调试器中中断，显示有关该进程的更多信息。

```txt
1: kd> !process 8f518500 1
PROCESS 8f518500 SessionId: 2 Cid: 12c8 Peb: 03945000 ParentCid: 02ac
DeepFreeze
    DirBase: 054007e0 ObjectTable: b0a8a040 HandleCount: 988.
    Image: SearchUI.exe
    VadRoot 95c1ffd8 Vads 405 Clone 0 Private 7682. Modified 201241. Locked 0.
    DeviceMap a12509c0
    Token                               b0a65bd0
    ElapsedTime                          04:02:33.518
    UserTime                          00:00:06.937
    KernelTime                          00:00:00.703
    QuotaPoolUsage[PagedPool]        562688
    QuotaPoolUsage[NonPagedPool]      34392
    Working Set Sizes (now,min,max) (20470, 50, 345) (81880KB, 200KB, 1380KB)
    PeakWorkingSetSize                   25878
    VirtualSize                          367 Mb
    PeakVirtualSize                   400 Mb
    PageFaultCount                           307764
    MemoryPriority                    BACKGROUND
```

```txt
BasePriority                      8
CommitCharge                   8908
Job                           8£575030
```

(7) 请注意调试器写入的 DeepFreeze 属性。另外请注意该进程是某个作业的一部分。使用!job 命令可查看详情。

```txt
1: kd> !job 8f575030
Job at 8f575030
    Basic Accounting Information
        TotalUserTime:                  0x0
        TotalKernelTime:               0x0
        TotalCycleTime:                0x0
        ThisPeriodTotalUserTime:   0x0
        ThisPeriodTotalKernelTime: 0x0
        TotalPageFaultCount:          0x0
        TotalProcesses:               0x1
        ActiveProcesses:            0x1
        FreezeCount:                    1
        BackgroundCount:           0
        TotalTerminatedProcesses:   0x0
        PeakJobMemoryUsed:         0x38e2
        PeakProcessMemoryUsed:   0x38e2
Job Flags
    [cpu rate control]
    [frozen]
    [wake notification allocated]
    [wake notification enabled]
    [timers virtualized]
    [job swapped]
Limit Information (LimitFlags: 0x0)
Limit Information (EffectiveLimitFlags: 0x3000)
CPU Rate Control
    Rate = 100.00%
    Scheduling Group: a469f330
```

（8）该作业会被应用 CPU 速率控制（有关 CPU 速率控制的详细介绍参见 4.5.2 节）并被冻结。将调试器与虚拟机分离并关闭调试器。

## 4.4.12 线程的选择

逻辑处理器需要选择接下来运行的线程时，会调用 KiSelectNextThread 调度器函数。这种情况会发生在多种场景中。

（1）发生一次相关性硬变更，使得当前运行中或待命的线程无法符合在所选逻辑处理器上继续运行的条件，因而需要选择另一个线程来运行。
（2）当前运行中的线程量程结束，而它之前运行所用的对称多线程（Symmetric Multithreading，SMT）集已经变得非常忙碌，而理想节点上的其他SMT集处于完全空闲的状态。（对称多线程是第2章介绍的超线程技术的学名。）调度器针对当前线程执行量程终止迁移，因此必须选择另一个线程来运行。
（3）等待操作完成，等待状态寄存器中存在等待处理的调度操作（也就是说，其优先级或相关性位已经设置）。

在这些情况下，调度器将表现出如下行为。

(1) 调度器调用 KiSelectReadyThreadEx, 搜索处理器应该运行的下一个已就绪线程, 并检查是否找到这样的线程。
(2) 如果未找到就绪线程, 则会启用空闲调度器, 并选择空闲线程来执行。如果找到了就绪线程, 则会酌情将其以就绪状态放置在本地或共享的就绪队列中。

只有在逻辑处理器需要选择（但尚未运行）下一个已调度线程时，才需要执行KiSelectNextThread操作（这也是该线程会进入就绪状态的原因）。不过其他情况下，逻辑处理器会立即运行下一个已就绪线程，或在此类线程不可用时执行其他操作（但不会进入空闲状态），例如在遇到下列情况时。

（1）优先级变化导致当前待命或运行中的线程不再是所选逻辑处理器上优先级最高的已就绪线程，这意味着现在必须运行一个优先级更高的已就绪线程。
(2) 线程已通过调用 YieldProcessor 或 NtYieldExecution 明确放弃, 另一个线程可能已做好执行准备。
(3) 当前线程的量程已到期，相同优先级级别的其他线程同样需要得到机会来运行。
(4) 线程失去了自己的优先级提升，导致类似上一种情况的优先级变化。
(5) 空闲调度器正在运行, 需要检查在空闲调度被请求, 以及空闲调度器开始运行这两种状态期间, 是否没有出现过已就绪线程。

有一种简单的方法可以用来记住所运行例程之间的差异:检查逻辑处理器是否需要运行一个不同的线程（此时会调用 KiSelectNextThread），或是只要可行就运行另一个不同的线程（此时会调用 KiSelectReadyThreadEx）。无论任何情况，由于每颗处理器都属于一个共享的就绪队列（由 KPRCB 指向），KiSelectReadyThreadEx 可以直接检查当前逻辑处理器（LP）的队列，移除所找到的第一个优先级最高的线程，除非该线程的优先级低于当前运行中的线程（取决于当前线程是否被允许继续运行，不过 KiSelectNextThread 场景并不是这种情况）。如果不存在更高优先级的线程（或没有已就绪线程），则不会返回任何线程。

## 空闲调度器

空闲线程运行时，会检查是否启用了空闲调度器。如果启用，空闲线程会开始扫描其他进程的就绪队列，以查找可由自己调用 KiSearchForNewThread 来运行的线程。与该操作有关的运行开销并不会记账给空闲线程时间，但会记账给中断和 DPC 时间（记账给处理器），因此空闲调度时间可以视作系统时间。KiSearchForNewThread 算法是基于上一节提到的函数实现的，下文会详细介绍。

## 4.4.13 多处理器系统

单处理器系统中的调度相对简单:想要运行的最高优先级线程将始终可以运行。不过多处理器系统就比较复杂了。这是因为 Windows 会试图将线程调度到对线程来说最优的处理器上，所以不仅要考虑线程的首选处理器和之前运行时使用的处理器，还要考虑多处理器系统本身的配置。因此，虽然 Windows 会尝试着将优先级最高的可运行线程调度到所有可用 CPU 上，但只能保证在某个 CPU 上运行一个最高优先级的线程。对于共享的就绪队列（线程没有相关性限制），这种保证更强一些。每个共享的处理器组都可以运行至

少一个最高优先级线程。

在详细介绍决定何时在哪里运行哪个线程所用的算法前，先来看看 Windows 为了在多处理器系统中维持追踪线程和处理器状态时所用到的额外信息，以及 Windows 可支持的 3 种多处理器系统类型（SMT、多核、NUMA）。

## 1. 封装集和 SMT 集

在处理逻辑处理器拓扑时，Windows.会使用 KPRCB 中的 5 个字段来确定适合的调度决策。第一个字段 CoresPerPhysicalProcessor 决定了逻辑处理器是否为多核封装的一部分，这是通过处理器所返回的 CPUID 四舍五入为 2 的幂次计算而来的。第二个字段 LogicalProcessorsPerCore 决定了逻辑处理器是否为 SMT 集的一部分，例如是否为启用超线程技术的 Intel 处理器，这也是通过 CPUID 查询和四舍五入而来的。将这两个数字相乘即可知道每个封装中包含的逻辑处理器数量，也就是一个处理器插槽中容纳的实际物理处理器数量。借助这些数字，即可为每个 PRCB 填充自己的 PackageProcessorSet 值。这是一种相关性掩码，描述了这个处理器组（因为封装会被限制在同一个组中）中的哪个其他逻辑处理器属于同一颗物理处理器。类似地，CoreProcessorSet 值可以将同一个内核中的其他逻辑处理器连接在一起，这也叫作一个 SMT 集。最后，GroupSetMember 值定义了可以用当前处理器组中的哪个位掩码（bitmask）来标识这颗逻辑处理器。例如，逻辑处理器 3 的 GroupSetMember 值通常为 8（2 的 3 次方）。

## 实验:查看逻辑处理器信息

我们可以在内核模式调试器中使用!smt命令查看 Windows 为 SMT 处理器维持的信息。下列输出结果来自一台支持 SMT 的四核心 Intel Core i7 系统的计算机（共 8 颗逻辑处理器）。

```txt
1kd> !smt
SMT Summary:
--------------------------------

KeActiveProcessors:
**********-------------------------(0000000000000ff)
IdleSummary:
-****_*-------------------------(00000000000009e)
No PRCB          SMT Set                              APIC Id
 0 fffff803d7546180 **--------------------------(000000000000003) 0x00000000
 1 ffffba01cb31a180 **--------------------------(000000000000003) 0x00000001
 2 ffffba01cb3dd180 --**--------------------------(0000000000000c) 0x00000002
 3 ffffba01cb122180 --**--------------------------(000000000000c) 0x0000003
 4 ffffba01cb266180 ---**--------------------------(0000000000c) 0x000004
 5 ffffba01cabd6180 ---**--------------------------(00000000c) 0x0000c
 6 ffffba01cb491180 ---**--------------------------(0000c) 0x0c
 7 ffffbao1cb5d418o ---**--------------------------(OOOOOOOOOOc)  OOOOOOO7
```

```txt
Maximum cores per physical processor: 8
Maximum logical processors per core: 2
```

## 2. NUMA 系统

Windows 还支持另一种多处理器系统类型:非一致内存访问架构（Non-Uniform Memory Architecture, NUMA)。在 NUMA 系统中，处理器会被分为一组组名为节点的较小单元。每个节点有自己的处理器和内存，通过一种缓存一致的互联总线连接组成大规模系统。说这些系统是“非一致”的，是因为每个节点都有自己的本地高速内存。虽然任何节点中的任何处理器都可以访问所有内存，但节点本地内存的访问速度通常更快。

内核会将 NUMA 系统中有关每个节点的信息保存在名为 KNODE 的数据结构中。内核变量 KeNodeBlock 是一种指针数组，指向每个节点的 KNODE 结构。我们可以使用内核模式调试器的 dt 命令查看 KNODE 结构的格式，如下所示。

```txt
lkd> dt nt!_KNODE
+0x000 IdleNonParkedCpuSet : Uint8B
+0x008 IdleSmtSet          : Uint8B
+0x010 IdleCpuSet          : Uint8B
+0x040 DeepIdleSet         : Uint8B
+0x048 IdleConstrainedSet : Uint8B
+0x050 NonParkedSet       : Uint8B
+0x058 ParkLock            : Int4B
+0x05c Seed                : Uint4B
+0x080 SiblingMask        : Uint4B
+0x088 Affinity           : _GROUP_AFFINITY
+0x088 AffinityFill      : [10] UChar
+0x092 NodeNumber         : Uint2B
+0x094 PrimaryNodeNumber : Uint2B
+0x096 Stride               : UChar
+0x097 Spare0             : UChar
+0x098 SharedReadyQueueLeaders : Uint8B
+0x0a0 ProximityId       : Uint4B
+0x0a4 Lowest              : Uint4B
+0x0a8 Highest             : Uint4B
+0x0ac MaximumProcessors : UChar
+0x0ad Flags               : _flags
+0x0ae Spare10             : UChar
+0x0b0 HeteroSets       : [5] _KHETERO_PROCESSOR_SET
```

## 实验:查看 NUMA 信息

我们可以在内核模式调试器中使用!numa 命令查看 Windows 为 NUMA 系统中每个节点维护的信息。如果希望在不具备此类硬件的情况下执行与 NUMA 系统有关的实验，可以配置 Hyper-V 虚拟机包含超过一个的 NUMA 节点以供来宾虚拟机使用。若要配置 Hyper-V 虚拟机使用 NUMA，请执行如下操作。（宿主计算机必须具备 4 颗以上的逻辑处理器。）

(1) 打开 Start 菜单，输入 hyper，随后单击 Hyper-V Manager 选项。
(2) 确保虚拟机已经关机, 否则无法进行后续操作。
（3）在 Hyper-V 管理器中右击虚拟机，选择 Settings 打开该虚拟机的设置。
(4) 单击 Memory 节点，确保 Dynamic Memory 未被选中。
(5) 单击 Processor 节点，在 Number of virtual processors 文本框中输入 4，如图 4-38 所示。
(6) 展开 Processor 节点，选择 NUMA 子节点。
(7) 在 Maximum number of processors 和 Maximum NUMA nodes allowed on a socket 框中输入 2，如图 4-39 所示。

![](images/page_238_image_2.webp)

<details>
<summary>text_image</summary>

Win10x6VM
Hardware
Add Hardware
BIOS
Soft flow CD
Memory
2045-195
IDE Controller 0
Hard Drive
Win10x6VM.yhdx
Processor
You can modify the number of virtual processors based on the n
the physical computer. You can also modify other resource con:
Number of virtual processors: 4
Resource control
You can use resource controls to balance resources among vir
Virtual machine reserve (percentage): 0
Percent of total system resources: 0
</details>

图 4-38 在 Number of virtual processors 文本框中输入 4

![](images/page_238_image_4.webp)

<details>
<summary>text_image</summary>

Memory
2045 HD
Processor
4 Virtual processors
Compatibility
NUMA
IDE Controller 0
Hard Drive
Non-uniform Memory
IDE Controller 1
DVD Drive
MST-10-10-36.750
SCST Controller
Network Adapter
Processors: 4
NUMA nodes: 2
Sockets: 1
NUMA topology
Select the maximum number of processors and memory allowed on a single virtual non-uniform memory architecture (NUMA) node.
Maximum number of processors:
2
Maximum amount of memory (MB):
308.78
Select the maximum number of nodes allowed on a single socket.
Maximum NUMA nodes allowed on a socket:
2
</details>

图 4-39 在 Maximum number of processors 和 Maximum NUMA nodes allowed on a socket 文本框中输入 2

(8) 单击 OK 按钮保存设置。
(9) 启动虚拟机。
（10）使用内核模式调试器运行!numa 命令。按照上述步骤配置的虚拟机可看到如下输出结果。

```python
2: kd> !numa
NUMA Summary:
-----------------------------------
    Number of NUMA nodes : 2
    Number of Processors : 4
unable to get nt!MmAvailablePages
    MmAvailablePages      : 0x00000000
    KeActiveProcessors   :
    ****---------- (0000000f)

    NODE 0 (FFFFFFFF820510C0):
    Group          : 0 (Assigned, Committed, Assignment Adjustable)
    ProcessorMask     : **---------- (00000003)
    ProximityId       : 0
    Capacity         : 2
    Seed            : 0x00000001
    IdleCpuSet       : 00000003
    IdleSmtSet       : 00000003
    NonParkedSet       : 00000003
Unable to get MiNodeInformation
```

NODE 1 (FFFFFFFF8719E0C0):

```txt
Group           : 0 (Assigned, Committed, Assignment Adjustable)
ProcessorMask     : --**-------------------------- (0000000c)
ProximityId      : 1
Capacity          : 2
Seed            : 0x00000003
IdleCpuSet       : 00000008
IdleSmtSet       : 00000008
NonParkedSet   : 0000000c
Unable to get MiNodeInformation
```

如果应用程序希望通过 NUMA 系统获得最佳性能，可设置相关性掩码，限制进程只能在特定节点的处理器上运行。不过在可感知 NUMA 的调度算法的帮助下，Windows 已经将几乎所有线程都限制为只在一个 NUMA 节点运行了。

4.4.15 节将介绍 NUMA 系统中的调度算法。(第 5 章将介绍为了充分利用节点本地内存所进行的内存管理器优化。)

## 3. 处理器组的分配

在查询系统拓扑并在逻辑处理器、SMT 集、多核封装以及物理处理器插槽之间构建各种关系时，Windows 会将处理器分配到相应的组，借此（通过前文提到的扩展相关性掩码）描述其相关性。这是由 KePerformGroupConfiguration 例程进行的，系统初始化过程中，在执行任何其他第 1 阶段工作前会调用该例程。整个过程如下。

（1）该函数查询检测到的所有节点（KeNumberNodes），计算每个节点的容量，即节点可以包含多少颗逻辑处理器。这个值会存储到 KeNodeBlock 数组的 MaximumProcessors 中，这个字段标识了系统中的所有 NUMA 节点。

如果系统支持 NUMA 临近 ID (Proximity ID)，则会查询每个节点的临近 ID，并保存到节点块中。

(2) 分配 NUMA 距离数组 (KeNodeDistance)，计算每个 NUMA 节点之间的距离。

接下来的一系列步骤将处理用于取代默认 NUMA 分配，由用户配置的特定选项。例如假设有系统安装了 Hyper-V，并将虚拟机监控程序配置为自动启动。如果 CPU 不支持扩展的虚拟机监控程序接口，则只能启用一个处理器组，所有 NUMA 节点都将关联到组 0（只要能容纳在内）。因此这种情况下 Hyper-V 将无法发挥处理器数量超过 64 颗的计算机的全部性能。

（3）该函数会检查加载器（loader）是否传递了任何静态组分配数据（进而可由用户来配置）。这些数据决定了每个 NUMA 节点的临近信息和组分配。

![](images/page_239_image_11.webp)

注意 使用大型 NUMA 服务器的用户，可能出于测试或验证等目的而需要自定义地控制临近信息和组分配，此时可通过 Group Assignment 与 Node Distance 注册表值提供这些信息。这些注册表值位于注册表 HKLM\SYSTEM\CurrentControlSet\Control\NUMA 键下。这些数据的格式为:一个计数值，后跟临近 ID 和组分配组成的数组，所有值均为 32 位值。

(4) 在将这些数据作为有效数据前, 内核会查询临近 ID 来匹配节点编号, 并根据请求将其与组编号关联。随后需要确保 NUMA 节点 0 关联至组 0, 并且所有 NUMA 节点的容量与组的规模一致。最后, 该函数会检查有多少组还具备剩余容量。

![](images/page_239_image_14.webp)

注意 在任何情况下，NUMA 节点 0 始终会分配给组 0。

(5) 内核会尝试动态地将 NUMA 节点分配给组, 同时会遵循按照前文描述传递而来的静态配置的节点。通常来说, 内核会试图创建最小数量的组, 让每个组包含尽可能多的 NUMA 节点。然而, 如果不希望使用这种行为, 也可以通过加载器参数/MAXGROUP, 借助 maxgroup 这个 BCD 选项进行其他方式的配置。使用该值可以覆盖默认行为, 让算法将尽可能多的 NUMA 节点分配到尽可能多的组中, 同时依然符合最多 20 个组这一限制。如果只有一个节点, 或如果所有节点都可以纳入同一个组 (并且 maxgroup 选项被关闭), 系统会按照默认设置将所有节点分配给组 0。

(6) 如果有多个节点, Windows 会检查静态 NUMA 节点距离 (如果存在的话)。随后会按照容量对所有节点排序, 这样最大容量的节点会排在最前。在组数量最小化的模式下, 内核会计算容量总和进而确定处理器数量的最大值。随后将这个数值除以每个组包含的处理器数量, 内核即可假设计算机上处理器组的总数 (最多可以有 20 个)。在组数量最大化模式下, 一开始就会假设会有尽可能多的节点 (最多依然是 20 个)。
（7）随后内核开始最终的分配过程。所有上述固定分配会进行提交，并根据分配创建所需的组。
（8）随后所有 NUMA 节点被重新打乱，借此将一个组中不同节点之间的距离降至最低。换句话说，距离更近的节点会放在同一个组中，并按照距离排序。
（9）对于任何动态配置的节点，也会执行相同的组分配过程。
（10）如果还有剩余的空节点，则会被分配给组0。

## 4. 每个组中的逻辑处理器

一般来说，Windows 会为每个组分配 64 颗处理器。但我们可以使用不同的加载选项，例如用/GROUPSIZE 选项来定制该配置，这是通过 BCD 中的 groupsize 元素配置的。通过为其指定 2 的某次幂这样的数字，即可迫使每个组包含少于常规数量的处理器，例如借此对组的感知能力进行测试。举例来说，包含 8 颗逻辑处理器的系统可以设置为使用一个、两个或 4 个组。为了进一步强化效果，可以借助/FORCEGROUPAWARE 选项（BCD 中的 groupaware 元素）让内核尽可能避免使用组 0，将最高的可用组编号用于诸如线程和 DPC 相关性选择与进程组的分配。但应避免将组的规模设置为 1，这会迫使系统中几乎所有应用程序表现得如同在单处理器计算机上运行。这是因为内核会将特定进程的相关性掩码设置为只跨越一个组，除非该应用程序自己请求（但大部分应用程序并不会这样做）。

某些极端情况下，一个封装中的逻辑处理器可能无法纳入同一个组，此时 Windows 会调整这些数字，以确保一个封装可纳入一个组。为此要减小 CoresPerPhysicalProcessor 数值，如果 SMT 也无法容纳，则会减小 LogicalProcessorsPerCore 数值。但该规则有个例外:系统实际上在一个封装里包含了多个 NUMA 节点（少见，但有可能）。在此类多芯片模组（Multi-chip module，MCM）中，会通过一个晶片（die）/封装容纳两套内核与内存控制器。如果 ACPI 静态资源相关性表（Static Resource Affinity Table，SRAT）定义的 MCM 包含两个 NUMA 节点，Windows 可能会将这两个节点关联到不同的组（取决于组配置算法）。此时一个 MCM 封装可能被分散到多个组中。

除了导致棘手的驱动程序和应用程序兼容性问题（其设计目的就是帮助开发者发现问题，确定根源），这些选项还会对计算机造成更大影响:就算非 NUMA 类型的计算机，也会迫使其表现出 NUMA 的相关行为。这是因为 Windows 绝不允许一个 NUMA 节点跨越多个组，这一点从分配算法中就可以看出来。因此如果内核要创建过小的多个组，这两个组就必须拥有各自的 NUMA 节点。例如对于组大小为 2 的四核处理器，会创建两个组，也就是两个 NUMA 节点，它们将是主节点的子节点。这会对调度和内存管理策略产生类似于真正 NUMA 系统那样的影响，不过对于测试会较为有用。

## 5. 逻辑处理器状态

除了共享的和本地就绪的队列与摘要，Windows 还会通过两个位掩码追踪系统中的

处理器状态。(这些位掩码的用法见 4.4.15 节。) Windows 使用了下列两个位掩码。

(1) KeActiveProcessors。这是活动处理器掩码, 会为系统中每颗可用处理器设置一个位。如果许可方面的限制导致所运行 Windows 版本无法支持所有可用物理处理器, 那么该掩码的数值可能会小于实际处理器数量。我们可以使用 KeRegisteredProcessors 变量查看计算机中已经获得许可的处理器数量, 此处的处理器是指物理封装。

(2) KeMaximumProcessors。这是在许可限制内允许的逻辑处理器（包括未来可以额外动态添加的处理器）数量最大值。通过调用 HAL 并检查 ACPI SRAT 表（如果有的话），还可借此了解平台本身在这方面的局限。

节点的数据（KNODE）将有一部分用于设置节点的空闲 CPU（IdleCpuSet 成员）、尚未休止的空闲 CPU（IdleNonParkedCpuSet）以及空闲的 SMT 集（IdleSmtSet）。

## 6. 调度器的伸缩性

在多处理器系统中, 一颗处理器可能需要修改另一颗处理器的每 CPU 调度数据结构,例如向某颗处理器插入想要在该处理器上运行的线程。因此我们需要使用针对每个 PRCB 排队的自旋锁同步这些结构, 这是在 DISPATCH\_LEVEL 级别上进行的。因此可以在锁定特定处理器的 PRCB 的同时进行线程的选择工作。如果有必要, 还可以额外多锁定一颗处理器的 PRCB, 例如在线程窃取 (thread stealing) 场景中 (具体描述见下文)。通过使用细粒度的每个线程自旋锁, 还可对线程上下文的切换进行同步。

对于每颗 CPU 上处于延迟就绪状态的线程，也会维持一个列表（DeferredReadyList Head）。这代表已经就绪可以运行，但执行体尚未就绪的线程，因此实际就绪操作被延迟到其他更合适的时间。由于每颗处理器只能操作它自己的每颗处理器延迟就绪列表，因此该列表并不会被 PRCB 自旋锁同步。延迟就绪线程列表是由 KiProcessDeferredReadyList 处理的，但在处理前，首先需要通过其他函数修改进程或线程相关性、优先级（包括提升后的优先级）或量程值。

该函数会为列表中的每个线程调用 KiDeferredReadyThread，并对其执行 4.4.15 节将要介绍的算法。这可能导致线程立即运行，被放入处理器的就绪列表，或如果处理器不可用则可能会（以待命状态）放入另一颗处理器的延迟就绪列表，或通过另一颗处理器立即执行。该属性是由内核休止引擎在休止内核时使用的，休止内核时，所有线程均会放入延迟就绪列表，随后再加以处理。由于 KiDeferredReadyThread 会跳过已休止的内核（见下文），因此这会导致处理器上的所有线程被转移至另一颗处理器。

## 7. 相关性

每个线程的相关性掩码决定了允许运行该线程的处理器。线程相关性掩码是从进程相关性掩码继承而来的。默认情况下，所有进程（以及所有线程）初始相关性掩码均等于所分配到的处理器组中所有活动的处理器集。换句话说，系统可以自由地将线程调度到所关联处理器组内任何可用处理器上。然而为了优化吞吐量，以及/或者将工作负载通过分区分配给特定处理器集，应用程序也可以选择更改自己线程的相关性掩码。这一点可以在多个层面上实现。

(1) 调用 SetThreadAffinityMask 函数为特定线程设置相关性。
(2) 调用 SetProcessAffinityMask 函数为进程中的所有线程设置相关性。

（3）任务管理器和 Process Explorer 提供了该功能的 GUI 版本。若要使用该功能，请右击进程，选择 Set Affinity。此外（来自 Sysinternals 的）Psexec 工具还提供了该功能的命令行版本。（搭配-a 开关运行可查看帮助。）

（4）让进程成为作业的成员，并使用 SetInformationJobObject 函数设置影响整个作业的相关性掩码（见第 3 章）。

（5）编译应用程序时，在映像文件头指定相关性掩码。

![](images/page_242_image_5.webp)

窍门 若要了解 Windows 映像格式的详细规范，请在 http://msdn.microsoft.com 中搜索 Portable Executable and Common Object File Format Specification。

我们还可在链接时为映像设置 uniprocessor 标志。如果设置了该标志，系统会在创建进程时选择一颗处理器（MmRotatingProcessorNumber），并将其作为进程相关性掩码分配，从第一颗处理器开始分配，随后对该组中的所有处理器进行轮询。例如在双处理器系统中，当带有 uniprocessor 标志的映像首次启动时，会被分配给 CPU 0；第二次启动分配给 CPU 1；第三次启动分配给 CPU 0；第四次启动分配给 CPU 1；以此类推。对于在多线程同步方面有 bug，因而当在多处理器系统中运行时会导致竞争条件，但在单处理器系统中可正常运行的应用程序，可以使用该标志作为临时解决方案。如果有映像遇到此类状况并且映像不包含签名，那么还可以使用可移植可执行（PE）映像编辑工具编辑映像头，手动添加该标志。不过更好的，并且可兼容带签名可执行文件的解决方法是使用 Microsoft Application Compatibility Toolkit，通过添加填充码（shim）迫使兼容性数据库在启动映像时将其标记为仅单处理器。

## 实验:查看并更改进程相关性

在这个实验中，我们将修改进程的相关性设置，并观察新进程对进程相关性的继承。

(1) 运行命令提示符 (Cmd.exe)。

(2) 运行任务管理器或 Process Explorer，从进程列表中找到 Cmd.exe 进程。

(3) 右击该进程, 选择 Set Affinity。随后会显示处理器列表, 例如在有 8 颗逻辑处理器的系统中可见图 4-40 所示的界面。

![](images/page_242_image_13.webp)

<details>
<summary>text_image</summary>

Processor affinity
Which processors are allowed to run "cmd.exe"? 
✓ <All Processors>
✓ CPU 0
✓ CPU 1
✓ CPU 2
✓ CPU 3
✓ CPU 4
✓ CPU 5
✓ CPU 6
✓ CPU 7
OK	Cancel
</details>

图 4-40 处理器列表

(4) 选择系统可用处理器的子集, 随后单击 OK 按钮。该进程的线程将被限制, 只能在选中的处理器上运行。

(5) 在命令提示符中输入 Notepad 以运行 Notepad.exe。
(6) 返回任务管理器或 Process Explorer，找到新出现的 Notepad 进程。
(7) 右击该进程, 选择 Affinity。随后可以看到与命令提示符进程相同的处理器列表, 这是因为该进程从父进程处继承了相关性设置。

Windows 不会为了让与第一颗处理器有相关性的第二个线程能够在第一颗处理器上运行，就把可以在其他处理器上运行的，正在运行中的线程从一颗处理器移动到另一颗处理器。例如可以考虑这样的场景:CPU 0 正在运行一个优先级为 8，并且可以在任何处理器上运行的线程；而 CPU 1 正在运行一个优先级为 4，同样可以在任何处理器上运行的线程。此时一个优先级为 6，只能在 CPU 0 上运行的线程就绪了。随后会怎样？Windows 并不会把优先级为 8 的线程从 CPU 0 移动到 CPU 1（这会抢占优先级为 4 的线程），以便让优先级为 6 的线程可以运行，此时优先级为 6 的线程必须出于就绪状态。因此更改进程或线程的优先级掩码可能导致线程获得少于正常情况的 CPU 时间，因为 Windows 受到限制不能在某些处理器上运行该线程。所以相关性的设置必须非常谨慎。大部分情况下最好让 Windows 自己决定在哪里运行每个线程。

## 8. 扩展的相关性掩码

为了支持 64 颗以上的处理器（这是最初的相关性掩码结构本身存在的限制，64 位系统上该掩码只有 64 位），Windows 使用了一种扩展的相关性掩码:KAFFINITY\_EX。这是一种相关性掩码数组，每个可支持的处理器组对应其中一个元素（目前定义为 20 个）。

当调度器需要从扩展的相关性掩码中引用一颗处理器时,首先会使用组编号解除对正确位掩码的引用（de-reference），随后直接访问所需的相关性。内核 API 并不暴露扩展的相关性掩码，此时需要由 API 的调用方将组编号作为参数输入，随后即可获得该组的遗留相关性掩码。然而在 Windows API 中，通常只能查询并获得有关一个组的信息，即正在运行当前线程的那个组（这是固定的）。

扩展的相关性掩码及其底层功能还可以让进程脱离最初分配给自己的处理器组边界。通过使用扩展相关性 API，进程中的线程将可以选择其他处理器组中的相关性掩码。举例来说，某进程有 4 个线程，计算机上有 256 颗处理器，如果每个线程在组 0、1、2、3 上设置相关性掩码为 0x10（二进制值为 0b10000），那么线程 1 可以在处理器 4 上运行，线程 2 可在处理器 68 上运行，线程 3 可在处理器 132 上运行，线程 4 可在处理器 196 上运行。或者每个线程可以针对特定组将相关性全部设置为 1 位（0xFFFF...），这样进程就可以利用系统中任何一颗可用的处理器运行自己的线程（但也有一个限制:每个线程只能在自己的组中运行）。

我们可以在创建时使用扩展的相关性，为此需要在创建新线程，或针对现有线程调用 SetThreadGroupAffinity 时，在线程属性列表（PROC\_THREAD\_ATTRIBUTE\_GROUP\_AFFINITY）中指定线程编号。

## 9. 系统相关性掩码

Windows 驱动程序通常会在调用线程或任意线程的上下文中执行（也就是说，通常并不在 System 进程的安全界限内），因此目前运行的驱动程序代码可能会受制于应用程序开发者设置的相关性规则。这些规则与驱动程序的代码无关，甚至可能导致无法正确处理中断或其他排队的工作。因此驱动程序开发者必须通过某种机制暂时绕过用户线程的相关性设置，为此可使用 KeSetSystemAffinityThread(Ex)/KeSetSystemGroupAffinityThread 和 KeRevertToUser-AffinityThread(Ex)/KeRevertToUserGroupAffinityThread 这些 API。

## 10. 理想处理器和上一颗处理器

每个线程有 3 个 CPU 成员，这些信息存储在内核线程控制块中。

（1）理想处理器。这是运行该线程的首选处理器。

(2) 上一颗处理器。这是上一次运行该线程所用的处理器。

（3）下一颗处理器。这是线程即将运行或准备好下次运行要使用的处理器。

线程的理想处理器是在创建线程时使用进程控制块中的一个种子选择的。每创建一次线程，该种子都会递增，因此系统中所有可用处理器会轮流充当该进程中每个新线程的理想处理器。举例来说，系统中第一个进程的第一个线程所分配的理想处理器为处理器0，该进程中第二个线程分配的理想处理器是处理器1。然而系统中下一个进程的第一个线程的理想处理器会被设置为处理器1，第二个线程会被设置为处理器2，以此类推。借助这种方式，每个进程中的线程就可以分散到所有处理器上。在SMT系统（超线程）中，下一个理想处理器的选择是从下一个SMT集进行的。例如在四核心超线程系统中，某个进程中不同线程的理想处理器可能是0、2、4、6、0…3、5、7、1、3…借此即可将线程平均分配给所有物理处理器。

注意，这种方式会假设一个进程中的所有线程承担了等量工作。但多线程进程的实际情况往往并非如此，通常来说，此类进程会有一个或多个负责常规事务的线程，以及大量实际承担工作任务的线程。因此多线程应用程序如果希望充分利用整个平台，往往需要通过 SetThreadIdealProcessor 函数为自己的线程指定理想处理器编号。为了充分发挥处理器组的作用，开发者应当调用 SetThreadIdealProcessorEx，该函数可用于为相关性选择组编号。

在 64 位 Windows 中，可以使用 KNODE 中的 Stride 字段均衡地分配进程中新建的线程。Stride（步幅）是一种标量数值，代表特定 NUMA 节点中，为了获得一个新的独立处理器片段，而需跳过的相关性位数，其中“独立”是指位于另一个内核（对于 SMT 系统）或另一个封装（对于非 SMT 的多核系统）中。由于 32 位 Windows 不支持大型处理器配置系统，因此并不使用 Stride，而是会直接选择下一个处理器编号，并尽可能试图避免共享同一个 SMT 集。

## 11. 理想节点

在 NUMA 系统中创建进程时，会为该进程选择理想节点。第一个进程会分配给节点 0，第二个进程分配给节点 1，以此类推。随后，还会从进程的理想节点中选出该进程中线程的理想处理器。进程中第一个线程的理想处理器会分配给节点中的第一颗处理器。随着相同理想节点中同一个进程内创建出额外的线程，下一颗处理器将充当下一个线程的理想处理器，以此类推。

## 12. CPU 集

我们已经介绍过如何通过相关性（有时也可叫作硬相关性）限制线程只能在特定处理器上运行，这也是调度器始终会遵循的一种做法。理想处理器机制则会试图通过理想处理器来运行线程（这种做法也叫作软相关性），通常这会让线程的状态成为处理器缓存的一部分。但最终所用的可能是理想处理器，也可能不是，同时这也无法防止线程被调度到其他处理器上。并且这些机制无法作用于与系统有关的活动，例如系统线程活动。此外我们也无法轻松地通过一次操作为系统中的所有进程设置硬相关性，甚至无法遍历这些进程。系统进程通常会受到保护，使其不受外部相关性变化的影响，因为这种影响需要 PROCESS\_SET\_INFORMATION 访问权限，而受保护进程无法保证能获得此权限。

Windows 10 和 Windows Server 2016 引入了一种名为 CPU 集（CPU set）的机制。该机制是相关性的一种体现形式，可以作为整体应用给系统（包括系统线程活动）、进程，甚至单个进程。例如，低延迟音频应用程序可能需要独占使用某颗处理器，而系统的其余部分可以使用其他处理器。CPU 集提供了实现这种做法的一种方式。

截至撰写本文时，已经文档化的用户模式 API 还较为有限。GetSystemCpuSetInformation 可返回由包含了每个 CPU 集数据的 SYSTEM\_CPU\_SET\_INFORMATION 组成的数组。在当前实现中，一个 CPU 集可以等同于一颗 CPU。这意味着所返回的数组，其长度等同于系统中逻辑处理器的数量。每个 CPU 集可通过其 ID 加以标识，而具体数值可以任意选择为 256（0x100）外加 CPU 索引（0、1、……）。为了给进程和特定线程设置 CPU 集，必须将这些 ID 分别传递给 SetProcessDefaultCpuSets 和 SetThreadSelectedCpuSets 函数。

例如，我们可以为希望尽可能不被打断的“重要”线程设置线程 CPU 集。这个线程可以获得一个只包含一颗 CPU 的 CPU 集，同时设置默认进程 CPU 集包含所有其他 CPU。

Windows API 目前缺乏减少系统 CPU 集的能力。但调用 NtSetSystemInformation 系统调用即可获得这样的能力。不过为了成功调用，调用方必须具备 SelIncreaseBasePriorityPrivilege 特权。

## 实验:CPU 集

在这个实验中，我们将查看和修改 CPU 集并观察修改后产生的效果。

(1) 从本书的随附资源中下载 CpuSet.exe 工具。
(2) 以管理员身份打开命令提示符窗口，进入 CPUSET.exe 所在目录。
(3) 在命令提示符中输入不包含任何参数的 cpuset.exe，观察当前的系统 CPU 集。输出结果如下所示。

```txt
System CPU Sets
-----------------------------------
Total CPU Sets: 8

CPU Set 0
  Id: 256 (0x100)
  Group: 0
  Logical Processor: 0
  Core: 0
  Last Level Cache: 0
  NUMA Node: 0
  Flags: 0 (0x0) Parked: False Allocated: False Realtime: False Tag: 0

CPU Set 1
  Id: 257 (0x101)
  Group: 0
```

```yaml
Logical Processor: 1
Core: 0
Last Level Cache: 0
NUMA Node: 0
Flags: 0 (0x0) Parked: False Allocated: False Realtime: False Tag: 0
```

（4）启动 CPUSTRES.exe 并将其配置为以最大化活动级别运行一两个线程。（意在实现大约 25% 的 CPU 占用。）
(5) 打开任务管理器, 单击 Performance 选项卡, 随后选择 CPU 标签。
(6) 将 CPU 图形视图改为显示逻辑处理器（如果原视图显示了总体利用率的话）。
(7) 在命令提示符窗口中运行下列命令, 并将-p 后的数字替换为系统中 CPUSTRES 进程的进程 ID。

```batch
CpuSet.exe -p 18276 -s 3
```

上述命令中的-s 参数指定了为进程设置的默认处理器掩码。此处的 3 代表 CPU 0 和 CPU 1。随后即可通过任务管理器看到，这两颗 CPU 开始变得异常忙碌，如图 4-41 所示。

![](images/page_246_chart_10.webp)

<details>
<summary>line</summary>

| Configuration | Utilization (approximate range) |
| --- | --- |
| Dry | ~10% to ~20% |
| I (D) | ~10% to ~20% |
| I (C) | ~10% to ~20% |
</details>

图 4-41 这两颗 CPU 开始变得异常忙碌

(8) 随后详细看看 CPU 0 正在运行的线程。为此需要使用 Windows SDK 中提供的 Windows 性能记录器（Windows Performance Recorder，WPR）和 Windows 性能分析器（Windows Performance Analyzer，WPA）。单击 Start 按钮，输入 WPR，选择 Windows Performance Recorder。接收权限提升提示，随后应该能看到图 4-42 所示的界面。

![](images/page_246_image_13.webp)

<details>
<summary>text_image</summary>

Windows Performance Recorder
Record system information
This tool will gather information about the interaction of the programs and hardware running on this computer for analysis.
Status: Recording not started
Time:
Buffer:
Events dropped:
Hide options
Start
Cancel
Select additional profiles for performance recording:
First level triage
First level triage
Resource Analysis
CPU usage
Disk I/O activity
File I/O activity
Registry I/O activity
Networking I/O activity
Heap usage
Pool usage
VirtualAlloc usage
Add Profiles...
Performance scenario:
General
Detail level:
Verbose
Logging mode:
Memory
To insert an annotated marker,
press CTRL + WIN + x during trace capture.
About
</details>

图 4-42 接收权限提升提示后的界面

(9) 该工具默认会记录 CPU 用量, 这正是我们所需要的。这个工具可以记录 Windows 事件跟踪 (ETW) 事件。(有关 ETW 的详情请参阅卷 2 第 8 章。) 单击窗口中的 Start 按钮, 并在 $1 \sim 2$ 秒后再次单击该按钮, 不过此时该按钮对应的文字已变为 Save。
(10) WPR 会建议将记录的数据保存到某个位置。此时可接受该建议的位置，或改为保存到其他文件/文件夹。
(11) 文件保存后，WPR 会建议使用 WPA 打开该文件。请执行这个操作。
(12) WPA 工具启动并加载保存的文件。(WPA 的功能非常丰富, 已超出了本书的范围。) 在该工具窗口左侧, 可以看到捕获的不同类型的信息, 如图 4-43 所示。
(13) 展开 Computation 节点，随后展开 CPU Usage (Precise) 节点。
(14) 双击 Utilization by CPU 图表，随后该图表会显示在主窗格中，如图 4-44 所示。

![](images/page_247_image_9.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["System Activity Processes"] --> B["Computation"]
  B --> C["Memory"]
  C --> D["Power"]
```
</details>

图 4-43 捕获的不同类型的信息

![](images/page_247_chart_11.webp)

<details>
<summary>line</summary>

| Line # | Cpu | Count | New Process | Readying Process | Ready (µs) | Save | Ready (µs) | Max | Waits (µs) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 2,431 | — | — | 138,978,303 | — | 91,094,579 | — | 16,281 |
| 2 | b | 841 | — | — | 26,602,820 | — | 2,315,201 | — | 5,094 |
| 3 | b | 33,259 | — | — | 195,597,853 | — | 532,347 | — | 90,981 |
| 4 | b | 46,184 | — | — | 260,017,298 | — | 2,240,056 | — | 93,230 |
| 5 | p | 38,292 | — | — | 235,483,191 | — | 1,691,680 | — | 91,613 |
| 6 | b | 45,130 | — | — | 253,653,094 | — | 558,272 | — | 74,693 |
| 7 | b | 34,077 | — | — | 226,966,315 | — | 635,250 | — | 111,487 |
| 8 | b | 36,068 | — | — | 219,385,849 | — | 841,591 | — | 78,809 |
</details>

图 4-44 Utilization by CPU 图表显示在主窗格中

(15) 目前我们需要重点关注 CPU 0。随后的操作中, 我们会让 CPU 0 仅用于 CPUSTRES。首先请展开 CPU 0 节点。随后应该可以看到很多进程, 其中也包含了 CPUSTRES, 但绝对不是独占使用的, 如图 4-45 所示。
(16) 输入下列命令, 限制系统使用除了第一颗之外的其他所有处理器。此系统有 8 颗处理器, 因此完整掩码应该是 255 (0xff)。排除 CPU 0 后的掩码为 254 (0xfe)。根据系统实际配置用正确的掩码替换命令中的数值。

CpuSet.exe -s 0xfe

(17) 任务管理器中的视图应该可以看到类似的结果。接着仔细观察 CPU 0。再次运行 WPR，像刚才一样再次记录一两个结果。
(18) 用 WPA 打开记录的结果，并导航至 Utilization by CPU。
(19) 展开 CPU 0, 随后可以看到 CPUSTRES 几乎是独占的, 只是偶尔会出现 System 进程的身影, 如图 4-46 所示。
（20）请留意（视图中的）CPU Usage (ms)列，System 进程所占时间非常短（几微妙）。无疑，CPU 0 已经被 CPUSTRES 进程专用了。
（21）再次不加参数运行 CPUSET.exe。第一个集（CPU 0）被标记为 Allocated: True，这是因为它已经被分配给某个特定进程，无法用作他用。
(22) 关闭 CPU Stress 窗口。

![](images/page_248_image_2.webp)

<details>
<summary>text_image</summary>

Cpu Count New Process Ne
1 0 2,521
3 1 RuntimeBroker.exe (7598)
4 1 System (4)
5 1 RuntimeBroker.exe (7595)
6 1 System (4)
7 1 MsMpEng.exe (3948)
8 1 System (4)
9 1 SearchIndexer.exe (10784)
10 1 System (4)
11 1 CPUSTRES.exe (18276)
12 1 conhost.exe (13580)
13 1 System (4)
14 1 conhost.exe (13580)
15 1 System (4)
16 1 SHSPipeHost.exe (12344)
17 1 System (4)
18 1 SHSPipeHost.exe (12344)
19 1 System (4)
20 1 SearchIndexer.exe (10784)
21 1 System (4)
22 1 SearchIndexer.exe (10784)
</details>

图 4-45 很多进程

![](images/page_248_image_4.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["Cpu"] --> B["Count"]
  B --> C["New Process"]
  D["1"] --> E["0"]
  F["2"] --> G["1 CPUSTRES.exe (18276)"]
  H["3"] --> I["1 CPUSTRES.exe (18276)"]
  J["4"] --> K["1 CPUSTRES.exe (18276)"]
  L["5"] --> M["1 CPUSTRES.exe (18276)"]
  N["6"] --> O["1 System (4)"]
  P["7"] --> Q["1 CPUSTRES.exe (18276)"]
  R["8"] --> S["1 CPUSTRES.exe (18276)"]
  T["9"] --> U["1 CPUSTRES.exe (18276)"]
  V["1"] --> W["1 CPUSTRES.exe (18276)"]
  X["2"] --> Y["1 CPUSTRES.exe (18276)"]
  Z["3"] --> AA["1 CPUSTRES.exe (18276)"]
  AB["4"] --> AC["1 CPUSTRES.exe (18276)"]
  AD["5"] --> AE["1 CPUSTRES.exe (18276)"]
```
</details>

图 4-46 System 进程

（23）输入下列命令将系统 CPU 集还原为默认值。

Cpuset -s 0

## 4.4.14 多处理器系统中线程的选择

深入介绍多处理器系统前，首先来总结一下4.4.12节讨论的各种算法。这些算法或者会继续执行当前线程（如果未找到新的“可执行候选人”），或开始运行空闲线程（如果当前线程已经被阻塞）。然而前文曾经暗示过，还有一种名为KiSearchForNewThread的第三个线程选择算法。该算法会在一种非常特殊的情况下调用:当前线程由于等待某个对象而即将被阻塞时（包括在执行NtDelayExecutionThread调用，即Windows中的Sleep API时）。

![](images/page_248_image_10.webp)

注意 从这里也可以看出常用的 Sleep(1) 调用（会阻塞当前线程，直到下一个计时器时钟周期）与 SwitchToThread 调用（前文曾有介绍）之间存在一些微妙的区别。Sleep(1) 调用会使用下文即将介绍的算法，而 SwitchToThread 调用会使用前文讨论过的逻辑。

KiSearchForNewThread 最初会检查是否已经有线程被选择在这颗处理器上运行（为此需要读取 NextThread 字段）。如果有，则会立刻分发该线程使其进入运行中状态。否则会调用 KiSelectReadyThreadEx 例程，并且针对所找到的线程执行相同操作。

如果未找到任何线程，该处理器会被标记为空闲（即使空闲线程尚未开始执行），随后会开始启动对其他（共享的）逻辑处理器上的队列所进行的扫描（与其他标准算法不同，并不会在此时就放弃）。然而如果处理器的内核已经休止，该算法将不再试图检查其他逻辑处理器，此时更适当的做法是让内核进入休止状态，而非用新工作让它保持忙碌。

除了上述两种情况，其他情况下此时都会运行工作窃取（work-stealing）循环。这些代码会检查当前 NUMA 节点并移除任何空闲处理器（因为这些处理器上不存在需要“窃取”的线程）。随后这些代码会检查当前 CPU 的共享就绪队列，并开始循环调用 KiSearchForNewThreadOnProcessor。如果未找到其他线程，相关性会被改为下一个处理器组并再次调用该函数。不过这一次，目标 CPU 会指向下一个处理器组（而非当前组）的共享队列，这会导致当前处理器从另一个处理器组的就绪队列中寻找最适合的就绪线程。如果依然没找到可运行的线程，则会用相同方式搜索那个组中处理器的本地队列。如果依然不成功，并且DFSS已启用，则在可能的情况下，会从远程逻辑处理器的“仅空闲时运行”队列中释放一个线程给当前从处理器。

如果没有找到候选的已就绪线程，则会用编号递减后的下一颗逻辑处理器继续尝试进行，以此类推，直到当前 NUMA 节点中的所有逻辑处理器均已穷尽。此时算法会继续搜索下一个距离最近的节点，以此类推，直到当前组中的所有节点均已穷尽。（别忘了，Windows 只允许线程的相关性位于一个处理器组范围内。）如果上述过程依然没能找到任何候选者，该函数将返回 NULL，线程进入等待状态，处理器进入空闲线程（跳过空闲调度）。如果空闲调度器已经完成了这些工作，则处理器会进入睡眠状态。

## 4.4.15 处理器的选择

我们已经介绍过当逻辑处理器需要做出选择（或必须针对某个特定逻辑处理器做出选择）时 Windows 会如何挑选线程，并假设了各种调度例程都有一个现有的数据库，可从中选择就绪的线程。随后我们一起来看看这个数据库最开始是如何填充内容的，换句话说，我们将介绍 Windows 是如何选择将哪颗逻辑处理器的就绪队列关联给特定的已就绪线程。在介绍过 Windows 可支持的多处理器系统类型以及线程相关性和理想处理器的设置后，我们已经可以进一步看看如何利用这些信息来完成这个工作了。

## 1. 在具备空闲处理器时，为线程选择处理器

当一个线程变为运行就绪状态，将调用 KiDeferredReadyThread 调度器函数。这会让 Windows 执行两个任务:酌情调整优先级并刷新量程（见 4.4.6 节）；为该线程选择最佳逻辑处理器。

Windows 首先会查询该线程的理想处理器，并在该线程的硬相关性掩码范围内计算空闲处理器集。随后按照下列方式修剪这个集。

(1) 任何由内核休止机制休止的空闲逻辑处理器均会被移除。(有关内核休止的详情参见第6章。) 如果这个操作导致无法剩下任何空闲处理器, 则空闲处理器的选择会被忽略, 随后调度器的行为类似于无可用空闲处理器时的情况 (具体描述请参阅下一节)。

(2) 任何不包含在理想节点（即包含理想处理器的那个节点）中的空闲逻辑处理器均会被移除（除非这会导致所有空闲处理器被淘汰）。

（3）在 SMT 系统中，任何非空闲 SMT 集会被移除，哪怕这可能会导致理想处理器本身被淘汰。换句话说，相比理想处理器，Windows 更倾向于选择非理想的空闲 SMT 集。

（4）Windows 会检查理想处理器是否位于剩余空闲处理器集中。如果不在其中，则随后必须寻找最适合的理想处理器。为此首先需要检查该线程上一次运行时所用处理器是否位于剩余空闲集中。如果是，则会将该处理器看作临时理想处理器并选择它。（别忘了:理想处理器需要尽可能实现最大化的处理器缓存命中率，而选择线程上一次运行所用的处理器是实现这一目标的一种好办法。）如果上次使用的处理器未包含在剩余的空闲集中，Windows 会检查当前处理器（即当前正在执行此调度代码的处理器）是否包含在这个集中。如果在，则会应用上一步所述逻辑。

（5）如果上一颗以及当前处理器都不空闲，Windows 会再次执行一次修剪操作，删除未包含在同一个 SMT 集中并充当理想处理器的任何逻辑处理器。如果没有剩下任何处理器，Windows 将移除未包含在当前处理器所在 SMT 集中的任何处理器（除非这样做同样会淘汰所有空闲处理器）。换句话说，Windows 更倾向于将共享同一个 SMT 集的空闲处理器，或一开始就可能选择的“上次运行所用”处理器，作为不可用的理想处理器。由于 SMT 的实现共享了内核缓存，从缓存的角度来看，这种做法可获得与选择理想处理器或上次所用处理器类似的效果。

（6）如果经过上述步骤后空闲集依然剩余超过一颗处理器，Windows 会选择编号最小的处理器作为该线程的处理器。

在为线程选择了运行所用的处理器后，该线程会转为待命状态，空闲处理器的PRCB会被更新以指向该线程。如果该处理器为空闲但尚未停止（halted），则会发送一个DPC中断，使得该处理器立即开始处理这个调度操作。每当发起上述调度操作后，还会调用KiCheckForThreadDispatch，它会检测到处理器上已经调度了新的线程，并在可能的情况下立刻进行上下文切换（并向Autoboost机制通知这个切换，交付待处理的APC）。或者如果没有待处理的线程，则会发送一个DPC中断。

## 2. 在不具备空闲处理器时，为线程选择处理器

如果线程想运行时不具备空闲处理器，或仅有的空闲处理器已被第一轮修剪（会淘汰掉已休止的空闲处理器）所淘汰，则 Windows 首先会检查是否发生了第二种情况。如果是这种情况，调度器会调用 KiSelectCandidateProcessor，通过内核休止引擎查询最佳候选处理器。内核休止引擎会选择理想节点中编号最大的未休止处理器。如果不存在此类处理器，该引擎会强制修改理想处理器的休止状态，使其不再处于已休止状态。返回调度器后，还会检查候选者是否已经处于空闲状态，如果是，则会选择该处理器以供线程运行，具体做法与上一个场景的最后几步类似。

如果该操作失败，Windows 必须决定是否要抢占当前运行中的线程。首先必须选择一个目标处理器。具体选择偏好取决于如下优先级:该线程的理想处理器、该线程上次运行所用的处理器、当前 NUMA 节点中第一颗可用处理器、另一个 NUMA 节点中距离最近的处理器。当然所有这些顺序都会忽略相关性约束（如果存在的话）。

选择了处理器后，随后需要确定新线程是否可以抢占该处理器上当前运行的线程。这是通过比较两个线程的排名（rank）实现的。排名是一种内部调度编号，代表了基于调度组和其他因素为线程计算而来的相对“权力”。（有关组调度和排名的详细介绍参见4.5节。）如果新线程的排名为0（最高）或低于当前线程的排名，或如果排名相等但新线程的优先级高于当前执行中的线程，那么会进行抢占。当前运行中的线程会被标记为“已抢占”，Windows会向目标进程的队列中插入一个DPC中断，以便抢占当前运行中的线程，供新线程运行。

如果已就绪的线程无法立即运行，则会被放入共享或本地队列（根据相关性约束进行选择）的就绪队列，在队列中等待自己的运行机会。正如前文介绍的调度场景所示，该线程可能被放入队列的顶部或尾部，这取决于线程是否因为抢占而进入就绪状态。

![](images/page_250_image_10.webp)

注意 无论底层场景如何或出于任何可能性，大部分情况下线程都会被放入理想处理器的每颗处理器就绪队列，这样可以保证算法在确定如何为线程的运行选择逻辑处理器的过程中的一致性。

## 4.4.16 异质调度（big.LITTLE）

如上所述，内核会假设自己运行在 SMP 系统中。然而某些 ARM 架构的处理器会包含多种不同内核。典型的 ARM CPU（例如高通的 CPU）会包含一些仅短时间运行的高性能内核（耗电量更大），以及一些长时间运行的低性能内核（耗电量更小）。这种设计有时候也叫作 big.LITTLE。

Windows 10 引入了区分这些内核的能力，可以根据内核的尺寸和策略（包括线程的前台状态、线程优先级、线程的预期运行时间）调度线程。当电源管理器初始化时，Windows 会调用 PopInitializeHeteroProcessors 对一组处理器进行初始化（前提是处理器是热添加到系统中的）。该函数可用于模拟异质系统（例如用于测试用途），为此需要将如下键添加至注册表 HKLM\System\CurrentControlSet\Control\SessionManager\Kernel\KGroups 键下。

（1）通过一个键，使用两位十进制数识别处理器组编号。（回顾:每个组最多可包含64颗处理器）。例如00是第一个组，01是第二个组……（大部分系统中，一个组就足够了。）
（2）每个键会包含一个名为 SmallProcessorMask 的 DWORD 值，代表需要视作 “Small” 的处理器掩码。举例来说，如果该值为 3（前两位已打开）并且该组共有 6 颗处理器，那么就意味着处理器 0 和处理器 1（3=1 或 2）为 “Small”，另外 4 颗处理器为 “Big”。这个机制基本上等同于相关性掩码。

对于异质系统，可通过全局变量中存储的多种策略选项调整内核。表 4-5 列出了部分此类选项及其含义。

表 4-5 异质内核变量

| 变量名 | 含义 | 默认值 |
| --- | --- | --- |
| KiHeteroSystem | 系统是异质的吗? | False |
| PopHeteroSystem | 系统的异质类型:None (0)Simulated (1)EfficiencyClass (2)FavoredCore (3) | None (0) |
| PpmHeteroPolicy | 调度策略:None (0)Manual (1)SmallOnly (2)LargeOnly (3)Dynamic (4) | Dynamic (4) |
| KiDynamicHeteroCpuPolicyMask | 决定了在评估一个线程是否重要时的考虑因素 | 7(前台状态=1,优先级=2,预期运行时间=4) |
| KiDefaultDynamicHeteroCpuPolicy | 动态异质策略(见前文)行为:All (0)(全部可用)Large (1)LargeOrIdle (2)Small (3)SmallOrIdle (4)Dynamic (5)(用优先级和其他指标决定)BiasedSmall (6)(用优先级和其他指标决定,但倾向于 Small)BiasedLarge (7) | Small (3) |
| KiDynamicHeteroCpuPolicyImportant | 对被认为重要的动态线程(见上一行的可行值)所要采取的策略 | LargeOrIdle (2) |
| KiDynamicHeterCpuPolicyImportantShort | 对被认为重要但只短暂运行的动态线程所要采取的策略 | Small (3) |
| KiDynamicCpuPolicyExpectedRuntime | 被认为“繁重”的运行时间值 | 5200ms |
| KiDynamicHeteroCpuPolicyImportantPriority | 如果选择基于优先级的动态策略,那么重要线程的优先级最小值应是多少 | 8 |

动态策略（见表 4-5）必须被转换为基于 KiDynamicHeteroPolicyMask 和线程状态的重要性数值。这是由 KiConvertDynamicHeteroPolicy 函数负责的，该函数会按顺序检查线程的前台状态，线程相对于 KiDynamicHeteroCpuPolicyImportantPriority 的优先级，以及线程的预期运行时间。如果该线程被认为是重要线程（如果运行时间是决定性因素，那么可以允许短时间的运行），则会在调度决策中使用与重要性有关的策略（即表 4-5 中的 KiDynamicHeteroCpuPolicyImportantShort 或 KiDynamicHeteroCpuPolicyImportant）。

## 4.5 基于组的调度

4.4 节介绍了 Windows 中标准的基于线程的调度实现。自从第一版 Windows NT 使用这种实现（并在每次后续版本中不断完善伸缩性）以来，这套机制已经稳定地服务于各种常规用途的用户和服务器使用场景中。然而由于基于线程的调度只会在相同优先级且相互竞争的线程间尽可能公平地共享一颗或多颗处理器，因此无法考虑到更高级别的要求，例如将线程分配给用户，以及让某些用户先于其他用户从更多的 CPU 总体时间中获益。对于有数十位用户争夺 CPU 时间的终端服务环境，这会造成一些问题。如果只使用基于线程的调度，来自某个用户的一个高优先级线程很有可能让这台计算机上其他所有用户的线程陷入饥饿状态。

Windows 8 和 Windows Server 2012 引入了一种基于组的调度机制，该机制围绕调度组（KSCHEDULING\_GROUP）这一概念而来。调度组会为每颗处理器维护一条策略，多个调度参数（见下文），以及一个内核调度控制块（Kernel Scheduling Control Block, KSCB）列表，这些均属于调度组的一部分。从另一面来看，线程会指向自己所属的调度组。如果该指针为 Null，则意味着线程脱离了所有调度组的控制。图 4-47 展示了调度组的结构。在该图中，线程 T1、T2 和 T3 属于一个调度组，但线程 T4 并不属于。

![](images/page_252_image_8.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph sg["\"调度组\""]
    direction TB
  A["策略"] --> B["KSCB CPU0"]
  C["计数器"] --> B
  B --> D["KSCB CPU1"]
  D --> E["KSCB CPU2"]
  E --> F["KSCB CPU3"]
  end
  
  subgraph T1_T4_Module["\"T1-T4 Module\""]
  T1["T1"] -->|"Output"| A
  T2["T2"] -->|"Output"| B
  T3["T3"] -->|"Output"| D
  T4["T4"] -->|"Output"| E
  end
```
</details>

图 4-47 调度组的结构

调度组涉及如下一些术语。

(1) 世代 (generation)。这是用于跟踪 CPU 用量的时间量。
(2) 配额（quota）。这是一个组的每个世代允许运行的 CPU 用量。超过该配额意味着这个组已经耗尽了自己的所有 “预算”，不足该配额意味着这个组没能用完自己的所有 “预算”。
(3) 权重 (weight)。这是组的相对重要性，其值介于 1 和 9 之间，默认值为 5。
（4）公平共享调度（fair-share scheduling）。借助此类调度，如果配额未用尽的线程没有运行，则此时的空闲 CPU 周期可以分配给已经超出配额的线程。

KSCB 结构包含了如下与 CPU 有关的信息。

(1) 这个世代的周期用量。
(2) 长期平均周期用量，这样即可通过真正的“拱形”发现激增的线程活动。
（3）诸如硬封顶（hard capping）等控制标志，这意味着就算在已分配的配额基础上还有可用 CPU 时间，这些时间也无法为线程提供额外的 CPU 时间。
（4）基于标准优先级（仅限0到15这个范围，因为实时线程永远不可能包含到调度组中）的就绪队列。

调度组还维持了一个名为排名（rank）的重要参数，它可以视作整个组中所有线程的调度优先级。值为0的排名是最高的，排名越高，意味着该组有更多CPU时间可以使用，但同时额外获得更多CPU时间的可能性就越低。排名将始终胜过优先级。这意味着对于两个不同排名的线程，将忽略优先级首选数值较小的那个排名。排名相等的线程则会根据优先级进行对比。随着CPU周期用量的增加，排名也会酌情做出调整。

相对数值更大的其他排名，排名 0 是最靠前的（因此始终会胜出），而某些线程本身就暗含了这样的排名。这可能意味着属于如下任何一种情况。

(1) 未包含在任何调度组中的线程（“普通”线程）。
(2) 配额未耗尽的线程。
（3）实时优先级（16～31）的线程。
（4）以 IRQL APC\_LEVEL(1)在内核关键（kernel critical）区域或受防护（guarded）区域中执行的线程（有关 APC 和区域的更多信息请参阅卷 2 第 8 章。）

面对各种调度选择（如 KiQuantumEnd），在决定接下来要调度哪个线程时还需要考虑当前和就绪线程的线程组（如果有的话）。如果存在调度组，那么数值更小的排名会胜出，随后（如果排名相等）则会按照优先级进行选择，最后则会考虑选择优先抵达的线程（如果优先级也相等，则会在量程结束时进行轮询）。

## 4.5.1 动态公平共享调度

动态公平共享调度（Dynamic Fair Share Scheduling，DFSS）这种机制可用于将 CPU 时间公平地分配给计算机上运行的不同会话。借此可以防止一个会话因为其中运行了多个高优先级进程而独占 CPU。安装远程桌面角色的 Windows Server 系统会默认启用该机制。不过对于任何系统，无论客户端或服务器，也可以单独进行配置。该机制的实现恰恰基于前文介绍的组调度机制。

在系统初始化的最后几步中，随着 Smss.exe 初始化注册表 SOFTWARE 配置单元，进程管理器会在 PsBootPhaseComplete 中发起最后的引导后初始化过程并调用 PspIsDfssEnabled。系统会从两种 CPU 配额机制（DFSS 或遗留机制）中择一使用。为了启用 DFSS，需要将两个配额键对应的 EnableCpuQuota 注册表值设置为非零值，一个配额键位于注册表 HKLM\SOFTWARE\Policies\Microsoft\Windows\SessionManager\QuotaSystem 键下，适用于基于策略的设置；另一个配额键位于注册表 HKLM\SYSTEM\CurrentControlSet\Control\SessionManager\QuotaSystem 键下，位于系统键下。借此即可确定系统是否支持此功能（对于安装远程桌面角色的 Windows Server，默认将设置为 TRUE）。

如果 DFSS 被启用，PsCpuFairShareEnabled 全局变量将被设置为 TRUE，借此所有线程都可属于调度组（但会话 0 中的进程除外）。随后会调用 PspReadDfssConfigurationValues 从上述注册表键中读取 DFSS 配置参数，并将其存储在全局变量中。系统会监视这些键。如果键被修改，通知回调会再次调用 PspReadDfssConfigurationValues 以更新配置值。表 4-6 列出了这些值及其含义。

表 4-6 DFSS 注册表配置参数

| 注册表值名称 | 内核变量名称 | 含义 | 默认值 |
| --- | --- | --- | --- |
| DfssShortTermSharingMS | PsDfssShortTermSharingMS | 在一个世代周期内组排名增加所需的时间 | 30 ms |
| DfssLongTermSharingMS | PsDfssLongTermSharingMS | 在一个世代周期内,当线程超出自己的配额后,从排名 0 调至非零排名所需的时间 | 15 ms |
| DfssGenerationLengthMS | PsDfssGenerationLengthMS | 用于跟踪 CPU 用量的时代时间 | 600 ms |
| DfssLongTermFraction1024 | PsDfssLongTermFraction1024 | 在长期周期计算过程中,指数移动平均值计算公式中所用的值 | 512 |

启用 DFSS 后，一旦新建了会话（会话 0 除外），MiSessionObjectCreate 会以默认权重 5 来分配需要关联给该会话的调度组，而 5 这个权重恰好为最小值 1 和最大值 9 的中间值。调度组会根据策略结构（KSCHEDULING\_GROUP\_POLICY）管理 DFSS 或 CPU 速率控制（详见下一节）信息，该策略结构也是调度组的一部分。其中的 Type 成员决定了该策略是为 DFSS（WeightBased=0）还是为速率控制（RateControl=1）配置的。随后 MiSessionObjectCreate 会调用 KeInsertSchedulingGroup，借此将调度组插入全局系统列表（维护于全局变量 KiSchedulingGroupList 中，对于热添加的处理器，需要借此重新计算权重）。最终这会导致调度组也同时指向特定会话的 SESSION\_OBJECT 结构。

## 实验:DFSS 实战

在这个实验中，我们将配置系统使用 DFSS 并观察其工作方式。

（1）按照前文介绍的方式添加注册表键和值，为系统启用 DFSS。（这个实验也可以在虚拟机中进行。）随后重新启动系统，让改动生效。
（2）为确保 DFSS 已激活，请打开实时内核调试会话并运行下列命令检查 PsCpuFairShareEnabled 的值。如果值为 1，意味着 DFSS 已激活。

```txt
1kd> db nt!PsCpuFairShareEnabled L1
ffffff800'5183722a 01
```

(3) 在调试器中查看当前线程。(应该是运行了 WinDbg 的某个线程。) 请留意该线程是调度组的一部分, 并且其 KSCB 并非 NULL, 因为线程在展示的同时正在运行。

```txt
1kd> !thread
THREAD ffffd28c07231640 Cid 196c.1a60 Teb: 000000f897f4b000 Win32Thread:
ffffd28c0b9b0b40 RUNNING on processor 1
IRP List:
    ffffd28c06dfac10: (0006,0118) Flags: 00060000 Mdl: 00000000
Not impersonating
DeviceMap                    ffffac0d33668340
Owning Process                ffffd28c071fd080      Image:        windbg.exe
Attached Process            N/A               Image:       N/A
Wait Start TickCount         6146              Ticks: 33 (0:00:00:00.515)
Context Switch Count          877               IdealProcessor: 0
UserTime                          00:00:00.468
KernelTime                          00:00:00.156
Win32 Start Address 0x00007ff6ac53bc60
Stack Init ffffbf81ae85fc90 Current ffffbf81ae85f980
Base ffffbf81ae860000 Limit ffffbf81ae85a000 Call 000000000000000
Priority 8 BasePriority 8 PriorityDecrement 0 IoPriority 2 PagePriority 5
Scheduling Group: ffffd28c089e7a40 KSCB: ffffd28c089e7c68 rank 0
```

(4) 输入 dt 命令查看调度组。

```txt
lkd> dt nt!_kscheduling_group ffffd28c089e7a40
+0x000 Policy : _KSCREDULING_GROUP_POLICY
+0x008 RelativeWeight : 0x80
+0x00c ChildMinRate : 0x2710
+0x010 ChildMinWeight : 0
+0x014 ChildTotalWeight : 0
+0x018 QueryHistoryTimeStamp : 0xfd6177
+0x020 NotificationCycles : 0n0
+0x028 MaxQuotaLimitCycles : 0n0
+0x030 MaxQuotaCyclesRemaining : 0n-73125382369
+0x038 SchedulingGroupList : _LIST_ENTRY [ 0xfffff800'5179b110 - 0xffffd28c'081b7078 ]
+0x038 Sibling : _LIST_ENTRY [ 0xfffff800'5179b110 - 0xffffd28c'081b7078 ]
+0x048 NotificationDpc : 0x0002eaa8'0000008e _KDPC
+0x050 ChildList : _LIST_ENTRY [ 0xffffd28c'062a7ab8 - 0xffffd28c'05c0bab8 ]
+0x060 Parent : (null)
+0x080 PerProcessor : [1] _KSCB
```

(5) 在计算机上再创建一个本地用户。
(6) 在当前会话中运行 CPU Stress。
(7) 让少数线程以最大活动级别运行, 但确保不会让整个计算机过载。例如, 在包含 3 颗处理器的虚拟机中以最大活动级别运行两个线程, 如图 4-48 所示。

![](images/page_255_image_9.webp)

<details>
<summary>text_image</summary>

CPU Stress (PID: 8329) - Systemale
File Process Thread Options Help
Process Affinity: 111
Process Priority Class: High
# ID	Active?	Activity	Priority	Ideal CPU	Affinity
1	8432	Yes	Maximum	Normal	2	111
2	1776	Yes	Maximum	Normal	0	111
3	8048		.Low	Normal	1	111
4	7704		.Low	Normal	2	111
</details>

图 4-48 以最大活动级别运行的两个线程

（8）按快捷键 Ctrl+Alt+Del 并选择 Switch User。随后选择刚才创建的用户，用该用户登录。
（9）再次运行 CPU Stress，用最大化活动级别运行同样数量的线程。
（10）对于 CPUSTRES 进程，打开 Process 菜单，选择 Priority Class，随后选择 High 以更改进程优先级类。如果不使用 DFSS，这个更高优先级的进程应该会消耗更多 CPU。这是因为目前共有 4 个线程在争夺 3 颗处理器，当然会有一个线程争夺失败，失败的应该是低优先级进程中的线程。
（11）打开 Process Explorer，分别双击每个 CPUSTRES 进程，随后打开 Performance Graph 选项卡。
（12）并排显示两个属性窗口。随后应该可以看到两个进程大概消耗了等量的 CPU，哪怕它们的优先级并不同，如图 4-49 所示。

![](images/page_256_chart_8.webp)

<details>
<summary>line</summary>

| Configuration | CPU Usage (%) |
| --- | --- |
| Left Chart | 41.90 |
| Right Chart | 46.96 |
</details>

图 4-49 两个进程大概消耗了等量的 CPU

（13）删除注册表键以禁用 DFSS，随后重新启动系统。
（14）重新进行该实验，应该可以清晰地看到差异:高优先级进程获得了更多的 CPU 时间。

## 4.5.2 CPU 速率限制

DFSS 会自动将新线程放入会话的调度组中。对于终端服务场景，这样做没什么问题，但是作为一种针对线程或进程 CPU 时间进行限制的常规机制，这种做法还不够好。

通过使用作业对象，即可以更细粒度的方式使用调度组基础架构。请回顾第3章中介绍的作业，它可用来管理一个或多个进程。我们可对作业施加多种限制，CPU速率控制(rate control)就是其中之一，为此可调用SetInformationJobObject并使用JobObjectCpuRateControlInformation作为作业的信息类，同时使用JOBOBJECT\_CPU\_RATE\_CONTROL\_INFORMATION这种结构类型来包含实际的控制数据。该结构包含的一系列标志可供我们为CPU时间限制应用下列3种之一的设置。

(1) CPU 速率 该值可以介于 1 和 10000 之间, 代表百分率与 100 的乘积 (例如, 如果要设置 $40\%$ 的限制, 值应该设置为 4000)。
（2）基于权重 该值可以介于 1 和 9 之间，代表相对于其他作业的权重。（DFSS 实际配置的就是这个设置。）
(3) 最小和最大 CPU 速率 这些值的用途与第一个选项类似。当作业中的线程达到了测量间隔（默认为 $600 \mathrm{~ms}$）内的最大百分率时，在下一个间隔开始前，将无法继续获得更多 CPU 时间。我们可以使用控制标志指定是否通过硬上限强制设置限制，哪怕目前还

有多余的 CPU 时间。

设置这些限制的最终结果是将一个作业内所有进程中的所有线程放入一个新的调度组中，并按需对整个组进行配置。

## 实验:CPU 速率限制

在这个实验中，我们将使用一个作业对象来查看 CPU 速率限制。这个实验最好在虚拟机中进行并附加至系统内核，而不要使用本地内核，因为在撰写本文时，调试器在这方面存在一个 bug。

(1) 在测试所用的虚拟机中运行 CPU Stress, 配置一个新线程大约消耗 $50\%$ 的 CPU 时间。例如在八核处理器系统中, 可以激活 4 个以最大化活动级别运行的线程, 如图 4-50 所示。

![](images/page_257_image_7.webp)

<details>
<summary>text_image</summary>

CPU Stress (PID: 6324) - Systeminals
File Process Thread Options Help
Process Affinity: 11111111
Process Priority Class: Normal
# ID Active? Activity Priority Ideal CPU Affinity
1 6556 Yes Maximum Normal 6 11111111
2 15304 Yes Maximum Normal 1 11111111
3 15280 Yes Maximum Normal 3 11111111
4 6456 Yes Maximum Normal 5 11111111
</details>

图 4-50 激活 4 个以最大化活动级别运行的线程

（2）打开 Process Explorer，找到 CPUSTRES 实例，打开其属性，并打开 Performance Graph 选项卡。此时可以看到 CPU 用量约为 50%。
(3) 从本书随附资源中下载 CPULIMIT 工具。这是一个很简单的工具, 可通过硬上限的方式限制进程的 CPU 用量。
（4）运行如下命令，将 CPUSTRES 进程的 CPU 用量限制为 20%。（请将数字 6324 替换为实际的进程 ID。）

CpuLimit.exe 6324 20

(5) 查看 Process Explorer 窗口, 应该可以看到 CPU 用量被降低至 $20 \%$ 左右, 如图 4-51 所示。

![](images/page_257_chart_15.webp)

<details>
<summary>area_stacked</summary>

| Category | CPU Usage (%) |
| --- | --- |
| Initial Period | ~23.22 |
| Post-Step Period | ~15.00 |
</details>

图 4-51 CPU 用量被降低至 20% 左右

(6) 在宿主机系统中打开 WinDbg。
(7) 附加至测试系统的内核并中断其运行。
(8) 输入下列命令定位 CPUSTRES 进程。

```yaml
0: kd> !process 0 0 cpustres.exe
PROCESS ffff9e0629528080
    SessionId: 1  Cid: 18b4     Peb: 009e4000   ParentCid: 1c4c
    DirBase: 230803000  ObjectTable: ffffd78d1af6c540  HandleCount: <Data
Not Accessible>
    Image: CPUSTRES.exe
```

（9）输入下列命令显示该进程的基本信息。

```txt
0: kd> !process ffff9e0629528080 1
PROCESS ffff9e0629528080
    SessionId: 1 Cid: 18b4     Peb: 009e4000   ParentCid: 1c4c
    DirBase: 230803000  ObjectTable: ffffd78d1af6c540  HandleCount: <Data
Not Accessible>
    Image: CPUSTRES.exe
    VadRoot ffff9e0626582010 Vads 88 Clone 0 Private 450. Modified 4. Locked 0.
    DeviceMap ffffd78cd8941640
    Token                                      ffffd78cfe3db050
    ElapsedTime                                      00:08:38.438
    UserTime                                      00:00:00.000
    KernelTime                                      00:00:00.000
    QuotaPoolUsage[PagedPool]        209912
    QuotaPoolUsage[NonPagedPool]      11880
    Working Set Sizes (now,min,max) (3296, 50, 345) (13184KB, 200KB, 1380KB)
    PeakWorkingSetSize                    3325
    VirtualSize                                      108 Mb
    PeakVirtualSize                     128 Mb
    PageFaultCount                                      3670
    MemoryPriority                                 BACKGROUND
    BasePriority                                 8
    CommitCharge                                 568
    Job                                      ffff9e06286539a0
```

（10）注意，此处有一个非 Null 作业对象。使用!job 命令可查看其属性。该工具可以创建一个作业（CreateJobObject），将进程添加至该作业（AssignProcessToJobObject），调用 SetInformationJobObject 并提供 CPU 速率信息类以及速率值 2000（20%）。

0: kd>!job ffff9e06286539a0

```yaml
Job at ffff9e06286539a0
  Basic Accounting Information
    TotalUserTime:          0x0
    TotalKernelTime:        0x0
    TotalCycleTime:        0x0
    ThisPeriodTotalUserTime:  0x0
    ThisPeriodTotalKernelTime: 0x0
    TotalPageFaultCount:      0x0
    TotalProcesses:            0x1
    ActiveProcesses:       0x1
    FreezeCount:           0
    BackgroundCount:         0
    TotalTerminatedProcesses:  0x0
    PeakJobMemoryUsed:       0x248
    PeakProcessMemoryUsed:   0x248
Job Flags
  [close done]
```

```txt
[cpu rate control]
Limit Information (LimitFlags: 0x0)
Limit Information (EffectiveLimitFlags: 0x800)
CPU Rate Control
    Rate = 20.00%
    Hard Resource Cap
    Scheduling Group: ffff9e0628d7c1c0
```

(11) 针对同一个进程重新返回 CPULIMIT 工具，并再次设置 CPU 速率为 $20 \%$ 。随后应该可以看到 CPUSTRES 的 CPU 用量进一步下降至 $4 \%$ 左右。这是作业嵌套导致的。新建的作业随着为其分配进程，会嵌套在第一个作业之下，最终会导致 CPU 用量被限制为 $20 \%$ 的 $20 \%$, 因而等同于 $4 \%$ 。

## 4.5.3 处理器的动态添加和替换

如你所见，开发者可以非常细化地决定哪些线程可以被允许（对于理想处理器，则是“应当”）在哪颗处理器上运行。对于在运行过程中处理器数量保持不变的系统，这种做法完全没问题。例如桌面计算机需要首先关机，随后才能执行更换处理器或更改处理器数量等硬件改动。然而当今的服务器系统已经无法承受通常需要关机后更换或添加 CPU 所造成的停机时间。实际上，很多时候我们可能需要在高峰时期，负载超出计算机可支持上限的情况下为计算机添加更多处理器，如果在此时需要首先关机，这就违背了这一做法的本意。

为满足这种需求，最新一代服务器主板和系统已经可以支持在计算机运行着的情况下添加（或更换）处理器。计算机中的 ACPI BIOS 和相关硬件在构建时就已设计为可允许并感知此类需求，但还需要操作系统的支持才能完整实现这种做法。

动态处理器支持是通过 HAL 提供的，HAL 可以借助 KeStartDynamicProcessor 函数通知内核系统中新增了处理器。该例程的作用类似于系统在启动时检测到有超过一颗处理器，需要对相关结构进行初始化时所做的工作。在添加了动态处理器后，会有大量系统组件执行一些额外工作。例如内存管理器分配针对该 CPU 优化过的新内存页和内存结构。当内核对全局描述符表（Global Descriptor Table，GDT）、中断分发表（IDT）、处理器控制区域（PCR）、处理器控制块（Processor Control Block，PRCB），以及与处理器有关的其他结构进行初始化时，同时会初始化一个新的 DPC 内核栈。

此外还会调用内核中的其他执行体部件，这主要是为了针对新增加的处理器初始化每颗处理器旁视（look-aside）列表。例如 I/O 管理器、执行体旁视列表代码、缓存管理器以及对象管理器，都会为自己频繁分配的结构使用每颗处理器旁视列表。

最后，内核对处理器的线程化 DPC 支持进行初始化，并调整已导出的内核变量，借此报告新处理器。根据处理器数量计算而来的各种内存管理器掩码和进程种子也会酌情更新，同时还会对新处理器的功能进行更新以便与系统的其他部分保持匹配，例如为新添加的处理器启用虚拟化支持。这个初始化过程的最后一步会通知 Windows 硬件错误架构（Windows Hardware Error Architecture，WHEA）新处理器已经上线。

这一过程也有 HAL 的参与。当内核感知到动态处理器后，会调用一次 HAL；当内核完成该处理器的初始化工作后，会再次调用一次 HAL。然而这些通知和回调只是为了让内核感知到新处理器并对处理器的变化做出响应。虽然新增的处理器提高了内核的吞吐量，但对驱动程序本身无法提供任何帮助。

为了处理驱动程序，系统使用了一个默认的执行体回调对象 ProcessorAdd，驱动程序可以借此注册通知。与通知驱动程序电源状态或系统时间变化的回调类似，该回调可以让驱动程序代码执行所需工作，例如在需要时创建新的工作者线程，以便同时处理更多工作。

驱动程序获得通知后，最后需要调用即插即用管理器这个内核组件，借此将新处理器添加到系统的设备节点中，并对中断进行重新平衡，这样新处理器就可以注册到其他处理器的中断了。随后，CPU 密集型应用程序也将能充分利用新增的处理器。

然而相关性的突然变化可能会对运行中的应用程序产生潜在的不利影响（尤其是在从单处理器环境变为多处理器环境时），此时可能会出现潜在的竞争条件，或导致工作的错误分配（因为进程可能在启动时就已经根据当时所感知到的 CPU 数量计算好了最优比例）。因此应用程序默认将无法从动态添加的处理器中获益，必须主动请求新处理器。

Windows 的 SetProcessAffinityUpdateMode 和 QueryProcessAffinityUpdateMode 这两个 API 可以（使用未文档化的 NtSet/QueryInformationProcess 系统调用）告诉进程管理器，这些应用程序的相关性需要更新（为此需要在 EPROCESS 中设置 AffinityUpdateEnable 标志）；或告诉进程管理器，自己并不想处理相关性更新（为此需要在 EPROCESS 中设置 AffinityPermanent 标志）。这是一种一次性变更。在告知系统后，应用程序的相关性就无法再次更改，不能随后再改变主意并重新请求更新相关性。

作为 KeStartDynamicProcessor 的一部分，中断重新平衡后还增加了一个新步骤:调用处理器管理器，通过 PsUpdateActiveProcessAffinity 执行相关性更新。一些 Windows 核心进程和服务已经启用了相关性更新，但第三方软件可能需要重新编译才能从新 API 调用中获益。System 进程、Svchost 进程和 Smss 均已通过编译能够支持动态添加的处理器。

## 4.6 工作者工厂（线程池）

工作者工厂（worker factory）是一种用于实现用户模式线程池的内部机制。老版本的线程池例程完全是通过 Ntdll.dll 库在用户模式下实现的。此外 Windows API 还为开发者提供了多个可调用的函数，这些函数提供了可等待计时器（CreateTimerQueue、CreateTimerQueueTimer 和类似计时器）、等待回调（RegisterWaitForSingleObject），并根据所处理的工作量提供了与自动线程创建和删除（QueueUserWorkItem）有关的工作项处理能力。

老版本的实现会面临一个问题:一个进程中只能创建一个线程池，这导致某些使用场景难以实现。举例来说，如果试图通过构建两个线程池的方式对工作项划分优先级，借此为不同请求提供服务，这一点就无法直接实现。此外由于是在用户模式（Ntdll.dll）下实现的，该实现本身也存在其他问题。由于内核可以直接控制线程的调度、创建和终止，并且不像从用户模式下执行这些操作那样会产生典型的相关开销，因此为用户模式线程池的实现提供支持的大部分功能已经被放入 Windows 内核了。这也简化了开发者需要编写的代码。例如，在远程进程中创建工作者池，仅需一个 API 调用即可完成，不再需要以往那样对此类操作执行一系列复杂的虚拟内存调用。在这样的模型下，Ntdll.dll 只需提供必要的接口和高级 API 即可与工作者工厂内核代码交互。

Windows 中这种内核线程池功能由名为 TpWorkerFactory 的对象管理器类型管理，此外参与工厂和工作者管理的还包括 4 个原生系统调用（NtCreateWorkerFactory、NtWorker FactoryWorkerReady、NtReleaseWorkerFactoryWorker 和 NtShutdownWorkerFactory）、两个查询/设置原生调用(NtQueryInformationWorkerFactory 和 NtSetInformationWorkerFactory)，以及一个等待调用（NtWaitForWorkViaWorkerFactory）。与其他原生系统调用类似，这些调用为用户模式提供了指向 TpWorkerFactory 对象的句柄，其中包含了诸如名称和对象属性、所需访问掩码以及安全描述符等信息。然而与其他系统调用被 Windows API 包装的做法不同，线程池的管理是由 Ntdll.dll 的原生代码负责的。这意味着开发者所面对的是一种不透明的描述符:指向线程池的 TP\_POOL 指针，以及指向池中所创建对象的其他不透明指针，包括 TP\_WORK（工作回调）、TP\_TIMER（计时器回调）、TP\_WAIT（等待回调）等。这些结构保存了各种信息，例如指向 TpWorkerFactory 对象的句柄。

顾名思义，工作者工厂的实现需要负责分配工作者线程（并调用特定用户模式工作者线程的入口点），维护最小和最大线程数（以便实现永久工作者池或完全动态的池），并负责其他记账信息。借此，诸如关闭线程池等操作即可通过到内核的一次调用实现，因为内核已经成为负责线程创建和终止的唯一组件。

由于内核会按需动态创建新线程（根据所提供的最小和最大线程数），这也可以提高支持全新线程池实现的应用程序的可伸缩性。当下列所有条件全部满足时，工作者工厂就会新建线程。

(1) 动态线程创建已启用。
(2) 可用工作者数量低于工厂所配置的工作者数量最大值（默认为 500 个）。
（3）工作者工厂包含绑定对象（例如工作者线程正在等待的 ALPC 端口），或线程已经被激活入池。
(4) 相关联的工作者线程存在等待处理的 I/O 请求包 (I/O Request Packet, IRP) (参见第 6 章)。

当线程变为空闲状态（即已经不再处理任何工作项）并持续超过 10s（默认值）时，线程还会被终止。此外，虽然在老版本的实现中，开发者始终可以尽可能使用更多的线程（取决于系统中的处理器数量），但现在应用程序可以通过线程池自动从运行中新添加的处理器获益。这是通过 Windows Server 对动态处理器的支持实现的。

## 工作者工厂的创建

工作者工厂实际上只是一种“包装”，借此管理原本需要在用户模式下（以牺牲性能为代价）处理的各种任务。从架构来看，新线程池代码的大部分逻辑依然位于 Ntdll.dll 中。（理论上，通过使用未文档化的函数还可围绕工作者工厂创建另一种不同的线程池实现。）此外，可伸缩性、内部等待机理以及更高效的工作处理，这些并非工作者工厂的代码提供的，而是一些古老的 Windows 组件 [I/O 完成端口，或更确切来说是内核队列 (KQUEUE)] 共同的功劳。实际上，在创建工作者工厂时，必须首先由用户模式创建一个 I/O 完成端口并传入其句柄。

正是借助这个 I/O 完成端口，用户模式的实现才得以将工作放入队列并等待，只不过此时需要调用工作者工厂系统调用，而非 I/O 完成端口 API。然而从内部来看，“释放”

工作者工厂调用（用于将工作放入队列）是一种围绕 IoSetIoCompletionEx 进行的包装，借此增加等待处理的工作数量；同时“等待”调用也是一种围绕 IoRemoveIoCompletion 进行的包装。这些例程均会调用至内核的队列实现。因此工作者工厂代码的职责在于管理一种或持久、或静态、或动态的线程池，通过自动创建动态线程将 I/O 完成端口模型包装为试图避免工作者队列“失速”的接口，并在工厂关闭请求中简化全局清理和终止操作（以及在这种情况下阻止针对工厂的新请求）。

工作者工厂由执行体函数 NtCreateWorkerFactory 创建而来，可接受多种参数进而对线程池进行定制，例如要创建的线程数最大值、初始已提交大小以及保留的栈大小。然而 CreateThreadPool 这个 Windows API 会使用可执行映像内嵌的默认栈大小（与默认 CreateThread 的做法类似）。不过 Windows API 无法提供覆盖这些默认值的方式。这一点让人感觉有些不够好，因为很多情况下线程池线程并不需要太深的调用栈，并且可以从较小的栈获益。

工作者工厂实现所用的数据结构并未包含在公开的符号中，但按照下文实验中的做法依然可以初步了解工作者池。另外，NtQueryInformationWorkerFactory API 可以转储工作者工厂结构中几乎所有的字段。

## 实验:查看线程池

由于线程池机制可提供诸多收益，因此很多核心操作系统组件和应用程序都在使用，尤其是在处理诸如 ALPC 端口（以便用恰当、可伸缩的方式动态地处理传入的请求）等资源时。如果希望了解哪些进程使用了工作者工厂，一种方法是通过 Process Explorer 查看句柄列表。执行如下操作即可了解其幕后细节。

(1) 启动 Process Explorer。

(2) 打开 View 菜单并选择 Show Unnamed Handles and Mappings。(不幸的是, Ntdll.dll 没有给工作者工厂命名, 因此需要执行该操作来查看句柄。)

(3) 从进程列表中选择 svchost.exe 的一个实例。

(4) 打开 View 菜单，选择 Show Lower Pane 以便在底部窗格中显示句柄表。

(5) 打开 View 菜单, 选择 Lower Pane View, 随后选择 Handles 以便用句柄模式显示句柄表。

(6) 右击底部窗格列头，选择 Select Columns.

(7) 确保 Type 和 Handle Value 列均被选中。

(8) 单击 Type 列头，按照类型排序。

(9) 向下拖动句柄表，查看 Type 列，直到找到类型为 TpWorkerFactory 的句柄。

(10) 单击 Handle 列头按照句柄值排序, 随后应该可以看到图 4-52 所示的界面。请注意, TpWorkerFactory 句柄的实现是在 IoCompletion 句柄实现之后立即实现的。如前所述, 这是因为在创建工作者工厂之前, 必须首先创建到 I/O 完成端口的句柄。

（11）双击进程列表中选中的进程，选择 Threads 选项卡，然后单击 Start Address 列。随后应该可以看到图 4-53 所示的界面。通过 Ntdll.dll 的入口点即可轻松识别工作者工厂线程 TppWorkerThread（Tpp 代表 Thread pool private，即私有线程池）。

![](images/page_263_image_2.webp)

<details>
<summary>text_image</summary>

Process Explorer - Sysinternals.exe [MIDDLEFAST\pavely]
File Options View Process Find Handle Users Help
Process PID CPU Start Time Private Bytes Working Set Windc
sppsvc.exe 11872 09:18:13 11-Jul-16 16,116 K 16,940 K
sqlwriter.exe 2896 05:19:56 11-Jul-16 1,856 K 7,384 K
svmhost.exe 1,2457 10:38:30 12-Jul-16 125,368 K 22,212 K Session
svchost.exe 640 0.10 05:19:32 11-Jul-16 9,652 K 26,100 K
svchost.exe 800 0.15 05:19:33 11-Jul-16 10,956 K 17,316 K
svchost.exe < >
Handle Type Name
Dx10 WaitCompletionPacket
Dx14 IoCompletion
Dx18 TpWorkerFactory
Dx1C IRTimer
Dx20 WaitCompletionPacket
Dx24 IRTimer
Dx28 WaitCompletionPacket
CPU Usage: 13.30% Commit Charge: 45.53% Processes: 151 Physical Usage: 49.63%
</details>

图 4-52 单击 Handle 列头按照句柄值排序的界面

![](images/page_263_image_4.webp)

<details>
<summary>text_image</summary>

SYNCHOTIC eT144 Innet.cs Properties
Image Performance Performance Graph Disk and Network GPU Graph Services
Threads TCP/IP Security Environment Strings
Count: 74
TID CPU Cycles Delta Service Start Address
2108 RasmMan rasmans.dll!NimGetBestCostNetworkCo...
4336 DsmSvc qmgr.dll!BITSServiceMain=Qd91a0
14452 < 0.01 nldll.dll!TppWorkerThread
14256 nldll.dll!TppWorkerThread
17288 0.02 8,302,440 nldll.dll!TppWorkerThread
13720 < 0.01 1,050,224 nldll.dll!TppWorkerThread
15552 0.03 14,452,179 nldll.dll!TppWorkerThread
10364
19112
19296 < 0.01 nldll.dll!TppWorkerThread
15232 < 0.01 645,156 nldll.dll!TppWorkerThread
2328 iphipsvc nldll.dll!TppWorkerThread
4124
Z384
13352 CertPropSvc nldll.dll!TppWorkerThread
Thread ID: 17288 Stack Module
Start Time: 14:26:28 12-Jul-16
State: Wait:WrQueue Base Priority: 8
Kernel Time: 0:00:00.515 Dynamic Priority: 8
User Time: 0:00:00.421 I/O Priority: Normal
Context Switches: 11,800 Memory Priority: 5
Cycles: 4,496,912,773 Ideal Processor: 2
Permissions Kill Suspend
OK Cancel
</details>

图 4-53 单击 Start Address 列后显示的界面

如果再查看其他工作者线程，你会发现一些线程正在等待诸如事件等对象。一个进程可以有多个线程池，每个线程池可以由多个线程来执行完全不相关的任务。开发者需要负责分配工作并调用线程池 API，将这些工作注册给 Ntdll.dll。

## 4.7 小结

本章介绍了线程的结构、线程的创建和管理方式，以及 Windows 如何决定要运行哪些线程、运行多久、用哪个或哪些处理器来运行。第 5 章将介绍任何操作系统中最重要的方面之一——内存管理。