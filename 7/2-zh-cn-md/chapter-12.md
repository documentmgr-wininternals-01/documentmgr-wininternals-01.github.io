# 第12章 启动和关机

1. 由于历史原因，“Boot”一词在Windows的不同功能中使用了不同的译法，有的叫“启动”，也有的叫“引导”。为了与Windows中相关功能的称呼保持一致，本章中出现的“Boot”会视具体情况译为“启动”或“引导”，还请读者注意。——译者注

首先，本章介绍了引导

![](images/page_60_image_4.png)

由于历史原因，“Boot”一词在Windows的不同功能中使用了不同的译法，有的叫“启动”，也有的叫“引导”。为了与Windows中相关功能的称呼保持一致，本章中出现的“Boot”会视具体情况译为“启动”或“引导”，还请读者注意。——译者注

Windows所需的步骤与会影响系统启动的选项，了解引导过程的细节可以帮助我们诊断引导过程中可能遇到的问题；也介绍了新增的UEFI固件的细节，以及这种固件相比于古老的BIOS所带来的改进；还介绍了Windows启动管理器、Windows加载器、NT内核、测量启动过程和新增的安全运行（Secure Launch）过程所涉及的全部组件的作用。安全启动过程可检测到针对启动序列所发起的各种类型的攻击。随后，本章介绍了引导过程中可能出现的各类错误以及相应的解决方法。最后，本章介绍了系统有序关闭过程中所发生的情况。

<a id="epub-8ce830ac3fce6389a526"></a>
## **12.1 引导过程**

当介绍Windows引导过程时，首先需要从Windows的安装开始讲，随后介绍引导支持文件的执行过程。设备驱动程序也是引导过程中的一个重要组成部分，因此，我们还会介绍设备驱动程序在加载和初始化过程中如何控制引导的不同阶段。随后介绍执行体子系统的初始化，以及内核通过启动会话管理器进程（Smss.exe）来启动Windows中的用户模式，进而启动两个初始会话（会话0和会话1）。我们会重点介绍这一过程中屏幕上显示的各种信息，这些信息可以帮助大家将内部过程与自己在Windows引导过程中观察到的信息联系起来。

对于使用可扩展固件接口（Extensible Firmware Interface，EFI）和基本输入/输出系统（Basic Input/Output System，BIOS）的计算机，其引导过程的早期阶段有很大差异。EFI是一种较新的标准，能消除BIOS所用的大部分遗留的16位代码，并支持加载预引导程序和驱动程序，进而为操作系统的加载提供支持。EFI 2.0也被称为统一EFI，即UEFI，该标准已被大量计算机制造商所采用。下文将详细描述UEFI计算机的引导过程。

为了对不同的固件实现提供支持，Windows提供了一种引导架构，该架构可将用户和开发人员之间的各种差异抽离出来。这样，无论计算机使用了什么类型的固件，都可以向用户和开发者提供一种更一致的环境和体验。

<a id="epub-44c0a65302dc9b85fc88"></a>
### **12.1.1 UEFI引导**

Windows的引导过程并非从用户打开计算机电源或按下重置按钮时开始的，而是始于在计算机上安装Windows的那一刻。在执行Windows安装程序的某一时刻即会对系统的主硬盘进行一些准备工作，使其能够被Windows启动管理器和UEFI固件所理解。在讨论Windows启动管理器代码的作用前，先简单看看UEFI平台接口。

UEFI是一套软件，它为平台提供了第一个基础编程接口。“平台”这个词在这里代表了主板、芯片组、中央处理器（CPU）以及构成计算机“引擎”的其他组件。如图12-1所示，UEFI规范提供了四种基础服务，可以在大部分可用的CPU架构（x86、ARM等）中运行。下面以x86-64架构为主进行简要介绍。

·**上电**：平台上电后，UEFI Security Phase（安全阶段）开始处理平台重启动事件，验证Pre EFI初始化模块代码，将处理器从16位实模式切换为32位扁平模式（此时依然不支持分页）。

·**平台初始化**：PEI（EFI预初始化）阶段会初始化CPU、UEFI内核代码和芯片组，并最终将控制权转交给DXE（Driver Execution Environment，驱动程序执行环境）阶段。DXE阶段是首个完全以64位模式运行的代码。实际上，最后一个PEI模块（名为DXE IPL）会将执行模式切换为64位长模式。该阶段会在固件卷（存储在系统SPI闪存芯片中）内部搜索并执行每个外设的启动驱动程序（也叫DXE驱动程序）。下文介绍的重要安全功能“安全启动”就是以UEFI DXE驱动程序的形式实现的。

·**操作系统引导**：UEFI DXE阶段结束后，执行控制权会交给BDS（Boot Device Selection，启动设备选择）阶段。该阶段负责实现UEFI引导加载器。BDS阶段会寻找并执行安装程序的Windows UEFI引导管理器。

·**关闭**：UEFI固件实现了一些运行时服务（甚至可用于操作系统），这些服务负责关闭平台电源。Windows通常不会使用这些功能（而是依赖于ACPI接口）。

![](images/page_61_image_11.jpg)

图12-1 UEFI框架

有关完整UEFI框架的介绍已经超出了本书范围。当UEFI BDS阶段结束后，固件依然拥有整个平台，并向操作系统的引导加载器提供下列服务。

·**引导服务：**为引导加载器和其他EFI应用程序提供基本功能，如基本内存管理、同步、文本和图形控制台I/O，以及磁盘和文件I/O。引导服务实现的某些例程可以枚举并查询已安装的“协议”（EFI接口）。此类服务只在固件拥有整个平台时可用，当引导加载器调用ExitBootService EFI运行时API后会被丢弃。

·**运行时服务：**提供日期和时间服务、胶囊式固件更新（固件升级），以及访问NVRAM数据（如UEFI变量）的方法。操作系统正常运行后，这些服务依然可以访问。

·**平台配置数据：**系统ACPI和SMBIOS表总是可以通过UEFI框架访问。

UEFI引导管理器可以读/写计算机硬盘并理解FAT/FAT32以及El Torito这样的基础文件系统（El Torito用于从光盘引导）。规范要求引导硬盘使用GPT（GUID分区表）方案创建分区，这种方案可以使用GUID识别不同的分区以及这些分区在系统中所起的作用。GPT方案克服了老旧的MBR方案所受的一些局限，最多支持128个分区，使用了64位LBA寻址模式（因此可以支持容量更大的分区）。每个分区可以使用一个唯一的128位GUID值进行识别。此外，还会用另外一个GUID来识别分区的类型。虽然UEFI只定义了三种分区类型，但不同的操作系统厂商会定义自己的分区GUID类型。UEFI标准要求至少具备一个格式化为FAT32文件系统的EFI系统分区。

Windows安装程序在初始化磁盘时，通常会创建至少四个分区。

·EFI系统分区，其中复制了Windows启动管理器（Bootmgrfw.efi）、内存测试应用程序（Memtest.efi）、系统锁定策略（Winsipolicy.p7b，仅适用于启用Device Guard的系统）以及引导资源文件（Bootres.dll）。

·一个恢复分区，其中存储了当系统启动出现问题时，需要引导至Windows环境所需的文件（boot.sdi和Winre.wim）。该分区会格式化为NTFS。

·一个Windows保留分区，安装工具会将其作为一种高速、可恢复的临时存储区来保存临时数据。此外，一些系统工具会使用这个保留分区来重映射引导卷中损坏的扇区（保留分区不包含任何文件系统）。

·一个引导分区（这是安装Windows的分区，通常与系统分区是不同的），其中包含了引导文件。该分区会格式化为NTFS，安装在内置硬盘上的Windows只支持从NTFS的分区上引导。

在将Windows文件放置到引导分区后，Windows安装程序会将引导管理器复制到EFI系统分区，并将引导分区的内容对系统的其他部分隐藏起来。UEFI规范定义了一些全局变量，这些变量驻留在NVRAM（系统的非易失RAM）中，即便在运行阶段，当操作系统完整控制整个平台后，这些变量依然可供访问（UEFI的其他一些变量甚至可以驻留在系统RAM中）。Windows安装程序通过设置某些UEFI变量（如Boot000X变量，其中“X”是一个由引导加载选项编号决定的唯一数字，此外还有BootOrder变量）来配置UEFI平台，以便启动Windows启动管理器。当系统在安装结束后重启时，UEFI引导管理器将能自动执行Windows启动管理器的代码。

表12-1总结了UEFI引导过程所涉及的组件，图12-2展示了一个采用GPT分区方案的硬盘布局范例（位于Windows引导分区中的文件实则存储在\Windows\System32目录下）。

▼表12-1 UEFI引导过程涉及的组件

![](images/page_61_image_26.jpg)

![](images/page_61_image_27.jpg)

![](images/page_61_image_28.jpg)

![](images/page_61_image_29.jpg)

▲图12-2 UEFI系统的硬盘布局范例

安装程序的另一个用途是准备BCD，在UEFI系统中，BCD存储于系统卷根目录下的\EFI\Microsoft\Boot\BCD文件中。该文件包含的选项可启动安装程序所安装版本的Windows，以及之前已经安装的其他版本的Windows。如果BCD已存在，那么安装程序会直接向其中添加与新安装系统有关的条目。有关BCD的详细信息请参阅第10章。

所有UEFI规范，包括PEI和BDS阶段、安全启动等概念的详细信息，可参阅https://uefi.org/specifications。

<a id="epub-8fe1c53dbf564bf28e4f"></a>
### **12.1.2 BIOS引导过程**

受限于篇幅，本书将不再介绍古老的BIOS引导过程。有关BIOS预引导和引导过程的详细介绍，可参阅本书上一版卷2的相关章节。

<a id="epub-ddf02fb07d5ded5ff516"></a>
### **12.1.3 安全启动**

如本书卷1第7章所述，Windows在设计上即可防范恶意软件。所有老旧的BIOS系统都容易受到高级持续性威胁（Advanced Persistent Threat，APT），这类威胁会借助Bootkit隐蔽自身并执行代码。Bootkit是一种特殊类型的恶意软件，可以先于Windows启动管理器运行，进而在不被反病毒解决方案检测到的情况下运行注入模块。BIOS Bootkit的初始部分通常位于系统盘的主引导记录（MBR）或卷引导记录（VBR）扇区中。这样，老旧的BIOS系统在开机后就会直接执行Bootkit代码，而非操作系统主代码。随后，恶意代码开始运行操作系统加密保存在硬盘其他区域中的原始引导代码。这类Bootkit甚至能在任何版本Windows的引导阶段直接修改内存中的操作系统代码。

正如大量安全研究人员所证明的那样，UEFI规范的第一个版本依然容易受到这个问题的影响，因为固件、引导加载器以及其他组件并不进行验证，因此能够从物理上接触到计算机的攻击者可篡改这些组件，用恶意引导加载器替换原本的引导加载器。实际上，任何EFI应用程序（符合可移植/可执行格式或简洁可执行文件格式的可执行文件）只要在相对引导变量中正确注册，都可用于引导系统。此外，即便DXE驱动程序也并未进行正确验证，使得在SPI闪存中注入恶意EFI驱动程序具备了可行性。Windows无法正确识别被篡改的引导过程。

这个问题推动着UEFI联盟设计开发了安全启动技术。安全启动（Secure Boot）是UEFI的一项功能，可以确保引导过程中所加载的每个组件都包含数字签名并通过验证。安全启动使得PC只能使用被PC制造商或用户信任的软件引导。在安全启动中，固件负责验证所有组件（DXE驱动程序、UEFI引导管理器、加载器等），验证通过才会加载。如果某个组件未能通过验证，则会向用户显示错误信息，引导过程会被中止。

验证过程会使用公钥算法（如RSA）进行数字签名，并与UEFI固件中可接受或要拒绝的证书（或哈希）数据库进行对比。这些算法采用了两种类型的密钥。

1）公钥，用于解密加密后的摘要信息（是指可执行文件二进制数据的哈希值）。该密钥存储在文件的数字签名中。

2）私钥，用于加密二进制可执行文件的哈希值，会存储在一个安全保密的位置。可执行文件的数字签名包含三个阶段。

·使用强哈希算法（如SHA256）计算文件内容的摘要。强“哈希”可以产生一个唯一（并且相对较小）的消息摘要，可用于完整代表原始数据（有点像一种复杂的校验值）。哈希算法是一种单向加密，也就是说，无法从摘要逆推出源文件。

·使用密钥中的私钥加密计算出来的摘要。

·将加密后的摘要、密钥中的公钥以及哈希算法的名称存储在文件的数字签名中。

这样，当系统需要验证并确认文件的完整性时，只需要重新计算文件哈希并将其与（从数字签名中解密出的）摘要进行对比即可。除了私钥的拥有者，其他人都无法修改或改变数字签名中存储的加密摘要。

这种简化的模型还可以进一步扩展，创建一种证书链，其中的每一环都可被固件所信任。实际上，如果某个特定证书中的公钥对固件来说是未知的，但该证书由受信任的实体（中间证书或根证书）在另一时间签署，那么固件认为这种内部公钥依然是可以被信任的。这种机制名为信任链，如图12-3所示。该机制依赖这样一种事实：用于代码签名的数字证书可以使用另一个受信任的高级证书（中间证书或根证书）的公钥进行签名。此处对该模型的介绍进行了简化，因为完整详细的介绍已经超出了本书范围。

![](images/page_61_image_47.jpg)

图12-3 简化后的信任链

允许/撤销UEFI证书以及哈希值必须通过图12-4所示的实体建立一种信任层级。这些实体存储在UEFI变量中。

![](images/page_61_image_50.jpg)

图12-4 UEFI安全启动所用的信任链证书

·**平台密钥（Platform Key，PK）：**平台密钥代表信任的根基，用于保护密钥交换密钥数据库。平台供应商会在生产过程中将PK的公共部分放入UEFI固件，而私密部分依然由供应商保管。

·**密钥交换密钥（Key Exchange Key，KEK）：**密钥交换密钥数据库包含的受信任证书可用于修改允许的签名数据库（DB）、不允许的签名数据库（DBX）以及时间戳签名数据库（DBT）。KEK数据库通常包含操作系统供应商证书（OSV），由PK保护其安全性。

用于验证引导加载器和其他预引导组件的哈希值和签名保存在三个数据库中。允许的签名数据库（DB）包含特定的二进制文件或证书（或其哈希值）的哈希值，它们可用于生成代码签名证书，而这种证书可用于对引导加载器和其他预引导组件进行签名（需要遵守信任链模型）。不允许的签名数据库（DBX）包含已被破坏或被撤销的特定二进制文件或证书（或其哈希值）的哈希值。时间戳签名数据库（DBT）包含在对引导加载器映像进行签名时所需的时间戳证书。所有这些数据库都会被KEK锁定而无法编辑。

为妥善保护安全启动密钥，不应允许固件更新密钥，除非试图更新密钥的实体能够（使用带有数字签名的特定载荷，也叫“验证描述符”）证明自己拥有创建变量所用密钥的私密部分。UEFI通过已验证变量（Authenticated Variable）实现了这种机制。截至撰写这部分内容，UEFI规范只允许两类签名密钥：X509和RSA2048。一个认证变量可通过写入一个空的更新来清除，但其中依然需要包含一个有效的验证描述符。在首次创建已验证变量时，其中同时存储了创建变量的密钥中对应的公共部分，以及时间初始值（或一个单调计数器），并且随后只接受使用该密钥签名，且具备相同类型的更新。例如，使用某个PK创建的KEK变量，只能使用通过该PK签名的验证描述符更新。

**注意** UEFI固件在安全启动环境中使用已验证变量的方式可能导致一些混乱。实际上，PK、KEK和签名数据库会使用已验证变量来存储。存储启动配置数据的其他UEFI引导变量依然是常规的运行时变量。这意味着在安全启动环境中，用户依然可以毫无障碍地更新或更改引导配置（甚至更改引导顺序）。不过这并不算是问题，因为每一种引导应用程序（无论来源或顺序如何）都需要进行安全验证。安全启动在设计上并不是为了禁止修改系统引导配置而产生的。

<a id="epub-e387d013fcbd9b457d93"></a>
### **12.1.4 Windows启动管理器**

如上文所述，UEFI固件需要读取并执行Windows启动管理器（Bootmgfw.efi）。EFI固件会将控制权转交给启用了分页并以长模式运行的启动管理器，而UEFI内存映射所定义的内存空间也会进行一一映射。因此与BIOS系统不同，此时并不需要切换执行上下文。当从彻底关机或休眠（S4电源状态）下启动或恢复Windows操作系统时，Windows启动管理器实际上是第一个被调用的应用程序。自Windows Vista开始，Windows启动管理器就进行了全面的重新设计，其目的在于：

·为使用各类复杂技术的多种操作系统的启动提供支持。

·将操作系统的特定启动代码区分为启动应用程序（Windows加载器）和恢复应用程序（Winresume）。

·隔离并向启动应用程序提供通用启动服务，这也是启动库的作用。

尽管Windows启动管理器的最终目标很明显，但它的整个架构依然很复杂。从这里开始，我们将用“启动应用程序”这个词组代表各种操作系统加载器，例如Windows加载器以及其他加载器。启动管理器有很多用途，例如：

·初始化启动记录器和启动应用程序所需的基本系统服务（详见下文）。

·初始化安全功能（如安全启动和测量启动），加载它们的系统策略，验证它们的完整性。

·定位、打开并读取引导配置数据存储器。

·创建“引导列表”并展示基本引导菜单（如果引导菜单策略被设置为“Legacy”）。

·管理TPM并解锁被BitLocker加密的驱动器（如果获取解密密钥失败，则会显示BitLocker解锁界面并提供恢复方法）。

·运行指定的启动应用程序，管理启动失败后的恢复程序（Windows恢复环境）。

首先需要执行的操作之一是配置启动日志设施并初始化启动库。启动应用程序包含一套标准库，这个库会在启动管理器运行时进行初始化。一旦标准启动库初始化完成，随后它们的核心服务就可以被所有启动应用程序所使用。这些服务包括一个基础的内存管理器（支持地址转换、分页和堆分配）、固件参数（例如引导设备和BCD中的启动管理器项）、一个事件通知系统（用于测量启动）、时间、启动记录器、加密模块、受信任平台模块（Trusted Platform Module，TPM）、网络、显示驱动程序以及I/O系统（还有一个基础的PE加载器）。我们可以把启动库设想成一种适用于启动管理器和启动应用程序的特殊基本硬件抽象层（HAL）。在该库初始化的早期阶段，还将初始化“系统完整性”启动库组件。系统完整性服务的目标是为安全相关系统事件（如加载了新代码、连接了调试器等）的报告和记录提供所需平台。这是利用TPM提供的功能实现的，主要用于测量启动功能中。我们将在下文“测量启动”一节详细介绍该功能。

为了正确执行，启动管理器初始化函数（BmMain）需要一种名为ApplicationParameters（应用程序参数）的数据结构，顾名思义，该数据结构描述了自己的启动参数（如引导设备、BCD对象的GUID等）。为了编译这个数据结构，启动管理器会使用EFI固件服务，这样做的目的在于获得其自身可执行文件的完整相对路径，并获得存储在活跃EFI启动变量（BOOT000X）中的启动加载选项。EFI规范中规定，EFI启动变量必须包含有关启动项的简短描述、启动管理器的完整设备和文件路径，以及其他一些可选数据。Windows使用这种可选数据来存储和描述自己BCD对象的GUID。

**注意** 可选数据可以包含任何其他由启动管理器在后续阶段解析的启动选项。这就可以从UEFI变量配置启动管理器，而完全无须使用Windows注册表。

**实验：操作UEFI启动变量**

我们可以使用本书随附资源提供的UefiTool工具转储系统中的所有UEFI启动变量。为此请以管理员身份启动该工具并指定/enum参数（在搜索框中搜索cmd，右键点击“**命令提示符**”，选择“**以管理员身份运行**”）。常规系统会使用大量UEFI变量。该工具支持按照名称和GUID过滤变量，甚至可使用/out参数将所有变量名和数据导出为文本文件。

首先将所有UEFI变量导出为文本文件：

C:\Tools>UefiTool.exe /enum /out Uefi\_Variables.txt

UEFI Dump Tool v0.1

Copyright 2018 by Andrea Allievi (AaLl86)

Firmware type: UEFI

Bitlocker enabled for System Volume: NO

Successfully written “Uefi\_Variables.txt” file.

随后可使用下列过滤器得到UEFI启动变量列表：

C:\Tools>UefiTool.exe /enum Boot

UEFI Dump Tool v0.1

Copyright 2018 by Andrea Allievi (AaLl86)

Firmware type: UEFI

Bitlocker enabled for System Volume: NO

EFI Variable "BootCurrent"

Guid : {8BE4DF61-93CA-11D2-AA0D-00E098032B8C}

Attributes: 0x06 ( BS RT )

Data size : 2 bytes

Data:

00 00                                           |

EFI Variable "Boot0002"

Guid      : {8BE4DF61-93CA-11D2-AA0D-00E098032B8C}

Attributes: 0x07 ( NV BS RT )

Data size : 78 bytes

Data:

01 00 00 00 2C 00 55 00 53 00 42 00 20 00 53 00 |    , U S B S

74 00 6F 00 72 00 61 00 67 00 65 00 00 00 04 07 | t o r a g e

14 00 67 D5 81 A8 B0 6C EE 4E 84 35 2E 72 D3 3E | g ü¿ l Nä5.r >

45 B5 04 06 14 00 71 00 67 50 8F 47 E7 4B AD 13 | E q gPÅG K¡

87 54 F3 79 C6 2F 7F FF 04 00 55 53 42 00       | çT≤y /USB

EFI Variable "Boot0000"

Guid      : {8BE4DF61-93CA-11D2-AA0D-00E098032B8C}

Attributes: 0x07 ( NV BS RT )

Data size : 300 bytes

Data:

01 00 00 00 74 00 57 00 69 00 6E 00 64 00 6F 00 |    t W I n d o

77 00 73 00 20 00 42 00 6F 00 6F 00 74 00 20 00 | w s B o o t

4D 00 61 00 6E 00 61 00 67 00 65 00 72 00 00 00 | M a n a g e r

04 01 2A 00 02 00 00 00 00 A0 0F 00 00 00 00 00 | \* á

00 98 0F 00 00 00 00 00 84 C4 AF 4D 52 3B 80 44 |   ÿ    ä »MR;ÇD

98 DF 2C A4 93 AB 30 B0 02 02 04 04 46 00 5C 00 | ÿ ,ñô½0 F \

45 00 46 00 49 00 5C 00 4D 00 69 00 63 00 72 00 | E F I \M i c r

6F 00 73 00 6F 00 66 00 74 00 5C 00 42 00 6F 00 | o s o f t \B o

6F 00 74 00 5C 00 62 00 6F 00 6F 00 74 00 6D 00 | o t \b o o t m

67 00 66 00 77 00 2E 00 65 00 66 00 69 00 00 00 | g f w . e f i

7F FF 04 00 57 49 4E 44 4F 57 53 00 01 00 00 00 |     WINDOWS

88 00 00 00 78 00 00 00 42 00 43 00 44 00 4F 00 | ê x B C D O

42 00 4A 00 45 00 43 00 54 00 3D 00 7B 00 39 00 | B J E C T = { 9

64 00 65 00 61 00 38 00 36 00 32 00 63 00 2D 00 | d e a 8 6 2 c -

35 00 63 00 64 00 64 00 2D 00 34 00 65 00 37 00 | 5 c d d - 4 e 7

30 00 2D 00 61 00 63 00 63 00 31 00 2D 00 66 00 | 0 - a c c 1 - f

33 00 32 00 62 00 33 00 34 00 34 00 64 00 34 00 | 3 2 b 3 4 4 d 4

37 00 39 00 35 00 7D 00 00 00 6F 00 01 00 00 00 | 7 9 5 } o

10 00 00 00 04 00 00 00 7F FF 04 00             |

EFI Variable "BootOrder"

Guid      : {8BE4DF61-93CA-11D2-AA0D-00E098032B8C}

Attributes: 0x07 ( NV BS RT )

Data size : 8 bytes

Data:

02 00 00 00 01 00 03 00                         |

该工具甚至可以解释每个启动变量的内容。你可以使用/enumboot参数来运行：

C:\Tools>UefiTool.exe /enumboot

UEFI Dump Tool v0.1

Copyright 2018 by Andrea Allievi (AaLl86)

Firmware type: UEFI

Bitlocker enabled for System Volume: NO

System Boot Configuration

Number of the Boot entries: 4

Current active entry: 0

Order: 2, 0, 1, 3

Boot Entry #2

Type: Active

Description: USB Storage

Boot Entry #0

Type: Active

Description: Windows Boot Manager

Path: Harddisk0\Partition2 [LBA: 0xFA000]\\EFI\Microsoft\Boot\bootmgfw.efi

OS Boot Options: BCDOBJECT={9dea862c-5cdd-4e70-acc1-f32b344d4795}

Boot Entry #1

Type: Active

Description: Internal Storage

Boot Entry #3

Type: Active

Description: PXE Network

当该工具可以解析启动路径时，即可输出相对路径行（同样适用于Winload操作系统加载选项）。UEFI规范为启动项的路径字段定义了不同的解释，这主要取决于硬件接口。如果要更改系统启动顺序，则只需设置BootOrder变量的值，或者使用/setbootorder命令行参数即可做到。不过需要注意，这可能会让BitLocker卷主密钥失效（详见下文“测量启动”一节）：

C:\Tools>UefiTool.exe /setvar bootorder {8BE4DF61-93CA-11D2-AA0D-00E098032B8C}

0300020000000100

UEFI Dump Tool v0.1

Copyright 2018 by Andrea Allievi (AaLl86)

Firmware type: UEFI

BitLocker enabled for System Volume: YES

Warning, The "bootorder" firmware variable already exist.

Overwriting it could potentially invalidate the system BitLocker Volume Master Key.

Make sure that you have made a copy of the System volume Recovery Key.

Are you really sure that you would like to continue and overwrite its content? [Y/N] y

The "bootorder" firmware variable has been successfully written.

在构建了ApplicationParameters数据结构并获得了所有启动路径（\EFI\Microsoft\Boot是主工作目录）后，启动管理器会打开并解析引导配置数据（Boot Configuration Data）文件。从系统内部来看，该文件是一个注册表配置单元，其中包含了所有的启动应用程序描述符，通常会在系统启动完毕后映射至HKLM\BCD00000000虚拟键。启动管理器使用启动库打开并读取BCD文件。该库可以使用EFI服务读/写硬盘上的物理扇区。截至撰写这部分内容，该库实现了多种文件系统的轻量级版本，包括NTFS、FAT、ExFAT、UDFS、El Torito，以及为Network Boot I/O、VMBus I/O（适用于Hyper-V虚拟机）和WIM映像I/O提供支持的虚拟文件系统。引导配置数据配置单元解析完成后，即可通过GUID定位描述启动管理器的BCD对象，代表启动参数的所有项都会被添加到ApplicationParameters数据结构的Startup节。BCD中的项可以包含启动管理器、Winload以及启动过程所涉及的其他组件解释的可选参数。表12-2列出了这些选项以及它们对启动管理器的影响，表12-3列出了所有启动应用程序可用的BCD选项列表，表12-4列出了适用于Windows启动加载器的BCD选项，表12-5列出了控制Windows虚拟机监控程序执行的BCD选项。

表12-2 Windows启动管理器（Bootmgr）的BCD选项

![](images/page_61_image_171.jpg)

![](images/page_61_image_172.jpg)

其中，Windows启动管理器的所有BCD元素代码均以BCDE\_BOOTMGR\_TYPE开头，为了节省版面，已在表12-2中删除。

表12-3 适用于启动应用程序的BCD库选项（对所有对象类型均有效）

![](images/page_61_image_175.jpg)

![](images/page_61_image_176.jpg)

![](images/page_61_image_177.jpg)

![](images/page_61_image_178.jpg)

![](images/page_61_image_179.jpg)

![](images/page_61_image_180.jpg)

其中，启动应用程序的所有BCD元素代码均以BCDE\_LIBRARY\_TYPE开头，为了节省版面，已在表12-3中删除。

表12-4 Windows操作系统加载器（Winload）的BCD选项

![](images/page_61_image_183.jpg)

![](images/page_61_image_184.jpg)

![](images/page_61_image_185.jpg)

![](images/page_61_image_186.jpg)

![](images/page_61_image_187.jpg)

![](images/page_61_image_188.jpg)

![](images/page_61_image_189.jpg)

![](images/page_61_image_190.jpg)

![](images/page_61_image_191.jpg)

![](images/page_61_image_192.jpg)

其中，Windows操作系统加载器的所有BCD元素代码均以BCDE\_OSLOADER\_TYPE开头，为了节省版面，已在表12-4中删除。

表12-5 Windows虚拟机监控程序加载器（hvloader）的BCD选项

![](images/page_61_image_195.jpg)

![](images/page_61_image_196.jpg)

![](images/page_61_image_197.jpg)

![](images/page_61_image_198.jpg)

其中，Windows虚拟机监控程序加载器的所有BCD元素代码均以BCDE\_OSLOADER\_TYPE开头，为了节省版面，已在表12-5中删除。

BCD存储中的每一项都在启动过程中起着关键作用。在每个启动项（每个启动项都是BCD中的一个对象）中，都会列出所有启动选项，它们以注册表子键的形式存储在配置单元中（见图12-5）。这些选项被称为BCD元素。Windows启动管理器可以添加或删除任何启动选项，无论它们位于物理配置单元，还是只位于内存中。这一点很重要，因为下一节“启动菜单”将会提到，并非所有BCD选项都需要存在于物理配置单元中。

![](images/page_61_image_201.jpg)

图12-5 Windows启动管理器的BCD对象及其相关启动选项范例

如果启动配置数据的配置单元损坏，或解析启动项时遇到错误，启动管理器会通过恢复BCD配置单元重试相关操作。恢复BCD配置单元通常存储在\EFI\Microsoft\Recovery\BCD中。系统也可配置为跳过常规配置单元，直接使用该存储，为此要使用recoverybcd参数（存储于UEFI启动变量）或使用Bootstat.log文件。

系统已经准备好加载安全启动策略，显示启动菜单（如果需要）并运行启动应用程序。固件信任或不信任的启动证书列表均位于db和dbx这两个UEFI已验证变量中。代码完整性启动库会负责读取并解析UEFI变量，但这些变量只能控制是否可以加载特定的启动管理器模块。一旦Windows启动管理器成功运行，就可使用微软提供的证书列表进一步自定义或扩展UEFI提供的安全启动配置。安全启动策略文件（位于\EFI\Microsoft\Boot\SecureBootPolicy.p7b中）、平台清单策略文件（.pm文件）以及补充策略（.pol文件）都会被解析并与存储在UEFI变量中的策略合并。由于内核代码完整性引擎最终将接管，因此这些附加的策略可以包含与操作系统有关的信息和证书。通过这种方式，一些Windows的安全版本（例如S版本）就可以在无须消耗宝贵的UEFI资源的前提下验证多个证书。借此也可以创建出信任根，因为指定新的自定义证书列表的文件已经使用UEFI允许的签名数据库中包含的数字证书签名了。

如果未被启动选项（nointegritycheck或testsigning）或安全启动策略禁用，则启动管理器会对自己的完整性进行自我验证：从硬盘上打开自己的文件，并验证其数字签名。如果安全启动已启用，则会根据安全启动签名策略来验证签名链。

启动管理器会初始化启动调试器，并检查是否需要展示OEM位图（通过BGRT的系统ACPI表）。如果需要，则会清空屏幕并展示徽标。如果Windows启用了BCD设置来通知启动管理器恢复休眠（或混合启动），此时的启动过程将大幅简化，将直接运行Windows恢复应用程序（Winresume.efi），并由该应用程序将休眠文件的内容读入内存，同时将控制权转交给内核中的代码，借此从休眠状态恢复。这些代码负责重新启动系统在上次关闭时处于活跃状态的驱动程序。Hiberfil.sys文件只在计算机上次关闭到休眠状态或启用混合启动功能的情况下才有效。这是因为，为了避免反复从同一个状态下恢复，休眠文件会在恢复完成后失效。Windows恢复应用程序BCD对象会通过一个专门的BCD元素（名为resumeobject，详见下文的“休眠和快速启动”一节）与启动管理器描述符链接。

启动管理器会通过相关的BCD元素检测是否注册了自定义的OEM启动操作，如果已注册，则会处理这些操作。截至撰写这部分内容，唯一可支持的自定义操作是运行OEM启动序列。这样，OEM厂商就可以注册自定义的恢复序列，并当用户在启动过程中按下特定按键后执行自己的恢复序列。

<a id="epub-9178cc08d6278c770a94"></a>
### **12.1.5 启动菜单**

Windows 8及后续版本引入了一项名为现代启动（modern boot）的新技术，使得标准启动配置下的经典（传统）启动菜单永远无法显示。现代启动为Windows提供了丰富的图形化启动体验，同时保持了深入探索与启动相关设置的功能。在这种配置下，即使在不带键盘和鼠标的计算机上，用户也可以通过触控操作选择自己要运行的操作系统。新的启动菜单是在Win32子系统的基础上绘制而来的，下文的“Smss、Csrss和Wininit”一节将详细介绍具体架构。

Bootmenupolicy启动选项控制了启动加载器是使用旧的技术还是新的技术来显示启动菜单。如果计算机中不存在OEM启动序列，则启动管理器会枚举链接到启动管理器displayorder启动选项的所有系统启动项GUID（如果该值为空，启动管理器将使用默认启动项）。对于找到的每个GUID，启动管理器会打开相对的BCD对象并查询启动应用程序类型、启动设备以及可读描述。所有这些属性缺一不可，否则启动项会被视为无效并被跳过。如果启动管理器没有找到有效的启动应用程序，则会向用户展示错误信息，整个启动过程将被终止。启动菜单的显示算法从这里开始生效。此处会使用一个重要函数BmpProcessBootEntry来确定是否要显示遗留启动菜单。

1. 这个多重启动“特殊选项”没有名字。其元素代码为BCDE\_LIBRARY\_TYPE\_MULTI\_BOOT\_SYSTEM（对应于十六进制的0x16000071）。

·如果默认启动应用程序（而非Bootmgr的启动项）的启动菜单策略明确设置为Modern类型，则该算法会立即退出并通过BmpLaunchBootEntry函数运行默认启动项。值得注意的是，这种情况下将不检查用户是否按下了键盘按键，因此无法强制停止启动过程。如果系统包含多个启动项，则默认启动应用程序在内存中维持的启动选项列表中会被加入一个特殊的BCD选项

![](images/page_61_image_213.png)

这个多重启动“特殊选项”没有名字。其元素代码为BCDE\_LIBRARY\_TYPE\_MULTI\_BOOT\_SYSTEM（对应于十六进制的0x16000071）。

。这样在系统启动的后续阶段，Winlogon就可以识别该选项并显示现代菜单。

·如果默认启动应用程序的启动策略为传统类型（或完全未设置），并且只存在一个启动项，则BmpProcessBootEntry会检查用户是否按下了F8键或F10键。这两个键在bootmgr.xsl资源文件中被描述为“高级选项”和“启动选项”键。如果启动管理器检测到启动时按下了其中一个键，则会将相关BCD元素添加到默认启动应用程序在内存中维持的启动选项列表中（这个BCD元素不会写入硬盘）。随后将由Windows加载器处理这两个启动选项。最后，BmpProcessBootEntry会检查系统是否被强制在即使只存在一个启动项，依然显示启动菜单（通过“displaybootmenu”选项进行检查）。

·如果找到多个启动项，则会检查超时值（存储为一个BCD选项），如果超时值设置为0，将会立即运行默认应用程序，否则会使用BmDisplayBootMenu函数来显示传统启动菜单。

在显示传统启动菜单的同时，启动管理器会枚举toolsdisplayorder启动选项列出的已安装的启动工具。

<a id="epub-3aca390da3ae1a9bb5da"></a>
### **12.1.6 运行启动应用程序**

Windows启动管理器的最后一个目标是正确地运行启动应用程序（即使该应用程序位于BitLocker加密的驱动器中），并在出现问题后管理恢复序列。BmpLaunchBootEntry会收到一个GUID以及需要运行的应用程序所对应的启动选项列表。该函数执行的第一个操作是（通过BCD元素）检查指定的启动项是否为Windows Recovery（WinRE）项。此类启动应用程序主要用于处理恢复序列。如果是WinRE类型的项，则系统需要决定WinRE试图恢复的启动应用程序。在这种情况下，还需要首先识别并解锁（如果被加密）待恢复启动应用程序所在的启动设备。

BmTransferExecution例程会使用启动库提供的服务打开启动应用程序所在的设备，并识别该设备是否被加密。如果已被加密，则会首先解密，随后读取目标操作系统的加载器文件。如果目标设备被加密，则Windows启动管理器会首先试图从TPM获取主密钥。在这种情况下，TPM只有在满足某些条件（详见下一段）时才会解封主密钥。这样一来，如果某些启动配置被更改（例如启用了安全启动），则TPM将无法释放密钥。如果从TPM获取密钥的操作失败，Windows启动管理器会显示一个类似图12-6所示的界面，要求用户输入解锁密钥（即使启动菜单策略被设置为Modern，也会显示该界面，因为这种状态下系统还无法运行现代启动用户界面）。截至撰写这部分内容，启动管理器支持四种不同的解锁方法：PIN码、密码、外部介质和恢复密钥。如果用户无法提供密钥，则启动过程将被中断，随后将运行Windows恢复序列。

固件可用于读取并验证目标操作系统加载程序。验证过程是通过代码完整性库进行的，该库可以针对文件的数字签名应用安全启动策略（系统策略和所有定制策略）。在将执行实际传递给目标启动应用程序之前，Windows启动管理器需要通知已注册组件（尤其是ETW和测量启动），告诉它们启动应用程序已在运行。此外，启动管理器还需要确保TPM无法用于解封其他东西。

代码的执行会通过BlImgStartBootApplication转交给Windows加载器。该例程只在出现某些错误的情况下返回。与之前一样，启动管理器会在出现错误后运行Windows恢复序列。

![](images/page_61_image_224.jpg)

图12-6 因为启动配置中的某些设置被更改而显示的BitLocker恢复过程

<a id="epub-d3e50a6ff2fa0f6f0cf2"></a>
### **12.1.7 测量启动**

2006年年底，Intel推出了可信执行技术（Trusted Execution Technology，TXT），该技术能确保真实的操作系统在可信赖的环境中启动，而不被外部代理（如恶意软件）修改或篡改。TXT使用TPM和加密技术来测量软件与平台（UEFI）组件。Windows 8.1及后续版本支持一个名为测量启动（measured boot）的新功能，该功能可测量从固件到启动系统的驱动器在内的每个组件，将测量结果存储在计算机的TPM中，随后提供一个可以远程测试的日志，以供验证客户端的启动状态。如果没有TPM，这项技术也将不复存在。“测量”这个词是指计算一个特定实体（如代码、数据结构、配置或其他任何可载入内存的东西）的加密哈希值的过程。测量结果可用于多种目的。测量启动可以在Windows运行之前为反恶意软件解决方案提供所有启动组件的可信赖（可防欺骗和篡改）日志。这样，反恶意软件解决方案可以通过这些日志来判断在自己启动之前就已运行的组件到底是可信赖的还是被恶意软件感染的。本地计算机上运行的软件可将日志发送到远程服务器进行评估。通过与TPM以及非微软软件相配合，测量启动可以让网络上可信赖的服务器验证Windows启动过程的完整性。

TPM的主要规则如下。

·为需要保护的机密信息提供一种安全的非易失性存储设备。

·为平台配置寄存器（Platform Configuration Register，PCR）提供存储测量结果的位置。

·提供硬件加密引擎和真随机数生成器。

TPM将测量启动的测量结果存储在PCR中。每个PCR提供一个存储区域，可以在固定容量的空间内存储不限数量的测量结果。该功能是由加密哈希的一个属性提供的。Windows启动管理器（或后续参与工作的Windows加载器）永远不会直接写入PCR寄存器，而是会“扩展”PCR的内容。这种“扩展”操作会获取PCR的当前值，将新的测量值附加其中，并对合并后的值计算加密哈希（通常使用SHA-1或SHA-256）。哈希操作的结果就是新的PCR值。这种“扩展”方法保证了测量结果的顺序依赖性。加密哈希的属性之一就在于，它对顺序有依赖性。这意味着对A和B两个值创建的哈希，将会不同于对B和A两个值创建的哈希。由于PCR会被扩展（而非写入），因此，即使恶意软件能够扩展PCR，也只能导致PCR中包含了无效的测量结果。这种加密哈希的另一个属性在于，无法根据特定哈希值逆向创建出能产生该值的数据。因此，除非用严格一致的顺序测量相同的对象，否则无法将PCR扩展为特定结果。

在启动过程的早期阶段，启动库的系统完整性模块会注册不同的回调函数。每个回调函数都会在后续启动序列的不同节点调用，这样做的目的在于管理已测量的启动事件，例如启用测试签名、启动调试器、PE映像加载、启动应用程序运行、哈希、运行、退出，以及BitLocker解锁。每个回调将决定要对哪些类型的数据创建哈希，进而将其扩展至TPM的PCR中。例如，当启动管理器或Windows加载器启动一个外部的可执行映像时，都会生成三个测量启动事件，这些事件对应了映像加载过程的不同阶段：LoadStarting、ApplicationHashed以及ApplicationLaunched。在这种情况下，发送给TPM PCR（11和12）的被测量实体就分别为映像的哈希、映像数字签名的哈希、映像基值以及映像大小。

在系统启动完成后，所有测量结果还会用于一种名为认证（attestation）的过程中。由于加密后的哈希值具备唯一性，所以可以使用PCR值及其日志来准确了解正在执行的软件版本以及软件的执行环境。在这个阶段，Windows会使用TPM来提供TPM引述（quote），借此TPM可对PCR值添加签名，以保证这些值在传输过程中不会被恶意或无意地修改。这样可以保证测量结果的真实性。引述的测量结果会被发送到一个认证机构，这是一个可信任的第三方实体，能够验证PCR值，并将其与一个已知良好值数据库进行比较，进而解读这些值。这种证明模型所涉及的全部模块的介绍已经超出了本书范围。这种做法的最终目标是：远程服务器可以确认客户端为可信任的实体，还是已经被某些恶意组件所篡改。

上文曾经提到，启动管理器能够自动解锁被BitLocker加密的启动卷。在这个过程中，系统还利用了TPM提供的另一项重要服务：安全的非易失性存储。TPM的非易失性随机访问内存（NVRAM）在断电后依然可以维持数据，具备比系统内存更多的安全功能。在分配TPM NVRAM时，系统会指定下列内容。

·**读取访问权：**指定TPM的哪个特权级别（也叫“位置”）可以读取数据。更重要的是，指定能够读取数据的任何PCR是否必须包含特定的值。

·**写入访问权：**与上述情况类似，不过适用于写入访问。

·**特性/权限：**为读取或写入提供可选的授权值（例如密码）以及临时性或永久性的锁（即内存可以被锁定以进行写入访问）。

用户首次加密启动卷时，BitLocker会用另一个随机对称密钥加密其卷主密钥（Volume Master Key，VMK），随后以扩展的TPM PCR值（尤其是PCR 7和11，它们用于测量BIOS和Windows启动序列）为条件“密封”该密钥。密封是指让TPM对一个数据块进行加密，这样，只有在指定的PCR具备正确值的情况下，才能让由进行加密操作的同一个TPM来解密。在后续启动过程中，如果被篡改的启动序列或不同的BIOS配置请求“解封”，那么TPM将拒绝该请求，因而不进行解封，也不会提供VMK加密密钥。

**实验：使TPM测量结果失效**

在这个实验中，我们将通过一种快速的方法让BIOS配置失效，进而导致TPM的测量结果失效。在测量启动序列、驱动程序和数据之前，测量启动功能会首先对BIOS配置（存储在PCR1中）进行静态测量。测量得到的BIOS配置数据严格取决于硬件制造商，有时甚至包含UEFI启动顺序列表。在开始实验前，请确认自己的系统包含有效的TPM。为此可在“**开始**”菜单的搜索框中输入tpm.msc并运行，随后可以打开受信任平台模块（TPM）管理控制台。请检查状态栏是否显示“TPM已就绪可供使用”的字样，以验证TPM是否存在并已启用。

![](images/page_61_image_242.jpg)

随后需要对系统卷进行BitLocker加密。如果系统卷已加密，则可跳过这一步，但请务必确保自己已经保存了恢复密钥（要查看恢复密钥，可在控制面板的BitLocker驱动器加密工具中选择“备份恢复密钥”）。点击任务栏图标打开文件资源管理器，随后打开“此电脑”，右键点击系统卷（其中包含所有的Windows文件，通常为C:盘）并选择“**启用BitLocker**”。初始验证完成后，在看到“选择启动时解锁你的驱动器的方式”页面后，选择“**让BitLocker自动解锁我的驱动器**”。这样，TPM就会使用启动测量值作为“解封”密钥将VMK封存。别忘了保存或打印恢复密钥，后续操作会用到它。如果缺少该密钥，则将无法访问自己的文件。其他所有选项请都使用默认值。

![](images/page_61_image_244.jpg)

加密完成后，关闭计算机并重新开机，但这次请进入UEFI BIOS配置界面（不同厂商生产的计算机进入该界面的方法略有差异，详见硬件用户手册）。在BIOS配置页面中，只需更改启动顺序并重启计算机即可（此外，也可以使用本书随附资源中提供的UefiTool工具更改启动顺序）。如果所用硬件的制造商在TPM测量结果中包含启动顺序信息，那么在Windows启动之前，你应该看到BitLocker恢复信息。如果这种方式不可用，为了让TPM测量结果失效，那么可以在开机前插入Windows安装光盘或U盘。如果启动顺序已正确配置，则Windows安装引导代码将自动运行，并按任意键显示CD 或DVD的启动信息。如果不按下任意按键，则系统将继续处理下一个启动项。此时启动序列已更改，导致TPM测量结果存在差异，因此TPM将无法解封VMK。

![](images/page_61_image_246.jpg)

如果在启用了安全启动功能的情况下禁用该功能，也会让TPM测量结果无效（获得与上述操作相同的结果）。这个实验验证了测量启动功能与BIOS配置是相关联的。

<a id="epub-dee4f7801e4b1124c557"></a>
### **12.1.8 可信执行**

1. 在计算机领域，Boot和Launch通常都可理解为“启动”。但因上文介绍的Secure Boot功能诞生较早，且已被微软正式称为“安全启动”，因此为了避免混淆，对于随后诞生且截至翻译本书时未有官方中文译名的Secure Launch功能，在本书中将其称为“安全运行”。还请读者注意区分。——译者注

尽管测量启动为远程实体提供了一种确认启动过程完整性的方法，但有一个重要问题依然未能解决：启动管理器依然信任计算机的固件代码，并使用固件服务与TPM进行有效通信进而启动整个平台。截至撰写这部分内容，已经多次出现针对UEFI核心固件进行的攻击操作。TXT通过改进可支持另一项重要功能，即安全运行

![](images/page_61_image_251.png)

在计算机领域，Boot和Launch通常都可理解为“启动”。但因上文介绍的Secure Boot功能诞生较早，且已被微软正式称为“安全启动”，因此为了避免混淆，对于随后诞生且截至翻译本书时未有官方中文译名的Secure Launch功能，在本书中将其称为“安全运行”。还请读者注意区分。——译者注

（Secure Launch）。安全运行（在Intel的术语中也叫Trusted Boot，可信启动）提供了安全认证的代码模块（Authenticated Code Module，ACM），这些模块由CPU制造商进行签名，并由芯片组（而非固件）负责执行。安全运行提供了无须重置平台，即可对可重置PCR进行动态测量的能力。在这种情况下，操作系统需要提供一种特殊的可信启动（TBOOT）模块，借此初始化平台的安全模式运作并初始化安全运行过程。

ACM是由芯片组制造商提供的一段代码。ACM由制造商签名，其代码在处理器内部的特殊安全内存中以一种最高特权等级运行。ACM可使用一种特殊的GETSEC指令来调用。ACM有两种类型：BIOS和SINIT。其中BIOS ACM可测量BIOS并执行BIOS的某些安全功能，而SINIT ACM可执行操作系统TCB（TBOOT）模块的测量和运行工作。BIOS ACM和SINIT ACM通常都包含在系统BIOS映像中（这并非严格要求），但如果需要，它们也可以被操作系统更新和替换（详见下文“安全运行”一节）。

ACM是可信测量的核心根，因此需要在最高安全级别上运行，并且需要保护它免受各种类型的攻击。处理器的微码可将ACM模块复制到安全内存中，并在执行各种检查后允许其执行。处理器会验证ACM在设计上是否适用于目标芯片组。此外，还会验证ACM的完整性、版本以及数字签名是否与硬编码到芯片组保险丝（Fuse）中的公钥相匹配。如果上述任何一项检查失败，则GETSEC指令将拒绝执行ACM。

安全运行的另一项关键功能是对TPM的动态信任根测量（Dynamic Root of Trust Measurement，DRTM）提供了支持。如上文“测量启动”一节所述，16个不同的TPM PCR寄存器（0到15）提供了启动测量所需的存储。启动管理器可以扩展这些PCR，但除非重置平台（或上电），否则无法清除其内容。这也解释了为何此类测量称为静态测量。动态测量是对无须重置平台即可重置的PCR进行的测量。安全运行和受信任的操作系统使用了六个动态PCR（动态PCR共有八个，但另外两个是预留的，操作系统暂未使用）。

在典型的TXT启动序列中，启动处理器会在验证了ACM的完整性后执行ACM启动代码，然后测量关键的BIOS组件，随后退出ACM安全模式并跳转至UEFI BIOS启动代码。接下来，BIOS会测量其余的所有代码，配置平台，验证测量结果，执行GETSEC指令。这条TXT指令可以加载BIOS ACM模块，由该模块执行安全检查并锁定BIOS配置。在这个阶段，UEFI BIOS可以测量每个选项ROM代码（对于每个设备）以及初始程序加载（Initial Program Load，IPL）。至此，平台就已经处于可以引导操作系统（具体来说，将使用IPL引导）的状态。

TXT启动序列是静态信任根测量（Static Root of Trust Measurement，SRTM）的一部分，因为受信任的BIOS代码（以及启动管理器）已经通过验证并处于良好的已知状态，在下次平台重置前将不再发生变化。通常来说，对于启用TXT的操作系统，会用一个特殊的TCB（TBOOT）模块来作为要加载的第一个内核模块。这个TBOOT模块的作用是初始化平台，使其为安全模式的运行做好准备，并初始化安全运行功能。Windows的TBOOT模块名叫TcbLaunch.exe。在启动安全运行功能前，这个TBOOT模块必须被SINIT ACM模块进行认证。因此需要有一些组件来执行GETSEC指令并启动DRTM。在Windows的安全运行模型中，这个组件就是启动库。

1. 此处的安全模式和为了对无法正常启动的系统进行排错而进入的安全模式（safe mode）是不同的概念。——译者注

系统在进入安全模式（secure mode）

![](images/page_61_image_261.png)

此处的安全模式和为了对无法正常启动的系统进行排错而进入的安全模式（safe mode）是不同的概念。——译者注

前，必须先将平台置于已知状态（在这种状态下，除自举处理器外，所有其他处理器都处于一种特殊的空闲状态，因此其他代码都无法执行）。启动库将执行GETSEC指令，指定SENTER操作。这会导致处理器执行下列工作。

1）验证SINIT ACM模块并将其载入处理器的安全内存中。

2）清除所有相关动态的PCR并测量SINIT ACM，以启动DRTM。

3）执行SINIT ACM代码，借此测量受信任的操作系统代码并执行启动控制策略（launch control policy）。该策略决定了当前测量结果（位于某些动态PCR寄存器中）是否允许操作系统被视为“受信任”的。

如果上述任何一个检查失败，将会认定计算机被攻击，ACM将发出TXT重置命令，这会导致任何类型的软件都无法执行，直到平台被强制重置。如果检查均通过，ACM会退出ACM模式并跳转至受信任的操作系统入口点（在Windows中，这个入口点是TcbLaunch.exe模块的TcbMain函数），借此启用安全运行。随后，受信任的操作系统会得到控制权，这样就可以针对自己需要的每个测量结果扩展并重置动态PCR（或使用另一套机制保证信任链）。

整个安全运行功能架构的介绍已经超出了本书范围。TXT规范详情请参考Intel的手册。有关Windows可信执行实现方式的详细介绍，请参阅下文“安全运行”一节。图12-7展示了Intel TXT涉及的全部组件。

![](images/page_61_image_269.jpg)

图12-7 Intel TXT组件

<a id="epub-4f48fa5e503891ee8963"></a>
### **12.1.9 Windows操作系统加载器**

Windows操作系统加载器（Winload）是启动管理器所运行的启动应用程序，其用途是加载并正确执行Windows内核。该过程包含很多重要任务。

·为内核创建执行环境。这包括初始化并使用内核的页表，以及创建内存映射。EFI操作系统加载器还会设置并初始化内核的栈、共享用户页、GDT、IDT、TSS以及段选择器。

·在磁盘栈初始化之前，将需要执行或访问的所有模块载入内存。其中也包括内核和HAL，因为操作系统加载器一旦交出控制权，就需要由内核与HAL来处理基础服务的早期初始化工作。启动过程中不可缺少的驱动程序和注册表系统配置单元需要载入内存。

·确定是否需要执行Hyper-V和安全内核（VSM），如果需要，则会正确加载并启动它们。

·使用新增的高分辨率启动图形库（BGFX，取代了古老的Bootvid.dll驱动程序）绘制第一个背景动画。

·对于支持Intel TXT的系统，协调安全运行功能的启动序列（有关测量启动、安全运行以及Intel TXT功能的详细介绍请参阅上文）。最初这项任务是在虚拟机监控程序加载器中实现的，但从Windows 10的10月更新（RS5）开始，已被转交给了Winload执行。

Windows加载器在每个Windows版本中经历了多次改进和完善。OslMain是主要的加载器函数（被启动管理器调用），它可以（重新）初始化启动库并调用内部的OslpMain。截至撰写这部分内容，启动库支持以下两种执行上下文。

·固件上下文，意味着分页被禁用。实际上分页并未被禁用，而是由执行物理地址一对一映射的固件提供，并且仅固件服务会被用于内存管理。Windows会在启动管理器中使用这种执行上下文。

·应用程序上下文，意味着分页已启用，且由操作系统提供。Windows加载器使用了这个上下文。

在由操作系统加载器接管执行过程前，启动管理器会创建并初始化供Windows内核使用的四级x64页表结构，并且只创建自映射和标识映射项。OslMain会在启动前切换至应用程序上下文。OslPrepareTarget例程会从系统根目录的bootstat.dat文件中读取最后一次启动时的启动/关机状态。

如果最后一次启动失败了两次以上，则会返回到启动管理器并启动恢复环境，否则会直接读取SYSTEM注册表配置单元的\Windows\System32\Config\System，借此判断为了完成启动需要加载哪些设备驱动程序（配置单元是一种包含注册表子树的文件，有关注册表的详细介绍请参阅第10章）。随后会初始化BGFX显示库（绘制第一个背景图像）并在需要时显示高级选项菜单（详见上文“启动菜单”一节）。NT内核启动过程中所需的重要的数据结构之一Loader Block，会在此时进行分配并填充基本信息，例如，系统配置单元的基址和大小、一个随机熵值（如果可能，则将从TPM查询而来）等。

OslInitializeLoaderBlock包含的代码可以查询系统的ACPI BIOS以检索基本设备和配置信息（包括系统CMOS中存储的事件时间和日期信息）。这些信息会被收集到内部数据结构中，并在启动完成后存储在HKLM\HARDWARE\DESCRIPTION注册表键中。这是一个遗留的注册表键，它的存在只是为了保证兼容性。如今，有关硬件的这些信息会存储在即插即用管理器的数据库中。

随后，Winload开始从启动卷加载进行内核初始化所必需的文件。启动卷是被启动的系统的系统目录（通常是\Windows）所在的卷。Winload将执行下列步骤。

1）判断是否需要加载虚拟机监控程序或安全内核（通过BCD的hypervisorlaunchtype选项和VSM策略决定）。如果需要，则会启动虚拟机监控程序设置过程的阶段0。阶段0会将HV加载器模块（Hvloader.dll）预加载到RAM内存中并执行HvlLoadHypervisor初始化例程。后者将虚拟机监控程序映像（Hvix64.exe、Hvax64.exe或Hvaa64.exe，取决于架构）及其所有依赖项加载并映射到内存。

2）枚举所有可被固件枚举的磁盘，并将列表附加给加载器参数块（Loader Parameter Block）。此外，如果在配置数据中进行了指定，还会加载聚合初始计算机配置的配置单元（Imc.hiv）并将其附加给加载器块。

3）初始化内核代码完整性模块（CI.dll）并构建CI加载器块。该模块随后会在NT内核与安全内核间共享。

4）处理任何未决的固件更新（Windows 10支持通过Windows Update分发固件更新）。

5）加载相应的内核和HAL映像（默认为Ntoskrnl.exe和Hal.dll）。如果Winload加载这两个文件失败，则将会显示错误信息。在开始加载这两个模块的依赖项之前，Winload会通过数字证书验证其内容并载入API Set Schema系统文件。这样即可处理API Set的导入了。

6）初始化调试器，加载正确的调试器传输。

7）如果需要，则加载CPU微码更新模块（Mcupdate.dll）。

8）OslpLoadAllModules最后会加载NT内核和HAL依赖的模块：ELAM驱动程序、核心扩展、TPM驱动程序，以及其他需要在启动时运行的驱动程序（会按照顺序加载，文件系统驱动程序会优先加载）。启动设备驱动程序是指启动系统所必需的驱动程序。这些驱动程序的配置存储在SYSTEM注册表配置单元中。每个设备驱动程序都在HKLM\SYSTEM\CurrentControlSet\Services之下有一个注册表子键。例如，Services有一个名为rdyboost、适用于ReadyBoost驱动程序的子键，如图12-8所示（有关Services注册表项的详细介绍，请参阅第10章中的“Windows服务”一节）。所有启动驱动程序的启动值均为SERVICE\_BOOT\_START (0)。

![](images/page_61_image_293.jpg)

图12-8 ReadyBoost驱动程序的服务设置

9）到这一阶段，为了正确分配物理内存，Winload依然使用EFI固件提供的服务（AllocatePages启动服务例程）。虚拟地址转换工作此时由运行在应用程序执行上下文中的启动库负责管理。

10）读入用于实现国际化的NLS（国家语言系统）文件。默认情况下，这些文件为l\_intl.nls、C\_1252.nls和C\_437.nls。

11）如果评估后的策略需要启动VSM，则会执行安全内核设置工作的阶段0，借此解析VSM加载器支持例程（由Hvloader.dll模块导出）的位置，并加载安全内核模块（Securekernel.exe）及其所有依赖项。

12）对于S版本的Windows，还将判断Windows应用程序的最低用户模式可配置代码完整性签名的级别。

13）调用OslArchpKernelSetupPhase0例程，执行内核转换所需的内存步骤，例如分配GDT、IDT和TSS，映射HAL虚拟地址空间，分配内核栈、共享用户页以及USB传统交接（legacy handoff）。Winload会使用UEFI的GetMemoryMap设施来获取完整的系统物理内存映射，并将属于EFI运行时代码/数据的每个物理页映射至虚拟内存空间。随后完整的物理映射将被传递给操作系统内核。

14）执行VSM设置过程的阶段1，将所需的全部ACPI表从VTL0复制到VTL1内存（该步骤还会创建VTL1页表）。

15）虚拟内存转换模块已完全正常运行，因此，Winload将调用ExitBootServices这个UEFI函数来摆脱固件启动服务，并使用UEFI的运行时函数SetVirtualAddressMap将剩余的运行时UEFI服务重映射至所创建的虚拟地址空间。

16）如果需要，将启动虚拟机监控程序和安全内核（严格按照该顺序启动）。如果成功，执行控制权将返回给Hyper-V根分区上下文中的Winload（有关Hyper-V的详细信息请参阅第9章）。

17）通过OslArchTransferToKernel例程将执行权转交给内核。

<a id="epub-b8b601aee19b2983cef3"></a>
### **12.1.10 从iSCSI启动**

Internet SCSI（iSCSI）设备是一种网络附加存储设备，借此可通过iSCSI主机总线适配器（HBA）或以太网连接远程物理磁盘。不过这些设备和传统的网络附加存储（NAS）有较大不同，因为可以针对磁盘提供块级访问，而传统NAS使用了基于逻辑访问的网络文件系统。因此使用Microsoft iSCSI发起程序通过以太网连接提供访问的iSCSI磁盘，能像其他任何类型的磁盘一样出现在启动加载器和操作系统中。使用iSCSI磁盘代替本地存储，可以帮助企业节约空间、耗电量以及降低冷却压力。

传统上，虽然Windows只支持从本地连接的磁盘启动，或通过PXE进行网络启动，但现代版本的Windows也可通过一种名为iSCSI启动的机制原生支持从iSCSI设备启动。如图12-9所示，启动加载器（Winload.efi）会读取必须存在于物理内存中（通常通过ACPI暴露）的iSCSI启动固件表（iBFT）来检测系统是否支持iSCSI启动设备。借助iBFT，Winload可以获知远程磁盘的位置、路径和认证信息。如果存在该表，Winload会打开并加载制造商提供的网络接口驱动程序，这些驱动程序采用CM\_SERVICE\_NETWORK\_BOOT\_LOAD (0x1)启动标志。

![](images/page_61_image_307.jpg)

图12-9 iSCSI启动架构

此外，Windows安装程序也可以读取该表来确定可启动的iSCSI设备，进而直接安装到此类设备上，这样就不需要使用安装镜像了。在Microsoft iSCSI发起程序的帮助下，Windows就获得了从iSCSI启动的能力。

<a id="epub-8e4defacd0aafe4ab59c"></a>
### **12.1.11 虚拟机监控程序加载器**

虚拟机监控程序加载器（文件名为Hvloader.dll）作为一个启动模块，可正确加载并启动Hyper-V虚拟机监控程序和安全内核。有关Hyper-V与安全内核的详细介绍请参阅第9章。虚拟机监控程序加载器模块已深入集成于Windows加载器，其主要目标有两个。

·检测硬件平台，加载并启动正确版本的Windows虚拟机监控程序（Intel系统为Hvix64.exe，AMD系统为Hvax64.exe，ARM64系统为Hvaa64.exe）。

·解析虚拟安全模式（Virtual Secure Mode，VSM）策略，加载并启动安全内核。

在Windows 8中，该模块是一个由Winload按需加载的外部可执行文件。当时，虚拟机监控程序加载器唯一的作用是加载并启动Hyper-V。随着VSM和可信启动功能的引入，该架构已重新设计，使得不同的组件可实现更紧密的集成。

如上文所述，虚拟机监控程序的设置分为两个阶段。第一阶段始于Winload中NT加载器块初始化完成之后的那一刻。HvLoader会通过某些CPUID指令检测目标平台，复制UEFI的物理内存映射，并发现IOAPIC和IOMMU。随后，HvLoader会将正确的虚拟机监控程序映像（以及所有依赖项，如调试器传输）载入内存，并检查虚拟机监控程序的版本信息与预期是否一致（这解释了HvLoader为何无法启动不同版本的Hyper-V）。在这一阶段，HvLoader会收集虚拟机监控程序加载器块，这是一种重要的数据结构，可用于在HvLoader和虚拟机监控程序（类似于Windows加载器块）本身之间传递重要的系统参数。第一阶段最重要的步骤是构建虚拟机监控程序页表层次结构。这种刚生成的页表只包含虚拟机监控程序映像（及其依赖项）与第一个兆字节之下的系统物理页之间的映射。后者是一种由启动过渡代码（详见下文）使用的标识映射。

当Winload最后的工作完成时，便会开始第二阶段：UEFI固件的启动服务已被弃用，因此HvLoader代码会将UEFI运行时服务的物理地址范围复制到虚拟机监控程序加载器块，并捕获处理器状态；随后会禁用中断、调试器和分页；接着将调用HvlpTransferToHypervisorViaTransitionSpace，将代码的执行转移到1MB之下的物理页。位于这里的代码（过渡代码）将切换页表，重新启用分页，并转移到虚拟机监控程序代码（实际上会创建两个地址空间）。虚拟机监控程序启动后，将使用保存的处理器上下文，以正确方式将代码的执行转回给一个名为根分区（详见第9章）的新虚拟机上下文中运行的Winload。

由于一些操作只能在虚拟机监控程序启动之后进行，因此虚拟安全模式的启动分为三个阶段。

1）第一阶段与虚拟机监控程序设置过程的第一阶段非常类似。数据被从Windows加载器块复制到刚分配的VSM加载器块，生成主密钥、IDK密钥和Crashdump密钥，SecureKernel.exe模块会被载入内存。

2）第二阶段由Winload在OslPrepareTarget工作过程的后期发起，此时虚拟机监控程序已初始化完成但尚未运行。与虚拟机监控程序设置过程的第二阶段类似，UEFI运行时服务的物理地址范围会被复制到VSM加载器块，同时复制的还有ACPI表、代码完整性数据、完整的系统物理内存映射，以及虚拟化调用的代码页。第二阶段还会使用OslpVsmBuildPageTables函数构建用于受保护VTL1内存空间的受保护页表层次结构及所需GDT。

3）第三阶段是最终的“运行”阶段。虚拟机监控程序已经运行起来，第三阶段将执行最终的检查（例如检查是否存在IOMMU，根分区是否具备VSM特权IOMMU，这对VSM很重要，详见第9章）。这个阶段还会设置加密的虚拟机监控程序崩溃转储区域，复制VSM加密密钥，并将执行转移给安全内核入口点（SkiSystemStartup）。安全内核入口点代码运行在VTL 0下。VTL 1则是随后由安全内核代码通过HvCallEnablePartitionVtl这个虚拟化调用启动的（详见第9章）。

<a id="epub-75867819b5ee7c571c88"></a>
### **12.1.12 VSM启动策略**

启动时，Windows加载器需要判断是否启动虚拟安全模式（Virtual Secure Mode，VSM）。为保证所有恶意软件都无法禁用这种新的防护措施，系统会使用一种特殊的策略来密封VSM启动设置。默认配置下，当首次启动时（Windows安装程序复制完Windows文件后），Windows加载器会使用OslSetVsmPolicy例程读取并密封VSM配置，这些配置存储在HKLM\SYSTEM\CurrentControlSet\Control\DeviceGuard下的VSM根注册表键中。

VSM可由不同的源启用。

·**Device Guard场景**。每个场景都以子键形式存储在VSM根键下。名为Enabled的DWORD注册表值控制对应的场景中是否启用。如果有一个或多个场景被激活，那么VSM将被启用。

·**全局设置**。存储在注册表值EnableVirtualizationBasedSecurity中。

·**HVCI代码完整性策略**。存储在代码完整性策略文件（Policy.p7b）中。

另外，默认情况下，启用虚拟机监控程序的同时，也将自动启用VSM（除非存在HyperVVirtualizationBasedSecurityOptOut注册表值）。

每个VSM激活源都可以指定一个锁定策略。如果锁定模式已启用，则Windows加载器会构建一个名为VbsPolicy的安全启动变量，并在其中存储VSM激活模式和平台配置。VSM平台的一部分配置会根据检测到的系统硬件动态生成，另外一部分配置则可直接从VSM根键下的RequirePlatformSecurityFeatures注册表值中读取。随后每次启动时都会读取这个安全启动变量，而该变量中存储的配置将始终替代Windows注册表中的配置。

这样，即使恶意软件通过修改Windows注册表禁用了VSM，Windows依然可以忽略这些改动，以保证用户环境的安全。恶意软件无法修改VSM安全启动变量，因为根据安全启动规范的要求，只有包含可信任数字签名的新变量才可以修改或删除原先的变量。微软提供了一个特殊的签名工具可以禁用VSM保护，该工具是一个特殊的EFI启动应用程序，可以设置另一个名为VbsPolicyDisabled的带签名的安全启动变量。Windows加载器可以在启动时识别该变量。如果发现该变量存在，则Winload将删除VbsPolicy安全变量，并修改注册表以禁用VSM（同时修改全局设置和每个激活的场景）。

**实验：理解VSM策略**

在这个实验中，我们将了解安全内核的启动过程是如何抵抗外部篡改的。首先请在兼容的Windows版本（通常为专业版或商业版）中启用基于虚拟化的安全性（Virtualization Based Security，VBS）。在这些版本的系统中，我们可以通过任务管理器快速了解VBS是否已启用。如果VBS已启用，即可在“**详细信息**”选项卡下看到一个名为Secure System的进程。不过即便已经启用，也别忘了检查UEFI锁是否已启用。在开始菜单的搜索框中输入“**组策略编辑器**”（或gpedit.msc）并启动本地组策略编辑器控制台，随后依次进入“计算机配置”→“管理模板”→“系统”→“Device Guard”，双击“**打开基于虚拟化的安全**”。请确保该策略设置为“**已启用**”，并且相关选项的设置如下图所示。

![](images/page_61_image_332.jpg)

接下来需要检查安全启动是否已启用（为此可以使用系统信息工具或系统BIOS配置工具确认安全启动的激活状态），随后重启系统。“使用UEFI锁启用”选项甚至可以防止管理员权限的用户进行篡改。重启系统后，通过相同的组策略禁用VBS（务必将所有设置都禁用）并删除HKEY\_LOCAL\_MACHINE\SYSTEM\CurrentControlSet\Control\DeviceGuard下的所有注册表键和值（也可将其全部设置为“0”）。请使用注册表编辑器正确删除所有值。

![](images/page_61_image_334.jpg)

使用管理员权限运行的命令提示符窗口运行“bcdedit/set {current} hypervisorlaunchtype off”命令禁用虚拟机监控程序，然后再次重启系统。系统重启后，即便VBS和虚拟机监控程序已经按照预期正确关闭，依然可以通过任务管理器看到Secure System和LsaIso进程。这是因为UEFI服务变量VbsPolicy依然包含原策略，因此，恶意程序或用户无法轻易禁用这一层额外的保护。为了确认这一点，请运行eventvwr打开系统事件查看器并进入“Windows日志”→“系统”。向下拖动事件列表，应该能看到有一条描述VBS激活类型的事件（事件来源为Kernel-Boot）。

![](images/page_61_image_336.jpg)

VbsPolicy是一种由启动服务认证的UEFI变量，这意味着当操作系统切换到运行时模式后，该变量将不可见。上一个实验中用到的UefiTool工具无法显示此类变量。为了查看VbsPolicy变量内容，请再次重启计算机，禁用安全启动，随后使用Efi Shell。Efi Shell（包含在本书随附资源中）必须复制到FAT32文件系统U盘的efi\boot路径下，并将其命名为bootx64.efi。随后用这个U盘启动系统即可运行Efi Shell。接着请运行下列命令：

dmpstore VbsPolicy -guid 77FA9ABD-0359-4D32-BD60-28F4E78F784B

（77FA9ABD-0359-4D32-BD60-28F4E78F784B是安全启动私有命名空间的GUID。）

![](images/page_61_image_340.jpg)

<a id="epub-3fc606b1d7b1188a784d"></a>
### **12.1.13 安全运行**

如果可信执行（通过VSM策略中的一个特定功能值）已启用，并且系统兼容该功能，那么Winload将启用一个与常规启动路径略有差异的全新启动路径。这个新启动路径称为安全运行（secure launch）。安全运行实现了Intel可信启动（TXT）技术（或AMD64的SKINIT技术）。可信启动通过两个组件实现：启动库和TcbLaunch.exe文件。启动库在初始化的时候会检测到可信启动功能已启用，并注册一个拦截不同事件的启动回调。可拦截事件包括启动应用程序运行、哈希计算及启动应用程序结束。Windows加载器在这个早期环节并不加载虚拟机监控程序，而会执行安全运行设置过程的三个阶段（从现在开始，我们将“安全运行的设置过程”称为“TCB设置过程”）。

如上文所述，安全运行的最终目标是运行安全的启动序列，其中CPU是唯一可信任的根。为此，系统需要摆脱对所有固件的依赖。

为了实现这一点，Windows会创建一个RAM磁盘并将其格式化为FAT文件系统，其中包含Winload、虚拟机监控程序、VSM模块，以及启动系统所需的全部操作系统启动组件。Windows加载器（Winload）会使用BlImgLoadBootApplication例程将TcbLaunch.exe从系统启动磁盘读入内存。后者将触发可由TCB启动回调管理的三个事件。该回调首先会准备运行测量启动环境（Measured Launch Environment，MLE）；然后检查ACM模块和ACPI表，并映射所需的TXT区域；最后用一个特殊的TXT MLE例程替换启动应用程序的入口点。

在OslExecuteTransition例程运行的最新阶段，Windows加载器并不会启动虚拟机监控程序的运行序列。相反，它会将执行转交给TCB运行序列，这个过程相当简单。TCB启动应用程序将通过上文介绍过的BlImgStartBootApplication例程启动。修改后的启动应用程序入口点将调用TXT MLE运行例程，借此执行GETSEC(SENTER) TXT指令。该指令可测量内存中的TcbLaunch.exe可执行文件（TBOOT模块），如果测量成功，则MLE运行例程会将代码执行转交给真正的启动应用程序入口点（TcbMain）。

安全运行环境中执行的第一个代码是TcbMain函数。这个实现相当简单：重新初始化启动库，注册事件以接收虚拟化运行/恢复通知，随后调用安全RAM磁盘中Tcbloader.dll模块内的TcbLoadEntry。Tcbloader.dll模块是受信任Windows加载器的小型版本，其作用是加载、验证并启动虚拟机监控程序，设置虚拟化调用页面，以及运行安全内核。安全运行过程就此结束，接下来将由虚拟机监控程序和安全内核负责NT内核与其他模块的验证工作并提供信任链。随后执行将返回Windows加载器，并通过标准的OslArchTransferToKernel例程回到Windows内核。

图12-10展示了安全运行功能的结构与涉及的所有组件。用户可以使用本地组策略编辑器启用安全运行功能，为此只需要在“计算机配置”→“管理模板”→“系统”→“Device Guard”下调整“打开基于虚拟化的安全”设置即可。

**注意** 可信启动的ACM模块由Intel提供，依赖于特定芯片组。大部分TXT接口都是物理内存中的内存映射。这意味着HvLoader甚至可以访问SINIT区域，验证SINIT ACM版本，并在需要时对其更新。Windows使用一个特殊的压缩WIM文件（名为Tcbres.wim）实现了这一点，该文件中包含每个芯片组的所有已知SINIT ACM模块。如果需要，MLE准备阶段还可以打开该压缩文件，从中提取正确的二进制模块，并用它替换TXT区域中原始的SINIT固件内容。当调用安全运行过程时，CPU会将SINIT ACM载入安全内存，验证其数字签名的完整性，随后将其公钥的哈希值与芯片组中硬编码的哈希值进行对比。

![](images/page_61_image_349.jpg)

图12-10 安全运行功能的结构与涉及的所有组件。请留意来自RAM磁盘的虚拟机监控程序和安全内核

**AMD平台上的安全运行**

虽然安全运行功能仅适用于支持TXT技术的Intel计算机，但从Windows 10的2020年春季更新开始，Windows提供了对SKINIT的支持，这是AMD开发的一项类似技术，可用于从最初不受信任的操作模式开始，以可验证的方式启动可信任的软件。

SKINIT的用途与Intel的TXT相同，也可用于安全运行功能的启动流程。不过与TXT的不同之处在于，SKINIT基于一种名为安全加载器（Secure Loader，SL）的小型软件，在Windows中，SL是通过AMD所提供的Amddrtm.dll库文件的资源节中包含的amdsl.bin二进制文件实现的。SKINIT指令可以重新初始化处理器，进而建立安全的执行环境，并以一种无法篡改的方式开始执行SL。安全加载器位于安全加载器程序块中，这个64KB的结构可由SKINIT指令转换到TPM中。TPM可测量SL的完整性并将执行转交给它的入口点。

SL可以验证系统状态，将测量结果扩展到PCR中，并将执行转交给AMD MLE运行例程，该例程位于TcbLaunch.exe模块中一个单独的二进制文件内。MLE例程可以初始化IDT和GDT并构建将处理器切换至长模式所需的页表（AMD计算机中的MLE执行于32位受保护模式下，这是为了尽可能地减少TCB中的代码）。与Intel系统一样，最后它会跳回TcbLaunch，重新初始化启动库，注册事件以接收虚拟化运行/恢复通知，随后调用Tcbloader.dll模块内的TcbLoadEntry。从这里往后，引导流程就与Intel系统中实现的安全运行功能完全相同了。

<a id="epub-c2e1ccadeee233c34e31"></a>
### **12.1.14 初始化内核与执行体子系统**

当Winload调用Ntoskrnl时，它会传递一种名为加载器参数块的数据结构。加载器参数块包含系统分区和启动分区路径、一个到内存表（由Winload生成，用于描述系统物理内存）的指针、一个物理硬件树（用于构建易失性的HARDWARE注册表配置单元）、一个SYSTEM注册表配置单元在内存中的副本，以及一个指向Winload已加载启动驱动程序列表的指针。此外还包含到目前为止执行过的所有与启动工作有关的其他信息。

**实验：加载器参数块**

启动时，内核会在KeLoaderBlockvariable中保留一个指向加载器参数块的指针。内核会在启动过程的第一阶段丢弃该参数块，因此，查看该结构内容的唯一方法是在启动前连接内核调试器，并在最初的内核调试器断点处断开。如果可以做到这一点，那么可使用dt命令转储这个参数块，如下所示：

kd> dt poi(nt!KeLoaderBlock) nt!LOADER\_PARAMETER\_BLOCK

+0x000 OsMajorVersion   : 0xa

+0x004 OsMinorVersion   : 0

+0x008 Size             : 0x160

+0x00c OsLoaderSecurityVersion : 1

+0x010 LoadOrderListHead :\_LIST\_ENTRY [ 0xfffff800\`2278a230 - 0xfffff800\`2288c150 ]

+0x020 MemoryDescriptorListHead :\_LIST\_ENTRY [ 0xfffff800\`22949000 - 0xfffff800

\`22949de8 ]

+0x030 BootDriverListHead :\_LIST\_ENTRY [ 0xfffff800\`22840f50 - 0xfffff800\`2283f3e0 ]

+0x040 EarlyLaunchListHead :\_LIST\_ENTRY [ 0xfffff800\`228427f0 - 0xfffff800\`228427f0 ]

+0x050 CoreDriverListHead :\_LIST\_ENTRY [ 0xfffff800\`228429a0 - 0xfffff800\`228405a0 ]

+0x060 CoreExtensionsDriverListHead :\_LIST\_ENTRY [ 0xfffff800\`2283ff20 - 0xfffff800

\`22843090 ]

+0x070 TpmCoreDriverListHead :\_LIST\_ENTRY [ 0xfffff800\`22831ad0 - 0xfffff800\`22831ad0 ]

+0x080 KernelStack      : 0xfffff800\`25f5e000

+0x088 Prcb             : 0xfffff800\`22acf180

+0x090 Process          : 0xfffff800\`23c819c0

+0x098 Thread           : 0xfffff800\`23c843c0

+0x0a0 KernelStackSize  : 0x6000

+0x0a4 RegistryLength   : 0xb80000

+0x0a8 RegistryBase     : 0xfffff800\`22b49000 Void

+0x0b0 ConfigurationRoot : 0xfffff800\`22783090\_CONFIGURATION\_COMPONENT\_DATA

+0x0b8 ArcBootDeviceName : 0xfffff800\`22785290 "multi(0)disk(0)rdisk(0)partition(4)"

+0x0c0 ArcHalDeviceName : 0xfffff800\`22785190 "multi(0)disk(0)rdisk(0)partition(2)"

+0x0c8 NtBootPathName   : 0xfffff800\`22785250 "\WINDOWS\"

+0x0d0 NtHalPathName    : 0xfffff800\`22782bd0 "\"

+0x0d8 LoadOptions      : 0xfffff800\`22772c80 "KERNEL=NTKRNLMP.EXE NOEXECUTE=OPTIN

HYPERVISORLAUNCHTYPE=AUTO DEBUG ENCRYPTION\_KEY=\*\*\*\*

DEBUGPORT=NET

HOST\_IP=192.168.18.48 HOST\_PORT=50000 NOVGA"

+0x0e0 NlsData          : 0xfffff800\`2277a450\_NLS\_DATA\_BLOCK

+0x0e8 ArcDiskInformation : 0xfffff800\`22785e30\_ARC\_DISK\_INFORMATION

+0x0f0 Extension        : 0xfffff800\`2275cf90\_LOADER\_PARAMETER\_EXTENSION

+0x0f8 u                :

+0x108 FirmwareInformation :\_FIRMWARE\_INFORMATION\_LOADER\_BLOCK

+0x148 OsBootstatPathName : (null)

+0x150 ArcOSDataDeviceName : (null)

+0x158 ArcWindowsSysPartName : (null)

此外，也可以针对MemoryDescriptorListHead字段使用!loadermemorylist命令来转储物理内存范围：

![](images/page_61_image_398.jpg)

加载器参数扩展可以显示系统硬件、CPU功能以及启动类型等实用信息：

kd> dt poi(nt!KeLoaderBlock) nt!LOADER\_PARAMETER\_BLOCK Extension

+0x0f0 Extension : 0xfffff800\`2275cf90\_LOADER\_PARAMETER\_EXTENSION

kd> dt 0xfffff800\`2275cf90\_LOADER\_PARAMETER\_EXTENSION

nt!\_LOADER\_PARAMETER\_EXTENSION

+0x000 Size             : 0xc48

+0x004 Profile          :\_PROFILE\_PARAMETER\_BLOCK

+0x018 EmInfFileImage   : 0xfffff800\`25f2d000 Void

...

+0x068 AcpiTable        : (null)

+0x070 AcpiTableSize    : 0

+0x074 LastBootSucceeded : 0y1

+0x074 LastBootShutdown : 0y1

+0x074 IoPortAccessSupported : 0y1

+0x074 BootDebuggerActive : 0y0

+0x074 StrongCodeGuarantees : 0y0

+0x074 HardStrongCodeGuarantees : 0y0

+0x074 SidSharingDisabled : 0y0

+0x074 TpmInitialized   : 0y0

+0x074 VsmConfigured    : 0y0

+0x074 IumEnabled       : 0y0

+0x074 IsSmbboot        : 0y0

+0x074 BootLogEnabled   : 0y0

+0x074 FeatureSettings  : 0y0000000 (0)

+0x074 FeatureSimulations : 0y000000 (0)

+0x074 MicrocodeSelfHosting : 0y0

...

+0x900 Bootflags        : 0

+0x900 DbgMenuOsSelection : 0y0

+0x900 DbgHiberBoot     : 0y1

+0x900 DbgSoftRestart   : 0y0

+0x908 InternalBootflags : 2

+0x908 DbgUtcBootTime   : 0y0

+0x908 DbgRtcBootTime   : 0y1

+0x908 DbgNoLegacyServices : 0y0

Ntoskrnl开始执行阶段0，它的初始化过程分为两个阶段，这是第一个阶段（阶段1是第二个阶段）。大部分执行体子系统都有一个初始化函数，可以通过接收参数来识别当前正在执行的阶段。

阶段0期间，中断会被禁用。这个阶段的作用是建立所需的基本结构，以便让阶段1所需要的服务能被调用。Ntoskrnl的启动函数KiSystemStartup会在每个系统处理器的上下文中被调用（详见下文“内核初始化阶段1”一节）。该函数负责初始化处理器的启动结构并设置全局描述符表（Global Descriptor Table，GDT）和中断描述符表（Interrupt Descriptor Table，IDT）。如果从启动处理器调用，启动例程还将初始化控制流防护（Control Flow Guard，CFG）检查功能，并与内存管理器协调以初始化KASLR。KASLR的初始化应当在系统启动的早期阶段完成，这样内核才能为各种虚拟内存区域（如PFN数据库和系统PTE区域，有关KASLR的详细信息请参阅卷1第5章）分配随机VA范围。KiSystemStartup将初始化内核调试器、XSAVE处理器区域，并在需要时初始化KVA影子，随后它会调用KiInitializeKernel。如果KiInitializeKernel在启动CPU上运行，则会执行系统级的内核初始化任务，例如，初始化内部列表以及被所有CPU共享的其他数据结构。它还会构建并压缩系统服务描述符表（System Service Descriptor Table，SSDT）并为内部的KiWaitAlways和KiWaitNever计算随机值，这些值会被用于内核指针的编码中。另外，KiInitializeKernel还会检查虚拟化是否已启动，如果启动，则会映射虚拟化调用页面并开始处理器的启发（有关虚拟机监控程序的启发，请参阅第9章）。

当使用兼容的处理器执行时，KiInitializeKernel还起到其他重要作用：初始化并启用控制强制技术（Control Enforcement Technology，CET）。这是一种相对较新的硬件功能，简单来说，可实现一种硬件影子栈，借此检测并阻止ROP攻击。该技术可保护用户模式应用程序及内核模式驱动程序（但前提是VSM可用）。KiInitializeKernel会初始化Idle进程和线程，并调用ExpInitializeExecutive。KiInitializeKernel和ExpInitializeExecutive通常会在每个系统处理器上执行。当由启动处理器执行时，ExpInitializeExecutive会依赖负责协调过程阶段0的InitBootProcessor函数，而后续处理器只需要调用InitOtherProcessors即可。

**注意** ROP（Return-Oriented Programming，返回导向的编程）是一种可被攻击利用的技术，攻击者可获得对程序调用栈的控制，进而劫持程序的控制流，并执行精心选择的机器指令序列（名为“Gadget”，小工具），而这些机器指令已经存在于计算机内存中了。通过将多个这种“小工具”精心连接在一起，攻击者即可在计算机上执行任意操作。

InitBootProcessor首先会验证启动加载器。如果用于运行Windows的启动加载器版本与正确的Windows内核不匹配，那么该函数会让系统崩溃并显示LOADER\_BLOCK\_MISMATCH错误检查代码（0x100）。如果匹配，则该函数会初始化CPU的旁视指针（look-aside pointer）池，随后查询并遵守BCD的Burnmemory启动选项，抛弃这个选项值所指定数量的物理内存。该函数会对Winload所加载的NLS文件（详见上文）执行足够数量的初始化操作，进而让从Unicode到ANSI的转换以及其他OEM转换可以正常工作。接下来，该函数会继续初始化Windows硬件错误架构（Windows Hardware Error Architecture，WHEA）并调用HAL函数HalInitSystem，该函数为HAL提供了一个在Windows进一步执行重要的初始化任务之前获得系统控制权的机会。HalInitSystem负责初始化并启动HAL的不同组件，如ACPI表、调试器描述符、DMA、固件、I/O MMU、系统计时器、CPU拓扑、性能计数器及PCI总线。HalInitSystem的一个重要职责是让每个CPU中断控制器准备好接收中断，以及配置间隔时钟计时器中断，该中断主要用于CPU时间计量（有关CPU时间计量的详情，请参阅本书卷1第4章）。

当HalInitSystem退出后，InitBootProcessor将接手并开始计算时钟计时器的倒数过期时间。在大部分现代处理器中，会使用这种倒数来优化除法计算，借此还可以更快速地执行乘法运算，并且因为Windows必须对当前的64位时间值进行除法运算才能找出即将过期的计时器，这种静态计算有助于减少时钟间隔激发时的中断延迟。InitBootProcessor使用了一个辅助例程CmInitSystem0，以从SYSTEM配置单元的控制向量中获取注册表值。这个数据结构包含超过150种内核调优选项，同时也是HKLM\SYSTEM\CurrentControlSet\Control注册表键的一部分，其中甚至包含了当前安装系统的许可数据和版本信息等。所有这些信息都会预加载并存储在全局变量中。随后，InitBootProcessor会继续设置系统根路径，在内核映像中寻找要在蓝屏界面上显示的崩溃信息字符串，并将其位置缓存起来，以避免在出现崩溃时再进行查找，因为这种方式很危险并且不可靠。随后，InitBootProcessor会初始化计时器子系统以及共享的用户数据页。

至此，InitBootProcessor已经准备好为执行体、驱动程序认证器以及内存管理器调用阶段0初始化例程。这些组件将执行下列初始化任务。

1）执行体初始化各种内部锁、资源、列表及变量，并验证注册表中的产品套件类型是否有效，这是为了阻止随意修改注册表数据，以便“升级”为并未实际购买的Windows版本。这只是内核中执行的众多此类检查之一。

2）如果被启用，驱动程序认证器会初始化各种设置，并根据系统的当前状态（如是否启用了安全模式）和认证选项执行不同的行为。它还会针对随机选择驱动程序的测试挑选要测试的目标驱动程序。

3）内存管理器构建页表、PFN数据库和内部数据结构，这些都是提供基本内存服务所必需的。首先，它会强制执行物理内存最大支持量的限制，并为系统文件缓存构建预留一块区域。随后它会为分页和非分页内存池创建内存区域（详见本书卷1第5章）。其他执行体子系统、内核以及设备驱动程序会使用这两个内存池分配自己的数据结构。最后，它会创建UltraSpace，这是一个16TB的区域，能为不需要TLB刷新、快速且低开销的页面映射提供支持。

接下来，InitBootProcessor会启用虚拟机监控程序CPU动态分区（如果已启用且具备适当许可），并调用HalInitializeBios，设置HAL中与传统BIOS模拟代码有关的部分。这些代码可用于允许访问（或模拟访问）16位实模式中断和内存，它们主要被Bootvid所使用（该驱动程序已被BGFX取代，但出于兼容性的目的而保留）。

至此，InitBootProcessor枚举了Winload加载的启动时运行的驱动程序，并会调用DbgLoadImageSymbols以便让内核调试器（如果已连接）加载这些驱动程序的符号。如果主机调试器已经配置了符号加载时选项上的断点，那么这将是内核调试器能够获得系统控制权的第一个点。InitBootProcessor随后会调用HvlPhase1Initialize，由它来执行之前阶段尚未完成的剩余的HVL初始化工作。如果计算机配置为使用紧急管理服务（EMS），当该函数返回时，还会调用HeadlessInit以初始化串口控制台。

InitBootProcessor还会构建启动过程稍后将会用到的版本信息，如构建编号、Service Pack版本、Beta版本状态等。随后，它会将Winload之前加载的NLS表载入分页池，重新进行初始化，并按照全局标记的指定创建内核栈跟踪数据库（有关全局标记的详细信息，请参阅本书卷1第6章）。

最后，InitBootProcessor会调用对象管理器、安全引用监视器、进程管理器、用户模式调试框架以及即插即用管理器。这些组件将执行下列初始化工作。

1）在对象管理器初始化过程中，将定义构建对象管理器命名空间所必需的对象，这样，其他子系统就可以向其中插入对象。此外还会创建系统进程和全局内核句柄表，这样就可以开始进行资源跟踪了。此时还会计算加密对象头所用的值，并创建Directory和SymbolicLink类型的对象。

2）安全引用监视器会初始化与安全性有关的全局变量（如系统SID和特权LUID）和内存数据库，并创建Token类型的对象。随后它将创建并准备第一个Local System账户令牌，以便将其分配给初始进程（有关Local System账户的详细介绍请参阅本书卷1第7章）。

3）进程管理器的大部分初始化工作都在阶段0进行：定义进程、线程、作业以及分区对象类型，设置列表以跟踪活动进程和线程。另外还会初始化系统级的进程缓解选项，并将其与HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Kernel\MitigationOptions注册表值指定的选项合并。随后，进程管理器会创建执行体系统分区对象（名为MemoryPartition0）。这个名称有些误导性，因为该对象实际上是一种执行体分区对象，这是一种新的Windows对象类型，其中封装了内存分区和缓存管理器分区（用于支持新的应用程序容器）。

4）进程管理器会为初始化进程创建一个进程对象，并将其命名为Idle。作为最后一步，进程管理器会创建受保护的System进程和系统线程，以此执行Phase1Initialization例程。该线程并不会立即运行，因为此时中断依然被禁用。System进程是一种受保护进程，可防范用户模式的攻击，因为它的虚拟地址空间被用于映射系统和代码完整性驱动程序所使用的敏感数据。此外，System进程的句柄表还维护了内核句柄。

5）用户模式调试框架创建了调试对象类型的定义，这类对象可用于将调试器连接到进程并接收调试器事件。有关用户模式调试的详细介绍请参阅第8章。

6）将进行即插即用管理器的阶段0初始化，期间将初始化用于同步访问总线资源所需的执行体资源。

当控制返回到KiInitializeKernel之后，还需要为当前处理器分配DPC栈，将IRQL提升至调度级别，并启用中断。随后控制将进入空闲循环，这会导致步骤4创建的系统线程开始执行阶段1（从属处理器开始等待自己的初始化，直到下文将要介绍的阶段1的步骤11）。

<a id="epub-cee037f263b2a747d291"></a>
### **12.1.15 内核初始化阶段1**

只要Idle线程得到执行机会，将开始内核初始化的第一阶段。该阶段包含下列步骤。

1）顾名思义，Phase1InitializationDiscard将丢弃内核映像中INIT节所包含的代码，借此保留内存。

2）初始化线程将自己的优先级设置为31，这是最高优先级，主要是为了防止自己被抢占。

3）评估BCD选项，借此指定虚拟处理器（hypervisorrootproc）数量的最大值。

4）创建NUMA/组拓扑关系，系统会尝试通过这种关系在逻辑处理器和处理器组之间实现最优化的映射关系，除非被相关BCD设置覆盖，否则还会考虑NUMA的位置和距离。

5）HalInitSystem执行自己的第一阶段初始化，让系统准备好接收来自外设的中断。

6）系统时钟中断初始化完成，启用系统时钟的时钟周期（tick）生成工作。

7）初始化传统的启动视频驱动程序（Bootvid），该驱动程序只用于输出调试信息，以及由SMSS启动的原生应用程序（如NT Chkdsk）所生成的信息。

8）内核构建各种字符串和版本信息，如果启用了SOS启动选项，这些信息会通过Bootvid显示在屏幕上。其中包括完整的版本信息、支持的处理器数量以及支持的内存数量。

9）调用电源管理器的初始化过程。

10）通过HalQueryRealTimeClock初始化系统时间，随后将其作为系统的启动时间存储起来。

11）在多处理器系统中，其他处理器将由KeStartAllProcessors和HalAllProcessorsStarted初始化。可被初始化并可支持的处理器数量取决于多种因素的组合，包括实际安装的物理处理器数量、已安装Windows版本的许可信息、启动选项（如numproc和bootproc），以及是否启用了动态分区（仅限服务器系统）。在所有可用处理器均初始化完毕后，系统处理器的相关性会被更新，以涵盖所有处理器。

12）对象管理器初始化全局系统Silo、每个处理器的非分页查找列表和描述符，以及基本审计（如果被系统控制向量启用）。它会创建命名空间根目录（\）、\KernelObjects目录、\ObjectTypes目录以及DOS设备名映射目录（\Global??），并在其中创建Global和GLOBALROOT链接。对象管理器还会创建Silo设备映射，借此控制DOS设备名映射并将其附加给系统进程。它还将创建传统的\DosDevices符号链接（为了维持兼容性），该符号链接会指向Windows子系统设备名映射目录。最后，对象管理器会将每个已注册的对象类型插入\ObjectTypes目录对象中。

13）调用执行体以创建执行体的对象类型，包括信号量、互斥、事件、计时器、键控事件、推锁以及线程池工作器。

14）调用I/O管理器以创建I/O管理器对象类型，包括设备、驱动程序、控制器、适配器、I/O完成、等待完成以及文件对象。

15）内核初始化系统监视器（Watchdog）。监视器主要分两种类型：DPC监视器，负责检查DPC例程的执行时间是否超过指定时间；CPU Keep Alive监视器，负责确认每个CPU是否总能提供响应。如果系统由虚拟机监控程序执行，那么监视器将不被初始化。

16）内核初始化每个CPU的处理器控制块（KPRCB）数据结构，计算NUMA成本阵列，最后计算系统时钟周期和量程时长。

17）无论此前调试器是否被触发，此时内核调试器库都会完成调试设置和参数的初始化工作。

18）事务管理器创建自己的对象类型，例如登记（Enlistment）、资源管理器以及事务管理器类型。

19）为全局系统Silo初始化用户模式调试库（Dbgk）数据结构。

20）如果已启用驱动程序认证器并取决于验证选项，则启用池认证，并开始跟踪系统进程的对象句柄。

21）安全引用监视器在对象管理器命名空间中创建\Security目录，通过安全描述符对该目录提供保护，只允许SYSTEM账户进行完整访问。如果启用了审计，还将初始化审计数据结构。此外，安全引用监视器会初始化内核模式SDDL库并创建在LSA初始化完成后发送信号的事件（\Security\LSA\_AUTHENTICATION\_INITIALIZED）。最后，安全引用监视器会调用内部的CiInitialize例程以首次进行内核代码完整性组件（Ci.dll）的初始化，期间会初始化所有代码的完整性回调并保存启动驱动程序列表，以供后续审计与认证工作使用。

22）进程管理器为执行体系统分区创建系统句柄。首先，该句柄永远不会被取消引用，因此系统分区无法被销毁。随后，进程管理器将初始化对内核可选扩展的支持（详见步骤26）。它会为各种操作系统服务注册主机调用，例如，后台活动审查器（Background Activity Moderator，BAM）、桌面活动审查器（Desktop Activity Moderator，DAM）、多媒体类计划程序服务（Multimedia Class Scheduler Service，MMCSS）、内核硬件跟踪，以及Windows Defender System Guard。最后，如果启用VSM，还会创建第一个最小化进程IUM系统进程，并将其命名为Secure System。

23）创建\SystemRoot符号链接。

24）调用内存管理器以执行第一阶段的初始化工作。首先，该阶段将创建Section对象类型，初始化所有相关结构（如控制区），并创建\Device\PhysicalMemory节对象。随后，它将初始化对内核控制流防护（control flow guard）功能的支持，并创建页面文件支撑的节，这些节将用于描述用户模式CFG位图（有关控制流防护的更多信息请参阅本书卷1第7章）。内存管理器将初始化对内存隔区的支持（仅限兼容SGX的系统），以及对热补丁的支持，还将初始化页面组合数据结构和系统内存事件。最后，它将启动三个内存管理器系统工作线程（Balance Set Manager、Process Swapper和Zero Page Thread详见本书卷1第5章），并创建一个用于将API集Schema内存缓冲区映射至系统空间所使用的节对象（这个系统空间之前已由Windows加载器分配）。这些新创建的系统线程将有机会在阶段1结束后的后续环节中执行。

25）NLS表被映射至系统空间，这样就可以被用户模式进程轻松映射。

26）缓存管理器初始化文件系统缓存数据结构并创建自己的工作线程。

27）配置管理器在对象管理器命名空间中创建\Registry键对象，并将内存中的SYSTEM配置单元作为适当的配置单元文件打开。随后它会将Winload传递来的初始硬件树数据复制到易失的HARDWARE配置单元。

28）系统初始化内核可选扩展。该功能由Windows 8.1引入，目的在于在不使用标准PE（可移植可执行）导出的前提下，将私有系统组件和Windows加载器数据（如内存缓存要求、UEFI运行时服务指针、UEFI内存映射、SMBIOS数据、安全启动策略及代码完整性数据）导出给不同的内核组件（如安全内核）。

29）勘误表管理器（errata manager）初始化并扫描注册表中的勘误信息，以及包含各类驱动程序对应的勘误信息的INF数据库（INF是一种驱动程序安装文件，详见本书卷1第6章）。

30）处理与生产有关的设置。生产模式（manufacturing mode）是一种特殊的操作系统模式，可用于处理与生产商有关的各类任务，例如组件和支持测试。该功能仅适用于移动系统，由UEFI子系统提供。如果固件（通过一个特殊的UEFI协议）告知操作系统这个特殊模式已启用，Windows将从HKLM\System\CurrentControlSet\Control\ManufacturingMode注册表键读/写所有的必要信息。

31）初始化Superfetch及其预取程序。

32）初始化内核虚拟存储管理器，该组件是内存压缩功能的一部分。

33）初始化VM组件，该组件是一种用于与虚拟机监控程序通信的内核可选扩展。

34）初始化并设置当前时区信息。

35）初始化全局文件系统驱动程序数据结构。

36）初始化NT Rtl压缩引擎。

37）如果需要，设置对虚拟机监控程序调试器的支持，这样系统的其他部分就不需要使用自己的设备了。

38）通过在已注册的传输（如Kdcom.dll）中调用KdDebuggerInitialize1例程，执行与调试器传输相关的阶段1工作。

39）高级本地过程调用（ALPC）子系统初始化ALPC端口类型和ALPC可等待端口类型对象，并将旧的LPC对象设置为别名。

40）如果系统（使用BCD的Bootlog选项）启用了启动日志记录，将初始化启动日志文件。如果系统启动到安全模式，则会判断是否需要运行备用shell（例如启动到带命令提示符的安全模式）。

41）调用执行体以执行它的第二阶段初始化工作，这期间会在内核中配置有关Windows许可的部分功能，例如，认证包含了许可数据的注册表设置。此外，如果存在来自启动应用程序的持久数据（如内存诊断结果或从休眠状态恢复的信息），那么相关日志文件和信息还会被写入硬盘或注册表。

42）上述方式的启动还将创建MiniNT/WinPE注册表键，随后在命名空间中创建NLS对象目录，该目录稍后将用于保存各种内存映射NLS文件的节对象。

43）初始化Windows内核代码完整性策略（例如受信任签名方列表和证书哈希）和调试选项，所有相关设置会从加载器程序块复制到内核CI模块（Ci.dll）。

44）再次调用电源管理器并进行初始化。这次将设置对电源请求、电源监视器、用于亮度调整通知的ALPC通道，以及配置文件回调的支持。

45）开始初始化I/O管理器。这是系统启动过程中的一个复杂阶段，大部分启动时间都在处理这一阶段的工作。

I/O管理器首先初始化各种内部结构并创建驱动程序和设备对象类型及它们的根目录：\Driver、\FileSystem、\FileSystem\Filters、\UMDFCommunicationPorts（适用于UMDF驱动程序框架）。然后初始化内核填充码引擎并调用即插即用管理器、电源管理器和HAL，以开始执行动态设备枚举和初始化所涉及的不同阶段（这个复杂而特殊的过程请参阅本书卷1第6章）。最后处理Windows管理规范（WMI）子系统，进而为设备驱动程序提供WMI支持（详见第10章）。期间还将初始化Windows事件跟踪（ETW）并将所有存在的启动持久数据写入ETW事件。

I/O管理器启动与平台相关的错误驱动程序并初始化硬件错误资源的全局表。这二者是Windows硬件错误基础架构的重要组成部分。然后I/O管理器将执行首个安全内核调用，要求安全内核在VTL 1下执行自己初始化过程最后阶段的工作。此外，期间还将初始化加密的安全转储驱动程序，并从Windows注册表（HKLM\System\CurrentControlSet\Control\CrashControl）读取部分配置信息。

再根据依赖性和加载顺序枚举并排序启动时运行的所有驱动程序（有关注册表中所包含的驱动程序加载控制信息处理方式的详细介绍请参阅本书卷1第6章）。所有链接的内核模式DLL都将使用内置的RAW文件系统驱动程序进行初始化。

在这一阶段，I/O管理器还会将Ntdll.dll、Vertdll.dll以及WOW64版本的Ntdll映射至系统地址空间。首先调用所有启动时运行的驱动程序来执行相关的驱动程序初始化工作，接下来会启动系统运行的设备驱动程序。Windows子系统设备名会以符号链接的形式创建到对象管理器的命名空间中。

46）配置管理器注册并启动自己Windows注册表的ETW跟踪日志记录提供程序，以跟踪整个配置管理器的活动。

47）事务管理器设置Windows软件跟踪预处理器（WPP）并注册自己的ETW提供程序。

48）至此，引导时运行的以及系统启动时运行的驱动程序均已加载，勘误表管理器将加载并解析INF数据库中的驱动程序勘误表，并应用注册表PCI配置中的应变措施。

49）如果计算机启动到安全模式，那么这一情况也将被记录到注册表中。

50）除非在注册表中明确禁用，否则将启用Ntoskrnl和驱动程序中内核模式代码的分页。

51）调用电源管理器以完成初始化工作。

52）初始化对内核时钟计时器的支持。

53）在Ntoskrnl的INIT节被丢弃前，系统的其余许可信息（包括注册表中存储的当前策略设置）将被复制到一个私有系统节中，随后设置系统过期时间。

54）调用进程管理器以设置作业速率限制和系统进程创建时间。它将为受保护进程初始化静态环境，并在先前由I/O管理器映射的用户模式系统库（通常是Ntdll.dll、Ntdll32.dll和Vertdll.dll）中查找各种系统定义的入口点。

55）调用安全引用监视器来创建与LSASS通信的Command Server线程。这一阶段将创建引用监视器命令端口，LSA会使用该端口向SRM发送命令（有关Windows实施安全性的详情请参阅卷1第7章）。

56）如果VSM已启用，那么加密的VSM密钥将被保存到硬盘。系统中用户模式的库会被映射至Secure System进程。这样，安全内核就可以收到有关VTL 0下系统DLL的所有必要信息。

57）会话管理器（SMSS）进程（详见本书卷1第2章）将启动。Smss负责为Windows提供可见接口的用户模式环境，下一节将介绍该组件的初始化过程。

58）启用Bootvid驱动程序，以允许NT磁盘检查工具显示输出的字符串。

59）查询TPM启动熵值。这些值在每次启动系统时只能查询一次，通常来说，到这一步，TPM系统驱动程序应该已经查询过了，但如果因为某些原因该驱动程序尚未运行（也许被用户禁用），那么未查询的值依然是可用的。因此，为了避免出现这种情况，内核也可以手动查询该值。正常情况下，内核自己的查询操作应该会失败。

60）加载器参数块使用和引用的所有内存（例如位于INIT节中的Ntoskrnl的初始化代码和所有启动时运行的驱动程序）都将被释放。

作为执行体和内核初始化完成之前的最后一步，第一阶段的初始化线程会将终止时的关键中断标记设置给新的Smss进程，这样，如果Smss进程退出或因为其他原因被终止，那么内核将进行拦截并进入附加的调试器（如果有的话），然后让系统崩溃并显示CRITICAL\_PROCESS\_DIED停止代码。

如果5秒的等待时间结束（也就是说，崩溃并等待5秒后），会话管理器会被认定为已成功启动，第一阶段的初始化线程将会退出。因此，启动处理器将开始执行步骤22中创建的某一个内存管理器系统线程，或返回到Idle循环。

<a id="epub-11f548cbdc8d9cc00015"></a>
### **12.1.16 Smss、Csrss和Wininit**

Smss与其他用户模式进程类似，但有两点不同。首先，Windows认为Smss是操作系统中可信的部分；其次，Smss是一个原生应用程序。由于是受信任的操作系统组件，所以Smss会以轻量级保护进程（Protected Process Light，PPL，详见本书卷1第3章）的方式运行，可以执行其他进程几乎无法执行的工作，如创建安全令牌。由于是原生应用程序，所以Smss并未使用Windows API，它只使用了核心执行体API，这些API被统称为Windows原生API（通常由Ntdll暴露）。Smss并不使用Win32 API，因为在Smss启动时，Windows子系统尚未开始执行。实际上，Smss首要任务之一就是启动Windows子系统。

Smss的初始化过程详见本书卷1第2章“会话管理器”一节，这节内容介绍了Smss初始化过程的所有细节。当主Smss进程创建子Smss进程时，会以参数形式传递两个节对象的句柄。这两个节对象代表了用在多个Smss和Csrss实例之间交换数据所用的共享缓冲区（一个用在父子Smss进程之间通信，一个用在客户端子系统进程之间通信）。主Smss使用RtlCreateUserProcess例程生成子进程，指定一个标记来指示进程管理器新建会话。这种情况下，PspAllocateProcess内核函数将调用内存管理器为新会话创建地址空间。

初始化过程结束时，子Smss启动的可执行文件的名称存储在共享节中。如第2章所述，对于会话0，要启动的可执行文件通常为Wininit.exe；对于任何其他交互式会话，要启动的是Winlogon.exe。这里有一个重要概念需要注意：在新会话0的Smss启动Wininit之前，它首先会通过ALPC端口SmApiPort连接到主Smss并加载和初始化所有子系统。

会话管理器将获得Load Driver特权，并要求内核将Win32k驱动程序（使用NtSetSystemInformation原生API）加载并映射到新会话的地址空间。随后它会启动客户端-服务器的子系统进程（Csrss.exe），并在命令行中指定下列信息：根Windows对象的目录名称（\Windows）、共享节对象的句柄、子系统名称（Windows）以及子系统的DLL。

·Basesrv.dll，子系统进程的服务器端。

·Sxssrv.dll，并行子系统支持扩展模块。

·Winsrv.dll，多用户子系统支持模块。

客户端-服务器子系统进程将执行一些初始化工作：启用一些进程缓解选项，从其令牌中移除不需要的特权，启动自己的ETW提供程序，并初始化CSR\_PROCESS数据结构的链表以跟踪系统中将要启动的所有Win32进程。随后它会解析自己的命令行，获取共享节的句柄，并创建两个ALPC端口。

·CSR API**命令端口**（\Sessions\\Windows\ApiPort）：每个Win32进程都会使用该ALPC端口与Csrss子系统通信（Kernelbase.dll会在自己的初始化例程中连接到该端口）。

·**子系统会话管理器API端口**（\Sessions\\Windows\SbApiPort）：会话管理器用它向Csrss发送命令。

Csrss会创建两个线程，以此调度ALPC端口所收到的命令。最后，它会通过另一个ALPC端口（\SmApiPort）连接到会话管理器，这个端口是之前在Smss初始化过程中创建的（第2章所描述初始化过程中的步骤6）。在连接过程中，Csrss进程会发送自己刚创建的会话管理器API端口的名称。从此刻开始，新的交互式会话就可以启动了。因此，主Csrss线程最终退出。

启动子系统进程后，子Smss会运行自己的初始进程（Wininit或Winlogon）并退出。只有Smss的主实例会保持活跃状态。Smss的主线程会在Csrss的进程句柄上永久等待，而其他ALPC线程会等待创建新会话或子系统的消息。如果Wininit或Csrss意外终止，那么内核将会让系统崩溃，因为这些都是关键进程。如果Winlogon意外终止，那么与其关联的会话会被注销。

**挂起的文件重命名操作**

可执行映像和DLL在使用的时候需要映射到内存中，这使得Windows启动完成后将无法更新核心系统文件（除非使用热修补技术，但这种技术仅适用于微软提供的操作系统补丁）。Windows的MoveFileEx API包含一个选项，可以指定将文件的移动操作推迟到系统下次启动时进行。如果Service Pack和热修复程序必须更新使用中的内存映射文件，则可将需要替换的文件安装到系统中的一个临时位置内，随后使用MoveFileEx API让它们替换使用中的文件。如果使用该选项，则MoveFileEx会将相关命令记录到HKLM\SYSTEM\CurrentControlSet\Control\Session Manager下的PendingFileRenameOperations和PendingFileRenameOperations2注册表值中。这些注册表值的类型为MULTI\_SZ，其中的每个操作都会指定一组文件名：第一个文件名是源位置，第二个文件名是目标位置。删除操作则会使用空字符串作为目标位置。我们可以使用Windows Sysinternals（https://docs.microsoft.com/sysinternals/）提供的Pendmoves工具查看已注册的延迟更名和删除命令。

Wininit将按照卷1第2章“Windows初始化过程”一节介绍的过程执行自己的启动步骤，如创建初始窗口站和桌面对象。Wininit还会设置用户环境，启动Shutdown RPC服务器和WSI接口（详见下文“关机”一节），并创建服务控制管理器（SCM）进程（Services.exe），该进程会加载所有被标记为需要自启动的服务和设备驱动程序。通过共享的Svchost进程运行的本地会话管理器（Lsm.dll）服务也是在这时启动的。然后Wininit会检查系统之前是否崩溃，如果是，它会处理崩溃转储并启动Windows错误报告进程（werfault.exe）进行后续处理。最后，Wininit会启动本地安全验证子系统服务（%SystemRoot%\System32\Lsass.exe），如果凭据保护已启用，还会启动Isolated LSA Trustlet（Lsaiso.exe）并永久等待系统关闭请求。

会话1和后续会话则会运行Winlogon。Wininit创建了非交互式会话0的窗口站，而Winlogon创建了默认的交互式会话窗口站（名为WinSta0）和两个桌面，即Winlogon安全桌面及默认的用户桌面。然后Winlogon会使用NtQuerySystemInformation API查询系统启动信息（只对第一个交互式登录会话执行该操作）。如果启动配置包含易失性操作系统选择菜单标记，则它会启动GDI系统（进而产生一个UMDF宿主进程fontdrvhost.exe）并运行现代启动菜单应用程序（Bootim.exe）。易失性操作系统选择菜单标记是在启动过程的早期阶段由Bootmgr设置的（前提是检测到多重启动环境），详见上文“启动菜单”一节。

Bootim是一个负责绘制现代启动菜单的GUI应用程序。新的现代启动机制使用了Win32子系统（图形驱动程序和GDI+调用），这是为了支持用更高分辨率显示启动选项以及其他高级选项。这种方式甚至支持触控屏，因此，用户可以通过触控来选择要启动哪个操作系统。Winlogon会运行新增的Bootim进程并等待它终止。在用户做出选择后，Bootim将会退出。Winlogon可以检查退出代码，因此能够检测到用户是选择了一个操作系统，还是选择了某个启动工具，或是直接请求系统关闭。如果用户选择了不同于当前操作系统的其他操作系统，Bootim将会在主系统引导存储（有关BCD存储的详细信息请参阅上文“Windows启动管理器”一节）中添加bootsequence这个一次性BCD选项。当Winlogon使用NtShutdownSystem API重启计算机后，Windows启动管理器可识别出新的启动序列（随后删除之前设置的BCD选项）。Winlogon会将前一个启动项标记为“良好”，随后重启动系统。

**实验：操作现代启动菜单**

在Csrss启动后，由Winlogon生成的现代启动菜单应用程序实际上是一种经典的Win32 GUI应用程序。本实验将证明这一点。用配置为多重启动的系统执行该实验可以获得更好的效果，否则无法在现代启动菜单中看到多个启动项。

打开一个非特权模式的命令提示符窗口（在开始菜单搜索框中输入cmd），使用cd /d C:\Windows\System32命令（其中C是启动卷的盘符）进入启动卷的\Windows\System32路径。随后输入Bootim.exe并按下**回车键**。然后可以看到一个类似现代启动菜单的界面，其中只显示了关闭计算机的选项。这是因为Bootim进程此时是使用非管理员特权的标准令牌（由用户账户控制生成）启动的。实际上，该进程并不能访问系统启动配置数据。按下Ctrl+Alt+Del组合键启动任务管理器并终止BootIm进程，或者直接选择“**关闭计算机**”。实际的关机过程是由调用方进程（在原始启动序列中该进程是Winlogon）而非BootIm启动的。

随后使用管理员特权打开命令提示符窗口。为此请右击其图标或搜索结果中的“**命令提示符**”，并选择“**以管理员身份运行**”。在新的命令提示符窗口中启动BootIm可执行文件，这一次即可看到真正的现代启动菜单，其中包含了所有启动选项和工具，类似下图所示。

![](images/page_61_image_545.jpg)

其他情况下，Winlogon都会等待LSASS进程和LSM服务的初始化。随后会产生一个新的DWM进程实例（桌面窗口管理器，用于绘制现代图形界面的组件），并将系统中已注册凭据提供程序（默认情况下，微软凭据提供程序支持基于密码、PIN码以及生物特征的登录）加载到一个名为LogonUI（%SystemRoot%\System32\Logonui.exe）的子进程中，该进程负责显示登录界面（有关Wininit、Winlogon和LSASS的启动序列的详细信息，请参阅卷1第7章）。

启动LogonUI进程后，Winlogon会启动其内部的有限状态机。借此可以管理不同登录类型所产生的所有可能的状态，例如标准交互式登录、终端服务器、快速用户切换、Hiberboot。在标准的交互式登录类型中，Winlogon会显示一个欢迎界面并等待来自凭据提供程序的交互式登录通知（如果需要，还会配置SAS序列）。在用户提供了自己的凭据（密码、PIN码或生物特征验证信息）后，Winlogon会创建登录会话LUID，并使用在LSASS（有关该进程的详细信息可参阅卷1第7章）中注册的身份验证程序包验证该登录操作。即便身份验证失败，此时的Winlogon也会将当前的启动过程标记为“良好”。如果身份验证成功，对于客户端版本的Windows，Winlogon将验证“连续登录”场景，这种情况下每次只能产生一个会话；如果还存在其他的活跃会话，则会询问用户希望如何处理。随后它会从正在登录的用户配置文件中加载注册表配置单元并将其映射至HKCU，此外还会将所需的ACL添加到新会话的窗口站和桌面，并创建用户的环境变量，随后将这些变量存储到HKCU\Environment中。

随后Winlogon会等待Sihost进程，并运行HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\WinLogon\Userinit（可通过逗号分隔多个可执行文件）指定的一个或多个可执行文件来启动外壳。上述值默认会指向\Windows\System32\Userinit.exe。新建的Userinit进程运行在Winsta0\Default桌面上。Userinit.exe将执行下列操作。

1）创建仅在每个会话内有效的Explorer Session键HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\SessionInfo\。

2）处理HKCU\Software\Policies\Microsoft\Windows\System\Scripts中指定的用户脚本以及HKLM\SOFTWARE\Policies\Microsoft\Windows\System\Scripts中指定的计算机登录脚本（计算机脚本是在用户脚本之后运行的，因此可以覆盖用户脚本中的设置）。

3）运行HKCU\Software\Microsoft\Windows NT\CurrentVersion\Winlogon\Shell中指定的以逗号分隔的一个或多个外壳。如果该值不存在，则Userinit.exe将运行HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\Shell指定的一个或多个外壳，默认为Explorer.exe。

4）如果组策略指定了用户配置文件配额，将启动%SystemRoot%\System32\Proquota.exe为当前用户应用配额。

最后Winlogon会通知已注册的网络提供程序，告知用户已登录，并启动mpnotify.exe进程。微软的网络提供程序——多提供程序路由器（Multiple Provider Router，%SystemRoot%\System32\Mpr.dll）将还原用户存储在HKCU\Network and HKCU\Printers下的持久映射驱动器和映射的打印机。图12-11展示了登录后在Process Monitor中看到的进程树（使用其启动功能）。请注意，Smss进程变暗了（意味着已经退出），这代表了初始化每个会话所生成的副本。

![](images/page_61_image_554.jpg)

图12-11 登录过程中涉及的进程

<a id="epub-77283335f3ddfc23d3e6"></a>
### **12.1.17 ReadyBoot**

如果系统可用内存小于400MB，则Windows会使用标准逻辑的启动时预取器（详见卷1第5章）；但如果系统的可用内存大于400MB，则会使用RAM缓存来优化启动过程。缓存大小取决于可用RAM的总数，只要足够大，就可以创建大小合理的缓存，同时依然能为系统提供顺利启动所需的内存。ReadyBoot通过两个二进制文件实现：ReadyBoost驱动程序（Rdyboost.sys）和Sysmain服务（Sysmain.dll，它还实现了SuperFetch）。

缓存由存储管理器实现，存储管理器在实现缓存和ReadyBoost缓存时使用了同一个驱动程序（Rdyboost.sys），但缓存的数量是由之前存储在注册表中的启动方案决定的。尽管启动缓存可以像ReadyBoost缓存那样进行压缩，但ReadyBoost和ReadyBoot缓存管理机制之间的一个差异在于：ReadyBoot模式下的缓存未被加密。ReadyBoost服务会在服务启动完毕50秒后，或在对内存产生其他需求时删除缓存。

系统启动时，在NT内核初始化阶段1过程中，ReadyBoost驱动程序（属于卷过滤器驱动程序）会拦截启动卷的创建操作，并决定是否启用缓存。只有当目标卷已在HKLM\System\CurrentControlSet\Services\rdyboost\Parameters\ReadyBootVolumeUniqueId注册表值中注册过的情况下，才会启用缓存。该值包含了启动卷的ID。如果ReadyBoot被启用，则ReadyBoost驱动程序会开始（通过ETW）记录所有卷的启动I/O；如果之前的启动方案已经在BootPlan注册表二进制值中注册，则它还会运行一个系统线程，通过异步卷读取填充整个缓存。当新安装的Windows系统首次启动时，这两个注册表值还不存在，因此，缓存和日志跟踪都不会启用。

在这种情况下，Sysmain服务（由SCM在启动过程稍后的阶段启动）将决定是否启用缓存，并将检查系统配置以及所运行的Windows SKU版本。有些情况下，ReadyBoot会被彻底禁用，例如，启动盘为固态硬盘时。如果检查结果是肯定的，则Sysmain会启用ReadyBoot，为此需要在相应的注册表值（ReadyBootVolumeUniqueId）中写入启动卷ID，并在HKLM\SYSTEM\CurrentControlSet\Control\WMI\AutoLogger\Readyboot注册表键中启用WMI ReadyBoot Autologger。当系统下一次启动时，ReadyBoost驱动程序就会记录所有卷的I/O，但不填充缓存（此时启动方案依然不存在）。

在多次启动后，Sysmain服务会使用闲置的CPU时间为下一次启动计算启动时的缓存方案。它会分析已记录的ETW I/O事件来确定访问过哪些文件，以及这些文件在磁盘上的位置，随后会将处理后的跟踪结果以.fx格式的文件存储到%SystemRoot%\Prefetch\Readyboot中，并根据前五次启动生成的跟踪文件来计算新的启动缓存方案。Sysmain服务会将新生成的方案存储到注册表值中，如图12-12所示。ReadyBoost启动驱动程序将读取启动方案并填充缓存，以此最大限度地缩短启动过程所需的时间。

![](images/page_61_image_562.jpg)

图12-12 ReadyBoot的配置和统计状态

<a id="epub-5e276039f875a2c3985d"></a>
### **12.1.18 自动启动的映像**

除了Winlogon键中的Userinit和Shell注册表值，在启动和登录过程中，默认情况下，系统组件还会检查并自动处理很多其他注册表的位置和目录。Msconfig工具（%SystemRoot%\System32\Msconfig.exe）可以显示多个位置所配置的映像。Sysinternals网站上提供的Autoruns工具（见图12-13）可以检查比Msconfig更多的位置，并显示与配置为自动运行的映像有关的详细信息。默认情况下，Autoruns只显示至少配置了一个自动运行映像的位置，不过只要在Options菜单中选中Include Empty Locations选项，就可以显示自己能检查的所有位置。Options菜单还提供了隐藏微软相关项的选项，不过建议始终将该选项与Verify Image Signatures选项配合使用，否则可能会忽略通过虚假的公司名称信息伪装成微软映像的恶意程序。

![](images/page_61_image_566.jpg)

图12-13 Sysinternals提供的Autoruns工具

<a id="epub-fad0a16b6611bd54a532"></a>
### **12.1.19 关机**

系统关机过程涉及不同的组件。Wininit在执行完所有初始化任务后，就会永久等待系统关机。

在有人登录的情况下，如果有进程调用Windows的ExitWindowsEx函数以发起关机过程，则系统会向该会话的Csrss发送一条消息，告知系统即将关机。Csrss反过来会模拟调用方，向Winlogon发送一条RPC消息，告知对方执行系统关机。Winlogon会检查系统是否处于混合启动（有关混合启动的详细信息，请参阅下文“休眠和快速启动”一节）的过渡阶段中，随后模拟当前已登录用户（该用户可能具备或不具备与发起系统关机操作的用户相同的安全上下文），要求LogonUI将屏幕画面变暗（该行为可通过注册表值HKLM\Software\Microsoft\Windows NT\CurrentVersion\Winlogon\FadePeriodConfiguration进行配置），并使用特殊的内部标记调用ExitWindowsEx。同样，这个调用会向该会话中的Csrss进程发送一条要求将系统关闭的消息。

这一次，Csrss看到的请求来自Winlogon，随后会按照关机级别逆序循环检查交互式用户（依然不是发出关机请求的用户）登录会话中的所有进程。进程可以调用SetProcessShutdownParameters来指定自己的关机级别，系统可以借此了解该进程相对于其他进程的退出顺序。有效的关机级别范围介于0到1023之间，默认值为640。举例来说，Explorer会将自己的关机级别设置为2，任务管理器会设置为1。对于每个拥有顶层窗口的活动进程，Csrss会向进程中拥有Windows消息循环的每个线程发送WM\_QUERYENDSESSION消息。如果线程返回了TRUE，则系统可以继续关机。随后Csrss会向请求退出的线程发送WM\_ENDSESSION这个Windows消息。Csrss会等待该线程退出，等待时间则由HKCU\Control Panel\Desktop\HungAppTimeout值决定（默认为5000毫秒）。

如果线程没有在超时前退出，则Csrss会将屏幕暗淡显示，并展示图12-14所示的应用程序挂起界面（我们可以禁用该界面，为此需要将HKCU\Control Panel\Desktop\AutoEndTasks注册表值的数值设置为1）。该界面会告知我们目前哪个程序在运行，并在可能的情况下显示程序状态信息。Windows会告知哪个程序没有及时关闭，并会让用户选择是要终止该进程，还是要取消关机的过程（该界面永远不会超时，意味着关机请求会在这种状态下无限期等待）。此外，第三方应用程序还可以在这里显示自己的状态信息，例如虚拟化产品可以显示正在运行的活跃虚拟机的数量（为此需要用到ShutdownBlockReasonCreate API）。

![](images/page_61_image_573.jpg)

图12-14 应用程序挂起界面

**实验：查看HungAppTimeout的效果**

要查看HungAppTimeout注册表值的效果，可启动记事本，输入一些文字后注销。在HungAppTimeout注册表值指定的时间到期后，Csrss.exe会显示一个提示信息，询问我们是否要终止记事本进程，而该进程并未退出，因为它在等待我们决定是否保存输入的文字内容。如果选择取消，Csrss.exe将终止关机操作。

如果再次尝试关机（记事本的查询对话框依然打开的情况下），则记事本会显示自己的消息对话框，告知我们无法正确关机。不过该对话框只起到向用户告知相关信息的作用，Csrss.exe依然会认为记事本“挂起”，并显示用于终止不响应进程的界面。

![](images/page_61_image_578.jpg)

如果线程在超时之前退出，Csrss会继续向拥有窗口的进程中的其他线程发送WM\_QUERYENDSESSION/WM\_ENDSESSION消息对。一旦进程中拥有窗口的所有线程均已退出，Csrss就终止该进程，并继续处理交互式会话中的下一个进程。

如果Csrss发现控制台应用程序，则会发送CTRL\_LOGOFF\_EVENT事件以调用控制台控制处理程序（只有服务进程会在关机时收到CTRL\_SHUTDOWN\_EVENT事件）。如果处理程序返回了FALSE，则Csrss会终止进程。如果处理程序返回了TRUE，或在HKCU\Control Panel\Desktop\WaitToKillTimeout定义的时间（默认为5000毫秒）内未响应，则Csrss会显示如图12-14所示的程序挂起界面。

随后，Winlogon状态机会调用ExitWindowsEx，以便让Csrss终止交互式用户会话中的COM进程。

至此，交互式用户会话中的所有进程已被终止。Wininit随后会调用ExitWindowsEx，不过这次会在系统进程的上下文中执行。这会导致Wininit向会话0（即运行该服务的会话）中的Csrss发送一条消息。随后，Csrss会检查隶属于系统上下文的所有进程，执行并发送WM\_QUERYENDSESSION/WM\_ENDSESSION消息给GUI线程（与之前的过程一样）。不过此时发送的不是CTRL\_LOGOFF\_EVENT，而是向已经注册了控制处理应用程序的控制台程序发送CTRL\_SHUTDOWN\_EVENT。请注意，SCM也是一种注册了控制处理程序的控制台程序。当它收到关机请求后，会向所有注册了关机通知的服务发送服务关闭的控制消息。有关服务关闭的详细信息（例如Csrss为SCM使用的关闭超时），请参阅第10章的“Windows服务”一节。

尽管Csrss执行了与终止用户进程时相同的超时操作，但这一过程中并不显示任何对话框，也不会终止任何进程（系统进程超时对应的注册表值取自默认用户配置文件）。这些超时只是为了让系统进程在系统关机前有机会清理并退出。因此，当系统关闭时，很多系统进程（如Smss、Wininit、Services和LSASS）实际上依然还在运行。

一旦Csrss完成了向系统进程通知系统即将关闭的工作，Wininit就会被唤醒，等待60秒让所有会话销毁，随后如果需要，还会调用系统的还原功能（此时系统中没有活动的用户进程，因此系统的还原功能可以还原之前正被使用的所有文件）。为了完成关闭过程，Wininit会关闭LogonUi并调用执行体子系统函数NtShutdownSystem。该函数可调用PoSetSystemPowerState函数以协调驱动程序以及执行体子系统剩余组件（即插即用管理器、电源管理器、执行体、I/O管理器、配置管理器以及内存管理器）的关闭过程。

例如，PoSetSystemPowerState会调用I/O管理器，向所有请求了关闭通知的设备驱动程序发送关闭I/O的数据包。该操作使得设备驱动程序有机会在Windows退出前执行设备可能需要进行的特殊处理任务。随后会换入工作线程的栈，配置管理器会将对注册表数据进行的改动刷新到磁盘，内存管理器则会将包含文件数据的所有已修改页面写入对应的文件中。如果启用了在系统关闭时清空页面文件的选项，内存管理器还将在此时清空页面文件。I/O管理器会被再次调用，以通知文件系统驱动程序系统正在关闭。系统关闭过程止于电源管理器。电源管理器所要执行的操作取决于用户到底是选择了关机、重启动，还是计算机遭遇了断电。

现代应用都依赖Windows关机接口（Windows Shutdown Interface，WSI）来正确地关闭系统。WSI API依然使用RPC实现进程之间的通信，并且支持宽限期。借助宽限期这种机制，在关机过程实际开始之前，用户将能收到系统即将关闭的通知，甚至系统需要安装更新时也会用到这种机制。Advapi32可以使用WSI与Wininit通信。Wininit会排队等待一个计时器，该计时器会在宽限期结束时触发，并调用Winlogon来初始化关机请求。Winlogon将调用ExitWindowsEx，后续过程与上文介绍的过程完全相同。所有UWP应用程序（甚至全新的开始菜单）都会使用ShutdownUX模块来关闭系统。ShutdownUX负责管理UWP应用程序的电源状态转换，并链接到Advapi32.dll。

<a id="epub-ef6f99988bf9e2f10420"></a>
### **12.1.20 休眠和快速启动**

为了加快系统启动速度，Windows 8引入了一项名为快速启动（fast startup）的新功能（也叫混合启动）。在之前版本的Windows中，如果支持S4系统电源状态（有关电源管理器的详细信息请参阅卷1第6章），Windows允许用户将系统置于休眠（hibernation）模式。为了正确理解快速启动功能，首先需要明确休眠的全过程。

当用户或应用程序调用SetSuspendState API时，电源管理器会收到一个工作项。该工作项包含内核初始化电源状态转换所需的全部信息。电源管理器会将未完成的休眠请求通知预取器（prefetcher），并等待其所有未决I/O全部完成。随后它会调用NtSetSystemPowerState这个内核API。

NtSetSystemPowerState是对整个休眠过程进行协调的关键函数。该例程可以检查调用方的令牌中是否包含关机特权，与即插即用管理器、注册表以及电源管理器进行同步（这样即可避免同时执行的其他事务可能造成的干扰），并循环处理所有已加载的驱动程序，向它们发出IRP\_MN\_QUERY\_POWER这个IRP。通过这种方式，电源管理器即可告知每个驱动程序电源操作已启动，因此，启动程序对应的设备不能再启动任何I/O操作，也不能执行可能会阻止休眠的其他任何操作。如果上述任何一个请求失败（也许驱动程序正在执行重要的I/O），那么休眠过程都将被中止。

电源管理器使用内部例程修改系统启动配置数据（BCD），借此启用“Windows恢复”这个启动应用程序。顾名思义，该应用程序负责恢复休眠的系统（更多细节可参阅上文“Windows启动管理器”一节）。电源管理器将会：

·打开用于启动系统的BCD对象，读取相关的Windows恢复应用程序GUID（存储在一个特殊的未命名的BCD元素中，其值为0x23000003）。

·搜索BCD中存储的恢复对象，打开对象并检查其描述符。随后写入BCD的设备和路径元素，将其链接至启动盘上的\Windows\System32\winresume.efi文件，并通过主系统BCD对象填充启动设置（如启动调试器选项）。最后将休眠文件的路径和设备描述符添加到BCD的filepath和filedevice元素中。

·更新根启动管理器BCD对象：将所发现的Windows恢复启动应用程序的GUID写入BCD的resumeobject元素，将resume元素设置为1。如果休眠功能用于快速启动功能，还会将hiberboot元素设置为1。

随后，电源管理器会将BCD数据刷新到磁盘，计算所有需要写入休眠文件的物理内存范围（该过程极为复杂，本书无法详细介绍），并向每个驱动程序发送一个新的IRP（IRP\_MN\_SET\_POWER函数）。这一次，驱动程序必须将自己的设备置于睡眠状态，已经没有机会让请求失败并停止休眠过程了。系统现在已经准备好可以休眠了，电源管理器将启动一个“睡眠者”线程，其唯一的作用是让计算机断电。随后它将等待另一个事件，只有当恢复操作成功完成（并且系统被用户重新启动）后该事件才会发出信号。

睡眠者线程通过DPC例程让所有CPU停止，但运行睡眠者线程的CPU除外，该CPU将负责捕获系统时间，禁用中断，并保存CPU状态。最后睡眠者线程会调用电源状态句柄例程（在HAL中实现），该例程将执行让整个系统处于睡眠状态所需的ACPI机器代码，并调用例程将所有物理内存页写入硬盘。睡眠者线程会使用崩溃转储存储驱动程序发出所需的底层磁盘I/O，借此将数据写入休眠文件。

Windows启动管理器在自己启动过程的早期阶段，可识别恢复BCD元素（存储在启动管理器BCD描述符中），打开Windows恢复启动应用程序BCD对象，读取保存的休眠数据。最后，它会将执行转交给Windows恢复启动应用程序（Winresume.efi）。Winresume的入口例程HbMain将重新初始化启动库，并对休眠文件执行不同的检查。

·验证该文件是否是被相同架构的处理器写入的。

·检查是否存在有效且大小正确的页面文件。

·检查固件是否上报了某些硬件配置变化（通过FADT和FACS这两个ACPI表）。

·检查休眠文件的完整性。

如果上述任何一项检查失败，那么Winresume将终止执行并将控制权转交给启动管理器，后者将丢弃休眠文件并重新进行标准冷启动。相反，如果上述检查都成功通过，那么Winresume将使用UEFI启动库读取休眠文件并还原所有保存的物理页内容。随后它将构建所需的页表和内存数据结构，将必要信息复制到操作系统的上下文，最终将执行权转交给Windows内核，再还原最初的CPU上下文。Windows内核代码将从最初让系统休眠的电源管理器睡眠者线程重新启动。电源管理器会重新启用中断，并解冻其他所有系统CPU。随后它会更新系统时间（从CMOS读取），重新设置（Rebase）所有系统计时器和监视器（Watchdog），并向每个系统驱动程序发送另一个IRP，即IRP\_MN\_SET\_POWER，要求驱动程序重启自己的设备。最后还将重启预取器，并将启动加载器日志发送给预取器以便进一步处理。系统现已正常运行，系统电源状态变为S0（完全开启）。

快速启动功能也是通过休眠实现的。当应用程序将EWX\_HYBRID\_SHUTDOWN标记传递给ExitWindowsEx API，或当用户点击开始菜单中的关机按钮时，如果系统支持S4（休眠）电源状态并启用了休眠文件，那么将开始进行混合关机。当Csrss关闭了所有交互式会话进程、会话0服务以及COM服务器时（真正的关机过程详见“关机”一节），Winlogon会检测到关机请求带有Hybrid标记，此时不会唤醒Winint的关机代码，而是会执行另一项操作。新增的Winlogon状态可使用NtPowerInformation这个系统API关闭显示器，然后告诉LogonUI存在未完成的混合关机操作，并最终调用NtInitializePowerAction API让系统开始休眠。随后的过程与上述休眠过程完全相同。

**实验：理解混合关机**

我们可以在系统关机后通过外部操作系统手动挂载BCD存储，借此观察混合关机的效果。首先请确保系统启用了快速启动功能。为此请通过开始菜单打开“**控制面板**”，选择“**系统和安全性**”，再打开“**电源**”选项。点击“**电源**”选项窗口左上角的“**选择电源按钮的功能**”链接，应该可以看到类似下图所示的界面。

![](images/page_61_image_606.jpg)

如上图所示，请选中“**启用快速启动**”选项。否则系统将执行标准关机。然后即可使用开始菜单中的关机按钮以关闭计算机。在计算机关闭前，请插入包含外部操作系统（例如无须安装即可运行的“Live”Linux）的光盘或U盘。这个实验不能使用Windows安装程序（或其他任何基于WinRE的环境），因为安装过程会在挂载系统卷之前清除休眠数据。

关闭计算机后，通过外部光盘或U盘启动计算机。不同厂商的计算机的具体操作步骤可能不同，并且通常需要访问BIOS界面。如需了解如何访问BIOS并通过外部驱动器引导，请查阅计算机用户手册（例如在Surface Pro和Surface Book笔记本上通常按下音量增大键不松手，随后按下并松开电源键即可进入BIOS配置界面）。当新操作系统启动时，使用分区工具（具体工具取决于操作系统类型）挂载主UEFI系统分区。具体方法不再详述。系统分区成功挂载后，可将位于\EFI\Microsoft\Boot\BCD的系统启动配置数据文件复制到外部驱动器（或用于启动计算机的U盘）中，随后即可重启计算机并等待Windows从睡眠状态恢复了。

计算机启动后运行注册表编辑器并进入根注册表键HKEY\_LOCAL\_MACHINE。随后从“**文件**”菜单中选择“**加载配置单元**”。找到之前保存的BCD文件，选择“**打开**”，为新加载的配置单元分配一个BCD键名称。然后即可查找主启动管理器BCD对象。在所有的Windows系统中，这个根BCD对象的GUID都是{9DEA862C-5CDD- 4E70-ACC1-F32B344D4795}。打开相应的键及其Elements子键。如果系统之前曾正确地使用混合关机的方式关闭，此时将能看到BCD的resume和hiberboot元素（对应的键名称分别为26000005和26000025，详见表12-2），它们的Element注册值则会设置为1。

为了正确找到与当前Windows安装所对应的BCD元素，可使用displayorder元素（键名称为24000001），它会列出所有已安装操作系统的启动项。Element注册表值中有一个GUID列表，其中列出了描述所有已安装操作系统加载器的BCD对象。请检查描述Windows恢复应用程序的BCD对象，读取BCD的resumeobject元素对应的GUID值（对应于23000006键）。该具备GUID的BCD对象在filepath元素中列出了休眠文件的路径，该元素对应于名为22000002的键。

![](images/page_61_image_611.jpg)

<a id="epub-18746bc13de4e129e57c"></a>
### **12.1.21 Windows恢复环境（WinRE）**

Windows恢复环境提供了可修复大部分常见启动问题的工具和自动修复技术。其中主要包含以下六个工具。

·**系统还原：**如果Windows无法启动，可借此将系统还原为之前的状态，支持在安全模式下使用。

·**系统镜像恢复器：**在之前版本的Windows中也叫“Complete PC还原”或自动系统恢复（Automated System Recovery，ASR），可利用完整备份还原Windows，该功能不使用系统还原点，因为其中可能不包含所有损坏的文件或丢失的数据。

·**启动修复：**这个自动化工具可以检测常见的Windows启动问题并自动尝试修复。

·**计算机重置：**这个工具可以删除不属于标准Windows安装的所有应用程序和驱动程序，将所有设置还原为默认值，将Windows恢复为刚安装完成时的状态。用户可以选择保留所有的个人数据文件或将其全部清除，后一种情况中的Windows将自动进行全新重装。

·**命令提示符：**如果需要在手动介入的情况下进行排错或修复问题（例如从其他驱动器复制文件或修改BCD），则可以使用命令提示符来访问完整的Windows外壳，并可以启动几乎任何Windows程序（只要程序的依赖性能被满足）。而早期版本Windows中的恢复控制台只支持一组有限的专用命令。

·Windows**内存诊断工具：**可通过内存诊断测试检查出错的RAM。出错的RAM可能是造成内核与应用程序随机崩溃以及系统不稳定问题的主要原因。

使用Windows安装光盘或启动盘启动系统时，Windows安装程序可用于安装Windows或修复现有的安装。如果选择修复现有的安装，则系统会显示一个类似于现代启动菜单（见图12-15）的界面，其中提供了多种选项。

用户可以选择从另一个驱动器启动，使用不同的操作系统（前提是已在系统的BCD存储中正确注册），或选择使用某种恢复工具。上述所有恢复工具（内存诊断工具除外）均位于“故障排查”选项下。

对于全新系统的安装过程，Windows安装程序还会在恢复分区上安装WinRE。在使用开始菜单中的相关按钮重启计算机时，按下Shift键的同时点击“重启动”按钮即可访问WinRE。如果系统使用了传统启动菜单，则可在启动管理器执行过程中按下F8键以访问高级启动选项。如果看到“修复计算机”选项，这意味着在计算机本地硬盘中存在WinRE的副本。此外，如果系统因为文件损坏或因Winload无法理解的其他原因而无法启动，则会指示启动管理器在下一次重启的过程中自动启动WinRE。此时将不再显示如图12-15所示的对话框，恢复环境会自动启动如图12-16所示的启动修复工具。

![](images/page_61_image_623.jpg)

图12-15 Windows恢复环境启动界面

在扫描和修复流程结束后，工具可以自动尝试修复发现的所有问题，包括从安装介质替换系统文件。如果启动修复工具无法自动修复错误，即用户可以尝试其他方法，此时将再次显示系统恢复选项对话框。

Windows内存诊断工具可以从运行中的系统启动，也可以在WinRE中通过命令提示符运行mdsched.exe来启动。该工具会询问用户是否要重启计算机以便运行测试。如果系统使用传统启动菜单，则可以使用Tab键在工具菜单中导航并执行内存诊断工具。

![](images/page_61_image_627.jpg)

图12-16 启动恢复工具

<a id="epub-ff7a5d1890e3176efeac"></a>
### **12.1.22 安全模式**

Windows系统无法启动最常见的原因也许是设备驱动程序导致计算机在启动过程中崩溃。由于软件或硬件配置会随着时间的推移而改变，驱动程序中随时可能出现潜藏的错误。Windows为管理员提供了一种解决此类问题的方法：启动至安全模式。安全模式是一种启动配置，其中只包含少量的设备驱动程序和服务。通过只运行系统启动所必需的驱动程序和服务，Windows可以避免加载导致崩溃的第三方驱动程序和非必要的驱动程序。

我们可以通过不同的方式进入安全模式。

·将系统启动到WinRE，在高级选项中选择“启动设置”（见图12-17）。

![](images/page_61_image_633.jpg)

图12-17 启动设置界面，用户可以在这里选择不同类型的安全模式

·多重启动环境中，在现代启动菜单选择“更改默认值或选择其他选项”，随后进入“故障排查”选项并选择“启动设置”。

·如果系统使用传统启动菜单，可按下F8键进入“高级启动选项”菜单。

我们通常可以从安全模式的三种变体中选择其中一种使用：标准安全模式、带网络的安全模式，以及带命令提示符的安全模式。标准安全模式包含成功启动系统所必需的最少数量的设备驱动程序和服务。带网络的安全模式在标准安全模式的基础上额外运行了网络驱动程序和服务。带命令提示符的安全模式和标准安全模式相同，但在启用了GUI模式的情况下，此时Windows会运行命令提示符应用程序（Cmd.exe）而非Windows Explorer这个外壳。

Windows还包含第四种安全模式：目录服务还原模式，该模式与标准安全模式和带网络的安全模式有所差异。我们可以使用目录服务还原模式来启动系统，使域控制器的活动目录服务处于离线且未打开的状态。随后即可针对数据库执行修复操作，或从备份介质还原。目录服务还原模式下会加载除活动目录服务外的其他所有驱动程序和服务。如果因为活动目录数据库损坏而无法登录系统，则可通过该模式进行修复。

<a id="epub-f2d0760a314409d88aba"></a>
### **12.1.23 安全模式下加载的驱动程序**

Windows如何知道在标准安全模式和带网络的安全模式下需要加载哪些设备驱动程序和服务呢？答案位于HKLM\SYSTEM\CurrentControlSet\Control\SafeBoot注册表键中。该键包含Minimal和Network子键，每个子键下还包含多个子键，其中指定了设备驱动程序、服务或驱动程序组的名称。例如，BasicDisplay.sys子键指定了启动配置中需要包含的基础显示设备驱动程序。该驱动程序为任何兼容PC的显示适配器提供了最基础的图形化服务。系统会使用该驱动程序作为安全模式下的显示驱动程序，以替代虽然可以驱动适配器的高级硬件功能，但可能存在问题而导致系统无法启动的“高级”驱动程序。SafeBoot键下的每个子键都用一个默认值描述了子键对应的内容，例如，BasicDisplay.sys子键的默认值就是Driver（驱动程序）。

Boot文件系统子键的默认值为Driver Group（驱动程序组）。当开发者设计设备驱动程序的安装脚本（.inf文件）时，可以指定设备驱动程序属于某个驱动程序组。系统定义的驱动程序组包含在HKLM\SYSTEM\CurrentControlSet\Control\ServiceGroupOrder键下的List值中。开发者通过指定某个驱动程序作为一个驱动程序组的成员，即可向Windows表明该驱动程序需要在系统启动过程的哪个阶段启动。ServiceGroupOrder键的主要用途是定义驱动程序组的加载顺序，某些类型的驱动程序必须先于或后于其他类型的驱动程序加载。驱动程序配置注册表键下的Group值可将该驱动程序关联给某个组。

驱动程序和服务的配置键位于HKLM\SYSTEM\CurrentControlSet\Services之下。查看该键会发现BasicDisplay 键是基础显示设备驱动程序所对应的键，从注册表中可以看到，该驱动程序是Video组的成员。Windows访问系统驱动器所需的任何文件系统驱动程序，只要被放置在Boot文件系统组，就会被自动加载。其他文件系统驱动程序则属于File System组，标准安全模式和带网络的安全模式也会加载这个组的驱动程序。

在启动到安全模式后，启动加载器（Winload）会将一个相关开关作为命令行参数传递给内核（Ntoskrnl.exe），此外，还会传递我们在BCD中为要启动的系统指定的其他任何开关。当启动到任何一种安全模式时，Winload会将BCD的safeboot选项设置为描述所选择安全模式类型的值。对于标准安全模式，Winload会将其设置为minimal，带网络的安全模式则会设置为network，带命令提示符的安全模式会设置为minimal并设置alternateshell，目录服务还原模式则会设置为dsrepair。

**注意** 关于安全模式在启动过程中排除的驱动程序，存在一个例外。Winload（而非内核）会在启动时加载注册表键中Start值为0的任何驱动程序。Winload并不检查注册表中的SafeBoot键，因为它会假设Start值为0的任何驱动程序都是系统成功启动所必需的。由于Winload不通过检查SafeBoot注册表键来确定要加载的驱动程序，所以Winload会加载所有启动时运行的驱动程序（随后将由Ntoskrnl启动它们）。

Windows内核会在启动过程的阶段1（Phase1InitializationDiscard，详见上文“内核初始化阶段1”一节）结束时扫描启动参数，以寻找安全模式开关，并根据结果为内部变量InitSafeBootMode设置对应的值。在InitSafeBoot函数中，内核会将InitSafeBootMode值写入注册表HKLM\SYSTEM\CurrentControlSet\Control\SafeBoot\Option\OptionValue中，这样用户模式组件（如SCM）就可以确定系统所处的启动模式。此外，如果系统以带命令提示符的安全模式启动，内核会将HKLM\SYSTEM\CurrentControlSet\Control\SafeBoot\Option\UseAlternateShell值设置为1。内核会将Winload传递给自己的参数并记录到HKLM\SYSTEM\CurrentControlSet\Control\SystemStartOptions值中。

当I/O管理器内核子系统加载HKLM\SYSTEM\CurrentControlSet\Services指定的设备驱动程序时，I/O管理器会执行IopLoadDriver函数。当即插即用管理器检测到新设备并要动态加载该设备的驱动程序时，即插即用管理器会执行PipCallDriverAddDevice函数。这些函数都会先调用IopSafebootDriverLoad函数，随后才加载目标驱动程序。IopSafebootDriverLoad可以检查InitSafeBootMode的值，并决定是否应该加载该驱动程序。举例来说，如果系统以标准安全模式启动，IopSafebootDriverLoad会查看该驱动程序是否属于Minimal子键下指定的某个组。如果IopSafebootDriverLoad发现这里列出了该驱动程序的组，就会告知调用方该驱动程序可以加载。否则，IopSafebootDriverLoad会在Minimal子键下查找该驱动程序的名称。如果名称被列为子键，那么该驱动程序就可以加载。如果IopSafebootDriverLoad找不到驱动程序组或驱动程序名称子键，则该驱动程序将不被加载。如果系统以带网络的安全模式启动，那么IopSafebootDriverLoad还会针对Network子键执行这样的查找。如果系统未以安全模式启动，则IopSafebootDriverLoad会让所有的驱动程序正常加载。

<a id="epub-df554876208a28f106ed"></a>
### **12.1.24 可感知安全模式的用户程序**

当SCM用户模式组件（由Services.exe实现）在启动过程中初始化时，SCM会检查HKLM\SYSTEM\CurrentControlSet\Control\SafeBoot\Option\OptionValue的值以确定系统是否正在以安全模式启动。如果是，则SCM会体现出与IopSafebootDriverLoad相同的操作。虽然SCM可以处理HKLM\SYSTEM\CurrentControlSet\Services下列出的服务，但它只加载由安全模式子键按照名称指定的服务。有关SCM初始化过程的详细介绍，请参阅第10章“Windows服务”一节。

当用户登录时，Userinit（%SystemRoot%\System32\Userinit.exe）组件将负责初始化用户环境，这个用户模式组件也需要知道系统是否以安全模式启动。它会检查HKLM\SYSTEM\CurrentControlSet\Control\SafeBoot\Option\UseAlternateShell值。如果该值已设置，则Userinit将运行HKLM\SYSTEM\CurrentControlSet\Control\SafeBoot\AlternateShell下指定的程序作为用户的外壳，而不会直接运行Explorer.exe。Windows会在安装过程中将程序名称Cmd.exe写入AlternateShell值，这样Windows命令提示符就可以成为带命令提示符的安全模式下的默认外壳。虽然命令提示符已经成为外壳，但我们依然可以运行Explorer.exe来启动Windows资源管理器，甚至可以直接通过命令提示符运行任何其他GUI程序。

应用程序如何确定系统是否以安全模式启动？调用Windows的GetSystemMetrics (SM\_CLEANBOOT)函数即可。如果批处理脚本需要在系统以安全模式启动之后执行某些操作，则可以直接查找SAFEBOOT\_OPTION环境变量，因为系统只有以安全模式启动后才会定义这个环境变量。

<a id="epub-27d6430036612cc69a4d"></a>
### **12.1.25 启动状态文件**

Windows使用启动状态文件（%SystemRoot%\Bootstat.dat）记录自己在系统生命周期各个阶段（包括启动和关机）的进展。这样，启动管理器、Windows以及启动修复工具就可以检测到异常关机或未能正常关机的情况，进而为用户提供启动恢复和诊断选项，例如Windows恢复环境。这个二进制文件包含大量信息，系统可通过这些信息了解生命周期内下列阶段的成功情况。

·启动。

·关机和混合关机。

·从睡眠或挂起状态恢复。

启动状态文件还可以指出用户上次尝试启动操作系统时是否检测到问题，以及当时所显示的恢复选项，这意味着用户已经意识到问题并采取了一些措施。Ntdll.dll中的运行时库API（Rtl）包含了Windows用于从该文件中读取和写入的私有接口。与BCD一样，该文件也不允许用户编辑。

<a id="epub-d7fd03b9e199ada81c50"></a>
## **12.2 总结**

本章首先介绍了Windows正常/异常启动和关闭过程中涉及的详细步骤。为了让系统在启动过程的早期阶段也获得安全保护，免受来自外部的各种攻击，系统中设计并实现了大量全新安全技术。其次介绍了确保系统以足够快速的方式正常启动、顺利运行，并最终成功关机所涉及的各类Windows与核心系统机制的整体结构。