# 第2章 系统架构

掌握了基本概念、术语和工具后，现在我们可以开始探索微软 Windows 操作系统的内部设计目标和结构了。本章介绍系统的整体架构:重要组件、组件之间的交互方式，以及组件运行在怎样的上下文中。为了建立用于理解 Windows 内部原理的框架，首先我们一起来看看确立整个系统最初设计和规范的需求与设计目标。

## 2.1 需求和设计目标

回首 1989 年，下列需求促成了 Windows NT 的设计规范。

■ 提供一个真正的 32 位抢占式、可重入（reentrant）虚拟内存的操作系统。
■ 支持在多种硬件架构和平台上运行。
■ 可在对称多处理器系统上良好运行并伸缩。
■ 可同时作为网络客户端和服务器，充当优秀的分布式计算平台。
■ 可运行大部分现有的 16 位 MS-DOS 和 Microsoft Windows 3.1 应用程序。
■ 满足政府有关 POSIX 1003.1 的合规需求。
■ 满足政府和业界有关操作系统安全性的需求。
■ 可通过支持 Unicode 轻松适应全球市场。

为打造满足这些需求的系统，必须做出数千个决定，Windows NT 设计团队在产品设计伊始选择了下列设计目标。

可扩展性。所开发的代码必须能随着市场需求的快速变化轻松扩展并更改。
可移植性。系统必须能在多种硬件架构上运行，并且必须能根据市场需要轻松移植到新的硬件架构上。
可靠性和健壮性。系统能够保护自己免遭内部故障和外部篡改；应用程序不应伤害到操作系统或其他程序。
兼容性。虽然 Windows NT 是对现有技术的扩展，但其用户界面和 API 应能兼容老版本的 Windows 和 MS-DOS，并且应该能与 UNIX、OS/2 和 NetWare 等其他系统实现互操作。
性能。在满足其他设计目标的前提下，系统在每种硬件平台上都应该尽可能快速并及时做出响应。

随着深入了解 Windows 的内部结构和运作原理，我们可以看到这些最初的设计目标和需求是如何成功融入系统构造中的。但在开始深入了解前，首先来看看 Windows 的整体设计目标，并将其与别的现代化操作系统进行一个对比。

## 2.2 操作系统模型

在大部分多用户操作系统中，应用程序和操作系统本身是相互隔离的。操作系统的内核代码运行在可访问系统数据和硬件的特权处理器模式（本书将其称为内核模式）下；应用程序代码运行在非特权处理器模式（用户模式）下，该模式只提供了有限的接口，只能有限地访问系统数据，无法直接访问硬件。当用户模式的程序调用系统服务时，处理器会执行一条特殊指令，将发出调用的线程切换至内核模式。当系统服务完毕后，操作系统会将该线程的上下文重新切换回用户模式，让调用方继续运行。

Windows 与大部分 UNIX 系统类似，是一种整体式（monolithic）的操作系统，大量操作系统代码和内核驱动程序代码共享了同一个内核模式的受保护内存空间。这意味着任何操作系统组件或设备驱动程序都有可能破坏其他系统组件所使用的数据。然而正如我们在第 1 章中看到的那样，Windows 会通过 WHQL 和 KMCS 等措施强化第三方设备驱动程序的质量并验证其来源，借此解决这样的问题。此外为了解决这些问题，Windows 还采用了额外的内核保护技术，例如基于虚拟化的安全性，以及 Device Guard 和 Hyper Guard 功能。本章会概括介绍这些内容，更详细的介绍请参阅第 7 章以及卷 2 第 8 章。

面对有问题的应用程序，操作系统的这些组件无疑会受到充分保护，因为应用程序无法直接访问操作系统特权部分的代码和数据（不过依然可以快速调用其他内核服务）。这些保护措施也是 Windows 作为应用程序服务器和工作站平台，在健壮性和可靠性方面广受赞誉，并且从虚拟内存管理、文件 I/O、网络以及打印共享等核心操作系统服务等角度来看足够快速敏捷的原因之一。

Windows 内核模式组件还体现了基本的面向对象的设计原则。例如，一般来说，一个组件在访问另一个组件中存储的信息时，并不需要访问该组件的数据结构，而是可以通过正式的接口传递参数，访问或修改数据结构。

尽管广泛使用对象来代表共享的系统资源，但严格来说 Windows 并不是一种面向对象的系统。出于可移植性方面的考虑，Windows 的大部分内核代码使用 C 语言编写。C 语言不能直接支持面向对象的构造，例如多态函数或者类的继承，因此 Windows 中基于 C 语言的对象实现只是借助（而非依赖）面向对象语言的一些特性。

## 2.3 架构概述

本节将简要介绍 Windows 的设计目标和打包方式，首先一起来看看整个架构包含的关键系统组件。图 2-1 所示的是简化的 Windows 系统架构图，请注意这只是一个非常基本的示意图，所含内容并不完整，例如网络组件和各种类型的设备驱动程序层并未体现在图中。

在图 2-1 中首先会注意到，有条线将 Windows 系统划分为用户模式和内核模式两部分。线条上方的方框代表用户模式进程，下方的方框代表内核模式操作系统服务。第 1 章曾经提过，用户模式线程会在私有进程地址空间内执行（不过当它们在内核模式下执行时，将可以访问系统空间）。因此系统进程、服务进程、用户进程以及环境子系统都有自己的私有进程地址空间。此外还可以看到一条线划分了 Windows 内核模式的组件以及虚拟机监控程序（hypervisor）。严格来说，虚拟机监控程序依然运行在与内核相同的 CPU 特权级（0）下，但因为使用了特殊的 CPU 指令（Intel 处理器的 VT-x，或 AMD 处理器的 SVM），所以可在将自己与内核隔离的同时继续监视内核（和应用程序）。因此我们经常会听到 Ring-1 这个称呼（其实这样的称呼并不准确）。

![](images/page_58_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph UserMode ["用户模式"]
  A["环境子系统"] --> B["NTDLL DLL"]
  C["系统进程"] --> B
  D["服务进程"] --> B
  E["用户进程"] --> B
  end

  subgraph InternalControl ["内核模式"]
  F["窗口和图形"] --> G["执行体"]
  H["硬件抽象层 (HAL)"] --> I["内核"]
  J["Hyper-V虚拟机监控程序"] --> K["内核模式\n(虚拟机监控程序上下文)"]
  end

  B -.-> F
  B -.-> G
  B -.-> H
  B -.-> I
```
</details>

图 2-1 简化的 Windows 系统架构

4 种基本类型的用户模式进程的介绍分别如下。

用户进程。此类进程可能是下列某种类型之一:Windows 的 32 位或 64 位（Windows 8 和后续版本中，在 Windows 运行时的基础上运行的 Windows 应用也属于此类）进程、Windows 3.1 的 16 位进程、MS-DOS 的 16 位进程，以及 POSIX 的 32 位或 64 位进程。注意，16 位应用程序只能运行在 32 位 Windows 上，Windows 8 开始不再支持 POSIX 应用程序。
服务进程。服务进程承载了 Windows 服务，如 Task Scheduler 和 Print Spooler 服务。通常来说，服务需要能在用户不登录的情况下运行，很多 Windows 服务器应用，如 Microsoft SQL Server 和 Microsoft Exchange Server 也包含了以服务方式运行的组件。卷 2 第 9 章将详细介绍这些服务。
系统进程。系统进程是指静态的或硬编码的进程，例如非 Windows 服务的登录进程和会话管理器。也就是说，这些进程并非由服务控制管理器启动。
环境子系统服务器进程。这些进程实现了操作系统环境的支持部分。所谓“环境”，是指呈现给用户和程序员的、操作系统中可进行个性化的部分。Windows NT 首发时提供了 3 个环境子系统:Windows、POSIX 和 OS/2。然而对 OS/2 子系统的支持到 Windows 2000 之后便已停止，对 POSIX 的支持在 Windows XP 之后停止。Windows 7 旗舰版和企业版客户端以及服务器版本的 Windows 2008 R2 提供了一种名为 Subsystem for UNIX-based Applications（SUA）的增强型 POSIX 子系统，SUA 现已停止支持，不再作为可选功能包含在（客户端或服务器版）Windows 中。

![](images/page_58_image_11.webp)

注意 Windows 10 版本 1607 包含一个仅面向开发者的测试版 Windows Subsystem for Linux (WSL)。然而这并不是真正意义上的子系统。本章将详细介绍 WSL 和相关的 Pico 提供程序。有关 Pico 进程的详情可参阅第 3 章。

请留意图 2-1 中服务进程和用户进程框下方的 “子系统 DLL”。在 Windows 中，用户应用程序无法直接调用原生的 Windows 操作系统服务，而是需要通过一个或多个子系统动态链接库（DLL）调用。子系统 DLL 的作用在于将文档化的函数转换为相应的内部（通常未文档化的）原生系统服务调用，这些调用通常是在 Ntdll.dll 中实现的。这种转换可能涉及，也可能不涉及将消息发送给为用户进程提供服务的环境子系统进程。

Windows 的内核模式组件如下。

执行体。Windows 执行体包含操作系统的基础服务，例如内存管理、进程和线程管理、安全性、I/O、网络以及进程间通信。

Windows 内核。Windows 内核包含底层操作系统函数，例如线程调度、中断和异常分发、多处理器同步。内核还提供了一系列的例程和基本对象，执行体的其他部分会使用它们实现更高层次的功能。

设备驱动程序。设备驱动程序包括将用户 I/O 函数调用转换为特定硬件设备 I/O 请求的硬件设备驱动程序，以及诸如文件系统和网络驱动程序等非硬件设备驱动程序。

硬件抽象层（Hardware Abstraction Layer，HAL）。这层代码负责将内核、设备驱动程序以及 Windows 执行体的其他部分与和具体平台有关的差异（例如不同主板的差异）进行隔离。

窗口和图形系统。窗口和图形系统用于实现图形用户界面（GUI）功能（通常也被称为 Windows USER 和 GDI 功能），例如处理窗口、用户界面控件以及进行绘制。

虚拟机监控程序层。这一部分只包含虚拟机监控程序本身。这一部分不包含其他驱动程序或模块。但虚拟机监控程序本身就是由多种内部层和驱动程序组成的，如自己的内存管理器、虚拟处理器调度器、中断和计时器管理、同步例程、分区（虚拟机实例）管理、分区间通信（Inter-partition Communication，IPC）等。

表 2-1 列出了 Windows 核心组件的文件名。（请记住这些名称，因为下文会通过名称来代表某些系统文件。）本章和本书后续章节将分别详细介绍下列各个组件。

表 2-1 Windows 核心组件的文件名

| 文件名 | 组件 |
| --- | --- |
| Ntoskrnl.exe | 执行体和内核 |
| Hal.dll | HAL |
| Win32k.sys | Windows 子系统的内核模式部分(GUI) |
| Hvix64.exe(Intel)、Hvax64.exe(AMD) | 虚拟机监控程序 |
| \\SystemRoot\\System32\\Drivers 下的.sys 文件 | 核心驱动程序文件,如 Direct X、卷管理器、TCP/IP、TPM和 ACPI 支持 |
| Ntdll.dll | 内部支持函数,以及执行体函数的系统服务分发存根(stub) |
| Kernel32.dll、Advapi32.dll、User32.dll、Gdi32.dll | 核心 Windows 子系统 DLL |

不过在详细介绍这些系统组件前，我们先来看看有关 Windows 内核设计的一些基础知识，首先从 Windows 面向多种硬件架构实现可移植性的方法开始。

## 2.3.1 可移植性

按照设计，Windows 可以在多种架构的硬件上运行。最初发布的 Windows NT 支持 x86 和 MIPS 架构，随后很快增加了对 Digital Equipment Corporation（该公司随后被 Compaq 收购，Compaq 后与 Hewlett-Packard 合并）的 Alpha AXP 架构的支持。（Alpha AXP 架构上是 64 位处理器，而 Windows NT 实际运行在 32 位模式下。在开发 Windows 2000 的过程中，曾发布过运行于 Alpha AXP 架构上的原生 64 位版本，但该版本最终并未上市。）接下来的 Windows NT 3.51 曾支持第四种处理器架构:Motorola PowerPC。然而由于市场需求的变化，对 MIPS 和 PowerPC 架构的支持在开始开发 Windows 2000 前就已停止。随后 Compaq 停止了对 Alpha AXP 架构的支持，导致 Windows 2000 仅支持 x86 架构。Windows XP 和 Windows Server 2003 增加了对两种 64 位处理器产品的支持:Intel Itanium IA-64 家族产品，以及 AMD64 和 Intel 对应的 64 位执行技术（EM64T）架构。后两种实现也叫作 64 位扩展系统，本书将其称为 x64。（卷 2 的第 8 章将详细介绍 64 位 Windows 运行 32 位应用程序的具体方法。）另外，从 Server 2008 R2 开始，Windows 不再支持 IA-64 系统。

后续的新版 Windows 开始支持 ARM 处理器架构。例如，Windows RT 是一种专门在 ARM 架构上运行的 Windows 8 版本，不过该版本已停止开发。Windows Phone 8.x 后续的新版 Windows 10 Mobile 可以在 ARM 架构的处理器（例如 Qualcomm Snapdragon）上运行。Windows 10 IoT 版本可运行在 x86 和 ARM 设备上，例如树莓派 2（使用 ARM Cortex-A7 处理器）和树莓派 3（使用 ARM Cortex-A53 处理器）。ARM 硬件在 64 位的方向上持续发展，诞生了一种名为 AArch64 或 ARM64 的新处理器家族产品，随着使用这种处理器的设备逐渐增加，Windows 也许会在未来某天提供支持。

Windows 跨越不同硬件架构和平台实现可移植性，主要使用了两种方法。

分层式设计。Windows 采用了一种分层式设计，其底层是与处理器体系架构相关的（也可以说是与平台相关的）底层会被隔离到独立的模块中，因此系统的上层部分无须考虑不同体系架构和硬件平台之间的差异。Windows 的可移植性主要由两个关键组件决定:内核（包含于 Ntoskrnl.exe 中）以及 HAL（包含于 Hal.dll 中）。这两个组件将在本章下文详细介绍。与体系架构相关的功能，如线程上下文切换和陷阱分发（trap dispatching）则是在内核中实现的。同一体系架构下，不同系统功能之间的差异（如不同主板）是通过 HAL 实现的。除此之外，内存管理器是唯一一个包含了大量与具体体系架构有关的代码的组件，但相对于整个系统来说，这些代码依然只是很小的一部分。虚拟机监控程序使用了类似的设计方式，它的大部分代码在 AMD（SVM）和 Intel（VT-x）实现之间是共享的，但针对每种处理器各自使用了一些专用代码，这也产生了我们在表 2-1 中看到的两个文件。

使用 C 语言。Windows 的大部分代码使用 C 语言编写，此外有少部分代码使用 C++ 编写。只有操作系统中需要直接与系统硬件通信的部分 [如中断陷阱处理器 (interrupt trap handler)]，或对性能极为敏感的部分（如上下文切换）才是用汇编语言编写的。汇编语言编写的代码不仅存在于内核和 HAL 中，还存在于操作系统内核的其他几个地方（如用于实现互锁指令的例程，以及本地过程调用设施中的模块）。另外，汇编语言编写的代码还出现在 Windows 子系统内核模式的一部分，甚至某些用户模式库中，例如 Ntdll.dll 中的进程启动代码（本章下文将介绍这个系统库）。

## 2.3.2 对称多处理器

多任务是指让多个执行线程共享同一颗处理器的操作系统技术。然而当计算机有多颗处理器时，还可以同时执行多个线程。因此虽然多任务操作系统看似可以同时执行多个线程，但实际上只有多处理器操作系统才可以真正做到这一点，用自己的每颗处理器执行一个线程。

正如本章开头处所述，Windows 的关键设计目标之一是必须能在多处理器计算机系统上良好运行。Windows 是一种对称多处理器（Symmetrical Multi-Processing，SMP）系统，并不存在主处理器，操作系统和用户线程可以通过调度在任何处理器上运行。此外，所有处理器将共享同一个内存空间。这种模式与非对称多处理器（Asymmetrical Multi-Processing，ASMP）不同，ASMP 模式的操作系统通常会选择一颗处理器来执行操作系统内核代码，其他处理器只执行用户代码。两种多处理器模式的区别如图 2-2 所示。

![](images/page_61_image_4.webp)

图2-2 对称和非对称多处理器的区别

Windows 还支持 4 种现代多处理器系统:多核、同步多线程（SMT）、异质（heterogeneous）以及非一致内存访问（Non-Uniform Memory Access, NUMA）。下文将简要介绍这些系统。（有关 Windows 对这些系统调度支持的更详细完整的介绍可参见 4.4 节。）

Windows 系统最初对 SMT 的支持是通过支持 Intel 的超线程技术实现的，该技术可以为处理器的每个物理内核提供两颗逻辑处理器。AMD 基于 Zen 微体系结构实现的较新款处理器也使用了类似的 SMT 技术，可以让逻辑处理器的数量翻倍。

每颗逻辑处理器都有自己的 CPU 状态，但执行引擎和板载缓存是共享的。这样便可以让一个逻辑 CPU 能够在其他逻辑 CPU 停转（例如缓存未命中或分支预测错误后）的情况下继续执行。但令人疑惑的是，这两家公司的宣传材料中都将这些额外的内核称为“线程”，因此我们经常会听到诸如“四核八线程”之类的说法。这意味着最多可以调度 8 个线程，因此等于存在 8 颗逻辑处理器。调度算法通过优化改进可以更好地使用 SMT 机制，例如原本会通过调度让线程在空闲的物理处理器上执行，但现在的做法是选择物理处理器上的一颗空闲逻辑处理器，而此时其他逻辑处理器可能正在忙。有关线程调度的详细信息请参阅本书第 4 章。

在 NUMA 系统中，处理器会被分为一组组较小的单元，这种单元也叫作节点。每个节点都有自己的处理器和内存，通过缓存一致（cache-coherent）的互联总线连接在一起组成一个更大的系统。NUMA 系统上的 Windows 会作为一种 SMP 系统来运行，所有处理器可以访问所有内存，只不过相比连接到其他节点的内存，节点本地内存的访问速度更快。为了改善性能，系统会根据线程用到的内存所在节点，将线程调度到同一节点中的处理器上。系统会尽可能在节点内部满足内存分配请求，但也可以在必要时分配来自其他节点的内存。

当然，Windows 也可原生支持多核系统。这类系统有多个真正的物理内核（只不过封装到同一块芯片上），因此 Windows 中最初的 SMP 代码会将其视作单独的处理器，但是一些需要明确区分同一处理器上不同的内核，以及不同处理器插槽上不同的内核的内核记录和标识任务（例如下文要介绍的软件许可方式）除外。在通过缓存拓扑优化数据共享机制时，这一点也非常重要。

最后，ARM 版的 Windows 还支持一种异质多处理器技术，针对这种处理器的实现也叫作 big.LITTLE。这也是一种基于 SMP 的设计，它与传统方式的差异在于并非所有处理器内核都有相同的能力，与纯粹异质多处理器系统的差别在于它们依然可以执行相同的指令。能力的差异可能来自时钟速度和相应的满载/空闲功耗，借此可以让一批速度较慢的内核与速度更快的内核配对。

假设用具备高速互联网连接的老双核 1GHz 系统发送邮件。此时邮件的发送速度通常并不会比使用八核 3.6GHz 的系统慢多少，因为性能瓶颈往往在于文字输入速度和网络带宽，而非数据处理速度。然而就算处于最深度的节能模式下，这类现代化系统也会比老系统更耗电。举例来说，就算新系统可以将自己的速度限制为 1GHz，但老系统很可能会将自己的速度限制为 200MHz。

将此类老式移动处理器与最先进的处理器配对，如果 ARM 平台具备可兼容的操作系统内核调度器，便可在需要时（通过打开所有内核）获得最高的处理能力（让某些较大的内核在线运行，并让较小的内核处理其他任务），从而实现均衡处理，或运行在最节能的模式（只让一个较小的内核在线运行，以便处理短信收发和邮件推送）下。通过支持这种名为异构调度的策略，Windows 10 可以让线程选择能最好地满足自己需求的策略，并通过调度器和电源管理器的交互为所选策略提供最佳支持。关于这些策略的详细介绍可参阅第 4 章。

Windows 设计之初并没有考虑过处理器数量的限制，只是通过不同许可策略对 Windows 的版本进行区分。然而为了方便和高效，Windows 会用一种位掩码（有时也叫作关联性掩码）记录和追踪处理器（如总数、忙闲，以及类似的其他细节），这个位数与计算机的原生数据类型（32 位或 64 位）相同。这样便可以让处理器直接在寄存器中操作这些位。因此，Windows 系统最初将 CPU 的数量限制在一个原生字（native word）的范围内，因为关联性掩码无法随意增加。为了维持兼容性并支持更大规模的处理器系统，Windows 实现了一种名为处理器组的高级构造。处理器组是指可以由一个关联性掩码定义的一组处理器，内核与应用程序可以在更改关联性设置的过程中选择自己希望使用哪个处理器组。兼容的应用程序可以查询支持的处理器组数量（目前被限制为最多 20 个处理器组，而逻辑处理器数量的最大值被限制为 640 个），随后枚举每个组的位掩码。与此同时，老的遗留应用程序可以继续通过自己能够看到的当前处理器组来运行。有关 Windows 将处理器分配到不同组（也与 NUMA 有关）以及遗留应用程序分组的具体方式，请参阅第 4 章。

如前所述，许可策略能够支持的处理器的实际数量取决于所用的 Windows 版本（见表 2-2）。该数值以 kernel-RegisteredProcessors 变量的形式存储在系统许可策略文件（实际是一组名称/值对）%SystemRoot%\ServiceProfiles\LocalService\AppData\Local\Microsoft\WSLicense\tokens.dat 中。

## 2.3.3 可伸缩性

多处理器系统的一个关键问题在于可伸缩性。为了能在 SMP 系统上正确运行，操作系统代码必须遵守一系列严格的指示和规则。相比单处理器系统，多处理器系统中的资源争用和其他性能问题往往显得更复杂，因此必须在设计系统的过程中妥善处理。Windows 通过下列几个能力发展成为一款成功的多处理器操作系统。

在任何可用处理器，以及多颗处理器上运行操作系统代码的能力。

在单个进程内执行多个线程，每个线程可以用不同处理器并发执行的能力。

在内核中进行细粒度同步（如将在卷2第8章介绍的自旋锁、队列中的自旋锁、推锁），以及在设备驱动程序和服务器进程内部进行细粒度同步，借此让更多组件可以在多颗处理器上并发运行的能力。

诸如 I/O 完成端口（详见第 6 章）等编程机制，借此实现高效的多线程服务器进程，并在多处理器系统上获得更好的伸缩性。

Windows 内核的伸缩性还在不断进步。例如，Windows Server 2003 引入了每颗 CPU 调度队列和细粒度锁，借此可以针对多颗处理器并行线程调度决策；Windows 7 和 Windows Server 2008 R2 取消了等待调度过程中的全局调度器锁。这些有关锁粒度的逐步改进还开始出现在其他领域，例如内存管理器、缓存管理器、对象管理器中。

## 2.3.4 客户端和服务器版本之间的差异

零售版 Windows 同时提供了客户端和服务器版本的产品。Windows 10 的桌面客户端版本共有 6 个:Windows 10 Home、Windows 10 Pro、Windows 10 Education、Windows 10 Pro Education、Windows 10 Enterprise 以及 Windows 10 Enterprise 长期服务分支（LTSB）。其他非桌面客户端版本还包括 Windows 10 Mobile、Windows 10 Mobile Enterprise、Windows 10 IoT Core、Windows 10 IoT Core Enterprise 和 Windows 10 IoT Mobile Enterprise。针对全球不同地区的特定需求，这些版本还有许多变体，如 N 系列。

Windows Server 2016 也分为 6 个版本:Windows Server 2016 Datacenter、Windows Server 2016 Standard、Windows Server 2016 Essentials、Windows Server 2016 MultiPoint Premium Server、Windows Storage Server 2016 和 Microsoft Hyper-V Server 2016。

这些版本的差异主要如下。

Windows Server 2016 Datacenter 和 Windows Server 2016 Standard 的定价差异取决于内核（而非处理器插槽）数量。

可支持的逻辑处理器总数。

服务器系统可运行的 Hyper-V 容器数量（客户端系统仅支持基于命名空间的 Windows 容器）。

可支持的物理内存数量（实际是指最高可用的 RAM 物理地址，有关物理内存限制的详细信息请参阅第 5 章）。

可支持的并发网络连接数量（例如客户端版本最多允许10个并发的文件和打印服务连接）。

■ 是否支持多点触控和桌面合成（desktop composition）。

是否支持 BitLocker、VHD 启动、AppLocker、Hyper-V 等功能，以及上百种可配置的许可策略值。
是否包含 Windows Server 版本自带，但客户端版本不包含的分层服务（如目录服务、主机保护者、存储空间直通、受防护虚拟机、集群等）。

表 2-2 列出了某些 Windows 10、Windows Server 2012 R2 和 Windows Server 2016 版本在内存和处理器支持方面的差异。有关 Windows Server 2012 R2 不同版本的详细对比，请参阅 https://www.microsoft.com/en-us/download/details.aspx?id=41703；有关 Windows 10 和 Windows Server 2016 不同版本以及更老版本操作系统的内存限制，请参阅 https://msdn.microsoft.com/en-us/library/windows/desktop/aa366778.aspx。

表 2-2 某些 Windows 版本在处理器和内存支持方面的差异

| Windows 版本 | 支持的处理器插槽数量(32 位版) | 支持的物理内存(32 位版) | 支持的逻辑处理器/插槽数量(64 位版) | 支持的物理内存(64 位版) |
| --- | --- | --- | --- | --- |
| Windows 10 Home | 1 | 4GB | 1 个插槽 | 128GB |
| Windows 10 Pro | 2 | 4GB | 2 个插槽 | 2TB |
| Windows 10 Enterprise | 2 | 4GB | 2 个插槽 | 2TB |
| Windows Server 2012 R2 Essentials | 不适用 | 不适用 | 2 个插槽 | 64GB |
| Windows Server 2016 Standard | 不适用 | 不适用 | 512 颗逻辑处理器 | 24TB |
| Windows Server 2016 Datacenter | 不适用 | 不适用 | 512 颗逻辑处理器 | 24TB |

虽然 Windows 操作系统的客户端和服务器版本有不同的零售包装，但它们其实共享了同一套核心系统文件，包括内核镜像、Ntoskrnl.exe（以及 PAE 版本、Ntkrnlpa.exe）、HAL 库、设备驱动程序，以及基础的系统工具和 DLL。

Windows 版本众多，每个版本又使用了相同的内核镜像，那么系统该如何知道需要引导哪个版本？此时可查询注册表 HKLM\SYSTEM\CurrentControlSet\Control\ProductOptions 键下的 ProductType 和 ProductSuite 的值。ProductType 可用于区分（任何类型的）客户端或服务器系统，系统会根据前文提到的许可策略文件将这些值载入注册表。ProductType 注册表值见表 2-3。在用户模式下，可使用 VerifyVersionInfo 函数查询该值；在设备驱动程序中则可使用内核模式支持函数 RtlGetVersion 和 RtlVerifyVersionInfo 查询该值，这两个函数均已记录在 WDK 中。

表 2-3 ProductType 注册表值

| Windows 版本 | ProductType 值 |
| --- | --- |
| Windows 客户端 | WinNT |
| Windows 服务器(域控制器) | LanmanNT |
| Windows 服务器(仅服务器) | ServerNT |

另一个注册表值 ProductPolicy 则包含了 tokens.dat 文件中数据的缓存副本，该值随着 Windows 版本和可用功能的不同而不同。

既然客户端和服务器版本的核心文件本质上是相同的，那么系统在运行过程中又该如何体现差异？简而言之，服务器系统默认会优化系统以获得更高的吞吐量，使其成为高性能的应用程序服务器；而客户端版本（虽然具备服务器版本的能力）会优化为具有更快的响应速度，以供交互式桌面使用。举例来说，根据产品类型的不同，系统引导过程中会针对多种资源分配机制做出不同的决策，例如操作系统堆（或内存池）的大小和数量、内部系统工作线程（worker thread）的数量，以及系统数据缓存的大小。此外还需要进行运行时策略决策，如内存管理器对系统和进程内存需求进行权衡的方式在服务器和客户端版本的系统中也有差异。在这两种家族产品中，某些线程调度细节也有不同的默认行为[例如时间片或线程时限（thread quantum）的默认长度，详见第4章]。对于两种产品运行过程中的重大差异，本书下文会在相关位置重点强调。否则除非另行说明，本书所有内容都同时适用于客户端和服务器版本的Windows。

## 实验:使用许可策略确定可用的功能

如前所述，Windows 支持上百种可通过软件许可策略启用的功能。这些策略设置不仅决定了客户端和服务器系统间的差异，还决定了操作系统不同功能版本间的差异，例如是否支持 BitLocker（仅适用于 Windows 服务器以及专业版和企业版的客户端 Windows）。我们可以通过本书配套资源中提供的 SlPolicy 工具查看这些策略值。

这些策略设置是按照设施（facility）组织的，所谓的设施是指策略作用到的所有者模块。配合-f开关运行Slpolicy.exe即可查看系统中所有该工具已知设施的列表。

```txt
C:\>SlPolicy.exe -f
Software License Policy Viewer Version 1.0 (C)2016 by Pavel Yosifovich
Desktop Windows Manager
Explorer
Fax
Kernel
IIS
...
```

随后还可以在开关之后添加任何设施的名称，进而查看该设施的策略值。例如，若要查看有关 CPU 和可用内存的限制，可以使用 Kernel 设施。在 Windows 10 Pro 上运行后可以看到如下结果。

```batch
C:\>SlPolicy.exe -f Kernel
Software License Policy Viewer Version 1.0 (C)2016 by Pavel Yosifovich
Kernel
-----
Maximum allowed processor sockets: 2
Maximum memory allowed in MB (x86): 4096
Maximum memory allowed in MB (x64): 2097152
Maximum memory allowed in MB (ARM64): 2097152
Maximum physical page in bytes: 4096
Device Family ID: 3
Native VHD boot: Yes
Dynamic Partitioning supported: No
Virtual Dynamic Partitioning supported: No
Memory Mirroring supported: No
Persist defective memory list: No
```

作为另一个例子，Windows Server 2012 R2 Datacenter 版本的 Kernel 设施可以看到下列结果。

```txt
Kernel
-----
Maximum allowed processor sockets: 64
Maximum memory allowed in MB (x86): 4096
Maximum memory allowed in MB (x64): 4194304
Add physical memory allowed: Yes
Add VM physical memory allowed: Yes
Maximum physical page in bytes: 0
Native VHD boot: Yes
Dynamic Partitioning supported: Yes
Virtual Dynamic Partitioning supported: Yes
Memory Mirroring supported: Yes
Persist defective memory list: Yes
```

## 2.3.5 已检验版本

Windows 有一种特殊的内部调试版本，名为已检验版本（checked build），只有订阅 MSDN 操作系统的外部用户才可以获得 Windows 8.1 和更老版本系统的这种版本。这是为 Windows 源代码添加了一个名为 DBG 的编译时标志之后重新编译的版本，因此其中也包含了编译时间、条件式调试和追踪代码。为了让机器代码更易于理解，这种版本并不执行为了提高执行速度而针对 Windows 二进制代码进行的后处理优化代码布局（详情可参阅 Windows 调试工具帮助文件中 “Debugging performance-optimized code” 一节）。

提供这样的已检验版本，主要是为了帮助设备驱动程序开发者，因为该版本可以针对设备驱动程序或其他系统代码所调用的内核模式函数进行更严格的错误检查。举例来说，如果某个驱动程序（或其他内核模式代码）对需要检查所传递参数的系统函数执行了无效调用（例如在错误的中断请求级别上获取自旋锁），系统会在检测到问题后停止执行，而不会允许破坏某些数据结构，以及导致系统稍后崩溃。由于完整的已检验版本通常不稳定并且无法在大部分环境中运行，微软只为 Windows 10 和后续版本提供了已检验内核和 HAL。借此开发者可以通过与自己交互的内核和 HAL 代码实现相同的效果，并且不会再面临完整的已检验版本可能出现的问题。这种已检验版本的内核和 HAL 可通过 WDK 免费获取，其位于 WDK 安装根目录的\Debug 目录内。有关它的具体用法，可参阅 WDK 文档中“Installing Just the Checked Operating System and HAL”一节。

## 实验:确定自己是否运行了已检验版本的系统

系统并未提供能告诉我们自己是否运行了已检验版本或零售版本[也叫作自由版本(free build)] Windows 的内置工具，不过这些信息可通过 Windows Management Instrumentation（WMI）中 Win32\_OperatingSystem 类的 Debug 属性查看。

下列 PowerShell 脚本即可显示该属性(可打开 PowerShell 脚本主机后运行该命令)。

```batch
PS C:\Users\pavely> Get-WmiObject win32_operatingsystem | select debug
debug
-----
False
```

从上述结果可知，该系统并未运行已检验版本，因为 Debug 属性的值为 False。

已检验版本的二进制代码中，大部分附加代码都是使用 ASSERT 或 NT\_ASSERT 宏之后的结果，这两个宏已定义在 WDK 头文件 Wdm.h 中，并记录在 WDK 文档内。这些宏可以测试一种条件，例如某种数据结构或参数的有效性。如果表达式的计算结果是 False，那么宏会调用内核模式函数 RtlAssert，进而调用 DbgPrintEx 函数将调试信息文本发送至调试消息缓冲区；或者会产生一个断言中断，对于 x64 和 x86 系统，该中断为 0x2B。如果系统已附加内核模式调试器并加载了必要的符号，则会自动显示该消息，并询问用户如何处理断言失败（如断点、忽略、终止进程、终止线程）。如果系统未与内核模式调试器一起引导（使用引导配置数据库中的 Debug 选项），并且当前未附加任何内核模式调试器，则断言失败测试将导致系统进行错误检查（崩溃）。如果想了解某些内核支持例程可进行的部分断言检查列表，可参阅 WDK 文档中“Checked Build ASSERTs”一节（注意，该列表缺乏维护且已经过时）。

已检验版本对系统管理员也很有用,借此可以针对特定组件进一步追踪到更多细节信息（详细做法可参阅微软知识库中编号为314743的文章HOWTO: Enable Verbose Debug Tracing in Various Drivers and Subsystems）。这些信息会通过前文提到的DbgPrintEx函数发送到内部调试消息缓冲区。若要查看调试消息，可以为目标系统附加内核模式调试器（需要将目标系统引导至调试模式），随后使用!dbgprint命令执行本地内核调试；或可使用Sysinternals提供的Dbgview.exe工具。不过大部分新版Windows已经取消了此类调试输出，转为配合使用Windows预处理器（Windows Preprocessor，WPP）追踪或TraceLogging技术，这些方式都是以Windows事件追踪（Event Tracing for Windows，ETW）为基础的。这些新式追踪机制的优势在于，它们不仅适用于组件的已检验版本（由于完整的已检验版本已经不再提供，这一点显得更加有用），而且可被诸如Windows性能分析器（WPA，原名XPerf或Windows Performance Toolkit）、TraceView（来自WDK）等其他工具，甚至内核模式调试器的!wmiprint扩展命令看到。

最后，已检验版本对用户模式代码的测试工作也非常有用，因为系统时序会发生变化（这是因为附加的检查是在内核中进行的，而内核组件通常未经编译优化）。通常来说，多线程同步错误往往与特定时序条件有关，在运行已检验版本的系统（或至少运行了已检验版本的内核和 HAL）中进行测试时，由于整个系统的时序不同，因此可能导致暴露出普通零售版系统中不会发生的潜在时序错误。

## 2.4 基于虚拟化的安全架构概述

正如第 1 章和本章提到的，用户模式和内核模式之间的隔离可以保护操作系统、防范用户模式中可能存在的恶意代码。如果不需要的内核模式代码进入了系统（可能是因为某些尚未打补丁的内核或驱动程序存在漏洞，或因为用户无意安装了恶意或脆弱的驱动程序），那么系统也会被波及，因为内核模式代码都能完整访问整个系统。第 1 章介绍的几项技术可以利用虚拟机监控程序针对此类攻击提供额外保护，实现基于虚拟化的安全（VBS）能力，并通过使用虚拟信任级别（VTL）对处理器基于自然特权的隔离进行扩展。除了通过引入新的正交方式隔离对内存、硬件和处理器资源的访问，VTL 还需要通过新代码和组件管理更高层的信任。普通内核与驱动程序运行在 VTL 0 层面上，不允许控制和定义 VTL 1 资源，这就违背了该技术的本意。

图 2-3 展示了 Windows 10 Enterprise 和 Windows Server 2016 在启用 VBS 后的架构(该技术有时也被称为 Virtual Secure Mode 或 VSM)。对于 Windows 10 版本 1607 和 Windows

Server 2016，硬件支持的情况下该功能将默认启用。对于更老版本的 Windows 10，可以使用策略或在 Windows 功能对话框中（选中 Isolated User Mode 选项）激活该功能。

前文提到的用户/内核代码同样运行在 Hyper-V 虚拟机监控程序之上，与图 2-1 类似，如图 2-3 所示。差别在于启用 VBS 后会新出现一个 VTL 1，其中包含了运行于特权处理器模式（即 x86/x64 的 Ring 0）的专用安全内核。类似地，还出现了一个名为隔离的用户模式（Isolated User Mode，IUM）的运行时用户环境模式，它运行在非特权模式（即 Ring 3）下。

![](images/page_68_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph VTL_0 ["VTL 0"]
  A["用户模式"] --> B["内核模式"]
  end
  
  subgraph VTL_1 ["VTL 1"]
  C["隔离的用户模式 (IUM)"] --> D["安全内核"]
  end
  
  B <--> D
  
  subgraph Hyper_V_Monitoring ["Hyper-V虚拟机监控程序"]
  E["SIAT"] --> F["硬件"]
  G["I/O MMU"] --> F
  end
  
  H["Hyper-V虚拟机监控程序"] --> I["硬件"]
```
</details>

图 2-3 Windows 10 和 Windows Server 2016 启用 VBS 后的架构

在这样的架构中，安全内核有自己专用的独

立二进制文件，这些文件位于磁盘上的 securekernel.exe 中。对于 IUM，这不仅是一个可约束普通用户模式 DLL 能够发起的系统调用（进而限制可加载的 DLL）的环境；而且也是一种可提供仅能在 VTL 1 下执行的特殊安全系统调用的框架。这些额外的系统调用的实现方式与常规的系统调用类似，均是通过一个名为 Iumdll.dll（VTL 1 版本的 Ntdll.dll）的内部系统库文件，以及一个名为 Iumbase.dll（VTL 1 版本的 Kernelbase.dll）、面向 Windows 子系统的库文件实现的。IUM 的这种实现在大部分情况下会共享相同的标准 Win32 API 库，进而降低 VTL 1 用户模式应用程序的内存开销。因为从本质来看，VTL 1 可以和 VTL 0 使用相同的用户模式代码。然而要注意的是，本书第 5 章将要介绍的写入时复制（copy-on-write）机制会阻止 VTL 0 应用程序更改由 VTL 1 使用的二进制文件。

对于 VBS，同样适用常规的用户模式和内核模式规则，但这些规则已经被 VTL 进一步扩充。换句话说，在 VTL 0 下运行的内核模式代码无法触及在 VTL 1 下运行的用户模式代码，因为 VTL 1 的特权更高。反过来，在 VTL 1 下运行的用户模式代码也无法触及在 VTL 0 下运行的内核模式代码，因为用户（Ring 1）无法触及内核（Ring 0）。类似地，VTL 1 的用户模式应用程序依然需要进行常规的 Windows 系统调用并分别进行访问检查，以确定是否允许访问资源。

出于简化起见，可以这样考虑上述过程:特权级别（用户或内核）会强制实施不同的权限，而 VTL 会强制进行隔离。虽然 VTL 1 的用户模式应用程序在权限方面不会高于 VTL 0 应用程序或驱动程序，但依然会与之隔离。实际上，VTL 1 应用程序在权限方面不仅没有更高，很多情况下甚至会更加受限。因为安全内核并未实现完整的系统能力，而是选择性地实现了可以转发至 VTL 0 内核的系统调用。（安全内核又名代理内核，英文全称为 proxy kernel。）任何类型的 I/O，包括文件、网络以及注册表 I/O 都是被完全禁止的。图形 I/O 则更是毫无可能，任何驱动程序本身都无法直接与其通信。

安全内核虽然同时运行在 VTL 1 和内核模式下，但却可以完整访问 VTL 0 的内存和资源。它可以借助 CPU 的硬件支持，即二级地址转换（Second Level Address Translation, SLAT)，使用虚拟机监控程序将 VTL 0 操作系统访问限制在某些内存地址中。SLAT 是用于安全地存储凭据信息所提供的 Credential Guard 技术基础。类似地，安全内核可以使用 SLAT 技术封锁并控制内存地址的执行，而这种能力也是 Device Guard 的实现基础。

为了阻止常规设备驱动程序利用硬件设备直接访问内存, 系统还用到了另一种硬件功能, 即名为 I/O 的内存管理单元 (Memory Management Unit, MMU), 借此有效地对设备内存访问进行虚拟化。这样即可阻止设备驱动程序使用直接内存访问 (Direct Memory Access, DMA) 方式直接访问虚拟机监控程序或安全内核的物理内存区域。该机制可以绕过 SLAT, 因为全过程无须虚拟内存的参与。

由于虚拟机监控程序是启动加载程序（boot loader）加载的第一个系统组件，它可以安排适合的 SLAT 和 I/O MMU，定义 VTL 0 和 VTL 1 执行环境。随后当处于 VTL 1 时，启动加载程序会再次运行，加载安全内核进而按需进一步配置系统。只有在这之后 VTL 才会 “下沉”，开始通过隔离的 VTL 0 执行常规内核，常规内核无法脱离该 VTL 0 环境。

由于 VTL 1 下运行的用户模式进程是被隔离的，潜在恶意代码虽然无法对系统产生较大影响，但依然可能在暗地里运行并攻击安全系统调用（进而封装/签名自己的机密），从而可能导致它与其他 VTL 1 进程或智能内核产生恶意交互，因此只有一种特殊类型并包含特殊签名的二进制文件（叫作 Trustlet）可以在 VTL 1 下执行。每个 Trustlet 包含唯一的标识符和签名，安全内核可以通过硬编码的方式了解哪些 Trustlet 是专为自己创建的。因此在无法接触到安全内核（仅微软可以接触到该内核）的情况下就无法新建 Trustlet，并且现有 Trustlet 无法通过任何方式打补丁（这会破坏前文提到的特殊微软签名）。有关 Trustlet 的详细信息请参阅本书第 3 章。

安全内核与 VBS 的使用是现代化操作系统架构中一项令人激动的进步。随着诸如 PCI、USB 等总线在硬件层面上持续发展，很快将对安全设备这一设备类型提供更完善的支持，届时通过将其与极简化的安全 HAL、安全即插即用管理器以及安全用户模式设备框架等技术配合使用，即可让一些 VTL1 应用程序以隔离的方式直接访问特殊设计的设备，例如生物验证或智能卡输入设备。新版 Windows 10 很有可能会充分利用到此类特性。

## 2.5 重要的系统组件

从较高层面介绍过 Windows 的架构后，让我们一起更深入地看看其内部结构以及每个重要操作系统组件所扮演的角色。图 2-4 展示了 Windows 的核心系统架构和组件，相比图 2-1，此处展示的内容更详细也更复杂。不过要注意，图 2-4 依然未能体现全部组件（尤其是网络组件，网络组件的详细介绍可参阅卷 2 第 10 章）。

下面详细介绍图 2-4 中的每个重要元素。卷 2 第 8 章将介绍系统使用的主要控制机制（如对象管理器、中断等）；卷 2 第 11 章将介绍 Windows 的启动和关闭过程；卷 2 第 9 章将详细介绍注册表、服务进程、WMI 等管理机制。其他章节也将进一步深入地介绍 Windows 一些重要区域的内部结构和操作，如进程和线程、内存管理、安全性、I/O 管理器、存储管理、缓存管理器、Windows 文件系统（NTFS）以及网络。

![](images/page_70_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph Environment_System["环境子系统"]
  CSRSS["CSRSS"] --> NTDLL["NTDLL.DLL"]
  end

  subgraph SystemIntegration["系统进程"]
  VGA1["VGA1"] --> NTDLL
  VGA2["VGA2"] --> NTDLL
  VGA3["VGA3"] --> NTDLL
  VGA4["VGA4"] --> NTDLL
  VGA5["VGA5"] --> NTDLL
  VGA6["VGA6"] --> NTDLL
  VGA7["VGA7"] --> NTDLL
  VGA8["VGA8"] --> NTDLL
  end

  subgraph Service["服务"]
  SPC1["SPC1"] --> NTDLL
  SPC2["SPC2"] --> NTDLL
  SPC3["SPC3"] --> NTDLL
  SPC4["SPC4"] --> NTDLL
  SPC5["SPC5"] --> NTDLL
  SPC6["SPC6"] --> NTDLL
  SPC7["SPC7"] --> NTDLL
  SPC8["SPC8"] --> NTDLL
  end

  subgraph Application["应用程序"]
  UPG1["用户进程"] --> NTDLL
  UPG2["子系统DLL"] --> NTDLL
  UPG3["子系统DLL"] --> NTDLL
  end

  subgraph InternalSystem ["内核模式"]
  I/O_Mgmt["I/O\n管理器\n设备和文件系统驱动程序"] --> HALL_Insulation["硬件抽象层 (HAL)"]
  HALL_Insulation --> HAL_Expansion["HAL扩展"]
  end

  subgraph Hardware_Olcomes ["硬件抽象层 (HAL)"]
  IOMgmt["I/O_Mgmt"] --> HALL_Insulation
  HALL_Insulation --> HAL_Expansion
  end

  subgraph Data_Flowing ["数据流处理模块"]
    Windows_USER_GDI["Windows USER 和 GDI"]
    Image_Drive["图形驱动程序"]
  end

  subgraph Monitor ["Hyper-V虚拟机监控程序"]
    HAL_Expansion -.-> Monitor
  end
```
</details>

图2-4 Windows的核心系统架构和组件

## 2.5.1 环境子系统和子系统 DLL

环境子系统的角色在于将基本 Windows 执行体系统服务的某些子集暴露给应用程序。此类子系统可供访问 Windows 原生服务的不同子集。这意味着在一个子系统的基础上建立的应用程序所能执行的某个操作，可能无法被建立在另一个子系统的基础上的应用程序做到。例如，Windows 应用程序无法使用 SUA 的 fork 函数。

每个可执行映像 (.exe) 都会绑定到唯一的子系统。映像运行时，负责创建进程的代码会在映像头部检查子系统的类型代码，进而将新建进程告知给正确的子系统。该类型代码可以使用 Microsoft Visual Studio 的 linker 命令中的/SUBSYSTEM linker 选项来指定（或使用工程属性中 Linker/System 属性页的 SubSystem 选项来指定）。

如前所述，用户应用程序不会直接调用 Windows 系统服务，而是要通过一个或多个子系统 DLL 来进行。这些库导出的接口都有相应的文档说明，链接到对应子系统的程序均可调用。例如，Windows 子系统 DLL（如 Kernel32.dll、Advapi32.dll、User32.dll 和 Gdi32.dll）实现了 Windows API 函数，SUA 子系统 DLL（Psxdll.dll）可（在支持 POSIX 的 Windows 版本中）实现 SUA API 函数。

## 实验:查看映像的子系统类型

我们可以用 Dependency Walker 工具（Depends.exe）查看映像文件的子系统类型。例如，请留意 Windows 自带的两个映像 Notepad.exe（简单的文本编辑器）和 Cmd.exe（Windows 命令提示符）在子系统类型方面的差异，如图 2-5 所示。

由此可知，Notepad 是 GUI 程序，而 Cmd 是控制台程序（或基于字符的程序）。虽然这暗指了 GUI 和基于字符的程序使用了两个不同的子系统，但实际上即便只有一个 Windows 子系统，GUI 程序也可以有控制台（只需调用 AllocConsolefunction），正如控制台程序也可以显示 GUI 一样。

![](images/page_71_image_3.webp)

图 2-5 Windows 自带的两个映像

当应用程序调用子系统 DLL 中的函数时，会发生下列 3 种情况之一。

函数完全在子系统 DLL 内部以用户模式实现。换句话说，不会向环境子系统进程发送任何消息，也不会调用任何 Windows 执行体系统服务。函数将在用户模式下执行，并将执行结果返回给调用方，如 GetCurrentProcess（该函数总会返回“-1”，在所有与进程有关的函数中，定义这样的一个值是为了代表当前进程）和GetCurrentProcessId 函数。（运行中的进程的 ID 不会改变，因此该 ID 可以从某个缓存的位置获取，以避免对内核进行调用。）
函数需要对 Windows 执行体进行一个或多个调用。例如，Windows 的 ReadFile 和 WriteFile 函数就分别需要调用底层内部（且针对用户模式的使用未提供文档）的 Windows I/O 系统服务 NtReadFile 和 NtWriteFile。
函数要在环境子系统进程中执行一些工作。（运行于用户模式的环境子系统进程负责维持在其控制下运行的客户端应用程序的状态。）这种情况下，需要通过 ALPC（见卷 2 第 8 章）以消息的形式向环境子系统发出客户端/服务器请求，借此让子系统执行所需操作。随后子系统 DLL 将等待响应，并将响应返回给调用方。

某些函数可能会结合上述第二种和第三种情况进行使用，如 Windows 的 CreateProcess 以及 ExitWindowsEx 函数。

## 1. 子系统的启动

子系统是由会话管理器（Smss.exe）进程启动的。子系统的启动信息存储在注册表HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\SubSystems键下。图2-6展示了该注册表键的值（以Windows10专业版为例）。

![](images/page_72_image_2.webp)

<details>
<summary>text_image</summary>

Registry Editor
File Edit View Favorites Help
ServiceAggregatedEv1
ServiceGroupOrder
ServiceProvider
Session Manager
AppCompatCache
Configuration Ma
DOS Devices
Environment
Executive
FileRenameOperat
I/O System
kernel
KnownDLLs
Memory Manager
NamespaceSeparate
Power
Quota System
SubSystems
WPA
SNMP
SQMServiceList
Sro
Name	Type	Data
ab(Default)	REG_SZ	mmmsvc
abDebug	REG_EXPAND_SZ
abKmode	REG_EXPAND_SZ	\SystemRoot\System32\win32k.sys
abOptional	REG_MULTI_SZ
abRequired	REG_MULTI_SZ(Debug Windows
abWindows	REG_EXPAND_SZ	%SystemRoot%\system32\cssrs.exe ObjectDirectory=\W
< Computer\HKEY_LOCAL_MACHINE\SYSTEM\CurrentControlSet\Control\Session Manager\SubSystems
</details>

图 2-6 注册表编辑器中显示的 Windows 子系统信息

图 2-6 中的 Required 值列出了系统引导时加载的子系统。该值包含两个字符串:Windows 和 Debug。Windows 值包含了 Windows 子系统的文件规范，其中 Csrss.exe 代表客户端/服务器运行时子系统。Debug 值为空（该值自 Windows XP 开始就不需要了，但为了维持兼容性依然保留），因此不会生效。Optional 值代表可选的子系统，在本例中同样为空，因为 Windows 10 已经无法再使用 SUA。原本可用的时候，将通过 Posix 的数值指向另一个值，进而指向 Psxss.exe（POSIX 子系统进程）。Optional 的值均是“按需加载”的，这意味着会在首次遇到 POSIX 映像的时候再开始加载。Kmode 注册表值包含 Windows 子系统内核模式部分的文件名:Win32k.sys（本章下文将详细介绍）。

再来一起深入看看 Windows 环境子系统。

## 2. Windows 子系统

虽然 Windows 在设计时即可支持多种独立的环境子系统，但实际上让每个子系统实现所有的代码以处理窗口和显示 I/O 会产生大量重复的系统函数，最终会对系统的体积和性能产生不利影响。由于 Windows 是最主要的子系统，Windows 的设计者决定将基本函数放在 Windows 子系统中，并让其他子系统调用 Windows 子系统以实现显示 I/O，因此 SUA 子系统会调用 Windows 子系统中的服务来实现显示 I/O。

在这种设计决策的影响下，Windows 子系统成了任何 Windows 系统的必需组件，甚至在不提供交互式用户登录的服务器系统上也是如此。因此这个进程也成为关键进程（如果该进程因为任何情况退出，那么系统将会崩溃）。

Windows 子系统包含下列重要组件。

（1）对于每个会话，环境子系统进程（Csrss.exe）的一个实例将加载4个DLL（Basesrv.dll、Winsrv.dll、Sxssrv.dll和Csrsrv.dll），借此提供下列支持。

与进程和线程的创建及删除有关的多种管理任务。
Windows 应用程序的关闭（通过 ExitWindowsEx API 实现）。
■ 包含有关注册表位置映射的.ini 文件，借此维持向后兼容性。
以 Windows 消息的形式将某些内核通知消息（如来自即插即用管理器的消息）发送给 Windows 应用程序（WM\_DEVICECHANGE）。

为 16 位 DOS 虚拟机（VDM）进程提供部分支持（仅限 32 位 Windows）。
支持 Side-by-Side（SxS）/Fusion 和清单缓存。
为多种自然语言支持函数提供缓存。

## #

注意 这方面最重要的一点在于:处理原始输入线程和桌面线程（负责鼠标指针、键盘输入，以及桌面窗口的处理）的内核模式代码承载于 Winsrv.dll 中运行的线程内部。此外，与交互式用户会话相关联的 Csrss.exe 实例还包含了名为 Canonical Display Driver（Cdd.dll）的第五个 DLL。CDD 负责与内核中为 DirectX 提供支持的部分（参见下文讨论）进行通信，借此通过每次垂直刷新（VSync）绘制出可见的桌面状态，而无须借助传统的硬件加速 GDI 支持。

(2) 一个内核模式的设备驱动程序（Win32k.sys），用于提供下列支持。

窗口管理器。控制窗口的显示，管理屏幕输出，收集来自键盘、鼠标和其他设备的输入，并将用户消息传递给应用程序。

图形设备接口（Graphics Device Interface，GDI）。这是专门为图形输出设备设计的函数库，包含了有关线条、文本和图形的绘制函数，以及图形控制函数。

\- DirectX 功能的封装函数。这是通过另一个内核模式驱动程序（Dxgkrnl.sys）实现的函数。

(3) 控制台宿主进程（Conhost.exe），用于为控制台（字符界面）应用程序提供支持。
（4）桌面窗口管理器（Dwm.exe），借此可在一个表层通过 CDD 和 DirectX 合成可见的窗口渲染结果。
(5) 子系统 DLL（如 Kernel32.dll、Advapi32.dll、User32.dll 和 Gdi32.dll），将文档化的 Windows API 函数转译为 Ntoskrnl.exe 和 Win32k.sys 中相应的，并且未经文档化（对于用户模式）的内核模式系统服务调用。
（6）图形设备驱动程序，用于提供与硬件相关的图形显示驱动程序、打印机驱动程序以及视频微端口驱动程序。

## #

注意 目前 Windows 架构正在进行一项名为 MinWin 的重构工程，重构后的子系统 DLL 通常由特定库组成。这些库实现了 API 集，通过将其链接在一起形成子系统 DLL，并使用一种特殊的重定向架构进行解析。有关该重构工程的详细信息可参见 3.8 节。

## 3. Windows 10 和 Win32k.sys

Windows 10 设备最基本的窗口管理要求高度依赖于具体的设备类型。运行 Windows 的完整桌面计算机需要具备所有的窗口管理器能力，例如调整窗口大小、窗口所有者、子窗口等。而手机或小型平板电脑上运行的 Windows Mobile 10 并不需要如此多的功能，因为只有一个前台窗口，无法最小化或调整大小。物联网设备也是如此，这类设备甚至可能根本无须显示画面。

因此 Win32K.sys 的功能被拆分到多个内核模块中，而某些系统可能并不需要所有这些模块。由于代码的复杂度降低，这样的做法大幅减少了窗口管理器的攻击面，并移除了很多遗留代码，如下。

(1) 在手机（Windows Mobile 10）上，Win32k.sys 会加载 Win32kMin.sys 和 Win32kBase.sys。
(2) 在完整桌面计算机系统中，Win32k.sys 会加载 Win32kBase.sys 和 Win32kFull.sys。
（3）在某些物联网系统中，Win32k.sys 可能只需要加载 Win32kBase.sys。

应用程序需要调用标准的 USER 函数来创建用户界面上的控件，如窗口和按钮，并显示在屏幕上。窗口管理器会将这些请求传递给 GDI，GDI 会将其传递给图形设备驱动程序，并由图形设备驱动程序结合显示设备进行必要的调整。显示器驱动程序会与视频微端口驱动程序成对使用，借此为完整的视频显示提供支持。

GDI 提供了一组标准的二维函数，可供应用程序在不了解与图形设备有关的任何信息的前提下与其通信。GDI 函数位于应用程序和诸如显示器驱动程序与打印机驱动程序等图形设备之间，负责解释应用程序的图形输出请求，并将请求发送给图形显示器驱动程序。GDI 还为使用不同图形输出设备的应用程序提供了标准化的接口。借助这些接口，应用程序代码可与硬件设备及其驱动程序保持独立。GDI 还会针对设备的能力对消息进行裁剪，通常会将请求拆分为多个可管理的部件。例如，一些设备可以理解绘制椭圆的命令，一些设备则可能需要 GDI 将命令解释为“放置在某一坐标位置的一系列像素点”。有关图形和视频驱动程序架构的详细信息，请参阅 WDK 文档中“Display (Adapters and Monitors)”一章的“Design Guide”一节。

由于子系统的大部分内容（尤其是显示 I/O 功能）运行在内核模式下，因此只有少数 Windows 函数需要向 Windows 子系统进程发送进程和线程的创建与终止、DOS 设备盘符映射（例如通过 subst.exe 进行的映射）等消息。

一般来说，运行中的 Windows 应用程序不会产生太多（如果有的话）向 Windows 子系统进程进行的上下文切换，除非需要绘制新的鼠标指针位置、处理键盘输入，以及通过 CDD 渲染屏幕画面。

## 实验:控制台窗口宿主进程

在 Windows 子系统的最初设计中，子系统进程（Csrss.exe）负责管理控制台窗口和每个控制台应用程序（例如命令提示符 Cmd.exe）与 Csrss.exe 的通信。从 Windows 7 开始，系统中每个控制台窗口使用了一个单独的进程:控制台窗口宿主进程（Conhost.exe）。（多个控制台应用程序可共享同一个控制台窗口，例如从命令提示符启动另一个命令提示符时，默认情况下，第二个命令提示符将与第一个命令提示符共享同一个控制台窗口。）有关 Windows 7 控制台宿主进程的详细信息可参阅本书第 6 版的第 2 章。

在 Windows 8 和后续版本中，控制台的架构再次发生了变化。Conhost.exe 进程依然存在，但改为由控制台驱动程序（\Windows\System32\Drivers\ConDrv.sys）所产生的基于控制台的进程发起（而非像 Windows 7 那样由 Csrss.exe 发起）。这个进程可以通过控制台驱动程序（ConDrv.sys）与 Conhost.exe 通信，借此即可发送读取、写入、I/O 控制以及其他类型的 I/O 请求。在这一过程中，Conhost.exe 可视作服务器端，而使用控制台的进程可视作客户端。这一变化使得系统不再需要 Csrss.exe 即可接收键盘输入（作为原始输入线程的一部分），通过 Win32k.sys 将输入的内容发送给 Conhost.exe，随后使用 ALPC 将其发送给 Cmd.exe。而此时，命令行应用程序也可以通过读写 I/O 直接接收来自控制台驱动程序的输入，这样可以避免不必要的上下文切换。

下列 Process Explorer 屏幕截图（见图 2-7）显示了句柄 Conhost.exe 打开的、由名为 \Device\ConDrv 的 ConDrv.sys 暴露的设备对象。（有关设备名称和 I/O 的详细信息可参见第 6 章。）

![](images/page_75_image_2.webp)

<details>
<summary>text_image</summary>

Process Explorer - Systematics.exe [MIDDLEFAST(pavely)
File Options View Process Find Handle Users Help
Process PID CPU Private Bytes Working Set Integrity Description Compa
cmd.exe 9276 2,468 K 6,264 K High Windows Command Processor Microso
conhost.exe 18172 11,312 K 15,576 K High Console Window Host Microso
vmconnect.exe 16280 0.08 207,012 K 213,780 K High Virtual Machine Connection Microso
matsc.exe < >
Handle Type Name Object Address
Dx4 File Device\ConDrv D:\FFFFE000CD10BE10 F
Dx8 Directory KnownDile D:\FFFFC000C688D6D G
DxC Event
Dx10 Event D:\FFFFED000D478E6ED F
CPU Usage: 15.52% Commit Charge: 14.85% Processes: 139 Physical Usage: 27.69%
</details>

图 2-7 Process Explorer 屏幕截图

Conhost.exe 是控制台进程（本例中为 Cmd.exe）的子进程。Conhost 的创建可以由 Console 子系统映像的映像加载程序发起，或可在 GUI 子系统映像调用 AllocConsole Windows API 后按需发起。（当然，GUI 和 Console 在本质上是相同的，均为 Windows 子系统类型的不同变体。）Conhost.exe 实际起作用的部分是它所加载的一个 DLL（\Windows\System32\ConhostV2.dll），其中包含了与控制台驱动程序通信所需的大部分代码。

## 2.5.2 其他子系统

如前所述，Windows 最初可支持 POSIX 和 OS/2 子系统。由于新的 Windows 已不包含这些子系统，本书不做详细介绍。然而有关子系统的常规概念依然存在，如果未来有必要，也可以通过新的子系统对系统进行扩展。

## 1. Pico 提供程序和适用于 Linux 的 Windows 子系统

过去十多年来，传统子系统模型以足够的扩展性和能力为 POSIX 和 OS/2 提供了支持，然而该模型的两个技术局限使其难以适用于更广泛的非 Windows 二进制文件，只能用于一些非常具体的场景中。

（1）如前所述，有关子系统的信息是从可移植可执行（Portable Executable，PE）文件头提取的，这就需要将原始二进制文件的源代码重建为 Windows PE 可执行文件 (.exe)。这还需要将任何 POSIX 风格的依赖性和系统调用更改为 Windows 风格并导入 Psxdll.dll 库。
(2) 受限于 Win32 子系统 [该子系统有时候需要负责携带 (Piggyback)] 或 NT 内核所提供的功能, 子系统需要包装 (而非仿真) POSIX 应用程序所需的行为。这种做法有时会导致一些棘手的兼容性问题。

最后还要注意，顾名思义，POSIX 子系统（SUA）是针对十几年前在服务器市场占统治地位的 POSIX/UNIX 应用程序设计的，并非针对今天常见的真正 Linux 应用程序而设计。

为了解决这些问题, 我们需要用另一种方式来构建子系统, 这种方式应该无须对其他环境的系统调用以及传统 PE 映像的执行进行传统的用户模式包装。好在微软研究院发起的 Drawbridge 项目为新的子系统提供了必要基础, 使得我们可以通过 Pico 模型顺利实现新的子系统。

该模型定义了 Pico 提供程序这一概念。这是一种自定义的内核模式驱动程序，可通过 PsRegisterPicoProvider API 接收对专用内核接口的访问。这种专用接口的好处可从如下两方面来看。

（1）可以让提供程序创建 Pico 进程和线程，对执行上下文和片段进行定制，并将数据存储在相应的 EPROCESS 和 ETHREAD 结构中（有关这些结构的详细介绍请参阅第 3 章和第 4 章）。
(2) 每当此类进程或线程参与某些类型的系统活动, 如系统调用、异常、APC、页面错误、终止、上下文变化、挂起或恢复等时, 可以让提供程序获得一系列丰富的通知。

Windows 10(1607版)中包含了一个 Pico 提供程序: Lxss.sys 及与其配合的 Lxcore.sys。顾名思义，这实际上就是适用于 Linux 的 Windows 子系统（WSL）组件，这些驱动程序形成了所需的 Pico 提供程序接口。

由于 Pico 提供程序需要接收用户和内核模式之间几乎全部可能的转换（例如系统调用或异常），当一个或多个 Pico 进程在底层运行时，将获得一个可识别的地址空间，以及在地址空间内原生运行的代码。只要能以完全透明的方式处理所有这些转换，此时更底层的“真正”内核就已经不再重要。因此在 WSL Pico 提供程序下运行的 Pico 进程与常规 Windows 进程有很大差异（见第 3 章），例如不具备常规进程都需要加载的 Ntdll.dll，并且它们的内存中会包含类似 vDSO 的结构，这是一种仅用于 Linux/BSD 系统的特殊映像。

此外，如果要以透明的方式运行 Linux 进程，这些进程必须能在无须重新编译为 Windows PE 可执行文件的情况下执行。由于 Windows 内核不知道如何映射其他类型的映像，此类映像将无法由 Windows 进程使用 CreateProcess API 启动，并且这些进程本身也绝对不会调用此类 API（因为它们根本不知道自己是在 Windows 下运行的）。这种互操作性的支持是由 Pico 提供程序和运行在用户模式下的 LXSS 管理器服务提供的。前者用于实现与 LXSS 管理器通信所需的专用接口，后者用于实现专用启动器进程（日前为 Bash.exe）以及管理进程 Lxrun.exe 通信所用的 COM 接口。图 2-8 概括展示了组成 WSL 的组件。

![](images/page_76_image_8.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  Bash.exe["Bash.exe"] --> LXSS["LXSS管理器服务"]
  LXSS -->|"Linux实例\nPico进程"| /bin/bash["/bin/bash"]
  LXSS --> LXCore["LXCore/LXSS"]
  binBash["/bin/bash"] --> LXCore
  LXCore --> Execute["执行体和内核"]
```
</details>

图2-8 组成WSL的组件

为了对多种多样的 Linux 应用程序提供支持，我们需要考虑很多问题。与 Windows 内核本身类似，Linux 也有数百种系统调用。虽然 Pico 提供程序可以利用 Windows 的现有功能（其中很多功能是为了支持最初的 POSIX 子系统而开发的，例如对 fork()的支持），但某些情况下必须独自重新实现很多功能。例如，虽然同样使用 NTFS 存储实际的文件系统（而非使用 EXTFS），但 Pico 提供程序同样完整实现了 Linux 虚拟文件系统（Virtual File System，VFS），包括对 inodes、inotify()以及/sys、/dev 等其他类似 Linux 风格文件系统命名空间及其相应行为的支持。类似地，虽然 Pico 提供程序可以在网络方面使用 Windows Sockets for Kernel（WSK），但在实际的套接字行为方面依然进行了复杂的包装，借此支持 UNIX 域套接字、Linux NetLink 套接字以及标准的 Internet 套接字。

其他方面，现有 Windows 机制无法实现足够的兼容性，有时情况甚至比较微妙。例如 Windows 可以通过一个命名管道驱动程序（Npfs.sys）为传统管道 IPC 机制提供支持，然而这与为应用程序设置断点的 Linux 管道依然有些微妙差异。因此，这就需要为 Linux 应用程序重新实现管道，不能直接使用内核的 Npfs.sys 驱动程序。

在撰写本书时，该功能依然是测试版，后续可能还会出现其他改动，因此本书不详细介绍该子系统的内部细节。不过我们会在第3章从另一个角度介绍Pico进程。当该子系统更加完善并结束测试后，大家应该能在MSDN网站上看到官方文档，并通过稳定的API在Windows中与Linux进程交互。

## 2. Ntdll.dll

Ntdll.dll 是一个特殊的系统支持库，主要被子系统 DLL 和原生应用程序使用。（此处的“原生”是指未绑定至任何特定子系统的映像。）Ntdll.dll 包含以下两类函数。

(1) 可调用 Windows 执行体系统服务的系统服务调度存根 (dispatch stub)。
(2) 被子系统、子系统 DLL 以及其他原生映像使用的内部支持函数。

第一类函数提供了到 Windows 执行体系统服务的接口，可从用户模式下调用。此类函数超过 450 个，如 NtCreateFile、NtSetEvent 等。如前所述，这些函数的大部分功能可通过 Windows API 访问。（但少数功能也不尽然，只能被特定的操作系统内部组件使用。）

对于每个这样的函数，Ntdll.dll 提供了一个同名的入口点。函数内部的代码包含与特定处理器架构有关的指令，借此可转换至内核模式并调用系统服务调度程序（dispatcher）。(详情可参阅卷 2 第 8 章。) 在验证过某些参数后，系统服务调度程序会调用真正的内核模式系统服务，其中也包含了 Ntoskrnl.exe 内部的实际代码。下列实验可以帮助大家看到这些函数的内容。

## 实验:查看系统服务调度程序的代码

按照系统架构启动对应版本的 WinDbg（例如 64 位 Windows 需要使用 x64 版本）。随后打开 File 菜单并选择 Open Executable，浏览至 %SystemRoot% \System32，选择 Notepad.exe。

随后将启动记事本，调试器将在初始断点处中断。此时尚处于进程生命周期非常早期的阶段，我们可以执行 k（调用堆栈）命令看到这一点。随后可以看到几个以 Ldr 开头的函数，这代表映像加载程序。记事本的主函数尚未执行，意味着目前还看不到记事本的窗口。

在 Ntdll.dll 中的 NtCreateFile 内设置一个断点（调试器不区分大小写）。

```txt
bp ntdll!ntcreatefile
```

输入 g（转至）命令或按 F5 让记事本继续执行。调试器几乎会立即中断，并显示类似下面这样的结果（x64）。

```txt
Breakpoint 0 hit
ntdll!NtCreateFile:
00007ffa'9f4e5b10 4c8bd1          mov     r10,rcx
```

在这里可以看到名为 ZwCreateFile 的函数。ZwCreateFile 和 NtCreateFile 引用了用户模式下的同一个符号。随后输入 u（反汇编）命令查看前序指令。

```txt
00007ffa'9f4e5b10 4c8bd1          mov     r10,rcx
00007ffa'9f4e5b13 b855000000      mov     eax,55h
00007ffa'9f4e5b18 f604250803fe7f01 test    byte ptr [SharedUserData+0x308(00000000'7ffe0308)],1
00007ffa'9f4e5b20 7503            jne    ntdll!NtCreateFile+0x15(00007ffa'9f4e5b25)
00007ffa'9f4e5b22 0f05            syscall
00007ffa'9f4e5b24 c3              ret
00007ffa'9f4e5b25 cd2e             int   2Eh
00007ffa'9f4e5b27 c3             ret
```

EAX 寄存器设置了系统服务编号（本例中为 55 hex）。这是该操作系统（Windows 10 Pro x64）的系统服务编号。随后请注意 syscall 指令。正是该指令导致进程转换至内核模式，跳转至系统服务调度程序，并在那里使用该 EAX 选择了 NtCreateFile 执行体服务。另外还需要注意，Shared User Data（关于该结构的详情见第 4 章）的偏移量 0x308 处设置了一个检测标记（1）。如果设置该标记，执行过程将使用另一种路径并用 int 2Eh 指令代替。如果启用这种特殊的 Credential Guard VBS 功能（见第 7 章），计算机上就会设置该标记，因为虚拟机监控程序将能用比 Syscall 指令更高效的方式响应 int 指令，这种行为对 Credential Guard 更加有益。

这种机制（以及 syscall 和 int 行为）的详细介绍请参阅卷 2 第 8 章。目前大家也可以试着定位其他原生服务，例如 NtReadFile、NtWriteFile 和 NtClose。

2.4 节提到，IUM 应用程序还可以使用与 Ntdll.dll 类似的另一个二进制文件，其文件名为 IumDll.dll。这个二进制文件也包含系统调用，但其索引略有不同。如果系统启用 Credential Guard，只需在 WinDbg 中打开 File 菜单并选择 Open Crash Dump，随后选择 IumDll.dll 作为文件即可重现上述实验。不过在类似下列输出结果中需要注意，系统调用索引设置了高位字节，并未进行 SharedUserData 检查，此类系统调用将始终使用 syscall 指令，因此也叫作安全系统调用。

```csv
0:000> u iumd1!IumCrypto
iumdll!IumCrypto:
00000001'80001130 4c8bd1          mov     r10,rcx
00000001'80001133 b802000008      mov     eax,8000002h
00000001'80001138 0f05                  syscall
00000001'8000113a c3                   ret
```

Ntdll.dll 还包含很多支持函数，如映像加载程序（以 Ldr 开头的函数）、堆管理器以及 Windows 子系统进程通信函数（以 Csr 开头的函数）。Ntdll.dll 也包含常规的运行库例程（以 Rtl 开头的函数）、对用户模式调试的支持（以 DbgUi 开头的函数）、Windows 事件追踪（以 Etw 开头的函数），以及用户模式异步过程调用（Asynchronous Procedure Call，APC）调度程序和异常调度程序。（APC 将在第 6 章简要介绍，计划在卷 2 第 8 章详细介绍。）

最后，我们还可以在 Ntdll.dll 中找到 C 运行库（C Run-Time，CRT）例程的一个很小的子集，该子集仅包含字符串和标准库的一些例程（如 memcpy、strcpy、sprintf 等）。这些例程主要用于原生应用程序，下文将详细介绍。

## 3. 原生映像

一些映像（可执行文件）不属于任何子系统。换句话说，它们并不链接至一组子系统DLL，例如 Windows 子系统的 Kernel32.dll。相反它们只链接至 Ntdll.dll，这是横跨所有子系统的“最小公分母”。由于 Ntdll.dll 暴露的原生 API 大部分并未提供文档，此类映像通常只能由微软构建，例如会话管理器进程（Smss.exe，本章下文将详细介绍）。Smss.exe 是（由内核直接创建的）第一个用户模式进程，因此不能依赖 Windows 子系统，因为 Smss 启动时 Csrss.exe（Windows 子系统进程）尚未启动。实际上，Smss.exe 就是负责启动 Csrss.exe 的。另一个例子是偶尔会在系统启动时运行并检查磁盘的 Autochk 工具。由于该工具需要在引导过程相对早期的阶段运行（实际上是由 Smss.exe 启动的），因此也不能依赖任何子系统。

图 2-9 所示的是在 Dependency Walker 中查看 Smss.exe 的结果，可见它只依赖 Ntdll.dll。请注意子系统显示为 Native。

![](images/page_79_image_5.webp)

<details>
<summary>text_image</summary>

Dependency Walker - [smss.exe]
File Edit View Options Profile Window Help
SMSS.EXE
NTDLL.DLL
PI Ordinal ^ Hint Function Entry Point
E Ordinal | Hint Function^ Entrv Point
Module ^ File Time Stamp Link Time Stamp File Size Attr. Link Checksum Real Checksum CPU Subsystem Symbols Preferred Base Actut
NTDLL.DLL 19-02-2016 15:40 19-02-2016 11:28 1.855.800 A Qx001D0760 Qx001D0760 x64 Console CV,Unknown Qx0000000180000000 Unkn
SMSS.EXE 19-02-2016 19:47 19-02-2016 15:35 15:47 A Qx002450C Qx0024510C x64 Above CV,Unknown Qx000000140000000 Unkn
For Help, press F1
</details>

图 2-9 在 Dependency Walker 中查看 Smss.exe 的结果

## 2.5.3 执行体

Windows 执行体是 Ntoskrnl.exe 的上层。（其下层为内核。）执行体包含下列类型的函数。

可在用户模式下导出和调用的函数。这些函数叫作系统服务，可通过 Ntdll.dll 导出（例如上一个实验中的 NtCreateFile）。大部分此类服务均可通过 Windows API 或其他环境子系统的 API 访问。然而也有少数服务无法通过任何文档化的子系统函数访问，例如 ALPC 和多种查询函数（如 NtQueryInformationProcess），以及一些专用函数（如 NtCreatePagingFile 等）。
通过 DeviceIoControl 调用的设备驱动程序函数。这为从用户模式到内核模式调用设备驱动程序中的函数提供了通用接口，借此可调用与读/写操作无关的函数。例如，Sysinternals 开发的 Process Explorer 和 Process Monitor 工具所用的驱动程序正属此类，具体属于前文提到的控制台驱动程序（ConDrv.sys）。
只能从内核模式调用，并在 WDK 中导出且文档化的函数。这些函数包括多种支持例程，如 I/O 管理器（以 Io 开头）、常规执行体函数（Ex）等，主要适用于设备驱动程序的开发者。
可在内核模式下导出并调用，但未在 WDK 中文档化的函数。这些函数包括引导视频驱动程序调用的函数，以 Inbv 开头。
定义为全局符号但不可导出的函数。这些函数包括在 Ntoskrnl.exe 中内部调用的支持函数，例如以 Iop（内部 I/O 管理器支持函数）或 Mi（内部内存管理支持函

数）开头的函数。

■ 位于模块内部但未定义为全局符号的函数。这些函数为执行体和内核专用。执行体包含下列主要组件，每个组件都会在本书后续章节中详细介绍:

配置管理器。将在卷2第9章详细介绍，负责实现和管理系统注册表。

进程管理器。将在第 3 章和第 4 章详细介绍，用于创建和终止进程与线程。对进程和线程的底层支持是在 Windows 内核中实现的，执行体在底层对象的基础上额外增加了语义和功能。

安全引用监视器（Security Reference Monitor，SRM）。将在第7章详细介绍，用于强制在本地计算机上实施安全策略，进而保护操作系统资源，执行运行时对象保护和审核机制。

I/O 管理器。将在第 6 章详细介绍，用于实现与设备无关的 I/O，并负责将其分配给适当的设备驱动程序以便进一步处理。

即插即用（Plug and Play，PnP）管理器。将在第6章详细介绍，它决定了为支持特定设备所需的驱动程序，并负责加载这些驱动程序。同时该组件会在每个设备的枚举过程中获取设备对硬件资源的需求。根据每个设备的资源需求，PnP 管理器会分配所需的硬件资源，如 I/O 端口、IRQ、DMA 通道及内存位置。此外该组件还负责在设备有变化（如设备连接或移除）时，将事件通知发送给系统。

电源管理器。将在第6章详细介绍。电源管理器、处理器电源管理（PPM）以及电源管理框架（PoFx）会对电源事件进行协调，为设备驱动程序生成电源管理I/O通知。当系统空闲时，PPM可配置为将CPU置于睡眠状态进而降低能耗。每个设备电源消耗的变化可由设备驱动程序处理，但需要借助电源管理器和PoFx的协调。在一些类型的设备上，还需要由终端超时管理器来根据设备的使用情况和距离等因素管理物理显示设备的超时值。

Windows 驱动程序模型（WDM）。将在卷 2 第 9 章详细介绍，该组件属于 Windows Management Instrumentation（WMI）例程，这些例程使得设备驱动程序能够发送性能和配置信息，并接收来自用户模式 WMI 服务的命令。WMI 信息可在本地计算机上直接使用，或通过网络远程访问并使用。

内存管理器。将在第 5 章详细介绍，负责实现虚拟内存。这是一种内存管理方式，能够为每个进程提供超过可用物理内存总数的专用地址空间。内存管理器为缓存管理器提供了底层支持，并得到了将在第 5 章详细介绍的预读取器（prefetcher）和存储管理器提供的协助。

缓存管理器。将在卷2第14章中详细介绍，通过将最近引用过的磁盘数据驻留在主内存中可以实现快速访问，该组件有助于改善文件I/O操作的性能。为了进一步改善性能，该组件还会延迟磁盘写操作，将数据更新保留在内存中一段时间，随后统一发送至磁盘。下文将会介绍，这也是借助内存管理器对映射文件的支持实现的。

此外，执行体还包含 4 组主要的支持函数，上述执行体组件均会用到这些函数。这些支持函数中，有 1/3 在 WDK 中提供了相关文档，因为设备驱动程序也需要用到这些支持函数。这 4 类支持函数分别如下。

■ 对象管理器。其负责创建、管理和删除 Windows 执行体对象和抽象数据类型，可用于代表进程、线程以及多种同步对象的操作系统资源。对象管理器的详细介绍请参阅卷2第8章。

异步 LPC（ALPC）设施。将在卷 2 第 8 章详细介绍，此类支持函数可在同一台计算机上的客户端进程和服务器进程之间传递消息。此外 ALPC 还可用作远程过程调用（RPC）的本地传输，而 RPC 是指客户端和服务器进程跨越网络进行的符合业界标准的通信方式的一种 Windows 实现。
运行库函数。其包括字符串处理、算数操作、数据类型转换、安全结构处理等。
执行体支持例程。其包括系统内存分配（分页和非分页内存池）、互锁内存访问，以及其他特殊类型的同步机制，如执行体资源、快速互斥体（mutexes）和推锁。

执行体还包含多种其他基础架构例程，本书只简单介绍其中的一部分:

内核模式调试器库。借此可通过支持 KD 的调试器对内核进行调试。KD 是一种可通过诸如 USB、以太网、IEEE 1394 等不同传输机制实现的可移植协议，WinDbg 和 Kd.exe 调试器均实现了该协议。
用户模式调试框架。其负责将事件发送给用户模式的调试 API，借此让断点和单步跟踪可以正常生效，并负责更改线程执行上下文环境。
虚拟机监控程序库和 VBS 库。其为安全虚拟机环境提供内核支持，并在系统知道自己在客户端分区（虚拟环境）中运行的情况下，负责优化某些类型的代码。
勘误表管理器。其为非标准或不兼容的硬件设备提供变通的解决方案。
驱动程序验证程序。其为内核模式驱动程序和代码提供可选的完整性检查（见第6章）。
Windows 事件跟踪（ETW）。其为内核模式和用户模式系统组件在系统范围内的事件跟踪提供辅助例程。
Windows 诊断基础架构（Windows Diagnostic Infrastructure，WDI）。其为基于诊断场景的系统活动实现智能跟踪。
Windows 硬件错误架构（Windows Hardware Error Architecture，WHEA）支持例程。这些例程为硬件错误报告提供了通用框架。
文件系统运行库（File-System Runtime Library，FSRTL）。其为文件系统驱动程序提供了通用的支持例程。
内核填充码引擎（Kernel Shim Engine，KSE）。其提供了驱动程序兼容性填充码（shim）和额外的设备勘误支持。它将用到将在卷2第8章介绍的填充码基础架构和数据库中。

## 2.5.4 内核

内核由 Ntoskrnl.exe 中一系列用于提供基础机制的函数组成，例如被执行体使用的线程调度和同步服务，以及与底层硬件架构独立的支持（例如每种处理器架构均各异的中断和执行调度）。内核代码主要用 C 语言编写，不过对于需要使用特殊处理器指令和寄存器的任务，由于难以用 C 语言代码访问，因此继续使用了汇编代码。

与前文提到的各种执行体支持函数类似，很多内核函数均在 WDK 中提供了文档（搜索以 “Ke” 开头的函数即可找到），因为设备驱动程序的实现也需要它们。

## 1. 内核对象

内核提供了一种明确定义、可预知的操作系统底层原语和机制，可供执行体中的高层组件执行自己所需的操作。通过实现操作系统机制并避免策略决策，内核本身与执行体的其他部分实现了相互分离。几乎所有策略决策留给执行体负责，但线程调度和分发属于例外，依然由内核实现。

在内核之外，执行体会将线程和其他共享的资源看作对象。这些对象需要一些策略开销，例如通过对象句柄进行操作、通过安全检查进行保护，会在创建对象时扣除相应的资源配额。但内核通过实现一系列名为内核对象的更简单的对象而避免了这种开销，借此内核将能更好地控制集中处理和执行体对象创建过程中所需的支持。大部分执行体层面的对象都会封装一个或多个内核对象，并将它们由内核定义的属性结合在一起。

有一组名为控制对象的内核对象建立了控制各种操作系统函数所需的语义。这其中包括异步过程调用（APC）对象、延迟过程调用（Deferred Procedure Call，DPC）对象，以及I/O管理器使用的多种对象，如中断对象。

另一组名为分发器对象的内核对象所包含的同步能力可以改变或影响线程的调度。分发器对象包括内核线程、互斥体 [在内核语境下可称为突变体 (mutant)]、事件、内核事件对、信号量、定时器以及可等待的定时器。执行体会使用内核函数创建并维护内核对象实例，构建更复杂的对象并提供给用户模式。卷 2 第 8 章将详细介绍对象，本书第 3 和第 4 章将详细介绍进程和线程。

## 2. 内核处理器控制区和控制块

内核使用一种名为内核处理器控制区（Kernel Processor Control Region，KPCR）的数据结构存储与处理器有关的数据。KPCR 包含一些基本信息，如处理器的中断分发表（Interrupt Dispatch Table，IDT）、任务状态段（Task State Segment，TSS）以及全局描述符表（Global Descriptor Table，GDT）。KPCR 还包含中断控制器状态，这是与其他模块（例如 ACPI 驱动程序和 HAL）共享的。为了便于访问 KPCR，在 32 位 Windows 中，内核在 fs 寄存器中保留了指向 KPCR 的指针；在 64 位 Windows 中，该指针保存在 gs 寄存器中。

KPCR 还包含一种名为内核处理器控制块（Kernel Processor Control Block，KPRCB）的嵌入式数据结构。为了供第三方驱动程序和其他内部 Windows 内核组件使用，KPCR 是文档化的数据结构；而 KPRCB 是一种专供 Ntoskrnl.exe 中内核代码使用的私有结构，它包含下列内容。

■ 调度信息，如处理器上正在调度的当前线程、下一个执行线程，以及空闲线程。
处理器的分发器数据库，其中包含每个优先级的就绪队列。
■ DPC 队列。
CPU 供应商和标识符信息，如型号、步进、速度、特征位。
CPU 和 NUMA 拓扑，如节点信息、每个芯片的内核数、每个内核的逻辑处理器数等。
缓存大小。
时间计数信息，如 DPC 和中断时间。

KPRCB 还包含与处理器有关的所有统计信息，如 I/O 统计、缓存管理器统计（见卷 2

第 14 章）、DPC 统计以及内存管理器统计（见第 5 章）。

最后，KPRCB 有时也用于存储每颗处理器与缓存对齐的结构数据，这是为了进一步优化内存访问，尤其是 NUMA 系统中的内存访问。例如，非换页和换页的内存池快查表就存储在 KPRCB 中。

## 实验:观察 KPCR 和 KPRCB

我们可以使用调试器命令!pcr 和!prcbkernel 查看 KPCR 与 KPRCB 的内容。如果使用后者并且不指定标志，调试器默认将显示 CPU 0 的相关信息。此外我们可以在命令后面添加编号来指定要查看的 CPU，例如!prcb 2。前一个命令将始终显示当前处理器的相关信息，但在远程调试过程中也可以更改。如果进行本地调试，可以使用!pcr 扩展获取 KPCR 的地址，后跟 CPU 编号，并使用该地址替换@\$pcr。请勿使用!pcr 命令输出结果中的任何其他内容。该扩展显示的数据可能不准确，因此已经被弃用。下列示例展示了在 64 位 Windows 10 中运行 dt nt!\_KPCR @\$pcr 和!prcb 命令之后的输出结果。

```asm
lkd> dt nt!_KPCR @$pcr
+0x000 NtTib : _NT_TIB
+0x000 GdtBase : 0xffff802'a5f4bfb0 _KGDTENTRY64
+0x008 TssBase : 0xffff802'a5f4a000 _KTSS64
+0x010 UserRsp : 0x0000009b'1a47b2b8
+0x018 Self : 0xffff802'a280a000 _KPCR
+0x020 CurrentPrcb : 0xffff802'a280a180 _KPRCB
+0x028 LockArray : 0xffff802'a280a7f0 _KSPIN_LOCK_QUEUE
+0x030 Used_Self : 0x0000009b'1a200000 Void
+0x038 IdtBase : 0xffff802'a5f49000 _KIDTENTRY64
+0x040 Unused : [2] 0
+0x050 Irql : 0 ''
+0x051 SecondLevelCacheAssociativity : 0x10 ''
+0x052 ObsoleteNumber : 0 ''
+0x053 Fill0 : 0 ''
+0x054 Unused0 : [3] 0
+0x060 MajorVersion : 1
+0x062 MinorVersion : 1
+0x064 StallScaleFactor : 0x8a0
+0x068 Unused1 : [3] (null)
+0x080 KernelReserved : [15] 0
+0x0bc SecondLevelCacheSize : 0x400000
+0x0c0 HalReserved : [16] 0x839b6800
+0x100 Unused2 : 0
+0x108 KdVersionBlock : (null)
+0x110 Unused3 : (null)
+0x118 PcrAlign1 : [24] 0
+0x180 Prcb : _KPRCB
lkd> !prcb
PRCB for Processor 0 at fffff803c3b23180:
Current IRQL -- 0
Threads-- Current ffffe0020535a800 Next 00000000000000 Idle fffff803c3b99740
Processor Index 0 Number (0, 0) GroupSetMember 1
Interrupt Count -- 0010d637
Times -- Dpc  000000f4 Interrupt 00000119
Kernel 0000d952 User      0000425d
```

我们也可以使用 dt 命令直接转储\_KPRCB 数据结构，因为该调试器命令可以直接提供该结构的地址（上述输出结果中用粗体强调的内容）。举例来说，如果想知道系统启动过程中处理器的运行速度，可以通过下列命令查看输出结果中的 MHz 字段。

```txt
1kd> dt nt!_KPRCB fffff803c3b23180 MHz
    +0x5f4 MHz : 0x893
1kd> ? 0x893
Evaluate expression: 2195 = 00000000'00000893
```

对于本例中的这台计算机，系统启动过程中处理器的运行速度约为 2.2 GHz。

## 3. 硬件支持

内核的另一个重要工作是将执行体和设备驱动程序从 Windows 支持的不同硬件体系架构的差异中抽象或隔离出来。这项工作也包括处理各种功能（例如中断处理、异常分发和多处理器同步）之间的差异。

即便是这些与硬件有关的功能，在设计内核的过程中也应试图将尽可能多的代码实现共用。内核支持的一系列可移植接口，其语义在不同硬件体系架构上是完全相同的。实现这些可移植接口的大部分代码在不同硬件体系架构上也是等同的。

这些接口中有一部分在不同硬件体系架构上使用了不同的实现，或使用与特定体系架构有关的代码进行了部分实现。这种不依赖特定体系架构的接口可以在任何计算机上调用，并且无论在任何体系架构的硬件上运行，这些接口都具备相同语义。一些内核接口，例如卷2第8章将要介绍的自旋锁例程，实际上就是在下文将要介绍的HAL中实现的，因为即使在统一体系架构家族的系统中，它们的实现也会有所差异。

为了（在 32 位系统上）支持之前的 16 位 DOS 应用程序，内核还包含少量与 x86 接口有关的代码。这些 x86 接口不可移植，也无法在任何其他体系架构的计算机上调用，甚至不会出现在这些计算机上。例如，在一些老显卡上模拟某些实模式代码时，就需要使用支持调用 Virtual 8086 模式的 x86 代码。

内核中与体系架构有关的代码还有其他例子，例如提供转义缓冲区和 CPI 缓存支持的接口。由于缓存的实现方式各异，为了提供这样的支持，需要为不同体系架构使用不同代码。

上下文切换则是另一个例子。虽然从高层来看，可以使用相同算法进行线程选择和上下文切换（保存上一个线程的上下文，加载新线程的上下文并开始执行新线程），但不同处理器上的具体实现存在体系架构方面的差异。由于上下文是由处理器状态（寄存器等）描述的，因此保存什么以及加载什么主要取决于体系架构的差异。

## 2.5.5 硬件抽象层

正如本章开头处所述，Windows 设计过程中的一个关键要素在于，要能顺利移植到不同硬件平台上。随着 OneCore 策略的提出和不同形态设备的逐渐涌现，这一点比以往任何时候都重要。硬件抽象层（Hardware Abstraction Layer，HAL）是实现可移植性的关键。HAL 是一种可加载的内核模式模块（Hal.dll），为运行 Windows 的硬件平台提供了底层接口。它可以将诸如 I/O 接口、中断控制器、多处理器通信机制等与特定硬件有关的细节以及与特定体系架构和计算机有关的功能隐藏起来。

因此 Windows 内部组件和用户编写的设备驱动程序无须直接访问硬件，而是可以在需要与平台有关的信息时直接调用 HAL 例程，借此实现可移植性。因此，WDK 中介绍了很多 HAL 例程。如果需要进一步了解 HAL 以及设备驱动程序中的具体用法，可参阅 WDK 文档。

标准桌面安装的 Windows 环境包含多个 x86 HAL 列表（见表 2-4），而 Windows 可以在引导时检测并确定自己该使用哪个 HAL，从而避免像老版本 Windows 那样在不同类型系统中引导时遇到问题。

表 2-4 x86 HAL 列表

| HAL 文件名 | 支持的系统 |
| --- | --- |
| Halacpi.dll | 高级配置和电源接口(Advanced Configuration and Power Interface,ACPI)计算机,暗指只有一颗处理器且不支持 APIC 的计算机(只要上述两个条件任一个不满足,将使用下面列出的 HAL) |
| Halmacpi.dll | 支持 ACPI 的高级可编程中断控制器(Advanced Programmable Interrupt Controller,APIC)计算机,使用 APIC 也意味着可支持 SMP |

在 x64 和 ARM 计算机上只有一个名为 Hal.dll 的 HAL 映像，这是因为处理器需要同时具备对 ACPI 及 APIC 的支持，所以所有 x64 计算机都具备相同的主板配置。因此无须对不支持 ACPI 或使用标准 PIC 的计算机提供支持。类似地，ARM 系统都具备 ACPI 并使用中断控制器，这就类似于标准的 APIC。所以说一个 HAL 即可提供所需支持。

从另一个角度来看，虽然这样的中断控制器都是类似的，但并非完全相同。此外，某些 ARM 系统实际使用的计时器和内存/DMA 控制器也有所差异。

最后别忘了，物联网世界可能并不具备某些标准 PC 硬件（如 Intel DMA 控制器），因而需要支持不同类型的控制器，甚至对基于 PC 的系统也是如此。老版本 Windows 的应对措施是要求每个供应商为每种可能的平台组合提供一种定制的 HAL。然而这种做法已经不现实了，并会导致大量重复代码。现在的 Windows 可支持一种名为 HAL 扩展的模块，这是一种存储在磁盘上的补充 DLL，引导加载程序会在特定硬件需要时加载这些模块（通常会通过 ACPI 和基于注册表的配置来加载）。例如，桌面版 Windows 10 很可能就包含 HalExtPL080.dll 和 HalExtIntcLpioDMA.dll，后者主要用在某些低功耗的 Intel 平台上。

HAL 扩展的创建要与微软合作进行，所创建的文件必须由硬件供应商专有的一种特殊 HAL 扩展证书添加自定义签名。此外，由于有限的导入/导出表，以及未使用传统的 PE 映像机制，这类扩展可以使用和交互的 API 也极为有限。例如，在下列实验中，如果试图在 HAL 扩展上使用，将无法显示任何函数。

## 实验:查看 Ntoskrnl.exe 和 HAL 映像的依赖性

我们可以使用 Dependency Walker 工具（Depends.exe），通过检查导出和导入表的方式查看内核和 HAL 映像之间的关系。若要在 Dependency Walker 中检查映像，可打开 File 菜单，选择 Open，并选择目标映像文件。

例如，使用该工具查看 Ntoskrnl.exe 的依赖项时，可以看到类似图 2-10 所示的输出结果（目前可以暂时忽略由于 Dependency Walker 无法解析 API 集而产生的错误信息）。

由此可知，Ntoskrnl.exe 链接到了 HAL，而 HAL 又再次链接到 Ntoskrnl.exe（它们都要使用对方的函数）。Ntoskrnl.exe 还会链接到下列二进制文件。

(1) Pshed.dll。特定于平台的硬件错误驱动程序（Platform-Specific Hardware Error Driver, PSHED) 为底层平台的硬件错误报告能力提供了抽象。这是通过对操作系统隐藏平台的错误处理机制，并为 Windows 操作系统暴露一致的接口实现的。

（2）Bootvid.dll。x86 系统上的引导视频驱动程序（Bootvid），为系统启动过程中显示引导文字和引导徽标所需的 VGA 命令提供支持。
（3）Kdcom.dll。内核模式调试器协议（KD）通信库。
（4）Ci.dll。完整性库（有关代码完整性的详细介绍请参阅卷2第8章）。
（5）Msrpc.sys。适用于内核模式的微软远程过程调用（RPC）客户端驱动程序，可供内核

（及其他驱动程序）通过 RPC 与用户模式服务通信，或用于管理 MES 编码的资源。例如，内核会借此管理与用户模式即插即用服务往来的数据。

有关该工具所显示信息的详细介绍，请参阅 Dependency Walker 的帮助文件 (Depends.hlp)。

之前提到，建议大家暂时忽略 Dependency Walker 因无法解析 API 集而产生的错误信息，这是因为该工具的作者尚未对工具进行必要的更新以便提供所需处理机制。虽然我们会在 3.8 节介绍 API 集的具体实现，但取决于具体 SKU，我们始终可以使用 Dependency Walker 的输出结果来查看内核可能需要的其他依赖项，因为这些 API 集可能确实会指向真实模块。但是在处理 API 集时需要注意，它们是通过合约（contract），而非 DLL 或库的方式描述的。另外，你的计算机中可能不具备任意数量（甚至全部）的这些合约，是否具备主要取决于 SKU、平台以及供应商等因素的组合。

（1）Werkernel 合约。为内核中的 Windows 错误报告（Windows Error Reporting, WER）提供支持，如实时内核转储的创建。
(2) Tm 合约。代表内核事务管理器 (Kernel Transaction Manager, KTM), 将在卷 2 第 8 章详细介绍。
(3) Kcminitcfg 合约。负责特定平台可能需要的自定义初始注册表配置。
(4) Ksr 合约。负责处理内核软重启（Kernel Soft Reboot，KSR）以及为了支持该功能所需的某些内存范围的持久存储，常见于某些移动和物联网平台。
（5）Ksecurity 合约。包含了某些设备和 SKU 上、在用户模式下运行的 AppContainer 进程（即 Windows 应用）所需的额外策略。
(6) Ksigningpolicy 合约。包含用户模式代码完整性（User-Mode Code Integrity, UMCI）所需的额外策略，这可能是为了支持某些 SKU 中运行的非 AppContainer 进程，或用于在某些平台/SKU 上进一步配置 Device Guard 或 App Locker 安全功能。
(7) Ucode 合约。这是平台的微码更新库，可为（Intel 和 AMD）处理器的微码更新提供支持。
(8) Clfs 合约。公用日志文件系统驱动程序，（和其他一些东西一起）主要被事务注

![](images/page_86_image_20.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["NTOSKRNL.EXE"] --> B{"EXT-MS-WIN-NTOS-WERKERNEL-L1-1-0.DLL"}
  B --> C{"EXT-MS-WIN-NTOS-TM-L1-1-0.DLL"}
  C --> D["HAL.DLL"]
  D --> E["KDCOM.DLL"]
  D --> F["PSHED.DLL"]
  E --> G["PSHED.DLL"]
  F --> H["BOOTVID.DLL"]
  H --> I["KDCOM.DLL"]
  I --> J{"EXT-MS-WIN-NTOS-KCMINITCFG-L1-1-0.DLL"}
  J --> K{"EXT-MS-WIN-NTOS-KSR-L1-1-0.DLL"}
  K --> L{"EXT-MS-WIN-NTOS-KSECURITY-L1-1-1.DLL"}
  L --> M{"EXT-MS-WIN-NTOS-KSIGNINGPOLICY-L1-1-0.DLL"}
  M --> N{"EXT-MS-WIN-NTOS-UCODE-L1-1-0.DLL"}
  N --> O{"EXT-MS-WIN-FS-CLFS-L1-1-0.DLL"}
  O --> P{"EXT-MS-WIN-NTOS-IUM-L1-1-0.DLL"}
  P --> Q["CI.DLL"]
  Q --> R{"MSRPC.SYS"}
  R --> S{"EXT-MS-WIN-NTOS-CLIPSP-L1-1-0.DLL"}
```
</details>

图 2-10 输出结果

册表（Transactional Registry，TxR）所使用。有关 TxR 的详细信息请参阅卷 2 第 8 章。

(9) Ium 合约。这是系统中运行的 IUM Trustlet 所需的附加策略，可能是某些 SKU 所必需的，例如在 Datacenter Server 版的 Windows 中提供受防护的 VM。第 3 章将进一步详细介绍 Trustlet。

## 2.5.6 设备驱动程序

本书第 6 章将详细介绍设备驱动程序，本节会概括介绍驱动程序的类型，并介绍如何列出系统中已经安装并加载的驱动程序。

Windows 支持在内核模式和用户模式下运行的驱动程序，但本节只讨论内核驱动程序。“设备驱动程序”这个术语暗指了硬件设备，但还有其他类型的设备驱动程序是与硬件没有直接联系的（下文马上会提到）。本节将重点围绕能控制硬件设备的设备驱动程序进行介绍。

设备驱动程序是一种可加载的内核模式模块（其文件通常使用.sys 扩展），它在 I/O 管理器和相关硬件之间建立了接口。设备驱动程序在内核模式下，使用下列 3 种上下文之一来运行。

(1) 在发起 I/O 功能的用户线程上下文中（例如读取操作）。
(2) 在内核模式系统线程的上下文中 (例如即插即用管理器发起的请求)。
（3）作为中断的结果，不处于任何特定线程上下文中，而是处于当中断产生时的“当前”线程上下文中。

正如 2.5.5 节所述，Windows 的设备驱动程序并不直接操作硬件，而是会调用 HAL 中的函数与硬件进行交互。驱动程序通常使用 C 或 C++ 编写，因此正确使用 HAL 例程可以在 Windows 支持的不同 CPU 体系架构之间进行源代码级的移植，在同一体系架构族内则可实现二进制可移植。

设备驱动程序主要包含以下几种类型。

（1）硬件设备驱动程序。使用 HAL 操作硬件将输出写入物理设备或网络，或从中获取输入。硬件设备驱动程序包含很多类型，如总线驱动程序、人机接口驱动程序、大容量存储设备驱动程序等。
（2）文件系统驱动程序。是指接收面向文件 I/O 请求，并将其转换为面向特定设备 I/O 请求的 Windows 驱动程序。
(3) 文件系统筛选器驱动程序。包括执行磁盘镜像和加密、扫描查找病毒、拦截 I/O 请求，以及在将 I/O 传递至下一层之前执行附加处理操作（或在某些情况下拒绝操作）的驱动程序。
（4）网络重定向和服务器。这种文件系统驱动程序分别负责将文件系统 I/O 请求传递至网络上的其他计算机，或接收其他计算机通过网络传递来的请求。
（5）协议驱动程序。负责实现网络协议，例如 TCP/IP、NetBEUI 和 IPX/SPX。
（6）内核流式筛选器驱动程序。此类驱动程序会连接在一起对数据流进行信号处理，例如录制或播放音视频。
(7) 软件驱动程序。这种内核模块将代表某些用户模式进程执行只能在内核模式下执行的操作。很多 Sysinternals 工具（例如 Process Explorer 和 Process Monitor）会使用驱动程序获取无法通过用户模式 API 获得的信息，或执行用户模式下无法执行的操作。

## 1. Windows 驱动程序模型

最初的驱动程序模型是在第一版 NT 系统（3.1 版）中创建的，由于即插即用（PnP）的概念在当时尚不可用，因此该模型并不支持即插即用。这一情况一直持续到 Windows 2000 的发布（面向消费者的 Windows 则是从 Windows 95/98 开始支持即插即用）。

Windows 2000 增加了对 PnP 和电源选项的支持，并通过名为 Windows 驱动程序模型（Windows Driver Model, WDM）的技术对 Windows NT 驱动程序模型进行了扩展。Windows 2000 及后续版本可以运行老版本的 Windows NT 4 驱动，但因为这些驱动不支持 PnP 和电源选项，所以运行这些驱动程序的系统的能力在这两方面会受到限制。

最初的 WDM 提供了一种通用驱动程序模型，该模型曾（差不多全面）实现了 Windows 2000/XP 和 Windows 98/ME 之间的源代码兼容。这是为了简化硬件设备的驱动程序开发工作，借此只需一套代码即可，而不需要分别准备两套代码。Windows 98/ME 中的 WDM 是通过模拟方式实现的，当这些操作系统逐渐停用后，WDM 被保留了下来，并成了为 Windows 2000 和后续版本系统编写硬件驱动程序的基本模型。

从 WDM 的角度来看，驱动程序可分为 3 种类型。

(1) 总线驱动程序。总线驱动程序服务于总线控制器、适配器、桥接器或任何具备子设备的设备。总线驱动程序是必需的, 通常由微软提供。系统中的每类总线 (如 PCI、PCMCIA 和 USB) 都有一个总线驱动程序。第三方厂商可以编写总线驱动程序, 为 VMEbus、Multibus 以及 Futurebus 等新的总线类型提供支持。
(2) 功能驱动程序。功能驱动程序是最主要的设备驱动程序, 为相应设备提供了可操作的接口。除非设备以原始方式 (RAW) 运行 (这是指一种特殊实现: I/O 由总线驱动程序和总线筛选器驱动程序一起完成, 例如 SCSI 直通), 否则这也是必需的驱动程序。按照定义, 功能驱动程序是最了解具体设备的驱动程序, 通常也是唯一能访问与设备有关的寄存器的驱动程序。
(3) 筛选器驱动程序。筛选器驱动程序可用于为设备或现有驱动程序增加额外功能,或修改来自其他驱动程序的 I/O 请求或响应。它通常可用于修复无法正确提供硬件资源需求信息的硬件设备。筛选器驱动程序是可选的,并且能够以任意数量存在于功能驱动程序之上或之下,或存在于总线驱动程序之上。筛选器驱动程序通常由系统原始设备制造商(Original Equipment Manufacturer, OEM)或独立硬件供应商(Independent Hardware Vendor, IHV)提供。

在 WDM 驱动程序环境中，无法由单一驱动程序控制某个设备的方方面面。总线驱动程序负责向 PnP 管理器报告总线上连接的设备，功能驱动程序则负责操作设备。

大部分情况下，较低层的筛选器驱动程序可修改设备硬件的行为。举例来说，如果设备向总线驱动程序报告自己需要 4 个 I/O 端口，但实际上它需要 16 个 I/O 端口，此时就可以用与该设备相关的较低层功能筛选器驱动程序拦截总线驱动程序向 PnP 管理器报告的硬件资源列表，并更新所需 I/O 端口的数量。

较高层的筛选器驱动程序通常可以为设备提供增值功能，例如针对磁盘的较高层设备筛选器驱动程序可以强制进行额外的安全检查。

对中断的处理将在卷 2 第 8 章详细介绍。有关设备驱动程序的狭义上下文将在第 6 章介绍。有关 I/O 管理器、WDM、即插即用以及电源管理的进一步介绍也请参阅第 6 章。

## 2. Windows 驱动程序基础

Windows 驱动程序基础（Windows Driver Foundation，WDF）提供了内核模式驱动程序框架（Kernel-Mode Driver Framework，KMDF）和用户模式驱动程序框架（User-Mode Driver Framework，UMDF）。这两种框架简化了 Windows 驱动程序的开发工作。开发者可以使用 KMDF 为 Windows 2000 SP4 和后续版本编写驱动程序，而 UMDF 可支持 Windows XP 以及后续版本。

KMDF 提供了一种更简化的 WDM 接口，并在不改动底层总线/功能/筛选器模型的前提下隐藏了驱动开发过程中的复杂性。KMDF 驱动程序能够响应自己可以注册的事件，并调用 KMDF 库来执行非自己所管理设备特定的各种工作，例如常规的电源管理和同步。（以前每个驱动程序必须自行完成这些工作。）某些情况下，单一的 KMDF 函数调用即可取代原本需要用超过 200 行 WDM 代码实现的操作。

UMDF 使得某些类型的设备（大部分为 USB 设备或其他高延迟协议总线，例如视频摄像头、MP3 播放器、手机、打印机等）能够实现用户模式的驱动。从本质上来看，UMDF 会将每个用户模式的驱动程序作为用户模式的服务来运行，并使用 ALPC 与内核模式下运行的包装（wrapper）驱动程序通信，借此实现对硬件的实际访问。如果 UMDF 驱动程序崩溃，进程会“死掉”并且通常会重新启动。这样就不会导致系统变得不稳定，唯一的代价仅仅是在服务宿主重新启动驱动程序的过程中，这个设备暂时不可用而已。

UMDF 有两个主要版本:1.x 版适用于支持 UMDF 的所有操作系统版本，而最新的 1.11 版仅适用于 Windows 10。该版本使用 C++ 和 COM 编写驱动程序，这为用户模式驱动程序的开发者提供了巨大的便利，但也导致 UMDF 与 KMDF 有所差异。Windows 8.1 引入的 UMDF 2.0 版沿用了与 KMDF 相同的对象模型，因此从编程模型的角度来看，这两个框架非常类似。后来，微软已将 WDF 开源。

## 3. 通用 Windows 驱动程序

从 Windows 10 开始，可以借助通用 Windows 驱动程序（Universal Windows Driver, UWD），使用 Windows 10 通用内核提供的共享 API 和设备驱动程序接口（Device Driver Interface, DDI）实现驱动程序的“一次编写，处处执行”。这类驱动程序可以面向特定 CPU 体系架构（如 x86、x64、ARM）实现二进制兼容，可用于包括物联网设备、手机、HoloLens、Xbox One、笔记本电脑和台式机等在内的不同形态的设备。通用 Windows 驱动程序可以使用 KMDF、UMDF 2.x 或 WDM 作为自己的驱动程序模型。

## 实验:查看已安装的设备驱动程序

我们可以使用系统信息工具（Msinfo32.exe）查看已安装的设备驱动程序。若要启动该工具，请打开 Start 菜单，输入 Msinfo32 并运行。随后在 System Summary 下展开 Software Environment，并打开 System Drivers。图 2-11 展示了一个已安装驱动程序列表的范例。

![](images/page_90_image_2.webp)

<details>
<summary>text_image</summary>

System Information
File Edit View Help
System Summary
Hardware Resources
Components
Software Environment
Environment Variable
Print Jobs
Network Connections
Running Tasks
Loaded Modules
Services
Program Groups
Startup Programs
OLE Registration
Windows Error Repo
Name Description File Type Started Start Mode State
1394ohci 1394 OHCI Compliant Host Co... c:\windows\s... Kernel Driver No Manual Stopped
3ware 3ware c:\windows\s... Kernel Driver No Manual Stopped
acpi Microsoft ACPI Driver c:\windows\s... Kernel Driver Yes Boot Running
acpiex Microsoft ACPIEx Driver c:\windows\s... Kernel Driver Yes Boot Running
acpipagr ACPI Processor Aggregator Dr... c:\windows\s... Kernel Driver No Manual Stopped
acpipmi ACPI Power Meter Driver c:\windows\s... Kernel Driver No Manual Stopped
acpitime ACPI Wake Alarm Driver c:\windows\s... Kernel Driver No Manual Stopped
adp80xx ADP80XX c:\windows\s... Kernel Driver No Manual Stopped
afd Ancillary Function Driver for Wi... c:\windows\s... Kernel Driver Yes System Running
agp440 Intel AGP Bus Filter c:\windows\s... Kernel Driver No Manual Stopped
ahcache Application Compatibility Cache c:\windows\s... Kernel Driver Yes System Running
amdk8 AMD KB Processor Driver c:\windows\s... Kernel Driver No Manual Stopped
amdkmdag amdkmdag c:\windows\s... Kernel Driver Yes Manual Running
amdkmdap amdkmdap c:\windows\s... Kernel Driver Yes Manual Running
amdkmpfd AMD PCI Root Bus Lower Filter c:\windows\s... Kernel Driver Yes Boot Running
amdppm AMD Processor Driver c:\windows\s... Kernel Driver No Manual Stopped
amdsata armdsata c:\windows\s... Kernel Driver No Manual Stopped
amdsbs amdsbs c:\windows\s... Kernel Driver No Manual Stopped
amdxata amdxata c:\windows\s... Kernel Driver No Manual Stopped
apfiltrservice Alps Touch Pad Filter Driver fo... c:\windows\s... Kernel Driver Yes Manual Running
appid AppID Driver c:\windows\s... Kernel Driver Yes Manual Running
arcsas Adaptec SAS/SATA-II RAID Stor... c:\windows\s... Kernel Driver No Manual Stopped
Find what:
Search selected category only Search category names only
</details>

图 2-11 一个已安装驱动程序列表的范例

该窗口列出了注册表中定义的设备驱动程序，以及其类型和状态（正在运行或已停止）。设备驱动程序和 Windows 服务进程也是在注册表的同一个位置 HKLM\SYSTEM\CurrentControlSet\Services 下定义的，不过其类型代码有所差异，例如 Type 1 代表内核模式的设备驱动程序。有关注册表中存储的设备驱动程序信息完整列表，请参阅卷 2 第 9 章。

也可以在 Process Explorer 中选择 System 进程并打开 DLL 视图，这样也可以列出当前加载的设备驱动程序。图 2-12 所示的就是这样的一个输出范例。（如果希望看到更多列信息，可以右击列头，选择 Select Columns，随后即可看到模块的 DLL 选项卡下可以显示的所有列。）

![](images/page_90_image_6.webp)

<details>
<summary>text_image</summary>

Process
System Idle Process
PID	CPU	Private Bytes	Working Set	Integrity	Description	Company Name	Window Title
0	87.93	0 K	4 K
Interrupts
Name	Description	Base厘Size	Company Name	Path
ACPL.sys	ACPI Driver for NT	0xFFFF80109610000	0x0	0x80000	Microsoft Corporation	C:\WINDOWS\System32\drivers\ACPL.sys
acpiex.sys	ACPIEx Driver	0xFFFF80109A3C0000	0x0	0x23000	Microsoft Corporation	C:\WINDOWS\System32\drivers\acpiex.sys
aid.sys	Ancillary Function Driver for WinSock	0xFFFF8010C4C0000	0x0	0x82000	Microsoft Corporation	C:\WINDOWS\system32\drivers\aid.sys
ahcache.sys.Application Compatibility Cache	0xFFFF8010C71C0000	0x0	0x3C0000	Microsoft Corporation	C:\WINDOWS\system32\DRIVERS\sahcache
amdkmpId.sys	AID PCI Root Bus Lower Filter	0xFFFF8010A9E0000	0x0	0x13000	Advanced Micro Devices...	C:\WINDOWS\system32\drivers\amdkmpId...
Apfltr.sys	 Alps Touch Pad Driver	0xFFFF801102B0C000	0x0	0x5C0000	Alps Electric Co., Ltd.	C:\WINDOWS\system32\DRIVERS\Apfltr.sy
appid.sys	AppID Driver	0xFFFF801104D0C000	0x0	0x27000	Microsoft Corporation	C:\WINDOWS\system32\drivers\appid.sys
AbhdVTE.sys	AID High Definition Audio Function Driver	0xFFFF8010DC6C0000	0x0	0x1E000	Advanced Micro Devices	C:\WINDOWS\system32\drivers\AbhdVTE.sys
atikmdeg.sys(ATI Radeon Kernel Mode Driver	0xFFFF8D1DE85C0C00₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀₀
atakmpag.sys	AID multi-vendor Minipot Driver	0xFFFF8D1CA2C0C000	0x0	0xA8C000	Advanced Micro Devices...	C:\WINDOWS\system32\DRIVERS\vakmpag
BasicDisplay.sys	Microsoft Basic Display Driver	0xFFFF8D1C3C0C0C0C0C0C0C0C0C0C0C0C0C0C0C0C0C0C0C
BasicRender.sys	Microsoft Basic Render Driver	0xFFFF8D1CECQCQQQ
BATTC.SYS	Battery Class Driver	0xFFFF8D1C4CQQQQQ
Beep.SYS	BEEP Driver	0xFFFF8D1CCQQQQQ
BOOTVID.dll	VGA Boot Driver	0xFFFF8D196CQQQQQ
bowser.sys_NT Lan Manager Datagram Receiver Driver	0xFFFF8D11DB1CQQQQ
bridge.sys	MAC Bridge Driver	0xFFFF8D1BC1CQQQQ	0x0	0x24000	Microsoft Corporation	C:\WINDOWS\System32\drivers\bridge.sys
cdd.dll	Canonical Display Driver	0xFFFF96192S2CQQQQ	0x0	0x3CQQQQ	Microsoft Corporation	C:\WINDOWS\System32\ddd.dll
cdrom.sys	SCSI CD-ROM Driver	0xFFFF8D1BDCQQQQ	0x0	0x31CQQQ	Microsoft Corporation	C:\WINDOWS\System32\drivers\cdrom.sys
CEA.sys	Event Aggregation Kernel Mode Library	0xFFFF8D19DQQQQQQ	0x0	0x19CQQQ	Microsoft Corporation	C:\WINDOWS\system32\drivers\CEA.sys
CI.dll	Code Integrity Module	0xFFFF8D196FQQQQQ	0x0	0x99CQQQ	Microsoft Corporation	C:\WINDOWS\system32\CI.dll
CLASSPNP.SYS	SCSI Class System DII	0xFFFF8D1QA6CQQQQ	0x0	0x6CQQQ	Microsoft Corporation	C:\WINDOWS\System32\drivers\CLASSPNF
CPU Usage: 12.07% Commit Charge: 20.01% Processes: 154 Physical Usage: 36.76%
</details>

图 2-12 一个输出范例

## 实验:了解尚未文档化的接口

查看关键系统映像（例如 Ntoskrnl.exe、Hal.dll 或 Ntdll.dll）的导出符号或全局符号名称往往可以带给我们一些启发，借此可以大致了解 Windows 能做的事情，以及目前已经被文档化并能获得支持的东西。当然，仅仅知道这些函数的名称并不意味着我们可以或应当调用它们，毕竟这些接口尚未文档化，后续可能会有变化。建议大家查看这些函数只是为了更清楚地了解 Windows 是如何执行这些内部功能的，而不是为了让大家绕过那些已经正式支持的接口。

例如，查看 Ntdll.dll 的函数列表可以帮助我们了解 Windows 为用户模式子系统 DLL 提供的所有系统服务，以及每个子系统暴露的子集。虽然其中很多函数会清晰地映射至已经文档化并获得支持的 Windows 函数，但也有些函数并未通过 Windows API 暴露出来。

相反，查看 Windows 子系统 DLL（例如 Kernel32.dll 或 Advapi32.dll）的导入表，以及它们调用了 Ntdll.dll 中的哪些函数，也可以获得一些有趣的结果。

另一个比较有趣并且值得在转储后查看的映像是 Ntoskrnl.exe。虽然内核模式设备驱动程序的很多导出例程均已在 WDK 中有记录，但也有很多例程尚未文档化。Ntoskrnl.exe 和 HAL 的导入表也比较有意思，值得一看。该导入表显示了 HAL 使用了 Ntoskrnl.exe 中的哪些函数，以及 Ntoskrnl.exe 使用了 HAL 中的哪些函数。

表 2-5 列出了执行体组件常用的大部分函数的名称前缀。这些主要的执行体组件也会使用前缀的变体来标记内部函数，例如前缀的第一个字母后跟 i（代表内部，Internal），或者完整前缀后跟一个字母 p（代表私有，Private）。例如，Ki 代表内核的内部函数，Psp 代表内部进程支持函数。

表 2-5 常用名称前缀

| 前缀 | 组件 |
| --- | --- |
| Alpc | 高级本地过程调用(Advanced local procedure call) |
| Cc | 公用缓存(Common cache) |
| Cm | 配置管理器(Configuration manager) |
| Dbg | 内核调试支持(kernel debug support) |
| Dbgk | 用户模式调试框架(debugging framework for user mode) |
| Em | 勘误管理器(errata manager) |
| Etw | Windows事件跟踪(Event tracing for windows) |
| Ex | 执行体支持例程(Executive support routine) |
| FsRtl | 文件系统运行库(File system Runtime library) |
| Hv | 配置单元库(Hive library) |
| Hvl | 虚拟机监控程序库(Hypervisor library) |
| Io | I/O管理器(I/O manager) |
| Kd | 内核模式调试器(Kernel debugger) |
| Ke | 内核(kernel) |
| Kse | 内核填充码引擎(Kernel shim engine) |
| Lsa | 本地安全机构(Local security authority) |
| Mm | 内存管理器(Memory manager) |

<table><tr><td colspan="2">续表</td></tr><tr><td>前缀</td><td>组件</td></tr><tr><td>Nt</td><td>NT系统服务(NT system service,可在用户模式下通过系统调用访问)</td></tr><tr><td>Ob</td><td>对象管理器(Object manager)</td></tr><tr><td>Pf</td><td>预读取器(Prefetcher)</td></tr><tr><td>Po</td><td>电源管理器(Power manager)</td></tr><tr><td>PoFx</td><td>电源框架(Power Framework)</td></tr><tr><td>Pp</td><td>PnP 管理器(PnP manager)</td></tr><tr><td>Ppm</td><td>处理器电源管理器(Processor power manager)</td></tr><tr><td>Ps</td><td>进程支持(Process support)</td></tr><tr><td>Rtl</td><td>运行时库(Run-time library)</td></tr><tr><td>Se</td><td>安全引用监视器(Security reference monitor)</td></tr><tr><td>Sm</td><td>存储管理器(Store manager)</td></tr><tr><td>Tm</td><td>事务管理器(Transaction manager)</td></tr><tr><td>Ttm</td><td>终端超时管理器(Terminal timeout manager)</td></tr><tr><td>Vf</td><td>驱动程序验证器(Driver Verifier)</td></tr><tr><td>Vsl</td><td>虚拟安全模式库(Virtual secure mode library)</td></tr><tr><td>Wdi</td><td>Windows 诊断基础架构(Windows diagnostic infrastructure)</td></tr><tr><td>Wfp</td><td>Windows 指纹(Windows finger print)</td></tr><tr><td>Whea</td><td>Windows 硬件错误架构(Windows hardware error architecture)</td></tr><tr><td>Wmi</td><td>Windows management instrumentation</td></tr><tr><td>Zw</td><td>(以Nt开头的)系统服务入口点镜像,可将之前的访问模式设置为内核模式,借此省略参数验证,因为Nt系统服务仅在访问模式为用户模式时需要验证参数</td></tr><tr><td colspan="2">如果了解 Windows 系统例程的命名规范,就可以很轻松地解析这些导出函数的名称。一般来说,命名采用了如下格式。&lt;Prefix&gt;&lt;Operation&gt;&lt;Object&gt;按照这种格式来看,“前缀”是导出例程的内部组件,“操作”可以告知要对对象或资源做些什么,“对象”表明了操作的目标。例如,ExAllocatePoolWithTag 是一种执行体支持例程,可从换页或非换页内存池中分配内存,KeInitializeThread 则是分配并设置内核线程对象的例程。</td></tr></table>

## 2.5.7 系统进程

每个 Windows 10 系统都会包含下列系统进程。其中一个进程（Idle）严格来说并不是进程，另 3 个进程（System、Secure System 和 Memory Compression）也不算是完整的进程，因为它们并未运行用户模式的可执行文件。此类进程也叫作最小进程（minimal process），将在第 3 章详细介绍。

Idle 进程为每颗 CPU 包含一个线程，用于占用闲置的 CPU 时间。
System 进程包含大部分内核模式系统线程和句柄。
■ Secure System 进程包含 VTL 1 下安全内核（如果运行的话）的地址空间。

■ Memory Compression 进程包含用户模式进程压缩后的工作集，详见第 5 章。
■ 会话管理器（Smss.exe）。
■ Windows 子系统（Csrss.exe）。
■ 会话 0 初始化（Wininit.exe）。
Logon 进程（Winlogon.exe）。
■ 服务控制管理器（Services.exe）及其创建的子服务进程，例如系统提供的常规服务宿主进程（Svchost.exe）。
■ 本地安全认证服务（Lsass.exe），以及启用 Credential Guard 后隔离的本地安全认证服务器（Lsaiso.exe）。

要理解这些进程的关系，你可以查看进程树，即进程之间的父子关系。查看哪个进程创建了其他进程，有助于了解每个进程的来源。图 2-13 展示了 Process Monitor 引导追踪获得的进程树。若要进行引导追踪，可打开 Process Monitor 的 Options 菜单，选择 Enable Boot Logging；随后重新启动系统，再次运行 Process Monitor 并打开 Tools 菜单，然后选择 Process Tree 或按快捷键 Ctrl+T。使用 Process Monitor 可以查看已经退出的进程，这类进程的图标会暗淡显示。

![](images/page_93_image_11.webp)

<details>
<summary>text_image</summary>

Process Tree
Only show processes still running at end of current trace
Timelines cover displayed events only
Process
Description
System
Windows Session ... C:\windows\Syste...
Auto Check Utility C:\windows\syste...
Windows Session ... C:\windows\Syste...
Client Server Runt... C:\windows\syste...
Windows Start-Up ... C:\windows\syste...
Services and Cont... C:\windows\syste...
Local Security Aut... C:\windows\syste...
Windows Session ... C:\windows\Syste...
Client Server Runt... C:\windows\syste...
Windows Logon A... C:\windows\syste...
Desktop Window ... C:\windows\syste...
Windows Logon ... C:\windows\syste...
Windows Session ... C:\windows\Syste...
Client Server Runt... C:\windows\syste...
Windows Logon A... C:\windows\syste...
Windows Logon ... C:\windows\syste...
Desktop Window ... C:\windows\syste...
Usernit Logon Ap... C:\windows\syste...
Windows Explorer C:\windows\Explp...
Microsoft OneDrive C:\Users\Administ...
Procmon.exe (5820)
Description:
Company:
Path: Idle
Command:
User:
PID: 0 Started: 09-Mar-16 11:38:11
Go To Event Include Process Include Subtree Close
</details>

图 2-13 初始系统进程树

下文将介绍图 2-13 中显示的关键系统进程。不过下文只会简要介绍进程的启动顺序，卷 2 第 11 章将详细介绍 Windows 引导和启动的完整过程与步骤。

## 1. System Idle 进程

图 2-13 中列出的第一个进程是 Idle 进程。稍后第 3 章会介绍，进程可以通过映像文件名加以标识。然而 Idle 进程（以及 System、Secure System 和 Memory Compression 进程）并没有运行真正的用户模式映像，也就是说，\Windows 目录下并不存在 “System Idle Process.exe”文件。此外因为实现上的细节，不同工具中对这个进程的名称的显示也可能各异。Idle 进程负责占用 CPU 的闲置时间，因此该“进程”中的“线程”数量等同于系统中逻辑处理器的数量。表 2-6 列出了 Idle 进程（进程 ID 为 0）的几个名称。第 3 章还将详细介绍 Idle 进程。

表 2-6 ID 为 0 的进程在不同工具中显示的名称

| 工具 | ID为0的进程的名称 |
| --- | --- |
| 任务管理器 | System Idle process |
| Process Status (Pstat.exe) | Idle process |
| Process Explorer (Procexp.exe) | System Idle process |
| Task List (Tasklist.exe) | System Idle process |
| Tlist (Tlist.exe) | System process |

再来看看系统线程，以及运行了真正映像文件的每个系统进程的实际用途。

## 2. System 进程和 System 线程

System 进程（进程 ID 为 4）是一类仅运行在内核模式下的特殊线程的主体，这种特殊线程也叫作内核模式系统线程。系统线程具备普通用户线程所拥有的所有属性和上下文，例如硬件上下文、优先级等，但与普通用户模式线程的不同之处在于，它只能在内核模式下运行，进而执行系统空间内加载的代码。这些代码可能来自 Ntoskrnl.exe 或其他已加载的设备驱动程序。此外，系统线程不具备用户进程地址空间，因此任何动态存储都必须从操作系统内存堆（例如换页或非换页内存池）中分配。

![](images/page_94_image_8.webp)

注意 唯有在 Windows 10 版本 1511 中, 任务管理器会调用 System 和 Compressed Memory 这两个系统进程。这是因为 Windows 10 中的一项新功能可以对内存进行压缩, 以便在内存中存储更多进程信息而无须将其分页至磁盘上。本书第 5 章将详细介绍这种机制。此处只需要注意, 无论各种工具中显示为什么名称, “系统进程” 这个术语都代表 System 这个进程。Windows 10 版本 1607 和 Windows Server 2016 恢复了用 System 进程称呼 “系统进程”, 这是因为它们开始用一个名为 Memory Compression 的进程来压缩内存。详细信息可参阅本书第 5 章。

系统线程是由 PsCreateSystemThread 或 IoCreateSystemThread 函数创建的，这两个函数都在 WDK 中有相关文档。这些线程只能从内核模式调用。Windows 以及各种设备驱动程序会在系统初始化过程中创建系统线程，借此执行需要线程上下文的操作，例如发起和等待 I/O 或其他对象、查询设备。例如，内存管理器会使用系统线程实现诸如将脏页面写入页面文件或映射文件中，将进程换进/换出内存等操作；内核会创建一个名为平衡集管理器（balance set manager）的系统线程，该线程每秒被唤醒一次，从而有可能发起各种与调度和内存管理有关的事件；缓存管理器也会使用系统线程实现预读取（read-ahead）和滞后写入（write-behind）的 I/O；文件服务器设备驱动程序（Srv2.sys）会使用系统线程响应网络 I/O 请求，并将共享磁盘分区中的文件数据传输至网络；甚至软盘驱动器也会使用系统线程查询软驱设备。（这样可以提高查询效率，因为由中断驱动的软盘驱动器会消耗大量系统资源。）有关特定系统线程的详细信息请参阅相应组件的介绍章节。

默认情况下，系统线程是属于 System 进程的，但设备驱动程序可以在任何进程中创建系统线程。例如，Windows 子系统设备驱动程序（Win32k.sys）可以在 Windows 子系统进程（Csrss.exe）的规范显式驱动程序（Cdd.dll）中创建一个系统线程，这样就可以轻松访问该进程在用户模式地址空间中的数据。

在进行排错或系统分析时, 将每个系统线程的执行过程映射回驱动程序甚至包含相关代码的例程会非常有用。例如, 在高负荷的文件服务器上, System 进程很可能会消耗大量 CPU 时间。但如果仅知道当 System 进程正在运行时, “某些系统线程” 正在运行, 这还不足以确定到底有哪些设备驱动程序或操作系统组件正在运行。

因此如果 System 进程中的线程正在运行，首先要判断哪些线程正在运行（例如可以使用性能监视器或 Process Explorer 工具）。找到正在运行的一个或多个线程后，可以查看系统线程是在哪个驱动程序中开始执行的。这样至少可以确定这些线程可能是哪个驱动程序创建的。例如，在 Process Explorer 中，右击 System 进程并选择 Properties，随后在 Threads 选项卡中单击 CPU 列头即可在最上方看到最活跃的线程。选中这个线程并单击 Module 按钮便可以看到栈最上层的代码是通过哪个文件运行的。由于新版 Windows 对 System 进程进行了保护，Process Explorer 无法显示调用栈。

## 3. Secure System 进程

从技术上来看，Secure System 进程（进程 ID 不固定）是 VTL 1 安全内核地址空间、句柄以及系统线程的主体。然而由于调度、对象管理以及内存管理是属于 VTL 0 内核的，因此该进程实际上并没有关联项。该进程唯一的实际用途在于为用户提供视觉指示符（例如在任务管理器和 Process Explorer 的 Tools 选项中），告诉用户 VBS 已启用（并提供至少一个用到该特性的功能）。

## 4. Memory Compression 进程

Memory Compression 进程使用自己用户模式的地址空间存储了压缩后的内存页（相当于从某些进程的工作集中逐出的备用内存，详细介绍可参阅第 5 章）。与 Secure System 进程的不同之处在于，Memory Compression 进程真正承载了一系列系统线程，通常包括 SmKmStoreHelperWorker 和 SmStReadThread。这些线程都属于负责管理内存压缩的存储管理器。

另外，与列表中的其他系统进程不同，该进程实际上会将自己的内存存储在用户模式地址空间中。这意味着它的工作集会被修剪（trimming），并且可能会在系统监视工具中显示为显著占用了大量内存。实际上，现在的任务管理器的 Performance 选项卡中已经可以同时显示使用中和已压缩的内存，在这里可以看到 Memory Compression 进程的工作集大小将等同于已压缩的内存总量。

## 5. 会话管理器

会话管理器(%SystemRoot%\System32\Smss.exe)是系统创建的第一个用户模式进程。内核模式系统线程执行了执行体初始化过程的最后一步后，内核便会创建该进程。这是一种受保护进程轻型（Protected Process Light, PPL），详见本书第3章的介绍。

Smss.exe 启动时会检查自己是第一个实例（主 Smss.exe），还是主 Smss.exe 为了创建会话而启动的另一个实例。如果存在命令行参数，则属于后一种情况。通过在引导过程中，以及在创建终端服务会话的过程中创建多个实例，Smss.exe 可以同时执行多个会话（最多 4 个并发会话，外加一个以上 CPU 时每个额外 CPU 一个会话）。这种能力有助于增强接收多个用户同时连接的终端服务器系统的登录性能。当会话完成初始化操作后，Smss.exe 的副本将会终止。因此只有最初的 Smss.exe 进程会保持活跃。（有关终端服务的介绍请参阅 1.2.10 节。）

主 Smss.exe 会执行下列一次性初始化步骤。

（1）将进程和初始线程标记为“关键的”。如果因为任何情况导致“关键”进程或线程退出，Windows 将崩溃，详见第 3 章。

（2）使得该进程将某些错误视为“关键错误”，例如无效句柄的使用或堆错误，同时会启用“禁用动态代码执行”这一进程缓解选项。

（3）将进程的基本优先级提升为11。

（4）如果系统支持处理器热添加，则会启用自动化的处理器关联性更新。如果添加了新的处理器，新会话将能使用新的处理器。有关动态处理器添加的详细信息请参阅第4章。

(5) 初始化一个线程池以处理 ALPC 命令和其他工作项。

(6) 创建一个名为\SmApiPort 的 ALPC 端口以接收命令。

(7) 初始化一个有关系统 NUMA 拓扑的本地副本。

(8) 创建名为 PendingRenameMutex 的互斥体以同步文件更名操作。

(9) 创建初始进程环境块并在需要时更新 Safe Mode 变量。

（10）根据注册表 HKLM\SYSTEM\CurrentControlSet\Control\Session Manager 键下 ProtectionMode 的值，创建将会被多种系统资源使用的安全描述符。

（11）根据注册表 HKLM\SYSTEM\CurrentControlSet\Control\Session Manager 键下 ObjectDirectories 的值，创建出所描述的对象管理器目录，例如\RPC Control 和\Windows。此外还将保存 BootExecute、BootExecuteNoPnpSync 和 SetupExecute 值中列出的程序。

（12）将 S0InitialCommand 值中列出的程序路径保存至 HKLM\SYSTEM\CurrentControlSet\Control\Session Manager 键下。

（13）从注册表 HKLM\SYSTEM\CurrentControlSet\Control\Session Manager 键下读取 NumberOfInitialSessions 的值，但如果系统处于生产模式（manufacturing mode），此时将忽略该值。

（14）读取注册表 HKLM\SYSTEM\CurrentControlSet\Control\Session Manager 键下 PendingFileRenameOperations 和 PendingFileRenameOperations2 值中列出的文件更名操作。

（15）读取注册表 HKLM\SYSTEM\CurrentControlSet\Control\Session Manager 键下 AllowProtectedRenames、ClearTempFiles、TempFileDirectory 和 DisableWpbtExecution 的值。

（16）读取注册表 HKLM\SYSTEM\CurrentControlSet\Control\Session Manager 键下 ExcludeFromKnownDllList 值中找到的 DLL 列表。

（17）读取注册表 HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management 键下存储的页面文件信息，例如 PagingFiles 和 ExistingPageFiles 列表值以及 PagefileOnOsVolume 和 WaitForPagingFiles 配置值。

（18）读取并保存注册表 HKLMSYSTEM\CurrentControlSet\Control\Session Manager\DOS Devices 键下存储的值。

(19) 读取并保存注册表 HKLM\SYSTEM\CurrentControlSet\Control\Session Manager

键下的 KnownDlls 列表值。

（20）创建注册表 HKLMSYSTEM\CurrentControlSet\Control\Session Manager\Environment 键下定义的系统级环境变量。

(21) 创建\KnownDlls 目录，并在 64 位系统中使用 WoW64 创建\KnownDlls32。

（22）在对象命名空间\Global??下，为注册表 HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\DOS Devices 键下定义的设备创建连接符号。

(23) 在对象管理器命名空间中创建一个\Sessions 根目录。

（24）创建受保护的邮件槽（mailslot）和命名管道前缀，借此保护服务应用程序免遭由于恶意的用户模式应用程序先于服务开始执行而可能产生的欺骗攻击。

（25）运行早前解析过的 BootExecute 和 BootExecuteNoPnpSync 列表中指定的程序。（默认为执行负责进行磁盘检查的 Autochk.exe。）

(26) 初始化注册表的其余部分（HKLM software、SAM 和 Security 配置单元）。

（27）除非通过注册表禁用，否则还将执行相应 ACPI 表中注册的 Windows 平台二进制表（Windows Platform Binary Table，WPBT）中注册的二进制文件。通常防盗解决方案供应商会使用这种方式在系统启动非常早期的阶段强制执行原生 Windows 二进制文件，通过这种方式对外联系或设置其他要执行的服务，此时甚至重新安装系统也无法取消这样的防盗设置。这些进程只能链接至 Ntdll.dll（也就是说属于原生子系统）。

（28）除非引导至 Windows 恢复环境，否则将执行早前提到的注册表键中指定的已挂起文件更名操作。

（29）初始化一个或多个页面文件，并根据注册表 HKLM\System\CurrentControlSet\Control\Session Manager\Memory Management 和 HKLM\System\CurrentControlSet\Control\CrashControl 键的设置提供转储文件信息。

(30) 在 NUMA 系统中，将检查系统与内存冷却技术的兼容性。

(31) 根据上一次崩溃的信息保存老的页面文件, 创建专用的崩溃转储文件, 并按需创建新的页面文件。

（32）根据注册表设置以及从内核查询到的系统信息创建其他动态环境变量，如 PROCESSOR\_ARCHITECTURE、PROCESSOR\_LEVEL、PROCESSOR\_IDENTIFIER 以及 PROCESSOR\_REVISION。

（33）运行注册表 HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\SetupExecute 键下指定的程序。此处处理可执行文件的规则与第（11）步中 BootExecute 的处理规则相同。

（34）创建一个未命名的区域（section）对象，该对象将与子进程（如 Csrss.exe）共享，借此与 Smss.exe 交换信息。该区域的句柄将通过句柄的继承传递给子进程。有关句柄继承的详细信息请参阅卷 2 第 8 章。

(35) 打开已知 DLL 并将其映射为永久区域（映射的文件），除非 DLL 在早前的注册表检查中被排除（默认不存在被排除的内容）。

（36）创建一个线程以响应会话创建请求。

(37) 创建 Smss.exe 实例以发起会话 0（非交互式会话）。

(38) 创建 Smss.exe 实例以发起会话 1（交互式会话），并且如果在注册表中进行过配置，还将创建额外的 Smss.exe 实例以便提前准备好额外的交互式会话，等待以后用户登录时使用。当 Smss.exe 创建这些实例时，每次创建过程中还将使用 NtCreateUserProcess中的 PROCESS\_CREATE\_NEW\_SESSION 标记请求显式创建新会话 ID。因此这就需要调用内部内存管理器函数 MiSessionCreate，由该函数创建所需的内核模式会话数据结构（如 Session 对象），并设置将被 Windows 子系统（Win32k.sys）的内核模式部分，以及其他会话空间设备驱动程序所使用的 Session Space 虚拟地址范围，详情请参阅第 5 章。

完成上述步骤后，Smss.exe 会在会话 0 的 Csrss.exe 实例句柄上永久等待。由于 Csrss.exe 被标记为关键进程（同时也是受保护进程，详见第 3 章），如果 Csrss.exe 退出，则等待将永远不会完成，因为此时系统会崩溃。

由会话启动的 Smss.exe 实例将执行下列操作。

（1）为会话创建一个或多个子系统进程（默认情况下将创建 Windows 子系统 Csrss.exe）。
(2) 创建 Winlogon 实例 (交互式会话), 或创建会话 0 的初始命令, 该初始命令默认为 Wininit (对于会话 0), 除非这一行为被前序步骤中处理过的注册表值修改。这两个步骤的详细过程可参阅下文介绍。

最后，这一中间状态的 Smss.exe 进程退出，留下了子系统进程和 Winlogon 或 Wininit 进程，并使其成为无父进程。

## 6. Windows 初始化进程

Wininit.exe 进程会执行下列系统初始化功能。

（1）将自己以及主线程标记为“关键的”，这样如果过早地退出，并且系统使用调试模式引导，就可以在调试器中中断执行（否则系统将崩溃）。

(2) 导致进程将某些错误视作 “关键的”，例如无效的句柄使用以及堆出错。

（3）如果 SKU 支持，将开始对状态分隔的支持进行初始化。

（4）创建名为 Global\FirstLogonCheck 的事件（可通过 Process Explorer 或 WinObj 在 \BaseNamedObjects 目录下看到），供 Winlogon 进程检测要首先启动哪个 Winlogon。

（5）在对象管理器的 BasedNamedObjects 目录下创建 WinlogonLogoff 事件并供 Winlogon 实例使用。该事件将成为注销操作开始的信号。

(6) 将自己的基本优先级提升为高（13），并将自己的主线程优先级提升至 15。

(7) 除非通过注册表 HKLM\Software\Microsoft\Windows NT\CurrentVersion\Winlogon 键下的 NoDebugThread 值另行配置，否则将创建一个周期性的定时器队列，该队列可进入内核模式调试器所指定的任何用户模式进程。借此远程内核模式调试器就可以让 Winlogon 附加到用户模式的其他应用程序并产生中断。

(8) 在环境变量 COMPUTERNAME 中设置计算机名称, 随后更新并配置与 TCP/IP 有关的信息, 如域名和主机名。

（9）设置默认的配置文件环境变量 USERPROFILE、ALLUSERSPROFILE、PUBLIC 和 ProgramData。

（10）通过扩展%SystemRoot%\Temp（如 C:\Windows\Temp）创建临时目录。

（11）根据 SKU，如果会话 0 为交互式会话，将设置字体的加载和 DWM。

（12）创建初始终端，其中包含一个窗口站（名始终为 Winsta0）和两个桌面（Winlogon 和 Default），以便让会话 0 中的进程可以顺利运行。

（13）初始化 LSA 机器加密密钥，这一步取决于密钥是否存储在本地，或需要通过交互式操作来输入。有关本地身份验证密钥存储方式的详细信息请参阅第 7 章。

（14）创建会话控制管理器（SCM，即 Services.exe）。关于 SCM 的概述请参阅下文，详细介绍请参阅卷 2 第 9 章。
（15）启动本地安全身份验证子系统服务（Lsass.exe），如果启用 Credential Guard，则启动隔离的 LSA Trustlet（Lsaiso.exe）。这一过程还需要查询 UEFI 提供的 VBS 配置密钥。有关 Lsass.exe 和 Lsaiso.exe 的详情请参阅第 7 章。
（16）如果有安装程序已经挂起（如果这是新安装的系统，或将系统更新为新的操作系统大版本或内部预览版本后首次引导），则会启动安装程序。
（17）随后会一直等待系统关机请求，或等待上述提及的任何一个系统进程终止（除非前文第（7）步提到的 Winlogon 注册表键设置了 DontWatchSysProcs 值）。在这些情况发生后，该进程将关闭系统。

## 7. 服务控制管理器

前文曾提到，Windows 中的 “服务” 可代表服务进程或设备驱动程序。本节将介绍用户模式进程对应的服务。服务类似 Linux 的守护进程（daemon），可配置为不依赖交互式登录，在系统引导时自动启动。此外服务也可手动启动，例如运行服务管理工具，使用 sc.exe 工具，或调用 Windows 的 StartService 函数。通常来说，服务并不与已登录的用户交互，不过在一些特殊情况下这种交互也是可行的。此外，大部分服务会使用一些特殊的服务账户运行（如 SYSTEM 或 LOCAL SERVICE），但有些服务也可以用已登录用户账户的安全上下文运行（见卷 2 第 9 章）。

服务控制管理器（Service Control Manager，SCM）是一种由%SystemRoot%\System32\Services.exe 映像运行的特殊系统进程，负责服务进程的启动、停止和交互。这也是一个受保护进程，因此很难被修改。服务程序实际上也是一种 Windows 映像，但可以调用特殊的 Windows 函数以便与 SCM 交互，进而执行各种操作，如注册服务的成功启动、响应状态请求、暂停或关闭服务等。服务是在注册表 HKLM\SYSTEM\CurrentControlSet\Services 键下定义的。

需要注意，服务有 3 种名称:在系统中看到的正在运行的进程名称、注册表中显示的内部名称，以及服务管理工具中展示的显示名称。（并非所有服务都有显示名称，对于此类服务，将显示为内部名称。）服务还可以通过描述字段详细介绍该服务的作用。

若要将服务进程映射至进程所包含的服务，可使用 tlist/s（来自 Windows 调试工具）或 tasklist/svc（Windows 内置工具）。注意，服务进程和运行的服务之间并不始终是一对一的映射关系，这是因为一些服务会与其他服务共用同一个进程。在注册表中，服务对应的键下的 Type 值决定了该服务是否有自己的进程，或者是与映像中的其他服务共用同一个进程。

Windows 的很多组件都是以服务的方式实现的，例如 Print Spooler、Event Log、Task Scheduler 以及各种网络组件。有关服务的详细信息请参阅卷 2 第 9 章。

## 实验:列出已安装的服务

若要列出已安装的服务，请打开控制面板，选择 Administrative Tools，然后选择 Services；或者打开 Start 菜单并运行 services.msc。随后即可看到类似图 2-14 所示的界面。

![](images/page_100_image_2.webp)

<details>
<summary>text_image</summary>

Services (Local)
Select an item to view its description.
Name
ActiveX Installer (AxInstSV)
Allloyn Router Service
Alps HID Monitor Service
AMD External Events Utility
App Readiness
Application Host Helper Ser...
Application Identity
Application Information
Application Layer Gateway ...
Application Management
AppX Deployment Service (...)
ASP.NET State Service
Auto Time Zone Updater
Background Intelligent Tran...
Background Tasks Infrastru...
Base Filtering Engine
BitLocker Drive Encryption ...
BitLocker Management Clie...
Block Level Backup Engine ...
Bluetooth Handsfree Service
Bluetooth Support Service
BranchCache
Certificate Propagation
Client License Service (ClipS...
Description
Provides Us...
Routes Alllo...
Monitor Hl...
Gets apps re...
Determines ...
Facilitates t...
Provides su...
Processes in...
Provides inf...
Automatica...
Transfers fil...
Windows in...
The Base Fil...
BDESVC hos...
BitLocker M...
The WBENG...
Enables wir...
The Bluetooth...
This service ...
Copies user ...
Status
Running
Running
Running
Running
Running
Running
Running
Running
Running
Running
Running
Startup Type
Manual
Manual (Trig...
Automatic
Automatic
Manual
Automatic (T...
Manual (Trig...
Manual
Manual
Manual (Trig...
Automatic
Automatic
Manual (Trig...
Automatic (D...
Automatic
Automatic
Manual (Trig...
Automatic
Manual (Trig...
Manual (Trig...
Manual (Trig...
Manual (Trig...
Manual (Trig...
Manual (Trig...
</details>

图 2-14 已安装的服务

若要查看某个服务的详细属性，可右击该服务并选择属性。例如，图 2-15 显示了 Windows Update 服务的属性。

![](images/page_100_image_5.webp)

<details>
<summary>text_image</summary>

Windows Update Properties (Local Computer)
General Log On Recovery Dependencies
Service name:
Windows Update
Display name: Windows Update
Description: Enables the detection, download, and installation of updates for Windows and other programs. If this
Path to executable:
C:\WINDOWS\system32\svchost.exe -k netsvcs
Startup type: Manual
Service status: Stopped
Start Stop Pause Restore
You can specify the start parameters that apply when you start the service from here.
Start parameters:
OK Cancel
</details>

图 2-15 Windows Update 服务的属性

注意，Path to executable 字段列出了包含该服务的程序及其命令行；一些服务会与其他服务共用同一个进程，它们之间并非总是一一对应的映射关系。

## 实验:查看服务进程内部的服务详情

Process Explorer 会高亮显示承载了一个或多个服务的进程。（默认情况下此类进程会显示为暗粉红色，但也可以打开 Options 菜单并选择 Configure Colors 以更改所用的颜色。）双击服务承载进程，即可在 Services 选项卡下查看该进程内部的服务、定义该服务的注册表键名称、管理员可看到的服务显示名称，以及服务的描述文字（如果有的话）。对于 Svchost.exe 服务，还可以看到实现该服务的 DLL 路径。例如，查看使用 System 账户运行的一个 Svchost.exe 进程所包含的服务，可以看到类似图 2-16 所示的界面。

![](images/page_101_image_3.webp)

<details>
<summary>text_image</summary>

svchost.exe748 (DcomLaunch) Properties
Image	Performance	Performance Graph	Disk and Network	GPU Graph
Services	Threads	TCP/IP	Security	Environment	Swords
Services registered in this process:
Service	Display Name extinction Path
DcomLaunch	DCOM Server Process Launch...	C:\WINDOWS\system32\vpccs.dll
LSM	Local Session Manager	C:\WINDOWS\System32\vm.dll
PlugPlay	Plug and Play	C:\WINDOWS\system32\umpripingr.dll
Power	Power	C:\WINDOWS\system32\umpo.dll
SystemEventsBroker	System Events Broker	C:\WINDOWS\System32\SystemEventsBro
<	>
Windows infrastructure service that controls which background tasks can run on the system.
Permissions	Start	ReFact	Pack	Require
OK	Cancel
</details>

图 2-16 查看使用 System 账户运行的一个 Svchost.exe 进程所包含的服务

## 8. Winlogon、LogonUI 和 Userinit

Windows 登录进程（%SystemRoot%\System32\Winlogon.exe）负责处理交互式用户登录和注销。当用户按安全注意序列（Secure Attention Sequence，SAS）的快捷键后，Winlogon.exe 会接获用户登录请求。Windows 的默认 SAS 的快捷键为 Ctrl+Alt+Delete。使用这个 SAS 是为了保护用户不被密码记录软件模拟的登录过程欺骗，因为用户模式的应用程序无法拦截该按键序列。

登录过程中的身份识别和验证是通过一种名为凭据提供程序的 DLL 实现的。标准的 Windows 凭据提供程序实现了默认的 Windows 身份验证接口:密码和智能卡。Windows 10 提供了一种基于生物特征的凭据提供程序:面部识别（即 Windows Hello）。开发者还可以提供自己的凭据提供程序，实现其他身份和验证机制，并取代 Windows 使用的标准用户名/密码方式，例如使用声纹或指纹传感器这样的生物特征验证设备。由于 Winlogon.exe 是系统依赖的关键系统进程，凭据提供程序和展示登录对话框的界面将运行在一个名为 LogonUI.exe 的进程中，该进程是 Winlogon.exe 的子进程。当 Winlogon.exe 检测到 SAS 后，会启动 LogonUI.exe 进程，并由该进程对凭据提供程序进行初始化。当用户（按照提供程序的要求）输入凭据或关闭登录界面后，LogonUI.exe 进程将终止。Winlogon.exe 还可以加载负责执行辅助身份验证的其他网络提供程序 DLL。该能力使得多个网络提供程序可以在常规登录过程中一次性收集到所需的全部身份和验证信息。

获取到用户名和密码（或者凭据提供程序所需的其他验证信息）后，这些信息会发送至本地安全身份验证服务进程（Lsass.exe，见第7章）进行验证。Lsass.exe将调用相应的身份验证包（这些包以DLL的方式实现）并进行实际的验证工作，例如验证密码是否与Active Directory 或 SAM（注册表的一部分，包含了有关本地用户和组的定义）中保存的信息相匹配。如果启用了 Credential Guard，并且进行的是域登录，Lsass.exe 将与隔离的 LSA Trustlet（Lsaiso.exe，详见第 7 章的介绍）通信，进而获取验证身份验证请求合法性所需的机器密钥。

身份验证成功后，Lsass.exe 会调用 SRM 中的函数（如 NtCreateToken）生成包含用户安全配置文件的访问令牌对象。如果使用了用户账户控制（UAC），且所登录用户隶属于 Administrators 组或具备管理员权限，Lsass.exe 还将创建另一个受限版本的令牌。随后 Winlogon 会使用该令牌在该用户的会话中创建一个或多个初始进程。这个（些）初始进程会存储在注册表 HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon 键下的 Userinit 值中，默认为 Userinit.exe，但列表中也可能包含多个映像。

Userinit.exe 会对用户环境执行一些初始化工作，例如运行登录脚本并重新建立网络连接。随后它会在注册表中查找 Shell 值（也位于前文提到的同一个 Winlogon 键下）并创建一个进程来运行系统定义的“外壳”（默认为 Explorer.exe）。随后 Userinit 会退出。这也是 Explorer 看起来没有父进程的原因:它的父进程已经退出了。正如第 1 章中介绍的那样，tlist.exe 和 Process Explorer 会将父进程不再运行的进程用左对齐的方式显示。这个问题还可以从另一种角度来看:Explorer 是 Winlogon.exe 的孙进程。

Winlogon.exe 不仅在用户登录和注销时活跃，还需要随时拦截键盘输入的 SAS。例如，当我们在登录时按快捷键 Ctrl+Alt+Delete 后，会显示 Windows Security 界面，并提供了 log off、start the Task Manager、lock the workstation、shut down the system 等选项。Winlogon.exe 和 LogonUI.exe 是负责处理这一系列交互的进程。

如果希望完整了解登录过程涉及的每个步骤，请参阅卷2第11章。有关安全身份验证的详细信息，请参阅第7章。有关在与Lsass.exe进行交互时可调用函数（以Lsa开头的函数）的详细信息，请参阅Windows SDK文档。

## 2.6 小结

本章概括介绍了 Windows 的整体系统架构。我们一起了解了 Windows 的关键组件，以及它们之间相互关联的方式。在第 3 章中，我们将详细看看进程这一 Windows 最基本的实体。