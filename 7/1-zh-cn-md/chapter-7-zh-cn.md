# 第7章 安全性

对于任何可由多个用户访问同一个物理或网络资源的环境，防止未经授权用户访问敏感数据都是一个非常必要的目标。操作系统和每个用户都必须能保护文件、内存和配置设置不被不希望的人查看和修改。操作系统的安全性包含很多机制，例如账户、密码和文件保护。此外还包含一些不那么明显的机制，如保护操作系统不被破坏、防止低特权用户执行某些操作（例如重新启动计算机），以及禁止用户程序对其他用户或操作系统产生不利操作。

本章将介绍微软 Windows 中为满足严格要求而提供健壮的安全性机制时，在设计和实现方面的相关事宜。

## 7.1 安全评级

借助妥善定义的标准对软件（包括操作系统）进行评级，有助于政府、企业和个人更好地保护自己存储在计算机系统中的专有数据和个人数据。美国和其他很多国家/地区目前使用的安全评级标准为通用标准（Common Criteria，CC）。然而为了理解 Windows 中所设计的安全能力，我们首先要了解历史上曾对 Windows 设计产生巨大影响的安全评级系统——可信计算机系统评估标准（Trusted Computer System Evaluation Criteria，TCSEC）。

## 7.1.1 可信计算机系统评估标准

美国国家计算机安全中心（National Computer Security Center，NCSC）成立于1981年，是美国国防部（U.S. Department of Defense, DoD）国家安全局（National Security Agency, NSA）的下设机构。NCSC的目标之一是创建表7-1所示的一系列安全评级范围，借此反映商业化操作系统、网络组件和可信赖应用程序所能提供的安全保护程度。

表 7-1 TCSEC 评级级别

| 评级 | 描述 |
| --- | --- |
| A1 | 已验证的设计 |
| B3 | 安全领域 |
| B2 | 结构化保护 |
| B1 | 标记安全保护 |
| C2 | 受控访问保护 |
| C1 | 任意访问保护(已淘汰) |
| D | 最小化保护 |

TCSEC 标准包含对信任级别的评判，更高级别可在低级别基础上通过增加更严格的保护措施和验证要求来实现。目前没有任何操作系统满足 A1（已验证的设计）级。虽然少数操作系统已经获得某项 B 级，但一般认为 C2 级就足够了，可将其视作常规用途操作系统最高等级的实践。

C2 级的重要要求如下所示，对于任何安全的操作系统，这些都是其最核心的要求。

（1）安全登录设施。要求用户能够唯一地标识其身份，并只有在通过某种方式的身份验证后方能允许访问计算机。
(2) 任意访问控制。使得资源（例如文件）的所有者可以决定谁能访问资源，能用资源做什么。所有者可以向一位或一组用户提供执行不同类型访问操作的权利。
（3）安全审核。能够检测并记录与安全性有关的事件，或记录创建、访问或删除系统资源的任何企图。登录标识可记录所有用户的身份，进而更易于跟踪哪些人执行过未经授权的操作。
（4）对象复用保护。可防止用户访问已被其他用户删除的数据，或访问曾被其他用户使用但随后被释放的内存。例如在某些操作系统中，只需创建某种长度的新文件，随后检查该文件内容即可看到为新文件分配的磁盘位置上之前保存的数据。这些数据可能是保存在另一个用户文件中、包含敏感但已被删除的数据。对象复用保护对所有对象，包括文件和内存进行初始化，随后才分配给其他用户，能够为这种潜在安全漏洞提供保护。

Windows 还满足了 B 级安全性的两个要求。

(1) 可信路径功能。可防止特洛伊木马程序拦截用户在登录时输入的姓名和密码。Windows 中的可信路径功能是以 Ctrl+Alt+Delete 这样的登录注意序列实现的，该按键序列无法被非特权应用程序拦截。这个按键序列也被称为安全注意序列（Secure Attention Sequence, SAS），按下后始终会显示一个由系统控制的 Windows 安全界面（如果用户已经登录）或登录界面，借此即可很容易地区分出特洛伊木马程序。（如果组策略和其他限制允许，还可通过 SendSAS API 以编程的方式发送 SAS。）在进入 SAS 时，特洛伊木马程序展示的仿造登录对话框将被绕过。
（2）可信设施管理。要求为管理职能提供相互分离的账户角色，例如，为管理员、负责备份的用户以及标准用户提供不同的账户。

Windows 通过其安全子系统和相关组件满足了上述所有要求。

## 7.1.2 通用标准

1996 年 1 月，美国、英国、德国、法国、加拿大及荷兰联合发布了信息技术安全评估通用标准（Common Criteria for Information Technology Security Evaluation, CCITSE）规范。CCITSE 通常可称为通用标准（CC），是产品安全评估领域广受认可的国际化标准。

CC 比 TCSEC 信任评级更灵活，并且相比 TCSEC 标准，与 ITSEC 标准的结构更接近。CC 包含了保护概要（Protection Profile，PP）这一概念，可用于将安全要求收集到更易于指定和对比的集合中；同时还包含安全目标（Security Target，ST）这一概念，其中包含了通过参考 PP 所能实现的一系列安全要求。CC 还定义了 7 个评估保证级别（Evaluation Assurance Level，EAL）范围，该级别代表了认证方面的置信水平。通过这种方式，CC（如同以前的 ITSEC 标准那样）消除了原本 TCSEC 以及更早期认证架构在功能和保障级别之间的联系。

Windows 2000、Windows XP、Windows Server 2003 和 Windows Vista Enterprise 均在受控访问保护概要（Controlled Access Protection Profile，CAPP）方面获得了通用标准认证。这大体上等同于 TCSEC 的 C2 级。这些操作系统还都获得了 EAL 4+评级，其中的“加号”代表“缺陷弥补”。EAL 4 是全球范围内最高级别的认可。

2011 年 3 月, Windows 7 和 Windows Server 2008 R2 通过评估被认定可满足美国政府网络环境下通用操作系统保护概要（US Government Protection Profile for General-Purpose Operating Systems in a Networked Environment, GPOSPP）1.0 版的要求。该认证涵盖了 Hyper-V 虚拟机监控程序。上述操作系统也获得了含缺陷弥补的评估保证级别第 4 级（EAL 4+）的认证。

## 7.2 安全系统组件

Windows 的安全性由核心组件和数据库实现。（除非特别说明，否则提到的所有文件均位于%SystemRoot%\System32 目录下。）

（1）安全引用监视器（Security Reference Monitor，SRM）。这个位于 Windows 执行体（Ntoskrnl.exe）中的组件负责定义代表安全上下文的访问令牌数据结构，针对对象执行安全访问检查、操作特权（用户权限），以及生成所产生的各类安全审核信息。
(2) 本地安全机构子系统服务 (Local security authority subsystem service, Lsass)。这个用户模式进程运行的 Lsass.exe 映像负责本地系统安全策略 (例如允许哪些用户登录到计算机、密码策略、为用户和组分配的特权, 以及系统安全审核设置)、用户身份验证以及将安全审核信息发送给事件日志。本地安全机构服务 (Lsasrv.dll) 是 Lsass 加载的一个库, 该库实现了 Lsass 的大部分功能。
(3) LSAIso.exe。被 Lsass 使用（如果在 Windows 10 和 Windows Server 2016 系统上进行过相应配置的话），也叫作 Credential Guard（见 7.3.1 节），用于存储用户的令牌散列，而非将其保存在 Lsass 的内存中。由于 Lsaiso.exe 是一个运行在 VTL 1 下的 Trustlet（被隔离的用户模式进程），因此常规进程（哪怕常规内核）也无法访问该进程的地址空间。Lsass 本身存储了在与 Lsaiso（通过 ALPC）通信时所需密码散列加密后的块。
(4) Lsass 策略数据库。该数据库包含了本地系统安全策略设置。它被存储在注册表 HKLM\SECURITY 键下一个受 ACL 保护的区域内，其中包含了由域委托而来的信息，可用于对登录尝试进行身份验证、决定谁有权并且如何（交互式、网络、服务登录）访问系统、查看谁被分配了哪些特权，以及要执行哪些类型的安全审核。Lsass 策略数据库还存储了一些“秘密”，例如被缓存的域登录的登录信息以及 Windows 服务用户账户的登录信息。（有关 Windows 服务的内容参见卷 2 第 9 章。）
(5) 安全账户管理器 (Security Accounts Manager, SAM)。该服务负责管理的数据库包含了在本机定义的用户名和组信息。SAM 服务通过 Samsrv.dll 实现，会被载入 Lsass 进程。
(6) SAM 数据库。该数据库包含已定义的本地用户和组及其密码和其他属性信息。在域控制器上，SAM 数据库不存储域中定义的用户信息，但会存储系统管理员的恢复账户及其密码信息。该数据库存储在注册表 HKLM\SAM 键下。
(7) Active Directory。该目录服务包含的数据库存储了有关域对象的信息。域是一种计算机集合,相关安全组可作为单一实体管理。Active Directory 存储了域中各种对象(包括用户、组、计算机)的信息,域用户和组的密码与特权信息也存储在 Active Directory 中,并会在该域中所有域控制器计算机间同步。Active Directory 服务器通过 Ntdsa.dll 实现，并运行在 Lsass 进程中。有关 Active Directory 的详细信息请参阅卷 2 第 10 章。

(8) 身份验证包 (authentication package)。包括在 Lsass 进程和客户端进程中运行的,以及实现 Windows 身份验证策略所用的动态链接库 (DLL)。身份验证 DLL 负责检查特定用户名与密码 (或者用于提供凭据的其他任何机制) 是否匹配,进而对用户进行身份验证。如果匹配,将向 Lsass 发送详细信息,告知用户的安全标识,随后 Lsass 将用这些信息来生成令牌。

（9）交互式登录管理器（Interactive logon manager，即 Winlogon）。这个用户模式进程运行的 Winlogon.exe 负责响应 SAS，并管理交互式登录会话。例如当用户登录时，Winlogon 会创建用户的第一个进程。

（10）登录用户界面（Logon User Interface，LogonUI）。这个用户模式进程运行了LogonUI.exe 映像，可以为用户提供向系统验证自己身份所需的用户界面。LogonUI 可使用凭据提供程序通过多种方法查询用户凭据。

（11）凭据提供程序（Credential Provider，CP）。这是一种在 LogonUI 进程（执行 SAS 时由 Winlogon 按需启动）中运行的进程内 COM 对象，可用于获取用户的用户名和密码、智能卡 PIN 码、生物验证数据（如指纹）或其他标识机制。标准 CP 包括 authui.dll、SmartcardCredentialProvider.dll、BioCredProv.Dll 以及 FaceCredentialProvider.dll，Windows 10 在其中增加了面部识别提供程序。

（12）网络登录服务（Network logon service，即 Netlogon）。该 Windows 服务（Netlogon.dll，承载于标准的 SvcHost 中）可建立到域控制器的安全通道，随后即可发送安全请求，如交互式登录（如果域控制器运行 Windows NT 4）或 LAN Manager 及 NT LAN Manager（v1 和 v2）身份验证的验证请求。Netlogon 还可用于 Active Directory 登录。

（13）内核安全设备驱动程序（Kernel Security Device Driver，KSecDD）。这个内核模式的函数库（%SystemRoot%\System32\Drivers\Ksecdd.sys）实现了高级本地过程调用接口，其他内核模式安全组件包括加密文件系统（Encrypting File System，EFS），可以用它在用户模式下与 Lsass 通信。

（14）AppLocker。该机制可供管理员决定用户和组允许使用哪些可执行文件、DLL和脚本。AppLocker 包含一个驱动程序（%SystemRoot%\System32\Drivers\AppId.sys）和一个服务（AppIdSvc.dll），运行于标准 SvcHost 进程中。

上述组件之间的关系以及它们所管理的数据库如图 7-1 所示。

![](images/page_521_image_11.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph LSA ["LSA策略"]
    direction TB
    LSAISO["LSAISO"]
    Netlogon["Netlogon"]
    ActiveDirectory["Active Directory"]
    SAMServer["SAM Server"]
    Msv1_0.dll["Msv1_0.dll"]
    Kerberos.dll["Kerberos.dll"]
  end

  subgraph LSASS ["LSASS"]
    direction TB
  Netlogon --> LSAISO
  ActiveDirectory --> LSAISO
  SAMServer --> LSAISO
    Netlogon -.-> LSAISO
    SAMServer -.-> LSAISO
  SAM --> SAM
  end

  subgraph Security ["执行体"]
    direction TB
    Security["安全引用监视器"]
  end

  LSAISO <--> Netlogon
  LSAISO <--> ActiveDirectory
  LSAISO <--> SAMServer
  LSAISO <--> Msv1_0.dll
  LSAISO <--> Kerberos.dll
  LSAISO <--> EventRec["事件记录器"]
  EventRec --> Security
  EventRec --> LSA
  EventRec --> ActiveDirectory
  EventRec --> SAM
```
</details>

图 7-1 Windows 的安全组件

## 实验:深入查看注册表 HKLM\SAM 键和注册表 HKLM\Security 键

与注册表中 SAM 和 Security 键有关的安全描述符禁止本地系统账户外的其他所有账户访问。访问这些键的方法之一是重置其安全性，但这可能危及系统安全。另一种方法是以本地系统账户身份运行 Regedit.exe。这可通过 Sysinternals 提供的 PsExec 工具配合-s 选项实现，如下所示。

```batch
C:\>psexec -s -i -d c:\windows\regedit.exe
```

-i 开关可以让 PsExec 在交互式窗口站中运行目标可执行文件，如图 7-2 所示。如果不使用该开关，将会通过非交互式窗口站在不可见的桌面上运行进程。-d 开关会让 PsExec 无须等待目标进程退出。

![](images/page_522_image_6.webp)

<details>
<summary>text_image</summary>

File Edit View Favorites Help
✓ Computer Name Type Data
HKEY_CLASSES_ROOT Default REG_SZ (value not set)
HKEY_CURRENT_USER REF REG_BINARY 02 00 01 00 00 00 00 00 20 17 8a 47 14 23 d2 01 ...
HKEY_LOCAL_MACHINE REF REG_BINARY 00 00 00 00 bc 00 00 00 02 00 01 00 bc 00 00 00 ...
BCD00000000 REF V REG_BINARY
DRIVERS
HARDWARE
SAM
SAM
Domains
Account
Aliases
Groups
Users
C00001F4
C00001F5
C00001F7
C00003E8
C00003E9
C00003EA
Names
Builtin
LastSkuUpgrade
RXACT
SECURITY
SOFTWARE
SYSTEM
</details>

图 7-2 交互式窗口站

运行在内核模式的 SRM 和运行在用户模式的 Lsass 会使用卷 2 第 8 章介绍的 ALPC 设施进行通信。系统初始化过程中，SRM 会创建一个名为 SeRmCommandPort 的端口并供 Lsass 连接。当 Lsass 进程启动后，它将创建一个名为 SeLsaCommandPort 的 ALPC 端口。SRM 会连接到此端口，进而创建出特权通信端口。SRM 还会为长度超过 256 字节的消息创建一个共享的内存节，并在连接调用中传递一个句柄。一旦 SRM 和 Lsass 在系统初始化过程中相互建立了连接，就不再继续监听各自的连接端口。因此后续用户进程将无法成功连接至任何一个上述端口进而执行恶意操作，它们的连接请求永远都无法完成。

## 7.3 基于虚拟化的安全性

由于有着固有的高等级特权并与用户模式应用程序隔离，我们通常会将内核视作可信的。然而每个月都有数不胜数的第三方驱动程序被开发出来，微软通过遥测发现，每月会出现上百万个唯一驱动程序散列值！其中每个驱动程序都可能包含数量不等的漏洞，更不用提还有专门用于执行恶意操作的内核模式代码。面对这种情况，内核显然是一种小规模的受保护组件，可以“免于”用户模式应用程序的攻击，但这种说法已经站不住脚了。这种态势使得我们无法完全信任内核，并导致可能包含用户私密数据的用户模式应用程序被其他恶意的用户模式应用程序（通过利用有 bug 的内核模式组件）或恶意的内核模式程序威胁。

正如第 2 章所述，Windows 10 和 Windows Server 2016 提供了一种基于虚拟化的安全性（Virtualization-Based Security，VBS）架构，可以额外实现一种正交的信任级别——虚拟信任级别（Virtual Trust Level，VTL）。我们将介绍 Credential Guard 和 Device Guard 如何利用 VTL 保护用户数据，并为数字化代码签名工作提供额外的、基于硬件的安全层。在本章末尾，我们还将介绍如何通过 PatchGuard 组件提供内核补丁保护（Kernel Patch Protection，KPP）并借助 VBS 驱动的 HyperGuard 技术进行增强。

需要提醒大家，常规的用户模式和内核模式代码运行在 VTL 0 下，并不能得知 VTL 1 的存在。这意味着 VTL 1 下的一切对 VTL 0 代码都是隐藏并且不可访问的。就算恶意软件能够渗透常规内核，也无法访问 VTL 1 中的任何内容，甚至无法访问 VTL 1 下运行的用户模式代码 [叫作隔离用户模式（isolated user mode）]。本节将要介绍的 VBS 主要组件如图 7-3 所示。

![](images/page_523_image_5.webp)

<details>
<summary>text_image</summary>

隔离的LSA
内核模式仅用
连接MI
FIVCI
内核
虚拟安全模式
(VSM)
应用
Windows平台服务
LSA
内核
Windows（宿主操作系统）
虚拟机监控程序
硬件
</details>

图 7-3 VBS 主要组件

（1）基于虚拟机监控程序的代码完整性（Hypervisor-Based Code Integrity，HVCI）以及内核模式代码完整性（Kernel-Mode Code Integrity，KMCI），它们驱动了 Device Guard。

(2) LSA (Lsass.exe) 和隔离的 LSA (LsaIso.exe)，它们驱动了 Credential Guard。

别忘了还有运行在 IUM 中的 Trustlet 的实现（见第 3 章）。

当然，与任何可信组件一样，VTL 1 也会进行一些假设，认为自己所依赖的组件同样是可信任的。VTL 1 的正常运行需要安全启动（secure boot）功能（以及可支持的固件），同时要求虚拟机监控程序（hypervisor）不受威胁，诸如 IOMMU 和 Intel Management Engine 等硬件组件不包含可由 VTL 0 访问的漏洞。与信任和引导有关的安全技术的硬件链的相关详细信息，请参阅卷 2 第 11 章。

## 7.3.1 Credential Guard

为了理解 Credential Guard 所提供的安全边界和保护能力，首先需要了解在网络环境中，为用户资源与数据的访问或登录能力提供支持的各类组件。

(1) 密码。这是交互式用户向计算机标识自己所使用的主要凭据。该凭据可用于身份验证，并驱动着凭据模型所涉及的其他组件。密码是用户身份中最受重视的一个要素。

(2) NT 单向函数（NT One-Way Function, NTOWF）。这是指遗留组件使用 NT LAN Manager（NTLM）协议识别（使用密码成功登录的）用户身份所用的散列。虽然现代化的网络系统已经不再使用 NTLM 验证用户身份，但很多本地组件以及一些遗留的网络组件（例如基于 NTLM 的身份验证代理）依然在用。由于 NTOWF 是一种 MD4 散列，其算法复杂性对于当今的硬件已经不够强，并且缺乏用于反对重复性（repeatability）的保护，这意味着只要拦截散列就可能导致立即攻陷，甚至可能恢复出密码。

（3）票证授予票证（Ticket-Granting Ticket，TGT）。当使用 Kerberos 这种更为现代化的远程身份验证机制时，TGT 承担了类似于 NTOWF 的作用。Kerberos 是 Windows Active Directory 域的默认身份验证机制，并在 Windows Server 2016 上开始强制使用。在成功登录后，TGT 和对应的密钥会提供给本地计算机（类似于 NTLM 中的 NTOWF），拦截任何一个组件都会导致用户凭据被立即攻陷，但无法对其复用或借此恢复用户密码。

在不启用 Credential Guard 的情况下，用户身份验证凭据所涉及的部分或全部组件都位于 Lsass 的内存中。

![](images/page_524_image_6.webp)

注意 若要在 Windows 10 Enterprise 和 Windows Server 2016 中启用 Credential Guard，请打开组策略编辑器（gpedit.msc），选择 Computer Configuration，选择 Administrative Templates，选择 System，选择 Device Guard，选择 Turn on Virtualization Based Security。在随后出现的对话框左上角选择 Enabled。最后，需要在 Credential Guard 配置对话框中选择一种 Enabled 选项。

## 1. 保护密码

为了通过诸如摘要式身份验证（WDigest，自 Windows XP 开始被用于基于 HTTP 的身份验证）或终端服务/RDP 等协议提供单一登录（Single Sign-On，SSO）能力，密码会使用本地对称密钥加密，随后存储起来。这些协议使用了纯文本身份验证，因此必须将密码保留在内存中，随后即可通过代码注入、调试器或其他可利用的技术访问并解密。Credential Guard 无法改变这类协议固有的不安全本质，因此 Credential Guard 所采用的唯一可行的解决方案是为此类协议禁用 SSO 功能。但这会影响到兼容性，并迫使用户重复验证自己的身份。

很明显，更好的解决方案是彻底避免使用密码，例如使用7.10.5节即将介绍的Windows Hello。借此可以通过诸如用户面孔或指纹等生物特征进行身份验证，用户不再需要输入密码，这样可以保护交互式凭据并防范硬件按键记录器、内核嗅探/挂钩工具，以及基于用户模式的嗅探应用程序。如果用户永远不需要输入密码，那么就没有密码可被窃取。另一种类似的安全凭据是配合使用智能卡和相关联的PIN码。虽然PIN码在输入时依然可能被窃取，但智能卡是一种物理实体，除非进行复杂的硬件攻击，否则不可能拦截其中的密钥。这只是一种类型的双重身份验证（Two-factor Authentication，TFA），除此之外还存在其他方式的实现。

## 2. 保护 NTOWF/TGT 密钥

就算可以保护交互式凭据，成功的登录依然会导致域控制器的密钥发行中心（Key Distribution Center, KDC）返回 TGT 及其密钥，以及适用于遗留应用程序的 NTOWF。对于后者，用户只需要使用 NTOWF 即可访问遗留资源，并可使用 TGT 及其密钥生成服务票证。随后即可用于访问远程资源（如共享的文件），如图 7-4 所示。

如果黑客拿到了 NTOWF, 或是拿到 TGT 及其密钥（存储在 Lsass 中），就算没有智能卡、PIN 码或用户的面孔/指纹，依然可以访问资源。有必要保护 Lsass 防止被黑客访问，为此可使用第 3 章介绍的受保护进程轻型（Protected Process Light, PPL）架构。

Lsass 可配置为以受保护方式运行，为此需要将注册表 HKLM\System\CurrentControlSet\Consol\Lsa 键下 RunAsPPL 这个 DWORD 值的数值设置为 1。[这并非默认选项，由于

![](images/page_525_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["User Icon"] --> B["1. 身份验证系统\nTGT+密钥"]
  B --> C["2. TGT"]
  C --> D["服务票证+密钥"]
  D --> E["3. 服务票证\n文件"]
```
</details>

图 7-4 访问远程资源

合法的第三方身份验证提供程序（DLL）需要在 Lsass 的上下文中加载并执行，Lsass 以受保护方式运行可能会破坏这种做法。]不幸的是，虽然这种保护可以防止 NTOWF 和 TGT 密钥被从用户模式下攻击，但无法防范内核攻击或利用每月新出现的上百万种驱动程序中存在的漏洞进行用户模式攻击。Credential Guard 通过使用另一个进程 Lsaiso.exe 解决了这个问题，该进程以 Trustlet 的形式运行在 VTL 1 下，因此可将用户的私密数据存储在自己的内存中，而非 Lsass 中。

## 3. 保护通信

正如第 2 章所述，VTL 1 具有最小化的攻击面，并且不具备完整的常规 “NT” 内核，也不包含任何驱动程序，以及不需要访问任何类型的硬件 I/O。被隔离的 LSA 实际上是一种 VTL 1 Trustlet，无法直接与 KDC 通信。所以依然需要由 Lsass 进程作为代理和协议实施方，与 KDC 通信进而验证用户身份，并获得 TGT 及其密钥，或者获得 NTOWF，并负责使用服务票证与文件服务器通信。但看起来这会造成一个问题:TGT 及其密钥/NTOWF 会在身份验证过程中快速穿过 Lsass，为了生成服务票证，TGT 及其密钥在某种程度上对 Lsass 依然是可用的。这进一步催生了两个问题:Lsass 如何通过隔离的 LSA 发送和接收私密数据，以及如何防止攻击者也能这样做。

第一个问题的答案可以回顾第3章，曾经介绍过哪些服务是对Trustlet可用的。其中之一就是高级本地过程调用（ALPC），借此安全内核可支持通过代理将NtAlpc\*调用发送给常规内核。随后，隔离的用户模式环境通过ALPC协议实现了对RPC运行时库(Rpcrt4.dll)的支持，借此让VTL0和VTL1应用程序能够像其他应用程序和服务那样通过本地RPC通信。在图7-5所示的Process Explorer界面中，我们可以看到Lsaiso.exe进程，它有一个指向LSA\_ISO\_RPC\_SERVERALPC端口的句柄，借此即可与Lsass.exe进程通信（ALPC的相关内容见卷2第8章）。

若要回答第二个问题，首先需要对密码学协议和所需的质询/响应模型有所了解。如果已经熟悉在互联网通信中为了防止中间人（MitM）攻击所使用的 SSL/TLS 技术的某些基本概念，那么也可以用类似的方式来看待 KDC 和隔离的 LSA 协议。虽然 Lsass 像代理那样位于中间，但只能看到 KDC 和隔离的 LSA 之间被加密后的流量，无法读取其中的实际内容。由于隔离的 LSA 建立了一种本地 “会话密钥”，仅位于 VTL 1 下，并使用安全协议发送自己使用（仅 KDC 拥有的）另一个密钥加密后的会话密钥，随后 KDC 即可使用隔离的 LSA 的会话密钥解密，进而用 TGT 及其密钥作为回应。因此 Lsass 只能看到发给 KDC 的加密后的消息（自己无法解密），并看到 KDC 发送的加密后的消息（自己同样无法解密）。

![](images/page_526_image_3.webp)

<details>
<summary>text_image</summary>

Process
CPU
Private Bytes
Working Set
PID
Description
Compar
explover.exe
0.07
22,144 K
60,772 K
3104 Windows Explorer
Microsoft
intrinsic.exe
6,480 K
14,988 K
2572 Internet Information Services
Microsoft
Interrupts
13.88
0 K
0 K
n/a Hardware Interrupts and DPCs
bOverUsbSvc.exe
7,580 K
12,132 K
1776 Windows IP Over USB PC S...
Microsoft
temserv.exe
1,928 K
5,408 K
2584 Windows NT Intersite Messa...
Microsoft
LogonUI.exe
11,354 K
47,088 K
432 Windows Logon User Interfa...
Microsoft
Media Streaming Provider.exe
1,444 K
5,628 K
720
0.02
48,512 K
58,960 K
6816 Windows Server Essentials...
Microsoft
Microsoft_ActiveDirectory.Web Services...
< 22,816 K
13,750 K
0.15 - 0.15 - 0.15 - 0.15 - 0.15 - 0.15 -
Type Name
ALPC Port : RPC Control LSA_ISO_EPC_SERVER
Event : LSA_ISO_SHUTDOWN
File : C:\Windows
Thread : Lsalso.exe(720): 724
Thread : Lsalso.exe(720): 760
Thread : Lsalso.exe(720): 772
Thread : Lsalso.exe(720): 776
Thread : Lsalso.exe(720): 5512
Thread : Lsalso.exe(720): 5516
CPU Usage: 20.63% Commit Charge: 64.48% Processes: 85 Physical Usage: 91.85%
</details>

图 7-5 Lsaiso.exe 及其 ALPC 端口

这种模型甚至可用于保护遗留的 NTLM 身份验证，NTLM 同样基于质询/响应模型。例如，当用户使用纯文本凭据登录时，LSA 会将其发送给隔离的 LSA，随后，后者使用自己的会话密钥加密凭据，并将加密后的凭据返回给 Lsass。接下来，当需要 NTLM 质询/响应时，Lsass 会将 NTLM 质询和之前加密后的凭据发送给隔离的 LSA。此时，仅隔离的 LSA 具备加密密钥，因此可以解密凭据，并根据质询生成 NTLM 响应。

不过要注意，这种模型依然可能遇到4种可能的攻击。

（1）如果计算机已经在物理上被攻陷，纯文本密码无论在输入时，还是在发送给隔离的 LSA（如果 Lsass 已经被攻陷）的过程中，依然可能被拦截。使用 Windows Hello 可以缓解这种情况。
(2) 如上所述, NTLM 并不能提供反重播 (anti-replay) 保护。因此如果 NTLM 响应被攻击者所捕获, 即可用于对相同质询进行重播。或者如果攻击者可以在登录后攻陷 Lsass, 即可捕获加密后的凭据, 并迫使隔离的 LSA 为任意 NTLM 质询生成新的 NTML 响应。不过这种攻击只能在重新启动前生效, 因为隔离的 LSA 会在重新启动后生成新的会话密钥。
（3）对于 Kerberos 登录，NTOWF（未被加密）可以像标准的散列传递攻击那样被拦截并被重用。然而需要再次提醒的是，这需要首先攻陷计算机（或从物理上进行网络拦截）。
（4）可以在物理上接触到计算机的用户可能会禁用 Credential Guard。此时将使用遗留身份验证模型（这也叫作“降级攻击”），而此时就可以使用一些更老的攻击模型。

## 4. UEFI 锁定

由于禁用 Credential Guard（只需要修改一处注册表设置）对攻击者来说很容易实现，因此可以借助安全启动和 UEFI 防止无法从物理上接触到计算机的管理员（例如具备管理员权限的恶意软件）禁用 Credential Guard。为此可通过 UEFI 锁启用 Credential Guard。在这种模式下，一个 EFI 运行时变量会写入固件内存，并且需要重新启动。在重新启动时，Windows 启动加载器（依然运行在 EFI Boot Services 模式下）会写入一个 EFI 启动变量（该变量具备一种属性，一旦从 EFI Boot Services 模式退出，就无法读取或写入该属性），借此记录 “Credential Guard 已被启用” 这个事实。此外，还将记录一个启动配置数据库（Boot Configuration Database，BCD）选项。

当内核引导时，它会自动将所需的 Credential Guard 注册表键写入 BCD 选项和 UEFI 运行时变量。如果 BCD 选项被攻击者删除，BitLocker（如果启用）以及基于 TPM 的远程认证（如果启用）会检测到变化，并要求必须通过物理方式输入管理员的恢复密钥才能继续引导，随后即可根据 UEFI 运行时变量还原 BCD 选项。如果 UEFI 运行时变量被删除，Windows 启动加载器将根据 UEFI 引导变量还原它。因此如果无法通过特殊代码删除 UEFI 引导变量（这只能在 EFI Boot Services 模式下进行），就无法在 UEFI 锁定模式下禁用 Credential Guard。

这些代码仅存在于一个名为 SecComp.efi 的特殊微软库中。该文件必须由管理员下载，随后必须使用备选 EFI 设备引导计算机并手动执行（需要能够从物理上访问计算机并输入 BitLocker 恢复密钥），或者可以修改 BCD 选项（需要输入 BitLocker 恢复密钥）。在重新启动时，SecComp.efi 将要求用户在 UEFI 模式下进行确认（只能通过物理访问方式进行）。

## 5. 身份验证策略和 Armored Kerberos

相比传统的、并非基于 Credential Guard 的安全模型，这种 “除非在登录前就已被攻陷或被从物理上进行了管理员访问，否则就很安全” 的安全模型无疑起到了巨大的改善作用。然而一些企业和组织可能还需要更强的安全保证:甚至被攻陷的计算机也无法用于伪造或重播用户的凭据，并且如果用户的凭据被攻陷，也无法在特定系统之外使用。通过使用 Windows Server 2016 中的身份验证策略（authentication policy）和 Armored Kerberos 功能，Credential Guard 可以在更严格的安全模式下运作。

在该模式下，VTL 1 安全内核将使用 TPM（也可以使用磁盘上的文件代替，但会使得其作用被大幅削弱）收集一个特殊的计算机 ID 密钥。随后在配置该计算机首次加入域时（很明显，一定要确保计算机在配置过程中处于可信状态），可以使用该密钥生成计算机 TGT 密钥，而这个 TGT 密钥会被发送给 KDC。配置完成后，当用户使用自己的凭据登录时，用户凭据会与计算机凭据（仅隔离的 LSA 可以访问）结合，形成一个具备来源证明的密钥。接下来 KDC 会使用 NTOWF 以及用户 TGT/密钥作为回应，并使用来源证明密钥对其进行加密。该模式可提供两个安全保障:其一，进行身份验证的用户使用了已知的计算机，如果用户（或攻击者）具备原始凭据，并试图在不同的计算机上使用，那么基于 TPM 的计算机凭据将会产生变化；其二，NTLM 响应/用户票证来自隔离的 LSA 且并非从 Lsass 手动生成，这样可以保证计算机启用了 Credential Guard，哪怕可以从物理上访问计算机的用户已经通过其他某种方式将其禁用。

然而同样不幸的是，如果计算机被攻陷，以至于使用来源证明密钥加密的 KDC 响应（其中包含了用户 TGT 及其密钥）被拦截了，那么即可存储该响应并用于从隔离的 LSA 请求会话密钥加密后的服务票证。随后即可将其发送给（例如说）文件服务器，并在通过重新启动擦除会话密钥之前持续进行访问。因此对于启用 Credential Guard 的系统，建议每次用户注销后都重新启动一次，否则攻击者可能会在用户已经注销后依然颁发有效的票证。

## 6. 后续改进

正如第 2 章和第 3 章所述，VTL 1 下的安全内核目前还在不断完善，借此支持更多特殊类型的 PCI 和 USB 设备，这些设备只能通过虚拟机监控程序和 VTL 1 代码使用安全设备框架（Secure Device Framework，SDF）进行通信。通过与 BioIso.exe 和 FsIso.exe 这些新的 Trustlet 相结合，即可安全地获取生物特征数据和视频帧（来自计算机摄像头），而基于 VTL 0 内核模式的组件无法拦截 Windows Hello 身份验证企图（虽然认为相比用户的纯文本密码，Windows Hello 更安全，但从技术上来看，依然可能通过基于自定义驱动程序的拦截捕获内容）所发送的内容。一旦这些改进发布后，Windows Hello 凭据将在完全无法被 VTL 0 触及的硬件层面上生成。在这种模式下，Windows Hello 身份验证将不再需要 Lsass 参与。隔离的 LSA 可直接从隔离的生物特征或隔离的视频帧服务中获得凭据。

![](images/page_528_image_5.webp)

注意 安全驱动程序框架(Secure Driver Framework, SDF)相当于 VTL1 驱动程序的 WDF 规范。该框架目前尚未公开发布，不过微软已将其共享给一些开发 VTL1 驱动程序的合作伙伴。

## 7.3.2 Device Guard

Credential Guard 意在保护用户的凭据，Device Guard 的目标则完全不同:保护用户的计算机免受各种类型的软件和硬件攻击。Device Guard 利用了 Windows 代码完整性服务，例如内核模式代码签名（Kernel-Mode Code Signing，KMCS）和用户模式代码完整性（User-Mode Code Integrity，UMCI），并通过虚拟机监控程序代码完整性（HyperVisor Code Integrity，HVCI）对其进行了增强（代码完整性的相关内容参见卷 2 第 8 章）。

此外，Device Guard 也是可以全面配置的，这要归功于自定义代码完整性（Custom Code Integrity, CCI），以及由企业管理员定义，并由安全启动功能保护的签名策略。这些策略将在卷 2 第 8 章详细介绍，可供我们根据密码学信息（例如证书签名方或 SHA-2 散列）创建强制实施的包含/排除列表，并用该列表取代 AppLocker 策略所用的文件路径和文件名信息（有关 AppLocker 的详细介绍参见 7.14 节）。

虽然下文并不打算介绍创建和定制代码完整性策略的不同方式，但会介绍 Device Guard 如何通过下列保证，强制实施这些策略的配置结果。

（1）如果强制实施内核模式代码签名，无论内核本身是否被攻陷，仅带有签名的代码可加载。这是因为内核在加载驱动程序时，会通知 VTL 1 下的安全内核仅在 HVCI 验证过驱动程序的签名后才能成功加载。
(2) 如果强制实施内核模式代码签名, 带有签名的代码加载后将无法修改, 哪怕内核本身也无法修改。这是因为可执行文件的代码页会被虚拟机监控程序的二级地址转换 (Second Level Address Translation, SLAT) 机制标记为只读, 该功能的详细介绍请参阅卷 2 第 8 章。
(3) 如果强制实施内核模式代码签名, 将严格禁止动态分配代码 (其实与上两条说的是同一件事)。这是因为内核不能在 SLAT 页表项中分配可执行的项, 哪怕内核的页表本身会将这些代码标记为可执行的。
（4）如果强制实施内核模式代码签名，UEFI 运行时代码将无法修改，无论是被其他 UEFI 运行时代码还是内核本身修改。此外，安全启动会在加载时验证这些代码是否带有签名。（Device Guard 需要假设已经带有签名。）另外 UEFI 运行时数据也无法标记为可执行。这是通过读取所有 UEFI 运行时代码和数据，强制设置正确的权限，并在被 VTL1 保护的 SLAT 页表项中为它们创建副本来实现的。

（5）如果强制实施内核模式代码签名，则只有内核模式（Ring 0）签名的代码可以执行。这一条看起来和最前面的3条较为类似，不过主要针对带签名的Ring 3代码。此类代码从UMCI的角度来看是有效的，并已经在SLAT页表项中被标记为可执行代码。安全内核依赖基于模式的执行控制（Mode-Based Execution Control，MBEC）功能，如果硬件也支持该功能，即可用一个用户/内核可执行位进一步增强SLAT，或使用虚拟机监控程序的软件来模拟该功能，这叫作受限制的用户模式（Restricted User Mode，RUM）。

(6) 如果强制实施用户模式代码签名, 仅带签名的用户模式映像可以加载。这意味着所有可执行进程必须是带签名的 (.exe) 文件, 它们加载的库 (.dll) 也必须带有签名。

(7) 如果强制实施用户模式代码签名, 内核将不允许用户模式应用程序将现有可执行代码页标记为可写。很明显, 除非从内核得到所需权限, 否则用户模式代码无法分配可执行内存或修改现有内存, 因此内核可以应用自己常用的强制规则。但即便内核被攻陷, SLAT 也可以确保在安全内核获知并批准前, 任何用户模式页面都不可执行, 而这样的可执行页面是永远不可写的。

（8）如果强制实施用户模式代码签名，并且签名策略要求硬性代码保证，则严禁动态分配代码。该场景与内核场景存在很重要的区别。默认情况下，为了支持 JIT 场景，带签名的用户模式代码允许分配额外的可执行内存，除非应用程序的证书中包含一个特殊的增强型密钥用法（Enhanced Key Usage，EKU），并借此提供了动态代码生成权力。目前，NGEN.EXE（.NET 原生映像生成）包含该 EKU，因此仅 IL 的 .NET 可执行文件可在该模式下执行。

（9）如果强制实施用户模式 PowerShell 受限语言模式，所有使用动态类型、反射或其他语言功能，借此允许执行的 PowerShell 脚本，或任何代码和到 Windows/.NET API 函数的封送，均需要包含签名。借此可防止可能的恶意 PowerShell 脚本逃离受限模式。

SLAT 页表项可在 VTL 1 中获得保护，其中包含了每个特定内存页可具备哪些权限这种 “真相”。通过按需持留（withholding）可执行位，或从现有可执行页中持留可写位（这种安全模型也叫作 W^X，可以读作 “Double-you xor ex”），Device Guard 可将所有代码签名强制实施转移至 VTL 1 内部（位于 SKCI.DLL 库，即 “安全内核代码完整性” 中）。

另外，就算计算机上未明确配置，如果强制要求所有 Trustlet 必须具备特定微软签名，并具备包含隔离用户模式 EKU 的证书，借此启用了 Credential Guard，那么 Device Guard 将运行在第三种模式下。否则具备 Ring 0 特权的攻击者就可以以常规 KMCS 机制，通过加载恶意 Trustlet 攻击隔离的 LSA 组件。另外，所有用户模式代码签名强制实施对这些 Trustlet 都是激活的，并会在硬性代码保证模式下执行。

最后还需要注意，当系统从休眠（S4）状态恢复时，为了优化性能，HVCI机制并不会重新验证每个页面。某些情况下，证书数据甚至可能不可用。但就算这种情况下，也必须重新构造SLAT数据，这意味着SLAT页表项需要存储在休眠文件中。因此虚拟机监控程序需要信任休眠文件未被进行任何形式的修改。这是通过使用存储在TPM中的本机密钥加密休眠文件做到的。然而如果不具备TPM，则必须将该密钥存储在UEFI运行时变量中，因此本地攻击者将可以解密休眠文件，并在修改之后重新将其加密。

## 7.4 保护对象

对象保护和访问日志记录是自主式访问控制和审核的本质所在。Windows 中可保护的对象包括文件、设备、邮件槽、管道（命名的和匿名的）、作业、进程、线程、事件、键控事件（keyed event）、事件对、互斥体（mutex）、信号量（semaphore）、共享内存节、I/O 完成端口、LPC 端口、可等待计时器、访问令牌、存储卷、窗口站、桌面、网络共享、服务、注册表键、打印机、Active Directory 对象等，理论上任何可由执行体对象管理器管理的东西都可保护。但实际上，未暴露给用户模式的对象（例如驱动程序对象）通常不受保护。内核模式代码是受信任的，通常会使用无须进行访问检查的接口访问对象管理器。由于导出到用户模式（进而需要安全验证）的系统资源在内核模式中是以对象的形式实现的，Windows 对象管理器在强制实施对象安全性方面扮演了关键角色。

我们可以使用 Sysinternals 提供的 WinObj 工具查看（命名对象的）对象保护，如图 7-6 所示。图 7-7 展示了用户会话中一个节对象的安全属性页。虽然在对象保护方面文件是一种最常见的资源，但 Windows 也会将类似于对文件系统中文件应用的安全模型和机制应用给执行体对象。在访问控制方面，执行体对象与文件的唯一差别仅在于每类对象所支持的访问方法。

![](images/page_530_image_5.webp)

<details>
<summary>text_image</summary>

WinObject systemmails
File View Help
ArcName
BaseNamedObjects
Callback
Device
Driver
FileSystem
Filters
GLOBAL??
KernelObjects
KnownDlls
KnownDlls22
NLS
ObjectTypes
RPC Control
Security
Sessions
0
1
AppContainerNamedObjects
BaseNamedObjects
DosDevices
Windows
BNOLINKS
Windows
WindowStations
Name Type
HKEY_LOCAL_MACHINE_SOFTWARE_Microsoft_Speech_Voices_Tokens... Event
HKEY_LOCAL_MACHINE_SOFTWARE_Microsoft_Speech_Voices_Tokens... Mutant
HKEY_LOCAL_MACHINE_SOFTWARE_Microsoft_Speech_Voices_Tokens... Event
HKEY_LOCAL_MACHINE_SOFTWARE_Microsoft_Speech_Voices_Tokens... Mutant
HomePageEvent Event
HPNOTIFICATIONS Mutant
HWNDInterface:100d62 Section
HWNDInterface:10125 Section
HWNDInterface:10168 Section
HWNDInterface:1017a Section
HWNDInterface:10180 Section
HWNDInterface:101834 Section
HWNDInterface:101b2 Section
HWNDInterface:1036c Section
HWNDInterface:10372 Section
HWNDInterface:10378 Section
HWNDInterface:103e4 Section
HWNDInterface:103ec Section
HWNDInterface:103f4 Section
HWNDInterface:103f5 Section
HWNDInterface:10400 Section
HWNDInterface:10404 Section
HWNDInterface:10408 Section
HWNDInterface:1049e Section
HWNDInterface:1049e Section
</details>

图 7-6 在 WinObj 中选中的一个节对象

图 7-7 所示的实际上是该对象的自定义访问控制列表（Discretionary Access Control List, DACL）。我们将在 7.4.4 节详细介绍 DACL。

我们可以用 Process Explorer 查看对象安全属性，为此请双击底部窗格视图中的句柄（如果已配置显示句柄）。这种方式还可以帮助我们查看未命名的对象。这些工具中可以看到相同的属性页，毕竟这些页面都是 Windows 提供的。

为了控制谁能操作某个对象，安全系统必须首先确定每个用户的身份。之所以要确定

用户身份，原因是在可以访问任何系统资源之前，Windows 需要首先对登录进行验证。当

一个进程请求某个对象的句柄时，对象管理器和安全系统会使用调用方的安全标识和对象的安全描述符来判断是否为该调用方分配句柄，进而允许访问目标对象。

本章下文将会提到，线程可以假定与自己所在进程持有不同的安全上下文。这种机制也叫作模拟（impersonation）。当线程进行模拟时，安全验证机制会使用该线程的安全上下文，而非线程所处进程的安全上下文。当线程未进行模拟时，安全验证机制将回退为使用线程所处进程的安全上下文。不过需要注意，一个进程中的所有线程共享了同一个句柄表，因此（即便在进行模拟的情况下）当线程打开对象时，该进程的所有线程都将可以访问该对象。

![](images/page_531_image_5.webp)

<details>
<summary>text_image</summary>

iWNDInterface 101b2 Properties
Details Security
Group or user names:
SYSTEM
Pavel Yosfovich (zodiacon@live.com)
LogonSessionId_0_1484262 (NT AUTHORITY)
Add Remove
Permissions for SYSTEM Allow Deny
Read
Write
Delete
Execute
Synchronize
For special permissions or advanced settings, click Advanced.
Advanced
OK Cancel
</details>

图 7-7 通过 WinObj 查看的一个执行体对象及其安全描述符

有时候，仅验证用户的身份还不足以让系

统允许该账户对资源的访问。从逻辑上可以这样想:Alice 账户下运行的一个服务和 Alice 从网上下载的一个未知应用程序，这两者之间是有明显区别的。Windows 会使用 Windows 完整性机制，通过实现多种完整性级别，在用户内部实现这种类型的隔离。Windows 完整性机制还被用于用户账户控制（User Account Control，UAC）提升、用户界面特权隔离（User Interface Privilege Isolation，UIPI）及 AppContainer，本章下文将分别介绍这些技术。

## 7.4.1 访问检查

Windows 安全模型要求线程在打开一个对象时，必须提前指定自己希望对该对象执行哪些类型的操作。对象管理器会调用 SRM，根据线程期待的访问执行访问检查。如果访问被批准，则会向线程的进程分配一个句柄，随后该线程（以及该进程中的其他线程）就可以针对这个对象执行后续操作。

当线程使用名称打开现有对象时，会有事件导致对象管理器执行安全访问验证。如果使用名称打开对象，对象管理器会在对象管理器的命名空间内查找指定的对象。如果该对象不位于附属命名空间（例如配置管理器的注册表命名空间，或文件系统驱动程序的文件系统命名空间）中，对象管理器会在找到该对象后调用内部函数 ObpCreateHandle。顾名思义，ObpCreateHandle 会在进程句柄表中创建一个项，并将其与该对象关联。ObpCreateHandle 首先会调用 ObpGrantAccess 来检查该线程是否有权访问此对象。如果有，ObpCreateHandle 会调用执行体函数 ExCreateHandle 在进程句柄表中创建项。ObpGrantAccess 还将调用 ObCheckObjectAccess 发起安全访问检查。

随后 ObpGrantAccess 会将当前正在打开该对象的线程的安全凭据、线程所请求的对象访问类型（读取、写入、删除等，包括与对象有关的特定操作），以及指向该对象的指针传递给 ObCheckObjectAccess。ObCheckObjectAccess 首先会锁定对象的安全描述符和线程的安全上下文。这种对象安全锁定可以避免系统中的其他线程在执行访问检查的过程中更改对象的安全设置。针对线程安全上下文的锁定可以防止（来自同一个或不同进程的）其他线程在对线程进行安全验证的过程中更改线程的安全身份。随后 ObCheckObjectAccess 会调用对象的安全方法，借此获得对象的安全设置。（有关对象方法的介绍请参阅卷 2 第 8 章。）对安全方法的调用可能涉及位于不同执行体组件中的函数，不过很多执行体对象只需要依赖系统的默认安全管理支持。

如果执行体组件定义的对象不需要覆盖 SRM 的默认安全策略，即可将该对象标记为“使用默认安全性”的类型。无论何时，当 SRM 调用对象的安全方法时，首先会检查该对象是否有默认安全性。具备默认安全性的对象会将安全信息保存在自己的头部，其安全方法为 SeDefaultObjectMethod。不依赖默认安全性的对象就必须自行管理自己的安全信息，并提供相应的安全方法。依赖默认安全性的对象包括互斥体、事件和信号量。而文件对象是需要覆盖默认安全性的范例之一。I/O 管理器定义了文件对象类型，可通过文件所在的文件系统驱动程序管理文件的安全性（或者选择不实现安全性）。因此当系统查询一个文件对象的安全性时，如果该对象所代表的文件位于 NTFS 卷上，I/O 管理器文件对象安全方法会使用 NTFS 文件系统驱动程序获取该文件的安全性。然而要注意，由于位于附属命名空间中而被打开的文件并不会执行 ObCheckObjectAccess。只有当线程明确查询或设置文件安全性（例如使用 Windows 的 SetFileSecurity 或 GetFileSecurity 函数）时，系统才会调用文件对象的安全方法。

在获得对象的安全信息后，ObCheckObjectAccess 会调用 SRM 的 SeAccessCheck 函数。SeAccessCheck 是 Windows 安全模型的核心函数之一。对于输入的多种参数，SeAccessCheck 可接受对象的安全信息、由 ObCheckObjectAccess 捕获的线程安全身份，以及线程所请求的访问。根据该线程是否允许访问所请求的对象，SeAccessCheck 会返回 True 或 False 的状态。

这里可以举个例子:假设一个线程希望知道特定进程何时存在（或者说，何时以某种方式终止）。该线程首先需获得到目标进程的句柄，为此要调用 OpenProcess API 传入两个重要的参数:进程的唯一 ID（假设 ID 已知或已通过其他某种方式获得）和一个访问掩码。该掩码代表着线程希望使用所返回的句柄执行的操作。有的开发者可能只为访问掩码传递 PROCESS\_ALL\_ACCESS，指定自己希望获得该进程所有可能的访问权限。随后会发生下列一种情况。

（1）如果发起调用的线程可以获得所有权限，它将获得一个有效句柄，随后即可调用WaitForSingleObject等待该进程退出。然而，该进程中的另一个（可能特权较少的）线程可能会使用同一个句柄针对进程执行其他操作，例如通过TerminateProcess过早地终止了该进程，因为该句柄可以针对进程执行所有可能的操作。

(2) 如果发起调用的线程不具备足够的特权以获得所有可能的访问权限, 调用将会失败, 并会返回一个无效的句柄, 这意味着无法访问该进程。结果让人遗憾, 因为该线程可能只需 SYNCHRONIZE 访问掩码。相比申请 PROCESS\_ALL\_ACCESS 访问掩码, 申请 SYNCHRONIZE 掩码的成功率无疑会更高一些。

因此我们可以得出一个简单的结论:线程应当请求恰好满足自己需求的访问权，不应该多，也不应该少。

另一种会导致对象管理器进行访问验证的事件是: 当一个进程通过现有句柄引用对象时。此类引用通常是间接发生的，例如进程调用 Windows API 操作一个对象并传递对象句柄时。例如，某个线程在打开文件时可以请求读取该文件的权限。如果根据安全上下文和文件的安全设置，该线程有权用这种方式访问该对象，那么对象管理器会在这个线程所在进程的句柄表中创建一个代表该文件的句柄。该进程中的线程通过这个句柄可以获得的访问类型会被对象管理器和句柄存储在一起。

随后，该线程可以尝试通过 Windows 的 WriteFile 函数将文件句柄作为参数传递，进而写入该文件。WriteFile 通过 Ntdll.dll 调用的系统服务 NtWriteFile 会使用对象管理器函数 ObReferenceObjectByHandle（已在 WDK 中文档化）从句柄中获得指向该文件对象的指针。ObReferenceObjectByHandle 可通过参数接受调用方希望针对该对象进行的访问。在进程句柄表中找到句柄项后，ObReferenceObjectByHandle 会将所请求的访问与打开文件时所批准的访问进行比较。在本例中，ObReferenceObjectByHandle 会指示让该写操作失败，因为调用方在打开文件时并未获得写访问的权限。

Windows 安全功能还可以让 Windows 应用程序定义自己的私有对象，并调用 SRM 的服务（通过 AuthZ 用户模式 API，下文将会介绍），针对这些对象强制应用 Windows 安全模型。对象管理器和其他执行体组件会使用很多内核模式函数保护自己的对象，这些函数已经被导出为 Windows 用户模式 API。与 SeAccessCheck 等价的用户模式 API 为 AuthZ API AccessCheck。因此 Windows 应用程序可以利用该安全模型的灵活性，以透明的方式与 Windows 所提供的身份验证和管理接口进行集成。

SRM 安全模型的本质是一种可接受 3 项输入的等式，3 项输入分别为:线程的安全身份、线程希望针对对象获得的访问，以及对象的安全设置。而该等式的输出结果为“是”或“否”，代表安全模型是否为线程授予所需的访问。下文将更详细地介绍这些输入，以及模型的访问验证算法。

## 实验:查看句柄访问掩码

Process Explorer 可以显示与打开的句柄相关联的访问掩码。请执行如下操作。

(1) 打开 Process Explorer。
（2）打开 View 菜单，选择 Lower Pane View，选择 Handles 以配置底部窗格显示句柄信息。
（3）右击底部窗格的列头，选择 Select Columns，打开图 7-8 所示的 Select Columns 对话框。
（4）选中 Access Mask 和 Decoded Access Mask 选项（后者适用于 Process Explorer 16.10 和后续版本），单击 OK 按钮。
(5) 从 Process 列表中选择 Explorer.exe，随后查看底部窗格显示的句柄。每个句柄都有一个访问掩码，代

![](images/page_533_image_14.webp)

<details>
<summary>text_image</summary>

Select Column
Process Network	Process Disk	Process Memory
Process Image	Process Performance	Process I/O
Process GPU	Handle	DLLNET	Status Bar
Select the columns that will appear on the Handle view of
Process Explorer
✓ Type
✓ Name
✓ Handle Value
✓ Access Mask
☐ File Share Flags
✓ Object Address
✓ Decoded Access Mask
OK	Cancel
</details>

图 7-8 Select Columns 对话框

表使用该句柄可获得的访问。为了帮助解读访问掩码的位内容，解码后的访问掩码列可以显示很多类型对象的访问掩码所对应的文字化描述，如图 7-9 所示。

注意，这里有一些常规访问权（如 READ\_CONTROL 和 SYNCHRONIZE），以及一些特殊访问权（如 KEY\_READ 和 MODIFY\_STATE）。大部分特殊访问权其实是 Windows 头部定义的实际访问权的缩减版本（例如 MODIFY\_STATE 代表 EVENT\_MODIFY\_STATE，TERMINATE 代表 PROCESS\_TERMINATE）。

![](images/page_534_image_2.webp)

<details>
<summary>text_image</summary>

File Options View Process Find Handle Users Help
Process
#deverw.exe
#deverw.exe
#dhost.exe
DPAgent.exe
DPAgent.exe
DPCardEngine.exe
DPHostW.exe
Handle Type Name Access Decoded Access
0x3D0 ALPC Port
0x3D4 EtvRegistration
0x3D8 EtvRegistration
0x3D9 EtvRegistration
0x3D1 Event
0x3D1EALPC Port
0x3EC Key HKCUSOFTWARE\Microsoft\Windows\Cu...
0x3F9 Key HKLMSOFWARE\Microsoft\Windows\Cu...
0x3F4 Event
0x3F8 Thread explore.exe\90327:21904
0x2TC File C:\Users\ADMIN\AppData\Local\Microsoft...
0x4C4 Section \Sessions\Windows\Theme1041933433
0x4CB EtvRegistration
0x4DC Semaphore
Access Decoded Access
0x001F0001 READ_CONTROL | DELETE | SYNCHRONIZE | WRITE_DAC | WRITE_OWNER | <U
0x00000804 <Unknown>
0x00000804 <Unknown>
0x00000804 <Unknown>
0x00000804 <Unknown>
0x001F0003 READ_CONTROL | DELETE | SYNCHRONIZE | WRITE_DAC | WRITE_OWNER | EV
0x001T0001 READ_CONTROL | DELETE | SYNCHRONIZE | WRITE_DAC | WRITE_OWNER | <U
0x002D0019 READ_CONTROL | KEY_READ
0x002D0019 READ_CONTROL | KEY_READ
0x001F0003 READ_CONTROL | DELITE | SYNCHRONIZE | WRITE_DAC | WRITE_OWNER | EV
0x001FFFFF READ_CONTROL | DELETE | SYNCHRONIZE | WRITE_DAC | WRITE_OWNER | TH
0x0012D19F READ_CONTROL | SYNCHRONIZE | FILE, GENERIC_WRITE | FILEGENERIC_READ
0x000D0004 MAP_READ
0x000D0804 <Unknown>
0x001D0003 SYNCHRONIZE | MODIFY_STATE
DigitalPersona, Inc.
DigitalPersona, Inc.
DigitalPersona, Inc.
DigitalPersona, Inc.
</details>

CPU Usage: 32.28% Commit Charge: 41.97% Processes: 174 Physical Usage: 38.45%

图 7-9 相关描述

## 7.4.2 安全标识符

Windows 并不是使用名称（可能唯一，也可能不唯一）标识在系统中执行操作的实体，而是使用安全标识符（Security Identifier，SID）。用户、本地和域组、本地计算机、域、域成员，以及服务都有 SID。SID 是一种可变长度的数值，包含 SID 结构版本号、一个 48 位标识符机构（authority）值，以及可变数量的 32 位子机构或相对标识符（Relative Identifier，RID）值。机构值代表颁发该 SID 的代理，该代理通常为 Windows 本地系统或域。子机构值代表相对于该颁发机构的受托人（trustee），RID 则是 Windows 在一个通用基准 SID 的基础上创建这个唯一 SID 所用的方法。由于 SID 很长，并且 Windows 会负责在每个 SID 中创建真正随机的值，因此在全世界任何计算机或域中，Windows 几乎都不可能颁发两个相同的 SID。

在以文本方式显示时，每个 SID 包含一个 S 前缀，不同组成部分使用连字符分隔，如下所示。

```txt
S-1-5-21-1463437245-1224812800-863842198-1128
```

在上述 SID 中，版本号为 1，标识符机构值为 5（Windows 安全机构），此外有 4 个子机构值外加一个 RID（1128），这就组成了一个 SID。该 SID 是一个域 SID，但该域中的本地计算机也可能有具备相同版本号、标识符机构值和同样数量子机构值的 SID。

在安装 Windows 时，Windows 安装程序会为计算机颁发计算机 SID。Windows 还会为计算机上的每个本地账户颁发 SID。每个本地账户 SID 基于计算机的 SID 以及末尾的 RID。用户账户和组的 RID 始于 1000，每新建一个用户或组将递增 1。类似地，用于新建 Windows 域的域控制器提升工具（Dcpromo.exe）在将计算机提升为域控制器时，会使用计算机 SID 作为域 SID，如果随后域控制器被降级，则会新建一个计算机 SID。Windows 为新建域账户颁发的 SID 也是基于域 SID 创建的，并会附加 RID（同样始于 1000，每个新用户或组递增 1）。RID 为 1028 意味着这是域中颁发的第 29 个 SID。

Windows 所颁发的 SID 以计算机或域 SID 为基础，此外还有一些针对各种预定义账户和组预定义的 RID。例如 Administrator 账户的 RID 为 500，Guest 账户的 RID 为 501。因此计算机上本地 Administrator 账户的 SID 会以计算机 SID 为基础，并附加 500 这个 RID。

S-1-5-21-13124455-12541255-61235125-500

对于一些众所周知的组，Windows 也定义了一系列内置的本地和域 SID。例如 Everyone 组用于代表（除匿名用户外的）所有账户，该组的 SID 为 S-1-1-0。另外还有 Network 组，用于代表通过网络登录到本机的所有用户，该组的 SID 为 S-1-5-2。表 7-2 摘录自 Windows SDK 文档，其中列出了一些最基本的知名 SID，以及它们的数值和具体应用。与用户的 SID 不同，这些 SID 是预定义的常量，在全世界每个 Windows 计算机和域中都相同。因此如果一个文件能够在创建它的计算机上被 Everyone 组的成员访问，那么将文件所在硬盘移动到另一个计算机或域中，也将能被这个计算机或域中的 Everyone 组成员访问。当然，这些系统中的用户必须首先使用账户进行身份验证，随后才能成为 Everyone 组的成员。

表 7-2 部分知名 SID

| SID | 名称 | 用途 |
| --- | --- | --- |
| S-1-0-0 | Nobody | 当SID未知时使用 |
| S-1-1-0 | Everyone | 包含除匿名用户外其他所有用户的组 |
| S-1-2-0 | Local | (物理上)登录到系统本地终端上的用户 |
| S-1-3-0 | Creator Owner ID | 可被新建对象的用户的安全标识符所取代的安全标识符(用于可继承的ACE) |
| S-1-3-1 | Creator Group ID | 可被新建对象的用户的主要组SID所取代的安全标识符(用于可继承的ACE) |
| S-1-5-18 | Local System 账户 | 被服务使用 |
| S-1-5-19 | Local Service 账户 | 被服务使用 |
| S-1-5-20 | Network Service 账户 | 被服务使用 |

最后，Winlogon 会为每个交互式登录会话创建一个唯一的登录 SID。登录 SID 的典型用途为:用在访问控制项（Access Control Entry，ACE）中，以便访问客户端的登录会话。例如，Windows 服务可以使用 LogonUser 函数启动一个新的登录会话，并从 LogonUser 函数返回的访问令牌中提取登录 SID。随后该服务即可在 ACE（见 7.4.4 节）中使用这个 SID，以允许该客户端的登录会话访问交互式窗口站和桌面。登录会话的 SID 为 S-1-5-5-x-y，其中 x 和 y 为随机生成的值。

## 实验:使用 PsGetSid 和 Process Explorer 查看 SID

我们可以使用 Sysinternals 提供的 PsGetSid 工具轻松查看任何账户所对应的 SID。PsGetSid 提供的选项可将计算机和用户账户的名称转换为对应的 SID，或将 SID 转换为账户名称。

如果不加任何选项运行 PsGetSid，可以显示分配给本地计算机的 SID。由于 Administrator 账户的 RID 始终为 500，因此只需提供计算机 SID 并附加 -500 作为 PsGetSid 的命令行参数，即可确定该账户对应的名称（例如出于安全原因将系统的 Administrator 账户更名的话）。

若要查看域账户的 SID，请输入用户名并将域作为前缀。

```batch
c:\>psgetsid redmond\johndoe
```

要查看域的 SID，可以将域名作为参数提供给 PsGetSid。

```batch
c:\>psgetsid Redmond
```

最后，通过查看自己账户的 RID，我们至少可以知道在自己的域或本地计算机上（取决于我们使用了域账户还是本地计算机账户），创建自己账户前已经创建的安全账户的数量（从自己的 RID 中减去 999 得到的数字就是账户数量）。若要查看 RID 被分配给哪个账户，可以将 SID 以及该 RID 一起传递给 PsGetSid。如果 PsGetSid 报告说该 SID 没有对应的账户名称，并且该 RID 小于自己账户的 RID，那么即可知道分配了该 RID 的账户已被删除。

例如，若要查看第 28 个 RID 分配给哪个账户，可以将域 SID 附加-1027 并传递给 PsGetSid。

```txt
c:\>psgetsid S-1-5-21-1787744166-3910675280-2727264193-1027
Account for S-1-5-21-1787744166-3910675280-2727264193-1027:
User: redmond\johndoe
```

Process Explorer 也可以通过 Security 选项卡显示系统中账户和组的 SID 信息。该选项卡会显示以下这些信息:该进程的所有者是谁，该账户隶属于哪个组。要查看这些信息，只需双击进程列表中的任何进程（例如 Explorer.exe）并打开 Security 选项卡，随后应该可以看到图 7-10 所示的界面。

![](images/page_536_image_9.webp)

<details>
<summary>text_image</summary>

Performance Graph
Disk and Network
GPU Graph
Threads
TCP/IP
Security
Environment
Strings
User:
ZODIAC\CS35010
SID:
S-1-5-21-3537846094-3055369412-2967912182-1001
Session:
1 Logon Session:
1aa448
Virtualized:
No Protected:
No
Group
Flags
BUILTIN\Administrators
Deny
BUILTIN\Hyper-V Administrators
Mandatory
BUILTIN\Performance Log Users
Mandatory
BUILTIN\Users
Mandatory
CONSOLE LOGON
Mandatory
Everyone
Mandatory
LOCAL
Mandatory
Mandatory Label\Medium Mandatory Level
Integrity
MicrosoftAccount\zodiaccon@live.com
Mandatory
NT AUTHORITY\Authenticated Users
Mandatory
NT AUTHORITY\Cloud Account Authentication
Mandatory
NT AUTHORITY\INTERACTIVE
Mandatory
NT AUTHORITY\Local account
Mandatory
NT AUTHORITY\Local account and member of Admin...
Deny
NT AUTHORITY\LogorSessionId_0_1745560
Mandatory
NT AUTHORITY\This Organization
Mandatory
Group SID:
n/a
Privilege
Flags
SeChangeNotifyPrivilege
Default Enabled
SeIncreaseWorkingSetPrivilege Disabled
SeShutdownPrivilege
Disabled
SeTimeZonePrivilege
Disabled
SeUndockPrivilege
Disabled
Permissions
OK	Cancel
</details>

图 7-10 Security 选项卡

User 字段显示的信息包含拥有该进程的账户的友好名称，SID 字段显示了实际的 SID 值，Group 列表包含该账户所属的全部组的信息（本章下文将介绍组）。

## 1. 完整性级别

正如前所述，完整性级别可以覆盖自定义访问行为，借此区分以用户身份运行的，以及被同一个用户所拥有的进程和对象，进而可以隔离该用户账户下的代码和数据。强制完整性控制（Mandatory Integrity Control，MIC）机制通过为调用方关联到某个完整性级别，可以让SRM更详细地了解调用方的自身信息。此外通过为对象定义完整性级别，还可以提供有关访问该对象时所需的信任信息。

令牌的完整性级别可通过 GetTokenInformation API 配合 TokenIntegrityLevel 枚举值获取。这些完整性级别是通过 SID 指定的，不过完整性级别可以是任意值，系统使用了表 7-3 所示的 6 个主要级别来分隔特权级别。

表 7-3 不同完整性级别的 SID

| 用户 | 名称(级别) | 用途 |
| --- | --- | --- |
| S-1-16-0x0 | 不受信任(0) | 用于被Anonymous组启动的进程,会阻止大部分写操作 |
| S-1-16-0x1000 | 低(1) | 用于AppContainer进程(UWP)和受保护模式的Internet Explorer,会阻止对系统中大部分对象(如文件和注册表键)的写操作 |
| S-1-16-0x2000 | 中(2) | 用于在UAC启用情况下启动的常规应用程序 |
| S-1-16-0x3000 | 高(3) | 用于在UAC启用情况下,通过权限提升启动的管理类应用程序;或在UAC禁用情况下,由管理员用户启动的常规应用程序 |
| S-1-16-0x4000 | 系统(4) | 用于服务和其他系统级进程(如Wininit、Winlogon、Smss等) |
| S-1-16-0x5000 | 受保护(5) | 目前默认未被使用,仅能通过内核模式调用设置 |

另一个看起来像是一个额外完整性级别的级别是 UWP 应用所用的 AppContainer。虽然看起来像是一个单独的级别，但实际上它等同于“低”级别。UWP 进程令牌可以通过一个属性代表自己运行在 AppContainer（见 7.9.2 节）中。这些信息可通过 GetTokenInformation API 并配合 TokenIsAppContainer 枚举值使用。

## 实验:查看进程的完整性级别

我们可以使用 Process Explorer 快速查看系统中进程的完整性级别。具体操作如下所示。

(1) 启动 Microsoft Edge 浏览器和 Calc.exe (Windows 10 中)。
(2) 打开提权后的命令提示符窗口。
（3）照常打开记事本（不要提升）。
（4）打开提升后的 Process Explorer，右击进程列表中的任何一个列头，选择 Select Columns。
（5）打开 Process Image 选项卡，选中 Integrity Level 选项。该对话框如图 7-11 所示。
(6) 随后 Process Explorer 会显示系统中进程的完整性级别。可以看到, Notepad 进程的级别为 “中”, Edge (MicrosoftEdge.exe) 进程的级别为 “AppContainer”, 提权后的命令提示符窗口级别为 “高”。另外注意, 服务和系统进程运行在 “系统” 这个更高的完整性级别下, 如图 7-12 所示。

![](images/page_538_image_2.webp)

<details>
<summary>text_image</summary>

Select Columns
Process Network	Process Disk	Process Memory
Process GPU	Handle	DLLNET	Status Bar
Process Image	Process Performance	Process I/O
Select the columns that will appear on the Process view of
Process Explorer
Process Name	Window Title
PID (Process identify)	Window Status
User Name	Session
Description	Command Line
Company Name	Comment
Verified Signer	Autostat Location
Version	VirusTotal
Image Path_DEP Status
Image Type (64 vs 32-bit)	Integrity Lever
Package Name	Virtualized
DPI Awareness	ASLR Enabled
Protection	UI Access
Control Flow Guard
OK	Cancel
</details>

图 7-11 打开 Process Image 选项卡，选中 Integrity Level 选项

![](images/page_538_image_4.webp)

<details>
<summary>text_image</summary>

Process
Isass.exe
lync.exe
macmnvc.exe
macompatsvc.exe
masvc.exe
mcshield.exe
mctray.exe
mDNSResponder.exe
mfeann.exe
MfeEpeHost.exe
mfemmx.exe
mfevtps.exe
mfevtps.exe
Microsoft.Alm.Shared.Remoting.Remo...
Microsoft.VsHub.Server.HttpHost.exe
MicrosoftEdge.exe
MicrosoftEdgeCP.exe
mqsvc.exe
notepad.exe
NvBackend.exe
nvray.exe
nvsvc.exe
nvwmi64.exe
nwwmi64.exe
nvdsync.exe
OfficeClickToRun.exe
OneDrive.exe
OUTLOCK.EXE
PerWatson2.exe
PerWatson2.exe
PresentationFontCache.exe
PrivacyIconClient.exe
CPU Usage: 13.74% Commit Charge: 35.87% Processes: 175 Physical Usage: 31.94%
PVDIAC/CSPD OF
Private Bytes Working Set Descripti
9.164 K 20,884 K Local Sea 142,044 K Skype for 25,572 K McAfee A 19,348 K MA Corn 18,604 K McAfee A 188,288 K McAfee C 1,356 K McTray Aj 7,168 K Bonjour S 18,224 K VSCore A 3,152 K McAfee C 32,904 K McAfee A 8,716 K McAfee A 6,506 K McAfee P 11,048 K McAfee P 39,900 K Microsoft 202,616 K Microsoft 73,772 K Microsoft 96,636 K Microsoft 14,228 K Notepad 10,032 K NVIDIA B 13,716 K NVIDIA S 10,136 K NVIDIA D 6,836 K NVIDIA V 15,232 K NVIDIA V 26,724 K NVIDIA U 56,256 K Microsoft 242,160 K Microsoft 212,160 K Microsoft 74,372 K PerWatsx 55,548 K PerWatsx 24,220 K Presentat
</details>

图 7-12 系统中进程的完整性级别

每个进程都在自己的令牌中有一个完整性级别，并会根据下列规则传播。

（1）进程通常会继承其父进程的完整性级别（意味着提权后的命令提示符所启动的进程也将是被提权的）。
（2）如果子进程所属可执行映像的文件对象处于某个完整性级别，而父进程的完整性级别为“中”或更高级别，那么子进程将继承两者中较低的那个级别。
（3）父进程可以明确使用低于自己级别的完整性级别创建子进程。为此需要使用DuplicateTokenEx复制自己的访问令牌，并使用SetTokenInformation将新令牌的完整性级别更改为需要的状态，随后使用新令牌调用CreateProcessAsUser。

表 7-3 列出了与进程关联的完整性级别, 但对象呢? 对象的安全描述符中也存储了完整性级别, 具体来说是存储在一种名为强制标签（mandatory label）的结构中。

为了支持从老版本 Windows（其注册表键和文件不包含完整性级别信息）迁移，并且为了向应用程序开发者提供便利，以及避免要求用户手动指定，所有对象都有暗含的完整性级别。这种暗含的完整性级别为“中”，意味着对象的强制策略（下文很快会提到）只会在访问这些对象的令牌的完整性策略低于“中”时才会生效。

如果进程创建对象时未指定完整性级别，系统会检查令牌中的完整性级别。对于级别为“中”或更高级别的令牌，对象暗含的完整性级别依然维持为“中”。然而当令牌包含比“中”更低的完整性级别时，进程在创建对象时会使用与令牌完整性级别相符的显式完整性级别。

由 “高” 或 “系统” 完整性级别进程创建的对象本身具备 “中” 完整性级别，这样用户就可以启用或禁用 UAC。如果对象完整性级别始终从创建者处继承，当管理员禁用了 UAC 随后又重新启用时可能会失败，因为管理员将无法修改 “高” 完整性级别下创建的任何注册表设置或文件。对象还可能具备由系统，或对象的创建者设置的显式完整性级别。例如，内核在创建进程、线程、令牌或作业时，会为其分配显式完整性级别。为这些对象分配完整性级别的原因在于，可以防止同一个用户以更低完整性级别运行的进程访问高完整性级别对象并修改其内容或行为（例如 DLL 注入或代码修改）。

除了完整性级别，对象还可以具备强制策略。该策略定义了根据完整性级别检查，为对象应用的实际保护级别。对象的强制策略见表 7-4。完整性级别和强制策略均存储在同一 ACE 中。

表 7-4 对象的强制策略

| 策略 | 默认存在于 | 描述 |
| --- | --- | --- |
| No-Write-Up | 所有对象暗含 | 用于限制更低完整性级别进程对此对象的写访问 |
| No-Read-Up | 仅进程对象 | 用于限制更低完整性级别进程对此对象的读访问。用于进程对象时,可禁止外部进程读取地址空间,进而防止信息泄露 |
| No-Execute-Up | 仅实现 COM 类的二进制文件 | 用于限制更低完整性级别进程对此对象的执行访问。用于 COM 类时,可限制该 COM 类的启动-激活权限 |

## 实验:查看对象的完整性级别

我们可以使用 Sysinternals 提供的 AccessChk 工具查看系统中对象（如文件、进程、注册表键）的完整性级别。例如可以通过如下实验查看 Windows 中 LocalLow 目录的用途。

（1）在命令提示符窗口中浏览至 C:\Users\&lt;UserName&gt;\，其中&lt;username&gt;是你的用户名。

(2) 针对 AppData 文件夹运行 AccessChk，如下所示。

```batch
C:\Users\UserName> accesschk -v appdata
```

（3）留意输出结果中 Local 和 LocalLow 子文件夹的结果差异，如下所示。

```powershell
C:\Users\UserName\AppData\Local
  Medium Mandatory Level (Default) [No-Write-Up]
  [...]
C:\Users\UserName\AppData\LocalLow
Low Mandatory Level [No-Write-Up]
  [...]
C:\Users\UserName\AppData\Roaming
  Medium Mandatory Level (Default) [No-Write-Up]
  [...]
```

（4）注意 LocalLow 目录的完整性级别为 “低”，而 Local 和 Roaming 目录的完整性级别为 “中（默认）”。默认值意味着系统使用了暗含的完整性级别。

（5）为 AccessChk 传递-e 标志，使其仅显示显式完整性级别。如果再次针对 AppData 文件夹运行该工具，会发现输出结果中只显示 LocalLow 的相关信息。

-o（对象）、-k（注册表键）和-p（进程）标志可用于指定文件或目录之外的其他对象。

## 2. 令牌

SRM 使用一种名为令牌（或访问令牌）的对象来标识进程或线程的安全上下文。安全上下文包含了与该进程或线程的账户、组和特权有关的描述信息。令牌还包含其他一些信息，例如会话 ID、完整性级别以及 UAC 虚拟化状态。（本章下文将详细介绍特权和 UAC 虚拟化机制。）

在（本章下文将要介绍的）登录过程中，Lsass 会创建代表正在登录的用户的初始令牌。随后会判断正在登录的用户是否是下列某个特权组的成员，或是否具备某些强大的特权。这一步会检查的组如下。

(1) Built-In Administrators（内置管理员）。
(2) Certificate Administrators (证书管理员)。
(3) Domain Administrators (域管理员)。
(4) Enterprise Administrators（企业管理员）。
(5) Policy Administrators (策略管理员)。
(6) Schema Administrators（架构管理员）。
(7) Domain Controllers (域控制器)。
(8) Enterprise Read-Only Domain Controllers（企业只读域控制器）。
(9) Read-Only Domain Controllers (只读域控制器)。
(10) Account Operators (账户操作员)。
(11) Backup Operators（备份操作员）。
(12) Cryptographic Operators (密码操作员)。
(13) Network Configuration Operators (网络配置操作员)。
(14) Print Operators（打印操作员）。
(15) System Operators (系统操作员)。
(16) RAS Servers (RAS 服务器)。
(17) Power Users（超级用户）。
(18) Pre-Windows 2000 Compatible Access (Windows 2000 之前兼容访问)。

上述很多组仅适用于加入了域的系统，无法直接为用户提供本地管理权。相反，它们可以让用户修改域端的设置。

需要检查的特权包括 SeBackupPrivilege、SeCreateTokenPrivilege、SeDebugPrivilege、SeImpersonatePrivilege、SeLabelPrivilege、SeLoadDriverPrivilege、SeRestorePrivilege、SeTakeOwnershipPrivilege 和 SeTcbPrivilege。

这些特权详见 7.6.2 节。

如果存在上述一个或多个组或特权，Lsass 会为该用户创建一个受限令牌（也叫作筛选后的管理令牌），并为两者创建一个登录会话。标准用户令牌会被附加到 Winlogon 启动的一个或多个初始进程上（默认为 Userinit.exe）。

![](images/page_540_image_26.webp)

注意 如果 UAC 被禁用，管理员运行所用的令牌将包含管理员组的成员身份和特权。

子进程默认会继承其创建者的令牌副本,因此用户会话中的所有进程都将使用同一个令牌。我们还可以使用 Windows 的 LogonUser 函数生成一个令牌,随后可以将该令牌传递给 Windows 的 CreateProcessAsUser 函数,借此创建进程,并让该进程运行在通过 LogonUser 函数登录的用户安全上下文中。CreateProcessWithLogonW 函数将这一切合并成为一个调用,Runas 命令正是借此用其他令牌启动进程的。

令牌的大小并不相同，这是因为不同用户账户具备不同的特权集和相关的组账户。然而所有令牌都包含了相同类型的信息。令牌中最重要的内容如图 7-13 所示。

![](images/page_541_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["令牌来源"] --> B["组1 SID"]
  C["令牌ID"] --> B
  D["身份验证ID"] --> B
  E["父令牌ID"] --> B
  F["过期时间"] --> B
  G["令牌锁"] --> B
  H["已修改ID"] --> B
  I["特权"] --> B
  J["审核策略"] --> B
  K["会话ID"] --> B
  L["主组ID"] --> B
  M["组"] --> B
  N["默认DACL"] --> O["受限制的SID 1"]
  P["受限制的SID 2"] --> Q["受限制的SID 2"]
  R["受限制的SID 1"] --> O
  S["令牌类型"] --> O
  T["模拟级别"] --> O
  U["标志"] --> O
  V["登录会话"] --> O
  W["包SID"] --> O
  X["能力"] --> Y["能力1 SID"]
  Z["LowBox信息"] --> Y
  Y --> AA["能力2 SID"]
  AB["组2 SID"] --> AC["组2 SID"]
  AD["受限制的SID 2"] --> AE["受限制的SID 2"]
  AF["能力1 SID"] --> AG["能力1 SID"]
  AH["能力2 SID"] --> AI["能力2 SID"]
```
</details>

图 7-13 令牌中最重要的内容

Windows 中的安全机制使用两个组件来确定哪些对象可以被访问，以及哪些安全操作可以被执行。一个组件由令牌的用户账户 SID 和组 SID 字段构成。SRM 会使用 SID 来判断进程或线程是否可以获得针对可保护对象，例如 NTFS 文件所请求的访问。

令牌中的组 SID 决定了该用户的账户隶属于哪些组。例如，当服务器应用程序执行客户端请求的操作时，它可能会禁用特定的组，以限制令牌中包含的凭据。这样禁用一个组，其效果近似于该组从未在令牌中存在过。（这样做会产生一个“仅拒绝”的组，详见7.4.2节中的“4.受限制的令牌”部分。被禁用的SID也会在安全访问检查过程中进行检查，详见7.4.4节中的“确定访问权”部分。）组SID也可包含一个特殊的SID，用来代表进程或线程的完整性级别。SRM会使用令牌中的另一个字段描述强制完整性策略，进而执行下文将会介绍的强制完整性检查。

在令牌中，用于判断持有该令牌的线程或进程可以做什么的第二个组件是特权数组。令牌的特权数组是一个与该令牌相关的特权的列表，例如只有当令牌关联了相关特权后，持有该令牌的进程或线程才能关闭计算机。本章下文将详细介绍特权这个概念。

令牌的默认主组字段和默认自定义访问控制列表（DACL）字段是一种安全属性，进程或线程使用令牌创建对象时，Windows 便会为该对象应用这些属性。通过将安全信息包含在令牌中，Windows 可以让进程或线程更方便地使用标准安全属性创建对象，因为进程或线程并不需要为自己所创建的每个对象请求单独的安全信息。

每个令牌的类型会区分主令牌（标识进程安全上下文的令牌）和模拟令牌[线程为了临时使用不同安全上下文（通常来自另一个用户）而使用的令牌]。模拟令牌包含模拟级别，该级别决定了令牌中哪些类型的模拟是有效的（有关模拟的详细介绍请参阅本章下文）。

令牌中还包含针对进程或线程的强制策略，这些策略定义了在处理该令牌时，MIC所要体现的行为。策略共有两种:第一种，TOKEN\_MANDATORY\_NO\_WRITE\_UP，默认启用，可在令牌上设置No-Write-Up策略，指定了进程或线程无法对完整性级别更高的对象执行写访问；第二种，TOKEN\_MANDATORY\_NEW\_PROCESS\_MIN，同样默认启用，指定了SRM在启动子进程时须检查可执行映像的完整性级别，计算父进程和该文件对象完整性级别之间的最小完整性级别，并将其作为子进程的完整性级别。

令牌标志包含的一些参数可决定某些 UAC 和 UIPI 机制的行为，例如虚拟化和用户界面访问。本章下文也将介绍这些机制。

如果已经定义了 AppLocker 规则，每个令牌还可以包含 Application Identification 服务（AppLocker 的一部分）所分配的属性。本章下文将介绍 AppLocker 以及该功能对访问令牌中相关属性的使用。

UWP 进程的令牌包含有关承载该进程的 AppContainer 的信息。首先，其中存储了包 SID，代表进程来源的 UWP 包。7.9 节将介绍该 SID 的重要性。其次，对于需要经过用户批准的操作，UWP 进程必须请求相应的能力。例如网络访问、使用设备的电话功能（如果有的话）、访问设备的摄像头等能力。每个此类能力都用一个 SID 代表，该 SID 会存储在令牌中。有关能力的详细介绍参见 7.9 节。

令牌中的其他字段主要用于提供信息。令牌来源字段包含创建该令牌的实体的简短文字描述。如果程序想知道某个令牌来自何处，可以使用令牌的来源字段区分诸如 Windows 会话管理器、网络文件服务器，或远程过程调用（RPC）服务器等不同来源。令牌标识符是一种本地唯一标识符（Locally Unique Didentifier, LUID），由 SRM 创建令牌时分配。Windows 执行体还维护了执行体 LUID，这是一种单调递增的计数器，借此可为每个令牌分配唯一的数值标识符。在系统关机之前，LUID 的唯一性可以获得保证。

令牌验证 ID 是另一类 LUID。令牌的创建者在调用 LsaLogonUser 函数时会分配令牌验证 ID。如果创建者不指定 LUID，Lsass 会从执行体 LUID 获得该 LUID。对于所有从同一个初始登录令牌延续的令牌，Lsass 会复制自己的验证 ID。程序可以通过获取令牌的验证 ID 来判断一个令牌和自己检查过的其他令牌是否源自同一个登录会话。

每当令牌的特征被修改后，执行体 LUID 会刷新修改 ID。应用程序通过检查这个修改 ID 可以了解自从上次使用这个上下文以来，是否发生过变化。

令牌还包含一个过期时间字段，应用程序可以借此实现自己的安全性，在指定的时长后拒绝一个令牌。然而 Windows 本身并不强制为令牌实施过期时间。

![](images/page_542_image_10.webp)

注意 为保证系统安全性，令牌中的字段都是不可改的（因为都位于内核内存中）。除了某些字段可通过特殊的、专门用于修改某些令牌属性的系统调用进行修改外（前提是调用方针对令牌对象具备必要的权限），令牌中诸如特权和 SID 等数据永远无法从用户模式修改。

## 实验:查看访问令牌

内核模式调试器的 dt\_TOKEN 命令可以显示内部令牌对象的格式。虽然该结构与 Windows API 安全函数返回的用户模式令牌结构有所不同，但字段都是类似的。有关令牌的更多信息请参阅 Windows SDK 文档中的介绍。

在 Windows 10 上，令牌的结构如下。

```txt
1kd> dt nt!_token
    +0x000 TokenSource      : _TOKEN_SOURCE
    +0x010 TokenId          : _LUID
```

```diff
+0x018 AuthenticationId : _LUID
+0x020 ParentTokenId : _LUID
+0x028 ExpirationTime : _LARGE_INTEGER
+0x030 TokenLock : Ptr64 _ERESOURCE
+0x038 ModifiedId : _LUID
+0x040 Privileges : _SEP_TOKEN_PRIVILEGES
+0x058 AuditPolicy : _SEP_AUDIT_POLICY
+0x078 SessionId : Uint4B
+0x07c UserAndGroupCount : Uint4B
+0x080 RestrictedSidCount : Uint4B
+0x084 VariableLength : Uint4B
+0x088 DynamicCharged : Uint4B
+0x08c DynamicAvailable : Uint4B
+0x090 DefaultOwnerIndex : Uint4B
+0x098 UserAndGroups : Ptr64 _SID_AND_ATTRIBUTES
+0x0a0 RestrictedSids : Ptr64 _SID_AND_ATTRIBUTES
+0x0a8 PrimaryGroup : Ptr64 Void
+0x0b0 DynamicPart : Ptr64 Uint4B
+0x0b8 DefaultDacl : Ptr64 _ACL
+0x0c0 TokenType : _TOKEN_TYPE
+0x0c4 ImpersonationLevel : _SECURITY_IMPERSONATION_LEVEL
+0x0c8 TokenFlags : Uint4B
+0x0cc TokenInUse : UChar
+0x0d0 IntegrityLevelIndex : Uint4B
+0x0d4 MandatoryPolicy : Uint4B
+0x0d8 LogonSession : Ptr64 _SEP_LOGON_SESSIONRéFERENCES
+0x0e0 OriginatingLogonSession : _LUID
+0x0e8 SidHash : _SID_AND_ATTRIBUTES_HASH
+0x1f8 RestrictedSidHash : _SID_AND_ATTRIBUTES_HASH
+0x308 pSecurityAttributes : Ptr64 _AUTHZBASEP_SECURITY_ATTRIBUTES_INFORMATION
+0x310 Package : Ptr64 Void
+0x318 Capabilities : Ptr64 _SID_AND_ATTRIBUTES
+0x320 CapabilityCount : Uint4B
+0x328 CapabilitiesHash : _SID_AND_ATTRIBUTES_HASH
+0x438 LowboxNumberEntry : Ptr64 _SEP_LOWBOX_NUMBER_ENTRY
+0x440 LowboxHandlesEntry : Ptr64 _SEP_LOWBOX_HANDLES_ENTRY
+0x448 pClaimAttributes : Ptr64 _AUTHZBASEP_CLAIM_ATTRIBUTES_COLLECTION
+0x450 TrustLevelSid : Ptr64 Void
+0x458 TrustLinkedToken : Ptr64 _TOKEN
+0x460 IntegrityLevelSidValue : Ptr64 Void
+0x468 TokenSidValues : Ptr64 _SEP_SID_VALUES_BLOCK
+0x470 IndexEntry : Ptr64 _SEP_LUID_TO_INDEX_MAP_ENTRY
+0x478 DiagnosticInfo : Ptr64 _SEP_TOKEN_DIAG_TRACK_ENTRY
+0x480 SessionObject : Ptr64 Void
+0x488 VariablePart : Uint8B
```

我们可以使用!token 命令查看进程的令牌。进程地址可从!process 命令的输出结果中找到，例如对于 explorer.exe 进程的输出结果如下。

```txt
lkd> !process 0 1 explorer.exe
PROCESS ffffe18304dfd780
    SessionId: 1 Cid: 23e4 Peb: 00c2a000 ParentCid: 2264
    DirBase: 2aa0f6000 ObjectTable: ffffcd82c72fcd80 HandleCount: <Data Not Accessible>
    Image: explorer.exe
    VadRoot ffffe18303655840 Vads 705 Clone 0 Private 12264. Modified 376410. Locked 18.
```

```txt
DeviceMap ffffcd82c39bc0d0
Token                          ffffcd82c72fc060
...
PROCESS ffffe1830670a080
  SessionId: 1 Cid: 27b8 Peb: 00950000 ParentCid: 035c
  DirBase: 2cba97000 ObjectTable: ffffcd82c7ccc500 HandleCount: <Data Not Accessible>
  Image: explorer.exe
  VadRoot ffffe183064e9f60 Vads 1991 Clone 0 Private 19576. Modified 87095. Locked 0.
  DeviceMap ffffcd82c39bc0d0
  Token                          ffffcd82c7cd9060
...
lkd> !token ffffcd82c72fc060
_TOKEN 0xffffcd82c72fc060
TS Session ID: 0x1
User: S-1-5-21-3537846094-3055369412-2967912182-1001
User Groups:
  00 S-1-16-8192
    Attributes - GroupIntegrity GroupIntegrityEnabled
  01 S-1-1-0
    Attributes - Mandatory Default Enabled
  02 S-1-5-114
    Attributes - DenyOnly
  03 S-1-5-21-3537846094-3055369412-2967912182-1004
    Attributes - Mandatory Default Enabled
  04 S-1-5-32-544
    Attributes - DenyOnly
  05 S-1-5-32-578
    Attributes - Mandatory Default Enabled
  06 S-1-5-32-559
    Attributes - Mandatory Default Enabled
  07 S-1-5-32-545
    Attributes - Mandatory Default Enabled
  08 S-1-5-4
    Attributes - Mandatory Default Enabled
  09 S-1-2-1
    Attributes - Mandatory Default Enabled
  10 S-1-5-11
    Attributes - Mandatory Default Enabled
  11 S-1-5-15
    Attributes - Mandatory Default Enabled
  12 S-1-11-96-3623454863-58364-18864-2661722203-1597581903-1225312835-2511459453-
1556397606-2735945305-1404291241
    Attributes - Mandatory Default Enabled
  13 S-1-5-113
    Attributes - Mandatory Default Enabled
  14 S-1-5-5-0-1745560
    Attributes - Mandatory Default Enabled LogonId
  15 S-1-2-0
    Attributes - Mandatory Default Enabled
  16 S-1-5-64-36
    Attributes - Mandatory Default Enabled
Primary Group: S-1-5-21-3537846094-3055369412-2967912182-1001
```

```snap
Privs:
  19 0x000000013 SeShutdownPrivilege                      Attributes -
  23 0x000000017 SeChangeNotifyPrivilege               Attributes - Enabled Default
  25 0x000000019 SeUndockPrivilege                          Attributes -
  33 0x000000021 SeIncreaseWorkingSetPrivilege      Attributes -
  34 0x000000022 SeTimeZonePrivilege                          Attributes -
Authentication ID:            (0,1aa448)
Impersonation Level:          Anonymous
TokenType:                    Primary
Source: User32                TokenFlags: 0x2a00 ( Token in use )
Token ID: lbe803              ParentToken ID: 1aa44b
Modified ID:                    (0, 43d9289)
RestrictedSidCount: 0       RestrictedSids: 0x000000000000000
OriginatingLogonSession: 3e7
PackageSid: (null)
CapabilityCount: 0        Capabilities: 0x000000000000000
LowboxNumberEntry: 0x000000000000000
Security Attributes:
Unable to get the offset of nt!_AUTHZBASEP_SECURITY_ATTRIBUTE.ListLink
Process Token TrustLevelSid: (null)
```

请注意 Explorer 进程没有包 SID，因为它并未运行在 AppContainer 中。

在 Windows 10 下运行 calc.exe，随后将打开 calculator.exe（已成为 UWP 应用），并查看其令牌。

```txt
lkd> !process 0 1 calculator.exe
PROCESS fff.fe18309e874c0
    SessionId: 1 Cid: 3c18 Peb: cd0182c000 ParentCid: 035c
    DirBase: 7a15e4000 ObjectTable: ffffcd82ec9a37c0 HandleCount: <Data Not Accessible>
    Image: Calculator.exe
    VadRoot ffffe1831cf197c0 Vads 181 Clone 0 Private 3800. Modified 3746. Locked 503.
    DeviceMap ffffcd82c39bc0d0
    Token                                      ffffcd82e26168f0
...

lkd> !token ffffcd82e26168f0
_TOKEN 0xffffcd82e26168f0
TS Session ID: 0x1
User: S-1-5-21-3537846094-3055369412-2967912182-1001
User Groups:
  00 S-1-16-4096
    Attributes - GroupIntegrity GroupIntegrityEnabled
  01 S-1-1-0
    Attributes - Mandatory Default Enabled
  02 S-1-5-114
    Attributes - DenyOnly
  03 S-1-5-21-3537846094-3055369412-2967912182-1004
    Attributes - Mandatory Default Enabled
  04 S-1-5-32-544
    Attributes - DenyOnly
  05 S-1-5-32-578
    Attributes - Mandatory Default Enabled
  06 S-1-5-32-559
```

```txt
Attributes - Mandatory Default Enabled
07 S-1-5-32-545
Attributes - Mandatory Default Enabled
08 S-1-5-4
Attributes - Mandatory Default Enabled
09 S-1-2-1
Attributes - Mandatory Default Enabled
10 S-1-5-11
Attributes - Mandatory Default Enabled
11 S-1-5-15
Attributes - Mandatory Default Enabled
12 S-1-11-96-3623454863-58364-18864-2661722203-1597581903-1225312835-2511459453-
1556397606-2735945305-1404291241
Attributes - Mandatory Default Enabled
13 S-1-5-113
Attributes - Mandatory Default Enabled
14 S-1-5-5-0-1745560
Attributes - Mandatory Default Enabled LogonId
15 S-1-2-0
Attributes - Mandatory Default Enabled
16 S-1-5-64-36
Attributes - Mandatory Default Enabled
Primary Group: S-1-5-21-3537846094-3055369412-2967912182-1001
Privs:
19 0x000000013 SeShutdownPrivilege Attributes -
23 0x000000017 SeChangeNotifyPrivilege Attributes - Enabled Default
25 0x000000019 SeUndockPrivilege Attributes -
33 0x000000021 SeIncreaseWorkingSetPrivilege Attributes -
34 0x000000022 SeTimeZonePrivilege Attributes -
Authentication ID: (0,1aa448)
Impersonation Level: Anonymous
TokenType: Primary
Source: User32 TokenFlags: 0x4a00 ( Token in use )
Token ID: 4ddb8c0 ParentToken ID: 1aa44b
Modified ID: (0, 4ddb8b2)
RestrictedSidCount: 0 RestrictedSids: 0x000000000000000
OriginatingLogonSession: 3e7
PackageSid: S-1-15-2-466767348-3739614953-2700836392-1801644223-4227750657-
1087833535-2488631167
CapabilityCount: 1 Capabilities: 0xffffcd82e1bfccd0
Capabilities:
00 S-1-15-3-466767348-3739614953-2700836392-1801644223-4227750657-1087833535-
2488631167
Attributes - Enabled
LowboxNumberEntry: 0xffffcd82fa2c1670
LowboxNumber: 5
Security Attributes:
Unable to get the offset of nt!_AUTHZBASEP_SECURITY_ATTRIBUTE.ListLink
Process Token TrustLevelSid: (null)
```

从上可见，计算器只需要一个能力（实际上等同于其 AppContainer SID RID，见 7.9 节）。随后可以看看 Cortana 进程（searchui.exe）的令牌需要哪些能力。

```txt
lkd> !process 0 1 searchui.exe
PROCESS ffffe1831307d080
    SessionId: 1 Cid: 29d8 Peb: fb407ec000 ParentCid: 035c
```

```txt
DeepFreeze
    DirBase: 38b635000 ObjectTable: ffffcd830059e580 HandleCount: <Data Not Accessible>
    Image: SearchUI.exe
    VadRoot ffffe1831fe89130 Vads 420 Clone 0 Private 11029. Modified 2031. Locked 0.
    DeviceMap ffffcd82c39bc0d0
    Token                                      ffffcd82d97d18f0
    ...

1kd> !token ffffcd82d97d18f0
_TOKEN 0xffffcd82d97d18f0
TS Session ID: 0x1
User: S-1-5-21-3537846094-3055369412-2967912182-1001
User Groups:
...
Primary Group: S-1-5-21-3537846094-3055369412-2967912182-1001
Privs:
   19 0x000000013 SeShutdownPrivilege                  Attributes -
   23 0x000000017 SeChangeNotifyPrivilege               Attributes - Enabled Default
   25 0x000000019 SeUndockPrivilege                 Attributes -
   33 0x000000021 SeIncreaseWorkingSetPrivilege      Attributes -
   34 0x000000022 SeTimeZonePrivilege                Attributes -
Authentication ID:          (0,1aa448)
Impersonation Level:       Anonymous
TokenType:                   Primary
Source: User32              TokenFlags: 0x4a00 ( Token in use )
Token ID: 4483430            ParentToken ID: 1aa44b
Modified ID:                (0, 4481b11)
RestrictedSidCount: 0        RestrictedSids: 0x000000000000000
OriginatingLogonSession: 3e7
PackageSid: S-1-15-2-1861897761-1695161497-2927542615-642690995-327840285-
2659745135-2630312742
CapabilityCount: 32         Capabilities: 0xffffcd82f78149b0
Capabilities:
   00 S-1-15-3-1024-1216833578-114521899-3977640588-1343180512-2505059295-473916851-
3379430393-3088591068
    Attributes - Enabled
   01 S-1-15-3-1024-3299255270-1847605585-2201808924-710406709-3613095291-873286183-
3101090833-2655911836
    Attributes - Enabled
   02 S-1-15-3-1024-34359262-2669769421-2130994847-3068338639-3284271446-2009814230-
2411358368-814686995
    Attributes - Enabled
   03 S-1-15-3-1
    Attributes - Enabled
    ...
   29 S-1-15-3-3633849274-1266774400-1199443125-2736873758
    Attributes - Enabled
   30 S-1-15-3-2569730672-1095266119-53537203-1209375796
    Attributes - Enabled
   31 S-1-15-3-2452736844-1257488215-2818397580-3305426111
    Attributes - Enabled
LowboxNumberEntry: 0xffffcd82c7539110
LowboxNumber: 2
Security Attributes:
Unable to get the offset of nt!_AUTHZBASEP_SECURITY_ATTRIBUTE.ListLink
Process Token TrustLevelSid: (null)
```

Cortana 需要 32 个能力。这其实意味着该进程的功能更丰富，需要获得用户批准并由系统验证。

我们还可以在 Process Explorer 中通过进程属性对话框的 Security 选项卡间接查看令牌的内容。该对话框会显示所查看进程的令牌中包含的组和特权信息。

## 实验:以低完整性级别启动一个程序

在为程序提权时，我们可以使用“以管理员身份运行”选项，或者由于程序主动申请，可以明确以更高完整性级别启动。然而通过使用 Sysinternals 提供的 PsExec 工具，我们可以用低完整性级别启动程序。

（1）使用下列命令即可以低完整性级别启动记事本。

```batch
c:\psexec -l notepad.exe
```

（2）尝试打开%SystemRoot%\System32 目录下的文件（例如某个 XML 文件）。注意，我们可以浏览该目录并打开其中包含的任何文件。

（3）在记事本中打开 File 菜单，并选择 Create。

（4）在窗口中输入一些文字，随后试着将其保存到%SystemRoot%\System32 目录。记事本会显示一个对话框（见图 7-14），告诉我们缺乏权限，并建议将该文件保存到 Documents 文件夹。

![](images/page_548_image_11.webp)

<details>
<summary>text_image</summary>

C:\Users\ADMIN\Documents\hello.txt
You don't have permission to save in this location.
Contact the administrator to obtain permission.

Would you like to save in the Documents folder instead?

Yes	No
</details>

图 7-14 弹出的对话框

(5) 接受记事本的建议。我们会再次看到相同的消息，每次尝试都会如此。
（6）随后试着将文件保存到用户配置文件下的 LocalLow 文件夹（本章之前的实验曾提到过这个文件夹）。

在上一个实验中，可以将文件保存到 LocalLow 文件夹，因为此时记事本运行在低完整性级别下，只有 LocalLow 文件夹同样为低完整性级别。其他所有尝试保存到的目录都暗含了中完整性级别。（可通过 AccessChk 验证这一点。）不过读取 %SystemRoot%\System32 目录，以及打开该目录中的文件，这些操作是可行的，哪怕这个目录和其中的文件都暗含了中完整性级别。

## 3. 模拟

模拟（impersonation）是 Windows 安全模型常用的一个强大功能。Windows 还将模拟用于自己的客户端/服务器编程模型。例如，服务器可针对文件、打印机、数据库等资源提供访问。需要访问资源的客户端向服务器发出请求。当服务器收到请求后，它需要确保客户端具备针对资源执行所需操作的权限。举例来说，如果远程计算机上的用户希望删除 NTFS 共享中的文件，提供该共享的服务器就必须确定该用户是否有权删除文件。对服务器来说，确定用户是否有权限最直接的做法是查询用户的账户和组 SID，并检查文件的安全属性。对程序来说这种方法非常冗繁且易出错，并且无法以透明的方式支持后续新增的安全功能。因此 Windows 为了简化服务器的工作，提供了模拟服务。

借助模拟，服务器可以告知 SRM 自己正在暂时接收发出资源访问请求的客户端的安全配置文件。随后服务器即可代表客户端访问所请求的资源，并由 SRM 进行访问验证，

但此时的验证是基于所模拟的客户端安全上下文进行的。通常来说，服务器所能访问的资源远超过客户端，并且会在模拟过程中丢失某些安全凭据。不过反过来也是有可能的:服务器会在模拟的过程中获得一些安全凭据。

服务器只在发起该模拟请求的线程内部进行模拟。线程控制的数据结构包含了一个有关模拟令牌的可选项。然而，代表线程实际安全凭据的主令牌始终可以通过进程的控制结构来访问。

Windows 通过多种机制提供了模拟能力。举例来说，如果服务器通过命名管道与客户端通信，服务器可以使用 Windows API 的 ImpersonateNamedPipeClient 函数告诉 SRM 自己希望模拟管道另一端的用户。如果服务器使用动态数据交换(Dynamic Data Exchange, DDE) 或 RPC 与客户端通信，则可以使用 DdeImpersonateClient 和 RpcImpersonateClient 发出类似的模拟请求。线程可以借助 ImpersonateSelf 函数创建模拟令牌，但该令牌只是其进程令牌的副本。随后线程即可更改自己的模拟令牌，例如禁用 SID 或特权。安全支持提供程序接口（Security Support Provider Interface, SSPI）包可以通过 ImpersonateSecurityContext 模拟自己的客户端。SSPI 可实现诸如 LAN Manager 第 2 版或 Kerberos 等网络身份验证协议。而诸如 COM 等其他接口会通过自己的 API 来提供模拟，例如 CoImpersonateClient。

当服务器线程完成自己的工作后，它会恢复到自己的主要安全上下文中。这种形式的模拟可以很方便地用于在接到客户端请求后执行指定的操作，并确保对象的访问可以正确进行审核。（例如，所生成的审核记录会显示被模拟的客户端身份，而非进行模拟的服务器进程身份。）但这种形式的模拟也有一些不足，无法在客户端的上下文中执行完整的程序。此外，除非是委派级别的模拟（下文很快会提到），且具备足够的凭据向远程计算机验证身份，或者文件或打印机共享支持空会话（空会话是指由匿名登录产生的会话），否则模拟令牌无法访问网络共享中的文件或打印机。

如果必须在客户端安全上下文中执行整个应用程序,或必须在不进行模拟的情况下访问网络资源,客户端必须登录到系统中。Windows API 的 LogonUser 函数可支持这种做法。LogonUser 可以接受账户名、密码、域或计算机名、登录类型(交互式登录、批处理登录或服务登录),以及登录提供程序这些输入参数,并返回一个主令牌。服务器线程可以将该令牌作为模拟令牌,或者服务器可以用客户端的凭据作为主令牌启动程序。从安全的角度来看,使用交互式登录通过 LogonUser 返回的令牌创建的进程,例如使用 CreateProcessAsUser API 创建的进程,看起来类似于用户交互式登录到计算机上之后启动的程序。但这种方法的不足之处在于,服务器必须获得用户的账户名和密码。如果服务器通过网络传输这些信息,那么必须将其加密,以避免嗅探网络流量的恶意用户获知这些信息。

为了防止模拟功能被滥用，Windows 不允许服务器在未征得客户端允许的情况下进行模拟。客户端进程在连接到服务器时，通过指定安全服务质量(Security Quality of Service, SQOS)即可对服务器进程能够模拟的级别加以限制。例如，在打开一个命名管道时，进程可以为 Windows 的 CreateFile 函数指定 SECURITY\_ANONYMOUS、SECURITY\_IDENTIFICATION、SECURITY\_IMPERSONATION 或 SECURITY\_DELEGATION 作为标志，这些标志也可用于前文列出的其他与模拟有关的函数。每个级别可以让服务器使用客户端的安全上下文执行不同类型的操作。

（1）SecurityAnonymous。这是限制程度最高的模拟级别，服务器无法模仿或识别客户端。

（2）SecurityIdentification。可供服务器获取客户端的标识（SID）和特权，但服务器无法模拟客户端。
(3) SecurityImpersonation。可供服务器在本地系统中标识并模拟客户端。
（4）SecurityDelegation。这是最自由的模拟级别，可供服务器在本地和远程系统模拟客户端。

诸如 RPC 等其他接口使用了具备类似含义的其他常量（如 RPC\_C\_IMP\_LEVEL\_IMPERSONATE）。

如果客户端未设置模拟级别，Windows 会默认选择 SecurityImpersonation 级别。CreateFile 函数也可接受 SECURITY\_EFFECTIVE\_ONLY 和 SECURITY\_CONTEXT\_TRACKING 作为与模拟设置相关的修饰符。

（1）SECURITY\_EFFECTIVE\_ONLY。当服务器进行模拟时，该修饰符可防止服务器启用或禁用客户端的特权或组。
(2) SECURITY\_CONTEXT\_TRACKING。指定了客户端对自己安全上下文进行的任何改动都将反映给模拟自己的服务器。如果未指定该选项，服务器将采用进行模拟时的客户端上下文，不接受有关上下文的任何后续更改。只有当客户端和服务器进程位于同一个系统时，该选项才能生效。

低完整性级别进程可能通过创建用户界面来捕获用户凭据，随后即可使用 LogonUser 获取用户令牌。为防止这种情况，对于进行模拟的场景会应用一条特殊的完整性策略:线程无法模拟完整性级别高于自己的令牌。例如，低完整性应用程序无法假冒需要管理员凭据的对话框，随后试图以更高特权级别启动其他进程。针对所模拟的访问令牌，适用的完整性机制策略为:LsaLogonUser 所返回的访问令牌，其完整性级别绝不能高于调用方进程的完整性级别。

## 4. 受限制的令牌

受限制的令牌是通过 CreateRestrictedToken 函数，基于主要或模拟令牌创建而来的。受限制的令牌是其来源令牌的副本，但可能进行了如下修改。

（1）令牌中的特权数组内，一些特权可能会被移除。
(2) 令牌中的 SID 可标记为 “仅拒绝”。如果有任何资源被相匹配的 “拒绝访问” ACE 拒绝，那么 “仅拒绝” 的 SID 会移除对这些资源的访问。否则会被允许访问的 ACE 所覆盖，这个 ACE 适用于包含之前所用到的安全描述符中的 SID 所对应的组。
(3) 令牌中的 SID 可标记为 “受限制的”, 这些 SID 需要再次进行访问检查, 但此次检查仅处理令牌中受限制的 SID。第一次和第二次检查的结果必须全部通过才能允许访问资源, 否则将完全无法访问对象。

当应用程序需要在较低安全级别上模拟客户端（例如运行不可信的代码）时，保险起见，受限制的令牌将比较有用。例如，受限制的令牌可移除关闭系统的特权，借此防止使用受限制的令牌执行的代码重新启动系统。

## 5. 筛选的管理员令牌

正如前所述，UAC 也会使用受限制的令牌创建筛选的管理员令牌，这种令牌会被所有用户应用程序所继承。筛选的管理员令牌具有如下特征。

（1）其完整性级别被设置为“中”。

(2) 之前提到的管理员和管理员类的 SID 会被标记为 “仅拒绝”，这样即可在将组移除时避免出现安全漏洞。举例来说，如果某个文件的访问控制列表（ACL）拒绝 Administrators 组的所有访问，但允许用户所属的其他组进行某些类型的访问，那么如果只是把 Administrators 组从令牌中移除，该用户依然可以访问，这样会导致用户的标准用户标识反而能够获得比该用户的管理员标识更多的访问权。

（3）除下列特权，其他所有特权会被移除:Change Notify、Shutdown、Undock、Increase Working Set 及 Time Zone。

## 实验:查看筛选的管理员令牌

在启用 UAC 的计算机上，我们可以用资源管理器通过下列方式，以标准用户令牌或管理员令牌启动进程。

(1) 使用隶属于 Administrators 组的成员登录计算机。
(2) 打开 Start 菜单, 输入 Command, 右击随后出现的 Command Prompt 选项, 选择 Run as Administrator, 借此以提权方式打开命令提示符。
(3) 运行一个 cmd.exe 的新实例，但这次是正常启动（即不需要提权）。
(4) 以提权方式启动 Process Explorer, 打开两个命令提示符进程的属性窗口, 选择 Security 选项卡。请留意标准用户令牌包含一个仅拒绝的 SID 并且强制标签为 “中”, 其中仅包含少量特权。图 7-15 所示的 Properties 窗口来自使用管理员令牌运行的命令提示符窗口, 左侧窗口则使用了筛选后的管理员令牌。

![](images/page_551_image_11.webp)

图 7-15 Properties 窗口中的 Security 选项卡

## 7.4.3 虚拟服务账户

为了进一步增强 Windows 服务的安全隔离程度和访问控制能力，同时不增加管理负担，Windows 提供了一种名为虚拟服务账户（或简称为虚拟账户）的特殊类型账户。（有关 Windows 服务的详情请参阅卷 2 第 9 章。）如果不使用该机制，Windows 服务只能在为 Windows 内置服务定义的账户（如 Local Service 或 Network Service）或普通域账户下运行。诸如 Local Service 这样的账户被很多现有服务共用，只能提供有限粒度的特权和访问控制，此外这些账户无法跨域管理。出于安全方面的考虑，域账户需要定期更改密码，而在更改密码的过程中，服务的可用性可能会受到影响。另外为了实现最佳程度的隔离，每个服务都应该用自己的账户运行，但如果使用普通账户，会增加管理方面的负担。

通过使用虚拟服务账户，每个服务都可以用自己的账户运行，并有自己的安全 ID。这种账户的名称始终为 “NT SERVICE\”，后跟该服务的内部名称。与其他账户类似，虚拟服务账户可以出现在访问控制列表中，并可通过组策略为其关联相应的特权。不过此类账户无法通过常规的账户管理工具创建或删除，也无法借助这些工具将账户分配到组。

Windows 会自动为虚拟服务账户设置密码并定期更改。与 Local System 和其他服务账户类似，虚拟服务账户也有密码，但系统管理员并不知道具体的密码是什么。

## 实验:使用虚拟服务账户

我们可以使用服务控制（sc.exe）工具创建使用虚拟服务账户运行的服务，为此请执行如下操作。

（1）使用管理员身份打开命令提示符窗口，在 Sc.exe 命令行下输入 create 命令即可创建服务，以及运行该服务所用的虚拟服务账户。下列例子使用了来自 Windows 2003 资源包的 srvany 服务。

```batch
C:\Windows\system32>sc create srvany obj= "NT SERVICE\srvany" binPath=
"c:\temp\srvany.exe"
[SC] CreateService SUCCESS
```

(2) 上述命令会（在注册表和服务控制管理器的内部列表中）创建服务以及虚拟服务账户。随后运行“服务”MMC管理控制单元（Services.msc），选中这个新建的服务，如图7-16所示，然后打开其属性对话框。

![](images/page_552_image_10.webp)

<details>
<summary>text_image</summary>

Services (Local)
srvany Name Description Status Startup Type Log On As
Start the service Shell Hardware Detection Provides notificat... Running Automatic Local System
Skype Updater Enables the detec... Automatic Local System
Smart Card Manages access t... Disabled Local Service
Smart Card Device Enumeration Service Creates software ... Manual (Trigger St... Local System
Smart Card Removal Policy Allows the syste... Manual Local System
SNMP Trap Receives trap mes... Manual Local System
Software Protection Enables the down... Automatic (Delay... Network Service
Spot Verifier Verifies potential f... Manual (Trigger St... Local System
SQL Server VSS Writer Provides the inter... Running Automatic Local System
SSDP Discovery Discovers network... Running Manual Local System
SSH Server Broker Part of Microsoft ... Running Manual Local System
SSH Server Proxy Part of Microsoft ... Running Manual Local System
State Repository Service Provides required... Running Manual Local System
Still Image Acquisition Events Launches applica... Manual Local System
Storage Service Provides enabling... Running Manual (Trigger St... Local System
Storage Tiers Management Optimizes the pla... Manual Local System
Superfetch Maintains and im... Running Automatic Local System
Synaptics FP WBF Policy Service Synaptics FP WBF... Running Automatic Local System
Sync Host_Iad545 This service sync... Running Automatic (Delay... Local System
Extended / Standard /
</details>

图 7-16 选中新建的服务

(3) 选择图 7-17 所示的 Log On 选项卡。
（4）我们可以使用服务的 Properties 对话框为现有服务创建虚拟服务账户。为此，请将 This account 字段下的账户名称改为 NT SERVICE\servicename，并清空两个密码字段的内容。不过要注意，现有服务使用虚拟服务账户时可能无法正常运行，因为该账户可能不具备访问服务所需文件或其他资源的权限。
（5）如果启动 Process Explorer 并打开使用了虚拟服务账户的服务 Properties 对话框的 Security 选项卡（见图 7-18），即可看到该虚拟服务账户的名称及其安全 ID（SID）。例如，可以打开 srvany 服务的 Properties 对话框，输入 notepad.exe 作为命令行参数（srvany 可用于将普通的可执行文件转换为服务，因此必须通过

命令行指定可执行文件)。随后单击 Start 按钮即可启动该服务。

![](images/page_553_image_7.webp)

<details>
<summary>text_image</summary>

Virtual Properties (Local Computer)
General Log On Recovery Dependencies
Log on as:
○ Local System account
Allow service to interact with desktop
● This account: NT SERVICE\srvany Browse...
Password: **********
Confirm password: **********
OK Cancel Apply
</details>

图 7-17 Log On 选项卡

![](images/page_553_image_9.webp)

<details>
<summary>text_image</summary>

SRVANY.exe 3100 Properties
Image Performance Performance Graph Disk and Network GPU Graph Services
Threads TCP/IP Security Environment Strings
User: NT SERVICE\srvany
SID: S-1-5-80-1566334193-2474929891-1101888934-1179947323-3415500574
Session: 0 Logon Session: 6800c91
Virtualized: No Protected: No
Group Flags
BUILTIN\Users Mandatory
CONSOLE LOGON Mandatory
Everyone Mandatory
LOCAL Mandatory
Mandatory Label\High Mandatory Level Integrity
NT AUTHORITY\Authenticated Users Mandatory
NT AUTHORITY\LogonSessionId_0_109055120 Mandatory
NT AUTHORITY\SERVICE Mandatory
NT AUTHORITY\This Organization Mandatory
NT SERVICE\ALL SERVICES Mandatory
Group SID: n/a
Privilege Flags
SeChangeNotifyPrivilege Default Enabled
SeCreateGlobalPrivilege Default Enabled
SelmpersonatePrivilege Default Enabled
SelIncreaseWorkingSetPrivilege Disabled
SeShutdownPrivilege Disabled
SeTimeZonePrivilege Disabled
Permissions
OK Cancel
</details>

图 7-18 Security 选项卡

(6) 虚拟服务账户可以出现在服务需要访问的任何对象（例如文件）的访问控制项中。如果在文件的 Properties 对话框中选择 Security 选项卡，然后为虚拟服务账户创建 ACL，随后会发现输入的账户名称（例如 NT SERVICE\srvany）被“检查名称”功能改成了服务本身的名称（srvany），如图 7-19 所示，并且在访问控制列表中，也会使用这种简短形式的名称。

![](images/page_554_image_3.webp)

<details>
<summary>text_image</summary>

Permissions for PE Explorer
Security
Object name: G:\Dev\PEExplorer
Group or user names:
Authenticated Users
SYSTEM
Administrators (ZODIAC\Administrators)
Users (ZODIAC\Users)
Add...
Remove
Permissions for srvany
Allow
Deny
Full control
Modify
Read & execute
List folder contents
Read
OK
Cancel
Apply
</details>

图 7-19 输入的账户名称（例如 NT SERVICE\srvany）

被 “检查名称” 功能改成了服务本身的名称（srvany）

(7) 虚拟服务账户可通过组策略分配权限（或用户权限）。在本例中，srvany 服务的虚拟服务账户就获得了创建页面文件的权限（可使用本地安全策略编辑器 secpol.msc 设置），如图 7-20 所示。

![](images/page_554_image_7.webp)

<details>
<summary>text_image</summary>

Create a pagefile Properties
Local Security Setting  Explain
Create a pagefile
Administrators
NT SERVICE\srvany
Add User or Group...  Remove
OK  Cancel  Apply
</details>

图 7-20 虚拟服务账户可通过组策略分配权限（或用户权限）

(8) 我们无法在诸如 lusrmgr.msc 这样的用户管理工具中看到虚拟服务账户，因为这些账户并未存储在注册表的 SAM 配置单元内。然而，如果使用内置 System 账户的上下文查看注册表（方法见前文），就可以在注册表 HKLM\SecurityPolicySecrets 键下找到这些账户的踪迹，如图 7-21 所示。

```batch
C:\>psexec -s -i -d regedit.exe
```

![](images/page_555_image_4.webp)

<details>
<summary>text_image</summary>

Registry Editor
File Edit View Favorites Help
PolDnTrN
PolEKList
PolOldSyskey
PolPrDmN
PolPrDmS
PolRevision
SecDesc
Secrets
_SC_srvany
CupdTime
CurrVal
OldVal
OupdTime
SecDesc
DefaultPassword
DPAPI_SYSTEM
NL$KM
SecurityInstallationProv
Recovery
RXACT
Name	Type	Data
 defaults(Default) REG_DWORD (invalid DWORD (32-bit) value)
< < >< > Computer\HKEY_LOCAL_MACHINE\SECURITY\Policy\Secrets\_SC_srvany
</details>

图 7-21 在注册表 HKLM\SecurityPolicySecrets 键下找到这些账户的踪迹

## 7.4.4 安全描述符和访问控制

令牌标识了用户的凭据，但只是对象安全性等式中的一部分。该等式的另一部分是每个对象所关联的安全信息，这些信息决定了谁能针对对象执行哪些操作。这种信息的数据结构叫作安全描述符。安全描述符包含下列属性。

（1）版本号。代表用于创建该描述符的 SRM 安全模型的版本。
（2）标志。可选的修饰符，定义了描述符的行为或特征。表 7-5 列出了这些标志（更多标志请参阅 Windows SDK）。

表 7-5 安全描述符标志

| 标志 | 含义 |
| --- | --- |
| SE_OWNER_DEFAULTED | 代表具备默认所有者安全标识符(SID)的安全描述符。使用这个标志位即可找到所有具备默认所有者权限集的对象 |
| SE_GROUP_DEFAULTED | 代表具备默认组SID的安全描述符。使用这个标志位可以找到所有具备默认组权限集的对象 |
| SE_DACL_PRESENT | 代表具备DACL的安全描述符。如果未设置该标志,或虽然已经设置但DACL为NULL,该安全描述符将允许所有人获得完整访问 |
| SE_DACL_DEFAULTED | 代表具备默认DACL的安全描述符。举例来说,如果对象的创建者未指定DACL,该对象即可从创建者的访问令牌获得默认DACL。在访问控制项(ACE)的继承方面,该标志会影响系统对DACL的处理方式。如果未设置SE_DACL_PRESENT标志,系统会忽略这个标志 |
| SE_SACL_PRESENT | 代表具备系统访问控制列表(SACL)的安全描述符 |
| SE_SACL_DEFAULTED | 代表具备默认SACL的安全描述符。举例来说,如果对象的创建者未指定SACL,该对象即可从创建者的访问令牌获得默认SACL。在ACE的继承方面,该标志会影响系统对SACL的处理方式。如果未设置SE_SACL_PRESENT标志,系统会忽略这个标志 |
| SE_DACL_UNTRUSTED | 代表该安全描述符的DACL所指向的ACL由不可信来源提供。如果设置该标志并遇到复合ACE,系统会将ACE中的服务器SID替换为已知有效SID |
| SE_SERVER_SECURITY | 代表该安全描述符所保护对象的提供方需要根据输入的ACL请求一个服务器ACL,并且不考虑其来源(显式或默认)。为此会把所有GRANT ACE替换为复合ACE并为当前服务器提供访问许可。该标志仅在主题正在模拟时才有意义 |
| SE_DACL_AUTO_INHERIT_REQ | 代表该安全描述符所保护对象的提供方需要自动将DACL传播到现有子对象。如果提供方支持自动继承,DACL将传播至任何现有子对象,同时会在父对象和子对象的安全描述符中设置SE_DACL_AUTO_INHERITED标志位 |
| SE_SACL_AUTO_INHERIT_REQ | 代表该安全描述符所保护对象的提供方需要自动将SACL传播到现有子对象。如果提供方支持自动继承,SACL将传播至任何现有子对象,同时会在父对象和子对象的安全描述符中设置SE_SACL_AUTO_INHERITED标志位 |
| SE_DACL_AUTO_INHERITED | 代表安全描述符的DACL已配置为可支持将可继承的ACE自动传播至现有子对象。在为对象及其现有子对象执行自动继承算法时,系统会设置该标志位 |
| SE_SACL_AUTO_INHERITED | 代表安全描述符的SACL已配置为可支持将可继承的ACE自动传播至现有子对象。在为对象及其现有子对象执行自动继承算法时,系统会设置该标志位 |
| SE_DACL_PROTECTED | 可防止安全描述符的DACL被可继承的ACE修改 |
| SE_SACL_PROTECTED | 可防止安全描述符的SACL被可继承的ACE修改 |
| SE_RM_CONTROL_VALID | 代表安全描述符中的资源控制管理器位有效。资源控制管理器位是一种8位的安全描述符结构,其中包含了资源管理器访问该结构时所用的信息 |
| SE_SELF_RELATIVE | 代表使用自相对(self-relative)格式的安全描述符,这种格式会将所有安全信息放在连续的内存块中。如果未设置该标志,安全描述符将使用绝对格式 |

(3) 所有者 SID。代表所有者的 SID。
（4）组 SID。该对象的主组 SID（仅供 POSIX 子系统使用，由于 POSIX 已不受支持，因此不再使用）。
(5) 自定义访问控制列表 (DACL)。决定了谁能以何种方式访问该对象。
（6）系统访问控制列表（System Access Control List，SACL）。决定了要将哪个用户的哪些操作记录到安全审核日志，以及对象的显式完整性级别。

安全描述符（Security Descriptor，SD）可以通过多种函数以编程的方式获取，例如GetSecurityInfo、GetKernelObjectSecurity、GetFileSecurity、GetNamedSecurityInfo等复杂的函数。获取后即可操作安全描述符并调用相应的Set函数更改安全描述符。此外，还可以借助安全描述符定义语言（Security Descriptor Definition Language，SSDL）使用字符串构造安全描述符，进而可以使用更紧凑的字符串代表安全描述符。这种字符串可通过调用ConvertStringSecurityDescriptorToSecurityDescriptor转换为真正的安全描述符。你可能想到了，还有对应的逆向转换函数（ConvertSecurityDescriptorToStringSecurityDescriptor）。有关SDDL的详细介绍请参阅Windows SDK文档。

访问控制列表（Access Control List，ACL）由一个头部以及零个或多个访问控制项（Access Control Entry，ACE）结构构成。ACL有两类:DACL和SACL。在DACL中，每个ACE包含一个SID和一个访问掩码（以及一组标志，下文将会介绍），通常可用于决定允许或禁止 SID 持有者获得的访问权（读取、写入、删除等）。DACL 中可以出现 9 种类型的 ACE:允许的访问、拒绝的访问、允许的对象、拒绝的对象、允许的回调、拒绝的回调、允许的对象回调、拒绝的对象回调，以及条件声明（conditional claim）。正如你所想的，“允许的访问” ACE 将为用户提供访问权，而“拒绝的访问” ACE 将拒绝用户获得访问掩码中指定的访问权。回调 ACE 主要被使用 AuthZ API（见 7.5 节）的应用程序使用，借此在执行涉及该 ACE 的访问检查时，即可注册一个可供 AuthZ 调用的回调。

“允许的对象”和“允许的访问”，以及“拒绝的对象”和“拒绝的访问”，它们之间的区别在于对象类型只用在 Active Directory 中。这些类型的 ACE 有一个全局唯一标识符（GUID）字段，代表该 ACE 仅适用于（具备 GUID 标识符的）特定对象或子对象。（GUID 是一种可保证全球唯一的 128 位标识符。）此外，可通过另一个可选的 GUID 代表当在该 ACE 所适用的 Actice Directory 容器中创建子对象时，哪个类型的子对象会继承该 ACE。条件声明 ACE 存储在一种\*-callback 类型的 ACE 结构中，详细介绍参见 7.5 节。

每个 ACE 所赋予的权限累加在一起就组成了该 ACL 最终可授予的访问权。如果安全描述符中不存在 DACL（null DACL），每个人都将针对对象获得完整访问权。如果 DACL 为空（即零个 ACE），任何用户都无法获得对象访问权。

DACL 中使用的 ACE 还通过一组标识控制并指定了与 ACE 继承有关的特征。一些对象命名空间可能包含多个容器和对象，容器可以包含其他容器对象和叶对象，这些均为所在容器的子对象。例如文件系统命名空间中的目录和注册表命名空间中的注册表键都是这样的容器。ACE 中的某些标志控制了该 ACE 会如何传播至 ACE 所关联容器的子对象。表 7-6 节选自 Windows SDK 文档，列出了 ACE 标志的继承规则。

表 7-6 ACE 标志的继承规则

| 标志 | 继承规则 |
| --- | --- |
| CONTAINER_INHERIT_ACE | 容器的子对象(例如目录)可继承此 ACE 作为有效 ACE。继承的 ACE 也可以进一步继承,除非设置了 NO_PROPAGATE_INHERIT_ACE 标志位 |
| INHERIT_ONLY_ACE | 该标志代表这是一个无法控制对象访问,仅仅用于继承的 ACE。如果未设置该标志,该 ACE 将控制对所附加对象的访问权 |
| INHERITED_ACE | 该标志代表这个 ACE 是继承而来的。系统在将可继承 ACE 传播给子对象时,会设置该标志位 |
| NO_PROPAGATE_INHERIT_ACE | 如果该 ACE 被子对象继承,系统会在所继承的 ACE 中清除 OBJECT_INHERIT_ACE 和 CONTAINER_INHERIT_ACE 标志。该操作可以防止这个 ACE 继续被后代对象继承 |
| OBJECT_INHERIT_ACE | 非容器子对象可继承此 ACE 作为有效 ACE。对于容器子对象,该 ACE 可作为“仅继承”的 ACE 来继承,除非设置了 NO_PROPAGATE_INHERIT_ACE 标志位 |

SACL 包含两类 ACE:系统审核 ACE 和系统审核对象 ACE。这些 ACE 决定了用户或组针对对象执行的哪些操作需要进行审核。审核信息会存储在系统审核日志中。成功和失败的操作企图均可被审核。与 DACL 中和对象有关的 ACE 类似，系统审核对象 ACE 指定的 GUID 代表该 ACE 所适用的对象或子对象类型，此外可通过可选 GUID 控制该 ACE 向特定子对象类型的传播。如果 SACL 为 null，将不对对象进行审核。（安全审核详见本章下文。）适用于 DACL ACE 的继承标志同样适用于系统审核以及系统审核对象 ACE。

图 7-22 简化描述了一个文件对象及其 DACL。可以看到，第一个 ACE 可以允许 USER1 读取该文件，第二个 ACE 拒绝了 TEAM1 组写访问该文件。第三个 ACE 为所有其他用户

(Everyone) 提供了执行访问权。

![](images/page_558_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["文件对象"] --> B["安全描述符"]
  B --> C["允许 USER 1\n读取数据"]
  C --> D["拒绝 TEAM 1\n写入数据"]
  D --> E["允许 Everyone\n执行文件"]
  
  subgraph ACE ["ACE"]
    direction TB
    F["DACL"]
  end
```
</details>

图 7-22 自定义访问控制列表（DACL）

## 实验:查看安全描述符

大部分执行体子系统依赖对象管理器的默认安全功能来管理自己对象的安全描述符。对象管理器的默认安全功能使用安全描述符指针来存储此类对象的安全描述符。例如，进程管理器使用了默认安全设置，因此对象管理器可以分别在进程对象和线程对象的头部存储进程和线程的安全描述符。事件、互斥体和信号量的安全描述符指针也存储了相应的安全描述符。在按照下文介绍的方法确定对象头部后，即可使用实时内核调试的方式查看这些对象的安全描述符。（注意，Process Explorer 和 AccessChk 也可以显示进程的安全描述符。）

（1）启动本地内核模式调试器。
(2) 输入!process 0 0 explorer.exe 获得有关 Explorer 的进程信息。

```txt
1kd> !process 0 0 explorer.exe
PROCESS ffffe18304dfd780
    SessionId: 1 Cid: 23e4     Peb: 00c2a000   ParentCid: 2264
    DirBase: 2aa0f6000  ObjectTable: ffffcd82c72fcd80  HandleCount:
<Data Not Accessible>
    Image: explorer.exe

PROCESS ffffe1830670a080
    SessionId: 1 Cid: 27b8     Peb: 00950000   ParentCid: 035c
    DirBase: 2cba97000 ObjectTable: ffffcd82c7ccc500  HandleCount:
<Data Not Accessible>
    Image: explorer.exe
```

（3）如果列出了多个 Explorer 实例，请任选一个。（具体哪个无所谓。）输入!object，并使用上一条命令输出的 EPROCESS 地址作为参数，即可显示对象的数据结构。

```txt
1kd> !object ffffe18304dfd780
Object: ffffe18304dfd780  Type: (ffffe182f7496690) Process
    ObjectHeader: ffffe18304dfd750 (new version)
    HandleCount: 15  PointerCount: 504639
```

(4) 输入 dt\_OBJECT\_HEADER 以及上一条命令输出的对象头字段的地址, 随后即可看到对象头数据结构, 包括安全描述符指针值。

```txt
lkd> dt nt!_object_header ffffe18304dfd750
+0x000 PointerCount : 0n504448
+0x008 HandleCount : 0n15
+0x008 NextToFree : 0x00000000'0000000f Void
+0x010 Lock : _EX_PUSH_LOCK
+0x018 TypeIndex : 0xe5 ''
```

```txt
+0x019 TraceFlags          : 0 ''
+0x019 DbgRefTrace         : 0y0
+0x019 DbgTracePermanent : 0y0
+0x01a InfoMask           : 0x88 ''
+0x01b Flags               : 0 ''
+0x01b NewObject            : 0y0
+0x01b KernelObject       : 0y0
+0x01b KernelOnlyAccess   : 0y0
+0x01b ExclusiveObject    : 0y0
+0x01b PermanentObject   : 0y0
+0x01b DefaultSecurityQuota : 0y0
+0x01b SingleHandleEntry : 0y0
+0x01b DeletedInline     : 0y0
+0x01c Reserved             : 0x30003100
+0x020 ObjectCreateInfo   : 0xfffffe183'09e84ac0 _OBJECT_CREATE_INFORMATION
+0x020 QuotaBlockCharged : 0xfffffe183'09e84ac0 Void
+0x028 SecurityDescriptor : 0xfffffcd82'cd0e97ed Void
+0x030 Body                : _QUAD
```

(5) 最后, 可以使用调试器的!sd 命令转储安全描述符。对象头部的安全描述符指针使用最低的几个位作为标志, 因此在跟踪这些指针前必须将其归零。32 位系统中有 3 个标志位, 因此可以向下面的例子那样对对象头结构显示的安全描述符地址使用 “&-8”; 64 位系统有 4 个这样的标志位, 因此需要使用 “&-10”。

```txt
lkd> !sd 0xffffcd82'cd0e97ed & -10
->Revision: 0x1
->Sbz1    : 0x0
->Control : 0x8814
        SE_DACL_PRESENT
        SE_SACL_PRESENT
        SE_SACL_AUTO_INHERITED
        SE_SELF_RELATIVE
->Owner   : S-1-5-21-3537846094-3055369412-2967912182-1001
->Group   : S-1-5-21-3537846094-3055369412-2967912182-1001
->Dacl  :
->Dacl   : ->AclRevision: 0x2
->Dacl   : ->Sbz1      : 0x0
->Dacl   : ->AclSize    : 0x5c
->Dacl   : ->AceCount    : 0x3
->Dacl   : ->Sbz2      : 0x0
->Dacl   : ->Ace[0]: ->AceType: ACCESS_ALLOWED_ACE_TYPE
->Dacl   : ->Ace[0]: ->AceFlags: 0x0
->Dacl   : ->Ace[0]: ->AceSize: 0x24
->Dacl   : ->Ace[0]: ->Mask : 0x001fffff
->Dacl   : ->Ace[0]: ->SID: S-1-5-21-3537846094-3055369412-2967912182-1001

->Dacl   : ->Ace[1]: ->AceType: ACCESS_ALLOWED_ACE_TYPE
->Dacl   : ->Ace[1]: ->AceFlags: 0x0
->Dacl   : ->Ace[1]: ->AceSize: 0x14
->Dacl   : ->Ace[1]: ->Mask : 0x001fffff
->Dacl   : ->Ace[1]: ->SID: S-1-5-18

->Dacl   : ->Ace[2]: ->AceType: ACCESS_ALLOWED_ACE_TYPE
->Dacl   : ->Ace[2]: ->AceFlags: 0x0
->Dacl   : ->Ace[2]: ->AceSize: 0x1c
```

```txt
->Dacl      : ->Ace[2]: ->Mask : 0x00121411
->Dacl      : ->Ace[2]: ->SID: S-1-5-5-0-1745560

->Sacl      :
->Sacl      : ->AclRevision: 0x2
->Sacl      : ->Sbz1          : 0x0
->Sacl      : ->AclSize    : 0x1c
->Sacl      : ->AceCount   : 0x1
->Sacl      : ->Sbz2          : 0x0
->Sacl      : ->Ace[0]: ->AceType: SYSTEM_MANDATORY_LABEL_ACE_TYPE
->Sacl      : ->Ace[0]: ->AceFlags: 0x0
->Sacl      : ->Ace[0]: ->AceSize: 0x14
->Sacl      : ->Ace[0]: ->Mask : 0x00000003
->Sacl      : ->Ace[0]: ->SID: S-1-16-8192
```

上述安全描述符包含 3 个允许访问的 ACE:一个针对当前用户（S-1-5-21-3537846094-3055369412-2967912182-1001），一个针对 System 账户（S-1-5-18），最后一个针对 Logon SID（S-1-5-5-0-1745560）。系统访问控制列表只包含一项（S-1-16-8192），将该进程标记为“中”完整性级别。

## 1. ACL 的分配

为了确定要给新对象分配哪个 DACL，安全系统会使用下列 4 条分配规则中第一条可适用的规则。

（1）如果在创建对象时，调用方明确提供了安全描述符，安全系统会将其应用给新建的对象。如果对象有名称，并且位于容器对象中（例如对象管理器命名空间\BaseNamedObjects目录下的一个命名事件对象），系统会将任何可继承的 ACE（可能从对象容器传播来的 ACE）合并到 DACL 中，除非安全描述符设置了用于阻止继承的 SE\_DACL\_PROTECTED 标志。
（2）如果调用方未提供安全描述符，并且对象有名称，安全系统会检查新对象所在容器的安全描述符。一些对象目录的 ACE 可能标记为可继承，意味着也可应用给对象目录中新建的对象。如果存在任何可继承的 ACE，安全系统会利用它们构建 ACL，并附加给新对象。（单独的标志可用于指定只允许容器对象本身，而非该容器内的对象继承的 ACE。）
（3）如果未指定安全描述符，并且对象没有继承任何 ACE，安全系统会从调用方的访问令牌获取默认 DACL 并应用给新对象。Windows 的很多子系统具备硬编码的 DAC，可在创建时分配给对象（例如服务、LSA 和 SAM 对象）。
（4）如果未指定安全描述符，无继承的 ACE，并且没有默认 DACL，系统会创建不带 DACL 的对象，这样所有人（所有用户和组）都将可以完整访问该对象。如果将第三条规则考虑为令牌包含了 null 的默认 DACL，那么这条规则与第三条规则相同。

系统在为新对象分配 SACL 时采取的规则与 DACL 的分配规则类似，但有一些例外:继承而来的系统审核 ACE 不会传播给安全描述符设置了 SE\_SACL\_PROTECTED 标志的对象（与适用于 DACL 的 SE\_DACL\_PROTECTED 标志类似）；如果没有指定安全审核 ACE 并且没有继承的 SACL，系统将不为对象应用 SACL。该行为与应用默认 DACL 的做法有所不同，因为令牌并不包含默认 SACL。

在将包含可继承 ACE 的新安全描述符应用给容器时，系统会将可继承 ACE 自动传播至子对象的安全描述符。（请注意，如果启用 SE\_DACL\_PROTECTED 标志，安全描述符的 DACL 将不接受继承的 DACL ACE；如果描述符设置了 SE\_SACL\_PROTECTED 标志，其 SACL 将不继承 SACL ACE。）可继承 ACE 合并到现有子对象的安全描述符中的顺序为:任何显式应用于 ACL 的 ACE 都将优先于对象继承的 ACE。在传播可继承的 ACE 时，系统使用了如下规则。

(1) 如果无 DACL 的子对象继承了 ACE, 子对象将获得一个仅包含所继承 ACE 的 DACL。
（2）如果带有空 DACL 的子对象继承了 ACE，子对象将获得一个仅包含所继承 ACE 的 DACL。
(3) 仅针对 Active Directory 对象: 如果父对象中可继承的 ACE 被移除, 自动继承功能将移除子对象继承的该 ACE。
（4）仅针对 Active Directory 对象:如果自动继承导致子对象 DACL 中所有 ACE 被移除，子对象将有空 DACL，而非没有 DACL。

随后将会介绍，ACL 中 ACE 的处理顺序是 Windows 安全模型中一个非常重要的要素。

![](images/page_561_image_9.webp)

注意 继承能力通常并非对象存储（如文件系统、注册表、Active Directory）直接支持的。支持继承的 Windows API，包括 SetEntriesInAcl，是通过调用安全继承支持 DLL（%SystemRoot%\System32\Ntmarta.dll）中知道如何遍历这些对象存储的相关函数做到的。

## 2. 可信 ACE

即将介绍的受保护进程以及受保护进程轻型（PPL，详见第3章）需要让进程能够将对象设置为只允许受保护进程访问。这对某些资源的保护非常重要，例如防止KnownDlls注册表键被篡改，甚至防止被管理员权限的代码篡改。此类ACE是通过知名SID指定的，要求必须满足一定的保护级别并带有签名才能获得访问。表7-7列出了这些SID及其保护级别和保护签名方。

表 7-7 可信 SID

| SID | 保护级别 | 保护签名方 |
| --- | --- | --- |
| 1-19-512-0 | 受保护轻型 | 无 |
| 1-19-512-4096 | 受保护轻型 | Windows |
| 1-19-512-8192 | 受保护轻型 | WinTcb |
| 1-19-1024-0 | 受保护 | 无 |
| 1-19-1024-4096 | 受保护 | Windows |
| 1-19-1024-8192 | 受保护 | WinTcb |

可信 SID 是令牌对象的一部分，存在于受保护进程或 PPL 进程的令牌中。SID 数字越大，令牌的能力也就越多（注意，“受保护”的级别高于“受保护轻型”）。

## 实验:查看可信SID

在这个实验中，我们将查看受保护进程的令牌中的 SID。

首先启动本地内核模式调试器，列出 Csrss.exe 进程及其基本信息，代码如下。

```txt
lkd> !process 0 1 csrss.exe
PROCESS ffff8188e50b5780
```

```txt
SessionId: 0 Cid: 0358 Peb: b3a9f5e000 ParentCid: 02ec
DirBase: 1273a3000 ObjectTable: ffffbe0d829e2040 HandleCount:
<Data Not Accessible>
Image: csrss.exe
VadRoot ffff8188e6ccc8e0 Vads 159 Clone 0 Private 324. Modified 4470.
Locked 0.
DeviceMap ffffbe0d70c15620
Token ffffbe0d829e7060
...
PROCESS ffff8188e7a92080
SessionId: 1 Cid: 03d4 Peb: d5b0de4000 ParentCid: 03bc
DirBase: 162d93000 ObjectTable: ffffbe0d8362d7c0 HandleCount:
<Data Not Accessible>Modified 462372. Locked 0.
DeviceMap ffffbe0d70c15620
Token ffffbe0d8362d060
...
```

选择一个令牌并查看其详情。

```txt
lkd> !token ffffbe0d829e7060
_TOKEN 0xffffbe0d829e7060
TS Session ID: 0
User: S-1-5-18
...
Process Token TrustLevelSid: S-1-19-512-8192
```

可见这个PPL的签名方是WinTcb。

## 3. 确定访问权

在确定一个对象的访问权时，我们会使用两种方法:第一种是强制完整性检查，通过检查资源的完整性级别和强制策略，判断调用方的完整性级别是否足够高以访问该资源；第二种是自定义访问检查，判断特定用户账户对某个对象的访问权。

当进程试图打开一个对象时，会先进行完整性检查，随后才由内核的 SeAccessCheck 函数进行标准的 Windows DACL 检查，这是因为完整性检查执行起来速度更快，可以更快速地确定是否还需要执行完整的自定义访问检查。因为进程的访问令牌中已经包含默认的完整性策略（前文曾介绍过的 TOKEN\_MANDATORY\_NO\_WRITE\_UP 和 TOKEN\_MANDATORY\_NEW\_PROCESS\_MIN），所以只有完整性级别等于或高于对象的完整性级别，并且 DACL 允许了所需要的访问时，进程才可以打开对象并执行写访问。例如，低完整性级别的进程无法打开中完整性级别的进程并进行写访问，哪怕 DACL 允许进程执行写访问。

通过默认的完整性策略，只要对象 DACL 允许读取访问，进程就可以打开任何对象（但进程、线程和令牌对象除外）并执行读取访问。这意味着在低完整性级别下运行的进程可打开运行所用的用户账户能访问的任何文件。保护模式 Internet Explorer 使用完整性级别防止恶意软件通过修改用户账户设置感染系统，但无法禁止恶意软件读取用户文档。

前文曾经提过, 线程和令牌对象是例外情况, 因为它们的完整性策略还包含了 No-Read-Up。这意味着进程的完整性级别必须等于或高于所要打开的进程或线程的完整性级别, 并且 DACL 必须提供所需访问权, 这样才能成功打开。假设 DACL 允许所需的访问, 表 7-8 列出了不同完整性级别下运行的进程对其他进程和对象可进行的访问类型。

表 7-8 不同完整性级别下对对象和进程的访问

| 访问进程 | 被访问的对象 | 被访问的其他进程 |
| --- | --- | --- |
| 高完整性级别 | 对更高或更低完整性级别的所有对象可进行读写访问,对系统完整性级别的对象可进行读取访问 | 对更高或更低完整性级别的所有进程可进行读写访问,对系统完整性级别的进程无法进行读写访问 |
| 中完整性级别 | 对中或低完整性级别的所有对象可进行读写访问,对高或系统完整性级别的对象可进行读取访问 | 对中或低完整性级别的所有进程可进行读写访问,对高或系统完整性级别的进程无法进行读写访问 |
| 低完整性级别 | 对低完整性级别的所有对象可进行读写访问,对中或更高完整性级别的对象可进行读取访问 | 对低完整性级别的所有进程可进行读写访问,对中或更高完整性级别的进程无法进行读写访问 |

![](images/page_563_image_4.webp)

注意 本节所述的对进程进行的读取访问是指完整的读取访问，例如读取进程地址空间的内容。No-Read-U 无法防止从较低完整性级别的进程打开更高完整性级别的进程并进行有限的访问，例如 PROCESS\_QUERY\_LIMITED\_INFORMATION 即可提供有关进程的基本信息。

## 用户界面特权隔离

Windows 消息子系统通过完整性级别实现了用户界面特权隔离（User Interface Privilege Isolation, UIPI），借此，该子系统即可禁止进程向更高完整性级别的进程所拥有的窗口发送窗口消息，但下列用于提供信息的消息除外。

WM NULL
WM\_GETICON
WM\_MOVE
WM\_RENDERFORMAT
WM\_SIZE
图 WM\_DRAWCLIPBOARD
WM\_GETTEXT
WM\_CHANGECBCHAIN
WM\_GETTEXTLENGTH
WM\_THEMECHANGED
WM GETHOTKEY

完整性级别的这种运用可以防止标准用户进程向提权进程的窗口输入信息，或执行粉碎攻击（例如向其他进程发送有缺陷的信息以触发内部缓冲区溢出，进而以提权进程的特权级别执行代码）。UIPI 还可以禁止窗口挂钩（SetWindowsHookEx API）影响更高完整性级别进程的窗口，例如通过这种方式，标准用户进程就无法记录用户在管理类应用程序中通过键盘输入的文字。通过类似的方法还可以禁止日志挂钩（journal hook），借此可以防止低完整性级别进程监视高完整性级别进程的行为。

进程（仅限以中或更高完整性级别运行的进程）通过调用 ChangeWindowMessageFilterEx API，可选择允许额外的消息穿越这样的保护。该函数通常被用于为需要与 Windows 原生常用控件之外其他控件通信的自定义控件添加所需的消息。一个较老的 API——ChangeWindowMessageFilter 可以执行类似功能，但该 API 面向的是每个进程，而非每个窗口。使用 ChangeWindowMessageFilter，即可让同一个进程内部的两个自定义控件使用同一条内部窗口消息，而这也会导致控件可能发出的恶意窗口消息绕过这种保护，因为对其他自定义控件来说，这恰巧是一个“仅查询”的消息。

由于一些提供辅助功能的应用程序，例如屏幕软键盘（Osk.exe），同样会受到 UIPI 的限制（可能需要对桌面上可见的每种进程完整性级别分别运行一个辅助功能应用程序)，因此可以对这类进程启用 UI 访问。该标志可以位于映像的清单文件中，如果通过标准用户账户启动，会在略高于“中”的完整性级别（介于 0x2000 和 0x3000 之间）下运行进程；如果用管理员账户启动，则会在“高”完整性级别下运行。注意，对于第二种情况，将无法显示提权请求。如果进程需要设置该标志，其映像必须带有签名，并位于包括 %SystemRoot% 和 %ProgramFiles% 在内的一个安全位置下。

完整性检查完毕后，假设强制策略根据调用方的身份允许访问对象，此时将使用下列两个算法之一针对该对象进行自定义检查，进而确定最终的访问检查结果。

（1）确定允许对该对象进行的最大限度访问，该算法的一种形式可使用 AuthZ API（见 7.5 节）导出至用户模式，或也可以使用较老的 GetEffectiveRightsFromAcl 函数。当程序指定所需访问为 MAXIMUM\_ALLOWED 时，也需要使用该算法，而一些不支持使用所需访问参数的遗留 API 恰恰也是这样做的。

（2）确定特定的所需访问是否被允许，这可通过 Windows 的 AccessCheck 函数或 AccessCheckByType 函数实现。

第一个算法会按照如下方式检查 DACL 中的项。

（1）如果对象没有 DACL（null DACL），对象将不获得保护，安全系统允许所有访问。除非访问源自 AppContainer 进程（见 7.9.2 节），此时访问将被拒绝。
（2）如果调用方具备获取所有权的特权，安全系统会在检查 DACL 前授予 “写-所有者” 访问权。（下文很快会介绍获取所有权和写-所有者访问权。）
（3）如果调用方是对象的所有者，系统会查找 OWNER\_RIGHTS 这个 SID，随后使用该 SID 作为下一步所用的 SID。否则将授予“读-控制”和“写-DACL”访问权。
（4）对于每个访问-拒绝 ACE，如果其中包含的 SID 与调用方访问令牌中的某个 SID 相符，则会从已授予的访问掩码中移除该 ACE 的访问掩码。
（5）对于每个访问-允许 ACE，如果其中包含的 SID 与调用方访问令牌中的某个 SID 相符，除非该访问已经被拒绝，否则会将 ACE 的访问掩码加入正在计算的要授予的访问掩码中。

当 DACL 中的所有项都被检查后，计算出来的要授予的访问掩码会被返回给调用方，并会作为针对该对象可允许的最大访问程度。该掩码代表调用方在打开该对象时，能够成功请求到的所有访问类型的总和。

上述内容仅适用于该算法的内核模式形式。通过 GetEffectiveRightsFromAcl 实现的 Windows 版本的算法，其不同之处在于不执行上述的第（2）步，考虑的仅仅为单一用户或组 SID，而非访问令牌。

## 所有者权限

由于对象的所有者通常总是被授予读-控制和写-DACL 权限，借此绕过对象的安全保护，因此 Windows 通过一种特殊的方法来控制这一行为:所有者权限 SID（Owner Rights SID）。

所有者权限 SID 的出现主要出于如下两个原因。

(1) 增强操作系统对服务的加固。当服务在运行时创建了对象后, 与该对象关联的所有者 SID 为该服务运行所用的账户 (如 Local System 或 Local Service), 而非真正的

服务 SID。这意味着同一个账户运行的其他任何服务都能以所有者的身份访问该对象。所有者权限 SID 阻止了这种我们不希望产生的行为。

(2) 针对特定使用场景提供最大灵活性。举例来说, 假设一位管理员希望允许用户创建文件和文件夹, 但不允许用户修改这些对象的 ACL。(用户可能无意或恶意地将这些文件或文件夹的访问权授予不希望给予的账户。) 通过使用可继承的所有者权限 SID, 用户将无法编辑甚至查看自己所创建对象的 ACL。另一种使用场景和组关系的变化有关。假设一位员工原本位于某个机密或敏感的组中, 在属于这些组成员的时间里, 该用户创建了一些文件, 但随后因为业务此用户被从这些组中移除了。由于该员工依然是原用户, 因此可以继续访问这些敏感文件。

第二个算法可根据调用方的访问令牌来决定是否批准特定的访问请求。Windows API 中每个与可保护对象的“打开”有关的函数都可以通过一个参数来指定所需的访问掩码，而这也是安全等式的最后一部分。为确定某个调用方是否可以访问，将执行下列操作。

（1）如果对象没有 DACL（null DACL），对象将不获得保护，安全系统允许所需的访问。
（2）如果调用方具备获取所有权这个特权，并且发出了请求，安全系统将授予写-所有者访问权，随后还将检查 DACL。然而，如果写-所有者访问权是具备获取所有权特权的调用方唯一申请的访问权，安全系统会允许该访问并不再检查 DACL。
（3）如果调用方是对象的所有者，系统会查找 OWNER\_RIGHTS 这个 SID，并使用该 SID 作为后续步骤的 SID；否则将授予读-控制和写-DACL 访问权。如果调用方仅申请了这些权限，则会允许访问并不再检查 DACL。
(4) DACL 中的每个 ACE 都会从头到尾检查。如果 ACE 满足下列任一条件，就会处理这个 ACE。

该 ACE 是一个访问-拒绝 ACE，且 ACE 中的 SID 与调用方访问令牌中启用的 SID（SID 可被启用或禁用）或仅拒绝的 SID 相匹配。
该 ACE 是一个访问-允许 ACE，且 ACE 中的 SID 与调用方访问令牌中启用的非“仅拒绝”类型的 SID 相匹配。
在第二次检查受限制的 SID 过程中, ACE 中的 SID 与调用方访问令牌中的受限制 SID 相匹配。
该 ACE 未标记为 “仅继承”。

（5）如果是访问-允许 ACE，将被授予所请求的 ACE 中访问掩码对应的权限。如果请求的访问权限已被授予，则访问检查成功完成。如果是访问-拒绝 ACE，并且所请求的任何权限都位于被拒绝的权限中，则禁止访问该对象。
（6）如果已经到达 DACL 的末尾，所请求的某些访问权限依然未被授予，则访问会被拒绝。
(7) 如果所有访问权均已授予, 但调用方的访问令牌中包含至少一个受限制 SID, 系统会重新扫描 DACL 的 ACE, 寻找访问掩码与用户所请求的访问相符且 ACE 的 SID 与调用方受限 SID 相匹配的 ACE。只有所有 DACL 扫描均授予了所请求的访问权后, 用户才能获得对象的访问权。

这两个访问验证算法的行为取决于允许 ACE 和拒绝 ACE 的相对顺序。假设某对象只有两个 ACE:一个指定允许某特定用户完整访问一个对象，另一个拒绝了该用户的访问。如果允许 ACE 位于拒绝 ACE 之前，该用户将能完整访问这个对象；但如果顺序反过来，该用户将完全无法访问这个对象。

有很多 Windows 函数，例如 SetSecurityInfo 和 SetNamedSecurityInfo，都可以按照显式拒绝 ACE 先于显式允许 ACE 这样的顺序来应用 ACE。例如用于修改 NTFS 文件和注册表键权限的安全编辑器对话框就用到了这些函数。SetSecurityInfo 和 SetNamedSecurityInfo 还会针对所应用的安全描述符，应用与 ACE 有关的继承规则。

图 7-23 显示了一个体现 ACE 顺序重要性的访问验证范例。在这个例子中，尽管对象的 DACL 中有一个 ACE 允许访问，但当用户打开该文件时还是失败了。这是因为拒绝用户访问的 ACE（由于该用户隶属于 Writers 组）被先于允许用户访问的 ACE 处理所造成的。

![](images/page_566_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["访问令牌\n用户: DaveC\n组1: Administrators\n组2: Writers"] --> B{"对象"}
  B --> C["安全描述符"]
  C --> D["拒绝\nWriters读、写"]
  D --> E["允许\nDaveC读、写"]
  subgraph DACL ["DACL"]
    D
    E
  end
```
</details>

图 7-23 访问验证范例

如前所述，由于进程每次使用一个句柄时都由安全系统处理 DACL，这是一种很低效的做法，因此 SRM 只会在句柄打开时才进行访问检查，而非每次使用句柄时都检查。因此一旦进程已经成功打开了一个句柄，安全系统将无法撤销已经授予的访问权，哪怕对象的 DACL 已经发生了变化。另外需要注意的是，由于内核模式代码在访问对象时使用了指针而非句柄，因此操作系统在使用对象时并不进行访问检查。换句话说，从安全的角度来看，Windows 执行体会自己信任自己（以及自己加载的所有驱动程序）。

由于对象的所有者始终会被授予针对该对象的写-DACL 权限，这也意味着用户永远不会被禁止访问由自己所拥有的对象。如果出于一些原因导致对象具备空 DACL（不可访问），所有者依然可以使用写-DACL 打开该对象，随后通过应用新的 DACL 设置自己需要的访问权限。

## 有关GUI版安全编辑器的一个注意事项

在使用 GUI 版权限编辑器修改文件、注册表、Active Directory 对象或其他可保护对象的安全设置时，主安全对话框所展示的内容可能会让我们对对象所适用的安全设置产生误解。如果向 Everyone 组授予完全控制的权限，然后为 Administrator 拒绝了完全控制权限，那么此处显示的列表可能会让我们误以为 Everyone 组访问-允许 ACE 会位于 Administrator 的拒绝 ACE 之前，因为它们就是用这种顺序显示的。然而正如我们说过的，在为对象应用 ACL 时，这些编辑器会始终将拒绝 ACE 放在允许 ACE 之前，如图 7-24 所示。

Advanced Security Settings 窗口的 Permissions 选项卡显示了 ACE 在 DACL 中的顺序，如图 7-25 所示。然而这个窗口也可能让我们产生误解，因为复杂的 DACL 可能有各种拒绝 ACE 后面跟着针对其他访问类型的允许 ACE。

![](images/page_567_image_2.webp)

<details>
<summary>text_image</summary>

dummy.txt Properties
General Security Details Previous Versions
Object name: G:\Temp\dummy.bd
Group or user names:
Everyone
Authenticated Users
SYSTEM
Administrators (ZODIAC\Administrators)
Users (ZODIAC\Users)
To change permissions, click Edit.
Edit...
Permissions for Everyone
Allow
Deny
Full control
✓
Modify
✓
Read & execute
✓
Read
✓
Write
✓
Special permissions
For special permissions or advanced settings,
click Advanced.
Advanced
OK
Cancel
Apply
Dummy.txt Properties
General Security Details Previous Versions
Object name: G:\Temp\dummy.bd
Group or user names:
Everyone
Authenticated Users
SYSTEM
Administrators (ZODIAC\Administrators)
Users (ZODIAC\Users)
To change permissions, click Edit.
Edit...
Permissions for Administrators
Allow
Deny
Full control
✓
Modify
✓
Read & execute
✓
Read
✓
Write
✓
Special permissions
For special permissions or advanced settings,
click Advanced.
Advanced
OK
Cancel
Apply
</details>

图 7-24 有关 GUI 版安全编辑器的一个注意事项

![](images/page_567_image_4.webp)

<details>
<summary>text_image</summary>

Advanced Security Settings for Dummy.txt
Name: G:\Temp\Dummy.txt
Owner: Pavel Yosifovich (zodiacon@live.com) Change
Permissions Auditing Effective Access
For additional information, double-click a permission entry. To modify a permission entry, select the entry and click Edit (if available).
Permission entries:
Type Principal Access Inherited from
Deny Administrators (ZODIAC\Administrators) Full control None
Allow Everyone Full control None
Allow Authenticated Users Modify None
Allow SYSTEM Full control None
Allow Users (ZODIAC\Users) Read & execute None
Add Remove View
Enable inheritance
OK Cancel Apply
</details>

图 7-25 Advanced Security Settings 窗口的 Permissions 选项卡

若想确定特定用户或组对于某个对象到底有怎样的权限，（除了让该用户或组成员试着访问该对象）唯一可以确定的方式是在属性窗口中单击 Advanced 按钮，然后打开新出现的窗口的 Effective Access 选项卡（见图 7-26）。输入希望检查的用户或组的名称，随后该窗口便会显示针对该对象所具备的权限。

![](images/page_568_image_2.webp)

<details>
<summary>text_image</summary>

Name: G:\Temp\Dummy.txt
Owner: Pavel Yosifovich (zodiacon@live.com) Change
Permissions Auditing Effective Access
Effective Access allows you to view the effective permissions for a user, group, or device account. If the account is a member of a domain, you can also evaluate the impact of potential additions to the security token for the account. When you evaluate the impact of adding a group, any group that the intended group is a member of must be added separately.
User/ Group: Pavel Yosifovich (zodiacon@live.com) Select a user
View effective access
Effective access Permission Access limited by
X Full control File Permissions
X Traverse folder / execute file File Permissions
X List folder / read data File Permissions
X Read attributes File Permissions
X Read extended attributes File Permissions
X Create files / write data File Permissions
X Create folders / append data File Permissions
X Write attributes File Permissions
X Write extended attributes File Permissions
X Delete File Permissions
X Read permissions
X Change permissions
X Take ownership File Permissions
OK Cancel Apply
</details>

图 7-26 Effective Access 选项卡

## 7.4.5 动态访问控制

前文讨论的自定义访问控制机制自从初代 Windows NT 时就已存在，它在很多场景下都很有用。然而在有些场景中，它的这种架构会缺乏灵活性。例如，假设对于访问共享文件的用户，要求只有在使用工作环境中的计算机时才允许访问，如果从家用计算机访问该文件必须被拒绝。使用 ACE 是无法指定这种条件的。

Windows 8 和 Windows Server 2012 引入了动态访问控制（Dynamic Access Control, DAC）这种灵活机制，借此可通过 Active Directory 中定义的自定义属性制定出所需的规

则。DAC 并不是为了取代原有机制，而是作为对其的补充。这意味着如果要允许一个操作，必须同时获得 DAC 和传统 DACL 授予的权限。图 7-27 显示了动态访问控制机制的主要方面。

其中的声明可以是有关由域控制器发布的用户、设备（域中的计算机）或资源（常

![](images/page_568_image_9.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["用户声明"] --> B["中心访问策略"]
  C["设备声明"] --> B
  D["资源属性"] --> B
```
</details>

图 7-27 动态访问控制机制的主要方面

规属性）的任何信息。例如用户的职位，或者文件所归属的部门分类。我们可以结合任何声

明来表达想构建的规则。这些规则结合在一起就形成了中心访问策略（central access policy）。

DAC 需要通过 Active Directory 配置并通过策略推送。Kerberos 票证协议通过增强已经可以支持对用户和设备声明进行已认证的传输（这也叫作 Kerberos armoring，即 Kerberos 保护）。

## 7.5 AuthZ API

Windows 中的 AuthZ API 提供了授权功能，并实现了与安全引用监视器（SRM）类似的安全模型，但该模型完全是在用户模式下通过 %SystemRoot%\\System32\\Authz.dll 库实现的。希望保护自己私有对象（例如数据库表）的应用程序可充分利用 Windows 安全模型，而无须像使用 SRM 那样进行开销巨大的用户模式到内核模式的转换。

AuthZ API 使用了标准的安全描述符数据结构、SID 和特权。但 AuthZ 并未使用令牌来代表客户端，而是使用了 AUTHZ\_CLIENT\_CONTEXT。对于所有访问检查函数和 Windows 安全函数，AuthZ 都提供了用户模式的等价物，例如 AccessCheck 使用了 SRM 的 SeAccessCheck 函数，而 AuthzAccessCheck 就是 AccessCheck 的 AuthZ 版本。

使用 AuthZ 的应用程序还可以获得另一个好处:可以让 AuthZ 将安全检查的结果缓存起来，借此改善使用相同客户端上下文和安全描述符进行检查时的性能。Windows SDK 提供了有关 AuthZ 的完整文档。

这种在静态的受控环境中使用 SID 和安全组成员关系进行的访问检查，也叫作基于标识的访问控制（Identity-Based Access Control, IBAC），在将 DACL 放入对象的安全描述符后，该机制要求安全系统知道每个可能访问者的标识。

Windows 还支持基于声明的访问控制（Claims Based Access Control，CBAC），该机制下访问权的授予并不基于访问者的标识或组成员关系，而是取决于分配给访问者，以及存储在访问者的访问令牌中的任意属性。属性由属性提供程序，例如 AppLocker 提供。CBAC 机制提供了很多好处，例如可以为标识暂时未知的用户或者动态计算的用户属性创建 DACL。CBAC 的 ACE（也叫作条件式 ACE）存储在\*-callback ACE 结构中，其本质上是 AuthZ 专用的，会被系统的 SeAccessCheck API 所忽略。内核模式例程 SeSrpAccessCheck 并不能理解条件式 ACE，因此只有调用 AuthZ API 的应用程序可以使用 CBAC。唯一用到 CBAC 的系统组件是 AppLocker，将其用于测试路径或发行商等属性。第三方应用程序只需借助 CBAC 的 AuthZ API 即可支持 CBAC。

借助 CBAC 安全检查可以实现很多强大的管理策略，例如仅允许运行由企业 IT 部门批准的应用程序、仅允许获得批准的应用程序访问 Microsoft Outlook 的联系人或日历、仅允许位于特定大楼中特定楼层的人访问该楼层的打印机，以及仅允许全职员工访问内网网站。

属性可以被所谓的条件式 ACE 所引用，借此可检查属性是否存在，或检查一个或多个属性值。属性名称可以包含任何 Unicode 字母或数字，以及下列字符:冒号（:）、斜线（/）以及下划线（\_）。属性的值可以是 64 位整数、Unicode 字符串、字节字符串或数组。

## 条件式 ACE

SDDL 字符串的格式通过扩展已经可以支持带有条件表达式的 ACE。SDDL 字符串的新格式如下:AceType; AceFlags; Rights; ObjectGuid; InheritObjectGuid; AccountSid; (ConditionalExpression)。

条件式 ACE 的 AceType 可以是 XA(用于 SDDL\_CALLBACK\_ACCESS\_ALLOWED) 或 XD (用于 SDDL\_CALLBACK\_ACCESS\_DENIED)。需要注意: 带有条件表达式的 ACE 仅限用于声明类型的授权（尤其是 AuthZ API 和 AppLocker），对象管理器或文件系统并不能识别这种 ACE。

条件表达式可以包含表 7-9 列出的任何元素。

表 7-9 条件表达式可接受的元素

| 表达式元素 | 描述 |
| --- | --- |
| AttributeName | 测试特定属性是否为非零值 |
| exists AttributeName | 测试客户端上下文中是否存在特定属性 |
| AttributeName Operator Value | 返回指定操作的结果。条件表达式定义了下列操作符来测试属性值,所有这些均为二元操作符(而非一元),可通过 AttributeName Operator Value 的形式使用。这些操作符包括:Contains any_of、==、!=、&lt;、&lt;=、>、>= |
| ConditionalExpression \|\| ConditionalExpression | 测试指定的条件表达式是否有任何一个为 True |
| ConditionalExpression && ConditionalExpression | 测试指定的条件表达式是否均为 True |
| !(ConditionalExpression) | 对条件表达式的结果取反 |
| Member_of {SidArray} | 测试客户端上下文的 SID_AND_ATTRIBUTES 数组是否包含由 SidArray 通过逗号分隔的列表所指定的全部安全标识符(SID) |

条件式 ACE 可包含任意数量的条件。如果条件评估最终结果为 False，该 ACE 会被忽略；如果计算结果为 True，则会应用该 ACE。条件式 ACE 可使用 AddConditionalAce API 添加给对象，并使用 AuthzAccessCheck API 进行检查。

条件式 ACE 可以指定仅当用户满足下列标准时，才允许用户访问程序中的某些数据记录（该场景只是一种范例）。

（1）拥有 Role（角色）属性，其值为 Architect（架构师）、ProgramManager（项目经理）或 DevelopmentLead（开发主管），且 Division（部门）属性的值为 “Windows”。
(2) 其 ManagementChain（管理链）属性中包含 “John Smith” 这个值。
（3）其 CommissionType（任命类型）属性为 Officer 且其 PayGrade（薪酬级别）属性大于 “6”。

Windows 未提供用于查看或编辑条件式 ACE 所需的工具。

## 7.6 账户权限和特权

进程执行过程中进行的很多操作无法通过对象访问保护机制来控制，因为并未涉及与特定对象的交互。例如，为了能够执行备份而绕过安全检查直接打开文件，这种能力是账户的属性，而非特定对象的属性。Windows会使用特权（privilege）和账户权限（account right）让系统管理员控制哪些账户可以执行与安全有关的操作。

举例来说，特权是指账户执行某些与系统相关的操作的权限，例如关闭计算机或更改系统时间。而账户权限可以允许或拒绝账户获得针对计算机执行某种类型登录操作的能力，例如本地登录或交互式登录。

系统管理员可以针对域账户使用 Active Directory 用户组这个 MMC 管理单元，或使用本地安全策略编辑器（%SystemRoot%\System32\secpol.msc）等工具将特权分配给组和账户。图 7-28 显示了本地安全策略编辑器中的用户权限分配界面，其中列出了 Windows 中的所有特权和账户权限。请注意，该工具并不明确区分特权和账户权限，不过我们可以这样加以区分:任何不包含“登录（log on）”字眼的用户权限其实都是账户特权。

![](images/page_571_image_3.webp)

<details>
<summary>text_image</summary>

Local Security Policy
File Action View Help
Security Settings
Account Policies
Local Policies
Audit Policy
User Rights Assignment
Security Options
Windows Firewall with Advanced Sec
Network List Manager Policies
Public Key Policies
Software Restriction Policies
Application Control Policies
IP Security Policies on Local Compute
Advanced Audit Policy Configuration
Policy
Access Credential Manager as a trusted caller
Access this computer from the network
Add workstations to domain
Adjust memory quotas for a process
Allow log on locally
Allow log on through Remote Desktop Services
Back up files and directories
Bypass traverse checking
Change the system time
Change the time zone
Create a pagefile
Create a token object
Create global objects
Create permanent shared objects
Create symbolic links
Debug programs
Deny access to this computer from the network
Deny log on as a batch job
Deny log on as a service
Deny log on locally
Deny log on through Remote Desktop Services
Enable computer and user accounts to be trusted for delega...
Force shutdown from a remote system
Generate security audits
Impersonate a client after authentication
Increase a process working set
Increase scheduling priority
Load and unload device drivers
Lock pages in memory
Log on as a batch job
Log on as a service
Manage auditing and security log
Modify an object label
Modify firmware environment values
Obtain an impersonation token for another user in the same...
Perform volume maintenance tasks
Profile single process
Profile system performance
Remove computer from docking station
Replace a process level token
Restore files and directories
Shut down the system
Synchronize directory service data
Take ownership of files or other objects
Security Setting
Everyone,Administrators,Users,Backup ...
LOCAL SERVICE,NETWORK SERVICE,Ad...
Guest,Administrators,Users,Backup Ope...
Administrators,Remote Desktop Users
Administrators,Backup Operators
Everyone,LOCAL SERVICE,NETWORK SE...
LOCAL SERVICE,Administrators
LOCAL SERVICE,Administrators,Users,Sy...
Administrators
LOCAL SERVICE,NETWORK SERVICE,Ad...
Administrators,NT VIRTUAL MACHINE\...
Administrators
Guest
Guest
Administrators
LOCAL SERVICE,NETWORK SERVICE,IIS ...
LOCAL SERVICE,NETWORK SERVICE,Ad...
Users,System Managed Group
Administrators
Administrators
Administrators,Backup Operators,Perfor...
NETWORK SERVICE,NT SERVICE\ALL SE...
Administrators
Administrators
Administrators,
Administrators,NT SERVICE\WdiService...
Administrators,Users
LOCAL SERVICE,NETWORK SERVICE,IIS ...
Administrators,Backup Operators
Administrators,Users,Backup Operators
Administrators
</details>

图 7-28 本地安全策略编辑器中的用户权限分配界面

## 7.6.1 账户权限

账户权限并不由 SRM 强制实施，也不存在储在令牌中。负责登录的函数是 LsaLogonUser。举例来说，当用户交互式登录到计算机时，Winlogon 可以调用 LogonUser API，随后 LogonUser 会调用 LsaLogonUser。LogonUser 接收的参数代表了所要执行的登录类型，其中包括:Interactive（交互式）、Network（网络）、Batch（批处理）、Service（服务）和 Terminal Server client（终端服务器客户端）。

为了响应登录请求，本地安全机构（Local Security Authority，LSA）会在用户试图登录到系统时，通过 LSA 策略数据库获取分配给该账户的权限。LSA 会针对分配给该用户的账户权限检查登录类型，如果账户不具备所要进行的登录类型必需的权限，或有权限拒绝该类型的登录，则会被拒绝。表 7-10 列出了 Windows 所定义的用户权限。

表 7-10 Windows 所定义的用户权限

| 用户权限 | 角色 |
| --- | --- |
| 拒绝本地登录,允许本地登录 | 用于从本地计算机上发起的交互式登录 |
| 拒绝从网络登录,允许从网络登录 | 用于从远程计算机发起的登录 |
| 拒绝通过终端服务登录,允许通过终端服务登录 | 用于通过终端服务器客户端进行的登录 |
| 拒绝以服务身份登录,允许以服务身份登录 | 使用特定用户账户启动服务时,由服务控制管理器使用 |
| 拒绝作为批处理作业登录,允许作为批处理作业登录 | 在执行批处理类型的登录时使用 |

Windows 应用程序可以使用 LsaAddAccountRights 和 LsaRemoveAccountRights 函数为账户添加或移除用户权限，并能使用 LsaEnumerateAccountRights 确定具体为某个账户分配了哪些权限。

## 7.6.2 特权

操作系统定义的特权数量还在随着时间不断增加。权限由 LSA 在一个位置强制实施，但特权的不同之处在于，不同特权是由不同组件定义并强制实施的。例如，调试特权可以让进程在使用 Windows API 中的 OpenProcess 函数打开到另一个进程的句柄时跳过安全检查，该特权的检查工作就由进程管理器负责。

表 7-11 列出了所有特权，并介绍了系统组件检查它们的方法和时机。每个特权都在 SDK 头中以 SE\_privilege\_NAME 的形式定义了一个宏，特权在其中是一种特权常量，例如 SE\_DEBUG\_NAME 这个调试特权。这些宏会定义为以 “Se” 开头、以 “Privilege” 结尾的字符串，例如 SeDebugPrivilege。这似乎意味着特权是通过字符串标识的，但实际上它们是通过 LUID 标识的，并且这些 LUID 可在系统当前引导后到关机前维持唯一性。每次访问特权需要通过调用 LookupPrivilegeValue 函数来查找正确的 LUID。不过需要注意，Ntdll 和内核代码无须借助 LUID，即可通过整型常数（integer constant）直接识别特权。

表 7-11 特权

| 特权 | 用户权限 | 特权用途 |
| --- | --- | --- |
| SeAssignPrimaryTokenPrivilege | 替换一个进程级令牌 | 多种组件会检查该特权,如设置进程令牌的NtSetInformationJobObject |
| SeAuditPrivilege | 生成安全审核 | 使用 ReportEvent API 生成事件并记录到安全事件日志中所必需的特权 |
| SeBackupPrivilege | 备份文件和目录 | 让 NTFS 忽略安全描述符,为任何文件或目录提供下列访问:READ_CONTROL、ACCESS_SYSTEM_SECURITY、FILE_GENERIC_READ 和 FILE_TRAVERSE。注意,当为了备份而打开文件时,调用方必须指定 FILE_FLAG_BACKUP_SEMANTICS 标志。使用 RegSaveKey 也可以对注册表实现相应的访问 |
| SeChangeNotifyPrivilege | 绕过遍历检查 | NTFS通过该特权避免了在多级目录中查找时对中间层目录执行权限检查。应用程序为接收文件系统结构变化通知而进行注册时也会用到该特权 |
| SeCreateGlobalPrivilege | 创建全局对象 | 进程在对象管理器命名空间中创建节和符号链接对象,并将其分配给调用方之外的其他会话时,必须具备该特权 |
| SeCreatePagefilePrivilege | 创建一个页面文件 | 新建页面文件所用的NtCreatePagingFile函数会检查该特权 |
| SeCreatePermanentPrivilege | 创建永久共享对象 | 创建永久共享对象(不再被引用时也不会被解除分配的对象)时,对象管理器将检查该特权 |
| SeCreateSymbolicLinkPrivilege | 创建符号链接 | 在文件系统上使用CreateSymbolicLink API创建符号链接时,NTFS将检查该特权 |
| SeCreateTokenPrivilege | 创建一个令牌对象 | 创建令牌对象的NtCreateToken函数将检查该特权 |
| SeDebugPrivilege | 调试程序 | 如果调用方启用了该特权,进程管理器将允许通过NtOpenProcess或NtOpenThread访问任何进程或线程,并忽略进程或线程的安全描述符(受保护的进程除外) |
| SeEnableDelegationPrivilege | 信任计算机和用户账户可以执行委派 | Active Directory服务利用该特权委派已认证的凭据 |
| SelmpersonatePrivilege | 身份验证后模拟客户端 | 当线程需要通过令牌进行模拟,且该令牌代表了不同于该线程的进程令牌的用户时,进程管理器将检查该特权 |
| SeIncreaseBasePriorityPrivilege | 提高计划优先级 | 进程管理器会检查该特权,提高进程优先级需要具备该特权 |
| SeIncreaseQuotaPrivilege | 为进程调整内存配额 | 更改进程工作集阈值、进程换页和非换页池配额,以及进程的CPU速率配额时,强制要求具备该特权 |
| SeIncreaseWorkingSetPrivilege | 增加进程工作集 | 调用SetProcessWorkingSetSize增加工作集最小值时需要具备该特权。该特权将间接允许进程使用VirtualLock锁定工作集内存的最小值 |
| SeLoadDriverPrivilege | 加载和卸载设备驱动程序 | 驱动程序函数NtLoadDriver和NtUnloadDriver将检查该特权 |
| SeLockMemoryPrivilege | 锁定内存页 | VirtualLock的内核实现——NtLockVirtualMemory函数将检查该特权 |
| SeMachineAccountPrivilege | 将工作站添加到域 | 在域中创建计算机账户时,域控制器上的安全账户管理器将检查该特权 |
| SeManageVolumePrivilege | 执行卷维护任务 | 在卷打开操作期间由文件系统驱动程序强制检查,执行磁盘检查和碎片整理操作必须具备该特权 |
| SeProfileSingleProcessPrivilege | 配置文件单一进程 | 在通过NtQuerySystemInformation API获取与单一进程有关的信息时,Superfetch和预取器会检查该特权 |
| SeRelabelPrivilege | 修改一个对象标签 | 在提高另一个用户所拥有的对象的完整性级别,或试图将对象的完整性级别提高到高于调用方令牌的完整性级别时,SRM将检查该特权 |
| SeRemoteShutdownPrivilege | 从远程系统强制关机 | Winlogon会检查InitiateSystemShutdown函数的远程调用方是否具备该特权 |
| SeRestorePrivilege | 还原文件和目录 | 让NTFS忽略安全描述符,为任何文件或目录提供下列访问:WRITE_DAC、WRITE_OWNER、ACCESS_SYSTEM_SECURITY、FILE_GENERIC_WRITE、FILE_ADD_FILE、FILE_ADD_SUBDIRECTORY和DELETE。注意,当为了还原而打开文件时,调用方必须指定FILE_FLAG_BACKUP_SEMANTICS标志。使用RegSaveKey也可以对注册表实现相应的访问 |
| SeSecurityPrivilege | 管理审核和安全日志 | 访问安全描述符的SACL,以及读取和清空安全事件日志需要具备该特权 |
| SeShutdownPrivilege | 关闭系统 | NtShutdownSystem 和 NtRaiseHardError 会检查该特权,它们会在交互式控制台上显示系统错误对话框 |
| SeSyncAgentPrivilege | 同步目录服务数据 | 使用 LDAP 目录同步服务必须具备该特权。可供持有者读取目录中的所有对象及其属性,并忽略针对这些对象和属性的保护机制 |
| SeSystemEnvironmentPrivilege | 修改固件环境值 | 使用硬件抽象层(HAL)修改和读取固件环境变量时,NtSetSystemEnvironmentValue 和 NtQuerySystemEnvironmentValue 需要该特权 |
| SeSystemProfilePrivilege | 配置文件系统性能 | NtCreateProfile 需要检查该特权,该函数可用于分析系统性能,例如 Kernprof 工具就用到了该特权 |
| SeSystemtimePrivilege | 更改系统时间 | 更改时间或日期需要具备该特权 |
| SeTakeOwnershipPrivilege | 取得文件或其他对象的所有权 | 在未获得自定义访问权的情况下取得对象所有权,需要具备该特权 |
| SeTcbPrivilege | 以操作系统方式执行 | 当令牌中设置了会话 ID、即插即用管理器创建和管理即插即用事件、使用 BSM_ALLDESKTOPS 调用 Broadcast SystemMessageEx、调用 LsaRegisterLogonProcess,以及通过 NtSetInformationProcess 将应用程序指定为 VDM 时,均需要具备该特权 |
| SeTimeZonePrivilege | 更改时区 | 更改时区需要具备该特权 |
| SeTrustedCredManAccessPrivilege | 作为受信任的呼叫方访问凭据管理器 | 凭据管理器会检查该特权,以验证是否可以通过查询纯文本形式的凭据信息来信任调用方。该特权默认仅分配给 Winlogon |
| SeUndockPrivilege | 从拓展坞上取下计算机 | 当发起计算机“脱坞”操作或发出设备弹出请求时,用户模式即插即用管理器会检查该特权 |
| SeUnSilocitedInputPrivilege | 从终端设备接收未经请求主动发送的数据 | Windows 目前已不再使用该特权 |

当组件需要检查令牌以确定是否具备某个特权时，如果组件运行在用户模式下，会使用 PrivilegeCheck 或 LsaEnumerateAccountRights API；如果运行在内核模式下，则会使用 SeSinglePrivilegeCheck 或 SePrivilegeCheck。与特权有关的 API 并不能感知账户权限，但与账户权限有关的 API 可以感知特权。

与账户权限不同，特权可以启用或禁用。为了让特权检查成功通过，特权必须位于指定的令牌中，并且必须被启用。这种做法的思路在于:只有当用户确实需要时，才有必要启用特权，这样进程才不会无意中执行了高特权的安全操作。特权的启用和禁用可通过AdjustTokenPrivileges函数完成。

## 实验:查看特权的启用过程

通过下列操作，我们将看到在 Windows 10 中使用控制面板中的日期和时间工具更改计算机时区时，SeTimeZonePrivilege 特权的启用过程。

(1) 运行提权的 Process Explorer。
（2）右击任务栏系统托盘中的时钟，选择 Adjust Date/Time。或者打开设置应用，搜索 time 打开日期和时间设置页面。
（3）在 Process Explorer 中右击 SystemSettings.exe 进程，并在弹出的菜单中选择 Properties，随后打开 Properties 窗口的 Security 选项卡（见图 7-29）。应当可以看到此时 SeTimeZonePrivilege 特权是被禁用的。

(4) 更改时区, 关闭 Properties 窗口并重新打开。在 Security 选项卡中, 可以看到 SeTimeZonePrivilege 特权已启用, 如图 7-30 所示。

![](images/page_575_image_3.webp)

<details>
<summary>text_image</summary>

System Settings.exe 12172 Properties
Image Performance Performance Graph Disk and Network GPU Graph
Threads TCP/IP Security Environment Jcb Strings
User: ZODIAC\CS35010
SID: S-1-5-21-2537846094-3055369412-2957912182-100!
Session: 1 Logon Session: 1aa448
Virtualized: No Protected: No
Group Flags
BUILTIN\Administrators Deny
BUILTIN\Hyper-V Administrators Mandatory
BUILTIN\Performance Log Users Mandatory
BUILTIN\Users Mandatory
CONSOLE LOGON Mandatory
Everyone Mandatory
LOCAL Mandatory
Mandatory Label\Medium Mandatory Level Integrity
Microsoft Account\zodiaccon@live.com Mandatory
NT AUTHORITY\Authenticated Users Mandatory
NT AUTHORITY\Cloud Account Authentication Mandatory
NT AUTHORITY\INTERACTIVE Mandatory
NT AUTHORITY\Local account Mandatory
Group SID: n/a
Privilege Flags
SeChangeNotifyPrivilege Default Enabled
SelIncreaseWorkingSetPrivilege Disabled
SeShutdownPrivilege Disabled
SerioZ-SenioPrivilege Presio
SeUndockPrivilege Disabled
Permissions
OK Cancel
</details>

图 7-29 Security 选项卡

![](images/page_575_image_5.webp)

<details>
<summary>text_image</summary>

System Settings excl 217 Properties
Image Performance Performance Graph Disk and Network GPU Graph
Threads TCP/IP Security Environment Job Strings
User: ZODIAC\CS35010
SID: 5-1-5 21-3537846094 3055369412 2967912182-1001
Session: 1 Logon Session: Iaa448
Virtualized: No Protected: No
Group Flags
BUILTIN\Administrators Deny
BUILTIN\Hyper-V Administrators Mandatory
BUILTIN\Performance Log Users Mandatory
BUILTIN\Users Mandatory
CONSOLE LOGON Mandatory
Everyone Mandatory
LOCAL Mandatory
Mandatory Label\Medium Mandatory Level Integrity
MicrosoftAccount\zodiacon@live.com Mandatory
NT AUTHORITY\Authenticated Users Mandatory
NT AUTHORITY\Cloud Account Authentication Mandatory
NT AUTHORITY\INTERACTIVE Mandatory
NT AUTHORITY\Local account Mandatory
Group SID: n/a
Privilege Flags
SeChangeNotifyPrivilege Default Enabled
SeIncreaseWorkingSetPrivilege Disabled
SeShutdownPrivilege Disabled
SeTimeZonePrivilege Enabled
SeUndockPrivilege Disabled
Permissions
OK Cancel
</details>

图 7-30 SeTimeZonePrivilege 特权已启用

## 实验:绕过遍历检查特权

系统管理员必须了解绕过遍历检查特权（内部名为 SeNotifyPrivilege）及其作用。该实验演示了不了解该特权的行为会导致无法正确应用安全设置。

(1) 创建一个文件夹，并在该文件夹内创建一个包含示范文字的文本文件。
（2）在资源管理器中找到这个新文件，打开其 Properties 窗口，并选择 Security 选项卡。
(3) 单击 Advanced 按钮。
(4) 取消选中 Inheritance 选项。
（5）在被询问是否要删除或复制继承的权限时，选择 Copy。
(6) 修改新文件夹的安全设置, 让你的账户对该文件夹不具备任何访问权。为此请选中你的账户, 并在权限列表中选中所有 Deny 选项。
(7) 运行记事本, 随后打开 File 菜单, 选择 Open, 并在随后出现的对话框中浏览至这个新目录。此时该目录应该是拒绝访问的。
(8) 在 Open 对话框的文件名字段, 直接输入新文件的完整路径, 该文件可以顺利打开。

如果你的账户不具备跳过遍历检查特权，在试图打开一个文件时，文件所在路径的每个目录都会被 NTFS 执行访问检查，此时按照上述操作直接输入文件的完整路径，访问依然会被拒绝。

## 7.6.3 超级特权

一些特权极为强大，以至于一旦用户获得了这些特权，基本上已经等同于能完整控制计算机的“超级用户”。这些特权几乎可以通过无穷尽的方式加以利用，针对本该无法访问的资源获得未经授权的访问，或执行未经授权的操作。我们会将重点放在:使用这些特权执行代码，进而为用户提供本不应获得的特权；以及利用这些能力在本地计算机上执行用户想要执行的任何操作这两方面。

本节会列出这些特权，并讨论它们的一些利用方式。其他特权，诸如锁定内存页（SeLockMemoryPrivilege）也可用于对系统进行拒绝服务攻击，但此处不准备讨论。另外注意，对于启用UAC的系统，哪怕账户已经具备这些特权，但实际上这些特权也只能分配给以高完整性级别或更高完整性级别运行的应用程序。

（1）调试程序（SeDebugPrivilege）。具备该特权的用户可以打开系统中的任何进程（受保护进程除外），并忽略进程安全描述符中的设置。例如，用户可以实现一个程序来打开Lsass进程，将可执行代码复制到该进程的地址空间，然后使用CreateRemoteThread这个Windows API注入一个线程，借此以更高特权的安全上下文执行注入的代码。这些代码将能为用户提供额外的特权和组成员关系。
(2) 取得所有权 (SeTakeOwnershipPrivilege)。该特权可供持有者取得任何可保护对象 (甚至受保护的进程和线程) 的所有权, 为此只需要将自己的 SID 写入对象安全描述符的所有者字段即可。之前曾经提过, 所有者始终会获得读取和修改安全描述符中 DACL 的权限, 因此具备该特权的进程就可以通过修改 DACL 为自己分配对象的完整访问权, 进而通过完整访问权关闭并重新打开对象。所有者可以通过这种方式查看敏感数据, 甚至用自己的程序替换操作系统正常运行所需的组件, 例如 Lsass, 借此为用户提供提升的权限。
（3）还原文件和目录（SeRestorePrivilege）。具备该特权的用户可以用自己的文件替换系统中的任何文件；甚至可以借助上一段提到的做法，通过这种特权替换系统文件。
(4) 加载和卸载设备驱动程序 (SeLoadDriverPrivilege)。恶意用户可以借助该特权将设备驱动程序载入系统。设备驱动程序通常被视作操作系统可信任的一部分，因此可使用 System 账户凭据执行，借此即可通过驱动程序启动高特权程序，进而为用户分配其他权限。
（5）创建令牌对象（SeCreateTokenPrivilege）。该特权的用法很明显:生成可以代表任意用户账户的令牌，并分配任意组成员关系和特权。
（6）以操作系统方式执行（SeTcbPrivilege）。进程可以调用 LsaRegisterLogonProcess 函数与 Lsass 建立可信赖的连接，而该函数会检查这个特权。具备该特权的恶意用户可以建立到 Lsass 的可信连接，随后执行 LsaLogonUser 函数新建登录会话。LsaLogonUser 需要有效的用户名和密码，并接受可选的 SID 列表，这些 SID 会被加入为新建登录会话创建的初始令牌中。随后用户即可使用自己的用户名和密码创建新的用户会话，并在所产生的令牌中包含更高特权组或用户的 SID。

![](images/page_576_image_12.webp)

注意 提升后的特权，其运用范围不能越过计算机边界到达网络，因为与其他计算机的任何交互都需要通过域控制器进行身份验证，同时还要验证域密码。域密码并不会以明文或密文的形式存储在本地计算机中，因此无法被恶意代码触及。

## 7.7 进程和线程的访问令牌

图 7-31 显示了本章至此涉及的多个概念，并展示了进程和线程的基本安全结构。注意，图中的进程对象、线程对象以及访问令牌本身都有 ACL。此外，可以看到，线程 2 和线程 3 各有一个模拟令牌，而线程 1 使用了默认的进程访问令牌。

![](images/page_577_image_4.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["ACL"] --> B["线程1"]
  A --> C["线程2"]
  A --> D["线程3"]
  E["线程"] --> F["访问令牌"]
  F --> G["用户的SID\n组SID\n特权\n所有者SID\n默认ACL"]
  F --> H["用户的SID\n组SID\n特权\n所有者SID\n默认ACL"]
  I["线程"] --> J["线程1"]
  I --> K["线程2"]
  I --> L["线程3"]
  M["线程"] --> N["访问令牌"]
  O["线程"] --> P["线程3"]
  Q["线程"] --> R["线程1"]
  S["线程"] --> T["线程2"]
  U["线程"] --> V["线程3"]
  W["线程"] --> X["线程3"]
  Y["线程"] --> Z["线程3"]
  AA["线程"] --> AB["线程3"]
  AC["线程"] --> AD["线程3"]
  AE["线程"] --> AF["线程3"]
  AG["线程"] --> AH["线程3"]
  AI["线程"] --> AJ["线程3"]
  AK["线程"] --> AL["线程3"]
  AM["线程"] --> AN["线程3"]
  AO["线程"] --> AP["线程3"]
  AQ["线程"] --> AR["线程3"]
  AS["线程"] --> AT["线程3"]
  AU["线程"] --> AV["线程3"]
  AW["线程"] --> AX["线程3"]
  A --> Y
  B --> AA
  C --> AB
  D --> AC
  E --> AD
  F --> AE
  G --> AF
  H --> AG
  I --> AH
  J --> AI
  K --> AJ
  L --> AK
  M --> AL
  N --> AM
  O --> AN
  P --> AO
  Q --> AP
  R --> AS
  S --> AT
  T --> AU
  U --> AV
  V --> AW
  W --> AX
  X --> AA
  Y --> AB
  Z --> AC
  AA --> AD
  AB --> AE
  AC --> AF
  AD --> AG
  AE --> AH
  AF --> AI
  AG --> AJ
  AH --> AK
  AI --> AL
```
</details>

图 7-31 进程和线程的基本安全结构

## 7.8 安全审核

在访问检查过程中，对象管理器可以生成审核事件，一些用户应用程序也可以通过Windows函数直接生成审核事件。内核模式代码始终可以生成审核事件。与审核有关的特权有两个:SeSecurityPrivilege和SeAuditPrivilege。进程必须具备SeSecurityPrivilege特权才能管理安全事件日志并查看或设置对象的SACL。调用审核系统服务的进程必须具备SeAuditPrivilege特权才能成功生成审核记录。

本地系统的审核策略决定了要审核哪些特定类型的安全事件。审核策略也叫本地安全策略，是 Lsass 在本地系统上维护的安全策略的一部分，可通过图 7-32 所示的本地安全策略编辑器配置。审核策略配置（本地策略下的基础设置，及高级审核策略配置）均以位图值形式保存在注册表 HKEY\_LOCAL\_MACHINE\SECURITY\Policy\PolAdtEv 键下。

当系统初始化时，或者策略有变化时，Lsass 会向 SRM 发送消息，告知与审核策略有关的信息。Lsass 负责接收根据 SRM 审核事件生成的审核记录，同时负责编辑这些记录，以及将其发送给事件记录程序。这些记录的发送由 Lsass（而非 SRM）负责，因为 Lsass 可以增加有用的细节，例如为了更完整地标识所审核进程而需要的信息。

SRM 通过自己的 ALPC 连接将审核记录发送给 Lsass。随后事件记录程序会将审核记录写入安全事件日志。除了 SRM 传入的审核记录，Lsass 和 SAM 也会生成审核记录，并被 Lsass 直接发送给事件记录程序，AuthZ API 也可以让应用程序生成应用程序定义的审核记录。图 7-33 显示了审核记录的整体流程。

![](images/page_578_image_3.webp)

<details>
<summary>text_image</summary>

File Action View Help
Security Settings
Account Policies
Local Policies
Audit Policy
User Rights Assignment
Security Options
Windows Firewall with Advanced Sec
Network List Manager Policies
Public Key Policies
Software Restriction Policies
Application Control Policies
IP Security Policies on Local Compute
Advanced Audit Policy Configuration
Policy
Audit account logon events
Audit account management
Audit directory service access
Audit logon events
Audit object access
Audit policy change
Audit privilege use
Audit process tracking
Audit system events
Security Setting
No auditing
No auditing
No auditing
No auditing
No auditing
No auditing
No auditing
</details>

图 7-32 本地安全策略编辑器审核策略配置

![](images/page_578_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph sg["\"安全子系统\""]
  A["应用\nAuthZ API"] --> B["安全引用监视器 (SRM)"]
  C["用户模式\n内核模式"] --> B
  D["安全日志"] --> E["事件记录器"]
  B -->|"ALPC"| F["LSA 审核"]
  F -->|"ALPC"| B
  G["LSA 身份验证"] --> H["SAM"]
  H -->|"RPC"| E
  end
```
</details>

图 7-33 审核记录的整体流程

收到的审核记录会被放入队列，随后发送给 LSA。但审核记录并非批量提交的。审核记录可通过两种方式之一，从 SRM 移动至安全子系统。如果审核记录较小（小于 ALPC 消息大小的最大值），那么会作为 ALPC 消息的方式发送，审核记录会从 SRM 的地址空间复制到 Lsass 进程的地址空间。如果审核记录较大，SRM 会使用共享内存将消息提供给 Lsass，并只通过 ALPC 消息传递指针。

## 7.8.1 审核对象访问

在很多环境中，审核机制最重要的用途是针对各种可保护对象（尤其是文件）建立访问日志。为此必须启用“审核对象访问”策略，并且对于启用了审核的对象，其系统访问控制列表中必须具备审核 ACE。

当访问者试图打开对象的句柄时，SRM 首先会判断该尝试应该被允许还是拒绝。如果启用了对象访问审核，随后 SRM 会扫描对象的系统 ACL。审核 ACE 分为两种类型:访问允许和访问拒绝。审核 ACE 必须与访问者所持有的任意安全 ID 相匹配，同时必须与所请求的任意访问方法及其访问类型（访问允许或访问拒绝）相匹配，借此访问检查机制才能生成对象访问审核记录。

对象访问审核记录不仅包含访问被允许或拒绝的结果，同时也会包含成功或失败的原因。这种“访问的原因”通常会被呈现为访问控制项的形式，并以安全描述符定义语言（SDDL）的形式出现在审核记录中。借此可确定导致访问尝试成功或失败的访问控制项，进而针对某些问题，例如某个本应被拒绝的对象访问实际上被允许了，反之亦然。

审核对象访问策略默认已被禁用（其他审核策略默认也被禁用），如图 7-32 所示。

## 实验:审核对象访问

我们可以通过如下操作观察对象访问审核。

（1）在资源管理器中浏览至通常可以访问的文件（如文本文件），打开其 Properties 窗口，单击 Security 选项卡，随后单击 Advanced 按钮。
(2) 选择 Auditing 选项卡，并单击 Continue 按钮关闭随后出现的管理特权警告。接下来打开的窗口可用于为该文件的系统访问控制列表添加与审核有关的访问控制项，如图 7-34 所示。

![](images/page_579_image_10.webp)

<details>
<summary>text_image</summary>

Advanced Security Settings for test.txt
Name: G:\Temp\test.txt
Owner: Pavel Yosifovich (zodiacon@live.com) Change
Permissions Auditing Effective Access
For additional information, double-click an audit entry. To modify an audit entry, select the entry and click Edit (if available).
Auditing entries:
Type Principal Access Inherited from
Add Remove View
Disable inheritance
OK Cancel Apply
</details>

图 7-34 选择 Auditing 选项卡

(3) 单击 Add 按钮，并单击 Select a Principal 链接，如图 7-35 所示。
（4）在随后出现的 Select User or Group 对话框中，输入自己的姓名或所属的组名称，例如 Everyone。单击 Check Names 按钮并单击 OK 按钮。随后会打开一个新窗口，在这里即可针对这个文件，为所选用户或组创建审核访问控制项。

![](images/page_580_image_2.webp)

<details>
<summary>text_image</summary>

Confirming Enterprise Properties
Principal: Everyone Select a principal
Type: Success
Basic permissions:
Full control
Modify
Read & execute
Read
Write
Special permissions
Show advanced permissions
Clear all
OK Cancel
</details>

图 7-35 单击 Select a principal 链接

(5) 单击 OK 按钮 3 次，关闭 Properties 窗口。
(6) 在资源管理器中双击该文件, 用关联的程序打开它 (例如用记事本打开文本文件)。
（7）打开 Start 菜单，输入 event，然后选择 Event Viewer。
(8) 打开安全日志。注意, 现在还没有与该文件有关的访问记录, 这是因为尚未配置有关对象访问的审核策略。
（9）在本地安全策略编辑器中打开 Local Policies，并选择 Audit Policy。
（10）双击 Audit Object Access，然后选中 Success 选项以启用对文件成功访问操作的审核。
（11）在事件查看器中打开 Action 菜单并选择 Refresh，请留意对审核策略的更改已经体现在审核记录中。
（12）在资源管理器中双击该文件，再次把它打开。
（13）在事件查看器中打开 Action 菜单并选择 Refresh，注意到已经出现了几条文件访问审核记录。
(14) 找到一条事件 ID 为 4656 的文件访问审核记录, 该记录会显示为 “已请求到对象的句柄” (可以使用 Find 选项查找所打开文件的名称)。
(15) 在列表框中向下拖动, 查找访问原因一节。图 7-36 中的例子显示了 READ\_CONTROL 和 SYNCHRONIZE 这两种访问方法, 以及该请求的 ReadAttributes、ReadEA (扩展属性) 和 ReadData。之所以被授予 READ\_CONTROL, 原因在于访问者也是该文件的所有者。授予其他访问权限则是因为所指定的访问控制项。

![](images/page_581_image_2.webp)

<details>
<summary>text_image</summary>

Event Viewer
File Action View Help
Event Viewer (Local)
Custom Views
Windows Logs
Application
Security
Setup
System
Forwarded Events
Applications and Services Logs
Subscriptions
Security Number of events: 25/61/10 More events available
Keywords Date and Time Source
Audit Success 11-Dec-16 18:41:34 Microsoft Windows security auditing.
Audit Success 11-Dec-16 18:41:34 Microsoft Windows security auditing.
Audit Success 11-Dec-16 18:41:34 Microsoft Windows security auditing.
Audit Success 11-Dec-16 18:41:34 Microsoft Windows security auditing.
Audit Success 11-Dec-16 18:41:34 Microsoft Windows security auditing.
Audit Success 11-Dec-20 18:41:34 Microsoft Windows security auditing.
Audit Success 11-Dec-16 18:41:34 Microsoft Windows security auditing.
Event 4656, Microsoft Windows security auditing.
General Details
Process Information:
Process ID: 0x27b8
Process Name: CA\Windows\explorer.exe
Access Request Information:
Transaction ID: (0000000-0000-0000-00000000000)
Accesses: READ_CONTROL
SYNCHRONIZE
ReadDate (or ListDirectory)
ReadEA
ReadAttributes
Access Reasons: READ_CONTROL: Granted by Ownership
SYNCHRONIZE: Granted by D:(Ac:0x1301bf; AU)
ReadData (or ListDirectory): Granted by D:
(A::0x1301bf; AU)
ReadEA: Granted by D:(Ac:0x1301bf; AU)
ReadAttributes: Granted by D:(Ac:0x1301bf; AU)
Log Name: Security
Source: Microsoft Windows security Logged: 11-Dec-16 18:41:34
Event ID: 4656 Task Category: File System
Level: Information Keywords: Audit Success
User: N/A Computer: Zodiac
OpCode: Info
More Information: Event Log Online Help
Actions
Security
Open Saved Log...
Create Custom View...
Import Custom View...
Clear Log...
Filter Current Log...
Properties
Find...
Save All Events As...
Attach e Task To this Log...
View
Refresh
Help
Event 4656, Microsoft Windows security a...
Event Properties
Attach Task To This Event...
Copy
Save Selected Events...
Refresh
Help
</details>

图 7-36 示例

## 7.8.2 全局审核策略

除了针对个别对象设置对象访问 ACE，还可以为系统定义全局审核策略，借此为所有文件系统对象，或所有注册表键，或同时为这两者启用对象访问审核。这样，安全审核人员就可以确信所需审核均已正确执行，而无须针对感兴趣的每个对象分别设置或检查 SACL。

管理员可通过 AuditPol 命令配合/resourceSACL 选项设置或查询全局审核策略。该操作也可以调用 AuditSetGlobalSacl 和 AuditQueryGlobalSacl API，以编程的方式进行。与修改对象的 SACL 时类似，更改全局 SACL 同样需要具备 SeSecurityPrivilege 特权。

## 实验:设置全局审核策略

我们可以使用 AuditPol 命令启用全局审核策略。

(1) 如果尚未在之前的实验中执行, 请首先打开本地安全策略编辑器, 进入审核策略设置, 双击 Audit Object Access, 同时为成功和失败启用审核。在大部分系统上, 通过 SACL 指定对象访问审核都是一种不常见的做法, 因此就算此刻已经生成了对象访问审核记录, 这类记录的数量也不会太多。
(2) 在提权后的命令提示符窗口中输入下列命令, 该命令将输出一段摘要信息, 介绍了设置和查询全局审核策略所需的命令。

```batch
C:\> auditpol /resourceSACL
```

(3) 同样在提权的命令提示符窗口中输入下列命令。在典型的系统中, 下列每条命令都会报告说相应的资源类型不具备全局 SACL。(注意: File 和 Key 关键字是区分大小写的。)

```batch
C:\> auditpol /resourceSACL /type:File /view
C:\> auditpol /resourceSACL /type:Key /view
```

（4）同样在这个提权的命令提示符窗口中输入下列命令。该命令会设置一条全局审核策略，让特定用户打开文件进行写访问（FW）的所有尝试无论成功或失败均生成审核记录。用户名可以指定系统中的用户名，或者诸如 Everyone 等组，或者域限定用户名（如 domainname\username），甚至可以指定 SID。

```batch
C:\> auditpol /resourceSACL /set /type:File /user:yourusername /success
/failure /access:FW
```

(5) 使用上述命令指定的用户运行系统, 使用资源管理器或其他工具打开文件, 随后在系统事件日志的安全日志中查找审核记录。

(6) 实验结束后, 可使用 auditpol 命令移除第 (4) 步创建的全局 SACL, 如下所示。

```batch
C:\> auditpol /resourceSACL /remove /type:File /user:yourusername
```

全局审核策略以两个系统访问控制列表的形式存储在注册表 HKLM\SECURITY\Policy\GlobalSaclNameFile 和 HKLM\SECURITY\Policy\GlobalSaclNameKey 键下。我们可以用 System 账户运行 Regedit.exe 查看这些键，具体做法参见 7.2 节。只有在至少设置相应的全局 SACL 一次之后，这些键才会存在。

全局审核策略无法被对象的 SACL 覆盖，但特定对象的 SACL 可提供额外的审核。例如，全局审核策略可能要求对所有用户针对所有文件进行的读取访问进行审核，但特定文件的 SACL 可以针对该文件，围绕特定用户或更具体的用户组，针对他们执行的写访问进行审核。

全局审核策略还可通过本地安全策略编辑器的高级审核策略设置进行配置,具体做法见 7.8.3 节。

## 7.8.3 高级审核策略设置

除了前文提到的审核策略设置，本地安全策略编辑器还在图 7-37 所示的高级审核策略配置界面下提供了更细化的审核控制功能。

本地策略下共9个审核策略设置,其中每一个策略都对应了这里显示的一组更细致的审核控制选项。例如,本地策略下的“审核对象访问”可以对所有对象的访问进行审核,而此处的设置可以分别控制不同类型对象的审核。如果在本地策略下启用某一个审核策略设置,那么会隐式地启用此处对应的所有高级审核策略事件,但如果希望对审核日志的内容实现更细化的控制,就需要单独设置高级选项,借此可以让标准设置成为高级设置的一部分。但是这些高级选项并未显示在本地安全策略编辑器中。如果同时使用基本和高级选项配置审核设置,可能导致非预期结果。

![](images/page_583_image_2.webp)

<details>
<summary>flowchart</summary>

This image displays a hierarchical menu structure for 'Local Security Policy' (File Action View Help), detailing various audit and security-related categories.
</details>

图 7-37 本地安全策略编辑器的高级审核策略配置界面

我们可以使用高级审核策略配置下的全局对象访问审核选项配置上一节所定义的全局SACL，也可以通过图形化界面来配置审核，就像使用资源管理器或注册表编辑器修改文件系统或注册表的安全描述符一样。

## 7.9 AppContainer

Windows 8 引入了一种名为 AppContainer 的全新安全沙盒。虽然该机制主要是为了承载 UWP 进程，但 AppContainer 也可用于 “普通” 进程（但无法通过系统自带工具做到这一点）。本节将主要介绍 AppContainer 打包后的属性，这个术语主要用于代表与 UWP 进程相关联的 AppContainer 以及所产生的.Appx 格式文件。UWP 应用的深入探讨已经超出了本章范围，详细信息参见本书第 3 章，以及卷 2 第 8 章和第 9 章。此处我们主要关注 AppContainer 与安全性有关的部分，以及用于承载 UWP 应用的最典型用法。

![](images/page_583_image_7.webp)

注意 通用 Windows 平台（Universal Windows Platform，UWP）应用，这个术语是用来描述承载 Windows Runtime 的进程的最新称呼。该技术的曾用名包括沉浸式应用(immersive app)、现代化应用（modern app）、Metro 应用，甚至被简称为 Windows 应用。“通用（universal）”是指此类应用可以部署到不同 Windows 10 版本以及不同形态的设备（如 IoT Core、移动设备、台式机、Xbox、HoloLens）上运行。然而从本质上来看，UWP 与最早诞生于 Windows 8 的这种技术并无太大不同。因此本节讨论的有关 AppContainer 的概念适用于 Windows 8 以及后续版本的 Windows。另外要注意，有时候可能会用通用应用程序平台（Universal Application Platform，UAP）来代表 UWP，它们都是同一个概念。

![](images/page_583_image_9.webp)

注意 AppContainer 最初的开发代号为 LowBox。大家可能会在本节涉及的很多 API 和数据结构的名称中看到这个字眼，它们都代表了相同的概念。

## 7.9.1 UWP 应用概述

移动设备的革命为软件的获取和运行提供了全新方法。移动设备通常需要从某种集中的商店获取应用程序，可以自动安装和更新，这一切只需要很少的用户介入。一旦用户从商店中选择了一款应用，即可看到该应用正常运行所需的权限。这些权限可以称为能力（capability），是在提交到商店前给应用打包时声明的。借此用户即可确定自己能否接受应用所需的能力。

图 7-38 所示的是一个 UWP 应用（《我的世界》，Windows 10 Beta 版）能力列表范例。该游戏需要作为客户端和服务器访问互联网，需要访问本地网络或工作网络。一旦用户下载该游戏，就意味着同意游戏使用这些能力。同时用户可以确信该游戏只会用到这些能力，也就是说，游戏无法使用其他未被用户批准的能力，例如访问设备的摄像头。

![](images/page_584_image_5.webp)

<details>
<summary>text_image</summary>

Home Apps Games
Search
System Requirements
Minimum
OS Windows 10 version 10240.0 or higher required ✓ OS Not specified Get more info
Architecture X64 required ✓ Architecture Not specified Get more info
Additional information
Developed by Age rating Supported languages
Microsoft Studios 7+ Chinese (Simplified), Chinese (Traditional),
Digital Purchases English (United States), French, French (Canada),
Mild Violence German, Italian, Japanese, Korean,...
Users Interact More
Published by Installation Learn more
Microsoft Studios Install on up to ten Windows 10 devices.
Action & adventure This app has permission to do the following Minecraft: Windows 10 Edition Beta support
Approximate size Access your Internet connection and act as a privacy and terms
177.9 MB server. Minecraft: Windows 10 Edition Beta privacy policy
Access your home or work networks policy Terms of transaction Report this product Tell Microsoft about inappropriate content
</details>

图 7-38 应用在商店中的页面，显示了其能力以及各种其他信息

表 7-12 从较高角度对比了 UWP 应用和桌面（传统）应用之间的差异。从开发者的角度来说，Windows 平台的大致结构如图 7-39 所示。

表 7-12 UWP 和桌面应用的高层面对比

|  | UWP 应用 | 桌面(传统)应用 |
| --- | --- | --- |
| 支持的设备 | 所有 Windows 设备 | 仅支持 PC |
| API | 可访问 WinRT、COM 的子集,以及 Win32 API 的子集 | 可访问 COM、Win32 和 WinRT API 的子集 |
| 标识 | 更强的应用标识(静态和动态) | 原始 EXE 和进程 |
| 信息 | 声明式 APPX 清单 | 不透明的二进制文件 |
| 安装 | 自包含的 APPX 包 | 松散的文件或 MSI |
| 应用数据 | 每个用户/每个应用的存储隔离(本地和漫游) | 共享的用户配置文件 |
| 生命周期 | 参与应用资源管理和 PLM | 进程级生命周期 |
| 实例数 | 仅单一实例 | 任意数量的实例 |

![](images/page_585_image_2.webp)

<details>
<summary>text_image</summary>

桌面（传统）应用
UWP应用
XAML
DirectX
HTML/JS
Bridges
Desktop Bridge (“Centennial”)
Web Bridge (“Westminster”)
iOS Bridge (“Islandwood”)
NET Languages
C/C++
NET Runtime
通用Windows平台 (Windows Runtime API)
Win32 Subsystem DLLs
NTDLL.DLL
用户模式
内核模式
执行体和内核
</details>

图 7-39 Windows 平台的大致结构

图 7-39 涉及的内容中，有下列几点值得进一步解释。

(1) 与桌面应用一样, UWP 应用也可以产生普通的可执行文件。基于 HTML/JavaScript 的 UWP 应用则通过 Wwahost.exe (%SystemRoot%\System32\wwahost.exe) 承载, 因为它们产生的是 DLL 而非可执行文件。
(2) UWP 应用由 Windows Runtime API 实现, 该 API 基于改进版本的 COM 而来。针对 C++ (通过名为 C++/CX 的专有语言扩展)、.NET 语言以及 JavaScript, 还提供了语言投射 (language projection)。这些投射可以帮助开发者在熟悉的环境中更容易地访问 WinRT 类型、方法、属性和事件。
（3）有多个桥接技术可用，借此可将其他类型的应用程序转制为 UWP。有关这些技术的详情请参阅 MSDN 文档。
（4）与.NET Framework 一样，Windows Runtime 位于 Windows 子系统 DLL 的上层。UWP 不包含内核组件，也不包含于任何子系统，因为它利用了系统提供的同一套 Win32 API。不过在内核中依然实现了一些策略，以及对 AppContainer 的常规支持。
(5) Windows Runtime API 实现于%SystemRoot%\System32 目录下的多个 DLL 中, 其名称类似于 Windows.Xxx.Yyy...Dll, 其中文件名通常代表了所实现的 Windows Runtime API 命名空间。例如 Windows.Globalization.Dll, 实现了位于 Windows.Globalization 命名空间中的类 (完整的 WinRT API 请参阅 MSDN 文档)。

## 7.9.2 AppContainer

我们曾在第 3 章介绍了创建进程所要执行的步骤，并介绍了创建 UWP 额外需要的一些步骤。最初的创建工作由 DCOMLaunch 服务负责，因为 UWP 包支持一系列协议，其中之一就是 Launch 协议。借此即可在 AppContainer 内部运行进程。在 AppContainer 内部运行的打包进程，有着如下特征。

（1）进程令牌的完整性级别被设置为低，进而可以自动地限制对很多对象的访问，并对进程的某些 API 或功能产生限制，详见本章前文的介绍。
(2) UWP 进程始终会在作业内部创建（每个 UWP 应用创建一个作业）。该作业管理了 UWP 进程以及代表它（通过嵌套作业）执行的任何后台进程。作业使得进程状态管理器（Process State Manager，PSM）能够用一次操作挂起或恢复应用或后台处理任务。

（3）UWP 进程的令牌包含一个 AppContainer SID，该 SID 基于 UWP 包名称的 SHA-2 散列，代表了该包的唯一身份。如你所见，系统和其他应用程序可以借助该 SID 显式允许对文件和其他内核对象的访问。该 SID 也是 APPLICATION PACKAGE AUTHORITY 的一部分，它取代了本章前文多次提到的 NT AUTHORITY。因此在该 SID 的字符串格式中，SID 会始于 S-1-15-2，这对应于 SECURITY\_APP\_PACKAGE\_BASE\_RID (15) 和 SECURITY\_APP\_PACKAGE\_BASE\_RID (2)。由于 SHA-2 散列长度为 32 字节，因此 SID 中剩余部分共可容纳 8 个 RID（每个 RID 为 4 字节的 ULONG）。

（4）令牌中可以包含一系列功能，每个功能都用一个 SID 代表。这些功能会在应用程序清单中声明，并显示在应用程序在商店中的介绍页面上。功能信息存储在清单中 Capability 小节内，可以使用我们随后很快将要介绍的规则转换为 SID 格式，并且同样属于上一条中提到的 SID 权限，但 SID 中使用了知名的 SECURITY\_CAPABILITY\_BASE\_RID(3)。Windows Runtime 中的多种组件、用户模式设备访问类，以及内核都可以查找用于允许或拒绝某些操作的能力。

（5）令牌可能仅包含下列特权:SeChangeNotifyPrivilege、SeIncreaseWorkingSetPrivilege、SeShutdownPrivilege、SeTimeZonePrivilege 以及 SeUndockPrivilege。这些均为标准用户账户所关联的默认特权。另外，某些设备可能通过包含在 ms-win-ntos-ksecurity API 集合约扩展（contract extension）中的 AppContainerPrivilegesEnabledExt 函数进一步限制默认启用的特权。

（6）令牌最多可包含 4 个安全属性（参阅前文“基于属性的访问控制”），通过这些属性即可确认该令牌被关联给哪个 UWP 包应用程序。这些属性由前文提到的 DcomLaunch 服务添加，负责 UWP 应用程序的激活，如下所示。

WIN://PKG 代表该令牌属于 UWP 包应用程序。其中包含一个整数值以及应用程序的来源，还有一些标志。具体包含的值可参阅表 7-13 和表 7-14。

表 7-13 包的来源

| 来源 | 含义 |
| --- | --- |
| Unknown (0) | 该包的来源未知 |
| Unsigned (1) | 该包不包含签名 |
| Inbox (2) | 该包与内置(拆箱即用)的 Windows 应用程序有关 |
| Store (3) | 该包与从商店下载的 UWP 应用程序有关。若要验证该来源,可检查与 UWP 应用程序主可执行文件相关文件的 DACL 中是否包含可信的 ACE |
| Developer Unsigned (4) | 该包被关联了不带签名的开发者密钥 |
| Developer Signed (5) | 该包被关联了带签名的开发者密钥 |
| Line-of-Business (6) | 该包被关联给旁加载(side-load)的业务线(Line-of-Business,LOB)应用程序 |

表 7-14 包的标志

| 标志 | 含义 |
| --- | --- |
| PSM_ACTIVATION_TOKEN_PACKAGED_APPLICATION (0x1) | 代表该 AppContainer UWP 应用程序存储为 AppX 打包格式,这也是默认格式 |
| PSM_ACTIVATION_TOKEN_SHARED_ENTITY (0x2) | 代表该令牌被多个可执行文件所使用,它们都是同一个AppX打包UWP应用程序的组成部分 |
| PSM_ACTIVATION_TOKEN_FULL_TRUST (0x4) | 代表这个 AppContainer 令牌被用于承载 Project Centennial (Windows Bridge for Desktop) 转制的 Win32 应用程序 |
| PSM_ACTIVATION_TOKEN_NATIVE_SERVICE (0x8) | 代表该 AppContainer 令牌被用于承载服务控制管理器(SCM)的资源管理器所创建的包服务。有关服务的详细信息请参阅卷 2 第 9 章 |
| PSM_ACTIVATION_TOKEN_DEVELOPMENT_APP (0x10) | 代表这是一个内部开发的应用程序,并不用于零售版系统 |
| BREAKAWAY_INHIBITED (0x20) | 包无法创建非自己打包的进程。该标志可通过 PROC_THREAD_ATTRIBUTE_DESKTOP_APP_POLICY 进程创建属性设置(见第 3 章) |

WIN://SYSAPPID 以 Unicode 字符串值数组的形式包含了应用程序标识符 [可称之为包绰号（package moniker）或字符串名称（string name）]。
WIN://PKGHOSTID 对于通过一个整数值具备显式主机的包，标识了 UWP 包主机 ID。
WIN://BGKD 仅用于后台主机（如常规的后台任务宿主 BackgroundTaskHost.exe），可存储作为 COM 提供程序运行的打包 UWP 服务。该属性的名称代表 “Background”，通过整数值存储了显式主机 ID。

令牌的 Flags 成员会设置 TOKEN\_LOWBOX(0x4000)标志，该标志可通过多种 Windows 和内核 API（例如 GetTokenInformation）查询，借此组件就可以在具备 AppContainer 令牌的情况下以不同方式标识并运作。

![](images/page_587_image_9.webp)

注意 还有另一种类型的 AppContainer: 子 AppContainer。UWP AppContainer（或父 AppContainer）希望创建自己的嵌套 AppContainer，以便进一步锁定应用程序的安全性时，就会用到这种类型的 AppContainer。除了 8 个 RID，子 AppContainer 还有 4 个额外的 RID（前 8 个与父 AppContainer 相同），借此即可以唯一的方式加以区分。

## 实验:查看 UWP 进程信息

我们可以通过多种方式查看 UWP 进程，其中有些方法更加直观。Process Explorer 可以用颜色（默认为青色）高亮显示使用了 Windows Runtime 的进程。若要更改该设置，可打开 Process Explorer，打开 Options 菜单，然后选择 Configure Colors。随后请确保 Immersive Processes 选项已被选中，如图 7-40 所示。

沉浸式进程（immersive process）是最早在Windows 8中用于称呼WinRT（现在的UWP）应用的术语。（当时此类应用大部分会全屏运行，因此叫作“沉浸式”。）这个区别可通过调用IsImmersiveProcess API来了解。

![](images/page_587_image_14.webp)

<details>
<summary>text_image</summary>

Color Options
✓ New Objects	Change...
✓ Deleted Objects	Change...
✓ Own Processes	Change...
✓ Services	Change...
✓ Suspended Processes	Change...
✓ Not Other	Change...
□ Relocated DLLs	Change...
□ Jobs	Change...
□ .NET Processes	Change...
✓ Immersive Process	Change...
✓ Protected Process	Change...
Graph Background	Change...
Defaults	OK	Cancel
</details>

图 7-40 通过多种方式查看 UWP 进程

运行 Calc.exe 并重新切换至 Process Explorer，随后能看到多个青色高亮显示的进程，其中也包括 Calculator.exe。随后将计算器应用最小化，可以发现原本青色的高亮色变灰了，这是因为计算器已经被挂起。还原计算器的窗口，高亮色会重新变为青色。

其他应用也可以获得类似体验，例如 Cortana (SearchUI.exe)。单击或碰触任务栏上的 Cortana 图标，随后将其关闭，这一过程中即可看到灰色到青色，随后重新恢复为灰色的状态变化。或者单击/碰触 Start 按钮，ShellExperienceHost.exe 也会经历类似的变化。

一些被青色高亮显示的进程可能会让人感到惊讶，例如 Explorer.exe、TaskMgr.exe 以及 RuntimeBroker.exe。这些并非实际的应用，而是因为使用了 Windows Runtime API，所以也被分类为沉浸式。（下文很快将介绍 RuntimeBroker 的作用。）

最后，请在 Process Explorer 中显示 Integrity 列并针对该列排序。可以发现诸如 Calculator.exe 和 SearchUI.exe 的完整性级别为 AppContainer，如图 7-41 所示。但是 Explorer.exe 和 TaskMgr.exe 的完整性级别并非如此，这也清楚地证明了它们并非 UWP 进程，因此沿用了不同的一套规则。

![](images/page_588_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Process"] --> B["Interrupts"]
  B --> C["n/a"]
  C --> D["Integrity"]
  D --> E["Private Bytes"]
  E --> F["Working Set Description"]
  
  subgraph Process_1 ["Inputs & Outputs"]
    direction TB
  G["Interrupts"] --> H["n/a"]
  H --> I["0.74"]
  I --> J["0 K"]
  J --> K["0 K Hardware Interrupt"]
  end
  
  subgraph Process_2 ["Inputs & Outputs"]
    direction TB
  L["Calculator.exe"] --> M["11128"]
  M --> N["AppContainer"]
  N --> O["13,420 K"]
  O --> P["36,712 K"]
  end
  
  subgraph Process_3 ["Inputs & Outputs"]
    direction TB
  Q["Microsoft Msri Weather.exe"] --> R["3040"]
  R --> S["Suspended AppContainer"]
  S --> T["45,600 K"]
  T --> U["15,764 K\nWeather"]
  U --> V["19,775 K"]
  end
  
  subgraph Process_4 ["Inputs & Outputs"]
    direction TB
  W["Search UI.exe"] --> X["1778"]
  X --> Y["Suspended AppContainer"]
  Y --> Z["43,508 K"]
  Z --> AA["102,564 K\nSearch and Cortana"]
  end
  
  subgraph Process_5 ["Inputs & Outputs"]
    direction TB
  AB["ShellExperienceHost.exe"] --> AC["1872"]
  AC --> AD["Suspended AppContainer"]
  AD --> AE["79,872 K"]
  AE --> AF["130,636 K\nWindows Shell Exp"]
  end
  
  subgraph Process_6 ["Inputs & Outputs"]
    direction TB
  AG["SkypeHost.exe"] --> AH["9624"]
  AH --> AI["Suspended AppContainer"]
  AI --> AJ["33,084 K"]
  AJ --> AK["26,844 K\nMicrosoft Skype Pr"]
  end
  
  subgraph Process_7 ["Inputs & Outputs"]
    direction TB
  BL["System Idle Process"] --> BM["0"]
  BM --> CN["92.57"]
  CN --> OD["0 K"]
  OD --> EP["4 K"]
  end
  
  subgraph Process_8 ["Inputs & Outputs"]
    direction TB
  FL["Twitter Windows.exe"] --> FM["2084"]
  FM --> GU["Suspended AppContainer"]
  GU --> HJ["33,348 K"]
  HJ --> IJ["8,576 K\nTwitter Windows"]
  end
  
  subgraph Process_9 ["Inputs & Outputs"]
    direction TB
  JF["Video UI.exe"] --> KU["8772"]
  KU --> LL["Suspended AppContainer"]
  LL --> ML["19,900 K"]
  ML --> MN["37,444 K\nVideo Application"]
  end
  
  subgraph Process_10 ["Inputs & Outputs"]
    direction TB
  OP["firefox.exe"] --> PQ["11856"]
  PQ --> RQ["0.31 Low"]
  RQ --> SR["571,804 K"]
  SR --> TU["615,372 K\nFirefox"]
  end
  
  A -.->|"Feedback"| B
  C -.->|"Feedback"| D
  E -.->|"Feedback"| F
  G -.->|"Feedback"| H
  I -.->|"Feedback"| J
  J -.->|"Feedback"| K
  L -.->|"Feedback"| M
  N -.->|"Feedback"| O
  P -.->|"Feedback"| Q
  R -.->|"Feedback"| R
  S -.->|"Feedback"| T
  U -.->|"Feedback"| U
  V -.->|"Feedback"| W
  X -.->|"Feedback"| Y
  Z -.->|"Feedback"| AA
  AB -.->|"Feedback"| AC
  AD -.->|"Feedback"| AE
  AF -.->|"Feedback"| AG
  AH -.->|"Feedback"| AI
  AJ -.->|"Feedback"| AK
  AL -.->|"Feedback"| AM
  AN -.->|"Feedback"| AO
  AP -.->|"Feedback"| AQ
  AR -.->|"Feedback"| AS
  AT -.->|"Feedback"| AU
  AV -.->|"Feedback"| AW
  AX -.->|"Feedback"| AZ
  BA -.->|"Feedback"| BA
  BA --> BB
  BC -.->|"Feedback"| BC
  BD -.->|"Feedback"| BD
  BE -.->|"Feedback"| BF
  BG -.->|"Feedback"| BG
  BH -.->|"Feedback"| BI
  BJ -.->|"Feedback"| BJ
  BK -.->|"Feedback"| BL
  BM -.->|"Feedback"| BM
  BN -.->|"Feedback"| BO
  BP -.->|"Feedback"| BP
  BR -.->|"Feedback"| BR
  BT -.->|"Feedback"| BT
  BU -.->|"Feedback"| BU
  BV -.->|"Feedback"| BV
  BW -.->|"Feedback"| BW
  BX -.->|"Feedback"| BX
  BY -.->|"Feedback"| BY
  BX -->|End| AC["Apache Implementation"]
  
  style A fill:#f9f9f9,stroke:#333,stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:1px;stroke-width:1px;stroke-width:1px;stroke-width:1px;stroke-width:1px;stroke-width:1px;stroke-width:1px;stroke-width:1px;stroke-width:1px;stroke-width:1px;stroke-width:1px;stroke-width:1px;stroke-width:1px;stroke-width:1px;stroke-width:1px;stroke-width:1px;stroke-width:1px;stroke-counting"]
  style B fill:#f9f9f9,stroke:#333,stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px;stroke-width:2px; runoff to E (e.g., "Apache Application").
```
</details>

图 7-41 诸如 Calculator.exe 和 SearchUI.exe 的完整性级别为 AppContainer

## 实验:查看 AppContainer 令牌

我们可以通过多种工具查看 AppContainer 承载进程的属性。在 Process Explorer 中，我们可以通过 Security 选项卡显示令牌相关联的能力。Calculator.exe 的 Security 选项卡内容如图 7-42 所示。

注意两条比较有趣的信息: AppContainer SID 的 Flags 一列显示为 AppContainer, 此外在 AppContainer SID 下方还有一个能力。除了基准 RID (SECURITY\_APP\_PACKAGE\_BASE\_RID 以及 SECURITY\_CAPABILITY\_BASE\_RID), 其他 8 个 RID 都是相同的, 都引用了之前提到的 SHA-2 格式的包名称。由此可知始终会存在一个暗含的能力, 即成为包本身的能力, 这也意味着计算器完全不需要任何能力。下文有关能力的介绍会列举一些更复杂的例子。

![](images/page_589_image_2.webp)

<details>
<summary>text_image</summary>

Calculator.exe-1128 Properties
Image Performance Performance Graph Disk and Network GPU Graph Threads
TCP/IP Security Environment Job Strings
User: ZODIAC\CS35010
SID: S-1-5-21-3537846094-3055369412-2967912182-1001
Session: 1 Logon Session: 1b429e
Virtualized: No Protected: No
Group Flags
LOCAL Mandatory
Mandatory Label\Low Mandatory Level Integrity
MicrosoftAccount\zodiacon@live.com Mandatory
NT AUTHORITY\Authenticated Users Mandatory
NT AUTHORITY\Cloud Account Authentication Mandatory
NT AUTHORITY\INTERACTIVE Mandatory
NT AUTHORITY\Local account Mandatory
NT AUTHORITY\Local account and member of Administra... Deny
NT AUTHORITY\LogonSessionId_0_1786264 Mandatory
NT AUTHORITY\This Organization Mandatory
S-1-15-2-466767348-3739614953-2700836392-1801644... AppContainer
S-1-15-3-466767348-3739614953-2700836392-1801644... Capability
ZODIAC\Ssh Users Mandatory
Group SID: n/a
Privilege Flags
SeChangeNotifyPrivilege Default Enabled
SelIncreaseWorkingSetPrivilege Disabled
SeShutdownPrivilege Disabled
SeTimeZonePrivilege Disabled
SeUndockPrivilege Disabled
Permissions
OK Cancel
</details>

图 7-42 Calculator.exe 的 Security 选项卡内容

## 实验:查看 AppContainer 令牌的属性

我们可以在命令行下使用 Sysinternals 提供的 AccessChk 工具获得类似的信息，此外还可以获得与令牌属性有关的完整列表。例如，配合-p-f 开关运行 AccessChk，后跟承载 Cortana 的 SearchUI.exe 进程 ID，即可看到以下内容。

```txt
C:\ >accesschk -p -f 3728

Accesschk v6.10 - Reports effective permissions for securable objects
Copyright (C) 2006-2016 Mark Russinovich
Sysinternals - www.sysinternals.com

[7416] SearchUI.exe
  RW DESKTOP-DD6KTPM\aione
  RW NT AUTHORITY\SYSTEM
  RW Package
\S-1-15-2-1861897761-1695161497-2927542615-642690995-327840285-2659745135-2630312742
  Token security:
  RW DESKTOP-DD6KTPM\aione
  RW NT AUTHORITY\SYSTEM
  RW DESKTOP-DD6KTPM\aione-S-1-5-5-0-459087
  RW Package
\S-1-15-2-1861897761-1695161497-2927542615-642690995-327840285-2659745135-2630312742
  R   BUILTIN\Administrators
```

```txt
Token contents:
    User:
        DESKTOP-DD6KTPM\aione
    AppContainer:
        Package
\S-1-15-2-1861897761-1695161497-2927542615-642690995-327840285-2659745135-2630312742
    Groups:
        Mandatory Label\Low Mandatory Level          INTEGRITY
        Everyone                          MANDATORY
        NT AUTHORITY\Local account and member of Administrators group DENY
        ...
        Security Attributes:
        WIN://PKGHOSTID
            TOKEN_SECURITY_ATTRIBUTE_TYPE_UINT64
            [0] 1794402976530433
        WIN://SYSAPPID
            TOKEN_SECURITY_ATTRIBUTE_TYPE_STRING
            [0] Microsoft.Windows.Cortana_1.8.3.14986_neutral_neutral_cw5n1h2txyewy
            [1] CortanaUI
            [2] Microsoft.Windows.Cortana_cw5n1h2txyewy
        WIN://PKG
            TOKEN_SECURITY_ATTRIBUTE_TYPE_UINT64
            [0] 131073
        TSA://ProcUnique
            [TOKEN_SECURITY_ATTRIBUTE_NON_INHERITABLE]
            [TOKEN_SECURITY_ATTRIBUTE_COMPARE_IGNORE]
            TOKEN_SECURITY_ATTRIBUTE_TYPE_UINT64
            [0] 204
            [1] 24566825
```

首先是包主机 ID 转换为十六进制后的结果——0x6600000000001。由于所有包主机 ID 始于 0x66，这意味着 Cortana 使用了可用的第一个主机标识符——1。随后是系统应用程序 ID，其中包含 3 个字符串:强包绰号（strong package moniker）、友好的应用程序名称（friendly application name）以及简化的包名称（simplified package name）。最后还有包声明，即十六进制的 0x20001。根据在表 7-13 和表 7-14 中看到的字段，这意味着其来源为 Inbox(2)，并且标志被设置为 PSM\_ACTIVATION\_TOKEN\_PACKAGED\_APPLICATION。这也证明了 Cortana 是 AppX 包的一部分。

## 1. AppContainer 安全环境

AppContainer SID 和相关标志所导致最严重的副作用之一在于:7.4.1 节所介绍的访问检查算法在被修改后，会忽略令牌可能包含的所有常规用户和组 SID，从本质上来看，会导致这些 SID 被视作“仅拒绝”的 SID。这意味着虽然隶属于 Users 和 Everyone 组的用户 John Doe 可以启动计算器，但在对授予 John Doe SID、Users 组 SID，以及 Everyone 组 SID 的任何访问权进行检查时都将失败。实际上，自定义访问检查算法唯一检查的 SID 首先是 AppContainer SID，随后将由能力检查算法检查令牌所包含的能力 SID。

如果更进一步来考虑，不仅自定义 SID 会被视作 “仅拒绝” 的，AppContainer 令牌还会对访问检查算法产生另一个严重的安全影响——NULL DACL。由于缺乏任何信息 [NULL DACL 与空（empty）DACL 不同，这是一种显式允许规则，因此会 “拒绝所有人”]，它通常会被视作一种“允许任何人访问”的情况，但此时它会被忽略，并被作为“拒绝”加以处理。简单来说，唯一可被 AppContainer 访问的可保护对象只有针对该 AppContainer SID 或它的某一能力明确配置了 ACE 的对象，甚至不保护（NULL DACL）的对象也不在此范围内。

这种情况会导致兼容性问题。如果无法访问最基础的文件系统、注册表和对象管理器资源，应用程序又该如何运行？Windows 针对这种问题，为每个 AppContainer 提供了一个自定义执行环境（如果愿意，也可将其称为“牢笼”）。

![](images/page_591_image_4.webp)

注意 至此我们已经暗示了每个 UWP 包应用程序对应一个 AppContainer 令牌，然而这并不一定暗示着每个 AppContainer 只能关联一个可执行文件。UWP 包可以包含多个可执行文件，所有文件均属于同一个 AppContainer。这样它们就可以共享相同的 SID 和能力，并在相互之间交换数据，例如微服务后端可执行文件和前台前端可执行文件。

（1）AppContainer SID 的字符串呈现可用于在对象管理器命名空间的\Sessions\x/AppContainerNamedObjects 下创建一个子目录，这会成为命名内核对象的专用目录。随后这个指定的子目录对象会使用 AppContainer 关联的 AppContainer SID 通过“全部允许访问”的掩码设置 ACL。这一点与桌面应用完全不同，桌面应用全部使用了\Sessions\x/BaseNamedObjects 子目录（相同的会话 X）。稍后将介绍这种做法的影响，以及由令牌存储句柄的相关要求。
（2）令牌会包含一个LowBox编号，这是一种指向内核在g\_SessionLowboxArray全局变量中存储的LowBox Number Entry结构数组的唯一标识符。其中每一个都会映射至一个SEP\_LOWBOX\_NUMBER\_ENTRY结构，而最重要的是，其中还包含了对每个AppContainer都唯一的一个原子表，因为Windows子系统内核模式驱动程序（Win32k.sys）并不允许AppContainer访问全局原子表。
（3）文件系统在%LOCALAPPDATA%下有一个名为 ackages 的目录，里面包含了所有已安装 UWP 应用程序的包绰号（AppContainer SID 的字符串版本，也就是包的名称）。每个应用程序目录中都包含了与该应用程序相关的目录，如 TempState、RoamingState、Settings、LocalCache 等，这些目录都会使用与应用程序对应的 AppContainer SID 通过“允许全部访问”的掩码设置 ACL。
（4）Settings 目录下有个名为 Settings.dat 的文件，这是一个注册表配置单元文件，可用于加载应用程序的配置单元。（应用程序配置单元详见卷 2 第 9 章。）配置单元充当了应用程序的本地注册表，WinRT API 会在这里存储与应用程序有关的各种持久状态。再次提醒:注册表键的 ACL 会为相关 AppContainer SID 明确提供“允许全部访问”权限。

这 4 个 “牢笼” 使得 AppContainer 可以安全地在本地存储自己的文件系统、注册表以及原子表，而无须访问系统中敏感的用户和系统区域。话虽如此，但又该如何（至少以只读模式）访问重要的系统文件（如 Ntdll.dll 和 Kernel32.dll）或注册表键（如这些库文件可能需要的注册表键）甚至命名对象（如用于 DNS 查询的\RPC Control\DNSResolver 这个 ALPC 端口）？在每个 UWP 应用程序运行或卸载时，重新计算整个目录、注册表键和对象命名空间的 ACL 进而添加或移除各种 SID，这明显不是合理的做法。

为了解决这个问题，安全子系统能够理解一种名为ALLAPPLICATION PACKAGES的特殊组SID，该组SID可以自动将自己绑定给任何AppContainer令牌。很多重要的系统位置，例如%SystemRoot%\System32以及注册表HKLM\Software\Microsoft\Windows\CurrentVersion键，都会在自己的 DACL 中包含这个 SID，并通常使用“读取”或“读取并执行”访问掩码。对象管理器命名空间中的某些对象也是这样做的，例如对象管理器\RPC Control 目录下的 ALPC 端口 DNSResolver。类似的例子还有某些授予执行权限的 COM 对象。虽然没有正式的文档，但第三方开发者在创建非 UWP 应用程序时，也可以为自己的资源使用该 SID，借此与 UWP 应用程序交互。

然而，从技术上来说，由于 UWP 应用程序可以通过自己的 WinRT 需求加载几乎任何 Win32 DLL（因为 WinRT 就是构建在 Win32 基础上的），并且由于很难预测某个 UWP 应用程序到底需要什么，作为预防措施，很多系统资源也会在自己的 DACL 中包含 ALL APPLICATION PACKAGES SID。举例来说，这也就意味着 UWP 开发者无法禁止自己的应用程序进行 DNS 查询。这种“超出需求”的访问也会为恶意用户提供一些帮助，例如可以借此逃脱 AppContainer 沙盒的限制。为了应对这种风险，从版本 1607 [年度更新 (anniversary update)] 开始，更新版本的 Windows 10 开始提供一种额外的安全元素:受限制的 AppContainer。

通过使用 PROC\_THREAD\_ATTRIBUTE\_ALL\_APPLICATION\_PACKAGES\_POLICY 这个进程属性（进程属性的详细信息见第 3 章），并在进程创建过程中将其设置为 PROCESS\_CREATION\_ALL\_APPLICATION\_PACKAGES\_OPT\_OUT，令牌将不再关联给任何指定了 ALL APPLICATION PACKAGES SID 的 ACE，这使得很多原本可以访问的系统资源变得无法访问。此类令牌的区分方法也很简单:查看是否具备第四个令牌属性 WIN://NOALLAPPPKG，以及该属性的整数值是否被设置为 1。

当然，这就让我们回到了原先的问题:这样的应用程序又该如何加载 Ntdll.dll 之类的东西？毕竟这是任何进程初始化的关键要素。Windows 10 版本 1607 引入了一个名为 ALL RESTRICTED APPLICATION PACKAGES 的新组，并借此解决了这个问题。例如，System32 目录现在也包含了这个 SID，并设置了允许读取和执行的权限，因为即使是对大部分沙盒进程，也必须要加载该目录下的 DLL。然而 DNSResolver 这个 ALPC 端口未必是必需的，因此这样的 AppContainer 将无法访问 DNS。

## 实验:查看 AppContainer 的安全属性

在这个实验中，我们将查看前文提到的一些目录的安全属性。

（1）启动计算器应用。
（2）以提权方式运行 Sysinternals 提供的 WinObj 工具，进入计算器应用的 AppContainer SID 对应的对象目录，如图 7-43 所示。（这个目录在上一个实验中提到过。）
(3) 右击该目录, 在弹出的菜单中选择 Properties, 随后在打开的对话框中选择 Security 选项卡, 就可以看到图 7-44 所示的界面。计算器应用的 AppContainer SID 有权列出、添加对象以及添加子目录 (拖动该列表还可以看到更多操作), 这也就意味着计算器应用可以在该目录下创建内核对象。
(4) 打开%LOCALAPPDATA%\Packages\Microsoft.WindowsCalculator\_8wekyb3d8bbwe, 这是计算器应用的本地文件夹。随后右击 Settings 子目录，在弹出的菜单中选择 Properties, 随后在打开的对话框中选择 Security 选项卡，即可看到计算器的 AppContainer SID 对该文件夹具备完整权限，如图 7-45 所示。

![](images/page_593_image_2.webp)

<details>
<summary>text_image</summary>

WinDist Systematics
File View Help
Driver
FileSystem
GLOBAL???
KernelObjects
KnownDlls
KnownDlls32
NLS
ObjectTypes
RPC Control
Security
Sessions
0
1
AppContainerNamedObjects
S-1-15-2-155514346-2573954431-755741238
S-1-15-2-1609473798-1231923017-68426815
S-1-15-2-1861897761-1695161497-29275426
S-1-15-2-2246530975-808720366-177647005
S-1-15-2-2551677095-2353568638-42094459
S-1-15-2-2967553933-3217682302-249465453
S-1-15-2-3445883232-1224167743-20646778
S-1-15-2-350187224-1905355452-103778639
S-1-15-2-3624051433-2125758914-14231912
S-1-15-2-466767348-3739614953-270083639
S-1-15-2-95739096-486727260-2033287795-
BaseNamedObjects
DosDevices
Windows
BNOLINKS
Windows
Name /
[CoreUI]-PID(1828)-TID(1306) b3dcd9a5-c508-4z
[CoreUI]-PID(1828)-TID(1308) db0ab08c-e47f-46e
AnimationsComplete
App_CE_00000724
App_CS_00000724
ApplicationService:724Microsoft WindowsCalcul
BuildTreeServiceDreined
ComTaskPool:1828
DeferredAnimationOperationsComplete
FontDownloadsIdle
Global
HasAnimations
HasBuildTreeWorks
HasDeferredAnimationOperations
HWNDInterface:511de
ImageDecodingIdle
KeyboardInputReceived
Local
PageNavigationComplete
PopupMenuCommandInvcked
RootVisualReset
Session
SessionImmersiveColorMutex
SessionImmersiveColorPreference
SMO:1828:120:WilError_01
SMO:1828:120:WilError_01_p0
SMO:1828:120:WilError_01_pOh
windows_shell_global_counters
< >
< Sessions\!\\AppContainerNamedObjects\S-1-15-2-456767348-3739614953-2700836392-1801644223-4227750657-1087833535
</details>

图 7-43 计算器应用的 AppContainer SID 对应的对象目录

![](images/page_593_image_4.webp)

<details>
<summary>text_image</summary>

Details Security
Group or user names:
Everyone
CREATOR OWNER
RESTRICTED
SYSTEM
Pavel Yostovich (zodiacon@tve.com)
Permissions for Account:
Unknown(S-1-15-2-4E5767348-2738614853-2 Allow Diary
List
Add Object
Add Subdirectory
Read
Write
For special permissions or advanced settings, click Advanced:
Advanced
OK Cancel
</details>

图 7-44 Security 选项卡

(5) 在资源管理器中进入%SystemRoot%目录（例如 C:\Windows），右击 System32 目录，在弹出的菜单中选择 Properties，随后在打开的对话框中选择 Security 选项卡。在这里可以看到，ALL APPLICATION PACKAGES 和 ALL RESTRICTED APPLICATION PACKAGES 都具备读取和执行权限（前提是使用 Windows 10 版本 1607 或后续版本），如图 7-46 所示。

![](images/page_593_image_7.webp)

<details>
<summary>text_image</summary>

Settings Properties
General Sharing Security Previous Versions Customize
Object name C:\Users\ADMIN\AppData\Local\Packages\Microsoft
Group or user names
SYSTEM
Pavel Yosifovich (zodiaccon@live.com)
Administrators (ZODIAC\Administrators)
To change permissions, click Edit.
Edit...
Permissions for Account
Unknown(S-1-15-2-466767348-3739t Allow Deny
Full control ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓✓
For special permissions or advanced settings,
click Advanced.
Advanced
OK Cancel Apps
</details>

图 7-45 计算器的 AppContainer SID 对该文件夹具备完整权限

![](images/page_593_image_9.webp)

<details>
<summary>text_image</summary>

System32 Properties
General Sharing Security Previous Versions
Object name C:\Windows\System32
Group or user names
ALL RESTRICTED APP PACKAGES
CREATOR OWNER
SYSTEM
To change permissions, click Edit
Permissions for ALL APPLICATION
PACKAGES Allow Deny
Full control
Modify
Read & execute ✓
List folder contents ✓
Read ✓
Write ✓
For special permissions or advanced settings,
click Advanced
Advanced
OK Cancel Apply
</details>

图 7-46 执行操作（5）后的界面

也可以使用 Sysinternals 提供的命令行工具 AccessChk 查看这些信息。

## 实验:查看 AppContainer 的原子表

原子表（atom table）是一种整数到字符串的散列表，窗口系统会将其用于很多与标识有关的用途，例如 Window 类注册（RegisterClassEx）和自定义 Windows 消息。AppContainer 专用的原子表可通过内核模式调试器查看，步骤如下。

(1) 启动计算器应用, 打开 WinDbg 进行本地内核调试。
(2) 查找计算器进程。

```asm
lkd> !process 0 1 calculator.exe
PROCESS ffff828cc9ed1080
    SessionId: 1  Cid: 4bd8     Peb: d040bbc000 ParentCid: 03a4
DeepFreeze
    DirBase: 5fccaa000  ObjectTable: ffff950ad9fa2800 HandleCount:
<Data Not Accessible>
    Image: Calculator.exe
    VadRoot ffff828cd2c9b6a0 Vads 168 Clone 0 Private 2938. Modified 3332.
Locked 0.
    DeviceMap ffff950aad2cd2f0
    Token                                      ffff950adb313060
...
```

(3) 在令牌值下可以看到下列表达式。

```txt
lkd> r? @$t1 = @$t0->NumberOfBuckets
lkd> r? @$t0 = (nt!_RTL_ATOM_TABLE*) ((nt!_token*)0xffff950adb313060)-
>LowboxNumberEntry->AtomTable
lkd> .for (r @$t3 = 0; @$t3 < @$t1; r @$t3 = @$t3 + 1) { ?? (wchar_t*)@$t0-
>Buckets[@$t3]->Name }
wchar_t * 0xffff950a'ac39b78a
  "Protocols"
wchar_t * 0xffff950a'ac17b7aa
  "Topics"
wchar_t * 0xffff950a'b2fd282a
  "TaskbarDPI_Deskband"
wchar_t * 0xffff950a'b3e2b47a
  "Static"
wchar_t * 0xffff950a'b3c9458a
  "SysTreeView32"
wchar_t * 0xffff950a'ac34143a
  "UxSubclassInfo"
wchar_t * 0xffff950a'ac5520fa
  "StdShowItem"
wchar_t * 0xffff950a'abc6762a
  "SysSetRedraw"
wchar_t * 0xffff950a'b4a5340a
  "UIA_WindowVisibilityOverridden"
wchar_t * 0xffff950a'ab2c536a
  "True"
...
wchar_t * 0xffff950a'b492c3ea
  "tooltips_class"
wchar_t * 0xffff950a'ac23f46a
  "Save"
wchar_t * 0xffff950a'ac29568a
```

```csv
"MSDraw"
wchar_t * 0xffff950a'ac54f32a
"StdNewDocument"
wchar_t * 0xffff950a'b546127a
"{FB2E3E59-B442-4B5B-9128-2319BF8DE3B0}"
wchar_t * 0xffff950a'ac2e6f4a
"Status"
wchar_t * 0xffff950a'ad9426da
"ThemePropScrollBarCtl"
wchar_t * 0xffff950a'b3edf5ba
"Edit"
wchar_t * 0xffff950a'ab02e32a
"System"
wchar_t * 0xffff950a'b3e6c53a
"MDIClient"
wchar_t * 0xffff950a'ac17a6ca
"StdDocumentName"
wchar_t * 0xffff950a'ac6cbeea
"StdExit"
wchar_t * 0xffff950a'b033c70a
"{C56C5799-4BB3-7FAE-7FAD-4DB2F6A53EFF}"
wchar_t * 0xffff950a'ab0360fa
"MicrosoftTabletPenServiceProperty"
wchar_t * 0xffff950a'ac2f8fea
"OLEsystem"
```

## 2. AppContainer 的能力

如上所述，UWP 应用程序对访问权限的限制非常严格。那么举例来说，Microsoft Edge 应用程序是如何能够解析本地文件系统并打开用户文档文件夹中的 PDF 文件的？类似地，音乐应用是如何播放音乐目录中的 MP3 文件的？无论是通过内核访问检查直接实现，还是使用代理（令牌），关键在于能力 SID。下面来看看能力来自哪里，如何创建，又会在何时使用。

首先，UWP 开发者需要创建应用程序清单来指定有关应用程序的各类细节，例如包名称、徽标、资源、支持的设备等。能力管理的一个重要元素在于清单中的能力列表。例如，我们可以看看 Cortana 的应用程序清单，该清单文件为 %SystemRoot%\SystemApps\Microsoft.Windows.Cortana\_cw5n1h2txywey\AppxManifest.xml。

```xml
<Capabilities>
    <wincap:Capability Name="packageContents"/>
    <!-- Needed for resolving MRT strings -->
    <wincap:Capability Name="cortanaSettings"/>
    <wincap:Capability Name="cloudStore"/>
    <wincap:Capability Name="visualElementsSystem"/>
    <wincap:Capability Name="perceptionSystem"/>
    <Capability Name="internetClient"/>
    <Capability Name="internetClientServer"/>
    <Capability Name="privateNetworkClientServer"/>
    <uap:Capability Name="enterpriseAuthentication"/>
    <uap:Capability Name="musicLibrary"/>
    <uap:Capability Name="phoneCall"/>
    <uap:Capability Name="picturesLibrary"/>
```

```xml
    <uap:Capability Name="sharedUserCertificates"/>
    <rescap:Capability Name="locationHistory"/>
    <rescap:Capability Name="userDataSystem"/>
    <rescap:Capability Name="contactsSystem"/>
    <rescap:Capability Name="phoneCallHistorySystem"/>
    <rescap:Capability Name="appointmentsSystem"/>
    <rescap:Capability Name="chatSystem"/>
    <rescap:Capability Name="smsSend"/>
    <rescap:Capability Name="emailSystem"/>
    <rescap:Capability Name="packageQuery"/>
    <rescap:Capability Name="slapiQueryLicenseValue"/>
    <rescap:Capability Name="secondaryAuthenticationFactor"/>
    <DeviceCapability Name="microphone"/>
    <DeviceCapability Name="location"/>
    <DeviceCapability Name="WiFiControl"/>
</Capabilities>
```

在这个列表中可以看到很多类型的项。例如 Capability 项包含了与最初在 Windows 8 中实现的能力集相互关联的知名 SID。它们的名称以 SECURITY\_CAPABILITY\_开头，例如 SECURITY\_CAPABILITY\_INTERNET\_CLIENT，同时也是 APPLICATION PACKAGE AUTHORITY 能力 RID 的一部分。因此我们就可以获得一个可以用字符串格式表示为 S-1-15-3-1 的 SID。

其他项均使用了 uap、rescap 和 wincap 前缀。其中之一（rescap）代表受限制的能力。使用这些能力的应用需要经过微软与客户的特殊批准才能发布到商店。以 Cortana 为例，它就包含了诸如访问手机短信、邮件、联系人、位置和用户数据的能力。另一方面，Windows 能力则是指为 Windows 和系统应用程序保留的能力。通过商店发布的应用程序无法使用这些能力。最后，UAP 能力是指任何人都可以向商店申请的标准能力（UAP 是 UWP 的曾用名）。

与需要映射至硬编码 RID 的第一组能力不同，后面这些能力是以不同方式实现的。这避免了必须不断维护知名 RID 列表。相反，在这种模式下，我们可以随时全面定制和更新能力。为此只需要获取能力字符串，将其转换为全部字母大写的形式，并对产生的字符串计算 SHA-2 散列，类比来看，正如 AppContainer 包 SID 恰好是包绰号的 SHA-2 散列一样。再次提醒，SHA-2 散列长度为 32 字节，因此每个能力可以获得 8 个 RID，随后还有一个知名的 SECURITY\_CAPABILITY\_BASE\_RID(3)。

最后，你可能注意到还有几个 DeviceCapability 项。这些代表 UWP 应用程序需要访问的设备类，同样可通过知名字符串（如前文提到的那些）或直接通过设备类 GUID 加以标识。SID 的创建并未使用前文提过的两种方法，而是使用了第三种方法！对于此类能力，会将 GUID 转换为二进制格式，随后向外映射（map out）至 4 个 RID（每个 GUID 有 16 字节）。另外，如果指定了知名的名称，则需要首先将其转换为 GUID。这是通过查找注册表 HKLM\Software\Microsoft\Windows\CurrentVersion\DeviceAccess\CapabilityMappings 键实现的，该键包含与设备能力有关的注册表键列表，以及映射至这些能力的 GUID 列表。随后 GUID 便会转换为我们所看到的 SID。

在将所有这些能力编码到令牌的过程中，我们还用到下列两条规则。

（1）上一个实验中我们可能已经注意到，每个 AppContainer 令牌包含自己的、以能力形式编码的包 SID。该 SID 可用于供能力系统通过常见的安全检查针对特定应用进行特殊的锁定访问，而无须分别获取并验证包 SID。

（2）在常规的 8 个能力散列 RID 之前，每个能力会使用 SECURITY\_CAPABILITY\_APP\_RID(1024) RID 作为额外的子机构重编码为组 SID。

在将能力编码到令牌后，系统中的不同组件将读取令牌来判断是否应该允许AppContainer所要执行的操作。大家会发现，大部分这些API都未提供文档，因为与UWP应用程序的通信和互操作目前尚未得到官方支持，这个任务最好交给Broker服务、内置驱动程序或内核组件处理。例如，内核和驱动程序可以使用RtlCapabilityCheck API验证对某些硬件接口或API的访问。

举例来说，电源管理器在允许 AppContainer 关闭屏幕的请求前，可检查 ID\_CAP\_SCREENOFF 能力。蓝牙端口驱动程序可检查 bluetoothDiagnostics 能力，应用程序标识驱动程序可通过 enterpriseDataPolicy 能力检查对企业数据保护（Enterprise Data Protection, EDP）的支持情况。在用户模式下，则可使用已经提供了文档的 CheckTokenCapability API，不过它必须知道能力 SID，而非名称（不过未提供文档的 RtlDeriveCapabilitySidFromName 可以生成该 SID）。另一个选项是未提供文档的 CapabilityCheck API，它可以接受字符串。

最后，很多 RPC 服务会利用 RpcClientCapabilityCheck API，这是一种助手函数，可以处理令牌获取方面的工作，只需要向它提供能力字符串。该函数主要被很多与 WinRT 有关的服务和代理（broker）使用，可以借助 RPC 与 UWP 客户端应用程序通信。

## 实验:查看 AppContainer 的能力

为了清晰地展示所有这些能力的组合以及它们在令牌中的数量，我们可以看看类似Cortana这种复杂应用的能力。之前已经展示了它的清单，因此可以将清单内容与图7-47进行对比。首先，可以看看 SearchUI.exe 属性窗口 Security 选项卡显示的下列内容（按照 Flags 列排序）。

![](images/page_597_image_9.webp)

<details>
<summary>text_image</summary>

Search Utilities: ST/2B Properties
Image Performance Performance Graph Disk and Network GPU Graph Threads
TCP/IP Security Environment Job Strings
User: ZODIAC\CS35010
SID: S-1-5-21-3537846094-3055369412-2967912182-1001
Session: 1 Logon Session: 1b429a
Virtualized: No Protected: No
Group Flags
S-1-15-2-1861897761-1695161497-2927542615-642690995... AppContainer
APPLICATION PACKAGE AUTHORITY\Software and hardware c... Capability
APPLICATION PACKAGE AUTHORITY\Your home or work net... Capability
APPLICATION PACKAGE AUTHORITY\Your Internet connection Capability
APPLICATION PACKAGE AUTHORITY\Your internet connection... Capability
APPLICATION PACKAGE AUTHORITY\Your music library Capability
APPLICATION PACKAGE AUTHORITY\Your pictures library Capability
APPLICATION PACKAGE AUTHORITY\Your Windows credentials Capability
S-1-15-3-1024-1216833578-114521899-3977640588-13431... Capability
S-1-15-3-1024-128185722-850430189-1529384825-139260... Capability
S-1-15-3-1024-1962849891-688487262-3571417821-36286... Capability
S-1-15-3-1024-2210865643-3515987149-1329579022-3761... Capability
S-1-15-3-1024-2357373614-1717914693-1151184220-2820... Capability
S-1-15-3-1024-2442212369-1516598453-2330995131-3469 Capability
Group SID: n/a
Privilege Flags
SeChangeNotifyPrivilege Default Enabled
SelIncreaseWorkingSetPrivilege Disabled
SeShutdownPrivilege Disabled
SeTimeZonePrivilege Disabled
SeUndockPrivilege Disabled
Permissions
OK Cancel
</details>

图 7-47 Security 窗口

显然，Cortana 获得了很多能力，清单中列出的能力都被获取了。一些能力最早出现在 Windows 8 中，对应了一些已知的函数，例如 IsWellKnownSid，对于它们，Process Explorer 会显示友好的名称。其他能力只显示了 SID，因为它们可能代表了散列或 GUID，下文将会讨论这个问题。

为了进一步了解创建 UWP 进程的包所涉及的详细信息，我们可以使用本书随附资源提供的 UWPList 工具。该工具可以显示系统中的所有沉浸式进程，或通过指定 ID 显示单个进程。

```txt
C:\WindowsInternals>UwpList.exe 3728
List UWP Processes - version 1.1 (C)2016 by Pavel Yosifovich

Building capabilities map... done.

Process ID: 3728
-------------------
Image name: C:\Windows\SystemApps\Microsoft.Windows.Cortana_cw5n1h2txyewy\SearchUI.exe
Package name: Microsoft.Windows.Cortana
Publisher: CN=Microsoft Windows, O=Microsoft Corporation, L=Redmond, S=Washington, C=US
Published ID: cw5n1h2txyewy
Architecture: Neutral
Version: 1.7.0.14393
AppContainer SID: S-1-15-2-1861897761-1695161497-2927542615-642690995-327840285-2659745135-2630312742
Lowbox Number: 3
Capabilities: 32
cortanaSettings (S-1-15-3-1024-1216833578-114521899-3977640588-1343180512-2505059295-473916851-3379430393-3088591068) (ENABLED)
visualElementsSystem (S-1-15-3-1024-3299255270-1847605585-2201808924-710406709-3613095291-873286183-3101090833-2655911836) (ENABLED)
perceptionSystem (S-1-15-3-1024-34359262-2669769421-2130994847-3068338639-3284271446-2009814230-2411358368-814686995) (ENABLED)
internetClient (S-1-15-3-1) (ENABLED)
internetClientServer (S-1-15-3-2) (ENABLED)
privateNetworkClientServer (S-1-15-3-3) (ENABLED)
enterpriseAuthentication (S-1-15-3-8) (ENABLED)
musicLibrary (S-1-15-3-6) (ENABLED)
phoneCall (S-1-15-3-1024-383293015-3350740429-1839969850-1819881064-1569454686-4198502490-78857879-1413643331) (ENABLED)
picturesLibrary (S-1-15-3-4) (ENABLED)
sharedUserCertificates (S-1-15-3-9) (ENABLED)
locationHistory (S-1-15-3-1024-3029335854-3332959268-2610968494-1944663922-1108717379-267808753-1292335239-2860040626) (ENABLED)
userDataSystem (S-1-15-3-1024-3324773698-3647103388-1207114580-2173246572-4287945184-2279574858-157813651-603457015) (ENABLED)
contactsSystem (S-1-15-3-1024-2897291008-3029319760-3330334796-465641623-3782203132-742823505-3649274736-3650177846) (ENABLED)
phoneCallHistorySystem (S-1-15-3-1024-2442212369-1516598453-2330995131-3469896071-605735848-2536580394-3691267241-2105387825) (ENABLED)
appointmentsSystem (S-1-15-3-1024-2643354558-482754284-283940418-2629559125-2595130947-547758827-818480453-1102480765) (ENABLED)
chatSystem (S-1-15-3-1024-2210865643-3515987149-1329579022-3761842879-3142652231
```

```txt
371911945-4180581417-4284864962) (ENABLED)
smsSend (S-1-15-3-1024-128185722-850430189-1529384825-139260854-329499951-
1660931883-3499805589-3019957964) (ENABLED)
emailSystem (S-1-15-3-1024-2357373614-1717914693-1151184220-2820539834-3900626439-
4045196508-2174624583-3459390060) (ENABLED)
packageQuery (S-1-15-3-1024-1962849891-688487262-3571417821-3628679630-802580238-
1922556387-206211640-3335523193) (ENABLED)
slapiQueryLicenseValue (S-1-15-3-1024-3578703928-3742718786-7859573-1930844942-
2949799617-2910175080-1780299064-4145191454) (ENABLED)
S-1-15-3-1861897761-1695161497-2927542615-642690995-327840285-2659745135-2630312742
(ENABLED)
S-1-15-3-787448254-1207972858-3558633622-1059886964 (ENABLED)
S-1-15-3-3215430884-1339816292-89257616-1145831019 (ENABLED)
S-1-15-3-3071617654-1314403908-1117750160-3581451107 (ENABLED)
S-1-15-3-593192589-1214558892-284007604-3553228420 (ENABLED)
S-1-15-3-3870101518-1154309966-1696731070-4111764952 (ENABLED)
S-1-15-3-2105443330-1210154068-4021178019-2481794518 (ENABLED)
S-1-15-3-2345035983-1170044712-735049875-2883010875 (ENABLED)
S-1-15-3-3633849274-1266774400-1199443125-2736873758 (ENABLED)
S-1-15-3-2569730672-1095266119-53537203-1209375796 (ENABLED)
S-1-15-3-2452736844-1257488215-2818397580-3305426111 (ENABLED)
```

输出结果显示了包全名、可执行目录、AppContainer SID、发行商信息、版本以及能力列表。此外还会显示 LowBox 编号，这实际上是该应用的本地索引。

最后，我们可以在内核模式调试器中通过!token 命令检查这些属性。

一些 UWP 应用是可信的，虽然它们像其他 UWP 应用一样使用 Windows Runtime 平台，但不在 AppContainer 内部运行，且完整性级别高于 “低”，例如系统设置应用 (%SystemRoot%\ImmersiveControlPanel\SystemSettings.exe)。不过这也很合理，毕竟设置应用必须能对系统进行改动，而这些改动是无法通过 AppContainer 承载的进程实现的。如果检查它的令牌，我们会发现 3 个相同的属性:PKG、SYSAPPID 和 PKGHOSTID。这也确认了它依然是打包的应用程序，尽管其中并不包含 AppContainer 令牌。

## 3. AppContainer 和对象命名空间

桌面应用程序可以通过名称很轻松地共享内核对象。例如假设进程 A 调用 CreateEvent(Ex)，使用 MyEvent 为名创建了一个事件对象，随后可以获得一个句柄，稍后即可借此操作该事件对象。运行在同一个会话中的进程 B 可以用相同的名称，即 MyEvent 调用 CreateEvent(Ex) 或 OpenEvent，并且（假设进程 B 具备必要的权限，如果运行在同一个会话中，通常该假设均可成立）针对相同的底层事件对象获得了另一个句柄。随后，如果进程 A 针对该事件对象调用 SetEvent，而同时进程 B 在针对自己的进程句柄调用 WaitForSingleObject 时被阻塞，进程 B 的等待线程将会被释放，因为这是同一个事件对象。这种共享得以生效，原因在于命名对象实际上被创建在对象管理器的\Sessions\x\BaseNamedObjects 目录下，例如图 7-48 所示的就是使用 Sysinternals 的 WinObj 工具查看的结果。

此外，桌面应用可以用带 Global\前缀的名称在会话之间共享对象。这样即可在会话 0 的对象目录，即\BaseNamedObjects 下创建对象，如图 7-48 所示。

AppContainer 进程具有自己的根对象命名空间:\Sessions\x\AppContainerNamedObjects\ &lt;AppContainerSID&gt;。由于每个 AppContainer 的 AppContainer SID 各异，因此两个 UWP 应用无法共享内核对象。AppContainer 进程也无法在会话 0 对象命名空间中创建命名的内核对象。图 7-49 显示了 Windows UWP 计算器应用的对象管理器目录。

![](images/page_600_image_3.webp)

<details>
<summary>text_image</summary>

File View Help
ArcName
BaseNamedObjects
Callback
Device
Driver
FileSystem
GLOBAL?1
KernelObjects
KnownDils
KnownDils32
NLS
ObjectTypes
RPC Contrci
Security
Sessions
0
1
AppContainerNamedObjects
BaseNamedObjects
DosDevices
Windows
BNOLINKS
Windows
Name / 
IECompat!Mutex
.NET CLR Data_Perf_Library_Lock_PID_2498
.NET CLR Data_Perf_Library_Lock_PID_4b50
.NET CLR Data_Perf_Library_Lock_PID_50dc
.NET CLR Networking 4.0.0.0_Perf_Library_Lock_PID_2498
.NET CLR Networking 4.0.0.0_Perf_Library_Lock_PID_4b50
.NET CLR Networking 4.0.0.0_Perf_Library_Lock_PID_50dc
.NET CLR Networking_Perf_Library_Lock_PID_2498
.NET CLR Networking_Perf_Library_Lock_PID_4b50
.NET CLR Networking_Perf_Library_Lock_PID_50dc
.NET Data Provider for Oracle_Perf_Library_Lock_PID_2498
.NET Data Provider for Oracle_Perf_Library_Lock_PID_4b50
.NET Data Provider for Oracle_Perf_Library_Lock_PID_50dc
.NET Data Provider for SqlServer_Perf_Library_Lock_PID_2498
.NET Data Provider for SqlServer_Perf_Library_Lock_PID_4b50
.NET Data Provider for SqlServer_Perf_Library_Lock_PID_50dc
.NET Memory Cache 4.0_Perf_Library_Lock_PID_2498
.NET Memory Cache 4.0_Perf_Library_Lock_PID_4b50
.NET Memory Cache 4.0_Perf_Library_Lock_PID_50dc
.NETFramework_Perf_Library_Lock_PID_2498
.NETFramework_Perf_Library_Lock_PID_4b50
.NETFramework_Perf_Library_Lock_PID_50dc
014B5A6E_F1C6_4789_A4E3_3472268F8E44:McAfee EndPoint Encrypt...
10ACB_GETTING_DATA10_S-1-5-5-0-1786264
10FM_ACB_S-1-5-5-0-1786264
10FM_ACBED_S-1-5-5-0-1786264
10MU_ACB10_S-1-5-5-0-1786264
10MU_ACBPIDS_S-1-5-5-0-1786264
15837OFF-9OF8-49d2-8FA4-F1D1470161BC
17792subl_api_arecv
Type Mutant Mutant Mutant Mutant Mutant Mutant Mutant Mutant Mutant Mutant Mutant Mutant Event Section Section Mutant Mutant Section
</details>

图 7-48 命名对象的对象管理器目录

![](images/page_600_image_5.webp)

<details>
<summary>text_image</summary>

File View Help
Device
Driver
FileSystem
GLOBAL??
KemelObjects
KnownDlls
KnownDlls32
NLS
ObjectTypes
RPC Control
Security
Sessions
0
1
AppContainerNamedObjects
S-1-15-2-1063257880-1914585122-1954150059-
S-1-15-2-155514346-2573954481-755741238-16-
S-1-15-2-1609473798-1231923017-684268153-4-
S-1-15-2-1861897761-1695161497-2927542615-
S-1-15-2-2040986369-264322980-3882385089-1:
S-1-15-2-2226957697-3030467180-2301525-424-
S-1-15-2-2246530975-808720366-1776470054-2-
S-1-15-2-2551677095-2355568638-4209445997-
S-1-15-2-2967553933-3217682302-2494645345-
S-1-15-2-350187224-1905355452-1037786396-3
S-1-15-2-4159522205-3718366397-1353898457-
S-1-15-2-466767348-3739614953-2700836392-1
RPC Control
BaseNamedObjects
DosDevices
Windows
BNOLINKS
Windows
Name Type SymLink
[CoreUI]-PID(11128)-TID(13008) 4567ada3-1560-4661-aab0-sfz12242...
[CoreUI]-PID(11128)-TID(13008) 57622c35-efae-4ac5-a0fc-a2f288e76...
AnimationsComplete Event
App_CE_00002b78 Event
App_QS_00002b78 Semaphore
ApplicationService:2b78Microsoft.WindowsCalculator_8wekyb3d8b...
BuildTreeServiceDrained Event
ComTaskPool:11128 Semaphore
DeferredAnimationOperationsComplete Event
FontDownloadsIdle Event
Global SymbolicLink \BaseNamedObjects
HasAnimations Event
HasBuildTreeWorks Event
HasDeferredAnimationOperations Event
HWNDInterface:60call Section
ImageDecodingIdle Event
KeyboardInputReceived Event
Local SymbolicLink \Sessions\AppContainne
PageNavigationComplete Event
PopupMenuCommandInvoked Event
RootVisualReset Event
Session SymbolicLink \Sessions\AppContainne
SessionImmersiveColorMutex Mutant
SessionImmersiveColorPreference Section
SMO:11128:120:WilError_01 Mutant
SMO:11128:120:WilError_01_p0 Semaphore
SMO:11128:120:WilError_01_p0h Semaphore
</details>

图 7-49 Windows UWP 计算器应用的对象管理器目录

如果 UWP 应用需要共享数据，可以使用明确定义的合约（contract），这些合约由 Windows Runtime 管理。（详情请参阅 MSDN 文档。）

在桌面应用和 UWP 应用之间可以共享内核对象，这通常是通过 Broker 服务实现的。例如在从文件选择器（file picker）Broker 中请求访问“文档”文件夹中的文件（并对相应能力进行验证）时，UWP 应用可以获得一个文件句柄，借此即可直接读写文件而无须来回封送请求。为了实现这一点，Broker 会直接在 UWP 应用程序的句柄表中为自己获得的文件句柄创建副本。（有关句柄副本的内容见卷 2 第 8 章。）为了更进一步地简化这个过程，ALPC 子系统（同样详见第 8 章）可以通过这种方式借助 ALPC 句柄属性自动传输句柄。而远程过程调用（RPC）服务可以使用 ALPC 作为底层协议，并将该功能用在自己的接口中。IDL 文件中可封送的句柄会通过这种方式传递给 ALPC 子系统。

在官方的 Broker RPC 服务之外，桌面应用可以正常创建命名（或未命名）对象，随后使用 DuplicateHandle 函数手动将句柄注入 UWP 进程的同一个对象中。能够这样做的原因在于，桌面应用通常运行在中完整性级别下，因此在将句柄复制到 UWP 进程的过程中不会遇到任何阻碍，但反过来就不行了。

![](images/page_601_image_5.webp)

注意 桌面应用和 UWP 应用之间的通信通常并非必需的，因为商店应用不能具备提供助手作用（companion）的桌面应用，也不能指望设备中会存在这样的应用。将句柄注入 UWP 应用的能力可能还被用于一些特殊情况下，例如使用 Desktop Bridge（Centennial）将桌面应用转制为 UWP 应用，并与其他已知存在的桌面应用通信。

## 4.AppContainer的句柄

在典型的 Win32 应用程序中，会话本地和全局 BaseNamedObjects 目录的存在可由 Windows 子系统来担保，Windows 子系统会在系统引导和创建会话时创建这些目录。然而 AppContainerBaseNamedObjects 目录实际上是由所启动的应用程序自身创建的。在 UWP 激活的过程中，将由受信任的 DComLaunch 服务负责创建，但也别忘了，并非所有 AppContainers 都必须捆绑至 UWP，因此也可以由恰当的进程创建属性手动创建。（有关具体使用哪个属性的详细信息请参阅第 3 章。）这种情况下，不受信任的应用程序也有可能创建对象目录（并在其中创建所需的符号链接），借此这个应用程序就可以关闭下层 AppContainer 应用程序的句柄。即使没有什么恶意的意图，此时最初启动的应用程序也可能会退出，并导致自己的句柄被清理，以及与 AppContainer 有关的对象目录被销毁。为避免出现这种情况，AppContainer 令牌能够存储一个句柄数组，并可保证在使用该令牌的任何应用程序的完整生命周期内，这个句柄数组都会一直存在。这些句柄最初是在创建 AppContainer 令牌时（通过 NtCreateLowBoxToken）传入的，也会和内核句柄一样进行复制。

与每个 AppContainer 的原子表类似，我们还需要一种特殊的 SEP\_CACHED\_HANDLES\_ENTRY 结构，不过这个结构会基于用户登录会话结构中所存储的散列表来创建。（有关登录会话的详细介绍见 7.10 节。）这个结构包含了一个由创建 AppContainer 令牌时复制的内核句柄组成的数组。如果（因为应用程序退出导致）该令牌被销毁，或如果用户注销（会导致整个登录会话被销毁），这些句柄也会被关闭。

## 实验:查看令牌存储的句柄

若要查看令牌存储的句柄，请执行如下操作。

(1) 运行计算器并启动本地内核调试。

(2) 搜索 Calculator 进程。

```txt
lkd> !process 0 1 calculator.exe
PROCESS ffff828cc9ed1080
    SessionId: 1 Cid: 4bd8     Peb: d040bbc000 ParentCid: 03a4
DeepFreeze
    DirBase: 5fccaa000 ObjectTable: ffff950ad9fa2800 HandleCount:
<Data Not Accessible>
    Image: Calculator.exe
    VadRoot ffff828cd2c9b6a0 Vads 168 Clone 0 Private 2938. Modified 3332.
Locked 0.
    DeviceMap ffff950aad2cd2f0
    Token                                ffff950adb313060
    ElapsedTime                          1 Day 08:01:47.018
    UserTime                          00:00:00.015
    KernelTime                          00:00:00.031
    QuotaPoolUsage[PagedPool]        465880
    QuotaPoolUsage[NonPagedPool]      23288
    Working Set Sizes (now,min,max) (7434, 50, 345) (29736KB, 200KB, 1380KB)
    PeakWorkingSetSize                   11097
    VirtualSize                          303 Mb
    PeakVirtualSize                   314 Mb
    PageFaultCount                          21281
    MemoryPriority                    BACKGROUND
    BasePriority                        8
    CommitCharge                    4925
    Job                            ffff828cd4914060
```

(3) 使用 dt 命令转储令牌。(如果下方的第 3 和第 4 位非零, 记得为其添加掩码。)

```txt
1kd> dt nt!_token ffff950adb313060
+0x000 TokenSource : _TOKEN_SOURCE
+0x010 TokenId : _LUID
+0x018 AuthenticationId : _LUID
+0x020 ParentTokenId : _LUID
...
+0x0c8 TokenFlags : 0x4a00
+0x0cc TokenInUse : 0x1 ''
+0x0d0 IntegrityLevelIndex : 1
+0x0d4 MandatoryPolicy : 1
+0x0d8 LogonSession : 0xffff950a'b4bb35c0 _SEP_LOGON_SESSION_REFERENCEES
+0x0e0 OriginatingLogonSession : _LUID
+0x0e8 SidHash : _SID_AND_ATTRIBUTES_HASH
+0x1f8 RestrictedSidHash : _SID_AND_ATTRIBUTES_HASH
+0x308 pSecurityAttributes : 0xffff950a'e4ff57f0 _AUTHZBASEP_SECURITY_
ATTRIBUTES_INFORMATION
+0x310 Package : 0xffff950a'e00ed6d0 Void
+0x318 Capabilities : 0xffff950a'e8e8fbc0 _SID_AND_ATTRIBUTES
+0x320 CapabilityCount : 1
+0x328 CapabilitiesHash : _SID_AND_ATTRIBUTES_HASH
+0x438 LowboxNumberEntry : 0xffff950a'b3fd55d0 _SEP_LOWBOX_NUMBER_ENTRY
```

```txt
+0x440 LowboxHandlesEntry : 0xffff950a'e6ff91d0 _SEP_LOWBOX_HANDLES_ENTRY
+0x448 pClaimAttributes : (null)
...
```

（4）转储 LowboxHandlesEntry 成员。

```txt
1kd> dt nt!_sep_lowbox_handles_entry 0xffff950a'e6ff91d0
+0x000 HashEntry : _RTL_DYNAMIC_HASH_TABLE_ENTRY
+0x018 ReferenceCount : 0n10
+0x020 PackageSid : 0xffff950a'e6ff9208 Void
+0x028 HandleCount : 6
+0x030 Handles : 0xffff950a'e91d8490 -> 0xffffffff'800023cc Void
```

(5) 可以看到共有 6 个句柄，转储它们的值。

```txt
lkd> dq 0xffff950ae91d8490 L6
ffff950a'e91d8490 ffffffff'800023cc ffffffff'80001e80
ffff950a'e91d84a0 ffffffff'80004214 ffffffff'8000425c
ffff950a'e91d84b0 ffffffff'800028c8 ffffffff'80001834
```

(6) 我们可以看到, 这些句柄均为内核句柄, 也就是说, 句柄值始于 0xffffffff (64 位)。随后我们可以使用!handle 命令查看每个句柄。例如上述 6 个句柄中的两个, 其内容如下。可能提供自己的凭据提供程序，进而让用户通过指纹识别设备验证身份，并从一个加密的数据库中提取出用户的密码。凭据提供程序会被罗列在注册表 HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Authentication\Credential Providers 键下，其中每个子键可通过相应的 COM CLSID 标识出一个凭据提供程序类。（与其他任何 COM 类一样，CLSID 本身必须向 HKCR\CLSID 注册。）我们可以使用本书随附资源中提供的 CPIst.exe 工具按照 CLSID 列出凭据提供程序、友好名称以及实现的 DLL。

```txt
1kd> !handle ffffffff'80001e80

PROCESS ffff828cd71b3600
    SessionId: 1 Cid: 27c4 Peb: 3fdfb2f000 ParentCid: 2324
    DirBase: 80bb85000 ObjectTable: ffff950addabf7c0 HandleCount:
<Data Not Accessible>
    Image: windbg.exe

Kernel handle Error reading handle count.

80001e80: Object: ffff950ada206ea0 GrantedAccess: 0000000f (Protected)
(Inherit) (Audit) Entry: ffff950ab5406a00
Object: ffff950ada206ea0 Type: (ffff828cb66b33b0) Directory
    ObjectHeader: ffff950ada206e70 (new version)
        HandleCount: 1 PointerCount: 32770
        Directory Object: ffff950ad9a62950 Name: RPC Control

        Hash Address          Type            Name
        ---- ------           ----          -----
        23   ffff828cb6ce6950 ALPC Port
OLE376512B99BCCA5DE4208534E7732
1kd> !handle ffffffff'800028c8

PROCESS ffff828cd71b3600
    SessionId: 1 Cid: 27c4 Peb: 3fdfb2f000 ParentCid: 2324
    DirBase: 80bb85000 ObjectTable: ffff950addabf7c0 HandleCount: <Data
Not Accessible>
    Image: windbg.exe

Kernel handle Error reading handle count.

800028c8: Object: ffff950ae7a8fa70 GrantedAccess: 000f0001 (Audit) Entry:
ffff950acc426320
```

为保护 Winlogon 的地址空间，防止受到凭据提供程序中 bug 的影响而导致 Winlogon 进程崩溃（进而会导致系统崩溃，因为 Winlogon 是一个关键的系统进程），系统使用了另一个单独的 LogonUI.exe 进程负责加载凭据提供程序，并借此向用户显示 Windows 登录界面。该进程可在 Winlogon 需要向用户呈现用户界面时按需启动，并在操作完成后自动退出。如果 LogonUI.exe 出于任何原因崩溃，它还可以让 Winlogon 直接重新启动一个新的 LogonUI 进程。

Winlogon 是唯一一个拦截来自键盘的登录请求的进程。这些请求或通过 RPC 消息从 Win32k.sys 发出，而 Winlogon 会立即启动 LogonUI 进程显示登录所需的用户界面。在从凭据提供程序获取到用户名和密码后，Winlogon 会调用 Lsass 对企图登录的用户进行验证。如果用户验证通过，登录进程会代表该用户激活一个登录外壳（shell）。登录过程所涉及不同组件之间的交互如图 7-51 所示。

![](images/page_604_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph LSASS ["LSASS"]
    direction TB
  LSA["LSA Server"] --> Kerberos_Msvc1_0
  Kerberos_Msvc1_0 --> Kerberos["Kerberos密钥分发中心服务"]
  Kerberos_Msvc1_0 --> ActiveDirectory["Active Directory Server"]
  Kerberos_Msvc1_0 --> SAMServer["SAM Server"]
  ActiveDirectory --> ActiveDirectoryDB["(Active Directory)"]
  SAMServer --> SAMDB["(SAM)"]
  NetLogon["NetLogon\n服务"] --> Network["Network"]
    ALPC["ALPC"] <--> LSA
  end
  Security["安全性"] --> LSA
  Network --> Network
  LSA --> Security
  SAMDB --> Network
  SAMServer --> ActiveDirectoryDB
```
</details>

图 7-51 登录所涉及不同组件之间的交互

除了支持备选的凭据提供程序，LogonUI 还可加载为执行辅助身份验证所需的其他网络提供程序 DLL。借此即可通过多个网络提供程序在常规登录过程中一次性收集标识信息和身份验证信息。登录到 Windows 系统的用户可能还会同时向 Linux 服务器进行认证，随后该用户就可以从 Windows 计算机直接访问 UNIX 服务器上的资源，而无须额外进行身份验证。这种能力也算是一种形式的单一登录（single sign-on）。

## 7.10.1 Winlogon的初始化

在系统初始化过程中，任何用户应用程序被激活前，Winlogon 会执行下列步骤，以

确保一旦系统准备好接受用户交互，自己能够控制整个工作站。

（1）创建并打开一个代表键盘、鼠标和显示器的交互式窗口站（如对象管理器命名空间中的\Sessions\1\Windows\WindowStations\WinSta0）。Winlogon 会为这个窗口站创建一个安全描述符，该安全描述符有且只有一个 ACE，其中仅包含了 System SID。这个唯一安全描述符确保了除非明确获得 Winlogon 允许，任何进程都无法访问该工作站。
（2）创建并打开两个桌面:一个应用程序桌面（\Sessions\1\Windows\WinSta0\Default，也叫作交互式桌面）以及一个 Winlogon 桌面（\Sessions\1\Windows\WinSta0\Winlogon，也叫作安全桌面）。Winlogon 桌面也将建立必要的安全机制，仅 Winlogon 能够访问该桌面。另一个桌面可供 Winlogon 和用户访问。这种安排意味着当任何时候 Winlogon 桌面处于活动状态时，其他进程都无法访问与该桌面有关的任何活动代码或数据。Windows 使用该功能保护与密码有关的安全操作，以及桌面的锁定和解锁操作。
（3）在任何用户登录到计算机之前，仅 Winlogon 桌面可见。当用户登录后，按下 SAS 按键序列（默认为 Ctrl+Alt+Del 组合键）即可从默认桌面切换至 Winlogon 桌面并启动 LogonUI。（因此在按下 Ctrl+Alt+Del 组合键后，交互式桌面上显示的所有窗口看似都消失了，但关闭 Windows 安全性对话框后，这些窗口又会重新出现。）借助这样的设计，SAS 始终可以触发由 Winlogon 控制的安全桌面。
（4）调用 LsaRegisterLogonProcess 与 Lsass 建立一个 ALPC 连接。该连接可用于在登录、注销、密码操作过程中交换信息。
（5）为 Winlogon 注册 RPC 消息服务器，该服务器将监听来自 Win32k 的，有关 SAS、注销以及工作站锁定的通知。这种方法可以防止特洛伊木马程序在用户按下 SAS 按键序列后获得屏幕控制权。

## #

注意 Wininit 进程执行了类似上述第（1）和第（2）步的操作，借此可以会话 0 中运行的遗留交互式服务显示窗口，但 Wininit 并不执行其他操作，因为会话 0 不能用于用户登录。

## SAS 是如何实现的

SAS 是安全的，因为其他应用程序都无法拦截 Ctrl+Alt+Del 组合键，或阻止 Winlogon 接受该按键组合。Ctrl+Alt+Del 组合键是为 Win32k.sys 预留的，因此只要 Windows 输入系统 [在 Win32k 中以原始输入线程（raw input thread）的形式实现] 看到这样的组合，就会向持续监听此类通知的 Winlogon 的消息服务器发送一条 RPC 消息。映射至任何一个快捷键的按键组合，都只会发送给注册了该按键组合的进程，并且只有注册了该快捷键的线程才可以撤销这个注册，因此特洛伊木马应用程序无法撤销 Winlogon 注册的 SAS。

Windows 函数 SetWindowsHookEx 可以让应用程序安装挂接程序(hook procedure)，每当按下按键组合后都会调用该挂接程序，甚至会在处理快捷键之前调用，并能让挂接程序打断按键操作。然而 Windows 快捷键处理代码包含了针对 Ctrl+Alt+Del 按键组合的特殊设计，会对该快捷键禁用所有挂钩，因此这样的按键操作无法拦截。此外，如果交互式桌面被锁定，此时将只处理 Winlogon 所拥有的快捷键。

在初始化过程中，一旦 Winlogon 桌面创建完成，就会变为活动的桌面。当 Winlogon 桌面处于活动状态时，它将始终被锁定。只有在切换至应用程序桌面或屏幕保护程序桌面后，Winlogon 才会解锁自己的桌面。（仅 Winlogon 进程可以锁定或解锁桌面。）

## 7.10.2 用户登录的步骤

登录过程从用户按下 SAS 按键序列（Ctrl+Alt+Del 组合键）时开始。按下 SAS 按键序列后，Winlogon 将启动 LogonUI，由后者调用凭据提供程序以获得用户名和密码。Winlogon 还会为该用户创建一个唯一的本地登录 SID，并分配给这个桌面实例（键盘、屏幕、鼠标）。在调用 LsaLogonUser 的过程中，Winlogon 会将该 SID 传递给 Lsass。如果用户登录成功，该 SID 会包含在登录进程令牌中，这是为了保护对桌面的访问。例如，在另一个系统上使用同一个账户进行的登录，将无法针对第一台计算机的桌面进行写操作，因为第二个登录并不在第一个登录的桌面令牌中。

输入用户名和密码后，Winlogon 调用 Lsass 函数 LsaLookupAuthenticationPackage 获得一个指向身份验证包的句柄。身份验证包均罗列在注册表 HKLM\SYSTEM\CurrentControlSet\Control\Lsa 键下。Winlogon 会通过 LsaLogonUser 将登录信息传递给身份验证包。一旦身份验证包成功认证了用户，Winlogon 将继续执行该用户的登录过程。如果任何身份验证包都无法成功验证，登录过程将终止。

对于基于用户名/密码的交互式登录，Windows 使用了如下两个标准的身份验证包。

(1) MSV1\_0 未加入域的 Windows 系统默认使用的身份验证包为 MSV1\_0(Msv1\_0.dll), 该身份验证包实现了 LAN Manager 2 协议。Lsass 也会在域成员计算机上使用 MSV1\_0 认证 Windows 2000 之前的域, 以及无法找到域控制器进而无法进行身份验证的计算机。(从网络断开的计算机也属于后一种情况。)

(2) Kerberos Windows 域成员计算机使用 Kerberos 身份验证包 Kerberos.dll。Windows Kerberos 包会与域控制器上运行的 Kerberos 服务配合为 Kerberos 协议提供支持。该协议基于 Internet RFC 1510。

## 1. MSV1\_0

MSV1\_0 身份验证包可接受用户名以及密码的散列值，将请求发送至本地 SAM 并获取账户信息，例如密码散列、用户所属的组以及账户的任何限制。MSV1\_0 首先会检查账户限制，例如允许使用的时间或允许访问的类型。如果用户因为 SAM 数据库中的这些限制而无法登录，登录操作将会失败，MSV1\_0 会向 LSA 返回一个失败状态。

随后 MSV1\_0 会将密码散列和用户名与从 SAM 中获取的信息进行对比。对于缓存的域登录，MSV1\_0 会使用 Lsass 的相关函数访问缓存的信息，这些函数可用于从 LSA 数据库（注册表的 SECURITY 配置单元）存储并获取“秘密”。如果信息匹配，MSV1\_0 会为本次登录会话创建一个 LUID，调用 Lsass 创建登录会话，并将该唯一标识符与本次会话关联，随后传递所需信息最终为用户创建访问令牌。（访问令牌包含了用户的 SID、组 SID 以及分配的特权。）

![](images/page_606_image_11.webp)

注意 MSV1\_0 并不将用户的完整密码散列缓存在注册表中，因为这样会让能够从物理上访问计算机的人轻松破解用户的域账户，并访问该用户有权访问的所有加密文件和网络资源。实际上，MSV1\_0 只缓存了该散列的一半内容。缓存的半个散列足以验证用户的密码是否正确，但不足以访问 EFS 密钥以及证明用户在域中的身份，因为这些操作都需要完整的散列。

如果 MSV1\_0 需要使用远程系统认证身份，例如用户登录到 Windows 2000 以前的可信域时，MSV1\_0 会使用 Netlogon 服务与远程系统上的 Netlogon 实例通信。远程系统上的 Netlogon 可以与本系统上的 MSV1\_0 身份验证包交互，并将身份验证结果传递给执行登录操作的系统。

## 2. Kerberos

Kerberos 身份验证的基本控制流程与 MSV1\_0 类似。不过大部分情况下，域登录是从成员工作站或成员服务器进行的，而非从域控制器进行，因此在身份验证过程中，身份验证包必须能跨越网络进行通信。为此，身份验证包会通过 Kerberos TCP/IP 端口（88 端口）与域控制器上的 Kerberos 服务通信。实现 Kerberos 身份验证协议的 Kerberos 密钥分发中心（kerberos key distribution center）服务（Kdcsvc.dll）则在域控制器上的 Lsass 进程内运行。

在（使用 Active Directory 服务器 Ntdsa.dll）与 Active Directory 的用户账户对象验证过用户名和密码的散列后，Kdcsvc 会将域凭据返回给 Lsass，并由后者跨越网络将身份验证结果以及用户的域登录凭据返回给进行登录的系统（如果登录成功）。

![](images/page_607_image_6.webp)

注意 上述有关 Kerberos 身份验证的描述进行了大幅简化, 但已经涵盖了所涉及各种组件的作用。虽然 Kerberos 身份验证协议在 Windows 的分布式域安全性中扮演了重要角色, 但其细节已经超出了本书的范围。

在登录成功通过认证后，Lsass 会在本地策略数据库中查找允许该用户进行的访问，包括交互式、网络、批处理或服务进程。如果请求的登录类型与允许的访问不匹配，登录操作将被终止。Lsass 将清理自己的数据结构进而删除新创建的登录会话，随后将失败结果返回给 Winlogon，并由 Winlogon 向用户显示相应的信息。如果请求的访问是被允许的，Lsass 会额外添加相应的安全 ID（例如 Everyone、Interactive 等），随后在自己的策略数据库中检查该用户的所有 SID 所应授予的特权，并将这些特权加入用户的访问令牌中。

当 Lsass 汇总了所有必要信息后，它会调用执行体来创建访问令牌。执行体会为交互式或服务登录创建一个主访问令牌，并为网络登录创建模拟令牌。访问令牌成功创建后，Lsass 会为令牌创建副本，并创建一个可以传递给 Winlogon 的句柄，随后关闭自己的句柄。如果有必要，登录操作还可进行审核。随后 Lsass 将成功状态、到访问令牌的句柄、登录会话的 LUID 以及身份验证包所返回的配置文件信息（如果有的话）返回给 Winlogon。

## 实验:列出活动的登录会话

对于特定登录会话 LUID，只要至少存在一个令牌，Windows 就会将该登录会话视作活动的。我们可以使用 Sysinternals 提供的 LogonSessions 工具，借助 LsaEnumerateLogonSessions 函数（Windows SDK 提供了相关文档）列出所有活动的登录会话。

```txt
C:\WINDOWS\system32>logonsessions

LogonSessions v1.4 - Lists logon session information
Copyright (C) 2004-2016 Mark Russinovich
Sysinternals - www.sysinternals.com
```

```yaml
[0] Logon session 00000000:000003e7:
User name: WORKGROUP\ZODIAC$
Auth package: NTLM
Logon type: (none)
Session: 0
Sid: S-1-5-18
Logon time: 09-Dec-16 15:22:31
Logon server:
DNS Domain:
UPN:
```

```python
[1] Logon session 00000000:0000cdce:
    User name:
    Auth package: NTLM
    Logon type: (none)
    Session:      0
    Sid:          (none)
    Logon time: 09-Dec-16 15:22:31
    Logon server:
    DNS Domain:
    UPN:
```

```python
[2] Logon session 00000000:000003e4:
    User name:     WORKGROUP\ZODIAC$
    Auth package: Negotiate
    Logon type:   Service
    Session:         0
    Sid:               S-1-5-20
    Logon time:   09-Dec-16 15:22:31
    Logon server:
    DNS Domain:
    UPN:
```

```python
[3] Logon session 00000000:00016239:
    User name:     Window Manager\DWM-1
    Auth package: Negotiate
    Logon type:   Interactive
    Session:       1
    Sid:               S-1-5-90-0-1
    Logon time:   09-Dec-16 15:22:32
    Logon server:
    DNS Domain:
    UPN:
```

```python
[4] Logon session 00000000:00016265:
    User name:     Window Manager\DWM-1
    Auth package: Negotiate
    Logon type:   Interactive
    Session:       1
    Sid:               S-1-5-90-0-1
    Logon time:   09-Dec-16 15:22:32
    Logon server:
    DNS Domain:
    UPN:
```

```txt
[5] Logon session 00000000:000003e5:
```

```yaml
User name:     NT AUTHORITY\LOCAL SERVICE
Auth package: Negotiate
Logon type:    Service
Session:         0
Sid:               S-1-5-19
Logon time:   09-Dec-16 15:22:32
Logon server:
DNS Domain:
UPN:
```

```yaml
[8] Logon session 00000000:0005c203:
    User name:   NT VIRTUAL MACHINE\AC9081B6-1E96-4BC8-8B3B-C609D4F85F7D
    Auth package: Negotiate
    Logon type:   Service
    Session:      0
    Sid:          S-1-5-83-1-2895151542-1271406230-163986315-2103441620
    Logon time:   09-Dec-16 15:22:35
    Logon server:
    DNS Domain:
    UPN:
```

```txt
[9] Logon session 00000000:0005d524:
    User name:   NT VIRTUAL MACHINE\B37F4A3A-21EF-422D-8B37-AB6B0A016ED8
    Auth package: Negotiate
    Logon type:   Service
    Session:      0
    Sid:          S-1-5-83-1-3011463738-1110254063-1806382987-3631087882
    Logon time:   09-Dec-16 15:22:35
    Logon server:
    DNS Domain:
    UPN:
```

```txt
[12] Logon session 00000000:0429ab2c:
    User name:      IIS APPPOOL\DefaultAppPool
    Auth package:  Negotiate
    Logon type:   Service
    Session:       0
    Sid:           S-1-5-82-3006700770-424185619-1745488364-794895919-4004696415
    Logon time:   09-Dec-16 22:33:03
    Logon server:
    DNS Domain:
    UPN:
```

该工具可列出的与会话有关的信息包括与该会话关联的用户的 SID 和名称、会话使用的身份验证包以及登录时间。请注意上述输出结果中有关登录会话 2 和会话 9 所用的 Negotiate 身份验证包的信息，该验证包会尝试通过 Kerberos 或 NTLM 进行验证，具体选择哪个取决于针对此次身份验证请求最适合的情况。

会话的 LUID 会显示在每个会话中的 Logon Session 行内。借助（同样由 Sysinternals 提供的）Handle.exe 工具，我们可以找出代表特定登录会话的令牌。例如，若要查找上述登录会话 8 的令牌，可以运行下列命令。

```batch
C:\WINDOWS\system32>handle -a 5c203
```

```txt
Nthandle v4.1 - Handle viewer
Copyright (C) 1997-2016 Mark Russinovich
Sysinternals - www.sysinternals.com

System          pid: 4     type: Directory    1274: \Sessions\0\
DosDevices\00000000-0005c203
lsass.exe       pid: 496   type: Token      D7C: NT VIRTUAL MACHINE\
AC9081B6-1E96-4BC8-8B3B-C609D4F85F7D:5c203
lsass.exe       pid: 496   type: Token      2350: NT VIRTUAL MACHINE\
AC9081B6-1E96-4BC8-8B3B-C609D4F85F7D:5c203
lsass.exe       pid: 496   type: Token      2390: NT VIRTUAL MACHINE\
AC9081B6-1E96-4BC8-8B3B-C609D4F85F7D:5c203
svchost.exe       pid: 900   type: Token      804: NT VIRTUAL MACHINE\
AC9081B6-1E96-4BC8-8B3B-C609D4F85F7D:5c203
svchost.exe       pid: 1468   type: Token      10EC: NT VIRTUAL MACHINE\
AC9081B6-1E96-4BC8-8B3B-C609D4F85F7D:5c203
vmms.exe       pid: 4380   type: Token      A34: NT VIRTUAL MACHINE\
AC9081B6-1E96-4BC8-8B3B-C609D4F85F7D:5c203
vmcompute.exe       pid: 6592   type: Token      200: NT VIRTUAL MACHINE\
AC9081B6-1E96-4BC8-8B3B-C609D4F85F7D:5c203
vmwp.exe       pid: 7136   type: WindowStation 168: \Windows\WindowStations\
Service-0x0-5c203$
vmwp.exe       pid: 7136   type: WindowStation 170: \Windows\WindowStations\
Service-0x0-5c203$
```

随后 Winlogon 会查找注册表 HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon 键下的 Userinit 值，无论该值包含什么字符串，均会创建一个进程运行其中的内容。（例如这个值可能是由逗号分隔的多个 EXE。）其默认值为 Userinit.exe，它负责加载用户配置文件并创建一个进程来运行注册表 HKCU\SOFTWARE\Microsoft\Windows NT\Current Version\Winlogon 键下的 Shell 值列出的任何内容（如果该值存在的话）。不过该值默认并不存在。如果不存在，Userinit.exe 会对 HKLM\SOFTWARE\Microsoft\Windows NT\Current Version\Winlogon\Shell（默认值为 Explorer.exe）执行相同操作。随后 Userinit 会退出（因此在 Process Explorer 中可以看到，Explorer.exe 似乎并没有父进程。）有关用户登录过程中上述步骤的内容见卷 2 第 11 章。

## 7.10.3 可保证的身份验证

基于密码的身份验证有一个基本问题:密码可能被泄露或盗取，进而被恶意的第三方使用。Windows 提供了一种机制，可以追踪用户通过系统进行身份验证的强度，如果发现用户身份验证的方式不够安全，就可以保护一些对象使其无法被用户访问。（例如智能卡身份验证就被视作一种比密码身份验证安全性更强的方式。）

在加入域的系统中，域管理员可以在用户身份验证所用证书（例如智能卡或硬件安全令牌）中的对象标识符（OID，代表特定对象类型的唯一数字字符串），以及用户通过系统成功验证身份后被放置到用户访问令牌中的SID之间指定映射关系。对象DACL中的ACE可以指定用户令牌中必须包含该SID，只有这样才能允许用户访问该对象。从技术上来看，这是一种组声明（group claim）。换句话说，用户声明了自己在特定组中的成员关系，进而基于声明的身份验证机制会授予针对特定对象的某些访问权。该功能默认并未启用，必须由域管理员在域中配合基于证书的身份验证机制进行配置。

可保证的身份验证（assured authentication）以 Windows 现有安全功能为基础，为 IT 管理员和任何关注企业 IT 安全性的人提供了更灵活的方法。企业可以自行决定要在用户身份验证所用的证书中嵌入怎样的 OID，并可自行决定特定 OID 与 Active Directory 通用组（SID）的映射关系。用户的组成员关系可被用于确定登录操作中是否使用了证书。不同证书可配置不同的颁发策略，进而提供不同级别的安全性，借此为高度敏感的对象（例如具备特定安全描述符的文件或其他任何对象）提供保护。

身份验证协议（Authentication Protocol，AP）可以在基于证书的身份验证过程中从证书获取 OID。这些 OID 必须映射至 SID，而 SID 会在组成员关系扩展过程中加以处理，并被放入访问令牌。OID 与通用组的映射是在 Active Directory 中指定的。

例如，一家组织可能有多个证书颁发策略:Contractor（合同工）、Full Time Employee（全职员工）以及 Senior Management（高管），这些策略分别映射至 Contractor-Users、FTE-Users 和 SM-Users 通用组。名为 Abby 的用户具有智能卡，其中包含通过 Senior Management 策略颁发的证书。当她使用智能卡登录时，她可获得额外的组成员关系（由访问令牌中的一个 SID 所代表），代表她是 SM-Users 组的成员。对象可能（使用 ACL）设置了权限，如仅 FTE-Users 或 SM-Users 组的成员（由 ACE 中的 SID 进行标识）允许访问。如果 Abby 使用自己的智能卡登录，就可以访问这些对象；但如果只使用用户名和密码登录（而未使用智能卡），她将无法访问这些资源，因为她的访问令牌中并未包含 FTE-Users 或 SM-Users 组。如果名为 Toby 的用户使用智能卡登录，他的智能卡中包含使用 Contractor 策略颁发的证书，那么也无法访问这些对象，因为对象的 ACE 要求具备 FTE-Users 或 SM-Users 组成员关系。

## 7.10.4 Windows Biometric Framework

Windows Biometric Framework（WBF）是 Windows 提供的一套标准化机制，用于为某些类型的生物特征验证设备（例如指纹识别器）提供支持，借此用户通过刷指纹即可完成身份验证。与其他类似框架一样，WBF 的开发目标是将为此类设备提供支持所涉及的不同功能隔离起来，以便尽可能减少实现此类新设备所需编写的代码量。

WBF 的主要组件如图 7-52 所示。除了下文明确指出的组件，其他组件均由 Windows 提供。

（1）Windows 生物识别服务（%SystemRoot%\System32\Wbiosrvc.dll）。提供了进程执行环境，借此执行一个或多个生物识别服务提供程序。
(2) Windows 生物识别驱动程序接口 (Windows Biometric Driver Interface, WBDI)。提供了一系列接口定义 (IRP 主函数代码、DeviceIoControl 代码等), 任何生物特征扫描设备如果希望兼容 Windows 生物识别服务, 都必须遵守这些定义。WBDI 驱动程序可以使用任何标准的驱动程序框架 (UMDF、KMDF 和 WDM) 来开发。不过为了减少代码量并提高可靠性, 建议使用 UMDF。WBDI 的详细信息请参阅 Windows Driver Kit 文档。
（3）Windows 生物识别 API。可供现有 Windows 组件（如 Winlogon 和 LogonUI）访问生物识别服务。第三方应用程序也可访问 Windows 生物识别 API，并获得除登录 Windows 之外的所有功能。WinBioEnumServiceProviders 就是一种这样的 API。生物特征

API 由%SystemRoot%\System32\Winbio.dll 暴露。

![](images/page_612_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["Win32应用程序"] --> B["UWP应用"]
  C["Windows Biometric Framework API (WinBio.Dll)"] -.-> D["Windows生物识别服务"]
  D --> E["生物识别服务提供程序"]
  E --> F["传感器适配器"]
  E --> G["引擎适配器"]
  E --> H["存储适配器"]
  I["Windows生物识别驱动程序接口"] -.-> J["驱动程序"]
  K["由微软提供\n由IHV/ISV提供\n由微软或IHV/ISV提供"] -.-> K
```
</details>

图 7-52 WBF 的主要组件

(4) 指纹生物特征服务提供程序。将与生物特征类型相关的适配器功能包装在一起,为 Windows 生物特征服务提供了一种与其他类型生物特征相互独立的通用接口。未来可能会有其他类型的生物特征,例如虹膜扫描仪或声纹分析器,可以通过额外的生物特征服务提供程序获得支持。生物特征服务提供程序会按顺序使用下列适配器,它们都是用户模式的 DLL。

传感器适配器。负责暴露扫描仪的数据捕获功能。传感器适配器通常使用 Windows I/O 调用的方式来访问扫描仪硬件。Windows 提供的传感器适配器可搭配非常简单的传感器使用，只要传感器具备 WBDI 驱动程序。对于更复杂的传感器，通常需要由传感器供应商编写传感器适配器。
引擎适配器。负责暴露与扫描仪的原始数据格式有关的处理和对比功能，以及其他一些功能。实际的处理和对比工作可能是由引擎适配器 DLL 自身进行的，或者由该 DLL 与其他模块通信来完成。引擎适配器始终由传感器供应商提供。
存储适配器。负责暴露一系列与安全存储有关的函数。引擎适配器会使用这些函数存储并获取模板，进而与扫描的生物特征数据进行对比。Windows 使用 Windows Cryptography 服务和标准的磁盘文件存储提供存储适配器。传感器供应商也可能提供不同的存储适配器。

（5）面向实际生物特征扫描仪设备的功能设备驱动程序。负责将 WBDI 暴露到自己的上层。通常会使用某些底层总线驱动程序（如 USB 总线驱动程序）来访问扫描设备。该驱动程序始终由传感器供应商提供。

要支持通过扫描指纹登录系统，通常会执行如下的操作流程。

（1）初始化后，传感器适配器从服务提供程序收到数据捕获请求。随后传感器适配器将控制代码为IOCTL\_BIOMETRIC\_CAPTURE\_DATA的DeviceIoControl请求发送给指纹扫描设备的WBDI驱动程序。
(2) WBDI 驱动程序将扫描设备切换至捕获模式, 并让 IOCTL\_BIOMETRIC\_CAPTURE\_DATA 请求排队, 直到开始扫描指纹。
(3) 等待用户手指刷过扫描仪。WBDI 驱动程序收到该事件的通知, 从传感器获取到原始扫描数据，并使用IOCTL\_BIOMETRIC\_CAPTURE\_DATA请求所关联的缓冲区将数据返回给传感器驱动程序。

（4）传感器适配器将数据提供给指纹生物特征服务提供程序，后者将数据提供给引擎适配器。
（5）引擎适配器将原始数据处理成为与模板存储相兼容的格式。
(6) 指纹生物特征服务提供程序使用存储适配器, 从安全存储获取模板和对应的安全ID。随后调用引擎适配器将处理好的扫描数据与每个模板进行对比。随后引擎适配器会返回一个状态, 代表数据到底是匹配还是不匹配。
（7）如果找到匹配的结果，Windows 生物特征服务会通过凭据提供程序 DLL 通知 Winlogon，告知对方登录成功并传递已分辨用户的安全 ID。该通知将通过 ALPC 消息的方式发送，这种路径可以防止欺诈。

## 7.10.5 Windows Hello

Windows 10 中包含的 Windows Hello 提供了基于生物特征信息验证用户身份的新方法。借助该技术，用户只需在设备的摄像头前露面或扫描指纹即可轻松不费力地登录。

截至撰写本文时，Windows Hello 支持 3 类生物特征识别方式，分别是指纹、面孔和虹膜。

生物特征的安全性始终是需要优先考虑的。别人被识别为自己的概率是多大？用户本人未能被成功识别出来的概率是多大？这些问题可以归纳为下列两个因素。

（1）误识率（false accept rate，代表唯一性）。这是指其他用户和你有着相同生物特征的概率。微软算法将这个概率降低到了1:100000。
(2) 拒识率 (false reject rate, 代表可靠性)。这是指你本人未能被成功识别为你自己的概率（例如在一些异常光照环境下进行面孔或虹膜识别时）。微软的实现可确保这种情况的发生概率低于 $1\%$ 。如果确实遇到这种情况，用户可以重新尝试，或使用 PIN 码来登录。

使用 PIN 码，看起来似乎不如使用完整并且更成熟的密码机制那么安全（最简单的 PIN 码只包含 4 个数字）。然而 PIN 码实际上比密码更安全，原因有以下两点。

(1) PIN 码仅限设备本地使用, 绝不会通过网络传输。这意味着就算有人拿到了你的 PIN 码, 也无法以你的身份登录其他任何设备。然而密码需要传输到域控制器上, 如果有人拿到了你的密码, 就可以从其他计算机登录到域。
(2) PIN 码存储在受信任的平台模块（Trusted Platform Module, TPM）中，这是一种硬件设备，同时也被安全启动（见卷 2 第 11 章）所使用。因此 PIN 码通常很难被访问，并且访问时必须能从物理上接触到设备，这也显著增加了围绕 PIN 码进行安全入侵的可能性。

Windows Hello 以 Windows Biometric Framework（WBF）为基础构建。目前很多笔记本计算机已经可以支持指纹和面部识别，仅 Microsoft Lumia 950 和 950 XL 手机可以支持虹膜识别。（具体情况未来可能有变化，并且可能会有更多设备能够支持。）不过需要注意，面部识别要求同时具备支持红外（IR）照明和常规（RGB）摄像头，Microsoft Surface Pro 4 和 Surface Book 等设备可以支持这一特性。

## 7.11 用户账户控制和虚拟化

用户账户控制（User Account Control，UAC）意在让用户以标准用户权限，而非管理员权限运行。在不具备管理员权限的情况下，用户就不会无意中（或故意）修改系统设置；恶意软件也就无法像以前那样修改系统安全设置或禁用反病毒软件；在共享的计算机上，一个用户也就无法威胁到另一个用户的敏感信息。因此可以说，使用标准用户权限运行可以缓解恶意软件的影响，并进一步保护共享计算机上的敏感数据。

为了让用户能够更方便地使用标准用户权限运行，UAC 必须首先解决好几个问题。首先，由于 Windows 的使用模式已经假定为具备管理员权限，软件开发者会假设自己的程序将使用管理员权限运行，因此可以访问并修改任何文件、注册表键或操作系统设置。其次，用户有时候需要用管理员权限来执行某些操作，例如安装软件、更改系统时间、打开防火墙端口。

为了解决这些问题，UAC 会让大部分应用程序以标准用户权限运行，哪怕用户已经用具备管理员权限的账户登录。同时 UAC 使得标准用户能够在需要时获得管理员权限，例如某些遗留应用程序可能需要管理员权限，或用户需要修改某些系统设置。如前文所述，当用户以管理员账户登录时，UAC 会创建一个筛选的管理员令牌，以及一个常规的管理员令牌。用户会话下创建的所有进程通常将获得筛选后的管理员令牌，因此应用程序可以用标准用户权限运行。然而管理员用户可以通过 UAC 提升，以完整管理员权限运行特定程序或执行某些操作。

Windows 还允许一些原本仅限管理员执行的任务由标准用户执行，从而增强了标准用户环境的可用性。例如某些组策略设置可以让标准用户安装打印机和其他设备的驱动程序（IT 管理员需要预先批准），并可从管理员批准的网站安装 ActiveX 控件。

最后，当软件开发者在 UAC 环境中测试时，建议尽可能开发无须管理员权限即可运行的应用程序。简单来说，与管理任务无关的程序不应要求使用管理员权限，很多需要管理员特权的程序往往是使用了老版本 API 或技术的遗留应用程序，这类应用程序需要更新。

总的来说，这些变化使得用户已经不需要每时每刻都用管理员权限运行了。

## 7.11.1 文件系统和注册表虚拟化

虽然一些软件对管理员权限的要求是合理的，但很多程序这样做只是为了不必要地将用户数据存储在系统全局位置。当应用程序执行时，它可能会运行在不同用户账户下，因此理应将与特定用户相关的数据存储在每个用户的%AppData%目录下，并将与每个用户有关的设置存储在该用户的注册表配置文件 HKEY\_CURRENT\_USER\Software 下。标准用户账户无权写入%ProgramFiles%目录或 HKEY\_LOCAL\_MACHINE\Software，但因为大部分 Windows 系统只有一个用户使用，并且在 UAC 实现前大部分用户都是管理员，所以那些错误地将用户数据和设置保存在全局位置的应用程序通常都可以正常运行。

为了让这些遗留应用程序能够使用标准用户账户运行，Windows 提供了文件系统和注册表命名空间虚拟化技术。当应用程序试图修改文件系统或注册表的系统全局位置，但因为访问被拒绝而操作失败时，Windows 会将这些操作重定向至每个用户的位置。当应用程序读取系统全局位置时，Windows 首先会检查每个用户的位置是否存在所需数据，如果不存在，才会允许对全局位置进行读取操作。

Windows 将始终启用此类虚拟化功能，除非出现如下情况。

（1）应用程序是 64 位的。这种虚拟化是一种单纯为遗留应用程序提供帮助的应用程序兼容技术，因此只为 32 位应用程序启用。64 位应用程序的世界相对较新，开发者应该遵循开发指南为标准用户创建应用程序。
（2）应用程序已经在使用管理员权限运行。此时无须进行任何虚拟化。
(3) 操作来自内核模式的调用方。
（4）操作是在调用方身份模拟的情况下执行的。例如任何并非源自遗留进程发起的操作，包括访问网络共享文件，均不会被虚拟化。
（5）进程的可执行映像设置了与 UAC 兼容的清单。其中指定了 requestedExecutionLevel 设置，详见下一节。
（6）管理员对文件或注册表键没有写访问权限。这种例外是为了强制实现向后兼容性，因为就算在 UAC 诞生前，以管理员权限运行遗留应用程序，程序也可能运行失败。
(7) 服务永远不会被虚拟化。

在任务管理器的 Details 选项卡下添加 UAC Virtualization 列，随后即可看到虚拟化状态（进程的虚拟化状态会作为标志存储在进程令牌中），如图 7-53 所示。大部分 Windows 组件，包括桌面窗口管理器（Dwm.exe）、客户端服务器运行时子系统（Csrss.exe）以及

Explorer 都被禁用了虚拟化，因为它们有可兼容 UAC 的清单，或已经在使用管理员权限运行，所以无法对其虚拟化。然而 32 位的 Internet Explorer（iexplore.exe）启用了虚拟化，因为其中运行了多种 ActiveX 控件和脚本，必须假设这些内容在开发时并未考虑标准用户权限的情况。不过要注意，如果需要的话，可以使用本地安全策略设置针对整个系统彻底禁用虚拟化。

除了文件系统和注册表虚拟化，一些应用程序可能还需要额外的帮助才能使用标准用户权限正常运行。例如某个应用程序在测试时发现，如果用隶属于 Administrators 组的成员账户运行将能正常使用，但如果账户不属于该组将无法运行。为了让此类应用程序可以正常运行，Windows 定义了一系列应用程序兼容性填充码（shim）。填充码最主要会应用于遗留应用程序，使其能够用标准用户权限运行，这些填充码见表 7-15。

![](images/page_615_image_15.webp)

<details>
<summary>text_image</summary>

File Options View
Processes Performance App history Startup Users Details Services
Name PID Status CPU Platform UAC virtualize...
FegoService.... 3792 Running 00 32 bit Not allowed
EpePcMonito... 13724 Running 00 32 bit Disabled
esif_assist_64... 3728 Running 00 64 bit Disabled
esif_uf.exe 3636 Running 00 64 bit Not allowed
EvtEng.exe 3816 Running 00 64 bit Not allowed
explorer.exe 9188 Running 00 64 bit Disabled
explorer.exe 10168 Running 00 64 bit Disabled
FileCoAuth.exe 18216 Running 00 32 bit Enabled
firefox.exe 17376 Running 00 32 bit Disabled
firefox.exe 2876 Running 00 32 bit Disabled
fontdrvhost.... 16400 Running 00 64 bit
fpCSEvtSvc.e... 3500 Running 00 64 bit Not allowed
hidfind.exe 7288 Running 00 64 bit Disabled
HidMonitorS... 3492 Running 00 64 bit Not allowed
HlpViewer.exe 13132 Running 00 32 bit Disabled
HPNottificati... 11304 Running 00 64 bit Disabled
hpqwmiex.exe 8792 Running 00 32 bit Not allowed
hpqwmiex.exe 7420 Running 00 32 bit Not allowed
HPSupportS... 14984 Running 00 64 bit Not allowed
IAStorDataM... 15288 Running 00 32 bit Not allowed
IAStorIcon.exe 14920 Running 00 32 bit Disabled
ibtsiva.exe 3516 Running 00 64 bit Not allowed
iexplore.exe 12652 Running 00 64 bit Disabled
iexplore.exe 16460 Running 00 32 bit Enabled
igfxCUIServic... 1748 Running 00 64 bit Not allowed
IpOverUsbSv... 3532 Running 00 32 bit Not allowed
Fewer details End task
</details>

图 7-53 使用任务管理器查看虚拟化状态

表 7-15 UAC 虚拟化填充码

| 标志 | 含义 |
| --- | --- |
| ElevateCreateProcess | 更改 CreateProcess 的行为,使其能够调用应用程序信息服务来显示提升提示,进而解决 ERROR_ELEVATION_REQUIRED 错误 |
| ForceAdminAccess | 在查询 Administrator 组成员关系时进行模拟 |
| VirtualizeDeleteFile | 在删除全局文件和目录时制造成功的假象 |
| LocalMappedObject | 强制将全局节对象放入用户的命名空间 |
| VirtualizeHKCRLite | 将 COM 对象的全局注册重定向至每个用户的位置 |
| VirtualizeRegisterTypeLib | 将整个计算机的 typelib 注册转换为每个用户的注册 |

## 1. 文件虚拟化

为遗留进程进行虚拟化的文件系统位置包括%ProgramFiles%、%ProgramData%和%SystemRoot%，但某些子目录除外。然而任何使用可执行类型扩展的文件（包括.exe、.bat、.scr、.vbs等）都会从虚拟化中排除。这意味着如果程序使用标准用户账户更新自己将会失败，而不会为这些可执行文件创建对使用全局更新程序进行更新的管理员不可见的专用版本。

![](images/page_616_image_6.webp)

注意 若要在排除列表中添加更多扩展，可以将其输入注册表 HKLM\System\CurrentControlSet\Services\Luafv\Parameters\ExcludedExtensionsAdd 键中然后重新启动系统。如果要添加多个扩展，请使用多字符串类型并加以分隔，扩展名前面不要添加句点。

遗留进程对虚拟化目录的修改会被重定向至用户的虚拟根目录:%LocalAppData%\VirtualStore。该路径中的“Local”字样意味着当账户具备漫游配置文件时，虚拟化的文件并不会随着配置文件的其他部分一起漫游。

UAC 文件虚拟化筛选器驱动程序（%SystemRoot%\System32\Drivers\Luafv.sys）实现了文件系统的虚拟化，由于这是一种文件系统筛选器驱动程序，因此可看到本地文件系统的所有操作，但它实现的功能仅用于遗留进程的相关操作。当遗留进程在系统全局位置创建文件时，筛选器驱动程序更改了目标文件路径，但并不更改使用标准用户权限运行的非虚拟化进程所涉及的路径，如图 7-54 所示。\Windows 目录的默认权限可拒绝支持 UAC 的应用程序的访问，但在遗留进程看来自己的操作成功了，实际上该进程的文件被创建到了一个可由用户完全访问的位置下。

![](images/page_616_image_10.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  UserMode["用户模式"] -->|"写入\nWindows\App.ini"| LuafvSys["Luafv.sys"]
  InternalMode["内核模式"] -->|"写入\nUsers\<user>\AppData\Local\VirtualStore\Windows\App.ini"| NtfsSys["Ntfs.sys"]
  UserMode -->|"写入\nWindows\App.ini"| LuafvSys
  InternalMode -->|"写入\nWindows\App.ini"| NtfsSys
```
</details>

图 7-54 UAC 文件虚拟化筛选器驱动程序的运作

## 实验:文件虚拟化行为

在这个实验中，我们将通过命令提示符启用和禁用虚拟化，并通过观察不同行为来了解 UAC 文件虚拟化的效果。

（1）打开一个未提权的命令提示符窗口（但必须启用 UAC），随后为其启用虚拟化。若要更改进程的虚拟化状态，可在任务管理器的 Details 选项卡中右击进程，并在随后出现的弹出菜单中选择 UAC Virtualization。

(2) 进入 C:\Windows 目录，并使用下列命令写入文件。

```batch
echo hello-1 > test.txt
```

（3）列出该目录的内容，可以看到此文件已经显示出来了。

```txt
dir test.txt
```

（4）在任务管理器 Details 选项卡下右击该进程，取消选中 UAC Virtualization，借此禁用虚拟化。随后重复执行第（3）步再次列出文件。此时会发现文件消失了，然而在 VirtualStore 目录下可以看到这个文件。

```batch
dir %LOCALAPPDATA%\VirtualStore\Windows\test.txt
```

(5) 针对该进程再次启用虚拟化。

(6) 为了尝试一个更复杂的场景, 可以打开一个新的命令提示符窗口, 但这次需要提权。随后重复执行上述的第 (2) 和第 (3) 步, 使用字符串 “Hello-2” 写入文件。

(7) 在两个命令提示符窗口中运行下列命令查看文件的内容。图 7-55 显示了预期的结果。

```batch
type test.txt
```

![](images/page_617_image_15.webp)

图 7-55 预期的结果

(8) 在提权运行的命令提示符窗口中删除 test.txt 文件。

```batch
del test.txt
```

(9) 在两个窗口中重复执行上述第 (3) 步。这次会发现, 提权的命令提示符窗口已经找不到该文件了, 但以标准用户身份运行的命令提示符窗口再次显示了该文件的原始内容。这也证明了之前提到的故障转移机制: 读取操作会优先在每个用户的虚拟存储位置查找, 如果在这里找不到, 才会在获得允许的情况下对系统位置进行读取访问。

## 2. 注册表虚拟化

注册表虚拟化的实现与文件系统虚拟化略有差异。虚拟化的注册表键包含了 HKEY\_LOCAL\_MACHINE\Software 的大部分分支，但也有一些例外，例如 HKLM\Software\Microsoft\Windows、HKLM\Software\Microsoft\Windows NT 和 HKLM\Software\Classes。

只有通常会被遗留应用程序修改，但不会影响兼容性或互操作性的注册表键才会被虚拟化。Windows 会将遗留应用程序对虚拟化注册表键的修改重定向至用户的注册表虚拟根:HKEY\_CURRENT\_USER\Software\Classes\VirtualStore。该键位于用户的 Classes 配置单元，即%LocalAppData%\Microsoft\Windows\UsrClass.dat 中，并且与其他虚拟化的文件数据类似，该键不会通过漫游用户配置文件进行漫游。但 Windows 并不像对待文件系统那样维持一个固定的虚拟化位置列表，对于注册表的虚拟化，注册表键的虚拟化状态会被保存为一组标志，见表 7-16。

表 7-16 注册表虚拟化标志

| 标志 | 含义 |
| --- | --- |
| REG_KEY_DONT_VIRTUALIZE | 决定了该键是否启用虚拟化。如果该标志已设置,虚拟化将被禁用 |
| REG_KEY_DONT_SILENT_FAIL | 如果 REG_KEY_DONT_VIRTUALIZE 标志已设置(虚拟化被禁用),该键决定了当遗留应用程序针对该键执行的操作被拒绝访问时,会为该键授予 MAXIMUM_ALLOWED 权限(该账户被授予的任何访问权限),而并非授予应用程序所请求的权限。如果该标志已设置,其实也暗示了将禁用虚拟化 |
| REG_KEY_RECURSE_FLAG | 决定了虚拟化标志是否要传播至这个键的子键 |

我们可以使用 Windows 提供的 Reg.exe 工具并配合 flags 选项查看或设置注册表键的当前虚拟化状态。在图 7-56 中可以看到，注册表 HKLM\Software 键被完全虚拟化了，但 Windows 子键（以及该子键的所有子键）都只启用了 Silent Failure（静默失败）选项。

![](images/page_618_image_11.webp)

<details>
<summary>text_image</summary>

C:\Windows>reg flags hklm\software

HKEY_LOCAL_MACHINE\software
    REG_KEY DON'T VIRTUALIZE: CLEAR
    REG_KEY DON'T SILENT FAIL: CLEAR
    REG_KEY RECURSE FLAG: CLEAR

The operation completed successfully.

C:\Windows>reg flags hklm\software\microsoft\windows

HKEY_LOCAL_MACHINE\software\microsoft\windows
    REG_KEY DON'T VIRTUALIZE: SET
    REG_KEY DON'T SILENT FAIL: CLEAR
    REG_KEY RECURSE FLAG: SET

The operation completed successfully.

C:\Windows>
</details>

图 7-56 注册表 Software 和 Windows 键的 UAC 注册表虚拟化标志

与使用筛选器驱动程序的文件虚拟化不同，注册表虚拟化是通过配置管理器实现的。（注册表和配置管理器的相关内容见卷2第9章。）但与文件系统虚拟化类似，遗留进程在为虚拟化的注册表键创建子键时，会被重定向至用户的注册表虚拟根，但兼容UAC的进程默认权限会禁止访问该根。这一过程如图7-57所示。

![](images/page_619_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["虚拟化的进程"] --> B["NtOsKrnl.exe"]
  C["未虚拟化的进程"] --> D["ACCESS DENED"]
  B --> E["注册表"]
  F["写入\nHKCU\Software\Classes\VirtualStore\Machine\Software\App"] -.-> B
```
</details>

图 7-57 UAC 注册表虚拟化的运作

## 7.11.2 权限提升

就算用户只运行可兼容标准用户权限的程序，某些操作依然需要管理员权限。例如大部分软件的安装过程需要管理员权限，以便在系统全局位置创建目录和注册表键，或用于安装服务及设备驱动程序。修改系统全局的 Windows 和应用程序设置同样需要管理员权限，这也包括家长控制功能。虽然大部分时候，只要换用专门的管理员账户就可以执行此类操作，但这样做很不方便，可能导致大部分用户依然用管理员账户执行日常操作，而大部分这些日常操作并不需要管理员权限。

有一点需要注意，UAC 权限提升是为了提供便利，并非为了提供一种安全边界。安全边界要求通过安全策略来定义哪些东西可以穿越边界。在 Windows 中，用户账户就是这样的一种安全边界，因为一个用户在获得另一个用户的允许前，无法访问属于该用户的数据。

权限提升不是安全边界,因此无法保证在系统中使用标准用户权限运行的恶意软件就无法通过攻陷提权后的进程来获得管理员权限。例如,权限提升对话框只能显示将要提权的可执行文件,但并不能告知提权之后它会做什么。

## 1. 以管理员权限运行

Windows 提供了增强的 “运行方式” 功能，借此标准用户即可方便地用管理员权限启动进程。该功能需要为应用程序提供一种方法，使其能够识别系统所执行的哪些操作可以在必要时代表该应用程序获得管理员权限（下文很快将会详细介绍）。

为了让身为系统管理员的用户也可以使用标准用户权限运行，而无须在每次希望获得管理员权限时都反复输入用户名和密码，Windows 使用了一种名为管理员批准模式（Admin Approval Mode，AAM）的机制。该功能会在用户登录时创建两个标识:一个对应标准用户权限，另一个对应管理员权限。由于 Windows 系统中的每个用户或者本身就是标准用户，或者借助 AAM 大部分时候作为标准用户运行，开发者必须假定所有 Windows 用户都是标准用户，这样就可以让更多程序在不使用虚拟化或填充码的情况下工作在标准用户权限下。

为进程授予管理员权限的操作就叫作权限提升（elevation）。如果标准用户（或隶属于管理性质，但并非真正的 Administrators 组的）账户发起了权限提升，此时将会进行过肩（over-the-shoulder，OTS）提升，因为此时需要输入真正隶属于 Administrators 组的账户凭据，可以把这个过程想象为特权用户站在标准用户身后，越过他的肩膀输入凭据。AAM 用户发起的提升叫作同意（consent）提升，因为用户只需要批准授予自己的管理员权限即可。

独立系统（如家用计算机）和加入域的系统对远程用户的 AAM 访问会区别对待，因为连接到域的计算机可以在自己的资源权限中使用域管理组。当用户访问独立计算机上的文件共享时，Windows 会请求远程用户的标准用户凭据。但是对于加入域的系统，Windows 会通过请求用户的管理员标识来使用该用户在域中的组成员身份。执行需要管理员权限的映像，会导致运行在标准服务承载进程（SvcHost.exe）中的应用程序信息服务 [（Application Information Service, AIS），它包含于 %SystemRoot% \System32\Appinfo.dll 中] 启动 %SystemRoot% \System32\Consent.exe。Consent 会截取屏幕内容位图，应用褪色效果，并切换至只能由本地系统账户访问的桌面（安全桌面）。随后它会把之前获取的屏幕内容位图绘制为桌面背景，显示一个提升对话框，其中包含了有关该可执行文件的信息。在单独的桌面上显示该对话框，可以防止用户账户下运行的其他应用程序更改该对话框的外观。

如果映像是包含数字签名（由微软或其他实体签名）的 Windows 组件，对话框的顶部会显示蓝色长条，如图 7-58 左侧所示。（从 Windows 10 开始，已经不再区分微软或其他实体签名的映像）。如果映像不包含签名，则会显示黄色长条，提示信息也会强调显示该映像的来源未知（见图 7-58 右侧）。权限提升对话框还会显示映像的图标、描述以及带数字签名映像的发布者信息，但未签名映像将只显示文件名和 “Publisher: Unknown” 字样。这样的差异使得恶意软件更难以模仿合法软件的外观。对话框底部的 Show more details 链接展开后可以显示启动该可执行文件时传递过来的命令行参数。

![](images/page_620_image_6.webp)

图 7-58 根据映像签名的有无，AAC UAC 权限提升对话框的外观差异

OTS 同意对话框如图 7-59 所示，内容与前文介绍的类似，但会要求提供管理员凭据，此外还会列出有管理员权限的账户名称。

如果用户拒绝了权限提升，Windows 会向发起提升的进程返回一条拒绝访问错误信息。如果用户通过输入管理员凭据或单击 Yes 按钮同意权限提升，AIS 会调用 CreateProcessAsUser 并使用适当的管理员凭据启动进程。从技术上来看，虽然 AIS 是被提权进程的父进程，

但 AIS 使用了 CreateProcessAsUser API 中所支持的新功能，将进程的父进程 ID 设置为最初启动该进程的那个进程的 ID。因此在诸如 Process Explorer 这种可以显示进程树的工具中，权限提升后的进程并不会显示为 AIS 服务承载进程的子进程。图 7-60 显示了通过标准用户账户以权限提升方式启动一个管理类应用程序所涉及的全部操作。

![](images/page_621_image_3.webp)

<details>
<summary>text_image</summary>

User Account Control
Do you want to allow this app to make
changes to your device?
Windows Command Processor
Verified publisher: Microsoft Windows
Show more details
To continue, enter an admin user name and password.
Pavel
Password
WIN10X86VM\Pavel
Yes	No
</details>

图 7-59 OTS 同意对话框

![](images/page_621_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Explorer"] -->|"ShellExecute\nApp.exe"| B["AppInfo Service"]
  C["Consent.exe"] -->|"CreateProcessAsUser\nApp.exe"| D["App.exe"]
  E["更改父进程"] -.-> A
  F["(标准用户)"] -.-> A
  G["(本地系统)"] -.-> B
  H["(管理员)"] -.-> D
```
</details>

图 7-60 以标准用户身份启动一个管理类应用程序

## 2. 请求管理员权限

系统和应用程序可通过多种方式表明自己需要管理员权限。资源管理器用户界面提供的一种方法为“以管理员身份运行”上下文菜单和快捷键选项。对于其他选项，如果选择后会触发权限提升，这些选项的描述文字前会被添加蓝色和金色相间的盾牌图标。选择“以管理员身份运行”命令会让资源管理器使用runas动词调用ShellExecute API。

大部分安装程序需要管理员权限，因此负责启动可执行文件的映像加载器包含了安装程序检测代码，借此识别可能的遗留安装程序。该机制所用的某些检测方式很简单，只需要检测内部版本信息，或映像的文件名是否包含 Setup、Install 或 Update 等字样。此外还有更复杂的检测方式，需要扫描可执行文件中的字节序列，借此判断是否包含常见的第三方安装程序封装工具。映像加载器还会调用应用程序兼容性库以确定目标可执行文件是否需要管理员权限。该库会查询应用程序兼容性数据库，查看可执行文件是否具备 RequireAdministrator 或 RunAsInvoker 兼容性标志。

可执行文件请求管理员权限最常见的方法是在自己的应用程序清单文件中提供requestedExecutionLevel 标志。该元素的 Level 属性可以是表 7-17 中列出的 3 个值之一。

表 7-17 请求权限提升级别

| 提升级别 | 含义 | 用途 |
| --- | --- | --- |
| As invoker(作为调用程序) | 无须管理员权限,永远不询问是否提升 | 无须管理员权限的典型用户应用程序,如记事本 |
| Highest available(最高可用权限) | 请求批准以最高可用权限运行。如果用户登录为标准用户,进程将以调用程序的权限启动,否则会出现AAM提权提示,进程将以完整管理员权限运行 | 可在无完整管理员权限情况下运行,但在用户容易获得完整权限的情况下依然期待以完整管理员权限运行的程序。例如注册表编辑器、微软管理控制台、事件查看器都使用了这个级别 |
| Require administrator(需要管理员权限) | 总是请求管理员权限。标准用户将能看到OTS权限提升对话框,其他用户则是MAA | 需要管理员权限才能运行的应用程序,例如会影响到整个系统安全性的防火墙设置编辑器 |

清单文件中的 trustInfo 元素（可以在下面针对 eventvwr.exe 转储的内容中看到）表示这个可执行文件在编写时就已支持 UAC，并且其中嵌套了 requestedExecutionLevel 元素。前文提到的支持辅助功能的应用程序正是借此通过 uiAccess 属性使用 UIP 绕过功能的。

```txt
C:\>sigcheck -m c:\Windows\System32\eventvwr.exe
...
<trustInfo xmlns="urn:schemas-microsoft-com:asm.v3">
    <security>
        <requestedPrivileges>
            <requestedExecutionLevel
                level="highestAvailable"
                uiAccess="false"
            />
        </requestedPrivileges>
    </security>
</trustInfo>
<asmv3:application>
    <asmv3:windowsSettings xmlns=
        <autoElevate>true</autoElevate>
    </asmv3:windowsSettings>
</asmv3:application>
...
```

## 3. 自动提权

在默认配置（修改方式可参阅下一节）下，大部分 Windows 可执行文件和控制面板工具并不会对管理员用户产生权限提升提示，哪怕它们需要有管理员权限才能运行。这是自动提权机制的结果。自动提权意在避免让管理员用户在大部分时候看到权限提升提示，相关程序可以自动使用用户的完整管理员令牌来运行。

自动提权有几个前提要求。首先，可执行文件必须是 Windows 的可执行文件。这意味着必须由 Windows 发行者（而非微软，也许感觉很奇怪，但它们并不相同:Windows 签名被认为比微软签名能获得更多特权）签名。此外可执行文件还必须位于下列任何一个被认为足够安全的目录:%SystemRoot%\System32 及其大部分子目录、%Systemroot%\Ehome，以及 %ProgramFiles%下的少数目录（例如包含 Windows Defender 和 Windows Journal 的目录）。

根据可执行文件的类型，还有其他一些要求。如果在清单文件中通过 autoElevate 元素请求提权，那么 Mmc.exe 之外的其他 EXE 文件可以自动提权。前文显示的 eventvwr.exe 清单转储内容中就体现了这一点。

Mmc.exe 被特殊对待是因为，是否可以自动提权它取决于它所加载的用于进行系统管理的管理单元。Mmc.exe 通常在调用时包含一个指定了某 MSC 文件的命令行，该 MSC 文件决定了要加载的管理单元。如果使用受保护的管理员账户（具备受限的管理员令牌）运行 Mmc.exe，可以直接向 Windows 请求管理员权限。Windows 验证了 Mmc.exe 是 Windows 可执行文件，随后会检查 MSC。MSC 必须同样通过是否为 Windows 可执行文件的验证，此外它还必须位于可自动提权 MSC 的内部列表中。这个列表包含了 Windows 几乎自带的所有 MSC 文件。

最后，COM（进程外服务器）类可以在自己的注册表键中请求管理员权限。为此需要具备一个名为 Elevation 的子键，以及一个名为 Enabled 的 DWORD 值，并将其数值设置为 1。COM 类及其实例化的可执行文件都必须满足 Windows 可执行文件的要求，不过

这些可执行文件并不需要请求自动提权。

## 4. 控制 UAC 的行为

UAC 可通过图 7-61 所示的窗口修改。该窗口位于 Change User Account Control Settings 选项下。该选项的默认设置如图 7-61 所示。

![](images/page_623_image_5.webp)

<details>
<summary>text_image</summary>

Choose when to be notified about changes to your computer
User Account Control helps prevent potentially harmful programs from making changes to your computer.
Tell me more about live Account Control settings:
Always notify
- - Notify my only when apps try to make changes to my computer (default)
- - Don't notify me when I make changes to Windows settings
- - 
- - Recommended if you use familiar apps and visit familiar websites.
Never notify
OK Cancel
</details>

图 7-61 User Account Control Settings 窗口

此处的 4 个选项对应的效果见表 7-18。

表 7-18 UAC 选项

<table><tr><td rowspan="2">滑块位置</td><td colspan="2">当管理员用户未使用管理员权限运行时,如果要......</td><td rowspan="2">备注</td></tr><tr><td>......试图更改 Windows 设置(如使用某些控制面板工具)</td><td>......试图安装软件或运行程序,其清单要求提升,或使用“以管理员身份运行”选项</td></tr><tr><td>最高档(始终通知)</td><td>在安全桌面上显示 UAC 提权提示</td><td>在安全桌面上显示 UAC 提权提示</td><td>Windows Vista的默认设置</td></tr><tr><td>第二档</td><td>无须提示或通知自动进行 UAC 提权</td><td>在安全桌面上显示 UAC 提权提示</td><td>Windows 的默认设置</td></tr><tr><td>第三档</td><td>无须提示或通知自动进行 UAC 提权</td><td>在用户常规桌面上显示 UAC 提权提示</td><td>不推荐</td></tr><tr><td>最低档(从不通知)</td><td>为管理员用户关闭 UAC</td><td>为管理员用户关闭 UAC</td><td>不推荐</td></tr></table>

不推荐使用第三个选项，因为此时 UAC 提权提示将显示在用户的常规桌面，而非安全桌面上。此时，运行在同一个会话下的恶意软件有可能更改该对话框的外观。该选项仅适合某些系统，其中的视频子系统需要花较长时间让整个桌面暗淡显示，或者因为其他情况不适合使用常规 UAC 提权方式的环境。

强烈建议不要使用最低档，因为这会为管理员账户将 UAC 彻底关闭。在 Windows 8 之前，用户使用管理员账户运行的全部进程将实际获得用户的完整管理员权限，不再使用筛选后的令牌。从 Windows 8 开始，由于 AppContainer 模型，UAC 已经无法彻底关闭。管理员用户不会被询问是否提权，但除非清单中有明确要求或通过提权后的进程启动，否

则进程将不再进行提权。

UAC 设置存储在注册表 HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System 键下的 4 个值中，见表 7-19。ConsentPromptBehaviorAdmin 控制着使用筛选的管理令牌运行的管理员账户的 UAC 提权提示，而 ConsentPromptBehaviorUser 控制着非管理员账户的 UAC 提权提示。

表 7-19 UAC 的注册表值

| 滑块位置 | ConsentPromptBehaviorAdmin | ConsentPromptBehaviorUser | EnableLUA | PromptOnSecureDesktop |
| --- | --- | --- | --- | --- |
| 最高档(始终通知) | 2(显示AAC UAC提权提示) | 3(显示OTS UAC提权提示) | 1(启用) | 1(启用) |
| 第二档 | 5(显示AAC UAC提权提示,但Windows设置的更改操作除外) | 3 | 1 | 1 |
| 第三档 | 5 | 3 | 1 | 0(禁用,UAC提示会显示在用户的常规桌面上) |
| 最低档(从不通知) | 0 | 3 | 0(禁用,登录到管理员账户并不创建受限的管理员访问令牌) | 0 |

## 7.12 攻击缓解

本章从头至尾介绍了多项可以保护用户、确保可执行代码的代码签名属性正确无误，以及通过沙盒机制对资源的访问进行锁定的技术。然而到最后，所有安全系统都有薄弱点，所有代码不可避免都会有 bug，而攻击者会尽可能利用日益复杂的攻击技巧来利用它们。如果希望通过某种安全模型确保所有代码都不会出现 bug，或假设软件开发者最终会找到并修复全部的 bug，这种想法注定会失败。此外，一些能够为代码的执行提供“保障”的安全功能本身就要以牺牲性能或兼容性作为代价，这在某些场景中是无法接受的。

更容易成功的方法是找出攻击者最常用的技术，并通过内部的“红色小组”（即负责攻击自家软件的内部团队）抢先于攻击者发现可能的攻击技术，并针对此类技术实施缓解措施。[具体缓解措施可能很简单，例如转移某些数据的位置；也可能很复杂，例如使用控制流完整性（Control Flow Integrity，CFI）技术。]在诸如Windows这样复杂的代码库中，漏洞数量可能会上千，但攻击技术往往并不多，而这样做的最终目标在于让尽可能多的bug变得难以（甚至无法）被用于攻击，这就不用担心是否能真正找出全部bug了。

## 7.12.1 进程缓解策略

虽然每个应用程序可以自行实现各种缓解措施（例如 Microsoft Edge 就采用了一种名为 MemGC 的缓解措施来避免多种类型的内存出错攻击），但本节主要会介绍由操作系统提供给所有应用程序或操作系统自身的，有助于减少可利用的 bug 类型的缓解措施。表 7-20 介绍了在最新版 Windows 10 创意者更新（截至撰写本文时）中包含的所有缓解措施，它们可以缓解的 bug 类型，以及启用方法。

表 7-20 进程缓解选项

| 缓解措施名称 | 用途 | 启用方法 |
| --- | --- | --- |
| ASLR自下而上随机化 | 使得对VirtualAlloc的调用受制于ASLR的8位熵,包括基于栈的随机化 | 通过进程创建属性标志 PROCESS_CREATION_MITIGATION_POLICY_BOTTOM_UP_ASLR_ALWAYS_ON设置 |
| ASLR强制重新放置映像 | 强制在哪怕不具备/DYNAMICBASE链接器标志的二进制文件上使用ASLR | 通过SetProcessMitigationPolicy或进程创建标志 PROCESS_CREATION_MITIGATION_POLICY_FORCE_RELOCATE IMAGES_ALWAYS_ON设置 |
| 高熵ASLR(HEASLR) | 大幅增加了64位映像ASLR的熵,可将自下而上随机化的变化范围增加至最多1TB(即自下而上分配可在地址空间从64KB到1TB之间的任何位置开始,并可提供24位的熵) | 必须在链接时通过/HIGHENTROPYVA设置,或通过进程创建属性标志 PROCESS_CREATION_MITIGATION_POLICY_HIGH_ENTROPY_ASLR_ALWAYS_ON设置 |
| ASLR不允许被剥夺的映像 | 如果配合ASLR强制重新放置映像一起使用,可以阻止加载任何未重新放置的库(使用/FIXED标志链接) | 通过SetProcessMitigationPolicy或进程创建标志 PROCESS_CREATION_MITIGATION_POLICY_FORCE_RELOCATE IMAGES_ALWAYS_ON_REQ_RELOCS设置 |
| DEP:永久 | 可防止进程自行禁用DEP。该措施仅适用于x86系统和32位应用程序(或使用WoW64运行的应用程序) | 通过SetProcessMitigationPolicy、进程创建属性,或SetProcessDEPPolicy设置 |
| DEP:禁用ATL形式转换模拟 | 可防止遗留ATL库代码在堆中执行ATL形式转换模拟,哪怕存在已知的兼容性问题。该措施仅适用于32位应用程序(或使用WoW64运行的应用程序) | 通过SetProcessMitigationPolicy、进程创建属性,或SetProcessDEPPolicy设置 |
| SHE覆盖保护(SEHOP) | 防止结构异常处理程序被错误地覆盖,哪怕映像并未使用Safe SHE(/SAFESEH)链接。该措施仅适用于32位应用程序(或使用WoW64运行的应用程序) | 通过SetProcessDEPPolicy或进程创建标志 PROCESS_CREATION_MITIGATION_POLICY_SEHOP_ENABLE设置 |
| 对无效句柄抛出异常 | 有助于发现句柄重用(在句柄关闭后继续使用)攻击,这种攻击中,通过让进程崩溃,而非返回可能被忽略的失败信息,进程即可使用非预期句柄(例如互斥体上的SetEvent) | 通过SetProcessMitigationPolicy或进程创建属性标志 PROCESS_CREATION_MITIGATION_POLICY_STRICT_HANDLE_CHECKS_ALWAYS_ON设置 |
| 对无效的句柄关闭抛出异常 | 有助于发现句柄重用(双重句柄关闭)攻击,在这种攻击中,进程会试图关闭一个已经关闭的句柄,进而暗示另一个句柄有可能被其他场景所使用,进而可以成功攻击,最终限制了其普遍效果 | 未提供文档,只能通过未公开的API设置 |
| 不允许Win32k系统调用 | 可禁用对Win32内核模式子系统驱动程序的所有访问,它实现了窗口管理器(GUI)、图形设备接口(GDI)以及DirectX,但不允许对该组件进行系统调用 | 通过SetProcessMitigationPolicy或进程创建属性标志 PROCESS_CREATION_MITIGATION_POLICY_WIN32K_SYSTEM_CALL_DISABLE_ALWAYS_ON设置 |
| 筛选Win32k系统调用 | 可限制对Win32k内核模式子系统驱动程序的访问,仅限某些API访问,借此依然可允许简单的GUI和DirectX访问,同时可缓解很多可能的攻击,并且不会完全禁用GUI/GDI服务的可用性 | 可通过内部进程创建属性标志设置,该标志可定义Win32k3个可用值中的一个。然而由于该筛选器设置是硬编码的,因此该缓解措施仅限微软内部使用 |
| 禁用扩展点 | 可禁止进程加载输入法编辑器(Input method Editor,IME)、Windows挂钩DLL(SetWindowsHookEx)、应用初始化DLL(注册表中的AppInitDlls值)或Winsock分层服务提供程序(Layered Service Provider,LSP) | 通过SetProcessMitigationPolicy或进程创建属性标志 PROCESS_CREATION_MITIGATION_POLICY_EXTENSION_POINT_DISABLE_ALWAYS_ON设置 |
| 任意代码防护(CFG) | 可防止进程分配可执行代码,或通过更改现有可执行代码的权限使其可写。该措施可配置为运行进程中的特定线程请求该能力,或允许远程进程禁用该缓解措施,但从安全的角度看,不支持这样做 | 通过SetProcessMitigationPolicy或进程创建属性标志 PROCESS_CREATION_MITIGATION_POLICY_PROHIBIT_DYNAMIC_CODE_ALWAYS_ON和PROCESS_CREATION_MITIGATION_POLICY_PROHIBIT_DYNAMIC_CODE_ALWAYS_ON_ALLOW_OPT_OUT设置 |
| 控制流防护(CFG) | 通过向有效预期函数列表验证任何间接CALL或JMP指令的目标,有助于防止利用内存出错漏洞劫持控制流。有关控制流完整性(CFI)机制的部分介绍请参阅下一节 | 映像必须使用/guard:cf选项编译,并链接有/guard:cf选项。如果映像不支持,可通过进程创建属性标志 PROCESS_CREATION_MITIGATION_OLICY_CONTROL_FLOW_GUARD_ALWAYS_ON设置,但该进程加载的其他映像依然会被强制应用CFG |
| CFG导出抑制 | 通过抑制对映像导出的API表的间接调用,可进一步加强CFG效果 | 映像必须使用/guard:exportsuppress选项编译,此外也可通过SetProcessMitigationPolicy或进程创建属性标志 PROCESS_CREATION_MITIGATION_OLICY_CONTROL_FLOW_GUARD_EXPORT_SUPPRESSION配置 |
| CFG严格模式 | 可防止在当前进程中加载任何未链接/guard:cf选项的映像二进制文件 | 通过SetProcessMitigationPolicy或进程创建属性标志 PROCESS_CREATION_MITIGATION_OLICY2_STRICT_CONTROL_FLOW_GUARD_ALWAYS_ON设置 |
| 禁用非系统字体 | 可防止加载任何未在用户登录时向Winlogon注册,但安装在C:\\windows\\fonts目录的字体文件 | 通过SetProcessMitigationPolicy或进程创建属性标志 PROCESS_CREATION_MITIGATION_POLICY_FONT_DISABLE_ALWAYS_ON设置 |
| 仅限微软签名的二进制文件 | 防止在当前进程中加载未使用微软CA颁发的证书签名的任何映像二进制文件 | 在启动时,通过进程创建属性标志 PROCESS_CREATION_MITIGATION_POLICY_BLOCK_NON_MICROSOFT_BINARIES_ALWAYS_ON配置 |
| 仅限商店签名的二进制文件 | 防止在当前进程中加载未使用微软应用商店CA签名的任何映像二进制文件 | 在启动时,通过进程属性标志 PROCESS_CREATION_MITIGATION_POLICY_BLOCK_NON_MICROSOFT_BINARIES_ALLOW_STORE设置 |
| 不允许远程映像 | 防止在当前进程中加载位于非本地(UNC或WebDAV)路径的任何映像二进制文件 | 通过SetProcessMitigationPolicy或进程创建属性标志 PROCESS_CREATION_MITIGATION_POLICY_IMAGE_LOAD_NO_REMOTE_ALWAYS_ON设置 |
| 不允许低IL映像 | 防止在当前进程中加载强制标签低于中等(0x2000)的任何映像二进制文件 | 通过SetProcessMitigationPolicy或进程创建标志 PROCESS_CREATION_MITIGATION_POLICY_IMAGE_LOAD_NO_LOW_LABEL_ALWAYS_ON设置。也可通过名为IMAGELOAD的资源声明ACE为所加载的进程文件设置 |
| 优先选择System32映像 | 可修改加载器的搜索路径,忽略当前搜索路径,始终在%SystemRoot%\\System32目录下(通过相对名称)搜索要加载的特定映像二进制文件 | 通过SetProcessMitigationPolicy或进程创建属性标志 PROCESS_CREATION_MITIGATION_POLICY_IMAGE_LOAD_PREFER_SYSTEM32_ALWAYS_ON设置 |
| 返回流防护(Return Flow Guard,RFG) | 有助于防止其他类型的内存出错漏洞在执行RET指令前进行验证,进而影响到控制流,导致函数未通过返回导向的编程(Return-oriented-programming,ROP)进行调用,并在尚未开始正确执行前被加以利用,或导致针对无效的栈执行。这是控制流完整性(CFI)机制的一部分 | 目前的实现依然在改进健壮性和性能,尚未正式提供,此处提及只是为了保证内容的完整性 |
| 限制设置线程上下文 | 可限制对当前线程上下文的修改 | 由于要等待RFG,目前暂时被禁用,通过配合使用可以让缓解措施更健壮,该措施可能会包含在后续版本的Windows中。此处提及只是为了保证内容的完整性 |
| 加载器连续性 | 可禁止进程动态地加载与进程完整性级别不同的任何 DLL,这是为了预防上述某个签名策略缓解措施由于兼容性顾虑而未在启动时启用。该措施主要针对 DLL 种植攻击 | 通过 SetProcessMitigationPolicy 或进程创建属性标志 PROCESS_CREATION_MITIGATION_POLICY2_LOADER_INTEGRITY_CONTINUITY_ALWAYS_ON 设置 |
| 出错时让堆终止 | 可禁用容错堆(FTH),以及堆出错时持续抛出的异常,为此将直接终止进程。该措施可防止当程序忽略堆异常时,或攻击仅在部分时候导致堆错误时,堆错误被用于在攻击者的控制下强制执行异常处理程序(限制其普遍效果或可靠性) | 通过 HeapSetInformation 或进程创建属性标志 PROCESS_CREATION_MITIGATION_POLICY_HEAP_TERMINATE_ALWAYS_ON 设置 |
| 禁用子进程创建 | 通过在令牌中施加限制,可禁止创建子进程,当模拟该进程的令牌时,任何其他组件都将无法创建进程(例如 WMI 进程创建,或内核组件创建进程) | 通过进程创建属性标志 PROCESS_CREATION_CHILD_PROCESS_RESTRICTED 设置。可使用 PROCESS_CREATION_DESKTOP_APPX_OVERRIDE 标志覆盖,允许打包(UWP)应用程序创建 |
| 所有应用程序包策略 | 正如 7.9 节的介绍,可以让 AppContainer 中运行的应用程序无法访问设置了 ALL APPLICATION PACKAGES SID 的资源。但要求必须具备 ALL RESTRICTED APPLICATION PACKAGES SID。有时这也叫作低特权应用容器(Less Privileged App Container,LPAC) | 通过进程创建属性标志 PROC_THREAD_ATTRIBUTE_ALL_APPLICATION_PACKAGES_POLICY 设置 |

注意，上述部分缓解选项也可以在无须应用程序开发者配合的情况下，针对个别应用程序或个别系统进行配置。为此请打开本地组策略编辑器，随后展开 Computer Configuration，并展开 Administrative Templates，再展开 System，最后双击 Mitigation Options（见图 7-62）。在 Process Mitigation Options 窗口中，输入想要启用的缓解选项对应的“位-数字”值，“1”可以启用对应的选项，“0”可以禁用，或设置为“?”使用默认值或使用由进程请求的值（同样见图 7-62）。“位-数字”可从 Winnt.h 头文件的 PROCESS\_MITIGATION\_POLICY 枚举结果中查找。这样即可将相应的注册值写入所输入的映像名称对应的映像文件执行选项（IFEO）键中。不过目前版本的 Windows 10 创意者更新以及更早的版本会忽略很多新增的缓解措施。为避免这种情况，可手动设置 REG\_DWORDMitigationOptions 注册表值。

![](images/page_627_image_5.webp)

<details>
<summary>text_image</summary>

Local Computer Policy
Computer Configuration
Software Settings
Windows Settings
Administrative Templates
Control Panel
Network
Printers
Server
Start Menu and Taskbar
System
Access-Denied Assistance
App-V
Audit Process Creation
Credentials Delegation
Device Guard
Device Installation
Device Redirection
Disk N/V Cache
Disk Quotas
Distributed COM
Driver Installation
Early Launch Antimalware
Enhanced Storage Access
File Classification Infrastructure
File Share Shadow Copy Provider
Filcsystem
Folder Redirection
Group Policy
Internet Communication Manageme
iSCSI
KDC
Kerberos
Locale Services
Logon
Mitigation Options
Net Logon
Power Management
Recovery
Setting State Comment
Untrusted Font Blocking Not configured No
Process Mitigation Options Not configured No
Previous Setting 7-20%
Not Configured Comment:
Enabled
Disabled
Supported on: At least Windows Server 2016, Windows 10
Options: Help:
Process Mitigation Options Show
Show Contents
Process Mitigation Options
Value name Value
missant.exe 77777177717711177711771177117711771177117711771177117711771177117711771177117711771177117711771177117711771177117711771<nl>OK Cancel Apply
Individuals enforce the range of flags is forced using value set:
NABLE
Id
HUNK_EN
Access.
pt NX (STL)
2 setting(s)
</details>

图 7-62 自定义进程缓解选项

## 7.12.2 控制流完整性

数据执行保护（Data Execution Prevention，DEP）和任意代码防护（Arbitrary Code Guard，ACG）已经使得攻击者很难将可执行代码放入堆或栈、分配新的可执行代码，或更改现有可执行代码。因此单纯面向内存或数据的攻击开始变得更受关注。此类攻击可通过修改内存区域堆控制流进行重定向，例如修改栈的返回地址或修改内存中存储的间接函数指针。这种返回导向的编程（return-oriented-programming，ROP）技术和跳转导向的编程（jump-oriented-programming，JOP）技术通常会被用于违反程序的常规代码流，并将其重定向至感兴趣的代码片段（“小工具”）的已知位置。

由于此类片段通常位于不同函数的中间或末尾，当通过这种方式重定向控制流时，也必须重定向至合法函数的中间或末尾。通过使用控制流完整性（CFI）技术，举例来说，我们就可以验证间接 JMP 或 CALL 指令的目标是否为一个真实函数的开头位置，或验证 RET 指令是否指向预期位置，或验证 RET 指令是否是在函数进入起始位置之后发出的，操作系统和编译器可以检测并阻止大部分此类攻击。

## 1. 控制流防护

控制流防护（Control Flow Guard，CFG）是最早在 Windows 8.1 Update 3 中引入的攻击缓解机制，Windows 10 和 Windows Server 2016 包含了该技术的增强版，同时该功能也在后续的多次系统更新（包含最新的创意者更新）中进一步增强。该技术最初的实现只适用于用户模式代码，但在创意者更新中，CFG 已发展成为一种内核 CFG（Kernel CFG，KCFG）。通过验证间接调用的目标是已知函数的起始位置（下文很快将详细介绍），CFG 解决了 CFI 中间接 CALL/JMP 的问题。如果目标不是已知函数的起始位置，进程将会被终止。图 7-63 显示了 CFG 的运作概念。

CFG 需要支持该功能的编译器的配合，借此在间接改变控制流之前添加对验证代码的调用。Visual C++编译器提供了一个/guard:cf 选项，必须为映像设置该选项（甚至在 C/C++源代码文件层面设置）才能获得对 CFG 的支持（该选项也可用于 Visual Studio GUI 中，位于工程属性的 C/C++/代码生成/控制流防护设置中）。链接器设置中也应该设置该设置，同时对 CFG 的支持也离不开 Visual Studio 所有组件的配合。

一旦存在这些设置，使用“启用 CFG”选项编译的映像（EXE 和 DLL）会在 PE 头部体现这一点。此外，头部的 .gfids PE 节下还会包含一个函数列表，其中列出了有效的间接控制流目标（默认情况下会被带有 .rdata 节的链接器合并）。该列表由链接器构建，包含映像中所有函数的相对虚拟地址（Relative Virtual Address，RVA）。其中可能会包含可能不会被映像中所含代码间接调用的函数，因为无法获知外部代码是否会因为某些合理方式得知函数的地址进而试图调用。导出的函数可能会遇到这种情况，这类函数可在通过 GetProcAddress 获得指针之后调用。

![](images/page_629_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["间接调用前"] --> B["保存目标地址"]
  B --> C["调用验证函数"]
  C --> D{"目标有效吗?"}
  D -->|N| E["终止进程"]
  D -->|Y| F["发起调用"]
  F --> G["继续执行"]
  E --> G
  subgraph sg["\"操作系统代码\""]
    D
    F
  end
  subgraph n["\"编译器\n生成的代码\""]
    B
    C
  end
```
</details>

图 7-63 CFG 的运作概念

然而开发者依然可以使用一种名为 CFG 抑制的技术，该技术可通过 DECLSPEC\_GUARD\_SUPRESS 注释获得支持，可以为有效函数表中的函数添加一个特殊标记，代表开发者从未考虑过该函数会成为任何间接调用或跳转的目标。

有了有效函数目标表后，只需要通过一个简单的验证函数即可将 CALL 或 JMP 指令的目标与表中的函数进行对比。从算法上来看，这会产生一种 O(n) 算法，需要检查的函数数量是相等的，而最糟糕的情况下也无非会等同于表中的函数数量。很明显，控制流中每次一个非常简单的间接修改都对整个数组进行线性扫描会减慢程序的运行速度，因此需要借助操作系统提供的支持来进行更高效的 CFG 检查。下一节将介绍 Windows 的具体做法。

## 实验:控制流防护的相关信息

Visual Studio 中的 DumpBin 工具可以显示有关 CFG 的基本信息。下列例子是针对 Smss 转储的头部和加载器配置信息。

```txt
c:\> dumpbin /headers /loadconfig c:\windows\system32\smss.exe
Microsoft (R) COFF/PE Dumper Version 14.00.24215.1
Copyright (C) Microsoft Corporation. All rights reserved.
Dump of file c:\windows\system32\smss.exe
PE signature found
File Type: EXECUTABLE IMAGE
FILE HEADER VALUES
    8664 machine (x64)
        6 number of sections
    57899A7D time date stamp Sat Jul 16 05:22:53 2016
        0 file pointer to symbol table
        0 number of symbols
    F0 size of optional header
    22 characteristics
        Executable
        Application can handle large (>2GB) addresses
```

```txt
OPTIONAL HEADER VALUES
    20B magic # (PE32+)
    14.00 linker version
    12800 size of code
    EC00 size of initialized data
      0 size of uninitialized data
    1080 entry point (0000000140001080) NtProcessStartupW
    1000 base of code
    140000000 image base (0000000140000000 to 0000000140024FFF)
    1000 section alignment
    200 file alignment
    10.00 operating system version
    10.00 image version
    10.00 subsystem version
      0 Win32 version
    25000 size of image
      400 size of headers
    270FD checksum
      1 subsystem (Native)
    4160 DLL characteristics
        High Entropy Virtual Addresses
        Dynamic base
        NX compatible
        Control Flow Guard
```

```txt
Section contains the following load config:

    000000D0 size
        0 time date stamp
    0.00 Version
        0 GlobalFlags Clear
        0 GlobalFlags Set
        0 Critical Section Default Timeout
        0 Decommit Free Block Threshold
        0 Decommit Total Free Threshold
    0000000000000000 Lock Prefix Table
        0 Maximum Allocation Size
        0 Virtual Memory Threshold
        0 Process Heap Flags
        0 Process Affinity Mask
        0 CSD Version
    0800 Dependent Load Flag
    000000000000000 Edit List
    000000140020660 Security Cookie
    0000001400151C0 Guard CF address of check-function pointer
    0000001400151C8 Guard CF address of dispatch-function pointer
    0000001400151D0 Guard CF function table
        2A Guard CF function count
    00010500 Guard Flags
        CF Instrumented
        FID table present
        Long jump target table present
    0000 Code Integrity Flags
    0000 Code Integrity Catalog
    00000000 Code Integrity Catalog Offset
    00000000 Code Integrity Reserved
    00000000000000 Guang CF address taken IAT entry table
```

```txt
0 Guard CF address taken IAT entry count
0000000000000000 Guard CF long jump target table
0 Guard CF long jump target count
0000000000000000 Dynamic value relocation table

Guard CF Function Table

Address
-------
000000140001010 _TlgEnableCallback
000000140001070 SmpSessionComplete
000000140001080 NtProcessStartupW
000000140001B30 SmscpLoadSubSystemsForMuSession
000000140001D10 SmscpExecuteInitialCommand
000000140002FB0 SmpExecPgm
000000140003620 SmpStartCsr
0000001400039F0 SmpApiCallback
000000140004E90 SmpStopCsr
```

上述输出结果中，与 CFG 有关的文字均加粗显示，下文很快将会介绍。目前，可以打开 Process Explorer，右击进程列头，选择 Select Columns。随后在 Process Image 选项卡下选中 Control Flow Guard 选项。还可在 Process Memory 选项卡下选中 Virtual Size 选项，随后应该看到图 7-64 所示的界面。

![](images/page_631_image_4.webp)

<details>
<summary>text_image</summary>

Process
Architect Manager.exe
armsvc.exe
audiodg.exe
BrcmMgmtAgent.exe
Calculator.exe
CfgTest.exe
conhost.exe
conhost.exe
conhost.exe
conhost.exe
conhost.exe
conhost.exe
creator-ws.exe
crss.exe
crss.exe
CxMonSvc.exe
CxUtilSvc.exe
dasHost.exe
devenv.exe
devenv.exe
devenv.exe
devenv.exe
devenv.exe
dlihost.exe
DPAgent.exe
DpAgent.exe
CPU Usage: 14.26% Commit Charge: 50.80% Processes: 207 Physical Usage: 37.24%
</details>

图 7-64 在 Process Memory 选项卡下选中 Virtual Size 选项的界面

可以看到，大部分微软提供的进程（包括 Smss、Csrss、Audiodg、Notepad 等）在构建时已经启用了 CFG。启用 CFG 的进程的 Virtual Size（虚拟大小）非常大。之前曾经提过，虚拟大小代表进程使用的地址空间总量（无论相关内存是已提交还是保留的内存）。作为对比，Private Bytes 列显示的私有已提交内存远远小于虚拟大小（不过虚拟大小也包含了非私有内存）。对于 64 位进程，虚拟大小最少可达 2TB，下文很快会介绍这样做的原因。

## 2. CFG 位图

如前所述，迫使程序每发出几个指令就针对一个函数调用列表进行迭代，这种做法很不实际。因此系统并未使用线性的 O(n)算法，出于性能方面的考虑使用了 O(1)算法，借此保证了无论表中存在多少函数，查找所需的时间都是固定的。而这种固定不变的查找时间也需要尽可能短。因此最适合的选择也就很明显了，即可以对目标函数的地址进行索引的数组，借此可以知道某个地址是有效还是无效（例如简单的 BOOL）。然而由于地址空间最大可达 128TB，这样的数组本身就必须为 128TB\*sizeof(BOOL)，这种比地址空间本身还要大的容量是无法接受的。还有更好的做法吗？

首先，考虑这样一种事实:编译器应该借助16字节边界生成x64函数代码。这就可以将数组需要的容量减小至仅8TB \* sizeof(BOOL)。但使用整个BOOL（最糟糕的情况为4字节，最佳情况为1字节）是一种很浪费的做法。我们只需要有效或无效的一种状态，因此只需要1位就够了。这产生了一个简单的计算:8TB/8，只需要1TB足以。然而不幸的是，这会遇到一个问题:无法保证编译器以16位二进制形式生成所有函数。手动编写的汇编代码以及某些优化措施可能会违反这个规则。因此我们需要想出一种解决方案。一种可行的做法是直接使用另一个位来代表该函数是否从接下来的15个字节中的任何位置开始，而不是从16字节的边界处开始。因此，我们有了下列可能。

(1)  $\{0,0\}$ 。没有任何有效函数从自己内部的16字节边界开始。
(2) $\{1,0\}$ 。一个有效的函数恰好从自己内部的16字节对齐地址开始。
(3)  $\{1,1\}$ 。一个有效的函数从自己内部 16 字节地址的某个位置开始。

幸亏有了这些可能，如果攻击者试图调用某个函数，而该函数被链接器标记为16字节对齐，那么2位状态就会是 $\{1,0\}$ ，而地址中需要的位（也就是位3和位4）将会是 $\{1,1\}$ ，因为这个地址不能16字节对齐。因此如果一开始链接器并未生成对齐的函数，攻击者将只能调用函数中前16字节内的任意指令（如上所述，此时的位将会是 $\{1,1\}$ ）。甚至此时，该指令也必须在某种意义上对攻击者是有用的，同时不会导致函数崩溃（通常只能实现某种类型的栈透视或小工具，并会终止于RET指令）。

理解了上述情况后，我们就可以应用下列公式计算 CFG 位图（bitmap）的大小。

(1) X86 或 x64 上的 32 位应用程序: 2GB / 16 \* 2 = 32MB。
（2）使用 3GB 模式引导的 x86 系统上，具备/LARGEADDRESSAWARE 的 32 位应用程序:3GB / 16 \* 2 = 48MB。
(3) 64位应用程序: 128TB/16\*2=2TB。
(4) X64 系统上, 具备/LARGEADDRESSAWARE 的 32 位应用程序: $4\mathrm{GB} / 16 * 2 = 64\mathrm{MB}$, 外加位图本身的大小, 这是为了向受保护的 64 位 Ntdll.dll 和 WoW64 组件提供支持, 因此为 $2\mathrm{TB} + 64\mathrm{MB}$ 。

为执行的每个进程分配并填充 2TB 的位，这依然会造成难以承受的性能开销。虽然已经让间接调用本身的执行开销变得固定了，但进程的启动可承受不了那么长的时间，并且 2TB 的已提交内存会导致提交限额立即被耗尽。因此这里还使用了两个能节约内存并改善性能的技巧。

首先，内存管理器只会基于一种假设来保留位图，这种假设是:在 CFG 位图访问过程中，CFG 验证函数会将出现的异常视作一种指示，认为位的状态为  $\{0,0\}$ 。因此只要包含 4KB 位状态的区域均为  $\{0, 0\}$ ，那么就可以维持保留状态，仅至少一位被设置为  $\{1, X\}$  的页面才需要提交。

随后，按照内存管理中有关 ASLR 的讨论（见第 5 章），系统通常只在引导时执行库文件的随机化/重新放置，并且只进行一次，因而为了改善性能，应该避免反复进行重新放置。因此当支持 ASLR 的库被首次载入特定地址后，它就会始终驻留在这个地址上。同时这也意味着一旦针对该库中的函数计算出了相关位图状态，对所有其他加载了相同库的进程来说，位图都会是相同的。因此内存管理器会将 CFG 位图视作一种由页面文件支撑的可共享内存区域，并且和共享的位相对应的物理页面仅需要在 RAM 中存在一次。

这样即可降低将页面提交至 RAM 的开销，同时意味着只有私有内存相对应的位需要计算。在普通应用程序中，私有内存是不可执行的，除非某些库使用了写入时复制（但这种情况并不会在映像加载时发生），因此只要共享了相同的库，并且其他应用程序已经加载过这些库，那么加载应用程序的开销几乎就可以忽略。下一个实验会演示这一点。

## 实验:控制流防护位图

打开 VMMap 工具并选择一个 Notepad 进程。我们应该可以看到 Sharable 块占据了很大一部分空间，如图 7-65 所示。

![](images/page_633_image_7.webp)

<details>
<summary>text_image</summary>

VARIE System
File Edit View Tools Options Help
Process: notepad.exe
PID: 17588
Committed:
126,192 K
Private Bytes:
2,524 K
Working Set:
5,372 K
Type Size Committed Private Total WS Private WS Shareable WS Shared WS Locked W.
Total 2,147,611,772 K 126,192 K 2,524 K 5,372 K 1,496 K 3,876 K 3,852 K
Image 65,652 K 65,652 K 1,168 K 3,176 K 412 K 2,764 K 2,752 K
Mapped File 22,196 K 22,196 K
Heap 3,104 K 356 K 752 K 616 K 612 K 4 K
Managed Heap
Stack 512 K 80 K 80 K 12 K 12 K
Private Data 3,280 K 40 K 40 K 20 K 15 K 4 K 4 K
Page Table 444 K 444 K 844 K 444 K 444 K
Unusable 3,088 K
Free 135,291,342,080 K
< >
Address Type Size Committed Private Total WS Private WS Shareable WS Share Lock...
① 00007DF5FF040000 Shareable 2,147,483,648 K 25,496 K 208 K 208 K 204 K
② 000002B3B48A0000 Shareable 20,480 K 4,380 K 100 K 100 K 100 K
③ 000002B3BA410000 Shareable 4,052 K 4,092 K
④ 000002B3B4580000 Shareable 1,568 K 252 K 60 K 60 K 60 K
⑤ 000002B3B4710000 Shareable 1,540 K 1,540 K 504 K 504 K 504 K
⑥ 00007FF65F40000 Shareable 1,024 K 20 K 4 K 4 K 4 K
⑦ 000002B3B5DC0000 Shareable 812 K 812 K 168 K 168 K
⑧ 00007FFE58O40000 Shareable 149 K 149 K 8 K 8 K
⑨ 000002B3B4170000 Shareable 88 K 88 K 20 K 20 K 20 K
⑩ 000002B3B44B0000 Shareable 16 K 16 K 12 K 12 K 12 K
⑪ 000002B3B4190000 Shareable 16 K 16 K 8 K 8 K 8 K
⑫ 000002B3B4160000 Shareable 16 K 16 K
< ><
</details>

图 7-65 Sharable 块占据了很大一部分空间

我们可以按照大小对底部窗格的内容排序，随后即可快速找到 CFGBitmap 用掉的一个大块。此外，如果将调试器附加到该进程并运行!address 命令，我们可以看到 WinDBG 会将 CFG 位图直接凸显出来。

```txt
+     7df5'ff530000 7df6'0118a000 0'01c5a000 MEM_MAPPED MEM_RESERVE
Other [CFG Bitmap]
```

```txt
7df6'0118a000 7df6'011fb000 0'00071000 MEM_MAPPED MEM_COMMIT PAGE_NOACCESS
Other [CFG Bitmap]
7df6'011fb000 7ff5'df530000 1ff'de335000 MEM_MAPPED MEM_RESERVE
Other [CFG Bitmap]
7ff5'df530000 7ff5'df532000 0'00002000 MEM_MAPPED MEM_COMMIT PAGE_READONLY
Other [CFG Bitmap]
```

请留意标记为 MEM\_RESERVE 的块到底有多大，在这些区域中间还有 MEM\_COMMIT，代表设置了至少一个有效位状态{1, X}。另外，所有（或几乎所有）这些区域会被标记为 MEM\_MAPPED，因为它们属于共享的位图。

## 3. CFG 位图的构造

在系统初始化时，将调用 MiInitializeCfg 函数为 CFG 的支持进行初始化。该函数会根据平台差异，使用前文提到的相应大小创建一个或两个节对象（MmCreateSection）作为保留内存。对于 32 位平台，一个位图就够了。对于 x64 平台，则需要两个位图，一个用于 64 位进程，另一个用于 Wow64 进程（32 位应用程序）。这些节对象的指针会被存储到 MiState 全局变量的一个子结构中。

当创建了进程后，相应的节会以安全的方式映射至进程的地址空间。此处的“安全”是指这个节无法被进程内部运行的代码取消映射或更改其保护属性。（否则恶意代码就可以直接取消内存映射，重新分配，并将一切用1位填充，进而禁用CFG，或通过让该区域可以读取/写入而修改任何数据。）

用户模式的 CFG 位图会在遇到下列场景时填充数据。

（1）在映像映射过程中，由于 ASLR（有关 ASLR 的详情见第 5 章）的作用，映像会以动态方式重新放置，此时会提取这些映像的间接调用目标元数据。如果映像不具备间接调用目标元数据，这意味着它在编译时未使用 CFG 选项，此时会假设映像中的每个地址都是可以间接调用的。正如前所述，由于我们对动态重放置映像的预期是:它们会加载到每个进程中相同的地址上，因此它们的元数据会被用于填充 CFG 位图所用的共享节。

（2）在映像映射过程中，非动态重放置的映像以及未映射至首选基址的映像需要特殊处理。对于此类映像的映射，CFG 位图的相关页面将会是私有的，并会使用来自映像的 CFG 元数据进行填充。如果映像的 CFG 位存在于共享的 CFG 位图中，还会通过一个特殊检查确保所有相关 CFG 位图页依然是可以共享的。如果情况并非如此，私有 CFG 位图页将使用来自映像的 CFG 元数据进行填充。

（3）当以可执行的方式分配或取消分配虚拟内存时，CFG 位图的相关页会成为私有的，并且默认会被初始化为全部为 “1” 的状态。诸如即时（just-in-time，JIT）编译等场景需要这样做，因为此时代码是即时生成并执行的（例如 .NET 或 Java）。

## 4. CFG 保护加固

虽然 CFG 采取了较多的措施来防止不同类型的攻击利用间接调用或跳转，但这种机制依然可以通过下列方式绕过。

（1）如果进程可以被欺骗，或现有 JIT 引擎被滥用于分配可执行内存，所有相应的位都会被设置为  $\{1,1\}$ ，这意味着所有内存都会被视作有效的调用目标。

(2) 对于 32 位应用程序, 如果预期的调用目标为 \_stdcall (标准调用惯例), 但攻击者能够将间接调用的目标改为 \_cdecl (C 调用惯例), 栈将会出错, 因为和标准函数调用不同, C 调用函数并不清理调用方的参数。由于 CFG 无法区分不同的调用惯例, 因此将会导致栈出错, 进而由攻击者控制的返回地址就有可能绕过 CFG 缓解措施。
（3）类似地，编译器生成的 setjmp/longjmp 目标对于真正的间接调用，具体行为上会有差异，但 CFG 无法区分。
（4）某些间接调用更难进行保护，例如导入地址表（Import Address Table，IAT）或延迟加载地址表（delay-load address table），它们通常位于可执行文件的只读节内。
（5）导出的函数可能并不是我们需要的间接函数调用。

Windows 10 通过进一步完善 CFG 解决了所有这些问题。首先为 VirtualAlloc 函数引入了名为 PAGE\_TARGETS\_INVALID 的新标志，并为 VirtualProtect 函数引入了 PAGE\_TARGETS\_NO\_UPDATE 标志。通过设置这些标志，分配可执行内存的 JIT 引擎将不会再看到自己分配的所有位都被设置为{1, 1}的状态，而是必须手动调用 SetProcessValidCallTargets 函数（并由后者调用原生的 NtSetInformationVirtualMemory 函数），这样就可以指定 JIT 编译代码的真正函数起始地址。此外，该函数会使用 DECLSPEC\_GUARD\_SUPPRESS 标记为抑制的调用，这样就可以确保攻击者无法使用间接 CALL 或 JMP 调用到这个函数中，哪怕调用到函数的起始地址（由于这是一种本质上就比较危险的函数，通过受到控制的栈或寄存器调用它可能导致绕过 CFG）。

随后，改进后的 CFG 将我们在本节开头处介绍的流程更改为一种更精练的流程。在这种流程中，加载器并没有实现一种简单的“验证目标，然后返回”的函数，而是实现了一种“验证目标，调用目标，检查栈，然后返回”的函数，该函数会用于 32 位应用程序（或借助 WoW64 运行的应用程序）的子集。这种改进的执行流程如图 7-66 所示。

![](images/page_635_image_9.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["间接调用前"] --> B["保存目标地址"]
  B --> C["调用验证函数"]
  C --> D{"目标有效吗?"}
  D -->|Y| E["保存栈指针"]
  E --> F["发起调用"]
  F --> G{"栈指针相同吗?"}
  G -->|N| H["终止进程"]
  G -->|Y| I["继续执行"]
  D -->|N| H
  H --> J((""))
  
  subgraph sg["\"操作系统代码\""]
    D
    E
    F
    G
  end
  
  subgraph n["\"编译器\n生成的代码\""]
    B
    C
  end
```
</details>

图 7-66 改进后的 CFG 的执行流程

随后，改进的 CFG 还在可执行文件内部增加了额外的表，例如地址提取 IAT(address taken IAT）以及长跳地址（long jump address）表。当编译器启用了 longjmp 和 IAT CFG 保护后，这些表可被用于存储特定类型间接调用的目标地址，而相关函数并未放置在常规的函数表中，因此并未体现在位图中。这意味着如果代码试图间接跳转/调用至此类函数，将会被视作非法转换。而 C 运行时和链接器会通过手动检查表的方式验证这些目标（例如 longjmp 函数）。虽然这种方式的效率比位图低，但这些表中的函数数量很少，甚至不包含函数，因此开销也是可接受的。

最后，改进的 CFG 实现了一种名为导出抑制的功能，但要求编译器必须能支持该功能且被进程缓解策略所启用。（有关进程级别缓解的内容见 7.12.1 节。）启用该功能后，将实现一个新的位状态（前文曾将  $\{0,1\}$  作为一个未定义的状态），该状态意味着函数有效但被抑制导出了，因此将被加载器区别对待。

如果需要了解特定二进制文件中包含哪些功能，可以在映像加载配置目录（image load configuration directory）中查看控制流防护位，之前提到的 DumpBin 应用程序可以解码这些信息。作为参考，这些防护位见表 7-21。

表 7-21 控制流防护位

| 标志符号 | 值 | 描述 |
| --- | --- | --- |
| IMAGE_GUARD_CF_INSTRUMENTED | 0x100 | 意味着该模块支持 CFG |
| IMAGE_GUARD_CFW_INSTRUMENTED | 0x200 | 该模块可执行 CFG 并写入完整性检查 |
| IMAGE_GUARD_CF_FUNCTION_TABLE_PRESENT | 0x400 | 该模块包含可感知 CFG 的函数列表 |
| IMAGE_GUARD_SEURITY_COOKIE_UNUSED | 0x800 | 该模块并未使用编译器/GS 标志提供的安全 Cookie |
| IMAGE_GUARD_PROTECT_DELAYLOAD_IAT | 0x1000 | 该模块支持只读延迟加载导入地址表(IAT) |
| IMAGE_GUARD_DELAYLOAD_IAT_IN_ITS_OWN_SECTION | 0x2000 | 延迟加载 IAT 位于自己的节中,因此如果需要可以再次获得保护 |
| IMAGE_GUARD_CF_EXPORT_SUPPRESSION_INFO_PRESENT | 0x4000 | 该模块包含抑制导出信息 |
| IMAGE_GUARD_CF_ENABLE_EXPORT_SUPPRESSION | 0x8000 | 该模块启用了导出抑制 |
| IMAGE_GUARD_CF_LONGJUMP_TABLE_PRESENT | 0x10000 | 该模块包含 longjmp 目标信息 |

## 5. 加载器与CFG的交互

虽然 CFG 位图由内存管理器负责构建，但用户模式加载器（见第 3 章）也起到了两个作用。首先是在该功能被启用时（例如调用方可能请求不为子进程启用 CFG，或进程本身并不支持 CFG）动态地启用 CFG 支持。这是由加载器函数 LdrpCfgProcessLoadConfig 负责的，每次加载模块时均会调用它来初始化 CFG。如果模块 PE 可选头中的 DllCharacteristics 标志未设置 CFG 标志（IMAGE\_DLLCHARACTERISTICS\_GUARD\_CF），那么 IMAGE\_LOAD\_CONFIG\_DIRECTORY 结构的 GuardFlags 成员就不会设置 IMAGE\_GUARD\_CF\_INSTRUMENTED 标志，或内核可能强制为该模块关闭了 CFG，此时将不执行任何操作。

其次，如果模块确实使用了 CFG，LdrpCfgProcessLoadConfig 将从映像获取间接检查函数指针（IMAGE\_LOAD\_CONFIG\_DIRECTORY 结构的 GuardCFCheckFunctionPointer 成员），并将其设置为 Ntdll 中的 LdrpValidateUserCallTarget 或 LdrpValidateUserCallTargetES，具体设置为哪个取决于是否启用了导出抑制。此外，该函数首先会确保间接指针未被通过某种方法修改为指向模块本身的外部。

此外，如果使用改进的 CFG 编译该二进制文件，那么还有第二个间接例程可供使用，它会调用分发 CFG 例程。该例程可用于实现前文介绍的增强的执行流。如果映像包含这样的函数指针（位于上述结构中的 GuardCFDispatchFunctionPointer 成员内），那么会被初始化为 LdrpDispatchUserCallTarget；如果启用了导出抑制，则会被初始化为 LdrpDispatchUserCallTargetES。

![](images/page_637_image_4.webp)

注意 在某些情况下，内核本身可以代表用户模式来模拟或执行间接跳转或调用。如果存在这种可能，内核会实现自己的 MmValidateUserCallTarget 例程，由它来执行与 LdrpValidateUserCallTarget 相同的工作。

启用 CFG 的编译器所生成的代码会对位于 Ntdll 中的 LdrpValidateCallTarget(ES)或 LdrpDispatchUserCallTarget(ES)函数发起间接调用。该函数使用目标分支地址，并会检查函数的位状态值。

（1）如果位状态为 $\{0,0\}$ ，分发有可能是无效的。
(2) 如果位状态为 $\{1,0\}$ ，且地址已经16字节对齐，分发是有效的。否则有可能是无效的。
（3）如果位状态为 $\{1,1\}$ ，且地址并未16字节对齐，分发是有效的。否则有可能是无效的。
（4）如果位状态为 $\{0,1\}$ ，分发有可能是无效的。

如果分发有可能是无效的，将执行 RtlpHandleInvalidUserCallTarget 函数来确定必要的操作。首先，它会检查进程是否允许调用抑制，这是一种不常见的应用程序兼容性选项，可在启用应用程序验证程序的情况下设置，或通过注册表设置。如果是这种情况，则会检查该地址是否可抑制，这也是并不需要使用位图的原因（防护函数表项中的一个特殊标志表明了这一点）。对于这种情况，将允许进行调用。如果函数完全无效（意味着不在表中），那么该分发会被忽略，进程将被终止。

其次，还将通过检查来确定是否启用了导出抑制。如果启用，会使用导出抑制地址列表检查目标地址，这也是通过防护函数表项中的另一个标志表明的。对于这种情况，加载器会验证目标地址是否为到另一个 DLL 的导出表的转发器引用，因为对于使用导出抑制的映像，这是唯一允许的间接调用方式。这些工作由一个复杂的检查进行，该检查确保了目标地址位于不同映像中，其映像加载目录启用了导出抑制，并且该地址位于这个映像的导入目录中。如果检查结果匹配，将通过前文提到的 NtSetInformationVirtualMemory 调用内核，并将位状态改为{1,0}。如果上述任何一项检查失败，或并未启用导出抑制，那么进程将被终止。

对于 32 位应用程序，如果进程启用了 DEP（有关 DEP 的详情请参阅第 5 章），还将进行另一项检查。否则由于不存在任何执行保证，错误的调用将被允许，例如这可能是由于一款老应用程序出于正当原因调用到堆或栈。

最后，为了节约空间，庞大的{0,0}位状态并未提交，如果对CFG位图的检查最终落在了保留页面，这将会导致访问冲突异常。在x86系统中，异常处理的开销非常高，因此并没有将这个工作交给验证代码来处理，而是留给常规的填充过程来处理。（有关异常分发的详情请参阅卷2第8章。）用户模式分发程序处理程序KiUserExceptionDispatcher会通过特殊的检查识别出验证函数内的 CFG 位图访问冲突异常，如果异常代码为 STATUS\_IN\_PAGE\_ERROR，将可自动恢复执行。这种做法也简化了 LdrpValidateUserCallTarget(ES) 和 LdrpDispatchUserCallTarget(ES) 中的代码，因为无须在它们内部包含异常处理代码。在 x64 系统中，异常处理程序只需注册到表中，即可使用与前文描述的逻辑来运行 LdrpICallHandler 处理程序。

## 6. 内核 CFG

虽然使用 Visual Studio 配合/guard:cf 选项编译的驱动程序最终可获得和用户模式映像相同的二进制属性，但第一版 Windows 10 并未用到这些数据。用户模式 CFG 位图可受到更高级别、更高可信度实体（内核）的保护，但如果创建内核 CFG 位图，这种位图将无法获得真正的“保护”。恶意攻击只需要修改自己所要修改的位所在页面对应的 PTE，将其标记为读取/写入，就可以继续进行间接调用或跳转。因此这种烦琐但可绕过的缓解措施就没什么意义了。

随着越来越多用户开始启用 VBS 功能，VTL 1 所提供的更高的安全边界可以加以充分利用。SLAT 页表项解决了这个问题，它可以针对 PTE 页面保护的变化提供第二层边界。虽然由于 SLAT 项被标记为只读，因此位图可被 VTL 0 读取，但如果内核攻击者试图更改 PTE，将其标记为读取/写入，那么将无法针对 SLAT 项执行这样的操作。因此这会被判断为无效的 KCFG 位图访问，进而获得 HyperGuard 的保护（仅限遥测使用，因为这些位无论如何都无法更改）。

KCFG 的实现与普通的 CFG 几乎完全相同，但也有些差异，例如未启用导出抑制、不支持 longjmp，以及不能以 JIT 为目的动态地请求额外位。这些事情不能由内核驱动程序来执行。实际上，这些位会在每次加载驱动程序映像时，由防护表中的常规函数项根据“地址提取 IAT 表”项（如果设置的话）设置在位图中；对于 HAL 和内核则会在引导过程中由 MiInitializeKernelCfg 设置。如果未启用虚拟机监控程序，并且不支持 SLAT，那么上述这些机制都不会进行初始化，内核 CFG 将继续处于禁用状态。

与用户模式的相同点在于，在增强的 CFG 模式下，加载配置数据目录中的动态指针会被更新，并会指向检查函数的\_\_guard\_check\_icall，以及分发函数的\_\_guard\_dispatch\_icall。此外还将通过一个名为 guard\_icall\_bitmap 的变量保存位图的虚拟地址。

对于内核 CFG 还有最后一个细节需要注意:不幸的是，此时将无法配置动态驱动程序验证程序设置（驱动程序验证程序的内容见第 6 章），因为这需要添加动态内核挂钩并将执行重定向至可能不包含在位图中的函数。此时将返回 STATUS\_VRF\_CFG\_ENABLED(0xC000049F)，并且需要重新引导（重新引导时，即可使用当时存在的验证程序的驱动程序来构建位图）。

## 7.12.3 安全声明

之前我们曾介绍过控制流防护是如何终止进程的，此外还介绍了某些其他缓解措施或安全功能如何通过抛出异常来终止这些进程。不过更重要的是，我们必须明确这些安全违规活动中到底发生了什么，因为这些情况下都隐藏了有关这些机制的重要细节。

实际上，当发生了与安全有关的违规情况，例如 CFG 检测到错误的间接调用或跳转，进而通过标准的 TerminateProcess 机制终止进程时，这样的措施还不够。此时并没有导致崩溃，也没有将遥测数据发送给微软。而这些都是很重要的管理员工具，可以帮助他们理解可能发生了潜在的攻击或存在应用程序兼容性问题，而微软也需要借此追踪正在进行中的零日（zero-day）攻击。从另一方面来看，虽然抛出异常就可以获得所需的结果，但异常也可以进行回调，借此即可进行如下操作。

(1) 如果/SAFESEH 和 SEHOP 缓解选项未启用, 则可能会被攻击者挂接, 导致安全检查在一开始就为攻击者提供了控制权, 或者攻击者可以直接 “自行忍受” 异常。
（2）可能被软件中合理的部分通过未处理的异常筛选器或矢量化的异常处理程序挂接，这都可能导致无意中忍受了异常。
（3）与上述情况类似，但也可能被将自己的库注入进程的第三方产品拦截。很多安全工具都会遇到类似问题，这也可能导致异常无法被正确提交给 Windows 错误报告（WER）机制。
（4）进程可能会向 WER 注册应用程序恢复回调。随后就可能向用户显示不那么明确的界面，并可能在当前被攻击的状态下重新启动进程，导致通过反复不断的崩溃/启动循环忍受异常。
(5) 在基于 $\mathrm{C}++$ 的产品中, 很可能被外部的异常处理程序发现, 就好像由程序本身“抛出”了异常那样, 这也可能导致忍受异常或以不安全的方式继续执行。

要解决这些问题，需要一种机制抛出无法被 WER 服务之外的其他任何进程组件拦截的异常，并且必须保证自己可以收到异常。这就需要用到安全声明（security assertion）。

## 1. 编译器和操作系统的支持

当微软库、程序或内核组件遇到不寻常的安全状况时，或当缓解措施被认为会对安全状态产生危胁时，此时会用到 Visual Studio 支持的一种特殊编译器内部对象（intrinsic): \_fastfail。该对象可以接受一个参数作为输入。或者也可以调用 Ntdll.dll 中的运行时库（Rtl）函数 RtlFailFast2，其自身就包含了 \_fastfail 内部对象。某些情况下，WDK 或 SDK 包含的内联函数也可以调用该内部对象，例如在使用 LIST\_ENTRY 函数 InsertTailList 和 RemoveEntryList 时；在其他情况下，则由通用 CRT（Universal CRT，uCRT）本身在自己的函数中使用该内部对象。另外在被应用程序调用时，API 需要执行某些检查，此时也可能用到该内部对象。

无论什么情况, 当编译器看到该内部对象时, 它就会生成接受该输入函数的汇编代码, 并将其移动至 RCX (x64) 或 ECX (x86) 寄存器, 随后使用编号 0x29 发送软件中断。(有关中断的详细信息参见卷 2 第 8 章。)

在 Windows 8 和后续版本中，这个软件中断会和处理程序 KiRaiseSecurityCheckFailure 一起注册至中断分发表（Interrupt Dispatch Table，IDT），我们可以在调试器中使用!idt29 命令自行验证这一点。这会导致（出于兼容性的原因）KiFastFailDispatch 被配合 STATUS\_STACK\_BUFFER\_OVERRUN 状态代码（0xC0000409）进行调用。随后将通过 KiDispatchException 定期进行异常分发，但这些异常会被视作二次异常，这意味着调试器和进程将不再获得通知。

这种情况将被特殊对待，并且会照常向 WER 的错误 ALPC 端口发送错误信息。WER 会将该异常声明为不可持续的，随后这会导致内核使用系统调用 ZwTerminateProcess 终止进程。因此这就保证了一旦使用中断，该进程将不再继续返回到用户模式，WER 将会获得通知，并且进程将被终止（另外，错误代码将等同于异常代码）。在生成异常记录后，第一个异常的参数将作为输入参数提供给\_\_fastfail。

内核模式代码也可以抛出异常，但此时将调用 KibugCheckDispatch，这会导致一种特殊的内核模式崩溃（bugcheck），其代码为 0x139（KERNEL\_SECURITY\_CHECK\_FAILURE），其中第一个参数将作为输入参数提供给\_\_fastfail。

## 2. Fast fail/安全声明代码

由于\_\_fastfail 这个内部对象包含的一个输入参数会包含于异常记录或崩溃界面中，借此失败检查即可识别系统或进程的哪部分无法正确工作或遇到了安全违规问题。表 7-22 列出了各种失败条件及其含义或影响。

表 7-22 \_\_fastcall 失败代码

| 代码 | 含义 |
| --- | --- |
| Legacy OS Violation (0x0) | 遗留二进制文件中的老版本缓冲区安全检查失败,并已转换为安全声明 |
| V-Table Guard Failure (0x1) | Internet Explorer 10和后续版本中的虚拟表防护缓解选项遇到了错误的虚拟函数表指针 |
| Stack Cookie Check Failure (0x2) | /GS编译器选项生成的栈Cookie(也叫作stack canary)已出错 |
| Corrupt List Entry (0x3) | 用于操作LIST_ENTRY结构的一个宏检测到不一致的链接列表,其中的祖父项或子孙项并未指向所操作列表中的父项或子项 |
| Incorrect Stack (0x4) | 攻击者控制的栈在运行过程中,调用了通常被用于基于ROP的攻击的用户模式或内核模式API,因此这个栈已经不是预期的栈 |
| Invalid Argument (0x5) | 用户模式CRT API(典型情况)或其他敏感函数被使用无效参数调用,意味着栈可能被进行了基于ROP的利用,或者栈已经出错 |
| Stack Cookie Init Failure (0x6) | 栈Cookie的初始化失败,意味着映像可能被修补或出错 |
| Fatal App Exit (0x7) | 应用程序使用了FatalAppExit用户模式API,可将其转换为安全声明以便充分发挥其优势 |
| Range Check Failure (0x8) | 对某些固定的数组缓冲区进行额外的验证检查,已确认数组元素索引是否位于预期界限内 |
| Unsafe Registry Access (0x9) | 内核模式驱动程序正试图从可被用户控制的配置单元(如应用程序配置单元或用户配置文件配置单元)访问注册表数据,但并未使用RTL_QUERY_REGISTRY_TYPECHECK标志保护自己 |
| CFG Indirect Call Failure (0xA) | 控制流防护检测到间接CALL或JMP指令的目标地址并非CFG位图的有效分发 |
| CFG Write Check Failure (0xB) | 具备写保护的控制流防护检测到对受保护数据的无效写操作。该功能(/guard:cfw)仅用于支持微软的内部测试 |
| Invalid Fiber Switch (0xC) | 为无效纤程使用了SwitchToFiber API,或从尚未转换为纤程的线程使用了该API |
| Invalid Set of Context (0xD) | 在试图还原时(由于异常或SetThreadContext API)检测到无效的上下文记录结构,其中的栈指针无效。仅在进程激活了CFG后需要进行该检查 |
| Invalid Reference Count (0xE) | 对引用进行计数的对象(如内核模式的OBJECT_HEADER或Win32k.sys GDI对象)的引用计数低于0的下限,或超过上限的值重新归零 |
| Invalid Jump Buffer (0x12) | 对包含无效栈地址或无效指令指针的跳转缓冲区尝试发起了longjmp操作。仅在进程激活了CFG后需要进行该检查 |
| MRDATA Modified (0x13) | 加载器中可变的只读数据堆/节已被修改。仅在进程激活了CFG后需要进行该检查 |
| Certifi cation Failure (0x14) | 在解析证书时,一个或多个Cryptographic Services API遇到了问题,或遇到了无效的ASN.1流 |
| Invalid Exception Chain (0x15) | 使用/SAFESEH链接,或具备SEHOP缓解措施的映像遇到了无效的异常处理程序分发 |
| Crypto Library (0x16) | CNG.SYS、KSECDD.SYS或其用户模式的等价API遇到了某些关键失败 |
| Invalid Call in DLL Callout (0x17) | 在用户模式加载器的通知回调过程中遇到调用危险函数的企图 |
| Invalid Image Base (0x18) | 用户模式映像加载器遇到了__ImageBase(IMAGE_DOS_HEADER结构)的无效值 |
| Delay Load Protection Failure (0x19) | 在延迟加载导入的函数时,发现延迟加载IAT已出错。仅在进程激活了CFG并且启用延迟加载IAT保护时需要进行该检查 |
| Unsafe Extension Call (0x1A) | 在调用某些内核模式扩展API且调用方状态有误时进行该检查 |
| Deprecated Service Called (0x1B) | 在调用某些不再受支持且未经文档化的系统调用时进行该检查 |
| Invalid Buffer Access (0x1C) | 当常规缓冲区结构因为某些情况出错时,由Ntdll中的运行时库函数和内核进行该检查 |
| Invalid Balanced Tree (0x1D) | 当RTL_RB_TREE或RTL_AVL_TABLE结构包含无效节点时,由Ntdll中的运行时库函数和内核进行该检查(此时同代或父节点无法与祖父节点匹配,类似于LIST_ENTRY检查) |
| Invalid Next Thread (0x1E) | 当KPRCB中调度的下一个线程以某种方式失效后,由内核调度器进行检查 |
| CFG Call Suppressed (0x1F) | 当出于兼容性原因,CFG允许抑制调用时,将进行该检查。此时WER会将错误标记为已处理,内核不会终止进程,但遥测数据依然会发送给微软 |
| APCs Disabled (0x20) | 当返回到用户模式且内核APC依然被禁用时,由内核进行该检查 |
| Invalid Idle State (0x21) | 当CPU试图进入无效的C状态时,由内核电源管理器进行该检查 |
| MRDATA Protection Failure (0x22) | 当可变的只读堆节在预期代码路径外无法获得保护时,由用户模式加载器进行该检查 |
| Unexpected Heap Exception (0x23) | 当堆出错且意味着可能存在攻击企图时,由堆管理器进行该检查 |
| Invalid Lock State (0x24) | 当某些锁未处于预期状态,例如获取到的锁已经处于已释放状态时,由内核进行该检查 |
| Invalid Longjmp (0x25) | 在调用后,如果进程启用了CFG和Longjmp保护,但Longjmp表因为某些情况出错或丢失,将由Longjmp进行检查 |
| Invalid Longjmp Target (0x26) | 与上述情况类似,但Longjmp表指出这并非有效的Longjmp目标函数 |
| Invalid Dispatch Context (0x27) | 当异常试图使用错误的CONTEXT记录分发时,由内核模式的异常处理程序进行该检查 |
| Invalid Thread (0x28) | 当某些调度操作中的KTHREAD结构出错时,由内核模式调度器进行该检查 |
| Invalid System Call Number (0x29) | 与Deprecated Service Called类似,但WER会将该异常标记为已处理,导致进程可以继续运行,因此仅用于遥测 |
| Invalid File Operation (0x2A) | 被I/O管理器和某些文件系统,以及其他遥测类型的错误使用 |
| LPAC Access Denied (0x2B) | 当低特权AppContainer试图访问不具备ALL RESTRICTED APPLICATION PACKAGES SID的对象,并启用了对此类失败的追踪时,该功能将被SRM的访问检查函数使用。此外,检查结果将仅出现在遥测数据,而非进程崩溃记录中 |
| RFG Stack Failure (0x2C) | 被返回流控制(Return Flow Guard,RFG)使用,不过该功能目前被禁用 |
| Loader Continuity Failure (0x2D) | 被前文介绍的同名进程缓解策略使用,代表加载了使用不同签名或不包含签名的非预期映像 |
| CFG Export Suppression Failure (0x2D) | 当启用导出抑制时,被CFG用于代表被抑制的导出以间接分支为目标 |
| Invalid Control Stack (0x2E) | 被RFG使用,不过该功能目前被禁用 |
| Set Context Denied (0x2F) | 被前文介绍的同名进程缓解策略使用,不过该功能目前被禁用 |

## 7.13 应用程序标识

历史上，Windows 的安全决策通常是基于用户标识（以用户 SID 和组成员关系的形式）进行的，但越来越多的安全组件（AppLocker、防火墙、反病毒、反恶意软件、权限管理服务等）需要根据所要运行的代码来做出安全决策。在过去，每个此类安全组件会使用自己专用的方法来标识应用程序，这就导致策略制定过程无法维持一致，并且显得非常复杂。应用程序标识（Application Identification，AppID）意在通过提供一套通用的 API 和数据结构，让安全组件识别应用程序的方式获得一致性。

![](images/page_642_image_4.webp)

注意 此处所说的 AppID 并非 DCOM/COM+应用程序使用的 AppID，在这类应用程序中，会使用一个 GUID 代表被多个 CLSID 共享的进程。另外，此处的 AppID 和 UWP 应用程序 ID 也不是一回事。

正如用户可以在登录时识别其身份，应用程序在开始生成主程序的 AppID 时也可以识别其身份。AppID 可以通过应用程序的下列属性生成。

（1）字段 文件内嵌代码的签名证书包含的字段可能是不同组合，包括发行商名称、产品名称、文件名称、版本等。APPID://FQBN 是种完全限定的二进制名称，表现为这种形式的字符串:{Publisher\Product\Filename,Version}。其中发行商名称是指用于为代码签名的 x.509 证书所包含的 Subject 字段，其中可包含下列字段。

O 组织（organization）。

L 地址 (locality)。

S 州或省（state or province）。

C 国家或地区（country）。

（2）文件散列 文件散列可通过多种方式获得，默认方法为 APPID://SHA256HASH。为向后兼容 SRP 和大部分 x.509 证书，SHA-1（APPID://SHA1HASH）依然可支持。APPID://SHA256HASH 指定了文件的 SHA-256 散列值。

(3) 文件的部分或完整路径 APPID://Path 指定了带有可选通配符 (\*) 的路径。

![](images/page_642_image_14.webp)

注意 AppID 的目的并不是认证应用程序的质量或安全性。AppID 实际上只是一种标识应用程序的方法，管理员可以借此在安全策略决策中引用不同的应用程序。

AppID 存储在进程访问令牌中，任何安全组件均可借此使用一种单一且一致的标识制定授权决策。AppLocker 可使用条件式 ACE（具体介绍见前文）指定特定用户是否被允许运行特定应用程序。

在为带有签名的文件创建 AppID 时，来自文件的证书会被缓存起来，并通过受信任的根证书进行验证。证书路径每天重新验证一次，以确保证书路径依然有效。证书缓存和验证操作会记录在系统事件日志中，位于应用程序和服务日志\Microsoft\Windows\AppID\Operational 下。

## 7.14 AppLocker

Windows 8.1 和 Windows 10（企业版）及 Windows Server 2012/2012 R2/2016 支持一项名为 AppLocker 的功能，该功能可帮助管理员锁定系统防止未经授权程序运行。最早在 Windows XP 中引入的软件限制策略（Software Restriction Policy，SRP）是为实现该功能采取的第一步，但 SRP 很难管理，并且无法应用于特定的用户或组。（所有用户都会受到 SRP 规则影响。）AppLocker 取代了 SRP，但目前依然与 SRP 共存，不过 AppLocker 的规则会和 SRP 的规则分开存储。如果针对同一个组策略对象（Group Policy Object, GPO）同时应用了 AppLocker 和 SRP 规则，最终将只应用 AppLocker 规则。

让 AppLocker 比 SRP 更胜一筹的另一个功能是 AppLocker 的审核模式，该模式可供管理员创建 AppLocker 策略并检查其结果（存储在系统事件日志中），以确定策略是否能按照预期执行，但这一过程中并不会真正执行这些限制。AppLocker 审核模式可用于监视系统中的一个或多个用户曾使用过哪些应用程序。

AppLocker 可供管理员对下列类型文件的执行加以限制。

(1) 可执行映像 (EXE 和 COM)。
(2) 动态链接库 (DLL 和 OCX)。
(3) 用于安装和卸载的微软软件安装器（MSI 和 MSP）。
(4) 脚本。
(5) Windows PowerShell (PS1).
(6) 批处理文件（BAT 和 CMD）。
(7) VisualBasic 脚本 (VBS)。
(8) JavaScript (JS).

AppLocker 提供了一套简单的图形界面规则创建机制，有些类似于网络防火墙规则，借此可以指定用户和组，然后使用条件式 ACE 和 AppID 属性决定哪些应用程序或脚本是允许执行的。AppLocker 的规则分为两种类型。

（1）除了指定的文件可以运行，其他一切均禁止运行。
（2）除了指定的文件禁止运行，其他一切均允许运行。拒绝规则会胜过允许规则。

每个规则还可以通过例外列表将某些文件从规则中排除。使用例外，即可创建类似这样的规则:允许 C:\Windows 或 C:\Program Files 目录下的所有文件运行，RegEdit.exe 除外。

AppLocker 规则可以关联给指定的用户或组。借此管理员即可验证并强制限制用户可以运行的应用程序，进而满足合规要求。例如，我们可以创建一条规则，允许 Finance（财务）这个安全组中的用户运行与财务有关的业务应用程序。这样所有不在 Finance 安全组中的用户（包括管理员）都将无法运行财务应用，但对此类应用具备相应业务需求的用户依然可以访问这些应用。另一个比较有用的规则是，可以防止 Receptionists（前台）组的用户安装或运行未经批准的软件。

AppLocker 规则依赖于条件式 ACE 和 AppID 所定义的属性。规则可使用下列条件创建。

（1）文件内嵌代码签名证书中的字段，可对发行商名称、产品名称、文件名称和版本字段进行不同的组合。例如可以创建一条规则允许所有版本号大于9.0的Contoso Reader应用运行；或允许Graphics组的任何成员运行Contoso for GraphicsShop应用的安装程序或应用程序，只要其版本号为 $14^{*}$ 。举例来说，下列SDDL字符串可以禁止任何RestrictedUser用户账户（由用户的SID识别）执行Contoso发布的带数字签名的程序。

```lisp
D:(XD;;FX;;S-1-5-21-3392373855-1129761602-2459801163-1028;((Exists APPID://FQBN)
&& ((APPID://FQBN) >= ({"O=CONTOSO, INCORPORATED, L=REDMOND,
S=CWASHINGTON, C=US\*\*,0}))))
```

（2）目录路径，仅允许特定目录下的文件运行。这也可以用于标识特定文件。例如，下列SDDL字符串可以禁止任何RestrictedUser用户账户(由用户的SID识别)执行C:\Tools下的程序。

```lisp
D:(XD;;FX;;S-1-5-21-3392373855-1129761602-2459801163-1028;(APPID://PATHContains "%OSDRIVE%\TOOLS\*"))
```

（3）文件散列。使用散列可以检测文件是否被修改，并能防止它运行。如果文件需要频繁改动，这种做法会存在一个缺点，因为需要频繁更新散列值。文件散列通常用于脚本，因为很少有脚本会包含签名。例如，下列 SDDL 字符串可以禁止任何 RestrictedUser 用户账户（由用户的 SID 识别）执行指定文件散列所对应的文件。

```txt
D:(XD;;FX;;;S-1-5-21-3392373855-1129761602-2459801163-1028;(APPID://SHA256HASH
Any_of {#7a334d2b99d48448eedd308dfca63b8a3b7b44044496ee2f8e236f5997f1b647,
#2a782f76cb94ece307dc52c338f02edbbfdca83906674e35c682724a8a92a76b}))
```

AppLocker 规则可以在本地计算机上使用安全策略 MMC 管理单元（secpol.msc，见图 7-67）创建，或可使用 Windows PowerShell 脚本创建，甚至可以在域中使用组策略进行推送。AppLocker 规则存储在注册表的多个位置。

（1）HKLM\Software\Policies\Microsoft\Windows\SrpV2。该键还会镜像至 HKLM\SOFTWARE\Wow6432Node\Policies\Microsoft\Windows\SrpV2，规则以 XML 格式存储。
(2) HKLMSYSTEM\CurrentControlSet\Control\Srp\Gp\Exe。规则以 SDDL 和二进制 ACE 的方式存储。
(3) HKEY\_CURRENT\_USER\Software\Microsoft\Windows\CurrentVersion\Group Policy Objects\{GUID}Machine\Software\Policies\Microsoft\Windows\SrpV2。从域推送的AppLocker策略会作为GPO的一部分，以XML格式存储在这里。

![](images/page_644_image_12.webp)

<details>
<summary>text_image</summary>

File Action View Help
Security Settings
Account Policies
Local Policies
Windows Firewall with Advanced Se
Network List Manager Policies
Public Key Policies
Software Restriction Policies
Application Control Policies
AppLocker
IP Security Policies on Local Compu
Advanced Audit Policy Configuratic
AppLocker provides access control for applications
Getting Started
AppLocker use rules and the properties of files to provide access control for applications. If rules are present in a rule collection, only the files included in those rules will be permitted to run. AppLocker rules do not apply to all editions of Windows.
More about AppLocker
Which editions of Windows support AppLocker?
Configure Rule Enforcement
For the AppLocker policy to be enforced on a computer, the Application Identity service must be running.
Use the enforcement settings for each rule collection to configure whether rules are enforced or audited. If rule enforcement has not been configured, rules will be enforced by default.
Configure rule enforcement
More about rule enforcement
</details>

图 7-67 本地安全策略中的 AppLocker 配置界面

曾经运行过的文件的证书会存储在注册表 HKLM\SYSTEM\CurrentControlSet\Control\AppID\CertStore 键下。对于从文件中找到的证书，AppLocker 还会反向构建一个可追溯至受信任根证书的证书链（存储于注册表 HKLM\SYSTEM\CurrentControlSet\Control\AppID\CertChainStore 键下）。

我们还可以使用与 AppLocker 有关的 PowerShell 命令（cmdlet）通过脚本进行部署和测试。在使用 Import-Module AppLocker 将 AppLocker 的 cmdlet 加入 PowerShell 后，我们即可获得多种可用 cmdlet，包括 Get-AppLockerFileInformation、Get-AppLockerPolicy、New-AppLockerPolicy、Set-AppLockerPolicy 和 Test-AppLockerPolicy。

AppID 和 SRP 服务共存于同一个库（AppIdSvc.dll）中，并通过一个 SvcHost 进程运行。该服务请求了注册表变动通知功能，借此监视这些键的改动，这些键可由 GPO 或本地安全策略 MMC 管理单元中的 AppLocker 界面写入。在检测到变化后，AppID 服务会触发一个用户模式任务（AppIdPolicyConverter.exe），该任务将读取（使用 XML 描述的）新规则，并将其转换为二进制格式的 ACE 和 SDDL 字符串，这样才能被用户模式和内核模式的 AppID 以及 AppLocker 组件所理解。该任务会将转换后的规则存储在注册表 HKLM\SYSTEM\CurrentControlSet\Control\Srp\Gp 键下。该键只能由 System 和 Administrators 写入，对通过身份验证的其他用户是只读的。用户模式和内核模式的 AppID 组件会直接从注册表读取转换后的规则。该服务还会监视本地计算机的受信任根证书存储，并会通过一个用户模式的任务（AppIdCertStoreCheck.exe）验证这些证书，验证工作每天至少进行一次，或在证书存储出现变化后也会进行验证。AppID 内核模式驱动程序（%SystemRoot%\System32\drivers\AppId.sys）可以通过 APPID\_POLICY\_CHANGED 这个 DeviceIoControl 请求接到 AppID 服务发来的有关规则出现变化的通知。

管理员可以使用事件查看器查看系统事件日志，了解哪些应用程序被允许或拒绝运行（前提是 AppLocker 已经被配置并且服务已启动），如图 7-68 所示。

![](images/page_645_image_6.webp)

<details>
<summary>text_image</summary>

Event Viewer (Local)
Custom Views
Windows Logs
Applications and Services Logs
Active Directory Web Services:
DFS Replication
Directory Service
DNS Server
Hardware Events
Internet Explorer
Key Management Service
Microsoft
Windows
AAD
All-User-Install-Agent
Altkeyn
AppHost
AppID
ApplicabilityEngine
Application Server-Applications
Application-Experience
Application-Resource/Manager
AppLocker
ESE and DLL
MSI and Script
Packaged app-Deployment
Packaged app-Execution
AppModel-R runtime
AppReadiness
Apps
Apps-API
AppXDeployment
AppXDeployment Server
AppxPackagingOM
ASN1
AssignedAccess
AssignedAccessBroker
ATAPort
Audio
Authentication
Authentication User Interface
DX and DLL Number of events
Level Date and Time Source Event ID Task Category
①Information 12/12/2016 5:24:38 PM AppLocker 8002 None
②Info 12/12/2016 5:24:16 PM AppLocker 8001 None
①Information 12/12/2016 5:24:07 PM AppLocker 8001 None
①Information 12/12/2016 5:24:03 PM AppLocker 8001 None
①Information 12/12/2016 5:23:38 PM AppLocker 8001 None
①Information 12/12/2016 5:23:38 PM AppLocker 8001 None

Event BDO4, AppLocker
General Details
SWIMDIRS,NOTEPAID,EXE was prevented from running.
Log Name: Microsoft-Windows.AppLocker/DLL
Source: AppLocker Logged 12/12/2016 5:24:10 PM
Event ID: BDO4 Task Category: None
Level: Error Keywords:
Users: MYDOMAIN Pavel Compute: WIN2016VM.MYDOMAIN.local
OpCode: Info
More Information: Event Log Online Help
</details>

图 7-68 事件查看器中显示的 AppLocker 允许和拒绝访问各种应用程序的事件。Event ID 8004 为拒绝事件，8002 为允许事件

AppID、AppLocker 以及 SRP 在实现方面的界限较为模糊，并且违反了严格的分层规范，因为有不同的逻辑组件共存于同一个可执行文件中，并且命名方式也不是那么一致。

AppID 服务使用 LocalService 账户运行，因此可以访问系统中的受信任根证书存储区域，也可以借助它来进行证书验证。AppID 服务则负责验证发行商的证书、将新证书加入缓存，以及检测 AppLocker 规则的更新并通知 AppID 驱动程序。

AppID 驱动程序承担了 AppLocker 的大部分功能，并依赖与 AppID 服务的通信（通过 DeviceIoControl 请求通信），因此其设备对象会受到 ACL 的保护，仅允许 NT SERVICE\AppIDSvc、LOCAL SERVICE 和 BUILTIN\Administrators 组访问。因而该驱动程序无法被恶意软件仿造。

当 AppID 驱动程序首先加载后，它会调用 PsSetCreateProcessNotifyRoutineEx 请求一个进程创建回调。当该通知例程被调用后，它会获得一个 PPS\_CREATE\_NOTIFY\_INFO 结构（描述了所创建的进程）。随后它会收集能够识别可执行文件映像的 AppID 属性，并将其写入进程的访问令牌。随后它会调用未文档化的 SeSrpAccessCheck 例程，由这个例程检查进程令牌和条件式 ACE 的 AppLocker 规则，进而确定进程是否允许运行。如果进程不允许运行，该驱动程序会将 STATUS\_ACCESS\_DISABLED\_BY\_POLICY\_OTHER 写入 PPS\_CREATE\_NOTIFY\_INFO 结构的 Status 字段，这会导致进程创建操作被取消（并设置进程的最终完成状态）。

为了限制 DLL，映像加载器会在将 DLL 载入进程时向 AppID 驱动程序发送 DeviceIoControl 请求。随后该驱动程序会针对 AppLocker 条件式 ACE 检查该 DLL 的标识，具体做法与可执行文件的检查类似。

![](images/page_646_image_7.webp)

注意 对所要加载的每个 DLL 进行这样的检查会消耗大量时间，甚至会被最终用户察觉。因此 DLL 规则通常是禁用的，必须通过本地安全策略管理单元中 Applocker 属性页面的高级选项卡明确启用。

脚本引擎和 MSI 安装器通过修改，可以在打开文件时调用用户模式的 SRP API，借此检查文件是否允许打开。用户模式 SRP API 会调用 AuthZ API 执行条件式 ACE 访问检查。

## 7.15 软件限制策略

Windows 包含一种名为软件限制策略（Software Restriction Policy，SRP）的用户模式机制，管理员可以借此控制系统中能够运行的映像和脚本。本地安全策略编辑器的软件限制策略节点如图 7-69 所示，在这里即可管理计算机上的代码执行策略，不过这些单个用户的策略也可以使用域组策略来实现。

软件限制策略节点下包含多个全局策略设置。

（1）强制。该策略配置了限制策略是否应用给所有库（例如 DLL），以及是只将策略应用给普通用户，还是同时应用给管理员。

（2）指定的文件类型。该策略记录了可被视作可执行代码的文件扩展名。
(3) 受信任的发布者。该策略控制了谁可以选择哪些证书的发布者是可信任的。

在为特定脚本或映像配置策略时，管理员可以通过路径、散列、互联网区域（由 Internet Explorer 定义）或密码学证书作为识别文件的依据，并可指定是否将其关联给“不允许”或“不受限”安全策略。

![](images/page_647_image_3.webp)

<details>
<summary>text_image</summary>

Local Security Policy
File Action View Help
Security Settings
Account Policies
Local Policies
Windows Firewall with Advanced S
Network List Manager Policies
Public Key Policies
Software Restriction Policies
Security Levels
Additional Rules
Application Control Policies
IP Security Policies on Local Comp
Advanced Audit Policy Configurat
Object Type
Security Levels
Additional Rules
Enforcement
Designated File Types
Trusted Publishers
</details>

图 7-69 本地安全策略编辑器的软件限制策略节点

SRP 的强制设置会应用给多种组件，在这些组件中，文件可以视作包含了可执行代码。部分组件如下。

（1）Kernel32.dll 中的用户模式 Windows CreateProcess 函数，可强制为可执行映像应用策略。
(2) Ntdll.dll 中的 DLL 加载代码，可强制为 DLL 应用策略。
(3) Windows 命令提示符 (Cmd.exe)，可强制为批处理文件的执行应用策略。
（4）用于启动脚本的 Windows 脚本宿主组件:Cscript.exe（用于命令行脚本）、Wscript.exe（用于 UI 脚本）以及 Scrobj.dll（用于脚本对象），可强制为脚本的执行应用策略。
(5) PowerShell 宿主 (PowerShell.exe)，可强制为 PowerShell 脚本的执行应用策略。

上述每个组件都会读取注册表 HKLM\Software\Policies\Microsoft\Windows\Safer\CodeIdentifiers 键下的 TransparentEnabled 值，借此判断限制策略是否启用。值为 1 意味着策略已经生效。随后会判断即将执行的代码是否与 CodeIdentifiers 键的某个子键所指定的规则匹配，以及如果匹配，是否允许执行。如果不匹配，那么将由 CodeIdentifiers 键下 DefaultLevel 值所指定的默认值决定是否允许执行。

软件限制策略是一种强大的工具，可以防止未经授权的代码或脚本运行，但前提是必须能够正确配置。除非默认策略被设置为不允许执行，否则用户只需要对禁止运行的映像进行少量更改即可绕过规则继续执行。例如，用户将进程映像中某个无关紧要的字节进行略微的修改，就可以绕避散列规则的检测；或者将文件复制到其他位置，就可以绕过路径规则的检测。

## 实验:观察强制实施的软件限制策略

通过执行被禁止运行的映像，同时观察注册表访问活动，我们即可间接观察到 SRP 的强制执行过程。

(1) 运行 secpol.msc 打开本地安全策略编辑器，进入软件限制策略节点。
（2）如果尚未定义策略，请从右键菜单中选择 Create New Policies。

（3）为%SystemRoot%\System32\Notepad.exe 创建一个基于路径的不允许限制规则（位于其他规则节点下）。
（4）运行 Process Monitor 并为 “Safer” 设置一个 “包含” 的路径筛选器。
（5）打开命令提示符，在命令行中运行 Notepad。

尝试运行 Notepad 会显示一条信息，告诉我们无法执行指定程序，Process Monitor 则会显示命令提示符（Cmd.exe）查询本地计算机限制策略的相关活动。

## 7.16 内核补丁保护

一些设备驱动程序会以不受支持的方式修改 Windows 行为。例如它们会为系统调用表打补丁，进而拦截系统调用；或为内存中的内核映像打补丁，借此添加使用特定内部函数的能力。这类修改在本质上很危险，可能影响到系统的稳定性和安全性。另外，此类修改还可能带有恶意目的，例如恶意驱动程序借助 Windows 驱动程序的漏洞发起攻击。

由于已经没有任何实体能比内核本身具备更高特权，由内核自己检测并防范这类针对内核的攻击或驱动程序就成了一种棘手的操作。由于检测/保护机制以及希望避免的行为都发生在 Ring 0 下，因此也不可能定义真正意义上的安全边界，因为这些希望避免的行为本身可能恰恰就是为了禁止、解决或欺骗检测/预防机制。不过就算在这种情况下，我们依然可以通过一种机制，以下列这些方式对这种希望避免的行为做出反应。

(1) 通过可清晰分辨的内核模式崩溃转储让计算机崩溃, 这样用户和管理员都能清楚看到自己内核中正在发生某些有害行为, 进而采取措施。另外这也意味着合法软件供应商不会愿意冒着让客户系统崩溃的风险, 转而通过其他可受支持的方式扩展内核的功能 (例如, 为文件系统筛选器使用筛选器管理器, 或使用其他基于回调的机制)。

（2）对于会禁用检测机制的有害行为，模糊化的处理（但并不是一种安全边界）会在时间和复杂度方面造成更多成本。这些额外的成本意味着有害行为会比潜在的恶意行为更容易辨识，而所导致的复杂结果也会让潜在攻击者额外付出更多成本。通过轮换使用这种模糊化处理技术，为了不至于让自己的产品看起来像恶意软件，合法供应商可以将自己的更多时间用于处理遗留的扩展机制，并专为实现可获支持的机制。

（3）检测/预防机制监视内核完整性所做的检查是随机且不公开的，并且何时进行这些检查也是不确定的。这使得攻击者无法确保自己的攻击始终可靠，进而迫使攻击者只能分别考虑静态分析机制所涉及的每种可能的不确定变数和状态转换。通过与模糊化处理相配合，几乎没等在有限的时间里完成目标，这套机制就已经更换了其他模糊化处理技术或功能并有了进一步的变化。

（4）由于内核模式崩溃转储会自动提交给微软，因此微软可以获得各种外部代码的遥测数据，进而判断哪些软件供应商的代码不受支持并会导致系统崩溃，或追踪外部的恶意驱动程序的变化进展，甚至追踪零日内核模式攻击，进而修复可能尚未有人上报，但已经被用于攻击的 bug。

## 7.17 PatchGuard

在 64 位 Windows 发布后，第三方生态体系全面建立起来之前的那段时间里，微软发现了一个机遇:在维持 64 位 Windows 稳定性的前提下，通过一种名为内核补丁保护（Kernel Patch Protection，KPP）的技术为系统提供遥测能力和攻击缓解补丁检测能力，这也就是所谓的 PatchGuard。在面向 32 位 ARM 处理器内核的 Windows Mobile 发布后，该功能也被移植到这样的系统上，并且至今依然出现在 64 位 ARM（AArch64）系统中。然而，由于目前还有大量遗留的 32 位驱动程序依然在使用不受支持甚至危险的挂钩技术，这些系统上并未启用这种技术（甚至 Windows 10 上也是如此）。好在 32 位系统几乎到了生命末期，服务器版的 Windows 早已不再支持这种体系结构。

虽然 “Guard” 和 “Protection” 这样的字眼都暗示着这套机制是为了保护系统，但同样重要的是，这些机制唯一所能提供的保护就是让计算机崩溃，进而避免恶意代码继续执行。该机制无法避免攻击的产生，也无法进行缓解，更无法消除攻击的后果。我们可以将 KPP 看作一种联网的视频监视系统，只能在保险库（内核）被攻击时发出响亮的警告（崩溃），而不能为保险库再加一道锁。

KPP 会对受保护的系统进行多种检查，但将具体有哪些检查完全写出来是不实际的（因为很难进行静态分析），还可能有利于潜在的攻击者（不用自己花时间研究了）。不过微软也确实公开了其中的某些检查，见表 7-23。KPP 何时在何地以何种方式进行这些检查，以及会影响到哪些函数或数据结构，这些都超出了本书的分析范围。

表 7-23 有关受 KPP 保护的元素的常规描述

| 组件 | 合法用途 | 潜在的恶意用途 |
| --- | --- | --- |
| 内核中的可执行代码,其依赖项及其核心驱动程序,以及这些组件的导入地址表(IAT) | 标准 Windows 组件,内核模式使用的关键 | 为这些组件的代码打补丁可修改其行为并为系统带来恶意后门,将数据或恶意通信对系统隐藏,降低系统可靠性,甚至通过有 bug 的第三方代码带来额外的漏洞 |
| 全局描述符表(GDT) | CPU 硬件保护,实现了 Ring 特权级别(Ring 0 和 Ring 3) | 修改代码和 Ring 级别之间的预期权限和映射,将允许 Ring 3 代码访问 Ring 0 |
| 中断描述符表(IDT)或中断向量表 | 一种表,CPU 读取后为正确的处理例程提供中断向量 | 挂接按键、网络数据包、换页机制、系统调用、虚拟机监控程序通信等,可用于实现后门、隐藏恶意数据或通信,甚至通过有 bug 的第三方代码无意中带来漏洞 |
| 系统服务描述符表(System Service Descriptor Table, SSDT) | 一种表,包含每个系统调用处理程序的指针数组 | 将所有用户模式通信挂接到内核,可导致同上的后果 |
| 关键的 CPU 寄存器,如控制寄存器、基于向量的地址寄存器及特定模块的寄存器 | 被系统调用和虚拟化使用,实现了 SMEP 等 CPU 安全功能 | 后果同上,外加会禁用重要的 CU 安全功能或虚拟机监控程序保护机制 |
| 内核中的各种函数指针 | 可用作到各种内部函数的间接调用 | 可用于挂接某些内部内核操作,导致后门或影响稳定性 |
| 内核中的各种全局变量 | 用户配置内核的不同部分,包括某些安全功能 | 恶意代码可以禁用此类安全功能,如通过攻击用户模式允许任意的内存覆盖写入 |
| 进程和模块列表 | 用于在诸如任务管理器、Process Explorer 和 Windows 调试器等工具中向用户展示哪些进程是活动的,哪些驱动程序已经加载 | 恶意代码可以隐藏计算机中某些进程或驱动程序的踪迹,使其对用户和包括安全软件在内的大部分应用程序不可见 |
| 内核栈 | 存储函数参数、调用栈(函数应该返回到的地方)以及变量 | 运行了非标准的内核栈,通常意味着攻击过程使用了返回导向的编程(ROP)并在利用切换后的栈 |
| 窗口管理器、图形系统调用、回调等 | 提供了GUI、GDI和DirectX服务 | 可获得类似上述挂接能力,但主要以图形和窗口管理栈为目标。同样会导致如上挂钩类型的后果 |
| 对象类型 | 定义系统通过对象管理器支持的不同类型的对象(如进程和文件) | 可用作另一种挂钩技术,但并不以二进制文件数据节中的函数指针或补丁代码为目标。后果同上 |
| 本地APIC | 用于接收处理器的硬件中断、计时器中断,以及处理器间中断(IPI) | 可用于挂接计时器的执行、IPI或中断,或作为一种让代码在计算机中持久隐匿并定期执行的机制 |
| 筛选器和第三方通知回调 | 合法的第三方安全软件(以及Windows Defender)用它接收有关系统操作的通知,某些情况下可用于阻止/防御某些操作。同时也是实现KPP大部分预防效果的一种可支持的方式 | 恶意代码可用于挂接所有可筛选的操作,以及在计算机中持久隐匿并定期执行 |
| 特殊的配置和标志 | 合法组件的各种数据结构、标志和元素,为其提供安全或缓解保证 | 可被恶意代码用于绕过某些缓解措施或违背用户模式进程可能具备的某些保证或预期,例如解除受保护进程的保护 |
| KPP引擎本身 | 与系统在KPP违反期间进行的bug检查工作有关的代码,会执行与KPP相关的回调等任务 | 通过修改KPP使用的某些系统部件,恶意组件即可尝试着抑制、忽略或削弱KPP |

如上所述，当 KPP 检测到系统中存在恶意代码时，它会用一个可以轻松分辨的代码让系统崩溃。该代码对应 bugcheck 的代码 0x109，代表 CRITICAL\_STRUCTURE\_CORRUPTION，随后即可用 Windows 调试器分析该崩溃转储文件（详见卷 2 第 15 章“崩溃转储分析”）。转储文件包含与内核中被恶意或善意修改部分有关的信息，其他数据只能由微软在线崩溃分析（Online Crash Analysis，OCA）服务或 Windows 错误报告（WER）团队负责分析，且结果不会提供给最终用户。

对于第三方开发者，如果所用技术会被 KPP 禁止，可以考虑换用下列可获得支持的技术。

（1）文件系统（小型）筛选器。可以借此挂接所有文件操作，包括映像文件和 DLL 的加载，进而通过拦截即时清理恶意代码，或禁止读取已知的恶意可执行文件或 DLL（详情请参阅卷 2 第 13 章）。
（2）注册表筛选器通知。借此可挂接所有注册表操作（有关这些通知的详细信息，请参阅卷2第9章）。安全软件可能会阻止修改注册表中的关键部分，此外一些软件会通过启发式检测机制识别注册表访问模式或已知的恶意注册表键来检测恶意软件。
（3）进程通知。安全软件可以监视系统中所有进程和线程的执行与终止，以及 DLL 的加载和卸载。借助为反病毒和其他安全软件供应商提供的增强的通知功能，还可以阻止进程的启动（这些通知的详细介绍请参阅第 3 章）。
（4）对象管理器筛选。安全软件可以移除授予进程或线程的某些访问权限，借此保护自己的工具不被执行某些操作（详见卷2第8章）。
(5) NDIS 轻型筛选器（Lightweight Filters，LWF）和 Windows 筛选平台（Windows

Filtering Platform, WFP) 筛选器。安全软件可以拦截所有 Socket 操作（接受、监听、连接、关闭等），甚至拦截数据包本身。借助 LWF，安全软件供应商就可以访问从网络接口控制器（Network Interface Controller，NIC）发送到网线上的原始以太网帧数据。

(6) Windows 事件跟踪 (ETW)。借助 ETW，很多类型的操作如果有安全属性需要引起注意，那么这些操作都将能被用户模式的组件使用，随后即可以近乎实时的速度做出响应。某些情况下，供应商在与微软签署 NDA（不披露协议）并参与各种安全项目后，还可将特殊的安全 ETW 通知用于反恶意软件保护进程，进而访问到更丰富的跟踪数据。(ETW 详见卷 2 第 8 章。)

## 7.18 HyperGuard

对于启用基于虚拟化的安全性（详见 7.3 节）的系统，具备内核模式特权的攻击者已经未必能处于和检测/预防机制相同的安全边界内。实际上，此类攻击者可能位于 VTL 0，而相关机制可能实现于 VTL 1。在 Windows 10 周年更新（版本 1607）中就已经存在这样的机制，其名称为 HyperGuard。HyperGuard 因为几个有趣的属性而与 PatchGuard 产生了显著的不同。

（1）不需要依赖模糊化操作。实现 HyperGuard 的符号文件和函数名称对任何人都是可见的，代码也未进行模糊化。因而有可能对其进行全面的静态分析，因为 HyperGuard 是一种真正的安全边界。
(2) 不需要以不可确定的方式运行, 因为上述特性的存在使得这样做并不能带来任何好处。实际上, 通过以确定性的方式运行, HyperGuard 可以在检测到恶意行为的那一刻让系统崩溃。这意味着崩溃数据中可能会包含清晰可行的数据, 帮助管理员 (以及微软的分析团队) 通过诸如内核栈之类的数据看到产生恶意行为的代码。
（3）由于上述特性的存在，可以检测出更广泛的攻击，因为在精确的时间窗口内，恶意代码没机会将修改过的值还原为修改前的状态。对于以不确定方式运行的 PatchGuard 来说，这是一种令人遗憾的副作用。

HyperGuard 还通过多种方式扩展了 PatchGuard 的能力，并加强了该功能面对试图禁用自己的攻击者能够继续运行的能力。当 HyperGuard 检测到不一致后，它也会让系统崩溃，但崩溃代码为 0x18C (HYPERGUARD\_VIOLATION)。和以前一样，这至少可以帮助我们在通常意义上理解 HyperGuard 到底检测到了哪些问题，这些问题见表 7-24。

表 7-24 受到 HyperGuard 保护的元素的常规描述

| 组件 | 合法用途 | 潜在的恶意用途 |
| --- | --- | --- |
| 内核中的可执行代码,其依赖项及其核心驱动程序,以及这些组件的导入地址表(IAT) | 见表 7-23 | 见表 7-23 |
| 全局描述符表(GDT) | 见表 7-23 | 见表 7-23 |
| 中断描述符表(IDT)或中断向量表 | 见表 7-23 | 见表 7-23 |
| 关键的 CPU 寄存器,如控制寄存器、GDTR、IDTR、基于向量的地址寄存器及特定模块的寄存器 | 见表 7-23 | 见表 7-23 |
| 安全内核中的可执行代码、回调及数据区域,及其依赖项,包括HyperGuard本身 | 标准 Windows 组件,VTL 1 和安全内核模式使用的关键 | 为这些组件中的代码打补丁意味着攻击者可以通过硬件或虚拟机监控程序访问 VTL 1 中的某些漏洞。可用于破坏 Device Guard、HyperGuard 和 Credential Guard |
| Trustlet 使用的结构和功能 | 在 Trustlet 之间,或 Trustlet 和内核之间,或 Trustlet 和 VTL 0 之间共享数据 | 意味着一个或多个 Trustlet 可能存在某些漏洞,可用于影响诸如 Credential Guard 或 Shielded Fabric/vTPM 等功能 |
| 虚拟机监控程序的结构和区域 | 被虚拟机监控程序用于和 VTL 1 通信 | 意味着 VTL 1 组件或虚拟机监控程序本身可能存在漏洞,并可能从 VTL 0 下的 Ring 0 中访问 |
| 内核 CFG 位图 | 如前所述,用于标识可作为间接函数调用或跳转的目标的有效内核函数 | 意味着攻击者可以通过某些硬件或虚拟机监控程序的漏洞,对 VTL 1 保护的 KCFG 位图进行某些修改 |
| 页面验证 | 用于为 Device Guard 实现某些与 HVCI 有关的工作 | 意味着攻击者通过某种方式攻击了 SKCI,可能导致 Device Guard 被攻陷或未经授权的 IUM Trustlet |
| NULL 页面 | 无 | 意味着攻击者通过某种方式迫使内核或安全内核分配了虚拟页面 0,并可用于在 VTL 0 或 VTL 1 下利用 NULLpage 漏洞发起攻击 |

在启用 VBS 的系统中，还有一个与安全有关的功能值得一提，该功能实现在虚拟机监控程序本身的内部，即非特权指令执行防护（Non-Privileged Instruction Execution Prevention，NPIEP）。该缓解措施主要以可被用于泄露 GDT、IDT 和 LDT 的内核模式地址，即 SGDT、SIDT 和 SLDT 地址的特定 x64 指令为目标。借助 NPIEP，这些指令依然可以执行（为了维持兼容性），但会返回每颗处理器唯一的数字，而非这些结构的实际内核地址。该功能可作为本地攻击者针对内核 ASLR（KASLR）进行信息泄露攻击的缓解措施。

最后还需注意，PatchGuard 或 HyperGuard 一旦启用就无法禁用。不过由于设备驱动程序开发者可能需要在调试过程中更改运行中的系统，如果将系统引导至调试模式并建立活动的内核调试远程连接，此时 PatchGuard 将不被启用。类似地，如果虚拟机监控程序引导至调试模式并附加了远程调试器，HyperGuard 也将不启用。

## 7.19 小结

Windows 提供了一系列安全功能，可满足政府机构和商业组织的各项关键需求。本章我们简要介绍了构成这些安全功能的基本内部构件。在卷 2 第 8 章，我们还将详细介绍 Windows 系统中涉及的各种相关机制。