# 第6章 I/O系统

Windows I/O 系统由多个执行体组件组成，这些组件相互合作管理硬件设备，并为应用程序和系统提供访问硬件的接口。本章首先将介绍 I/O 系统的设计目标，以及这些目标对 I/O 实现所产生的影响。然后将介绍组成 I/O 系统的组件，包括 I/O 管理器、即插即用 (PnP) 管理器以及电源管理器。接着将介绍 I/O 系统以及各种类型的设备驱动程序的结构和组件。随后将讨论用于描述设备、设备驱动程序以及 I/O 请求的重要数据结构，并介绍整个系统在完成 I/O 请求过程时必要的步骤。最后将介绍设备检测、驱动程序安装以及电源管理工作的具体方法。

## 6.1 I/O 系统组件

Windows I/O 系统的设计目标是向应用程序提供有关硬件（物理）和软件（虚拟或逻辑）的设备抽象以及下列功能。

（1）跨越不同设备统一的安全和命名机制，借此保护可共享的资源。（Windows 安全模型的相关内容参见第 7 章。）
(2) 高性能、异步、基于数据包的 I/O，以便实现可伸缩的应用程序。
(3) 可供使用高级语言编写驱动程序, 以及在不同体系结构的计算机之间轻松移植驱动程序的服务。
（4）层次结构和可扩展性，进而允许加入额外的驱动程序，借此在无须更改其他驱动程序的前提下，以透明的方式修改其他驱动程序或设备。
（5）动态加载和卸载设备驱动程序，借此实现按需加载驱动程序，不需要时不消耗系统资源的能力。
(6) 支持即插即用, 系统可以为新检测到的硬件自动检测并安装驱动程序, 为其分配所需硬件资源, 并让应用程序发现和激活设备接口。
(7) 支持电源管理，这样系统或特定设备即可进入低耗能状态。
（8）支持多种可安装的文件系统，包括 FAT（及其变体:FAT32 和 exFAT）、CD-ROM 文件系统（CD-ROM File System，CDFS）、通用磁盘格式（Universal Disk Format，UDF）文件系统、弹性文件系统（Resilient File System，ReFS）以及 Windows 文件系统（NTFS）（有关这些文件系统类型及其架构的详细信息，参见卷 2 第 13 章）。
(9) Windows 管理规范（WMI）支持和诊断，借此即可通过 WMI 应用程序和脚本管理并监视驱动程序（WMI 的相关内容参见卷 2 第 9 章）。

为了实现这些功能，Windows I/O 系统包含了多个执行体组件以及设备驱动程序，如图 6-1 所示。

(1) I/O 管理器是 I/O 系统的核心，它将应用程序和系统组件连接至虚拟、逻辑和物

理设备，并定义了用于支持设备驱动程序的基础架构。

![](images/page_417_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["应用程序/服务"] --> B["WMI 服务"]
  A --> C["CAT 系统"]
  D["配置组件"] <--> C
  E["用户模式"] -.-> C
  F["内核模式"] -.-> C
  G["I/O系统"] --> H["驱动程序"]
  I["驱动程序"] --> J["驱动程序"]
  K["驱动程序"] --> L["驱动程序"]
  M["驱动程序"] --> N["驱动程序"]
  O["驱动程序"] --> P["驱动程序"]
  Q["驱动程序"] --> R["驱动程序"]
  S["驱动程序"] --> T["驱动程序"]
  U["驱动程序"] --> V["驱动程序"]
  W["驱动程序"] --> X["驱动程序"]
  Y["驱动程序"] --> Z["驱动程序"]
  AA["驱动程序"] --> AB["驱动程序"]
  AC["驱动程序"] --> AD["驱动程序"]
  AE["驱动程序"] --> AF["驱动程序"]
  AG["驱动程序"] --> AH["驱动程序"]
  AI["驱动程序"] --> AJ["驱动程序"]
  AK["驱动程序"] --> AL["驱动程序"]
  AM["驱动程序"] --> AN["驱动程序"]
  AO["驱动程序"] --> AP["驱动程序"]
  AQ["驱动程序"] --> AR["驱动程序"]
  AS["驱动程序"] --> AT["驱动程序"]
  AU["驱动程序"] --> AV["驱动程序"]
  AW["驱动程序"] --> AX["驱动程序"]
  A --> B
  B --> C
  C --> D
  D --> E
  E --> F
  F --> G
  G --> H
  H --> I
  I --> J
  J --> K
  K --> L
  L --> M
  M --> N
  N --> O
  O --> P
  P --> Q
  Q --> R
  R --> S
  S --> T
  T --> U
  U --> V
  V --> W
  W --> X
  X --> Y
  Y --> Z
  Z --> AA
  AA --> AB
  AB --> AC
  AC --> AD
  AD --> AE
  AE --> AF
  AF --> AG
  AG --> AH
  AH --> AI
  AI --> AJ
  AJ --> AK
  AK --> AL
  AL --> AM
  AM --> AN
  AN --> AO
  AO --> AP
  AP --> AQ
```
</details>

图 6-1 I/O 系统组件

(2) 设备驱动程序通常会为某种特定类型的设备提供 I/O 接口。驱动程序是一种软件模块，负责解释高级命令（例如读取或写入命令），并发布与特定设备有关的低级命令（例如写入控制寄存器）。设备驱动程序可以接收由 I/O 管理器转发给自己的、与自己所管理的设备相关的命令，当这些命令操作完成后，驱动程序还会通知 I/O 管理器。设备驱动程序通常会使用 I/O 管理器将 I/O 命令转发给共享了设备接口或控制实现的其他设备驱动程序。
（3）PnP 管理器会与 I/O 管理器，以及一类名为总线驱动程序的设备驱动程序紧密配合，共同引导硬件资源的分配，并检测和响应硬件设备的增添和删减。PnP 管理器和总线驱动程序负责在检测到设备后加载设备的驱动程序。当加载到系统的设备不具备必要的设备驱动程序时，执行体即插即用组件会调用用户模式 PnP 管理器的设备安装服务。
(4) 电源管理器同样需要与 I/O 管理器和 PnP 管理器紧密合作, 通过电源状态的变化为系统以及每个设备驱动程序提供指导。
（5）WMI 支持例程称为 Windows Driver Model（WDM）WMI 提供程序，可让设备驱动程序间接充当提供程序，并使用 WDM WMI 提供程序作为中介与用户模式的 WMI 服务通信。
(6) 注册表作为数据库, 存储了附加到系统上的基本硬件设备的描述信息, 此外还存储了驱动程序初始化和配置设置 (见卷 2 第 9 章)。
(7) INF 文件使用了.inf扩展名，这是一种驱动程序安装文件。INF 文件可以看作特定硬件设备和假设主要控制该设备的驱动程序之间的链接。其中包含类似脚本的指令，这些指令描述了文件所对应的设备、驱动程序文件的来源和目标位置、驱动程序安装过程中需要对注册表进行的修改，以及驱动程序的依赖性信息。Windows 会使用数字签名验证驱动程序文件是否通过了 Microsoft Windows 硬件质量实验室（WHQL）的测试，这样的数字签名存储在.cat 文件中。数字签名还可用于防止对驱动程序或其 INF 文件进行篡改。
(8) 硬件抽象层（HAL）提供了可隐藏不同平台间差异的 API，借此在驱动程序与不同处理器和中断控制器之间实现了隔离。从本质上看，可将 HAL 视作一种总线驱动程序，该驱动程序适用于所有焊接在计算机主板上、无法被其他驱动程序控制的设备。

## 6.1.1 I/O 管理器

I/O 管理器是 I/O 系统的核心。它定义了一种秩序框架（也可以叫作模型），借此将 I/O 请求传递给设备驱动程序。I/O 系统是数据包驱动的。大部分 I/O 请求都可以用一种 I/O 请求数据包（IRP）代表，IRP 是一种数据结构，其中包含了用于完整描述一个 I/O 请求所需的全部信息。IRP 会从一个 I/O 系统组件传递至另一个。（正如将在 6.4.1 节中的“快速 I/O”部分介绍的，快速 I/O 属于例外，它并未使用 IRP。）这样的设计方式使得每个应用程序线程可以并发管理多个 I/O 请求。（有关 IRP 的内容见 6.4.2 节。）

对于每个 I/O 操作，I/O 管理器会在内存中创建一个 IRP 来代表，并会将该 IRP 的指针传递给相应的驱动程序，当 I/O 操作完成后还会销毁该数据包。与之对应的，当驱动程序收到 IRP 后，会执行该 IRP 指定的操作，将 IRP 重新返回给 I/O 管理器，这可能是因为所请求的 I/O 操作已成功完成，或必须传递给另一个驱动程序以进一步处理。

除了创建和销毁 IRP，I/O 管理器还提供了对不同驱动程序通用的代码，驱动程序可以调用这些代码执行自己的 I/O 处理。通过将通用任务整合在 I/O 管理器中，每个驱动即可变得更简单、更紧凑。例如，I/O 管理器提供的函数可以让一个驱动程序调用另一个驱动程序，还可用于管理 I/O 请求的缓冲区、为驱动程序提供超时支持，以及记录操作系统中载入了哪些可安装的文件系统。I/O 管理器中约有 100 个例程可被设备驱动程序调用。

I/O 管理器还提供了灵活的 I/O 服务，可供诸如 Windows 和 POSIX（后者已经不再支持）等环境子系统实现自己相应的 I/O 功能。这些服务还包括了对异步 I/O 的支持，开发者可以借此构建可缩放的高性能服务器应用程序。

驱动程序提供了统一的模块化接口，使得 I/O 管理器可以调用任何驱动程序，而无须对其结构或内部细节有任何特殊的了解。操作系统对待任何 I/O 请求都好像在对待一个以文件为目标的请求，驱动程序会将其从针对虚拟文件的请求转换为针对特定硬件的请求。驱动程序还可以（使用 I/O 管理器）相互调用，借此对 I/O 请求实现层次式的独立处理。

除了提供常规的打开、关闭、读取和写入功能，Windows I/O 系统还提供了多个高级功能，例如异步、直接、缓冲，以及分散或聚集的 I/O，这些将在 6.4 节详细介绍。

## 6.1.2 典型的 I/O 处理

大部分 I/O 操作并不会涉及 I/O 系统的全部组件。典型的 I/O 请求首先始于应用程序执行了与 I/O 有关的请求（例如从设备读取数据），随后该请求将由 I/O 管理器、一个或多个设备驱动程序以及 HAL 加以处理。

如上所述，Windows 中的线程需要针对虚拟文件执行 I/O。虚拟文件可以是任何被当作文件来处理的 I/O 来源或目标（如设备、文件、目录、管道、邮件槽）。典型的用户模式客户端会调用 CreateFile 或 CreateFile2 函数获取到虚拟文件的句柄。该函数名称有点容易产生误导:它们并不是只能用于文件，而是可用于对象管理器 GLOBAL?? 目录下任何可被视作符号链接的东西。CreateFile\*函数名称的“File”后缀实际上意味着虚拟文件对象（FILE\_OBJECT），即调用这些函数后执行体创建的实体。图6-2显示了用Sysinternals的WinObj工具查看GLOBAL??目录的结果。

类似 C:这样的名称实际上是指向 Device 这个对象管理器目录下一个内部名称的符号链接（在本例中这个符号链接为\Device\HarddiskVolume7），如图 6-2 所示。（有关对象管理器和对象管理器命名空间的内容见卷 2 第 8 章。）GLOBAL??目录下的所有名称都可以作为 CreateFile(2) 的参数。诸如设备驱动程序等内核模式客户端可以使用类似的 ZwCreateFile 函数获取到虚拟文件的句柄。

![](images/page_419_image_4.webp)

<details>
<summary>text_image</summary>

WinObj Systems
File View Help
ArcName
BaseNamedObjects
Callback
Device
Driver
FileSystem
GLOBAL??
KernelObjects
KnownDILs
KnownDILs32
NLS
ObjectTypes
RPC Control
Security
Sessions
Windows
Name / 
ACPI_ROOT_OBJECT
AcpiCtl
ahcache
AUX
BCMBTUDN
BitLocker
Bridge
C:
CdRom0
COMPOSITEBUS#MS_IMPLAT_MP={3164FA7A...
COMPOSITEBUS#MS_IMPLAT_MP={3164FA7A...
CON
CONINS
CONOUTS
D:
Disk[ce77ebba-67dc-a4e0-5d0c-11e84af914E]
Disk{ff611c3a-c63f-4ca2-87be-949bb5f1d357}
DISPLAY#DELA017#5&21fa0be8&0&UID4353#...
DISPLAY#DELA017#5&21fa0be8&0&UID4353#...
DISPLAY=LGD02DA#5&21fa0be8&0&UID4352...
DISPLAY=LGD02DA#5&21fa0be8&0&UID4352...
DISPLAY=LGD02DA#5&21fa0be8&0&UID4352...
Type 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
SymbolicLink 
Symbolic Link 
Device\00000019
Device\0000002c
Device\ahcache
DosDevices\COM1
Device\BCMBTUDN
Device\BitLocker
Device\Bridge
Device\HarddiskVolume7
Device\CdRom0
Device\G0000066
Device\G0000066
Device\ConDr\Console
Device\ConDr\CurrentIn
Device\ConDr\CurrentOut
Device\CdRom0
Device\Harddisk1\DR1
Device\Harddisk0\DRD
Device\G000005a
Device\G000005a
Device\G000007d
Device\G000007d
Device\G000007d
<
</details>

图 6-2 对象管理器的 GLOBAL?? 目录

![](images/page_419_image_6.webp)

注意 诸如.NET Framework 和 Windows Runtime 等高级抽象在处理文件和设备时有自己的 API（例如.NET 中的 System.IO.File 类，或 WinRT 中的 Windows.Storage.StorageFile 类），但它们最终依然需要调用 CreateFile(2) 来获得隐藏在表面之下的实际句柄。

![](images/page_419_image_8.webp)

注意 GLOBAL??对象管理器目录有时也被叫作DosDevices，这是一种很老的称呼。DosDevices目前依然可以工作，因为它们被定义成了指向对象管理器根命名空间中GLOBAL??的符号链接。在驱动程序代码中，通常会使用“??”字符串来代表GLOBAL??目录。

操作系统会将所有 I/O 请求抽象为针对虚拟文件所执行的操作，因为 I/O 管理器只“懂”文件，其他什么都“不懂”，所以要由驱动程序将面向文件的命令（打开、关闭、读取、写入）转换为与具体设备有关的命令。这样的抽象也就形成了供应用程序访问设备的接口。用户模式应用程序会调用已文档化的函数，由这些函数调用 I/O 系统的内部函数读写文件或执行其他操作。I/O 管理器会动态地将这些虚拟文件请求引导至相应的设备驱动程序。图 6-3 显示了一个典型 I/O 读取请求流程的基本结构。（其他类型的 I/O 请求，例如写入，也与其类似，只不过使用了不同的 API。）

下面几节将更详细地介绍这些组件，包括不同类型的设备驱动程序、它们的结构、它们的加载和初始化方式，以及它们处理 I/O 请求的方式。随后我们将介绍 PnP 管理器和电源管理器的操作和具体作用。

![](images/page_420_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["ReadFile"] --> B["NtReadFile"]
  B --> C["sysenter/syscall/svc"]
  C --> D["NtDli.dll"]
  subgraph UserMode ["用户模式"]
    E["内核模式"]
  end
  subgraph InCMode ["内核模式"]
    F["NtReadFile"]
    G["NtOskrnl.exe"]
    H["NtOskrnl.exe"]
    I["驱动程序支持例程 (Io, Ke, Ex, Mm, Hal, FsRtl...)"]
  end
  D --> F
  F --> J["I/O管理器 (IoCallDriver)"]
  J --> K["初始化I/O"]
  K --> L["Driver.sys"]
  L --> M["HAL\n访问例程"]
  M --> N["设备"]
```
</details>

图 6-3 典型 I/O 读取请求流程的基本结构

## 6.2 中断请求级别和延迟过程调用

在继续讨论前，必须介绍与 Windows 内核有关的两个重要概念——中断请求级别（Interrupt Request Level，IRQL）和延迟过程调用（Deferred Procedure Call，DPC），它们也在 I/O 系统中扮演了重要角色。有关这两个概念的详细介绍请参阅卷 2 第 8 章，此处我们仅提供必要信息，帮助大家更好地理解 I/O 处理的相关机制。

## 6.2.1 中断请求级别

IRQL 包含两个略有差别的含义，但在某些情况下的含义也是相同的。

(1) IRQL 是为源自硬件设备的中断所分配的优先级。该数值由 HAL（与需要获得中断的设备所连接到的中断控制器共同）设置。
（2）每颗 CPU 都有自己的 IRQL 值。可将其视作 CPU 的寄存器（不过目前的 CPU 并不用这种方式实现寄存器）。

IRQL 的基本原则为:IRQL 较低的代码无法干涉 IRQL 较高的代码，反之亦然，但 IRQL 较高的代码可以抢占以较低 IRQL 运行的代码。稍后的实验将展示这一点。Windows 所支持体系结构包含的 IRQL 列表如图 6-4 所示。注意，IRQL 与线程优先级并非同一个概念。实际上，线程优先级仅在 IRQL 小于 2 时才有意义。

![](images/page_420_image_12.webp)

注意 IRQL 与 IRQ（中断请求）并非同一个概念。IRQ 是将设备连接到中断控制器的硬件实现。IRQ 和 IRQL 的相关内容见卷 2 第 8 章。

一般来说，处理器的 IRQL 为 0。这意味着这方面 “未发生任何特殊事情”，并且内核的调度器会根据优先级调度 3 个线程（见第 4 章）。在用户模式下，IRQL 只能为 0。用户模式下无法提升 IRQL。（与用户模式有关的文档完全不会提及 IRQL 这个概念，因为那没有意义。）

![](images/page_421_image_3.webp)

<details>
<summary>text_image</summary>

High (31)
Power Fail (30)
Inter-Processor Interrupt (IPI) (29)
Clock (28)
Profile (27)
Device IRQL (DIRQL) 3到26
Passive/Low (0)
x86
High/Profile (15)
IPI/Power (14)
Clock (13)
Device IRQL (DIRQL) 3到12
X64和ARM
线程
优先级
Passive/Low (0)
</details>

图 6-4 IRQL 列表

内核模式代码可通过 KeRaiseIrql 和 KeLowerIrql 函数提高或降低当前 CPU 的 IRQL。不过大部分与时间有关的函数在调用时均会导致 IRQL 被提高到某些预期内的级别，稍后在讨论驱动程序的典型 I/O 处理过程时会介绍这一点。

与 I/O 有关的讨论中，最重要的 IRQL 如下。

(1) Passive(0)。由 PASSIVE\_LEVEL 宏指令在 WDK 头 wdm.h 中定义。这是内核调度器通常工作时所处的常规 IRQL，详见第 4 章。
(2) Dispatch/DPC (2) (DISPATCH\_LEVEL)。这是内核调度器大部分时候所处的IRQL。这意味着，如果线程将当前 IRQL 提高到 2（或更高），该线程本质上将获得无限的量程，无法再被其他线程抢占。最终的效果则为:调度器无法在当前 CPU 上唤醒，除非 IRQL 降低至 2 以下。

对于 2 或更高的 IRQL，针对内核调度程序对象（例如互斥体、信号量以及事件）的任何等待都会让系统崩溃。这是因为等待意味着该线程可能进入等待状态，而另一个线程可能会调度到这颗 CPU 上运行。然而由于调度器不在这个级别上，这一切都不可能发生，系统将进行 bug-check（唯一的例外是:如果该等待的超时值为 0，意味着完全不需要等待，那么此时会重新恢复到对象的信号状态）。

无法处理任何页面错误。这是因为页面错误需要上下文切换至某一个已修改页面写出器。然而此时无法进行上下文切换，因此系统将会崩溃。这也意味着在 IRQL 2 或以上运行的代码只能访问非换页内存，通常也就是指从非换页池分配的内存。按照定义，这些内存会始终驻留在物理内存中。

(3) Device IRQL (DIRQL) (x86 为 3\~26, x64 和 ARM 为 3\~12)。这些是分配给硬件中断的级别。当中断抵达后，内核的陷阱调度程序会调用相应的中断服务例程 (Interrupt Service Routine, ISR)，并将其 IRQL 提高至与相关中断一致。由于这个值始终高于 DISPATCH\_LEVEL(2)，因此所有与 IRQL 2 有关的规则也同样适用于 DIRQL。

运行在特定 IRQL 下, 即可以该 IRQL 或更低 IRQL 产生中断。例如, 某个运行在 IRQL 8 下的 ISR 就不会受到 (同一颗 CPU 上) IRQL 为 7 或更低的代码干扰。尤其是任何用户模式代码均无法运行, 因为这些代码始终运行在 IRQL 0 下。这也意味着一般来说, 我们并不需要在高 IRQL 下运行, 只有在少数特殊场合 (本章下文将会介绍) 才有必要这样做, 但实际上此时依然需要常规的系统操作。

## 6.2.2 延迟过程调用

延迟过程调用（DPC）是一种对象，它封装了对 DPC\_LEVEL(2)这个 IRQL 下运行的函数的调用。DPC 主要用于中断的后处理，因为在 DIRQL 下运行会遮掩（进而拖延）等待获得服务的其他中断。典型的 ISR 会尽可能只处理最少量的工作，大部分工作只是读取设备状态，然后告诉设备停止发送中断信号，随后请求一个 DPC，借此将进一步地处理推迟至更低的 IRQL(2)。“延迟”这个词意味着 DPC 不会立即执行，并且也无法立即执行，因为当前 IRQL 高于 2。然而当 ISR 返回时，如果没有等待获得服务而尚未处理的中断，CPU 的 IRQL 将降低至 2，随后会开始执行积累的 DPC（但此时也可能只有一个 DPC）。图 6-5 展示了一个简化后的范例，该范例描述了当代码通常在某颗 CPU 上以 IRQL 0 运行时出现来自硬件设备的中断（从本质来说这些中断都是异步的，意味着它们随时可能抵达）后所需要处理的一系列事件。

![](images/page_422_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  Input["(1) 用户/内核模式代码 (0)"] --> ISR1["(3) ISR 1 (5)"]
  Input --> ISR2["(5) ISR 2 (8)"]
  Input --> DPCQueue["DPC入队列 (6)"]
  ISR1 --> DPCQueue
  ISR2 --> DPCQueue
  DPCQueue --> DPCProcess["(9) DPC处理循环"]
  DPCProcess --> DPCQueueResult["DPC"]
  DPCQueueResult --> DPCResult["DPC"]
  DPCResult --> FinalResult["DPC"]
  FinalResult --> Output["(10)"]
  Output --> Input
```
</details>

图 6-5 中断和 DPC 处理范例

图 6-5 所示的一系列事件如下。

（1）当 CPU 处于 IRQL 0 时，正在执行某些用户模式或内核模式代码，系统中大部分时候均是如此。
(2) 一个 IRQL 为 5 的硬件中断抵达（还记得吗？设备 IRQL 的最小值为 3）。由于 5 大于 0（当前 IRQL），CPU 状态将被保存，随后其 IRQL 提高至 5，与该中断相关的 ISR 被调用。注意，这里并没有进行上下文切换，这里是同一个线程恰巧执行了 ISR 代码。（如果该线程位于用户模式，则要在中断抵达时切换至内核模式。）

（3）ISR 1 开始执行，而此时 CPU 的 IRQL 为 5。此时，任何 IRQL 为 5 或更低的中断均无法处理。
(4) 假设另一个 IRQL 为 8 的中断抵达, 又假设系统决定用同一颗 CPU 处理它。由于 8 大于 5, 代码会被再次中断, CPU 状态被保存, 其 IRQL 被提高至 8, CPU 跳转至 ISR 2。注意, 这里依然是同一个线程, 无须进行上下文切换, 因为如果 IRQL 为 2 或更高, 线程调度器将无法唤醒。
(5) ISR 2 开始执行。在执行完成前，ISR 2 需要在一个较低的 IRQL 下执行更多处理任务，这样才能为 IRQL 低于 8 的中断提供服务。
(6) 到最后, ISR 2 会插入一个 DPC, 并通过恰当的初始化使其指向驱动程序例程, 进而在调用 KeInsertQueueDpc 函数消除该中断之后可以继续进行后处理任务。(6.3 节将介绍后处理任务通常都包含什么。) 随后 ISR 返回, 并还原之前在进入 ISR 2 时保存的 CPU 状态。
(7) 至此，JROL 已降低至之前的级别 (5)，CPU 继续执行被中断之前正在执行的 ISR 1。
(8) 在 ISR 1 执行完毕前, 还将查询自己的 DPC 以便执行所需的后处理工作。这些 DPC 会被收集到一个 DPC 队列中, 但该队列还未被检查过。随后 ISR 返回, 并还原 ISR 1 开始执行之前保存的 CPU 状态。
(9) 至此, IRQL 会希望降低至开始处理所有中断之前的初始值 (0)。然而内核注意到还有等待处理的 DPC, 因此会将 IRQL 降低至第 2 级 (DPC\_LEVEL), 随后进入 DPC 处理环, 针对积累的 DPC 进行迭代处理并调用序列中的每个 DPC 例程。当 DPC 队列被清空后, DPC 的处理也将终止。
(10) 最后, IRQL 重新降低至 0 , 再次还原 CPU 的状态, 并恢复中断抵达之前一开始执行的用户或内核模式代码。此时同样需要注意, 上述所有工作都是由同一个线程 (无论具体是哪个线程) 处理的。这也就意味着 ISR 和 DPC 例程不依赖任何特定线程 (因此也就不依赖任何特定进程) 便可执行自己的代码。它可以是任何线程, 这样做的意义将在 6.3 节讨论。

上述描述较为简化。其中并未提到 DPC 的重要性、其他 CPU 可能会处理 DPC 以便更快速地处理完毕等情况。这些细节对本章的讨论并不重要，更详细的介绍请参阅卷 2 第 8 章。

## 6.3 设备驱动程序

为了与 I/O 管理器和其他 I/O 系统组件集成，设备驱动程序必须遵守与其要管理的设备类型及自己在管理设备中所扮演角色相匹配的实施指南。本节介绍 Windows 可支持的设备驱动程序类型，以及设备驱动程序的内部结构。

![](images/page_423_image_14.webp)

注意 大部分内核模式设备驱动程序是使用 C 语言编写的。从 Windows Driver Kit 8.0 开始，我们也可以安全地使用 C++ 来编写驱动程序，因为新编译器已经可以支持内核模式的 C++。但强烈建议不要使用汇编语言，这种方式过于复杂，并可能导致所编写的驱动程序难以移植到 Windows 所支持的不同硬件体系结构（x86、x64 和 ARM）。

## 6.3.1 设备驱动程序的类型

Windows 支持多种类型的设备驱动程序与编程环境。即使是特定类型的设备驱动程序，根据驱动程序所适用的具体设备类型，编程环境也可能各异。

对于驱动程序来说，最广泛的分类方式就是用户模式或内核模式驱动程序。Windows 可支持多种类型的用户模式驱动程序。

（1）Windows 子系统打印机驱动程序。可将设备独立的图形请求转换为打印机的相关命令。随后这些命令通常会被转发至内核模式的端口驱动程序，例如通用串行总线（Universal Serial Bus，USB）打印机端口驱动程序（Usbprint.sys）。
（2）用户模式驱动程序框架（UMDF）驱动程序。运行在用户模式下的硬件设备驱动程序。它们可通过高级本地过程调用（ALPC）与内核模式 UMDF 支持库通信。详细介绍参见 6.8.2 节。

本章将主要关注内核模式设备驱动程序。内核模式驱动程序有多种类型，但主要可分为下列几种基本类别。

（1）文件系统驱动程序。可接收到文件的 I/O 请求，随后通过自己发出的更明确的请求作用于大容量存储或网络设备驱动程序，借此满足文件 I/O 请求。
（2）即插即用驱动程序。可与硬件配合工作，并可与 Windows 电源管理器和 PnP 管理器集成。例如大容量存储设备、视频适配器、输入设备以及网络适配器的驱动程序。
（3）非即插即用驱动程序。包括内核扩展，是指能够扩展系统功能的驱动程序或模块。此类驱动程序通常并不与 PnP 管理器或电源管理器集成，因为通常它们并不管理任何真正的硬件设备。例如网络 API 和网络协议驱动程序皆属此类。Sysinternals 的 Process Monitor 工具也包含驱动程序，并且也是一种非即插即用驱动程序。

除了上述分类，内核模式驱动程序还可以根据所遵循的驱动程序模型，以及自己在服务设备请求过程中扮演的角色进一步划分为不同类别。

## 1. WDM 驱动程序

WDM 驱动程序是指遵循 Windows 驱动程序模型（WDM）的驱动程序。WDM 包含对 Windows 电源管理、即插即用和 WMI 的支持，大部分即插即用驱动程序都符合 WDM 标准。WDM 驱动程序可分为如下 3 类。

（1）总线驱动程序。用于管理逻辑或物理总线，例如 PCMCIA、PCI、USB 和 IEEE 1394。总线驱动程序负责检测附加到自己所控制总线上的设备，并将这些情况通知 PnP 管理器，同时还负责管理总线的电源设置。此类驱动程序通常是由微软默认提供的。

（2）功能驱动程序。用于管理某一特定类型的设备。总线驱动程序可通过 PnP 管理器将设备呈现给功能驱动程序。功能驱动程序负责将设备的可操作接口导出给操作系统。一般来说，此类驱动程序最了解设备的操作。

（3）筛选器驱动程序。位于功能驱动程序之上（通常也叫作上层筛选器或功能筛选器），或总线驱动程序之上（通常也叫作下层筛选器或总线筛选器）的一个逻辑层，可以扩充或更改设备或其他驱动程序的行为。例如，键盘按键记录工具就可以在键盘功能驱动程序之上，通过键盘筛选器驱动程序的方式实现。

图 6-6 显示了一个包含总线驱动程序的 WDM 设备节点（也叫作 Devnode），其中包括创建了物理设备对象（Physical Device Object，PDO）的总线驱动程序、下层筛选器、创建了功能设备对象（Functional Device Object，FDO）的功能驱动程序，以及上层筛选器。其中仅 PDO 和 FDO 层是必需的，各种筛选器可以存在，也可以不存在。

在 WDM 中，并不会让一个驱动程序负责控制特定设备的所有方面。总线驱动程序负责检测总线成员关系的变化（设备的添加和移除），并协助 PnP 管理器枚举总线上的所有设备，访问与总线有关的配置注册表，并且在某些情况下还需要负责控制总线上设备的电源使用。功能驱动程序通常是唯一需要访问设备硬件的驱动程序。这些驱动程序相互配合的具体方式参见 6.6 节。

![](images/page_425_image_4.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  Input["TRP"] --> Process["Process"]
  Process --> FDO1["FIDO"]
  Process --> FIDO2["FIDO"]
  Process --> FIDO3["FIDO"]
  Process --> FDO4["FDO"]
  Process --> FIDO5["FIDO"]
  Process --> FIDO6["FIDO"]
  Process --> PDO["PDO"]
  
  subgraph Driver_Flow ["Driver Function"]
    direction TB
    FDO1["上层筛选器驱动程序3"]
    FIDO2["上层筛选器驱动程序2"]
    FIDO3["上层筛选器驱动程序1"]
    FDO4["功能驱动程序"]
    FIDO5["下层筛选器驱动程序2"]
    FIDO6["下层筛选器驱动程序1"]
    PDO["总线驱动程序"]
  end
```
</details>

## 2. 分层式驱动程序

图 6-6 WDM 设备节点（Devnode）

对特定硬件提供的支持通常会由多个不同驱动程序负责，每个驱动程序提供了让设备正常工作所需的部分功能。除了 WDM 总线驱动程序、功能驱动程序以及筛选器驱动程序，对硬件的支持可能还会拆分到如下几个组件中。

(1) 类 (class) 驱动程序。实现特定类型设备（例如磁盘、键盘、CD-ROM 等）的 I/O 请求处理。这些硬件的接口已经实现了标准化，因此不同制造商多种型号的设备均可使用同一个驱动程序。
(2) 小型类 (miniclass) 驱动程序。实现由供应商定义的特定类型设备的 I/O 请求处理。例如, 虽然微软已经编写了标准化的电池类驱动程序, 但不间断电源 (Uninterruptible Power Supply, UPS) 和笔记本电脑电池都有特定的接口, 不同制造商的产品有较大差异, 因此需要由制造商提供小型类驱动程序。小型类驱动程序本质上是内核模式的 DLL, 不直接执行 IRP 处理。实际上是由类驱动程序调用它们, 而它们也可以从类驱动程序导入所需功能。
（3）端口（port）驱动程序。实现特定类型 I/O 端口（例如 SATA）的 I/O 请求处理，并且会实现为内核模式的函数库，而非实际的设备驱动程序。端口驱动程序几乎总是由微软编写，因为其接口通常已经标准化，因而不同供应商可以共用同一个端口驱动程序。然而某些情况下，第三方可能需要为特定硬件编写自己的端口驱动程序。某些情况下，I/O 端口这个概念通过扩展还可以涵盖逻辑端口，例如网络驱动程序接口规范（Network Driver Interface Specification，NDIS）就是网络的“端口”驱动程序。

（4）小型端口（miniport）驱动程序。可将针对某种端口类型的通用 I/O 请求映射至特定适配器类型（例如网络适配器）。小型端口驱动程序是真正的设备驱动程序，可导入端口驱动程序提供的函数。小型端口驱动程序通常由第三方编写，可以向端口驱动程序提供接口。与小型类驱动程序类似，小型端口驱动程序也是内核模式的 DLL，不直接执行 IRP 处理。

图 6-7 显示了一个出于说明目的简化的范例，可以帮助大家从较高层面理解设备驱动程序和驱动程序分层机制的工作方式。可以看到，文件系统驱动程序接受了向特定文件中某一特定位置写入数据的请求，它将请求转换为向磁盘上特定（逻辑）位置写入特定字节数的写操作请求，随后（通过 I/O 管理器）将该请求传递至简单的磁盘驱动程序。最后，磁盘驱动程序将请求转换为磁盘上的物理位置，并与磁盘通信以写入数据。

![](images/page_426_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["应用程序/服务"] --> B["(1) NtWriteFile"]
  C["用户模式"] --> D["(2) 将数据写入文件内指定的偏移量处"]
  E["内核模式"] --> F["I/O管理器"]
  G["文件系统驱动程序"] --> F
  H["将文件相关字节偏移量转换为卷相关\n(3) 的字节偏移量，并（通过I/O管理器）调用下一个驱动程序"] -.-> F
  I["调用驱动程序将数据写入卷相关的\n字节偏移量处"] --> J["磁盘驱动程序"]
  K["将卷相关的字节偏移量转换为磁盘\n相关的字节偏移量，并写入数据"] -.-> J
  L["磁盘驱动程序"] --> M["(5) 将卷相关的字节偏移量转换为磁盘\n相关的字节偏移量，并写入数据"]
```
</details>

图 6-7 文件系统驱动程序和磁盘驱动程序分层

图6-7显示了分为两层的驱动程序之间的分工。I/O管理器收到一个相对于特定文件开始位置的写请求，并将该请求传递至文件系统驱动程序，由后者将其从相对于文件的写操作转换为开始位置（磁盘上的扇区边界）和要写入的字节数。文件系统驱动程序会调用I/O管理器将请求传递给磁盘驱动程序，并由后者将其转换为物理磁盘位置并传输数据。

所有驱动程序（无论是设备驱动程序还是文件系统驱动程序）都向操作系统呈现出相同框架，因此其他驱动程序可以很容易地插入这个层次结构中，而无须调整现有驱动程序或 I/O 系统。例如，多块磁盘可通过添加一个驱动程序而对外表现为一块非常大的磁盘。这种逻辑卷管理器驱动程序介于文件系统和磁盘驱动程序之间，这种概念对应的简化架构示意图如图 6-8 所示。（有关实际的存储驱动程序栈示意图及卷管理器驱动程序详情，请参阅卷 2 第 12 章。）

![](images/page_426_image_7.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["应用程序/服务"] --> B["(1) NtWriteFile"]
  C["用户模式"] --> D["内核模式"]
  B --> E["(2) 将数据写入文件内指定的偏移量处"]
  D --> E
  E --> F["文件系统驱动程序"]
  F --> G["将文件相关字节偏移量转换为卷\n(3) 相关的字节偏移量，并（通过I/O管理器）调用下一个驱动程序"]
  E --> H["(4) 调用驱动程序将数据写入卷相关的字节偏移量处"]
  H --> I["卷管理器驱动程序"]
  I --> J["(5) 数字和偏移量转换为\n(5) 数字和偏移量，并（通过I/O管理器）调用下一个驱动程序"]
  J --> K["调用下一个驱动程序，将数据写入磁盘3，并写入磁盘相关的字节偏移量处"]
  K --> L["磁盘驱动程序"]
  L --> M["(6) 调用下一个驱动程序，将数据写入磁盘3，并写入磁盘相关的字节偏移量处"]
  L --> N["(7) 将磁盘相关字节偏移量转换为磁盘\n3上的物理位置并传输数据"]
```
</details>

图 6-8 添加一个分层式驱动程序

## 实验:查看已加载驱动程序列表

我们可以通过开始菜单打开运行对话框，并运行 Msinfo32.exe 查看已注册驱动程序列表。在 Software Environment 下选择 System Drivers 即可查看系统中配置的驱动程序列表。已加载驱动程序会在 Started 一列中显示 Yes，如图 6-9 所示。

![](images/page_427_image_4.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Hardware Resources"] --> B["Components"]
  C["Software Environment"] --> D["Environment Variables"]
  E["Print Jobs"] --> F["Network Connections"]
  G["Running Tasks"] --> H["Loaded Modules"]
  I["Services"] --> J["Program Groups"]
  K["Startup Programs"] --> L["OLE Registration"]
  M["Windows Error Reporting"] --> N["Find what:"]
  B -.-> O["Search selected category only"]
  F -.-> P["Search category names only"]
  D -.-> Q["Name"]
  E -.-> R["Description"]
  F -.-> S["File"]
  G -.-> T["Type"]
  I -.-> U["Started"]
  V["Start Mode"]
  W["State"]
  X["Stat"]
```
</details>

图 6-9 已加载驱动程序会在 Started 一列中显示 Yes

该驱动程序列表来自注册表 HKLM\System\CurrentControlSet\Services 键。这个键是驱动程序和服务共用的，均可由服务控制管理器（SCM）启动。对于每个子键，区分它具体是驱动程序还是服务的方法是查看 Type 值。较小的值（1、2、4、8）代表驱动程序，16（0x10）和 32（0x20）代表 Windows 服务。Services 子键的相关内容见卷 2 第 9 章。

还可以使用 Process Explorer 查看已加载内核模式驱动程序列表。运行 Process Explorer，选择 System 进程，随后从 View 菜单的 Lower Pane View 菜单项中选择 DLLs，如图 6-10 所示。

![](images/page_427_image_8.webp)

<details>
<summary>text_image</summary>

Process
Name	Description	Company Name	Path	Version	Base
ACPI.sys	ACPI Driver for NT	Microsoft Corporation	C:\WINDOWS\System32\drivers\ACPI.sys	6.3.14531.1000	ExFFFFF80476930000
acpiexc.sys	ACPIEx Driver	Microsoft Corporation	C:\WINDOWS\System32\Drivers\acpiexc.sys	6.3.14931.1000	ExFFFFF80476520000
afd.sys	Anciliary Function Driver for WinSo...	Microsoft Corporation	C:\WINDOWS\system32\drivers\vid.sys	6.3.14931.1000	ExFFFFF80478400000
ahcache.sys.Application Compatibility Cache	Microsoft Corporation	C:\WINDOWS\System32\DRIVERS\ahcache.sys	6.3.14931.1000	ExFFFFF804786D0000
BasicDisplay.sys	Microsoft Basic Display Driver	Microsoft Corporation	C:\WINDOWS\System32\drivers\BasicDisplay.sys	6.3.14931.1000	ExFFFFF80477920000
BasicRender.sys	Microsoft Basic Render Driver	Microsoft Corporation	C:\WINDOWS\System32\drivers\BasicRender.sys	6.3.14931.1000	ExFFFFF80479510000
BATTC SYS	Battery Class Driver	Microsoft Corporation	C:\WINDOWS\System32\drivers\BATTC.SYS	6.3.14931.1000	ExFFFFF8047AEED000
bcbtune.sys	Broadcom Bluetooth Firmware Do...	Broadcom Corporation	C:\WINDOWS\system32\drivers\bcbtune.sys	12.0.1.410	ExFFFFF8047B9C0000
bonnwFGs.sys	Broadcom 902.11 Network Adapter...	Broadcom Corporation	C:\WINDOWS\system32\DRIVERS\bonnwFGs.sys	6.30.229.255	ExFFFFF8047A770000
Beep SYS	BEEP Driver	Microsoft Corporation	C:\WINDOWS\System32\Drive\Beep.SYS	6.3.14931.1000	ExFFFFF8047751000
BOCTVID.dll	BGA Boot Driver	Microsoft Corporation	C:\WINDOWS\system32\BOOTVID.dll	6.3.14931.1000	ExFFFFF804767E0000
bowser.sys	NT Lan Manager Datagram Receiver...	Microsoft Corporation	C:\WINDOWS\System32\DRIVERS\bowser.sys	6.3.14931.1000	ExFFFFF80479185000
bridge.sys	MAC Bridge Driver	Microsoft Corporation	C:\WINDOWS\System32\drivers\bridge.sys	6.3.14931.1000	ExFFFFF80476B96000
bfpport.sys	Bluetooth Bus Driver	Microsoft Corporation	C:\WINDOWS\System32\DRIVERS\bfpport.sys	6.3.14931.1000	ExFFFFF8047B7F20000
BTHUSB.sys	Bluetooth Harbor Driver	Microsoft Corporation	C:\WINDOWS\System32\DRIVERS\BTHUSB.sys	6.3.14931.1000	ExFFFFF8047B380000
cdd.dll	Canonical Display Driver	Microsoft Corporation	C:\WINDOWS\System32\cdd.dll	6.3.14931.1000	ExFFFFEC4404150000
cdrom.sys	SCSI CD-ROM Driver	Microsoft Corporation	C:\WINDOWS\System32\drivers\cdrom.sys	6.3.14931.1000	ExFFFFF80477850000
CEA.exe	Fund Accession (Xcel Hnd)	Microsoft Corporation	C:\WINDOWS\System32\drivenxCEA.exe	6.3.14931.1000	ExFFFFF80476418999
CPU Usage: 6.32% Commit Charge: 26.81% Processes: 115 Physical Usage: 25.28%
</details>

图 6-10 使用 Process Explorer 查看已加载内核模式驱动程序列表

Process Explorer 会列出已加载的驱动程序，以及其名称、版本信息（包括公司和描述）和加载地址（假设已配置了让 Process Explorer 显示对应的列）。

最后，如果要使用内核模式调试器调查崩溃转储（或进行实时调试），可使用内核模式调试器的 lm kv 命令查看类似信息。

```yaml
kd> lm kv
start     end         module name
80626000 80631000   kdcom          (deferred)
    Image path: kdcom.dll
    Image name: kdcom.dll
    Browse all global symbols functions data
    Timestamp:           Sat Jul 16 04:27:27 2016 (57898D7F)
    CheckSum:            0000821A
    ImageSize:            0000B000
    Translations:       0000.04b0 0000.04e4 0409.04b0 0409.04e4
81009000 81632000   nt        (pdb symbols)      e:\symbols\ntkrpamp.
pdb\A54DF85668E54895982F873F58C984591\ntkrpamp.pdb
    Loaded symbol image file: ntkrpamp.exe
    Image path: ntkrpamp.exe
    Image name: ntkrpamp.exe
    Browse all global symbols functions data
    Timestamp:           Wed Sep 07 07:35:39 2016 (57CF991B)
    CheckSum:            005C6B08
    ImageSize:            00629000
    Translations:       0000.04b0 0000.04e4 0409.04b0 0409.04e4
81632000 81693000   hal        (deferred)
    Image path: halmacpi.dll
    Image name: halmacpi.dll
    Browse all global symbols functions data
    Timestamp:           Sat Jul 16 04:27:33 2016 (57898D85)
    CheckSum:            00061469
    ImageSize:            00061000
    Translations:       0000.04b0 0000.04e4 0409.04b0 0409.04e4
8a800000 8a84b000   FLTMGR     (deferred)
    Image path: \SystemRoot\System32\drivers\FLTMGR.SYS
    Image name: FLTMGR.SYS
    Browse all global symbols functions data
    Timestamp:           Sat Jul 16 04:27:37 2016 (57898D89)
    CheckSum:            00053B90
    ImageSize:            0004B000
    Translations:       0000.04b0 0000.04e4 0409.04b0 0409.04e4
```

## 6.3.2 驱动程序的结构

I/O 系统驱动了设备驱动程序的执行。设备驱动程序包含的一系列例程可在 I/O 请求处理的不同阶段进行调用。图 6-11 显示了主要的设备驱动程序例程，其具体描述见下文。

![](images/page_428_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["I/O系统"] --> B["初始化例程"]
  A --> C["添加设备例程"]
  A --> D["分发例程"]
  A --> E["启动I/O例程"]
  A --> F["DPC例程"]
  A --> G["ISR"]
```
</details>

图 6-11 主要的设备驱动程序例程

(1) 一个初始化例程 I/O。管理器会执行驱动程序的初始化例程，在将驱动程序载入操作系统时，该例程会被 WDK 设置为 GSDriverEntry。GSDriverEntry 会初始化编译器为防止栈溢出错误而设置的保护机制（也叫作 Cookie），随后调用 DriverEntry。该例程必须由驱动程序的编写者实现。该例程可填充某些系统数据结构，借此向 I/O 管理器注册驱动程序的其他例程，并执行必要的全局驱动程序初始化工作。

(2) 一个添加设备例程。支持即插即用的驱动程序需要实现添加设备例程。在检测到该驱动程序负责的设备后，PnP 管理器会通过该例程向驱动程序发送通知。在这个例程中，驱动程序通常会创建用于代表该设备的设备对象。

（3）一系列分发例程。分发例程是设备驱动程序提供的主要入口点，例如打开、关闭、读取、写入以及即插即用。当调用此类例程执行 I/O 操作时，I/O 管理器会生成一个 IRP 并通过驱动程序的某个分发例程来调用驱动程序。

(4) 一个启动 I/O 例程。驱动程序可以使用启动 I/O 例程向设备（从设备）发起数据传输。只有需要依赖 I/O 管理器将传入的 I/O 请求加入队列的驱动程序才需要定义该例程。通过确保驱动程序一次只处理一个 IRP，I/O 管理器会对驱动程序的 IRP 进行连续化。驱动程序可以并发处理多个 IRP，但大部分设备通常都会需要连续化，因为它们无法并发处理多个 I/O 请求。

（5）一个中断服务例程（ISR）。当一个设备中断时，内核的中断调度程序会将控制权传递给例程。在 Windows 的 I/O 模型中，ISR 运行在设备中断请求级别（DIRQL）上，因此为避免阻塞更低 IRQL 的中断，它们只需要执行尽可能少的工作。ISR 通常会对 DPC 进行排队，由运行在更低 IRQL（DPC/Dispatch 级别）上的 DPC 执行中断处理过程的后续工作。只有中断驱动的设备驱动程序具备 ISR，例如文件系统驱动程序就没有 ISR。

（6）一个中断服务 DPC 例程。在执行 ISR 后，将由 DPC 例程执行与设备中断处理有关的大部分工作。DPC 例程在 IRQL 2 下执行，这是较高的 DIRQL 和较低的 Passive 级别（0）之间的一种“妥协”。典型的 DPC 例程负责发起 I/O 完成操作并启动设备上下一个正在排队的 I/O 操作。

虽然下列例程并未展示在图 6-11 中, 但很多类型的设备驱动程序中都有它们的身影。

(1) 一个或多个 I/O 完成例程。分层式驱动程序可能包含 I/O 完成例程，该例程会在低层驱动程序完成 IRP 的处理工作后发出通知。例如，I/O 管理器会在设备驱动程序完成向文件或从文件传输数据的操作后，调用文件系统驱动程序的 I/O 完成例程。该完成例程会通知文件系统驱动程序操作成功、失败或被取消，随后可让文件系统驱动程序执行清理操作。

(2) 一个取消 I/O 例程。如果某个 I/O 操作可以被取消, 驱动程序即可定义一个或多个取消 I/O。当驱动程序收到某个 I/O 请求的 IRP, 并且该请求可以取消时, 便会向该 IRP 分配取消例程。随着 IRP 经历处理过程的不同阶段, 该例程可以更改, 如果当前操作已经无法取消, 该例程还可以彻底移除。如果发出 I/O 请求的线程在请求完成之前就已经退出, 或者操作被取消 (例如使用 Windows 的 CancelIo 或 CancelIoEx 函数), I/O 管理器会执行 IRP 的取消例程 (前提是已经分配了取消例程)。取消例程负责执行各种必要的步骤, 借此释放该 IRP 在处理过程中已经获得的各种资源, 并使用 “已取消” 的状态来完成该 IRP。

(3) 快速分发例程。使用缓存管理器的驱动程序（例如文件系统驱动程序）通常会提供此类例程，借此内核在访问驱动程序时即可绕过典型的 I/O 处理。（有关缓存管理器的内容见卷 2 第 14 章。）例如，诸如读取或写入等操作可以直接访问缓存的数据，而非通过 I/O 管理器的常规路径产生不连续的多个 I/O 操作，借此即可加快操作速度。快速分发例程还可用于从内存管理器和缓存管理器到文件系统驱动程序的回调机制。例如在创建内存节时，内存管理器可以回调文件系统驱动程序，并以独占的方式获得文件。

（4）一个卸载例程。卸载例程可以释放驱动程序正在使用的任何系统资源，随后 I/O 管理器即可从内存中移除驱动程序。任何在初始化例程（DriverEntry）中获得的资源通常都可在卸载例程中释放。如果驱动程序支持，即可在系统运行过程中随时加载或卸载，但卸载例程只有在到设备的所有文件句柄都关闭后才能调用。

(5) 一个系统关机通知例程。该例程可以让驱动程序在系统关机时进行清理。

（6）错误记录例程。如果出现非预期错误（例如磁盘出现坏块），驱动程序的错误记录例程会注意到这种情况，并通知 I/O 管理器。随后 I/O 管理器会将相关信息写入错误日志文件。

## 6.3.3 驱动程序对象和设备对象

当线程打开到文件对象的句柄（见 6.4 节）后，I/O 管理器必须通过文件对象的名称决定自己需要调用哪个驱动程序来处理该请求。此外，当线程下次使用相同文件句柄时，I/O 管理器必须能够定位此信息。为此需要用到下列系统对象。

（1）驱动程序对象。代表系统中一个单独的驱动程序（DRIVER\_OBJECT 结构）。I/O 管理器会通过驱动程序对象获取每个驱动程序的分发例程（入口点）的地址。
(2) 设备对象。代表系统中的物理或逻辑设备, 描述了其特征 (DEVICE\_OBJECT 结构), 例如需要的缓冲区对齐特性和用于保存传入的 IRP 所需的设备队列位置。设备对象是所有 I/O 操作的目标, 因为该对象是句柄的通信目标。

当驱动程序被载入系统时，I/O 管理器会创建一个驱动程序对象。随后会调用驱动程序的初始化例程（DriverEntry），借助该例程用驱动程序的入口点填充对象属性。

驱动程序被成功加载后，会创建代表逻辑或物理设备的设备对象，甚至可以创建指向设备的逻辑接口或端点，为此需要调用 IoCreateDevice 或 IoCreateDeviceSecure。然而大部分即插即用驱动程序是在接到 PnP 管理器的通知，得知出现了自己所管理的设备后，通过自己的添加设备例程创建设备对象的。非即插即用驱动程序通常会在 I/O 管理器调用自己的初始化例程之后创建设备对象。当驱动程序的最后一个设备对象被删除，并且不存在任何指向设备的引用时，I/O 管理器会卸载该驱动程序。

驱动程序对象及其设备对象之间的关系如图 6-12 所示。

![](images/page_430_image_14.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["DRIVER_OBJECT"] --> B["DeviceObject"]
  B --> C["设备对象"]
  C --> D["DeviceObject"]
  C --> E["Device对象"]
  D --> F["Device Extension Specifics"]
  E --> G["DeviceExtension"]
  F --> H["DeviceObject"]
  G --> I["DeviceObject"]
  H --> J["DeviceObject"]
  I --> K["DeviceObject"]
  L["DeviceObject"] -.-> M["驱动程序对象"]
  N["DeviceObject"] -.-> M
  O["DeviceObject"] -.-> P["设备对象"]
  Q["DeviceObject"] -.-> R["设备对象"]
  S["DeviceObject"] -.-> T["DeviceObject"]
  U["DeviceObject"] -.-> V["DeviceObject"]
  W["DeviceObject"] -.-> X["DeviceObject"]
  Y["DeviceObject"] -.-> Z["DeviceObject"]
  AA["DeviceObject"] -.-> AB["Device对象"]
  AC["DeviceObject"] -.-> AD["Device对象"]
  AE["DeviceObject"] -.-> AF["Device对象"]
  AG["DeviceObject"] -.-> AH["Device对象"]
  AI["DeviceObject"] -.-> AJ["Device对象"]
  AK["DeviceObject"] -.-> AL["Device对象"]
  AM["DeviceObject"] -.-> AN["Device对象"]
  AO["DeviceObject"] -.-> AP["Device对象"]
  AQ["DeviceObject"] -.-> AR["Device对象"]
  AS["DeviceObject"] -.-> AT["Device对象"]
  AU["DeviceObject"] -.-> AV["Device对象"]
  AW["DeviceObject"] -.-> AX["Device对象"]
  A --> B
  B --> C
  C --> D
  D --> E
  E --> F
  F --> G
  G --> H
  H --> I
  I --> J
  J --> K
  K --> L
  L --> M
  M --> N
  N --> O
  O --> P
  P --> Q
  Q --> R
  R --> S
  S --> T
  T --> U
  U --> V
  V --> W
  W --> X
  X --> Y
  Y --> Z
  Z --> AA
  AA --> AB
  AB --> AC
  AC --> AD
  AD --> AE
  AE --> AF
  AF --> AG
  AG --> AH
  AH --> AI
  AI --> AJ
  AJ --> AK
  AK --> AL
  AL --> AM
  AM --> AN
  AN --> AO
  AO --> AP
  AP --> AQ
```
</details>

图 6-12 驱动程序对象及其设备对象之间的关系

驱动程序对象包含一个指针，指向了DeviceObject成员中的第一个设备对象。第二个设备对象会指向DEVICE\_OBJECT的NextDevice成员，直到最后一个设备对象指向NULL。每个设备对象还会指回自己的驱动程序对象以及DriverObject成员。图6-12中的所有箭头都是由设备创建函数（IoCreateDevice或IoCreateDeviceSecure）构建的。借助图中所示的DeviceExtension指针，驱动程序即可额外分配一块内存并将其附加到自己管理的每个设备对象。

![](images/page_431_image_3.webp)

注意 驱动程序对象和设备对象之间的差别很重要。驱动程序对象代表驱动程序的行为，而每个设备对象代表一个通信端点。例如，在包含4个串口的系统中，可能只有一个驱动程序对象（以及一个驱动程序二进制文件），但会有4个设备对象实例，每个实例对应一个串口，每个串口可在不影响其他串口的情况下打开。对于硬件设备，每个设备都代表一组不同的硬件资源，例如I/O端口、内存映射I/O以及中断线（interrupt line）。Windows是以设备为中心的，而非以驱动程序为中心。

当驱动程序创建了设备对象后，驱动程序即可随意为设备分配名称。这个名称使得设备对象能够被放置在对象管理器的命名空间中。驱动程序可以明确定义名称，或者让 I/O 管理器自动创建名称。按照惯例，设备对象会被放置在命名空间的\Device 目录下，应用程序无法使用 Windows API 访问该目录。

![](images/page_431_image_6.webp)

注意 一些驱动程序会将设备对象放置在\Device之外的其他目录中。例如 IDE 驱动程序会创建代表 IDE 端口和通道的设备对象，并将其放置在\Device\Ide 目录下。有关存储架构，包括存储驱动程序使用设备对象的具体方法的内容见卷 2 第 12 章。

如果驱动程序需要让应用程序能够打开设备对象, 则必须在\GLOBAL??目录下创建一个符号链接, 并将该符号链接指向\Device 目录下的设备对象名称。(可通过 IoCreateSymbolicLink 函数做到这一点。) 非即插即用驱动程序和文件系统驱动程序通常会使用众所周知的名称 (例如\Device\HarddiskVolume2) 创建符号链接。由于这些众所周知的名称无法适用于硬件可以动态地出现和消失的环境, 因此 PnP 驱动程序需要调用 IoRegisterDeviceInterface 函数, 并指定代表自己所暴露函数的全局标识符 (Globally Unique Identifier, GUID), 借此暴露一个或多个接口。GUID 是一种 128 位的值, 可使用诸如 uuidgen 和 guidgen 等工具生成, 这些工具都包含在 WDK 和 Windows SDK 中。考虑到 128 位值的范围巨大 (并且生成这些值使用了特殊的公式), 在统计学上几乎可以确保所生成的每个 GUID 永远都是全局唯一的。

IoRegisterDeviceInterface 生成了与设备实例相关联的符号链接。然而在 I/O 管理器实际创建符号链接前，驱动程序必须调用 IoSetDeviceInterfaceState 启用设备接口。驱动程序通常会在 PnP 管理器启动设备，向设备发送启动设备 IRP[此时发送的是 RP\_MJ\_PNP（主要函数代码）以及 IRP\_MN\_START\_DEVICE（次要函数代码）] 时执行该操作。6.4.2 节还将详细介绍 IRP。

如果应用程序想要打开设备对象，并且该设备对象的接口是由GUID代表的，此时可以调用用户空间中的即插即用安装函数（如 SetupDiEnumDeviceInterfaces）来枚举特定GUID上出现的接口，并获取可用于打开设备对象的符号链接名称。对于 SetupDiEnumDeviceInterfaces 报告的每个设备，应用程序会执行 SetupDiGetDeviceInterfaceDetail 以获得关于设备的额外信息，例如自动生成的名称。在从 SetupDiGetDeviceInterfaceDetail 获得了设备名称后，应用程序即可执行 Windows 的 CreateFile 或 CreateFile2 函数打开设备并获得句柄。

## 实验:查看设备对象

我们可以使用 Sysinternals 提供的 WinObj 工具，或使用内核模式调试器的!object 命令查看对象管理器命名空间\Device 下的设备名称。图 6-13 显示了一个由 I/O 管理器分配的符号链接，该链接指向\Device 中一个自动生成了名称的设备对象。

![](images/page_432_image_5.webp)

<details>
<summary>text_image</summary>

WinObj Systems
File View Help
ArcName
BaseNamedObjects
Callback
Device
Driver
FileSystem
GLOBAL??
KernelObjects
KnownDills
KnownDills32
NLS
ObjectTypes
RPC Control
Security
Sessions
Windows
Name
VDRVROOT
UVMLiteController
USB=VID_6C87&PID_8000=5&1e5119ac&0&1={f18a0e88-c30c-11d0-8815-00e0c906be...
USB=VID_6C87&PID_8000=5&392df00b&0&1={f18a0e88-c30c-11d0-8815-00e0c906be...
USB=VID_127C&PID_0524=2,3,0={a5dcbf10-6530-11d2-901f-00c04fb851ed}
USB=VID_13D3&PID_3411=240A54B582CC={a5dcbf10-6520-11d2-901f-00c04fb951ed}
USB=VID_13D3&PID_3411=240A54B582CC={923B3b0e-90e-4ac9-8d44-8c2d0d0ebda2}
USB=VID_0C45&PID_64DD8MI_00=7&3af82b4&0&0000={e5323777-f976-4F5b-9b55...
USB=VID_0C45&PID_64DD8MI_00=7&3af82b4&0&0000={f694cd05-93ef-11d0-a3cc...
USB=VID_0C45&PID_64DD8MI_00=7&3af82b4&0&0000={65e8773d-8f56-11d0-a3b9...
USB=VID_0C45&PID_64DD8MI_00=7&3af82b4&0&0000={a5dcbf10-6530-11d2-901f-00c04fb951...
USB=VID_045E8&PID_00CB=5&2f2f3b60&0&1={a5dcbf10-6530-11d2-901f-00c04fb951...
USB=ROOT_HUB30=4&1d7a8555&0&0={f18a0e88-c30c-11d0-8815-00a0c906bed8}
USB=ROOT_HUB20=4&3fb2e2&0={f18a0e88-c30c-11d0-8815-00a0c906bed8}
USB=ROOT_HUB20=4&36cdffa3&0={f18a0e88-c30c-11d0-8815-00a0c906bed8}
UNC
UMDFCtdDev-e6532601-81a3-11e6-ac92-f01faffa75d
Type
SymbolicLink
SymbolicLink
SymbolicLink
SymbolicLink
SymbolicLink
SymbolicLink
SymbolicLink
SymbolicLink
SymbolicLink
SymbolicLink
SymbolicLink
SymbolicLink
Device\UBPDO-3
Device\UBPDO-4
Device\UBPDO-8
Device\UBPDO-7
Device\UBPDO-7
Device\0000056
Device\0000056
Device\UBPDO-6
Device\UBPDO-5
Device\UBPDO-0
Device\UBPDO-2
Device\UBPDO-1
Device\Mup
Device\UMDFCtdDev-e65326
</details>

图 6-13 一个由 I/O 管理器分配的符号链接

如果在内核模式调试器中运行!object 命令并指定\Device 目录，可以看到类似下列输出结果。

```txt
1: kd> !object \device
Object: 8200c530 Type: (8542b188) Directory
ObjectHeader: 8200c518 (new version)
HandleCount: 0 PointerCount: 231
Directory Object: 82007d20 Name: Device

Hash Address Type Name
----- ------ ---- ---- ----
00 d024a448 Device NisDrv
959afc08 Device SrvNet
958beef0 Device WUDFLpcDevice
854c69b8 Device FakeVid1
8befec98 Device RdpBus
88f7c338 Device Beep
89d64500 Device Ndis
8a24e250 SymbolicLink ScsiPort2
89d6c580 Device KsecDD
89c15810 Device 00000025
89c17408 Device 00000019
01 854c6898 Device FakeVid2
88f98a70 Device Netbios
8a48c6a8 Device NameResTrk
89c2fe88 Device 00000026
02 854c6778 Device FakeVid3
8548fee0 Device 00000034
8a214b78 SymbolicLink Ip
89c31038 Device 00000027
03 9c205c40 Device 00000041
```

```txt
854c6658 Device
854dd9d8 Device
8d143488 Device
8a541030 Device
89c323c8 Device
8554fb50 Device
04 958bb040 Device
97ad9fe0 SymbolicLink
854f0090 Device
854c6538 Device
8bf14e98 Device
8bf2fe20 Device
89c332a0 Device
89c05030 Device
89c3a1a8 Device
```

...

在输入!object 命令并指定对象管理器目录对象后，内核模式调试器会根据对象管理器的内部组织方式转储目录内容。为了快速查找，目录会根据对象名称的散列值，将对象存储在一个散列表中，因此输出结果会显示目录散列表中每个桶所存储的对象。

设备对象指回到自己的驱动程序对象，借此 I/O 管理器可以知道在收到 I/O 请求后需要调用哪个驱动程序例程，如图 6-12 所示。I/O 管理器会使用设备对象查找驱动程序对象，而这个驱动程序对象代表了为该设备提供服务的驱动程序。随后 I/O 管理器会利用原始请求中提供的函数代码索引到驱动程序对象中。每个函数代码对应一个驱动程序入口点（也叫作分发例程）。

一个驱动程序对象通常有多个相关联的设备对象。在从系统中卸载驱动程序时，I/O 管理器会使用设备对象队列来判断本次移除的驱动程序会影响到哪些设备。

## 实验:显示驱动程序对象和设备对象

我们可以分别使用内核模式调试器的!drvobj 和!devobj 命令显示驱动程序对象和设备对象。在下列范例中，我们查看了键盘类驱动程序的驱动程序对象，以及它的一个设备对象。

```txt
1: kd> !drvobj kbdclass
Driver object (8a557520) is for:
  \Driver\kbdclass
Driver Extension List: (id , addr)

Device Object list:
9f509648 8bf2fe20 8a541030
1: kd> !devobj 9f509648
Device object (9f509648) is for:
  KeyboardClass2 \Driver\kbdclass DriverObject 8a557520
Current Irp 00000000 RefCount 0 Type 0000000b Flags 00002044
Dacl 82090960 DevExt 9f509700 DevObjExt 9f5097f0
ExtensionFlags (0x00000c00) DOE_SESSION_DEVICE, DOE_DEFAULT_SD_PRESENT
Characteristics (0x00000100) FILE_DEVICE_SECURE_OPEN
AttachedTo (Lower) 9f509848 \Driver\terminpt
Device queue is not busy.
```

注意，!devobj 命令还会显示所要查看的对象之下的任何设备对象的地址和名称(AttachedTo 行)。此外还可以显示所指定的对象之上的设备对象（AttachedDevice 行），但本例中并未显示该信息。

!drvobj 命令可以通过可选参数显示更多信息。下列范例包含了所能显示的全部信息。

```txt
1: kd> !drvobj kbdclass 7
Driver object (8a557520) is for:
\Driver\kbdclass
Driver Extension List: (id , addr)
```

```txt
Device Object list:
9f509648 8bf2fe20 8a541030
```

```txt
DriverEntry: 8c30a010 kbdclass!GsDriverEntry
DriverStartIo: 00000000
DriverUnload: 00000000
AddDevice: 8c307250 kbdclass!KeyboardAddDevice
```

```txt
Dispatch routines:
[00] IRP_MJ_CREATE          8c301d80     kbdclass!KeyboardClassCreate
[01] IRP_MJ_CREATE_NAMED_PIPE      81142342     nt!IopInvalidDeviceRequest
[02] IRP_MJ_CLOSE            8c301c90     kbdclass!KeyboardClassClose
[03] IRP_MJ_READ            8c302150     kbdclass!KeyboardClassRead
[04] IRP_MJ_WRITE            81142342     nt!IopInvalidDeviceRequest
[05] IRP_MJ_QUERY_INFORMATION      81142342     nt!IopInvalidDeviceRequest
[06] IRP_MJ_SET_INFORMATION      81142342     nt!IopInvalidDeviceRequest
[07] IRP_MJ_QUERY_EA            81142342     nt!IopInvalidDeviceRequest
[08] IRP_MJ_SET_EA            81142342     nt!IopInvalidDeviceRequest
[09] IRP_MJ_FLUSH_BUFFERS       8c303678     kbdclass!KeyboardClassFlush
[0a] IRP_MJ_QUERY_VOLUME_INFORMATION   81142342     nt!IopInvalidDeviceRequest
[0b] IRP_MJ_SET_VOLUME_INFORMATION    81142342     nt!IopInvalidDeviceRequest
[0c] IRP_MJ_DIRECTORY_CONTROL      81142342     nt!IopInvalidDeviceRequest
[0d] IRP_MJ_FILE_SYSTEM_CONTROL      81142342     nt!IopInvalidDeviceRequest
[0e] IRP_MJ_DEVICE_CONTROL        8c3076d0     kbdclass!KeyboardClassDevice
Control
[0f] IRP_MJ_INTERNAL_DEVICE_CONTROL    8c307ff0     kbdclass!KeyboardClassPass
Through
[10] IRP_MJ_SHUTDOWN           81142342     nt!IopInvalidDeviceRequest
[11] IRP_MJ_LOCK_CONTROL        81142342     nt!IopInvalidDeviceRequest
[12] IRP_MJ_CLEANUP            8c302260     kbdclass!KeyboardClassCleanup
[13] IRP_MJ_CREATE_MAILSLOT      81142342     nt!IopInvalidDeviceRequest
[14] IRP_MJ_QUERY_SECURITY          81142342     nt!IopInvalidDeviceRequest
[15] IRP_MJ_SET_SECURITY          81142342     nt!IopInvalidDeviceRequest
[16] IRP_MJ_POWER                8c301440     kbdclass!KeyboardClassPower
[17] IRP_MJ_SYSTEM_CONTROL        8c307f40     kbdclass!KeyboardClassSystem
Control
[18] IRP_MJ_DEVICE_CHANGE          81142342     nt!IopInvalidDeviceRequest
[19] IRP_MJ_QUERY_QUOTA          81142342     nt!IopInvalidDeviceRequest
[1a] IRP_MJ_SET_QUOTA          81142342     nt!IopInvalidDeviceRequest
[1b] IRP_MJ_PNP                8c301870     kbdclass!KeyboardPnP
```

从中可以很清楚地看到分发例程数组，下一节将详细进行介绍。请留意那些不被指向 I/O 管理器 IopInvalidDeviceRequest 例程的驱动程序所支持的操作。

提供给!drvobj 命令的是 DRIVER\_OBJECT 结构的地址，提供给!devobj 命令的是 DEVICE\_OBJECT 结构的地址。我们可以使用调试器直接查看这些结构。

```txt
kd> dt nt!_driver_object 8a557520
+0x000 Type          : 0n4
+0x002 Size           : 0n168
+0x004 DeviceObject   : 0x9f509648 _DEVICE_OBJECT
+0x008 Flags            : 0x412
+0x00c DriverStart     : 0x8c300000 Void
+0x010 DriverSize      : 0xe000
+0x014 DriverSection   : 0x8a556ba8 Void
+0x018 DriverExtension   : 0x8a5575c8 _DRIVER_EXTENSION
+0x01c DriverName       : _UNICODE_STRING "\Driver\kbdclass"
+0x024 HardwareDatabase   : 0x815c2c28 _UNICODE_STRING "\REGISTRY\MACHINE\HARDWARE\
DESCRIPTION\SYSTEM"
+0x028 FastIoDispatch    : (null)
+0x02c DriverInit       : 0x8c30a010 long +fffffff8c30a010
+0x030 DriverStartIo      : (null)
+0x034 DriverUnload     : (null)
+0x038 MajorFunction   : [28] 0x8c301d80 long +fffffff8c301d80
kd> dt nt!_device_object 9f509648
+0x000 Type            : 0n3
+0x002 Size           : 0x1a8
+0x004 ReferenceCount   : 0n0
+0x008 DriverObject     : 0x8a557520 _DRIVER_OBJECT
+0x00c NextDevice      : 0x8bf2fe20 _DEVICE_OBJECT
+0x010 AttachedDevice    : (null)
+0x014 CurrentIrp        : (null)
+0x018 Timer             : (null)
+0x01c Flags            : 0x2044
+0x020 Characteristics   : 0x100
+0x024 Vpb             : (null)
+0x028 DeviceExtension   : 0x9f509700 Void
+0x02c DeviceType       : 0xb
+0x030 StackSize       : 7 ''
+0x034 Queue          : <unnamed-tag>
+0x05c AlignmentRequirement : 0
+0x060 DeviceQueue    : _KDEVICE_QUEUE
+0x074 Dpc            : _KDPC
+0x094 ActiveThreadCount : 0
+0x098 SecurityDescriptor : 0x82090930 Void
```

这些结构中有一些很有趣的字段，参见6.3.4节。

使用对象记录有关驱动程序的信息, 意味着 I/O 管理器不需要了解每个驱动程序的细节。I/O 管理器只需要顺着指针就可以找到驱动程序, 借此可获得更高的灵活性, 让新驱动程序更容易加载。

## 6.3.4 打开设备

文件对象是一种内核模式的数据结构，代表设备的句柄。很明显，文件对象符合Windows中有关对象的标准:是一种系统资源，可供两个或更多用户模式进程共享，有名字，可通过基于对象的安全性进行保护，支持同步。与Windows执行体的其他组件类似，I/O系统中的共享资源也可以通过对象来操作（对象管理的相关内容参见卷2第8章）。

文件对象为符合以 I/O 为中心的接口资源提供了一种基于内存的表达方法, 借此即可读取或写入文件对象中的数据。表 6-1 列出了文件对象的部分属性。如果想要了解特定字段的声明和大小，请参阅 wdm.h 中有关 FILE\_OBJECT 的结构定义。

表 6-1 文件对象的部分属性

| 属性 | 用途 |
| --- | --- |
| 文件名 | 标识了文件对象所引用的虚拟文件,需要传入CreateFile或CreateFile2 API |
| 当前字节偏移 | 标识了在文件中的当前位置(仅适用于同步的I/O) |
| 共享模式 | 标识了在当前调用方正在使用文件时,其他调用方是否可以打开文件并执行读、写、删除操作 |
| 打开模式标志 | 标识了该I/O是同步还是异步的,缓存的还是非缓存的,顺序的还是随机的等 |
| 指向设备对象的指针 | 标识了文件所在的设备类型 |
| 指向卷参数块(Volume Parameter Block,VPB)的指针 | 标识了文件(如果是文件系统文件)所在的卷或分区 |
| 指向节对象指针的指针 | 标识了描述映射(缓存)文件的根结构。该结构还包含了共享的缓存图,缓存图则标识了文件中哪些部分是被缓存管理器缓存的(或者说,是被映射的),以及具体位于缓存中什么位置 |
| 指向私有缓存图的指针 | 可用于存储每个句柄的缓存信息,例如该句柄的读取模式或进程的页面优先级。有关页面优先级的内容参见第5章 |
| I/O请求数据包(IRP)列表 | 如果使用了线程不可知的I/O(见6.4.5节),并且文件对象关联至完成端口(见6.4.7节),这个列表将列出与该文件对象关联的所有I/O操作 |
| I/O完成上下文 | 这是当前I/O完成端口(如果存在的话)的上下文信息 |
| 文件对象扩展 | 存储了文件的I/O优先级(详见本章下文),以及是否要对文件对象执行共享访问检查。此外还包含可选的文件对象扩展,其中保存了用于特定上下文的信息 |

为了对使用文件对象的驱动程序代码维持一定程度的不透明度，同时为了能在不扩大结构的情况下扩展文件对象的功能，文件对象还包含一个可扩展字段，其中最多可包含6个额外属性，见表6-2。

表 6-2 文件对象扩展

| 扩展 | 用途 |
| --- | --- |
| 事务参数 | 包含事务参数块,其中包含了有关事务化文件操作的信息,可由IoGetTransactionParameterBlock返回 |
| 设备对象提示 | 标识了该文件所关联筛选器驱动程序对应的设备对象。可通过IoCreateFileEx或IoCreateFileSpecifyDeviceObjectHint设置 |
| I/O状态块范围 | 可供应用程序将用户模式缓冲区锁定到内核内存中,借此优化异步I/O。可通过SetFileIoOverlappedRange设置 |
| 通用 | 包含与筛选器驱动程序有关的信息,以及调用方添加的扩展创建参数(Extended Create Parameter,ECP)。可通过IoCreateFileEx设置 |
| 计划的文件I/O | 存储了文件的带宽保留信息,可供存储系统用于优化多媒体应用程序并为其提供有保证的吞吐量(见6.4.8节的“带宽预留(计划的文件I/O)”部分)。可通过SetFileBandwidthReservation设置 |
| 符号链接 | 在创建文件对象时,如果穿越了挂载点或目录交接点(或筛选器明确重新解析了路径),则会将该属性添加给文件对象。其中存储了调用方提供的路径,包括有关任何中间交接点的信息,这样如果遇到相对符号链接,即可借此重新回到交接点。有关NTFS符号链接、挂载点和目录交接点的详情请参阅卷2第13章 |

当调用方打开一个文件或简单的设备时，I/O 管理器会返回一个到文件对象的句柄。在此之前，将通过该设备的驱动程序所提供的创建分发例程（IRP\_MJ\_CREATE）查询是否可以打开该设备，如果打开请求执行成功，随后将允许驱动程序执行任何必要的初始化工作。

![](images/page_437_image_3.webp)

注意 文件对象代表了打开的文件实例，而非文件本身。与使用 vnode 的 UNIX 系统不同，Windows 并不定义文件的表示形式，Windows 的文件系统驱动程序定义了自己的表示形式。

与执行体对象类似，文件可以由包含访问控制列表（Access Control List，ACL）的安全描述符加以保护。I/O 管理器会检查安全子系统，以确认文件的 ACL 是否允许进程按照其线程请求的方式访问该文件。如果允许，对象管理器会批准访问，并将授予的访问权与返回的文件句柄关联在一起。如果该线程或进程中的其他线程需要执行未在原始请求中指定的其他操作，则线程必须用不同的请求重新打开同一个文件（或对指向所请求访问的文件的句柄创建副本），进而获得另一个句柄，并进行另一次安全检查。（有关对象保护的内容参见第 7 章。）

## 实验:查看设备句柄

任何进程如果打开了到设备的句柄，那么在自己的句柄表中都会有一个与所打开实例对应的文件对象。我们可以使用 Process Explorer 查看这些句柄，为此请选中一个进程，单击 View 菜单中 Lower Pane View 子菜单下的 Handles 选项。随后单击 Type 列列头排序并拖动窗口中的内容，直到看到代表文件对象的句柄。这些句柄被标记为 File，如图 6-14 所示。

![](images/page_437_image_8.webp)

<details>
<summary>text_image</summary>

Process
CSISYNCCLIENT.EXE
cress.exe
cress.exe
dhost.exe
explorer.exe
CPU	Private Bytes	Working Set	PID	Description	Company Name
17,224 K	26,628 K	7092 Microsoft Office Document C...	Microsoft Corporation
1,416 K	3,876 K	608 Client Server Runtime Process	Microsoft Corporation
2,152 K	6,592 K	712 Client Server Runtime Process	Microsoft Corporation
4,664 K	10,780 K	1144 COM Surrogate	Microsoft Corporation
0.07	36,528 K	82,624 K	4272 Windows Explorer	Microsoft Corporation
F1,664 K	82,624 K	6426 Windows Explorer	Microsoft Corporation
Handle	Type	Name	Object Address	Decoded Access
Qx64	Directory	\Sessions\1\.BaseNamedObjects	QxFFFFEE68F0842AC0_QUERY\TRAVERSE\CI
Qx1AG	Event	\KernelObjects\MaximumCommitCondition	QxFFFFFC404B183EF6D	SYNCHRONIZE
Qx1C0	Event	\Sessions\1\.BaseNamedObjects\DwmComposedEvent_1_QxFFFFFC404B6274080_MODIFY_STATE
Qx1C4	Event	\Sessions\1\.BaseNamedObjects\DwmComposedEvent_1_QxFFFFFC404B6274080	SYNCHRONIZE
Qx440	Event	\Sessions\1\.BaseNamedObjects\DWM_DX_FULLSCREEN_TRANSITION_EVENT_QxFFFFFC404B6534DD0_READ_CONTROL\DELE
Qx34	File	C:\Windows\System32_QxFFFFFC404B6305B00	SYNCHRONIZE\EXECU
QxAB	File	C:\Device\CNG_QxFFFFFC404B61ABD80	SYNCHRONIZE\READ_
Qx320	File	C:\Device\.DeviceApi_QxFFFFFC404B6407320_READ_CONTROL\SYNK
Qx348	File	C:\Device\SecDD_QxFFFFFC404B6406EF0	SYNCHRONIZE\WRITE
Qx394	File	C:\Device\DeviceApi_QxFFFFFC404B6411250_READ_CONTROL\SYNK
Qx398	File	C:\Device\.DeviceApi_QxFFFFFC404B6413EF0_READ_CONTROL\SYNK
Qx39C	File	C:\Device\.DeviceApi_QxFFFFFC404B6413950_READ_CONTROL\SYNK
Qx420	File	C:\Windows\System32\en-US\d2d1.dll.mui_QxFFFFFC404B6471EF0_READ_CONTROL\SYNK
Qx530	File	C:\Windows\Fonts\StaticCache.dat_QxFFFFFC404B6F91AE0_READ_CONTROL\SYNK
Qx74_Key	HKLM\SYSTEM\ControlSetCD1\Control\Session Manager_QxFFFFEE68FD1C5430_QUERTY_VALUE
Qx80_Key	HKLM\SYSTEM\ControlSetCD1\Control\Nfile\Sorting\Versiones_QxFFFFEE68FD231AF0_READ_CONTROL\KFY
CPU Usage: 55.74% Commit Charge: 25.04% Processes: 71 Physical Usage: 32.33%
</details>

图 6-14 句柄被标记为 File

在本例中，桌面窗口管理器（dwm.exe）进程有一个打开的句柄，该句柄指向由内核安全设备驱动程序（Ksecdd.sys）创建的设备。我们可以在内核模式调试器中查看特定的文件对象，为此首先需要确定对象的地址。下列命令的结果对应了图6-14中所选中句柄（句柄值为0x348）的详细信息，该句柄位于Dwm.exe进程中，进程ID为十进制的452。

```txt
lkd> !handle 348 f 0n452
```

```txt
PROCESS fffffc404b62fb780
```

```yaml
SessionId: 1 Cid: 01c4 Peb: b4c3db0000 ParentCid: 0364
```

```txt
DirBase: 7e607000 ObjectTable: ffffe688fd1c38c0 HandleCount: <Data Not Accessible>
```

```yaml
Image: dwm.exe
```

```txt
Handle Error reading handle count.
```

```txt
0348: Object: fffffc404b6406ef0 GrantedAccess: 00100003 (Audit) Entry: ffffe688fd396d20
Object: fffffc404b6406ef0 Type: (ffffc404b189bf20) File
    ObjectHeader: fffffc404b6406ec0 (new version)
        HandleCount: 1 PointerCount: 32767

Because the object is a file object, you can get information about it with the !fileobjcommand (notice it's also the same object address shown in Process Explorer):

lkd> !fileobj fffffc404b6406ef0

Device Object: 0xffffc404b2fa7230 \Driver\KSecDD
Vpb is NULL
Event signalled

Flags: 0x40002
        Synchronous IO
        Handle Created

CurrentByteOffset: 0
```

文件对象是可共享资源的一种基于内存的表示，而非对资源本身的表示，这一点与其他执行体对象不同。文件对象仅包含对某个对象句柄来说唯一的数据，而文件本身包含了可共享的数据或文本。每当线程打开一个文件时，都会新建一个文件对象并新建一组与该句柄相关的属性。例如，对于同步打开的文件，当前字节偏移属性值代表了下一次使用该句柄执行的读取或写入操作要作用到文件中的具体位置。指向文件的每个句柄都有自己的私有字节偏移量，哪怕其底层的文件实际上是被共享的。文件对象对进程而言也是唯一的，除非进程为指向另一个进程的句柄创建了副本（此时会使用 Windows 的 DuplicateHandle 函数），或子进程从父进程继承了文件句柄。在这些情况下，两个进程会用不同句柄指向同一个文件对象。

虽然文件句柄对进程是唯一的，但底层的物理资源并不唯一。因此与任何共享资源类似，线程必须以同步的方式访问文件、文件目录、设备等共享资源。举例来说，如果线程要写入一个文件，为避免其他线程同时写入该文件，在打开这个文件时，线程就必须指定以独占写入的方式访问。或者线程可以在需要独占访问时使用 Windows 的 LockFile 函数，借此在写入的同时锁定文件中被写入的部分。

打开文件后，所用的文件名包含了文件所在设备对象的名称。例如\Device\HarddiskVolume1\Myfile.dat 这个名称可代表 C:卷上的 Myfile.dat 文件。其中的子串\Device\HarddiskVolume1 是代表该卷的 Windows 设备对象内部名称。在打开 Myfile.dat 时，I/O 管理器会创建一个文件对象，并在其中保存一个指向 HarddiskVolume1 设备对象的指针，随后将文件句柄返回给调用方。当调用方使用该文件句柄时，I/O 管理器就可以直接找到 HarddiskVolume1 这个设备对象。

需要注意，Windows 内部设备名无法被 Windows 应用程序使用，这样的设备名称必须出现在对象管理器\GLOBAL??命名空间中一个特殊的目录中。该目录包含了指向实际 Windows 内部设备名的符号链接。正如前所述，设备驱动程序负责在该目录中创建链接，这样相应的设备才可以被 Windows 应用程序访问。我们可以用编程的方式查看甚至更改这些链接，为此需要使用 Windows 的 QueryDosDevice 和 DefineDosDevice 函数。

## 6.4 I/O 的处理

在介绍过驱动程序的结构和类型，以及为其提供支撑的数据结构后，一起来看看 I/O 请求是如何在系统中流动的。I/O 请求的处理过程会经历多个可预测的阶段。这些阶段各异，但主要取决于请求的目标到底是由单层驱动程序操作的设备，还是通过多层驱动程序才能访问的设备。后续处理过程也不尽相同，主要取决于调用方指定的是同步 I/O 还是异步 I/O。因此首先我们要来看看 I/O 的不同类型。

## 6.4.1 I/O 的类型

应用程序在发出 I/O 请求时可以选择多种选项。此外，I/O 管理器还为驱动程序提供了实现快速 I/O 接口的选择，这种接口通常可减轻 I/O 处理时与 IRP 分配有关的负担。本节我们将介绍这些与 I/O 请求有关的选项。

## 1. 同步 I/O 和异步 I/O

应用程序发出的大部分 I/O 操作都是同步的（默认情况）。也就是说，在设备执行数据操作时，应用程序线程会一直等待，直到 I/O 完成并返回状态代码为止。随后程序立即就能继续访问所传输的数据。在通过最简单的形式应用时，Windows 的 ReadFile 和 WriteFile 函数可以用同步的方式执行，它们会在完成 I/O 操作后将控制权返回给调用方。

异步 I/O 可以让应用程序发出多个 I/O 请求，并在设备执行 I/O 操作的同时继续执行。此类 I/O 可以改善应用程序的吞吐量，因为可以让应用程序线程在 I/O 操作进行的过程中继续工作。若要使用异步 I/O，必须在调用 Windows 的 CreateFile 或 CreateFile2 函数时指定 FILE\_FLAG\_OVERLAPPED 标志。当然，在发出一个异步 I/O 操作后，线程必须非常小心，在设备驱动程序完成数据操作之前，线程不能访问来自该 I/O 操作的任何数据。该线程必须监视一个同步对象（可以是事件对象、I/O 完成端口或文件对象本身）句柄，该句柄会在 I/O 操作完成后发出信号，借此将其执行过程与 I/O 操作的完成保持同步。

无论哪种类型的 I/O 请求，代表应用程序发送给驱动程序的 I/O 操作都会以异步的方式执行。也就是说，一旦成功发起了一个 I/O 请求，设备驱动程序必须尽可能快地返回 I/O 系统。但 I/O 系统是否可以立即返回到调用方，这取决于句柄是以同步 I/O 还是异步 I/O 的方式打开的。图 6-3 展示了发起一个读取操作之后的控制流程。请留意，如果等待完成（这取决于文件对象上覆盖的标志），那么意味着这是由 NtReadFile 函数在内核模式完成的。

我们可以使用 Windows 的 HasOverlappedIoCompleted 宏测试等待处理的异步 I/O 操作的状态，或使用 GetOverlappedResult(Ex) 函数获得更多细节信息。如果使用 I/O 完成端口（见 6.4.7 节），即可使用 GetQueuedCompletionStatus(Ex) 函数。

## 2. 快速 I/O

快速 I/O 是一种特殊机制，可以让 I/O 系统绕过 IRP 的生成过程，直接到达驱动程序栈进而完成 I/O 请求。这种机制可用于优化某些 I/O 路径，如果对这种路径使用 IRP，操作速度将会慢很多。（有关快速 I/O 的内容见卷 2 第 13 章和第 14 章。）驱动程序通过将快速 I/O 的入口点放在自己驱动程序对象内部 PFAST\_IO\_DISPATCH 指针所指向的结构中，

即可注册自己的快速 I/O 入口点。

## 实验:查看驱动程序已经注册的快速 I/O 例程

内核模式调试器的!drvobj 命令可以列出驱动程序在自己驱动程序对象中注册的快速 I/O 例程。然而一般来说，只有文件系统驱动程序会用到快速 I/O 例程，但也有例外，例如网络协议驱动程序和总线筛选器驱动程序也会用到。下列输出结果显示了 NTFS 文件系统驱动程序对象的快速 I/O 表。

```txt
lkd> !drvobj \filesystem\ntfs 2
Driver object (ffffc404b2fbf810) is for:
  \FileSystem\NTFS
DriverEntry:   fffff80e5663a030                  NTFS!GsDriverEntry
DriverStartIo: 00000000
DriverUnload:  00000000
AddDevice:    00000000
```

```python
Dispatch routines:
...
Fast I/O routines:
FastIoCheckIfPossible                 ffffff80e565d6750
NTFS!NtfsFastIoCheckIfPossible
```

```csv
FastIoRead                       fffff80e56526430 NTFS!NtfsCopyReadA
FastIoWrite                   fffff80e56523310 NTFS!NtfsCopyWriteA
FastIoQueryBasicInfo            fffff80e56523140
NTFS!NtfsFastQueryBasicInfo
FastIoQueryStandardInfo        fffff80e56534d20 NTFS!NtfsFastQueryStdInfo
FastIoLock                   fffff80e5651e610 NTFS!NtfsFastLock
FastIoUnlockSingle           fffff80e5651e3c0 NTFS!NtfsFastUnlockSingle
FastIoUnlockAll               fffff80e565d59e0 NTFS!NtfsFastUnlockAll
FastIoUnlockAllByKey          fffff80e565d5c50
NTFS!NtfsFastUnlockAllByKey
ReleaseFileForNtCreateSection   fffff80e5644fd90 NTFS!NtfsReleaseForCreate
Section
FastIoQueryNetworkOpenInfo    fffff80e56537750 NTFS!NtfsFastQueryNetwork
OpenInfo
AcquireForModWrite       fffff80e5643e0c0
NTFS!NtfsAcquireFileForModWrite
MdlRead                   fffff80e5651e950 NTFS!NtfsMdlReadA
MdlReadComplete         fffff802dc6cd844
nt!FsRtlMdlReadCompleteDev
PrepareMdlWrite           fffff80e56541a10 NTFS!NtfsPrepareMdlWriteA
MdlWriteComplete         fffff802dcb76e48
nt!FsRtlMdlWriteCompleteDev
FastIoQueryOpen                   fffff80e5653a520
NTFS!NtfsNetworkOpenCreate
ReleaseForModWrite       fffff80e5643e2c0
NTFS!NtfsReleaseFileForModWrite
AcquireForCcFlush           fffff80e5644ca60
NTFS!NtfsAcquireFileForCcFlush
ReleaseForCcFlush           fffff80e56450cf0
NTFS!NtfsReleaseFileForCcFlush
```

从上述输出结果中可见，NTFS 将自己的 NtfsCopyReadA 例程注册为快速 I/O 表的 FastIoRead 项。正如这个快速 I/O 项的名称所示，如果有文件被缓存，那么 I/O 管理器会在发出读取 I/O 请求时调用该函数。如果调用失败，则会选择标准的 IRP 路径。

## 3. 映射文件 I/O 和文件缓存

映射文件 I/O 是 I/O 系统的一个重要功能，它是 I/O 系统和内存管理器配合的产物。（有关映射文件的实现方式的内容见第 5 章。）映射文件 I/O 是指将磁盘上的文件看作进程虚拟内存的组成部分的能力。程序可以用大数组的形式访问文件，而无须缓冲数据或执行磁盘 I/O。程序访问内存时，内存管理器会使用其换页机制从磁盘文件中加载正确的页面。如果应用程序写入自己的虚拟地址空间，内存管理器会通过正常换页将改动写回文件。

映射文件 I/O 可通过 Windows 的 CreateFileMapping、MapViewOfFile 等相关函数在用户模式下使用。在操作系统内部，映射文件 I/O 会被用于一些重要操作，例如文件缓存和映像激活（加载并运行可执行程序）。缓存管理器也大量使用了映射文件 I/O。文件系统会使用缓存管理器将文件数据映射至虚拟内存，借此为 I/O 密集型应用程序提供更出色的响应时间。当调用方使用该文件时，内存管理器会将所访问的页面放入内存。虽然大部分缓存系统会为缓存到内存中的文件分配固定数量的字节数，但 Windows 的缓存会根据可用内存数量增大或减小。这种大小变化的成功实现正是因为缓存管理器依赖内存管理器，可使用第 5 章介绍的常规工作集机制（本例中所操作的是系统工作集）自动扩大（或缩小）缓存的大小。通过充分利用内存管理器的换页系统，缓存管理器可避免重复执行内存管理器已经完成的工作（缓存管理器工作方式的相关内容参见卷 2 第 14 章）。

## 4. 分散/聚集 I/O

Windows 支持一种特殊类型的高性能 I/O，名为分散（scatter）/聚集（gather），这是通过 Windows 的 ReadFileScatter 和 WriteFileGather 函数使用的。这些函数让应用程序只需要发出一个读取或写入请求，即可在虚拟内存中的多个缓冲区与磁盘文件的连续区域之间传输数据，而无须为每个缓冲区发送单独的 I/O 请求。为了使用分散/聚集 I/O，文件必须以非缓存 I/O 的形式打开，所用的用户缓冲区必须与页面对齐，并且 I/O 必须是异步的（可重叠）。此外，如果 I/O 的目标是大容量存储设备，那么 I/O 必须与设备的扇区边界对齐，并且长度是扇区大小的整数倍。

## 6.4.2 I/O 请求包

I/O 请求包（IRP）是 I/O 系统为处理 I/O 请求而存储必要信息的地方。当线程调用 I/O API 时，I/O 管理器会构造一个 IRP，并在 I/O 系统进行处理的过程中用 IRP 代表对应的请求。如果可能，I/O 管理器会从下列 3 个每颗处理器的 IRP 非换页旁视列表之一中分配 IRP。

(1) 小 IRP 旁视列表。存储只有一个栈位置的 IRP。
(2) 中 IRP 旁视列表。存储包含 4 个栈位置的 IRP（也可用于只需要两个或 3 个栈位置的 IRP）。
（3）大 IRP 旁视列表。存储包含超过 4 个栈位置的 IRP。默认情况下，系统会在大 IRP 旁视列表中存储包含 14 个栈位置的 IRP，但会根据当前所需栈位置数量每分钟调整一次分配的栈位置数量，并且最多可以增加至 20 个。

这些列表还会得到全局旁视列表的支撑，因此可以更高效地跨 CPU 进行 IRP 的流动。如果 IRP 需要的栈位置数量超过大 IRP 旁视列表中 IRP 可包含的数量，I/O 管理器会从非换页池分配 IRP。I/O 管理器使用 IoAllocateIrp 函数分配 IRP，该函数也可供设备驱动程序开发者使用，因为某些情况下驱动程序可能需要创建并初始化自己的 IRP，借此直接发起 I/O 请求。IRP 分配和初始化完成后，I/O 管理器会在 IRP 中存储一个指向调用方文件对象的指针。

![](images/page_442_image_3.webp)

注意 如果在注册表 HKLM\System\CurrentControlSet\Session Manager\I/O System 键下定义名为 LargeIrpStackLocations 的 DWORD 注册表值，即可指定大 IRP 旁视列表中的 IRP 最多可以包含多少个栈位置。同理，同一个注册表键下的 MediumIrpStackLocations 值可用于更改中 IRP 旁视列表中 IRP 栈位置的大小。

IRP 结构中的一些重要成员如图 6-15 所示。其中总会包含一个或多个 IO\_STACK\_LOCATION 对象。

![](images/page_442_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["MdlAddress"] --> B["Masterlrp"]
  A --> C["Associatedlrp"]
  A --> D["当前I/O栈位置"]
  A --> E["I/O栈位置计数"]
  A --> F["IoStatus"]
  A --> G["用户事件"]
  A --> H["用户缓冲区"]
  A --> I["IO Stack Location"]
  A --> J["..."]
  B --> K["IrpCount"]
  C --> L["SystemBuffer"]
  F --> M["状态"]
  G --> N["信息"]
```
</details>

图 6-15 IRP 结构中的一些重要成员

这些重要成员分别如下。

(1) IoStatus (IO 状态)。代表 IRP 的状态, 包含 Status 和 Information 这两个成员, 其中 Status 是实际的代码本身, 而 Information 是一种仅在某些情况下有意义的多态值。举例来说, 对于读取或写入操作, 该值 (由驱动程序设置) 代表要读取或写入的字节数。ReadFile 和 WriteFile 函数的输出值中也会报告该值。
(2) MdlAddress (MDL 地址)。指向内存描述符列表 (MDL) 的可选指针。MDL 是一种能代表物理内存中缓冲区信息的结构, 下一节会详细介绍设备驱动程序对 MDL 的主要用法。如果 MDL 不存在, 该值将为 NULL。
（3）I/O 栈位置计数和当前 I/O 栈位置。分别存储了后续 I/O 栈位置对象的总数量，以及指向驱动程序应该查看的当前 I/O 栈位置。下一节将详细讨论 I/O 栈位置。
（4）用户缓冲区。一种指针，指向了发起该 I/O 操作的客户端所提供的缓冲区。例如指向提供给 ReadFile 或 WriteFile 函数的缓冲区。
（5）用户事件。内核事件对象，可用于与（异步）I/O 操作相重叠（如果存在的话）。当 I/O 操作完成后，事件是发出通知的方法之一。
（6）取消例程。如果 IRP 被取消，I/O 管理器将调用该函数。
(7) AssociatedIrp（相关 IRP）。3 个字段之一的总称。如果 I/O 管理器使用有缓冲的 I/O 技术将用户的缓冲区传递给驱动程序，将使用 SystemBuffer 成员。下一节将讨论有缓冲的 I/O，以及将用户模式缓冲区传递给驱动程序的其他选项。MasterIrp 成员提供了一种创建 “主 IRP” 进而将自己的工作拆分给子 IRP 的方法，只有所有子 IRP 的任务均完成后，才会认为主 IRP 的任务已经成功完成。

## 1. I/O 栈位置

每个 IRP 之后始终是一个或多个 I/O 栈位置。栈位置的数量等同于该 IRP 所应用到的设备节点中分层式驱动程序的数量。I/O 操作信息会分散到 IRP 主体（主结构）和当前 I/O

栈位置之间，“当前”是指针对特定设备层设置的栈位置。I/O 栈位置的重要字段如图 6-16 所示。在创建 IRP 时，所请求的 I/O 栈位置数量会被传递至 IoAllocateIrp。随后 I/O 管理器仅初始化 IRP 的主体和第一个 I/O 栈位置，并前进至设备节点中最上层的设备。如果决定将 IRP 传递至下一个设备，那么将由设备节点中的每一层负责初始化下一个 I/O 栈位置。

图 6-16 所示的成员如下。

（1）主要函数（major function）。这是代表请求类型（读取、写入、创建、即插即用

![](images/page_443_image_8.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["主要函数"] --> B["次要函数"]
  C["参数"] --> D["文件对象"]
  C --> E["设备对象"]
  C --> F["完成例程\n上下文"]
  D --> G["Create"]
  D --> H["Read"]
  D --> I["Write"]
  D --> J["DeviceloControl"]
  D --> K["Power"]
  D --> L["StartDevice"]
```
</details>

图 6-16 I/O 栈位置的重要字段

等）的最初代码，也可以叫作分发例程代码。它是 wdm.h 中始于 IRP\_MJ\_in 的 28 个常量（0～27）之一。该索引可被 I/O 管理器用于通过驱动程序对象中的函数指针 MajorFunction 函数数组跳转至驱动程序内相应的例程。大部分驱动程序会指定分发例程来处理各种可能的主要函数代码的子集，包括创建（打开）、读取、写入、设备 I/O 控制、电源、即插即用、系统控制（对于 WMI 命令）、清理和关闭。文件系统驱动程序就是这样的一类驱动程序，通常会用函数填充自己的大部分或全部分发入口点。作为对比，一些简单的 USB 设备的驱动程序可能只需要填充打开、关闭、读取、写入和发送 I/O 控制代码所必需的例程。对于驱动程序不需要填充的分发入口点，I/O 管理器会将其设置为指向自己的 IopInvalidDeviceRequest，因而在完成 IRP 后会产生一个错误状态，代表 IRP 中指定的主要函数对该设备无效。

(2) 次要函数 (minor function)。可用于为主要函数代码增加额外的函数。例如 IRP\_MJ\_READ（读取）和 IRP\_MJ\_WRITE（写入）没有次要函数，但即插即用 IRP 和电源 IRP 始终会使用次要函数代码为常规的主要函数增加专用功能。例如即插即用 IRP\_MJ\_PNP 的主要代码太过通用，因此将由 IRP\_MN\_START\_DEVICE、IRP\_MN\_REMOVE\_DEVICE 等次要 IRP 提供准确的指令。
（3）参数（parameter）。这是由多种结构组成的庞大组合，其中每种结构都对特定的主要函数代码或主要/次要代码的集合有效。例如对于读取操作（IRP\_MJ\_READ），可通过Parameters.Read结构保存有关读取请求的信息，如缓冲区大小。
（4）文件对象（file object）和设备对象（device object）。它们可指向该 I/O 请求所对应的 FILE\_OBJECT 和 DEVICE\_OBJECT。
(5) 完成例程（completion routine）。这是一种可选函数，驱动程序可通过

IoSetCompletionRoutine(Ex) DDI 进行注册，随后当下层驱动程序完成了 IRP 后即可调用。借此，驱动程序即可查询 IRP 的完成状态，并执行任何必要的后处理操作。完成例程甚至可以撤销完成（从函数中返回一个特殊值:STATUS\_MORE\_PROCESSING\_REQUIRED），并将 IRP（也许还包含修改后的参数）重新发送给设备节点，甚至重新发送给不同的设备节点。

（6）上下文（context）。由所传递的 IoSetCompletionRoutine(Ex) 调用为完成例程设置的任意值。

将这些信息分散到 IRP 主体和其 I/O 栈位置，这样的做法使得系统可以为设备栈中的下一个设备更改 I/O 栈位置参数，同时可以保留原始请求包含的参数。例如，以 USB 设备为目标的读取 IRP 通常会被设备 I/O 控制 IRP 的函数驱动程序所更改，使得设备控制的输入缓冲区参数指向能被下层 USB 总线驱动程序理解的 USB 请求包（USB Request Packet, URB）。另外注意，任何层（最底层除外）都可以注册完成例程，并且每一层都可以在 I/O 栈位置中拥有自己的一席之地（完成例程会存储在接下来的下一个 I/O 栈位置中）。

## 实验:查看驱动程序的分发例程

我们可以使用调试器命令!drvobjkernel 配合位 1（值为 2）获得驱动程序已经为分发例程定义的函数列表。下列输出结果展示了 NTFS 驱动程序所支持的主要函数代码。（这与前文的快速 I/O 是相同的实验。）

```yaml
lkd> !drvobj \filesystem\nntfs 2
Driver object (ffffc404b2fbf810) is for:
  \FileSystem\NTFS
DriverEntry:   fffff80e5663a030                  NTFS!GsDriverEntry
DriverStartIo: 00000000
DriverUnload:  00000000
AddDevice:    00000000
```

```txt
Dispatch routines:
[00] IRP_MJ_CREATE                       fffff80e565278e0 NTFS!NtfsFsdCreate
[01] IRP_MJ_CREATE_NAMED_PIPE        fffff802dc762c80 nt!IopInvalidDeviceRequest
[02] IRP_MJ_CLOSE                   fffff80e565258c0 NTFS!NtfsFsdClose
[03] IRP_MJ_READ                    fffff80e56436060 NTFS!NtfsFsdRead
[04] IRP_MJ_WRITE                   fffff80e564461d0 NTFS!NtfsFsdWrite
[05] IRP_MJ_QUERY_INFORMATION       fffff80e565275f0 NTFS!NtfsFsdDispatchWait
[06] IRP_MJ_SET_INFORMATION         fffff80e564edb80 NTFS!NtfsFsdSetInformation
[07] IRP_MJ_QUERY_EA                   fffff80e565275f0 NTFS!NtfsFsdDispatchWait
[08] IRP_MJ_SET_EA                   fffff80e565275f0 NTFS!NtfsFsdDispatchWait
[09] IRP_MJ_FLUSH_BUFFERS          fffff80e5653c9a0 NTFS!NtfsFsdFlushBuffers
[0a] IRP_MJ_QUERY_VOLUME_INFORMATION   fffff80e56538d10 NTFS!NtfsFsdDispatch
[0b] IRP_MJ_SET_VOLUME_INFORMATION   fffff80e56538d10 NTFS!NtfsFsdDispatch
[0c] IRP_MJ_DIRECTORY_CONTROL           fffff80e564d7080
NTFS!NtfsFsdDirectoryControl
[0d] IRP_MJ_FILE_SYSTEM_CONTROL     fffff80e56524b20
NTFS!NtfsFsdFileSystemControl
[0e] IRP_MJ_DEVICE_CONTROL         fffff80e564f9de0 NTFS!NtfsFsdDeviceControl
[0f] IRP_MJ_INTERNAL_DEVICE_CONTROL   fffff802dc762c80 nt!IopInvalidDeviceRequest
[10] IRP_MJ_SHUTDOWN                  fffff80e565efb50 NTFS!NtfsFsdShutdown
[11] IRP_MJ_LOCK_CONTROL          fffff80e5646c870 NTFS!NtfsFsdLockControl
[12] IRP_MJ_CLEANUP            fffff80e56525580 NTFS!NtfsFsdCleanup
```

```txt
[13] IRP_MJ_CREATE_MAILSLOT                 fffff802dc762c80  nt!IopInvalidDeviceRequest
[14] IRP_MJ_QUERY_SECURITY                  fffff80e56538d10  NTFS!NtfsFsdDispatch
[15] IRP_MJ_SET_SECURITY                   fffff80e56538d10  NTFS!NtfsFsdDispatch
[16] IRP_MJ_POWER                    fffff802dc762c80  nt!IopInvalidDeviceRequest
[17] IRP_MJ_SYSTEM_CONTROL                fffff802dc762c80  nt!IopInvalidDeviceRequest
[18] IRP_MJ_DEVICE_CHANGE                    fffff802dc762c80  nt!IopInvalidDeviceRequest
[19] IRP_MJ_QUERY_QUOTA                    fffff80e565275f0  NTFS!NtfsFsdDispatchWait
[1a] IRP_MJ_SET_QUOTA                    fffff80e565275f0  NTFS!NtfsFsdDispatchWait
[1b] IRP_MJ_PNP                    fffff80e56566230  NTFS!NtfsFsdPnp

Fast I/O routines:
...
```

在活跃时，每个 IRP 通常会在与请求该 I/O 的线程相关的 IRP 列表中排队；而在执行与线程无关的 I/O 时，它会被存储在文件对象中（见 6.4.5 节）。借此，如果线程在 I/O 请求完成之前终止，I/O 系统就可以找到并取消任何尚未处理的 IRP。此外，换页 I/O 的 IRP 也会关联至导致页面错误的线程（不过这些 IRP 无法取消）。这样 Windows 就可以使用与线程无关的 I/O 优化机制:如果当前线程就是发起线程，则无须使用异步过程调用（APC）完成该 I/O。这意味着页面错误将在线程内部发生，无须传递 APC。

## 实验:查看线程尚未处理的 IRP

!thread 命令可以显示与线程有关的所有 IRP。如果请求，那么!process 命令也可实现这一点。运行内核模式调试器，并启动本地或实时调试，随后列出 explorer 进程的线程。

```txt
lkd> !process 0 7 explorer.exe
PROCESS ffffc404b673c780
    SessionId: 1 Cid: 10b0     Peb: 00cbb000   ParentCid: 1038
    DirBase: 8895f000  ObjectTable: ffffe689011b71c0 HandleCount: <Data Not
Accessible>
    Image: explorer.exe
    VadRoot ffffc404b672b980 Vads 569 Clone 0 Private 7260. Modified 366527.Locked 784.
    DeviceMap ffffe688fd7a5d30
    Token                                      ffffe68900024920
    ElapsedTime                                      18:48:28.375
    UserTime                                      00:00:17.500
    KernelTime                                      00:00:13.484
    ...
    MemoryPriority                                 BACKGROUND
    BasePriority                                 8
    CommitCharge                                 10789
    Job                                      ffffc404b6075060
```

```txt
THREAD ffffc404b673a080 Cid 10b0.10b4 Teb: 0000000000cbc000 Win32Thread:
ffffc404b66e7090 WAIT: (WrUserRequest) UserMode Non-Alertable
    ffffc404b6760740 SynchronizationEvent
Not impersonating
...
THREAD ffffc404b613c7c0 Cid 153c.15a8 Teb: 00000000006a3000 Win32Thread:
ffffc404b6a83910 WAIT: (UserRequest) UserMode Non-Alertable
    ffffc404b58d0d60 SynchronizationEvent
    ffffc404b566f310 SynchronizationEvent
```

```txt
IRP List:
    fffffc404b69ad920: (0006,02c8) Flags: 00060800 Mdl: 00000000
...
```

随后可以看到很多线程，其中大部分的线程信息 IRP 列表部分均报告了一些 IRP（注意，对于未处理 I/O 请求超过 17 个的线程，调试器将只显示前 17 个 IRP）。选择一个 IRP 并使用!rip 命令检查。

```txt
lkd> !irp fffffc404b69ad920
Irp is active with 2 stacks 1 is current (= 0xffffc404b69ad9f0)
No Mdl: No System Buffer: Thread fffffc404b613c7c0: Irp stack trace.
cmd flg cl Device File Completion-Context
>[IRP_MJ_FILE_SYSTEM_CONTROL(d), N/A(0)]
    5 el fffffc404b253cc90 fffffc404b5685620 fffff80e55752ed0-ffffc404b63c0e00
Success Error Cancel pending
    \FileSystem\Npfs    FLTMGR!FltpPassThroughCompletion
        Args: 00000000 00000000 00110008 00000000
[IRP_MJ_FILE_SYSTEM_CONTROL(d), N/A(0)]
    5 0 fffffc404b3cdca00 fffffc404b5685620 00000000-00000000
    \FileSystem\FltMgr
        Args: 00000000 00000000 00110008 00000000
```

这个 IRP 有两个栈位置, 其目标为命名管道文件系统 (Named Pipe File System, NPFS) 驱动程序所拥有的设备 (有关 NPFS 的详情请参阅卷 2 第 10 章)。

## 2. IRP 流程

IRP 通常由 I/O 管理器创建，随后被发送至目标设备节点中的第一个设备。基于硬件的设备驱动程序的典型 IRP 流程如图 6-17 所示。

![](images/page_446_image_8.webp)

<details>
<summary>flowchart</summary>

This diagram illustrates the process flow of an Internet Resource Processing (IRP) system, showing how input processes (PnP, I/O, Power Management) feed into registration and final request cycles.
</details>

图 6-17 基于硬件的设备驱动程序的典型 IRP 流程

并非只有 I/O 管理器才能创建 IRP。即插即用管理器和电源管理器也可以分别通过主要函数代码 IRP\_MJ\_PNP 和 IRP\_MJ\_POWER 创建 IRP。

图 6-17 显示了一个设备节点范例，其中包含 6 个分层式设备对象:两个上层筛选器、FDO、两个下层筛选器以及 PDO。这意味着以这个 Devnode 为目标的 IRP 会创建 6 个 I/O 栈位置，每一层对应一个。IRP 始终会被传递给最高层设备，哪怕对处于设备栈中较低的位置的命名设备打开了句柄。

收到 IRP 的驱动程序可以执行下列操作之一。

（1）可以完成此 IRP 随后调用 IoCompleteRequest。这可能是因为该 IRP 包含一些无效参数（例如缓冲区大小不足，或包含出错的 I/O 控制代码），或因为操作请求本身很快速，可以立即完成，例如获取与设备有关的某些状态，或从注册表读取一个值。驱动程序会调用 IoGetCurrentIrpStackLocation 获取自己需要引用的栈位置的指针。
（2）进行过某些可选处理后，驱动程序可以将该 IRP 转发至下一层。例如上层筛选器可以对操作进行某些日志记录工作，随后向下传递该 IRP 以供正常执行。在向下发送该请求前，驱动程序必须准备好下一个 I/O 栈位置，因为随后的下一个驱动程序可能需要查找该位置。如果不希望进行任何修改，可以使用 IoSkipCurrentIrpStackLocation 宏，或使用 IoCopyIrpStackLocationToNext 创建副本，使用 IoGetNextIrpStackLocation 获得指针，并酌情修改栈位置副本。下一个 I/O 栈位置准备好后，驱动程序会调用 IoCallDriver 执行实际的 IRP 转发工作。
（3）作为上一种方式的扩展，驱动程序还可以调用 IoSetCompletionRoutine(Ex)例程注册一个完成例程，随后再向下传递 IRP。除了最底层之外，其他任何一层都可以注册完成例程（最底层驱动程序注册完成例程的做法没有任何意义，因为驱动程序必须完成该 IRP，所以无须回调）。当下层驱动程序调用 IoCompleteRequest 后，IRP 会向上传递（见 6-17），按照注册顺序的倒序依次调用所有完成例程。实际上，IRP 的发起者（I/O 管理器、PnP 管理器或电源管理器）会使用这种机制执行任何 IRP 后处理操作并最终释放该 IRP。

## #

注意 由于特定栈中设备的数量是提前确定的，I/O 管理器会对栈中的每个设备驱动程序分配一个栈位置。然而，有时候 IRP 可能会被重定向至另一个驱动程序栈。涉及筛选器管理器的场景就会发生这种情况，筛选器可以将 IRP 重定向至另一个筛选器（例如从本地文件系统到网络文件系统）。I/O 管理器暴露了一个 API——IoAdjustStackSizeForRedirection，该 API 可以添加所需的栈位置以实现这样的功能，因为设备会出现在重定向的栈中。

## 实验:查看设备栈

内核模式调试器的!devstack 命令可以显示与特定设备对象关联的分层式设备对象中的设备栈。本例展示了与\device\keyboardclass0 这个设备对象关联的设备栈，该设备对象由键盘类驱动程序所拥有。

```txt
1kd> !devstack keyboardclass0
!DevObj          !DrvObj           !DevExt            ObjectName
> ffff9c80c0424440  \Driver\kbdclass   ffff9c80c0424590 KeyboardClass0
ffff9c80c04247c0  \Driver\kbdhid     ffff9c80c0424910
ffff9c80c0414060  \Driver\mshidkmdf   ffff9c80c04141b0 0000003f
!DevNode ffff9c80c0414d30 :
DeviceInst is "HID\MSHW0029&Col01\5&1599b1c7&0&0000"
ServiceName is "kbdhid"
```

输出结果使用第一列的>字符突出显示了与 KeyboardClass0 有关的项。这一行上方的项对应键盘类驱动程序的上层驱动程序，下方的项则对应下层驱动程序。

## 实验:检查 IRP

在这个实验中，我们将查看系统中未完成的 IRP，并判断其 IRP 类型、指向的设备、管理设备的驱动程序、发出该 IRP 的线程，以及线程所属的进程。该实验最好在 32 位系统上使用非本地内核调试的方式进行。虽然也可通过本地内核调试的方式进行，但此时 IRP 可能会在执行各种命令的过程中就已完成，可能无法获得预期结果。

在实验过程的任何时间里，系统中至少都会有几个未完成的 IRP。这是因为有大量设备可供应用程序发出 IRP，而只有在特定事件（例如数据变得可用）发生后驱动程序才能完成 IRP。例如可以阻止从网络端点读取数据。我们可以使用内核模式调试器的!irpfind 命令查看系统中尚未处理的 IRP（该命令可能需要运行一段时间，当显示出一些 IRP 后可以停止该命令）。

```txt
kd> !irpfind
Scanning large pool allocation table for tag 0x3f707249 (Irp?) (a5000000 : a5200000)

    Irp     [ Thread ] irpStack: (Mj,Mn)  DevObj  [Driver]          MDL Process
9515ad68 [aa0c04c0] irpStack: ( e, 5) 8bcb2ca0 [ \Driver\AFD] 0xaa1a3540
8bd5c548 [91deeb80] irpStack: ( e,20) 8bcb2ca0 [ \Driver\AFD] 0x91da5c40

Searching nonpaged pool (80000000 : ffc00000) for tag 0x3f707249 (Irp?)
```

```txt
86264a20 [86262040] irpStack: ( e, 0) 8a7b4ef0 [ \Driver\vmbus]
86278720 [91d96b80] irpStack: ( e,20) 8bcb2ca0 [ \Driver\AFD] 0x86270040
86279e48 [91d96b80] irpStack: ( e,20) 8bcb2ca0 [ \Driver\AFD] 0x86270040
862a1868 [862978c0] irpStack: ( d, 0) 8bca4030 [ \FileSystem\Npfs]
862a24c0 [86297040] irpStack: ( d, 0) 8bca4030 [ \FileSystem\Npfs]
862c3218 [9c25f740] irpStack: ( c, 2) 8b127018 [ \FileSystem\NTFS]
862c4988 [a14bf800] irpStack: ( e, 5) 8bcb2ca0 [ \Driver\AFD] 0xaal3540
862c57d8 [a8ef84c0] irpStack: ( d, 0) 8b127018 [ \FileSystem\NTFS] 0xa8e6f040
862c91c0 [99ac9040] irpStack: ( 3, 0) 8a7ace48 [ \Driver\vmbus] 0x9517ac40
862d2d98 [9fd456c0] irpStack: ( e, 5) 8bcb2ca0 [ \Driver\AFD] 0x9fc11780
862d6528 [9aded800] irpStack: ( c, 2) 8b127018 [ \FileSystem\NTFS]
862e3230 [00000000] Irp is complete (CurrentLocation 2 > StackCount 1)
862ec248 [862e2040] irpStack: ( d, 0) 8bca4030 [ \FileSystem\Npfs]
862f7d70 [91dd0800] irpStack: ( d, 0) 8bca4030 [ \FileSystem\Npfs]
863011f8 [00000000] Irp is complete (CurrentLocation 2 > StackCount 1)
86327008 [00000000] Irp is complete (CurrentLocation 43 > StackCount 42)
86328008 [00000000] Irp is complete (CurrentLocation 43 > StackCount 42)
86328960 [00000000] Irp is complete (CurrentLocation 43 > StackCount 42)
86329008 [00000000] Irp is complete (CurrentLocation 43 > StackCount 42)
863296d8 [00000000] Irp is complete (CurrentLocation 2 > StackCount 1)
86329960 [00000000] Irp is complete (CurrentLocation 43 > StackCount 42)
89feeae0 [00000000] irpStack: ( e, 0) 8a765030 [ \Driver\ACPI]
8a6d85d8 [99aa1040] irpStack: ( d, 0) 8b127018 [ \FileSystem\NTFS] 0x0000000
8a6dc828 [8bc758c0] irpStack: ( 4, 0) 8b127018 [ \FileSystem\NTFS] 0x0000000
8a6f42d8 [8bc728c0] irpStack: ( 4,34) 8bOb8030 [ \Driver\disk] 0x0000000
8a6f4d28 [8632e6c0] irpStack: ( 4,34) 8bOb8030 [ \Driver\disk] 0x0000000
8a767d98 [00000000] Irp is complete (CurrentLocation 6 > StackCount 5)
8a788d98 [00000000] irpStack: ( f, 0) 0000000 [0000000: Could not read device object or _DEVICE_OBJECT not found
]
8a7911a8 [9fdb4040] irpStack: ( e, 0) 86325768 [ \Driver\DeviceApi]
8bO3c3f8 [0000000] Irp is complete (CurrentLocation 2 > StackCount 1)
8bOb8bc8 [863d6040] irpStack: ( e, 0) 8a78fO30 [ \Driver\vmbus]
```

```txt
8b0c48c0 [91da8040] irpStack: ( e, 5) 8bcb2ca0 [ \Driver\AFD] 0xaala3540
8b118d98 [00000000] Irp is complete (CurrentLocation 9 > StackCount 8)
8b1263b8 [00000000] Irp is complete (CurrentLocation 8 > StackCount 7)
8b174008 [aa0aab80] irpStack: ( 4, 0) 8b127018 [ \FileSystem\NTFS] 0xa15e1c40
8b194008 [aa0aab80] irpStack: ( 4, 0) 8b127018 [ \FileSystem\NTFS] 0xa15e1c40
8b196370 [8b131880] irpStack: ( e,31) 8bcb2ca0 [ \Driver\AFD]
8b1a8470 [00000000] Irp is complete (CurrentLocation 2 > StackCount 1)
8b1b3510 [9fcd1040] irpStack: ( e, 0) 86325768 [ \Driver\DeviceApi]
8b1b35b0 [a4009b80] irpStack: ( e, 0) 86325768 [ \Driver\DeviceApi]
8b1cd188 [9c3be040] irpStack: ( e, 0) 8bc73648 [ \Driver\Beep]
...
```

一些 IRP 已经完成，可能很快会被解除分配，或者已经被解除分配，但由于这种分配来自旁视列表，这些 IRP 尚未被新的 IRP 所替代。

对于每个 IRP，都会显示其地址，以及发出该请求的线程。随后在括号中显示了当前栈位置的主要和次要函数代码。我们可以使用!irp 命令检查任何 IRP。

```txt
kd> !irp 8a6f4d28
Irp is active with 15 stacks 6 is current (= 0x8a6f4e4c)
Mdl=8b14b250: No System Buffer: Thread 8632e6c0: Irp stack trace.
    cmd flg cl Device File Completion-Context
[N/A(0), N/A(0)]
    0 0 00000000 00000000 00000000-00000000

    Args: 00000000 00000000 00000000 00000000
[N/A(0), N/A(0)]
    0 0 00000000 00000000 00000000-00000000

    Args: 00000000 00000000 00000000 00000000
[N/A(0), N/ A(0)]
    0 0 00000000 00000000 0000000-00000000

    Args: 00000000 0QOOOOOOO 19999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999
[N/A(1), N/A(1)]
    14 eO 8bBb83333333333333333333333333333333333333333333333333333333333333333333333333333333333333333333333333333
[IRP_MJ_WRITE(4), N/A(2)]
```

```txt
\Driver\volmgr      fvevol!FvePassThroughCompletionRdpLevel2
        Args: 0004b000 00000000 4b49acdf 00000000
[IRP_MJ_WRITE(4), N/A(0)]
    4 e0 8b122020 00000000 82801a40-00000000 Success Error Cancel
    \Driver\fvevol       rdyboost!SmdReadWriteCompletion
        Args: 0004b000 00000000 2bea0000 00000002
[IRP_MJ_WRITE(4), N/A(0)]
    4 e1 8b118538 00000000 828637d0-00000000 Success Error Cancel pending
    \Driver\rdyboost       iorate!IoRateReadWriteCompletion
        Args: 0004b000 3ffffff 2bea0000 00000002
[IRP_MJ_WRITE(4), N/A(0)]
    4 e0 8b11ab80 00000000 82da1610-8b1240d8 Success Error Cancel
    \Driver\iorate       volsnap!VspRefCountCompletionRoutine
        Args: 0004b000 00000000 2bea0000 00000002
[IRP_MJ_WRITE(4), N/A(0)]
    4 e1 8b124020 00000000 87886ada-89aec208 Success Error Cancel pending
    \Driver\volsnap       NTFS!NtfsMasterIrpSyncCompletionRoutine
        Args: 0004b000 00000000 2bea0000 00000002
[IRP_MJ_WRITE(4), N/A(0)]
    4 e0 8b127018 a6de4bb8 871227b2-9ef8eba8 Success Error Cancel
    \FileSystem\NTFS           FLTMGR!FltpPassThroughCompletion
        Args: 0004b000 00000000 00034000 00000000
[IRP_MJ_WRITE(4), N/A(0)]
    4 1 8b12a3a0 a6de4bb8 00000000-00000000 pending
    \FileSystem\FltMgr
        Args: 0004b000 00000000 00034000 00000000
Irp Extension present at 0x8a6f4fb4:
```

这是一个巨大的 IRP，包含 15 个栈位置（第 6 个为当前位置，在上述输出结果中用粗体字显示，同时调试器也会用>字符突出显示）。此外还会显示每个栈位置的主要和次要函数代码，以及设备对象和完成例程的地址等信息。

下一步是观察 IRP 的目标是哪个设备对象，为此需要针对活跃栈位置的设备对象地址执行!devobj 命令。

```txt
kd> !devobj 8b0b8030
Device object (8b0b8030) is for:
DR0 \Driver\disk DriverObject 8b0a7e30
Current Irp 00000000 RefCount 1 Type 00000007 Flags 01000050
Vpb 8b0fc420 SecurityDescriptor 87dalb58 DevExt 8b0b80e8 DevObjExt 8b0b8578 Dope
8b0fc3d0
ExtensionFlags (0x00000800) DOE_DEFAULT_SD_PRESENT
Characteristics (0x00000100) FILE_DEVICE_SECURE_OPEN
AttachedDevice (Upper) 8b0fc058 \Driver\partmgr
AttachedTo (Lower) 8b0a4d10 \Driver\storflt
Device queue is not busy.
```

最后，可以使用!thread 命令查看发出该 IRP 的线程和进程的详细信息。

```txt
kd> !thread 8632e6c0
THREAD 8632e6c0 Cid 0004.0058 Teb: 00000000 Win32Thread: 00000000 WAIT:
(Executive) KernelMode Non-Alertable
\FileSystem\NTFS FLTMGR!FltpPassThroughCompletion
Args: 0004b000 00000000 00034000 00000000
[IRP_MJ_WRITE(4), N/A(0)]
4 1 8b12a3a0 a6de4bb8 00000000-00000000 pending
```

```txt
\FileSystem\FltMgr
Args: 0004b000 00000000 00034000 00000000
Irp Extension present at 0x8a6f4fb4:
    89aec20c NotificationEvent
IRP List:
    8a6f4d28: (0006,02d4) Flags: 00060043 Mdl: 8b14b250
Not impersonating
DeviceMap                  87c025b0
Owning Process          86264280      Image:        System
Attached Process         N/A               Image:        N/A
Wait Start TickCount       8083              Ticks: 1 (0:00:00:00.015)
Context Switch Count       2223             IdealProcessor: 0
UserTime                          00:00:00.000
KernelTime                          00:00:00.046
Win32 Start Address nt!ExpWorkerThread (0x81e68710)
Stack Init 89aecca0 Current 89aebeb4 Base 89aed000 Limit 89aea000 Call 00000000
Priority 13 BasePriority 13 PriorityDecrement 0 IoPriority 2 PagePriority 5
```

## 6.4.3 针对单层硬件驱动程序的 I/O 请求

本节将跟踪针对单层内核模式设备驱动程序的 I/O 请求。此类驱动程序的典型 IRP 处理场景如图 6-18 所示。

![](images/page_451_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["用户模式"] --> B["内核模式"]
  B --> C["(2) 验证请求"]
  C --> D["(3) 分发例程"]
  D --> E["(4) 启动I/O例程"]
  E --> F["(6) ISR"]
  E --> G["(8) DPC例程"]
  G -.-> H["(9) 特殊的内核APC"]
  
  subgraph RequestLine["RequestLine程上下文"]
    I["(5) 设备中断"]
    J["(7) DPC (软件) 中断"]
  end
  
  subgraph MyDriver_sys["MyDriver.sys"]
    K["MyDriver.sys"]
  end
```
</details>

图 6-18 硬件驱动程序的典型单层 I/O 请求处理过程

在深入介绍图 6-18 所示的每个步骤前，首先将按顺序提供一些通用的说明。

（1）图 6-18 中有两种水平分隔线。第一种（实线）代表用户模式和内核模式之间的常规划分。第二种（虚线）分隔了在请求线程上下文中运行，以及在任意线程上下文中运行的代码。对这些上下文的定义如下。

发出请求的线程上下文区域代表执行线程正是最初请求该 I/O 操作的线程。这一点很重要，因为如果正是这个线程最初发起了调用，那么这意味着进程上下文也就是初始进程的上下文。因此适用于该 I/O 操作的、包含了用户缓冲区的用户模式地址空间可以直接访问。

任意线程上下文区域代表运行这些函数的可以是任何线程。更具体来说，很大概率并不是最初发出请求的线程，因此可见的用户模式进程地址空间很可能并非初始地址空间。在这个上下文中，使用用户模式地址访问用户的缓冲区将会是一种灾难性的做法。下一节将介绍这种情况的处理方式。

![](images/page_452_image_4.webp)

注意 对图 6-18 中所示步骤的解释将说明这些分隔线为何在图中所处的位置。

（2）大方框包裹的4个小方块（分别为分发例程、启动I/O例程、ISR和DPC例程）代表驱动程序提供的代码。所有其他小方块对应的内容均由系统提供。
（3）图 6-18 中会假设硬件设备可以一次处理一个操作，很多类型的设备属于这种情况。就算设备可以处理多个请求，操作的基本流程也是类似的。

图 6-18 所示的事件处理顺序如下。

（1）客户端应用程序调用一个 Windows API，如 ReadFile。ReadFile 调用原生 NtReadFile（位于 Ntdll.dll 中），借此将该线程转换至执行体 NtReadFile 的内核模式（本章前文已经讨论过这个步骤）。
(2) NtReadFile 中实现的 I/O 管理器针对该请求执行一些合理性检查, 例如客户端提供的缓冲区是否可以通过正确的页面保护机制访问。随后, I/O 管理器将 (使用所提供的文件句柄) 定位相关驱动程序、分配并初始化一个 IRP、为该 IRP 使用 IoCallDriver, 以及将驱动程序调用到相应的分发例程 (本例中对应于 IRP\_MJ\_READ 索引)。
(3) 这是驱动程序首次看到该 IRP。这个调用通常会涉及发出申请的线程, 唯一可以不这样做的方法是由上层筛选器保存该 IRP, 并稍后通过另一个线程调用 IoCallDriver。为了更全面地讨论, 此处我们会假设实际情况并非如此 (并且对于涉及硬件设备的大部分场景, 也不会出现这种情况, 哪怕存在上层筛选器, 也会在同一个线程中执行某些处理工作并立即调用下层驱动程序)。驱动程序中的分发读取回调承担两个任务: 首先, 负责执行 I/O 管理器无法进行的更多检查, 因为 I/O 管理器并不知道每个请求真正的实际含义。例如驱动程序可能会检查为读取或写入操作提供的缓冲区是否足够大, 或者对于 DeviceIoControl 操作驱动程序会检查所提供的 I/O 控制代码是否可以得到支持。如果此类检查失败, 驱动程序会使用失败状态完成该 IRP (IoCompleteRequest) 并立即返回。如果检查成功, 驱动程序会调用自己的启动 I/O 例程来发起操作。然而, 如果硬件设备当前正忙 (忙于处理上一个 IRP), 那么该 IRP 会被插入由驱动程序管理的队列中, 并在不完成该 IRP 的前提下返回一个 STATUS\_PENDING 状态。I/O 管理器会通过 IoStartPacket 函数适应这样的场景, 该函数会检查设备对象中的 “忙碌” 位, 如果设备正忙, 则会将 IRP 加入队列 (该队列也是设备对象结构的一部分)。如果设备不忙, 则会将设备位设置为忙碌, 然后调用已注册的启动 I/O 例程 (别忘了, 驱动程序对象中就有这样的成员, 并且可能已经在 DriverEntry 中进行了初始化)。就算驱动程序选择不使用 IoStartPacket, 也可能会遵循类似的逻辑。

(4) 如果设备不忙, 将直接从分发例程调用启动 I/O 例程, 这意味着目前依然在发出该调用的请求方线程内执行。然而图 6-18 所示的启动 I/O 例程是在任意线程上下文中调用的，当讨论到第（8）步的 DPC 例程时就会知道，常规情况下确实会如此。这个启动 I/O 例程的作用是获取与 IRP 有关的参数，并使用它们对硬件设备编程（例如使用 WRITE\_PORT\_UCHAR、WRITE\_REGISTER\_ULONG 等 HAL 硬件访问例程写入其端口或寄存器）。当启动 I/O 完成后，调用将会返回，驱动程序中不再运行特殊代码，硬件开始“执行自己的任务”。当硬件设备开始工作时，同一个线程可能向设备发出了更多请求（如果使用异步操作），或者其他线程打开了指向该设备的句柄。此时分发例程会意识到设备正忙，因此将 IRP 插入 IRP 队列（如上所述，实现这一目标的方式之一是调用 IoStartPacket）。

（5）设备完成当前操作后，将产生一个中断。内核陷阱处理程序会将被选中执行该中断的 CPU 上当前执行的任意线程的 CPU 上下文保存起来，然后将该 CPU 的 IRQL 提升至中断所关联的 IRQL（DIRQL），并跳转至该设备注册的 ISR。

(6) 运行在设备 IRQL（高于 2）的 ISR 会执行尽可能少的工作，告诉设备停止中断信号，并获取硬件设备的状态或其他必要信息。在它最后一步的操作中，ISR 会将需要在更低 IRQL 下进一步处理的 DPC 加入队列。使用 DPC 执行大部分设备服务，这种做法的优势在于在开始处理较低优先级 DPC 之前，IRQL 介于设备 IRQL 和 DPC/分发 IRQL（2）之间的、产生了阻塞的中断都是被允许的。因此中间优先级的中断可比不这样做时更迅速地得到服务，进而有助于降低系统延迟。

（7）中断解除后，内核会注意到 DPC 队列非空，因此会在 IRQL DPC\_LEVEL（2）上使用软件中断跳转至 DPC 处理环路。

（8）最终，DPC 被从队列中移出，并在 IRQL 2 下执行，通常会执行如下两个主要操作。

获取队列中的下一个 IRP（如果存在的话），并为设备启动新操作。为此，首先会防止设备闲置太长时间。如果分发例程使用了 IoStartPacket，那么 DPC 例程将会调用对应的 IoStartNextPacket，仅此而已。如果有 IRP 可用，将从 DPC 调用启动 I/O 例程。因此一般情况下，启动 I/O 例程可以从任意线程上下文调用。如果队列中没有其他 IRP，设备将被标记为不忙，也就是说已经准备好处理收到的下一个请求。
完成 IRP，其操作已经由驱动程序调用 IoCompleteRequest 完成。随后驱动程序将不再负责处理该 IRP，也不应再接触该 IRP，因为这个 IRP 可能在调用完成后随时释放。IoCompleteRequest 将调用已注册的任何完成例程。最后，I/O 管理器将释放该 IRP（实际上是使用它自己所拥有的一个完成例程来释放的）。

（9）操作完成后，最初发出请求的线程需要获得通知。由于执行 DPC 的当前线程是任意线程，而非使用初始进程地址空间的初始线程，为了能够在发出请求的线程上下文中执行代码，需要对该线程发出一个特殊的内核 APC。APC 是一种函数，可用于强制在特定线程的上下文中执行。当发出请求的线程得到 CPU 时间后，将优先执行这个特殊的内核 APC（位于 IRQL APC\_LEVEL=1 下），进而执行所需的工作，例如解除线程的等待状态，为注册到异步操作的事件发送信号等（APC 的相关内容参见卷 2 第 8 章）。

关于 I/O 完成还有一个问题需要注意:异步 I/O 函数 ReadFileEx 和 WriteFileEx 允许调用方将回调函数作为参数提供。如果调用方这样做，I/O 管理器会将用户模式 APC 加入调用方的线程 APC 队列，并将其作为 I/O 完成前执行的最后一个步骤。该功能使得调用方可以指定 I/O 请求完成或取消之后要调用的子例程。用户模式 APC 完成例程是在发出请求的线程上下文中执行的，且只有在该线程进入可警告的等待状态后才会发出（通过调用诸如 SleepEx、WaitForSingleObjectEx 或 WaitForMultipleObjectsEx 等函数）。

## 1. 用户地址空间缓冲区访问

IRP 的处理过程涉及 4 个主要驱动程序函数，如图 6-18 所示。这些例程中的部分或全部可能需要访问客户端应用程序提供的、位于用户空间中的缓冲区。当应用程序或设备驱动程序使用 NtReadFile、NtWriteFile 或 NtDeviceIoControlFile 系统服务（或使用这些服务相对应的 Windows API 函数，即 ReadFile、WriteFile 和 DeviceIoControl）间接创建了 IRP 后，将通过 IRP 主体的 UserBuffer 成员提供指向用户缓冲区的指针。然而直接访问该缓冲区的做法只能在发出申请的线程上下文中（此时客户端进程的地址空间可见）以及 IRQL0 下（可照常进行换页）进行。

正如上一节所述，只有分发例程满足在发出申请的线程上下文中以 IRQL 0 运行这一条件。但大部分时候并非这种情况，实际上可能由上层筛选器保存了 IRP，并且未能立即向下传递，也许会稍后使用另一个不同线程向下传递，甚至可能最终是在 CPU 的 IRQL 为 2 或更高的状态下进行的。

另外 3 个函数（启动 I/O、ISR、DPC）明显是在任意线程（即任何一个线程）中运行的，并且其 IRQL 为 2（ISR 的 DIRQL）。大部分情况下，从这些例程中的任一个直接访问用户缓冲区是一种致命做法，原因如下。

（1）由于 IRQL 为 2 或更高，因此无法进行换页。由于用户缓冲区（或缓冲区的一部分）可能已经被换出，直接访问未驻留在物理内存中的页面会导致系统崩溃。
(2) 由于执行这些函数的线程可能是任意线程, 因此可见的将会是随机的进程地址空间, 此时初始用户的地址毫无意义, 并可能导致访问冲突, 或者更糟糕的情况, 导致访问了某个随机进程 (执行那一刻所运行任意线程的父进程) 的数据。

显然，我们必须能通过某种安全的方式在所有上述例程中访问用户缓冲区。I/O 管理器通过繁重的工作提供了两个选项:缓冲的 I/O（buffered I/O）和直接 I/O（direct I/O）。此外还有两者皆非的 I/O（neither I/O）这个第三选项，但这其实并不是真正的选项。对于这种 I/O，I/O 管理器不进行任何特殊处理，由驱动程序自行处理相关问题。

驱动程序会通过下列方式选择具体方法。

（1）对于读取和写入请求（IRP\_MJ\_READ 和 IRP\_MJ\_WRITE），会为设备对象（DEVICE\_OBJECT）设置 Flags 成员（并包含一个 OR 布尔操作，以避免干扰其他标志），该成员会被设置为 DO\_BUFFERED\_IO（缓冲的 I/O）或 DO\_DIRECT\_IO（直接 I/O）。如果未设置任何标志，则暗示着使用两者皆非的 I/O。[DO 是设备对象（device Object）的缩写。]

(2) 对于设备 I/O 控制请求 (IRP\_MJ\_DEVICE\_CONTROL)，将使用 CTL\_CODE 宏构造每个控制代码，并通过其中的某些位代表缓冲的具体方法。这意味着缓冲方法可以针对每个控制代码分别设置，这一点非常有用。

下文将详细介绍每种缓冲方法。

（1）缓冲的 I/O。对于缓冲的 I/O，I/O 管理器会分配一个镜像缓冲区，其大小等于用户缓冲区在非换页池中的大小，其中存储了指向 IRP 主体中 AssociatedIrp.SystemBuffer 成员内新建缓冲区的指针。图 6-19 显示了一个读取操作的缓冲的 I/O 所经历的主要阶段（写入操作与此类似）。

驱动程序可通过任何线程，在任何 IRQL 下访问系统缓冲区（图 6-19 中的地址 q）。

该地址位于系统空间，意味着其对任何进程上下文均有效。

该缓冲区由非换页池分配，因此不会出现页面错误。

![](images/page_455_image_3.webp)

图 6-19 缓冲的 I/O

对于写入操作，在创建 IRP 时，I/O 管理器会将调用方的缓冲区数据复制到已分配的缓冲区。对于读取操作，当 IRP 完成时，I/O 管理器会（使用一个特殊的内核 APC）将已分配缓冲区中的数据复制到用户的缓冲区内，随后释放已分配的缓冲区。

缓冲的 I/O 无疑是非常易用的，因为几乎所有工作都由 I/O 管理器完成。但这种 I/O 最主要的不足之处在于始终需要复制数据，对于较大的缓冲区来说，效率会受到影响。缓冲的 I/O 通常会用于缓冲区大小不超过一个页面（4KB），并且设备不支持直接内存访问（DMA）的情况，因为可以使用 DMA 将数据从设备传输到 RAM，或从 RAM 传输到设备，并且全程无须 CPU 介入。但是缓冲的 I/O 这种方法始终需要借助 CPU 复制数据，进而使得 DMA 失去了价值。

(2) 直接 I/O。直接 I/O 提供了一种让驱动程序无须进行任何复制操作, 即可直接访问用户缓冲区的功能。图 6-20 显示了一个读取或写入操作的直接 I/O 所经历的主要阶段。

当 I/O 管理器创建 IRP 时，会调用 MmProbeAndLockPages 函数（已在 WDK 中文档化）将用户的缓冲区锁定在内存中（即使其不可换页）。I/O 管理器会以内存描述符列表（MDL）的形式存储有关内存的描述信息，MDL 这种结构描述了被缓冲区使用的物理内存，其地址存储在 IRP 主体的 MdlAddress 成员中。执行 DMA 的设备只需要获得缓冲区的物理描述，通过 MDL 就足以操作此类设备。然而如果有驱动程序必须访问缓冲区的内容，则可使用 MmGetSystemAddressForMdlSafe 函数将缓冲区映射至系统的地址空间，并传入所提供的 MDL。借此生成的指针（图 6-20 中的 q）可以在任何进程上下文（因为那是一个系统地址）和任何 IRQL 中（缓冲区无法被换出）安全地使用。这等于对用户缓冲区进行了双重映射，用户的直接地址（图 6-20 中的 p）只能从原始进程上下文中使用，而到系统空间的第二次映射使其可在任何上下文中使用。IRP 完成后，I/O 管理器会调用 MmUnlockPages（已在 WDK 中文档化）解锁缓冲区（使其再次可换页）。

![](images/page_456_image_3.webp)

<details>
<summary>text_image</summary>

内核空间
n
p
用户缓冲区
用户空间
</details>

（1）用户客户端分配缓冲区并调用读取或写入操作

![](images/page_456_image_5.webp)

<details>
<summary>text_image</summary>

内核空间
MDL
RAM
用户缓冲区
用户空间
</details>

（2）I/O管理器锁定用户在RAM中的缓冲区，并将该缓冲区映射至系统空间

![](images/page_456_image_7.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph InternalSpace["内核空间"]
    direction TB
  A1["数据"] --> B1["RAM"]
  A2["用户空间"] --> B2["RAM"]
  A3["数据"] --> B3["RAM"]
  A4["数据"] --> B4["RAM"]
  end
  
  subgraph UserSpace["用户空间"]
    direction TB
  B1 --> B4["RAM"]
  B2 --> B4["RAM"]
  B3 --> B5["RAM"]
  B4 --> B6["RAM"]
  end
  
  InternalSpace -->|n,q| UserSpace
  UserSpace -->|n,p| InternalSpace
```
</details>

(3) 驱动程序使用系统地区读取/写入内核缓冲区

图 6-20 直接 1/O

因为无须进行复制，直接 I/O 很适合大缓冲区（超过一个页面），尤其适合 DMA 传输（也是因为无须复制）。

(3) 两者皆非的 I/O。对于两者皆非的 I/O，I/O 管理器并不执行任何缓冲区管理工作，这些工作将留给设备驱动程序自行处理，例如可选择手动执行类似于 I/O 管理器所执行的其他类型的缓冲区管理工作。某些情况下，只需要访问分发例程中的缓冲区就足够了，因此驱动程序可能立即结束两者皆非的 I/O。两者皆非的 I/O 的主要优势在于零开销。

如果驱动程序使用两者皆非的 I/O 访问可能位于用户空间中的缓冲区，此时必须特别小心，要确保缓冲区地址是有效的，并且不会引用到内核模式内存。虽然可以用极为安全的方式传递标量值，但很少有驱动程序只需要传递一个标量值就够了。如果不能保证这一点，可能导致系统崩溃或安全漏洞，使得应用程序能够访问到内核模式内存，或将代码注入内核。内核提供给驱动程序的 ProbeForRead 和 ProbeForWrite 函数可以验证缓冲区是否完全驻留在地址空间中用户模式的部分内。为避免引用了无效用户模式地址所导致的崩溃，驱动程序可以访问使用结构化异常处理（Structured Exception Handling，SEH）保护的用户模式缓冲区（在 C/C++ 中，这也称为 try/\_except 块）。SEH 可以捕捉无效的内存错误，并将其转换为错误代码，随后返回给应用程序（有关 SEH 的详情，请参阅卷 2 第 8 章）。此外，驱动程序也应将所有数据输入捕获到内核缓冲区，而非依赖用户模式地址，因为调用方始终可以在驱动程序的支持下修改数据，哪怕内存地址本身依然是有效的。

## 2. 同步

驱动程序对全局驱动程序数据和硬件寄存器的访问必须同步，原因有两点:其一，驱动程序的执行可能被其他高优先级线程抢占，而时间片（量程）有可能到期或被更高 IRQL 的中断所打断；其二，在多处理器系统（很普遍）中，Windows 可以在多颗处理器上并行地运行驱动程序代码。

如果不进行同步，那么有可能造成破坏，例如当调用方发起一个 I/O 操作时，运行于被动 IRQL（0）的设备驱动程序代码（例如分发例程）可能被设备中断所打断，导致设备驱动程序的 ISR 会在设备驱动程序正在运行的情况下开始执行。如果设备驱动程序修改了 ISR 本来也想要修改的数据，例如设备寄存器、堆存储或静态数据，那么当 ISR 开始执行时，这些数据将被损坏。

为避免这种情况，针对 Windows 编写的设备驱动程序必须对所有能在多个 IRQL 上访问的任何数据进行同步的访问。在试图更新共享的数据前，设备驱动程序必须将所有其他线程（或 CPU，如果是多处理器系统）锁定在外，防止它们更新同一个数据结构。

在单 CPU 系统中，只要将不同 IRQL 下运行的两个或更多函数同步，以及将此类函数的 IRQL（KeRaiseIrql）提升至这些函数执行所用的最高 IRQL 即可。例如，如果要在一个分发例程（IRQL 0）和一个 DPC 例程（IRQL 2）之间进行同步，在访问共享数据前，需要将分发例程的 IRQL 提升至 2。如果需要在 DPC 和 ISR 之间同步，可将 DPC 的 IRQL 提升至设备 RQL（当 PnP 管理器向驱动程序告知一个设备所连接的硬件资源时，会向驱动程序提供这些信息）。在多处理器系统中，光提升 IRQL 还不够，因为其他例程（如 ISR）可能通过其他 CPU 获得了服务（别忘了，IRQL 是 CPU 的属性，而非全局系统属性）。

为了允许高 IRQL 跨 CPU 同步, 内核提供了一个特殊的同步对象——旋转锁 (spinlock)。由于会用在驱动程序的同步过程中, 因此我们在这里简要介绍旋转锁。(旋转锁的相关介绍见卷 2 第 8 章。) 大体上, 旋转锁的意义类似于一种互斥体 (mutex, 见卷 2 第 8 章), 可供一段代码访问共享的数据, 但两者的工作原理和用法有较大差异。表 6-3 总结了互斥体和旋转锁之间的差别。

表 6-3 互斥体和旋转锁之间的差别

|  | 互斥体 | 旋转锁 |
| --- | --- | --- |
| 同步的本质 | 任意数量的线程中,只有一个线程被允许进入关键区域并访问共享的数据 | 任意数量的CPU中,只有一颗CPU被允许进入关键区域并访问共享的数据 |
| 可用的IRQL | $\geqslant$ DISPATCH_LEVEL(2) | $\geqslant$ DISPATCH_LEVEL(2) |
| 等待类型 | 常规。即不会在等待时浪费CPU周期 | 忙碌。即在被释放前,CPU将持续测试旋转锁位 |
| 所有权 | 拥有者线程会被追踪,允许递归获取 | CPU拥有者不被追踪,递归获取会导致死锁 |

旋转锁只是内存中的一个位，可被原子测试（atomic test）和修改操作访问。旋转锁可能被 CPU 所拥有或者是自由的（不具备所有者）。见表 6-3，如果要在较高 IRQL（≥2）时实现同步，旋转锁是必须有的，因为互斥体无法用于需要调度器的情况，而之前已经讨论过，调度器无法在 IRQL 为 2 或更高的 CPU 上唤醒。因此对旋转锁的等待是一种很忙碌的等待操作:线程无法进入常规等待状态，因为这需要调度器被唤醒并切换至该 CPU 上的其他线程。

通过 CPU 获得旋转锁，这始终是一个包含两个步骤的操作。首先，IRQL 会被提升至与即将发生同步的对象相同的 IRQL，也就是说，需要提升至所有需要同步执行的函数中最高的那个 IRQL。例如分发例程（IRQL 0）和 DPC（IRQL 2）之间的同步就需要将 IRQL提升至 2，DPC（IRQL 2）和 ISR（DIRQL）之间的同步需要将 IRQL 提升至 DIRQL（特定中断的 IRQL）。其次，旋转锁会试图通过原子测试的方式获取并设置旋转锁位。

![](images/page_458_image_3.webp)

注意 上述有关旋转锁获取过程的介绍有所简化，忽略了与此处讨论无关的一些细节。有关旋转锁的详细介绍参见卷2第8章。

下面将要介绍获得了旋转锁的函数决定进行同步时所处的 IRQL。

简化后的旋转锁获取过程所涉及的两个步骤如图 6-21 所示。

当在 IRQL 2 同步 [例如在分发例程和 DPC 之间, 或在一个 DPC 和另一个 DPC (当然,

第二个 DPC 运行在另一颗 CPU 上）之间] 时，内核提供了 KeAcquireSpinLock 和 KeReleaseSpinLock 函数（还有其他一些变体，详见卷 2 第 8 章）。这些函数执行了图 6-21 中“相关 IRQL”为 2 时对应的步骤。此时驱动程序必须分配一个旋转锁（KSPIN\_LOCK，32 位系统上仅 4 字节，64 位系统上为 8 字节），这个旋转锁通常位于设备扩展（其中保存了驱动程序为设备管理的数据）中，并会使用 KeInitializeSpinLock 进行初始化。

对于任意函数（例如 DPC 或分发例程）和 ISR 之间的同步，必须使用另一种函数。每个中断对象（KINTERRUPT）内部都保存了一个旋转锁，这是在 ISR 执行之前获得的（这

![](images/page_458_image_10.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["提升相关IRQL"] --> B["测试并设置Spinlock位"]
  B --> C{"之前被清除过吗?"}
  C -->|是| D["该CPU现在拥有旋转锁"]
  C -->|否| B
```
</details>

图 6-21 旋转锁的获取

意味着同一个ISR无法在其他CPU上并发运行)。此时的同步需要这种特殊的旋转锁（无须另外分配一个)，该旋转锁可通过KeAcquireInterruptSpinLock函数间接获得，并可使用KeReleaseInterruptSpinLock释放。另一个选项是使用KeSynchronizeExecution函数，该函数可接受驱动程序提供的回调函数，并会在中断旋转锁的获取和释放之间调用。

至此，我们了解到，尽管 ISR 需要特别注意，但设备驱动程序所使用的任何数据都可能被运行在另一颗处理器上的同一个设备驱动程序（或某一个函数）所访问。因此设备驱动程序代码在使用任何全局或共享数据，或对物理设备本身进行任何方式的访问时，必须以同步的方式访问，这一点非常重要。

## 6.4.4 针对分层驱动程序的 I/O 请求

6.4.2 节中的 “IRP 流程” 部分介绍了驱动程序处理 IRP 时的常规选项，并重点介绍了标准的 WDM 设备节点。前一节介绍了对于由单一设备驱动程序控制的简单设备，其 I/O 请求是如何处理的。对于基于文件的设备，或对于其他层驱动程序的请求，I/O 处理过程基本类似，但也值得进一步看看以文件系统驱动程序为目标的请求。图 6-22 显示了一个大幅简化后的示意图，概括介绍了异步 I/O 请求如何经过分层驱动程序最终到达非硬件的设备这一主要目标。这里使用了由文件系统控制的磁盘作为例子。

再一次，I/O 管理器收到请求后创建代表该请求的 IRP。不过这一次请求包会传递给文件系统驱动程序。此时，该文件系统驱动程序针对 I/O 操作拥有极大的控制力。根据调用方发出的请求类型，文件系统可以将同一个 IRP 发送给磁盘驱动器，或额外生成 IRP 并单独发送给磁盘驱动器。

![](images/page_459_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["客户端进程"] --> B["I/O管理器"]
  B --> C["文件系统驱动程序"]
  C --> D["卷管理器"]
  
  subgraph UserMode ["用户模式内核模式"]
    direction TB
  A --> E["(1) 调用I/O服务"]
  B --> F["(2) I/O管理器创建IRP，填充第一个IRP栈位置，并调用文件系统驱动程序"]
  C --> G["(3) 文件系统驱动程序填充第二个IRP栈位置，并调用卷管理器"]
  D --> H["(4) 将IRP向下发送至磁盘驱动程序（或IRP队列）并返回"]
  D --> I["(5) 返回I/O待处理状态"]
    J["(6) 返回I/O待处理状态"] -.-> C
    K["(7) 返回I/O待处理状态"] -.-> B
  end
  
  L["当前"] --> M["IRP"]
  N["当前"] --> O["IRP"]
```
</details>

图 6-22 将异步请求添加到分层驱动程序的队列中

如果文件系统收到的请求可以转换为直接作用于一个设备的请求，那么很可能会复用同一个 IRP。举例来说，如果某个应用程序发出一个读取请求，需要读取卷上所存储的一个文件的前 512 字节，NTFS 文件系统会直接调用卷管理器驱动程序，要求它从卷上该文件的起始位置开始读取一个扇区的内容。

当磁盘控制器的 DMA 适配器完成数据传输后，磁盘控制器会在主机上产生中断，导致该磁盘控制器的 ISR 开始运行，进而请求一个 DPC 回调以完成该 IRP，如图 6-23 所示。

![](images/page_459_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["磁盘驱动程序"] --> B["卷管理器"]
  B --> C["文件系统驱动程序"]
  C --> D["I/O管理器"]
  D --> E["客户端进程"]
  
  subgraph Internal Control Mode
    direction TB
    F["用户模式"] -.-> G["内核模式"]
  end
  
  subgraph Internal Control Mode Details
    direction TB
    H["(1) 发生设备级中断。磁盘驱动程序为该中断提供服务并将DPC放入完成I/O队列中，随后会返回至当前IRP栈位置并调用卷管理器"]
    I["(2) 卷管理器执行必要的清理操作"]
    J["(3) 文件系统驱动程序执行必要的清理操作"]
    K["IRP"]
    L["当前"]
  end
  
  style A fill:#fff,stroke:#333,stroke-width:2px
```
</details>

图 6-23 分层 I/O 请求的完成

复用单一 IRP 的另一种方法是, 文件系统可以针对同一个 I/O 请求建立一组相互关联并且可以并行工作的 IRP。举例来说，如果要从文件中读取的数据分散在磁盘上不同位置，文件系统驱动程序即可创建多个 IRP，每一个 IRP 从磁盘上不同扇区读取所请求的部分数据。这种队列方式如图 6-24 所示。

![](images/page_460_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["客户端进程"] --> B["I/O管理器"]
  B --> C["文件系统驱动程序"]
  C --> D["卷管理器"]
  D --> E["(6) 返回I/O等待处理状态"]
  D --> F["(5) 返回I/O等待处理状态"]
  B --> G["(7) 返回I/O等待处理状态"]
  G --> H["(1) 调用I/O服务"]
  H --> B
  C --> B
  D --> B
  E -.-> I["(2) I/O管理器创建IRP，填充第一个IRP栈位置，并调用文件系统驱动程序"]
  F -.-> J["(3) 文件系统驱动程序创建相关IRP，并调用卷管理器一次或多次"]
  F -.-> K["(4) 向磁盘驱动程序发送IRP并返回"]
```
</details>

图6-24 相关IRP组成的队列

文件系统驱动程序会将这些相关的 IRP 提供给卷管理器，由卷管理器发送给磁盘设备驱动程序，并加入磁盘设备的队列中。这些 IRP 一次处理一个，文件系统驱动程序会跟踪所返回的数据。当所有相关联的 IRP 完成后，I/O 系统便会完成最初的 IRP 并返回给调用方，如图 6-25 所示。

![](images/page_460_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["磁盘驱动程序"] --> B["卷管理器"]
  B --> C["文件系统驱动\n程序"]
  C --> D["I/O管理器"]
  D --> E["客户端进程"]
  
  subgraph UserMode ["用户模式"]
    F["内核模式"]
  end
  
  subgraph InternalChannelMode ["内核模式"]
    G["(1) 在传输了一个IRP的数据后，设备发出中断，磁盘驱动程序为中断提供服务并将DPC放入队列，该DPC将针对设备启动下一个IRP并调用I/O管理器完成第一个IRP"]
  end
  
  subgraph IRPProcess ["IRP流程"]
    H["(2) 重复第 (1) 步，完成IRP 2到IRP n，每次完成后由卷管理器执行清理工作"]
    I["(3) 重复第 (2) 步，完成IRP 2到IRP n，每次完成后由文件系统驱动程序执行清理工作"]
  end
  
  E -.-> F
  D -.-> I
```
</details>

图 6-25 相关联 IRP 的完成

![](images/page_461_image_2.webp)

注意 所有负责管理基于磁盘的文件系统的 Windows 文件系统驱动程序，都是一个深度至少为 3 层的驱动程序栈的一部分。其中文件系统驱动程序位于顶层，中间是卷管理器，磁盘驱动程序位于底层。此外任意数量的筛选器驱动程序可分布在这些驱动程序的上层或下层。明确起见，上述分层 I/O 请求的范例仅包含一个文件系统驱动程序和卷管理器驱动程序，详细信息请参阅卷 2 第 12 章。

## 6.4.5 线程无关 I/O

在截至目前讨论的 I/O 模型中，IRP 需要在发起该 I/O 的线程中排队，并由 I/O 管理器向线程发出一个 APC 宣告该 IRP 的完成，借助这种方式，才能让 I/O 完成时的处理过程访问特定于进程和特定于线程的上下文。特定于线程的 I/O 处理通常在性能和缩放性方面可以满足大部分应用程序的需求，但 Windows 还通过两种机制提供了对线程无关 I/O（thread-agnostic I/O）的支持:一种是 I/O 完成端口，详见 6.4.7 节；另一种是将用户缓冲区锁定在内存中，并将其映射至系统地址空间。

借助 I/O 完成端口, 应用程序可以决定自己什么时候需要检查 I/O 的完成情况。借此, 发出 I/O 请求的线程即可置身事外, 因为其他任何线程都可以执行完成请求。这样就不再需要在特定线程的上下文中完成 IRP, 而是可以在能够访问该完成端口的任何线程的上下文中完成。

类似地，通过被锁定的用户缓冲区及其在内核中的映射，我们就不再需要发起请求的线程所对应的内存地址空间，因为内核可以从任意上下文访问所需内存。具备 SeLockMemoryPrivilege 特权的应用程序可使用 SetFileIoOverlappedRange 启用该机制。

对于使用了 I/O 完成端口和使用 SetFileIoOverlappedRange 设置文件缓冲区的 I/O，I/O 管理器会将这些 IRP 与请求所针对的文件对象关联在一起，而非与发起请求的线程关联在一起。WinDbg 的!fileobj 扩展可以为使用这些机制的文件对象显示 IRP 列表。

下一节我们将介绍如何借助线程无关 I/O 增强 Windows 中应用程序的可靠性和性能。

## 6.4.6 I/O的取消

IRP 的处理可通过多种方式进行，并且 I/O 请求可通过多种方法完成，但很多 I/O 处理操作实际上以被取消而结束，并未真正完成。例如，设备可能在 IRP 依然活动时需要移除，或者用户可能主动取消设备需要长时间执行的操作（如网络操作）。此外，如果线程和进程终止，也将需要取消 I/O。当线程退出时，与该线程关联的 I/O 必须取消。这是因为 I/O 操作已经不再必要，而在未处理完的 I/O 完成之前，线程还无法被删除。

为了提供流畅的用户体验，Windows I/O 管理器需要与驱动程序配合来高效、可靠地处理这种请求。驱动程序在管理此类需求时，会调用 IoSetCancelRoutine 注册一个取消例程，将其用于可取消的 I/O 操作（通常来说，此类操作依然在队列中，只不过尚未开始执行），随后即可被 I/O 管理器调用，进而取消对应的 I/O 操作。当驱动程序在这些场景中无法扮演应有的角色时，用户将会遇到无法终止的进程，看起来这些进程已经消失了，但在任务管理器或 Process Explorer 中它们依然存在。

## 1. 用户发起的 I/O 取消

大部分软件使用一个线程来处理用户界面（UI）输入，并用一个或多个线程执行包括 I/O 在内的各种工作。在某些情况下，当用户希望取消一个自己通过 UI 发起的操作时，应用程序可能需要取消尚未处理的 I/O 操作。很快就能完成的操作可能并不需要取消，但对于需要花费大量时间的操作（例如大量数据传输或网络操作），Windows 为同步和异步操作均提供了取消功能。

（1）取消同步 I/O。线程可以调用 CancelSynchronousIo，只要设备驱动程序支持，借此甚至可以取消创建（打开）操作。Windows 中的很多驱动程序均支持该功能，例如管理网络文件系统（如 MUP、DFS 和 SMB）的驱动程序即可取消打开网络路径的操作。
(2) 取消异步 I/O。线程可以调用 CancelIo 取消自己尚未完成的异步 I/O。通过调用 CancelIoEx，线程即可取消同一个进程内、针对特定文件句柄的所有异步 I/O，而无须考虑操作是哪个线程发起的。CancelIoEx 还适用于通过前文提到的 Windows 对线程无关 I/O 的支持关联到 I/O 完成端口的操作，这是因为 I/O 系统会将未处理 I/O 与完成端口链接起来，借此跟踪完成端口的未处理 I/O。

同步 I/O 和异步 I/O 的取消如图 6-26 和图 6-27 所示。(对于驱动程序来说, 所有取消操作的处理都是相同的。)

![](images/page_462_image_8.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["应用程序"] --> B["Create File"]
  A --> C["CancelSynchronous"]
  B --> D["I/O管理器"]
  C --> D
  D --> E["驱动程序"]
  E --> F["取消例程"]
  F --> G["(5) 驱动程序返回\nSTATUS_CANCELLED"]
  D -->|立即返回| B
  D -->|调用取消例程| H["(4) I/O管理器试图取消\nT1的同步I/O"]
  B -.->|传递给应用的状态| A
  C -.->|(2) T2传递T1的句柄| A
```
</details>

图 6-26 同步 I/O 的取消

## 2. 线程终止时的 I/O 取消

此外当线程退出时，无论是直接退出，还是因为线程所属进程终止（这会导致进程中的所有线程退出）而退出，I/O 都必须取消。由于每个线程都有一个与自己关联的 IRP 列表，I/O 管理器可以查看该列表，寻找可取消的 IRP 然后将其取消。与 CancelIoEx 不同，此时在返回前并不需要等待 IRP 被取消，在所有 I/O 取消之前，进程管理器并不允许处理线程终止操作。因此如果驱动程序取消 IRP 时失败，在系统关机前，进程和线程对象将依然维持在已分配状态。

![](images/page_463_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["应用程序"] --> B["ReadFile (Ex)"]
  A --> C["CancellloEx"]
  B --> D["I/O管理器"]
  C --> D
  D --> E["驱动程序"]
  E --> F["取消例程"]
  F --> G["驱动程序"]
  
  subgraph Details
    direction TB
    B ---|"传递给应用的状态"| A
    C ---|"传递文件句柄"| B
    C ---|"I/O管理器试图针对该句柄\n取消所有未处理的I/O"| C
    D ---|"立即返回"| B
    D ---|"(5) 驱动程序返回\nSTATUS_CANCELLED"| E
    D ---|"(4) 调用取消例程"| F
  end
```
</details>

图 6-27 异步 I/O 的取消

![](images/page_463_image_4.webp)

注意 只有被驱动程序设置了取消例程的 IRP 可以被取消。进程管理器会等待与线程关联的所有 I/O 全部被取消或成功完成之后，才会删除该线程。

## 实验:调试无法终止的进程

在这个实验中，我们将使用 Sysinternals 提供的 Notmyfault 工具，让（Notmyfault.exe

使用的）Myfault.sys 驱动程序永久持有一个 IRP，而不注册取消例程，借此获得一个无法终止的进程（Notmyfault 的相关内容详见卷 2 第 15 章）。请执行如下步骤。

(1) 运行 Notmyfault.exe。
（2）出现 Not My Fault 对话框。选择 Hang 选项卡，然后选中 Hang with IRP，如图 6-28 所示，最后单击 Hang 按钮。
（3）接下来看不到任何事情发生，可以单击Cancel按钮退出该应用程序。然而，随后在任务管理器或Process Explorer中依然可以看到Notmyfault进程。试图终止该进程会失败，因为Myfault驱动程序没有注册取消例程，所以Windows将永久等待IRP完成。

![](images/page_463_image_13.webp)

<details>
<summary>text_image</summary>

Not My Fault
Crash Hang Leak
Copyright © 2002-2016 Mark Russinovich
Contributions by Daniel Pearson
Options
The Hang with DPC option will cause the system to hang.
Selecting either the Hang with IRP or Deadlock option will prevent the application from closing.
◎ Hang with IRP
○ Hang with DPC
○ Deadlock
Hang
Cancel
</details>

图 6-28 Not My Fault 对话框

（4）若要对此类问题进行调试，可以使用

WinDbg 查看该线程目前正在做什么。打开本地内核模式调试器会话，然后用!process 命令列出 Notmyfault.exe 进程的信息（notmyfault64 为该进程的 64 位版本）。

```txt
lkd> !process 0 7 notmyfault64.exe
PROCESS ffff8c0b88c823c0
    SessionId: 1 Cid: 2b04      Peb: 4e5c9f4000 ParentCid: 0d40
    DirBase: 3edfa000 ObjectTable: fffffdf08dd140900 HandleCount: <Data Not Accessible>
```

```txt
Image: notmyfault64.exe
VadRoot ffff8c0b863ed190 Vads 81 Clone 0 Private 493. Modified 8. Locked 0....
THREAD ffff8c0b85377300 Cid 2b04.2714 Teb: 0000004e5c808000
Win32Thread: 000000000000000 WAIT: (UserRequest) UserMode Non-Alertable
fffff80a4c944018 SynchronizationEvent
IRP List:
fffff8c0b84f1d130: (0006,0118) Flags: 00060000 Mdl: 00000000
Not impersonating
DeviceMap ffffdf08cf4d7d20
Owning Process ffff8c0b88c823c0 Image: notmyfault64.exe
...
Child-SP RetAddr : Args to Child : Call Site
ffffb881'3ecf74a0 fffff802'cfc38a1c : 00000000'00000100
00000000'00000000 00000000'00000000 00000000'00000000 :
nt!KiSwapContext+0x76
ffffb881'3ecf75e0 fffff802'cfc384bf : 00000000'0000000
00000000'0000000 00000000'0000000 00000000'0000000 :
nt!KiSwapThread+Ox17c
ffffb881'3ecf7690 fffff802'cfc3a287 : 0000000 '  0                                                                                                       dt + Ox14f
ffffb881'3ecf773O fffff8oA'4c941fce : fffff8oA'4c944O18
fffff8o2'  1.5C FEEF8oA'4C941fce : fffff8oA'4C944O18
nt!KeWaitForSingleObject+Ox377
ffffb881'3ecf77eO fffff8o2'dDOD6743O : ffff8cOb'88d2b55O
000000O ' OOOOOOOO ' OOOOOOOO ' OOOOOOOO ' OOOOOOOO : myfault+Ox1fce
ffffb881'3ecf782O fffff8o2'dDOD66314 : ffff8cOb' OOOOOOOO
ffff8cOb'88d2b504 OOOOOOOO ' OOOOOOOO ffffb881'3ecf7b8O : nt!IopSynchronousServiceTail+Ox1aO
ffffb881'3ecf78eO fffff8o2'dDOD65c96 : OOOOOOOO ' OOOOOOOO
000000O ' OOOOOOOO OOOOOOOO ' OOOOOOOO OOOOOOOO ' OOOOOOOO :
nt!IopXxxControlFile+Ox674
ffffb881'3ecf7a2O fffff8o2' cfd57f93 : ffff8cOb'85377300
fffff8o2'cfcb9640 OOOOOOOO ' OOOOOOOO ffffb8o2'dDOD5b32F :
nt!NtDeviceIoControlFile+Ox56
ffffb881'3ecf7a90 OOOOTFFd'c1564f34 : OOOOOOOO ' OOOOOOOO
00000000' OOOOOOOO OOOOOOOO ' OOOOOOOO OOOOOOOO ' OOOOOOOO :
nt!KiSystemServiceCopyEnd+Ox13 (TrapFrame @ ffffb881'3ecf7b00)
```

(5) 从栈跟踪中可以看到, 初始化该 I/O 的线程正在等待取消或完成。接下来需要使用前一个实验中用到的调试器扩展命令!irp, 借此分析具体问题。请复制该 IRP 的指针, 然后用!irp 检查。

```txt
lkd> !irp ffff8c0b84f1d130
Irp is active with 1 stacks 1 is current (= 0xffff8c0b84f1d200)
No Mdl: No System Buffer: Thread ffff8c0b85377300: Irp stack trace.
cmd flg cl Device File Completion-Context
>[IRP_MJ_DEVICE_CONTROL(e), N/A(0)]
5 0 ffff8c0b886b5590 ffff8c0b88d2b550 00000000-00000000
\Driver\MYFAULT
Args: 00000000 00000000 83360020 00000000
```

(6) 从输出结果中很明显可以看到, 造成问题的驱动程序是\Driver\MYFAULT, 也就是 Myfault.sys。该驱动程序的名称也着重强调了造成这种情况的唯一原因在于有问题的驱动程序, 而非有问题的应用程序。然而虽然我们已经知道哪个驱动程序造成了该问题,但除了重新启动系统外什么也做不了。这是必要的, 因为 Windows 永远不能安全地假设自己可以忽略取消操作尚未发生这一事实。IRP 可能随时返回, 并导致系统内存被破坏。

![](images/page_465_image_3.webp)

窍门 如果在现实中遇到这类情况，应该检查驱动程序是否有新版本，新版本可能修复了这类 bug。

## 6.4.7 I/O 完成端口

编写高性能服务器应用程序需要实现高效的线程模型。无论用太少或太多的服务器线程处理客户端请求，均会导致性能问题。举例来说，如果服务器创建一个线程来处理所有请求，客户端可能会“挨饿”，因为同一时间里服务器只能处理一个请求。单线程也可以并发地处理多个请求，在 I/O 操作启动时从一个请求切换至另一个请求。然而此类架构大幅增加了复杂性，无法充分利用配备多颗逻辑处理器的系统。作为另一种极端情况，服务器可以创建一个巨大的线程池，几乎每个客户端请求都用一个专门的线程处理。这种场景通常会导致线程抖动（thread-thrashing），以及会有大量线程被唤醒，并执行一些 CPU 处理任务。随后因为等待 I/O 而被阻塞，然后当请求处理完成后再次被阻塞，并等待新的请求。此外使用太多线程会产生过多的上下文切换，因为调度器必须将处理器时间分配给多个活动线程，并且这样的架构是不可缩放的。

服务器的目标是尽可能减少上下文切换次数，让线程尽量不要受到非必要的阻塞，同时让多个线程实现最大化的并行执行能力。理想情况下，在每颗处理器上有一个线程在活跃地服务客户端请求，并且如果有其他请求正在等待，这些线程在操作完成后不会导致阻塞。然而为了正确实现这种最优化的过程，应用程序必须通过某种方法，在处理一个客户端请求的线程阻塞了 I/O 时（例如在处理过程中从文件读取数据时）能够激活另一个线程。

## 1. IoCompletion 对象

应用程序使用的 IoCompletion 执行体对象在将 Windows API 导出为完成端口时，可以作为与多个文件句柄相关联的 I/O 完成时的焦点。一旦一个文件被关联至完成端口，针对该文件完成的任何异步 I/O 操作都会导致一个完成包（completion packet）在该完成端口上排队。线程只需要等待该完成包被加入完成端口的队列，即可等待在多个文件上尚未处理的 I/O 操作成功完成。Windows API 通过 WaitForMultipleObjects API 函数提供了类似的功能，但完成端口有一个重大优势——并发性。并发性是指应用程序可以用于为客户端请求提供服务的活动线程的数量，这是在系统的协助下控制的。

当应用程序创建完成端口时,需要指定一个并发性值。该值代表了在任何特定时间内,这个端口可关联的线程数量最大值。正如前所述,理想情况下,在任何特定时间内,要让系统中的每颗处理器上运行一个活动线程。Windows 会使用端口所关联的并发性值来控制应用程序有多少活动线程。如果端口所关联的活动线程数量等于并发性值,那么正在该完成端口上等待的线程将不允许运行。相反,如果一个活动线程完成了当前请求的处理,随后会检查该端口上是否有其他包正在等待。如果存在，线程将直接拿取这个包并开始进行处理。这个过程中无须上下文切换，CPU 的几乎全部能力都可以被有效运用。

## 2. 使用完成端口

图 6-29 从较高角度展示了 I/O 完成端口的操作。调用 Windows API 函数 CreateIoCompletionPort 即可创建完成端口，阻塞在完成端口的线程均会与该端口相关联，并按照后进先出（Last in, first out, LIFO）的顺序唤醒，这样最近阻塞的线程将成为下一个提供包的线程。对于被长时间阻塞的线程，它们的栈可能被换出到磁盘，因此如果与一个完成端口关联的线程数量超出了实际处理能力，被阻塞时间最长的线程的内存痕迹也可以降至最低限度。

![](images/page_466_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["传入的客户端请求"] --> B("完成端口")
  C["线程在完成端口上阻塞"] --> D["执行CPU处理\n(活动)"]
  D --> E["执行文件I/O-阻塞\n(不活动)"]
  E --> F["执行CPU处理\n(活动)"]
  F --> B
```
</details>

图 6-29 I/O 完成端口的操作

服务器应用程序通常会通过由文件句柄所标识的网络端点接收客户端请求，例如Windows Sockets 2（Winsock2）套接字或命名管道。随着服务器创建通信端点，会将其关联至完成端口，并且服务器中的线程会在该端口上调用GetQueuedCompletionStatus(Ex)来等待传入的请求。当线程通过完成端口获得请求包后，便不再继续等待并开始处理该请求，进而就成为活动线程。线程处理过程中可能会被阻塞多次，例如在需要以磁盘上的文件为目标读写数据时，或与其他线程同步时。Windows可以检测到这种活动并意识到该完成端口已经有至少一个活动线程，因此当线程由于被阻塞而变得不活动时，如果队列中还有其他请求包，在完成端口上等待的其他线程将会被唤醒。

对于这个问题，微软的指导方针是将并发性值设置为约等于系统中处理器的数量。不过也要注意，一个完成端口上的活动线程数量也有可能超过并发性限制。请考虑将该限制设置为1时的情况。

（1）客户端请求传入，一个线程被分发负责处理该请求，因此变为活动线程。
（2）第二个请求抵达，但在该端口上等待的第二个线程不允许开始处理，因为已经达到了并发性限制。
（3）第一个线程由于在等待文件 I/O 而被阻塞，变为不活动线程。
(4) 第二个线程被释放。
（5）虽然第二个线程依然是活动的，但第一个线程的文件 I/O 已经完成，因此第一个线程再次成为活动线程。此时（在某一个线程被阻塞前）的并发性值为 2，高于我们设置的 1。大部分时候，活动线程的数量都会维持等于或略微大于并发性值的状态。

完成端口 API 还可以让服务器应用程序使用 PostQueuedCompletionStatus 函数查询完成端口上以私有定义创建的请求包。服务器通常会使用该函数向自己的线程通知外部事件，如需要优雅地关机。

应用程序可以使用前文介绍过的线程无关 I/O，并将其与 I/O 完成端口一起使用，以避免将线程关联给自己的 I/O，而是将其关联给完成端口对象。使用 I/O 完成端口除了可以获得与伸缩性有关的好处，还可以尽可能减少上下文切换次数。标准的 I/O 完成必须由发起该 I/O 的线程执行，但如果 I/O 关联给 I/O 完成端口并且执行完毕，I/O 管理器就可以使用任何正在等待的线程执行完成操作。

## 3. I/O 完成端口操作

Windows 应用程序可以调用 Windows 的 CreateIoCompletionPort API 创建完成端口，并指定完成端口句柄为 NULL。这会导致执行系统服务 NtCreateIoCompletion。执行体的 IoCompletion 对象包含了一个名为内核队列的内核同步对象，因此该系统服务会创建一个完成端口对象，并在为端口分配的内存中初始化一个队列对象。（到该端口的指针也会指向该队列对象，因为这个队列是完成端口的第一个成员。）内核队列对象会包含线程初始化它的时候提供的并发性值，此时所用的并发性值正是传递给 CreateIoCompletionPort 的值。NtCreateIoCompletion 还会调用 KeInitializeQueue 函数初始化端口的队列对象。

当应用程序调用 CreateIoCompletionPort 为端口分配文件句柄时，系统服务 NtSetInformationFile 将使用该文件句柄作为主要参数开始执行。此时将设置 FileCompletionInformation 这个信息类，完成端口的句柄和来自 CreateIoCompletionPort 的 CompletionKey 参数将成为数据值。NtSetInformationFile 会解除对该文件句柄的引用，进而获得文件对象，并分配完成上下文数据结构。

最后，NtSetInformationFile 设置文件对象中的 CompletionContext 字段指向该上下文结构。当针对文件对象的异步 I/O 操作完成后，I/O 管理器会检查文件对象中的 CompletionContext 字段是否非 NULL。如果是，I/O 管理器会分配一个完成包，并调用 KeInsertQueue 将其加入完成端口的队列，同时指定该端口作为这个完成包要加入的队列（之所以能够实现这一点，是因为完成端口对象和队列对象具备相同的地址）。

当服务器线程调用 GetQueuedCompletionStatus 时，将执行系统服务 NtRemoveIoCompletion。在验证过参数并将完成端口句柄转换为指向端口的指针后，NtRemoveIoCompletion 会调用 IoRemoveIoCompletion，并最终调用 KeRemoveQueueEx。对于高性能场景，可能有多个 I/O 已经完成，虽然线程不会被阻塞，但每次获取一个项时依然需要调用到内核中。GetQueuedCompletionStatus 或 GetQueuedCompletionStatusEx API 可供应用程序一次获取多个 I/O 的完成状态，借此可减少用户模式和内核模式之间往返的次数进而维持最高效率。在内部，这是通过 NtRemoveIoCompletionEx 函数实现的，它会通过已加入队列的项数量调用 IoRemoveIoCompletion，并将这个数值传递给 KeRemoveQueueEx。

如上所述，KeRemoveQueueEx 和 KeInsertQueue 是完成端口背后的引擎。这些函数决定了等待 I/O 完成包的线程是否应该被激活。从内部来看，队列对象维护了当前活动线程的数量计数以及活动线程数量的最大值。如果当前数量等于或超过最大值，当线程调用 KeRemoveQueueEx 时，该线程将被（以 LIFO，即后进先出地）按顺序放入一个线程列表，等待轮到自己处理完成包的机会。该线程列表在队列对象外部。线程的控制块数据结构（KTHREAD）中包含一个指针，该指针引用了与队列相关的队列对象，如果该指针为 NULL，意味着线程没有关联到任何队列。

Windows 依赖于线程控制块中的队列指针来跟踪由于被阻塞到完成端口之外的地方而变得不活动的线程。有可能导致线程阻塞的调度器例程（如 KeWaitForSingleObject、KeDelayExecutionThread 等）会检查线程的队列指针，如果指针非 NULL，该函数会调用 KiActivateWaiterQueue，这个与队列有关的函数可以递减与队列相关的活动线程计数。如果递减后的数值小于最大值，并且队列中至少有一个完成包，那么在队列的线程列表最前方的线程将被唤醒，并获得最老的包。然而与之相对的，无论任何时候，当与队列相关的线程在阻塞后被唤醒时，调度器均会执行 KiUnwaitThread 函数，并递增队列的活动线程计数。

Windows 的 API 函数 PostQueuedCompletionStatus API 会导致执行系统服务 NtSetIoCompletion。该函数只是调用 KeInsertQueue 将指定的包插入完成端口的队列中。

图 6-30 所示的是一个运行中的完成端口范例。虽然有两个线程已经准备好处理完成包，但并发性值为 1，因此只有一个关联到该完成端口的线程是活动的，这两个线程都被阻塞在完成端口上。

![](images/page_468_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["活动线程"] --> B("完成端口")
  C["完成包"] --> B
  D["文件对象"] --> B
  E["等待中的线程"] --> F["T2"]
  G["队列"] --> H["完成包"]
  I["并发：1"] --> J["完成包"]
  K["T3"] --> B
  L["T3"] --> B
```
</details>

图 6-30 运行中的完成端口范例

我们可以通过 SetFileCompletionNotificationModes API 进一步调优 I/O 完成端口的通知模型，借此让应用程序开发者充分利用有针对性的额外改进实现更大吞吐量，而无须修改自己的应用程序。表 6-4 列出了 I/O 完成端口通知模型，这些模型均面向单个文件句柄，并且设置后无法更改。

表 6-4 I/O 完成端口通知模型

| 通知模型 | 含义 |
| --- | --- |
| 成功时跳过完成端口(FILE_SKIP_COMPLETION_PORT_ON_SUCCESS=1) | 如果下列3个条件均满足,I/O管理器将不按照常规做法将完成项加入端口队列:第一,完成端口必须与文件句柄关联;第二,文件必须用异步I/O打开;第三,请求必须立即返回成功状态而非返回ERROR_PENDING |
| 跳过在句柄上设置事件的操作(FILE_SKIP_SET_EVENT_ON_HANDLE=2) | 如果请求返回了成功代码,或返回的错误代码为ERROR_PENDING并且所调用的并非同步函数,I/O管理器将不为文件对象设置事件。但如果为请求提供了显式事件,事件依然会被设置为有信号状态 |
| 为快速I/O跳过用户事件的设置(FILE_SKIP_SET_USER_EVENT_ON_FAST_IO=4) | 如果请求经历了快速I/O路径并返回了成功状态,或返回的错误代码为ERROR_PENDING并且所调用的并非同步函数,I/O管理器将不为该请求设置显式事件 |

## 6.4.8 I/O 优先级处理

如果不为 I/O 划分优先级，诸如搜索索引、病毒扫描、磁盘碎片整理等后台任务可能会严重影响前台操作的响应性能。例如，当一个进程在执行磁盘 I/O 时，用户启动了另一个应用程序或打开了一个文档，此时就会出现延迟，因为前台任务必须等待磁盘访问。这种干扰也会影响到从磁盘上播放音乐等多媒体文件类型时的流式播放过程。

为了帮助前台 I/O 获得 “优先权”，Windows 提供了两类 I/O 优先级机制:面向单个 I/O 操作的优先级，以及预留的 I/O 带宽。

## 1. I/O 优先级

Windows I/O 管理器内部可支持 5 个 I/O 优先级，见表 6-5，但实际上只使用了其中 3 个优先级。（后续版本的 Windows 可能会支持 “高” 和 “低” 优先级。）

表 6-5 I/O 优先级

| I/O 优先级 | 用途 |
| --- | --- |
| 关键 | 内存管理器 |
| 高 | 暂未使用 |
| 正常 | 正常应用程序 I/O |
| 低 | 暂未使用 |
| 非常低 | 计划任务、SuperFetch、碎片整理、内容索引、后台任务 |

I/O 的默认优先级为 “正常”。当可用内存数量低，内存管理器在将脏的内存数据写出到磁盘，进而为其他数据和代码腾出内存空间时，会使用 “关键” 优先级。Windows 任务计划程序会将默认优先级任务的 I/O 优先级设置为 “非常低”。在后台执行处理任务的应用程序会将优先级指定为 “非常低”。所有 Windows 后台操作，包括 Windows Defender 扫描和桌面搜索索引，也会使用 “非常低” 的 I/O 优先级。

## 2. 优先化策略

在内部，这 5 个 I/O 优先级可以分为两种 I/O 优先化模式:层级优先化（hierarchy prioritization）和空闲优先化（idle prioritization）。这些优先化模式也叫作策略。层级优先化涉及除“非常低”之外的所有 I/O 优先级，并会实施下列策略。

（1）所有关键优先级的 I/O 必须先于任何高优先级 I/O 处理。
(2) 所有高优先级的 I/O 必须先于任何正常优先级 I/O 处理。
(3) 所有正常优先级的 I/O 必须先于任何低优先级 I/O 处理。
(4) 所有低优先级的 I/O 必须在任何更高优先级的 I/O 之后处理。

在每个应用程序生产 I/O 时，会根据优先级将 IRP 放入不同的 I/O 队列，层级优先化策略决定了操作的顺序。

另外，空闲优先化策略为非空闲优先级的 I/O 使用了一个单独的队列。由于系统会先于空闲 I/O 处理所有层级优先的 I/O，因此只要系统中的层级优先级策略队列中哪怕有一个非空闲 I/O，该队列中的 I/O 就很容易 “挨饿”。

为避免这种情况，并为了控制处理速率（即 I/O 传输的发送速率），空闲优先化策略会使用一个计时器来监视队列，并保证每个单位时间（通常为 0.5s）里至少有一个 I/O 会被处理完成。使用非空闲 I/O 优先级写的数据还会导致缓存管理器立即将改动写出到磁盘，而不会延迟该写出操作，同时这样也可以绕过针对读取操作的预读逻辑，这种逻辑通常会在访问文件时进行抢占式的读取。该优先化策略会在最后一个空闲 I/O 完成后等待 50ms，随后再处理下一个空闲 I/O，否则空闲 I/O 可能会发生在非空闲流的过程中，导致开销巨大的磁盘寻道操作。

出于示范的目的，将这些策略与虚拟全局 I/O 队列相结合，得到了图 6-31 所示的队列。注意，在每个队列中，处理顺序都是先进先出（FIFO）。图 6-31 所示的顺序仅供参考。

![](images/page_470_image_4.webp)

<details>
<summary>text_image</summary>

关键 高 正常 低 非常低
MM Word Cortana Prefetch Defrag Indexer AV
层级优先化 空闲
</details>

图 6-31 全局 I/O 队列中的范例项

用户模式应用程序可针对 3 种对象设置 I/O 优先级。SetPriorityClass 函数（与 PROCESS\_MODE\_BACKGROUND\_BEGIN 值）和 SetThreadPriority 函数（与 THREAD\_MODE\_BACKGROUND\_BEGIN 值）可用于为整个进程或特定线程生成的所有 I/O 设置优先级（优先级会存储在每个请求的 IRP 中）。这些函数仅适用于当前进程或线程，可将 I/O 优先级降低至“非常低”。此外这些函数还可以将调度优先级降低至 4，将内存优先级降低至 1。SetFileInformationByHandle 函数可为特定文件对象设置优先级（该优先级会存储在文件对象中）。驱动程序也可以使用 IoSetIoPriorityHint API 直接为 IRP 设置 I/O 优先级。

![](images/page_470_image_7.webp)

注意 IRP 和文件对象中的 I/O 优先级字段是一种 “提示”，但无法保证存储栈中的各类驱动程序遵守，甚至支持这些 I/O 优先级。

这两种优先化策略是通过两种类型的驱动程序实现的。层级优先化由存储端口驱动程序实现，该驱动程序负责特定端口（如 ATA、SCSI 或 USB）的所有 I/O。仅 ATA 端口驱动程序（Ataport.sys）和 USB 端口驱动程序（Usbstor.sys）实现了该策略，SCSI 和存储端口驱动程序（Scsiport.sys 和 Storport.sys）并未实现。

![](images/page_470_image_10.webp)

注意 所有端口驱动程序就算不支持完整的层级优先化机制，也会特意检查关键优先级的I/O并将其放置在队列最前方。该机制是为了支持关键的内存管理器换页I/O，保证系统的可靠性。

这意味着 IDE 和 STAT 硬盘等消费类大容量存储设备以及 USB 闪存盘可以从 I/O 优先级中获益，而使用 SCSI、光纤通道以及 iSCSI 的设备则无法获益。

此外，系统存储类设备驱动程序（Classpnp.sys）会强制实施空闲优先化策略，因此空闲优先化策略可自动应用于直接针对存储设备、包括 SCSI 驱动器的 I/O。这种分离确保了空闲 I/O 可受到处理速率算法控制，在空闲 I/O 使用量高的情况下保证系统可靠性，并确保使用这种 I/O 的应用程序在此时依然可以继续完成自己的处理任务。通过微软提供的类驱动程序为这样的策略提供支持，可避免由于旧的第三方端口驱动程序缺乏必要的支

持所导致的性能问题。

存储栈的简化视图如图 6-32 所示，并显示了每个策略的实施位置。存储栈的相关内容参见卷 2 第 12 章。

## 3. 避免 I/O 优先级反转

为避免 I/O 优先级反转，低 I/O 优先级线程导致高 I/O 优先级线程 “挨饿” 的情况，执行体资源（ERESOURCE）锁定功能使用了多种策略。选择 ERESOURCE 作为 I/O 优先级继承实现的位置，这是因为它在文件系统以及存储驱动程序中有着广泛的应用，而大部分 I/O 优先级反转问题都出现在这里（执行体资源的相关内容参见卷 2 第 8 章）。

如果 ERESOURCE 被低 I/O 优先级线程

![](images/page_471_image_7.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["用户模式"] --> B["应用程序"]
  C["内核模式"] --> D["文件系统"]
  D --> E["卷/分区"]
  E --> F["设备类"]
  F --> G["空闲I/O优先级队列"]
  F --> H["层次优先化队列\nI/O带宽保留"]
  I["命令端口"] --> J["存储"]
```
</details>

图 6-32 存储栈的简化视图

获取，且当前在该 ERESOURCE 上存在 “正常” 或更高优先级的等待方，当前线程将通过 PsBoostThreadIo API 临时提升为正常 I/O 优先级，并递增 ETHREAD 结构中的 IoBoostCount。此外还会通知自动提升该线程的 I/O 优先级是否被提升，或提升是否被移除（自动提升的相关内容参见第 4 章）。

随后将调用 IoBoostThreadIoPriority API，由该 API 枚举在目标线程上排队的所有 IRP（别忘了，每个线程都有一个未完成 IRP 列表），并检查哪个 IRP 的优先级低于目标优先级（通常为“正常”优先级），借此识别出未完成的空闲 I/O 优先级 IRP。随后还会识别出负责每个 IRP 的设备对象，I/O 管理器会检查是否注册了优先级回调，而驱动程序开发者可以使用 IoRegisterPriorityCallback API 并为设备对象设置 DO\_PRIORITY\_CALLBACK\_ENABLED 标志来注册回调。根据该 IRP 是否为换页 I/O，这套机制可以称为线程提升（treaded boost）或换页提升（paging boost）。最后，如果未找到匹配的 IRP，但线程至少有一些未完成的 IRP，那么将忽略设备对象或优先级提升所有 IRP，这个过程也叫作地毯式提升（blanket boosting）。

## 4. I/O 优先级提升和撞升

为避免使用 I/O 优先级的情况下产生 “挨饿”、反转或其他不希望出现的情况，Windows 还会对常规 I/O 路径进行其他一些微妙的改动。一般来说，这些改动是在需要时提升 I/O 优先级完成的。下列场景会体现这样的行为。

（1）当调用驱动程序处理以特定文件对象为目标的 IRP 时，Windows 会确保:如果请求来自内核模式，IRP 将使用正常优先级，哪怕实际前文件对象本身包含较低 I/O 优先级的提示。这叫作内核撞升（kernel bump）。
（2）当页面文件正在（通过 IoPageRead 和 IoPageWrite）读取或写入时，Windows 会检查请求是否来自内核模式，并确认该请求并非代表 Superfetch 执行的（Superfetch 总是使用空闲 I/O）。对于这种情况，IRP 将使用正常优先级，哪怕实际上当前线程使用了较低的 I/O 优先级。这叫作换页撞升（paging bump）。

下列实验将展示一个 I/O 优先级非常低的范例，并介绍如何使用 Process Monitor 查看

不同请求的 I/O 优先级。

## 实验:“非常低”和“正常”I/O的吞吐量

我们可以使用 IO Priority 范例应用程序（包含在本书的随附资源中）查看两个不同 I/O 优先级线程的吞吐量差异。请执行如下步骤。

(1) 启动 IoPriority.exe。
（2）在对话框的 Thread 1 选项下，选中 Low Priority 选项，如图 6-33 所示。
(3) 单击 Start I/O 按钮。随后应该可以注意到两个线程的速度有巨大差异。

![](images/page_472_image_9.webp)

注意 如果两个线程都运行在低优先级，并且系统相对较为空闲，它们的吞吐量应该约等于本例中单个正常 I/O 优先级的吞吐量。这是因为如果没有其他更高优先级的 I/O 争用，低优先级 I/O 并不会被人为限流或通过其他方式阻碍。

(4) 在 Process Explorer 中打开该进程, 查看低 I/O 优先级线程的属性信息, 如图 6-34 所示。

![](images/page_472_image_12.webp)

<details>
<summary>text_image</summary>

To Priority
Thread 1
Low Priority	IO Speed: 624 bytes/sec
Start I/O
Cancel I/O
Thread 2
Low Priority	IO Speed: 1910161 bytes/sec
</details>

图 6-33 选中 Low Priority 选项

![](images/page_472_image_14.webp)

<details>
<summary>text_image</summary>

IoPronl.exe103C Properties
Image Performance Performance Graph Disk and Network GPU Graph
Threads TCP/IP Security Environment Job Strings
Count: 6
TID CPU Cycles Delta Start Address
9880 ntidl.dll!TppWorkerThread
10372 ntidl.dll!TppWorkerThread
5012 ntidl.dll!TppWorkerThread
5164 4.71 466,549,279 IoPriority.exelwWinMainCRTStartup
11048 9.73 963,727,442 IoPriority.exelCloPriorityDig:Io Thread
4464 0.01 154,972 IoPriority.exelCloPriorityDig:Io Thread
<
Thread ID: 446-1 Stack Module
Start Time: 04:42:07 PM 05-Oct-16
State: WaitExecutive Base Priority: 4
Kernel Time: 0:00:00.000 Dynamic Priority: 6
User Time: 0:00:00.000 I/O Priority: Very Low
Context Switches: 1,009 Memory Priority: 1
Cycles: 30,637,564 Ideal Processor: 2
Permissions Kill Suspend
OK Cancel
</details>

图 6-34 查看低 I/O 优先级线程的属性信息

(5) 也可以使用 Process Monitor 跟踪 IO Priority 程序的 I/O，并查看其 I/O 优先级提示。为此请启动 Process Monitor，为 IoPriority.exe 配置一个筛选器，然后重复上述实验。在该应用程序中，每个线程会读取一个名为\_File\_、后跟线程 ID 作为序号的文件。
(6) 向下拖动界面, 直到看到对 File\_1 进行的写入。此时应该可以看到图 6-35 所示的界面。
(7) 注意, 针对\_File\_7920 的 I/O 优先级为低。如果查看 Time of Day 和 Relative Time 列就会发现, 这些 I/O 之间存在 $0.5 \mathrm{~s}$ 的间隔, 这也是空闲优先化策略生效的另一个迹象。

![](images/page_473_image_2.webp)

<details>
<summary>text_image</summary>

Relative Time Process Name PID Operation Path Result Detail
00:00:02.3156375 toPriority.exe 12912 CreateFile C:\Dev\NoPriority\_File_7920 SUCCESS Desired Access: Generic Read/Write, Delete, Disposition: Create, Option
00:00:02.3160181 toPriority.exe 12912 WriteFile C:\Dev\NoPriority\_File_7920 SUCCESS Offset: 0, Length: 1.024, I/O Flags: Non-cached, Priority: Normal
00:00:02.3174036 toPriority.exe 12912 WriteFile C:\Dev\NoPriority\_File_13636 SUCCESS Offset: 0, Length: 1.024, I/O Flags: Non-cached, Priority: Normal
00:00:02.3177955 toPriority.exe 12912 ReadFile C:\Dev\NoPriority\_File_13636 SUCCESS Offset: 0, Length: 1.024, I/O Flags: Non-cached, Priority: Normal
00:00:02.3181271 toPriority.exe 12912 ReadFile C:\Dev\NoPriority\_File_13636 SUCCESS Offset: 0, Length: 1.024, I/O Flags: Non-cached, Priority: Normal
00:00:02.3183190 toPriority.exe 12912 ReadFile C:\Dev\NoPriority\_File_13636 SUCCESS Offset: 0, Length: 1.024, I/O Flags: Non-cached, Priority: Normal
00:00:02.3185555 toPriority.exe 12912 ReadFile C:\Dev\NoPriority\_File_13636 SUCCESS Offset: 0, Length: 1.024, I/O Flags: Non-cached, Priority: Normal
00:00:02.3187344 toPriority.exe 12912 ReadFile C:\Dev\NoPriority\_File_13636 SUCCESS Offset: 0, Length: 1.024, I/O Flags: Non-cached, Priority: Normal
00:00:02.3189125 toPriority.exe 12912 ReadFile C:\Dev\NoPriority\_File_13636 SUCCESS Offset: 0, Length: 1.024, I/O Flags: Non-cached, Priority: Normal
00:00:02.3191022 toPriority.exe 12912 ReadFile C:\Dev\NoPriority\_File_13636 SUCCESS Offset: 0, Length: 1.024, I/O Flags: Non-cached, Priority: Normal
00:00:02.3192820 toPriority.exe 12912 ReadFile C:\Dev\NoPriority\_File_13636 SUCCESS Offset: 0, Length: 1.024, I/O Flags: Non-cached, Priority: Normal
Showing 31,716 of 257,854 events (12%) Backed by virtual memory
</details>

图 6-35 对 File\_1 进行的写入

## 实验:I/O 优先级提升/撞升的性能分析

内核暴露的一些内部变量可使用 NtQuerySystemInformation 中未文档化的 SystemLowPriorityIoInformation 系统类进行查询。然而即便不编写或依赖这样的应用程序，我们也可以使用本地内核模式调试器查看系统中的这些数据。可用变量包括 IoLowPriorityReadOperationCount 和 IoLowPriorityWriteOperationCount、IoKernelIssued IoBoostedCount、IoPagingReadLowPriorityCount 和 IoPagingWriteLowPriorityCount、IoPagingReadLowPriorityBumpedCount 和 IoPagingWriteLowPriorityBumpedCount、IoBoostedThreadedIrpCount 和 IoBoostedPagingIrpCount 以及 IoBlanketBoostCount。

我们可以在内核模式调试器中使用内存转储命令 dd 查看这些变量的值（均为 32 位值）。

## 5. 带宽预留（计划的文件 I/O）

Windows 对 I/O 带宽预留的支持为需要一致 I/O 吞吐量的应用程序提供了很大价值。例如，媒体播放器应用程序通过使用 SetFileBandwidthReservation 调用，即可要求 I/O 系统保证自己能够以特定速率从设备读取数据。如果该设备能够以要求的速率提供数据，并且在满足现有预留的同时还有“余地”，I/O 系统将为应用程序提供指导信息，告知应用程序可以用多快的速度发出 I/O 以及 I/O 需要有多大。

I/O 系统不会再向其他 I/O 提供服务，除非可以满足针对目标存储设备做出保留的应用程序的要求。图 6-36 从概念上展示了针对同一个文件发出的 I/O 时间线，只有灰色区域是其他应用程序可用的。如果 I/O 带宽已经耗尽，新 I/O 就只能等待下一个周期。

![](images/page_473_image_10.webp)

<details>
<summary>text_image</summary>

Groove Music
保留的I/O 可用I/O 保留的I/O 保留的I/O 可用I/O 保留的I/O
Groove Music
Groove Music
Groove Music
Groove Music
保留的I/O 保留的I/O 保留的I/O 保留的I/O
</details>

图 6-36 带宽预留情况下的 I/O 请求效果

与层级优先化策略类似，带宽预留也是在端口驱动程序层面上实现的，这意味着基于IDE、SATA或USB的大容量存储设备都能使用。

## 6.4.9 容器通知

容器通知是一种特定类型的事件，驱动程序只需调用 IoRegisterContainerNotification API 并选择自己感兴趣的通知类，即可通过异步回调机制注册到这些事件。Windows 以此为基础实现了一个类:IoSessionStateNotification。这个类可以让驱动程序已注册的回调在特定会话中的状态发生变化时进行调用。可支持的变化有:创建或终止了会话、用户连接到会话或从会话断开，以及用户登录到会话或从会话注销。

通过指定一个属于特定会话的设备对象，驱动程序回调将仅对该会话有效。作为对比，如果指定全局对象（或根本不指定任何设备对象），驱动程序将收到系统中所有事件的通知。该功能对参与由终端服务提供的即插即用设备重定向功能的设备尤为有用，可以让远程设备对所连接主机的即插即用管理器总线可见（例如音频或打印机驱动程序重定向）。举例来说，一旦用户从正在播放音频的会话断开，设备驱动程序需要收到通知才能停止重定向音频流。

## 6.5 驱动程序验证程序

驱动程序验证程序是一种有助于查找和隔离设备驱动程序或其他内核模式系统代码中常见 bug 的机制。微软会使用驱动程序验证程序检查自己的设备驱动程序，以及供应商提交给 WHQL 进行测试的所有设备驱动程序。这样做可以确保所提交的驱动程序能够兼容 Windows 且不包含任何常见的驱动程序错误。（虽然本书并未介绍，但还有一个对应的应用程序验证程序可以帮助我们改善 Windows 中用户模式代码的质量。）

![](images/page_474_image_6.webp)

注意 虽然驱动程序验证程序主要充当帮助设备驱动程序开发者发现自己代码中 bug 的工具，但系统管理员也可通过这个强大的工具调查系统崩溃问题。卷 2 第 15 章将介绍它在崩溃分析排错中扮演的角色。

驱动程序验证程序支持内存管理器、I/O 管理器以及 HAL 等系统组件，这些组件都可以启用驱动程序验证选项。这些选项可通过驱动程序验证程序管理器（%SystemRoot%\System32\Verifier.exe）配置。如果不使用任何命令行参数直接运行驱动程序验证程序，则会显示一个图 6-37 所示的向导界面。（我们也可以使用命令行接口启用和禁用驱动程序验证程序或查看当前设置。在命令提示符下输入 Verifier /?即可查看相关开关。）

![](images/page_474_image_9.webp)

<details>
<summary>text_image</summary>

Driver Verifier Manager
Select a task
○ Create standard settings
○ Create custom settings (for code developers)
○ Delete existing settings
○ Display existing settings
○ Display information about the currently verified drivers
Click Next to create standard settings.
You will then be asked to select the drivers to verify.
Next > Cancel
</details>

图 6-37 驱动程序验证程序管理器

驱动程序验证程序管理器提供了两组截然不同的设置:“标准设置”和“其他设置”。也许显得有些武断，但标准设置代表更常见的选项，通常每个需要测试的驱动程序都应当选择；其他设置代表不那么常见，或仅适用于某些特定类型驱动程序的选项。从向导主页面选择 Create Custom Settings 即可查看所有选项，其中有一列会显示每个选项到底是标准设置还是其他设置，如图 6-38 所示。

![](images/page_475_image_3.webp)

<details>
<summary>text_image</summary>

Driver Verifier Manager
Select individual settings from this full list
Enabled? Test Type Flag Type
□ Check port Standard
□ Force IRQL checking Standard
□ Pool tracking Standard
□ I/O verification Standard
□ Deadlock detection Standard
□ DMA checking Standard
□ Security checks Standard
□ Miscellaneous checks Standard
□ DDI compliance checking Standard
□ Randomized low resources simulation Additional
□ Force pending I/O requests (*) Additional
□ IRP logging (*) Additional
□ Invariant MDL checking for stack (*) Additional
□ Invariant MDL checking for driver (*) Additional
□ Power framework delay fuzzing Additional
□ Port/miniport interface checking Additional
Click Next after you have selected the settings you want to create.
You will then be asked to select the drivers to verify.
Flags marked with a (*) require I/O Verification (bit 4) also be enabled.
< Back Next > Cancel
</details>

图 6-38 驱动程序验证程序设置

无论选择哪个选项，驱动程序验证程序始终会监视所选驱动程序并进行验证，查找多种非法操作和边界操作，包括在无效 IRQL 上调用内核内存池函数、重复释放内存、错误地释放旋转锁、未冻结计时器、引用了已释放对象、将关机操作延迟了 20min 以上，以及请求大小为 0 的内存分配。

驱动程序验证程序的设置存储在注册表 HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management 键下。其中的 VerifyDriverLevel 值包含一个代表已启用验证选项的位掩码，VerifyDrivers 值包含要监视的驱动程序的名称。（除非在驱动程序验证程序管理器中选择过要验证的驱动程序，否则这些值并不存在。）如果选择验证所有驱动程序（绝对不要这样做，因为这会大幅降低系统运行速度），VerifyDrivers 值会被设置为星号（\*）。根据所做设置，可能需要重新启动系统才能进行所选验证工作。

在引导过程的早期阶段，内存管理器会读取驱动程序验证程序的注册表值，借此确定要验证的驱动程序，以及启用的验证选项。（注意，如果引导至安全模式，则所有驱动程序验证程序设置均会被忽略。）随后，如果选择了至少一个要验证的驱动程序，内核会通过我们选择要验证的驱动程序列表来检查载入内存的每个设备驱动程序的名称。对于每个同时出现在这两处的设备驱动程序，内核会调用 VfLoadDriver 函数，并由后者调用内部的另一个 Vf\*函数，将驱动程序的引用替换为一系列内核函数，这些内核函数则引用了其与驱动程序验证程序等价的函数版本。例如，ExAllocatePool 会被替换为调用 VerifierAllocatePool。窗口系统驱动程序（Win32k.sys）也会通过类似的改动来使用与驱动程序验证程序等价的函数。

## 6.5.1 与 I/O 有关的验证选项

与 I/O 有关的验证选项有很多，如下所示。

（1）I/O 验证。选中该选项后，I/O 管理器会通过一个特殊池为需要验证的驱动程序分配 IRP，而 IRP 的使用会被跟踪。此外，如果 IRP 在完成时包含无效状态，或无效的设备对象被传递给 I/O 管理器，驱动程序验证程序会让系统崩溃。该选项还可监视所有 IRP，以确保驱动程序在以异步方式完成 IRP 时可以正确地标记自己和管理设备栈位置，并且只将设备对象删除一次。此外验证程序还会随机地对驱动程序进行压力测试，向驱动程序发送虚假的电源管理和 WMI IRP，更改设备的枚举顺序，在完成时调整 PnP 和电源 IRP 的状态，借此测试驱动程序是否会在自己的分发例程中返回错误的状态。最后，验证程序还会检测是否因为设备正在被移除，而导致持有设备移除锁的情况下会错误地重新进行初始化。

(2) DMA 检查。DMA 是一种硬件支持机制，可以让设备直接向物理内存读取或写入数据，而无须 CPU 的介入。I/O 管理器提供了多种函数，驱动程序可以使用这些函数初始化并控制 DMA 操作，而该选项可以检查 I/O 管理器为 DMA 操作提供的这些函数及缓冲区的使用是否正确。

（3）强制未完成的 I/O 请求。对于很多设备，异步 I/O 均可立即完成，因此驱动程序在编写时可能没有慎重考虑过这种情况，以至于无法正确地处理偶尔发生的异步 I/O。启用该选项后，I/O 管理器在响应驱动程序对 IoCallDriver 的调用时会随机返回 STATUS\_PENDING，借此模拟 I/O 的异步完成。

(4) IRP 日志记录。该选项可监视驱动程序对 IRP 的使用并记录 IRP 使用情况，这些记录会存储为 WMI 信息。随后即可使用 WDK 中的 Dc2wmiparser.exe 工具将 WMI 记录转换为文本文件。但是要注意，每个设备只能记录 20 条 IRP，后续的 IRP 会覆盖最早记录的数据。系统重新启动后，这些信息会被丢弃，因此如果想要稍后再分析这些跟踪记录，也应该先运行 Dc2wmiparser.exe。

## 6.5.2 与内存有关的验证选项

驱动程序验证程序支持的、与内存有关的验证选项如下所示。(其中也与 I/O 操作有关)

## 1. 特殊池

选择特殊池选项会让内存池分配例程在分配的池前后放入一个无效页面,这样如果引用了该分配之前或之后的内容,便会导致内核模式访问冲突,进而导致系统产生类似于有bug的驱动程序造成的崩溃。当驱动程序分配或释放内存时,特殊池还会导致执行一些额外的验证检查。启用特殊池后,内存池分配例程会分配一块内核内存供驱动程序验证程序使用。驱动程序验证程序会将待验证驱动的内存分配请求重定向至这个特殊池,而非标准的内核模式内存池。当设备驱动程序从特殊池分配内存时,驱动程序验证程序会将该分配取整到偶数页边界。由于驱动程序验证程序会用无效页面前后包围分配的页面,如果设备驱动程序试图读写缓冲区末尾之后的内容,该驱动程序将访问到无效页面,此时内存管理器会产生内核模式访问冲突。

驱动程序验证程序在检查溢出错误时，为设备驱动程序分配的特殊池缓冲区范例如

图 6-39 所示。

默认情况下，驱动程序验证程序会执行缓冲区溢出（overrun）检测。为此需要将设备驱动程序所用的缓冲区放置在已分配页面的末尾，并用随机模式填充页面的开始位置。虽然驱动程序验证程序管理器不允许我们指定溢出检测，但也可以手动设置此类检测，只需要在注册表 HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management 键下添加名为

![](images/page_477_image_4.webp)

<details>
<summary>text_image</summary>

无效页
驱动程序缓冲区
随机数据
无效页
页面2（高位地址）
页面1
页面0（低位地址）
</details>

图 6-39 特殊池缓冲区范例

PoolTagOverruns 的 DWORD 值，并将其数值设置为 0 即可（或者运行 Gflags.exe 工具，在 Kernel Special Pool Tag 选项下选择 Verify Start 选项作为非默认的 Verify End 选项）。当 Windows 强制进行溢出检测后，驱动程序验证程序即可将驱动程序的缓冲区分配到页面的开头处，而非结尾处。

溢出检测配置还包含一些与缓冲区不足（underrun）有关的检测。当驱动程序释放自己的缓冲区，并将内存返回给驱动程序验证程序后，驱动程序验证程序会确保之前的缓冲模式没有发生变化。如果模式被修改，则意味着设备驱动程序缓冲区不足，并且针对缓冲区之外的内存执行了写操作。

特殊池分配还会通过检查来确保在分配和解除分配时，处理器的 IRQL 都是合法的。这个检查会发现设备驱动程序可能会犯的一种错误:从 DPC/dispatch 或更高级别的 IRQL 分配了可换页内存。

我们可以手动配置特殊池，为此可在注册表 HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management 键下添加一个名为 PoolTag 的 DWORD 值，该值代表了系统为特殊池使用的分配标志。因此就算未将驱动程序验证程序配置为对特定设备驱动程序进行验证，如果驱动程序关联的标志和所分配的内存与 PoolTag 注册表值的内容相符，内存池分配例程也会从特殊池分配内存。如果将 PoolTag 的值设置为 0x2a 或通配符（\*），那么驱动程序的所有内存都将从特殊池分配，但前提是要有足够的虚拟和物理内存（如果空闲内存不足，驱动程序将转为从常规池中分配）。

## 2. 池跟踪

如果启用池跟踪,内存管理器会在驱动程序卸载时检查该驱动程序是否释放了为自己分配的所有内存。如果没有全部释放,则会让系统产生类似于有 bug 的驱动程序造成的崩溃。驱动程序验证程序还会在驱动程序验证程序管理器的 Pool Tracking,选项卡(若要打开该选项卡,可在向导主界面选择 Display information about the currently verified drivers,随后单击 Next 按钮两次)上显示常规的内存池统计信息。我们还可以使用内核模式调试器的!verifier 命令,该命令可显示比驱动程序验证程序更丰富的信息,能为驱动程序的开发者提供很多帮助。

池跟踪和特殊池不仅可以涵盖诸如 ExAllocatePoolWithTag 等显式分配调用，而且可以涵盖对其他暗示了要从内存池分配内存的内核 API 的调用，例如 IoAllocateMdl、IoAllocateIrp 以及其他 IRP 分配，此外还可显示多种 Rtl 字符串 API 以及 IoSetCompletionRoutineEx。

池跟踪选项还启用了另一个驱动程序验证功能，该功能与池配额的变化有关。对ExAllocatePoolWithQuotaTag的调用会将已分配的字节数记账给当前进程的内存池配额。如果此类调用是从 DPC 例程进行的，那么最终记账给哪个进程将不可预测，因为 DPC 例程可能在任何进程的上下文中执行。池跟踪选项会检查从 DPC 例程上下文对该例程的调用。

驱动程序验证程序还可执行锁定内存页面跟踪，并可检查在 I/O 操作完成后依然被锁定的页面，此时会生成 DRIVER\_LEFT\_LOCKED\_PAGES\_IN\_PROCESS 崩溃代码，而非 PROCESS\_HAS\_LOCKED\_PAGES。前者代表了需要对此负责的驱动程序，以及需要对锁定的页面负责的函数。

## 3. 强制 IRQL 检查

当驱动程序访问可换页数据或代码，而执行设备驱动程序的处理器处于提升后的IRQL时，会遇到最常见的设备驱动程序bug之一。当IRQL为DPC/dispatch或更高级别时，内存管理器无法处理页面错误。当处理器在高IRQL级别下执行时，系统通常无法检测到正在访问可换页数据的设备驱动程序实例，因为正在被访问的可换页数据恰巧在此时驻留在物理内存中。然而在其他时候，这些数据可能会被换出，导致系统崩溃并显示IRQL\_NOT\_LESS\_OR\_EQUAL停止代码[即IRQL并不小于或等于试图执行的操作（本例中为访问可换页内存）所需的级别]。

虽然通常很难对设备驱动程序测试此类 bug，但驱动程序验证程序简化了这一过程。如果选择强制 IRQL 检查选项，当被验证的设备驱动程序 IRQL 提高后，驱动程序验证程序会强制将所有内核模式可换页代码和数据换出系统工作集。执行这个工作的内部函数为 MiTrimAllSystemPagableMemory。启用该设置后，当被验证的设备驱动程序在 IRQL 提升后访问可换页的内存时，系统会立即检测到冲突，并产生类似于有 bug 的驱动程序造成的崩溃。

当包含在数据结构中的同步对象被换页并等待时，IRQL 的错误使用还会造成另一种常见的驱动程序崩溃。同步对象永远不应换页，因为分发程序需要在提升的 IRQL 中访问它们，换页会导致崩溃。驱动程序验证程序会检查可换页内存中是否存在下列任意结构:KTIMER、KMUTEX、KSPIN\_LOCK、KEVENT、KSEMAPHORE、ERESOURCE 以及 FAST\_MUTEX。

## 4. 低资源模拟

启用低资源模拟会导致驱动程序验证程序使验证设备驱动程序执行的内存分配操作随机失败。以前，开发者编写的很多设备驱动程序会假设内核内存始终是可用的，如果内存不足，设备驱动程序也无须担心这一问题，因为系统无论如何总是会崩溃。然而由于内存不足的问题可能是暂时的，而当今的移动设备并不像大型计算机那么强大，因此设备驱动程序更有必要正确处理此类代表内核内存耗尽的分配失败。

会被随机注入失败的驱动程序调用包括下列函数: ExAllocatePool\*、MmProbeAndLockPages、MmMapLockedPagesSpecifyCache、MmMapIoSpace、MmAllocateContiguousMemory、MmAllocatePagesForMdl、IoAllocateIrp、IoAllocateMdl、IoAllocateWorkItem、IoAllocateErrorLogEntry、IOSetCompletionRoutineEx，以及从内存池中分配的各种 Rtl 字符串 API。驱动程序验证程序还会让内核 GDI 函数执行的某些分配失败（完整列表请参阅 WDK 文档），此外，我们还可指定下列选项。

（1）分配失败的概率。默认为6%。
（2）需要纳入该模拟的应用程序。默认为全部应用程序。

(3) 哪些内存池标志会受影响。默认为全部标志。

（4）故障注入开始前延迟多久。默认为系统引导后的7min，这段时间足够结束关键的初始化时期，在这段时间里，内存不足可能导致设备驱动程序无法加载。

我们可以使用 Verifier.exe 的命令行选项更改这些可定制的选项。

延迟期结束后,驱动程序验证程序会开始随机地让正在验证的设备驱动程序的分配调用失败。如果有驱动程序无法正确处理分配失败，那么可能会表现为系统崩溃。

## 5. 系统低资源模拟

与低资源模拟选项类似，该选项会让内核与 Ndis.Sys（主要针对网络驱动程序）的某些调用失败，不过会用一种更为系统化的方式进行，为此需要检查失败注入点的调用栈。如果驱动程序能正确处理此类失败，对应的调用栈就不会再次注入失败。借此驱动程序开发者即可用更系统化的方式看待这个问题，修复可能存在的 bug，然后继续处理其他内容。检查调用栈是一种开销相对较大的操作，因此不建议通过这种设置一次验证超过一个的驱动程序。

## 6. 杂项检查

驱动程序验证程序中所谓的杂项检查，可以在依然活跃的内存池中检测某些系统结构的释放。例如，驱动程序验证程序可以检查的内容如下。

（1）已释放内存中的活跃工作项。驱动程序可以调用 ExFreePool 释放内存池块，其中可能包含一个或多个在 IoQueueWorkItem 中排队的工作项。
（2）已释放内存中的活跃资源。驱动程序可在调用 ExDeleteResource 销毁 ERESOURCE 对象前先调用 ExFreePool。
（3）已释放内存中的活跃旁视列表。驱动程序可以在调用 ExDeleteNPagedLookasideList 或 ExDeletePagedLookasideList 删除旁视列表前先调用 ExFreePool。

最后，启用验证后，驱动程序验证程序会执行一些无法单独启用或禁用的自动化检查，这些检查包括以下内容。

（1）在具备错误标志的 MDL 上调用 MmProbeAndLockPages 或 MmProbeAndLockProcessPages。例如对于通过调用 MmBuildMdlForNonPagedPool 创建的 MDL，为其调用 MmProbeAndLockPages 就是一种错误的做法。
(2) 在具备错误标志的 MDL 上调用 MmMapLockedPages。例如对于已经映射至系统地址的 MDL，为其调用 MmMapLockedPages 就是一种错误的做法。另一个驱动程序错误行为的例子则是为尚未锁定的 MDL 调用 MmMapLockedPages。
（3）在部分 MDL（可使用 IoBuildPartialMdl 创建）上调用 MmUnlockPages 或 MmUnmapLockedPages。
(4) 在并未映射至系统地址的 MDL 上调用 MmUnmapLockedPages。
（5）从 NonPagedPoolSession 内存分配诸如事件或互斥体等同步对象。

设备驱动开发者有丰富的验证和调试工具可供使用，而驱动程序验证程序是一个重要的补充。很多设备驱动程序在首次配合驱动程序验证程序运行时就检查出了很多bug，因此驱动程序验证程序有助于整体改善 Windows 中运行的所有内核模式代码的质量。

## 6.6 即插即用管理器

在支持 Windows 识别和适应硬件配置变化的能力方面，PnP 管理器是一个主要组件。借此，用户无须理解硬件的复杂性或进行烦琐的手动配置，即可安装或移除设备。例如，PnP 管理器可以让运行中的 Windows 笔记本电脑放置在拓展坞上之后，自动检测到位于拓展坞中的新增设备，并使其可供用户使用。

即插即用支持需要在硬件、设备驱动程序以及操作系统层面进行协调。用于枚举和识别连接到总线上的设备所用的行业标准为 Windows 的即插即用支持建立了基础。例如，USB 标准定义了连接到 USB 总线的设备识别自身的方法。借助这一基础，Windows 即插即用支持提供了如下的能力。

（1）PnP 管理器可自动识别已安装的设备，这一过程包括在引导阶段枚举连接到系统的设备，以及在系统执行过程中检测设备的增加和移除。
(2) PnP 管理器还提供了硬件资源分类能力, 可将连接到系统的设备对硬件资源 (中断、I/O 内存、I/O 寄存器或总线资源) 的需求收集起来, 并通过一种名为资源仲裁 (resource arbitration) 的过程以最优化的方式分配这些资源, 让每个设备满足自身必要的操作要求。由于硬件设备可能在引导时进行的资源分配工作结束后添加至系统, PnP 管理器还必须能重新分配资源, 以满足动态增加的设备的需求。
（3）PnP 管理器还负责加载正确的驱动程序。PnP 管理器可以根据设备标识来判断系统中是否已经安装了能够管理该设备的驱动程序，如果已经安装，则会指示 I/O 管理器加载。如果尚未安装适合的驱动程序，内核模式 PnP 管理器会与用户模式 PnP 管理器通信进而安装该设备，但可能需要用户协助来找到适合的驱动程序。
(4) PnP 管理器还为硬件配置的变化检测实现了应用程序和驱动程序机制。应用程序或驱动程序有时候可能需要某一特定硬件设备才能正常工作，因此 Windows 为它们提供了一种在设备存在、加入或移除后获得通知的方法。
（5）提供了存储设备状态的位置，并会参与到系统安装、升级、迁移和脱机映像管理工作中。
(6) 让特殊的总线驱动程序将网络作为一种总线来检测，并为其上运行的设备创建设备节点，可支持通过网络连接的设备，例如网络投影仪和打印机。

## 6.6.1 即插即用的支持级别

Windows 的目标是提供全面即插即用，但可行的支持级别取决于所连接的设备和已安装的驱动程序。如果某个设备或驱动程序不支持即插即用，系统对即插即用的支持程度将会受到影响。此外，不支持即插即用的驱动程序可能会阻止其他设备被系统使用。表 6-6 列出了设备和驱动程序能够和不能支持即插即用时，不同组合情况所产生的影响。

表 6-6 设备和驱动程序的即插即用能力

| 设备类型 | 即插即用驱动程序 | 非即插即用驱动程序 |
| --- | --- | --- |
| 即插即用 | 完整即插即用 | 不支持即插即用 |
| 非即插即用 | 可能部分即插即用 | 不支持即插即用 |

不兼容即插即用的设备，是指不支持自动检测的设备，如旧的 ISA 声卡。由于操作系统不知道硬件位于什么物理位置，某些操作（例如笔记本电脑的拓展坞移除、睡眠和休眠）将无法使用。然而，如果为这样的设备手动安装了即插即用驱动程序，驱动程序至少可以为设备实现 PnP 管理器引导下的资源分配能力。

不兼容即插即用的驱动程序包括旧的驱动程序，例如针对 Windows NT 4 编写的驱动程序。虽然这些驱动程序也许可以在新版 Windows 中正常工作，但如果需要重新分配资源来满足动态加入的新设备的需求，PnP 管理器将无法重新配置为此类设备分配的资源。例如，某个设备也许可以使用 I/O 内存范围 A 和 B，在系统引导过程中，PnP 管理器为其分配了范围 A。如果稍后有个只能使用范围 A 的新设备被连接到系统，PnP 管理器将无法指示第一个设备的驱动程序重新配置自己以使用范围 B。这会导致第二个设备无法获得所需资源，进而导致该设备无法被系统所用。旧的驱动程序还可能影响计算机睡眠或休眠的能力（见 6.9 节）。

## 6.6.2 设备的枚举

当系统引导、从休眠状态恢复，或收到明确指令要求这样做（例如在设备管理器界面下单击了 Scam for Hardware Changes 按钮）时，PnP 管理器便会进行设备枚举。PnP 管理器会构建设备树（马上会讲到），并将其与上一次枚举后存储的已知树（如果存在的话）进行比较。对于系统引导或从休眠状态恢复，存储的设备树内容为空。而新发现的设备和移除的设备需要特殊处理，例如加载正确的驱动程序（对于新发现的设备）或通知驱动程序设备已经被移除。

PnP 管理器的设备枚举工作会始于一个名为 Root（根）的虚拟总线驱动程序，Root 代表整个计算机系统，并充当了非即插即用驱动程序和 HAL 的总线驱动程序。HAL 充当的总线驱动程序可枚举直接连接到主板的设备以及电池等系统组件。然而此时并不会真正进行枚举，HAL 会依赖安装过程中记录在注册表中的硬件描述信息来检测主总线（大部分时候是 PCI 总线），以及诸如电池和风扇等设备。

主总线驱动程序会枚举总线上的其他设备，甚至可能找到其他总线，随后将由 PnP 管理器初始化其他总线的驱动程序。接着，这些驱动程序即可检测其他设备，包括其他附属总线。这种递归的枚举、加载驱动程序（如果驱动程序尚未加载）以及进一步枚举的过程将持续进行，直到系统中的所有设备均已检测出来并配置完成。

随着总线驱动程序将检测到的设备报告给 PnP 管理器，PnP 管理器会创建一种名为设备树的内部树，它代表了不同设备之间的关系。树上的每个节点叫作设备节点，也叫作 Devnode。每个 Devnode 包含了相关设备所对应的设备对象的信息，以及由 PnP 管理器存储在 Devnode 中的、与即插即用有关的其他信息。图 6-40 显示了一个简化后的设备树范例。其中一条 PCI 总线作为系统的主总线，USB、ISA 和 SCSI 总线连接到该主总线。

从开始菜单的程序/管理工具文件夹中打开计算机管理控制台后，可以从这里访问设备管理器工具（也可以从控制面板的系统工具中找到设备管理器链接），该工具显示了一个简单的列表，其中包含系统中以默认配置存在的设备。我们也可以打开设备管理器的View 菜单，选择 Devices by Connection 查看不同设备在设备树中的位置。图 6-41 显示了设备管理器中按照连接显示的设备视图范例。

![](images/page_482_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["摄像头"] --> B["USB Hub"]
  C["鼠标"] --> B
  D["外置调制解调器"] --> E["串口"]
  F["键盘"] --> G["PCI到ISA桥"]
  H["磁盘"] --> I["SCSI适配器"]
  B --> J["USB控制器"]
  E --> G
  G --> K["PCI总线"]
  K --> L["ACPI风扇"]
  K --> M["ACPI电池"]
  L --> N["根设备"]
  M --> N
  I --> N
```
</details>

图 6-40 设备树范例

![](images/page_482_image_4.webp)

<details>
<summary>text_image</summary>

Device Manager
File  Action  View  Help
✓ SurfacePro3
✓ ACPI x64-based PC
✓ Microsoft ACPI-Compliant System
ACPI Thermal Zone
GPIO Laptop or Slate Indicator Driver
Intel(R) Core(TM) i7-4550U CPU @ 1.70GHz
Intel(R) Core(TM) i7-4550U CPU @ 1.70GHz
Intel(R) Core(TM) i7-4550U CPU @ 1.70GHz
Intel(R) Power Engine Plug-in
PCI Express Root Complex
✓ High Definition Audio Controller
✓ Realtek High Definition Audio
Microphone Array (Realtek High Definition Audio)
Speakers (Realtek High Definition Audio)
High Definition Audio Controller
Intel(R) 8 Series LPC Controller (Premium SKU) - 9C43
✓ Intel(R) 8 Series PCI Express Root Port #3 - 9C14
Marvell AVASTAR Wireless-AC Network Controller
Intel(R) 8 Series SATA AHCI Controller - 9C03
Intel(R) 8 Series SMBus Controller - 9C22
✓ Intel(R) HD Graphics 5000
DELL U2515H(DisplayPort)
Generic PnP Monitor
Intel(R) Management Engine Interface
Intel(R) Serial IO DMA Controller
Intel(R) Serial IO GPIO Host Controller - INT33C7
Intel(R) Serial IO I2C Host Controller - 9C61
Intel(R) Serial IO I2C Host Controller - 9C62
Intel(R) USB 3.0 eXtensible Host Controller - 1.0 (Microsoft)
Microsoft AC Adapter
Microsoft Surface ACPI-Compliant Control Method Battery
PCI standard host CPU bridge
Surface Accessory Device
</details>

图 6-41 设备管理器中显示的设备树

## 实验:转储设备树

除了设备管理器，我们还可以使用内核模式调试器的!devnode 命令查看与设备树有关的更多细节信息。指定 01 作为命令选项即可转储内部设备树的 Devnode 结构，并通过缩进的格式体现其层次关系，如下所示。

```txt
1kd> !devnode 0 1
Dumping IopRootDeviceNode (= 0x85161a98)
```

```vba
DevNode 0x85161a98 for PDO 0x84d10390
    InstancePath is "HTREE\ROOT\0"
    State = DeviceNodeStarted (0x308)
    Previous State = DeviceNodeEnumerateCompletion (0x30d)
    DevNode 0x8515bea8 for PDO 0x8515b030
    DevNode 0x8515c698 for PDO 0x8515c820
        InstancePath is "Root\ACPI_HAL\0000"
        State = DeviceNodeStarted (0x308)
        Previous State = DeviceNodeEnumerateCompletion (0x30d)
        DevNode 0x84d1c5b0 for PDO 0x84d1c738
            InstancePath is "ACPI_HAL\PNP0C08\0"
            ServiceName is "ACPI"
            State = DeviceNodeStarted (0x308)
            Previous State = DeviceNodeEnumerateCompletion (0x30d)
            DevNode 0x85ebf1b0 for PDO 0x85ec0210
                InstancePath is "ACPI\GenuineIntel_-_x86_Family_6_Model_15\_0"
                ServiceName is "intelppm"
                State = DeviceNodeStarted (0x308)
                Previous State = DeviceNodeEnumerateCompletion (0x30d)
            DevNode 0x85ed6970 for PDO 0x8515e618
                InstancePath is "ACPI\GenuineIntel_-_x86_Family_6_Model_15\_1"
                ServiceName is "intelppm"
                State = DeviceNodeStarted (0x308)
                Previous State = DeviceNodeEnumerateCompletion (0x30d)
            DevNode 0x85ed75c8 for PDO 0x85ed79e8
                InstancePath is "ACPI\ThermalZone\THM_"
                State = DeviceNodeStarted (0x308)
                Previous State = DeviceNodeEnumerateCompletion (0x30d)
            DevNode 0x85ed6cd8 for PDO 0x85ed6858
                InstancePath is "ACPI\pnp0c14\0"
                ServiceName is "WmiAcpi"
                State = DeviceNodeStarted (0x308)
                Previous State = DeviceNodeEnumerateCompletion (0x30d)
            DevNode 0x85ed7008 for PDO 0x85ed6730
                InstancePath is "ACPI\ACPI0003\2&daba3ff&2"
                ServiceName is "CmBatt"
                State = DeviceNodeStarted (0x308)
                Previous State = DeviceNodeEnumerateCompletion (0x30d)
            DevNode 0x85ed7e60 for PDO 0x84d2e030
                InstancePath is "ACPI\PNP0C0A\1"
                ServiceName is "CmBatt"
```

每个 Devnode 可显示的信息包括以下内容:InstancePath，这是设备的枚举注册表键（存储在注册表 HKLM\SYSTEM\CurrentControlSet\Enum 键下）的名称；以及 ServiceName，对应了设备在注册表 HKLM\SYSTEM\CurrentControlSet\Services 键下的驱动程序注册表键。若要查看分配给每个 Devnode 的资源，例如中断、端口和内存，请指定 03 作为!devnode 命令的命令行选项。

## 6.6.3 设备栈

PnP 管理器在创建 Devnode，还会创建驱动程序对象和设备对象，借此管理并从逻辑上代表组成每个 Devnode 的设备之间的链接关系。这样的链接关系也叫作设备栈（见 6.4.2 节中的 “IRP 流程” 部分）。我们可以将设备栈看作设备对象/驱动程序对之间的有序列表。每个设备栈都是自下而上创建出来的。图 6-42 显示了一个 Devnode 范例（与图 6-6 相同），其中包含 7 个设备对象（都管理了同一个物理设备）。每个 Devnode 包含至少两个设备对象

(PDO 和 FDO)，但也可以包含多个设备对象。设备栈由下列内容组成。

（1）一个物理设备对象（PDO），当总线驱动程序在总线枚举过程中报告一个设备的存在后，PnP 便会指示总线驱动程序创建这样的 PDO。该 PDO 代表到设备的物理接口，始终位于设备栈的最底部。

（2）一个或多个分层的可选筛选器设备对象（FiDO），以及名为下层筛选器（“下层”这个词始终需要结合 FDO 一起考虑）的功能设备对象（FDO，具

![](images/page_484_image_6.webp)

<details>
<summary>text_image</summary>

LRP
</details>

![](images/page_484_image_7.webp)

<details>
<summary>text_image</summary>

FIDO
FIDO
FIDO
FIDO
FIDO
FiDO
FiDO
FiDO
PDO
</details>

上层筛选器驱动程序3
上层筛选器驱动程序2
上层筛选器驱动程序1
功能驱动程序
下层筛选器驱动程序2
下层筛选器驱动程序1
总线驱动程序

图 6-42 Devnode（设备栈）

体介绍见下文)。它们可能会用于拦截从 FDO 发给总线驱动程序的 IRP（这可能也是总线筛选器的目的）。

(3) 一个（且仅一个）功能设备对象（FDO），该 FDO 由功能驱动程序创建，PnP 管理器加载这样的驱动程序来管理检测到的设备。FDO 代表到设备的逻辑接口，对设备提供的功能具备最“深入”的了解。如果设备连接到由 FDO 所代表的设备上，功能驱动程序还可以充当总线驱动程序。功能驱动程序通常会创建与 FDO 的 PDO 所对应的接口（本质上是一种名称），这样应用程序和其他驱动程序就可以打开该设备并与其交互。有时候，功能驱动程序会拆分为单独的类/端口驱动程序以及小型端口驱动程序，通过它们的配合管理 FDO 的 I/O。
(4) 在 FDO 上层, 有一个或多个可选 FiDO, 它们也叫作上层筛选器。这是 FDO 的 IRP 头接触到的第一个目标。

![](images/page_484_image_14.webp)

注意 图 6-42 所示的多种设备对象有着不同的名称，这是为了更好地进行描述。实际上它们都是 DEVICE\_OBJECT 结构的实例。

设备栈是自下而上构建的，并且依赖 I/O 管理器的分层功能，因此 IRP 会从设备栈的顶部向下流动。不过设备栈中的任何一层都可以被选择用来完成该 IRP，详细介绍参见 6.4.2 节中的 “IRP 流程” 部分。

## 设备栈的驱动程序加载

在构建设备栈的过程中, PnP 管理器如何找到正确的驱动程序? 注册表提供了这些信息, 而这些信息被分散到 3 个重要的注册表键 (及其子键) 中, 见表 6-7。注意, CCS 是 CurrentControlSet 的缩写。

表 6-7 对即插即用驱动程序加载至关重要的注册表键

| 注册表键 | 简短名称 | 描述 |
| --- | --- | --- |
| HKLM\\System\\CCS\\Enum | Hardware 键 | 有关已知硬件设备的设置 |
| HKLM\\System\\CCS\\Control\\Class | Class 键 | 有关设备类型的设置 |
| HKLM\\System\\CCS\\Services | Software 键 | 有关驱动程序的设置 |

当总线驱动程序进行设备枚举并发现新设备后，首先创建一个代表所检测到物理设备的 PDO。随后会调用 IoInvalidateDeviceRelations（已在 WDK 中文档化）通知 PnP 管理器，并提供 BusRelations 枚举值和 PDO，借此告知 PnP 管理器在自己的总线上检测到改动。作为回应，PnP 管理器会（通过 IRP）向总线驱动程序询问设备标识符。

这个标识符是与具体总线相关的，例如 USB 设备标识符中包含一个代表生产该设备的硬件供应商的供应商 ID（Vendor ID，VID），以及由供应商分配给该设备的产品 ID（Product ID，PID）。对于 PCI 设备，需要一个类似的供应商 ID 以及设备 ID 才能以唯一的方式标识出该供应商的设备（此外还需要一些可选组件，详见 WDK 文档中有关设备 ID 格式的介绍）。即插即用功能将这些 ID 统称为设备 ID。PnP 管理器还会向总线驱动程序查询实例 ID，借此区分同一个硬件的不同实例。实例 ID 可以描述总线相关的位置（例如某个 USB 端口）或全局唯一标识符（例如一个序列号）。

设备 ID 和实例 ID 合起来可称为设备实例 ID（Device Instance ID，DIID），PnP 管理器会用它来定位表 6-7 中所示 Hardware 键下与该设备对应的键。该键下的子键具体形式为 <枚举器>\<设备 ID>\<实例 ID>，其中“枚举器”是总线驱动程序，“设备 ID”是某个类型设备的唯一标识符，“实例 ID”是同一个硬件不同实例的唯一标识符。

图 6-43 显示了 Intel 显卡的枚举子键范例。该设备对应的注册表键包含了描述性数据以及名为 Service 和 ClassGUID 的值（这些值来自安装驱动程序时使用的 INF 文件），可以帮助 PnP 管理器按照如下方式定位设备的驱动程序。

![](images/page_485_image_6.webp)

<details>
<summary>text_image</summary>

SAM
SECURITY
SOFTWARE
SYSTEM
ActivationBroker
ControlSet001
CurrentControlSet
Control
Enum
{30ebfbf8-df5f-4d4d-9fc5-a26c7fd1df4a}
{4E781CFC-87EE-459B-A319-9B0531EB7485}
{5d624f94-8850-40c3-a3fa-a4fd2080baf3}
{5E9A8CDC-14AB-4609-A017-68BCE594AB68}
{8e7bd593-6eEc-4c52-86a6-77175494dd8e}
ACPI
ACPI_HAL
BTH
ETHENUM
COMPOSITEBUS
DISPLAY
HDAUDIO
HID
HTREE
PCI
VEN_11AB&DEV_2B38&SUBSYS_045E0001&REV_00
VEN_8086&DEV_0A04&SUBSYS_0A041414&REV_09
VEN_8086&DEV_0ADC&SUBSYS_0A0C8086&REV_0
VEN_8086&DEV_0A26&SUBSYS_00051414&REV_09
3&11583659&0&10
VEN_8086&DEV_9C03&SUBSYS_9C031414&REV_04
Name	Type	Data
ab)(Default).REG_SZ	(value not set)
ab Capabilities.REG_DWORD	0x00000000 (0)
ab ClassGUID.REG_SZ	{4d36e968-e325-11ce-bfc1-08002be10318}
ab CompatibleIDs.REG_MULTI_SZ	PCI\VEN_8086&DEV_0A26&REV_09 PCI\VE
ab ConfigFlags.REG_DWORD	0x00000000 (0)
ab ContainerID.REG_SZ	{00000000-0000-0000-ffff-fhffffffff}
ab DeviceDesc.REG_SZ	@cem79.inf,%ihswgt3ut%;Intel(R) HD Graj
ab Driver.REG_SZ	{4d36e968-e325-11ce-bfc1-08002be10318}
ab HardwareID.REG_MULTI_SZ	PCI\VEN_8086&DEV_0A26&SUBSYS_00051-
ab LocationInformation.REG_SZ	@System32\drivers\pci.sys,#65536;PCI bus
ab Mfg.REG_SZ	@cem79.inf,%intel%;Intel Corporation
ab ParentidPrefix.REG_SZ	4&c17a0b355&0
ab Service.REG_SZ	igfx
</details>

图 6-43 Hardware 子键范例

（1）Service 值需要在 Software 键中查询，而驱动程序（SYS 文件）的路径会存储在 ImagePath 值中。图 6-44 显示了名为 igfx 的 Software 子键（来自图 6-43），这对应了 Intel 显卡驱动程序的位置。PnP 管理器会加载该驱动程序（如果尚未加载），并调用它的设备增加例程，随后有驱动程序来创建 FDO。
（2）如果存在名为 LowerFilters 的值，其中会通过多字符串包含要作为下层筛选器加载的驱动程序列表，这些内容会位于 Software 子键下。PnP 管理器会首先加载这些驱动程序，随后再加载与上述 Service 值相关的驱动程序。

![](images/page_486_image_3.webp)

图 6-44 Software 子键范例

（3）如果存在名为 UpperFilters 的值，这是一个驱动程序名称列表（与 LowerFilters 类似，同样位于 Software 子键下），在加载了 Service 值指向的驱动程序后，PnP 管理器也将用类似方式加载这些驱动程序。
（4）ClassGUID 值代表常规类型的设备（如显示、键盘、磁盘等），会指向（表 6-7 中的）Class 键下的一个子键。该键代表适用于此类型设备所有驱动程序的设置。尤其是，如果存在 LowerFilters 或 UpperFilters 值，它们会被像特定设备的 Hardware 键下的值那样处理。举例来说，这就可以忽略特定的键盘或制造商信息，直接加载键盘设备的上层筛选器。图 6-45 显示了键盘设备的类驱动程序。注意，虽然显示了友好名称（“Keyboard”），不过这里重要的是 GUID 本身（具体使用哪个类是在安装时由 INF 文件决定的）。这里存在一个 UpperFilters 值，列出了系统提供的键盘类驱动程序，任何键盘 Devnode 均会加载该驱动程序。（这里还有一个 IconPath 值，可用于决定键盘类型设备在设备管理器界面中显示的图标。）

![](images/page_486_image_8.webp)

<details>
<summary>text_image</summary>

(4d36e957-e325-11ce-bfc1-08002be ∧
(4d36e958-e325-11ce-bfc1-08002be
(4d36e969-e325-11ce-bfc1-08002be
(4d36e95a-e325-11ce-bfc1-08002be
(4d36e95b-e325-11ce-bfc1-08002be
(4d36e95c-e325-11ce-bfc1-08002be
(4d36e95d-e325-11ce-bfc1-08002be
(4d36e95e-e325-11ce-bfc1-08002be)
Name	Type	Data
(ab)(Default).REG_SZ	(value not set)
(ab)Class	REG_SZ	Keyboard
(ab)ClassDesc.REG_SZ	@%SystemRoot%\System32\SysClass.dll,-3002
(ab)IconPath.REG_MULTI_SZ	%SystemRoot%\System32\setupapi.dll,-3
(ab)NolnstallClass.REG_SZ	1
(ab)UpperFilters.REG_MULTI_SZ	kbdclass
</details>

图 6-45 键盘的 Class 键

总结来看，对于一个 Devnode，驱动程序的加载顺序如下。

（1）加载总线驱动程序，创建 PDO。
（2）按照（多字符串中）列出的顺序加载 Hardware 实例键中列出的任何下层筛选器，创建相应的筛选器设备对象（图 6-42 中的 FiDO）。
（3）按照顺序加载相应 Class 键中列出的任何下层筛选器，创建对应的 FiDO。
（4）加载 Service 值中列出的驱动程序，创建 FDO。
(5) 按照排列顺序加载 Hardware 实例键中列出的上层筛选器, 创建对应的 FiDO。
(6) 按照排列顺序加载相应 Class 键中列出的上层筛选器, 创建对应的 FiDO。

对于多功能设备（例如多功能打印机，或包含摄像头和音乐播放器功能的手机），Windows 还支持一种容器 ID 属性，该属性可关联给 Devnode。容器 ID 是一种 GUID，对单一物理设备的单一实例具备唯一性，并能被属于该设备的所有功能型 Devnode 共享，如图 6-46 所示。

容器 ID 是一种类似于实例 ID 的属性，同样由相应硬件的总线驱动程序返回该属性。随后当设备被枚举时，与同一个 PDO 关联的所有 Devnode 可以共享同一个容器 ID。由于 Windows 本身已经可以支持多种类型的总线（如 PnP-X、蓝牙以及 USB），因此大部分设备驱动程序可以直接返回特定总线的 ID，借此 Windows 即可生成对应的容器 ID。对于其他类型的设备或总线，驱动程序可以通过软件生成自己的唯一 ID。

![](images/page_487_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Windows PC"] --> B["多功能设备\n• 打印机\n• 扫描仪\n• 传真机"]
  B --> C["其他Devnode:\n• 容器ID: {3dd3e49d-869d-489c-aad4-255bef9f0043}"]
  D["打印机Devnode属性:\n• 容器ID: {a6858a00-5bc9-47ac-896d-ca96a44bc9ad}"]
  E["扫描仪Devnode属性:\n• 容器ID: {a6858a00-5bc9-47ac-896d-ca96a44bc9ad}"]
  F["传真机Devnode属性:\n• 容器ID: {a6858a00-5bc9-47ac-896d-ca96a44bc9ad}"]
  G["其他Devnode:\n• 容器ID: {5bdbf3d1-a63e-4fb1-903b-4f0f970c8da5}"]
  H["即插即用Devnode"]
  C -.-> I["多功能设备容器"]
  I -.-> J["即插即用Devnode"]
```
</details>

图 6-46 多功能打印机在 PnP 管理器看来只有唯一的 ID

最后，当设备驱动程序未提供容器 ID 时，Windows 可以通过诸如 ACPI 等机制查询该总线的拓扑（如果可用的话），进而做出合理猜测。通过理解某个设备是否是另一个设备的子设备，以及设备是否可以移除、热插拔或被用户接触到（而非主板上的内部组件），Windows 就可以为反映多功能设备的设备节点正确地分配容器 ID。

将设备按照容器 ID 进行分组的做法还可以为最终用户带来一个好处，这主要体现在设备和打印机用户界面中。该功能可以将多功能打印机的扫描仪、打印机和传真组件统一显示为一个图形化元素，而非显示为 3 个不同的设备。例如在图 6-47 中，HP 6830 打印/传真/扫描一体机就被显示为一个设备。

![](images/page_487_image_7.webp)

<details>
<summary>text_image</summary>

C:\Documents and Printers
↑ << Hardware and Sound > Devices and Printers
Add a device Add a printer
✓ Devices (6)
✓ Printers (5)
Fax HPC995BC (HP Officejet Pro 6830) Microsoft Print to PDF Microsoft XPS Document Writer Send To OneNote 2016
Unspecified (1)
12 items
</details>

图 6-47 控制面板中的设备和打印机工具

## 实验:在设备管理器中查看有关 Devnode 的细节信息

设备管理器工具可以通过 Details 选项卡显示每个设备节点的详细信息。该选项卡可供我们查看不同类型的字段，包括 Devnode 的实例 ID、硬件 ID、服务名称、筛选器以及电源能力。

Details 选项卡中的选项列表已经展开，其中列出了可供访问的各种类型的信息，如图 6-48 所示。

![](images/page_488_image_5.webp)

<details>
<summary>text_image</summary>

Intel(R) HD Graphics 5000 Properties
General Driver Details Events Resources
Intel(R) HD Graphics 5000
Property
Device description
Device description
Device instance path
Hardware Ids
Compatible Ids
Capabilities
Status
Problem code
Config flags
Class
Class Guid
Driver date
Driver version
Provider
Inf section
Matching device Id
Rank of driver
Service
Address
BIOS device name
Base container Id
Bus number
Bus relations
</details>

图 6-48 可供访问的各种类型的信息

## 6.6.4 驱动程序对即插即用的支持

为了支持即插即用，驱动程序必须实现一个即插即用分发例程（IRP\_MJ\_PNP）、一个电源管理分发例程（IRP\_MJ\_POWER，见6.9节），以及一个设备添加例程。不过与功能或筛选器驱动程序的不同之处在于，总线驱动程序必须支持即插即用请求。例如，在系统引导过程中，PnP管理器引导设备枚举时会通过PnP IRP向总线驱动程序请求在各自总线上已发现设备的描述信息。

功能驱动程序和筛选器驱动程序可以通过自己的增加设备例程准备好管理相应的设备，但它们并不直接与硬件设备通信，而是需要等待 PnP 管理器向它们的即插即用分发例程发送针对该设备的启动设备命令（一种 IRP\_MN\_START\_DEVICE 微型 PnP IRP 代码）。在发送启动设备命令前，PnP 管理器会通过资源仲裁（arbitration）来决定要为设备分配哪些资源。启动设备命令中包含了 PnP 管理器在资源仲裁后决定的资源分配情况。当驱动程序收到启动设备命令后，即可配置自己的设备使用指定资源。如果应用程序试图打开一个尚未启动完成的设备，将会收到一条提示设备不存在的错误信息。

设备启动后，PnP 管理器可向驱动程序发送额外的即插即用命令，包括与将设备从系统中移除，或是重新分配资源有关的命令。举例来说，当用户使用图 6-49 所示的设备移除/弹出工具时（可单击任务栏通知区域中的 USB 连接器图标打开该工具），即可让Windows 弹出 USB 闪存盘，此时 PnP 管理器会向针对该设备注册过即插即用通知的任何应用程序发送查询-移除通知。应用程序通常会为自己的某些句柄注册该通知，并会

在查询-移除通知过程中关闭注册过的句柄。如果没有任何应用程序“否决”该查询-移除请求，PnP管理器便会向负责待移除设备的驱动程序发送一条查询-移除命令（IRP\_MN\_QUERY\_REMOVE\_DEVICE）。此时，驱动程序还有机会拒绝移除，或借此机会确保与该设备有关的所

![](images/page_489_image_4.webp)

<details>
<summary>text_image</summary>

Open Devices and Printers
Eject USB 2.0 FD
- (G:)
</details>

图 6-49 设备移除/弹出工具

有未处理 I/O 操作均已完成，并开始拒绝以该设备为目标的后续 I/O 请求。如果驱动程序同意移除请求，且该设备已没有依然打开的句柄，PnP 管理器随后将向驱动程序发送移除命令（IRP\_MN\_REMOVE\_DEVICE），请求让该驱动程序不要继续访问这个设备，并代表设备释放驱动程序曾经分配的所有资源。

当 PnP 管理器需要重新分配某个设备的资源时，首先会询问驱动程序是否可以向驱动程序发送一条查询-停止命令（IRP\_MN\_QUERY\_STOP\_DEVICE），进而暂时挂起设备上的所有后续操作。驱动程序可以同意该请求（如果这样做不会导致数据丢失或出错的话），或拒绝该请求。与查询-移除命令类似，如果驱动程序同意了该请求，驱动程序将完成所有尚未处理的 I/O 操作，并且对于无法在终止之后重新启动的设备，将不再发起新的 I/O 请求。驱动程序通常会查询新的 I/O 请求，这样资源重组（reshuffling）对于当前访问该设备的应用程序来说就是完全透明的。随后，PnP 管理器会向设备发送一条停止命令（IRP\_MN\_STOP\_DEVICE）。此时，PnP 管理器可以指示驱动程序将不同的资源分配给该设备，并再次向设备发送一条启动设备命令。

从本质上来看，各种即插即用命令是在引导设备通过运行状态机（operational state machine）形成一种妥善定义的状态转换表，如图 6-50 所示（状态示意图体现了由功能驱动程序实现的状态机，总线驱动程序会实现一种更复杂的状态机）。图 6-50 中的每个转换都通过其较短的 IRP 常量名称标记，但不包含 IRP\_MN\_前缀。有一种状态我们尚未讨论过，即 PnP 管理器的命令（IRP\_MN\_SURPRISE\_REMOVAL）所产生的结果。如果用户在毫无预警的前提下突然移除了某个设备，例如在不使用移除/弹出工具的情况下弹出了 PCMCIA 卡，或设备本身发生故障了，就会产生这个命令。该命令会告诉驱动程序立即终止与该设备的所有交互，因为设备已经不再连接到系统，并且会取消所有尚未处理的 I/O 请求。

![](images/page_489_image_9.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  Start["未启动"] -->|START_DEVICE| Init["已启动"]
  Init -->|QUERY_STOP_DEVICE| Stop["等待停止"]
  Init -->|QUERY_REMOVE_DEVICE| Remove["等待移除"]
  Init -->|CANCEL_STOP_DEVICE| Stop
  Init -->|SURPRISE_REMOVAL| Emergency["突发移除"]
  Emergency -->|REMOVE_DEVICE| Remove
  Remove -->|REMOVE_DEVICE| Start
  Remove -->|CANCEL_REMOVE_DEVICE| Init
  Stop -->|STOP_DEVICE| Stop
  Stop -->|QUERY_STOP_DEVICE| Init
  Start --> End["已停止"]
```
</details>

图 6-50 设备即插即用状态转换

## 6.6.5 即插即用驱动程序的安装

如果 PnP 管理器遇到一个尚未安装驱动程序的设备，则需要依赖用户模式的 PnP 管理器指导安装过程。如果设备是在系统引导过程中检测到的，将会为该设备定义一个 Devnode，但加载过程会被延后至用户模式 PnP 管理器启动成功后进行。（用户模式 PnP 管理器服务是在标准的 Svchost.exe 实例中通过 Umpnpmgr.dll 实现的。）

驱动程序安装过程所涉及的组件如图 6-51 所示。图中深色对象对应了通常由系统提供的组件，颜色较浅的对象则包含在驱动程序的安装文件中。首先，总线驱动程序使用设备 ID [第（1）步] 提醒 PnP 管理器自己枚举到一个设备。PnP 管理器会检查注册表中是否存在相应的功能驱动程序，如果找不到，则会将新设备的设备 ID 告知用户模式 PnP 管理器 [第（2）步]。用户模式 PnP 管理器首先会尝试着在无须用户介入的情况下自动安装。如果安装过程需要展示要求用户交互的对话框，并且当前登录用户具备管理员特权，用户模式 PnP 管理器会启动 Rundll32.exe 应用程序（该应用程序还承载了传统控制面板.cpl 工具），进而执行硬件安装向导 [第（3）步] (%SystemRoot%\System32\Newdev.dll)。如果当前登录的用户不具备管理员特权（或如果无用户登录），但是设备的安装需要用户交互，用户模式 PnP 管理器会将安装过程延后至特权用户登录时再继续。硬件安装向导会使用 Setupapi.dll 和 CfgMgr32.dll（配置管理器）API 函数定位与所检测到的设备兼容的驱动程序对应的 INF 文件。该过程可能需要用户指定包含供应商所提供 INF 文件的安装介质，或者向导可能会在 Windows 发布时所包含的驱动存储 (%SystemRoot%\System32\DriverStore) 中查找适合的 INF 文件，否则可能会需要通过 Windows Update 下载。安装过程分为两步。首先，第三方驱动程序开发者将驱动程序包导入驱动存储；其次，系统执行实际的安装过程，这始终是通过 %SystemRoot%\System32\Drvinst.exe 进程进行的。

![](images/page_490_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["硬件\n安装向导"] -->|>3| B["用户模式\nPnP管理器"]
  C["配置和\nCfgMgr API"] -->|>4| D["类安装器和设备\n协同安装器"]
  B --> E["PnP管理器"]
  E --> F["筛选器驱动程序"]
  E --> G["功能驱动程序"]
  E --> H["筛选器驱动程序"]
  E --> I["总线驱动程序"]
  style A fill:#f9f9f9,stroke:#333,stroke-width:2px
  style B fill:#f9f9f9,stroke:#333,stroke-width:2px
  style E fill:#f9f9f9,stroke:#333,stroke-width:2px
  style F fill:#f9f9f9,stroke:#333,stroke-width:2px
  style G fill:#f9f9f9,stroke:#333,stroke-width:2px
  style H fill:#f9f9f9,stroke:#333,stroke-width:2px
  style I fill:#f9f9f9,stroke:#333,stroke-width:2px
```
</details>

图 6-51 驱动程序安装过程所涉及的组件

为了找到新设备的驱动程序，安装过程会从总线驱动程序获取硬件 ID 列表（详见前文）和兼容 ID 列表。兼容 ID 更为通用，例如来自特定供应商的 USB 鼠标可能包含一个提供了独特功能的特殊按键，但如果缺乏必要的驱动程序，针对通用鼠标的兼容 ID 可以安装伴随 Windows 发布的通用驱动程序，借此至少获得最基本、常用的鼠标功能。

这些 ID 描述了硬件可以通过驱动程序安装文件（Installation File，INF）进行标识的所有可能方式。该列表进行了排序，因此有关硬件最具体的描述会位于列表的最前方。如果在多个 INF 中找到匹配的项，则会按照下列顺序应用。

(1) 更精准的匹配胜过不那么精准的匹配。
(2) 带数字签名的 INF 胜过不带数字签名的 INF。
(3) 签名较新的 INF 胜过签名较老的 INF。

注意 如果根据兼容 ID 找到了匹配项，硬件安装向导可以要求用户提供介质，以便安装伴随硬件提供和更新的驱动程序。

INF 文件可用于定位功能驱动程序的文件，其中包含的指令可以填充该驱动程序在注册表中的枚举键和类键，以及复制所需文件。此外 INF 文件可能还会引导硬件安装向导 [第（4）步] 启动类或设备协同安装器 DLL，进而执行特定于类或设备的安装步骤，例如显示配置对话框让用户指定设备设置。最后，当组成 Devnode 的驱动程序顺利加载后，设备/驱动程序栈就构建完成了。

## 实验:查看驱动程序的 INF 文件

当驱动程序或其他软件安装了 INF 文件后，系统会将该 INF 文件复制到 %SystemRoot%\Inf 目录。有一个文件会始终位于这里，那便是 Keyboard.inf，因为这是键盘类驱动程序的 INF 文件。用记事本打开该文件即可查看其内容，随后应该可以看到类似下列信息（分号后面的内容均为注释）。

```ini
; KEYBOARD.INF -- This file contains descriptions of Keyboard class devices
;
;
; Copyright (c) Microsoft Corporation. All rights reserved.

[Version]
Signature   ="$Windows NT\$"
Class       =Keyboard
ClassGUID   ={4D36E96B-E325-11CE-BFC1-08002BE10318}
Provider     =%MSFT%
DriverVer=06/21/2006,10.0.10586.0

[SourceDisksNames]
3426=windows cd

[SourceDisksFiles]
i8042prt.sys    = 3426
kbdclass.sys    = 3426
kbdhid.sys      = 3426
...
```

INF 文件使用了传统的 INI 格式，方括号代表不同的节，随后是用等号分隔的键值对。INF 文件并非从头到尾按顺序 “执行” 的，相反它更像一种树，其中的某些值指向某个以该值为名的节，执行过程可以从节继续下去（详见 WDK 文档）。

如果在这种文件中搜索.sys，会看到类似于指示用户模式 PnP 管理器安装 i8042prt.sys 和 kbdclass.sys 驱动程序这样的节内容。

```txt
...
[i8042prt_CopyFiles]
i8042prt.sys,,,0x100

[KbdClass.CopyFiles]
kbdclass.sys,,,0x100
...
```

在安装驱动程序前，用户模式 PnP 管理器会检查系统的驱动程序签名策略。如果设置要求系统必须阻止或警告安装未签名驱动程序的行为，用户模式 PnP 管理器会检查驱动程序的 INF 文件，通过其中的一项找到包含该驱动程序数字签名的目录（Catalog，一种扩展名为.cat 的文件）。

微软 Windows 硬件质量实验室（WHQL）会测试包含在 Windows 中的驱动程序，以及由硬件供应商提交的驱动程序。如果驱动程序通过了 WHQL 测试，微软会对其“签名”。这意味着 WHQL 获得了代表该驱动程序中所有文件（包括映像文件）的散列值，也就是唯一值，随后会使用微软的驱动程序签名私钥对其进行密码学签名。签名后的散列值会保存在目录文件中，并包含在 Windows 安装介质内，或交回给提交该驱动程序的供应商，由供应商将其包含在自己的驱动程序内。

## 实验:查看目录文件

在安装诸如驱动程序这种包含目录文件的组件时，Windows 会将目录文件复制到 %SystemRoot%\\System32\Catroot 下的一个目录中。在资源管理器中打开该目录，即可看到包含 .cat 文件的子目录。例如 Nt5.cat 和 Nt5ph.cat 存储了 Windows 系统文件的签名和页面散列。

如果打开一个此类目录文件，会出现一个包含两个选项卡的对话框。其中 General 选项卡显示了有关该目录文件数字签名的信息，Security Catalog 选项卡显示了该目录文件中所签名组件的散列。图 6-52 显示了一个来自 Intel 音频驱动程序的目录文件，其中显示了音频驱动程序 SYS 文件的散列。目录中的其他散列都与伴随该驱动程序提供的其他 DLL 有关。

![](images/page_492_image_10.webp)

<details>
<summary>text_image</summary>

Security Catalog
General Security Catalog
Catalog entries:
Tag
1D6EB8A468C4C39F785E8620F9F7AFAC7B97E110223E1597DCEA...
35DF7940476D20FBA12C4EA63C89D8563E832HD
82814F6D48DA083340E9016D15648CB0EB51EF3A
D8B4A9A246D53A6D426B5799B314A1DE54B1000F910DSA0779CE...
Entry details
Field Value
DRMLlevel 1300
OSATH 2:6.2.2:6.5.2:10.0
Value:
intcdaud.sys
OK
</details>

图 6-52 来自 Intel 音频驱动程序的一个目录文件

在安装驱动程序的同时，用户模式 PnP 管理器会从目录文件中提取驱动程序的签名，使用微软为驱动程序签名所用的公/私密钥对中的另一半解密该签名，并将结果散列与所要安装的驱动程序文件的散列进行对比。如果散列匹配，意味着该驱动程序成功通过了 WHQL 测试。如果驱动程序签名验证失败，用户模式 PnP 管理器会遵照系统驱动程序签名策略的设置执行操作，例如让安装失败、警告用户该驱动程序不带签名，或依然安装该驱动程序。

![](images/page_493_image_3.webp)

注意 如果驱动程序使用安装程序来安装，并且安装程序手动配置了注册表，并将驱动程序文件复制到系统中，同时驱动程序文件将由应用程序动态加载，此时 PnP 管理器的签名策略将不检查数字签名。相反，此时将由卷 2 第 8 章介绍的内核模式代码签名策略负责检查。仅通过 INF 文件安装的驱动程序会使用 PnP 管理器的驱动签名策略进行验证。

![](images/page_493_image_5.webp)

注意 用户模式 PnP 管理器还会检查即将安装的驱动程序是否位于由 Windows Update 维护的受保护驱动程序列表中。如果是，则会停止安装并警告用户。已知有兼容性问题或存在 bug 的驱动程序会被加入该列表，并被禁止安装。

## 6.7 常规驱动程序的加载和安装

前文介绍了 PnP 管理器是如何发现和加载硬件设备的驱动程序的。这些驱动程序大部分会“按需”加载，这意味着此类驱动程序只有在需要时（驱动程序负责的设备进入了系统）才被加载，而如果驱动程序管理的所有设备均被移除，驱动程序也会被卸载。

更概括地说，注册表中的 Software 键保存了驱动程序（以及 Windows 服务）的设置。虽然服务也是通过同一个注册表键管理的，但它们都是用户模式的程序，与内核驱动程序没有任何关系（不过服务控制管理器可以同时用于加载服务和设备驱动程序）。本节侧重于介绍驱动程序本身，对于服务的相关处理方式，请参阅卷 2 第 9 章。

## 6.7.1 驱动程序的加载

Software 键（位于注册表 HKLM\System\CurrentControlSet\Services 键下）的每个子键保存了一组控制驱动程序（或服务）中某些静态方面的值。其中一个值 ImagePath 在之前介绍 PnP 驱动程序的加载过程时已经讨论过了。图 6-44 展示了一个驱动程序注册表键的范例，表 6-8 总结了驱动程序的 Software 键中最重要的值（完整列表请参阅卷 2 第 9 章）。

表 6-8 驱动程序的 Software 键中最重要的值

| 值名称 | 描述 |
| --- | --- |
| ImagePath | 驱动程序映像文件(SYS)的路径 |
| Type | 代表该值对应的是一个服务还是一个驱动程序。值为1代表驱动程序,值为2代表文件系统(或筛选器)驱动程序,值为16(0x10)和32(0x20)代表服务。详见卷2第9章 |
| Start | 代表驱动程序的加载时机。可用选项如下:0(SERVICE_BOOT_START)驱动程序由引导加载器加载;1(SERVICE_SYSTEM_START)驱动程序在执行体初始化完毕后加载;2(SERVICE_AUTO_START)驱动程序由服务控制管理器加载;3(SERVICE_DEMAND_START)驱动程序按需加载;4(SERVICE_DISABLED)驱动程序不被加载 |

Start 值代表驱动程序（或服务）的加载阶段。在这方面，设备驱动程序和服务主要有两个不同之处。

（1）仅设备驱动程序可以将 Start 值设定为 Boot-start (0) 或 System-start (1)。这是因为这些阶段尚不存在用户模式，所以无法加载服务。
（2）设备驱动程序可以使用 Group 和 Tag 值（表 6-8 中未包含）控制引导阶段的加载顺序，但与服务不同，驱动程序无法指定 DependOnGroup 或 DependOnService 值（详见卷 2 第 9 章）。

卷 2 第 11 章将介绍引导过程的不同阶段，并解释启动程序的 Start 值为 0 意味着将由操作系统加载器加载该驱动程序。Start 值为 1 意味着由 I/O 管理器在执行体子系统初始化完毕后加载该驱动程序。I/O 管理器会按照驱动程序在引导阶段的加载顺序，调用驱动程序初始化例程。与 Windows 服务类似，驱动程序会使用注册表键中的 Group 值指定所属组，而注册表 HKLM\SYSTEM\CurrentControlSet\Control\ServiceGroupOrder 键下的 List 值决定了引导阶段这些组的加载顺序。

驱动程序还可以使用 Tag 值控制自己在组内的顺序，借此进一步细化自己的加载顺序。I/O 管理器会按照驱动程序注册表键中定义的 Tag 值对每个组中的驱动程序排序，不包含 Tag 的驱动程序会放在组的最末尾。我们可能假设 I/O 管理器会首先初始化 Tab 编号较小的驱动程序，随后处理编号较大的驱动程序，但情况并非总是如此。注册表 HKLM\SYSTEM\CurrentControlSet\Control\GroupOrderList 键定义了组内的 Tag 优先级，借助该键，微软和设备驱动程序开发者就可以使用重新定义的整数系统进行任意的处理。

![](images/page_494_image_8.webp)

注意 对 Group 和 Tag 的使用是一种源自早期 Windows NT 时代的习惯。实际上很少会用到这些标志。大部分驱动程序不应对其他驱动程序有依赖性（仅内核库会链接到驱动程序，例如 NDIS.sys）。

在驱动程序设置自己的 Start 值时，需要遵循如下的指导原则。

（1）非即插即用驱动程序设置 Start 值，可以体现自己想要在哪个引导阶段被载入。
（2）（即插即用和非即插即用）驱动程序如果必须由引导加载器在系统引导过程中加载，可将 Start 值设置为 Boot-start (0)。例如系统总线驱动程序和引导文件系统驱动程序就是这样做的。
(3) 对于非系统引导所必需的驱动程序, 如果能够检测到系统总线驱动程序无法枚举的设备, 可将 Start 值设置为 System-start (1)。例如检测到串口驱动程序, 即可通知 PnP 管理器由安装程序检测并记录在注册表中的标准 PC 串口是存在的。
（4）非即插即用驱动程序或文件系统驱动程序如果无须在系统引导过程中出现，可将 Start 值设置为 Auto-start (2)。例如为远程资源提供基于 UNC 的路径名（如\RemoteComputerName\SomeShare）的多种通用命名约定（Universal Naming Convention, UNC）提供程序（Multiple Universal Naming Convention Provider, MUP）驱动程序就是这样做的。
（5）非系统引导所必需的即插即用驱动程序可将 Start 值设置为 Demand-start (3)。例如网络适配器驱动程序。

对于即插即用驱动程序和用于枚举设备的驱动程序来说，Start 值的唯一用途在于确保操作系统加载器可以加载这样的驱动程序（如果该驱动程序是系统成功引导所必需的话）。除此之外，将由 PnP 管理器的设备枚举过程决定即插即用驱动程序的加载顺序。

## 6.7.2 驱动程序的安装

如前所述，即插即用驱动程序在安装过程中需要一个 INF 文件。INF 包含了该驱动程序可处理的硬件设备 ID，以及复制文件和设置注册表值的指令。其他类型的驱动程序（如文件系统驱动程序、文件系统筛选器以及网络筛选器）也需要 INF 文件，其中包含了与特定类型驱动程序有关的一组唯一值。

纯软件的驱动程序（例如 Process Explorer 所用的驱动程序）也可以使用 INF 文件安装，但没必要这样做。这些驱动程序可通过调用 CreateService API（或使用诸如 sc.exe 等封装工具）来安装，因为 Process Explorer 运行后会从可执行文件的资源中提取驱动程序（前提是使用提升后的权限运行）。对于 CreateService API，顾名思义可用于安装服务和驱动程序。提供给 CreateService 的参数可以指定是要安装驱动程序还是安装服务，并可用于指定 Start 值和其他参数（详见 Windows SDK 文档）。一旦安装完成，就会调用 StartService 加载该驱动程序（或服务），并照常调用 DriverEntry（如果加载的是驱动程序的话）。

纯软件的驱动程序通常会使用自己客户端所知的名称创建设备对象。例如，Process Explorer 会创建名为 PROCEXP152 的设备对象，随后 Process Explorer 会将该设备对象用于 CreateFile 调用，并接着调用诸如 DeviceIoControl 以便向驱动程序发送请求（由 I/O 管理器将其转换为 IRP）。图 6-53 显示了 Process Explorer 在\GLOBAL??目录中的对象符号链接（通过 Sysinternals 的 WinObj 工具查看）（别忘了，该目录下的名称可被用户模式客户端访问），这些符号链接是 Process Explorer 首次使用提升后权限运行时创建的。注意，它们会指向\Device 目录下的实际设备对象，并且符号链接和对象使用了相同名称（这并非必需的）。

![](images/page_495_image_6.webp)

<details>
<summary>text_image</summary>

File View Help
ArcName
BaseNamedObjects
Callback
Device
Driver
FileSystem
GLOBAL? 
KernelObjects
KnownDlls
KnownDlls32
NLS
ObjectTypes
RPC Control
Security
Sessions
Windows
Name / 
PIPE
PRN
ProcessManagement
PROCEXP152
Psched
RdpDrDvMgr
RESOURCE_HUB
ROOT#BasicDisplay#0000={5b45201d-f...}
ROOT=BasicRender#0000={1ca05180-a...}
ROOT=spaceport#0000={53f5630e-b6bf...}
ROOT=spaceport=0000={ef66a56f-88d1...}
ROOT=storvsp#0000={66cbde6f-1828-4...}
ROOT=SYSTEM#0000={0a4252a0-7e70-...}
ROOT=SYSTEM#0000={3c0d501a-140b-...}
ROOT=SYSTEM#0000={4747b320-62ce-...}
ROOT=SYSTEM#0000={53172480-4791-...}
ROOT=SYSTEM#0003={97ebaacb-95bd...}
Type
SymbolicLink
SymbolicLink
SymbolicLink
SymbolicLink
SymbolicLink
SymbolicLink
SymbolicLink
SymbolicLink
SymbolicLink
SymbolicLink
SymbolicLink
SymbolicLink
SymbolicLink
Device\Device\P namedPipe
\DosDevices\LPT1
\Device\ProcessManage...
\Device\PROCEXP152
\Device\Psched
\Device\RdpDrDvMgr
\Device\RESOURCE_HUB
\Device\0000009
\Device\000000d
\Device\0000009
\Device\0000003
\Device\000000e
\Device\0000014
\Device\0000014
\Device\0000014
\Device\0000014
</details>

图 6-53 Process Explorer 的符号链接和设备对象名称

## 6.8 Windows 驱动程序基础

Windows 驱动程序基础（Windows Driver Foundation，WDF）是一种针对驱动程序开发工作的框架，可简化诸如正确处理即插即用和电源 IRP 等常见任务。WDF 包含内核模式驱动程序框架（KMDF）和用户模式驱动程序框架（UMDF）。表 6-9 展示了不同版本 Windows（针对 Windows 7 和后续版本）对 KMDF 的支持情况，表 6-10 则展示了有关 UMDF 的情况。

表 6-9 KMDF 版本

| KMDF 版本 | 发布方法 | 包含于 Windows 版本 | 所开发驱动程序的运行平台 |
| --- | --- | --- | --- |
| 1.9 | Windows 7 WDK | Windows 7 | Windows XP 和后续版本 |
| 1.11 | Windows 8 WDK | Windows 8 | Windows Vista 和后续版本 |
| 1.13 | Windows 8.1 WDK | Windows 8.1 | Windows 8.1 和后续版本 |
| 1.15 | Windows 10 WDK | Windows 10 | Windows 10、Windows Server 2016 |
| 1.17 | Windows 10 版本 1511 WDK | Windows 10 版本 1511 | Windows 10 版本 1511 和后续版本、Windows Server 2016 |
| 1.19 | Windows 10 版本 1607 WDK | Windows 10 版本 1607 | Windows 10 版本 1607 和后续版本、Windows Server 2016 |

表 6-10 UMDF 版本

| UMDF 版本 | 发布方法 | 包含于 Windows 版本 | 所开发驱动程序的运行平台 |
| --- | --- | --- | --- |
| 1.9 | Windows 7 WDK | Windows 7 | Windows XP 和后续版本 |
| 1.11 | Windows 8 WDK | Windows 8 | Windows Vista 和后续版本 |
| 2.0 | Windows 8.1 WDK | Windows 8.1 | Windows 8.1 和后续版本 |
| 2.15 | Windows 10 WDK | Windows 10 | Windows 10 和后续版本、Windows Server 2016 |
| 2.17 | Windows 10 版本 1511 WDK | Windows 10 版本 1511 | Windows 10 版本 1511 和后续版本、Windows Server 2016 |
| 2.19 | Windows 10 版本 1607 WDK | Windows 10 版本 1607 | Windows 10 版本 1607、Windows Server 2016 |

Windows 10 还引入了通用驱动程序（universal driver）的概念（见第 2 章）。这些驱动程序会在多个版本的 Windows 10（从 IoT Core 到 Mobile，再到桌面）中使用一套通用的 DDI 实现。通用驱动程序可使用 KMDF、UMDF 2.x 或 WDM 构建。在 Visual Studio 的帮助下，此类驱动程序的构建相对较为简单，只需将目标平台设置为 Universal 即可。任何超出通用边界的 DDI 都会由编译器标注出来。

UMDF 版本 1.x 使用了基于 COM 的驱动程序编程模型，这与 KMDF 所用的 Object-based C 截然不同。UMDF 2 也与 KMDF 保持一致，并提供了几乎完全相同的 API，降低了 WDF 驱动程序开发的相关总体成本，但实际上如果有必要，只需少量工作即可将 UMDF 2.x 驱动程序转换为 KMDF。UMDF 1.x 不在本书讨论范围内，详见 WDK 文档。

下文将讨论 KMDF 和 UMDF，无论到底在哪个操作系统上运行，这两者的行为基本一致。

## 6.8.1 内核模式驱动程序框架

我们在第 2 章简要介绍了有关 Windows 驱动程序基础（WDF）的一些信息。在本节中，我们将深入讨论由该框架的内核模式部分，即 KMDF 所提供的组件和功能。注意，本节只会简要触及 KMDF 的某些核心架构。如果希望更全面地了解该主题，请参阅 WDK 文档。

![](images/page_496_image_11.webp)

注意 除了将要在下一节介绍的某些例外情况，本节讨论的大部分细节信息也适用于 UMDF 2.x。

## 1. KMDF 驱动程序的结构和运作

首先一起看看 KMDF 所支持的驱动程序或设备类型。一般来说，任何符合 WDM 格式的驱动程序都可由 KMDF 支持，只要该驱动程序执行了标准化的 I/O 处理和 IRP 操作。KMDF 并不适合未直接使用 Windows 内核 API、而是通过库调用至现有端口和类驱动程序的驱动程序。此类驱动程序无法使用 KMDF，原因在于它们只能通过提供到实际 WDM 驱动程序的回调来执行 I/O 处理。此外，如果驱动程序提供了自己的分发函数，而非依赖端口或类驱动程序，那么 IEEE 1394、ISA、PCI、PCMCIA 和 SD Client（适用于 Secure Digital 存储设备）驱动程序也可以使用 KMDF。

虽然 KMDF 在 WDM 的基础上提供了抽象，但前文介绍的驱动程序基本结构通常也适用于 KMDF 驱动程序。从核心来看，KMDF 驱动程序必须具备如下功能。

（1）一个初始化例程。与其他任何驱动程序类似，KMDF 驱动程序也有一个对驱动程序进行初始化的 DriverEntry 函数。KMDF 驱动程序会在此时初始化框架，执行驱动程序所需要的，或向框架描述驱动程序所需的任何配置和初始化步骤。对于非即插即用驱动程序，此时将创建第一个设备对象。
（2）一个增加设备例程。KMDF 驱动程序基于事件和回调（下文很快会介绍）运作，其中 EvtDriverDeviceAdd 回调可能是 PnP 设备最重要的回调，因为当 PnP 管理器在内核中枚举该驱动程序的设备时，由它负责接收通知。
(3) 一个或多个 EvtIo\*例程。与 WDM 驱动程序的分发例程类似, 这些回调例程负责处理来自特定设备队列的特定类型 I/O 请求。驱动程序通常会创建一个或多个队列, KMDF 则会将驱动程序所对应设备的 I/O 请求放置其中。这些队列可以通过请求类型和分发类型加以配置。

最简单的 KMDF 驱动程序可能只需要具备一个初始化例程和一个添加设备例程, 因为框架将默认提供大部分 I/O 处理类型（包括电源事件和即插即用事件）所需的通用功能。在 KMDF 模型中，事件代表运行时状态，驱动程序可以响应这样的事件，甚至在时间持续期间参与其中。这些事件与同步基元无关（同步的相关内容参见卷 2 第 8 章），而是框架内部的事件。

有些事件对驱动程序的运作很关键，或者需要某些特殊处理，对于此类事件，驱动程序会注册一个特定的回调例程来处理。其他情况下，驱动程序可以让KMDF来执行默认的常规操作。举例来说，在弹出事件（EvtDeviceEject）过程中，驱动程序可以选择支持弹出并提供回调，或回退至默认KMDF代码，借此告诉用户设备不支持弹出。然而并非所有事件都有默认行为，并且必须由驱动程序提供回调。例如前文刚介绍过的EvtDriverDeviceAddevent就位于任何即插即用驱动程序的核心部分。

## 实验:显示 KMDF 和 UMDF 2 驱动程序

伴随 Windows 调试工具包发布的 Wdfkd.dll 扩展提供了很多可用于调试和分析 KMDF 驱动程序与设备的命令（此时不应使用内置的 WDM 风格调试扩展，因为它们可能无法提供相同类型的 WDF 的相关信息）。我们可以使用调试器命令!wdfkd.wdfldr 显示已安装的 KMDF 驱动程序。下列范例显示了运行 32 位 Windows 10 的 Hyper-V 虚拟机的输出结果，其中列出了所有已经安装的内置驱动程序。

```txt
lkd> !wdfkd.wdfldr
--------------------------------------------------------------------------------
KMDF Drivers
--------------------------------------------------------------------------------
LoadedModuleList      0x870991ec
--------------------------------------------------------------------------------
LIBRARY_MODULE 0x8626aad8
  Version       v1.19
  Service       \Registry\Machine\System\CurrentControlSet\Services\Wdf01000
  ImageName     Wdf01000.sys
  ImageAddress 0x87000000
  ImageSize    0x8f000
  Associated Clients: 25
```

```csv
ImageName Ver WdfGlobals FxGlobals ImageAddress ImageSize
umpass.sys v1.15 0xalae53f8 0xalae52f8 0x9e5f0000 0x00008000
peauth.sys v1.7 0x95e798d8 0x95e797d8 0x9e400000 0x000ba000
mslldp.sys v1.15 0x9aed1b50 0x9aed1a50 0x8e300000 0x00014000
vmgid.sys v1.15 0x97d0fd08 0x97d0fc08 0x8e260000 0x00008000
monitor.sys v1.15 0x97cf7e18 0x97cf7d18 0x8e250000 0x0000c000
tsusbhub.sys v1.15 0x97cb3108 0x97cb3008 0x8e4b0000 0x0001b000
NdisVirtualBus.sys v1.15 0x8d0fc2b0 0x8d0fc1b0 0x87a90000 0x00009000
vmgencounter.sys v1.15 0x8d0fefd0 0x8d0feed0 0x87a80000 0x00008000
intelppm.sys v1.15 0x8d0f4cf0 0x8d0f4bf0 0x87a50000 0x00021000
vms3cap.sys v1.15 0x8d0f5218 0x8d0f5118 0x87a40000 0x00008000
netvsc.sys v1.15 0x8d11dedo 0x8d11dddo 0x87a20000 0x00019000
hyperkbd.sys v1.15 0x8d114488 0x8d114388 0x87a00000 0x00008000
dmvsc.sys v1.15 0x8doddb28 0x8dodda28 0x879a0000 0x000c000
umbus.sys v1.15 0x8b86ffdo 0x8b86fedo 0x874f0000 0x00011000
CompositeBus.sys v1.15 0x8b869910 0x8b869810 0x87df0000 0x000d000
cdrom.sys v1.15 0x8b863320 0x8b863220 0x87f40000 0x0024000
vmstorfl.sys v1.15 0x8b2b9108 0x8b2b9008 0x87c70000 0x000c000
EhStorClass.sys v1.15 0x8a9dacf8 0x8a9dabf8 0x878d0000 0x0015000
vmbus.sys v1.15 0x8a9887cO 0x8a9886cO 0x82870000 0x0018000
vdrvroot.sys v1.15 0x8a970728 0x8a970628 0x82800000 0x000f000
msisadrv.sys v1.15 0x8a964998 0x8a964898 0x873c0000 0x0008000
WindowsTrustedRTProxy.sys v1.15 0x8alf4c1O 0x8alf4b1O 0x87240000 0x0008000
WindowsTrustedRT.sys v1.15 0x8alf1fdO 0x8alfledO 0x87220000 0x0017000
intelpep.sys v1.15 0x8alef69O 0x8alef59O 0x87210000 0x000d000
acpiex.sys v1.15 0x86287fdO 0x86287edO 0x87oaoooo 0x0019000
```

Total: 1 library loaded

如果曾加载了 UMDF 2.x 驱动程序，它们也会显示在这里。而这也是 UMDF 2.x 库提供的收益之一（有关该话题的详情请参阅下文介绍 UMDF 的内容）。

注意，KMDF 库是在 Wdf01000.sys 中实现的，目前的 KMDF 中其版本为 1.x。后续版本的 KMDF 可能会将该文件版本升级至 2.x，并可能在其他内核模块，例如 Wdf02000.sys 中实现。未来的新版模块将能与目前的 1.x 版模块并行运行，每个模块加载针对相应版本编译的驱动程序。这样即可确保以不同的大版本 MKDF 库为目标构建的驱动程序之间的隔离与独立。

## 2. KMDF 对象模型

KMDF 对象模型是一种使用 C 语言实现、基于对象、具备属性的方法和事件，有点类似于内核模型，但并不使用对象管理器。相反，KMDF 在内部管理自己的对象，将其以句柄的形式暴露给驱动程序，并维持了不透明的数据结构。对于每个对象类型，框架提供了针对对象执行操作所需的例程（也叫作方法），例如用于创建设备对象的 WdfDeviceCreate。此外，对象可以具备能够通过 Get/Set API（用于进行绝对不会失败的修改）或 Assign/Retrieve API（用于可能会失败的修改）访问的特定数据字段或成员，这些也叫作属性。例如 WdfInterruptGetInfo 函数可以返回与特定中断对象（WDFINTERRUPT）有关的信息。

KMDF 对象与内核对象在实现方面的另一个不同之处在于，内核对象涉及的是截然不同并且相互独立的对象类型，而所有 KMDF 对象都是同一个层次结构的一部分，大部分对象类型都要与父对象绑定。其中根对象为 WDFDRIVER 结构，用于描述实际的驱动程序，该结构及其含义可以类比为 I/O 管理器提供的 DRIVER\_OBJECT 结构，KMDF 的其他所有结构均为这个根对象的子对象。另一个重要的对象是 WDFDEVICE，主要与系统中已检测到设备的特定实例有关，必须使用 WdfDeviceCreate 创建，并且它也可以类比为 WDM 模型以及 I/O 管理器所用的 DEVICE\_OBJECT 结构。

表 6-11 列出了 KMDF 可支持的对象类型。

表 6-11 KMDF 可支持的对象类型

| 对象 | 类型 | 描述 |
| --- | --- | --- |
| 子列表 | WDFCHILDLIST | 与设备有关的子 WDFDEVICE 对象列表,只被总线驱动程序使用 |
| 集合 | WDFCOLLECTION | 相似类型的对象列表,例如一组筛选后的 WDFDEVICE 对象 |
| 延迟过程调用 | WDFDPC | DPC 对象的一个实例 |
| 设备 | WDFDEVICE | 设备的一个实例 |
| DMA 通用缓冲区 | WDFCOMMONBUFFER | 设备和驱动程序可通过 DMA 访问的一个内存区域 |
| DMA 启用器 | WDFDMAENABLER | 可以为驱动程序的特定通道启用 DMA |
| DMA 事务 | WDFDMATRANSACTION | DMA 事务的一个实例 |
| 驱动程序 | WDFDRIVER | 驱动程序的一个对象,代表驱动程序及其参数、回调等东西 |
| 文件 | WDFFILEOBJECT | 文件对象的一个实例,可充当应用程序和驱动程序间的通信渠道 |
| 常规对象 | WDFOBJECT | 可用于将驱动程序定义的自定义数据作为一个对象,封装到框架的对象数据模型内部 |
| 中断 | WDFINTERRUPT | 驱动程序必须处理的中断的一个实例 |
| I/O 队列 | WDFQUEUE | 代表特定的 I/O 队列 |
| I/O 请求 | WDFREQUEST | 代表针对 WDFQUEUE 的特定请求 |
| I/O 目标 | WDFIOTARGET | 代表被特定 WDFREQUEST 作为目标的设备栈 |
| 旁视列表 | WDFLOOKASIDE | 描述了执行体的旁视列表(见第5章) |
| 内存 | WDFMEMORY | 描述了换页或非换页池的内存区域 |
| 注册表键 | WDFKEY | 描述了注册表键 |
| 资源列表 | WDFCMRESLIST | 标识了可分配给 WDFDEVICE 的硬件资源 |
| 资源范围列表 | WDFIORESLIST | 标识了某个 WDFDEVICE 可能的硬件资源范围 |
| 资源要求列表 | WDFIORESREQLIST | 包含 WDFIORESLIST 对象数组,描述了某个 WDFDEVICE 所有可能的硬件资源范围 |
| 旋转锁 | WDFSPINLOCK | 描述了旋转锁 |
| 字符串 | WDFSTRING | 描述了一种 Unicode 字符串结构 |
| 计时器 | WDFTIMER | 描述了执行体计时器(详见卷2第8章) |
| USB 设备 | WDFUSBDEVICE | 标识了 USB 设备的一个实例 |
| USB 接口 | WDFUSBINTERFACE | 标识了特定 WDFUSBDEVICE 上的一个接口 |
| USB 管道 | WDFUSBPIPE | 标识了到特定 WDFUSBINTERFACE 上一个端点的管道 |
| 等待锁 | WDFWAITLOCK | 描述了内核分发器事件对象 |
| WMI 实例 | WDFWMIINSTANCE | 描述了特定 WDFWMIPROVIDER 的 WMI 数据块 |
| WMI 提供程序 | WDFWMIPROVIDER | 描述了该驱动程序所支持的全部 WDFWMIINSTANCE 对象的 WMI 架构 |
| 工作项 | WDFWORKITEM | 描述了执行体工作项 |

对于上述每个对象，其他 KMDF 对象都可被附加为子对象。有些对象只有一两个有效的父对象，但也有些对象可能被附加至任意数量的父对象。例如 WDFINTERRUPT 对象必须关联至特定 WDFDEVICE，但 WDFSPINLOCK 或 WDFSTRING 对象可以将任何对象作为父对象。借此即可更细化地控制对象的有效性和使用情况，并减少全局状态变量的数量。完整的 KMDF 对象层次结构如图 6-54 所示。

![](images/page_500_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Components
    A["WDFCOLLECTION\nWDFKEY\nWDFLOOKASIDE\nWDFMEMORY\nWDFOBJECT\nWDFREQUEST (driver created)\nWDFSPINLOCK\nWDFSTRING\nWSFWAITLOCK"]
    B["WDFUSBPIPE"]
    C["WDFUSBINTERFACE"]
    D["WDFUSBDEVICE"]
    E["WDFCMRESLIST"]
    F["WDFCHILDLIST\nWDFFILOOBJECT\nWDFINTERRUPT\nWDFIOTARGET\nWDFREQUEST (edlivered from queue)"]
    G["WDFCOMMONBUFFER\nWDFTRANSACTION"]
    H["WDFDMAENABLER"]
    I["WDFWMIPROVIDER"]
    J["WDFWMIINSTANCE"]
    K["WDFFORDER"]
    L["WDFIORESREQLIST"]
    M["WDFFOEUE"]
    N["WDFDPC\nWDFTIMER\nWDFWORKITEM"]
  end

  A --> B
  B --> C
  C --> D
  D --> E
  E --> F
  F --> G
  G --> H
  H --> I
  I --> J
  J --> K
  K --> L
  L --> M
  M -.-> N
  N -.-> I
  M -.-> K
  M -.-> L
  M -.-> K
```
</details>

图 6-54 完整的 KMDF 对象层次结构

前文以及图 6-54 所示的关联情况并不一定是直接的。父对象必须位于层次结构链上，这意味着某一个祖先节点必须为相同类型。这种关系对于具体的实现很有帮助，因为对象层次结构不仅会影响对象的位置，同时也会影响到对象的寿命。每次创建子对象时，我们会通过它与父对象的链接为子对象添加一个引用计数。因此当父对象被销毁后，所有子对象也会被销毁。这也是诸如 WDFSTRING 或 WDFMEMORY 等关联对象关联到其他某个特定对象，而非关联到默认的 WDFDRIVER 对象时，即可在父对象被销毁时自动释放内存和状态信息的原因。

与这种层次结构概念密切相关的还有 KMDF 的对象上下文概念。由于（前文曾经提到）KMDF 对象是不透明的，并且需要关联到某个父对象位置，因此为了能够在框架的能力或支持范围外跟踪特定信息，必须能够允许驱动程序将自己的数据附加至对象。KMDF 对象可以使用对象上下文存储这些信息。此外还可以使用多个对象上下文区域，这样即可让同一个驱动程序中的多层代码通过不同方式与同一个对象交互。在 WDM 中，设备扩展自定义数据结构允许将此类信息关联给特定设备，但在 KMDF 中，甚至旋转锁或字符串也可以包含上下文区域。这种扩展能力使得负责 I/O 请求处理的每个库或每一层代码都可以根据自己所用上下文区域独立地与其他代码交互。

最后，KMDF 对象还会关联一系列属性，如表 6-12 所示。这些属性通常会配置为默认值，但当驱动程序指定 WDF\_OBJECT\_ATTRIBUTES 结构（类似于对象管理器创建内核对象时所用的 OBJECT\_ATTRIBUTES 结构）创建对象时，也可以覆盖这些默认值。

表 6-12 KMDF 对象属性

| 属性 | 描述 |
| --- | --- |
| ContextSizeOverride | 对象上下文区域的大小 |
| ContextTypeInfo | 对象上下文区域的类型 |
| EvtCleanupCallback | 用于在删除前通知驱动程序对象已经清理所用的回调(引用可能依然存在) |
| EvtDestroyCallback | 用于在向驱动程序通知对象即将被删除时所用的回调(引用计数将归零) |
| ExecutionLevel | 描述了KMDF可调用的回调的IRQL最大值 |
| ParentObject | 标识了对象的父对象 |
| SynchronizationScope | 决定了回调是否要与父对象、队列或设备保持同步,或不与任何东西同步 |

## 3. KMDF 的 I/O 模型

KMDF 的 I/O 模型遵循了本章前文讨论过的 WDM 机制。实际上，我们甚至可以将框架本身视作一种 WDM 驱动程序，因为它使用了内核 API 和 WDM 行为来抽象 KMDF 并使其可以正常生效。在 KMDF 中，框架驱动程序会设置自己 WDM 风格的 IRP 分发例程，并控制发送给驱动程序的所有 IRP。在由 3 个 KMDF I/O 句柄（下文马上介绍）之一处理完成后，这些请求会被打包为相应的 KMDF 对象，并插入正确的队列中（如果需要的话），随后如果驱动程序对这些事件感兴趣，便会执行驱动程序回调。图 6-55 描述了 KMDF 的 I/O 流程和 IRP 的处理。

基于前文有关 WDM 驱动程序 IRP 处理过程的讨论，KMDF 会执行下列 3 个操作之一。

（1）将 IRP 发送给 I/O 句柄，进而处理标准化的设备操作。
（2）将 IRP 发送给 PnP 和电源句柄，进而处理此类事件并在状态变化后通知其他驱动程序。
（3）将 IRP 发送给 WMI 句柄，进而处理跟踪和日志记录。

随后这些组件会向驱动程序通知任何已经注册的事件,并可能将请求转发至另一个句柄以便进一步处理,进而根据内部句柄操作或调用驱动程序完成请求。如果 KMDF 已经完成了 IRP 的处理,但请求本身尚未处理完毕,KMDF 会采取下列一项操作。

（1）对于总线驱动程序和功能驱动程序，使用 STATUS\_INVALID\_DEVICE\_REQUEST 完成 IRP。

![](images/page_502_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["IRPs"] --> B["分发器"]
  B --> C["I/O请求处理程序"]
  B --> D["PnP/电源请求处理程序"]
  B --> E["WMI请求处理程序"]
  C --> F["非电源管理I/O队列"]
  C --> G["电源管理I/O队列"]
  F --> H["驱动程序回调"]
  G --> H
  H --> I["I/O目标"]
  D --> J["驱动程序回调"]
  E --> K["驱动程序回调"]
```
</details>

图 6-55 KMDF 的 I/O 流程和 IRP 的处理

(2) 对于筛选器驱动程序, 会将请求转发给下一个下层驱动程序。

KMDF 的 I/O 处理基于队列机制（WDFQUEUE，而非本章前文讨论过的 KQUEUE 对象）。KMDF 队列是一种可高度缩放的容器，其中保存了针对特定设备的 I/O 请求（打包为 WDFREQUEST 对象），除了对等待处理的 I/O 排序，还可提供丰富的功能。例如该队列可追踪当前活动的请求并为 I/O 取消、I/O 并发（一次执行并完成多个 I/O 请求的能力）以及 I/O 同步（见表 6-12 中有关对象属性的介绍）提供支持。典型的 KMDF 驱动程序会至少创建一个队列，将一个或多个事件关联至每个队列，同时提供了如下一些选项。

（1）与该队列关联的事件所注册的回调。
(2) 队列的电源管理状态。KMDF 同时支持可电源管理和不可电源管理的队列。对于前者, 将在必要时由 I/O 句柄唤醒设备 (如果可能的话), 并在设备没有正在排队的 I/O 时触发空闲计时器。同时会在系统从工作状态转为其他状态时调用驱动程序的 I/O 取消例程。
(3) 队列的分发方法。KMDF 可以用连续、并行或手动模式从队列交付 I/O。连续 I/O 一次交付一个（KMDF 需等待驱动程序完成上一个请求），并行 I/O 会尽可能快地交付。手动模式下，驱动程序必须手动从队列中获取 I/O。
（4）队列是否可接受长度为零的缓冲区，例如传入了实际上不包含任何数据的请求。

![](images/page_502_image_11.webp)

注意 分发方法只影响驱动程序队列内部同一时间内可处于活动状态的请求数量，并不能决定是否要以并发或连续的方式调用事件回调本身。此行为是通过前文提到的同步范围对象属性决定的。因此并行队列也可能在禁用并发的情况下依然收到多个传入的事件。

根据队列机制，KMDF I/O 句柄可执行多种与创建、关闭、清理、写入、读取或设备控制（IOCTL）请求有关的任务。

（1）对于创建请求，驱动程序可通过 EvtDeviceFileCreate 回调事件立即获得通知，或创建非手动队列来接受创建请求。随后须注册接收通知所需的 EvtIoDefault 回调。最后，如果未使用上述任何一种方法，KMDF 将使用成功代码完成请求，意味着默认情况下就算未提供自己的代码，应用程序也可打开到此类 KMDF 驱动程序的句柄。

(2) 对于清理和关闭请求, 驱动程序可以通过 EvtFileCleanup 和 EvtFileClose 回调事

件（如果已注册的话）立即获得通知。否则框架将直接用成功代码完成请求。

（3）对于写入、读取和 IOCTL 请求，将使用图 6-56 所示的流程。

![](images/page_503_image_4.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  Start(("O")) --> A{"驱动程序\n是否为此类请求提供了队列?"}
  A -->|N| B{"是否为筛选器\n驱动程序?"}
  A -->|Y| C{"队列是否接受\n请求?"}
  B -->|N| D["请求失败"]
  B -->|Y| E["将请求传递给下一个\n下层驱动程序"]
  C -->|N| F["创建代表该请求的\nWDFREQUEST对象"]
  C -->|Y| F
  F --> G{"队列是否接受\n电源管理?"}
  G -->|N| H["请求加入队列"]
  G -->|Y| I{"设备是否处于\n工作状态?"}
  I -->|N| H
  I -->|Y| J["通知PnP/电源处理\n程序启动设备"]
  H --> End(("O"))
  J --> End
```
</details>

图6-56 KMDF对读取、写入和IOCTLI/O请求的处理

## 6.8.2 用户模式驱动程序框架

Windows 包含了越来越多运行在用户模式、使用 WDF 中用户模式驱动程序框架的驱动程序。UMDF 第 2 版在对象模型、编程模型及 I/O 模型方面与 KMDF 保持了一致。然而这两个框架并不完全相同，因为用户模式和内核模式间有些与生俱来的差异。例如，表 6-11 列出的某些 KMDF 对象在 UMDF 中是不存在的，包括 WDFCHILDLIST、DMA 相关对象、WDFLOOKASIDELIST（旁视列表只能在内核模式分配）、WDFIORESLIST、WDFIORESREQLIST、WDFDPC 及 WMI 相关对象。但大部分 KMDF 对象和概念同样适用于 UMDF 2.x。

相比 KMDF，UMDF 有很多优势。

（1）UMDF 驱动程序在用户模式下执行，因此任何无法处理的异常只会导致 UMDF 承载进程崩溃，不会危及整个系统。
(2) UMDF 承载进程使用 Local Service 账户运行, 在本地计算机上只有极为有限的特权, 且只能匿名访问网络连接, 这些有助于减小安全攻击面。
（3）运行在用户模式意味着其 IRQL 始终为 0（PASSIVE\_LEVEL），因此驱动程序永远可以接受页面错误并使用内核分发器对象进行（事件、互斥体等的）同步。
(4) UMDF 驱动程度的调试比 KMDF 驱动程序的调试更容易, 因为调试步骤不需要两台计算机 (物理或虚拟)。

UMDF 最大的不足在于延迟较高，因为需要进行内核/用户模式的转换与通信（下文很快将会介绍）。此外，一些类型的驱动程序，例如高速 PCI 设备的驱动程序本就不应在用户模式下执行，所以无法使用 UMDF 编写。

在设计上，UMDF 主要是为了支持协议设备类，这是指完全使用相同的标准化通用协议，并在此基础上提供专门功能的设备。目前这些协议包括 IEEE 1394（火线）、USB、蓝牙、人机接口设备（Human Interface Device，HID）以及 TCP/IP。任何运行在这些总线之上（或通过网络连接）的设备都有可能适合使用 UMDF，例如便携式音乐播放器、输入设备、手机、相机和摄像头等。UMDF 还有另外两种应用:兼容 SideShow 的设备（辅助显示屏）和支持 USB 可移动存储（USB 批量传输设备）的 Windows 便携设备（Windows Portable Device，WPD）框架。最后，与 KMDF 类似，UMDF 也可以实现纯软件的驱动程序，例如为虚拟设备编写的驱动程序。

KMDF 驱动程序通过表现为 SYS 映像文件的驱动程序对象来运行, 而 UMDF 驱动程序运行在驱动程序承载进程 (%SystemRoot%\System32\WUDFHost.exe) 中, 这一点类似服务承载进程。该承载进程包含驱动程序本身、用户模式驱动程序框架 (实现为 DLL) 及运行时环境 (负责 I/O 分发、驱动程序加载、设备栈管理、内核通信及线程池)。

与内核中的情况类似，每个 UMDF 驱动程序都作为栈的一部分运行。栈中可以包含多个负责管理同一个设备的驱动程序。由于用户模式代码无法访问内核地址空间，UMDF 也通过到内核的特殊接口提供了可供这种访问的组件。这是由 UMDF 使用 ALPC 在内核模式一端实现的，本质上这是一种高效的进程间通信机制，可用于在用户模式驱动程序承载进程中与运行时环境通信。(ALPC 的相关内容参见卷 2 第 8 章。) UMDF 驱动程序模型的架构如图 6-57 所示。

![](images/page_504_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph UserMode["用户模式"]
    direction TB
    UMF_Dev["UMDF驱动程序"]
    UMF_Cap["UMDF框架"]
    UMF_On["UMDF运行时"]
    
    subgraph Internal Components["逻辑设备栈"]
      A["反射器（筛选器）"]
      B["内核模式驱动程序"]
      C["内核模式驱动程序"]
    end
    
    D["Windows内核"]
    E["驱动程序管理器"]
    F["应用程序"]
    G["Win32 API"]
    
    subgraph External Hardware["逻辑设备栈"]
  H["UMF_Dev"] --> I["UMF_Dev驱动程序"]
  H --> J["UMDF框架"]
  H --> K["UMDF运行时"]
    end
    
  L["反射器（筛选器）"] --> I
  L --> J
  L --> K
    
  A --> D
  B --> D
  C --> D
  D --> E
  E --> H
  E --> F
  F --> G
  G --> D
  H --> L
  I --> L
  J --> L
  K --> L
```
</details>

图 6-57 UMDF 驱动程序模型的架构

图 6-57 显示了管理两个不同硬件设备的两个设备栈，每个设备栈都通过自己的驱动程序承载进程运行了一个 UMDF 驱动程序。可以看到，整个架构由下列组件构成。

(1) 应用程序。驱动程序的客户端, 是标准的 Windows 应用程序, 可以像 KMDF 或 WDM 管理的设备那样使用相同 API 执行 I/O。应用程序不知道 (也不关心) 它们在与 UMDF 设备通信, 相关调用依然会发给内核 I/O 管理器。
(2) Windows 内核 (I/O 管理器)。I/O 管理器会根据应用程序 I/O API 为操作构建

IRP，与其他标准设备完全相同。

(3) 反射器。反射器是 UMDF 得以 “实现” 的主要原因。这是一种标准的 WDM 筛选器驱动程序 (%SystemRoot%\System32\Drivers\WUDFRd.sys)，位于 UMDF 驱动程序所管理的每个设备的设备栈顶层。反射器负责管理内核与用户模式驱动程序承载进程之间的通信。与电源管理、即插即用以及标准 I/O 有关的 IRP 会通过 ALPC 重定向至承载进程。借此，UMDF 驱动程序即可响应 I/O 并执行工作，同时可通过提供与设备枚举、安装和管理有关的操作参与到即插即用模型中。最后，反射器还负责监视驱动程序承载进程，以确保在足够长的时间里，它们可以持续响应请求，进而防止驱动程序和应用程序被挂起。
（4）驱动程序管理器。驱动程序管理器负责根据所连接的由 UMDF 管理的设备启动和退出驱动程序承载进程，同时负责管理设备上的信息。另外还负责响应来自反射器的消息，并将其应用给相应的承载进程（如对设备安装做出响应）。驱动程序管理器作为标准的 Windows 服务运行，该服务实现在 %SystemRoot%\System32\WUDFsvc.dll 中（承载于标准的 Svchost.exe 中），当设备的第一个 UMDF 驱动程序安装后，该服务会被配置为自动启动。所有驱动程序承载进程只需要运行一个驱动程序管理器实例（对于服务的承载进程也是如此），并且只有在该承载进程正常运行时 UMDF 驱动程序才能生效。
（5）承载进程。承载进程为真正的驱动程序（WUDFHost.exe）提供了地址空间和运行时环境。虽然它以 Local Service 账户运行，但并不是 Windows 服务，也不接受 SCM 的管理，只能由驱动程序管理器管理。承载进程还负责为实际硬件提供用户模式设备栈，该设备栈对系统中的所有应用程序可见。目前，每个设备实例都有自己的设备栈，并且每个设备站运行在单独的承载进程中。未来，多个实例可能共享同一个承载进程。承载进程是驱动程序管理器的子进程。
（6）内核模式驱动程序。如果某个由 UMDF 驱动程序管理的设备确实需要内核支持，那么即可针对该工作编写与之配套的内核模式驱动程序。借此，设备即可同时由 UMDF 和 KMDF（或 WDM）驱动程序管理。

将保存了内容的 USB 闪存盘连接到计算机，即可轻松看到 UMDF 的作用。运行 Process Explorer，随后可以看到一个与驱动程序承载进程相对应的 WUDFHost.exe 进程。切换至 DLL 视图并向下拖动，即可看到图 6-58 所示的 DLL。

![](images/page_505_image_9.webp)

<details>
<summary>text_image</summary>

Process
BackgroundTaskHost...
smartscreen.exe
svchost.exe
svchost.exe
WUDFHost.exe
WUDFHost.exe
Name
Sensors Utilities V2.dll
setupapi.dll
SHCore.dll
shwapi.dll
sqmapi.dll
sepicci.dll
ucitbase.dll
user32.dll
win32u.dll
wintrust.dll
WppRecorderUM.dll
WUDFHost.exe
WUDFPlatform.dll
WUDFx.dll
WUDFx02000.dll
CPU Usage: 45.45% Commit Charge: 76.60% Processes: 99 Physical Usage: 81.00%
CPU Name
Company Name Path
15148 Background Task Host Microsoft Corporation
12064 Smart Screen Microsoft Corporation
1192 Host Process for Windows S... Microsoft Corporation
1192 Host Process for Windows S... Microsoft Corporation
1192 Windows Driver Foundation ... Microsoft Corporation
1192 Windows Driver Foundation ... Microsoft Corporation
1192 Devices Configuration Framework Microsoft Corporation
</details>

图 6-58 UMDF 承载进程包含的 DLL

从中可以看到 3 个主要组件，它们与前文提到的架构一一对应:WUDFHost.exe, UMDF 宿主的可执行文件；WUDFx02000.dll, UMDF 2.x 的框架 DLL; WUDFPlatform.dll, 运行时环境。

## 6.9 电源管理器

正如 Windows 即插即用功能需要系统硬件的支持，电源管理功能同样要求硬件符合高级配置和电源接口（Advanced Configuration and Power Interface，ACPI）规范，该规范现已成为统一可扩展固件接口（Unified Extensible Firmware Interface，UEFI）的一部分。

ACPI 标准为系统和设备定义了不同的电源级别。表 6-13 列出了 6 种系统电源状态，可分别称之为 S0（完全开启）到 S5（完全关闭）。每个状态有如下特征。

表 6-13 系统电源状态定义

| 状态 | 电量消耗 | 软件恢复 | 硬件延迟 |
| --- | --- | --- | --- |
| S0(完全开启) | 最大 | 不适用 | 无 |
| S1(睡眠) | 低于S0,高于S2 | 系统恢复至上次所处状态(恢复至S0) | 小于2s |
| S2(睡眠) | 低于S1,高于S3 | 系统恢复至上次所处状态(恢复至S0) | 2s或更久 |
| S3(睡眠) | 低于S2,处理器关闭 | 系统恢复至上次所处状态(恢复至S0) | 与S2相同 |
| S4(休眠) | 只对电源按钮和唤醒电路进行涓流供电 | 系统通过保存的休眠文件重新启动,恢复至休眠前所处的状态(恢复至S0) | 长且不确定 |
| S5(完全关闭) | 只对电源按钮进行涓流供电 | 系统引导 | 长且不确定 |

(1) 电量消耗。系统的耗电量。

(2) 软件恢复。当系统转换为“更进一步开启”状态时软件所处的状态。

(3) 硬件延迟。将系统返回至完全开启状态所消耗的时间。

可以看到，S1～S4 是睡眠状态，为了降低耗电量，此时系统看起来似乎已经关闭。然而在这些睡眠状态下，系统依然（在物理内存或磁盘上）维持了足够的信息，可以随时切换至 S0。对于 S1 到 S3 状态，必须有足够的供电将内存维持在计算机的物理内存中，这样当转换至 S0 时（例如用户或设备唤醒了计算机），电源管理器可以从上次暂停的位置恢复执行。

当系统进入 S4 状态时, 电源管理器会将物理内存中的内容压缩后保存到名为 Hiberfil.sys 的休眠文件中, 这个文件位于系统卷根目录下 (隐藏文件), 它足够大, 甚至可以容纳压缩前的内存内容。(压缩是为了尽可能减少磁盘 I/O, 改善进入睡眠状态以及从睡眠状态恢复时的性能。) 内存保存好之后, 电源管理器会关闭计算机。当用户随后开机时, 将进行常规的引导过程, 不过引导管理器会查找并检测休眠文件中是否包含有效的内存映像。如果休眠文件包含了保存的系统状态, 引导管理器会启动 %SystemRoot%\System32\Winresume.exe, 由它将文件读入内存, 随后将内存状态恢复至休眠文件中所记录的那一刻。

对于启用混合睡眠的系统，用户发出的将计算机置入睡眠状态的请求，其实同时包含了 S3 状态和 S4 状态。虽然计算机会睡眠，但紧急休眠文件同样会被写入磁盘。与包含了几乎所有活跃内存的普通休眠文件不同，紧急休眠文件只包含随后无法换入内存的数据，因此挂起过程比普通的睡眠速度更快（毕竟写入磁盘的数据量更少）。随后驱动程序会收到通知，了解到正在进行 S4 转换，因此驱动程序可以对自身进行配置并保存自己的状态，就像进入普通的休眠状态时一样。随后系统会进入普通的睡眠状态，这一点与传统方式无异。然而如果随后断电，系统实际上已经进入了 S4 状态，用户在开机后，Windows 依然可以通过紧急休眠文件恢复。

![](images/page_507_image_3.webp)

注意 在提权后的命令提示符窗口中运行 powercfg/h off 可彻底禁用睡眠并释放一些磁盘空间。

计算机绝对不会直接在 S1 到 S4 这几个状态之间切换（因为切换过程需要执行软件代码，而这些状态下 CPU 已经被关闭了），而是必须先切换至 S0 状态。当系统从 S1 到 S5 之间的任何状态切换至 S0 时，这台计算机就被唤醒了；而从 S0 状态切换至 S1 到 S5 之间的任何状态时，这台计算机就进入了睡眠状态，如图 6-59 所示。

![](images/page_507_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  S0["S0"] --> S5["S5"]
  S0 --> S1["S1"]
  S0 --> S2["S2"]
  S0 --> S3["S3"]
  S0 --> S4["S4"]
  S0 --> S0
  S1 --> S0
  S2 --> S0
  S3 --> S0
  S4 --> S0
  S5 --> S0
```
</details>

图 6-59 系统的电源状态切换

## 实验:系统电源状态

若要查看受支持的电源状态，请在提权的命令提示符窗口中运行 powercfg /a 命令。随后将看到类似下列结果。

```txt
C:\WINDOWS\system32>powercfg /a
The following sleep states are available on this system:
    Standby (S3)
    Hibernate
    Fast Startup

The following sleep states are not available on this system:
    Standby (S1)
        The system firmware does not support this standby state.

    Standby (S2)
        The system firmware does not support this standby state.

    Standby (S0 Low Power Idle)
        The system firmware does not support this standby state.

    Hybrid Sleep
        The hypervisor does not support this standby state.
```

注意，此时待机状态为 S3，休眠功能可用。如果关闭休眠功能重新运行该命令，输出结果如下。

```txt
C:\WINDOWS\system32>powercfg /h off

C:\WINDOWS\system32>powercfg /a
The following sleep states are available on this system:
    Standby (S3)

The following sleep states are not available on this system:
    Standby (S1)
        The system firmware does not support this standby state.

    Standby (S2)
        The system firmware does not support this standby state.

    Hibernate
        Hibernation has not been enabled.

    Standby (S0 Low Power Idle)
        The system firmware does not support this standby state.

    Hybrid Sleep
        Hibernation is not available.
        The hypervisor does not support this standby state.

    Fast Startup
        Hibernation is not available.
```

ACPI 为设备定义了 4 种电源状态:从 D0 到 D3。D0 状态为完全开启，D3 状态为完全关闭。ACPI 标准将 D1 和 D2 状态的具体含义的决定权交给了驱动程序和设备，但要求 D1 状态的耗电量必须小于或等于 D0 状态；并且当设备处于 D2 状态时，其耗电量必须小于或等于 D1 状态。

Windows 8（和后续版本）将 D3 状态拆分为两个子状态:D3-hot 和 D3-cold。在 D3-hot 状态下，设备大部分组件处于关闭状态但并未与主电源断开，此时上级总线控制器可以检测到该设备的存在。在 D3-cold 状态下，设备将与主电源断开，此时总线控制器检测不到

设备。这种状态可以进一步节约耗电量。

这些设备的电源状态及其之间可能的转换方式如图 6-60 所示。

在 Windows 8 之前，当系统全面开启（S0）时，设备只能达到 D3-hot 状态。只有当系统进入睡眠状态后，才会暗含地将设备转换至 D3-cold 状态。从 Windows 8 开始，可以在系统全面开启的情况下将设备的电源状态转换为 D3-cold。但控制设备的驱动程序无法直接让设备进入 D3-cold 状态，而是必须让设备进入 D3-hot 状态。随后根据同一总线上的其他设备开始进入 D3-hot 状态，总线驱动程序和固件可能会决定让所有设备进入 D3-cold

![](images/page_508_image_8.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  D0["D0"] --> D1["D1"]
  D0 --> D2["D2"]
  D0 --> D3Hot["D3 hot"]
  D1 --> D0
  D2 --> D0
  D3Hot --> D3Cold["D3 cold"]
  D3Hot --> D3Cold
  D3Cold --> D0
```
</details>

图 6-60 设备的电源状态及其之间可能的转换方式

状态。是否让设备进入 D3-cold 状态，这个决定取决于两个因素:首先是总线驱动程序和固件自身的能力；其次是驱动程序必须启用到 D3-cold 状态的转换，为此可以在安装用的 INF 文件中指定，或动态调用 SetD3DColdSupport 函数。

微软与主要硬件 OEM 厂商联手定义了一系列电源管理参考规范，这些规范决定了属于特定类（主要的设备类包括显示、网络、SCSI 等）的设备都必须支持的设备电源状态。对于某些设备，在全面开启和全面关闭之间没有中间状态，因此也就没有定义相应的状态。

## 6.9.1 连接待机和新型待机

在之前的实验中，大家可能注意到另一个名为 Standby（S0LowPower Idle）的系统状态。虽然这并非 ACPI 官方定义的状态，但它是 S0 的一种变体，在 Windows 8.x 中将其称为连接待机（connected standby），随后在 Windows 10（桌面和移动版本）中经过进一步增强改名为新型待机（modern standby）。“常规”待机状态（S3 以上）有时也被称为传统待机（legacy standby）。

传统待机的主要问题在于系统无法工作。举例来说，用户收到了新邮件，而除非系统进入 S0 状态，否则将无法收取，而根据配置和设置本身的能力，系统可能、但也许无法进入这样的状态。就算系统被唤醒并收到了邮件，也无法立即重新进入睡眠状态。新型待机解决了这个问题。

支持新型待机的系统会在系统接到待机指令后进入新型待机状态。从技术上来说，系统依然处于 S0 状态，意味着 CPU 依然活跃，可以执行代码。然而桌面进程（非 UWP 应用）和 UWP 应用此时会被挂起（大部分 UWP 应用如果不处于前台，本身就会被挂起），但 UWP 应用创建的后台任务依然允许执行。例如邮件客户端可以通过后台任务定期查收新邮件。

处于新型待机状态，也就意味着系统可以非常快速地唤醒至完整的 S0 状态，这种能力有时也被叫作即时开机（instant on）。不过并非所有系统都支持新型待机，这取决于芯片组以及其他平台组件（正如上一个实验所示，执行该实验的系统不支持新型待机，因此只能支持传统待机）。

## 6.9.2 电源管理器操作

Windows 的电源管理策略可分为电源管理器和设备驱动程序两部分。电源管理器是系统电源策略的所有者。该所有权意味着电源管理器可以决定在某一特定时刻最适宜的系统电源状态，并且当需要睡眠、休眠或关机时，电源管理器会指示系统中支持电源管理的设备执行必要的系统电源状态转换。

在决定系统何时需要转换电源状态时，电源管理器会结合考虑下列因素。

(1) 系统的活动级别。

(2) 系统的电池级别。

(3) 来自应用程序的关机、休眠或睡眠请求。

(4) 用户操作，例如按下了电源按钮。

(5) 控制面板中的电源设置。

当 PnP 管理器进行设备枚举时，所获得信息会包含与设备电源管理能力有关的信息。驱动程序会报告自己的设备是否支持 D1 和 D2 这两个设备电源状态，并且可选择汇报从 D1 切换至 D3 再到 D0 状态所需的延迟（也就是时间）。为了帮助电源管理器决定何时转换系统电源状态，总线驱动程序会返回一张表，其中实现了每个系统电源状态（S0 到 S5）和设备所支持的设备电源状态之间的映射关系。

该表列出了每个系统状态下最低可以实现的设备电源状态，并直接反映计算机睡眠或休眠时各种电源计划下的状态。例如，一个支持4种设备电源状态的总线可能返回类似表6-14所示的映射关系。当计算机不被使用时，为了将耗电量降至最低，大部分设备驱动程序会将自己的设备完全关闭（D3）。然而某些设备，例如网络适配器卡，可支持将系统从睡眠状态唤醒的能力。这样的能力，以及该能力最低可实现的设备电源状态也会在设备枚举过程中报告。

表 6-14 系统与设备间电源映射范例

| 系统电源状态 | 设备电源状态 |
| --- | --- |
| S0(完全开启) | D0(完全开启) |
| S1(睡眠) | D1 |
| S2(睡眠) | D2 |
| S3(睡眠) | D2 |
| S4(休眠) | D3(完全关闭) |
| S5(完全关闭) | D3(完全关闭) |

## 6.9.3 驱动程序的电源操作

当电源管理器决定在系统电源状态之间转换时，它会向驱动程序的电源分发例程发送电源命令（IRP\_MJ\_POWER）。虽然可以有多个驱动程序负责管理同一个设备，但只有一个驱动程序会被指定为设备电源策略的所有者，通常为管理 FDO 的那个驱动程序。该驱动程序会根据系统电源状态决定设备的电源状态。举例来说，如果系统在 S0 和 S3 之间转换，驱动程序就可能决定将设备的电源状态从 D0 转换为 D1。

但设备电源策略的所有者并不会将自己的决定直接通知给共同管理该设备的其他驱动程序，而是会通过 PoRequestPowerIrp 函数通知电源管理器，借此向其他驱动程序的电源分发例程发布设备电源命令，进而告知其他驱动程序。这种行为使得电源管理器可以控制系统中任意时间内活跃的电源命令数量。例如，系统中的一些设备可能需要非常大的电流才能启动，电源管理器确保了此类设备不会被同时启动。

## 实验:查看设备的电源映射

我们可以使用设备管理器查看驱动程序的系统电源状态和驱动程序电源状态间的映射关系。为此请打开设备的 Properties 对话框，选择 Details 选项卡，随后单击 Property 下拉菜单，并选择 Power data。Properties 对话框还会显示设备的当前电源状态、设备提供的相关电源功能，以及设备可以从哪些电源状态下唤醒系统，如图 6-61 所示。

![](images/page_510_image_11.webp)

<details>
<summary>text_image</summary>

MTFDDAV256MBF-1AN15ABHA Properties
General Policies Volumes Driver Details Events
MTFDDAV256MBF-1AN15ABHA
Property
Power data
Value
Power capabilities:
CD000009
PDCAP_D0_SUPPORTED
PDCAP_D3_SUPPORTED
Power state mappings:
S0->D0
S1->Unspecified
S2->Unspecified
S3->D2
S4->D2
S5->D3
OK Cancel
</details>

图6-61 设备的Properties对话框

很多电源命令还有对应的查询命令。例如，当系统正在进入睡眠状态时，电源管理器首先会询问系统中的设备是否可以接受这个转变。忙于处理某些时间关键性操作，或正在与设备硬件交互的设备可能会拒绝该命令，这会导致系统依然停留在当前系统电源状态下。

## 实验:查看系统电源功能和策略

我们可以使用内核模式调试器的!pocaps 命令查看计算机的系统电源功能。在 x64 Windows 10 笔记本电脑上，该命令的输出结果范例如下。

```txt
lkd> !pocaps
PopCapabilities @ 0xffff8035a98ce60
  Misc Supported Features: PwrButton SlpButton Lid S3 S4 S5 HiberFile FullWake
VideoDim
  Processor Features:           Thermal
  Disk Features:
  Battery Features:            BatteriesPresent
    Battery 0 - Capacity:       0 Granularity:      0
    Battery 1 - Capacity:        0 Granularity:      0
    Battery 2 - Capacity:        0 Granularity:      0
Wake Caps
    Ac OnLine Wake:          Sx
    Soft Lid Wake:            Sx
    RTC Wake:                S4
    Min Device Wake:          Sx
    Default Wake:            Sx
```

从上述 Misc Supported Features 一行可知，除了 S0（完全开启），该系统还支持 S3、S4 和 S5 系统电源状态（但未实现 S1 或 S2），并且系统具备有效的休眠文件，可在休眠（S4）时存储系统内存状态。

在控制面板中选择 Power 选项，打开 Power Options 窗口，可在其中配置系统电源策略的不同方面，如图 6-62 所示。在这里可以配置的具体属性取决于系统的电源功能。

![](images/page_511_image_8.webp)

<details>
<summary>text_image</summary>

Control Panel All Control Panel Items Power Options
↑ > Control Panel > All Control Panel Items > Power Options
Search Control Panel
Control Panel Home
Choose or customize a power plan
Choose what the power buttons do
A power plan is a collection of hardware and system settings (like display brightness, sleep, etc.) that manages how your computer uses power. Tell me more about power plans
Choose what closing the lid does
Plans shown on the battery meter
Create a power plan
● HP Optimized (recommended)
Provides optimized balance of performance with energy consumption on HP Notebook PC.
Change when to turn off the display
○ Power saver
Saves energy by reducing your computer's performance where possible.
Change plan settings
Change when the computer sleeps
www.energystar.gov
Hide additional plans
○ Balanced (recommended)
Automatically balances performance with energy consumption on capable hardware.
○ High performance
Favors performance, but may use more energy.
Change plan settings
See also
Personalization
Windows Mobility Center
User Accounts
Screen brightness:
</details>

图 6-62 Power Options 窗口

注意，OEM 厂商可能会在这里添加自己的电源计划。运行 powercfg /list 即可查看这些计划，如下所示。

```txt
C:\WINDOWS\system32>powercfg /list

Existing Power Schemes (* Active)
-----------------------------------
Power Scheme GUID: 381b4222-f694-41f0-9685-ff5bb260df2e (Balanced)
Power Scheme GUID: 8759706d-706b-4c22-b2ec-f91e1ef6ed38 (HP Optimized
(recommended)) *
Power Scheme GUID: 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c (High performance)
Power Scheme GUID: a1841308-3541-4fab-bc81-f71556f20b4a (Power saver)
```

通过更改预配置的计划设置，我们可以设置空闲检测超时值，借此控制系统何时关闭显示器、停转硬盘、进入待机模式（进入上一个实验看到的 S3 系统电源状态）或休眠（进入上一个实验看到的 S4 系统电源状态），如图 6-63 所示。此外，单击 Change plaw settings 链接可以指定在按下电源按钮或关闭笔记本电脑的盖子后，系统中与电源有关的行为。

![](images/page_512_image_5.webp)

<details>
<summary>text_image</summary>

Control Panel\All Control Panel Items\Power Options\Edit Plan Settings
Change settings for the plan: HP Optimized (recommended)
Choose the sleep and display settings that you want your computer to use.
On battery	Plugged in
Turn off the display:	5 minutes	10 minutes
Put the computer to sleep:	15 minutes	Never
Adjust plan brightness:
Change advanced power settings
Restore default settings for this plan
Save changes	Cancel
</details>

图 6-63 更改预配置的计划设置

单击 Change advanced power settings 链接可直接修改系统电源策略的相关设置值，这些值可通过调试器命令!popolicy 查看。例如在前文所提到的系统中，该命令的输出结果范例如下。

```asm
lkd> !popolicy
SYSTEM_POWER_POLICY (R.1) @ 0xffff8035a98cc64

    PowerButton:          Sleep Flags: 00000000   Event: 00000000
    SleepButton:          Sleep Flags: 00000000   Event: 00000000
    LidClose:            None Flags: 00000000   Event: 00000000
    Idle:                Sleep Flags: 00000000   Event: 00000000
    OverThrottled:       None Flags: 00000000   Event: 00000000
    IdleTimeout:           0 IdleSensitivity:      90%
    MinSleep:              S3 MaxSleep:             S3
    LidOpenWake:            S0 FastSleep:             S3
    WinLogonFlags:        1 S4Timeout:         0
    VideoTimeout:        600 VideoDim:         0
```

```txt
SpinTimeout:            4b0 OptForPower:          0
FanTolerance:           0% ForcedThrottle:      0%
MinThrottle:         0% DynamicThrottle:    None (0)
```

上述结果中的第一行对应了电源选项高级设置窗口中的按钮行为。在这个系统中，电源和睡眠按钮都会让计算机进入睡眠状态。不过关闭盖子的操作不会产生任何效果。上述输出结果中后半部分显示的超时值的数值单位为秒，并会显示为十六进制形式。此处显示的各种数值直接对应于 Power Options 窗口中配置的设置。例如，视频超时值为 600，意味着显示器会在 600s，即 10min 后关闭（由于所用调试工具存在 bug，该值被显示为十进制）。类似地，硬盘停转的超时值为 0x4b0，对应于 1200s，即 20min。

## 6.9.4 驱动程序和应用程序对设备电源的控制

除了响应与系统电源状态转换有关的电源管理器命令，驱动程序还可单方面地控制自己设备的设备电源状态。某些情况下，如果设备处于不活跃状态并持续了一段时间，驱动程序可能希望减小自己所控制设备的耗电量，例如支持低亮度模式的显示器以及支持降低转速的磁盘。驱动程序可以自行检测空闲设备，或借助电源管理器获知哪些设备是空闲的。如果设备使用电源管理器，便会调用 PoRegisterDeviceForIdleDetection 函数将设备向电源管理器注册。

该函数会通知电源管理器在检测设备是否空闲时所使用的超时值，以及如果空闲，电源管理器要应用的设备电源状态。驱动程序会指定两个超时值:一个用于用户配置了让计算机节约能源时，另一个用于用户配置了让计算机尽可能高性能运行时。调用 PoRegisterDeviceForIdleDetection 后，驱动程序必须通过调用 PoSetDeviceBusy 或 PoSetDeviceBusyEx 函数告知电源管理器该设备是否活跃，随后再次注册空闲检测，以便在需要时禁用并重新启用设备。此外还可使用 PoStartDeviceBusy 和 PoEndDeviceBusy API，它们简化了实现上述行为所用的编程逻辑。

虽然设备可以自行控制自己的电源状态,但无法操作系统电源状态或防止系统转变自己的电源状态。举例来说,如果一个质量欠佳的驱动程序不支持任何低能耗状态,那么即可保持开启状态或彻底关闭,并且不会影响系统整体进入低功耗状态的能力,因为电源管理器只是通知驱动程序需要转换状态,并不需要获得驱动程序的同意。但当系统即将进入低功耗状态时,驱动程序会收到一个电源查询 IRP (IRP\_MN\_QUERY\_POWER)。驱动程序可以否决该请求,但电源管理器并不需要遵守。不过可能的情况下,这可能会导致转换操作被延后(例如,设备使用电池运行,而电池电量尚未低到一定限度),但到休眠状态的转换是绝对不会失败的。

虽然电源管理主要由驱动程序和内核负责，但应用程序也可以参与其中。用户模式进程可以注册各类电源通知，例如电池电量低或电池电量严重不足，当计算机的供电从直流电（电池）切换为交流电（适配器/充电器），或系统正在发起电源状态转换时，应用程序即可获得通知。应用程序永远无法否决这些操作，在睡眠转换之前，它们最多可以获得2s的时间执行必要的状态清理。

## 6.9.5 电源管理框架

从 Windows 8 开始，内核为设备中的不同组件提供了用于管理电源状态的框架（有时也叫作函数)。例如，假设某个音频设备包含播放和录制组件，但如果播放组件被激活，录制组件将不被激活，此时最好将录制组件转换为低功耗状态。电源管理框架（PoFx）提供了一种 API，驱动程序可以用它指定自己组件的电源状态和要求。所有组件必须支持完全开启状态，即 F0。数字更大的 F 状态代表组件可能所处的低功耗状态，而 F 状态的数字越大，意味着能耗越低，同时转换至 F0 状态时所需的时间就越长。注意，F 状态的管理仅在设备电源状态为 D0 时有意义，因为 F 状态无法作用于更高的 D 状态下。

设备的电源策略所有者（通常为 FDO）必须调用 PoFxRegisterDevice 函数向 PoFx 注册。驱动程序会在该调用中传递如下信息。

（1）设备所包含组件的数量。

（2）驱动程序可实现的一系列回调，这样当各种事件发生，例如切换至激活或空闲状态、将设备切换至 D0 状态并发送电源控制代码时，将能通过 PoFx 获得通知（详情请参阅 WDK）。

(3) 对于每个组件, 可支持的 F 状态数量。

(4) 对于每个组件, 可将组件唤醒的最深度的 F 状态。

（5）对于每个组件的每个 F 状态，从该状态切换至 F0 状态所需的时间，为了值得进行转换而要让组件维持该 F 状态的时长最小值，以及组件处于该 F 状态时的标称功率。或者可设置为当 PoFx 决定同时唤醒多个组件时，代表该组件的耗电量微乎其微，不值得考虑。

PoFx 会将这些信息与来自其他设备以及系统整体的电源状态信息（例如当前电源配置文件）结合使用，智能地判断特定组件应处于哪种 F 状态下。这里的难点在于协调两个相互冲突的目标:首先，确保空闲组件尽可能少耗电；其次，确保组件可以用足够快的速度转换为 F0 状态，这样即可让用户感觉该组件始终开启并且始终保持着连接。

当组件需要激活（进入 F0 状态）时，驱动程序必须调用 PoFxActivateComponent 来通知 PoFx。有时候经过该调用后，PoFx 可能调用相应的回调，借此告知驱动程序该组件已经处于 F0 状态。与之相对地，当驱动程序判断该组件当前不需要时，它会调用 PoFxIdleComponent 将情况告知 PoFx，由 PoFx 将组件转换为低功耗 F 状态，并将转换结果告知驱动程序。

## 性能状态管理

前文讨论的机制可以让处于空闲状态（非 F0 状态）的组件消耗比 F0 状态更少的电能。但一些组件就算在 F0 状态下，也可以围绕设备所执行的相关工作减小耗电量。例如在显示以静止内容为主的画面时，显卡的耗电量就会降低，而当以每秒 60 帧的速度渲染 3D 内容时，耗电量会增加。

在 Windows 8.x 中，此类驱动需要实现适当的性能状态选择算法，并通知操作系统服务调用平台扩展插件（Platform Extension Plug-in，PEP）。PEP 是特定于处理器或单片系统（System on a Chip，SoC）家族产品的，这样可以让驱动程序代码与 PEP 实现更紧密的结合。

Windows 10 扩展了用于性能状态管理的 PoFx API，因此驱动程序代码可以使用标准的 API 而无须考虑平台所具备的特定 PEP。对于每个组件，PoFx 可提供下列类型的性能状态:以频率（Hz）或带宽（每秒位数）为单位的不连续状态数字，或对驱动程序有一定意义的其他不透明数字；介于（频率、带宽或自定义值）最小值和最大值之间持续分配的状态。

例如，显卡可能会定义一系列自己可以运行的不连续频率，这会对能耗产生间接影响。如果有必要，还可以为显卡的带宽使用情况设置类似的性能设置。

若要向 PoFx 注册以进行性能状态管理，驱动程序必须首先按照上一节所述将设备向 PoFx 注册（PoFxRegisterDevice）。随后驱动程序调用 PoFxRegisterComponentPerfStates，传递与参数有关的细节信息（不连续值或者基于范围、频率、带宽或自定义），并在状态变化实际发生时进行回调即可。

当驱动程序检测到需要更改某个组件的性能状态时，只需调用 PoFxIssueComponent PerfStateChange 或 PoFxIssueComponentPerfStateChangeMultiple 即可，这些调用会请求 PEP 将组件（据所提供的索引或数值，取决于该设置到底是不连续的状态或是某个范围）切换至指定状态。驱动程序还有可能指定该调用是同步的、异步的，或者无所谓同步异步（此时将由 PEP 自行决定）。无论什么方式，PoFx 最终都将调用到驱动程序针对性能状态注册的回调，该性能状态可能是请求所对应的，也可能被 PEP 拒绝。如果可接受，驱动程序将对硬件进行必要调用以实际更改状态；如果 PEP 拒绝了该请求，驱动程序可以再次尝试重新调用上述函数。在驱动程序开始回调之前，它只能进行一次调用。

## 6.9.6 电源可用性请求

应用程序和驱动程序无法否决已经发起的睡眠状态转换，然而某些场景下，当用户正在通过某种方式与系统交互时，可能需要通过某种机制禁用系统发起睡眠状态转换的能力。举例来说，如果用户正在观看电影，那么计算机可能进入空闲状态（超过 15min 未使用鼠标或键盘），而只要电影还在播放，媒体播放器应用程序应该能暂时禁用空闲转换。此外，系统通常可能会采取的其他一些节能措施，如关闭屏幕或降低屏幕亮度，也会影响到欣赏多媒体内容的体验。在老版本 Windows 中，SetThreadExecutionState 这个用户模式 API 曾被用于通知电源管理器用户依然在使用计算机，借此控制系统和显示屏的空闲转换。然而该 API 无法提供任何诊断能力，也无法对可用性请求提供足够细化的定义。此外，驱动程序还无法发出自己的请求，甚至用户应用程序也必须要能正确地管理自己的线程模型，因为这些请求是作用于线程层面上的，而非进程或系统层面上。

现在，Windows 已经可以支持电源请求对象，这是由内核实现、由对象管理器定义的对象。我们可以使用 Sysinternals 提供的 WinObj 工具（见卷 2 第 8 章）查看 \ObjectTypes 目录下的 PowerRequest 对象类型，或使用内核模式调试器的 !object 命令验证 \ObjectTypes\PowerRequest 对象类型。

电源可用性请求由用户模式应用程序通过 PowerCreateRequest API 生成，随后可分别使用 PowerSetRequest 和 PowerClearRequest API 将其启用或禁用。在内核中，驱动程序将使用 PoCreatePowerRequest、PoSetPowerRequest 和 PoClearPowerRequest。由于没有使用句柄，因此需要使用 PoDeletePowerRequest 移除对这些对象的引用（不过用户模式可以直接使用 CloseHandle）。

通过电源请求 API，我们可以使用 4 种类型的请求。

（1）系统请求。此类请求会要求系统不要因为空闲计时器而自动进入睡眠状态（用户依然可关闭盖子进入睡眠状态）。

(2) 显示请求。此类请求与系统请求作用类似，但主要针对显示器。

(3) 离开模式请求。这是对 Windows 常规睡眠（S3 状态）行为修改后的产物，可用于确保计算机处于完全开启状态，但会关闭显示器和声卡，在用户看来此时计算机好像已处于睡眠状态。这种行为主要用于某些类型的机顶盒设备或媒体中心设备，在这类设备上，就算用户按下了实体睡眠按钮，依然可以继续交付媒体内容。

(4) 需要执行的请求。此类请求（从 Windows 8 和 Windows Server 2012 开始可用）会要求 UWP 应用进程继续执行，哪怕常规进程生命周期管理器（PLM）本应（出于任何原因）将其终止。具体可继续执行多长时间取决于包括电源策略设置在内的很多因素。该类型请求只能用于支持新型待机的计算机，否则这种请求会被理解为系统请求。

## 实验:查看电源可用性请求

不幸的是, 使用诸如 PowerCreateRequest 等调用创建的电源请求内核对象在公开符号中不可用。不过 Powercfg 工具提供了一种方法, 可在无须内核模式调试器的情况下列出电源请求。在一台 Windows 10 笔记本电脑上播放在线视频和音频流的同时, 运行该工具的输出结果范例如下。

```txt
C:\WINDOWS\system32>powercfg /requests
DISPLAY:
[PROCESS] \Device\HarddiskVolume4\Program Files\WindowsApps\Microsoft.
ZuneVideo_10.16092.10311.0_x64_8wekyb3d8bbwe\Video.UI.exe
Windows Runtime Package: Microsoft.ZuneVideo_8wekyb3d8bbwe

SYSTEM:
[DRIVER] Conexant ISST Audio (INTELAUDIO\FUNC_01&VEN_14F1&DEV_50F4&SUBSYS_103C80D3&R
EV_1001\4&1a010da&0&0001)
An audio stream is currently in use.
[PROCESS] \Device\HarddiskVolume4\Program Files\WindowsApps\Microsoft.
ZuneVideo_10.16092.10311.0_x64_8wekyb3d8bbwe\Video.UI.exe
Windows Runtime Package: Microsoft.ZuneVideo_8wekyb3d8bbwe

AWAYMODE:
None.

EXECUTION:
None.

PERFBOOST:
None.

ACTIVELOCKSCREEN:
None.
```

输出结果显示了 6 种类型的请求（而非前文提到的 4 类）。Perfboost 和 Activelockscreen 最后这两类是在内核头部作为内部电源请求类型声明的，不过目前尚未被使用。

## 6.10 小结

I/O 系统定义了 Windows 的 I/O 处理模型，可用于执行通用功能或一个以上驱动程序所需的功能。I/O 系统的主要职责在于创建代表 I/O 请求的 IRP，通过各种驱动程序指导请求包的处理，并在 I/O 完成后将结果返回给调用方。I/O 管理器可以使用 I/O 系统对象定位各种驱动程序和设备，包括驱动程序和设备对象。从内部来看，Windows I/O 系统会通过异步操作实现高性能，并为用户模式应用程序提供同步和异步 I/O 能力。

设备驱动程序不仅包含传统的硬件设备驱动程序，也包含文件系统、网络以及分层的筛选器驱动程序。所有驱动程序都有通用的结构，并使用通用机制与其他驱动程序以及I/O管理器通信。I/O系统接口使得驱动程序能够用任何高级语言开发，借此缩短开发时间并增强驱动程序可移植性。由于驱动程序对操作系统呈现出通用的结构，因此多个驱动程序可以相互分层堆叠，借此实现模块化并降低驱动程序之间的重复性。通过使用通用DDI基线，驱动程序无须修改代码，即可适用于不同形态和规格的多种设备。

最后，PnP 管理器可与设备驱动程序配合来动态检测硬件设备并构建内部设备树，借此引导硬件设备枚举和驱动程序安装过程。电源管理器与设备驱动程序配合即可在必要时将设备放入低功耗状态，借此节能并延长电池续航。

第 7 章将着重介绍对当今计算机系统来说最重要的话题之一——安全性。