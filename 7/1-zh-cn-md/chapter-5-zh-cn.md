# 第5章 内存管理

本章将介绍 Windows 实现虚拟内存的方式，以及 Windows 如何管理驻留在物理内存中的虚拟内存子集。此外还将介绍组成内存管理器的内部结构和组件，包括关键的数据结构和算法。在介绍这些机制前，我们还将回顾内存管理器提供的基本服务，以及保留内存、已提交内存和共享内存等关键概念。

## 5.1 内存管理器简介

默认情况下，32位 Windows 中进程的虚拟大小为 2GB。如果映像被特别标记为可感知大地址空间，并且系统引导时使用了一个特殊选项（见 5.5.1 节），那么 32 位进程在 32 位 Windows 中最大可以增长至 3GB，在 64 位 Windows 中最大可增长至 4GB。64 位 Windows 8 和 Windows Server 2012 中，进程虚拟地址空间最大可达 8192GB（8TB）；在 64 位 Windows 8.1（和后续版本）以及 Windows Server 2012 R2（和后续版本）中，最大可达 128TB。

正如在本书第 2 章, 尤其是表 2-2 中所述, 根据所运行 Windows 的世代版本 (version, 如 Windows Server 2016/2019) 和功能版本 (edition, 如标准版/数据中心版), 目前 Windows 可支持的物理内存数量最大值介于 2GB 到 24TB 之间。由于虚拟地址空间可能大于或小于计算机的物理内存数量, 因此内存管理器主要承担如下两个主要任务。

（1）将进程的虚拟地址空间转换或映射至物理内存，这样，当该进程上下文中运行的线程读写虚拟地址空间时，就可以引用到正确的物理地址。（驻留在物理内存中的进程虚拟地址空间子集通常可称为工作集（working set）。有关工作集的详细介绍见5.12节。）
（2）当内存被过度提交（即运行中的线程试图使用超过当前可用量的物理内存）时，将内存中的部分内容分页至磁盘上，并在需要时将这些内容从磁盘重新移入物理内存。

除了提供虚拟内存管理能力，内存管理器还提供了一系列核心服务，Windows 中的不同环境子系统也是基于此构建而来的。这些服务包括内存映射文件（在内部称之为区域对象，section object）、写入时复制（copy-on-write）内存，以及对使用大型稀疏地址空间的应用程序提供支持。内存管理器还为进程提供了一种分配并使用比进程的虚拟地址空间一次可映射数量更多物理内存的方法。例如在 32 位系统中支持超过 3GB 的物理内存。这个话题详见 5.2.9 节。

![](images/page_264_image_9.webp)

注意 我们可以通过一个控制面板小工具（“系统”）控制页面文件的大小、数量和位置。习惯认为，虚拟内存和页面文件被习惯认为是同一个概念，但其实并非如此。页面文件只是虚拟内存的一部分，实际上就算完全不使用页面文件，Windows依然会使用虚拟内存。本章下文将详细介绍这个区别。

## 5.1.1 内存管理器组件

内存管理器是 Windows 执行体的一部分，因此也位于 Ntoskrnl.exe 文件中。它是执行体中最大的组件，这也可以体现其重要性和复杂性。HAL 不包含内存管理器的任何部分。内存管理器包含如下这些组件。

(1) 一组执行体系统服务, 负责虚拟内存的分配、撤销分配和管理, 大部分这些服务是通过 Windows API 或内核模式设备驱动程序接口暴露的。
(2) 一种用于解决硬件检测到的内存管理异常问题, 以及让虚拟页面代表进程实现驻留的转换无效 (translation-not-valid) 和访问错误 (access fault) 陷阱处理程序 (trap handler)。
(3) 6 个关键的顶层例程, 每个都运行在 System 进程的 6 个不同内核模式线程之一的内部。

平衡集管理器（KeBalanceSetManager，优先级为 17）。负责调用内部例程，工作集管理器（MmWorkingSetManager）每秒钟调用一次，并会在可用内存低于某个阈值时调用。工作集管理器驱动着整体内存管理策略，如工作集修剪、老化以及已修改页面的写入。
进程/栈交换器（KeSwapProcessOrStack，优先级为23）。负责执行进程栈和内核线程栈的换入与换出。平衡集管理器和内核中的线程调度代码会在需要执行换入和换出操作时唤醒该线程。
已修改页面写出器（MiModifiedPageWriter，优先级为18）。负责将已修改列表中的脏页面重新写回到相应的页面文件。当已修改列表需要缩小时，会唤醒该线程。
已映射页面写出器（MiMappedPageWriter，优先级为18）。负责将已映射文件中的脏页面写入磁盘或远程存储。如果已修改列表需要缩小，或已映射文件页面已经位于已修改列表并持续超过5min，此线程会被唤醒。第二个已修改页面写出器的存在是必要的，因为它可以生成页面错误进而导致请求空闲页面。如果没有空闲页面并且只存在一个已修改页面写出线程，系统可能会因为等待空闲页面而陷入死锁。
段取消引用（segment dereference）线程（MiDereferenceSegmentThread，优先级为 19）。负责减小缓存以及页面文件的增长和收缩。举例来说，如果没有虚拟地址空间可用于换页池的增长，该线程会修剪页面缓存，借此将换页池所占用空间释放出来重新使用。
零页面线程（MiZeroPageThread，优先级为0）。负责将空闲列表中的页面清零，借此提供零页面缓存，以满足将来要求零页面错误的需求。某些情况下，内存清零是通过一个速度更快的函数MiZeroInParallel负责的。详见5.13.1节的备注。

上述每个组件都将在本章下文中详细介绍，但段取消引用线程除外，有关它的详细介绍请参阅卷2第14章。

## 5.1.2 大页面和小页面

内存管理工作是通过一种名为“页面”的块进行的。这是因为硬件内存管理单元需要以页面为单位进行虚拟和物理地址的转换。因此从硬件层面来看，页面是最小的保护单位。（5.2.6节将介绍各种页面保护选项。）运行Windows的处理器可支持两种页面大小:小页面和大页面。这些页面的实际大小取决于不同的处理器体系结构，见表5-1。

表 5-1 页面大小

| 体系结构 | 小页面大小 | 大页面大小 | 每个大页面折合的小页面数量 |
| --- | --- | --- | --- |
| x86(PAE) | 4KB | 2MB | 512 |
| x64 | 4KB | 2MB | 512 |
| ARM | 4KB | 4MB | 1024 |

![](images/page_266_image_4.webp)

注意 一些处理器支持可配置的页面大小，但 Windows 并未使用该功能。

使用大页面的主要优势在于，当引用同一个大页面中的其他数据时地址转换的速度更快。这是因为在首次引用一个大页面中的任何一个字节时，都会导致硬件的转换旁视缓冲区（Translation Look-aside Buffer，TLB）（见5.6节）将必要信息保存在自己的缓存中，进而在引用同一个大页面内的其他数据时直接使用。如果使用小页面，为了覆盖相同范围的虚拟地址将需要更多TLB项，随着新的虚拟地址需要转换，这会增加项的回收次数。因而这也就意味着如果所引用的虚拟地址不在已缓存的小页面范围内，此时将需要重新查询页表结构。TLB是一种非常小的缓存，因此大页面可以更好地利用这种有限的资源。

对于物理内存超过 2GB 的系统，为了更充分利用大页面，Windows 会利用大页面映射核心操作系统映像（Ntoskrnl.exe 和 Hal.dll），以及核心操作系统数据（例如非换页池的初始部分，以及用于描述每个物理内存页面状态的数据结构）。Windows 还会自动将 I/O 空间请求（由设备驱动程序调用 MmMapIoSpace）映射到大页面，但前提是这种请求满足大页面的长度和对齐要求。此外 Windows 还允许应用程序将自己的映像、专用内存及页面文件支撑的内存区映射到大页面（可参考 VirtualAlloc、Virtual-AllocEx 和 VirtualAllocExNuma 函数的 MEM\_LARGE\_PAGES 标志）。我们还可以指定将其他设备驱动程序映射到大页面，为此只需要在注册表 HKLM\SYSTEM\CurrentControlSet\Control\SessionManager\Memory Management 键下添加一个多字符串注册表值 LargePageDrivers，并分别以 Null 结尾的字符串形式指定驱动程序的名称即可。

当操作系统已经运行了很长时间后，尝试分配大页面的操作可能会失败，因为每个大页面对应的物理内存必须占据相当多（见表 5-1）在物理上连续的小页面，并且物理页面的范围必须从一个大页面的边界处开始。例如，x64 系统可以使用物理页面 0～511 作为一个大页面，物理页面 512～1023 也可以，但页面 10～521 是不行的。在系统不断运行的过程中，可用物理内存会逐渐变得碎片化，这种情况不会影响小页面的分配，但可能会导致大页面分配失败。

内存也始终是不可换页的，因为页面文件系统不支持大页面。由于内存不可换页，调用方必须具备 SeLockMemoryPrivilege 特权才能使用大页面进行分配。此外，已分配内存也不会被视作是进程工作集（见 5.12 节）的一部分，而大页面的分配也不会受到作业范围内虚拟内存用量限制的影响。

在 Windows 10 版本 1607 x64 和 Windows Server 2016 系统中，大页面还可能被映射到巨型页面（huge page），其大小可达 1GB。如果分配请求中所请求的大小超过 1GB，将自动分配巨型页面，但所分配的大小并非必须是 1GB 的倍数。例如，1040MB 的分配请求会产生一个巨型页面（1024MB）外加 8 个“正常的”大页面（16MB 除以 2MB）。

然而大页面机制也存在一个副作用。每个页面（无论巨型页面、大页面或小页面）都必须对应一个应用于整个页面的保护。这是因为硬件内存保护是以页面为基础的。举例来说，如果一个大页面同时包含只读代码和可读写的数据，那么这个页面必须标记为可读/写，这意味着代码也将是可写的。因此设备驱动程序或其他内核模式代码可能因为被滥用或由于 bug 而修改了本应为只读的操作系统或驱动程序代码，而这一切甚至不会导致内存访问违背。如果使用小页面来映射操作系统的内核模式代码，那么 Ntoskml.exe 和 Hal.dll 中只读的部分就可以映射为只读页面。虽然使用小页面会降低地址转换的效率，但如果设备驱动程序（或其他内核模式代码）试图修改操作系统的只读部分，系统将立即崩溃，并通过异常信息指出驱动程序中导致问题的指令。如果允许进行写入，系统很可能会在将来有其他组件试图使用出错的数据时（以一种更难诊断的方式）崩溃。

如果怀疑遇到内核代码出错的问题，请启用驱动程序验证器（见第6章），这样即可禁止使用大页面。

![](images/page_267_image_4.webp)

注意 除非特别说明或结合上下文能够明显看出，否则此处及下文所用的“页面”一词均指小页面。

## 5.1.3 查看内存使用情况

性能计数器中的 Memory 和 Process 这两个类别可供我们详细了解与系统和进程内存使用情况有关的细节。在本章介绍相关组件的过程中，我们也会介绍包含与这些组件有关信息的性能计数器。同时本章还会包含大量相关案例和实验。不过需要注意:在显示与内存有关的信息时，不同工具可能会使用不同的名称，这些名称有时候会不一致甚至导致混淆。下文的实验就证明了这一点。（后续章节会解释该范例中用到的术语。）

## 实验:查看系统内存信息

Windows 任务管理器的 Performance 选项卡如图 5-1 所示，这是来自 Windows 10 版本 1607 系统的一个范例（请在打开 Performance 选项卡后单击左侧的 Memory 标签页），此处显示了与系统性能有关的基本信息。这些信息仅仅是性能计数器所提供的丰富信息中的一部分，其中同时包含了有关物理和虚拟内存的使用量数据。表 5-2 列出了这些与内存有关数值的含义。

![](images/page_267_image_10.webp)

<details>
<summary>text_image</summary>

Task Manager
File Options View
Processes Performance App history Startup Users Details Services
CPU
9% 2.27 GHz
Memory
32.0 GB DDR3
Memory utape
31.9 GB
Memory
14.1/31.9 GB (44%)
Disk 0 (D:)
0%
GC seconds
0
Memory composition
Disk 1 (C:)
1%
Ethernet
S: 0.1 Rs: 1.4 Mbps
In use (Compressed)
Available
Speed: 1600 MHz
13.9 GB (100 MB) 17.8 GB
Slots used: 4 of 4
Committed Cached Form factor: SODIMM
Not connected
Hardware reserved 95.0 MB
Wi-Fi
Not connected
15.6/36.9 GB 18.0 GB
Bluetooth
Not connected
Paged pool Non-paged pool
2.7 GB 1000 MB
Fewer details Open Resource Monitor
</details>

图 5-1 Windows 任务管理器的 Performance 选项卡

表 5-2

| 任务管理器数值 | 定义 |
| --- | --- |
| 内存使用量图表 | 该图表的线条高度代表正被 Windows 使用的物理内存数量(无法通过性能计数器获知)。线条上方区域等于界面下方的“可用”值。该图表的总高度等于图表右上角显示的内存总数(本例中为31.9GB),这代表可被操作系统使用的物理内存总量,其中不包含BIOS影子页面(shadow page)、设备内存等 |
| 内存组合 | 详细列出了使用中、备用、已修改和可用内存之间的关系(本章下文将分别介绍) |
| 物理内存总数(图表右上方) | 代表可被 Windows 使用的物理内存数量 |
| 使用中(已压缩) | 代表当前正在使用的物理内存数量,已压缩物理内存量会显示在括号中。将鼠标指针悬停在这些数值上会显示通过压缩节约的内存数量(内存压缩的详细介绍见5.15节) |
| 已缓存 | 显示了性能计数器 Memory 类别中如下计数器的数值总和:Cache Bytes、Modified Page List Bytes、Standby Cache Core Bytes、Standby Cache Normal Priority Bytes 以及 Standby Cache Reserve Bytes |
| 可用 | 代表可以立即被操作系统、进程和驱动程序使用的内存数量。该值等同于备用、可用以及零页面列表的大小总和 |
| 空闲 | 代表空闲和零页面列表的大小。要查看该信息,请将鼠标指针悬停在“内存组合”图表的最右侧(前提是有足够多的空闲内存区域可供鼠标指针悬停) |
| 已提交 | 这两个数字分别等于性能计数器 Committed Bytes 和 Commit Limit 的值 |
| 分页缓冲池 | 这是分页池的总大小,包括空闲和已分配区域 |
| 非分页缓冲池 | 这是非分页池的总大小,包括空闲和已分配区域 |

若要更清楚地查看分页和非分页池的使用情况，请使用 Poolmon 工具，详见 5.3.2 节。

Sysinternals 提供的 Process Explorer 工具可以显示与物理和虚拟内存有关的更多数据。在该工具的主界面上打开 View 菜单，选择 System Information，随后单击 Memory 选项卡。图 5-2 所示的范例来自一个 64 位 Windows 10 系统。（本章下文会详细介绍这些计数器。）

![](images/page_268_image_6.webp)

<details>
<summary>text_image</summary>

Summary CPU Memory 1/O GPU
System Commit
16.0 GB
Physical Memory
14.5 GB
Commit Charge (K)
Current 16,764,268 Paged WS 2,983,276 Zeroed 114,372
Limit 38,700,004 Paged Virtual 3,086,412 Free 0
Peak 19,304,936 Paged Limit 16,642,998,272 Modified 142,040
Peak/Limit 49.88% Nonpaged 1,082,400 Modified/Write 0
Current/Limit 43.32% Nonpaged Limit 16,777,216 Standby 18,157,836
Physical Memory (K)
Total 33,457,124 Paging Page Fault Delta 78,919 Priority 0 540
Available 18,272,208 Page Read Delta 1,543 Priority 1 208,580
Cache WS 0 Paging File Write Delta 0 Priority 2 126,572
Kernel WS 0 Mapped File Write Delta 0 Priority 3 224
Driver WS 57,068 PageFile Modified 17,689,212
PageFileModified 103,036
PageFileModified PageFileModified 141,408 OK
</details>

图5-2 范例

Sysinternals 的另外两个工具可以显示扩展的内存信息。

(1) VMMap。可以非常详细地显示进程中的虚拟内存使用情况。
(2) RAMMap。可以非常详细地显示物理内存的使用情况。

本章下文的实验中会用到这些工具。

最后, 内核模式调试器的!vm 命令可以显示通过与内存有关的性能计数器获取的内存管理基本信息。如果需要查看崩溃转储或挂起的系统, 该命令将非常有用。在一台配备 32GB 物理内存的 64 位 Windows 10 系统的计算机上, 该命令的输出结果如下。

```txt
lkd> !vm
Page File: \??\C:\pagefile.sys
  Current:    1048576 Kb  Free Space:    1034696 Kb
  Minimum:    1048576 Kb  Maximum:      4194304 Kb
Page File: \??\C:\swapfile.sys
  Current:      16384 Kb  Free Space:     16376 Kb
  Minimum:      16384 Kb  Maximum:      24908388 Kb
No Name for Paging File
  Current:   58622948 Kb  Free Space:   57828340 Kb
  Minimum:   58622948 Kb  Maximum:      58622948 Kb

Physical Memory:          8364281 (   33457124 Kb)
Available Pages:            4627325 (   18509300 Kb)
ResAvail Pages:            7215930 (   28863720 Kb)
Locked IO Pages:           0 (       0 Kb)
Free System PTEs:        4295013448 (17180053792 Kb)
Modified Pages:               68167 (   272668 Kb)
Modified PF Pages:           68158 (   272632 Kb)
Modified No Write Pages:      0 (       0 Kb)
NonPagedPool Usage:         495 (   1980 Kb)
NonPagedPoolNx Usage:      269858 (   1079432 Kb)
NonPagedPool Max:        4294967296 (17179869184 Kb)
PagedPool 0 Usage:          371703 (   1486812 Kb)
PagedPool 1 Usage:          99970 (   399880 Kb)
PagedPool 2 Usage:          100021 (   400084 Kb)
PagedPool 3 Usage:          99916 (   399664 Kb)
PagedPool 4 Usage:          99983 (   399932 Kb)
PagedPool Usage:          771593 (   3086372 Kb)
PagedPool Maximum:     4160749568 (16642998272 Kb)
Session Commit:             12210 (   48840 Kb)
Shared Commit:              344197 (   1376788 Kb
Special Pool:                0 (       0 Kb
Shared Process:              19244 (   76976 Kb
Pages For MDLs:           419675 (   1678700 Kb
Pages For AWE:                0 (       0 Kb
NonPagedPool Commit:      270387 (   1081548 Kb
PagedPool Commit:      771593 (   3086372 Kb
Driver Commit:            24984 (   99936 Kb
Boot Commit:                100044 (   400176 Kb
System PageTables:      5948 (   23792 Kb
VAD/PageTable Bitmaps:    18202 (   72808 Kb
ProcessLockedFilePages:      299 (   1196 Kb
Pagefile Hash Pages:        33 (   132 Kb
Sum System Commit:         1986816 (   7947264 Kb
Total Private:            2126069 (   8504276 Kb
Misc/Transient Commit:    18422 (   73688 Kb
Committed pages:        4131307 (   16525228 Kb
Commit limit:            9675001 (   38700004 Kb
```

未包含在括号中的数值位于小页面（4KB）中。本章下文将详细介绍该命令输出结果中的大部分细节。

## 5.1.4 内部同步

与 Windows 执行体的所有其他组件类似，内存管理器也是完全可重入（reentrant）的，并可支持在多处理器系统中并发执行。也就是说，它可以让两个线程以互不破坏对方数据的方式获取资源。为了实现完全可重入这一目标，内存管理器使用了多种不同的内部同步机制，例如自旋锁和互锁指令，借此控制对其自有内部数据结构的访问。（有关同步对象的详细介绍请参阅本卷 2 第 8 章。）

内存管理器必须进行同步访问的部分系统范围内的资源如下。

（1）系统虚拟地址空间中动态分配的部分。
(2) 系统工作集。
（3）内核内存池。
（4）已加载驱动程序列。
(5) 页面文件列表。
(6) 物理内存列表。
（7）映像基址随机化地址空间布局随机化（Address Space Layout Randomization, ASLR）结构。
（8）页面帧编号（Page Frame Number，PFN）数据库中的每个项。

面向每个进程的内存管理数据结构则需要同步下列内容。

（1）工作集锁。更改工作集列表时需要这个锁。

(2) 地址空间锁。更改地址空间时需要这个锁。

这两个锁均使用自旋锁实现，详见卷2第8章。

## 5.2 内存管理器提供的服务

内存管理器提供的一系列系统服务可用于分配和释放虚拟内存、跨进程共享内存、将文件映射到内存、将虚拟页面刷新到磁盘、获取有关虚拟页面范围的信息、更改对虚拟页面的保护，以及将虚拟页面锁定到内存中。

与其他 Windows 执行体服务类似，这些内存管理服务可以让调用方提供一个进程句柄，借此指定要操作哪个进程的虚拟内存。因此调用方可以操作自己的内存，或者（在具备相应权限的情况下）操作其他进程的内存。举例来说，如果一个进程创建了子进程，默认情况下它将有权操作子进程的虚拟内存。因此父进程可以代表子进程，通过调用虚拟内存服务来分配、取消分配、读取和写入子进程的内存，并将句柄作为参数传递给子进程。子系统会使用这样的功能来管理自己客户端进程的内存。这种特性对于调试器的实现也非常重要，因为调试器必须能读写被调试进程的内存。

大部分此类服务是通过 Windows API 暴露的。Windows API 用 4 组函数管理应用程序的内存，如图 5-3 所示。

（1）虚拟 API。这是常规内存分配和取消分配用到的最底层 API，始终工作在页面粒度下。同时这也是最强大的 API，可支持内存管理器的全部功能。相关函数包括 VirtualAlloc、VirtualFree、VirtualProtect、VirtualLock 等。

（2）堆 API。提供了小型分配（通常小于一个页面）所需的函数。它在内部使用了虚拟 API，但在此基础上添加了管理功能。堆管理器函数包括 HeapAlloc、HeapFree、HeapCreate、HeapReAlloc 等。有关堆管理器的详细介绍参见 5.4 节。

（3）本地/全局 API。这些是 16 位 Windows 的遗留产物，现在已经可以使用堆 API 来实现。

（4）内存映射文件。这些函数可将文件映射为内存，并/或在协作进程之间共享内存。内存映射文件函数包括 CreateFileMapping、OpenFileMapping、MapViewOfFile 等。

图 5-3 中的虚线框展示了一种使用堆 API 的内存管理（诸如 malloc、free、realloc、

C++ operator new 和 delete）C/C++运行时典型实现。展示为虚线框是因为该实现需要依赖编译器，因而肯定不是强制的（不过相当常见）。C 运行时的等价物则可使用堆 API 在 Ntdll.dll 中实现。

内存管理器还为执行体内部的很多其他内核模式组件以及设备驱动程序提供了多种服务，例如分配和撤销分配物理内存，以及将页面锁定在物理内存中以供直接内存访问（DMA）传输。这些函数的名称以

![](images/page_271_image_8.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["本地/全局API"] --> B["堆API"]
  C["C/C++运行时"] --> B
  B --> D["虚拟API"]
  E["文件映射API"] --> F["内存管理器"]
  subgraph UserMode ["用户模式"]
    direction TB
    G["内核模式"]
  end
  D --> F
```
</details>

图 5-3 用户模式下的内存 API 分组

Mm 为前缀。此外，虽然严格来说并非内存管理器的一部分，但一些名称以 Ex 开头的执行体支持例程也可用于从系统堆（换页池和非换页池）中分配或撤销分配内存，以及操作旁视列表。5.3 节将详细探讨这些话题。

## 5.2.1 页面状态和内存的分配

进程虚拟地址空间中的页面可能是空闲的（free）、保留的（reserved）、提交的（committed）或可共享的（shareable）。提交和可共享的页面是指在共享时，最终会被转换为物理内存中有效页面的页面。提交的页面也可以叫作私有页面（private page），这是因为提交的页面无法与其他进程共享，而可共享的页面可共享（但可能只被一个进程使用）。

私有页面是通过 Windows 的 VirtualAlloc、VirtualAllocEx 和 VirtualAllocExNuma 函数分配的，最终将供内存管理器内部的 NtAllocateVirtualMemory 函数中的执行体使用。这些函数可以提交或保留内存。保留内存意味着设置一段连续的虚拟地址以供日后使用（例如用于数组），但与此同时这一过程中只占用微乎其微的系统资源，并在应用程序运行过程中根据需要提交已保留空间的不同部分。或者如果已经预先知道需要的大小，进程可以通过一次函数调用完成保留和提交操作。随后，这两种情况所产生的提交的页面即可被进程中的任何线程访问。如果试图访问空闲或保留的内存，会导致访问冲突异常，因为所访问的页面尚未映射至任何能够解析该引用的存储。

如果提交的（私有）页面之前未被访问过，则会在首次访问时以零初始化页面（即要求零，demand zero）的方式创建出来。随后，如果对物理内存的需求表明有必要这样做，专用的提交页面可被操作系统自动写入页面文件。此处所说的“私有”是指这些页面通常对任何其他进程都是不可访问的。

![](images/page_272_image_2.webp)

注意 某些函数，例如 ReadProcessMemory 和 WriteProcessMemory，似乎可以允许跨进程内存访问，但这实际上是通过在目标进程上下文中运行内核模式代码的方式实现的。（这也叫附加到进程。）此外这要求目标进程的安全描述符为访问者分别提供 PROCESS\_VM\_READ 或 PROCESS\_VM\_WRITE 权限，或访问者具备 SeDebugPrivilege 特权，默认情况下仅 Administrators 组成员具备该特权。

共享的页面通常会映射为节（section）视图。这种节可能是一个文件的部分或全部，但也可以代表页面文件空间的一部分。所有共享页面都可能与其他进程共享。在 Windows API 中，节是以文件映射对象的形式暴露的。

当任何进程首次访问一个共享页面时，将从相关的映射文件中读入，但除非节关联到页面文件，此时需要以零初始化页面的形式创建。随后，如果依然驻留在物理内存中，第二个或后续进程访问时只需要使用内存中现有的页面内容即可。共享页面还可以被系统预取（prefetch）。

5.2.5 节和 5.11 节将深入介绍共享页面。页面需要通过一种名为已修改页面写入（modified page writing）的机制写入磁盘。当页面从一个进程的工作集移动至名为已修改页面列表的系统范围列表时，便会执行该操作。随后这些页面会被写入磁盘或远程存储。（有关工作集和已修改页表的详情请参阅本章下文。）映射的文件页面也可以写回到磁盘上的原始位置，为此只需显式调用 FlushViewOfFile，或由内存需求发起映射页面写出器执行相应操作。

我们可以通过 VirtualFree 或 VirtualFreeEx 函数将私有页面解除提交，并/或释放地址空间。解除提交和释放这两者间的差异类似于保留和提交间的差异。解除提交的内存依然会被保留，但释放的内存将变得空闲（未提交也未保留）。

借助虚拟内存的先保留然后提交这个两步过程,可以将提交页面的操作推迟到真正需要时再进行(从而可以推迟系统中提交用量的增加,见下文),同时还可以保持虚拟连续性的便利。内存保留是一种开销相对较小的操作,因为只需要消耗非常少量的实际内存,只需要对一个相对非常小的、代表进程地址空间状态的内部数据结构进行更新或构造即可。我们将在本章下文介绍页表和虚拟地址描述符(Virtual Address Descriptor,VAD)这些数据结构。

先保留一大块空间，随后根据需要提交其中的一部分，这种做法最常见于每个线程的用户模式栈。在创建线程时，会通过保留进程地址空间中一块连续的部分来创建栈。（默认大小为1MB，不过可以调用CreateThread和CreateRemoteThread(Ex)函数更改栈大小，或针对每个可执行映像使用/STACK链接器标志来更改。）默认情况下，栈中的初始页面会被提交，下一个页面会被标记为守护页面（但不提交），它的用途是捕捉对栈的已提交部分之外其他内容的引用并对其进行扩展。

## 实验:保留的页面和已提交的页面

我们可以使用 Sysinternals 提供的 TestLimit 工具分配大量保留的或私有提交的虚拟内存。随后即可通过 Process Explorer 观察到这两者的差异。请执行如下操作。

（1）打开两个命令提示符窗口。
（2）在一个命令提示符窗口中调用 TestLimit 创建大量保留内存。

```txt
C:\temp>testlimit -r 1 -c 800

Testlimit v5.24 - test Windows limits
Copyright (C) 2012-2015 Mark Russinovich
Sysinternals - ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ____ ________________
Process ID: 18468

Reserving private bytes 1 MB at a time ...
Leaked 800 MB of reserved memory (800 MB total leaked). Lasterror: 0
The operation completed successfully.
```

（3）在另一个命令提示符窗口中创建类似数量的已提交内存。

```txt
C:\temp>testlimit -m 1 -c 800

Testlimit v5.24 - test Windows limits
Copyright (C) 2012-2015 Mark Russinovich
Sysinternals - ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ____ ________________
Process ID: 14528

Leaking private bytes 1 KB at a time ...
Leaked 800 MB of private memory (800 MB total leaked). Lasterror: 0
The operation completed successfully.
```

（4）运行任务管理器，单击 Details 选项卡，添加 Commit Size 列。
(5) 在列表中找到 TestLimit.exe 的两个实例, 随后应该能看到图 5-4 所示的界面。

![](images/page_273_image_8.webp)

<details>
<summary>text_image</summary>

File Options View
Processes Performance App history Startup Users Details Services
Name PID Status User name CPU Memory (p... Commit size Description
SystemSettings.exe 19792 Suspended pavelv 00 1,716 K 17,160 K Settings
SystemSettingsBr... 6816 Running pavelv 00 4,650 K 6,320 K System Settings Br...
taskhostw.exe 6788 Running pavelv 00 6,184 K 14,508 K Host Process for ...
taskhostw.exe 11068 Running pavelv 00 2,984 K 6,096 K Host Process for ...
Taskmgr.exe 15900 Running pavelv 01 15,224 K 18,112 K Task Manager
Testlimit.exe 18468 Running pavelv 00 788 K 1,089 K Test Windows Lim...
Testlimit.exe 14528 Running pavelv 00 784 K 821,876 K Test Windows Lim...
UevAppMonitor.e... 11916 Running pavelv 00 18,092 K 87,944 K UevAppMonitor.exe
Evcpkgsrv.exe 4448 Running pavelv 00 19,656 K 57,420 K Microsoft (R) Visu...
Video.UL.exe 10512 Suspended pavelv 00 756 K 11,712 K Video Application
vmcompute.exe 5464 Running SYSTEM 00 1,840 K 2,332 K Hyper-V Host Co...
vmms.exe 3728 Running SYSTEM 00 21,169 K 23,432 K Virtual Machine M...
Fewer details End task
</details>

图 5-4 在列表中找到 TestLimit.exe 的两个实例

(6) 请留意, 任务管理器显示了提交大小, 但无法通过计数器了解另一个 TestLimit 进程的保留内存数量。
(7) 启动 Process Explorer。
(8) 单击 Process Memory 选项卡，启用 Private Bytes 和 Virtual Size 列。
(9) 在主窗格中找到这两个 TestLimit.exe 进程，如图 5-5 所示。
（10）注意，这两个进程的虚拟大小是相同的，但只有一个进程的 Private Bytes 值与 Virtual Size 值相等。另一个 TestLimit 进程（进程 ID 为 18468）的这两个值有较大差异，主要是保留内存的缘故。我们也可以在性能监视器中查看 Process 分类下的 Virtual Bytes 和 Private Bytes 这两个计数器进行类似的比较。

![](images/page_274_image_2.webp)

<details>
<summary>text_image</summary>

Process
svchos.exe
svchost.exe
svchos.exe
svchos.exe
svchos.exe
System
System Idle Process
Susp...
System Settingsbroker.exe
taskhost.exe
taskhost.exe
Tasking.exe
Testlimit.exe
Testlml.exe
wcpoksw.exe
Adco.Ums
vmcompute.exe
vmns.exe
VsHub.exe
WavesSvc64.exe
windbg.exe
CPU Usage: 14.60% Commit Charge: 28.94% Processes: 157 Physical Usage: 23.90%
Working Set PID Description Company Name
3,056 K 2,147,540,833 K 11,832 K 3676 Host Process for Windows S... Microsoft Corporation
1,104 K 2,147,508,496 K 4,704 K 3752 Host Process for Windows S... Microsoft Corporation
1,456 K 2,147,515,644 K 4,286 K 4284 Host Process for Windows S... Microsoft Corporation
118,600 K 2,147,906,700 K 10,900 K 5388 Host Process for Windows S... Microsoft Corporation
8,508 K 2,148,148,456 K 31,328 K 6682 Host Process for Windows S... Microsoft Corporation
136 K 8,763 K 4,848 K 4
0 K 64 K 4 K 0
17,160 K 2,147,936,126K 41,268 K 15792 Testset
6,326 K 2,147,619,084 K 25,632 K 5816 System Settings Broker
14,228 K 2,147,875,212 K 21,560 K 6789 Host Process for Windows T... Microsoft Corporation
6,056 K 2,147,611,212 K 19,136 K 11068 Host Process for Windows T... Microsoft Corporation
18,032 K 2,147,966,080 K 41,532 K 15500 Task Manager
1,088 K 892,752 K 5,552 K 18468 Test Windows Limits
821,876 K 892,752 K 5,548 K 14526 Test Windows Limits
57,420 K 1,118,960 K 53,328 K 4448 Microsoft (R) Visual C++ Pac. Microsoft Corporation
11,712 K 249,169 K 21,896 K 7167 Web Application
2,332 K 2,147,522,368 K 9,844 K 5464 Hyper-V Host Compute Servi... Microsoft Corporation
23,380 K 2,147,627,928 K 39,804 K 3728 Virtual Machine Management... Microsoft Corporation
30,364 K 242,560 K 49,424 K 3160 VsHub.exe Microsoft Corporation
5,420 K 84,672 K 13,376 K 10280 Waves MasoAudio Service... Waves Audio Ltd.
13,404 K 2,147,684,140 K 31,408 K 5792 Windows GUI symbolic debu... Microsoft
</details>

图 5-5 在主窗格中找到这两个 TestLimit.exe 进程

## 5.2.2 提交用量和提交限制

在任务管理器的性能选项卡中打开内存页面，已提交标签下显示了两个数字。内存管理器会在全局范围内追踪私有提交内存用量，这个数量也叫作提交量（commitment 或 commit charge）。这个数值对应前一个数字，代表系统中已提交虚拟内存的总量。

还有一个系统范围的限制，名为系统提交限制，或可简单将其称为提交限制（commit limit），它限制了任何时间里能够提交的虚拟内存量。该限制对应着当前所有页面文件的总大小，外加可被操作系统使用的物理内存总量。任务管理器已提交标签下显示的第二个数字便是该值。内存管理器可以自动扩展一个或多个页面文件，借此增加提交限制，但前提是这些页面文件尚未达到已配置的大小上限。

提交用量和系统提交限制的详细介绍见 5.7.7 节。

## 5.2.3 锁定到内存

一般来说，最好由内存管理器自行决定要将哪些页面驻留在物理内存中。然而一些特殊情况下可能需要由应用程序或设备驱动程序将页面锁定在物理内存中。页面可通过如下两种方式锁定到内存中。

（1）Windows 应用程序调用 VirtualLock 函数锁定自己进程工作集中的页面。使用这种机制锁定的页面会始终驻留在物理内存中，直到被明确解除锁定或锁定它的进程被终止。一个进程可以锁定的页面数量最大值无法超过“其最小工作集大小减去 8 个页面”。如果进程需要锁定更多页面，可以通过 SetProcessWorkingSetSizeEx 函数（见 5.12.4 节）增加自己的工作集最小值。
（2）设备驱动程序可以调用 MmProbeAndLockPages、MmLockPagableCodeSection、MmLockPagableDataSection 或 MmLockPagableSectionByHandle 这几个内核模式函数来实现锁定。使用这种机制锁定的页面会始终驻留在物理内存中，直到被明确解除锁定。上述后 3 个 API 可以对能够锁定到内存中的页面数量不加限制，因为在驱动程序首次加载时就已经获得了可用的驻留页面数量。这也可以确保不会因为超量锁定导致系统崩溃。对于第一个 API，必须首先获取用量配额，否则该 API 会返回失败状态。

## 5.2.4 分配的粒度

Windows 会将保留的进程地址空间中的每个区域与完整边界的开始位置对齐，这个边界由系统分配的粒度值所定义，可通过 Windows 的 GetSystemInfo 或 GetNativeSystemInfo 函数获取。该值为 64KB，内存管理器可以通过这样的粒度高效率地分配元数据（如 VAD、位图等），进而支持各种进程操作。此外，如果未来的处理器开始支持更大的页面大小（例如高达 64KB），若需要支持这样的处理器，或所增加的索引缓存需要在整个系统范围内实现从物理到虚拟的页面对齐，对于已经假定了这种分配对齐方式的应用程序需要进行改动的风险也随之降低。

![](images/page_275_image_4.webp)

注意 Windows 的内核模式代码并不受这样的限制。此类代码可以用单个页面的粒度来保留内存（不过鉴于前文曾经提到的原因，这种能力并未暴露给设备驱动程序）。这种粒度主要用于更紧凑地包装 TEB 分配。因为该机制仅限内部使用，如果以后的平台需要使用不同的值，也可以通过更改代码轻松实现。另外为了在 x86 系统上支持 16 位和 MS-DOS 应用程序，内存管理器还为 MapViewOfFileEx API 提供了 MEM\_DOS\_LIM 标志，可以用它强制使用单页面粒度。

最后，当地址空间的某个区域被保留后，Windows 会确保该区域的大小和基址始终是系统页面大小的整数倍，无论最终的大小到底是多少。例如，因为 x86 系统使用 4KB 的页面，如果试图保留 18KB 大小的内存区域，那么在 x86 系统中最终实际保留的数量将是 20KB。如果为这 18KB 的区域指定了 3KB 为基址，那么最终实际保留的数量会是 24KB。注意，随后该分配的 VAD 的对齐方式和长度也将按照 64KB 进行取整，进而导致超出的部分无法访问。

## 5.2.5 共享内存和映射文件

与大部分现代化操作系统类似，Windows 提供了一种在多个进程和操作系统之间共享内存的机制。共享内存可以被定义为一种能被超过一个进程可见，或存在于超过一个进程虚拟地址空间中的内存。举例来说，如果两个进程使用了同一个 DLL，那么此时更合理的做法是将引用该 DLL 的代码页面加载到物理内存中，但只加载一次，并在所有映射该 DLL 的进程之间共享这些页面，如图 5-6 所示。

![](images/page_275_image_9.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Process_A["进程A"]
    A1["Keme132 dll代码"]
    A2["EXE代码"]
  end

  subgraph Process_B["进程B"]
    B1["Keme132 dll代码"]
    B2["EXE代码"]
    B3["进程B代码"]
    B4["进程A代码"]
  end

  A1 -.-> B1
  A2 -.-> B1
  B1 -.-> B3
  B3 -.-> B4
  B4 -.-> B1
```
</details>

图 5-6 进程之间共享内存

每个进程依然可以通过自己的私有内存区域存储私有数据，但 DLL 代码和未修改的数据页面依然可以放心共享。正如下文将要解释的那样，此类共享可以自动进行，因为可执行映像 [EXE 和 DLL 文件，以及诸如屏幕保护程序（Screen Saver，SCR）等其他多种类型的内容，虽然名称不同，但本质上依然是 DLL] 的代码页面将以 “仅执行” 的方式映射，可写页面则会映射为写入时复制（见 5.2.8 节）。

图 5-6 显示了通过不同映像运行的两个进程，它们共享了一个只映射到物理内存一次的 DLL。本例中的映像（EXE）代码本身并未共享，因为两个进程运行了不同映像。而 EXE 代码其实可以在相同映像运行的两个进程之间共享，例如通过 Notepad.exe 运行的两个或更多进程。

内存管理器中用于实现共享内存的底层原语名为区域对象（section object），在 Windows API 中它是通过文件映射对象的形式暴露的。区域对象的内部结构和实现参见 5.11 节。

内存管理器中的这种基础原语可用于映射位于主内存、页面文件，或应用程序希望像访问内存那样访问的某些其他文件中的虚拟地址。一个区域可被一个或多个进程打开，换句话说，区域对象并不一定等同于共享内存。

区域对象可连接至磁盘上打开的文件（名为映射文件），或连接至提交的内存（借此提供共享内存）。映射至提交内存的区域也叫作页面文件支撑的区域，因为当物理内存产生这样的需求时，页面会被写入页面文件（而非写入映射文件）。（因为 Windows 可以在没有页面文件的情况下运行，页面文件支撑的区域可能实际上是由物理内存“支撑”的。）与任何对用户模式可见的空页面（例如私有提交页面）类似，为确保不泄露敏感数据，共享的提交页面在首次被访问时始终会用零填充。

若要创建区域对象，请调用 Windows 的 CreateFileMapping、CreateFileMappingFromApp 或 CreateFileMappingNuma(Ex)函数，指定要映射到的、之前打开的文件句柄（对于页面文件支撑的区域，可指定 INVALID\_HANDLE\_VALUE），并提供可选的名称和安全描述符。如果该区域有名称，其他进程即可使用 OpenFileMapping 或 CreateFileMapping\*函数打开它。或者可以通过句柄的继承（打开或创建句柄时指定该句柄是可继承的），或通过句柄的复制（使用 DuplicateHandle）允许对区域对象的访问。设备驱动程序也可以通过 ZwOpenSection、ZwMapViewOfSection 和 ZwUnmapViewOfSection 函数操作区域对象。

区域对象可以引用比进程地址空间大很多的文件。（如果区域对象由页面文件支撑，那么页面文件/物理内存中必须有足够的空间来包含该对象。）若要访问一个非常大的区域对象，进程只能映射该区域对象中自己实际需要的部分（这个“部分”也可以称为区域视图），为此需要调用 MapViewOfFile(Ex)、MapViewOfFileFromApp 或 MapViewOfFileExNuma 函数，并指定要映射的范围。映射的视图可以帮助进程节约地址空间，因为只需要将区域对象中实际需要的视图映射至内存。

通过让映射文件以内存中数据的形式出现在地址空间中，Windows 应用程序可以使用映射文件方便地执行文件 I/O 操作。用户应用程序并非区域对象的唯一使用者，映像加载器也可以使用区域对象将可执行映像、DLL 以及设备驱动程序映射到内存中，缓存管理器可以使用区域对象访问缓存文件中的数据。（有关缓存管理器与内存管理器集成方式的详细信息，请参阅卷 2 第 14 章。）5.11 节还将从地址转换和内部数据结构的角度详细介绍共享内存区域的实现。

## 实验:查看内存映射文件

我们可以使用 Process Explorer 列出进程中的内存映射文件。为此，请配置该工具的底部窗格显示 DLL 视图（打开 View 菜单，选择 Lower Pane View，随后选择 DLLs）。请注意，这里不仅可以显示 DLL 列表，还可以显示进程地址空间中的所有内存映射文件。其中会包含一些 DLL，一个所运行的映像文件（EXE），此外可能还有其他项代表内存映射数据文件。

图 5-7 所示的 Process Explorer 截图显示了一个使用多个不同内存映射来访问待检查内存转储文件的 WinDbg 进程。与大部分 Windows 程序类似，它（或它所用的任何一个 Windows DLL）也会使用内存映射来访问 Windows 数据文件 Locale.nls，这个文件是 Windows 国际化支持的一部分。

![](images/page_277_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  Start["Start"] --> CPU["CPU"]
  CPU --> Private_Bytes["Private Bytes"]
  PrivateBytes["Private Bytes"] --> Virtual_Size["Virtual Size"]
  VirtualSize["Virtual Size"] --> Working_Set["Working Set"]
  WorkingSet["Working Set"] --> PID["PID Description"]
  PID --> Company_Name["Company Name"]
  
  %% Processing Flow
  %%Start1["Start Process"] --> CPU
  %%Start2["Start Process"] --> PC0_01["0.01\n2.483 K\n2.147,523,352 K\n10,072 K\n5464 Hyper-V Host Compute Servi...\nMicrosoft Corporation"]
  %%Start3["Start Process"] --> PC0_04["0.04\n161,003 K\n1,217,132 K\n181,664 K\n15148 Vutual Machine Connection\nMicrosoft Corporation"]
  %%Start4["Start Process"] --> PC0_03["0.03\n23,808 K\n2,147,650,468 K\n43,220 K\n3726 Vutual Machine Management...\nMicrosoft Corporation"]
  %%Start5["Start Process"] --> PC0_15["1.15\n21,203 K\n2,147,628,936 K\n35,272 K\n12315 Vutual Machine Worker Proc...\nMicrosoft Corporation"]
  %%Start6["Start Process"] --> PC0_20["0.20\n33,183 K\n241,262 K\n49,504 K\n3160 VaHub.exe\nMicrosoft Corporation"]
  %%Start7["Start Process"] --> PC0_71["0.71\n5,344 K\n90,816 K\n14,329 K\n10280 Waves Macs/Audio Service...\nWaves Audio Ltd."]
  %%Start8["Start Process"] --> PC0_11["1.11\n26,568 K\n251,868 K\n58,720 K\n477V/Memory\nNaArch.exe"]
  
  %%Process Flow
  %%Start1["Process Start"] --> PC0_1
  %%Start2["Process Start"] --> PC0_2
  %%Start3["Process Start"] --> PC0_3
  %%Start4["Process Start"] --> PC0_4
  %%Start5["Process Start"] --> PC0_5
  %%Start6["Process Start"] --> PC0_6
  %%Start7["Process Start"] --> PC0_7
  %%Start8["Process Start"] --> PC0_8
  %%Start9["Process Start"] --> PC0_9
  %%Start10["Process Start"] --> PC0_10
  %%Start11["Process Start"] --> PC0_11
  %%Start12["Process Start"] --> PC0_12
  %%Start13["Process Start"] --> PC0_13
  %%Start14["Process Start"] --> PC0_14
  %%Start15["Process Start"] --> PC0_15
  %%Start16["Process Start"] --> PC0_16
  %%Start17["Process Start"] --> PC0_17
  %%Start18["Process Start"] --> PC0_18
  %%Start19["Process Start"] --> PC0_19
  %%Start20["Process Start"] --> PC0_20
  %%Start21["Process Start"] --> PC0_21
  %%Start22["Process Start"] --> PC0_22
  %%Start23["Process Start"] --> PC0_23
  %%Start24["Process Start"] --> PC0_24
  %%Start25["Process Start"] --> PC0_25
  %%Start26["Process Start"] --> PC0_26
  %%Start27["Process Start"] --> PC0_27
  %%Start28["Process Start"] --> PC0_28
  %%Start29["Process Start"] --> PC0_29
  %%Start30["Process Start"] --> PC0_30
  %%Start31["Process Start"] --> PC0_31
  %%Start32["Process Start"] --> PC0_32
  %%Start33["Process Start"] --> PC0_33
  %%Start34["Process Start"] --> PC0_34
  %%Start35["Process Start"] --> PC0_35
  %%Start36["Process Start"] --> PC0_36
  %%Start37["Process Start"] --> PC0_37
  %%Start38["Process Start"] --> PC0_38
  %%Start39["Process Start"] --> PC0_39
  %%Start40["Process Start"] --> PC0_40
  %%Start41["Process Start"] --> PC0_41
  %%Start42["Process Start"] --> PC0_42
  %%Start43["Process Start"] --> PC0_43
  %%Start44["Process Start"] --> PC0_44
  %%Start45["Process Start"] --> PC0_45
  %%Start46["Process Start"] --> PC0_46
  %%Start47["Process Start"] --> PC0_47
  %%Start48["Process Start"] --> PC0_48
  %%Start49["Process Start"] --> PC0_49
  %%Start50["Process Start"] --> PC0_50
  %%Start51["Process Start"] --> PC0_51
  %%Start52["Process Start"] --> PC0_52
  %%Start53["Process Start"] --> PC0_53
  %%Start54["Process Start"] --> PC0_54
  %%Start55["Process Start"] --> PC0_55
  %%Start56["Process Start"] --> PC0_56
  %%Start57["Process Start"] --> PC0_57
  %%Start58["Process Start"] --> PC0_58
  %%Start59["Process Start"] --> PC0_59
  %%Start60["Process Start"] --> PC0_60
  %%Start61["Process Start"] --> PC0_61
  %%Start62["Process Start"] --> PC0_62
  %%Start63["Process Start"] --> PC0_63
  %%Start64["Process Start"] --> PC0_64
  %%Start65["Process Start"] --> PC0_65
  %%Start66["Process Start"] --> PC0_66
  %%Start67["Process Start"] --> PC0_67
  %%Start68["Process Start"] --> PC0_68
  %%Start69["Process Start"] --> PC0_69
  %%Start70["Process Start"] --> PC0_70
  %%Start71["Process Start"] --> PC0_71
  %%Start72["Process Start"] --> PC0_72
  %%Start73["Process Start"] --> PC0_73
  %%Start74["Process Start"] --> PC0_74
  %%Start75["Process Start"] --> PC0_75
  %%Start76["Process Start"] --> PC0_76
  %%Start77["Process Start"] --> PC0_77
  %%Start78["Process Start"] --> PC0_78
  %%Start79["Process Start"] --> PC0_79
  %%Start80["Process Start"] --> PC0_80
  %%Start81["Process Start"] --> PC0_81
  %%Start82["Process Start"] --> PC0_82
  %%Start83["Process Start"] --> PC0_83
  %%Start84["Process Start"] --> PC0_84
  %%Start85["Process Start"] --> PC0_85
  %%Start86["Process Start"] --> PC0_86
  %%Start87["Process Start"] --> PC0_87
  %%Start88["Process Start"] --> PC0_88
  %%Start89["Process Start"] --> PC0_89
  %%Start90["Process Start"] --> PC0_90
  %%Start91["Process Start"] --> PC0_91
  %%Start92["Process Start"] --> PC0_92
  %%Start93["Process Start"] --> PC0_93
  %%Start94["Process Start"] --> PC0_94
  %%Start95["Process Start"] --> PC0_95
  %%Start96["Process Start"] --> PC0_96
  %%Start97["Process Start"] --> PC0_97
  %%Start98["Process Start"] --> PC0_98
  %%Start99["Process Start"] --> PC0_99
  %%End1["End Process"] --> CPU
  %%End2["End Process"] --> PC0_1
  %%End3["End Process"] --> PC0_2
  %%End4["End Process"] --> PC0_3
  %%End5["End Process"] --> PC0_4
  %%End6["End Process"] --> PC0_5
  %%End7["End Process"] --> PC0_6
  %%End8["End Process"] --> PC0_7
  %%End9["End Process"] --> PC0_8
  %%End10["End Process"] --> PC0_9
  %%End11["End Process"] --> PC0_10
  %%End12["End Process"] --> PC0_11
  %%End13["End Process"] --> PC0_12
  %%End14["End Process"] --> PC0_13
  %%End15["End Process"] --> PC0_14
  %%End16["End Process"] --> PC0_15
  %%End17["End Process"] --> PC0_16
  %%End18["End Process"] --> PC0_17
  %%End19["End Process"] --> PC0_18
  %%End20["End Process"] --> PC0_19
  %%End21["End Process"] --> PC0_20
  %%End22["End Process"] --> PC0_21
  %%End23["End Process"] --> PC0_22
  %%End24["End Process"] --> PC0_23
  %%End25["End Process"] --> PC0_24
  %%End26["End Process"] --> PC0_25
  %%End27["End Process"] --> PC0_26
  %%End28["End Process"] --> PC0_27
  %%End29["End Process"] --> PC0_28
  %%End30["End Process"] --> PC0_29
  %%End31["End Process"] --> PC0_30
  %%End32["End Process"] --> PC0_31
  %%End33["End Process"] --> PC0_32
  %%End34["End Process"] --> PC0_33
  %%End35["End Process"] --> PC0_34
  %%End36["End Process"] --> PC0_35
  %%End37["End Process"] --> PC0_36
  %%End38["End Process"] --> PC0_37
  %%End39["End Process"] --> PC0_38
  %%End40["End Process"] --> PC0_39
  %%End41["End Process"] --> PC0_40
  %%End42["End Process"] --> PC0_41
  %%End43["End Process"] --> PC0_42
  %%End44["End Process"] --> PC0_43
  %%End45["End Process"] --> PC0_44
  %%End46["End Process"] --> PC0_45
  %%End47["End Process"] --> PC0_46
  %%End48["End Process"] --> PC0_47
  %%End49["End Process"] --> PC0_48
  %%End50["End Process"] --> PC0_49
  %%End51["End Process"] --> PC0_50
  %%End52["End Process"] --> PC0_51
  %%End53["End Process"] --> PC0_52
  %%End54["End Process"] --> PC0_53
  %%End55["End Process"] --> PC0_54
  %%End56["End Process"] --> PC0_55
  %%End57["End Process"] --> PC0_56
  %%End58["End Process"] --> PC0_57
  %%End59["End Process"] --> PC0_58
  %%End60["End Process"] --> PC0_59
  %%End61["End Process"] --> PC0_60
  %%End62["End Process"] --> PC0_61
  %%End63["End Process"] --> PC0_62
  %%End64["End Process"] --> PC0_63
  %%End65["End Process"] --> PC0_64
  %%End66["End Process"] --> PC0_65
  %%End67["End Process"] --> PC0_66
  %%End68["End Process"] --> PC0_67
  %%End69["End Process"] --> PC0_68
  %%End70["End Process"] --> PC0_69
  %%End71["End Process"] --> PC0_70
  %%End72["End Process"] --> PC0_71
  %%End73["End Process"] --> PC0_72
  %%End74["End Process"] --> PC0_73
  %%End75["End Process"] --> PC0_74
  %%End76["End Process"] --> PC0_75
  %%End77["End Process"] --> PC0_76
  %%End78["End Process"] --> PC0_77
  %%End79["End Process"] --> PC0_78
  %%End80["End Process"] --> PC0_79
  %%End81["End Process"] --> PC0_80
  %%End82["End Process"] --> PC0_81
  %%End83["End Process"] --> PC0_82
  %%End84["End Process"] --> PC0_83
  %%End85["End Process"] --> PC0_84
  %%End86["End Process"] --> PC0_85
  %%End87["End Process"] --> PC0_86
  %%End88["End Process"] --> PC0_87
  %%End89["End Process"] --> PC0_88
  %%End90["End Process"] --> PC0_89
  %%End91["End Process"] --> PC0_90
  %%End92["End Process"] --> PC0_91
  %%End93["End Process"] --> PC0_92
  %%End94["End Process"] --> PC0_93
  %%End95["End Process"] --> PC0_94
  %%End96["End Process"] --> PC0_95
  %%End97["End Process"] --> PC0_96
  %%End98["End Process"] --> PC0_97
  %%End99["End Process"] --> PC0_98
  %%End100["End Process"] --> PC0_99
```
</details>

图 5-7 Process Explorer 截图

我们也可以搜索内存映射文件，为此请打开 Find 菜单并选择 Find Handle or DLL（或按快捷键 Ctrl+F）。如果试图确定哪个进程正在使用打算替换的 DLL 或内存映射文件，该功能会显得非常有用。

## 5.2.6 保护内存

正如第 1 章所介绍的，Windows 提供了内存保护功能，这样用户进程就无法有意或无意破坏其他进程或操作系统的地址空间。Windows 主要通过下列 4 种方式提供这样的保护。

（1）被内核模式系统组件使用的系统范围内的全部数据结构和内存池只能在内核模式下访问。用户模式线程无法访问此类页面。如果试图访问，硬件会生成错误，同时内存管理器会向线程报告访问冲突。
（2）每个进程都有一个独立、受保护的私有地址空间，属于其他进程的任何线程均无法访问该空间。就算共享内存也不例外，因为每个进程必须使用位于自己虚拟地址空间范围内的地址来访问共享的内存区域。唯一的例外是:如果另一个进程对该进程对象具备虚拟内存的读写访问权限（或具备 SeDebugPrivilege 特权），此时将可以使用 ReadProcessMemory 或 WriteProcessMemory 函数。线程每次引用一个地址时，虚拟内存硬件将与内存管理器一起将虚拟地址解读并转换为物理地址。通过对虚拟地址的转换方式加以控制，Windows 即可确保一个进程中运行的线程无法不当地访问属于另一个进程的页面。

（3）除了上述虚拟到物理地址转换机制所暗含的保护，Windows 可支持的所有处理器还可提供一些硬件控制的内存保护机制，例如读写、只读等。（此类保护机制的具体细节依处理器的不同而异。）例如，一个进程地址控件中的代码页可被标记为只读，进而可以防止用户线程修改该代码页。表 5-3 列出了 Windows API 所定义的内存保护选项。（可参阅 VirtualProtect、VirtualProtectEx、VirtualQuery 和 VirtualQueryEx 函数的文档。）

表 5-3 Windows API 所定义的内存保护选项

| 属性 | 描述 |
| --- | --- |
| PAGE_NOACCESS | 对该区域的任何读取、写入或代码执行尝试均会导致访问冲突 |
| PAGE_READONLY | 对内存的写入尝试(以及在支持“不可执行”的处理器上执行其中的代码)会导致访问冲突,但允许读取操作 |
| PAGE_READWRITE | 页面可读取、可写入,但不可执行 |
| PAGE_EXECUTE | 对该区域内存中代码的写入尝试会导致访问冲突,但执行(以及在所有现有处理器上进行的读取操作)代码是允许的 |
| PAGE_EXECUTE_READ* | 对该区域内存的写入尝试会导致访问冲突,但允许执行和读取 |
| PAGE_EXECUTE_READWRITE* | 页面可读取、可写入、可执行。任何访问尝试均可成功 |
| PAGE_WRITECOPY | 对该区域中内存的写入尝试会导致系统为进程提供该页面的一个副本。在支持“不可执行”的处理器上,对该区域内存中代码的执行尝试会导致访问冲突 |
| PAGE_EXECUTE_WRITECOPY | 对该区域中内存的写入尝试会导致系统为进程提供该页面的一个私有副本。允许读取和执行该区域中的代码(此时不创建副本) |
| PAGE_GUARD | 试图读取或写入防护页面(guard page)将产生EXCEPTION_GUARD_PAGE异常,并关闭该页面的受防护状态。因此防护页面可以充当一种一次性报警器。请注意,该标志可与本表中除PAGE_NOACCESS外的任何其他页面保护标志一起使用 |
| PAGE_NOCACHE | 使用未被缓存的物理内存。通常不建议这样做,但设备驱动程序可能会用到,例如在不使用缓存的情况下映射视频帧缓冲区 |
| PAGE_WRITECOMBINE | 可实现写合并(write-combined)内存访问。启用后,处理器将不缓存内存写操作(可能产生相比缓存内存写操作时更多的内存流量),但会尽可能对内存写请求进行合并以优化性能。举例来说,如果要对同一个地址执行多个写操作,则只进行最新的写操作。对多个相邻地址进行的多个写操作也可能用类似方式合并成一个大的写操作。常规应用程序通常不会这样做,但设备驱动程序可能会用到,例如以写合并的方式映射视频帧缓冲区 |
| PAGE_TARGETS_INVALID和PAGE_TARGETS_NO_UPDATE(Windows 10和Windows Server2016) | 这些值控制了页面中可执行代码的控制流防护(Control Flow Guard,CFG)行为。这两个常量具备相同的值,但会用在不同调用中,在本质上起到了开关的作用。PAGE_TARGETS_INVALID意味着间接调用应当让CFG失败并让进程崩溃。PAGE_TARGETS_NO_UPDATE可以允许VirtualProtect调用更改页面范围以允许执行但不更新CFG状态。有关CFG的详细信息参见第7章 |

\*“不可执行”保护适用于具备相应硬件支持的处理器（例如所有x64处理器），但较老的x86处理器不支持。如果不支持，可将“执行”理解为“读取”。

（4）共享内存区域对象具备标准的 Windows 访问控制列表（Access Control List，ACL），进程试图打开该对象时会检查 ACL，因此可限制仅允许具备相应权限的进程访问共享内存。当线程创建一个用于包含映射文件的区域时，也可以应用访问限制。若要创建这样的区域，线程必须至少对底层文件对象具备读取访问权限，否则操作会失败。

当线程成功打开指向区域的句柄后，其所能执行的操作依然受制于内存管理器和前文提到的、基于硬件的页保护机制。线程可以针对区域中的虚拟页面更改页面级别的保护，但前提是这种改动不会违反该区域对象 ACL 中的权限要求。例如，内存管理器允许线程将只读区域的页更改为具备写时复制访问权限，但无法改为读写访问权限。允许改为写时复制访问权限，这是因为这不会影响到共享了该数据的其他进程。

## 5.2.7 数据执行保护

数据执行保护（Data Execution Prevention，DEP）即不可执行（No-execute，NX）页面保护，会在试图将控制权传递给标记为“不可执行”的页面中所包含的指令时产生访问错误。借此可防止某些类型的恶意软件利用系统bug执行位于数据页面（例如栈）中的代码。DEP还能发现编写不够完善的软件，这类软件可能未给想要执行的代码所在页面设置正确的权限。如果是在内核模式下试图执行“不可执行”页面中包含的代码，系统会崩溃，此时的错误检查代码为 ATTEMPTED\_EXECUTE\_OF\_NOEXECUTE\_MEMORY(0xFC)。（关于这些代码的解释，请参阅卷2第15章。）如果用户模式下出现这种情况，试图执行非法引用的线程会收到 STATUS\_ACCESS\_VIOLATION(0xC0000005)异常。如果进程需要分配可执行的内存，则必须明确标记出这样的页面，例如在页面粒度的内存分配函数中指定 PAGE\_EXECUTE、PAGE\_EXECUTE\_READ、PAGE\_EXECUTE\_READWRITE 或 PAGE\_EXECUTE\_WRITECOPY 标志。

在支持 DEP 的 32 位 x86 系统中，会使用页表项（Page Table Entry，PTE）中的第 63 位将页面标记为不可执行。因此 DEP 功能只能在处理器运行于物理地址扩展（Physical Address Extension，PAE）模式时才能使用，原因在于不使用 PAE 时页表项只有 32 位宽（见 5.6.1 节）。进而为了在 32 位系统上支持硬件 DEP，需要加载 PAE 内核（%SystemRoot%\System32\Ntkrnlpa.exe），这也是 x86 系统上唯一支持的内核。

ARM 系统中，DEP 已被设置为 AlwaysOn（始终启用）。

在 64 位版 Windows 中，这种执行保护会始终应用于所有 64 位进程和设备驱动程序，只能通过将 nxBCD 选项设置为 AlwaysOff 的方式将其禁用。针对 32 位程序的执行保护依赖系统配置设置，下文很快会介绍。在 64 位 Windows 中，执行保护会应用给线程栈（用户模式和内核模式）、未明确标记为可执行的用户模式页面、内核换页池以及内核会话池。有关内核内存池的介绍参见 5.3 节。不过在 32 位 Windows 中，执行保护将仅应用于线程栈和用户模式页面，而不会应用于内核换页池和内核会话池。

是否为 32 位进程应用执行保护，这取决于 BCD nx 选项的值。要更改该设置，请打开 Performance Options 对话框的 Data Execution Prevention 选项卡（见图 5-8）。（若要打开该对话框，请右击此电脑图标，选择 Properties，单击 Advanced System Settings 选项，随后选择 Performance

![](images/page_279_image_7.webp)

<details>
<summary>text_image</summary>

Performance Options
Visual Effects Advanced Data Execution Prevention
● Data Execution Prevention (DEP) helps protect against damage from viruses and other security threats. How does it wpr?
● Turn on DEP for essential Windows programs and services only
○ Turn on DEP for all programs and services except those | select:
Add...
Remove
Your computer's processor supports hardware-based DEP.
OK Cancel Apply
</details>

图 5-8 Data Execution Prevention  
选项卡设置

Settings。) 在 Performance Options 对话框中配置不执行保护时，即可将 BCD nx 选项设置为相应的值。表 5-4 列出了该选项不同的值，以及它们在 Data Execution Prevention 选项卡下对应的设置。注册表 HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers 键下的值列出了不应用执行保护的 32 位应用程序，此处值的名称是可执行文件的完整路径，值的数据需要设置为 DisableNXShowUI。

表 5-4 BCD nx 值

| BCD nx 值 | 对应的 Data Execution Prevention 选项卡设置 | 解释 |
| --- | --- | --- |
| OptIn | 仅为基本的 Windows 程序和服务启用 DEP | 可为核心 Windows 系统映像启用 DEP。可以让 32 位进程在运行期间动态配置 DEP |
| OptOut | 为除下列选定程序之外的所有程序和服务启用 DEP | 可以为除了选定内容外的所有可执行文件启用 DEP。可以让 32 位进程在运行期间动态配置 DEP。可为 DEP 启用系统兼容性修复 |
| AlwaysOn | 该设置没有对应的图形界面选项 | 可为所有组件启用 DEP,但无法排除特定应用程序。可禁止 32 位进程动态配置 DEP 并禁止系统兼容性修复 |
| AlwaysOff | 该设置没有对应的图形界面选项 | 可彻底禁用 DEP(不推荐)。此外还可禁止 32 位进程动态配置 DEP |

在客户端版本 Windows（64 位和 32 位）中，32 位进程的执行保护默认配置下仅应用于核心 Windows 操作系统可执行文件，即将 nx BCD 选项设置为 OptIn。因为某些 32 位应用程序需要执行的代码可能位于未明确标记为可执行的页面中，这样的默认设置不会导致此类程序无法运行，例如自提取或自打包的应用程序。在 Windows Server 系统中，32 位进程的执行保护默认配置下会应用给所有 32 位程序，即 nx BCD 选项被设置为 OptOut。

就算强制启用 DEP，应用程序依然可以通过其他方式为自己的映像禁用 DEP。例如，无论启用哪种执行保护选项，映像加载器都会向已知的复制保护机制（如 SafeDisc 和 SecuROM）验证可执行文件的签名，并通过禁用执行保护提供与电脑游戏等较老的复制保护软件的兼容性。（有关映像加载器的介绍参见第 3 章。）

## 实验:查看进程受到的 DEP 保护

Process Explorer 可以显示系统中所有进程的当前 DEP 状态，例如进程是否被设置为 OptIn 或是否受到永久保护。要查看进程的 DEP 状态，请右击进程树中的任何列，选择 Select Columns，随后在 Process Image 选项卡上选择 DEP Status。该列会显示如下 3 种值。

(1) DEP (permanent)。意味着进程因为是“重要的 Windows 程序或服务”而启用了 DEP。
(2) DEP。意味着进程通过设置为 OptIn 而启用了 DEP。这可能是由于所有 32 位进程通过系统级策略 “OptIn” 启用了 DEP，也可能是由于诸如 SetProcessDEPPolicy 这种 API 调用而启用了 DEP，或由于构建映像时设置了/NXCOMPAT 链接器标志。
(3) 不显示。如果某进程的该列未显示任何信息, 意味着由于系统级策略、显示API调用或填充码而禁用了DEP。

此外，为兼容老版本 Active Template Library（ATL）库（7.1 或更老版本），Windows 内核还提供了一种 ATL 形式转换（thunk）模拟环境。该环境可检测曾导致 DEP 异常的 ATL 形式转换代码序列并模拟预期操作。应用程序开发者可以使用最新的 Microsoft C++ 编译器指定/NXCOMPAT 标志（借此可在 PE 头中设置 IMAGE\_DLLCHARACTERISTICS\_NX\_COMPAT 标志），借此请求不应用这种 ATL 形式转换模拟，进而告诉系统该可执行文件完全支持 DEP。注意，如果设置了 AlwaysOn 值，ATL 形式转换模拟将被永远禁用。

最后，如果设置为 OptIn 或 OptOut 模式的系统执行的是 32 位进程，SetProcessDEPPolicy 函数将允许进程动态地禁用 DEP 或永久启用。如果通过该 API 启用，在该进程的生命周期内，DEP 将无法通过编程的方式禁用。如果映像在编译时未使用/NXCOMPAT 标志，该函数还可用于动态地禁用 ATL 形式转换模拟。对于 64 位进程或使用 AlwaysOff 或 AlwaysOn引导的系统，该函数将始终返回一个失败。GetProcessDEPPolicy 函数还可返回 32 位进程的每个进程 DEP 策略 DEP（在 64 位系统中会失败，因为 64 位系统中该策略始终是启用的），而 GetSystemDEPPolicy 则可用于返回表 5-3 所示的相应的值。

## 5.2.8 写入时复制

写入时复制（copy-on-write）页面保护是一种优化机制，内存管理器可以借此节约物理内存。当进程为区域对象映射的写入时复制视图包含读写页面时，内存管理器会对这些页面的复制延迟到向页面中写入数据时，而非在映射视图的同时创建进程的私有副本。例如，在图 5-9 中，两个进程共享了 3 个页面，每个页面均标记为写入时复制，但这两个进程都不会试图修改页面中的任何数据。

![](images/page_281_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Process_A["进程A"]
  A1["初始状态"] --> A2["层间状态"]
  A2 --> A3["中间状态"]
  A3 --> A4["后端状态"]
  A4 --> A5["最终状态"]
  end

  subgraph Process_B["进程B"]
  B1["原始数据"] --> B2["原始数据"]
  B2 --> B3["原始数据"]
  B3 --> B4["原始数据"]
  end

  Process_A ==> A2
  Process_A ==> A3
  Process_A ==> A4
  Process_A ==> A5

  Process_B ==> B1
  Process_B ==> B2
  Process_B ==> B3
  Process_B ==> B4
```
</details>

图 5-9 写入时复制 “之前”

如果任何一个进程中的线程向页面写入数据，则会产生内存管理错误。内存管理器可以检测到该写入操作会作用于一个“写入时复制”页面，因此，此时并不会将这个错误报告为访问冲突，而是会执行下列操作。

（1）在物理内存中分配一个新的读写页面。
(2) 将原页面中的内容复制到这个新建页面。
(3) 更新该进程中对应的页面映射信息（具体解释详见本章下文），使其指向新位置。
(4) 解除异常, 导致生成了上述错误的指令得以重新执行。

这次写操作将能成功进行。然而，新复制的页面对之前执行写操作的进程来说是私有的，该页面对依然共享着写入时复制页面的其他进程是不可见的，如图 5-10 所示。每个试图写入这个共享页面的新进程都会获得自己的私有副本。

![](images/page_281_image_14.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Process_A["进程A"]
  A1["原始数据"] --> A2["原始数据"]
  A1 --> A3["原始数据"]
  A2 --> A4["页面1"]
  A2 --> A5["页面2"]
  A3 --> A6["页面3"]
  A4 --> A7["页面2副本及改动"]
  A5 --> A7
  A6 --> A7
  end

  subgraph Process_B["进程B"]
  B1["原始数据"] --> B2["原始数据"]
  B2 --> B3["修改后的数据"]
  B3 --> B4["原始数据"]
  end

  Process_A ==> RAM["RAM"]
  RAM ==> Process_B
```
</details>

图 5-10 写入时复制 “之后”

写入时复制机制的一种应用方式是在调试器中实现对断点的支持。例如，默认情况下，代码页面在启动时都是“仅执行”的。然而如果程序员在调试程序时设置了断点，调试器必须在代码中添加断点指令。为此，调试器首先会将页面的保护方式改为PAGE\_EXECUTE\_READWRITE，随后更改指令流。由于代码页面是已映射区域的一部分，内存管理器会为设置了断点的进程创建页面的私有副本，而其他进程依然可以使用未修改的代码页面。

写入时复制是惰性计算（lazy evaluation）技术的一个范例，内存管理器会尽可能频繁地使用该技术。惰性计算算法可在绝对必要前避免执行开销昂贵的操作。如果永远不需要执行这种操作，就无须为它浪费哪怕一点时间。

若要查看写入时复制的错误速率，可在性能监视器工具中查看 Memory 分类下的 Write Copies/Sec 性能计数器。

## 5.2.9 地址窗口扩展

虽然 32 位版 Windows 最多可以支持 64GB 物理内存（见表 2-2），但每个 32 位用户进程默认只能获得 2GB 的虚拟地址空间。（如果使用 BCD 的 increaseuserva 选项可将其增大至 3GB，详见 5.5 节。）如果应用程序需要让一个进程能够轻松使用超过 2GB（或 3GB）的数据，也可通过文件映射的方式实现，借此将自己地址空间的一部分重新映射到大文件的不同部分。然而每次重映射会产生大量换页操作。

为了改善性能（并提供更细化的控制），Windows 提供了一组名为地址窗口扩展（Address Windowing Extension，AWE）的函数。这些函数可以让进程分配超过其虚拟地址空间可代表数量的物理内存。随后即可随时将自己虚拟地址空间的一部分映射到物理内存中所选择的部分，借此访问这些物理内存。

通过 AWE 函数，我们可以通过下列 3 个步骤来分配和使用内存。

（1）分配要使用的物理内存。应用程序可调用 Windows 函数 AllocateUserPhysicalPages 或 AllocateUserPhysicalPagesNuma。（均需要具备 SeLockMemoryPrivilege 特权。）
(2) 创建一个或多个虚拟地址空间区域, 将其作为窗口来映射物理内存的不同视图。应用

程序可调用 Win32 的 VirtualAlloc、VirtualAllocEx 或 VirtualAllocExNuma 函数并传递 MEM\_PHYSICAL 标志。

（3）一般来说，上述第（1）和第（2）步都是初始化步骤。为了实际使用这些内存，应用程序需要调用 MapUserPhysicalPages 或 MapUserPhysicalPagesScatter，将第（1）步分配的物理区域的一部分映射到第（2）步为自己分配的一个虚拟区域（或称为“窗口”）中。

图 5-11 展示了这样的一个例子。应用程序已经在自己的地址空间中创建了一个 256MB 的窗口，并分配了 4GB 物理内存。随后它即可调用

![](images/page_282_image_15.webp)

<details>
<summary>text_image</summary>

4 GB
2 GB
系统
地址
空间
AWE窗口
用户地址
空间
64 GB
AWE内存
0
</details>

图 5-11 使用 AWE 映射物理内存

MapUserPhysicalPages 或 MapUserPhysicalPagesScatter 将内存中自己需要的部分映射至 256MB 的窗口中，借此访问物理内存中的任何部分。应用程序虚拟地址空间窗口的大小决定了该应用程序通过任何映射方式所能访问的物理内存数量。若要访问已分配物理内存的其他部分，只需重新映射对应的区域即可。

所有功能版本（edition）的 Windows 都支持 AWE 函数，无论系统有多少物理内存都可使用这些函数。然而 AWE 最适合具备超过 2GB 物理内存的 32 位系统，因为这是 32 位进程能够访问超过自己虚拟地址空间数量的更多物理内存的唯一方式。该函数还可用于改善安全性。由于 AWE 内存绝对不会被换出，因此 AWE 内存中的数据永远不会在页面文件中留下副本，从而避免重新启动到另一个操作系统并通过访问页面文件查看到这些数据。（VirtualLock 为普通页面提供了类似的保证。）

最后，对于 AWE 函数的内存分配和映射还有如下一些限制。

(1) 此类页面无法在不同进程间共享。
(2) 同一个物理页面无法映射到多个虚拟地址。
(3) 页面保护仅限于读写、只读和不可访问。

AWE 对 64 位 Windows 的价值不大，因为这些系统中每个进程已经可以支持 128TB 的虚拟地址空间，但同时最大只能支持 24TB 物理内存（Windows Server 2016 系统）。因此 AWE 也无法让应用程序使用超过其虚拟地址空间的更多物理内存，系统可支持的物理内存数量始终少于进程的虚拟地址空间量。然而此时 AWE 依然有一些价值，例如为进程地址空间设置不可换页的区域，相比文件映射 API，AWE 可以提供更细化的粒度。（系统页面的大小为 4KB 而非 64KB。）

有关在超过 4GB 物理内存的系统中用于映射内存的页表数据结构的详细信息，参见 5.6.1 节。

## 5.3 内核模式堆（系统内存池）

系统初始化时，内存管理器会创建两个动态大小的内存池（也叫作堆），大部分内核模式组件借此来分配系统内存。

（1）非换页池。由一系列可保证在任何时间总是驻留在物理内存中的系统虚拟地址组成。因此任何时间都可在不产生页面错误的情况下访问，这也意味着可以从任何 IRQL 访问。需要非换页池的原因之一在于，在 DPC/dispatch 级别或更高级别上，页面错误无法被满足。因此任何代码和数据如果需要在 DPC/dispatch 级别或更高级别上执行或访问，都必须位于非换页池内存中。
(2) 换页池。一种位于系统空间中的虚拟内存区域, 可以换入或换出系统。如果设备驱动程序无须从 DPC/dispatch 级别或更高级别访问内存, 即可使用换页池。换页池可从任何进程上下文中访问。

这两个内存池都位于系统地址空间中，可映射到每个进程的虚拟地址空间。执行体提供了从这些池中分配和撤销分配所需的例程。有关这些例程的详细信息，请参阅 Windows 开发包（WDK）中，名称以 ExAllocatePool、ExAllocatePoolWithTag 以及 ExFreePool 开头的函数对应的文档。

系统启动时会包含 4 个换页池（组合在一起形成完整的系统换页池）和两个非换页池。根据系统中 NUMA 节点的数量，还可以创建更多换页池，最多可达 64 个。使用超过一个换页池可以降低系统代码在并发调用池例程时被阻塞的频率。此外所创建的不同池会映射至不同的虚拟地址范围，并对应系统中不同的 NUMA 节点。用于描述池分配情况的不同数据结构（如大页面旁视表）也会映射给不同的 NUMA 节点。

除了换页和非换页池，还有一些包含特殊属性或提供特殊用途的池。例如，在会话空间中有一个池区域，可用于存储该会话中所有进程通用的数据。来自其他池的分配也叫作特殊池（special pool），这种池的两边会围绕着标记为“不可访问”的页面，借此可对该内存池区域分配前后访问内存的代码中出现的问题进行隔离。

## 5.3.1 池的大小

非换页池的初始大小取决于系统中的物理内存数量，并会按需增长。对于非换页池，其初始大小为系统物理内存容量的 3%。但如果这个值小于 40MB，只要物理内存数量的 10% 超过 40MB，系统将一直使用 40MB 的大小。否则将使用物理内存数量的 10% 作为最小值。Windows 会动态地选择内存池的最大大小，并允许特定内存池从初始大小增大至表 5-5 所列出的最大值。

表 5-5 内存池大小的最大值

| 内存池类型 | 32位系统最大值 | 64位系统最大值(Windows 8、Windows Server 2012) | 64位系统最大值(Windows 8.1、Windows 10、Windows Server 2012 R2、Windows Server 2016) |
| --- | --- | --- | --- |
| 非换页池 | 物理内存的75%或2GB,两者间取较小值 | 物理内存的75%或128GB,两者间取较小值 | 16TB |
| 换页池 | 2GB | 384GB | 15.5TB |

上述计算而来的值中，有 4 个会存储在 Windows 8.x 和 Windows Server 2012/R2 的内核变量中，其中 3 个可通过性能计数器的方式暴露，另一个仅作为性能计数器的值进行计算。Windows 10 和 Windows Server 2016 将这些全局变量转移到了全局内存管理结构（MI\_SYSTEM\_INFORMATION）中名为 MiState 的字段中。在该字段中，这些信息存储在一个名为 Vs（类型为\_MI\_VISIBLE\_STATE）的变量内部。全局变量 MiVisibleState 也可指向该 Vs 成员。这些变量和计数器见表 5-6。

表 5-6 系统内存池大小变量和性能计数器

| 内核变量 | 性能计数器 | 描述 |
| --- | --- | --- |
| MmSizeOfNonPagedPoolInBytes | Memory: Pool nonpaged bytes | 非换页池的初始大小。根据内存需求变化,系统可自动减小或增大该值。内核变量不会显示这些变化,但性能计数器可以显示 |
| MmMaximumNonPagedPoolInBytes (Windows 8.x 和 Windows Server 2012/R2) | 不适用 | 非换页池的最大大小 |
| MiVisibleState->MaximumNonPagePool InBytes (Windows 10 和 Windows Server 2016) | 不适用 | 非换页池的最大大小 |
| 不适用 | Memory: Pool paged bytes | 换页池虚拟大小的当前总和 |
| MmPagedPoolWs 结构(类型为 MMSUPPORT)中的 WorkingSetSize(页面数量)(Windows 8.x 和 Windows Server 2012/R2) | Memory: Pool paged resident bytes | 换页池的当前物理(驻留)大小 |
| MmSizeOfPagedPoolInBytes (Windows 8.x 和 Windows Server 2012/R2) | 不适用 | 换页池的最大(虚拟)大小 |
| MiState.Vs.SizeOfPagedPoolIn Bytes (Windows 10 和 Windows Server 2016) | 不适用 | 换页池的最大(虚拟)大小 |

## 实验:确定池大小的最大值

我们可以使用 Process Explorer 或实时内核模式调试器（见第 1 章）查看池大小的最大值。要使用 Process Explorer 查看该值，请在 View 菜单下选择 System Information，随后单击 Memory 选项卡。与内存池有关的限制会显示在 Kernel Memory 选项中，如图 5-12 所示。

![](images/page_285_image_6.webp)

<details>
<summary>text_image</summary>

Summary CPU Memory I/O GPU
System Commit
16.0 GB
Physical Memory
14.5 GB
Commit Charge (K)
Current 16,764,358
Limit 38,700,004
Peak 19,304,936
Peak/Limit 49.88%
Current/Limit 43.32%
Physical Memory (K)
Total 33,457,124
Available 18,272,208
Cache WS 0
Kernel WS 0
Driver WS 57,068
Kernel Memory (K)
Paged WS 2,983,276
Paged Virtual 3,086,412
Paged Limit 16,642,998,272
Nonpaged 1,082,400
Nonpaged Limit 16,777,216
Paging
Page Fault Delta 78,919
Page Read Delta 1,543
Paging File Write Delta 0
Mapped File Write Delta 0
Paging Lists (K)
Zeroed 114,372
Free 0
Modified 142,040
ModifiedWrite 0
Standby 18,157,836
Priority 0 540
Priority 1 208,580
Priority 2 126,572
Priority 3 224
Priority 4 29,672
Priority 5 17,689,212
Priority 6 0
Priority 7 103,036
PageFileModified 141,408
OK
</details>

图 5-12 与内存池有关的限制会显示在 Kernel Memory 选项中

![](images/page_285_image_8.webp)

注意 若要通过 Process Explorer 获取这些信息，必须能访问当前系统中所运行内核对应的符号。有关如何配置 Process Explorer 使用这些符号的介绍，请参阅第 1 章的实验“使用 Process Explorer 查看进程详情”。

若要使用内核模式调试器查看这些信息, 可以按照本章前文介绍的方式使用!vm 命令。

## 5.3.2 监视内存池的使用

内存性能计数器对象为（虚拟和物理的）非换页池和换页池提供了不同的计数器。此外，（WDK Tools 目录下的）Poolmon 工具可供我们监视非换页池和换页池的使用情况细节。运行 Poolmon 后，可以看到类似图 5-13 所示的界面。

此处可能出现高亮显示的行，这些行代表显示过程中有变化的项。[也可以禁用高亮功能，为此请在运行 Poolmon 时输入一个斜杠（/），再次输入一个斜杠即可重新启用高亮。] 运行 Poolmon 的过程中输入“?”可以查看帮助信息。此外还可配置要监视哪个内存池（换页池、非换页池，或同时监视这两者）并设置排序方式。例如，重复按 P 键直到只显示非换页池的分配，随后按 D 键即可按照 Diff（差额）列排序，借此即可看到非换页池中哪些类型结构的数量最多。此外表 5-7 所示的选项还可供我们监视特定标签（或除一种标签外的其他所有标签）。例如，poolmon-iCM 这个命令将仅监视 CM 标签（这些内存分配来自内存管理器，负责管理注册表）。Poolmon 提供的列及其含义见表 5-6。

![](images/page_286_image_3.webp)

<details>
<summary>text_image</summary>

Program Files (05): Windows Kib110 Tools\x61poolmon.exe
Memory: 3457124K Avail: 14121052K Page-Its: 980013301 Inkam Krnl: 36936K P: 4522264K
Commit: 25130464K Limit: 34505700K Peak: 25253232K Pool N: 1747584K P: 4579680K
System pool information
Tag Type Allocs Frees Diff Bytes Per Allloc
-UMD Nonp 4 ( 0) 1 ( 0) 3 144 ( 0) 48
-UMD Nonp 4 ( 0) 3 ( 0) 1 128 ( 0) 128
2920 Nonp 1 ( 0) 0 ( 0) 1 128 ( 0) 128
2UQ Nonp 1967 ( 0) 1963 ( 0) 4 16384 ( 0) 4096
3DMN Paged 1 ( 0) 0 ( 0) 1 144 ( 0) 144
4321 Nonp 1 ( 0) 1 ( 0) 0 0 ( 0) 0
E042 Nonp 60 ( 0) 5C ( 0) 4 404E ( 0) 1012
E842 Paged 12 ( 0) 12 ( 0) 0 0 ( 0) 0
9472 Nonp 17 ( 0) 13 ( 0) 4 91886 ( 0) 22972
GCP Nonp 7 ( 0) 5 ( 0) 2 150 ( 0) 80
GGM2 Nonp 453473 ( 0) 461901 ( 0) 1572 2364288 ( 0) 1584
GGM6 Nonp 420521 ( 0) 418374 ( 0) 2147 3229088 ( 0) 1584
GGM7 Nonp 21 ( 0) 21 ( 0) 0 0 ( 0) 0
GGM8 Nonp 21 ( 0) ... 21 ( 0) ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ... ...
GGM9 Nonp 14441 ( 0) 1431C ( 0) .125 128944 ( 0) 1031
GGMa Nonp 5 ( 0) 0 ( 0) .6 9024 ( 0) 1584
GGMb Nonp 54 ( 0) 52 ( 0) .1 -1584 ( 0) 1584
GGMc Nonp .5 ( 0) .0 ( 0) .5 /528 ( 0) 1584
GGMf Nonp .3478 ( 0) .3398 ( 0) .82 120320 ( 0) 1584
GGMg Nonp .1 ( 0) .0 ( 0) .1 1584 ( 0) 1584
GGMh Nonp .1 ( 0) .0 ( 0) .1 1584 ( 0) 1584
GGMn Nonp .1 ( 0) .1 ( 0) .0 -0 ( 0) .0 -0
GGMo Nonp. .16 ( 0) .0 ( 0) .16 24864 ( 0) 1584
GGMp Nonp. .6999 ( 0) .6466 ( 0) .539 .818656 ( -0) 1584
GGMq Nonp. .1 ( 0) .1 ( 0) .0 -0 ( 0) -0
</details>

图 5-13 Poolmon 的输出结果

表 5-7 Poolmon 提供的列及其含义

| 列 | 解释 |
| --- | --- |
| Tag | 针对内存池的分配提供的4字节标签 |
| Type | 内存池的类型(换页或非换页) |
| Allocs | 所有分配的总数。括号中的数字代表自上次更新后Allocs列的差值 |
| Frees | 所有释放的总数。括号中的数字代表自上次更新后Frees列的差值 |
| Diff | 分配值减去释放值之后的数值 |
| Bytes | 该标签消耗的总字节数。括号中的数字代表自上次更新后Bytes列的差值 |
| Per Alloc | 此标签一个实例的大小字节数 |

如果希望了解 Windows 所用内存池标签的详细含义，请参阅 Windows 调试工具安装目录下 Triage 子文件夹中的 Pooltag.txt 文件。由于该文件未包含第三方设备驱动池标签，因此在 WDK 提供的 32 位 Poolmon 中，我们可以使用-c 开关生成本地池标签文件（Localtag.txt）。该文件将包含系统中所发现的驱动程序（包括第三方驱动程序）使用的内存池标签。（注意:如果设备驱动程序加载之后，它的二进制文件被删除了，其池标签将无法识别。）

或者可以使用 Sysinternals 提供的 Strings.exe 工具搜索系统中设备驱动程序的池标签。例如，下列命令可以显示包含字符串 “abcd” 的驱动程序。

```batch
strings %SYSTEMROOT%\system32\drivers\*.sys | findstr /i "abcd"
```

设备驱动程序并不一定位于%SystemRoot%\System32\Drivers 目录下，可能位于其他任何文件夹中。若要列出所有已加载驱动程序的完整路径，请执行如下操作。

（1）打开 Start 菜单，输入 Msinfo32（随后应该可以找到“系统信息”工具）。
(2) 运行系统信息工具。
(3) 选择 Software Environment。
（4）选择 System Drivers。如果某个设备驱动程序在加载后从系统中删除，那么将无法显示在这里。

另一种查看设备驱动程序内存池使用情况的方法是启用驱动程序验证工具的内存池跟踪功能，具体做法详见第6章。这使得从池标签到设备驱动程序的映射不再必要，但需要重新启动系统（以便对目标驱动程序启用驱动程序验证工具）。启用内存池跟踪并重启后，即可运行图形界面版的驱动程序验证程序管理器（%SystemRoot%\System32\Verifier.exe）或使用Verifier/Log命令将内存池用量信息保存到指定文件。

最后, 我们还可以使用内核模式调试器的!poolused 命令查看内存池使用情况。!poolused2 命令可以显示非换页池使用情况并按照内存池用量最多的池标签排序。!poolused4 命令可显示换页池使用情况并按照内存池用量最多的池标签排序。下列范例显示了上述两个命令的部分输出结果。

```txt
1kd> !poolused 2
................
Sorting by NonPaged Pool Consumed
```

<table><tr><td rowspan="2">Tag</td><td colspan="2">NonPaged</td><td colspan="2">Paged</td><td rowspan="2"></td></tr><tr><td>Allocs</td><td>Used</td><td>Allocs</td><td>Used</td></tr><tr><td>File</td><td>626381</td><td>260524032</td><td>0</td><td>0</td><td>File objects</td></tr><tr><td>Ntfx</td><td>733204</td><td>227105872</td><td>0</td><td>0</td><td>General Allocation, Binary: ntfs.sys</td></tr><tr><td>MmCa</td><td>513713</td><td>148086336</td><td>0</td><td>0</td><td>Mm control areas for mapped files, Binary: nt!mm</td></tr><tr><td>FMsl</td><td>732490</td><td>140638080</td><td>0</td><td>0</td><td>STREAM_LIST_CTRL structure, Binary: fltmgr.sys</td></tr><tr><td>CcSc</td><td>104420</td><td>56804480</td><td>0</td><td>0</td><td>Cache Manager Shared Cache Map, Binary: nt!cc</td></tr><tr><td>SQSF</td><td>283749</td><td>45409984</td><td>0</td><td>0</td><td>UNKNOWN pooltag &#x27;SQSF&#x27;, please update pooltag.txt</td></tr><tr><td>FMfz</td><td>382318</td><td>42819616</td><td>0</td><td>0</td><td>FILE_LIST_CTRL structure, Binary: fltmgr.sys</td></tr><tr><td>FMsc</td><td>36130</td><td>32950560</td><td>0</td><td>0</td><td>SECTION_CONTEXT structure, Binary: fltmgr.sys</td></tr><tr><td>EtwB</td><td>517</td><td>31297568</td><td>107</td><td>105119744</td><td>Etw Buffer, Binary: nt!etw</td></tr><tr><td>DFmF</td><td>382318</td><td>30585440</td><td>382318</td><td>91756320</td><td>UNKNOWN pooltag &#x27;DFmF&#x27;, please update pooltag.txt</td></tr><tr><td>DFmE</td><td>382318</td><td>18351264</td><td>0</td><td>0</td><td>UNKNOWN pooltag &#x27;DFmE&#x27;, please update pooltag.txt</td></tr><tr><td>FSfc</td><td>382318</td><td>18351264</td><td>0</td><td>0</td><td>Unrecognized File System Run Time allocations (update pooltag.w), Binary: nt!fsrtl</td></tr><tr><td>smNp</td><td>4295</td><td>17592320</td><td>0</td><td>0</td><td>ReadyBoost store node pool allocations, Binary: nt!store or rdyboost.sys</td></tr><tr><td>Thre</td><td>5780</td><td>12837376</td><td>0</td><td>0</td><td>Thread objects, Binary: nt!ps</td></tr><tr><td>Pool</td><td>8</td><td>12834368</td><td>0</td><td>0</td><td>Pool tables, etc.</td></tr></table>

## 实验:内存池泄露排错

在这个实验中，我们将修复系统中的换页池泄露问题，这样即可借助上一节介绍的方法跟踪泄露。该泄露将由 Sysinternals 提供的 Notmyfault 工具生成。请执行如下步骤。

(1) 根据操作系统位数运行对应的 Notmyfault.exe（例如，在 64 位系统上运行该工具的 64 位版本）。

(2) Notmyfault.exe 将加载 Myfault.sys 设备驱动程序, 显示 Not My Fault 对话框并打开 Crash 选项卡。选择 Leak 选项卡, 随后可以看到图 5-14 所示的界面。

（3）确保 Leak/Second 被设置为 1000KB。

（4）单击 Leak Paged 按钮。这会导致 Notmyfault 开始向 Myfault 设备驱动程序发送分配换页池的请求。在单击 Stop Paged 按钮前，Notmyfault 将持续发送这样的请求。通常来说，就算关闭了某个程序，由该程序（通过与有 bug 的设备驱动程序交互所）产生的换页池也不会被释放。因此在重新启动系统前，该内存池会永远泄露下去。然而为了简化测试过程，Myfault 设备驱动程序在检测到进程关闭后会自动释放自己分配的内存。

![](images/page_288_image_5.webp)

<details>
<summary>text_image</summary>

Crash Hang Leak
Copyright © 2002-2016 Mark Russinovich
Contributions by Daniel Pearson
Options
Leaking nonpaged or paged pool memory can cause the system to hang or crash or for applications to fail. Allocated memory is released when the application closes.
Leak/second: 0000 KB
Status
Paged pool leaking is currently inactive.
Nonpaged pool leaking is currently inactive.
Leak Paged	Leak Nonpaged
Cancel
</details>

图 5-14 Leak 选项卡

(5) 在该内存池依然泄露着的情况下打开任务管理器, 并单击 Performance 选项卡, 随后选择 Memory 标签。请留意 Paged Pool 的数值将持续攀升。这种情况也可以通过 Process Explorer 的 System Information 窗口看到 (在 View 菜单下选择 System Information, 单击 Memory 选项卡)。

(6) 为了确定哪个池标签正在泄露，可运行 Poolmon 并按 B 键按照字节数排序。

(7) 按 P 键两次, 让 Poolmon 只显示换页池。注意, Leak pool 标签已经爬升至列表最顶部。(Poolmon 可以通过对相关行进行高亮的方式显示内存池分配情况的变化。)

(8) 单击 Stop Paged 按钮，避免系统中的换页池被耗尽。

(9) 使用上一节介绍的方法运行 (Sysinternals 提供的) Strings, 查找包含 Leak pool 标签的驱动程序二进制文件。该工具的显示结果应该与 Myfault.sys 文件的内容相符,借此可确认使用了 Leak pool 标签的驱动程序。

Strings %SystemRoot%\system32\drivers\*.sys | findstr Leak

## 5.3.3 旁视列表

Windows 提供了一种名为旁视列表（look-aside list）的快速内存分配机制。内存池和旁视列表的差异在于:一般来说内存池分配的大小可能各异，但旁视列表只包含固定大小的块。从所提供的功能来看，一般的内存池更为灵活，但旁视列表由于不使用任何自旋锁，速度更快一些。

根据 WDK 文档所述, 执行体组件和设备驱动程序可以使用 ExInitializeN PagedLookasideList 函数（针对非换页池分配）和 ExInitializePagedLookasideList 函数（针对换页池分配）创建大小与频繁分配的数据结构相符的旁视列表。为了将多处理器同步的开销降至最低，诸如 I/O 管理器、缓存管理器以及对象管理器等很多执行体子系统会为每个进程频繁访问的数据结构创建单独的旁视列表。执行体还会为小型分配（小于等于 256 字节）创建通用的每颗处理器换页和非换页旁视列表。

如果某个旁视列表是空的（例如在首次创建时），系统必须从换页或非换页池中分配。但如果其中包含已释放的块，内存分配请求将以非常快的速度满足。（随着块被逐渐归还，该列表也会增长。）内存池分配例程会根据设备驱动程序或执行体子系统从该列表中分配的频率，自动优化旁视列表所存储的已释放块的数量。分配频率越高，列表中存储的块数量也就越多。如果不再据此进行分配，旁视列表的大小还会自动减小。（这种检查每秒进行一次，此时将唤醒平衡集管理器系统线程并调用 ExAdjustLookasideDepth 函数。）

## 实验:查看系统旁视列表

我们可以在内核模式调试器中使用!lookaside 命令显示各种系统旁视列表的内容及其大小。该命令的输出结果如下所示（有截断）。

```txt
lkd> !lookaside

Lookaside "nt!CcTwilightLookasideList" @ 0xfffff800c6f54300 Tag(hex): 0x6b576343"CcWk"
    Type          =       0200 NonPagedPoolNx
    Current Depth   =         0 Max Depth   =        4
    Size           =       128 Max Alloc   =        512
    AllocateMisses   =      728323 FreeMisses =       728271
    TotalAllocates   =      1030842 TotalFrees =       1030766
    Hit Rate       =       29% Hit Rate   =        29%
```

```txt
Lookaside "nt!IopSmallIrpLookasideList" @ 0xffff800c6f54500 Tag(hex):0x73707249 "Irps"
    Type          =       0200 NonPagedPoolNx
    Current Depth   =         0 Max Depth   =        4
    Size           =       280 Max Alloc   =        1120
    AllocateMisses  =       44683 FreeMisses =       43576
    TotalAllocates  =       232027 TotalFrees =       230903
    Hit Rate      =       80% Hit Rate   =        81%
```

```txt
Lookaside "nt!IopLargeIrpLookasideList" @ 0xfffff800c6f54600 Tag(hex):0x6c707249 "Irpl"
Type             =       0200 NonPagedPoolNx
Current Depth    =       0 Max Depth   =        4
Size            =       1216 Max Alloc   =        4864
AllocateMisses   =       143708 FreeMisses =       142551
TotalAllocates   =       317297 TotalFrees =       316131
Hit Rate         =       54% Hit Rate   =        54%
```

```txt
Total NonPaged currently allocated for above lists = 0
Total NonPaged potential for above lists = 13232
Total Paged currently allocated for above lists = 0'
Total Paged potential for above lists = 4176
```

## 5.4 堆管理器

通过使用诸如 VirtualAlloc 这样的页面粒度函数，大部分应用程序可以分配比最小分配粒度 64KB 更小的块。无论从内存使用量和性能的角度来看，为相对较小的请求分配如此大的区域并非最优做法。为了解决这个问题，Windows 提供了一种名为堆（heap）管理器的组件，负责管理使用页面粒度内存分配函数保留的大内存区域中的内存分配。堆管理器中的分配粒度相当小:32 位系统为 8 字节，64 位系统为 16 字节。堆管理器在设计上可以优化此类小型分配的内存用量和性能。

堆管理器存在于两个位置:Ntdll.dll 和 Ntoskrnl.exe。子系统 API（例如 Windows 堆 API）调用 Ntdll.dll 中的函数，而各种执行体组件和设备驱动程序会调用 Ntoskrnl.exe 中的函数。其原生接口（带有 Rtl 前缀）仅限 Windows 内部组件或内核模式设备驱动程序使用。与堆有关的文档化 Windows API 接口（前缀为 Heap）实际上是到 Ntdll.dll 中原生函数的转发器。此外，提供遗留 API（前缀为 Local 或 Global）还可为老版本 Windows 应用程序提供支持。它们也在内部调用堆管理器，使用自己的一些特殊接口为遗留行为提供支持。最常见的 Windows 堆函数如下。

（1）HeapCreate 或 HeapDestroy。分别负责创建或删除堆。创建时可指定初始保留大小和已提交大小。
(2) HeapAlloc。分配堆块，可转发至 Ntdll.dll 中的 RtlAllocateHeap。
(3) HeapFree。可释放之前由HeapAlloc分配的块。
（4）HeapReAlloc。可更改现有分配的大小，借此增大或缩小现有块。可转发至 Ntdll.dll 中的 RtlReAllocateHeap。
(5) HeapLock 和 HeapUnlock。控制了堆操作的互斥 (mutual exclusion)。
(6) HeapWalk。枚举堆中的项和区域。

## 5.4.1 进程堆

每个进程至少有一个堆——默认进程堆。默认进程堆是在进程启动时创建的，在进程生命周期内永远不会删除。其大小默认为 1MB，但可在映像文件中使用/HEAP 链接器标志指定更大的初始大小。不过该大小仅仅是初始时的保留大小，随着需求的变化，其大小也会自动变化。我们还可以在映像文件中指定初始已提交大小。

默认进程堆可被程序显式使用，或被某些 Windows 内部函数隐式使用。应用程序可调用 Windows 的 GetProcessHeap 函数来查询默认进程堆。进程还可以使用 HeapCreate 函数创建额外的私有堆。当进程不再需要某个私有堆时，可调用 HeapDestroy 恢复自己的虚拟地址空间。每个进程都维持了所有堆信息的数组，线程可以通过 Windows 的 GetProcessHeap 函数查询该数组。

通用 Windows 平台（UWP）应用的进程至少包含如下 3 个堆。

（1）前文所述的默认进程堆。
（2）一个用于将大型参数传递给进程会话 Csrss.exe 实例的共享堆。这是通过 Ntdll.dll 的 CsrClientConnectToServer 函数创建的，Ntdll.dll 会在进程初始化的早期阶段执行该工作。堆句柄可通过（Ntdll.dll 中的）全局变量 CsrPortHeap 使用。
（3）一个由 Microsoft C 运行时库创建的堆。其句柄会存储在（msvcrt 模块内部的）全局变量\_crtheap 中。该堆将被 malloc、free、operat 或 new/delete 等 C/C++ 内存分配函数在内部使用。

堆可以管理由内存管理器通过 VirtualAlloc 保留的大内存区域分配，也可管理进程地址空间中映射的内存映射文件对象的内存分配。实践中，后一种方法很罕见（且 Windows API 未暴露这种做法），但在需要跨越两个进程共享，或在内核模式与用户模式组件间共享内存块的内容时，这也是一种适合的做法。Win32 GUI 子系统驱动程序（Win32k.sys）

会使用这种堆与用户模式共享 GDI 和 USER 对象。如果堆建立在内存映射文件区域的基础上，那么在可调用堆函数的组件方面会有一些限制。

（1）内部堆结构使用了指针，因此不允许重映射至其他进程的不同地址。
(2) 堆函数不支持跨越多个进程的同步，也不支持内核组件与用户进程之间的同步。
（3）如果用户模式与内核模式间使用共享堆，为防止用户模式代码破坏堆的内部结构进而导致系统崩溃，用户模式映射会是只读的。为避免泄露至用户模式，内核模式驱动程序还有责任确保不将敏感数据防止在共享堆中。

## 5.4.2 堆的类型

在 Windows 10 和 Windows Server 2016 之前，只有一种类型的堆，即 NT 堆。NT 堆可通过一种可选的前端层进一步扩展，在使用这种扩展的情况下，NT 堆还将包含低碎片堆（Low-fragmentation Heap，LFH）。

Windows 10 引入了一种名为段堆（segment heap）的全新堆类型。这两种类型的堆包含了一些通用元素，但在结构和实现上各有不同。默认情况下，段堆主要被所有 UWP 应用和某些系统进程使用，其他所有进程则使用 NT 堆。不过这种行为可通过注册表进行调整，详细介绍参见 5.4.5 节。

## 5.4.3 NT堆

用户模式的 NT 堆由一个前端层和一个堆后端（有时也叫作堆核心）两层组成，如图 5-15 所示。后端承担了堆的基本功能，这包括段内部内存块管理、段管理、堆扩展策略、内存提交和解除提交以及大块管理。

![](images/page_291_image_12.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["应用程序"] --> B["堆API"]
  B --> C["堆前端层"]
  C --> D["堆后端"]
  D --> E["内存管理器"]
  
  subgraph Kernel32_Dll_Kernel32_Dll["Kernel32.Dll [\"Kernel32.Dll\"]"]
    direction TB
    B
  end
  
  subgraph NtDll_Dll_NtDll_Dll["NtDll.Dll [\"NtDll.Dll\"]"]
    direction TB
    C
  end
  
  subgraph UserMode ["用户模式"]
    direction TB
    E
  end
  
  UserMode --> E
```
</details>

图 5-15 用户模式下的 NT 堆分层

只有用户模式的堆可以在核心功能的基础上存在一个堆前端层。Windows 仅支持一个可选的前端层，即 5.4.4 节即将介绍的“低碎片堆”。

## 5.4.4 堆同步

堆管理器默认支持多个线程的并发访问。然而，如果进程是单线程的，或使用了外部同步机制，即可在创建堆的时候或在每次分配时指定 HEAP\_NO\_SERIALIZE 标志，借此告诉堆管理器，以避免同步所造成的开销。如果启用堆同步，每个堆还可获得一个用于保护内部堆结构的锁。

进程也可以将整个堆锁定起来, 借此防止其他线程执行可能需要跨越多个堆调用实现一致状态的堆操作。例如, 使用 Windows 函数 HeapWalk 枚举堆内部的堆块时, 如果多个线程可同时执行堆操作, 就需要具备堆锁。堆的锁定和解锁可分别通过 HeapLock 和 HeapUnlock 函数实现。

## 低碎片堆

Windows 中运行的很多应用程序往往有着较小的堆内存用量（通常不会超过 1MB）。对于此类应用程序，堆管理器的最佳匹配策略会确保每个进程只占用最少量的内存。然而这种策略并不能很好地适应大型进程和多处理器计算机。此时，由于堆碎片的存在，堆可用的内存可能会减少。某些情况下，调度到不同处理器的多个线程常常需要并发地使用特定大小的块，这也会导致性能进一步退化。原因在于多个处理器需要同时修改相同内存位置（例如特定大小的旁视列表头），进而在相应处理器的缓存线上产生激烈的争用。

LFH（低碎片堆）通过将已分配的内存块映射为事先确定了不同大小范围的桶（butket），可以有效避免碎片的出现。当进程从堆分配内存时，LFH会选择映射到足以包含所需大小的最小内存块所对应的桶。（最小的桶为8KB。）第一个桶用于1到8字节的分配，第二个桶用于9到16字节的分配，以此类推。直到第32个桶用于249到256字节的分配，随后是第33个桶，用于257到272字节的分配，以此类推。最后是第128个桶，用于最后15873到16384字节的分配[即所谓的二进制伙伴（binary buddy）系统]。如果分配大于16384字节，LFH会将其直接转发至底层堆后端。表5-8总结了不同的桶，它们的粒度，以及可映射的大小范围。

表 5-8 LFH 桶

| 桶 | 粒度 | 范围 |
| --- | --- | --- |
| 1~32 | 8 | 1~256 |
| 33~48 | 16 | 257~512 |
| 49~64 | 32 | 513~1024 |
| 65~80 | 64 | 1025~2048 |
| 81~96 | 128 | 2049~4096 |
| 97~112 | 256 | 4097~8192 |
| 113~128 | 512 | 8193~16384 |

LFH 会使用核心堆管理器和旁视列表解决这些问题。Windows 堆管理器实现了一种自动调整算法，借此在特定条件下默认启用 LFH，例如锁争用，或按照经验特定大小的分配可以实现比启用 LFH 时更好的性能时。对于大型堆，其相当大比例的分配经常会分组到相对少量的特定大小的桶中。LFH 所用分配策略重点在于，通过高效处理相同大小的块来优化这些模式的用量。

为了解决可伸缩性问题，LFH 还会对频繁访问的内部结构进行扩展，将其变为多个槽（slot），而槽的数量等同于计算机中当前处理器数量的两倍。将线程分配到这些槽的工作是由一个名为相关性管理器（affinity manager）的 LFH 组件进行的。初始时，LFH 会为堆的分配使用第一个槽，如果在访问某些内部数据时检测到争用，LFH 会将当前线程切换到一个不同的槽。如果随后还出现争用，则会进一步将线程分散给更多槽。对这些槽的控制是针对每个大小的桶分别进行的，这也是为了提高“局部性”并尽可能降低整体内存用量。

即便 LFH 已经作为前端堆启用，分配频率较低的大小可能依然会使用核心堆的功能来分配内存，而最频繁的分配已经开始由 LFH 负责处理了。在为特定堆启用 LFH 后，就无法将其禁用。此时可通过 HeapSetInformation 这个 API 以及 HeapCompatibilityInformation 类移除 Windows 7 中的 LFH 层，但更老版本的 Windows 会将其忽略。

## 5.4.5 段堆

Windows 10 中引入的段堆（segment heap）类型的架构如图 5-16 所示。

![](images/page_293_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["应用程序"] --> B["堆API"]
  B --> C{"Kernel32.Dll"}
  
  subgraph StackEnd ["Stack End"]
  D["LFH <=16368 bytes"] --> E["堆后端 (<=508 KB)"]
  F["可变大小 (VS) <=128 KB"] --> E
  G["大块分配>508 KB"] --> H["内部核模式"]
  end
  
  style A fill:#fff,stroke:#333
  style B fill:#fff,stroke:#333
  style C fill:#fff,stroke:#333
  style D fill:#fff,stroke:#333
  style F fill:#fff,stroke:#333
  style G fill:#fff,stroke:#333
  style H fill:#fff,stroke:#333
```
</details>

图 5-16 段堆类型的架构

实际负责管理所有分配的层取决于所分配的大小，具体如下。

（1）对于较小的分配大小（小于等于 16368 字节），将使用 LFH 分配器（allocator），前提是该大小被确定是常用大小。这与 NT 堆的 LFH 前端层所用逻辑类似。如果 LFH 尚未引入，则会转为使用可变大小（Variable Size，VS）分配器。

(2) 对于小于等于 128KB（且未由 LFH 分配）的大小，将使用 VS 分配器。VS 和 LFH 分配器会酌情使用后端创建所需的堆子段。

(3) 对于大于 128KB 但小于等于 508KB 的分配，则会直接由堆后端进行分配。

(4) 大于 508KB 的分配将通过调用内存管理器（VirtualAlloc）直接实现，因为这种分配实在是太大了，使用默认的 64KB 分配粒度（并取整为最接近的页大小）往往是更适合的做法。

堆的这两种实现方式可做如下简要对比。

（1）某些场景中，段堆可能比 NT 堆慢，但很可能未来版本的 Windows 会通过改进使其实现与 NT 堆类似的速度。

(2) 段堆的元数据内存占用更小, 因此更适合手机等小内存设备。

（3）段堆的元数据会与实际数据分隔，而 NT 堆的元数据会与实际数据掺杂在一起。因此段堆更安全，因为更难以仅通过块地址就从分配中获取元数据。

（4）段堆只能用于可增长堆，无法用于用户提供的内存映射文件。如果企图用该方式创建段堆，则会转为创建 NT 堆。

（5）这两种堆都支持 LFH 类型的分配，但两者的内部实现完全不同。在内存使用和性能方面，段堆的实现更高效。

如前所述，UWP 应用默认会使用段堆。这主要是因为此类应用的内存占用更少，所以更适合小内存设备。某些系统进程也会使用段堆，例如 csrss.exe、lsass.exe、runtimebroker.exe、services.exe、smss.exe 和 svchost.exe。

出于可能影响到现有应用程序兼容性的顾虑，段堆并非桌面应用的默认进程堆。然而在未来版本的 Windows 中，段堆也有可能成为此类应用的默认进程堆。若要为特定可执行文件启用或禁用段堆，可以设置映像文件执行选项中名为 FrontEndHeapDebugOptions 的 DWORD 值:Bit 2 (4) 可禁用段堆；Bit 3 (8) 可启用段堆。

我们还可以全局启用或禁用段堆，为此需要在注册表 HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Segment Heap 键下添加一个名为 Enabled 的 DWORD 值。将该值的数值设置为零可禁用段堆，非零值可启用段堆。

## 实验:查看基本的堆信息

在这个实验中，我们将查看一个 UWP 进程的堆信息。

(1) 使用 Windows 10 运行 Windows 计算器。(单击 Start 按钮, 输入 Calculator 并查找。)
（2）Windows 10 中的计算器是一个 UWP 应用（Calculator.Exe）。随后运行 WinDbg 并附加至 calculator 进程。
（3）附加后，WinDbg会中断该进程。运行!heap命令显示该进程中的堆摘要信息。

```txt
0:033> !heap
        Heap Address          NT/Segment Heap

        2531eb90000         Segment Heap
        2531e980000         NT Heap
        2531eb10000         Segment Heap
        25320a40000         Segment Heap
        253215a0000         Segment Heap
        253214f0000         Segment Heap
        2531eb70000         Segment Heap
        25326920000         Segment Heap
        253215d0000         NT Heap
```

(4) 请留意不同句柄和类型 (段堆或 NT 堆) 的堆。第一个堆是默认进程堆。由于它是可增长的, 并且未使用任何原有的内存块, 因此会创建为段堆。第二个堆将与用户定义的内存块 (见 5.4.1 节) 配合使用。由于段堆目前不支持该功能, 因此会创建为 NT 堆。

(5) NT 堆由 NtDll!\_HEAP 结构管理。第二个堆的结构如下。

```diff
0:033> dt ntdll!_heap 2531e980000
+0x000 Segment : _HEAP_SEGMENT
+0x000 Entry : _HEAP_ENTRY
+0x010 SegmentSignature : 0xffeeffee
+0x014 SegmentFlags : 1
+0x018 SegmentListEntry : _LIST_ENTRY [ 0x00000253'1e980120 -
0x00000253'1e980120 ]
+0x028 Heap : 0x00000253'1e980000 _HEAP
+0x030 BaseAddress : 0x00000253'1e980000 Void
```

```txt
+0x038 NumberOfPages      : 0x10
+0x040 FirstEntry          : 0x00000253'1e980720 _HEAP_ENTRY
+0x048 LastValidEntry    : 0x00000253'1e990000 _HEAP_ENTRY
+0x050 NumberOfUnCommittedPages : 0xf
+0x054 NumberOfUnCommittedRanges : 1
+0x058 SegmentAllocatorBackTraceIndex : 0
+0x05a Reserved         : 0
+0x060 UCRSegmentList   : _LIST_ENTRY [ 0x00000253'1e980fe0 -
0x00000253'1e980fe0 ]
+0x070 Flags            : 0x8000
+0x074 ForceFlags       : 0
+0x078 CompatibilityFlags : 0
+0x07c EncodeFlagMask   : 0x100000
+0x080 Encoding          : _HEAP_ENTRY
+0x090 Interceptor     : 0
+0x094 VirtualMemoryThreshold : 0xff00
+0x098 Signature           : 0xeeffeeff
+0x0a0 SegmentReserve   : 0x100000
+0x0a8 SegmentCommit   : 0x2000
+0x0b0 DeCommitFreeBlockThreshold : 0x100
+0x0b8 DeCommitTotalFreeThreshold : 0x1000
+0x0c0 TotalFreeSize   : 0x8a
+0x0c8 MaximumAllocationSize : 0x00007fff'fffdefff
+0x0d0 ProcessHeapsListIndex : 2
...
+0x178 FrontEndHeap      : (null)
+0x180 FrontHeapLockCount : 0
+0x182 FrontEndHeapType : 0 ''
+0x183 RequestedFrontEndHeapType : 0 ''
+0x188 FrontEndHeapUsageData : (null)
+0x190 FrontEndHeapMaximumIndex : 0
+0x192 FrontEndHeapStatusBitmap : [129] ""
+0x218 Counters          : _HEAP_COUNTERS
+0x290 TuningParameters : _HEAP_TUNING_PARAMETERS
```

(6) 请留意 FrontEndHeap 字段。该字段代表是否存在前端层。在上述输出结果中该字段为 Null，意味着不存在前端层。非 Null 值代表 LFH 前端层（因为前端层仅有 LFH 这一种类型）。
(7) 段堆是由 NtDll! SEGMENT HEAP 结构定义的。默认进程堆的内容如下。

```diff
0:033> dt ntdll!_segment_heap 2531eb90000
+0x000 TotalReservedPages : 0x815
+0x008 TotalCommittedPages : 0x6ac
+0x010 Signature      : 0xddeeddee
+0x014 GlobalFlags       : 0
+0x018 FreeCommittedPages : 0
+0x020 Interceptor     : 0
+0x024 ProcessHeapListIndex : 1
+0x026 GlobalLockCount   : 0
+0x028 GlobalLockOwner   : 0
+0x030 LargeMetadataLock : _RTL_SRWLOCK
+0x038 LargeAllocMetadata : _RTL_RB_TREE
+0x048 LargeReservedPages : 0
+0x050 LargeCommittedPages : 0
+0x058 SegmentAllocatorLock : _RTL_SRWLOCK
```

```diff
+0x060 SegmentListHead : _LIST_ENTRY [ 0x00000253'1ec00000 -
0x00000253'28a00000 ]
+0x070 SegmentCount      : 8
+0x078 FreePageRanges   : _RTL_RB_TREE
+0x088 StackTraceInitVar : _RTL_RUN_ONCE
+0x090 ContextExtendLock : _RTL_SRWLOCK
+0x098 AllocatedBase    : 0x00000253'1eb93200 ""
+0x0a0 UncommittedBase  : 0x00000253'1eb94000 "--- memory read error at
address 0x00000253'1eb94000 ---"
+0x0a8 ReservedLimit     : 0x00000253'1eba5000 "--- memory read error at
address 0x00000253'1eba5000 ---"
+0xCbO VsContext          : _HEAP_VS_CONTEXT
+0x120 LfhContext         : _HEAP_LFH_CONTEXT
```

（8）请留意 Signature 字段，该字段可用于区分两种类型的堆。
（9）请留意\_HEAP 结构的 SegmentSignature 字段，其偏移量（0x10）保持不变。诸如 RtlAllocateHeap 等函数也正是借此了解需要根据堆句柄（地址）选择哪种实现。
（10）请留意\_SEGMENT\_HEAP 的最后两个字段，其中包含了与 VS 和 LFH 分配器有关的信息。
（11）若要了解每个堆的详细信息，请运行!heap -s 命令。

0:033> !heap -s

<table><tr><td rowspan="2">Heap Address</td><td rowspan="2">Signature</td><td colspan="2">Process</td><td rowspan="2">Total Reserved Bytes (K)</td><td rowspan="2">Total Committed Bytes (K)</td></tr><tr><td>Global Flags</td><td>Heap List Index</td></tr><tr><td>2531eb90000</td><td>ddeeddee</td><td>0</td><td>1</td><td>8276</td><td>6832</td></tr><tr><td>2531eb10000</td><td>ddeeddee</td><td>0</td><td>3</td><td>1108</td><td>868</td></tr><tr><td>25320a40000</td><td>ddeeddee</td><td>0</td><td>4</td><td>1108</td><td>16</td></tr><tr><td>253215a0000</td><td>ddeeddee</td><td>0</td><td>5</td><td>1108</td><td>20</td></tr><tr><td>253214f0000</td><td>ddeeddee</td><td>0</td><td>6</td><td>3156</td><td>816</td></tr><tr><td>2531eb70000</td><td>ddeeddee</td><td>0</td><td>7</td><td>1108</td><td>24</td></tr><tr><td>25326920000</td><td>ddeeddee</td><td>0</td><td>8</td><td>1108</td><td>32</td></tr></table>

\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*
\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*
\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*
\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*
\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*
\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*
\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*
\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*
\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*

NT HEAP STATS BELOW

\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*\*

\*\*\*\*\*\*\*\*\*\*\*\*\*

```txt
LFH Key                      : 0xd7b666e8f56a4b98
Termination on corruption : ENABLED
Affinity manager status:
  - Virtual affinity limit 8
  - Current entries in use 0
  - Statistics: Swaps=0, Resets=0, Allocs=0
```

<table><tr><td>Lock cont.</td><td>Heap Fast heap</td><td>Flags</td><td>Reserv</td><td>Commit (k)</td><td>Virt (k)</td><td>Free (k)</td><td>List (k)</td><td>UCR length</td><td>Virt blocks</td></tr><tr><td colspan="4">000002531e980000 00008000</td><td>64</td><td>4</td><td>64</td><td>2</td><td>1</td><td>1</td></tr><tr><td colspan="4">00000253215d0000 00000001</td><td>16</td><td>16</td><td>16</td><td>10</td><td>1</td><td>1</td></tr><tr><td colspan="4">N/A</td><td></td><td></td><td></td><td></td><td></td><td></td></tr></table>

(12) 请留意上述输出结果的第一部分。其中包含了段堆的扩展信息（如果有的话）。第二部分包含了进程中 NT 堆的扩展信息。

调试器中的!heap 命令提供了用于查看、调查、搜索堆的多种选项。详情请参阅“Windows 调试器工具”文档。

## 5.4.6 堆的安全特性

随着不断演变，在尽早发现堆用法错误、缓解围绕基于堆的漏洞发起潜在攻击方面，堆管理器扮演着越来越重要的作用。这些措施意在消除应用程序中潜在漏洞带来的安全隐患。NT 堆和段堆的实现中包含了多种有助于降低内存攻击可能性的机制。

堆用来实现内部管理所用的元数据采用了一种高度随机化的封装方式，使得通过修改内部结构以防止崩溃或隐藏攻击企图的做法变得更加困难。这些内存块还可通过针对块头进行完整性检查来检测一些简单的破坏，如缓冲区溢出。最后，堆的基址或句柄也进行了少量程度的随机化处理。通过使用 HeapSetInformation API 以及 HeapEnableTerminationOnCorruption 类，进程可以在检测到不一致时选择性地启用自动终止功能，进而避免执行未知代码。

内存块元数据随机化的一种效果是:使用调试器将内存块头作为一个内存区域简单地进行转储，这种做法已经不那么有效了。例如，块的大小以及块是否忙碌等信息已经无法简单地通过普通转储来判断。LFH 块也面临这样的情况。它们的头部存储了一种不同类型的元数据，同时也进行了随机化处理。为了转储这些细节信息，在调试器中使用!heap-i 命令即可完成所有工作:从内存块获取元数据字段，并标记校验值或空闲列表的不一致问题（如果存在不一致的情况）。该命令可适用于 LFH 堆和普通的堆块。其输出结果还会包含块的总大小、用户请求的大小、拥有该块的段，以及头部部分内容的校验值，如下面的输出结果范例所示。由于随机化算法使用了堆粒度，因此!heap-i 命令只能在包含了块的堆这种正确的上下文中使用。在本例中，堆句柄为 0x001a0000。如果当前堆上下文与它不同，将无法对头部进行正确的解码。若要设置正确的上下文，必须首先在运行!heap-i 命令时提供堆句柄作为参数。

```txt
0:004> !heap -i 000001f72a5e0000
Heap context set to the heap 0x000001f72a5e0000

0:004> !heap -i 000001f72a5eb180
Detailed information for block entry 000001f72a5eb180
Assumed heap          : 0x000001f72a5e0000 (Use !heap -i NewHeapHandle to change)
Header content       : 0x2FB544DC 0x1000021F (decoded : 0x7F01007E 0x10000048)
Owning segment      : 0x000001f72a5e0000 (offset 0)
Block flags         : 0x1 (busy )
Total block size   : 0x7e units (0x7e0 bytes)
Requested size     : 0x7d0 bytes (unused 0x10 bytes)
Previous block size: 0x48 units (0x480 bytes)
Block CRC           : OK - 0x7f
Previous block       : 0x000001f72a5ead00
Next block          : 0x000001f72a5eb960
```

## 与段堆有关的安全特性

段堆的实现使用了很多安全机制，使其难以破坏内存或被攻击者注入代码，如下所示。

（1）链接列表节点出错时快速失败。段堆使用链接列表跟踪段和子段。与 NT 堆类似，列表节点的插入和删除增加了检查机制，以防止列表节点出错导致的随意内存写入。如果检测到出错的节点，进程将调用 RtlFailFast 并终止。
（2）红黑（Red-black，RB）树节点出错时快速失败。段堆使用 RB 树跟踪空闲的后端和 VS 分配。节点插入和删除函数会验证所涉及的节点，如果节点出错，会调用快速失败机制。
（3）函数指针解码。段堆的某些部分可允许回调（位于\_SEGMENT\_HEAP 结构中的 VsContext 和 LfhContext 结构内）。攻击者可以覆盖这些回调并指向自己的代码。然而函数指针会通过 XOR 函数使用一个内部随机堆密钥和上下文地址进行编码，这两个因素都是无法事先猜测的。
（4）保护页。当分配了 LFH 和 VS 子段及大块时，会在末尾添加一个守护页。这有助于检测毗邻数据的溢出和错误。有关保护页的详细介绍见 5.8 节。

## 5.4.7 堆的调试特性

堆管理器提供的一些特性有助于使用下列堆设置检测 bug。

（1）启用尾部检查。每个块的尾部包含一个签名，释放该块的时候会检查该签名。如果缓冲区溢出彻底/部分销毁了该签名，堆将上报这个错误。
(2) 启用空闲检查。空闲块会被填充为一种特定模式, 而堆管理器在需要访问该块 (例如从空闲列表中删除, 以满足分配请求) 之前会在多个点检查这种模式。如果在释放之后依然有进程继续写入该块, 堆管理器会检测到模式的变化并上报错误。
(3) 参数检查。该功能包含了作为参数传递给堆函数的大量检查。
(4) 堆验证。每次调用每个堆之前，都会对整个堆进行验证。
(5) 堆标记和栈跟踪支持。该功能可以为每个分配指定标记，并/或为堆调用捕获用户模式栈追踪记录，以便在遇到造成堆错误的问题时缩小可能的原因范围。

如果加载器检测到进程是在调试器控制下启动的，将默认启用前3个选项（调试器可以修改这些行为并关闭相应的特性）。若要为可执行映像指定堆调试特性，可以使用Gflags工具在映像头中设置各种调试标志（详见下一个实验，以及卷2第8章），也可以在标准的Windows调试器中使用!heap命令启用堆调试选项（详情请参阅调试器帮助文档）。

启用堆调试选项会影响进程中的所有堆。此外，如果启用了任何堆调试选项，LFH都将被自动禁用并转为使用核心堆（同时会启用需要的调试选项）。对于不可扩展的堆（因为会对现有堆结构造成额外的开销），或不允许序列化的堆，也不会使用LFH。

## 5.4.8 页堆

前文提及的尾部检查和空闲检查可能会检测到内存破坏，而实际造成的问题会在检测到之后很久才出现，因此系统提供了一种名为页堆（pageheap）的堆调试能力。页堆会将到堆的全部或部分调用定向至另一个堆管理器。我们可以使用 Gflags 工具（包含在 Windows 调试器工具中）启用页堆。启用后，堆管理器会将分配放置在页面尾部，并将毗邻的下一个页面保留。由于保留的页面无法访问，因此任何可能发生的缓冲区溢出都会导致访问冲突，借此可以更容易地检测到有问题的代码。此外，页堆还可以允许将块放置在页的开头处，并保留毗邻该页的前一个页面，借此即可检测缓冲区不足（underrun）的问题（这种情况很罕见）。页堆还可以保护已释放的页面，防止堆块被释放后对其中任何页面的引用企图。

不过需要注意，堆块的使用可能导致（32 位进程的）地址空间不足，因为这会在小内存分配方面造成巨大开销。此外因为增加了对零页面的需求，丧失了局部性，并且通过频繁的调用来验证对结构造成了额外开销，这也会对性能造成较大影响。如果需要降低这种影响，进程需要指定仅为特定大小的块、特定地址范围，以及/或特定来源的 DLL 使用页堆。

## 实验:使用页堆

在这个实验中，我们将为 Notepad.exe 启用页堆并观察效果。

(1) 运行 Notepad.exe。
(2) 打开任务管理器，单击 Details 选项卡，添加 Commit Size 列以显示该列。
(3) 请留意刚才启动的 Notepad 实例的提交大小。
(4) 在 Windows 调试工具安装目录下找到并运行 Gflags.exe（需要提权）。
(5) 选择 Image File 选项卡。
(6) 在 Image 文本框中输入 notepad.exe，随后按 Tab 键，这样各种选项就可以选择了。
(7) 选中 Enable Page Heap 选项，对话框应该显示图 5-17 所示的界面。
(8) 单击 Apply 按钮。
(9) 运行另一个 Notepad 实例（不要关闭前一个）。
（10）在任务管理器中对比两个实例的提交大小。请留意，尽管都是空的 Notepad 进程，但第二个实例的提交大小明显更大。这是因为页堆提供了额外的内存分配。在 32 位 Windows 10 上，结果对比如图 5-18 所示。

![](images/page_299_image_17.webp)

<details>
<summary>text_image</summary>

Global Flags
System Registry | Kernel Flags Image File | Silent Process Exit |
Image: (TAB to refresh) notepad.exe
□ Stop on exception □ Disable stack extension
□ Show leader snaps
□ Enable heap tail checking □ Enable system critical breaks
□ Enable heap free checking □ Disable heap coslesce on free
□ Enable heap parameter checking
□ Enable heap validation on call □ Enable exception logging
□ Enable application verifier □ Enable page heap
□ Enable heap tagging □ Early critical section event creation
□ Create user mode stack trace database □ Stop on user mode exception
□ Enable heap tagging by DLL □ Disable protected DLL verification
□ Ignore asserts
□ Load image using large pages if possible
□ Debugger:
□ Stack Backtracer (Meps)
OK Cancel Apply
</details>

图 5-17 选中 Enable Page Heap 选项

![](images/page_299_image_19.webp)

<details>
<summary>text_image</summary>

File Options View
Processes Performance App history Startup Users Details Services
Name PID User name Commit size CPU Memory (p.^)
MsMpEng.exe 2460 SYSTEM 95,416 K 00 49,720 I
NisSrv.exe 4116 LOCAL SERVI... 9,056 K 00 3,024 I
notepad.exe 8168 Administrator 10,248 K 00 8,452 I
notepad.exe 3552 Administrator 1,532 K 00 1,020 I
OneDrive.exe 3220 Administrator 8,620 K 00 5,018 I
</details>

图 5-18 结果对比

（11）为了详细检查额外分配的内存，请使用 Sysinternals 提供的 VMMap 工具。在 Notepad 进程继续运行的情况下打开 VMMap.exe，随后选择使用了页堆的 Notepad 实例，如图 5-19 所示。

![](images/page_300_image_2.webp)

<details>
<summary>text_image</summary>

File Edit View a running process Launch and trace a new process
Name PID User
ApplicationFrameHost.exe 5860 WIN10X86VM\Administrator
browser_broker.exe 3036 WIN10X86VM\Administrator
dlihost.exe 6024 WIN10X86VM\Administrator
explorer.exe 3376 WIN10X86VM\Administrator
explorer.exe 5224 WIN10X86VM\Administrator
Installagent.exe 272 WIN10X86VM\Administrator
MicrosoftEdge.exe 5443 WIN10X86VM\Administrator
MicrosoftEdgeCP.exe 7072 WIN10X86VM\Administrator
MSASCUI.exe 5964 WIN10X86VM\Administrator
notepad.exe 3552 WIN10X86VM\Administrator
OneDrive.exe 3220 WIN10X86VM\Administrator
rdpdip.exe 3752 WIN10X86VM\Administrator
RuntimeBroker.exe 2212 WIN10X86VM\Administrator
SearchUI.exe 6752 WIN10X86VM\Administrator
SettingSynchlost.exe 5788 WIN10X86VM\Administrator
< Refresh Show All Processes OK Cancel
</details>

图 5-19 选择使用了页堆的 Notepad 实例

（12）打开另一个 VMMap 实例，在其中选择另一个 Notepad 实例。并列显示两个窗口以便观察对比，如图 5-20 所示。

![](images/page_300_image_5.webp)

<details>
<summary>flowchart</summary>

This image displays a data flowchart for a Java file named 'VIM Net Software', showing the process steps, memory addresses, and associated values across different file types.
</details>

图 5-20 并列显示两个窗口以便观察对比

（13）注意，提交大小的差异可以从 Private Data 部分很清楚地观察到。
(14) 单击两个 VMMap 实例窗口中间的 Private Data 一行，在底部视图中显示其组成部分（截图中按照大小排序），如图 5-21 所示。
(15) 图 5-21 中的左侧截图（使用页堆的 Notepad）明显消耗了更多内存。打开其中一个 1024KB 的块，应该可以看到图 5-22 所示的内容。
（16）可以看到，已提交页面之间的保留页有助于发现经由页堆导致的缓冲区溢出和缓冲区不足问题。在 Gflags 中取消选中 Enable Page Heap 选项并单击 Apply 按钮，这样以后运行的 Notepad 实例就不再使用页堆了。

![](images/page_301_image_2.webp)

<details>
<summary>flowchart</summary>

This image displays a data processing workflow for a 3D object, showing the sequence of address input through various processing stages (Type, Size, Committed) to produce final output.
</details>

图 5-21 在底部视图中显示其组成部分

![](images/page_301_image_4.webp)

<details>
<summary>text_image</summary>

Address	Type	Size	Committed	Private	Total W/S	Private..._Sharea...
009F2000	Private Data	4 K	4 K	4 K	
009F3000	Private Data	4 K	
009F4000	Private Data	4 K	4 K	4 K	4 K	
009F5000	Private Data	4 K	
009F6000	Private Data	4 K	4 K	
009F7000	Private Data	4 K	
009F8000	Private Data	4 K	4 K	4 K	4 K	
009F9000	Private Data	4 K	
009FA000	Private Data	4 K	4 K	4 K	4 K	
009FB000	<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<	C<&C
</details>

图 5-22 打开其中一个 1024KB 的块

有关页堆的详细信息请参阅 “Windows 调试工具” 帮助文档。

## 5.4.9 容错堆

微软已经确认，堆元数据的损坏已经成为应用程序失败的最常见原因之一。为了缓解此类问题并为需要解决此类问题的应用程序开发者提供更有用的资源，Windows 提供了一种名为容错堆（Fault-tolerant Heap，FTH）的功能。FTH 通过两个主要组件来实现:检测组件（FTH 服务器）和缓解组件（FTH 客户端）。

检测组件是一个名为 Fthsvc.dll 的 DLL，位于 Windows 安全中心服务（Wscsvc.dll）中，而安全中心服务使用 Local Service 账户运行在一个共享服务进程中。Windows 错误报告（WER）服务会将应用程序崩溃事件通知给该服务。

当一个应用程序在 Ntdll.dll 中崩溃且其错误状态指出问题源自访问冲突或堆损坏异常时，如果该应用程序尚未包含在 FTH 服务的监视应用程序列表中，FTH 服务将为这个应用程序创建一个用于保存 FTH 数据的“工单”。如果随后该应用程序崩溃的频率超过每小时 4 次，FTH 服务会配置此应用程序以后开始使用 FTH 客户端。

FTH 客户端是一种应用程序兼容性填充码。自 Windows XP 开始就在使用该机制来让依赖老版本 Windows 中特定行为的应用程序顺利运行在新版操作系统中。在本例中，填充码机制会拦截对堆例程的调用，并将其重定向至 FTH 自己的代码。FTH 代码会通过多种缓解措施试图让应用程序从各种与堆有关的错误中恢复出来。

例如，为了预防小缓冲区溢出错误，FTH 会为每个内存分配添加 8 字节的填充 (padding) 和一个 FTH 保留区域。为解决堆块在释放后又被访问这种常见问题，只有在延迟一段时间后才会调用 HeapFree。“被释放”的块会被包含在一个列表中，并且仅在该列表中块的总大小超过 4MB 后才会被释放。如果试图释放不属于堆的区域，或试图释放并未由 HeapFree 的堆句柄参数所识别的堆，这些企图会被忽略。此外如果调用了 exit 或 RtlExitUserProcess，任何块都将不再被真正释放。

在安装缓解措施后，FTH 服务器会持续监视应用程序的失败率。如果失败率没有改观，则缓解措施会被取消。

我们可以在事件查看器中观察到容错堆的行为。为此请执行如下步骤。

(1) 打开 Run 对话框并输入 eventvwr.msc。
（2）在左侧窗格中选择 Event Viewer，选择 Applications and Services，选择 Microsoft，选择 Windows，单击 Fault-Tolerant-Heap。
(3) 单击 Operational 日志。
（4）FTH 可以通过注册表彻底禁用，在注册表 HKLM\Software\Microsoft\FTH 键下将 Enabled 值设置为 0 即可。

该注册表键还包含了与 FTH 有关的不同设置, 如前文提到的延迟以及可执行文件的排除列表 (该列表默认包含了 smss.exe、csrss.exe、wininit.exe、services.exe、winlogon.exe 和 taskhost.exe 等系统进程)。此外该键下还包含一个规则列表 (RuleList 值), 其中列出了为了让 FTH 生效而需要监视的模块和异常类型 (以及一些标志)。默认情况下这里只有一条规则, 对应着 Ntdll.dll 中类型为 STATUS\_ACCESS\_VIOLATION (0xc0000005) 的堆问题。

FTH 通常并不会作用于服务，并且出于性能方面的考虑，在 Windows Server 系统上是禁用的。系统管理员也可以通过应用程序兼容性工具包（application compatibility toolkit）手动为应用程序或服务的可执行文件设置填充码。

## 5.5 虚拟地址空间布局

本节将介绍用户地址空间和系统地址空间的组件，以及它们在32位（x86和ARM）和64位（x64）系统中的特定布局。这些信息可以帮助你理解这些平台上有关进程虚拟内存和系统虚拟内存方面的限制。

在 Windows 中，主要有 3 类数据会被映射到虚拟地址空间。

（1）每个进程的私有代码和数据。正如第1章的介绍，每个进程有自己的私有地址空间，该空间无法被其他进程访问。即虚拟地址总会在当前进程的上下文中求值，无法引用任何其他进程定义的地址。因此进程中的线程永远无法访问私有地址空间范围外的虚拟地址。就算这条规则对共享内存同样成立，因为共享内存区域会映射到每个参与进程中，同样只能由每个进程用自己的每个进程地址访问。同理，跨进程内存函数（ReadProcessMemory 和 WriteProcessMemory）是由目标进程上下文中运行的内核模式代码来执行的。进程虚拟地址空间也叫作页表（page table），详细介绍参见5.6节。每个进程都有自己的一套页表，该页表会存储在仅内核模式可以访问的页面中，因此进程中用户模式的线程无法修改自己的地址空间布局。

（2）整个会话范围的代码和数据。会话空间包含了每个会话的通用信息（见第2章）。会话由进程以及其他系统对象（例如窗口站、桌面、窗口）组成，代表一个用户的登录会话。每个会话包含一个该会话专用的换页池区域，Windows子系统（Win32k.sys）内核模式的部分会使用该区域分配会话私有的GUI数据结构。此外，每个会话都有自己的Windows子系统进程（Csrss.exe）副本和登录进程（Winlogon.exe）副本。会话管理器进程（Smss.exe）负责创建新会话，包括加载会话的私有Win32k.sys副本，创建会话私有的对象管理器命名空间（有关对象管理器的详细信息，请参阅卷2第8章），并为该会话创建Csrss.exe和Winlogon.exe进程实例。为了实现会话的虚拟化，所有会话范围的数据结构会映射至一个名为会话空间的系统空间区域。在创建进程时，该地址范围会被映射至与该进程所属会话相关联的页面。

（3）整个系统范围的代码和数据。系统空间包含仅内核模式代码（无论当前执行的进程是什么）可见的全局操作系统代码和数据结构。系统空间由下列组件组成。

系统代码。包含操作系统映像、HAL 和用于引导系统的设备驱动程序。
非换页池。不可换页的系统内存堆。
换页池。可换页的系统内存堆。
系统缓存。用于映射系统缓存中已打开文件的虚拟地址空间（见卷2第11章）。
系统页表项（Page Table Entry，PTE）。用于映射系统页面（如 I/O 空间、内核栈和内存描述符列表）的系统 PTE 池。使用性能监视器检查 Memory: Free System Page Table Entries 值即可了解可用系统 PTE 的数量。
系统工作集列表。一种工作集列表数据结构，描述了3个系统工作集:系统缓存、换页池以及系统PTE。
系统映射视图。可用于映射 Win32k.sys（Windows 子系统中可加载的内核模式部分）以及它所使用的内核模式图形驱动程序（有关 Win32k.sys 的详情请参阅第 2 章）。
超空间（hyperspace）。这是一种特殊区域，用于进程工作集列表以及其他不需要通过任意进程的上下文访问的每个进程数据。超空间还可用于临时将物理页面映射至系统空间。例如，可用于验证非当前进程的其他进程的进程页表中的页表项（例如当页面从待命列表中移除时）。
崩溃转储信息。专为系统崩溃状态的记录信息预留的空间。
■ HAL 使用情况。专为 HAL 相关结构预留的系统内存。

在介绍过 Windows 中组成虚拟地址空间的基本组件后，我们来看看它在 x86、ARM 和 x64 平台上的布局。

## 5.5.1 x86 地址空间布局

默认情况下，32 位 Windows 中每个用户进程可以获得 2GB 私有地址空间。（剩余 2GB 由操作系统使用。）然而对于 x86 体系结构，可为系统配置 BCD 的 increaseuserva 引导选项分配最大 3GB 的用户地址空间。图 5-23 展示了这两种可能的地址空间布局。

32 位进程增大至 2GB 以上的能力主要是为了满足 32 位应用程序的需求，让它们可以将更多数据保留在物理内存中，进而超过 2GB 地址空间的限制。当然，64 位系统可以提供更大的地址空间。

如果进程需要增大至 2GB 以上的地址空间，（除了使用 increaseuserva 这个系统全局设置）其映像文件头必须设置 IMAGE\_FILE\_LARGE\_ADDRESS\_AWARE 标志。否则 Windows 会为该进程保留额外的地址空间，应用程序将看不到大于 0x7FFFFFFF 的虚拟地址。对额外虚拟内存的访问是一种选择性启用的功能，因为某些应用程序已经假设自己最多只能获得 2GB 的地址空间。由于引用小于 2GB 地址的指针其高位始终为零（引用 2GB的地址空间需要 31 位)，这些应用程序可以将自己指针中的高位作为自己数据的标志位（当然还需要在引用数据之前将其清除）。如果使用 3GB 地址空间，可能会无意中截断了值大于 2GB 的指针，进而导致程序出错甚至可能造成数据损坏。若要设置该标志，可在构建可执行文件时指定/LARGEADDRESSAWARE 链接器标志。或者可以在 Visual Studio 中使用 Property 页面（选择 Linker，选择 System，单击 Enable Large Addresses。）如果使用诸如 Editbin.exe（包含在 Windows SDK 工具中）等工具，甚至可以在不进行构建（也无须源代码）的情况下为可执行映像文件添加该标志（前提是文件不包含数字签名）。如果在具备 2GB 用户地址空间的系统中运行应用程序，该标志将不产生任何效果。

![](images/page_304_image_3.webp)

<details>
<summary>text_image</summary>

FFFFFFF
FFC00000
C0C00000
C0800000
C0000000
80000000
7FFF0000
00000000
HAL保留 (4MB)
系统缓存
换页池
非换页池
超空间 (4MB)
进程页表 (8MB)
内核和执行体
HAL
驱动程序
不可访问 (64KB)
EXE代码
全局变量
线程栈
DLL代码
(2GB-64KB)
FFFFFFF
C0000000
1GB系统空间
3GB用户
地址空间
00000000
</details>

图 5-23 x86 地址空间布局（左侧为 2GB 布局，右侧为 3GB 布局）

多个系统映像已标记为可感知大地址空间，因此它们可以从使用大进程地址空间的系统中获益。这些映像如下。

(1) Lsass.exe。本地安全机构子系统。
(2) Inetinfo.exe。互联网信息服务器。
(3) Chkdsk.exe。磁盘检查工具。
(4) Smss.exe。会话管理器。
(5) Dllhst3g.exe。一个特殊版本的 Dllhost.exe（适用于 COM+应用程序）。

## 实验:检查应用程序是否可感知大地址空间

我们可以使用 Visual Studio 工具（以及老版本的 Windows SDK）提供的 Dumpbin 工具检查其他可执行文件，并判断它们是否支持大地址空间。使用/headers 标志即可显示所需结果。例如，针对会话管理器运行 Dumpbin 的结果如下。

```txt
dumpbin /headers c:\windows\system32\smss.exe
Microsoft (R) COFF/PE Dumper Version 14.00.24213.1
Copyright (C) Microsoft Corporation. All rights reserved.
```

```txt
Dump of file c:\windows\system32\smss.exe
PE signature found
File Type: EXECUTABLE IMAGE
FILE HEADER VALUES
    14C machine (x86)
        5 number of sections
    57898F8A time date stamp Sat Jul 16 04:36:10 2016
        0 file pointer to symbol table
        0 number of symbols
    E0 size of optional header
    122 characteristics
        Executable
        Application can handle large (>2GB) addresses
        32 bit word machine
```

最后，默认情况下使用 VirtualAlloc、VirtualAllocEx 和 VirtualAllocExNumastart 执行的内存分配是从低位虚拟地址开始，并向着高位地址增长的。除非进程分配了大量内存，或虚拟地址空间的碎片化问题非常严重，否则永远不会达到非常高位的地址上。因此出于测试目的，我们可以使用 VirtualAlloc\* 函数的 MEM\_TOP\_DOWN 标志，或在注册表 HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management 键下创建一个名为 AllocationPreference 的 DWORD 值，并将其数值设置为 0x100000，借此强制从高位地址开始分配内存。

下列输出结果显示了在不使用 increaseuserva 选项引导的 32 位 Windows 计算机上，通过运行 TestLimit 工具（见上一个实验）进行内存泄露的结果。

```txt
Testlimit.exe -r

Testlimit v5.24 - test Windows limits
Copyright (C) 2012-2015 Mark Russinovich
Sysinternals - www.sysinternals.com

Process ID: 5500

Reserving private bytes (MB)...
Leaked 1978 MB of reserved memory (1940 MB total leaked). Lasterror: 8
```

该进程设法保留了将近 2GB 上限（但不精确相等）的内存。该进程的地址空间映射了 EXE 代码和多个 DLL，因此自然无法通过常规进程保留整个地址空间。

在同一个系统中，我们可以在以管理员身份运行的命令提示符窗口中运行如下命令切换至 3GB 地址空间。

```batch
C:\WINDOWS\system32>bcdedit /set increaseuserva 3072
```

The operation completed successfully.

注意，该命令允许我们（以 MB 为单位）指定介于 2048（默认的 2GB）和 3072（最大 3GB）之间的任何数值。重新启动系统后改动即可生效，随后再次运行 TestLimit。

```txt
Testlimit.exe -r

Testlimit v5.24 - test Windows limits
Copyright (C) 2012-2015 Mark Russinovich
```

```txt
Sysinternals - www.sysinternals.com

Process ID: 2308

Reserving private bytes (MB)...
Leaked 2999 MB of reserved memory (2999 MB total leaked). Lasterror: 8
```

TestLimit 能够泄露大约 3GB，这一点符合预期。而这正是因为 TestLimit 是使用/LARGEADDRESSAWARE 链接的。如果不这样做，那么最终结果将与不使用 increaseuserva 选项引导系统时的结果一样。

![](images/page_306_image_4.webp)

注意 如果希望将系统恢复为默认的每个进程 2GB 地址空间，请运行 bcdedit / deletevalue increaseuserva 命令。

## 5.5.2 x86 系统地址空间布局

32 位版 Windows 使用虚拟地址分配器实现了一种动态系统地址空间布局。不过依然会保留一些特定区域，如图 5-23 所示。然而很多内核模式结构使用了动态地址空间分配，因此这些结构的虚拟地址并不一定是连续的。它们的每个地址都可能位于系统地址空间不同区域内不连续的多个内存片段里。通过这种方式分配系统地址空间，主要用于非换页池、换页池、特殊池、系统 PTE、系统映射视图、文件系统缓存、PFN 数据库和会话空间等场景。

## 5.5.3 x86 会话空间

对于包含多个会话的系统（通常几乎所有系统都是如此，系统进程和服务使用会话0，首个登录用户使用会话1），每个会话独有的代码和数据会映射至系统地址空间，并被该会话中的进程共享。图5-24展示了会话空间的常规布局。会话空间中组件的大小与内核系统地址空间的其他部分一样，可由内存管理器根据需要动态配置并调整大小。

![](images/page_306_image_10.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["会话数据结构和工作集"] --> B["会话视图映射"]
  B --> C["会话换页池"]
  C --> D["会话驱动程序映像"]
  D --> E["Win32k.sys"]
```
</details>

图 5-24 x86 会话空间布局（所呈现组件未按比例绘制）

## 实验:查看会话

通过使用任务管理器、Process Explorer 或内核模式调试器查看会话 ID，即可了解哪些进程属于哪个会话。如果使用内核模式调试器，可以使用!session 命令列出所有活动会话，如下所示。

```txt
lkd> !session
Sessions on machine: 3
Valid Sessions: 0 1 2
Current Session 2
```

随后即可使用!session -s 命令设置活动会话，并使用!sprocess 命令显示该会话中的会话数据结构地址和进程。

```txt
1kd> !session -s 1
```

```txt
Sessions on machine: 3
Implicit process is now d4921040
Using session 1

lkd> !sprocess
Dumping Session 1
```

MM SESSION SPACE d9306000

```txt
_MMSESSION           d9306c80
PROCESS d4921040 SessionId: 1 Cid: 01d8 Peb: 00668000 ParentCid: 0138
    DirBase: 179c5080 ObjectTable: 00000000 HandleCount: 0.
    Image: smss.exe

PROCESS d186c180 SessionId: 1 Cid: 01ec Peb: 00401000 ParentCid: 01d8
    DirBase: 179c5040 ObjectTable: d58d48c0 HandleCount: <Data Not Accessible>
    Image: csrss.exe

PROCESS d49acc40 SessionId: 1 Cid: 022c Peb: 03119000 ParentCid: 01d8
    DirBase: 179c50c0 ObjectTable: d232e5c0 HandleCount: <Data Not Accessible>
    Image: winlogon.exe

PROCESS dc0918c0 SessionId: 1 Cid: 0374 Peb: 003c4000 ParentCid: 022c
    DirBase: 179c5160 ObjectTable: dc28f6c0 HandleCount: <Data Not Accessible>
    Image: LogonUI.exe

PROCESS dc08e900 SessionId: 1 Cid: 037c Peb: 00d8b000 ParentCid: 022c
    DirBase: 179c5180 ObjectTable: dc249640 HandleCount: <Data Not Accessible>
    Image: dwm.exe
```

要查看会话细节信息，可使用 dt 命令转储 MM\_SESSION\_SPACE 结构，如下所示。

```txt
1kd> dt nt!_mm_session_space d9306000
+0x000 ReferenceCount : 0n4
+0x004 u : <unnamed-tag>
+0x008 SessionId : 1
+0x00c ProcessReferenceToSession : 0n6
+0x010 ProcessList : _LIST_ENTRY [ 0xd4921128 - 0xdc08e9e8 ]
+0x018 SessionPageDirectoryIndex : 0x1617f
+0x01c NonPagablePages : 0x28
+0x020 CommittedPages : 0x290
+0x024 PagedPoolStart : 0xc0000000 Void
+0x028 PagedPoolEnd : 0xffbffff Void
+0x02c SessionObject : 0xd49222b0 Void
+0x030 SessionObjectHandle : 0x800003ac Void
+0x034 SessionPoolAllocationFailures : [4] 0
+0x044 ImageTree : _RTL_AVL_TREE
+0x048 LocaleId : 0x409
+0x04c AttachCount : 0
+0x050 AttachGate : _KGATE
+0x060 WsListEntry : _LIST_ENTRY [ 0xcdcde060 - 0xd6307060 ]
+0x080 Lookaside : [24] _GENERAL_LOOKASIDE
+0xc80 Session : _MMSESSION
```

## 实验:查看会话空间使用情况

我们可以在内核模式调试器中使用!vm 4 命令查看会话空间的内存使用情况。例如，在使用远程桌面连接的 32 位 Windows 客户端系统中的输出结果如下，从中可见共有 3 个会话:默认的两个会话外加远程会话。（地址为前文提到的 MM\_SESSION\_SPACE 对象的地址。）

```txt
lkd> !vm 4
...
Terminal Server Memory Usage By Session:

Session ID 0 @ d6307000:
Paged Pool Usage:      2012 Kb
NonPaged Usage:       108 Kb
Commit Usage:         2292 Kb

Session ID 1 @ d9306000:
Paged Pool Usage:      2288 Kb
NonPaged Usage:       160 Kb
Commit Usage:         2624 Kb

Session ID 2 @ cdcde000:
Paged Pool Usage:      7740 Kb
NonPaged Usage:       208 Kb
Commit Usage:         8144 Kb

Session Summary
Paged Pool Usage:   12040 Kb
NonPaged Usage:     476 Kb
Commit Usage:    13060 Kb
```

## 5.5.4 系统页表项

系统页表项（PTE）可用于动态地映射系统页面（如 I/O 空间、内核栈、内存描述符列表）。(有关内存描述符列表, 即 MDL 的简单介绍见第 6 章。) 系统 PTE 资源是有限的。在 32 位 Windows 中，系统 PTE 的可用数量在理论上可以供系统描述 2GB 大小的持续系统虚拟地址空间。在 64 位 Windows 10 和 Windows Server 2016 中，系统 PTE 最多可描述 16TB 的连续虚拟地址空间。

## 实验:查看系统 PTE 信息

我们可以使用性能计数器的 Memory: Free System Page Table Entries 计数器值了解系统 PTE 的可用数量，或者也可以使用调试器中的!sysptes 或!vm 命令。此外还可以将 \_MI\_SYSTEM\_PTE\_TYPE 结构作为内存状态（MiState）变量（或在 Windows 8.x、Windows Server 2012/2012R2 中作为 MiSystemPteInfo 全局变量）的一部分转储出来。借此还可以了解系统中发生了多少次 PTE 分配失败。如果该值较大，则意味着可能存在问题，甚至系统 PTE 存在泄露。

```txt
kd> !sysptes
System PTE Information
  Total System Ptes 216560
    starting PTE: c0400000
  free blocks: 969  total free: 16334 largest free block: 264

kd> ? MiState
Evaluate expression: -2128443008 = 81228980

kd> dt nt!_MI_SYSTEM_INFORMATION SystemPtes
  +0x3040 SystemPtes : _MI_SYSTEM_PTE_STATE
```

```diff
kd> dt nt!_mi_system_pte_state SystemViewPteInfo 81228980+3040
+0x10c SystemViewPteInfo : _MI_SYSTEM_PTE_TYPE

kd> dt nt!_mi_system_pte_type 81228980+3040+10c
+0x000 Bitmap : _RTL_BITMAP
+0x008 BasePte : 0xc0400000 _MMPTE
+0x00c Flags : 0xe
+0x010 VaType : c ( MiVaDriverImages )
+0x014 FailureCount : 0x8122bae4 -> 0
+0x018 PteFailures : 0
+0x01c SpinLock : 0
+0x01c GlobalPushLock : (null)
+0x020 Vm : 0x8122c008 _MMSUPPORT_INSTANCE
+0x024 TotalSystemPtes : 0x120
+0x028 Hint : 0x2576
+0x02c LowestBitEverAllocated : 0xc80
+0x030 CachedPtes : (null)
+0x034 TotalFreeSystemPtes : 0x73
```

如果看到大量系统 PTE 失败, 可以启用系统 PTE 追踪, 为此请在注册表 HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management 键下创建一个名为 TrackPtes 的 DWORD 值, 并将其数值设置为 1。随后即可使用!sysptes 4 命令显示分配器列表。

## 5.5.5 ARM 地址空间布局

ARM 地址空间布局几乎与 x86 地址空间的完全相同，如图 5-25 所示。单纯从内存管理方面来看，内存管理器对 ARM 系统和 x86 系统的处理没有任何区别。主要差异仅在于地址转换层，详见 5.6 节。

![](images/page_309_image_6.webp)

<details>
<summary>text_image</summary>

FFFFFFF
FFC00000
C0800000
C0400000
C0000000
80000000
7FFF0000
00000000
HAL保留 (4MB)
系统缓存
换页池
非换页池
超空间 (4MB)
进程页表 (8MB)
内核和执行体
HAL
驱动程序
不可访问 (64KB)
EXE代码
全局变量
线程栈
DLL代码
(2GB-64KB)
FFFFFFF
FFFFFFF
C0000000
00000000
</details>

图 5-25 ARM 地址空间布局

## 5.5.6 64位地址空间布局

理论上，64位虚拟地址空间可达16EB（exabyte），即18446744073709551616字节。目前在处理器方面的限制导致最多只能使用 48 位地址，因此地址空间最大可以达到 256TB（2 的 48 次方）。该地址空间会对半划分，低位的 128TB 供私有用户进程使用，高位的 128TB 供系统空间使用。（在 Windows 10 和 Windows Server 2016 中）系统空间将进一步划分为多个不同大小的区域，如图 5-26 所示。很明显，相比 32 位，从地址空间大小的角度来看，64 位代表着一次重大的飞跃。但是注意，由于最新版 Windows 为内核空间使用了 ASLR（地址空间布局随机化）机制，不同内核节（section）的实际起始地址并不一定是图 5-26 所示的地址。

![](images/page_310_image_3.webp)

<details>
<summary>flowchart</summary>

This flowchart illustrates the architecture and data flow of a system, showing how various storage capacities (e.g., 512 GB-16 TB) are processed through different processing stages to generate a final hardware resource.
</details>

图 5-26 x64 地址空间布局

![](images/page_310_image_5.webp)

注意 Windows 8 和 Windows Server 2012 地址空间被限制为 16TB，这是由 Windows 在实现方面的局限导致的，详见本书第 6 版卷 2 第 10 章。当然，这个空间中的 8TB 供进程使用，另外 8TB 供系统空间使用。

可感知大地址空间的 32 位映像在 64 位 Windows 上（通过 Wow64）运行时还能获得额外收益。此类映像实际上会获得 4GB 的全部可用用户地址空间。毕竟如果映像可以支持 3GB 指针，4GB 指针也无法造成任何区别，因为与从 2GB 切换至 3GB 时不同，此时并不涉及更多位数。下列输出结果显示了以 32 位应用程序方式运行的 TestLimit 在 64 位 Windows 计算机上保留的地址空间。

C:\Tools\Sysinternals>Testlimit.exe -r

Testlimit v5.24 - test Windows limits

```txt
Copyright (C) 2012-2015 Mark Russinovich Sysinternals -
```

```txt
Process ID: 264
```

```txt
Reserving private bytes (MB)...
Leaked 4008 MB of reserved memory (4008 MB total leaked). Lasterror: 8
Not enough storage is available to process this command.
```

上述结果源自 TestLimit 链接时所用的/LARGEADDRESSAWARE 选项。如果不这样做，每次运行时的结果都将是大概 2GB。64 位应用程序在链接时如果不使用/LARGEADDRESSAWARE 选项，将和 32 位应用程序类似，只能使用进程虚拟地址空间的前 2GB。（因此 Visual Studio 中进行 64 位构建时将默认设置该标签。）

## 5.5.7 x64 虚拟寻址的局限

前文曾经讨论过，64位虚拟地址空间最大可允许16EB的虚拟内存，相比32位寻址的4GB，这已经是非常巨大的提升。然而无论当今或可预见的未来，计算机都不会需要如此多的内存。

因此为了简化芯片的体系架构并避免不必要的开销（尤其是地址转换方面的开销，下文将详细讨论），AMD 和 Intel 目前的 x64 处理器均只实现了 256TB 的虚拟地址空间。也就是说，在完整的 64 位虚拟地址中，只实现了最低的 48 位地址。然而虚拟地址依然是 64 位宽的，在寄存器或内存中存储时需要占用 8 个字节。接下来的高 16 位（48 到 63 位）必须设置为与所实现的最高位（第 47 位）相同的值，这也是一种类似于二进制补码运算（complement arithmetic）符号扩展的过程。符合这种规则的地址也可称为规范的（canonical）地址。

根据这些规则，地址空间的下半段按预期始于 0x0000000000000000，止于 0x00007FFFFFFFF；地址空间的上半段始于 0xFFFF800000000000，止于 0xFFFFFFFFFFFFF。每个规范的区域均为 128TB。随着以后的新处理器开始实现更多地址位，内存的下半段将向上扩展至 0x7FFFFFFFFFFFFFFF，而上半段将向下扩展至 0x800000000000000。

## 5.5.8 动态系统虚拟地址空间管理

32 位版 Windows 会通过本节介绍的内部内核虚拟分配器机制管理系统地址空间。目前，64 位 Windows 无须在虚拟地址空间管理过程中使用该分配器（因而避免了相关成本），因为每个区域都是静态定义的（见图 5-26）。

当系统初始化时，MiInitializeDynamicVa 函数会将基本动态范围和可用虚拟地址设置为所有可用的内核空间。随后会使用 MiInitializeSystemVaRange 函数，为引导加载器映像、进程空间（超空间）以及 HAL 初始化地址空间范围，该函数可用于设置硬编码的地址范围（仅限 32 位系统）。随后，当非换页池初始化后，还将再次使用该函数为非换页池保留虚拟地址范围。最后在加载驱动程序时，地址范围会被重新标记为驱动程序映像的范围，而不再是引导加载的范围。

在这之后，系统虚拟地址空间的其他部分可通过 MiObtainSystemVa（及与它类似的 MiObtainSessionVa）和 MiReturnSystemVa 以动态方式请求并释放。如扩展系统缓存、系统 PTE、非换页池、换页池或特殊池等操作，使用大空间映射内存的操作，创建 PFN 操作，及新建会话操作，这些操作都会导致为特定范围分配动态虚拟地址。

每次内核虚拟地址空间分配器通过某类虚拟地址获取要使用的虚拟内存范围时，还会更新 MiSystemVaType 数组，该数组中包含了新分配范围的虚拟地址类型信息。MiSystemVaType 数组中可以出现的值见表 5-9。

表 5-9 MiSystemVaType 数组中可以出现的值

| 区域 | 描述 | 可限制 |
| --- | --- | --- |
| MiVaUnused (0) | 未使用 | 不适用 |
| MiVaSessionSpace (1) | 会话空间的地址 | 是 |
| MiVaProcessSpace (2) | 进程地址空间的地址 | 否 |
| MiVaBootLoaded (3) | 引导加载器所加载映像的地址 | 否 |
| MiVaPfnDatabase (4) | PFN 数据库的地址 | 否 |
| MiVaNonPagedPool(5) | 非换页池的地址 | 是 |
| MiVaPagedPool(6) | 换页池的地址 | 是 |
| MiVaSpecialPoolPaged(7) | 特殊池(换页)的地址 | 否 |
| MiVaSystemCache(8) | 系统缓存的地址 | 否 |
| MiVaSystemPtes(9) | 系统 PTE 的地址 | 是 |
| MiVaHal(10) | HAL 的地址 | 否 |
| MiVaSessionGlobalSpace (11) | 会话全局空间的地址 | 否 |
| MiVaDriverImages(12) | 已加载驱动程序映像的地址 | 否 |
| MiVaSpecialPoolNonPaged(13) | 特殊池(非换页)的地址 | 是 |
| MiVaSystemPtesLarge(14) | 大页 PTE 的地址 | 是 |

虽然按需动态保留虚拟地址空间的能力可以更好地管理虚拟内存，但如果缺乏释放这些内存的能力，这样的好处根本无从谈起。因此当换页池或系统缓存可以缩小时，或特殊池和大页映射被释放时，相关虚拟地址也将被释放。引导注册表被释放时也是类似情况。这样即可根据每个组件的使用情况动态地管理内存。另外，组件也可以通过MiReclaimSystemVa回收内存，这需要当可用虚拟地址空间低于128MB时，能够（通过解除对节的引用来）清空与系统缓存相关的虚拟地址。如果初始非换页池被释放，也将进行这样的回收。

除了更好地划分比例并更好地管理不同内核内存消耗者专属的虚拟地址，在降低内存占用方面动态虚拟地址分配器也能提供显著价值。此时并不需要手动预分配静态页表项和页表，而是可以按需分配与页面有关的结构。在32位和64位系统中，这样做都可以减少引导时的内存用量，因为未被使用的地址并不需要分配页表。同时这也意味着在64位系统上，保留的大地址空间区域并不需要将其页表映射至内存中。这样它们就可以有任意大小的界限，尤其是在只有少量物理内存为所生成的换页结构提供支撑的系统中。

## 实验:查询系统虚拟地址的使用情况（Windows 10 和 Windows Server 2016）

我们可以使用内核模式调试器查看每个系统虚拟地址类型的当前用量和峰值用量。(MI\_VISIBLE\_STATE 类型的)全局变量 MiVisibleState 提供了公开符号中可用的信息。(下列例子来自 x86 Windows 10。)

（1）若要查看 MiVisibleState 提供的信息，请转储该结构以及它的值。

```txt
lkd> dt nt!_mi_visible_state poi(nt!MiVisibleState)
+0x000 SpecialPool      : _MI_SPECIAL_POOL
+0x048 SessionWsList   : _LIST_ENTRY [ 0x91364060 - 0x9a172060 ]
+0x050 SessionIdBitmap : 0x8220c3a0 _RTL_BITMAP
+0x054 PagedPoolInfo   : _MM_PAGED_POOL_INFO
+0x070 MaximumNonPagedPoolInPages : 0x80000
+0x074 SizeOfPagedPoolInPages : 0x7fc00
+0x078 SystemPteInfo   : _MI_SYSTEM_PTE_TYPE
+0x0b0 NonPagedPoolCommit : 0x3272
+0x0b4 BootCommit       : 0x186d
+0x0b8 MdlPagesAllocated : 0x105
+0x0bc SystemPageTableCommit : 0x1e1
+0x0c0 SpecialPagesInUse : 0
+0x0c4 WsOverheadPages : 0x775
+0x0c8 VadBitmapPages   : 0x30
+0x0cc ProcessCommit   : 0xb40
+0x0d0 SharedCommit    : 0x712a
+0x0d4 DriverCommit    : 0n7276
+0x100 SystemWs          : [3] _MMSUPPORT_FULL
+0x2c0 SystemCacheShared : _MMSUPPORT_SHARED
+0x2e4 MapCacheFailures : 0
+0x2e8 PagefileHashPages : 0x30
+0x2ec PteHeader       : _SYSPTES_HEADER
+0x378 SessionSpecialPool : 0x95201f48 _MI_SPECIAL_POOL
+0x37c SystemVaTypeCount : [15] 0
+0x3b8 SystemVaType      : [1024] ""
+0x7b8 SystemVaTypeCountFailures : [15] 0
+0x7f4 SystemVaTypeCountLimit : [15] 0
+0x830 SystemVaTypeCountPeak : [15] 0
+0x86c SystemAvailableVa : 0x38800000
```

（2）请注意最后面有 15 个元素的多个数组，它们对应着表 5-8 中的系统虚拟地址类型。SystemVaTypeCount 和 SystemVaTypeCountPeak 数组的内容如下。

```txt
1kd> dt nt!_mi_visible_state poi(nt!mivisiblestate) -a SystemVaTypeCount
+0x37c SystemVaTypeCount :
[00] 0
[01] 0x1c
[02] 0xb
[03] 0x15
[04] 0xf
[05] 0x1b
[06] 0x46
[07] 0
[08] 0x125
[09] 0x38
[10] 2
[11] 0xb
[12] 0x19
[13] 0
[14] 0xd
1kd> dt nt!_mi_visible_state poi(nt!mivisiblestate) -a SystemVaTypeCountPeak
+0x830 SystemVaTypeCountPeak :
[00] 0
[01] 0x1f
[02] 0
```

```asm
[03] 0x1f
[04] 0xf
[05] 0x1d
[06] 0x51
[07] 0
[08] 0x1e6
[09] 0x55
[10] 0
[11] 0xb
[12] 0x5d
[13] 0
[14] 0xe
```

实验:查询系统虚拟地址的使用情况（Windows 8.x 和 Windows Server 2012/2012 R2）

我们可以使用内核模式调试器查看每个系统虚拟地址类型的当前用量和峰值用量。对于表 5-8 列出的每个系统虚拟地址类型，内核中的 MiSystemVaTypeCount、MiSystemVaTypeCountFailures 和 MiSystemVaTypeCountPeak 全局数组包含了每个类型的大小、失败计数以及峰值大小。该大小为 PDE 映射（见 5.6 节）的倍数，实际上也是大页面的大小（x86 系统中为 2MB）。我们可以按照如下方式转储系统用量与峰值用量。失败计数也可以用类似方式查看。（下列范例来自 32 位 Windows 8.1 系统。）

```txt
lkd> dd /c 1 MiSystemVaTypeCount L f
81c16640 00000000
81c16644 0000001e
81c16648 0000000b
81c1664c 00000018
81c16650 0000000f
81c16654 00000017
81c16658 0000005f
81c1665c 00000000
81c16660 000000c7
81c16664 00000021
81c16668 00000002
81c1666c 00000008
81c16670 0000001c
81c16674 00000000
81c16678 0000000b
lkd> dd /c 1 MiSystemVaTypeCountPeak L f
81c16b60 00000000
81c16b64 00000021
81c16b68 00000000
81c16b6c 00000022
81c16b70 0000000f
81c16b74 0000001e
81c16b78 0000007e
81c16b7c 00000000
81c16b80 00000e3
81c16b84 0000027
81c16b88 00000000
81c16b8c 0000008
81c16b90 0000059
81c16b94 0000000
81c16b98 000000b
```

理论上，只要有足够的可用系统虚拟地址空间，分配给组件的各种虚拟地址范围就可以随意增长。实际上，在32位系统中，出于可靠性和稳定性方面的考虑，内核分配器实现了对每种虚拟地址类型加以限制的能力。（在64位系统中，内核地址空间的枯竭还不足以成为问题。）虽然默认并未施加任何限制，但系统管理员可以使用注册表为目前标记为可限制的虚拟地址类型（见表5-8）修改相应的限制。

如果在 MiObtainSystemVa 调用过程中，当前请求超过了可用限制，会标记出失败（参阅上一个实验），并且无论是否还有可用内存，都将请求一次回收操作。这有助于缓解内存压力，并有可能让下一次虚拟地址分配尝试获得成功。不过别忘了，这个回收操作仅影响系统缓存和非换页池。

## 实验:设置系统虚拟地址限制

MiSystemVaTypeCountLimit 数组包含了与系统虚拟地址用量有关的限制，可分别设置给每种类型的地址。目前，内存管理器只允许限制某些类型的虚拟地址，并提供了使用一个未文档化的系统调用，在运行过程中为系统动态设置限制的能力。表 5-8 列出的部分类型支持这样的限制。

我们可以使用 MemLimit 工具（来自本书的随附资源）在 32 位系统上查询这些地址类型并为其设限，同时可借助该工具查看虚拟地址空间的当前与峰值用量。我们可以这样使用 -q 标志查询当前限制，如下所示。

```txt
C:\Tools>MemLimit.exe -q

MemLimit v1.01 - Query and set hard limits on system VA space consumption
Copyright (C) 2008-2016 by Alex Ionescu
```

System Va Consumption:

```txt
Type                  Current          Peak           Limit
Non Paged Pool       45056 KB      55296 KB         0 KB
Paged Pool       151552 KB      165888 KB         0 KB
System Cache     446464 KB      479232 KB         0 KB
System PTEs        90112 KB      135168 KB         0 KB
Session Space       63488 KB      73728 KB         0 KB
```

随后作为实验，可以使用下列命令为换页池设置 100MB 的限制。

```batch
memlimit.exe -p 100M
```

接下来可以使用 Sysinternals 的 TestLimit 工具创建尽可能多的句柄。通常来说，只要有足够的换页池，大概可以创建约 1600 万个句柄。但在限制到 100MB 后，可创建的句柄数量就少多了。

```batch
C:\Tools\Sysinternals>Testlimit.exe -h

Testlimit v5.24 - test Windows limits
Copyright (C) 2012-2015 Mark Russinovich
Sysinternals -
```

```txt
Process ID: 4780
```

```txt
Creating handles...
Created 10727844 handles. Lasterror: 1450
```

有关对象、句柄以及换页池用量的详细信息见卷2第8章。

## 5.5.9 系统虚拟地址空间配额

5.5.8 节讨论的系统虚拟地址空间限制可在整个系统范围内，针对某个内核组件的虚拟地址空间加以限制。然而如果作为整体应用给系统，该方式只能在 32 位系统上生效。为了满足系统管理员可能提出的、更具体的配额要求，内存管理器通过与进程管理器配合，可以为每个进程强制施加系统范围或仅限特定用户的配额。

我们可以在注册表 HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management 键下配置 PagedPoolQuota、NonPagedPoolQuota、PagingFileQuota 和 Working SetPagesQuota 值，借此限制特定进程每个类型的地址可以使用多少内存。该信息会在系统初始化时读取，同时还会生成默认的系统配额块并将其分配给所有系统进程。（用户进程可获得默认系统配额块的副本，除非按照下文介绍的方式配置了每个用户配额。）

要启用每个用户配额，我们可以在注册表 HKLM\SYSTEM\CurrentControlSet\Session Manager\Quota System 键下创建子键，每个子键对应一个特定用户 SID。随后即可在特定 SID 子键下创建前文提到的值，借此为该用户创建的进程强制施加限制。表 5-10 显示了这些值的配置方式（能否在运行时配置）以及所需特权。

表 5-10 进程配额类型

| 值名称 | 描述 | 值类型 | 动态配置 | 特权 |
| --- | --- | --- | --- | --- |
| PagedPoolQuota | 此进程可分配换页池的最大大小 | MB 为单位的大小 | 仅限以 System 令牌运行的进程 | SeIncreaseQuota Privilege |
| NonPagedPool Quota | 此进程可分配非换页池的最大大小 | MB 为单位的大小 | 仅限以 System 令牌运行的进程 | SeIncreaseQuota Privilege |
| PagingFileQuota | 此进程可包含的、由页面文件支撑的页面数量最大值 | 页面数 | 仅限以 System 令牌运行的进程 | SeIncreaseQuota Privilege |
| WorkingSetPages Quota | 此进程可在自己工作集(物理内存)中使用的页面数量最大值 | 页面数 | 支持 | SeIncreaseBasePriorityPrivilege,除非请求的是清空操作 |

## 5.5.10 用户地址空间布局

正如内核地址空间为动态的，用户地址空间也可以构建为动态的。线程栈、进程堆，以及已加载映像（如 DLL 和可执行文件）的地址都可通过 ASLR 机制动态地计算出来（前提是应用程序及其映像支持该功能）。

在操作系统层面上，用户地址空间可分为几个明确定义的内存区域，如图 5-27 所示。可执行文件和 DLL 本身均表现为内存映射的映像文件，随后是进程堆以及进程中的线程栈。除了这些区域（以及一些保留的系统结构，例如 TEB 和 PEB）外，所有其他内存分配都依赖于运行时并生成于运行时。ASLR 会负责处理所有依赖于运行时的区域位置，并与 DEP 一起提供了一种机制，让通过远程操纵内存挖掘系统数据的做法变得难以成功。由于 Windows 代码和数据都放置在动态位置上，攻击者将无法在程序或系统提供的 DLL 中通过典型的硬编码方式获得有意义的偏移量。

![](images/page_316_image_11.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["随机选择的加载地址"] --> B["线程栈"]
  A --> C["动态基DLL"]
  A --> D["默认进程堆"]
  A --> E["线程栈"]
  A --> F["线程栈"]
  A --> G["可执行文件"]
  A --> H["随机选择的加载地址"]
```
</details>

图 5-27 启用 ASLR 后的用户地址空间布局

## 实验:分析用户虚拟地址空间

Sysinternals 提供的 VMMap 工具可以展示被系统中任何进程使用的虚拟内存区域的详细视图。这些信息按照每种类型的分配被分为不同类别，总的来说有如下类别。

(1) 映像 (image)。代表用于映射可执行文件及其依赖项（如动态库）以及其他内存映射映像（可移植可执行格式）文件的内存分配。

(2) 映射文件 (mapped file)。代表内存映射数据文件的内存分配。

（3）可共享（shareable）。代表标记为可共享的内存分配，通常其中包含共享的内存（但不包含内存映射文件，内存映射文件会显示在 Image 或 Mapped File 中）。

(4) 堆 (heap)。代表该进程所拥有的堆的内存分配。

(5) 托管堆 (managed heap)。代表 .NET CLR（托管对象）的内存分配。对于未使用 .NET 的进程，该类别将什么也不显示。

(6) 栈 (stack)。代表该进程中每个线程栈的内存分配。

（7）私有数据（private data）。代表标记为私有，但排除栈和堆之后的内存分配，例如内部数据结构。

通过 VMMap 查看 Explorer（64 位）进程的典型结果如图 5-28 所示。

![](images/page_317_image_13.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["User"] --> B["Message"]
  B --> C["Email"]
  C --> D["Data"]
  D --> E["Output"]
```
</details>

图 5-28 通过 VMMap 查看 Explorer（64 位）进程的典型结果

根据内存分配的类型, VMMap 还可以显示额外信息, 例如文件名(针对映射文件)、堆 ID 和类型(针对堆分配)以及线程 ID(针对栈分配)。此外, 每个分配的成本也会显示在 Committed memory(已提交内存)和 Working set memory(工作集内存)列下。此外这里还会显示每个分配的大小和所受到的保护。

ASLR 始于映像层面，会应用于进程的可执行文件及其依赖的 DLL。任何映像文件，如果在 PE 头（IMAGE\_DLL\_CHARACTERISTICS\_DYNAMIC\_BASE）指定了对 ASLR 的支持（例如通常可在 Microsoft Visual Studio 中指定/DYNAMICBASE 链接器标志），并且包含重定位内存区域，那么就会由 ASLR 来处理。在找到此类映像后，系统会选择一个对当前引导来说全局有效的映像偏移量，该偏移量是从一个包含 256 个值的桶中选出的，所有值均以 64KB 为边界对齐。

## 1. 映像随机化

对于可执行文件，可通过计算可执行文件每次加载时的增量值得到加载的偏移量。该增量值是一个介于 0x10000 和 0xFE0000 之间的 8 比特伪随机数，其计算方式为将当前处理器的时间戳计数器（Time Stamp Counter，TSC）右移 4 位后模 254 再加 1，随后将得出的数值乘以前文讨论过的分配粒度，即 64KB。因为加了 1，内存管理器可以确保该值绝对不会为 0，进而确保了启用 ASLR 的情况下，可执行文件绝对不会加载到 PE 头中记录的地址中。随后该增量值会与可执行文件的首选加载地址相加，从而获得 PE 头中映像地址之后 16MB 范围内共 256 个可能位置中的一个位置。

对于 DLL，加载偏移量的计算会在每次引导时从系统范围内一个名为映像偏差（image bias）的值开始进行。这个计算由 MiInitializeRelocations 函数负责，结果会存储在全局内存状态结构（MI\_SYSTEM\_INFORMATION）中的 MiState.Sections.ImageBias 字段内（Windows 8.x、Windows Server 2012/2012 R2 则会保存在全局变量 MiImageBias 中）。该值对应着引导过程中调用 MiInitializeRelocations 函数时当前 CPU 的 TSC 值，会被移位并掩码为 8 位值，借此可在 32 位系统中提供 256 个可能的值；地址空间更大的 64 位系统也会进行类似的计算并获得更多可能的值。与可执行文件不同，该值只在系统每次引导时计算一次，随后即可与整个系统共享，以便在物理内存中维持 DLL 的共享，并确保 DLL 只需要重定位一次。如果 DLL 被重新映射至另一个进程中的不同位置，此时代码将无法共享。加载器必须针对每个进程进行不同的地址引用修正，借此让原本可共享的只读代码成为进程的私有数据。每个使用特定 DLL 的进程必须在物理内存中针对该 DLL 维持一个自己私有的副本。

计算出偏移量后，内存管理器会初始化一个名为 ImageBitMap（对于 Windows 8.x、Windows Server 2012/2012 R2，初始化的是 MiImageBitMap 全局变量）的位图，该位图也是 MI\_SECTION\_STATE 结构的一部分。在 32 位系统中，这个位图可用于代表从 0x50000000 到 0x78000000 的地址范围（64 位系统的相应数字见下文），其中每一位代表一个分配单位（前文提到过，每个分配单位大小为 64KB）。当内存管理器加载 DLL 时，会设置相应的位，借此在系统中标识其位置。当同一个 DLL 再次加载时，内存管理器会为节对象共享已经重定向后的信息。

在加载每个 DLL 时，系统会在位图中从上到下扫描空闲位。此时会使用早先计算而来的 ImageBias 值作为从顶部开始的起始索引，借此即可像前文介绍的那样在每次引导时实现随机化的加载。由于在加载第一个 DLL（始终为 Ntdll.dll）时该位图是空的，因此很容易即可算出它的加载地址。（64 位系统也有自己的偏差。）

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">(1) 32位。0x78000000 - (ImageBias + NtDllSizein64KBChunks) \* 0x10000。</span></small>

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">(2) 64位。0x7FFFFFFF0000-(ImageBias64High+NtDllSizein64KBChunks)\*0x10000。</span></small>

后续的每个 DLL 将加载到接下来的 64KB 内存块中。因此，如果 Ntdll.dll 的地址是已知的，其他 DLL 的地址很容易就可以计算出来。为了降低被计算出来的可能性，初始化过程中，会话管理器对已知 DLL 进行映射的顺序也可在加载 Smss.exe 的时候实现随机化。

最后, 如果该位图中没有空闲空间 (意味着为 ASLR 定义的大部分区域已经被用掉), DLL 重定位代码默认会重新寻找可执行文件的基址, 将 DLL 加载到其首选基址之后 16MB 范围内的一个 64KB 块中。

## 实验:计算 Ntdll.dll 的加载地址

借助上一节介绍的内容，我们已经可以通过内核变量信息计算 Ntdll.dll 的加载地址。下列计算是针对 Windows 10 x86 系统进行的。

(1) 启动本地内核调试。

(2) 查找 ImageBias 值。

```txt
lkd> ? nt!mistate
Evaluate expression: -2113373760 = 820879c0
lkd> dt nt!_mi_system_information sections.imagebias 820879c0
    +0x500 Sections :
        +0x0dc ImageBias          : 0x6e
```

（3）打开资源管理器，在 System32 目录下查看 Ntdll.dll 的大小。在此系统中，其大小为 1547KB，等于 0x182c00，因此 64KB 块中的大小为 0x19（始终需要取整）。因此结果为 0x78000000 - (0x6E + 0x19) \* 0x10000 = 0x77790000。

（4）打开 Process Explorer，选择任意一个进程，查看 Ntdll.dll 的加载地址（显示于 Base 或 Image Base 列），随后应该可以看到相同的值。

(5) 试着在 64 位系统上执行类似的实验。

## 2. 栈随机化

ASLR 接下来需要对初始线程（及后续每个新线程）的栈位置进行随机化。除非为进程启用了 StackRandomizationDisabled 标志，否则该随机化会默认启用，并从 32 个可能的栈位置（64KB 或 256KB 分隔）中选择一个作为第一个位置。这个基址的选择方法为:首先找出适合的第一个空闲内存区域，随后选择第 x 个可用区域，这里的 “x” 也是通过当前处理器的 TSC 移位并掩码为一个 5 位值计算而来的。（借此可获得 32 个可能的位置。）

选出该基址后，还将计算一个由 TSC 派生出的新值，该值长度为 9 位。随后将该值乘以 4 以实现对齐，这也意味着这个值最大可以为 2048 字节（半个页面）。将其与基址相加即可得到最终的栈基址。

## 3. 堆随机化

用户模式下创建的初始进程堆和后续堆的地址也会进行 ASLR 随机化。此时 RtlCreateHeap 函数会使用由 TSC 派生的另一个伪随机值来确定堆的基址。这个伪随机值长度为 5 位，将其与 64KB 相乘可得到最终的基址。该基址从 0 开始，因此初始堆的可能范围介于

0x00000000 和 0x001F0000 之间。此外堆基址前方的地址范围还会通过手动方式撤销分配，这样，当攻击者试图对所有可能的堆地址范围进行暴力扫描时，可迫使产生访问冲突。

## 4. 内核地址空间中的 ASLR

ASLR 还可作用于内核地址空间。32 位驱动程序可以有 64 个可能的加载地址，64 位驱动程序则可能有 256 个。如果要重定位用户空间中的映像，需要用到内核空间中的大量工作区域，但如果内核空间很紧张，ASLR 可以把 System 进程的用户模式地址空间用于这个工作区域。在 Windows 10（版本 1607）和 Windows Server 2016 中，大部分系统内存区域均实现了 ASLR，例如换页和非换页池、系统缓存、页表以及 PFN 数据库（由 MiAssignTopLevelRanges 初始化）。

## 5. 控制安全缓解措施

如前所述，Windows 中的 ASLR 和其他很多安全机制都是可选的，因为它们可能会对安全性产生影响:ASLR 只能适用于映像头包含 IMAGE\_DLL\_CHARACTERISTICS\_DYNAMIC\_BASE 位的映像，基于硬件的不可执行（DEP）保护可以通过引导选项和链接器选项来控制等。为了让企业用户与个人能对这些功能更可见和可控，微软提供了增强缓解体验工具包（Enhanced Mitigation Experience Toolkit, EMET）。EMET 可用于集中控制 Windows 提供的缓解措施，并提供了几个尚未包含在 Windows 产品中的缓解措施。EMET 还可以通过事件日志提供通知能力，让管理员了解某个软件何时因为所使用的缓解措施而遇到了访问错误。最后，EMET 还可供用户在某些环境中，为某些可能会遇到兼容性问题的应用程序选择性地关闭某些缓解措施（哪怕应用程序开发者选择性地启用了这些措施）。

![](images/page_320_image_7.webp)

注意 在撰写本文时，EMET 的最新版本为 5.51。该版本的支持终止日期已延后至 2018 年 7 月底。不过它的某些功能已经包含在新版 Windows 中了。

## 实验:查看进程的ASLR保护

我们可以使用 Sysinternals 提供的 Process Explorer 检查进程（以及进程所加载的 DLL），进而了解它们是否支持 ASLR。请注意，就算进程加载的大量 DLL 中只有一个不支持 ASLR，也会导致该进程更易于遭受攻击。

要查看进程的 ASLR 状态，请执行如下操作。

（1）右击进程树中的任意一列，选择 Select Columns。
(2) 随后在 Process Image 和 DLL 选项卡中选中 ASLR Enabled 选项。
（3）随后可以发现，所有系统内置的 Windows 程序和服务都会在启用 ASLR 的情况下运行，但第三方应用程序可能使用，也可能没有使用 ASLR。

在图 5-29 的示例中突出显示了 Notepad.exe 进程。在本例中，它的加载地址为 0x7FF7D76B0000，如果关闭 Notepad 的所有实例并重新启动一个，会发现它将使用不同的加载地址。如果关机并重新启动系统然后再次进行该实验，会发现每次启动后，启用 ASLR 的 DLL 都会使用不同的加载地址。

![](images/page_321_image_2.webp)

<details>
<summary>text_image</summary>

Process Explorer Systemtime view on the main interface (MODEL/ESTA) for any
File Options View Process Find DLL Users Help
Process PID CPU Private Bytes Virtual Size Working Set Description ASLR
OfficeClick ToRun.exe 3788 36.548 K 245.076 K 50,864 K Microsoft Office Click-to-Run .ASLR
OneDrive.exe 10176 10.232 K 131.352 K 34,468 K Microsoft OneDrive .ASLR
Name Description Base ASLR Mapping Size Image Base
msvcrt.dll Windows NT CRT DLL Dx7FFE1C450000 ASLR Image Dx9E000 Dx7FFE1C450000
notepad.exe Notepad Dx7FF7D7GB0000 ASLR Image Dx41000 Dx7FF7D7SR0000
notepad.exe.mui Dx1STED950000 n/a Data Dx3000 Dx0
mtl.dll NT Layer DLL Dx7FFE1E520000 ASLR Image Dx1D1000 Dx7FFE1E520000
mimarta.dll Windows NT MARTA provider Dx7FFE1SAB0000 ASLR Image Dx32000 Dx7FFE1SAB2000
ole32.dll Microsoft OLE for Windows Dx7FFE1CBA0000 ASLR Image Dx137000 Dx7FFE1CBA0000
oleaut32.dll Dx7FFE1E450000 ASLR Image DxBC000 Dx7FFE1E450000
powerprof.dll Power Profile Helper DLL Dx7FFE1AA30000 ASLR Image Dx4C000 Dx7FFE1AA30000
soxfapi.dll User Profile Basic API Dx7FFE1AA80000 ASLR Image Dx14000 Dx7FFE1AA8C0000
propsys.dll Microsoft Property System Dx7FFE1E7E6000 ASLR Image Dx185G00 Dx7FFE1E7E6000
RCDCDCDCDCDCDC DClib Dx19EDA7C00 n/a Data Dx8C00 Dx7FFE1CE1CFCO
report4.dll Remote Procedure Call Runtime Dx7FFE1CE1CFCO ASLR Image Dx121CFCD x7FFE1CE1CFCO
nssenh.dll Microsoft Enhanced Cryptographic... Dx7FFE1NC4CFCO ASLR Image Dx33CFCD x7FFE1NC4CFCO
sechvid.dll Host for SCM/SDDL/LSA Lookup ... Dx7FFE1BABCCO ASLR Image Dx5B9CFCD x7FFE1BABCCO
SHCore.dll SHCORE Dx7FFE1AF7CFCO ASLR Image DxA8CFCO x7FFE1AF7CFCO
shell32.dll Windows Shell Common Dil Dx7FFE1CF4CFCO ASLR Image Dx159CFCO x7FFE1CF4CFCO
shirapi.dll Shell Light-weight Utility Library Dx7FFE1C2F0000 ASLR Image Dx52CFCO x7FFE1C2F0000
SortDefault.nia Dx19EF1D0CFCO n/a Data Dx33CFCO Dx7FFE1C3F0000
StaticCache.dat Dx1STF1Q5CFCO n/a Data Dx10E2CFCO Dx7FFE1Q5CFCO
twimapi.appcore.dll twimapi.appcore Dx7FFE1S1CFCO ASLR Image Dx11CFCO x7FFE1S1CFCO
wutbase.dll Microsoft® C Runtime Library Dx7FFE1AC8CFCO ASLR Image DxF5CFCO x7FFE1AC8CFCO
unmon.dll OLE32 Extensions for Win32 Dx7FFE1IC8CFCO ASLR Image Dx1C2CFCO x7FFE1IC8CFCO
user22.dll Multi User Windows USER API Cl Dx7FFE1C2BCCO ASLR Image Dx165CFCO x7FFE1C2BCCO
CPU Usage: 25.03% Commit Charge: 38.77% Processes: 152 Physical Usage: 35.09%
</details>

图 5-29 Notepad.exe 进程

## 5.6 地址转换

了解了 Windows 构建虚拟地址空间的方式后, 我们来看看 Windows 如何将这些地址空间映射至真正的物理页面。用户应用程序和系统代码引用的都是虚拟地址。本节先详细介绍 PAE 模式（新版 Windows 唯一支持的模式）下的 32 位 x86 地址转换，随后介绍 ARM 和 x64 平台上的差异。5.7 节将介绍当这种转换未能解析为物理内存地址（出现了页面错误）时所发生的事情，并解释 Windows 是如何通过工作集和页面帧数据库管理物理内存的。

## 5.6.1 x86 虚拟地址转换

最初，受制于当时的 CPU 硬件，x86 内核只支持不超过 4GB 的物理内存。Intel x86 Pentium Pro 处理器引入了一种名为物理地址扩展（Physical Address Extension，PAE）的内存映射模式。通过搭配适合的芯片组，PAE 模式可以允许在目前的 Intel x86 处理器上运行的 32 位操作系统访问最多 64GB 物理内存（不使用 PAE 时仅支持 4GB）；对于以“遗留模式”运行的 x64 处理器，最多可访问 1024GB 物理内存（不过为了描述如此多的内存，会导致 PFN 数据库过于庞大，目前 Windows 依然将其限制为 64GB）。自那时起，Windows 就维护了两个 x86 内核:一个不支持 PAE，另一个支持 PAE。从 Windows Vista 开始，如果安装 x86 版本的 Windows 将始终安装 PAE 内核，哪怕系统中的物理内存并未超过 4GB。借此微软就只需要维护一个 x86 内核，因为非 PAE 内核在性能和内存占用方面的优势已经微乎其微了（但依然是硬件“不可执行”保护所必需的）。因此我们只打算介绍 x86 PAE 地址转换。如果你对非 PAE 模式感兴趣，可自行阅读本书第 6 版的相关章节。

内存管理器创建并维护了一种名为页表（page table）的数据结构，CPU 会借助页表将虚拟地址转换为物理地址。虚拟地址空间中的每个页都会关联至一种名为页表项（Page Table Entry, PTE）的系统空间结构，PTE 包含了虚拟地址所映射到的物理地址信息。图 5-30所示的是在 x86 系统中，3 个连续的虚拟页面是如何被映射到 3 个不连续物理页面上的。对于标记为保留或提交但从未被访问过的区域，甚至可能不存在任何 PTE，因为页表本身也只有在首次发生页面错误时才会被分配。在图 5-30 中，连接虚拟地址和 PTE 的虚线代表虚拟页面和物理内存之间的间接关系。

![](images/page_322_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["EFFFFFFF"] --> B["进程页表"]
  B --> C["页表项"]
  C --> D["80000000"]
  C --> E["虚拟页面"]
  E --> F["00000000"]
  B --> G["物理内存\n(RAM)"]
  G --> H["数据层"]
  G --> I["数据层"]
  G --> J["数据层"]
```
</details>

图 5-30 将虚拟地址映射到物理内存（x86）

![](images/page_322_image_5.webp)

注意 就算内核模式代码（如设备驱动程序）也无法直接引用物理内存地址，但可首先创建虚拟地址并映射至物理内存，借此间接引用。详细信息请参阅 WDK 文档中有关内存描述符列表（MDL）支持例程的介绍。

实际转换过程、页表布局以及页目录（见下文）都是由 CPU 决定的。为了让整个体系正常运转，操作系统必须遵守相关规则在内存中构建正确的结构。图 5-31 描述了 x86 转换的概况，不过这些常规概念也适用于其他体系架构。

![](images/page_322_image_8.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["页目录指针"] --> B["地址转换 (CPU)"]
  C["页目录"] --> B
  D["页表"] --> B
  E["转换旁视缓冲区 (TLB)"] --> B
  F["虚拟页编号"] --> B
  G["页面错误"] -.-> B
  H["物理页编号"] --> B
  I["页内字节"] --> B
```
</details>

图 5-31 虚拟地址转换概述

到转换系统的输入包含一个 32 位虚拟地址（这也是 32 位体系结构的可寻址范围）以及一些与内存有关的结构 [页表、页目录、一个页目录指针表（Page Directory Pointer Table, PDPT）和转换旁视缓冲区]，如图 5-31 所示。输出内容则是一个指向物理内存的 36 位物理地址，这也是数据的真正所在位置。“36”这个数字源自页表的结构和组织方式，前文也曾提到，这是处理器决定的。如果映射的是小页面（最常见的情况见图5-31），来自虚拟地址最低位的12位会直接复制到转换后的物理地址中。12位恰恰等同于4KB，也就是小页面的大小。

如果地址无法成功转换（例如，页面可能不位于物理内存，而是位于页面文件中），CPU 会抛出一种名为页面错误（page fault）的异常，借此告诉操作系统该页面无法定位。CPU 不知道需要去哪里（页面文件、映射文件，或其他位置）寻找该页，因此需要由操作系统（尽可能地）从实际所处位置找到这个页面，修复页表指向这个页面，随后请求 CPU 再次尝试进行转换（有关页面错误的详细内容参见 5.7.6 节）。

待转换的 32 位虚拟地址从逻辑上可划分为 4 部分。最低的 12 位将“照原样”用于选择页面中的特定字节，如图 5-32 所示。转换过程首先从每颗处理器上的一个 PDPT 开始，它会始终驻留在物理内存中。（否则系统将找不到它）它的物理地址存储在每颗处理器的 KPROCESS 结构中。对于当前执行的进程，一个特殊的 x86 寄存器 CR3 存储了该进程的这个值（正是借助这个值，线程才得以访问虚拟地址）。这意味着当某颗 CPU 进行上下文切换时，如果新老线程运行在不同进程中，则必须向 CR3 寄存器载入源自 KPROCESS 结构的新进程页目录指针地址。PDPT 必须与 32 字节的边界对齐，同时必须位于物理内存的前 4GB 中（因为 x86 体系结构的 CR3 依然是 32 位的寄存器）。

![](images/page_323_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Page Records [页目录指针表]
    PDPE["PDPE (64 Bit)"]
    CR3["CR3"]
  end

  subgraph Virtual Address [32位虚拟地址]
    KPROCESS["KPROCESS"]
    PDE["PDE (64 Bit)"]
    PTE["PTE (64 Bit)"]
    RAM["RAM"]
    PageName["页面"]
    PageName["页内字节"]
  end

  PDPE --> PDE
  CR3 --> PDPE
  PDPE --> PDE
  PDE --> PTE
  PTE --> RAM
  RAM --> PageName
  PageName --> RAM
```
</details>

图 5-32 x86 虚拟到物理地址转换完整过程图示

按照图 5-32 所示的布局，将虚拟地址转换为物理地址的顺序如下。

（1）虚拟地址中最重要的两个位（第30和31位）提供了到PDPT的索引。该表包含4项，所选项[页目录指针项（Page Directory Pointer Entry，PDPE)]将指向页目录的物理地址。

（2）页目录中包含 512 个项，虚拟地址的第 21～29 位（共 9 位）将选择其中一个项。所选页目录项（Page Directory Entry，PDE）将指向页表的物理地址。

（3）页表也包含512个项，虚拟地址的第12～28位（共9位）也将选择其中一个项。所选页表项（PTE）将指向页面起始位置的物理地址。

(4) 虚拟地址偏移量 (较低的 12 位) 被添加至 PTE 指向的地址, 进而为调用方提供所请求的最终物理地址。

上述各种表中的每一项也叫作页面帧编号（Page Frame Number，PFN），因为它们指向的是与页面对齐的地址。每个项64位宽，因此页目录或页表的大小不会超过一个4KB的页，但严格来说，要描述一个64GB的地址范围，只有其中24位是必要的（外加代表地址范围偏移量的12位，共36位）。这意味着对于真实的PFN值，其中有些位数并不是必需的。

但这些额外的位数中有一位对整个机制而言尤为重要——验证位。借助这一位，我们可以知道 PFN 数据是否确实有效，进而可以决定 CPU 是否需要执行上述过程。但是，若该位被清空，则代表出现了页面错误。CPU 将抛出一个异常，并等待操作系统通过某种有意义的方式处理这个页面错误。举例来说，如果有问题的页面之前曾被写入磁盘，那么内存管理器需要将其重新读入物理内存中的可用页面，从而解决 PTE 问题，并让 CPU 重试。

由于 Windows 为每个进程提供了私有地址空间，每个进程都有用于映射自己私有地址空间所需的 PDPT、页目录和页表。然而，描述系统空间的页目录和页表是所有进程共享的（会话空间仅在一个会话包含的进程之间共享）。为避免用多个页表描述同一块虚拟内存，描述系统空间的页目录项在初始化后会指向创建进程时现有的系统页表。如果进程是某个会话的一部分，会话空间页表会将会话空间页目录项指向现有会话空间表，借此实现共享。

## 1. 页表和页表项

每个 PDE 都指向一个页表。页表相当于由 PTE 组成的数组，因此也属于一种 PDPT。每个页表包含 512 个项，每个 PTE 会映射一个页面（4KB）。这意味着一个页表可以映射 2MB 的地址空间（$512 \times 4\mathrm{KB}$）。类似地，每个页目录包含 512 项，每个项指向一个页表。因此一个页目录可以映射 $512 \times 2\mathrm{MB}$，也就是 1GB 的地址空间。这样的安排很合理，因为共有 4 个 PDPE，因此总共即可映射出 32 位对应的 4GB 地址空间。

对于大页面，PDE 会使用 11 位指向大页面在物理内存中的起始地址，并从原始虚拟地址中较低的 21 位得到字节偏移量。这意味着这种映射大页面的 PDE 并不指向任何页表。

页目录和页表的布局基本相同。我们可以使用内核模式调试器的!pte 命令查看 PTE。（可参阅下文“转换地址”实验。）我们会在本节讨论有效 PTE，并在 5.7 节讨论无效 PTE。有效 PTE 包含两个主要字段:包含数据的物理页面（即页面在内存中的物理地址）的 PFN；描述页面状态和保护属性的某些标志，如图 5-33 所示。

![](images/page_324_image_9.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  NX["NX"] --> Reserved["Reserved"]
  Reserved --> PFN["PFN (24 Bits)"]
  PFN --> W["W"]
  PFN --> P["P"]
  PFN --> Cw["Cw"]
  PFN --> Gl["Gl"]
  PFN --> L["L"]
  PFN --> D["D"]
  PFN --> A["A"]
  PFN --> Cd["Cd"]
  PFN --> Wt["Wt"]
  PFN --> O["O"]
  PFN --> W["W"]
  PFN --> V["V"]
  
  NX -.->|"No Execute"| Prototype["Prototype (Software)"]
  Prototype --> Write["Write (Software)"]
  Write --> Prototype
  
  PFN -.->|"12"| Prototype
  
  PFN -.->|"11"| Prototype
  
  PFN -.->|"10"| Prototype
  
  PFN -.->|"9"| Prototype
  
  PFN -.->|"8"| Prototype
  
  PFN -.->|"7"| Prototype
  
  PFN -.->|"6"| Prototype
  
  PFN -.->|"5"| Prototype
  
  PFN -.->|"4"| Prototype
  
  PFN -.->|"3"| Prototype
  
  PFN -.->|"2"| Prototype
  
  PFN -.->|"1"| Prototype
  
  PFN -.->|"0"| Prototype
  
  PFN -.->|"63"| NX
  
  PFN -.->|"36"| Reserved
  PFN -.->|"35"| Reserved
  
  PFN -.->|"12"| PFN
  PFN -.->|"11"| W
  PFN -.->|"10"| P
  PFN -.->|"9"| Cw
  PFN -.->|"8"| Gl
  PFN -.->|"7"| L
  PFN -.->|"6"| D
  PFN -.->|"5"| A
  PFN -.->|"4"| Cd
  PFN -.->|"3"| Wt
  PFN -.->|"2"| O
  PFN -.->|"1"| W
  PFN -.->|"0"| V
  
  PFN -.->|"Dirty"| Dirty
  PFN -.->|"Accessed"| Accessed
  PFN -.->|"Cache Disabled"| Cache Disabled
  PFN -.->|"Write Through"| Write Through
  PFN -.->|"Owner"| Owner
  PFN -.->|"Write"| Write
  PFN -.->|"Valid"| Valid
```
</details>

图 5-33 有效的 x86 硬件 PTE

无论 PTE 是否有效，图 5-33 所示的 “软件” 和 “保留” 位都会被 CPU 中的内存管理单元（MMU）所忽略。这些位的存储和解读都由内存管理器负责。表 5-11 简要描述了有效 PTE 中，由硬件定义的位。

表 5-11 PTE 的状态及其保护位

| 位的名称 | 含义 |
| --- | --- |
| Accessed | 该页面已被访问过 |
| Cache disabled | 为该页面禁用CPU缓存 |
| Copy-on-write | 该页面使用了写入时复制(相关介绍请参阅前文) |
| Dirty | 该页面已被写入过 |
| Global | 该转换适用于所有进程,例如,转换缓冲区的刷新操作不会影响这个PTE |
| Large page | 代表该PDE映射至一个2MB页面(见5.1.2节) |
| No execute | 代表该页面中的代码不可执行(只能用于存储数据) |
| Owner | 代表用户模式代码是否可访问该页面,或该页面是否仅限内核模式访问 |
| Prototype | 该PTE属于原型PTE,可用作模板来描述与节对象关联的共享内存 |
| Valid | 代表该转换是否映射至物理内存中的页面 |
| Write through | 可将页面标记为写入直达,但前提是处理器支持页面属性表和并写入(writecombined)。通常该标志可用于映射视频帧缓冲区内存 |
| Write | 可以告知MMU,该页面是否可以写入 |

在 x86 系统中，硬件 PTE 包含两个能被 MMU 修改的位:Dirty 位和 Accessed 位。如果页面被读取或写入，MMU 便会设置 Accessed 位（如果尚未设置的话）。如果对页面进行了写入操作，MMU 会设置 Dirty 位。操作系统负责在恰当的时间清除这些位，但 MMU 绝对不会进行清除。

x86 MMU 使用一个 Write 位为页面提供保护。如果这个位被清除，页面将成为只读的。如果设置了该位，页面可以读取或写入。如果线程试图向 Write 位已经被清除的页面写入数据，将发生内存管理异常。此外内存管理器的访问错误处理程序（见 5.7 节）必须决定是要允许线程写入页面（例如，该页面是否真的被标记为写入时复制），还是产生访问冲突。

## 2. 页表项中的硬件和软件 Write 位

由软件实现的一个额外 Write 位（见表 5-11）可强制将 Drity 位的更新操作与 Windows 内存管理数据的更新保持同步。此时一种简单的实现是:内存管理器为所有可写页面设置硬件 Write 位（位 1），随后对此类页面的写操作会导致 MMU 设置 PTE 中的 Dirty 位。接下来，这个 Dirty 位即可告诉内存管理器:必须先将这个物理页面中的内容写入后备存储，随后才能将该物理页面用于其他用途。

在实践中，对于多处理器系统，这可能导致竞争条件，并且解决此条件的代价非常大。多颗处理器的 MMU 将可以随时为设置了硬件 Write 位的任何 PTE 设置 Drity 位。为了反映 PTE 中 Dirty 位的状态，内存管理器必须随时更新进程的工作集列表。内存管理器会使用推锁来同步对工作集列表的访问。但是在多处理器系统中，即使一颗处理器可能持有了这个锁，但 Dirty 位依然可能被其他处理器的 MMU 更改。这将增大错过 Dirty 位更新的概率。

为了避免这种问题，Windows 内存管理器在初始化只读和可写页面时，会将它们 PTE 的硬件 Write 位（位 1）设置为 0，并将页面真正的可写与否状态记录在软件 Write 位（位 11）中。首次写入这样的页面时，处理器将产生内存管理异常，因为硬件 Write 位已被清除了，就好像产生了一个真正的只读页面。不过此时内存管理器其实知道页面是可以写入的（借助软件 Write 位获知），因此会获取工作集推锁、在 PTE 中设置 Dirty 位和硬件 Write 位、更新工作集列表代表该页面已经被修改、释放工作集推锁，然后解除该异常。随后即可照常进行硬件写操作，但 Dirty 位的存在使得这一切只能在持有工作集列表推锁的情况下实现。

随后写入该页面时将不再出现异常，因为已经设置了硬件 Write 位。MMU 会用冗余方式设置 Dirty 位，不过这并不会造成任何问题，因为页面的“写入过”状态已经被记录到工作集列表中了。强制对页面的首次写操作必须经历上述异常处理过程，这可能显得代价太大，然而对于每个可写入的页面，只要页面本身始终维持有效，这种操作只需要进行一次。此外，首次访问几乎所有页面都需要经历内存管理异常处理，因为页面通常都会初始化为无效状态（PTE 位 0 被清除）。如果对页面的首次访问同时也是对该页面的首次写访问，那么在处理首次访问页面错误过程中，还会进行上述的 Dirty 位处理过程，这样看起来额外的开销就不那么大了。最后，在单处理器和多处理器系统中，这种实现还可允许在不需要对被刷新的页面持有锁的情况下刷新地址转换旁视缓冲区（见 5.6.2 节）。

## 5.6.2 地址转换旁视缓冲区

如前所述，每个硬件地址转换都需要进行如下3次查找。

(1) 一次在 PDPT 中找到正确的项。
(2) 一次在页目录中找到正确的项（该项提供了页表的位置）。
(3) 一次在页表中找到正确的项。

由于对每个虚拟地址的引用都必须进行 3 次额外的内存查找，这会将所需内存带宽增大 4 倍进而影响到性能，因此所有 CPU 都会缓存地址转换结果，避免在重复访问相同地址时重复转换。这种缓存是一种由联合存储器（associative memory）组成的数组，名为地址转换旁视缓冲区（Translation Lookaside Buffer，TLB）。联合存储器是一种向量，其中包含的单元可以并发读取并与目标值进行对比。在 TLB 中，向量包含了大部分常用页面的虚拟到物理页面映射，如图 5-34 所示，还包含了应用于每个页面的页面保护、大小、属性等信息。TLB 中的每个项可视作一种缓存项，使用标签保存了虚拟地址的一部分，而这些项的数据部分保存了物理页面号、保护字段和有效位，通常还会包含一个 Dirty 位，用于代表该缓存 PTE 所对应的页面条件。如果 PTE 的全局位已设置（Windows 会为对所有进程可见的系统空间页进行此设置），则 TLB 项在进程上下文切换时就不会被视作无效。

![](images/page_326_image_11.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["虚拟页编号: 17"] --> B["虚拟页面5"]
  A --> C["虚拟页面65"]
  A --> D["虚拟页面17"]
  A --> E["虚拟页面57"]
  A --> F["虚拟页面11"]
  A --> G["虚拟页面445"]
  
  B --> H["页面帧288"]
  C --> I["无效"]
  D --> J["页面帧1652"]
  E --> K["无效"]
  F --> L["页面帧544"]
  G --> M["页面帧60"]
```
</details>

图 5-34 访问 TLB

频繁使用的虚拟地址很可能在TLB中有对应的项，借此可实现非常快速的虚拟到物理地址转换，进而可以更快速地访问内存。如果某个虚拟地址不在 TLB 中，可能它依然在物理内存中，但需要多次内存访问才能找到，导致访问速度略慢一些。如果虚拟页面被换出物理内存，或内存管理器更改了 PTE，此时内存管理器会显式地让该 TLB 项失效。如果随后有进程再次访问该页面，将产生页面错误，内存管理器会将该页面重新换入物理内存（如果需要的话），并重建其 PTE（导致在 TLB 中针对该页创建一个项）。

## 实验:转换地址

为了更清晰地理解地址转换过程，该实验将介绍在 x86 PAE 系统中转换虚拟地址的过程，并使用内核模式调试器提供的工具查看 PDPT、页目录、页表和 PTE。在本实验中，我们检查一个虚拟地址为 0x3166004，且该地址目前已映射至有效物理地址的进程。随后的实验中，我们将看到如何通过内核模式调试器跟踪无效地址的地址转换过程。

先将 0x3166004 转换为二进制，并将其拆分为转换地址所用的 3 个字段。0x3166004 可以转换为二进制的 11.0001.0110.0110.0000.0000.0100，将其拆分为图 5-35 所示的组成字段。

![](images/page_327_image_6.webp)

<details>
<summary>text_image</summary>

31 30 29 21 20 12 11 0
00 00.0011.000 1.0110.0110 0000.0000.0100
页目录 页目录 页表索引 字节偏移量 (4)
指针 索引 (24) (0x166或358)
索引
(0)
</details>

图 5-35 组成字段

若要开始进行转换，CPU 需要知道进程 PDPT 的物理地址。当该进程中的线程正在运行的过程中时，可通过 CR3 寄存器得到该地址。我们可以在!process 命令输出结果中查看 DirBase 字段得到该地址，如下所示。

```txt
lkd> !process -1 0
PROCESS 99aa3040 SessionId: 2 Cid: 1690 Peb: 03159000 ParentCid: 0920
    DirBase: 01024800 ObjectTable: b3b386c0 HandleCount: <Data Not Accessible>
    Image: windbg.exe
```

从 DirBase 字段可知，PDPT 的物理地址为 0x1024800。示例中 PDPT 索引字段的虚拟地址为 0，因此该 PDPT 项所包含的相关页目录的物理地址就是 PDPT 中的第一个项，其物理地址为 0x1024800，如图 5-35 所示。

内核模式调试器的!pte 命令可显示用于描述虚拟地址的 PDE 和 PTE，如下所示。

```txt
1kd> !pte 3166004
VA 03166004
PDE at C06000C0 PTE at C0018B30
contains 0000000056238867 contains 800000005DE61867
pfn 56238 ---DA--UWEV pfn 5de61 ---DA--UW-V
```

调试器无法显示 PDPT，但在知道物理地址后，就可以很容易地显示出来。

```txt
lkd> !dq 01024800 L4
# 1024800 00000000'53c88801 00000000'53c89801
# 1024810 00000000'53c8a801 00000000'53c8d801
```

这里我们还用到了调试器扩展命令!dq。该命令与 dq 命令类似 [可作为四字 (quadword) 显示, 这是一种 64 位值], 但可供我们使用物理地址, 而非虚拟地址检查内存。我们已经知道 PDPT 只包含 4 项, 因此为了让输出结果显得整齐, 可以添加 L4 长度参数。

示例中虚拟地址的 PDPT 索引（最重要的两位）等于 0，因此我们需要的 PDPT 项就是之前所显示的四字中的第一个，如图 5-35 所示。PDPT 项的结构类似于 PDE 和 PTE，因此可以看到，该 PDPT 项的 PFN 为 0x53c88（始终与页面对齐），物理地址为 0x53c88000。这就是页目录的物理地址。

!pte 命令的输出结果将 PDE 地址 0xC06000C0 显示为虚拟地址，而非物理地址。在 x86 系统中，第一个进程页目录始于虚拟地址 0xC0600000。此时，其 PDE 地址为 0xC0，即 8 字节（项的大小）乘以 24，随后与页目录起始地址相加。因此，上述示例中虚拟地址的页目录索引字段为 24。这意味着我们需要在页目录中查看第 25 个 PDE。

该 PDE 提供了所需页表的 PFN。在本例中，PFN 为 0x56238，因此页表始于物理地址 0x56238000。MMU 会将虚拟地址的页表索引字段（0x166）乘以 8（PTE 大小的字节数），随后将结果与物理地址相加。最终得出该 PTE 的物理地址为 0x56238B30。

根据调试器的显示，该 PTE 位于虚拟地址 0xC0018B30。注意，字节偏移量部分（0xB30）与物理地址相同，地址转换过程中始终会存在这种情况。因为内存管理器会将页表映射至起始位置 0xC0000000，将其与 0xB30 相加便会得到 0xC0018000（0x18 是前文提到的第 24 项），即可得到内核模式调试器输出中显示的虚拟地址 0xC0018B30。根据调试器的显示，该 PTE 的 PFN 字段为 0x5DE61。

最后，还需要考虑原始地址中的字节偏移量。如前所述，MMU会将该字节偏移量连接到PTE的PFN，得到物理地址0x5DE61004。这就是原始虚拟地址0x3166004所对应的物理地址，至少目前如此。

来自 PTE 的标志位可以理解为 PFN 编号右侧的位。例如，用于描述被引用页面的 PTE 具有---DA--UW-V 标志。在这里，A 代表访问过（页面被读取过），U 代表可被用户模式访问（而非只能从内核模式访问），W 代表可写入（而非只读），V 代表有效（该 PTE 代表物理内存中的一个有效页面）。

为了确认物理地址的计算准确无误，可以同时通过对应的虚拟和物理地址来查看这块内存。首先针对虚拟地址使用调试器的 dd（display dwords）命令，可以看到如下结果。

```txt
1kd> dd 3166004 L 10
03166004  00000034 00000006 00003020 0000004e
03166014  00000000 00020020 0000a000 00000014
```

随后针对计算出的物理地址使用!dd 命令，可以看到相同的内容。

```txt
lkd> !dd 5DE61004 L 10
#5DE61004 00000034 00000006 00003020 0000004e
#5DE61014 00000000 00020020 0000a000 00000014
```

我们也可以用类似的方法对比 PTE 和 PDE 的虚拟地址与物理地址。

## 5.6.3 x64 虚拟地址转换

x64 的虚拟地址转换与 x86 类似，但额外增加了第四个级别。每个进程有一个可扩展的顶级页目录，名为 4 级页映射表（page map level 4 table），其中包含 512 个第三级结构（叫作页目录指针，page directory pointer）的物理位置信息。页面父目录类似于 x86 PAE PDPT，但页面父目录共有 512 个，而 x86 的 PAE PDPT 只有一个，每个页面父目录都是一个完整的页，其中包含了 512 个（而非仅仅 4 个）项。与 PDPT 类似，页面父目录的项包含了二级页目录的物理位置，而每个二级页目录也包含 512 个项，指向每个页表的位置。最后，每个页表也包含 512 个页表项，每个页表项指向内存中页面的物理位置。本段前文所有 “物理位置” 都以 PFN 的形式存储在这些结构中。

X64 体系结构的当前实现限制了虚拟地址为 48 位。这 48 位虚拟地址的组成部分，以及地址转换过程中不同组成部分之间的关系如图 5-36 所示，x64 硬件 PTE 的格式如图 5-37 所示。

![](images/page_329_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Top_1 [Top Layer]
  A["4级页映射"] -->|9 Bits| B["页目录指针"]
  C["页目录"] -->|9 Bits| D["页目录"]
  E["页表"] -->|9 Bits| F["页内字节"]
  end
  
  subgraph Bottom_1 [Bottom Layer]
  G["4级页映射"] --> H["PFN"]
  I["页目录指针"] --> J["PFN"]
  K["页目录"] --> L["PFN"]
  M["页表"] --> N["PFN"]
  O["RAM"] --> P["字节"]
  Q["页表"] --> R["字节"]
  end
  
  CR3 -.-> G
  CR3 -.-> H
  CR3 -.-> I
  CR3 -.-> J
  CR3 -.-> K
  CR3 -.-> L
  CR3 -.-> M
  CR3 -.-> N
  CR3 -.-> O
```
</details>

图 5-36 48 位虚拟地址的组成部分，以及地址转换过程中不同组成部分之间的关系

![](images/page_329_image_7.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  NX["NX\n63"] --> Reserved["Reserved\n48"]
  Reserved --> PFN["PFN (36 Bits)\n12\n11\n10\n9\n8\n7\n6\n5\n4\n3\n2\n1\n0"]
  PFN --> W["W"]
  PFN --> P["P"]
  PFN --> Cw["Cw"]
  PFN --> Gl["Gl"]
  PFN --> I["I"]
  PFN --> D["D"]
  PFN --> A["A"]
  PFN --> Cd["Cd"]
  PFN --> Wt["Wt"]
  PFN --> O["O"]
  PFN --> W["W"]
  PFN --> V["V"]
  W --> Dirty["Dirty"]
  P --> Accessed["Accessed"]
  Cw --> CacheDisabled["Cache Disabled"]
  Gl --> WriteThrough["Write Through"]
  I --> Owner["Owner"]
  D --> Write["Write"]
  A --> Valid["Valid"]
  Cd --> Valid
  Wt --> Valid
  O --> Valid
  W --> Valid
  V --> Valid
  NX --> NoExecute["No Execute"]
  Prototype --> CopyonWrite["Copy on Write (Software)"]
  Write --> CopyonWrite
  CopyonWrite --> LargePage["Large Page"]
```
</details>

图 5-37 x64 硬件 PTE 的格式

## 5.6.4 ARM 虚拟地址转换

ARM 32 位处理器的虚拟地址转换使用了一种包含 1024 项的单个页目录，每个项的

大小为 32 位。ARM 虚拟地址转换结构如图 5-38 所示。

![](images/page_330_image_3.webp)

<details>
<summary>flowchart</summary>

This diagram illustrates the architecture of a TBTBR (Time-to-Baseline Round) memory system, showing how KPROCESS data is processed through PDE and PTE layers to generate RAM, page, and byte segments.
</details>

图 5-38 ARM 虚拟地址转换结构

每个进程有一个页目录，其物理地址存储在 TTBR 寄存器中（类似于 x86/x64 的 CR3 寄存器）。虚拟地址中的 10 个最高位选择的 PDE 可能指向 1024 个页表中的一个表。虚拟地址的最后 10 位将选择一个特定的 PTE。每个有效的 PTE 可指向物理内存中页面的起始位置，并由虚拟地址中随后的 12 位提供偏移量（与 x86 和 x64 的情况类似）。图 5-38 所示的结构还暗示了可寻址的物理内存为 4GB，因为每个 PTE（32 位）都小于 x86/x64（64 位），并且实际上只有 20 位会用于 PFN。ARM 处理器也支持 PAE 模式（与 x86 类似），但 Windows 并未使用该功能。未来的 Windows 版本也许会支持 ARM 64 位体系结构，进而缓解物理地址方面的局限，并大幅增加进程和系统的虚拟地址空间范围。

奇怪的是，有效 PTE、PDE 以及大页 PDE 的布局并不相同。图 5-39 展示了目前 Windows 所用的 ARMv7 的有效 PTE 布局。详细信息请参阅 ARM 官方文档。

![](images/page_330_image_7.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph PFN ["PFN (20 Bits)"]
    direction TB
  Start["31"] --> NG["NG"]
  Start --> L["L"]
  Start --> ND["ND"]
  Start --> Cw["Cw"]
  Start --> W["W"]
  Start --> Te["Te"]
  Start --> O["O"]
  Start --> A["A"]
  Start --> Ct["Ct"]
  Start --> V["V"]
  end

  subgraph Details ["Details & Paths"]
    direction TB
  Copy["Copy on Write (Software)"] --> NG
  NotDirty["Not Dirty"] --> L
  LargePage["Large Page (Software)"] --> Cw
  NonGlobal["Non Global"] --> W
  W --> O
  O --> A
  A --> Ct
  Ct --> V
  end

  %% Details["Details"]
  direction TB
  W --> TypeExtension["Type Extension (Always 0)"]
  TypeExtension --> Owner["Owner"]
  Owner --> Accessed["Accessed"]
  Accessed --> CacheType["Cache Type"]
  CacheType --> Valid["Valid (2 bits)"]
  Valid --> EndNode["End Node (0 bits)"]
```
</details>

图 5-39 ARMv7 有效 PTE 的布局

## 5.7 页面错误的处理

前文介绍了 PTE 有效时的地址转换过程。当 PTE 的 valid 位被清除后，这意味着目标页面因为某些情况当前无法被进程访问。本节将介绍无效 PTE 的类型，以及如何解析对这些 PTE 的引用。

![](images/page_331_image_2.webp)

注意 本章仅详细介绍 32 位 x86 PTE 格式。64 位和 ARM 系统的 PTE 包含了类似信息，但并不详细介绍其具体的布局。

对无效页面的引用也叫作页面错误（page fault）。内核陷阱处理程序（trap handler，见卷2第8章）会将此类错误分发给内存管理器错误处理程序函数MmAccessFault，以加以解决。该例程运行在产生页面错误的线程上下文中，会负责试图解决该错误（如果能解决的话），或产生适当的异常。有多种条件会引发这样的错误，产生访问错误的原因见表5-12。

表 5-12 产生访问错误的原因

| 错误原因 | 结果 |
| --- | --- |
| PTE/PDE 损坏 | 使用代码 0x1A(MEMORY_MANAGEMENT)对系统进行 bug-check(崩溃) |
| 所访问的页面并未驻留在内存中,而是位于磁盘上的页面文件或映射文件中 | 分配物理页面,从磁盘读取所需页面并放入相关工作集内 |
| 所访问的页面位于待命或修改列表中 | 将页面转换为相关进程、会话或系统工作集 |
| 所访问的页面尚未提交(例如位于保留的地址空间或尚未分配的地址空间中) | 访问冲突异常 |
| 从用户模式访问了仅能从内核模式访问的页面 | 访问冲突异常 |
| 向只读页面执行写操作 | 访问冲突异常 |
| 访问了要求零(demand-zero)的页面 | 向相关工作集加入填充零的页面 |
| 写入受防护的页面 | 防护页面冲突(如果是指向用户模式栈的引用,将自动执行栈扩展) |
| 写入“写入时复制”页面 | 为页面创建进程私有(或会话私有)的副本,用其取代进程、会话或系统工作集中的原页面 |
| 所写入的页面虽然有效,但尚未被写入当前后备存储区的副本 | 在 PTE 中设置 Dirty 位 |
| 执行被标记为不可执行的页面中所包含的代码 | 访问冲突异常 |
| PTE 权限与飞地(enclave)权限不符(见 5.18 节,或 Windows SDK 文档中有关 CreateEnclave 函数的介绍) | 用户模式:访问冲突异常。内核模式:使用代码 0x50(PAGE_FAULT_IN_NONPAGED_AREA)进行 bug-check |

下列各节将介绍访问错误处理程序所处理的 4 种基本类型的无效 PTE。随后还将介绍一种特殊的无效 PTE——原型 PTE，它主要用于实现可共享的页面。

## 5.7.1 无效 PTE

如果在地址转换过程中发现 PTE 的 Valid 位被设置为 0，那么该 PTE 代表了无效页面，进而会导致内存管理异常，或称为页面错误。此时，MMU 会忽略该 PTE 的其他位，因此操作系统可以使用这些位来保存有助于解决页面错误所需的其他信息。

下文列出了 4 类无效 PTE 的类型及其结构。这些通常被称为软件 PTE，因为它们是由内存管理器，而非 MMU 来解读的。下列部分标志与表 5-10 中列出的硬件 PTE 的部分标志相同，并且某些位字段与硬件 PTE 中相应字段有着相同或类似的含义。

（1）页面文件（page file）。所需页面位于页面文件中。PTE 中的 4 位代表了该页面可能位于 16 个页面文件中的哪一个里，其他 32 位提供了文件中的页面编号，如图 5-40 所示。换页器会发起页面换入操作，将页面放入内存并使其有效。页面文件偏移量始终是非零的，并且不可能全部为1（也就是说，页面文件中的第一个和最后一个页面不用于分页），这样即可实现下文将要介绍的其他格式。

![](images/page_332_image_3.webp)

<details>
<summary>text_image</summary>

保留的页面文件
分配的页面文件
页面文件偏移量 (32位)
未使用 (18位)
A
R
T
P
保护
页面文件索引
0
63
32
14 13 12 11 10 9 8 7 6 5 4 3 2 1 0
有效
</details>

图 5-40 代表页面文件中一个页面的 PTE

(2) 要求零 (demand zero)。该 PTE 的格式与前文提到的页面文件 PTE 格式相同, 但该格式的页面文件偏移量为 0 。所需页面必须由全部填充了 0 的页面来满足。换页器会检查零页面列表, 如果该列表为空, 换页器会从空闲列表中拿取一个页面, 并为其填充 0 。如果空闲列表同样为空, 则会从某个待命列表中拿取页面并填充 0 。
（3）虚拟地址描述符（virtual address descriptor）。该 PTE 的格式与前文提到的页面文件 PTE 格式相同，但该格式的页面文件偏移量字段均为 1。这意味着对于有定义并且具备后备存储的页面，可以在进程的虚拟地址描述符（VAD）树中找到该页面。这种格式将用于由映射文件中的节支撑的页面。换页器可以找到包含虚拟页面虚拟地址范围定义的 VAD，并从 VAD 引用的映射文件发起换入操作。（有关 VAD 的详细介绍请参阅 5.9 节。）
（4）转换（transition）。转换位为 1。所需页面位于内存中的待命、已修改或修改但不写出列表中，或不位于任何列表中。换页器会从列表中移除该页面（如果位于某个列表中），并将其加入进程工作集。由于不涉及 I/O，这通常也叫作页面软错误。
（5）未知（unknown）。该 PTE 为零，或页表尚不存在。（本应提供页表物理地址的 PDE 为零）。在这些情况下，内存管理器必须检查 VAD 以确定该虚拟地址是否已经提交。如果已经提交，会建立页表来代表新提交的地址空间；如果尚未提交，也就是说，如果页面被保留或尚未定义，则会将该页面错误报告为访问冲突异常。

## 5.7.2 原型PTE

如果一个页面可在两个进程之间共享，内存管理器会使用一种名为原型（prototype）页表项（原型 PTE）的软件结构映射这些可能需要共享的页面。对于页面文件支撑的节，会在节对象首次创建时创建原型 PTE 数组。对于映射的文件，会在映射每个视图时根据需要创建该数组的部分内容。这些原型 PTE 还是段（segment）结构的一部分（见 5.11 节）。

当进程首次引用映射至节对象视图的页时（前文提过，只有在映射该视图时才会创建VAD），内存管理器会使用原型 PTE 所提供的信息填充进程页表中用于地址转换的实际 PTE 数据。当共享页面变得有效后，进程 PTE 和原型 PTE 均会指向包含这些数据的物理页面。为了跟踪引用了有效共享页面的进程 PTE 的数量，会对 PFN 数据库项中的一个计数器进行累加。借此内存管理器即可确定某个共享页面何时不再被任何页表引用，进而可以令其失效并放入转换列表或写出到磁盘上。

当共享页面失效后，进程页表中的 PTE 会使用一个特殊的 PTE 填充，被填充的 PTE 将指向描述该页面的原型 PTE，如图 5-41 所示。因此当该页面被访问时，内存管理器可以使用该 PTE 中编码的信息定位到原型 PTE，而原型 PTE 进一步描述了被引用的页面。

![](images/page_333_image_2.webp)

<details>
<summary>text_image</summary>

已结合
原型
允许只读访问
有效
P C R 未使用 (5位)
63 32 16 15 10 9 2 1 0
原型PTE地址 未使用 (16位) 保护
63 32 16 15 10 9 2 1 0
</details>

图 5-41 指向原型 PTE 的无效 PTE 的结构

根据原型 PTE 的描述，共享页面可处于下列 6 种状态之一。

(1) 活动/有效 (active/valid)。因为其他进程可以访问，所以该页面位于物理内存中。
(2) 转换 (transition)。目标页面位于内存中的待命列表或修改列表（或不位于这两个列表中的任一个）内。

（3）已修改不写出（modified-no-write）。目标页面位于内存中，且位于已修改不写出列表内（见表 5-11）。

(4) 要求零（demand zero）。目标页面应当用一个零页面来满足。

(5) 页面文件（page file）。目标页面驻留在页面文件内。

(6) 映射文件（mapped file）。目标页面驻留在映射文件内。

虽然此类原型 PTE 的格式与前文提到的真正 PTE 格式相同，但原型 PTE 并不用于地址转换，而是充当了页表和 PFN 数据库之间的一层，并且绝对不会直接应用于页表。

通过让一个可能被共享的页面的所有访问者指向同一个原型 PTE 来解决错误，内存管理器可以直接管理共享的页面，而不需要更新共享该页面的每个进程的页表。例如，共享的代码页或数据页可能会在某一刻换出到磁盘。当内存管理器从磁盘获取该页面时，只需要更新原型 PTE 以指向该页面新的物理位置即可。共享了该页面的每个进程的 PTE 可以维持不变，此时 Valid 位已经被清除，因此依然可以指向原型 PTE。随后，当进程引用该页面时，才需要更新真正的 PTE。

图 5-42 所示的是两个虚拟页面的映射视图。其中一个视图有效，另一个视图无效。可以看到，第一个页面是有效的，进程 PTE 和原型 PTE 均指向该页面；第二个页面位于页面文件中，其准确位置位于原型 PTE 中。进程 PTE（以及映射了该页面的任何其他进程）需要指向该原型 PTE。

![](images/page_333_image_15.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["有效—PFN 5"] --> B["有效—PFN 5"]
  C["无效—指向原型 PTE"] --> D["无效—位于页面文件中"]
  E["页表"] --> F["原始页表"]
  B --> G["物理内存"]
  D --> G
  H["PFN数据库项"] --> I["PEN 5"]
  J["PTE地址"] --> G
  G --> K["共享计数=1"]
```
</details>

图 5-42 两个虚拟页面的映射视图

## 5.7.3 页面换入 I/O

如果为了满足某个页面错误，必须向文件（页面文件或映射文件）发起读取操作，此时会发生页面换入 I/O（in-paging I/O）。此外，因为页表本身也是可换页的，所以在处理页面错误时，如果系统还需要加载页表页面，并且该页表页面包含了用于描述被引用原始页面的 PTE 或原型 PTE，还可能产生额外的 I/O。

页面换入 I/O 操作是同步进行的，即线程会等待事件，直到 I/O 操作完成，这个过程不会被异步过程调用（APC）的交付打断。换页器会在 I/O 请求函数中使用一个特殊的修饰符来代表这个换页 I/O。换页 I/O 操作完成后，I/O 系统会触发一个事件，借此唤醒换页器，让它继续执行换页工作。

在换页 I/O 操作进行的过程中, 产生错误的线程并不拥有任何关键的内存管理同步对象。进程中的其他线程可以执行虚拟内存函数, 进而在换页 I/O 进行的过程中处理页面错误。但在 I/O 完成的过程中, 换页器必须意识到下列这些有趣的条件。

(1) 同一个进程或不同进程中的另一个线程可能会在同一个页面上产生错误（这种情况也叫作冲突的页面错误，见 5.7.4 节）。

(2) 该页面已经被从虚拟地址空间中删除（并且重新映射）了。

(3) 该页面的保护属性可能已经改变了。

(4) 该错误可能针对的是原型 PTE，映射原型 PTE 的页面可能已经不在工作集中。

为了处理这些情况，换页器会在执行换页 I/O 请求之前，在线程的内存栈中存储足够多的状态信息。因此当请求完成后，换页器即可检测这些条件，如果有必要，会在不将页面变为有效的同时解除该页面错误。如果再次执行导致页面错误的指令，换页器将被再次调用并根据新状态评估该 PTE。

## 5.7.4 冲突的页面错误

如果在页面换入的过程中，同一个进程或不同进程中的另一个线程导致该页面出现页面错误，这种情况便称为冲突的页面错误（collided page fault）。换页器必须能检测到冲突的页面错误并以最优方式加以处理，因为这种情况在多线程系统中十分普遍。如果另一个线程或进程对同一个页面产生错误，换页器会检测到冲突的页面错误，并会注意到该页面正处于转换过程中，且有一个正在进行的读取操作。（这些信息都保存在 PFN 数据库项中。）此时，换页器会针对 PFN 数据库项所指定的事件发出等待操作。或者可以选择发起一个并行 I/O 以保护文件系统防范死锁。（第一个完成操作的 I/O 会“胜出”，其他 I/O 会被丢弃。）该事件是由为了解决该错误而第一个发起 I/O 请求的线程初始化而来的。

当 I/O 操作完成后，所有等待该事件的线程都将得到满足。获得 PFN 数据库锁的第一个线程负责执行页面换入完成操作。这些操作包括检查 I/O 状态以确保 I/O 操作成功完成、清除 PFN 数据库中的“正在读取中”位、更新 PTE。

当后续线程获取了 PFN 数据库锁以消除冲突的页面错误时，换页器发现“正在读取中”这个位已经被消除了，进而会确定初始更新已执行完成，因而会检查 PFN 数据库中的页面换入错误标志，以确保页面换入 I/O 已成功完成。如果页面换入错误标志依然存在，此时将不更新 PTE，并会导致正在出现页面错误的线程产生页面换入错误异常。

## 5.7.5 聚簇的页面错误

为了满足页面错误和填充系统缓存的需求，内存管理器会预取由多个页面组成的簇。该预取操作会将数据直接读入系统的页面缓存中，而非读入虚拟内存中的工作集内。因此预取的数据并不消耗虚拟地址空间，预取操作的大小也不会受制于可用虚拟地址空间的限制。此外，如果要将页面转为他用，此时并不需要对跨处理器中断（Inter-Processor Interrupt, IPI）执行成本高昂的TLB刷新。预取的页面会被放入待命列表，并在PTE中标记为转换状态。如果随后引用了已经预取的页面，内存管理器会将其加入工作集中。然而，如果预取的页面从未被引用，也不需要耗费任何系统资源来释放它。如果位于预取簇中的任何页面已经位于内存中，内存管理器并不会再次读取它，而是会使用傀儡（dummy）页面代表它，这样只需要一个高效的I/O请求就够了。整个过程如图5-43所示。

![](images/page_335_image_4.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Virtual Address Space["虚拟地址空间"]
  A["A"] --> MDL_S["MDL (s)"]
  Y["Y"] --> MDL_S
  Z["Z"] --> MDL_S
  B["B"] --> MDL_S
  end

  subgraph PhysicalMem["物理内存"]
  Header["Header"] --> MDL_S
  Header --> X_X["X (取代了Y)"]
  Header --> X_Z["X (取代了Z)"]
  X_X --> MDL_S
  X_Z --> MDL_S
  X_X --> MDL_S
  X_Z --> MDL_S
  MDL_S --> A["物理内存"]
  MDL_S --> Y["物理内存"]
  MDL_S --> SystemScope["系统范围傀儡页面X"]
  MDL_S --> Z["物理内存"]
  MDL_S --> B["物理内存"]
  end

  subgraph LogicDetails["逻辑定义"]
  LogicDetails --> Logic_1["逻辑定义"]
  Logic_1 --> Logic_2["逻辑定义"]
  Logic_2 --> Logic_3["逻辑定义"]
  Logic_3 --> Logic_4["逻辑定义"]
  Logic_4 --> Logic_5["逻辑定义"]
  end
```
</details>

图 5-43 在虚拟地址到物理地址的映射过程中为 MDL 使用的傀儡页面

可以看到，对应页面 A、Y、Z 和 B 的文件偏移量和虚拟地址在逻辑上是连续的，但物理页面本身并不一定连续。页面 A 和 B 是非驻留的，因此内存管理器必须读取它们。页面 Y 和 Z 已经位于内存中，因此没必要读取。（实际上，它们自从上次从后备存储中读取出来后，可能已经被修改了，此时如果改写它们的内容将造成更严重的错误。）然而相比用两个读取操作分别读取页面 A 和页面 B，用一个操作同时读取它们是一种更高效的做法。因此内存管理器会从后备存储发出一个涵盖所有 4 个页面（页面 A、Y、Z 和 B）的读取请求。根据可用内存数量、当前系统使用情况等因素，这样的读取请求会包含尽可能多的页面。

当内存管理器构建了能够描述请求的 MDL 后，会提供指向页面 A 和 B 的有效指针。然而页面 Y 和 Z 对应的项会指向同一个系统范围内的傀儡页面 X。内存管理器可以使用来自后备存储区的，可能已经过时的数据填充傀儡页面 X，因此页面 X 并不会对外可见。然而，如果有组件访问了 MDL 中页面 Y 和 Z 的偏移量，该组件将看到傀儡页面 X，而非页面 Y 和 Z。

页面管理器可以将任意数量的已丢弃页面代表为一个傀儡页面，这个傀儡页面可以在同一个 MDL 中多次嵌入，甚至可以嵌入多个驱动程序所使用的多个并发 MDL 中。因此代表已丢弃页面位置的内容可以随时更改。有关 MDL 的详细介绍参见第 6 章。

## 5.7.6 页面文件

页面文件用于存储依然可以被某些进程使用，但由于被取消映射或内存压力导致的修剪操作，而不得不写回到磁盘的已修改页面。当页面最初被提交时，页面文件空间会被保留。但只有在页面写出到磁盘后，才能确定最优化的聚簇页面文件实际的位置。

系统引导时，会话管理器进程（Smss.exe）会检查注册表 HKLM\SYSTEM\Current ControlSet\Control\Session Manager\Memory Management\PagingFiles 键下的注册表值，借此读取要打开的页面文件列表。这个多字符串注册表值包含了每个页面文件的名称、最小大小和最大大小信息。在 x86 和 x64 系统中，Windows 最多支持使用 16 个页面文件，ARM 系统最多支持使用 2 个页面文件。在 x86 和 x64 系统中，每个页面文件最大可达 16TB，ARM 系统最大可达 4GB。一旦打开后，系统运行过程中将无法删除页面文件，因为 System 进程会对每个打开的页面文件维持一个打开的句柄。

由于页面文件包含了进程和内核虚拟内存的一部分，出于安全方面的考虑，我们可将系统配置为在关机时清空页面文件。为此需要将注册表 HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management 键下的 ClearPageFileAtShutdown 注册表值设置为 1。否则在关机后，页面文件依然会包含系统运行过程中可能恰好被换出到页面文件的任何数据。如果有人能从物理上访问计算机，就可能会访问到这些数据。

如果页面文件的最小和最大文件大小均设置为 0（或未指定），这意味着将由系统自行管理页面文件。Windows 7 和 Windows Server 2008 R2 会根据物理内存的大小，使用如下的简单规则进行设置。

(1) 最小大小。设置为物理内存数量或 1GB，两者取较大值。
（2）最大大小。设置为物理内存数量的3倍或4GB，两者取较大值。

这些设置并非最理想的。例如，当今的笔记本电脑和台式机很轻松就可以装备32GB或64GB物理内存，服务器计算机更可能装备了数百吉字节的物理内存。如果将页面文件的初始大小设置为物理内存的大小，会占用大量磁盘空间，对于使用小容量磁盘或固态磁盘（Solid-state Device，SSD）的计算机，情况将更为严峻。此外，系统的物理内存数量多少也不一定意味着系统所运行的典型工作负载就需要这么多内存。

因此当前的实现使用了一种更巧妙的方式，不仅可以考虑物理内存的数量，还会结合考虑页面文件的历史用量和其他因素，借此确定“适宜”的页面文件大小最小值。在创建和初始化页面文件的过程中，Smss.exe会根据4个因素计算页面文件大小的最小值，并将其存储在全局变量中。

（1）RAM（SmpDesiredPfSizeBasedOnRAM）。这是根据物理内存数量推荐的页面文件大小。
（2）崩溃转储（SmpDesiredPfSizeForCrashDump）。这是为了能够存储崩溃转储而推荐的页面文件大小。
（3）历史记录（SmpDesiredPfSizeBasedOnHistory）。这是根据使用情况历史记录推荐的页面文件大小。Smss.exe会用到一个每小时触发一次的计时器记录页面文件的使用情况。
（4）应用（SmpDesiredPfSizeForApps）。这是为 Windows 应用推荐的页面文件大小。

页面文件大小建议的基本计算方式见表 5-13。

表 5-13 页面文件大小建议的基本计算方式

| 建议的基准 | 推荐的页面文件大小 |
| --- | --- |
| RAM | 如果物理内存小于等于1GB,那么大小为1GB。如果物理内存大于1GB,那么额外每吉比特物理内存增加1/8 GB,最多32GB |
| 崩溃转储 | 如果配置了专用转储文件,那么无须用页面文件存储转储文件,因此大小为0。(若要为专用转储文件配置该选项,可在注册表HKLM\\System\\CurrentControlSet\\Control\\CrashControl键下添加DedicatedDumpFile注册表值)如果转储类型配置为自动(默认值),那么会有以下几种情况。如果物理内存小于4GB,那么大小为“物理内存数量/6”。否则,大小为2/3GB,外加物理内存超出4GB的部分额外每吉比特对应1/8GB,但32GB封顶。如果最近出现过崩溃并且页面文件不够大,那么建议的大小为将页面文件增加至与物理内存数量相等或将页面文件设置为32GB,两者取较小的值。如果配置了完整转储,那么最终的页面文件大小等于物理内存的数量外加转储文件中其他信息需要占用的存储量。如果配置了内核转储,那么页面文件的大小等于物理内存的数量 |
| 历史记录 | 如果已经记录了足够多的样本数据,则会以数据中第90百分位的值作为推荐大小。否则会根据物理内存数量提供页面文件大小建议(见前文) |
| 应用 | 对于服务器,将返回0。推荐的大小将基于进程生命周期管理器(Process Lifecycle Manager,PLM)在决定何时终止某个应用时所用的因素。当前该因素为物理内存数量的2.3倍,这是针对1GB物理内存(通常为移动设备的物理内存最小值)所做出的考量。(基于上述因素)推荐的大小约为2.5GB。如果这个数值大于物理内存数量,则会从中减去物理内存数量。否则将返回0 |

对于系统自行管理的页面文件，页面文件大小的最大值会被设置为物理内存数量的3倍或4GB，两者取较大值。最小（初始）页面文件大小则是按照下列规则确定的。

（1）对于第一个由系统自行管理的页面文件，会根据页面文件历史记录（见表 5-12）来设置基准大小，否则会根据物理内存数量设置基准大小。

(2) 对于第一个由系统自行管理的页面文件: 如果基准大小小于计算出来的面向应用的页面文件大小 (SmpDesiredPfSizeForApps), 那么会将计算而来的、面向应用的大小 (见表 5-12) 作为新的基准大小; 如果 (新的) 基准大小依然小于面向崩溃转储计算而来的页面文件大小 (SmpDesiredPfSizeForCrashDump), 那么会将计算而来的、面向崩溃转储的大小设置为新的基准大小。

## 实验:查看页面文件

若要查看页面文件列表，请在注册表 HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management 键下查看 PagingFiles 值。该值包含了通过 Advanced System Settings 对话框修改过的页面文件配置设置。若要访问这些设置，请执行如下操作。

(1) 打开控制面板。
(2) 单击 System and Security 选项, 随后单击 System 选项。这会打开系统属性对话框。或者可以在资源管理器中右击此电脑并选择 Properties。
(3) 单击 Advanced System Settings 选项。
(4) 选择 Advanced 选项卡，在性能选项下单击 Settings 按钮，即可打开性能选项对话框。
(5) 选择 Advanced 选项卡。
(6) 在虚拟内存选项下单击 Change 按钮。

## 实验:查看页面文件的推荐大小

若要查看表 5-12 中计算而来的实际变量，请执行如下操作（下列操作在 x86 Windows 10 系统中进行）。

（1）启动本地内核调试。
(2) 找到 Smss.exe 进程。

```txt
lkd> !process 0 0 smss.exe
PROCESS 8e54bc40 SessionId: none Cid: 0130 Peb: 02bab000 ParentCid:
0004
    DirBase: bffe0020 ObjectTable: 8a767640 HandleCount: <Data Not
Accessible>
    Image: smss.exe

PROCESS 9985bc40 SessionId: 1 Cid: 01d4 Peb: 02f9c000 ParentCid: 0130
    DirBase: bffe0080 ObjectTable: 00000000 HandleCount: 0.
    Image: smss.exe

PROCESS a122dc40 SessionId: 2 Cid: 02a8 Peb: 02fcd000 ParentCid: 0130
    DirBase: bffe0320 ObjectTable: 00000000 HandleCount: 0.
    Image: smss.exe
```

（3）找到第一个进程（其会话 ID 显示为 “None”），这是 Smss.exe 主实例（见第 2 章）。
（4）将调试器的上下文切换至该进程。

```txt
1kd> .process /r /p 8e54bc40
Implicit process is now 8e54bc40
Loading User Symbols
...
```

(5) 显示上一节提到的那 4 个变量。(每个变量的大小均为 64 位。)

```csv
lkd> dq smss!SmpDesiredPfSizeBasedOnRAM L1
00974cd0 00000000'4fff1a00
lkd> dq smss!SmpDesiredPfSizeBasedOnHistory L1
00974cd8 00000000'05a24700
lkd> dq smss!SmpDesiredPfSizeForCrashDump L1
00974cc8 00000000'1ffecd55
lkd> dq smss!SmpDesiredPfSizeForApps L1
00974ce0 00000000'00000000
```

(6) 这台计算机只有一个卷 (C:\)，因此只创建了一个页面文件。如果未经明确配置，页面文件将由系统自行管理。因此我们可以直接查看磁盘上 C:\PageFile.Sys 文件的大小，或在调试器中使用!vm 命令查看。

```txt
1kd> !vm 1
Page File: \??\C:\pagefile.sys
  Current:      524288 Kb   Free Space:    524280 Kb
  Minimum:      524288 Kb   Maximum:     8324476 Kb
Page File: \??\C:\swapfile.sys
  Current:      262144 Kb   Free Space:    262136 Kb
  Minimum:      262144 Kb   Maximum:     4717900 Kb
No Name for Paging File
  Current: 11469744 Kb   Free Space: 11443108 Kb
  Minimum: 11469744 Kb   Maximum:    11469744 Kb
```

请留意 C:\PageFIIe.sys 文件的最小大小（524288KB）。（下一节将讨论其他与页面文件有关的项。）根据变量的数值可知，SmpDesiredPfSizeForCrashDump 的值最大，因此将成为决定性因素（0x1FFECD55 = 524211KB），这个值与实际显示的值已经非常接近。（页面文件的大小会取整为 64MB 的倍数。）

若要添加新的页面文件，控制面板会使用 Ntdll.dll 中定义的内部专用系统服务 NtCreatePagingFile。（需要 SeCreatePagefilePrivilege 特权。）页面文件始终会以未压缩文件的形式创建，哪怕页面文件所在目录已经被压缩。其名称为 PageFile.Sys（但下文介绍的一些特殊页面文件会使用其他名称）。页面文件会被创建到分区根目录，并具备隐藏属性，所以无法直接可见。为了保证新增加的页面文件不被删除，该文件的句柄会被复制给 System 进程，这样就算创建过程中关闭了新页面文件的句柄，依然会有一个句柄始终处于打开的状态。

## 1. 交换文件

在 UWP 应用的世界中，当一个应用被放入后台，例如被最小化后，该应用进程中的线程会被挂起，这样进程就不再消耗 CPU 资源。该进程所用的私有物理内存有可能会被其他进程复用。如果内存压力较大，私有工作集（进程所用的物理内存）可以交换到磁盘上，借此为其他进程释放物理内存。

Windows 8 增加了另一个名为交换（swap）文件的页面文件。从本质来看，它和普通的页面文件完全相同，但它是专供 UWP 应用使用的。在客户端 SKU 的 Windows 中，只有在至少创建了一个普通页面文件（正常情况下都会创建）的前提下，才会创建交换文件。其名称为 SwapFile.sys，位于系统根分区下，例如 C:\SwapFile.sys。

在创建了常规页面文件后，系统会查询注册表 HKLM\System\CurrentControlSet\Control\Session Manager\Memory Management 键。如果存在名为 SwapFileControl 的 DWORD 值，且其数值为 0，则会忽略交换文件的创建。如果存在名为 SwapFile 的值，则会将其以字符串的形式读取，该值与常规页面文件对应的注册表值格式类似，包含了交换文件的文件名、初始大小和最大大小信息。这里的差异在于文件大小的数值为 0 会被理解为不创建交换文件。这两个注册表值默认均不存在，因此会导致需要在系统根分区创建一个 SwapFile.sys 文件，在较快速（但容量较小）的磁盘（例如 SSD）上，该文件的最小值为 16MB；在速度较慢（或大容量 SSD）的磁盘上，该文件的最小值为 256MB。交换文件大小的最大值被设置为物理内存总数的 1.5 倍，或系统根分区容量的 10%，两者之间取较小值。有关 UWP 应用的详细信息参见第 7 章以及卷 2 的第 8 章与第 9 章。

![](images/page_339_image_8.webp)

注意 交换文件的大小并不会被统计到可支持的页面文件大小最大值中。

## 2. 虚拟页面文件

调试器中的!vm 命令暗示了另一种名为 “No Name for Paging File（无名页面文件）” 的页面文件。这是一种虚拟页面文件。顾名思义，它没有实际的文件名，而是被间接用于内存压缩功能（见 5.15 节）所需的后备存储。这种页面文件很大，但为了不至于耗尽可用空间，也可以随意设置它的大小。对于已经被压缩的页面，其无效的 PTE 将指向这个虚拟页面文件，借此内存压缩存储即可在需要时解读无效 PTE 中的这一位，从而获得正确的存储、区域和索引信息，进而获取被压缩的数据。

## 实验:查看与交换文件和虚拟页面文件有关的信息

使用调试器中的!vm 命令可显示所有页面文件, 包括交换文件和虚拟页面文件的信息。

```txt
lkd> !vm 1
Page File: \??\C:\pagefile.sys
    Current:     524288 Kb   Free Space:    524280 Kb
    Minimum:      524288 Kb   Maximum:       8324476 Kb
Page File: \??\C:\swapfile.sys
    Current:      262144 Kb   Free Space:    262136 Kb
    Minimum:      262144 Kb   Maximum:       4717900 Kb
No Name for Paging File
    Current: 11469744 Kb   Free Space: 11443108 Kb
    Minimum: 11469744 Kb   Maximum:       11469744 Kb
```

在上述系统中，交换文件的最小大小为 256MB，因为这个系统实际是一台运行 Windows 10 的虚拟机（用于承载磁盘的 VHD 会被视作慢速磁盘。）交换文件大小的最大值约为 4.5GB，因为系统物理内存有 3GB，磁盘分区的容量为 64GB（在 4.5GB 和 6.4GB 之间取较小值）。

## 5.7.7 提交用量和系统提交限制

接下来可以更深入地讨论提交用量（commit charge）和系统提交限制（system commit limit）这两个概念。

每当创建虚拟地址空间时，例如调用 VirtualAlloc（用于已提交的内存）或调用 MapViewOfFile 时，系统必须确保物理内存或后备存储中有足够的空间来存储它们，这样才能成功执行创建请求。系统为映射的内存（而非映射至页面文件的节），以及 MapViewOfFile 调用中引用的映射对象所关联的文件提供了所需的后备存储。所有其他虚拟分配均依赖于系统管理的共享资源所提供的存储:物理内存，一个或多个页面文件。系统提交限制和提交用量的目的在于跟踪对这些资源的所有使用情况，以确保不会被过度提交。也就是说，所定义的虚拟地址空间绝对不会超出物理内存或（位于磁盘上的）后备存储所能容纳的空间。

![](images/page_340_image_10.webp)

注意 本节会频繁提到“页面文件”这个词。虽然可以在不使用任何分页文件的情况下运行 Windows（但通常不建议这样做），但这基本上也就意味着当物理内存耗尽时，将无法提供进一步增长的空间，内存分配可能会失败，进而导致蓝屏死机。因此对于本节所有提到页面文件的地方，都可以认为有一个前提条件——存在一个或多个页面文件。

从概念上来看，系统提交限制代表除了关联到各自后备存储的虚拟分配（即除了映射到内存映射的节）之外，可以额外创建的已提交的虚拟地址空间总量。其数值只是简单地将 Windows 可用物理内存总量与任何页面文件的当前大小相加而来。如果有页面文件被扩展，或新建了页面文件，系统提交限制也会酌情增大。如果不存在页面文件，那么系统提交限制就直接等同于 Windows 可用物理内存的总量。

提交用量则是整个系统范围内，必须保存在物理内存或一个页面文件中的所有已提交内存分配的总量。顾名思义，从表面来看，进程私有的已提交虚拟地址空间是提交用量的组成部分之一，然而还有其他很多组成部分，其中一些甚至并不明显。

Windows 维护着一种名为进程页面文件配额的每个进程的计数器。它会影响到提交用量的很多分配，同样也会影响到进程页面文件配额。进程页面文件配额代表每个进程对系统提交用量的“私有贡献”。然而需要注意，这并不代表当前页面文件用量，而是代表了当所有这些分配都存储在其中时，潜在或最大的页面文件用量。

下列类型的内存分配会对系统提交用量产生影响，很多情况下也会影响到进程页面文件配额。

（1）私有已提交内存。这是指通过 MEM\_COMMIT 选项调用 VirtualAlloc 分配的内存，也是会影响提交用量的最常见分配类型。这些分配也会影响到进程页面文件配额。

（2）页面文件支撑的映射内存。这是通过引用节对象（但该节对象不与文件关联）的MapViewOfFile调用分配的内存。此时系统会将页面文件的部分内容用作后备存储。这类分配不会影响到进程页面文件配额。

（3）映射内存的写入时复制区域（即便已关联到常规页面文件）。映射文件为自己未修改的内容提供了后备存储。然而写入时复制区域中的页面一经修改就无法继续使用原先的映射文件作为后备存储，此时必须将其保存在物理内存或页面文件中。这类分配不会影响到进程页面文件配额。

（4）非换页和换页内存池，以及系统空间中并非由显式关联的文件来支撑的其他分配类型。系统内存池中当前可用的区域会影响到提交用量。非换页区域也会影响到提交用量，虽然它们由于永久性减小了用于私有可分页数据的物理内存，可能永远不会被写入页面文件。这类分配不会影响到进程页面文件配额。

(5) 内核栈。在内核模式下执行时的线程栈。
（6）页表。大部分页表本身是可换页的，并且无须映射文件的支撑。然而即便是不可换页的页表，也依然会占用物理内存。因此它们占据的空间会被计入提交用量。
（7）尚未实际分配的页表所占用的空间。下文将会介绍，如果已经定义了大块虚拟空间，但这些空间尚未被引用（例如私有已提交虚拟空间），那么系统并不需要真正创建用于描述该空间的页表。然而这些暂时不存在的页表所占用的空间会被计入提交用量，这是为了确保需要时能够成功创建出页表。
（8）通过地址窗口扩展（AWE）。API 分配的物理内存 正如前文所述，它们将直接消耗物理内存。

上述这些项中的好几类，它们的提交用量可能代表了潜在的存储空间用量，而非实际用量。例如，私有提交内存页面在真正被引用至少一次之前，并不会实际占用物理内存页面或等量的页面文件空间。只有在被首次引用后，它才会变为要求零页面。但提交用量会在虚拟空间首次创建时计量这样的页面。这确保了当随后引用该页面时，可以为其提供实际的物理存储空间。

以写入时复制方式映射的文件区域也有类似的需求。在进程写入这种区域前，其中的所有页面都是由映射文件支撑的。然而进程可能随时写入该区域中的任何页面。出现这种情况时，被写入的页面将被视作该进程的私有页面，进而它们的后备存储就变成了页面文件。在首次创建这种区域时记录它们的系统提交用量，这确保了稍后发生写访问时，可以为这些页面提供私有存储空间。

在首先保留私有内存，随后再提交的情况下，还会出现一种特别有趣的情况。使用VirtualAlloc创建保留区域时，实际的虚拟区域不会被记录到系统提交用量中。在Windows8和Windows Server 2012以及更早版本的系统中，用于描述该区域的任何新页表页都会被记录，哪怕这些页面可能暂时还不存在或者到最后也根本不需要。从Windows 8.1和Windows Server 2012 R2开始，保留区域对应的页表层级关系并不会被立刻记录，这意味着无须耗尽页表即可分配非常巨大的保留内存区域。这一特性在某些安全功能中非常重要，例如控制流防护（Control Flow Guard, CFG）（详见第7章）。如果稍后提交了该区域或该区域的一部分，系统提交用量将记录该区域（以及页表）的大小以及进程页面文件配额。

换一种方式来看，当系统成功完成某些操作，例如成功调用 VirtualAlloc 提交或成功调用 MapViewOfFile 后，会做出一种 “承诺”:所需存储空间会在需要时可用，哪怕目前暂不需要该空间。因此随后对已分配区域的内存引用就不会因为存储空间不足而失败。（当然，这依然可能因为其他情况而失败，如页面保护、区域被取消分配等。）提交用量机制确保了系统给予这样的承诺。

在性能监视器中，提交用量可通过计数器 Memory: Committed Bytes 来体现。此外提交用量也体现为任务管理器性能选项卡下两个“已提交”数据中的第一个（第二个数据是指提交限制）。同时 Process Explorer 的 System Information 窗口中的 Memory 选项卡下的 Commit Charge - Current 数值也对应着提交用量数值。

进程页面文件配额可通过性能计数器 Process: Page File Bytes 来体现。该数值还会体现为计数器 Process: Private Bytes performance counter。（但这两个计数器的名称都无法体现该计数器的真正含义。）

如果提交用量达到了提交限制，内存管理器会试图扩展一个或多个页面文件，借此增大提交限制。如果这个操作无法实现，后续发生的、需要消耗提交用量的虚拟内存分配请求将会失败，直到现有已提交内存被释放。表 5-14 列出的性能计数器可供我们针对整个系统、每个进程或每个页面文件查看私有提交内存的用量。

表 5-14 提交内存和页面文件性能计数器

| 性能计数器 | 描述 |
| --- | --- |
| Memory: Committed Bytes | 代表已提交的虚拟(非保留)内存字节数。该数值未必代表页面文件用量,因为其中包含位于物理内存中、从未被换出的私有提交页面。实际上该数值代表了必须由页面文件空间或物理内存支撑的用量 |
| Memory: Commit Limit | 代表无须扩展页面文件的情况下可提交的虚拟内存字节数。如果页面文件可扩展,则可认为这是一种软性限制 |
| Process: Page File Quota | 代表进程对 Memory: Committed Bytes 的贡献 |
| Process: Private Bytes | 与 Process: Page File Quota 意义相同 |
| Process: Working Set-Private | 这是 Process: Page File Quota 的子集,代表当前位于物理内存中,在引用时不会产生页面错误的部分。同时这也是 Process: Working Set 的子集 |
| Process: Working Set | 这是 Process: Virtual Bytes 的子集,代表当前位于物理内存中,在引用时不会产生页面错误的部分 |
| Process: Virtual Bytes | 代表为进程分配的虚拟内存总量,其中包括映射区域、私有提交区域以及私有保留区域 |
| Paging File: % Usage | 代表页面文件空间当前用量所占百分比 |
| Paging File: % Usage Peak | 代表 Paging File: % Usage 已观测到的最大值 |

## 5.7.8 提交用量和页面文件大小

表 5-13 列出的计数器可以帮助我们确定自定义页面文件的大小。系统默认采用的、基于物理内存数量的策略适合大部分计算机，但对于特定的工作负载，这可能导致页面文件过大或过小。

如果希望根据系统引导完成之后所运行的具体应用程序来确定自己真正需要多少页面文件空间，可以在 Process Explorer 的 System Information 窗口中的 Memory 选项卡下查看 Peak commit charge（内存提交量峰值）数据。该数据代表在系统引导后，当系统必须对大部分私有提交虚拟内存进行换出操作（很罕见的情况）时，所需要的页面文件空间量峰值。

如果系统中的页面文件过大，系统将无法充分利用它。换句话说，此时增大页面文件并不能改变系统性能。而这实际上仅仅意味着系统可以获得更多提交的虚拟内存。如果对于试图运行的各类应用程序来说页面文件过小，那么可能会看到“系统虚拟内存不足”的错误消息。此时需要检查是否有进程存在内存泄露的情况，为此可以查看进程的私有字节计数。如果没有进程存在泄露的情况，则需要检查系统的换页池大小。如果有设备驱动程序正在泄露换页池，那么这可能就是原因所在了。有关如何对内存池泄露进行排错的详细信息，可参见5.3节中的“内存池泄露排错”实验。

## 实验:使用任务管理器查看页面文件用量

我们可以使用任务管理器查看提交内存的用量。为此请打开 Performance 选项卡，随后可以看到下列与页面文件有关的计数器，如图 5-44 所示。

![](images/page_343_image_8.webp)

<details>
<summary>text_image</summary>

File Options View
Processes Performance App history Startup Users Details Services
CPU
85% 2.79 GHz
Memory
1.6/2.0 GB (80%)
Disk 0 (C:)
2%
Ethernet
S: 40.0 F: 0 Kops
Memory
2.0 GB
Memory usage
2.0 GB
80 seconds
Memory composition
In use (Compressed) Available Skts used Hardware reserved Maximum memory N/A
1.6 GB (50.2 MB) 446 MB
Committed Cached
1.8/3.1 GB 414 MB
Paged pool Non-paged pool
159 MB 88.9 MB
Fewer details Open Resource Monitor
</details>

图 5-44 与页面文件有关的计数器

系统提交总量会通过两个数据显示在 “Committed” 字样下。第一个数据代表潜在的页面文件用量，而非实际页面文件用量。也就是说，它代表了当系统中所有私有提交虚拟内存需要同时换出时，所需要的页面文件空间总量。第二个数据代表提交限制，也就是在虚拟内存（包括由物理内存以及页面文件支撑的虚拟内存）不足之前，系统可以支持的虚拟内存用量最大值。提交限制实际上等同于物理内存的大小，外加页面文件的当前大小。因此这个数据不会包含页面文件可扩展的大小。

Process Explorer 的 System Information 窗口还可以显示与系统提交用量有关的其他信息，例如峰值用量与限制值的百分比，以及当前用量与限制值的百分比，如图 5-45 所示。

![](images/page_344_image_3.webp)

<details>
<summary>text_image</summary>

System Information
Summary CPU Memory I/O GPU
System Commit
1.7 GB
Physical Memory
1.5 GB
Commit Charge (K)
Current 1,781,568 Kernel Memory (K) Paging Lists (K)
Limit 3,276,340 Paged WS 155,372 Zeroed 79,604
Peak 1,505,232 Paged Virtual 161,824 Free 28
Peak/Limit 58.27% Paged Limit no symbols Modified 16,336
Current/Limit 54.38% Nonpaged 90,508 Standby 430,556
Physical Memory (K)
Total 2,096,692 Paging Page Fault Delta 1,569 Priority 0 804
Available 510,288 Page Read Delta 0 Priority 1 896
Cache WS 0 Paging File Write Delta 0 Priority 2 15,860
Kernel WS 3,216 Mapped File Write Delta 0 Priority 3 172
Driver WS 16,372 PageFileModified 2,090
PageFileModified 360,532
Priority 5 33,344
Priority 6 16,988
Priority 7 PageFileModified 33,344
PageFileModified 16,272
OK
</details>

图 5-45 与系统提交用量有关的其他信息

## 5.8 栈

线程在运行过程中必须能够访问一个临时存储位置，并在这里存储函数参数、本地变量以及线程调用后的返回地址。这部分内存叫作栈（stack）。在 Windows 中，内存管理器为每个线程提供了两个栈（用户栈和内核栈），还为每个处理器提供了 DPC 栈。第 2 章简要介绍了系统调用如何导致线程从用户栈切换至自己的内核栈。下面我们将介绍内存管理器为了更高效地使用栈空间而提供的其他几个服务。

## 5.8.1 用户栈

创建线程时，内存管理器会自动保留一块预定容量的虚拟内存，默认将保留 1MB。这个数量可在调用 CreateThread 或 CreateRemoteThread(Ex)函数时进行配置；或在编译应用程序时，在 Microsoft C/C++ 编译器中使用 /STACK:reserve 开关将相关信息存储在映像头中。虽然保留了 1MB，但栈中只有第一个页面和一个防护页面会被提交（除非映像的 PE 头另有指定）。当线程栈变得足够大以至于碰触到防护页面时，将会发生异常，进而引发分配另一个防护页面的操作。借助这样的机制，用户栈就不会立即耗尽所有的 1MB 提交内存，而是可以按需增大（但是永远无法缩小）。

## 实验:创建最大数量的线程

每个 32 位进程仅有 2GB 用户地址空间可用，为每个线程栈保留的内存数量相对来说就足够大了，因此可以很容易计算出一个进程可支持的线程数量最大值:略少于 2048 个，对应了接近 2GB 的内存(除非使用了 BCD 的 increaseuserva 选项并且映像可感知大地址空间)。通过强制为每个新线程使用可行的最小栈保留大小(64KB)，最多将可以支持约 30000 个线程。我们可以使用 Sysinternals 提供的 TestLimit 工具自行测试。其输出范例如下。

```batch
C:\Tools\Sysinternals>Testlimit.exe -t -n 64

Testlimit v5.24 - test Windows limits
Copyright (C) 2012-2015 Mark Russinovich
Sysinternals - ____

Process ID: 17260

Creating threads with 64 KB stacks...
Created 29900 threads. Lasterror: 8
```

如果考虑在 64 位 Windows（可用的用户地址空间为 128TB）中执行该实验，你可能期待着能创建出数十万个线程（假设有足够的可用内存）。然而有趣的是，TestLimit 最终创建的线程数量会少于 32 位 Windows 中的最大值。因为 Testlimit.exe 本身也是一个 32 位应用程序，必须在 Wow64 环境（有关 Wow64 的详情，请参阅卷 2 第 8 章）下运行。所以所创建的每个线程不仅需要自己的 32 位 Wow64 栈，同时也需要自己的 64 位栈，导致内存用量翻倍，但同时只有 2GB 地址空间可用。若要正确测试 64 位 Windows 在线程创建方面的限制，请使用 Testlimit64.exe 二进制文件。

TestLimit 需要使用 Process Explorer 或任务管理器终止，无法直接使用快捷键 Ctrl+C 中断该应用程序的运行，因为该操作本身也要新建一个线程，一旦内存被耗尽，创建可能无法成功。

## 5.8.2 内核栈

虽然用户栈的大小通常为 1MB，但内核栈专用的内存数量通常更少:32 位系统为 12KB，64 位系统为 16KB，随后还有另一个防护页，因此虚拟地址空间总大小为 16KB 或 20KB。运行在内核模式下的代码，其递归调用的数量通常少于用户模式的代码，同时可以更高效地使用变量，并保持栈缓冲区足够小。由于内核栈位于系统地址空间（被所有进程共享）中，它们的内存用量会对系统产生更大的影响。

虽然内核代码通常是非递归的，但是 Win32k.sys 所处理的图形系统调用和随后返回的用户模式的回调，这两者间的交互会导致内核代码在同一内核栈上重入。为此 Windows 提供了一种机制，可对内核栈的初始大小进行动态的扩展和收缩。如果同一个线程每次执

行额外的图形调用，将分配另一个16KB的内核栈。（可以发生于系统地址空间的任何位置，内存管理器提供了在接近防护页时在不同栈之间跳转的能力。）每当这种调用返回到调用方[这个过程也叫作展开（unwinding）]，内存管理器会释放之前额外分配的内核栈，整个过程如图5-46所示。该机制为递归的系统调用提供了可

![](images/page_345_image_10.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["16KB/20KB内核模式栈"] --> B["额外的16KB/20KB栈"]
  B --> C["额外的16KB/20KB栈"]
  C --> D["嵌套的回调完成后将展开"]
```
</details>

图 5-46 栈的跳转

靠的支持，并能更高效地使用系统地址空间。驱动程序开发者也可以借助这样的机制，在必要时通过KeExpandKernelStackAndCallout(Ex) API执行递归调出。

## 实验:查看内核栈用量

我们可以使用 Sysinternals 提供的 RamMap 工具查看当前被内核栈使用的物理内存量。该工具的 Use Counts 选项卡界面如图 5-47 所示。

![](images/page_346_image_5.webp)

<details>
<summary>text_image</summary>

Driver Locked 3,419,852 K 3,419,852 K
Kernel Stack 47,496 K 41,380 K 6,116 K
Unused 10,773,740 K 77,504 K
</details>

图 5-47 该工具的 Use Counts 选项卡界面

要查看内核栈的用量，请执行如下操作。

（1）重复前文提到的 TestLimit 实验，但暂时不要终止 TestLimit。
(2) 切换至 RamMap。
（3）打开 File 菜单，选择 Refresh（或按 F5 键），随后应该能看到更大的内核栈，如图 5-48 所示。

![](images/page_346_image_12.webp)

<details>
<summary>text_image</summary>

Driver Locked 3,419,852 K 3,419,852 K
Kernel Stack 346,076 K 339,916 K 6,160 K
Unused 10,318,232 K 77,680 K
</details>

图 5-48 更大的内核栈

多运行几次 TestLimit（但不要关闭之前的实例）就可以很轻松地耗尽 32 位系统的物理内存，而这个限制也是系统范围内 32 位线程数量最主要的限制之一。

## 5.8.3 DPC 栈

Windows 为每颗处理器提供了一个 DPC 栈，可在执行 DPC 时由系统使用。这种做法可将 DPC 代码与当前线程的内核栈隔离。（但这与 DPC 的实际操作无关，因为 DPC 可以运行在任意线程上下文中。DPC 的相关内容参见第 6 章。）DPC 栈还会配置为在系统调用过程中处理 Sysenter(x86)、Svc(ARM)或 Syscall(x64)指令的初始栈。当这些指令执行完毕后，CPU 负责根据特定模型的寄存器（在 x86/x64 上为 MSR）切换栈。不过，Windows 并不希望每次上下文切换时对 MSR 重新编程，这是一种成本很高的操作，Windows 会在 MSR 中配置每颗处理器 DPC 栈的指针。

## 5.9 虚拟地址描述符

内存管理器使用按需换页算法了解何时将页面载入内存:它会等待线程引用了一个地址并导致页面错误后，从磁盘获取该页面。与写入时复制类似，按需换页也是一种延迟计算，需要等到真正需要时才执行相关任务。

内存管理器不仅使用延迟计算的方式将页面放入内存，而且会通过这种方式构建描述新页面所需的页表。例如，当线程使用 VirtualAlloc 提交了一大块虚拟内存区域时，内存管理器会立即构建访问整个已分配内存范围所需的页表。但如果该区域有一部分从未被访问呢？此时为整个范围创建页表就是一种浪费。因此内存管理器会一直等待，直到线程产生了页面错误后才为相应的页面创建页表。对于保留或提交了大量内存但实际上只零星访问这些内存的进程，这种做法可以大幅提高性能。

这些“暂时不存在”的页表所占用的虚拟地址空间会被计入进程页面文件配额以及系统提交用量。这保证了一旦真正创建后，所需空间是可用的。借助延迟计算算法，即使分配更大块的内存也是一种很快速的操作。当线程分配内存时，内存管理器必须用一段地址作为响应供该线程使用。为此，内存管理器维持了另一组数据结构，用于记录哪些虚拟地址空间已经被进程的地址空间所保留，哪些尚未保留。这种数据结构就叫作虚拟地址描述符（Virtual Address Descriptor，VAD）。VAD 是通过非换页池分配的。

## 5.9.1 进程的 VAD

内存管理器为每个进程维持了一组用于描述进程地址空间状态的 VAD。VAD 会被组织成一种可以自平衡的 AVL 树（这个名称源自其发明人 Adelson-Velsky 和 Landis，在这种树中，任意节点的两个子树的高度差最大为 1，因此可实现非常快速的插入、查找和删除操作）。平均来说，借此即可在搜索 VAD 对应的虚拟地址时将需要进行的对比次数降至最低。具备相同特征（保留/提交/映射、内存访问保护等）的非空闲虚拟地址中每一块连续的区域，都对应一个 VAD。图 5-49 展示了 VAD 树的一个示意图。

![](images/page_347_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["范围：20000000至2000FFFF\n保护：读/写"] --> B["范围：4A000000至4C00FFFF\n保护：写入时复制"]
  A --> C["范围：00008000至0000DFFF\n保护：只读"]
  A --> D["范围：33000000至3300FFFF\n保护：只读"]
  A --> E["范围：52000000至52017FFF\n保护：读/写"]
```
</details>

图 5-49 VAD 树的一个示意图

当进程保留了地址空间或映射了节视图后，内存管理器会创建一个 VAD 来存储分配请求所提供的所有信息，例如所保留的地址范围、该范围是共享的还是私有的、子进程是否可继承该范围的内容、应用于该范围中的页面的页面保护。

当线程首次访问一个地址时，内存管理器必须为包含该地址的页面创建 PTE。为此，内存管理器首先会寻找地址范围中包含所访问地址的 VAD，并使用找到的信息填充 PTE。如果该地址落在 VAD 所涵盖的范围之外，或位于已保留但尚未提交的地址范围中，内存管理器会知道该线程在使用这块内存之前尚未申请，因此会生成访问冲突。

## 实验:查看 VAD

我们可以使用内核模式调试器的!vad 命令查看特定进程的 VAD。首先使用!process 命令找到 VAD 树的根地址, 随后将该地址提供给!vad 命令。下例中展示的是 Explorer.exe 进程的 VAD 树。

```asm
lkd> !process 0 1 explorer.exe
PROCESS ffffc8069382e080
    SessionId: 1 Cid: 43e0 Peb: 00bc5000 ParentCid: 0338
    DirBase: 554ab7000 ObjectTable: ffffda8f62811d80 HandleCount: 823.
    Image: explorer.exe
    VadRoot ffffc806912337f0 Vads 505 Clone 0 Private 5088. Modified 2146. Locked 0.
    ...
    lkd> !vad ffffc8068ae1e470
VAD          Level      Start       End Commit
ffffc80689bc52b0 9        640         64f     0 Mapped     READWRITE
Pagefile section, shared commit 0x10
ffffc80689be6900 8        650         651     0 Mapped     READONLY
Pagefile section, shared commit 0x2
ffffc80689bc4290 9        660         675     0 Mapped     READONLY
Pagefile section, shared commit 0x16
ffffc8068ae1f320 7        680         6ff     32 Private     READWRITE
ffffc80689b290b0 9        700         701     2 Private     READWRITE
ffffc80688da04f0 8        710         711     2 Private     READWRITE
ffffc80682795760 6        720         723     0 Mapped     READONLY
Pagefile section, shared commit 0x4
ffffc80688d85670 10        730         731     0 Mapped     READONLY
Pagefile section, shared commit 0x2
ffffc80689bdd9e0 9        740         741     2 Private     READWRITE
ffffc80688da57b0 8        750         755     0 Mapped     READONLY
\Windows\en-US\explorer.exe.mui
...
Total VADs: 574, average level: 8, maximum depth: 10
Total private commit: 0x3420 pages (53376 KB)
Total shared commit: 0x478 pages (4576 KB)
```

## 5.9.2 旋转 VAD

显卡驱动程序通常必须将数据从用户模式图形应用程序复制到各种系统内存（包括显卡内存和 AGP 端口内存）中，这些内存都有不同的缓存属性和地址。为了将这些不同视图的内存快速映射给进程，并为不同的缓存属性提供支持，内存管理器实现了旋转（rotate）VAD。借此视频驱动程序即可使用 GPU 直接传输数据，并根据需要将不再需要的内存从进程的视图页面中旋入或旋出。图 5-50 展示了这样一个在视频物理内存和虚拟内存之间旋转同一个虚拟地址的例子。

![](images/page_348_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["用户虚拟地址空间"] --> B["用户虚拟地址的入口"]
  B --> C["视频RAM"]
  B --> D["页面文件支撑的页"]
  D --> E["用户的数据"]
  E --> F["(&quot;数据库&quot;)"]
```
</details>

图 5-50 旋转 VAD

## 5.10 NUMA

为了更好地利用非一致内存体系结构（Non-Uniform Memory Architecture，NUMA）计算机，每一代 Windows 都在内存管理器方面进行了不断的完善，例如大型服务器系统以及基于 Intel i7 和 AMD Opteron 的对称多处理器工作站。内存管理器对 NUMA 的支持已经可以智能地感知诸如位置、拓扑、访问成本等与节点有关的信息，借此应用程序和驱动程序即可充分利用 NUMA 能力，并通过抽象隐藏底层的硬件细节。

内存管理器初始化时，会调用 MiComputeNumaCosts 函数在不同节点上执行多种换页和缓存操作。随后它会计算完成这些操作所需的时间。根据这些信息即可构建出访问成本（系统中任意两个节点之间的距离）节点图。当系统由于某些操作而需要换页时，即可根据该图选择最优节点（即距离最近的节点）。如果该节点上没有可用内存，则会选择距离第二近的节点，以此类推。

对于发起分配操作的线程，虽然内存管理器会尽可能地确保总是从最理想的处理器节点（理想节点）分配内存，但同时也提供了另一种功能，可以让应用程序自行选择节点，这是通过 VirtualAllocExNuma、CreateFileMappingNuma、MapViewOfFileExNuma 以及AllocateUserPhysicalPagesNuma 等 API 实现的。

不仅应用程序分配内存时会用到理想节点，内核操作和页面错误也会用到。例如，当运行在非理想处理器上的线程出现页面错误时，内存管理器将不再使用当前节点，而是会从该线程的理想节点分配内存。虽然线程此时依然运行在这颗 CPU 上，而这样做会导致访问速度略慢，但当该线程被回迁到自己的理想节点后，整体内存访问将得以优化。任何情况下，如果理想节点资源耗尽，此时会选择距离理想节点最近的其他节点，而非随机选择节点。不过与用户模式应用程序类似，驱动程序也可以使用诸如 MmAllocatePagesForMdlEx 或 MmAllocateContiguousMemorySpecifyCacheNode 等 API 选择自己的节点。

各种内存管理器的内存池和数据结构也进行了优化，可以充分利用 NUMA 节点。内存管理器会尝试从系统中的所有节点均匀地使用物理内存保存非换页池。在分配非换页池时，内存管理器会使用理想节点作为索引，来选择非换页池内部与该节点所述物理内存相对应的虚拟内存地址范围。此外，内存管理器还会为每个 NUMA 节点创建内存池空闲列表，借此更高效地利用这些类型的内存配置。除了非换页池，系统缓存、系统 PTE 和内存管理器的旁视列表也会用类似方式分配给所有节点。

最后，当系统需要零页面时，会通过并行方式跨越不同 NUMA 节点来创建，为此会使用与物理内存所在节点对应的 NUMA 相关性来创建线程。逻辑预取器与 SuperFetch（详见 5.19 节）在预取时也会使用目标进程的理想节点，不过页面软错误会导致页面迁移至引发错误的线程的理想节点。

## 5.11 节对象

正如 5.2.5 节所述，节（section）对象，即 Windows 子系统调用的文件映射对象，代表两个或更多进程可共享的内存块。节对象可映射至页面文件或磁盘上的其他文件。

执行体会使用节将可执行映像载入内存，缓存管理器会使用节访问缓存文件中的数据。（有关缓存管理器如何使用节对象的详细信息，参见卷2第14章。）我们还可以使用节对象将文件映射至进程地址空间，随后即可映射节对象的不同视图，以“大型数组”的方式访问该文件并读写至内存（而非文件），这种操作也叫作映射文件I/O。当程序访问了无效的页面（不在物理内存中的页面）后，将引发页面错误，随后内存管理器会自动将该页面从映射文件或页面文件读入内存。如果随后应用程序修改了该页面，内存管理器会在常规换页操作中将改动重新写回文件。（或者应用程序可以使用Windows的FlushViewOfFile函数明确刷

新视图。)

与其他对象类似，节对象的分配和取消分配由对象管理器负责。对象管理器会创建并初始化用于管理对象的对象头，随后由内存管理器定义节对象的主体。（有关对象管理器的详情请参阅卷2第8章。）内存管理器还实现了一些可供用户模式线程调用的服务，借此即可获取并更改节对象主体中存储的属性信息。节对象的结构如图5-51所示，表5-15总结了节对象中所存储的各种属性。

![](images/page_350_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["对象类型"] --> B["最大大小"]
  A --> C["页面保护"]
  A --> D["换页文件或映射文件"]
  A --> E["基节或非基节"]
  
  subgraph sg["\"服务\""]
    F["创建节"]
    G["打开节"]
    H["扩展节"]
    I["映射/撤销映射视图"]
    J["查询节"]
  end
  
  B --> F
  C --> G
  D --> H
  E --> I
  F --> J
```
</details>

图 5-51 节对象的结构

表 5-15 节对象中所有存储的各种属性

| 属性 | 用途 |
| --- | --- |
| Maximum size | 节可以增长到的最大尺寸字节数。对于映射文件,则是指文件的最大尺寸 |
| Page protection | 在创建节时,分配给其中所有页面的、基于页面的内存保护属性 |
| Paging file 或 Mapped file | 代表该节在创建时是为空(由页面文件支撑,如前所述,页面文件支撑的节只有在页面需要写出到磁盘时才会使用页面文件资源)还是加载了一个文件(由映射文件支撑) |
| Based 或 Not based | 代表该节是否为基节(based section),若为基节,必须在所有共享该节的进程中都位于相同虚拟地址上;若为非基节,可以位于不同进程的不同虚拟地址上 |

## 实验:查看节对象

我们可以使用 Sysinternals 提供的 Process Explorer 查看进程映射的文件（见图 5-52）。具体步骤如下。

![](images/page_350_image_11.webp)

<details>
<summary>text_image</summary>

Process
P1D CPU Private Bytes Virtual Size Working Set WS Private WS Shareable Des
c2xvax.exe 1328 0.37 343.50K 2.148.652.50K 150.34K 113.38K 36.96K Desk
eXplone.exe 6008 0.03 74.864 K 2.148.105.044 K 92.540 K 29.169 K 63.172 K Wind
expire.exe 3824 < 0.01 102.588 K 2.147.987.596 K 81.296 K 41.350 K 40.056 K Wind
FileCoAuth.exe 16944 2.30K 87.016 K 6.804 K 712 K 6.052 K Micro
Index.exe 13152 0.04 360.216 K 963.504 K 291.354 K 244.564 K 46.800 K Prefc
fontchvhost.exe 7813 749 K 2.147.541.246 K 236 K 49 V 796 V U...
FestConnectedRDSService.exe < FestConnectedRDSService.exe
Name Base Mapping Image Base Size Description
< Pagefile Backed> Qx102G0CGC Data Qx0 Qx2000
<Pagefile Backed> Qx102ACGCG Data Qx0 Qx2000
<Pagefile Backed> Qx102BCCCG Data Qx0 Qx2000
<Pagefile Backed> Qx7DF5FF6E0CGC Data Qx0 Qx
<Pagefile Backed> Qx7FF730CB0CGC Data Qx0 Qx100GQG
<Pagefile Backed> Qx7FF730DGE0CGC Data Qx0 Qx230GQ
176S310105.pri Qx5A4CCG Data Qx0 Qx7000
AboveLockAppHost.dll Qx7FF810EECCGCG Image Qx7FF81CEE0CGG Qx7FF81CEE0CGG
ActionCenter.dll Qx7FF8DA49CCGCG Image Qx7FF8DA450GQG Qx4FDQ Security and Maint
ActionCenter.dll.mui Qx3E1GCG Data Qx0 QxABQ Security and Maint
activeds.dll Qx7FF82C95CCGCG Image Qx7FF82C950GQG Qx450GQ ADs Router Layer
actoxy.dll Qx7FF826210CCGUG Image Qx7FF8262160GQG Qx365GQ AdvanceX Interface I
adaldpc.dll Qx7FF82CB70CCG Image Qx7FF82CB70GQG Qx426GQ ADe LDAP Provide
advapi32.dll Qx7FF834F40CCG Image Qx7FF834F40GQG QxA2GQ Advanced Window
apphelp.dll Qx7FF83163CCGUG Image Qx7FF8316300GQ Gx7AFQ Application Compa
ApplicationFrame.dll Qx7FF81470CCGUG Image Qx7FF811470GQG Qx110GQ Application Frame
ApplicationFrame.dll.mui Qx389CCGUG Data Qx0 Qx160GQ Application Frame
AppEventSubsystemsS4.dll Qx7FF8165CCGUG Image Qx7FF8165C0GQ Gx216DQ Client Virtualization
aticdxS4.dll Qx7FF82EAF0CCUG Image Qx7FF82EAF0GQ Gx162GQ atickxS4.dll
< Pagefile Backed> Qx102ACGCG Data Qx0 Qx2000
<Pagefile Backed> Qx102BCCCG Data Qx0 Qx2000
<Pagefile Backed> Qx7DF5FF6E0CGC Data Qx0 Qx2000
<Pagefile Backed> Qx7FF730CB0CGC Data Qx0 Qx100GQG
<Pagefile Backed> Qx7FF730DGE0CGC Data Qx0 Qx230GQ
176S310105.pri Qx5A4CCG Data Qx0 Qx7000
AboveLockAppHost.dll Qx7F810EECCGCG Image Qx7FF81CEE0CGG Qx7FF81CEE0CGG
ActionCenter.dll Qx7FF8DA49CCGUG Image Qx7FF8DA450GQG Qx4FDQ Security and Maint
ActionCenter.dll.mui Qx3E1GCG Data Qx0 QxABQ Security and Maint
activeds.dll Qx7FF82C95CCGUG Image Qx7FF82C950GQG Qx450GQ ADs Router Layer
actoxy.dll Qx7FF826210CCGUG Image Qx7FF8262160GQ Gx365GQ AdvanceX Interface I
adaldpc.dll Qx7FF82CB70CCG Image Qx7FF82CB70GQ Gx426GQ ADe LDAP Provide
advapi32.dll Qx7FF834F40CCG Image Qx7FF834F40GQ GxA2GQ Advanced Window
apphelp.dll Qx7FF83163CCGUG Image Qx7FF8316300GQ Gx7AFQ Application Compa
ApplicationFrame.dll.QI 0.1470CCGUG Image Qx7FF831470GQUG Qx110GQ Application Frame
ApplicationFrame.dll.mui Qx389CCGUG Data Qx0 Qx160GQ Application Frame
AppEventSubsystemsS4.dll Qx7FF8165CCGUG Image Qx7FF8165C0GQ Gx216DQ Client Virtualization
aticdxS4.dll Qx7FF82EAF0CCUG Image Qx7F82EAF0GQ Gx162GQ atickxS4.dll
< Pagefile Backed> Qx102ACGCG Data Qx0 Qx2000
<Pagefile Backed> Qx102BCCCG Data Qx0 Qx2000
<Pagefile Backed> Qx7DF5FF6E0CGC Data Qx0 Qx2000
-Pagefile Backed> Qx7FF730CB0CGC Data Qx0 Qx100GQG
-Pagefile Backed> Qx7FF730DGE0CGC Data Qx0 Qx230GQ
176S310105.pri Qx5A4CCG Data Qx0 Qx7000
AboveLockAppHost.dll Qx7FF810EECCGCG Image Qx7FF81CEE0CGG Qx7FF81CEE0CGG
+ActionCenter.dll Qx7FF8DA49CCGUG Image Qx7FF8DA450GQUG Qx4FDQ Security and Maint
+ActionCenter.dll.mui Qx3E1GCG Data Qx0 QxABQ Security and Maint
activeds.dll Qx7FF82C95CCGUG Image Qx7FF82C950GQUG Qx450GQ ADs Router Layer
actoxy.dll Qx7FF826210CCGUG Image Qx7FF8262160GQ Gx365GQ AdvanceX Interface I
adaldpc.dll Qx7FF82CB70CCG Image Qx7FF82CB70GQ Gx426GQ ADe LDAP Provide
advapi32.dll QX7FF834F40CCG Image Qx7FF834F40GQ GxA2GQ Advanced Window
apphelp.dll Qx7FF83163CCGUG Image Qx7FF8316300GQ Gx7AFQ Application Compa
ApplicationFrame.dll.QI 0.1470CCGUG Image Qx7FF831470GQUG Qu110GQ Application Frame
ApplicationFrame.dll.mui Qx389CCGUG Data Qx0 Qx160GQ Application Frame
AppEventSubsystemsS4.dll Qx7FF8165CCGUG Image Qx7FF8165C0GQ Gx216DQ Client Virtualization
aticdxS4.dll Qx7FF82EAF0CCUG Image Qx7FF83EAF0GQ Gx162GQ atickxS4.dll
</details>

图 5-52 查看进程映射的文件

(1) 打开 View 菜单, 选择 Lower Pane View, 随后选择 DLLs。
(2) 打开 View 菜单，选择 Select Columns，随后选中 DLL，并启用 Mapping Type 列。
(3) 请留意 Mapping 列中标记为 Data 的文件。这些便是映射文件，而非 DLL 或映像加载器以模块形式加载的其他文件。对于由页面文件支撑的节对象，其 Name 列会显示为 &lt;Pagefile Backed&gt;，其他情况会显示文件名。

另一种查看节对象的方式是切换为句柄视图（打开 View 菜单，选择 Lower Pane View，随后选择 Handles），随后查找类型为 Section 的对象。图 5-53 还显示了对象名称（如果存在的话），但这并不是支撑该节（如果该节由文件支撑的话）的文件的名称，而是对象管理器命名空间中为该节设置的名称。（有关对象管理器的详细内容参见卷 2 第 8 章。）双击对应的项可显示对象的详细信息，例如打开的句柄数及其安全描述符。

![](images/page_351_image_7.webp)

<details>
<summary>text_image</summary>

File Options View Process Find Handle Users Help
Process PID CPU Private Bytes Virtual Size Working Set WS Private WS Shareable Data
explover.exe 6308 0.50 77,036 K 2,148,096,848 K 95,368 K 32,312 K 63,176 K Wind
explover.exe 3624 3.91 102,696 K 2,147,955,736 K 85,763 K 42,412 K 43,300 K Wind
FileCoAuth.exe 16544 2,308 K 87,016 K 6,808 K 720 K 6,088 K Micro
filefox.exe 13152 0.06 334,472 K 966,032 K 267,795 K 221,043 K 45,748 K Finsic
fortdevhost.exe 7812 748 K 2,147,541,348 K 328 K 49 K 200 K User
FoxConnectedPDFService.exe 2516 0.01 4,195 K 97,412 K 4,359 K 1,300 K 2,000 K C
Type Handle Name Object Address Decoded Access
Mutant Qx3058 \BaseNamedObjects\C:\Users.pavely.App.Data Local Micr... D:\FFFFC00B83525FCO READ_CONTROL\I
Mutant Qx3044 \BaseNamedObjects\C:\Users.pavely.App.Data Local Micr... D:\FFFFC00B808ADC30 READ_CONTROL\I
Mutant Qx3060 \BaseNamedObjects\C:\Users.pavely.App.Data Local Micr... D:\FFFFC00B832643E0 READ_CONTROL\I
Mutant Qx3128 \BaseNamedObjects\C:\Users.pavely.App.Data Local Micr... D:\FFFFC00B8A65AA650 READ_CONTROL\I
Mutant Qx3148 \BaseNamedObjects\C:\Users.pavely.App.Data Local Micr... D:\FFFFC00B83530630 READ_CONTROL\I
Mutant Qx3200 \BaseNamedObjects\C:\Users.pavely.App.Data Local Micr... D:\FFFFC00BAD011AA0 READ_CONTROL\I
Mutant Qx3208 \BaseNamedObjects\C:\Users.pavely.App.Data Local Micr... D:\FFFFC00B2AEF5EAO READ_CONTROL\I
Process Qx840 sihost.exe(1552) D:\FFFFC00BAB9EB5C0 SET_INFORMATION
Process Qx2648 sihost.exe(1552) D:\FFFFC00BAB9EB5C0 QUERY_LIMITED\I
Process Qx2870 ApplicationFrameHost.exe(7548) D:\FFFFC00B806B8D0 SYNCHRONIZE
Section Qx278 \Sessions\1\.BaseNamedObjects\windows_shell_global_c... D:\FFFFD382717BEE20 MAP_WRITE: MAP_
Section Qx259 \BaseNamedObjects\_ComCatalogCache_ D:\FFFFD3825F41D750 MAP_READ
Section Qx240
Section Qx334 \Sessions\1\.BaseNamedObjects\UMZonesSH_pavely D:\FFFFD38275BAE0 READ_CONTROL\I
Section Qx368
Section Qx374 \BaseNamedObjects\_ComCatalogCache_ D:\FFFFD38275FCDE20 READ_CONTROL\I
Section Qx380
Section Qx449 \Sessions\1\.Windows\Theme264034E417 D:\FFFFD3825F5E1930 MAP_READ
< 0.12 1.17 2.00 2.99 3.19 4.19 5.19 6.19 7.19 8.19 9.19 10.19 11.19 12.19 13.19 14.19 15.19 16.19 17.19 18.19 19.19 20.19 21.19 22.19 23.19 24.19 25.19 26.19 27.19 28.19 29.19 30.19 31.19 32.19 33.19 34.19 35.19 36.19 37.19 38.19 39.19 40.19 41.19 42.19 43.19 44.19 45.19 46.19 47.19 48.19 49.19 50.19 51.19 52.19 53.19 54.19 55.19 56.19 57.19 58.19 59.19 60.19 61.19 62.19 63.19 64.19 65.19 66.19 67.19 68.19 69.19 70.19 71.19 72.19 73.19 74.19 75.19 76.19 77.19 78.19 79.19 80.19 81.19 82.19 83.19 84.19 85.19 86.19 87.19 88.19 89.19 90.19 91.19 92.19 93.19 94.19 95.19 96.19 97.19 98.19 99.19
CPU Usage: 29:20% Commit Charge: 75:25% Processes: 180 Physical Usage: 62:16%
</details>

图 5-53 对象名称

内存管理器为了描述映射节所维护的数据结构如图 5-54 所示。这些结构确保了无论任何类型的访问（打开文件、映射文件等），从映射文件读取的数据均可保持一致。每个打开的文件（由文件对象所代表）都存在一个节对象指针结构。该结构是确保所有类型的数据访问均能维持数据一致性的关键，同时还提供了文件缓存。节对象指针结构会指向一个或两个控制区（control area）。其中一个控制区用于在以数据文件形式访问时对文件进行映射，另一个控制区可用于在以可执行映像形式运行时对文件进行映射。随后，控制区会指向为文件中的每个节描述映射信息（只读、读写、写入时复制等）的子节结构。该控制区还会指向在换页池中分配的一种段（segment）结构，随后段结构会指向对节对象所映射的实际页面进行映射的原型 PTE。正如本章前文所述，进程页表会指向这些原型 PTE，进而映射至所引用的页面。

虽然 Windows 可以保证任何进程在访问（读取或写入）文件时始终可以看到相同且一致的数据，但是在一种情况下，物理内存中可能存有一个文件所对应页面的两个副本。（就算在这种情况下，所有访问者也都可以得到最新副本，因此数据一致性依然有保障。）如果以数据文件的方式访问（读取或写入）了某个映像文件，随后又以可执行映像的形式运行了该文件，那么就会出现这种形式的副本。（例如，首先链接、随后运行一个映像，链接器打开该文件以供访问，随后运行该映像时，映像加载器将其映射为可执行文件。）

从内部来看，此时会执行如下操作。

![](images/page_352_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["文件对象"] --> B["节对象指针"]
  C["VAD"] --> D["数据节控制区域"]
  E["节对象"] --> D
  F["段"] --> G["子节"]
  H["映像节控制区域\n(如果文件是可执行映像)"] --> I["文件对象"]
  J["页表"] --> K["原型PTE"]
  L["PFN\n数据库项"] --> K
  B --> D
  D --> G
  G -->|"下一个子节"| H
  H --> I
  I --> B
  K --> L
```
</details>

图 5-54 节的内部结构

（1）如果可执行文件是使用文件映射 API 或由缓存管理器创建的，将创建一个数据控制区来代表映像文件中被读取或写入的数据页面。
(2) 当映像运行且创建了节对象来将映像映射为可执行文件时, 内存管理器发现该映像文件的节对象指针指向了一个数据控制区, 将会刷新该节。为确保在通过映像控制区访问映像之前, 任何已修改页面都已经被写入磁盘, 这个步骤是必须有的。
（3）内存管理器为该映像文件创建一个控制区。
（4）执行该映像时，其（只读）页面将通过错误处理从映像文件读入内存，但如果相应数据页面依然驻留在内存中，则会直接从数据文件中复制。

数据控制区映射的页面可能依然驻留（位于待命列表中），因此这种情况下，相同数据的两个副本将位于内存中两个不同页面内。然而这种副本并不会导致数据不一致的问题，因为就像前面所说的，数据控制区已被刷新到磁盘上，因此从映像读取的页面已处于最新状态（而这些页面永远不会被写回到磁盘）。

## 实验:查看控制区

若要查找某个文件的控制区结构的地址，必须首先得到目标文件对象的地址。为此可使用内核模式调试器通过!handle 命令转储进程句柄表，并记录文件对象的对象地址。虽然内核模式调试器的!file 命令可以显示有关文件对象的基本信息，但是无法显示指向节对象指针结构的指针。随后即可使用 dt 命令设置该文件对象的格式，进而获得节对象指针结构的地址。该结构包含 3 个指针:一个指向数据控制区、一个指向共享的缓存图（见卷 2 第 14 章）和一个指向映像控制区。通过节对象指针结构即可得到该文件的控制区的地址（如果存在的话），并将该地址传递给!ca 命令。

举例来说, 如果打开一个 PowerPoint 文件并使用!handle 命令显示该进程的句柄表, 随后可以找到一个到该 PowerPoint 文件的打开的句柄（可进行文本搜索）。（有关如何使用!handle 命令的详细信息，可参见卷 2 第 8 章，或查阅调试器文档。）

```txt
lkd> !process 0 0 powerpnt.exe
PROCESS fffffc8068913e080
    SessionId: 1  Cid: 2b64     Peb: 01249000   ParentCid: 1d38
    DirBase: 252e25000   ObjectTable: ffffda8f49269c40   HandleCount: 1915.
    Image: POWERPNT.EXE
lkd> .process /p fffffc8068913e080
Implicit process is now fffffc806'8913e080
lkd> !handle
...
0c08: Object: fffffc8068f56a630 GrantedAccess: 00120089 Entry: ffffda8f491d0020
Object: fffffc8068f56a630 Type: (ffffc8068256cb00) File
    ObjectHeader: fffffc8068f56a600 (new version)
        HandleCount: 1 PointerCount: 30839
        Directory Object: 00000000 Name: \WindowsInternals\7thEdition\Chapter05\
diagrams.pptx {HarddiskVolume2}
...
```

得到文件对象的地址（FFFFC8068F56A630）后使用 dt 命令进行格式化，结果如下。

```txt
1kd> dt nt!_file_object ffffc8068f56a630
+0x000 Type : 0n5
+0x002 Size : 0n216
+0x008 DeviceObject : 0xffffc806'8408cb40 _DEVICE_OBJECT
+0x010 Vpb : 0xffffc806'82feba00 _VPB
+0x018 FsContext : 0xffffda8f'5137cbd0 Void
+0x020 FsContext2 : 0xffffda8f'4366d590 Void
+0x028 SectionObjectPointer : 0xffffc806'8ec0c558 _SECTION_OBJECT_POINTERS
```

得到节对象指针结构的地址后使用 dt 命令进行格式化，结果如下。

```txt
1kd> dt nt!_section_object_pointers 0xffffc806'8ec0c558
+0x000 DataSectionObject : 0xffffc806'8e838c10 Void
+0x008 SharedCacheMap : 0xffffc806'8d967bd0 Void
+0x010 ImageSectionObject : (null)
```

最后，即可使用!ca 命令通过该地址显示控制区。

```txt
lkd> !ca 0xffffc806'8e838c10
ControlArea @ ffffc8068e838c10
  Segment     ffffda8f4d97fdc0 Flink    ffffc8068ecf97b8 Blink
ffffc8068ecf97b8
  Section Ref                  1 Pfn Ref            58 Mapped Views      2
  User Ref                   0 WaitForDel        0 Flush Count       0
  File Object ffffc8068e5d3d50 ModWriteCount         0 System Views      2
  WritableRefs                    0
  Flags (8080) File WasPurged   \WindowsInternalsBook\7thEdition\Chapter05\diagrams.pptx

Segment @ ffffda8f4d97fdc0
  ControlArea     ffffc8068e838c10 ExtendInfo 0000000000000000
  Total Ptes                     80
  Segment Size                 80000  Committed          0
  Flags (c0000) ProtectionMask
Subsection 1 @ ffffc8068e838c90
  ControlArea ffffc8068e838c10 Starting Sector   0 Number Of Sectors   58
  Base Pte     ffffda8f48eb6d40 Ptes In Subsect   58 Unused Ptes           0
  Flags                 d Sector Offset     0 Protection          6
```

```txt
Accessed
Flink                 fffffc8068bb7fcf0 Blink     fffffc8068bb7fcf0 MappedViews      2

Subsection 2 @ fffffc8068c2e05b0
ControlArea       fffffc8068e838c10 Starting Sector         58 Number Of Sectors 28
Base Pte        fffffda8f3cc45000 Ptes In Subsect          28 Unused Ptes      1d8
Flags                          d Sector Offset           0 Protection         6
Accessed
Flink                 fffffc8068c2e0600 Blink     fffffc8068c2e0600 MappedViews      1
```

显示所有控制区列表的另一种方法是使用!memusage 命令。该命令的输出结果摘要如下。(如果系统中物理内存数量较多, 该命令的运行过程可能需要较长时间。)

```txt
lkd> !memusage
 loading PFN database
 loading (100% complete)

Compiling memory usage data (99% Complete).

Zeroed: 98533 ( 394132 kb)
Free: 1405 ( 5620 kb)
Standby: 331221 ( 1324884 kb)
Modified: 83806 ( 335224 kb)
ModifiedNoWrite: 116 ( 464 kb)
Active/Valid: 1556154 ( 6224616 kb)
Transition: 5 ( 20 kb)
SLIST/Bad: 1614 ( 6456 kb)
Unknown: 0 ( 0 kb)
TOTAL: 2072854 ( 8291416 kb)

Dangling Yes Commit: 130 ( 520 kb)
Dangling No Commit: 514812 ( 2059248 kb)
Building kernel map
Finished building kernel map

(Master1 0 for 1c0)

(Master1 0 for e80)

(Master1 0 for ec0)

(Master1 0 for f00)
Scanning PFN database - (02% complete)

(Master1 0 for de80)
Scanning PFN database - (100% complete)
Usage Summary (in Kb):
Control Valid Standby Dirty Shared Locked PageTables name
fffffffffd 1684540 0 0 0 1684540 0 AWE
ffff8c0b7e4797d0 64 0 0 0 0 mapped_file( Microsoft-Windows-Kernel-PnP%4Configuration.evtx )
ffff8c0b7e481650 0 4 0 0 0 mapped_file( No name for file )
ffff8c0b7e493c00 0 40 0 0 0 mapped_file( FSD-{ED5680AF-0543-4367-A331-850F30190B44}.FSD )
ffff8c0b7e4a1b30 8 12 0 0 0 mapped_file( msidle.dll )
ffff8c0b7e4a7c40 128 0 0 0 0 mapped_file( Microsoft-Windows-Diagnosis-PCW%4Operational.evtx )
ffff8c0b7e4a9010 16 8 0 16 0 mapped_file( netjoin.dll
```

```txt
)8a04db00 ...
ffff8c0b7f8cc360 8212         0       0       0       0       0 mapped_file( OUTLOOK.EXE )
ffff8c0b7f8cd1a0    52        28       0       0       0       0 mapped_file( verdanab.ttf )
ffff8c0b7f8ce910      0        4       0       0       0       0 mapped_file( No name for file )
ffff8c0b7f8d3590     0        4       0       0       0       0 mapped_file( No name for file )
...
```

其中的 Control 列指向了描述映射文件的控制区结构。我们可以使用内核模式调试器的!ca 命令显示控制区、段、子节信息。例如，若要对本例中的映射文件 Outlook.exe 的控制区进行转储，可输入!ca 命令后跟 Control 列显示的数字。

```txt
lkd> !ca ffff8c0b7f8cc360

ControlArea  @ ffff8c0b7f8cc360
  Segment     ffffdf08d8a55670 Flink    ffff8c0b834f1fd0 Blink
ffff8c0b834f1fd0
  Section Ref                  1 Pfn Ref                 806 Mapped Views      1
  User Ref                  2 WaitForDel             0 Flush Count       c5a0
  File Object   ffff8c0b7f0e94e0 ModWriteCount        0 System Views   ffff
  WritableRefs         80000161
  Flags (a0) Image File

\Program Files (x86)\Microsoft Office\root\Office16\OUTLOOK.EXE
```

```txt
Segment @ ffffdf08d8a55670
  ControlArea      ffff8c0b7f8cc360 BasedAddress 0000000000be0000
  Total Ptes                  1609
  Segment Size            1609000 Committed          0
  Image Commit             f4 Image Info   ffffdf08d8a556b8
  ProtoPtes        ffffdf08dab6b000
  Flags (c20000) ProtectionMask
```

```txt
Subsection 1 @ ffff8c0b7f8cc3e0
    ControlArea ffff8c0b7f8cc360 Starting Sector      0 Number Of Sectors   2
    Base Pte fffffdf08dab6b000 Ptes In Subsect     1 Unused Ptes         0
    Flags                  2 Sector Offset       0 Protection        1
```

```txt
Subsection 2 @ ffff8c0b7f8cc418
ControlArea ffff8c0b7f8cc360 Starting Sector 2 Number Of Sectors 7b17
Base Pte fffffdf08dab6b008 Ptes In Subsect f63 Unused Ptes 0
Flags 6 Sector Offset 0 Protection 3
```

```txt
Subsection 3 @ ffff8c0b7f8cc450
ControlArea ffff8c0b7f8cc360 Starting Sector 7b19 Number Of Sectors 19a4
Base Pte fffffdf08dab72b20 Ptes In Subsect 335 Unused Ptes 0
Flags 2 Sector Offset 0 Protection 1
```

```txt
Subsection 4 @ ffff8c0b7f8cc488
ControlArea ffff8c0b7f8cc360 Starting Sector 94bd Number Of Sectors 764
Base Pte fffffdf08dab744c8 Ptes In Subsect f2 Unused Ptes 0
Flags a Sector Offset 0 Protection 5
```

```txt
Subsection 5 @ ffff8c0b7f8cc4c0
    ControlArea ffff8c0b7f8cc360 Starting Sector 9c21 Number Of Sectors 1
    Base Pte fffffdf08dab74c58 Ptes In Subsect 1 Unused Ptes 0
    Flags a Sector Offset 0 Protection 5
```

<table><tr><td colspan="5">Subsection 6 @ ffff8c0b7f8cc4f8</td></tr><tr><td>ControlArea</td><td>ffff8c0b7f8cc360</td><td>Starting Sector</td><td>9c22 Number Of Sectors</td><td>1</td></tr><tr><td>Base Pte</td><td>ffffdf08dab74c60</td><td>Ptes In Subsect</td><td>1 Unused Ptes</td><td>0</td></tr><tr><td>Flags</td><td>a</td><td>Sector Offset</td><td>0 Protection</td><td>5</td></tr><tr><td colspan="5">Subsection 7 @ ffff8c0b7f8cc530</td></tr><tr><td>ControlArea</td><td>ffff8c0b7f8cc360</td><td>Starting Sector</td><td>9c23 Number Of Sectors</td><td>c62</td></tr><tr><td>Base Pte</td><td>ffffdf08dab74c68</td><td>Ptes In Subsect</td><td>18d Unused Ptes</td><td>0</td></tr><tr><td>Flags</td><td>2</td><td>Sector Offset</td><td>0 Protection</td><td>1</td></tr><tr><td colspan="5">Subsection 8 @ ffff8c0b7f8cc568</td></tr><tr><td>ControlArea</td><td>ffff8c0b7f8cc360</td><td>Starting Sector</td><td>a885 Number Of Sectors</td><td>771</td></tr><tr><td>Base Pte</td><td>ffffdf08dab758d0</td><td>Ptes In Subsect</td><td>ef Unused Ptes</td><td>0</td></tr><tr><td>Flags</td><td>2</td><td>Sector Offset</td><td>0 Protection</td><td>1</td></tr></table>

## 5.12 工作集

在了解过 Windows 如何追踪物理内存，以及能支持多少内存后，我们可以来看看 Windows 如何在物理内存中维护一个虚拟地址的子集。

回忆之前内容可知，驻留在物理内存中的虚拟页面子集也可以叫作工作集（working set）。工作集的类型有如下3种。

（1）进程工作集。包含被一个进程中的线程所引用的页面。
（2）系统工作集。包含可换页系统代码（如 Ntoskrnl.exe 和驱动程序）、换页池以及系统缓存驻留在物理内存中的子集。
（3）会话工作集。每个会话都有一个工作集，其中包含了下列内容驻留在物理内存中的子集:由 Windows 子系统（Win32k.sys）内核模式部分所分配的与该会话有关的内核模式数据结构、会话换页池、会话映射视图以及其他会话空间设备驱动程序。

在详细介绍每类工作集的细节之前，我们先来看看用于决定哪些页面需要放入物理内存并保存多长时间的整体策略。

## 5.12.1 按需换页

Windows 内存管理器使用按需换页算法将页面以簇的形式载入内存。当线程收到页面错误后，内存管理器会将出错页面，外加该页面的少量前序或后续页面一起载入内存。这种策略意在将线程导致的换页 I/O 数量降至最低。因为程序（尤其是大型程序）在任何特定时间内总是倾向于在自己地址空间的这一小块区域内执行，所以成簇加载虚拟页面可以减少磁盘读取操作数量。对于引用映像中的数据页面导致的页面错误，簇的大小为 3 个页面；对于其他所有页面错误，簇的大小为 7 个页面。

然而，如果一个进程的线程首次开始执行，或线程在稍后某个时刻恢复执行，按需换页策略可能导致该进程产生很多页面错误。为了优化进程（和系统）的启动过程，Windows 使用了一种名为逻辑预取器的智能预取引擎（见 5.12.2 节）。后续的进一步优化和预取则是由另一个组件负责的，该组件名为 SuperFetch，本章下文将进行介绍。

## 5.12.2 逻辑预取器和 ReadyBoot

在典型的系统引导或应用程序启动过程中，页面错误顺序为:从一个文件的一部分中读取一些页面，随后也许要从同一个文件较远的部分、从不同的文件、甚至可能从目录读取页面，然后再次从第一个文件中读取其他页面。这种来回跳转大幅降低了每次访问的速度。其实分析发现，磁盘寻道时间已经成为降低系统引导和应用程序启动速度的首要因素。通过一次性预取大批页面的方式，即可获得更合理的访问顺序并避免过多的来回跳转，进而改善系统和应用程序启动的整体速度。能够提前得知需要哪些页面，是因为系统引导或应用程序启动过程中访问的数据有极高的相关性。

预取器会试图监视系统引导和应用程序启动过程中访问的数据和代码，并在下一次系统引导或应用程序启动的开始时刻使用这些信息读取代码和数据，借此加快系统引导和应用程序启动的速度。在激活预取器后，内存管理器会将页面错误（包括硬错误，即所需数据必须从磁盘读取；以及软错误，即所需数据已经位于物理内存中，只不过需要添加至进程的工作集）告知预取器代码。预取器会监视应用程序启动过程的前10s。对于系统的引导，预取器默认会从系统启动开始跟踪，直到用户外壳（通常为Explorer）启动后的30s，或者如果失败的话，则会跟踪到Windows服务初始化之后的60s，或总共跟踪120s，这取决于哪个条件首先实现。

内核中收集的跟踪记录会记录发生在下列内容上的页面错误:NTFS 主文件表（Master File Table，MFT）元数据文件（如果应用程序访问了 NTFS 卷上的文件或目录）、被引用的文件以及被引用的目录。借助收集到的跟踪记录，内核预取器代码会等待来自 Superfetch 服务（%SystemRoot%\System32\Sysmain.dll，该服务运行在一个 Svchost 实例中）的预取器组件请求。Superfetch 服务负责内核中的逻辑预取组件以及稍后提到的 SuperFetch 组件。预取器发送\KernelObjects\PrefetchTracesReady 事件给 Superfetch 服务，随后 Superfetch 服务即可查询跟踪记录数据。

![](images/page_357_image_6.webp)

注意 若要启用或禁用系统引导或应用程序启动时的预取，可修改名为 EnablePrefetcher 的 DWORD 注册表值，该值位于注册表 HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management\PrefetchParameters 键下。设置为 0 可全面禁用预取，设置为 1 可仅启用应用程序启动预取，设置为 2 可仅启用系统引导预取，设置为 3 可同时为系统引导和应用程序启动启用预取。

Superfetch 服务（承载了逻辑预取器，不过预取器是独立于 SuperFetch 功能的一个单独组件）执行内部的 NtQuerySystemInformation 系统调用，请求跟踪记录数据。逻辑预取器在处理跟踪记录数据后，将其与之前收集的数据结合在一起，并写入位于 %SystemRoot%Prefetch 目录的文件中，如图 5-55 所示。这些文件的名称与追踪记录数据对应的应用程序名称相同，后跟一条短横线，以及代表文件路径散列值的十六进制数值。该文件的扩展名为 .pf。例如，这样得到的文件名称可能为 NOTEPAD.EXE-9FB27C0E.pf。

但上述命名规则也有例外，主要面向承载其他组件的映像，包括微软管理控制台(%SystemRoot%\System32\Mmc.exe)、服务承载进程(%SystemRoot%\System32\Svchost.exe)、RunDLL 组件(%SystemRoot%\System32\Rundll32.exe)以及 Dllhost(%SystemRoot%\System32\ Dllhost.exe)。因为加载项组件是在这些应用程序的命令行中指定的，预取器生成的散列值也包含了相应的命令行，所以在命令行中通过不同组件调用这些应用程序会生成不同的跟踪记录。

![](images/page_358_image_3.webp)

<details>
<summary>text_image</summary>

Windows Registry Editor
Home Share View
Copy Paste Move to Delete New folder Properties Select all Select none Invert selection
Clipboard Organize New Open Select
OSDisk (C:) > Windows > Prefetch
Name Date modified Type Size
CALCULATOR.EXE-D7598153.pf 17-Aug-16 12:00 PF File 24 KB
CCM32BITLAUNCHER.EXE-F7092719.pf 11-Sep-16 10:00 PF File 5 KB
CLEXE-547B4457.pf 11-Sep-16 11:03 PF File 19 KB
CLEXE-780595EE.pf 11-Sep-16 10:02 PF File 15 KB
CMD.EXE-8E75B5BB.pf 11-Sep-16 12:07 PF File 7 KB
CMD.EXE-F0053CFF.pf 11-Sep-16 10:47 PF File 7 KB
COMPATADMIN.EXE-A2F9CAD3.pf 20-Aug-16 16:15 PF File 9 KB
COMPATTELRUNNER.EXE-8FC4C746.pf 10-Sep-16 17:45 PF File 17 KB
CONHOST.EXE-E6AFC9F5.pf 11-Sep-16 12:51 PF File 6 KB
CONSENT.EXE-1A8D0661.pf 11-Sep-16 12:04 PF File 38 KB
CPULIMIT.EXE-361A28C6.pf 20-Aug-16 13:37 PF File 4 KB
CPUSET.EXE-3DA2C8AA.pf 20-Aug-16 20:14 PF File 3 KB
CPUSET.EXE-F734AGF0.pf 20-Aug-16 19:35 PF File 4 KB
CPUSTRES.EXE-0A6E949A.pf 17-Aug-16 10:59 PF File 10 KB
CPUSTRES.EXE-F6A3F1A4.pf 20-Aug-16 21:14 PF File 7 KB
CRASHREPORTER.EXE-2F66777B.pf 17-Aug-16 12:51 PF File 7 KB
CREDENTIALUIBROKER.EXE-4704BBB5.pf 06-Sep-16 09:22 PF File 37 KB
CSC.EXE-4ADBD99D.pf 11-Sep-16 11:03 PF File 10 KB
201 items 1 item selected 13.9 KB
</details>

图 5-55 Prefetch 目录

系统的引导则使用了一种名为 ReadyBoot 的不同机制。ReadyBoot 会试图创建更大更高效的 I/O 读取，并将读到的数据保存在物理内存中，借此优化 I/O 操作。当系统组件需要这些数据时，即可通过物理内存直接获取。这一特性对机械硬盘尤为实用，SSD 固态硬盘也能从中获益。当系统引导后，需要预取的文件信息会存储在图 5-55 所示的 Prefetch 目录下的 ReadyBoot 子目录中。一旦引导完成，物理内存中缓存的数据会被删除。对于速度非常快的 SSD，ReadyBoot 默认会被关闭，因为该机制所能起到的作用极为有限甚至毫无效果。

当系统引导或应用程序启动时，预取器会被调用进而开始预取。预取器会检查 Prefetch 目录，并确定对于当前的预取场景是否存在现有的跟踪文件。如果有，预取器会调用 NTFS 来预取 MFT 元数据文件引用，读取被引用的每个目录中的内容，最后打开每个被引用的文件。随后预取器会调用内存管理器函数 MmPrefetchPages 以读取跟踪记录中指定、但目前不存在于内存中的所有数据和代码。内存管理器会以异步方式发起所有读取操作，随后等待操作完成并让应用程序的启动过程继续。

## 实验:观察预取文件的读写

如果在客户端版本 Windows（Windows Server 默认禁用了预取）上使用 Sysinternals 提供的 Process Monitor 捕获应用程序启动过程的跟踪记录，便可以发现预取器检查并读取应用程序的预取文件（如果存在的话）。此外还可以看到，当应用程序启动后，预取器每隔约 10s 会写入该文件的一个新副本。在图 5-56 所示的例子中，我们捕获了 Notepad 的启动过程，并将 Include 筛选器设置为 prefetch，这样 Process Monitor 就可以只显示对 %SystemRoot%\Prefetch 目录的访问情况。

![](images/page_359_image_2.webp)

<details>
<summary>text_image</summary>

Seq... Time of City Process Name PID Operation Path Result
0 13:13:31 7825685 notepad.exe 14240 CreateFile C:\Windows\Prefetch\NOTEPAD.EXE-9FB27C0E.pl SUCCESS
1 13:13:31 7830387 notepad.exe 14240 QuerySecurityFile C:\Windows\Prefetch\NOTEPAD.EXE-9FB27C0E.pl SUCCESS
2 13:13:31 7830849 notepad.exe 14240 ReadFile C:\Windows\Prefetch\NOTEPAD.EXE-9FB27C0E.pl SUCCESS
3 13:13:31 7833540 notepad.exe 14240 CloseFile C:\Windows\Prefetch\NOTEPAD.EXE-9FB27C0E.pl SUCCESS
4 13:13:32 7878077 explorer.exe 3824 CreateFile C:\Windows\Prefetch SUCCESS
5 13:13:32 7878601 explorer.exe 3824 QuerySecurityFile C:\Windows\Prefetch SUCCESS
6 13:13:32 7879327 explorer.exe 3824 CloseFile C:\Windows\Prefetch SUCCESS
7 13:13:41 8746941 svchost.exe 1436 CreateFile C:\Windows\Prefetch\NOTEPAD.EXE-9FB27C0E.pl SUCCESS
8 13:13:41 8747703 svchost.exe 1436 QuerySecurityFile C:\Windows\Prefetch\NOTEPAD.EXE-9FB27C0E.pl SUCCESS
9 13:13:41 8748688 svchost.exe 1436 CreateFileMapping C:\Windows\Prefetch\NOTEPAD.EXE-9FB27C0E.pl FILE LOCKED WIT
10 13:13:41 8748748 svchost.exe 1436 CreateFileMapping C:\Windows\Prefetch\NOTEPAD.EXE-9FB27C0E.pl SUCCESS
11 13:13:41 8751343 svchost.exe 1436 CloseFile C:\Windows\Prefetch\NOTEPAD.EXE-9FB27C0E.pl SUCCESS
12 13:13:41 8768183 svchost.exe 1436 CreateFile C:\Windows\Prefetch\NOTEPAD.EXE-9FB27C0E.pl SUCCESS
13 13:13:41 8768519 svchost.exe 1436 QuerySecurityFile C:\Windows\Prefetch\NOTEPAD.EXE-9FB27C0E.pl SUCCESS
14 13:13:41 8769154 svchost.exe 1436 CloseFile C:\Windows\Prefetch\NOTEPAD.EXE-9FB27C0E.pl SUCCESS
15 13:13:41 8770269 svchost.exe 1436 CreateFile C:\Windows\Prefetch\NOTEPAD.EXE-9FB27C0E.pl SUCCESS
16 13:13:41 8771560 svchost.exe 1436 QuerySecurityFile C:\Windows\Prefetch\NOTEPAD.EXE-9FB27C0E.pl SUCCESS
17 13:13:41 8772168 svchost.exe 1436 WriteFile C:\Windows\Prefetch\NOTEPAD.EXE-9FB27C0E.pl SUCCESS
18 13:13:41 8773249 svchost.exe 1436 QueryBasicInformationFile C:\Windows\Prefetch\NOTEPAD.EXE-9FB27C0E.pl SUCCESS
19 13:13:41 8773476 svchost.exe 1436 CloseFile C:\Windows\Prefetch\NOTEPAD.EXE-9FB27C0E.pl SUCCESS
20 13:13:43 2975078 explorer.exe 3824 CreateFile C:\Windows\Prefetch SUCCESS
21 13:13:43 2976215 explorer.exe 3824 QuerySecurityFile C:\Windows\Prefetch\NOTEPAD.EXE-9FB27C0E.pl SUCCESS
22 13:13:43 2975794 explorer.exe 3824 QueryDirectory C:\Windows\Prefetch\NOTEPAD.EXE-9FB27C0E.pl SUCCESS
23 13:13:43 2977619 explorer.exe 3824 CloseFile C:\Windows\Prefetch SUCCESS
Showing 24 of 1,518,961 events (0.0018%) Backed by virtual memory
</details>

图5-56 示例

第 0\~3 行显示了 Notepad 预取文件在启动过程中被读入 Notepad 进程上下文，第 7\~19 行（其时间戳比前 4 行晚了大约 10s）显示了 Superfetch 服务（运行在 Svchost 进程上下文中）更新了该预取文件。

为了进一步缩短磁盘寻道时间，每 3 天左右，Superfetch 服务会在系统空闲过程中按

照引导或应用程序启动的顺序将访问过的文件和目录整理出一个列表，并将其保存在%SystemRoot%\Prefetch\Layout.ini 文件（见图 5-57）中。该列表还包含 Superfetch 服务追踪到的频繁访问的文件。

随后将启动系统碎片整理程序，并通过命令行选项告诉碎片整理程序按照该文件的内容进行碎片整理，而非进行全面的碎片整理。碎片整理程序会在每个卷上寻找一个足够大的连续区域来保存上述文件中列出的、位于该卷上的所有文件和目录，随后将这些内容整体移入该区域，使其能够连续地存储在一起。借此，后续预取操作即可更高效，因为所有需要读取的数据都在物理上按照读取顺序存放在了一起。

由于需要为预取机制整理碎片的文件通常只有数百个，因此这种碎片整理过程本身也要比整卷碎片整理快很多。

![](images/page_359_image_9.webp)

<details>
<summary>text_image</summary>

[OptimalLayoutFile]
Version=1
C:\WINDOWS\SYSTEM32\NTOSKRNL.EXE
C:\WINDOWS\SYSTEM32\PSHED.DLL
C:\WINDOWS\SYSTEM32\BOOTVID.DLL
C:\WINDOWS\SYSTEM32\KDCGM.DLL
C:\WINDOWS\SYSTEM32\CI.DLL
C:\WINDOWS\SYSTEM32\DRIVERS\MSRPC.SYS
C:\WINDOWS\SYSTEM32\HAL.DLL
C:\WINDOWS\SYSTEM32\CONFIG\SYSTEM
C:\WINDOWS\SYSTEM32\C_1252.NLS
C:\WINDOWS\SYSTEM32\C_437.NLS
C:\WINDOWS\SYSTEM32\L_INTL.NLS
C:\WINDOWS\SYSTEM32\DRIVERS\ACPI.SYS
C:\WINDOWS\SYSTEM32\DRIVERS\WMILIB.SYS
C:\WINDOWS\SYSTEM32\DRIVERS\WPPRECORDER.SYS
C:\WINDOWS\SYSTEM32\DRIVERS\ACPIEX.SYS
C:\WINDOWS\SYSTEM32\DRIVERS\MDFLDR.SYS
C:\WINDOWS\SYSTEM32\DRIVERS\AMDKMPFD.SYS
C:\WINDOWS\SYSTEM32\DRIVERS\APPID.SYS
C:\WINDOWS\SYSTEM32\DRIVERS\KSECCD.SYS
C:\WINDOWS\SYSTEM32\DRIVERS\FLTMGR.SYS
</details>

图 5-57 预取碎片整理布局文件

## 5.12.3 放置策略

当线程收到页面错误时，内存管理器必须决定要将虚拟页面放在物理内存的什么位置。系统会通过名为放置策略的一系列规则来确定最佳位置。Windows 在选择页面帧时，为了将不必要的缓存抖动（thrashing）降至最低，会充分考虑 CPU 内存缓存的大小。

如果出现页面错误时物理内存已满，Windows 会使用一条置换策略（replacement policy）来决定必须将哪些虚拟页面从内存中移出，以便为新页面留出位置。常见的置换策略包括最近最少用到（Least Recently Used, LRU）策略以及先进先出（First in, First out, FIFO）策略。LRU 算法（也叫时钟算法，在大部分版本的 UNIX 中均有实现）要求虚拟内存系统记录内存中每个页面的使用时间。当需要新页面帧时，未被使用时间最长的页面将从工作集中移除。FIFO 算法则更简单一些，它不考虑使用频率，直接移除物理内存中存在时间最长的页面。

置换策略还可以进一步分为全局的或局部的。全局置换策略可以用任何页面帧满足页面错误，无论该页面帧是否被其他进程所拥有。例如，使用 FIFO 算法的全局置换策略可以找到在内存中存在时间最久的页面，将其移除以满足页面错误的需求。局部置换策略则只能在产生了该页面错误的进程所拥有的页面中寻找并移除最老的页面。不过要注意，全局置换策略使得进程更容易受到其他进程行为的影响。例如，一个行为不当的应用程序可能导致在所有进程中产生大量换页操作，进而影响到整个操作系统。

Windows 实现了一种局部和全局置换策略相结合的模式。当一个工作集达到自己的限制并/或因为物理内存需求而必须进行修剪时，内存管理器会从其工作集中不断移除页面，直到确定已经有足够的空闲页面。

## 5.12.4 工作集管理

每个进程启动时都有一个默认的工作集最小值（50 个页面）和工作集最大值（345 个页面）。虽然效果有限，但我们可以使用 Windows 的 SetProcessWorkingSetSize 函数更改工作集的这些限制，前提是具备增加调度优先级的特权（SeIncreaseBasePriorityPrivilege）。然而，除非为进程配置使用硬性工作集限制，否则这些限制会被忽略。也就是说，如果换页频繁并且有足够的内存，内存管理器会允许进程工作集增长到超出最大值的限制。（反之，如果未进行换页操作，并且系统中物理内存非常紧缺，内存管理器会将进程收缩至低于工作集最小值的限制。）我们可以使用 SetProcessWorkingSetSizeEx 函数并配合 QUOTA\_LIMITS\_HARDWS\_MAX\_ENABLE 标志为工作集设置硬性限制，但一般来说，让系统自行管理工作集是一种更适当的做法。

在 32 位系统中，工作集的最大值不能超过系统初始化时在系统范围内计算而来的最大值，该数值存储在内核变量 MiMaximumWorkingSet 中。在 x64 系统中，由于虚拟地址空间足够巨大，物理内存远远不会超过上限。工作集的最大值上限见表 5-16。

表 5-16 工作集的最大值上限

| Windows 版本 | 工作集最大值 |
| --- | --- |
| x86、ARM | 2GB—64KB (0x7FFF0000) |
| 使用 increaseuserva 选项引导的 x86 版本 Windows | 2GB—64KB + 用户虚拟地址增量 |
| x64 (Windows 8、Server 2012) | 8192GB (8TB) |
| x64 (Windows 8.1、10、Server 2012 R2、2016) | 128TB |

如果发生页面错误，就会检查该进程的工作集限制以及系统中空闲内存的数量。如果条件允许，内存管理器会允许进程增大至自己工作集的最大值（如果进程工作集无硬性限制并且有足够的空闲页面可供使用，还可增大至超出最大值）。但是，如果内存紧张，Windows会在发生页面错误后置换工作集中的页面，而非添加新页面。

Windows 会将已修改页面写入磁盘，使得始终有内存可供使用。但如果已修改页面的产生速率非常高，则需要有更多内存才能满足内存需求。因此当物理内存不足时，工作集管理器这个运行在平衡集系统线程（见 5.12.5 节）上下文中的例程会自发进行工作集的修剪操作，借此增加系统可用的空闲内存数量。我们也可以使用前文提到的 SetProcessWorkingSetSizeEx 这个 Windows 函数为自己的进程发起工作集修剪操作（例如在进程初始化之后执行）。

工作集管理器会检查可用内存数量，并确定是否有哪个工作集需要进行修剪。如果有足够多的内存，工作集管理器会计算在需要时可以将多少页面从工作集中移除。如果需要进行修剪，则会检查已经超过最小值设置的工作集。工作集管理器还会动态调整检查工作集的速率，并将适合进行修剪的进程以最优化的顺序安排到一个列表中。例如，包含大量最近未访问过页面的进程会被优先检查，空闲时间长的大进程会先于频繁运行的小进程被检查，运行前台应用程序的进程会被放到最后检查。

工作集管理器找到页面用量超出最小值的进程，便会进一步确定可从其工作集中移除，进而可被其他进程使用的页面。如果移除之后空闲内存依然不足，工作集管理器会继续从进程的工作集中移除页面，直到系统中空闲页面的数量达到最小值。

工作集管理器会试图移除最近未被访问过的页面，为此需要检查硬件 PTE 的 Accessed 位，借此判断某个页面是否被访问过。如果该位被清除，意味着对应的页面已经老化。随后相应的计数器会递增，意味着自从上一次工作集修剪扫描后，该页面一直未被引用过。再通过页面的“年龄”确定适合从工作集中移除的页面。

如果硬件 PTE 的 Accessed 位已经设置，工作集管理器会清除这个位，并继续检查工作集中的后续页面。通过这样的方式，如果工作集管理器下一次检查该页面时发现 Accessed 位已经被清除，便会由此知道该页面自上一次检查之后未被访问过。这种对工作集列表中可移除页面进行的扫描工作将持续进行，直到所需数量的页面已经被移除，或扫描工作回到起点为止。下一次修剪工作集时，扫描工作会从上一次停止的位置继续进行下去。

## 实验:查看进程工作集的大小

我们可以使用性能监视器查看表 5-17 中列出的性能计数器，借此检查进程工作集的大小。很多其他进程查看器工具（如任务管理器和 Process Explorer）也可以显示进程工作集的大小。

表 5-17 性能计数器

| 性能计数器 | 描述 |
| --- | --- |
| Process: Working Set | 代表所选进程工作集当前大小的字节数 |
| Process: Working Set Peak | 可跟踪所选进程工作集大小字节数的峰值 |
| Process: Page Faults/Sec | 代表所选进程每秒产生的页面错误次数 |

我们也可以在性能监视器的实例框中选择\_Total 进程, 借此查看所有进程工作集的整体情况。这并不是真实存在的进程, 而是代表系统中当前运行的所有进程。不过这里看到的总数信息会大于物理内存的实际数量, 这是因为每个进程工作集的大小都包含了进程与其他进程共享的页面。因此如果两个或更多进程共享同一个页面, 每个进程的工作集都会将该页面统计一次。

## 实验:工作集和虚拟大小

前文介绍过使用 TestLimit 工具创建两个进程:一个进程包含大量内存（但仅仅是保留内存），一个进程使用私有提交内存。随后我们用 Process Explorer 分析了两者之间的差异。接下来我们将创建第三个 TestLimit 进程，这个进程不仅提交了内存，还访问了这些内存，从而导致这些内存进入自己的工作集中。请执行如下操作。

(1) 新建一个 TestLimit 进程。

```batch
C:\Users\pavely>testlimit -d 1 -c 800
```

```txt
Testlimit v5.24 - test Windows limits
```

```txt
Copyright (C) 2012-2015 Mark Russinovich
```

```txt
Sysinternals -
```

```txt
Process ID: 13008
```

```txt
Leaking private bytes with touch 1 MB at a time...
```

```txt
Leaked 800 MB of private memory (800 MB total leaked). Lasterror: 0
```

```txt
The operation completed successfully.
```

(2) 打开 Process Explorer。
(3) 打开 View 菜单，选择 Select Columns，选择 Process Memory 选项卡。
（4）启用 Private Bytes、Virtual Size、Working Set Size、WS Shareable Bytes 和 WS Private Bytes 计数器。
(5) 找到 TestLimit 的 3 个实例, 如图 5-58 所示。

![](images/page_362_image_18.webp)

<details>
<summary>text_image</summary>

Process Explorer - Sysinternula.exe / Find Handle Users Help
File Options View Process Find Handle Users Help
Process PID CPU Private Bytes Virtual Size Working Set WS Private WS Shareable Der
SystemSettings.exe 12029 Suspended 17,288 K 2,147,827,564 K 33,532 K 570 K 3,956 K Test
SystemSettingsBroker.exe 20E36 4,156 K 2,147,599,552 K 17,136 K 1,448 K 15,688 K Syst
taskhost.exe 2036 12,404 K 2,147,870,484 K 16,988 K 4,748 K 12,240 K Host
Testingcode.exe 2112 0.08 21,716 K 2,147,683,040 K 25,596 K 8,632 K 17,064 K Test
Testlimit.exe 25264 1,096 K 892,740 K 5,544 K 780 K 4,764 K Test
Testlimit.exe 19552 821,884 K 892,740 K 5,528 K 784 K 4,744 K Test
Testlimit.exe 13008 821,888 K 892,740 K 824,720 K 819,984 K 4,736 K Test
UevWindows.exe 14692 Suspension 53,661K 838,724K 2,976K 799K 20,418K
UcMapi.exe 13556 <0.01 25,192 K 347,316 K 24,776 K 4,940 K 19,836 K Skys
UevAppMonitor.exe 12716 <0.01 104,836 K 872,720 K 22,244 K 15,844 K 6,400 K
vmcompute.exe <
</details>

图 5-58 TestLimit 的 3 个实例

新建的 TestLimit 进程是上图中显示的第三个进程，其 PID 为 13008。这是 3 个进程中唯一实际引用了已分配内存的进程，因此它也是唯一工作集可以反映测试中所分配内存大小的进程。

但是注意, 上述结果只有在具备足够物理内存, 进而可以让进程增长至如此大小的系统中才可以实现。尽管在测试所用的系统中, 也并非所有的私有字节数 (821888K) 都能位于工作集的 WS Private 部分中。少量私有页面可能已经由于置换而从进程工作集中换出, 或者尚未被换入。

## 实验:在调试器中查看工作集列表

我们可以使用内核模式调试器的!wsle 命令查看工作集中的每个项。下列范例显示了（32 位系统中）WinDbg 输出的工作集列表（有截断）。

```txt
lkd> !wsle 7
```

```txt
Working Set Instance @ c0802d50
```

```txt
Working Set Shared @ c0802e30
```

```txt
FirstFree      f7d FirstDynamic     6
LastEntry    203d NextSlot       6 LastInitialized   2063
NonDirect        0 HashTable         0 HashTableSize      0
```

```htaccess
Reading the WSLE data ....
```

```csv
Virtual Address          Age Locked ReferenceCount
c0603009         0       0       1
c0602009         0       0       1
c0601009         0       0       1
c0600009         0       0       1
c0802d59         6       0       1
c0604019         0       0       1
c0800409         2       0       1
c0006209         1       0       1
77290a05         5       0       1
7739aa05         5       0       1
c0014209         1       0       1
c0004209         1       0       1
72a37805         4       0       1
b50409         2       0       1
b52809         4       0       1
7731dc05         6       0       1
bbec09         6       0       1
bbfc09         6       0       1
6c801805         4       0       1
772a1405         2       0       1
944209         1       0       1
77316a05         5       0       1
773a4209         1       0       1
77317405         2       0       1
772d6605         3       0       1
a71409         2       0       1
c1d409         2       0       1
772d4a05         5       0       1
77342c05         6       0       1
6c80f605         3       0       1
77320405         2       0       1
77323205         1       0       1
77321405         2       0       1
7ffe0215         1       0       2
a5fc09         6       0       1
7735cc05         6       0       1
```

注意，工作集列表中的某些项实际上是页表页（地址大于0xC0000000的页面），有些项来自系统DLL（位于0x7nnnnnnn范围内的页面），一些项则来自Windbg.exe本身的代码。

## 5.12.5 平衡集管理器和交换器

工作集的扩展和修剪是在一个名为平衡集管理器（KeBalanceSetManager 函数）的系统线程上下文中进行的。平衡集管理器会在系统初始化过程中创建。虽然从技术上来说，平衡集管理器也是内核的一部分，但它需要调用内存管理器的工作集管理器（MmWorkingSetManager）执行工作集分析和调整工作。

平衡集管理器会等待两个不同的事件对象:一个事件会在某个被设置为每秒触发一次的周期性计时器过期后被设置为有信号状态；另一个是工作集管理器的内部事件，当不同点上的内存管理器判断需要对工作集进行调整时，会将该事件设置为有信号状态。举例来说，如果系统正在很频繁地遇到页面错误，或空闲列表太小，内存管理器会唤醒平衡集管理器，进而由后者调用工作集管理器开始修剪工作集。当内存足够多时，工作集管理器会允许产生页面错误的进程将出错页面换入内存，借此逐渐增大其工作集的大小。但工作集只会根据需求增长。

当平衡集管理器由于1秒计时器到期而被唤醒时，将执行下列操作。

（1）如果系统支持虚拟安全模式（Virtual Secure Mode，VSM）（Windows 10 和 Windows Server 2016 的新功能），将调用安全内核进行周期性的清理工作（VslSecureKernelPeriodicTick）。
（2）调用一个例程来调整 IRP 额度以优化 IRP 完成时将会用到的每颗处理器旁视列表用量（IoAdjustIrpCredits）。这样当某颗处理器面临繁重的 I/O 负载时将能获得更佳的可缩放性。（IRP 详见第 6 章。）
（3）检查旁视列表并调整其深度（如果必要的话）以改善访问速度，并减少内存池用量和降低内存池碎片化程度（ExAdjustLookasideDepth）。
（4）通过调用以调整 Windows 事件追踪（ETW）缓冲区池大小，以便更高效地使用 ETW 内存缓冲区（EtwAdjustTraceBuffers）（ETW 详见卷 2 第 8 章）。
（5）调用内存管理器的工作集管理器。工作集管理器有自己的内部计数器，借此调节何时修剪并确定修剪程度。
(6) 为作业强制应用执行时间（PsEnforceExecutionLimits）。
（7）如果平衡集管理器由于1秒计时器到期而被唤醒，并且每当这样的唤醒被累积到第八次时，便会向一个事件发送信号进而唤醒另一个名为交换器（swapper）的系统线程（KeSwapProcessOrStack）。该线程会试图将长时间未执行线程的内核栈换出。该交换器线程（运行于优先级23）会寻找已经处于等待状态15s的用户模式线程。如果找到这样的线程，交换器会将该线程的内核栈改为转换状态（将其页面移入已修改或待命列表），借此回收其物理内存。该操作的原则为:如果一个线程已经等待了足够长的时间，那么可能还将等待更久。当进程中最后一个线程的内核栈从内存中移除后，该进程就会标记为彻底换出。这也是空闲足够久的进程（如Wininit或Winlogon）的工作集大小可能为零的原因。

## 5.12.6 系统工作集

正如进程可以通过进程工作集管理进程地址空间中可换页的部分，系统地址空间中可换页的代码和数据也可以通过如下3个全局工作集加以管理，这3个全局工作集统称为系统工作集。

（1）系统缓存工作集。包含驻留在系统缓存中的页面。
(2) 换页池工作集。包含驻留在换页池中的页面。

（3）系统 PTE 工作集。包含来自下列对象的可换页代码与数据:已加载驱动程序和内核映像，已映射至系统空间的内存节页面。

表 5-18 列出了这 3 个系统工作集的存储位置。

表 5-18 系统工作集

| 系统工作集类型 | 存储位置(Windows 8.x、Windows Server 2012/2012R2) | 存储位置(Windows 10、Windows Server 2016) |
| --- | --- | --- |
| 系统缓存 | MmSystemCacheWs | MiState.SystemVa.SystemWs[0] |
| 换页池 | MmPagedPoolWs | MiState.SystemVa.SystemWs[2] |
| 系统 PTE | MmSystemPtesWs | MiState.SystemVa.SystemWs[1] |

我们可以使用表 5-19 列出的性能计数器或系统变量查看这些工作集及其组成部分的大小。（注意，性能计数器的值以字节数为单位，而系统变量则以页面数来计量。）

表 5-19 与系统工作集有关的性能计数器

| 性能计数器(以字节数为单位) | 系统变量(以页面数为单位) | 描述 |
| --- | --- | --- |
| Memory: Cache BytesMemory: System Cache Resident Bytes | WorkingSetSize 成员 | 文件系统缓存消耗的物理内存数 |
| Memory: Cache Bytes Peak | PeakWorkingSetSize 成员(Windows 10 和 Windows Server 2016)Peak 成员(Windows 8.x 和 Windows Server 2012/2012 R2) | 系统工作集的峰值大小 |
| Memory: System Driver Resident Bytes | SystemPageCounts.SystemDriverPage(全局,Windows 10 和 Windows Server 2016)MmSystemDriverPage(全局,Windows 8.x 和 Windows Server 2012/2012 R2) | 可换页设备驱动程序代码消耗的物理内存数 |
| Memory: Pool Paged Resident Bytes | WorkingSetSize 成员 | 换页池消耗的物理内存数 |

我们还可以通过 Memory: Cache Faults/Sec 这个性能计数器查看系统缓存工作集的换页活动。该计数器代表了系统缓存工作集中（软性和硬性）页面错误的数量。该计数器的值位于系统缓存工作集结构的 PageFaultCount 成员中。

## 5.12.7 内存通知事件

当物理内存、换页池、非换页池以及提交用量很少或很多时，Windows 为用户模式进程和内核模式驱动程序提供了一种方法，向它们通知这些情况。这些信息可用于在必要时确定内存用量。举例来说，如果可用内存很少，应用程序即可减小内存消耗。如果可用换页池很大，驱动程序即可分配更多内存。最后，内存管理器也提供了一种事件，可在检测到页面损坏时发出通知。

用户模式进程只有在内存少或多的时候收到通知。应用程序可以调用 CreateMemoryResourceNotification 函数来指定自己期望接收到内存多或内存少的通知，借此获得的句柄可提供给任何等待函数。当内存少（或多）时，等待结束进而通知线程所等待的条件已经满足。或者可以随时使用 QueryMemoryResourceNotification 查询系统内存状况，而无须阻塞调用方线程。

另一方面，驱动程序可以使用内存管理器在\KernelObjects 对象管理器目录下建立的特定事件名称来接收通知。这是因为这种通知是由内存管理器将自己定义的全局命名事件对象（见表 5-20）设置为有信号状态而实现的。在检测到特定内存状况后，相应事件会被设置为有信号状态，进而唤醒等待线程。

表 5-20 内存管理器的通知事件

| 事件名称 | 描述 |
| --- | --- |
| HighCommitCondition | 如果提交用量接近最大提交限制,即内存用量非常大,物理内存或页面文件中可用空间极为有限,且操作系统无法增加页面文件的大小,将设置该事件 |
| HighMemoryCondition | 当空闲物理内存数量超过预设值时将设置该事件 |
| HighNonPagedPoolCondition | 当非换页池用量超过预设值时将设置该事件 |
| HighPagedPoolCondition | 当换页池用量超过预设值时将设置该事件 |
| LowCommitCondition | 当提交用量相对当前提交限制较低,即内存用量低,且物理内存或页面文件中存在大量可用空间时,将设置该事件 |
| LowMemoryCondition | 当物理内存空闲数量低于预设值时将设置该事件 |
| LowNonPagedPoolCondition | 当非换页池空闲数量低于预设值时将设置该事件 |
| LowPagedPoolCondition | 当换页池空闲数量低于预设值时将设置该事件 |
| MaximumCommitCondition | 如果提交用量接近最大提交限制,即内存用量非常大,物理内存或页面文件中可用空间极为有限,且操作系统无法增加页面文件的大小或数量时,将设置该事件 |
| MemoryErrors | 代表检测到的坏页面(未成功清零的零页面)数量 |

![](images/page_366_image_5.webp)

注意 我们可以在注册表 HKLM\SYSTEM\CurrentControlSet\Control\SessionManager\Memory Management 键下添加 LowMemoryThreshold 或 HighMemoryThreshold 这两个 DWORD 注册表值，借此更改大内存和小内存的值。此处需要以兆字节为单位指定大小阈值的数值。也可以配置系统在检测到坏页面时直接崩溃，而不再发送内存错误事件，为此需要将上述注册表键下 PageValidationAction 这个 DWORD 注册表值的数值设置为 “1”。

## 实验:查看内存资源通知事件

若要查看内存资源通知事件，可运行 Sysinternals 提供的 WinObj 工具，并单击 KernelObjects 文件夹。随后即可在右侧窗格中看到大内存和小内存条件事件，如图 5-59 所示。

![](images/page_366_image_9.webp)

<details>
<summary>text_image</summary>

WinOn SystemInfo
File View Help
ArcName
BaseNamedObjects
Callback
Device
Driver
FileSystem
GLOBAL??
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
BcdSyncMutant
CritSecOutOfMemoryEvent
HighCommitCondition
HighMemoryCondition
HighNonPagedPoolCondition
HighPagedPoolCondition
LowCommitCondition
LowMemoryCondition
LowNcnPagedPoolCondition
LowPagedPoolCondition
MaximumCommitCondition
MemoryErrors
MemoryPartition0
PhysicalMemoryChange
PrefetchTracesReady
Session0
Session1
SuperfetchParametersChanged
SuperfetchScenarioNotify
SystemErrorPortReady
Type
Mutant
KeyedEvent
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
Event
</details>

图 5-59 大内存和小内存条件事件

双击上述任何一条事件，即可看到对相应对象产生了多少句柄或引用。如果想要了解系统中是否有任何进程请求了内存资源通知，可以搜索句柄表，查找对 LowMemoryCondition 或 HighMemoryCondition 的引用。为此需要使用 Process Explorer 的 Find 菜单（选择 Find Handle or DLL）或使用 WinDbg（有关句柄表的介绍参见卷 2 第 8 章）。

## 5.13 页帧编号数据库

前文的几节重点介绍了 Windows 进程的虚拟视图:页表、PTE 和 VAD。本章下文将介绍 Windows 管理物理内存的方式，首先将介绍 Windows 如何跟踪物理内存。工作集描述了由进程或系统所拥有的内存中驻留的页面，而页帧编号（Page Frame Number，PFN）数据库描述了物理内存中每个页面的状态。物理页面的状态见表 5-21。

表 5-21 物理页面的状态

| 状态 | 描述 |
| --- | --- |
| 活动(也叫作有效) | 页面是(进程、会话或系统)工作集的一部分,或不位于任何工作集中(例如非换页内核页面)并且通常有一个有效的PTE指向该页面 |
| 转换 | 一种临时状态,适用于不归任何工作集所拥有,也不位于任何换页列表中的页面。如果与页面有关的I/O正在进行中,那么该页面会处于此状态。PTE在进行过相应的编码后,即可正确识别并处理冲突的页面错误(此处“转换”这个词与介绍无效PTE时所用的“转换”这个词含义不同。无效的转换PTE适用于位于待命或已修改列表中的页面。) |
| 待命 | 这种页面原本属于某个工作集,但被移除了,或在预取/聚簇时被直接放入待命列表。这种页面自上一次写入磁盘后未被修改过。PTE依然引用了物理页面,但页面被标记为无效并且正在被转换 |
| 已修改 | 这种页面原本属于某个工作集,但被移除了。然而页面之前在使用过程中已经被修改,并且当前内容尚未写入磁盘或远程存储。PTE依然引用了物理页面,但页面被标记为无效并且正在被转换。在物理页面可被重新使用前,必须将其内容写入后备存储 |
| 已修改不写出 | 与上述“已修改”状态类似,但标记为此状态的页面会导致内存管理器的已修改页面写出器不将其写出到磁盘。缓存管理器在收到文件系统驱动程序的请求后,会为页面设置为这个状态。例如,NTFS会为包含文件系统元数据的页面设置该状态,借此确保事务日志项所保护的页面写入磁盘之前将日志项刷新到磁盘(NTFS事务日志详见卷2第13章) |
| 空闲 | 页面为空闲,但其中包含未指定的脏数据。出于安全方面的考虑,此类页面在没有用零进行初始化的情况下,无法作为用户页面提供给用户进程,但也可以用新数据(例如来自文件的数据)复写后提供给用户进程使用 |
| 零化 | 页面为空闲,并已被零页面线程初始化为零,或已经确认其中只包含零 |
| Rom | 代表只读内存的页面 |
| 坏的 | 页面生成了校验错误或其他硬件错误,因而无法使用(或作为飞地的一部分来使用) |

PFN 数据库由一种结构数组构成，这些结构代表了系统内存的每个物理页面。PFN 数据库及其与页表的关系如图 5-60 所示。可以看到，有效的 PTE 通常会指向 PFN 数据库中的项（PFN 索引会指向物理内存页面），PFN 数据库项（非原型 PFN）则会重新指向使用这些项的页表（如果它正被页表使用的话）。而原型 PFN 会指向原型 PTE。

表 5-20 列出的页面状态中，有 6 种会按照链表来组织，这样内存管理器即可快速定位特定类型（活动/有效页面、转换页面、未包含在任何系统范围页面列表的过载“坏”页面）的页面。此外待命状态实际上也关联到 8 个按照优先级排序的列表。（本节下文将介绍页面优先级。）图 5-61 展示了这些项相互链接的方式。

![](images/page_368_image_2.webp)

图 5-60 页表和 PFN 数据库

图 5-61 PFN 数据库中的页面列表

下一节介绍如何使用这些链表满足页面错误，以及页面如何在各种列表之间移动。

## 实验:查看 PFN 数据库

我们可以使用 Windows Internals 图书网站提供的 MemInfo 工具并配合使用-s 标志转储各种换页列表的大小。该工具的输出结果如下。

```batch
C:\Tools>MemInfo.exe -s
MemInfo v3.00 -Show PFN database information
Copyright (C) 2007-2016 Alex Ionescu
```

```txt
Initializing PFN Database... Done
```

```txt
PFN Database List Statistics
    Zeroed:     4867 (   19468 kb)
    Free:      3076 (   12304 kb)
    Standby: 4669104 (18676416 kb)
    Modified:      7845 (   31380 kb)
    ModifiedNoWrite:      117 (   468 kb)
    Active/Valid: 3677990 (14711960 kb)
    Transition:       5 (       20 kb)
```

```txt
Bad:         0 (      0 kb)
Unknown:     1277 (   5108 kb)
 TOTAL: 8364281 (33457124 kb)
```

借助内核模式调试器的!memusage 命令也可以获得类似信息, 不过该工具的执行耗时比较长。

## 5.13.1 页面列表的转换

页帧转换的状态示意如图 5-62 所示。为简化起见，图中未显示已修改不写出、坏的以及 ROM 列表。

![](images/page_369_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["工程集重放置"] --> B["已修改页面列表"]
  C["工作集重放置"] --> B
  D["进程退出时的私有字节"] --> E["空闲页面列表"]
  F["磁盘读取或内核分配的页面"] --> G["待命页面列表"]
  H["页面软错误"] -.-> B
  I["零页面线程"] --> E
  J["零页面列表"] --> E
  K["要求零页面错误"] --> L["进程工作集"]
  M["已修改页面写出器"] --> L
  N["进度工作集"] --> L
```
</details>

图 5-62 页帧转换的状态示意

页帧将按照下列方式在页面列表中移动。

（1）当内存管理器需要初始化为零的页面来满足要求零的页面错误（引用一个定义为全零的页面，或从未被访问过的用户模式私有提交页面）时，首先会试图从零页面列表获取一个这样的页面。如果该列表为空，会从空闲页面列表获取一个页面并为其填充零。如果空闲列表也为空，则会从待命列表中获取页面并填充零。

需要初始化为零的页面，原因之一在于要满足某些安全标准，例如通用标准（Common Criteria，CC）的要求。大部分 CC 标准要求为用户模式进程提供初始化后的页帧，以避免进程读取到上一个进程的内存内容。因此内存管理器会为用户模式进程提供零化的页帧，除非页面是从后备存储读取的。在这种情况下，内存管理器会倾向于使用非零化页帧，并用来自磁盘或远程存储的数据对其进行初始化。零页面列表由零页面线程（System 进程中的线程 0）这个系统线程所生成的空闲列表填充。零页面线程会在门对象上等待信号进而开始工作。当空闲列表包含 8 个或更多页面时，这个门对象便会发出信号。然而零页面线程只有在至少一颗处理器未运行其他线程时才会开始运行，这是因为零页面线程运行于优先级 0，而用户线程最低只能设置为 1。

![](images/page_370_image_3.webp)

注意 如果因为驱动程序调用 MmAllocatePagesForMdl(Ex)，或者 Windows 应用程序调用 AllocateUserPhysicalPages 或 AllocateUserPhysicalPagesNuma，或者应用程序分配了大页面而要分配零化内存的物理页面，内存管理器会使用一个更高性能的函数 MiZeroInParallel 来零化所需内存，进而映射出比零页面线程更大的区域，而零页面线程一次只能零化一个页面。此外在多处理器系统中，内存管理器会创建额外的系统线程，借此并行进行零化（在 NUMA 平台上则会以一种围绕 NUMA 进行优化的方式来进行）。

(2) 当内存管理器不需要零初始化的页面时, 首先会在空闲列表中寻找。如果该列表为空, 则会在零化列表中寻找。如果零化列表为空, 则会在待命列表中寻找。内存管理器使用来自待命列表的页帧之前, 必须首先回溯 (backtrack) 并移除无效 PTE (或原型 PTE) 中指向该页帧的引用。因为 PFN 数据库中的项包含了指向上一个使用者的页表页的指针 (对于共享的页面, 则包含指向原型 PTE 页的指针), 所以内存管理器可以快速找到 PTE 并酌情进行修改。
（3）假设需要引用一个新页面但工作集已满，或内存管理器修剪了工作集，从而导致进程必须从自己的工作集中放弃一个页面。此时，如果页面是干净的（未被修改过），该页面会进入待命列表；如果页面在驻留于工作集的过程中被修改过，则会进入已修改列表。
（4）当进程退出时，所有私有页面会进入空闲列表。并且当由页面文件支撑的内存节的最后一个引用被关闭后，该内存节将不具备剩下的映射视图，这些页面也会进入空闲列表。

## 实验:空闲列表和零页面列表

我们可以使用 Process Explorer 的 System Information 窗口观察进程退出时私有页面的释放过程。首先需要创建一个在工作集中包含多个私有页面的进程。类似之前的实验，可以通过 TestLimit 工具做到这一点。

```batch
C:\Tools\Sysinternals>Testlimit.exe -d 1 -c 1500

Testlimit v5.24 - test Windows limits
Copyright (C) 2012-2015 Mark Russinovich
Sysinternals - ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ________________ ____
```

其中-d 选项会让 TestLimit 不仅分配私有提交内存，而且 “碰触”（也就是访问）这些内存。这会导致将物理内存分配给该进程并产生真正的私有提交虚拟内存。如果系统中有足够多的可用物理内存，那么该进程的 1500MB 内存将全部位于物理内存中。随后该进程会开始等待，直到我们将其退出或终止（例如在命令行窗口中按快捷键 Ctrl+C）。

随后请执行如下操作。

(1) 打开 Process Explorer。
(2) 打开 View 菜单，选择 System Information，选择 Memory 选项卡。

(3) 观察 Free 列表和 Zeroed 列表的大小。
(4) 终止或退出 TestLimit 进程。

随后可以看到空闲页面列表的大小可能会短暂地增长。说“可能会”是因为，只有在空闲列表包含8个页面时，零页面线程才会被唤醒，而该线程的操作速度很快。Process Explorer所显示的内容刷新频率仅为每秒一次，很可能在恰巧“捕获到”这种状态之前，大部分页面已经被零化并放入零页面列表中了。如果可以看到空闲列表大小的短暂增长，那么也会看到其大小很快跌至0，而零页面列表的大小也会有相应的增长。即使没看到空闲列表大小的增长，此时依然可以看到零页面列表大小的增长。

## 实验:已修改页面列表和待命页面列表

我们可以通过 Sysinternals 提供的 VMMap 和 RAMMap 工具，或使用实时内核模式调试器观察页面从进程工作集到已修改列表，再到待命页面列表的移动过程。请执行如下操作。

(1) 打开 RAMMap 并观察系统静置时的状态。图 5-63 所示的内容来自一个有 3GB 物理内存的 x86 系统，其中的每个列代表图 5-62 所示的不同页面状态（为了方便查看，一些与此讨论无太大关系的列已经被缩窄）。

![](images/page_371_image_9.webp)

<details>
<summary>text_image</summary>

Use Counts Processes Priority Summary Physical Pages Physical Ranges File Summary File Details
Usage Total Active Standby Modified Zeroed Free
Process Private 448,284 K 404,448 K 13,412 K 30,424 K
Mapped File 1,631,144 K 97,088 K 1,533,328 K 728 K
Shareable 48,876 K 32,840 K 1,044 K 14,992 K
Page Table 23,060 K 23,060 K
Paged Pool 145,792 K 144,860 K 848 K 84 K
Nonpaged Pool 66,108 K 66,096 K
System PTE 27,964 K 27,964 K
Session Private 12,416 K 12,416 K
Metafile 297,956 K 9,816 K 288,036 K 104 K
AWE
Driver Locked 988 K 988 K
Kernel Stack 10,912 K 10,672 K 240 K
Unused 431,768 K 8,016 K 5,064 K 418,688 K
Large Page
Total 3,145,268 K 838,264 K 1,836,668 K 46,572 K 5,064 K 418,688 K
</details>

图5-63 打开RAMMap并观察系统静置时的状态

(2)系统大约有420MB的空闲物理内存(空闲和零页面列表的总和)。大约有580MB的内存位于待命列表(因此也属于“可用”的部分,但很可能包含最近从进程中移出的数据或正被SuperFetch使用)。大约有830MB的内存为“活动的”,通过有效的页表项直接映射至虚拟地址。
(3) 每一行可以按照用途或来源（进程私有、映射文件等）进一步划分为不同页面状态。例如目前在活跃的 830MB 内存中，约有 400MB 的内存来自进程的私有分配。

(4) 随后像上一个实验那样, 使用 TestLimit 工具创建一个在自己工作集中包含大量页面的进程。再次提醒, 我们可以使用-d 选项让 TestLimit 对每个页面进行写操作,但这次不需要设置任何限制, 因此将创建尽可能多的私有已修改页面。

```txt
C:\Tools\Sysinternals>Testlimit.exe -d

Testlimit v5.24 - test Windows limits
Copyright (C) 2012-2015 Mark Russinovich
Sysinternals - ________________ ________________
Process ID: 7548

Leaking private bytes with touch (MB)...
Leaked 1975 MB of private memory (1975 MB total leaked). Lasterror: 8
```

(5) 至此, TestLimit 创建了 1975 个页面, 每个页面 1MB 的内存分配。在 RAMMap 中, 使用 File | Refresh 命令更新显示结果 (由于收集信息的开销过大, RAMMap 并不会持续刷新), 如图 5-64 所示。

![](images/page_372_image_5.webp)

<details>
<summary>text_image</summary>

RamMap - www.rammap.com
File  Empty  Help
Use Counts  Processes  Priority Summary  Physical Pages  Physical Ranges  File Summary  File Details
Usage	Total	Active	Standby	Modified	Zeroed	Free
Process Private	2,505,828 K	2,467,236 K	11,296 K	27,296 K
Mapped File	243,416 K	106,836 K	135,820 K	760 K
Shareable	46,348 K	41,256 K	48 K	5,044 K
Page Table	27,956 K	27,956 K
Paged Pool	73,536 K	73,380 K	60 K	96 K
Nonpaged Pool	66,120 K	66,108 K
System PTE	25,164 K	25,164 K
Session Private	18,828 K	18,828 K
Metafile	26,668 K	8,408 K	18,160 K	100 K
AWE
Driver Locked	988 K	988 K
Kernel Stack	10,024 K	10,024 K
Unused	100,392 K	17,244 K
Large Page
Total	3,145.268 K	2,863,428 K	165,384 K	33,296 K	38,856 K	44,292 K
</details>

图 5-64 更新显示结果

(6) 可以看到, 现在有超过 2.8GB 的内存为活跃的, 其中约 2.4GB 显示在 Process Private 行中。这些均为 TestLimit 进程分配和访问内存所导致的。还应注意, Standby、Zeroed 和 Free 列表现在已经变小了很多。分配给 TestLimit 的大部分物理内存都来自这些列表。
(7) 随后在 RAMMap 中检查进程的物理页面分配情况。打开 Physical Pages 选项卡, 将底部的筛选器设置为 Process 列, 并使用 Testlimit.exe 作为要筛选的值, 随后即可显示该进程的工作集所包含的全部物理页面, 如图 5-65 所示。
(8) 我们希望从中找出 TestLimit 的-d 选项分配的虚拟地址所对应的物理页面。RAMMap 并不能显示所分配的哪些虚拟内存是与 RAMMap 的 VirtualAlloc 调用相关的, 但我们可以通过 VMMap 工具获得一定的提示。针对同一个进程运行 VMMap, 可以看到图 5-66 所示的结果。

![](images/page_373_image_2.webp)

<details>
<summary>text_image</summary>

Use Counts Processes Priority Summary Physical Pages Physical Ranges File Summary File Details
Physical Address List Use Priority Virtual Address Image
0x2D000 Active Process Private 5 0x14AE2000
0x9D000 Active Process Private 5 0x67E4H000
0x9E000 Active Process Private 5 0x7E3F6000
0x10F000 Active Process Private 5 0x55534000
0x181000 Active Process Private 5 0x5555F000
0x183000 Active Process Private 5 0x5555E000
0x191000 Active Process Private 5 0x37672000
0x192000 Active Process Private 5 0x2F3A4000
0x195000 Active Process Private 5 0x4AE25000
0x197000 Active Process Private 5 0x7J3B4000
0x181000 Active Process Private 5 0x57E6D000
0x184000 Active Process Private 5 0x57E71000
0x185000 Active Process Private 5 0x446D5000
0x186000 Active Process Private 5 0x6OCFCOOO
0x187000 Active Process Private 5 0x3CE6OOOO
0x188000 Active Process Private 5 0x58A43OOO
0x189000 Active Process Private 5 0x3767CQOO
0x188OOO Active Process Private 5 0x78139OOO
<  0x1838OOOO
Filter: Process is Testimit.exe (7548)
</details>

图 5-65 显示该进程的工作集所包含的全部物理页面

![](images/page_373_image_4.webp)

<details>
<summary>text_image</summary>

VMMap - SystemInfo
File Edit View Tools Options Help
Process: Testlimit.exe
PID: 7548
Committed:
2,071,696 K
Private Bytes:
2,027,204 K
Working Set:
2,031,284 K
Type Size Committed Private Total WS Private WS Shareable WS SI
Image 42.228 K 42.228 K 488 K 4.176 K 449 K 3.736 K
Mapped File 976 K 976 K 176 K 176 K
Shareable 15.400 K 1.712 K 220 K 220 K
Heap 1.248 K 232 K 168 K 172 K 168 K 4 K
Managed Heap
Stack 256 K 20 K 20 K 12 K 12 K
Private Data 2,024,528 K 2,022,428 K 2,022,428 K 2,022,428 K 4 K
Page Table 4.100 K 4.100 K 4.100 K 4.100 K 4.100 K
Unusable 1.700 K
Free 10.752 K
<
Address Type Size Committed Private Total WS Private ... Sharea... Share... Lock... Blocks ^
⊕ 00010000 Private Data 1,024 K 1,024 K 1,024 K 1,024 K 1,024 K
⊕ 00110000 Private Data 1,024 K 1,024 K 1,024 K 1,024 K 1,024 K
⊕ 00210000 Private Data 1,024 K 1,024 K 1,024 K 1,024 K 1,024 K
⊕ 00310000 Private Data 1,024 K 1,024 K 1,024 K 1,024 K 1,024 K
⊕ 00410000 Private Data . 1,024 K 1,024 K 1,024 K 1,024 K 1,024 K
⊕ 00510000 Private Data . 1,024 K 1,024 K 1,024 K 1,024 K 1,024 K
⊕ 00660000 Heap (Shareable) .64 K .64 K .4 K .4 K .4 K .4 K .4 K .3
⊕ 00670000 Heap (Private Data) .32 K .4 K .4 K .4 K .4 K .4 K .2
⊕ 00680000 Shareable .88 K .88 K .88 K .88 K .88 K .88 K .88
⊕ 006A0000 Thread Stack .256 K .256 K .256 K .256 K .256 K .256
⊕ 006E0000 Shareable .12 K .12 K .12 K .12 K .12 K .12 K .12
⊕ 006F0000 <
</details>

图 5-66 针对同一个进程运行 VMMap 的结果

(9) 在显示界面的底部, 可以发现数百个进程私有数据的分配, 每个分配的大小为 1MB, 提交量也为 1MB。这些数值与 TestLimit 所进行的分配在大小上匹配。上述截图中高亮选中了一个这样的分配。请注意该分配的起始虚拟地址为 0x310000。
(10) 随后重新切换至 RAMMap 的物理内存界面。调整列宽以便观察 Virtual Address 列的结果，单击该列的列头按照数值排序，并找到刚才记下的虚拟地址，如图 5-67 所示。

![](images/page_374_image_2.webp)

<details>
<summary>text_image</summary>

File Empty Help
Use Counts Processes Priority Summary Physical Pages Physical Ranges File Summary File Details
Physical Address List Use Priority Virtual Address Image
0x21232000 Active Process Private 5 0x20A000
0x21224000 Active Process Private 5 0x30B000
0x212EF000 Active Process Private 5 0x3C000
0x212E900 Active Process Private 5 0x3D000
0x212D000 Active Process Private 5 0x3E000
0x212D900 Active Process Private 5 0x3F000
0x2182D000 Active Process Private 5 0x311600
0x211D600 Active Process Private 5 0x312000
0x211D800 Active Process Private 5 0x313600
0x211D900 Active Process Private 5 0x314000
0x211DC000 Active Process Private 5 0x315900
0x211BC000 Active Process Private 5 0x316600
0x211A500 Active Process Private 5 0x317000
0x211A600 Active Process Private 5 0x318600
0x211F499 Active Process Private 5 0x319400
0x211F509 Active Process Private 5 0x31A400
0x211F709 Active Process Private 5 0x31B400
0x211F879 Active Process Private 5 0x31C400
Filter: Process TestLimit.exe (7546)
</details>

图 5-67 重新切换至 RAMMap 的物理内存界面

(11) 图 5-67 展示了起始地址为 0x310000 的虚拟页面目前正映射至物理地址 0x212D1000。TestLimit 的-d 选项会在每个分配的第一个字节写入程序自己的名称。我们可以在本地内核模式调试器中使用!dc 命令（显示指定物理地址上的字符串）观察到这一点。

```html
1kd> !dc 0x212d1000
#212d1000 74736554 696d694c 00000074 00000000 TestLimit......
#212d1010 00000000 00000000 00000000 00000000 ...........
...
```

(12) 如果操作速度不够快, 本实验可能会失败, 因为页面可能已经从工作集中移除。因此在本实验的最后, 我们将演示当进程工作集被减小, 并且页面被放入已修改列表, 随后进一步被放入待命页面列表时, 这些数据依然 (至少在短时间内) 保持不变。
（13）在 VMMap 中选中 TestLimit 进程，打开 View 菜单并选择 Empty Working Set 以将该进程的工作集减小至最小值。此时 VMMap 的显示结果如图 5-68 所示。

![](images/page_374_image_9.webp)

<details>
<summary>text_image</summary>

Process: Testlimit.exe
FID: 7548
Committed:
2,071,720 K
Private Brites:
2,027,204 K
Working Set:
4,332 K
Type Size Committed Private Total WS Private WS Shareable WS S
Total 2,092,440 K 2,071,720 K 2,027,204 K 4,332 K 4,208 K 124 K
Page 42,226 K 42,226 K 484 K 148 K 32 K 116 K
Mapped File 576 K 576 K
Shareable 15,400 K 1,722 K
Heap 1,248 K 232 K 158 K 72 K 63 K 4 K
Managed Heap 256 K 26 K 20 K
Stack
Page Table 4,104 K 4,104 K 4,104 K 4,104 K 4,104 K
Unusable 1,700 K
Free 10,752 K
<
Address Type Size Committed Private Total WS Private Shares Share Lock Blocks ^
55 00800000 Private Data 2,048 K 8 K 8 K 4 K 4 K 3
#6 016E0000 Private Data 1,024 K 1,024 K 1,024 K 1
#6 01F0000 Private Data 1,024 K 1,024 K 1,024 K 1
#6 02E0000 Private Data 1,024 K 1,024 K 1,024 K 1
#6 02F0000 Private Data 1,024 K 1,024 K 1,024 K 1
#6 03E0000 Private Data 1,024 K 1,024 K 1,024 K 1
#6 03F0000 Private Data 1,024 K 1,024 K 1,024 K 1
#6 04E0000 Private Data 1,024 K 1,024 K 1,024 K 1
#6 05E0000 Private Data 1,024 K 1,024 K 1,024 K 1
#6 06E0000 Private Data 1,024 K 1,024 K 1,024 K 1
#6 07E0000 Private Data 1,024 K 1,024 K 1,024 K 1
#6 08E0000 <
</details>

图 5-68 VMMap 的显示结果

(14) 注意, Working Set 条状图几乎为空。在窗口的中间区域可以看到, 该进程的工作集总大小仅为 4KB, 并且该工作集几乎完全位于页表中。随后切换至 RAMMap 并刷新显示内容。在 Use Counts 选项卡下可以看到, 活动页面数量已经大幅减少, 大量页面被放入已修改列表, 部分页面被放入待命列表, 如图 5-69 所示。

![](images/page_375_image_3.webp)

<details>
<summary>text_image</summary>

File Empty Help
Use Counts Processes Priority Summary Physical Pages Physical Ranges File Summary File Details
Usage Total Active Standby Modified Zeroed Free
Process Private 799,060 K 279,780 K 76,504 K 442,776 K
Mapped File 248,212 K 100,640 K 145,996 K 1,576 K
Shareable 54,044 K 53,992 K 32 K 20 K
Page Table 25,388 K 25,838 K
Paged Pool 62,606 K 62,424 K 184 K
Nonpaged Pool 73,024 K 73,012 K
System PTE 23,520 K 23,520 K
Session Private 15,764 K 15,764 K
Metafile 11,504 K 7,084 K 4,320 K 100 K
AWE
Driver Locked 988 K 988 K
Kernel Stack 6,484 K 6,484 K
Unused 1,824,172 K 9,976 K
Large Page
Total 3,145,268 K 659,552 K 227,036 K 444,472 K 825,776 K 988,420 K
</details>

图 5-69 更新后显示的内容

（15）在 RAMMap 的 Processes 选项卡下可以确认，TestLimit 进程的大部分页面都已经贡献给图 5-70 所示的列表。

![](images/page_375_image_6.webp)

<details>
<summary>flowchart</summary>

This image displays a data processing pipeline for a software named 'winlogon.exe', showing the sequential steps from input to output and filtering through various stages.
</details>

图 5-70 列表

## 5.13.2 页面优先级

就算是系统中的物理页面，也会由内存管理器分配一个页面优先级数值。页面优先级是一个介于0和7之间的数值，其主要用途在于确定从待命列表消耗页面的顺序。内存管理器会将待命列表拆分为8个子列表，每个子列表存储了特定优先级的页面。当内存管理器需要从待命列表获取页面时，会优先从最低优先级的列表开始获取。

系统中的每个线程和进程也会获得页面优先级。页面的优先级通常反映了最先导致该分配的线程的页面优先级。（如果该页面是共享的，则会体现为所有共享线程中页面优先

级最高的那个优先级。）线程会从所属进程继承其页面优先级。在预测到进程即将访问内存时，内存管理器会预先从磁盘读取页面，并为其使用低优先级。

默认情况下，进程的页面优先级值为 5，但用户模式函数 SetProcessInformation 和 SetThreadInformation 可以让应用程序更改进程和线程的页面优先级值。这些函数会调用原生的 NtSetInformationProcess 和 NtSetInformationThread 函数。我们也可以使用 Process Explorer 查看线程的内存优先级（每个页面优先级可通过 PFN 项查看，本章稍后的实验将会介绍）。Process Explorer 的 Threads 选项卡如图 5-71 所示，其中显示了 Winlogon 主线程的相关信息。虽然该线程本身的优先级为高，但其内存优先级依然为标准的 5。

![](images/page_376_image_6.webp)

<details>
<summary>text_image</summary>

Winlogum.exe 536 Properties
Image	Performance	Performance Graph	Disk and Network
GPU Graph	Threads	TCP/IP	Security	Environment	Strings
Count: 4
TID	CPU	Cycles Delta	Start Address
1208	ntdll.dll/TppWorkerThread
15700	ntdll.dll/TppWorkerThread
15740	ntdll.dll/TppWorkerThread
<	>
Thread ID:	572		Stack	Module
Start Time:	08:36:51	08-Sep-16
State:	Wait:UserRequest	Base Priority:	15
Kernel Time:	0:00:00..125	Dynamic Priority:	15
User Time:	0:00:00.000	I/O Priority:	Normal
Context Switches:	305	Memory Priority:	5
Cycles:	327,793,932	Ideal Processor:	6
Permissions	Kill	Suspend
OK	Cancel
</details>

图 5-71 Process Explorer 的 Threads 选项卡

只有从上层机制解读页面的相对优先级

时，内存优先级才能发挥出真正的影响力。这个上层机制就是 SuperFetch，会在本章末尾进行介绍。

## 实验:查看待命列表的优先级

我们可以在 Process Explorer 的 System Information 窗口中打开 Memory 选项卡，随后即可查看每个待命页面列表的大小，如图 5-72 所示。

![](images/page_376_image_12.webp)

<details>
<summary>text_image</summary>

System Information
Summary CPU Memory 1/D GPU
System Commit
1.3 GB
Physical Memory
1.4 GB
Commit Charge (K)
Current 1,362,892
Limit 3,669,556
Peak 1,368,572
Peak/Unit 37.30%
Current/Unit 37.14%
Physical Memory (K)
Total 3,145,268
Available 1,699,152
Cache WS 0
Kernel WS 0
Driver WS 15,620
Kernel Memory (K)
Paged WS 103,648
Paged Virtual 104,988
Paged Limit no symbols
Nonpaged 59,004
Nonpaged Limit 2,048
Paging
Page Fault Delta 15,119
Pages Read Delta 87
Paging File Write Delta 0
Mapped File Write Delta 0
Feging Lists (K)
Zeroed 1,390,928
Free 0
Modified 37,896
ModifiedNoWrite 0
Standby 306,224
Priority 0 8,764
Priority 1 47,704
Priority 2 68,968
Priority 3 0
Priority 4 99,144
Priority 5 83,644
Priority 6 0
Priority 7 0
PageFileModified 37,752
</details>

图 5-72 查看每个待命页面列表的大小

在本实验使用的刚刚启动的 x86 系统中，约有 9MB 的数据缓存在优先级 0，约有 47MB 的数据缓存在优先级 1，约有 68MB 的数据缓存在优先级 2。使用 Sysinternals 提供的 TestLimit 工具提交并访问尽可能多的内存后所发生的情况如图 5-73 所示。

```batch
C:\Tools\Sysinternals>Testlimit.exe -d
```

![](images/page_377_image_4.webp)

<details>
<summary>text_image</summary>

System Information
Summary CPU Memory 1/O GPU
System Commit
2.9 GB
Physical Memory
2.8 GB
Commit Charge (K)
Current 3,011,884 Paged WS 61,300 Paging Lists (K)
Limit 3,669,556 Paged Virtual 113,152 Free 90,740
Peak 3,012,268 Paged Limit no symbols Modified 412
Peak/Limit 82.09% Nonpaged 43,660 Modified/NoWrite 0
Current/Limit 82.08% Nonpaged Limit 2,048 Standby 317,430
Physical Memory (K)
Total 3,145,268 Paging Page Fault Delta 22,475 Priority 0 904
Available 408,220 Page Read Delta 479 Priority 1 4,136
Cache WS 0 Paging File Write Delta 13,213 Priority 2 24,584
Kernel WS 0 Mapped File Write Delta 0 Priority 3 0
Driver WS 8,460 PageFileModified 163,148
PageFileModified 54,360
PageFileModified 9,136
PageFileModified 61,212
PageFileModified 0
OK
</details>

图 5-73 用 Sysinternals 提供的 TestLimit 工具提交并访问尽可能多的内存后所发生的情况

注意，较低优先级的待命页面列表会被优先使用 [可由重用（repurposed）计数得知]，并且其数量已经相当小了，而较高优先级的列表依然包含了有价值的缓存数据。

## 5.13.3 已修改页面写出器和映射页面写出器

内存管理器使用两个系统线程将页面写出到磁盘，并（根据优先级）将这些页面重新移入待命列表。其中一个系统线程（MiModifiedPageWriter）负责将已修改页面写出到页面文件，另一个（MiMappedPageWriter）负责将已修改页面写出到映射文件。为避免死锁，这两个线程是必须有的。例如，如果页面文件的写操作导致了页面错误进而需要空闲页面，但此时没有可用的空闲页面，就需要通过已修改页面写出器创建更多空闲页面。让已修改页面写出器通过另一个系统线程执行映射文件的换页 I/O 操作，该线程就可以等待，而不会阻塞常规的页面文件 I/O。

这两个线程的优先级均为 18，初始化完成后，它们会等待不同的事件对象触发自己的操作。映射页面写出器可等待如下 18 种事件对象。

（1）通过信号让线程退出的退出事件（与此处的讨论无关）。
（2）映射写出器事件，存储在全局变量 MiSystemPartition.Modwriter.MappedPageWriterEvent（在 Windows 8.x 和 Windows Server 2012/2012 R2 中则为 MmMappedPageWriterEvent）中。该事件会在下列情况下发出信号。

页面列表操作（MiInsertPageInList）过程中，该例程会根据输入的参数向列表（待命、已修改等列表）中插入一个页面。如果已修改页面列表中以文件系统为目标的页面数量超过了16个，并且可用页面数量不足1024个，这个例程便会向该事

件发送信号。

试图获取空闲页面（MiObtainFreePages）时。
由内存管理器的工作集管理器（MmWorkingSetManager）触发。该工作集管理器会作为内核平衡集管理器的一部分，每秒运行一次。如果已修改页面列表中以文件系统为目标的页面数量超过800个，这个工作集管理器就会向该事件发送信号。

收到刷新所有已修改页面的请求（MmFlushAllPages）时。

收到刷新所有以文件系统为目标的已修改页面请求（MmFlushAllFilesystemPages）时。然而请注意，在大部分情况下，如果已修改页面列表中映射页面的数量小于写入簇的最大大小，即16个页面，则并不会将已修改的映射页面写入其后备存储文件。但MmFlushAllFilesystemPages或MmFlushAllPages并不进行该检查。

(3) 与 16 个映射页面列表相关的 16 个事件会组成一个数组, 存储在 MiSystemPartition.PageLists.MappedPageListHeadEvent (在 Windows 8.x 和 Windows Server 2012/2012 R2 中则为 MiMappedPageListHeadEvent) 中。每当映射页面变脏后, 便会根据其桶 (bucket) 号插入这 16 个映射页面列表中的某一个内, 这个桶号存储在 MiSystemPartition.WorkingSetControl->CurrentMappedPageBucket (在 Windows 8.x 和 Windows Server 2012/2012 R2 中则为 MiCurrentMappedPageBucket) 中。当系统认为映射页面已经足够老 [目前为 100s, 存储在同一个结构的 WriteGapCounter 变量中 (在 Windows 8.x 和 Windows Server 2012/2012 R2 中则存储在 MiWriteGapCounter 中), 每次工作集管理器运行时该值会递增] 之后, 工作集管理器会更新桶号。使用这些额外的事件是为了降低系统崩溃或供电失败导致数据丢失的可能性, 因为就算已修改列表未达到 800 个页面的阈值, 已修改的映射页面最终依然会被写出到磁盘上。

已修改页面写出器会等待两个事件: 第一个为 Exit 事件; 第二个事件存储在 MiSystemPartition.Modwriter.ModifiedPageWriterEvent(在 Windows 8.x 和 Windows Server 2012/2012 R2 中则会等待存储在 MmModifiedPageWriterGate 中的内核门) 中, 该事件会在下列情况下发出信号。

（1）收到了刷新所有页面的请求时。
（2）存储在 MiSystemPartition.Vp.AvailablePages（在 Windows 8.x 和 Windows Server 2012/2012 R2 中则为 MmAvailablePages）中的可用页面数量低于 128 时。
（3）零化页面和空闲页面列表的总大小低于 20000 个页面，并且以页面文件为目标的已修改页面数量大于下列两个数值中的较小值时:可用页面数的 1/16，或 64MB（16384 个页面）。
（4）当可用页面数量不足 15000，为了获得额外页面而对工作集进行修剪时。
（5）页面列表操作（MiInsertPageInList）过程中，如果已修改页面列表中以文件系统为目标的页面数量超过了16，并且可用页面数量不足1024时。

此外，在上述事件发出信号后，已修改页面写出器还会等待另外两个事件。一个事件用于代表需要重新扫描页面文件（例如可能已经创建了新页面文件），该事件存储在 MiSystemPartition.Modwriter.RescanPageFilesEvent（在 Windows 8.x 和 Windows Server 2012/2012 R2 中则为 MiRescanPageFilesEvent）中。另一个是页面文件头的内部事件 [MiSystemPartition.Modwriter.PagingFileHeader（在 Windows 8.x 和 Windows Server 2012/2012 R2 中则为 MmPagingFileHeader)]，可供系统在需要时请求以手动方式进行数据刷新。

在调用后，映射页面写出器会尝试着通过一个 I/O 请求将尽可能多的页面写出到磁盘。为此需要检查已修改页面列表中页面元素的 PFN 数据库中的原始 PTE 字段，借此定位在磁盘上处于连续位置的页面。创建出这样的列表后，页面会从已修改列表中移除，同时会发起一个 I/O 请求，当该 I/O 请求执行完成后，这些页面将被放置到根据其优先级所对应的待命列表的尾部。

正在进行写操作的进程所包含的页面也可以被其他线程引用。当出现这种情况时，PFN 项中代表物理页面的引用计数和共享计数都会递增，代表另一个进程正在使用该页面。当 I/O 操作完成后，已修改页面写出器会注意到共享计数不再为 0，因此不会将这样的页面放在待命列表中。

## 5.13.4 PFN的数据结构

虽然 PFN 数据库项是定长的，但根据页面状态的不同，它们依然可能处于不同状态。因此根据不同状态，每个字段可能有不同的含义。图 5-74 展示了处于不同状态时 PFN 项的格式。

![](images/page_379_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["工作集索引"] --> B["PTE地址|锁"]
  B --> C["共享计数"]
  C --> D["标志"]
  D --> E["类型"]
  E --> F["优先级"]
  E --> G["缓存属性"]
  G --> H["引用计数"]
  H --> I["原始PTE内容"]
  I --> J["PTE的PFN"]
  J --> K["标志"]
  K --> L["页面颜色"]
```
</details>

工作集中页面的PFN

![](images/page_379_image_8.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["正向链接"] --> B["PTE地址|锁"]
  B --> C["反向链接"]
  C --> D["标志"]
  D --> E["类型"]
  E --> F["优先级"]
  E --> G["缓存属性"]
  G --> H["引用计数"]
  H --> I["原始PTE内容"]
  I --> J["PTE的PFN"]
  J --> K["标志"]
  K --> L["页面颜色"]
```
</details>

待命或已修改列表中页面的PEN

![](images/page_379_image_10.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["内核栈所有者"] --> B["下一个栈PFN链接"]
  C["PTE地址|锁"] --> D["共享计数"]
  E["标志"] --> F["类型"]
  G["缓存属性"] --> H["引用计数"]
  I["原始PTE内容"] --> J["PTE的PFN"]
  K["标志"] --> L["页面颜色"]
```
</details>

属于内核栈的页面的PFN

![](images/page_379_image_12.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["事件地址"] --> B["PTE地址|锁"]
  B --> C["共享计数"]
  C --> D["标志"]
  D --> E["类型"]
  E --> F["优先级"]
  E --> G["缓存属性"]
  G --> H["引用计数"]
  H --> I["原始PTE内容"]
  I --> J["PTE的PFN"]
  J --> K["标志"]
  K --> L["页面颜色"]
```
</details>

正在处理I/O的页面的PFN

图 5-74 PFN 数据库项的状态（特定布局均为概念性的展示）

不同类型的 PFN 有部分字段是相同的，但有些字段仅适用于特定类型的 PFN。下列字段可用于多种类型的 PFN。

(1) PTE 地址。指向该页面的 PTE 的虚拟地址。此外，由于 PTE 地址总是以 4 字节边界对齐（64 位系统为 8 字节边界），最低的两位将用作一种锁定机制，以便实现对 PFN 项的序列化访问。
（2）引用计数。对该页面的引用数量。当页面首次被加入工作集，或者页面由于 I/O 操作而被（例如被设备驱动程序）锁定在内存中时，引用计数将会递增。当共享计数归零时，或者页面从内存中解锁时，引用计数会递减。当共享计数归零时，该页面将不再被工作集所拥有。随后，如果引用计数也归零，描述该页面的 PFN 数据库项将被更新，以便

将该页面加入空闲、待命或已修改列表。

（3）类型。是指该 PFN 所代表页面的类型（可用类型包括活动/有效、待命、已修改、已修改未写出、空闲、零化、坏的以及转换）。
（4）标志。标志域所包含的信息见表 5-22。

表 5-22 PFN 数据库项中的标志

| 标志 | 含义 |
| --- | --- |
| 写操作正在进行中 | 代表某个页面的写操作正在进行中。第一个DWORD包含了该I/O完成后,将要发信号通知的事件对象的地址 |
| 已修改的状态 | 代表该页面是否已被修改(如果页面已被修改,其内容必须保存到磁盘,随后才能将页面从内存中移除) |
| 读操作正在进行中 | 代表正在进行换入该页面的操作。第一个DWORD包含了该I/O完成后,将要发信号通知的事件对象的地址 |
| ROM | 代表该页面来自计算机的固件或其他只读类型的内存,例如设备寄存器 |
| 页面换入错误 | 代表针对该页面的换入操作遇到了I/O错误(此时PFN的第一个字段将包含错误代码) |
| 内核栈 | 代表该页面正用于保存内核栈。此时PFN项将包含栈的所有者及该线程的下一个栈PFN信息 |
| 移除请求 | 代表该页面即将(由于ECC/清理或内存条热拔除而)被移除 |
| 校验错误 | 代表物理页面包含校验错误,或包含纠错控制错误 |

（5）优先级。是指该 PFN 所关联的优先级，决定了页面会被放入哪个待命列表。

(6) 原始 PTE 内容。所有 PFN 数据库项均包含指向该页面的 PTE（是一种原型 PTE）的原始内容。通过保存 PTE 的内容，即可在物理页面不再驻留内存时还原其内容。但 AWE 分配的 PFN 项除外，这种项在该字段中存储了 AWE 的引用计数。

(7) PTE 的 PFN。指向该页面的 PTE 所在页表页的物理页面编号。

（8）颜色。除了被链接到同一个列表，PFN 数据库项还会使用一个额外的字段，通过“颜色”将物理页面链接在一起，此处的“颜色”是指页面的 NUMA 节点编号。

（9）标志。此处会使用第二个标志字段将额外的信息编码到 PTE 中，这些标志详见表 5-23。

表 5-23 PFN 数据库项的第二个标志

| 标志 | 含义 |
| --- | --- |
| PFN 映像已验证 | 代表该 PFN 的代码签名(包含在该 PFN 所支撑的映像的密码学签名编录中)已通过验证 |
| AWE 分配 | 代表该 PFN 支撑着一个 AWE 分配 |
| 原型 PTE | 代表该 PFN 所引用的 PTE 是原型 PTE,例如该页面是可共享的 |

其余字段都是每类 PFN 所特有的。例如，图 5-74 所示的第一个 PFN 代表一个活动、并且包含在工作集中的页面。它的共享计数字段代表引用该页面的 PTE 数量（标记为只读、写入时复制或共享读写的页面可被多个进程共享）。对于页表页，该字段代表了页表中有效和转换 PTE 的数量。只要共享计数大于 0，该页面就不能从内存中移除。

工作集索引字段是一种代表进程工作集列表（或者系统或会话工作集，如果不在任何工作集中则为零）的索引，指向了映射至物理页面所驻留的虚拟地址。如果该页面为私有页面，工作集索引字段将直接引用工作集列表中的项，因为该页面只映射到了一个虚拟地址。对于共享的页面，工作集索引可以看作一种“线索”，只有对使得该页面有效的第一个进程，才能保证这个索引是正确的。（其他进程会尽可能试着使用相同的索引。）最初设置了该字段的进程可以确保引用了正确的索引，此时不需要在自己的工作集散列树中添加由该虚拟地址引用的工作集列表散列项。这样做有助于减小工作集散列树的大小，并让不同项的搜索速度更快。

图 5-74 所示的第二个 PFN 主要适用于位于待命或已修改列表中的页面。此时，前向和后向链接字段可以将列表的不同元素链接在一起。这样的链接使得页面可以轻松操作以满足页面错误的需求。当页面位于其中一个列表时，根据定义，其共享计数为 0（因为没有任何工作集正在使用该页面），因此可以使用后向链接覆盖。如果页面位于其中一个列表，其引用计数也将为 0。如果值不为 0（因为针对该页面的 I/O 可能正在进行中，例如页面正在被写到磁盘），则会被首先从列表中移除。

图 5-74 所示的第三个 PFN 主要适用于属于内核栈的页面。如前所述，当执行或返回用户模式的回调，或驱动程序执行回调并请求对栈进行扩展时，Windows 的内核栈可以动态地分配、扩展和释放。对于此类 PFN，内存管理器必须跟踪内核栈所关联的线程，或者当其空闲时维持一个到下一个空闲旁视栈的链接。

图 5-74 所示的第四个 PFN 主要适用于正在进行 I/O 操作（例如页面读取）的页面。当 I/O 正在进行时，第一个字段会指向一个事件对象，该对象会在 I/O 完成后发出信号。如果出现页面换入错误，该字段会包含代表该 I/O 错误的 Windows 错误状态代码。该类型 PFN 主要用于解决冲突的页面错误。

除了 PFN 数据库，表 5-24 所列出的系统变量也代表了与物理内存有关的整体状态。

表 5-24 描述物理内存的系统变量

| 变量(Windows 10 和 Windows Server 2016) | 变量(Windows 8.x 和 Windows Server 2012/2012 R2) | 描述 |
| --- | --- | --- |
| MiSystemPartition.Vp.Number-OfPhysicalPages | MmNumberOfPhysicalPages | 系统可用物理页面的总数 |
| MiSystemPartition.Vp.Available-Pages | MmAvailablePages | 系统可用物理页面的总数,即零化、空闲和待命列表的页面数总和 |
| MiSystemPartition.Vp.Resident-AvailablePages | MmResidentAvailablePages | 在将所有进程修剪至工作集大小的最小值,并且所有已修改页面均刷新至磁盘之后,可用物理页面的总数 |

## 实验:查看 PFN 项

我们可以使用内核模式调试器的!pfn 命令查看每个 PFN 项，为此需要以参数形式提供 PFN。（例如运行!pfn 0 可显示第一个项，运行!pfn 1 可显示第二个项，以此类推。）下列范例中，将显示虚拟地址 0xD20000 对应的 PTE，后跟包含该页目录的 PFN，以及实际的页面。

```txt
1kd> !pte d20000
VA 00d20000
PDE at C0600030 PTE at C0006900
contains 000000003E989867 contains 8000000093257847
pfn 3e989 ---DA--UWEV pfn 93257 ---D---UW-V

1kd> !pfn 3e989
```

```asm
PFN 0003E989 at address 868D8AFC
flink          00000071 blink / share count 00000144 pteaddress C0600030
reference count 0001 Cached     color 0   Priority 5
restore pte 00000080 containing page 0696B3 Active    M
Modified
lkd> !pfn 93257
PFN 00093257 at address 87218184
flink          000003F9 blink / share count 00000001 pteaddress C0006900
reference count 0001 Cached     color 0   Priority 5
restore pte 00000080 containing page 03E989 Active    M
Modified
```

我们也可以使用 MemInfo 工具查看有关 PFN 的信息。MemInfo 有时候可以提供比调试器输出结果更详细的信息，并且不需要将系统引导至调试模式。对于上述两个 PFN，MemInfo 的输出结果如下。

```batch
C:\Tools>MemInfo.exe -p 3e989
0x3E989000 Active      Page Table    5 N/A          0xC0006000 0x8E499480

C:\Tools>MemInfo.exe -p 93257

0x93257000 Active      Process Private 5 windbg.exe 0x00D20000 N/A
```

从左至右，上述信息包含了物理地址、类型、页面优先级、进程名称、虚拟地址以及可能包含的其他额外信息。MemInfo 可以正确地识别出第一个 PFN 是页表，第二个 PFN 属于 WinDbg，而 WinDbg 正是在调试器中运行!pte d20000 命令时的活动进程。

## 5.13.5 页面文件的保留

我们已经介绍过，内存管理器会通过一定的机制试图减小物理内存的消耗，进而减少对页面文件的访问。例如待命列表和已修改列表的使用就是这种机制，内存压缩（见 5.15 节）也是一种这样的机制，这是与页面文件本身的访问有关的另一种内存优化机制。

传统机械磁盘有一个可移动的磁头，需要将磁头移动到目标扇区之后才能进行磁盘读写操作。但这个过程中的寻道时间通常都比较长（以 ms 为单位），因此磁盘的总活跃时间需要将寻道时间和实际执行读写操作所需的时间加在一起。如果一次寻道后可以连续访问的数据总量足够大，寻道时间的影响几乎可以忽略；但如果磁头必须在不同位置频繁移动才能访问分散在磁盘各处的数据，总的寻道时间就会造成不可忽略的问题。

当会话管理器（Smss.exe）创建页面文件时，会查询文件分区所在磁盘，判断这是机械磁盘还是固态硬盘（SSD）。如果是机械磁盘，则会激活一种名为页面文件保留的机制，借此尝试着将物理内存中连续的页面尽可能在页面文件中连续地保存。如果是固态硬盘（或混合硬盘，页面文件保留机制也会将其视作固态硬盘），此时页面文件保留机制将无法起到任何作用（因为没有可移动的磁头），所创建的页面文件将不使用该功能。

页面文件保留是在内存管理器中的 3 个地方处理的:工作集管理器、已修改页面写出器以及页面错误处理程序。工作集管理器负责调用 MiFreeWsleList 例程修剪工作集，该例程会对工作集中的页面创建一个列表，并递减每个页面的共享计数。如果该计数归零，相应的页面即可放入已修改列表，且相关 PTE 会更改为转换 PTE。原先的有效 PTE 会保存到 PFN 中。

无效 PTE 包含两个与页面文件保留有关的位:保留的页面文件以及分配的页面文件。当需要一个物理页面并将其从某一个“空闲的”页面列表（空闲、零化或待命列表）中取出时，该页面会变为活动（有效）页面，此时无效 PTE 会保存到该 PFN 的原始 PTE 字段中。这个字段是追踪页面文件保留的关键。

MiCheckReservePageFileSpace 例程会试着从指定的页面开始，创建页面文件保留簇。它会检查目标页面文件是否已经禁用了页面文件保留，以及该页面是否已经（按照原始 PTE）进行了页面文件保留。如果这些条件中有一条满足，该函数就会对这个页面忽略后续的处理工作。该例程还会检查该页面的类型是否为用户页面，如果不是，那么也会停止后续操作。页面文件保留机制不会尝试着作用于其他类型的页面（例如换页池），因为实际上对其他类型的页面几乎起不到作用（例如可能是由于使用模式的不可预测），并会导致创建很小的簇。最后，MiCheckReservePageFileSpace 会调用 MiReservePageFileSpace 来执行实际的工作。

对页面文件保留的搜索工作是从初始 PTE 开始并向后进行的。其目标在于找到符合要求的连续页面并尽可能对齐进行保留。如果映射临近页面的 PTE 代表了已经解除提交的页面或非换页池页面，或者如果页面已经被保留，这样的页面将无法使用，当前页面将成为保留簇的下限。否则会继续向后搜索。随后搜索过程会从初始页面开始向后进行，并尝试着收集尽可能多的符合要求的页面。为了让保留生效，簇必须至少包含 16 个页面（最多则可包含 512 个页面）。图 5-75 展示了这样的一个范例簇，其中无效页面位于一侧，现有簇位于另一侧（注意，在同一个页目录中，它可以跨越页表）。

![](images/page_383_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph PageA["进程A页目录"]
    direction TB
  A1["页面文件保留簇"] --> B1["开始PTE"]
  A2["页面文件保留簇（起始PTE正在转换）"] --> B1
  A3["页面文件保留簇（起始PTE正在转换）"] --> B2["无效"]
  A4["页面文件保留簇（起始PTE正在转换）"] --> B3["无效"]
  A5["页面文件保留簇（起始PTE正在转换）"] --> B4["无效"]
  end

  subgraph PageB["进程A页表"]
    direction TB
  B1 --> B2
  B2 --> B3
  B3 --> B4
  end

  subgraph Process["释放的区域"]
    direction TB
    B1 -.-> B2
    B1 -.-> B3
    B1 -.-> B4
  end
```
</details>

图 5-75 页面文件保留簇

计算得到页面簇后，为了对该页面簇进行保留，还需要定位空闲页面列表的空间。页面文件的分配是由一个位图管理的（其中每个位代表文件中已经使用的一个页面）。为了进行页面文件的保留，还需要使用第二个位图代表已经保留（但未必已经写入，这个工作是由页面文件分配位图负责的）的页面。一旦（根据这些位图）发现了未保留且未分配的页面文件空间，将只在保留位图中设置相关的位。随后由已修改页面写出器在将页面内容写出到磁盘时，负责在分配位图中设置这些位。如果对于所需簇大小找不到足够的页面文件空间，则会试图扩展页面文件；如果页面文件已经扩展过（或扩展后的大小已经达到页面文件大小的最大值），那么将减少簇的大小，以便能将簇放入已定位的保留空间中。

![](images/page_384_image_3.webp)

注意 成簇的页面并不会链接至任何物理页面列表（原始起始 PTE 除外）。保留信息均位于 PFN 的原始 PTE 中。

已修改页面写出器需要将已保留页面的写出操作进行一个特殊处理。它会使用之前提到过的所有信息构建一个 MDL，其中包含了在写出页面文件过程中相应的簇 PFN 信息。在构建簇的过程中，还需要寻找可以容纳保留簇的连续空间。如果簇之间存在“孔洞”，则会在其中添加傀儡页面（所有字节的值均为 0xFF 的页面）。如果傀儡页面的数量超过 32，簇就被破坏了。这个过程会先向前，然后向后进行，借此构建出最终要写的簇。图 5-76 展示了这样的一个例子，从中可以看到当已修改页面写出器构建了这样的簇之后，页面的最终状态。

![](images/page_384_image_6.webp)

图 5-76 写操作之前构建的簇

最后，页面错误处理程序会使用来自保留位图的构建信息和 PTE 来确定簇的起点和终点，这样即可高效地回载所需页面，同时将机械磁盘的磁头寻道时间降至最低。

## 5.14 物理内存的限制

在介绍过 Windows 跟踪物理内存的方式后，我们一起来看看 Windows 实际上可以支持多少内存。由于大部分系统在运行过程中所访问的代码和数据远远超过了物理内存容量，可以将物理内存看作在运行过程中访问所需代码和数据的窗口。因为当进程或操作系统所需的数据或代码不在物理内存中时，必须由内存管理器从磁盘或远程存储将其带入物理内存，所以内存数量会对性能产生影响。

除了会影响性能，物理内存的数量还会影响与其他资源有关的限制。例如由物理内存支撑的非换页内存池就会受到物理内存容量的显著制约。物理内存会影响到系统的虚拟内存限制，虚拟内存的大小约等于物理内存的大小与当前配置的所有页面文件的大小的总和。物理内存还会对可支持的进程数量最大值产生间接限制。

Windows 对物理内存的支持受制于硬件、许可、操作系统数据结构以及驱动程序的兼容性。表 5-25 总结了 Windows 8 和后续版本的相关限制。

表 5-25 Windows 可支持物理内存的数量限制

| 操作系统世代版本/SKU 版本 | 32 位最大值 | 64 位最大值 |
| --- | --- | --- |
| Windows 8.x Professional 和 Enterprise | 4GB | 512GB |
| Windows 8.x(所有其他版本) | 4GB | 128GB |
| Windows Server 2012/2012 R2 Standard 和 Datacenter | N/A | 4TB |
| Windows Server 2012/2012 R2 Essentials | N/A | 64GB |
| Windows Server 2012/2012 R2 Foundation | N/A | 32GB |
| Windows Storage Server 2012 Workgroup | N/A | 32GB |
| Windows Storage Server 2012 Standard Hyper-V Server 2012 | N/A | 4TB |
| Windows 10 Home | 4GB | 128GB |
| Windows 10 Pro、Education 和 Enterprise | 4GB | 2TB |
| Windows Server 2016 Standard 和 Datacenter | N/A | 24TB |

在撰写本文时，某些 Windows Server 2012/2012 R2 版本最大可支持 4TB 的物理内存，Windows Server 2016 最大可支持 24TB 的物理内存。这些限制并非来源于实现或硬件方面的局限，而是因为微软只为自己可以测试的配置提供了支持。在撰写本文时，已经测试过并可支持更大容量的内存配置。

## Windows 客户端的内存限制

64 位 Windows 客户端版本支持不同容量的物理内存，并且这种支持情况被视作一种区分不同版本的功能:低端版本最多可支持 4GB 的物理内存，Enterprise 和 Professional 版本最多可支持 2TB 的物理内存。然而所有 32 位 Windows 客户端版本最多只能支持 4GB 的物理内存，这也是标准的 x86 内存管理模式可访问的物理地址最大范围。

虽然在 x86 系统上，客户端 SKU 可支持 PAE 寻址模式，借此提供了基于硬件的不可执行保护（同时可实现对 4GB 以上物理内存的访问），但测试表明由于某些设备驱动程序的影响，此时系统可能会崩溃、挂起或不可引导。这种问题常见于客户端（而非服务器）上某些常用的视频和音频设备，因为这些驱动程序在开发过程中就没有考虑过在超过 4GB 的物理地址中运行。因此驱动程序会截断这样的地址，导致内存被破坏并面临各种副作用。服务器系统通常会使用更为通用的设备，其驱动程序往往也更简单可靠，通常不会遇到此类问题。有问题的客户端驱动程序生态导致微软做出了一个决定:对于客户端版本的 Windows，会忽略 4GB 以上的物理内存，哪怕理论上系统可以寻址这些内存。建议驱动开发者使用 BCD 的 nolowmem 选项测试自己使用的系统，如果系统中有足够多的物理内存，该选项可以强迫内核使用 4GB 以上的物理地址，借此即可立即发现自己的驱动程序是否会引发这样的问题。

虽然 4GB 是 32 位客户端版本在许可方面的限制，但根据系统中的芯片组和连接的设

备，实际的限制可能更低。这是因为物理地址的映射不仅包含物理内存，还包含设备内存。而为了维持对不知道如何处理 4GB 以上地址的 32 位操作系统的兼容性，x86 和 x64 系统通常会将所有设备内存映射至 4GB 地址边界内。较新的芯片组支持基于 PAE 的设备重映射，但由于前文提到的兼容性问题，客户端版本的 Windows 并不支持该功能。（否则驱动程序会收到指向自己设备内存的 64 位指针。）

如果系统有 4GB 内存以及诸如视频、音频和网络适配器等设备，并且这些设备的驱动程序创建出总共 500MB 的窗口来映射自己的设备内存，那么这 4GB 物理内存中将有 500MB 位于 4GB 地址边界的上方，如图 5-77 所示。

这样的结果是:如果计算机有 3GB 或更多物理内存，并且运行了 32 位 Windows 客户端系统，那么可能无法完全利用所有物理内存。我们可以通过系统属性对话框看到 Windows 检测到

![](images/page_386_image_7.webp)

<details>
<summary>text_image</summary>

4.5 GB
不可访问的RAM
4 GB
RAM
设备内存
RAM
设备内存
RAM
0
</details>

图 5-77 4GB 系统中的物理内存布局

的已安装物理内存数量，但为了了解其中到底有多少物理内存是可被 Windows 使用的，需要打开任务管理器的性能选项卡，或使用 Msinfo32 工具。例如，在一台配置了 4GB 物理内存的 Hyper-V 虚拟机中，安装 32 位 Windows 10 后，根据 Msinfo32 工具的显示，可用物理内存的数量为 3.87GB。

```txt
Installed Physical Memory (RAM) 4.00 GB
Total Physical Memory 3.87 GB
```

我们可以使用 Meminfo 工具查看物理内存的布局。在 32 位系统中使用-r 开关运行 MemInfo 转储的物理内存范围如下。

```txt
C:\Tools>MemInfo.exe -r
MemInfo v3.00 - Show PFN database information
Copyright (C) 2007-2016 Alex Ionescu

Physical Memory Range: 00001000 to 0009F000 (158 pages, 632 KB)
Physical Memory Range: 00100000 to 00102000 (2 pages, 8 KB)
Physical Memory Range: 00103000 to F7FF0000 (1015533 pages, 4062132 KB)
MmHighestPhysicalPage: 1015792
```

注意，内存地址 A0000 到 100000 之间有一个空缺（384KB），F8000000 到 FFFFFFFFF 之间有另一个空缺（128MB）。

我们还可以使用计算机中的设备管理器查看是什么东西占用了无法被 Windows 使用的各种保留内存区域（这些信息会在 Meminfo 的输出结果中显示为空缺）。若要通过设备管理器查看，请执行如下步骤。

(1) 运行 Devmgmt.msc。
(2) 打开 View 菜单，选择 Resources by Connection。

（3）展开 Memory 节点。在图 5-78 所示的这台笔记本电脑中，已映射设备内存的主要消耗者毫无疑问是显卡（Hyper-V S3 Cap），它在 F8000000-FBFFFFFFF 的范围内消耗了 128MB。

![](images/page_387_image_3.webp)

<details>
<summary>text_image</summary>

Memory
[00000000 - 0009FFFF] System board
[000A0000 - 000BFFFF] PCI Bus
[000C0000 - 000DFFFF] System board
[000E0000 - 000FFFFF] System board
[00100000 - F7FFFFFFF] System board
[E0000000 - FFFFFFFF] PCI Bus
[F8000000 - FFFFFFFF] Microsoft Hyper-V Video
[F8000000 - FFFBFFFF] PCI Bus
[F8000000 - FBFFFFFFF] Microsoft Hyper-V S3 Cap
[FEBFF000 - FEBFFFFFF] Intel 21140-Based PCI Fast Ethernet Adapter (Emulated)
[FEC0000 - FEC0FFF] Motherboard resources
[FEEO0G00 - FEEOFFF] Motherboard resources
[FFFFC000 - FFFFFFFF] System board
</details>

图 5-78 32 位 Windows 系统上的硬件保留内存范围

其他各类设备占用了大部分其他地址范围，而 PCI 总线还为设备保留了额外的范围，这些范围主要用于系统引导过程中为固件“保守”保留的地址。

## 5.15 内存压缩

Windows 10 内存管理器实现了一种对已修改页面列表中的私有页面和页面文件支撑的节页面进行压缩的机制。该机制主要用于压缩 UWP 应用的私有页面，因为当内存紧张时，此类应用程序所进行的工作集交换和清空机制使得此类页面非常适合进行压缩。当这样的应用程序暂停运行且其工作集已经换出后，即可随时清空其工作集，并对脏页面进行压缩。借此即可获得额外的可用内存，足以将其他应用程序的页面直接容纳到物理内存中，而不需要将第一个应用程序的页面从物理内存中清除。

![](images/page_387_image_8.webp)

注意 实验发现, 使用微软的 Xpress 算法可将页面压缩至原始大小的 30%\~50%, 并能在速度和大小之间实现平衡, 因此可进一步节约内存。

内存压缩架构必须满足如下要求。

（1）一个页面无法同时以压缩和未压缩状态存在于物理内存中，因为这会浪费物理内存的重复副本。这意味着当一个页面被压缩且被压缩成功后，它必须变为空闲页面。
(2) 压缩存储必须维持其数据结构，并存储压缩后的数据，这样才能从整体上节约系统内存。这意味着如果某个页面未能妥善压缩，则不会被放入该存储中。
（3）压缩后的页面必须呈现为可用内存（因为在需要时，这些页面已经可以转为他用），这是为了避免让用户错误地认为内存压缩技术有时候会增加内存的消耗。

客户端版本的 SKU（手机、PC、Xbox 等）已经默认启用了内存压缩，服务器 SKU 目前并未使用内存压缩技术，但未来版本的服务器系统也有可能使用。

![](images/page_387_image_16.webp)

注意 在 Windows Server 2016 中，任务管理器会将压缩后的内存数量显示在括号中，但该数值始终为零。此外 Windows Server 2016 中并未出现内存压缩进程。

在系统启动过程中，Superfetch 服务（sysmain.dll，承载于一个 svchost.exe 实例中，见 5.19 节）会通过指令让执行体的存储管理器调用 NtSetSystemInformation 创建一个系统存储（始终是所要创建的第一个存储）以供非 UWP 应用程序使用。当应用程序启动时，每个 UWP 应用程序会与 Superfetch 服务通信，并发出创建自己所需的存储的请求。

## 5.15.1 压缩过程图解

为了了解内存压缩的工作原理，我们可以看看图 5-79 所示的图解范例。假设在某个时间点存在下列物理页面。

零化和空闲页面列表分别包含已经作为垃圾回收和零化的页面，因此可用于满足内存提交的需求。为了简化下列讨论，我们将其视作同一个列表。活动页面属于不同的进程，而已修改页面中包含尚未写入页面文件的脏数据，但如果进程引用了已修改页面，可以在不使用 I/O 操作的情况下通过软错误换入进程工作集。

随后假设内存管理器决定修剪已修改页面列表，可能是因为该列表变得过大，或零化/空闲页面变得过小。假设有3个页面被从已修改列表中移除，内存管理器会将它们的内容压缩到一个（从零化/空闲列表拿取的）页面中，如图5-80所示。

![](images/page_388_image_7.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Group1["零/空闲"]
  A1["1"] --> B2["2"]
  B2 --> C3["3"]
  C3 --> D4["4"]
  D4 --> E5["5"]
  E5 --> F6["6"]
  F6 --> G7["7"]
  G7 --> H8["8"]
  end

  subgraph Group2["零/空闲"]
  I1["1"] --> J2["2"]
  J2 --> K3["3"]
  K3 --> L4["4"]
  L4 --> M5["5"]
  M5 --> N6["6"]
  N6 --> O7["7"]
  O7 --> P8["8"]
  end

  subgraph Group3["活动"]
  Q9["9"] --> R10["10"]
  end

  subgraph Group4["已修改"]
  S1["11"] --> T12["12"]
  T12 --> U13["13"]
  U13 --> V14["14"]
  V14 --> W15["15"]
  W15 --> X16["16"]
  end
```
</details>

图 5-79 图解范例

图 5-80 内存管理器会将 3 个页面的内容压缩到 1 个页面中

页面 11、页面 12 和页面 13 将被压缩进页面 1。当该工作完成后，页面 1 不再是空闲的，实际上已经变成了活动的，并被包含在内存压缩进程（下一节将详细介绍）的工作集中。页面 11、页面 12 和页面 13 已经不再需要，因此被放入空闲列表。我们通过压缩节约了两个页面，如图 5-81 所示。

![](images/page_388_image_11.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["2"] --> B["3"]
  B --> C["4"]
  C --> D["5"]
  D --> E["6"]
  E --> F["7"]
  F --> G["8"]
  G --> H["9"]
  H --> I["10"]
  J["1"] -.-> K["活动 (内存压缩进程)"]
  L["已修改"] --> M["11"]
  M --> N["12"]
  N --> O["13"]
  O --> P["14"]
  P --> Q["15"]
  Q --> R["16"]
```
</details>

图 5-81 通过压缩节约了两个页面

假设再次进行上述操作。这次页面 14、页面 15 和页面 16 被压缩到（假设）两个页面（页面 2 和页面 3）中，如图 5-82 所示。

结果页面 2 和页面 3 会进入内存压缩进程的工作集，而页面 14、页面 15 和页面 16 会变得空闲，如图 5-83 所示。

![](images/page_389_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["零/空闲"] --> B["2"]
  B --> C["3"]
  C --> D["4"]
  D --> E["5"]
  E --> F["6"]
  F --> G["7"]
  G --> H["8"]
  H --> I["11"]
  I --> J["12"]
  J --> K["13"]
  
  subgraph Activity ["活动"]
    L["9"] <--> M["10"]
  end
  
  subgraph Process ["活动（内存压缩进程）"]
    N["1"]
  end
  
  subgraph Action ["已修改"]
    O["..."]
    P["..."]
    Q["..."]
    R["..."]
    S["..."]
    T["..."]
    U["..."]
    V["..."]
    W["..."]
    X["..."]
    Y["..."]
    Z["..."]
    AA["..."]
    AB["..."]
    AC["..."]
    AD["..."]
    AE["..."]
    AF["..."]
    AG["..."]
    AH["..."]
    AI["..."]
    AJ["..."]
    AK["..."]
    AL["..."]
    AM["..."]
    AN["..."]
    AO["..."]
    AP["..."]
    AQ["..."]
    AR["..."]
    AS["..."]
    AT["..."]
    AU["..."]
    AV["..."]
    AW["..."]
    AX["..."]
    AY["..."]
    AZ["..."]
    BA["..."]
    BC["..."]
    BD["..."]
    BE["..."]
    BF["..."]
    BG["..."]
    BH["..."]
    BI["..."]
    BJ["..."]
    BK["..."]
    BL["..."]
    BM["..."]
    BN["..."]
    BO["..."]
    BP["..."]
    BR["..."]
    CA["..."]
    CD["..."]
    CE["..."]
    CF["..."]
    CG["..."]
    CH["..."]
    CI["..."]
    CJ["..."]
    CK["..."]
    CL["..."]
    CM["..."]
    CN["..."]
    CO["..."]
    CP["..."]
    CR["..."]
    CT["..."]
    CU["..."]
    CV["..."]
    CEQ["..."]
    CEQQ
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
  AQ --> AR
  AR --> AS
  AS --> AT
  AT --> AU
  AU --> AV
  AV --> AW
  AW --> AX
  AX --> AY
  AY --> AB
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
  AQ --> AR
  AR --> AS
  AS --> AT
  AT --> AU
  UTU["..."] -.->|Loop| AY
```
</details>

图 5-82 页面 14、页面 15 和页面 16 被压缩到（假设）两个页面（页面 2 和页面 3）中

![](images/page_389_image_4.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["零/空闲"] --> B["5"]
  B --> C["6"]
  C --> D["7"]
  D --> E["8"]
  E --> F["11"]
  F --> G["12"]
  G --> H["13"]
  H --> I["14"]
  I --> J["15"]
  J --> K["16"]
  
  subgraph Activity_1 [活动]
  L["9"] --> M["10"]
  end
  
  subgraph Activity_2 [活动（内存压缩进程）]
  N["1"] --> O["2"]
  P["3"] --> Q["3"]
  end
  
  subgraph Action["已修改"]
    R["已修改"] -.-> S["已修改"]
  end
```
</details>

图 5-83 页面 2 和页面 3 进入内存压缩进程的工作集，页面 14、页面 15 和页面 16 会变得空闲

假设内存管理器随后决定修剪内存压缩进程的工作集。此时，这些页面会被移入已修改列表，因为它们包含的数据尚未写入页面文件。当然，它们还可以随时通过软错误重新回到原始进程（使用空闲页面执行解压缩过程）。页面1和页面2被从内存压缩进程的活动页面中移除，重新回到了已修改列表中，如图5-84所示。

![](images/page_389_image_7.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph sg["\"零/空闲\""]
  A["4"] --> B["5"]
  B --> C["6"]
  C --> D["7"]
  D --> E["8"]
  E --> F["11"]
  F --> G["12"]
  G --> H["13"]
  H --> I["14"]
  I --> J["15"]
  J --> K["16"]
  end

  subgraph sg_2["\"活动\""]
  L["9"] --> M["10"]
  end

  subgraph sg_3["\"活动 (内存压缩进程)\""]
    N["3"]
  end

  subgraph sg_4["\"已修改\""]
  O["1"] --> P["2"]
  end
```
</details>

图 5-84 页面 1 和页面 2 重新回到了已修改列表中

如果内存变得紧张，内存管理器可以决定将压缩后的已修改页面写入页面文件，如图 5-85 所示。

最后，当这些页面被写入页面文件后，便会被移动至待命列表，因为它们的内容已经保存了，所以必要时可以转为他用。它们还可以借助软错误（因为它们已被放入了已修改列表）进行解压缩，并将得到的页面重新放入相关进程工作集的活动列表中。当这些页面位于待命列表时，取决于优先级（见5.19.4节），它们会被附加至相应的子列表，如图5-86所示。

![](images/page_390_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["零/空闲"] --> B["4"]
  B --> C["5"]
  C --> D["6"]
  D --> E["7"]
  E --> F["8"]
  F --> G["11"]
  G --> H["12"]
  H --> I["13"]
  I --> J["14"]
  J --> K["15"]
  K --> L["16"]
  
  subgraph Activity
    M["活动"] -.-> N["9"]
    O["活动（内存压缩进程）"] -.-> P["10"]
  end
  
  subgraph Modification
  Q["已修改"] --> R["1"]
  R --> S["2"]
  S --> T["页面文件"]
  end
  
  style T fill:#fff,stroke:#333,stroke-width:2px
```
</details>

图 5-85 将压缩后的已修改页面写入页面文件

![](images/page_390_image_4.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["零/空闲"] --> B["4"]
  B <--> C["5"]
  C <--> D["6"]
  D <--> E["7"]
  E <--> F["8"]
  F <--> G["11"]
  G <--> H["12"]
  H <--> I["13"]
  I <--> J["14"]
  J <--> K["15"]
  K <--> L["16"]
  
  subgraph Activity ["活动"]
    M["9"]
    N["10"]
  end
  
  subgraph Process ["活动（内存压缩进程）"]
    O["3"]
  end
  
  subgraph Modify ["已修改"]
    P["待命"]
    Q["⑦"]
    R["⑤"]
    S["①"]
    T["⑩"]
  end
  
  style A fill:#f9f,stroke:#333,stroke-width:2px
  style L fill:#f9f,stroke:#333,stroke-width:2px
  style M fill:#f9f,stroke:#333,stroke-width:2px
  style N fill:#f9f,stroke:#333,stroke-width:2px
  style O fill:#f9f,stroke:#333,stroke-width:2px
  style P fill:#f9f,stroke:#333,stroke-width:2px
  style Q fill:#f9f,stroke:#333,stroke-width:2px
  style R fill:#f9f,stroke:#333,stroke-width:2px
  style S fill:#f9f,stroke:#333,stroke-width:2px
  style T fill:#f9f,stroke:#333,stroke-width:2px
```
</details>

图 5-86 页面被附加至相应的子列表

## 5.15.2 压缩架构

压缩引擎需要使用一块 “工作区” 内存来存储压缩后的页面并管理这些页面所需的数据结构。在 Windows 10 1607 之前的版本中，所用的是 System 进程的用户地址空间。从 Windows 10 1607 版本开始，则使用了一个全新的专用进程，名为内存压缩（memory compression）。创建这个新进程的原因之一在于，不这样做的时候，如果随意观察一下，可能发现 System 进程的内存消耗量非常高，会让人误以为系统消耗了大量内存。然而事实并非如此，因为压缩后的内存不再占用提交限制，不过有时候人们的感觉往往胜过其他一切。

内存压缩进程是一个最小化进程，意味着它并不加载任何 DLL，只是提供了工作所需的地址空间。该进程也不运行任何可执行映像，内核只使用了它的用户模式地址空间（最小化进程的相关内容参见第 3 章）。

![](images/page_390_image_9.webp)

注意 按照设计，任务管理器并不在详细信息视图下显示内存压缩进程，但 Process Explorer 会显示。如果使用内核模式调试器，可以看到压缩进程的映像名为 MemCompression。

对于每个存储，存储管理器会以可配置的区域大小为其分配内存区域。目前所用的大小为 128KB。该分配通常是由 VirtualAlloc 按需创建的，被压缩的页面实际会被存储到区域中多个 16 字节的块中。因此一个压缩后的页面（4KB）会涵盖很多块。图 5-87 显示了这样的一个区域数组，以及与这种存储的管理工作有关的数据结构。

![](images/page_391_image_3.webp)

<details>
<summary>flowchart</summary>

This flowchart illustrates the data structure and memory allocation for a page B+ tree, showing how it is compressed into region N and then compressed to region B+.
</details>

图 5-87 存储的数据结构

页面是通过一种 B+树管理的，在这种树中，一个节点可以有任意数量的子节点，而每个页面项均指向存储在一个区域中的、自己压缩后的内容，如图 5-87 所示。这样的存储将从零区域开始，并会根据需要分配区域或撤销分配。区域有优先级的差异，详见 5.19.4 节。

向区域中添加页面的过程中将涉及下列主要操作。

（1）如果该页面的优先级没有对应的区域，则会分配一个新区域，将其锁定到物理内存中，并为其分配所要加入的页面对应的优先级。随后会将该优先级的当前区域设置为已分配的区域。
(2) 压缩页面并将其存储在该区域中, 并按照粒度单位 (16 字节) 进行取整。举例来说, 如果某个页面被压缩为 687 字节, 那么就需要消耗 43 个 16 字节单位 (始终会取整)。压缩工作会在当前线程上进行, 为了尽可能降低可能的影响, 会使用低 CPU 优先级 (7)。需要压缩时, 将会使用所有可用处理器并行进行压缩。

(3) 更新页面以及区域 B+树中的页面和区域信息。

（4）如果当前区域的剩余空间不足以存储压缩后的页面，则会分配新的区域（使用相同页面优先级）并将其设置为该优先级的当前区域。

从存储中移除页面则涉及如下步骤。

(1) 在页面 B+树中找到页面项，并在区域 B+树中找到区域项。
(2) 移除该项并更新该区域的空间用量。
(3) 如果区域变成空的，则会撤销该区域的分配。

随着压缩后的页面的添加和移除，区域会逐渐变得碎片化。但只有在区域彻底变空后，该区域对应的内存才会被释放。这意味着为了减少内存浪费，必须进行某种形式的精简。精简操作是一种延迟安排的操作，其“激进”程度取决于碎片化的程度。在整合区域时，也会考虑区域优先级的差异。

## 实验:内存压缩

对于系统中的内存压缩活动，我们可观察的内容极为有限。我们可以使用 Process Explorer 或内核模式调试器查看内存压缩进程。(以管理员特权运行的)Process Explorer 中，内存压缩进程的 Performance 选项卡如图 5-88 所示。

注意，该进程并没有用户时间（因为该进程中只有内核线程在“工作”），并且其工作集为仅私有（不共享）。这是因为压缩的内存在任何情况下都不会共享。将其与任务管理器的内存视图进行对比，如图5-89所示。

![](images/page_392_image_6.webp)

<details>
<summary>flowchart</summary>

This image displays a memory compression/24 properties configuration table, showing the execution of CPU through various threads and buffers to produce an output.
</details>

图 5-88 Performance 选项卡

![](images/page_392_image_8.webp)

<details>
<summary>text_image</summary>

File Options View
Processes Performance App history Startup Users Details Services
CPU
36% 2.79 GHz
Memory
2.0 GB
Memory usage
2.0 GB
Memory
1.5/2.0 GB (75%)
Disk 0 (C:)
5%
Ethernet
5.0 Rs 0 Kbps
60 seconds
Memory composition
In use (Compressed) Available Slots used: N/A
1.5 GB (19.3 MB) 513 MB Hardware reserved: 0.4 ...
Committed Cached Maximum memory: 2.0 GB
1.6/3.1 GB 504 MB
Pages/pool Non-paged pool
154 MB 86.8 MB
Fewer details Open Resource Monitor
</details>

图 5-89 与任务管理器的内存视图进行对比

我们可以发现括号中的压缩内存数量与内存压缩进程的工作集大小是对应的，该图是在上一张截图截取大概1min后截取的，而变化的数量恰巧是压缩后内存所消耗的数量。

## 5.16 内存分区

一般来说，可以使用虚拟机隔离应用程序，这样从安全性的角度来看，即可使用不同虚拟机运行相互隔离的多个（或多组）应用程序。虚拟机之间无法相互交互，因此可以提供较强的安全和资源边界。虽然这一切都是可行的，但在承载的宿主机硬件方面，需要付出较高的资源成本和管理成本。这些问题推动了容器技术（例如 Docker）的崛起。通过在同一台物理或虚拟计算机上创建承载应用程序的沙盒容器，这类技术可以降低隔离和资源管理的壁垒。

但此类容器的创建较为困难，因为需要由内核驱动程序在常规 Windows 的基础上执

行某种形式的虚拟化。部分此类驱动程序（一个驱动程序也可以提供下列全部功能）如下。

(1) 文件系统（迷你）筛选器，可创建出相互隔离文件系统的“错觉”。

（2）注册表虚拟化驱动程序，可创建出相互隔离注册表（CmRegisterCallbacksEx）的“错觉”。

(3) 通过 Silo（见第 3 章）创建的私有对象管理器命名空间。

（4）使用进程创建或通知（PsSetCreateNotifyRoutineEx）对相应容器内的有关进程实现进程的管理。

就算在上述驱动程序的帮助下，一些东西依然很难实现虚拟化，尤其是内存的管理。每个容器都可能需要使用自己的 PFN 数据库、页面文件等。Windows 10（仅限 64 位版）和 Windows Server 2016 通过内存分区（memory partition）提供了这样的内存控制能力。

内存分区包含了与内存有关的专用管理结构，例如页面列表（待命、已修改、零化、空闲等）、提交用量、工作集、页面修剪器、已修改页面写出器、零页面线程等，但不同分区间是相互隔离的。在系统中，内存分区可表现为 Partition 对象，这是一种可保护的命名对象（与其他执行体对象类似）。有一个始终存在的内存分区，名为系统分区（system partition），它代表了系统整体，并且最终会成为所有明确创建分区的父分区。系统分区的地址存储在一个全局变量（MiSystemPartition）中，其名称为 KernelObjects\MemoryPartition0，我们可以通过 Sysinternals 的 WinObj 等工具查看，如图 5-90 所示。

![](images/page_393_image_9.webp)

<details>
<summary>text_image</summary>

WinObj - Server-Server-Host-Server-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host-Host- Host
File View Help
ArcName
BaseNamedObjects
Callback
Device
Driver
FileSystem
GLOBAL??
KernelObjects
KnownDlls
KnownDlls32
NLS
ObjectTypes
RPC Control
Security
Sessions
Windows
Name Type SymLin
HighNonPagedPoolCondition Event
HighPagedPoolCondition Event
LowCommitCondition Event
LowMemoryCondition Event
LowNonPagedPoolCondition Event
LowPagedPoolCondition Event
MaximumCommitCondition Event
MemoryErrors Event
MemoryPartition0 Partition
PhysicalMemoryChange Event
PrefetchTracesReady Event
Session0 Session
Session2 Event
SuperfetchParametersChanged Event
SuperfetchScenarioNotify Event
SuperfetchTracesReady Event
SystemErrorPortReady Event
< >
\KernelObjects\MemoryPartition0
</details>

图 5-90 WinObj 中显示的系统分区

所有分区对象存储在全局列表中，目前分区数最大值为 1024（10 位），因为为了在需要时快速访问分区信息，分区索引必须编码到 PTE 中。系统分区也是这些索引之一，此外需要使用另外两个值作为特殊标记（sentinel），因此可用分区数为 1021。

内存分区可使用 NtCreatePartition 这个内部（非文档化）函数从用户模式或内核模式创建，用户模式的调用方必须具备 SeLockMemory 特权才能成功创建。该函数可接受父分区，其初始页面将来自父分区，并且当子分区被销毁后，这些页面也将重新返回父分区。如果不指定，那么系统分区将成为默认父分区。NtCreatePartition 会将实际的创建工作委派给内存管理器的内部函数 MiCreatePartition。

现有分区可通过指定名称使用 NtOpenPartition 打开（因为对象可以照常受到 ACL 的保护，所以该操作无须其他特权）。但对分区的实际操作是保留给 NtManagePartition 函数的。该函数可用于向分区增加内存、增加页面文件、将内存从一个分区复制到另一个，以及获取与分区有关的常规信息。

## 实验:查看内存分区

在这个实验中，我们将使用内核模式调试器查看分区对象。

（1）启动本地内核模式调试器并运行!partition 命令，随后将列出系统中的所有分区对象。

```txt
lkd> !partition
Partition0 fffff803eb5b2480 MemoryPartition0
```

(2) 默认情况下将显示始终存在的系统分区。!partition 命令可接受分区对象的地址并显示更多细节。

```txt
lkd> !partition fffff803eb5b2480
PartitionObject @ ffffc808f5355920 (MemoryPartition0)
_MI_PARTITION 0 @ fffff803eb5b2480
MemoryRuns: 0000000000000000
MemoryNodeRuns: ffffc808f521ade0
AvailablePages:          0n4198472 ( 16 Gb 16 Mb 288 Kb)
ResidentAvailablePages: 0n6677702 ( 25 Gb 484 Mb 792 Kb)
    0 _MI_NODE_INFORMATION @ fffff10000003800
        TotalPagesEntireNode:  0x7f8885
                Zeroed                  Free
    1GB            0 ( 0)                    0 (
0)
    2MB            41 ( 82 Mb)                    0 (
0)
    64KB         3933 ( 245 Mb 832 Kb)      0 (
0)
    4KB         82745 ( 323 Mb 228 Kb)      0 (
0)
    Node Free Memory:     ( 651 Mb 36 Kb )
    InUse Memory:       ( 31 Gb 253 Mb 496 Kb )
    TotalNodeMemory:   ( 31 Gb 904 Mb 532 Kb )
```

输出结果中所示的部分信息存储在底层的 MI\_PARTITION 结构中（该结构的地址也显示了出来）。注意，该命令会按照 NUMA 节点显示内存信息（本例中只有一个 NUMA 节点）。由于是系统分区，因此与已用、空闲以及总内存有关的数据应该与任务管理器或 Process Explorer 等工具中相应的值一致。我们还可以使用常规的 dt 命令来查看 MI\_PARTITION 结构。

该功能未来的使用场景可能会用于特定进程（借助作业对象），通过相关分区使其更充分地利用内存分区能力，例如对物理内存获得独占式控制。Windows 10 创意者更新中，就借此实现了游戏模式这种场景（游戏模式的相关内容参见卷 2 第 8 章）。

## 5.17 内存联合

内存管理器会使用多种机制尽可能节约物理内存用量，例如在映像之间共享页面，对数据页使用写入时复制，以及内存压缩。本节我们将讨论一种名为内存联合（memory combining）的机制。

该机制的原理很简单:在物理内存中查找相同页面，并将其联合为一个页面，进而移除其他重复的副本。但是很明显，为此首先需要解决如下几个问题。

(1) 哪些页面是进行联合的“最佳”候选页面？

(2) 什么时候最适合发起内存联合？

(3) 到底是以特定进程、某个内存分区，还是以系统整体为目标进行联合？

(4) 如何能让联合过程尽可能快速, 不至于对代码的正常执行产生影响?

（5）如果一个联合后的可写页面稍后被某个“客户”修改了，如何为其提供一个私有副本？

本节将解答这些问题，先从最后一个问题开始。此处使用了写入时复制机制:只要联合后的页面没有被写入，那么什么都不用做。如果有进程试图写入这样的页面，则为发起写操作的进程创建一个私有副本，然后移除新分配的私有页面所包含的写入时复制标志。

## #

注意 页面联合可禁用，为此请在注册表 HKLM\System\CurrentControlSet\Control\Session Manager\Memory Management 键下创建一个名为 DisablePageCombining 的 DWORD 值，并将其数值设置为 1。

注意 本节中，CRC 和 “散列” 这两个术语的使用是可互换的。它们均代表一个在统计学上（大概率）唯一的 64 位编号，可借此引用页面的内容。

内存管理器的初始化例程 MmlnitSystem 负责创建系统分区（有关内存分区的介绍见 5.16 节）。在用于描述分区的 MI\_PARTITION 结构内部存在由 16 个 AVL 树组成的数组，该数组可用于识别重复的页面。这个数组将按照联合后的页面的 CRC 值的最后 4 位进行排序。稍后将介绍算法中对这种分类的运用。

有两种成为通用页面的特殊页面类型。其中一类包含所有 0 字节，另一类包含所有 1 字节（使用字节 0xFF 填充），它们的 CRC 只需要计算一次，结果会被存储起来。在扫描页面内容时可以非常容易地找出此类页面。

在发起内存联合时，将使用 SystemCombinePhysicalMemoryInformation 系统信息类调用 NtSetSystemInformation 原生 API。调用方的令牌必须具备 SeProfileSingleProcessPrivilege 特权，通常本地管理员组可获得该特权。为该 API 提供的参数可通过配合使用不同标志提供下列选项。

(1) 针对完整（系统）分区或仅当前进程执行内存联合。

(2) 搜索通用页面（全 0 或全 1），对其进行联合，或忽略内容联合任何重复的页面。

输入结构也提供了一种可传入的可选事件句柄，如果（由其他线程）发送了信号，将会忽略页面联合。目前 Superfetch 服务（见 5.19 节）就具备这样的特殊线程，该线程运行在低优先级（4）下，可在用户离开时，或在用户忙碌时（每 15min 一次），对整个系统分区发起内存联合。

在 Windows 10 创意者更新中，如果物理内存数量超过 3.5GB（3584MB），大部分由 Svchost 承载的系统内置服务会为每个服务使用一个 Svchost 承载进程。这会导致系统默认就包含大量此类进程，但消除了服务之间相互影响（例如影响稳定性或安全性）的可能性。在这种情况下，服务控制管理器（SCM）会使用内存联合 API 的一个新选项，并使用运行在基本优先级 6 下的线程池计时器（ScPerformPageCombineOnServiceImages 例程）对每个 Svchost 进程发起一次内存联合，这种操作每 3min 进行一次。这种做法意在让物理内存的用量能够小于原本使用较少 Svchost 实例时的用量。但是要注意，非 Svchost 服务以及使用每个用户或私有用户账户运行的服务不进行页面联合。

MiCombineIdenticalPages 例程是页面联合过程的真正入口点。对于内存分区的每个 NUMA 节点，该例程会分配一个页面列表及 CRC，并将其存储在页面联合支持（Page Combing Support，PCS）结构中，该结构管理着页面联合操作所需的全部信息。（也是该结构保存了前文提到的 AVL 树数组。）发出申请的线程将实际处理联合操作，该线程会在当前 NUMA 节点所属的 CPU 上运行，如果有必要，还会更改其相关性。为了更清楚、简单地阐述，我们会将内存联合算法划分为 3 个阶段:搜索、分类和页面共享。下文将假设需要对所有页面（而非仅是通用页面）进行完整的页面联合（而非仅针对当前进程）。其他情况与这种假设时的情况基本类似，但更简单一些。

## 5.17.1 搜索阶段

这个初始阶段的目标在于计算所有物理页面的 CRC。算法会分析活动、已修改、待命列表中的每个物理页面，但会跳过零化和空闲页面（因为它们实际上未被使用）。

适合进行内存联合的页面应符合这些特点:是活动的非共享页面，属于某个工作集，不应映射至页面结构。候选页面甚至可以处于待命或已修改状态，但引用计数器的值必须为0。基本上，系统会识别出3类可联合页面:用户进程、换页池以及会话空间。其他类型的页面会被跳过。

为了正确计算这些页面的 CRC，系统会使用一个新的系统 PTE 将物理页面映射至系统地址（因为进程上下文很可能与调用线程的上下文不同，所以在用户模式低位地址下这些页面可能无法访问）。随后，会使用一种自定义算法（MiComputeHash64 例程）计算页面的 CRC 并释放系统 PTE（至此，这些页面已从系统地址空间中撤销了映射）。

## 页面散列算法

系统用于计算 8 字节页面散列（CRC）的算法如下:两个 64 位大质数相乘，结果用作起始散列。随后从后向前扫描页面内容，该算法会在每个周期创建 64 字节的散列。目标页面每次读取的 8 字节值会与起始散列相加，随后将散列向右旋转一个质数位（先是 2，随后是 3、5、7、11、13、17 和 19）。完成一个页面的散列计算需要执行 512 次内存访问操作（4096/8）。

## 5.17.2 分类阶段

当属于同一个 NUMA 节点的所有页面散列成功计算完成后，算法将执行第二部分操作。该阶段的目标在于处理列表中的每个 CRC/PFN 项，并将其按照策略化的方式进行整理。页面共享算法必须将进程上下文切换的次数降至最低，并且必须能尽可能快速地完成。

MiProcessCrcList 例程首先会按照散列对 CRC/PFN 列表进行排序（使用一种快速排序算法)。此时会使用另一个重要的数据结构——联合块（combine block）跟踪所有共享相同散列的页面，更重要的是，需要借助该结构存储新的原型 PTE，该原型 PTE 会映射至联合后的新页面。新排序后的列表中，每个 CRC/PFN 项将按顺序处理。系统需要确认当前散列是否为通用的（属于零化或完全填充的页面），以及是否等于上一个或下一个散列（别忘了该列表的排序方式）。如果上述情况均不满足，系统会检查 PCS 结构中是否已经具备联合块。如果存在联合块，这意味着上一次执行该算法时，或者系统的其他节点已经发现了联合的页面；如果不存在联合块，则意味着该 CRC 是唯一的，该页面无法被联合，算法会转为继续处理列表中的下一个页面。

如果所发现的通用散列以前从没见过，该算法会新分配一个空的联合块（供主 PFN 使用），并将其插入实际负责页面共享的代码（见下一个阶段）所用的列表中。如果该散列已经存在（页面非主副本），则会将相应联合块的引用加入当前 CRC/PFN 项。

至此，该算法已经准备好了页面共享算法所需的全部数据:联合块列表（其中存储了主物理页面及其原型 PTE）、CRC/PFN 项列表（按照拥有者工作集进行排序），以及存储新生成的共享页面所需的一些物理内存。

随后该算法会获取物理页面的地址（该地址应该是存在的，因为 MiCombineIdenticalPages 例程已经执行过初始检查），并搜索用于存储属于特定工作集的所有页面的数据结构（从现在开始我们将该结构称为 WS CRC 节点）。如果该结构不存在，则会分配新的结构并插入另一个 AVL 树中。在 WS CRC 节点内部，页面 CRC/PFN 和虚拟地址会链接在一起。

与页面识别有关的工作全部完成后，系统会（使用 MDL）为新生成的主共享页面分配物理内存，并处理每个 WS CRC 节点。但出于性能方面的考虑，位于节点内部的候选页面会按照其原始虚拟地址排序。至此系统已经准备好执行实际的页面联合操作了。

## 5.17.3 页面联合阶段

页面联合阶段首先从包含特定工作集所属全部页面的 WS CRC 节点结构开始，将会处理所有适合联合的候选页面，并会使用一个空闲联合块列表来存储原型 PTE 和实际的共享页面。该算法会附加至目标进程，并锁定其工作集（将 IRQL 提升至分派级别）。借此无须重映射即可直接读写每个页面。

算法会处理列表中的每个 CRC/PFN 项，但因为它运行在分派级别的 IRQL 下，执行过程可能需要一定时间，所以会首先检查处理器队列中是否有 DPC 或已调度的项（为此需要调用 KeShouldYieldProcessor），随后才会分析下一个项。如果答案为 “是”，算法会继续进行自己的工作并通过必要的措施来维持自己的状态。

实际的页面共享策略期待着如下3种可能的场景。

(1) 页面为活动状态且有效, 但只包含 0 , 此时并不进行联合, 而是使用 “需要 0 ” PTE 替换其原本的 PTE。你应该还记得, 这也是常规 VirtualAlloc 类内存分配的初始状态。

（2）页面为活动状态且有效，但并未零化，意味着页面需要共享。算法会检查是否可以将该页面提升为主（master）页面:如果 CRC/PFN 项包含指向有效联合块的指针，意味着这并非主页面；否则页面可以看作主副本。随后将重新检查主页面散列并分配一个用于共享的新物理页面；否则将使用现有联合块（并递增其引用计数）。至此，系统已经准备好将私有页面转换为共享页面，并调用 MiConvertPrivateToProto 例程执行相关工作。

(3) 页面位于已修改或待命列表中。此时会将其作为有效页面映射至系统地址，并重新计算其散列。算法会执行与上一个场景相同的操作，但唯一的差异在于会使用 MiConvert-StandbyToProto 例程将 PTE 从共享转换为原型。

当前页面的共享操作完成后，系统会将主副本的联合块插入 PCS 结构。这一点很重要，因为联合块会成为每个私有 PTE 和联合后页面之间的桥梁。

## 5.17.4 从私有到共享 PTE

MiConvertPrivateToProto 的目标在于转换活动和有效页面的 PTE。如果该例程检测到联合块内部的原型 PTE 为 0，这意味着必须创建主页面（以及主共享原型 PTE）。随后它会将空闲物理页面映射至系统地址，并将私有页面的内容复制到新的共享页面中。在实际创建共享 PTE 之前，系统可能会释放任何保留的页面文件（见 5.13.5 节）并填入共享页面的 PFN 描述符。共享的 PFN 已经设置了原型位，并且其 PTE 帧指针会指向包含该原型 PTE 的物理页面所对应的 PFN。更重要的是，这里还会通过一个 PTE 指针指向联合块内部的 PTE，但其第 63 位会被设置为 0。这意味着在告诉系统，该 PFN 属于一个已经被联合的页面。

随后，系统需要修改私有页面的 PTE，使其目标 PFN 设置为共享的物理页面，并将其保护掩码更改为写入时复制，同时将私有页面 PTE 标记为有效。联合块内部的原型 PTE 也会被标记为有效的硬件 PTE，因为其内容与私有页面的新 PTE 完全相同。最后，为私有页面分配的页面文件空间会被释放，私有页面的原始 PFN 会被标记为已删除。此外，TLB 缓存将被刷新，私有进程工作集的大小将会减小一个页面。

对于另一种情况（联合块内部的原型 PTE 非 0），这意味着该私有页面应该是某个主页面的副本。此时只需要转换该私有页面的活动 PTE。共享页面的 PFN 将被映射至系统地址，随后会对比两个页面的内容。这一点很重要，因为 CRC 算法一般来说并不生成唯一值。如果两个页面不匹配，函数会停止处理并返回；否则会撤销对共享页面的映射，将共享 PFN 的页面优先级设置为两者中较高的值。仅存在一个主页面时的情况如图 5-91 所示。

![](images/page_398_image_8.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["进程A"] --> B["PTE"]
  B --> C["PTE地址：0x7fffb284`74a09f48\n共享计数=1\n活动，共享，已联合"]
  D["联合块"] --> E["原型PTE\nPFN=0x7ffd0\n有效，写入时复制"]
  B -.-> F["PFN=0x7ffd0\n有效，写入时复制"]
```
</details>

图5-91 联合后的主页面

算法随后会计算需要插入进程私有页表中的无效软件原型 PTE。为此，需要读取映射至共享页面（位于联合块中）的硬件 PTE 地址，对其移位并设置 Prototype 和 Combined 位。随后会检查该私有 PFN 的共享计数是否为 1。如果不为 1，后续处理将被忽略。算法会在进程的私有页表中写入新的软件 PTE，并递减原私有 PFN 页表的共享计数（注意，

活动的 PFN 始终有指向其页表的指针)。目标进程的工作集大小会减小一个页面，TLB 将被刷新。原先的私有页面会被改为转换状态，其 PFN 会被标记为已删除。图 5-92 展示了两个页面，其中新页面指向原型 PTE，但该 PTE 尚未变为有效状态。

![](images/page_399_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph ProgramA["进程A"]
    A1["模块 A"]
    A2["模块 B"]
    A3["模块 B (或A)"]
  end

  subgraph ParallelBlock["联合块"]
    PTE["PTE\n无效，已联合\n原型地址:\nFFFFB28474A09F80"]
    PTE_1["原型PTE\n有效，PFN=0x7ffd0\n写入时复制"]
  end

  subgraph TerminalBlock["PFE项"]
    T1["PTE地址：0x7fffb284`74a09f48\n共享计数=1\n活动，共享，已联合"]
  end

  A1 -->|"有效，写入时复制"| T1
  A2 -->|"无效，已联合\n原型地址:\nFFFFB28474A09F80"| PTE_1
  PTE_1 -->|"写入时复制"| T1
  T1 -->|"共享计数=1\n活动，共享，已联合"| TerminalBlock
```
</details>

图 5-92 在模拟页面错误前联合的页面

最后，系统会使用另一种方法来模拟页面错误，借此防止对共享页面进行工作集修剪。这种方法会让共享 PFN 的共享计数再次递增，并且在进程试图读取共享页面时不产生页面错误。结果私有 PTE 会再次成为有效的硬件 PTE。对第二个页面进行软错误的效果如图 5-93 所示，这会使其有效并导致共享计数增加。

![](images/page_399_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Program["进程A"]
  A1["页面"] --> A2["PTE"]
  A3["页面"] --> A4["PTE"]
  A5["页面"] --> A6["PTE地址：0x7fffb284^74a09f48\n共享计数=2\n活动，共享，已联合"]
  end

  subgraph Process["PTE"]
  P1["PFN=0x7ffd0\n有效，写入时复制"] --> P2["PTE地址：0x7fffb284^74a09f48\n共享计数=2\n活动，共享，已联合"]
  end

  subgraph System["联合块"]
  S1["原型PTE\n有效， PFN=0x7ffd0\n写入时复制"] --> S2["PTE地址：0x7fffb284^74a09f48\n共享计数=2\n活动，共享，已联合"]
  end

  A1 -.-> P1
  A2 -.-> P2
  P1 --> P2
  P2 --> S1
  S1 --> S2
```
</details>

图 5-93 在模拟页面错误后联合的页面

## 5.17.5 联合页面的释放

当系统需要释放某个特定虚拟地址时，首先会定位映射至该地址的 PTE 的地址。联合页面指向的 PFN 已经设置了 Prototype 和 Combined 位，因此联合 PFN 的释放请求可以用与原型 PFN 完全相同的方式管理。唯一的差异在于，系统（如果已经设置了联合位）会在处理完原型 PFN 后调用 MiDecrementCombinedPte。

MiDecrementCombinedPte 是一个简单的函数，主要用于递减原型 PTE 联合块的引用计数。（注意，截至目前，PTE 依然处于转换状态，因为内存管理器已经解除了对其所指向物理页面的引用。而该物理页面的共享计数已经被归零，因此系统将该 PTE 设置为转换状态。）如果引用计数归零，原型 PTE 将会被释放，物理页面会被放入空闲列表，而联合块会返回到内存分区 PCS 结构的联合空闲列表中。

## 实验:内存联合

在这个实验中，我们将看到内存联合的效果。请执行如下操作。

（1）启动一个以虚拟机为目标的内核调试会话（见第4章）。
（2）从本书的随附资源中复制 MemCombine32.exe（针对 32 位目标）/MemCombine64.exe（针对 64 位目标）和 MemCombineTest.exe 可执行文件到目标计算机。
（3）在目标计算机上运行 MemCombineTest.exe。应当能看到图 5-94 所示的结果。

![](images/page_400_image_10.webp)

<details>
<summary>text_image</summary>

PID: 1832 (0x728)
Allocated buffers and filled both with same random pattern.
buffer 1: 0x00890000
buffer 2: 0x00890000
Press any key to make a change to the first page of the first buffer...
</details>

图 5-94 在目标计算机上运行 MemCombineTest.exe

(4) 留意图 5-94 所示的两个地址。这是两个缓冲区，其中填充了随机生成且重复的字节模式，因此每个页面都有了相同内容。

(5) 在调试器中中断，找到 MemCombineTest 进程。

```txt
0: kd> !process 0 0 memcombinetest.exe
PROCESS ffffe70a3cb29080
    SessionId: 2  Cid: 0728     Peb: 00d08000   ParentCid: 11c4
    DirBase: c7c95000   ObjectTable: ffff918ede582640   HandleCount: <Data Not
Accessible>
    Image: MemCombineTest.exe
```

(6) 切换至找到的进程。

```txt
0: kd> .process /i /r ffffe70a3cb29080
You need to continue execution (press 'g' <enter>) for the context
to be switched. When the debugger breaks in again, you will be in
the new process context.
0: kd> g
Break instruction exception - code 80000003 (first chance)
nt!DbgBreakPointWithStatus:
fffff801'94b691c0 cc          int     3
```

(7) 使用!pte 命令定位存储了两个缓冲区的 PFN。

```txt
0: kd> !pte b80000
VA 0000000000b80000
PXE at FFFFA25128944000    PPE at FFFFA25128800000    PDE at
FFFFFA25100000028    PTE at FFFFA20000005C00
contains 00C0000025BAC867 contains 0FF00000CAA2D867 contains
00F000003B22F867 contains B9200000DEDFB867
pfn 25bac      ---DA--UWEV pfn caa2d     ---DA--UWEV pfn 3b22f     ---DA--
UWEV   pfn dedfb       ---DA--UW-V

0: kd> !pte b90000
VA 0000000000b90000
PXE at FFFFA25128944000    PPE at FFFFA25128800000    PDE at
FFFFFA25100000028    PTE at FFFFA20000005C80
contains 00C0000025BAC867 contains 0FF00000CAA2D867 contains
00F000003B22F867 contains B9300000F59FD867
pfn 25bac      ---DA--UWEV pfn caa2d     ---DA--UWEV pfn 3b22f     ---DA--
UWEV pfn f59fd       ---DA--UW-V
```

(8) 注意两个 PFN 值是不同的, 意味着这些页面映射到了不同的物理地址。恢复目标的运行。
（9）在目标计算机上打开一个提升后的命令行窗口，进入复制的 MemCombine (32/64) 所在目录并运行该工具。该工具会强制进行完整内存联合，整个过程可能需要几秒。
(10) 完成后, 继续在调试器内中断。重复上述第 (6) 和第 (7) 步, 应该能看到 PFN 发生了变化。

```txt
kd> !pte b80000
VA 0000000000b80000
PXE at FFFFA25128944000    PPE at FFFFA25128800000    PDE at
FFFFA25100000028    PTE at FFFFA20000005C00
contains 00C0000025BAC867 contains 0FF00000CAA2D867 contains
00F000003B22F867 contains B9300000EA886225
pfn 25bac      ---DA--UWEV pfn caa2d      ---DA--UWEV pfn 3b22f   ---DA--
UWEV pfn ea886        C---A--UR-V

kd> !pte b90000
VA 0000000000b90000
PXE at FFFFA25128944000    PPE at FFFFA25128800000    PDE at
FFFFA25100000028    PTE at FFFFA20000005C80
contains 00C0000025BAC867 contains 0FF00000CAA2D867 contains
00F000003B22F867 contains BA600000EA886225
pfn 25bac      ---DA--UWEV pfn caa2d      ---DA--UWEV pfn 3b22f   ---DA--
UWEV pfn ea886        C---A--UR-V
```

(11) 这次两个 PFN 值相同了, 意味着页面已经映射至物理内存中同一个地址。另外注意 PFN 中的 C 标志, 该标志代表写入时复制。
（12）恢复目标的运行并在 MemCombineTest 窗口中按任意键。这样会更改第一个缓冲区中的一个字节。
（13）再次在调试器内中断，并再次重复上述第（6）步和第（7）步。

```txt
1: kd> !pte b80000
```

```txt
VA 0000000000b80000
PXE at FFFFA25128944000    PPE at FFFFA25128800000    PDE at
FFFFA25100000028    PTE at FFFFA20000005C00
contains 00C0000025BAC867 contains 0FF00000CAA2D867 contains
00F000003B22F867 contains B9300000813C4867
pfn 25bac     ---DA--UWEV pfn caa2d      ---DA--UWEV pfn 3b22f   ---DA--
UWEV pfn 813c4       ---DA--UW-V

1: kd> !pte b90000
VA 0000000000b90000
PXE at FFFFA25128944000    PPE at FFFFA25128800000    PDE at
FFFFA25100000028    PTE at FFFFA20000005C80
contains 00C0000025BAC867 contains 0FF00000CAA2D867 contains
00F000003B22F867 contains BA60000EA886225
pfn 25bac     ---DA--UWEV pfn caa2d      ---DA--UWEV pfn 3b22f   ---DA--
UWEV pfn ea886       C---A--UR-V

(14) 第一个缓冲区的 PFN 有变化, 写入时复制标志被移除。页面已更改并重新放到物理内存中一个不同的地址。
```

## 5.18 内存飞地

在进程内部执行的线程可以访问整个进程的地址空间（由页面保护机制所决定，并且可更改）。大部分时候这种能力都是我们所期待的，然而如果恰巧有恶意代码将自己注入进程，它就有了相同权力，可以自由地读取可能包含敏感信息的数据，甚至可能更改这些数据。

Intel 开发了一种名为 Intel 软件防护扩展（Software Guard Extensions，SGX）的技术，该技术可用于创建受保护的内存飞地（memory enclave），这是位于进程地址空间中的一个安全区域，其中的代码和数据可受到 CPU 保护，防止代码在飞地之外运行。与之相对的，飞地内部运行的代码（通常）可以完整访问飞地外部的进程地址空间。很明显，这种访问保护也可以扩展给其他进程，甚至内核模式下运行的代码。简化后的内存飞地示意如图 5-95 所示。

![](images/page_402_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["受保护飞地\n受保护数据"] --> B{"是否已访问"}
  B -->|是| C["代码"]
  B -->|否| D["数据"]
  C --> E{"可访问"}
  E -->|是| D
  E -->|否| F["不可访问"]
```
</details>

图 5-95 简化后的内存飞地示意

第六代酷睿处理器（“Skylake”）和后续产品可支持 Intel SGX。Intel 还为应用程序开发者提供了可在 Windows 7 和后续版本（仅限 64 位）使用的 SDK。从 Windows 10 版本 1511 和 Windows Server 2016 开始，Windows 使用 Windows API 函数提供了一种抽象，因此无须再使用 Intel 的 SDK。其他 CPU 供应商以后可能也会开发类似的解决方案，这些方案也将由相同的 API 支持，这就为应用程序开发者创建和写入飞地提供了一种相对可移植的层。

![](images/page_402_image_9.webp)

注意 并非所有第六代酷睿处理器均支持 SGX。为了正确使用 SGX，系统可能需要进行必要的 BIOS 更新。详情请参阅 Intel SGX 文档或访问 Intel SGX 网站。

![](images/page_403_image_2.webp)

注意 截至撰写本文时，Intel 提供了两种版本的 SGX（1.0 和 2.0 版）。Windows 目前仅支持 1.0 版。版本之间的差异已超出了本书的范围，详情请查阅 SGX 文档。

![](images/page_403_image_4.webp)

注意 目前的 SGX 版本不支持位于 Ring 0（内核模式）的飞地，仅支持位于 Ring 3（用户模式）的飞地。

## 5.18.1 编程接口

从应用程序开发者的角度来看，飞地的创建和使用涉及下列步骤。

（1）初始时，程序应调用 IsEnclaveTypeSupported 来判断系统是否支持内存飞地，并传递代表所支持飞地技术的值，目前该值只能使用 ENCLAVE\_TYPE\_SGX。
（2）随后可调用 CreateEnclave 函数新建一块飞地，而具体可用的参数与 VirtualAllocEx 类似。举例来说，可以在与调用方进程不同的其他进程中创建飞地。但该函数的复杂之处在于需要提供一个与特定供应商相关的配置结构，对于 Intel 的 CPU，这是一种名为 SGX 飞地控制结构（SGX Enclave Control Structure，SECS）、大小为 4KB 的数据结构，但微软对其并未进行明确的定义。相反，开发者需要根据所用的具体技术以及相关文档中的定义创建自己的结构。
（3）空的飞地创建完成后，需要从飞地外部向其中填充代码和数据。为此需要调用LoadEnclaveData，此时将使用对飞地而言属于“外部”的内存将数据复制到飞地内部。为了填充所需内容，可能需要多次调用LoadEnclaveData。
（4）最后需要“激活”飞地，这是通过 InitializeEnclave 函数实现的。随后被标记为可在飞地内部执行的代码就可以开始执行了。
（5）然而，在飞地内部执行代码的做法并未包含在 API 中。此时需要直接使用汇编语言。EENTER 指令会将执行转换至飞地内部，EEXIT 指令会导致调用该函数时返回。飞地的执行还可通过异步飞地退出（Asynchronous Enclave Exit，AEX）进行异常终止，例如在遇到页面错误时。具体细节已超出了本书的范围，因为这些技术与 Windows 本身并无太大关系。详情请参阅 SGX 文档。
（6）最后，为了摧毁飞地，可以针对通过 CreateEnclave 获得的指向飞地的指针使用常规的 VirtualFree(Ex)函数。

## 5.18.2 内存飞地的初始化

引导过程中，Winload（Windows 引导加载器）会调用 OslEnumerateEnclavePageRegions，后者首先会使用 CPUID 指令检查系统是否支持 SGX。如果支持，则会发出指令枚举飞地页面缓存（Enclave Page Cache，EPC）描述符。EPC 是进程提供的，用于创建和使用飞地的受保护内存。对于枚举的每个 EPC，OslEnumerateEnclavePageRegions 会调用 BlMmAdd-EnclavePageRange，将页面范围信息以及 LoaderEnclaveMemory 类型的值加入一个排序后的内存描述符列表。该列表最终会存储在 LOADER\_PARAMETER\_BLOCK 结构的 MemoryDescriptorListHead 成员中，该结构主要用于将信息从引导加载器传递到内核。

在第 1 阶段的初始化过程中, 会调用内存管理器例程 MiCreateEnclaveRegions 为已经发现的飞地区域创建一个 AVL 树（借此即可在需要时快速查询），该树存储在 MiState. Hardware.EnclaveRegions 数据成员中。内核会添加一个新的飞地页面列表，并将一个特殊标志传递给启用了 MiInsertPageInFreeOrZeroedList 的功能，以便它们能够使用这个新列表。然而由于内存管理器的列表标识符已经不足了（共 3 位，最多容纳 8 个值，都已经被占用了），内核实际上会将这些页面识别为“坏的”页面并产生页面换入错误。内存管理器知道永远不应使用坏的页面，因此将飞地页面视作“坏的”可以保证这些页面不被常规的内存管理操作所使用，因而这些页面也会位于“坏的”页面列表中。

## 5.18.3 飞地的构造

CreateEnclave API 最终会调用内核中的 NtCreateEnclave。如上所述，此时必须传入一个 SECS 结构，Intel SGX 的该结构见表 5-26。

表 5-26 SECS 结构布局

| 字段 | 偏移量(字节) | 大小(字节) | 描述 |
| --- | --- | --- | --- |
| SIZE | 0 | 8 | 飞地大小的字节数,必须为2的幂 |
| BASEADDR | 8 | 8 | 飞地基准线性地址必须与大小自然对齐 |
| SSAFRAMESIZE | 16 | 4 | 页面中一个 SSA 帧的大小(包括 XSAVE、pad、GPR和条件式 MISC) |
| MRSIGNER | 128 | 32 | 使用公钥扩展过的测量寄存器(measurement register),可用于对飞地进行验证。相应的格式信息请参阅 SIGSTRUCT |
| RESERVED | 160 | 96 |  |
| ISVPRODID | 256 | 2 | 飞地的产品 ID |
| ISVSVN | 258 | 2 | 飞地的安全版本号(SVN) |
| EID | 取决于具体实现 | 8 | 飞地的标识符 |
| PADDING | 取决于具体实现 | 352 | 签名的铺垫(padding)模式(用于密钥派生字符串) |
| RESERVED | 260 | 3836 | 包含 EID、其他非零保留字段以及必须为零的字段 |

NtCreateEnclave 首先检查 AVL 树的根来判断系统是否支持飞地（而非使用更底层的 CPUID 指令）。随后会创建所传入结构的副本（类似内核函数从用户模式获取数据时的常规做法），如果飞地将要创建到的进程并非调用方进程，那么它会附加至目标进程（KeStackAttachProcess）。随后它会将控制权传递给 MiCreateEnclave 开始执行相关工作。

MiCreateEnclave 要做的第一件事是分配地址窗口扩展（Address Windowing Extension, AWE）信息结构，这个结构也会被 AWE API 使用。这是因为，与 AWE 功能类似，飞地也允许用户模式应用程序直接访问物理页面（也就是说，这种物理页面其实就是根据前文所述检测机制发现的 EPC 页面）。当用户模式应用程序在任何时候对物理页面具备此类直接控制时，还必须使用 AWE 数据结构和锁。该数据结构会存储在 EPROCESS 结构的 AweInfo 字段内。

随后，MiCreateEnclave 调用 MiAllocateEnclaveVad 分配飞地类型的 VAD，借此描述该飞地的虚拟内存范围。这个 VAD 会被设置 VadAwd 标志（所有 AWE VAD 均会设置），此外还会额外设置一个 Enclave 标志，借此将其与真正的 AWE VAD 区分开来。最后，在 VAD 分配过程中，还将为飞地内存选择用户模式的地址（如果最初的 CreateEnclave 调用未明确指定的话）。

接下来，无论飞地大小或初始提交是多少，MiCreateEnclave 都会获取飞地页面。这是因为，根据 Intel SGX 文档所述，所有飞地必须至少有一个相关联的单页控制结构。可以使用MiGetEnclavePage 获取这个必需的分配。该函数可以扫描前文提到的飞地页面列表，并按需从中提取单页。该操作返回的页面会使用飞地 VAD 中所存储的系统 PTE 进行映射，随后 MiInitializeEnclavePfn 函数设置相关 PFN 数据结构并将其标记为 Modified 以及 ActiveAndValid。

我们无法通过任何 “位” 帮助自己区分飞地 PFN 与其他活动的内存区域（如非换页池）。为此需要使用飞地区域 AVL 树，此外，内核可以使用 MI\_PFN\_IS\_ENCLAVE 函数在需要时检查某个 PFN 是否实际描述了一个 EPC 区域。

PFN 初始化完成后，系统 PTE 会转换为一个最终的全局内核 PTE，并计算出其虚拟地址。MiCreateEnclave 最后会调用 KeCreateEnclave，由该函数执行底层的内核飞地创建操作，包括与实际的 SGX 硬件实现进行通信。KeCreateEnclave 的另一个职责是:如果调用方未指定基址，则填充 SECS 结构所必需的基址，因为只有在 SECS 结构中设置了该基址后，才能与 SGX 硬件通信进而创建飞地。

## 5.18.4 将数据载入飞地

飞地创建完毕后，该向其中载入信息了。该工作主要由 LoadEnclaveData 函数负责。这个函数实际上只是将请求转发给底层执行函数 NtLoadEnclaveData。后者类似于内存复制操作与某些 VirtualAlloc 属性（如页面保护）的组合。

如果使用 CreateEnclave 创建的飞地还不包含任何已提交的飞地页面, 那么必须首先获得这样的页面, 这会导致将清零后的内存加入飞地, 随后即可从飞地之外向其中填充非零内存。如果传入了初始的提交前初始大小, 就可以从飞地之外的非零内存向飞地的页面中直接填充。

飞地内存是通过 VAD 描述的，因此很多传统的内存管理 API 同样适用，至少部分是可以使用的。例如，针对这样的地址配合 MEM\_COMMIT 标志调用 VirtualAlloc（最终将止于 NtAllocateVirtualMemory）会导致调用 MiCommitEnclavePages，进而即可验证新页面的保护掩码是否兼容（例如可能是读、写或执行的组合，不包含任何特殊的缓存或写联合标志）；随后则会调用 MiAddPagesToEnclave，将指针、VirtualAlloc 指定的保护掩码，以及被提交的虚拟地址范围对应的 PTE 地址传递给与该地址范围关联的飞地 VAD。

MiAddPagesToEnclave 首先会检查该飞地 VAD 是否有现有的相关联 EPC 页面，以及是否有数量多到可满足该提交的 EPC 页面。如果没有，则会调用 MiReserveEnclavePages 获取足够数量的页面。MiReserveEnclavePages 会查看当前飞地页面列表并计算页面总数。如果处理器无法提供足够数量（该信息来自系统引导时获取的数值）的物理 EPC 页面，该函数将会失败。否则会循环调用 MiGetEnclavePage 获取所需数量的页面。

对于所获得的每个 PFN 项，还会被链接至飞地 VAD 的 PFN 数组中。基本上，这意味着一旦某个飞地 PFN 被从飞地页面列表中移除并转为活动状态，飞地 VAD 将充当活动飞地 PFN 列表。

获得了所需数量的已提交页面后，MiAddPagesToEnclave 会将传递给 LoadEnclaveData 的页面保护属性转换为 SGX 中的等价属性。随后将保留适当数量的系统 PTE 以便为自己所需的每个 EPC 页面存储换页信息。借助这些信息，即可最终调用 KeAddEnclavePage，进而调用 SGX 硬件执行实际的页面添加工作。

PAGE\_ENCLAVE\_THREAD\_CONTROL 是一个特殊的页面保护属性，该属性代表了具备该属性的内存是用于由 SGX 定义的线程控制结构（Thread Control Structure，TCS）

的。每个 TCS 代表可在飞地中独立执行的一个线程。

NtLoadEnclaveData 会验证参数，随后调用 MiCopyPagesIntoEnclave 执行实际工作，这可能需要按照前文所述的那样获取已提交的页面。

## 5.18.5 飞地的初始化

当飞地创建完成并且装入数据后，在其中的代码可以真正执行之前，还有最后一个步骤需要完成——必须调用 InitializeEnclave 以通知 SGX 飞地已经处于最终状态，可以开始执行了。InitializeEnclave 需要传入两个与 SGX 有关的结构（SIGSTRUCT 和 EINITTOKEN，详见 SGX 文档）。

InitializeEnclave 调用的执行体函数 NtInitializeEnclave 会执行一些参数验证工作，并确保所获得的飞地 VAD 具备正确的属性，随后将这些结构一路传递给 SGX 硬件。注意，飞地只能初始化一次。

最后一步还将使用 Intel 汇编指令 EENTER 启动代码的执行(详情同样请参阅 SGX 文档)。

## 5.19 前瞻性内存管理（SuperFetch）

之前我们讨论的均为按需换页模式的传统操作系统内存管理机制，这类机制包含类似簇集和预取之类的高级技术，这样即可在出现按需换页错误时尽可能优化磁盘 I/O。不过客户端版本的 Windows 在物理内存管理方面还包含了一个重要的改进，即 SuperFetch 的实现。这是一种通过文件访问信息历史记录以及前瞻性内存管理方式实现的、增强的“最近最少访问（least-recently accessed）”内存管理架构。

老版本 Windows 对待命列表的管理存在两个局限。首先，页面优先级只依赖于进程最近的历史行为，无法预测进程未来的内存需求。其次，可供划分优先级的数据仅限于特定进程在特定时点所拥有的页面列表。这些不足之处可能导致类似这样的场景:计算机在短时间内无人使用，但在这期间运行了内存密集型系统应用程序（例如进行反病毒扫描或磁盘碎片整理），随后会导致后续的交互式应用程序运行（或启动）卡顿。如果用户主动运行数据密集型或内存密集型应用程序，随后转为使用其他应用程序，也会遇到类似的情况，即其他程序的响应性会大幅降低。

出现这种性能降低的情况主要是因为内存密集型应用程序迫使其他活跃应用程序已缓存在内存中的代码和数据被内存密集型活动所覆盖，随后当这些应用程序需要从磁盘请求自己的数据和代码时，运行过程当然会显得不够流畅。客户端版本的 Windows 通过 SuperFetch 技术很好地解决了这个问题。

## 5.19.1 组件

SuperFetch 涉及多个需要紧密配合的组件，借此即可前瞻性地管理内存，并尽可能降低了 SuperFetch 执行自身工作时可能对用户活动产生的影响。该技术涉及的组件如下。

（1）跟踪器。跟踪器机制是内核组件（Pf）的一部分，可供 SuperFetch 随时查询与页面使用、会话及进程有关的详细信息。SuperFetch 还会使用 FileInfo 迷你筛选器驱动程序(%SystemRoot%\System32\Drivers\Fileinfo.sys) 跟踪文件的使用情况。

(2) 跟踪收集器和处理器。该收集器会与跟踪组件配合工作, 提供与所获取到的数据有关的原始日志信息。跟踪数据会保存在内存中并交给跟踪处理器处理。随后, 跟踪处理器会将跟踪结果中的日志项转交给代理, 由代理在内存中维持历史文件 (具体描述见下文), 并在服务停止, 例如系统重新引导时将其永久保存到磁盘。
（3）代理。SuperFetch 会将文件页面访问信息保存在历史文件中，并持续记录虚拟偏移量。代理会按照一些属性对页面进行分组，例如用户活跃时的页面访问、前台进程的页面访问、用户活跃时的硬错误、应用程序启动时的页面访问，以及长时间闲置后用户返回时的页面访问。
（4）场景管理器。该组件也叫作上下文代理，管理着3个SuperFetch场景计划:休眠、待机以及快速用户切换。场景管理器内核模式的部分提供了初始化和终止场景所需的API，并负责管理当前场景状态，并将跟踪信息与这些场景进行关联。
（5）重均衡器。根据 SuperFetch 代理所提供的信息以及系统的当前状态（例如优先级页面列表状态），重均衡器（Superfetch 用户模式服务下的一个特殊代理）会查询 PFN 数据库，并根据每个页面的相关评分重新调整其优先级，进而构建出包含优先级的待命列表。重均衡器还可以向内存管理器发布命令进而修改系统中进程的工作集，这也是唯一针对系统实际执行操作的代理。其他代理只是对信息进行筛选，以供重均衡器在自己的决策中使用。除了重新划分优先级，重均衡器还会通过预取线程发起预取操作，并使用 FileInfo 和内核服务将有用的页面预载到内存中。

所有这些组件会使用内存管理器内部的设施查询 PFN 数据库中每个页面的状态详情，并查询每个页面列表和优先级列表的当前页面数量等信息。SuperFetch 多个组件的架构示意如图 5-96 所示。为了尽可能降低对用户的影响，SuperFetch 组件还会使用划分了优先级的 I/O。（I/O 优先级的相关内容参见卷 2 第 8 章。）

![](images/page_407_image_9.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph PFN_DB["PFN数据库"]
    UserData["用户数据"]
    InternalBuffer["重均衡器内核"]
    CacheOpt["内存优化器"]
    PreFetch["预取线程"]
    WorkCollect["工作集补足"]
  end

  subgraph Internal_Criteria["内核"]
    Agent1["代理"]
    Agent2["代理"]
    Agent3["代理"]
    LogiC["日志项"]
    Inference1(("内核"))
    Inference2(("内核"))
    Inference3(("内核"))
  end

  subgraph Tracking_Rec["跟踪收集器"]
    TrackList["页面访问跟踪"]
    TrackInfo["页面信息跟踪"]
    FileInfo["FileInfo Minifilter"]
  end

  subgraph Info_DB["节信息数据库"]
    PageCheck["文件键查找"]
    PageTrack["页面访问跟踪"]
  end

  UserQuery["PFN查询请求"] --> PFNDB["PFN重优化器"]
  PFNDB -->|PFN查询/设置请求| CacheMgr["内存管理器"]
  CacheMgr -->|预取请求| SupfetchPrep["Suprefetch 预取器"]
  SupfetchPrep -->|文件名-键信息| FileInfo
  FileInfo --> SupfetchTrack["Suprefetch跟踪器"]

  subgraph Internal_Criteria ["重均衡器内核"]
    direction TB
  CacheOpt --> WorkCollect
  CacheOpt --> PreFetch
  WorkCollect --> CacheOpt
  end

  subgraph Internal_Criteria ["内部资源库"]
    direction TB
  Internal_Criteria --> Agent1
  Internal_Criteria --> Agent2
  Internal_Criteria --> Agent3
  Internal_Criteria --> LogiC
  end

  subgraph Tracking_Rec
  TrackList --> PageTrack
  PageTrack --> PageDB["文件键查找"]
  PageDB --> PageDB
  end

  subgraph Internal_Criteria ["内部资源库"]
    direction TB
  Inference1 --> CacheOpt
  Inference2 --> CacheOpt
  Inference3 --> CacheOpt
  end

  subgraph Internal_Criteria ["内部资源库"]
    direction TB
  Inference1 --> Inference1
  Inference2 --> Inference2
  Inference3 --> Inference3
  end

  subgraph Internal_Criteria ["内部资源库"]
    direction TB
  Inference1 --> Inference1
  Inference2 --> Inference2
  Inference3 --> Inference3
  end
```
</details>

图 5-96 SuperFetch 多个组件的架构示意

## 5.19.2 跟踪和日志记录

SuperFetch 的大部分决策均基于自己通过集成、解析和处理原始跟踪和日志所获得的信息，因此跟踪和日志这两个组件也显得至关重要。在某些方面，跟踪有点类似于 ETW，因为同样会使用遍及整个系统不同位置的代码中的触发器生成事件。但跟踪也可以配合系统已经提供的各类设施协同进行，例如电源管理器通知、进程回调、文件系统筛选等。跟踪器还会使用内存管理器中原有的传统页面老化机制，以及应用于 SuperFetch 的新的工作集老化和访问跟踪机制。

SuperFetch 会持续进行跟踪并持续从系统查询跟踪数据，进而通过内存管理器的访问位跟踪和工作集老化机制来跟踪页面的使用和访问情况。为了追踪与文件有关的信息（这些信息和页面使用情况同样重要，借此才能对缓存中的文件数据划分优先级），SuperFetch 会利用现有的筛选器功能以及新增的 FileInfo 驱动程序。（筛选器驱动程序的相关内容参见第 6 章。）该驱动程序位于文件系统设备栈内，可在数据流的层面上监视对文件的访问和更改，借此即可更细致地理解文件的访问情况。（NTFS 数据流的相关内容参见卷 2 第 13 章。）FileInfo 驱动程序的主要职责在于将数据流（由唯一密钥所标识，目前实现为相应文件对象的 FsContext 字段）与文件名关联在一起，这样用户模式的 Superfetch 服务即可识别特定的文件流，以及与其相关的内存映射节所属待命列表中的页面偏移量。此外该驱动程序还提供了在不导致文件锁定或影响文件系统其他状态的前提下，以透明的方式预取文件数据的接口。另外，这个驱动程序还通过跟踪删除、重命名、截断等操作确保所有信息保持一致，并通过实现序列编号做到了文件密钥的复用。

在追踪过程的任何时间内，都可能调用重均衡器重新填入页面。这些决策是通过分析诸如工作集中的内存分配、零页面列表、已修改页面列表和待命页面列表、错误数量、PTE访问位状态、每个页面的使用情况追踪、虚拟地址当前用量、工作集大小等信息后做出的。

具体的跟踪可能是页面访问跟踪, 此时跟踪器会使用访问位记录哪些进程访问过哪些页面（会同时记录文件页面和私有内存）。或者也可能是名称日志跟踪，借此可监视针对磁盘上实际文件所进行的文件名与文件密钥间映射更新情况。借此 SuperFetch 即可将页面映射至相关联的文件对象。

虽然 SuperFetch 跟踪仅记录页面访问，但 Superfetch 服务会在用户模式下处理这种跟踪，如果更深入来看，还会添加自己所具有的更丰富的信息，例如页面是从哪里加载的（例如驻留内存或是硬页面错误）、这是否是对该页面的首次访问、实际页面访问速率如何。此外还有其他一些信息也会被记录，例如系统状态，以及每个被跟踪的页面上次引用时系统所处的场景信息。这样生成的跟踪信息会通过日志记录器保存在内存中的数据结构内，借此（对于页面访问跟踪）即可识别跟踪和虚拟地址到工作集的配对，或（对于名称日志跟踪）识别文件到偏移量的配对。通过这种方式，SuperFetch 即可跟踪特定进程的哪个虚拟地址范围产生了与页面相关的事件，以及特定文件的哪个偏移量范围产生了类似的事件。

## 5.19.3 场景

除了页面重新划分优先级和预取这些主要机制（见5.19.4节），SuperFetch最大的特点之一在于支持不同场景。场景是指为改善用户体验，SuperFetch 会尽可能尝试在计算机上执行的特定操作。具体的场景如下。

(1) 休眠。休眠的目标在于智能地决定除了现有工作集页面, 还要将哪些页面保存到休眠文件中。这是为了将系统从恢复到可以响应这一过程所需的时间降至最低。
(2) 待机。待机的目标在于在恢复后完全消除硬错误。由于典型的系统均可在 2s 内恢复, 但长时间睡眠后可能需要 5s 才能让硬盘重新旋转起来, 因此一个硬错误就可能导致恢复过程出现延迟。为了降低出现延迟的概率, SuperFetch 会对待机后需要的页面划分优先级。
(3) 快速用户切换。快速用户切换的目标在于维持精确的优先级信息并理解每个用户的内存使用情况。借此, 切换到其他用户时即可保证另一个用户的会话立即可用, 而不需要花费大量时间等待页面通过错误换入内存。
上述每个场景有着不同的目标，但其主要目的都是尽可能减少或消除硬错误。

这些场景均是硬编码到系统代码中的，SuperFetch 会通过控制系统状态所用的 NtSetSystemInformation 和 NtQuerySystemInformation 这两个 API 进行管理。为了实现 SuperFetch 的用途，还使用了一个特殊的信息类。该类名为 SystemSuperfetchInformation，可控制内核模式组件，生成诸如启动、结束和查询场景等请求，并可负责将一个或多个跟踪关联给某个场景。

每个场景由计划文件定义而来，计划文件中至少会包含与该场景相关联的页面列表。此外还会根据某些规则（见下文）分配页面优先级值。当一个场景启动时，场景管理器将负责生成页面列表（该列表决定了要以怎样的优先级将哪些页面放入内存），借此对事件做出响应。

## 5.19.4 页面优先级和重均衡

我们已经介绍过，内存管理器通过实现一种页面优先级系统来定义哪些待命列表页面将会重新用于其他特定操作，以及将特定页面插入哪个列表。当进程和线程具有相关联的优先级时，这种技术可提供一些好处，例如可以确保碎片整理进程不会污染待命页面列表，并且从交互式前台进程中夺取页面。但该机制的真正威力是通过 SuperFetch 页面优先级架构和重均衡发挥出来的，并且不需要由应用程序手动输入进程重要性信息或将其硬编码到代码中。

SuperFetch 会根据自己为每个页面记录的内部评分来分配页面优先级，而这个评分部分源自基于访问频率的页面使用情况。该使用情况会统计在一个相对时间间隔（例如每小时、每天或每周）内，某个页面被访问过多少次。系统还会记录使用时间，记录自特定页面上次被访问以来已经经历了多久。最后，诸如该页面来自何处（来自哪个列表）以及其他访问模式等数据也会被用于计算评分。

这个评分会被转换为一个介于 1 和 6 之间的优先级编号。（优先级 7 被用于其他用途，下文将会介绍。）在顺序访问时，会优先选择将优先级较低的待命页面列表转为他用，这一点可以通过“查看待命列表的优先级”实验加以证实。优先级 5 通常被用于常规应用程序，优先级 1 主要用于第三方开发者所开发的后台应用程序。最后，优先级 6 被用于确保某些高重要性的页面尽可能不被转为他用。其他优先级则被用于关联了不同评分的页面。

由于 SuperFetch 会 “学习” 用户的系统，因此可以在不具备任何历史数据的情况下从零开始，根据用户对不同页面的访问情况缓慢地形成自己的理解。然而如果安装了新应用程序，创建了新用户，或安装了新的 Service Pack，整个学习曲线将非常陡峭。因此 Windows 会使用一款内部工具对 SuperFetch 进行预训练，借此获得 SuperFetch 数据并将其转变为预制的追踪记录。这些预制的追踪记录由 SuperFetch 团队创建，他们会追踪用户可能遇到的所有常见使用情况和模式，例如单击开始菜单、打开控制面板，或使用打开/保存文件对话框。随后这些跟踪数据会被保存到历史文件（以资源的方式包含在 Sysmain.dll 中），借此即可预先填充特殊的优先级 7 列表。该列表中包含最重要、并且很少被转为他用的数据。优先级为 7 的页面是保存在内存中的文件页面，甚至在进程退出以及系统重新引导（下次引导时需要再次预先填充）后也可维持。最后，优先级为 7 的页面是静态的，因此其优先级永远不会变化，并且除了静态的预训练数据集，SuperFetch 也绝对不会动态地加载优先级为 7 的页面。

划分了优先级的列表由重均衡器载入（或预先填充到）内存，但真正的重均衡工作是由 SuperFetch 和内存管理器配合处理的。如上所述，划分了优先级的待命页面列表是内存管理器的一种内部机制，借此可根据优先级编号做决策，例如要优先移除哪些页面，哪些页面需要获得固有的保护等。重均衡器实现这一职责的方式并非手动重均衡内存，而是重新调整内存的优先级，随后即可触发内存管理器来执行所需任务。重均衡器还负责在需要时从磁盘读取实际的页面，借此让页面出现（预取到）在内存中。随后它会将每个代理映射的优先级分配为每个页面的评分，而内存管理器确保了可以根据重要性以最适宜的方式处理每个页面。

重均衡器可以不依赖其他代理执行操作，举例来说，它可以发现跨越不同换页列表的页面分布状况非最优，或者跨越不同优先级的页面转为他用的次数对性能不利。重均衡器还可以触发工作集修剪，这是在为应用程序创建页面“预算”并供 SuperFetch 预先填充缓存数据所必需的。重均衡器通常会选择低效用的页面，例如已经被标记为低优先级、已经零化，或虽然具备有效内容但不位于任何工作集中并且一直未被使用的页面，借此即可在内存中构建出更有用的页面集，进而提供自身所分配的“预算”。在重均衡器决定了要将哪些页面放入内存，需要将其加载为什么优先级（以及要将哪些页面从内存中移除）后，便会开始执行所需的磁盘读取操作对这些页面进行预取。此外重均衡器还可以与 I/O 管理器的优先级架构配合作用，这样即可以极低优先级执行此类 I/O，避免对用户产生影响。

预取机制所消耗的内存由待命页面提供支撑。正如页面转换有关的讨论所述，待命内存也是可用内存，因为可以随时将其作为空闲内存供其他分配方使用。换句话说，即使SuperFetch 预取了错误的数据，也不会对用户产生实际影响，因为这些内存在需要时可转为他用，并不实际消耗资源。

最后，重均衡器还会定期运行，以确保被自己标记为高优先级的页面最近确实被使用过。由于这些页面很少（有时甚至从来不会）被转为他用，因此最好不要用很少被访问的数据浪费这些页面，而要将其用于某一时段内频繁访问的数据。如果检测到这样的情况，重均衡器会再次运行，将这些页面下压到优先级列表的底部。

在很多预取机制中，还用到了一种名为应用程序启动代理的特殊代理，该代理会尝试着预测应用程序的启动，并构建出一种马尔可夫链（markov chain）模型。该模型描述了在一段时间内，当一个程序启动后，另一个程序同时启动的可能性。时间段分为4个，每个约 6 小时，对应了早晨、中午、傍晚和深夜，并会区分工作日和周末。举例来说，如果用户在周六和周日傍晚通常会在启动 Word 之后启动 Outlook，那么一旦周末傍晚用户启动了 Word，随后应用程序启动代理就很可能会开始预取 Outlook 的数据。

由于当今的计算机已经有足够大的内存，平均内存数量已经超过 2GB（不过 SuperFetch 在小内存系统中也能发挥一定作用），因此频繁使用的进程为了优化性能而需要驻留在物理内存中的内存数量，最终将成为所有内存总量的一个可管理子集。通常来说，SuperFetch 可以将需要的全部页面放入物理内存，当这一点无法实现时，诸如 ReadyBoost 和 ReadyDrive 之类的技术可以进一步避免使用磁盘。

## 5.19.5 健壮性能

SuperFetch 最后一个有助于改善性能的功能叫作健壮性（robustness），即健壮性能。这个由用户模式的 Superfetch 服务管理但最终在内核中实现的组件（Pf 例程）可以为待命列表填充不需要的数据，借此监视可能有损系统性能的特定文件 I/O 访问。举例来说，如果一个进程曾跨越文件系统复制一个大文件，待命列表可能会被该文件的内容填满，哪怕该文件可能永远未被访问过（或者至少一段时间内未被访问过）。这会导致相同优先级的其他所有数据被清除，如果该进程属于用户需要的交互式程序，很有可能其优先级至少为 5。

对于这种问题，SuperFetch 会通过两种特殊类型的 I/O 访问模式作为响应:第一种是顺序文件访问，对于此类 I/O 访问，系统会访问文件中的所有数据；第二种是顺序目录访问，对于此类 I/O 访问，系统会访问目录中的每个文件。

当 SuperFetch 检测到上述这种类型的访问，导致在一个内部阈值指定的时段内，有特定数量的数据被填充至待命列表时，就会对映射该文件所用的页面应用激进的降优先级操作（也叫作健壮化）。这个操作只会发生在目标进程中，这样就不会连累到其他应用程序。这样的页面即所谓的健壮化页面，通常其优先级会被更改为 2。

SuperFetch 的这个组件是反应性的，而非预测性的，因此可能需要等待一段时间才能开始进行健壮化。因而 SuperFetch 会在进程下次运行时进行跟踪。一旦 SuperFetch 确定该进程总是执行这种类型的顺序访问，就会记住这一点，并在文件页面开始映射时对其进行健壮化，而不需要等到具体的反应性行为。借此整个进程后续的文件访问操作都可以看作是健壮化的。

然而如果只使用上述逻辑，SuperFetch 可能会对很多合法应用程序或未来可能要执行顺序访问的用户场景产生不利影响。举例来说，如果使用 Sysinternals 的 Strings.exe 工具，我们可以在一个目录中所包含的所有可执行文件中查找特定字符串。但如果文件数量过多，SuperFetch 很可能会执行健壮化操作。这样当我们下一次使用不同搜索参数运行 Strings.exe 时，也许我们期待着运行速度会有所改善，但实际上运行速度会和首次运行时一样慢。为了避免此类问题，SuperFetch 会为未来将要监视的进程创建一个列表，并为各种例外项创建一个内部使用的硬编码列表。如果某个进程被检测到稍后会重新访问已经被健壮化的文件，为了恢复为预期行为，该进程的健壮化将会被禁用。

谈到健壮化（以及 SuperFetch 的总体优化作用），需要记住一个重点:为了避免预取到无用数据，SuperFetch 会持续监视使用模式并更新自己对系统整体的理解。虽然用户日常活动或应用程序启动行为的变化可能导致 SuperFetch 将不相关数据填充到缓存中，或清除了自己认为可能无用的数据，但该机制可以快速适应模式方面的任何变化。如果用户操作是随机不固定的，最糟糕的情况无非就是让系统所表现的行为类似于 SuperFetch 完全不存在时的状态。如果 SuperFetch 对相关情况存疑或无法可靠地跟踪数据，那么就会自动退出，不对特定进程或页面进行任何改动。

## 5.19.6 ReadyBoost

相比十几年前，今天的 RAM 不但容量更大，而且价格便宜了很多。但从成本方面来看，依然比不过诸如硬盘驱动器这样的辅助存储设备。不过，机械硬盘包含很多活动部件，非常脆弱，并且更重要的是，它相对 RAM 来说速度慢了很多，尤其是寻道时间方面。因此，如果将活跃的 SuperFetch 数据存储在这种驱动器上，效果比页面换出以及在内存内部产生硬错误的做法好不了多少。

固态硬盘和混合硬盘在一定程度上消除了这些不足，但它们依然很贵，并且相比 RAM 速度慢很多。不过诸如 USB 闪存盘（USB Flash Disk, UFD）、CompactFlash 卡、Secure Digital 卡这样的便携固态存储介质提供了一种实用的折中机制。它们比 RAM 便宜，容量非常大，并且因为不包含活动部件，寻道时间方面也比传统机械硬盘好很多。

![](images/page_412_image_6.webp)

注意 实际上, CompactFlash 卡和 Secure Digital 卡通常始终需要借助 USB 适配器来访问, 因此在系统中它们会显示为 USB 闪存盘。

随机磁盘 I/O 通常成本都很高，因为典型的台式机硬盘，其磁头的寻道时间外加盘片转动延迟时间往往在 10ms 左右，对当今 3GHz 或 4GHz 主频的处理器来说，这个时间实在是太久了。不过闪存在处理随机读取操作时的速度会比典型的机械硬盘快 10 倍左右。因此 Windows 提供了一种名为 ReadyBoost 的功能，借此充分利用闪存类存储设备创建了一种在逻辑上位于内存和磁盘之间、类似于中介的缓存层。

ReadyBoost（和 ReadyBoot 不是一回事）是借助一个驱动程序（%System-Root%\System32\Drivers\Rdyboost.sys）实现的，该驱动程序负责将缓存的数据写入非易失性 RAM（Non-Volatile RAM，NVRAM）设备。在将 USB 闪存盘插入系统后，ReadyBoost 会检查该设备并确定其性能特征，随后将测试结果存储到注册表 HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Emdmgmt 键下。（Emd 是外部内存设备的简称，也是 ReadyBoost 功能开发过程中的代号。）

如果新设备的容量介于 256MB 和 32GB 之间，随机 4KB 读取的数据传输率不低于每秒 2.5MB，随机 512KB 写入的数据传输率不低于每秒 1.75MB，那么 ReadyBoost 会询问是否要使用该设备的部分存储空间来保存磁盘缓存。如果同意，ReadyBoost 会在设备根目录创建一个名为 ReadyBoost.sfcache 的文件，用于存储缓存的页面。

缓存初始化完成后，ReadyBoost 会拦截到本地硬盘卷（例如 C:\）的所有读写请求，将需要读写的所有数据复制到该服务创建的缓存文件中。不过也有一些例外，例如长时间未被读取的数据或属于卷快照请求的数据。缓存驱动器中存储的数据会被压缩，通常可实现 2:1 的压缩比，因此一个 4GB 的缓存文件可以包含 8GB 的数据。在将数据写入缓存设备时，每块数据会使用高级加密标准（Advanced Encryption Standard，AES）配合随机生成的每个引导会话密钥进行加密，这样即可在设备从系统中移除后，保存其中所缓存数据的隐私。

当 ReadyBoost 发现有随机读取操作可通过缓存满足时，即可从缓存提供数据。然而由于硬盘的顺序读取性能通常好于闪存，因此就算数据位于缓存中，顺序访问模式的读取操作也会直接作用于硬盘。类似地，在读取缓存时，如果必须进行大 I/O，此时也会读取磁盘缓存。

使用闪存的一个不足之处在于，用户可能随时移除闪存设备，这意味着系统永远不能将关键数据只存储在这样的介质中。（如上所述，写操作始终会优先针对辅助存储进行。）5.19.7 节要介绍的另一项相关技术 ReadyDrive 不仅解决了这个问题，还能提供额外的收益。

## 5.19.7 ReadyDrive

ReadyDrive 是一种 Windows 功能，可以更好地发挥混合硬盘（Hybrid Hard Disk Driver, H-HDD）的性能。混合硬盘是指内嵌了 NVRAM 的机械硬盘。典型的混合硬盘通常会包含 50MB 到 512MB 的缓存。

在 ReadyDrive 中，设备的闪存并不像大部分硬盘常用的 RAM 缓存那样简单地充当一种自动化的透明缓存。此时，Windows 会使用 ATA-8 命令定义要在闪存中保存的磁盘数据。例如，在关机时，Windows 会将引导数据保存在缓存中，这样即可更快速地重新启动。当系统休眠时，还可以将部分休眠文件数据保存到缓存中，这样后续的恢复速度就能大幅加快。由于硬盘停止转动时缓存依然可用，因此 Windows 可以使用闪存作为磁盘的写缓存，避免系统电池电量不足时依然需要让硬盘转动起来。在日常使用中，硬盘停止旋转可以大幅降低耗电量。

SuperFetch 也可以利用 ReadyDrive。借此可提供与 ReadyBoost 类似的好处，同时一些功能也能借此进一步增强，例如不再需要外部闪存设备，可以更持久地工作。由于缓存同样位于物理硬盘内部，计算机运行过程中通常不会被用户移除，因此一般来说，硬盘控制器也就无须担心数据丢失，从而进一步避免了像只使用缓存那样先将数据写入硬盘。

## 5.19.8 进程反射

有些时候，某个进程可能呈现出有问题的行为，但由于进程依然能提供服务，我们可能不希望将其挂起并生成完整内存转储或进行交互式调试。为了将进程挂起后生成内存转储所需的时间降至最低，我们可以创建小型转储，这种转储可以捕获线程寄存器和线程栈，以及被寄存器引用的内存页面。但这种类型的转储所能提供的信息非常有限，很多时候也许足以对崩溃进行诊断，但不足以对常规问题进行排错。借助线程反射，目标进程会被挂起，但挂起的时长只够用来创建小型转储并对目标进程创建挂起的副本克隆，随后即可让挂起的线程恢复运行，并借助该克隆创建更大的转储，从中获取进程全部的有效用户模式内存。

很多 Windows 诊断基础架构（WDI）组件会使用进程反射技术，为通过启发式方式识别的存在可疑行为的进程创建侵入性最低的内存转储。例如，Windows 资源消耗及解析（也叫作 RADAR）中的内存泄露诊断器组件即可对怀疑泄露私有虚拟内存的进程创建反射内存转储，随后即可通过 Windows 错误报告（WER）发送给微软以供分析。WDI 的挂起进程检测启发机制也会对怀疑与其他进程死锁在一起的进程执行类似的操作。由于这些组件使用了启发式的方法，无法确定进程一定出错了，因此不能长时间将进程挂起甚至

终止进程。

Ntdll.dll 中的 RtlCreateProcessReflection 函数驱动着进程反射的实现，其工作过程如下。

(1) 创建一个共享的内存节。
(2) 将参数填充到这个共享的内存节。
（3）将共享内存节映射至当前和目标进程。
（4）创建两个事件对象，并在目标进程中为其创建副本，这样当前和目标进程即可实现操作同步。
(5) 通过调用 RtlpCreateUserThreadEx 将一个线程注入目标进程。该线程按照指示开始在 Ntdll 的 RtlpProcessReflectionStartup 函数中执行。[由于 Ntdll.dll 已将相同地址（引导时随机生成）映射至每个进程的地址空间，当前进程可直接传递自己通过 Ntdll.dll 映射所获得的函数地址。]
（6）如果 RtlCreateProcessReflection 的调用方指定了自己需要指向克隆进程的句柄，RtlCreateProcessReflection 将等待远程线程终止，否则将返回给调用方。
（7）注入目标进程的线程分配另一个事件对象，并用该对象与创建好的克隆进程进行同步。
（8）注入的线程调用 RtlCloneUserProcess，并传递自己从与初始进程共享的内存映射中获得的参数。
(9) 如果 RtlCreateProcessReflection 选项指定的克隆创建过程不能在进程处于加载器执行中、堆操作执行中、修改进程环境块（PEB）或修改纤程本地存储等状态时执行，那么 RtlCreateProcessReflection 会在继续执行前首先获取必要的锁。这一点对调试很有用，因为内存转储的数据结构副本可以处于一致的状态。
（10）RtlCloneUserProcess 调用 RtlpCreateUserProcess。这个用户模式函数负责常规进程创建并传递标志，通过该标志代表新进程是当前进程的克隆。随后 RtlpCreateUserProcess 调用 ZwCreateUserProcess 请求内核创建进程。

在创建克隆进程时，ZwCreateUserProcess 将执行大部分与创建新进程时相同的代码路径。但 PspAllocateProcess 除外，该函数用于创建进程对象和初始化线程，会调用 MmInitializeProcessAddressSpace 并通过一个标志代表该地址是目标进程的写入时复制副本，而非初始进程地址空间。内存管理器还会为 Services for Unix Applications 的 Fork API 使用相同的支持，借此更高效地克隆地址空间。一旦目标进程开始继续执行，它对自己地址空间进行的任何更改都只能被目标进程自己看到，克隆进程不可见。借此，克隆进程的地址空间就可以代表目标进程的一致时点视图。

当 RtlpCreateUserProcess 返回后，克隆进程就开始执行。如果克隆进程成功创建，其线程将收到 STATUS\_PROCESS\_CLONED 返回代码，而克隆线程会收到 STATUS\_SUCCESS。随后克隆进程会与目标进程同步，并在最后调用一个传递给 RtlCreateProcessReflection 的可选函数，该函数必须在 Ntdll.dll 中实现。例如 RADAR 会指定 RtlDetectHeapLeaks，由它对进程堆进行启发式分析，并将结果汇报给调用 RtlCreateProcessReflection 的线程。如果未指定函数，线程会根据传递给 RtlCreateProcessReflection 的标志自行挂起或终止。

当 RADAR 和 WDI 使用进程反射时，它们会调用 RtlCreateProcessReflection，要求该函数返回一个指向克隆进程的句柄，并要求克隆进程在初始化完成后自行挂起。随后即可对目标进程创建小型转储，并在创建过程中挂起目标进程。随后它们会通过克隆进程创建更全面的转储。在对克隆进程的转储完成后，便会终止克隆进程。在小型转储创建完成后以及克隆进程创建前的时间窗口里，目标进程可以继续执行，但大部分情况下，其中出现的不一致情况并不会对排错造成影响。Sysinternals 的 Procdump 工具如果使用-r 开关创建反射转储，也将采取类似的过程。

## 5.20 小结

本章介绍了 Windows 内存管理器如何实现虚拟内存的管理。与大部分现代化操作系统类似，每个进程都可以访问一个私有地址空间，借此可防止一个进程访问另一个进程的内存，同时还可以让进程安全高效地共享内存。一些高级功能同样是可以做到的，例如映射文件的使用，以及以稀疏的方式分配内存的能力。Windows 环境子系统使得内存管理器的大部分功能都可通过 Windows API 供应用程序使用。

第 6 章将介绍对任何操作系统来说都非常重要的概念——I/O 系统。