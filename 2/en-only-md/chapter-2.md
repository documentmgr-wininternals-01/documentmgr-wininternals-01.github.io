# System Architecture

Now that we've covered the terms, concepts, and tools you need to be familiar with, we're ready to start our exploration of the internal design goals and structure of Microsoft Windows NT. This chapter explains the overall architecture of the system—the key components, how they interact with each other, and the context in which they run. To provide a framework for understanding the internals of Windows NT, let's first review the requirements and goals that shaped the original design and specification of the system.

## Requirements and Design Goals

The following requirements drove the specification of Windows NT back in 1989:

■ Provide a true 32-bit, preemptive, reentrant, virtual memory operating system

■ Run on multiple hardware architectures and platforms

■ Run and scale well on symmetric multiprocessing systems

■ Be a great distributed computing platform, both as a network client and a server

■ Run most existing 16-bit MS-DOS and Microsoft Windows 3.1 applications

■ Meet government requirements for POSIX 1003.1 compliance

■ Meet government and industry requirements for operating system security

■ Be easily adaptable to the global market by supporting Unicode

To guide the thousands of decisions that had to be made to create a system that met these requirements, the Windows NT design team adopted the following design goals at the beginning of the project:

■ Extensibility The code must be written to comfortably grow and change as market requirements change.

\- Portability The system must be able to run on multiple hardware architectures and must be able to move with relative ease to new ones as market demands dictate.

■ Reliability and robustness The system should protect itself from both internal malfunction and external tampering. Applications should not be able to harm the operating system or other running applications.

\- Compatibility Although Windows NT should extend existing technology, its user interface and application programming interfaces (APIs) should be compatible with older versions of Windows as well as older operating systems such as MS-DOS. It should also interoperate well with other systems such as UNIX, OS/2, and NetWare.

■ Performance Within the constraints of the other design goals, the system should be as fast and responsive as possible on each hardware platform.

As we explore the details of the internal structure and operation of Windows NT, you'll see how these design goals and market requirements were woven successfully into the construction of the system. But before we start that exploration, let's examine the overall design model for Windows NT and compare it to other modern operating systems.

## Operating System Models

In most operating systems, applications are separated from the operating system itself—the operating system code runs in a privileged processor mode (referred to as kernel mode in this book), with access to system data and to the hardware; applications run in a nonprivileged processor mode (called user mode), with a limited set of interfaces available and with limited access to system data. When a user-mode program calls a system service, the processor traps the call and then switches the calling thread to kernel mode. When the system service completes, the operating system switches the thread context back to user mode and allows the caller to continue.

The design of the internal structure of the kernel-mode portion of such systems varies widely. For example, traditional operating systems were monolithic in nature, as illustrated in Figure 2-1. The system was constructed as a single, large software system with many dependencies among internal components. This interdependency meant that extensions to the system might require many changes across the entire code base. Also, in a monolithic operating system, the bulk of the operating system code runs in the same memory space, which means that any operating system component could corrupt data being used by other components.

A different structuring approach divides the operating system into modules and layers them one on top of the other. Each module provides a set of functions that other modules can call. Code in any particular layer calls code only in lower layers. On some systems, such as the Digital Equipment Corporation (DEC) OpenVMS or the old Multics operating system, hardware even enforces the layering (using multiple, hierarchical processor modes). One advantage of a layered operating system structure is that because each layer of code is given access to only the lower-level interfaces (and data structures) it requires, the amount of code that wields unlimited power is limited. This structure also allows the operating system to be debugged starting at the lowest layer, adding one layer at a time until the whole system works correctly. Layering also makes it easier to enhance the operating system because individual layers can be modified or replaced without affecting other parts of the system.

![](images/page_54_image_3.webp)

Figure 2-1 Monolithic operating system

Another approach to structuring an operating system is the client/server microkernel model. The architecture in this approach divides the operating system into several server processes, each of which implements a single set of services—for example, memory management services, process creation services, or processor scheduling services. Each server runs in user mode, waiting for a client request for one of its services. The client, which can be either another operating system component or an application program, requests a service by sending a message to the server. An operating system microkernel running in kernel mode delivers the message to the server; the server performs the operation; and the kernel returns the results to the client in another message, as illustrated in Figure 2-2.

NOTE The client/server model of networking is distinctly different from the client/server model of processing. In client/server networking, a server provides resources (such as files, printer, and storage space) to the clients. Client/server processing is a method of distributing the processing load required by an application to best suit the capabilities of network, server, and client so that one part of an application is processed on a server machine while another is processed on the client.

In reality, client/server systems fall within a spectrum, some doing very little work in kernel mode and others doing more. For example, the Carnegie Mellon University Mach operating system, a contemporary example of the client/server microkernel architecture, implements a minimal kernel that comprises thread scheduling, message passing, virtual memory, and device drivers. Everything else, including various APIs, file systems, and networking, runs in user mode. However, commercial implementations of the Mach microkernel operating system typically run at least all file system, networking, and memory management code in kernel mode. The reason is simple: the pure microkernel design is commercially impractical because it is too computationally expensive—that is, it's too slow.

![](images/page_56_image_1.webp)

| Send | → |
| --- | --- |
| Reply | --→ |

Figure 2-2

Client/server operating system

So what model does Windows NT embody? It merges the attributes of a layered operating system with those of a client/server or microkernel operating system. Performance-sensitive operating system components run in kernel mode, where they can interact with the hardware and with each other without incurring the overhead of context switches and mode transitions. For example, the memory manager, cache manager, object and security managers, network protocols, file systems (including network servers and redirectors), and all thread and process management run in kernel mode.

Of course, all of these components are fully protected from errant applications, because applications don't have direct access to the code and data of the privileged part of the operating system (though they can quickly call other kernel services). This protection is one of the reasons that Windows NT has the reputation for being both robust and stable as an application server and a workstation platform yet fast and nimble from the perspective of core operating system services, such as virtual memory management, file I/O, networking, and file and print sharing.

Does the fact that so much of Windows NT runs in kernel mode mean it is more susceptible to crashes than a true microkernel operating system? Not really. Consider the following scenario: suppose the file system code of an operating system has a bug that causes it to crash from time to time. In a traditional operating system or a modified microkernel operating system, a bug in kernel-mode code such as the memory manager or the file system would likely crash the entire operating system. In a pure microkernel operating system, such components run in user mode, so theoretically a bug would simply mean that the component's process exits. But in practical terms, the failure of such a critical process would result in a system crash, since recovery from the failure of such a component would likely be impossible.

The kernel-mode components of Windows NT also embody basic object-oriented design principles. For example, they don't reach into one another's data structures to access information maintained by individual components. Instead, they use formal interfaces to pass parameters and access and/or modify data structures.

Despite its pervasive use of objects to represent shared system resources, however, Windows NT is not an object-oriented system in the strict sense. Most of the operating system code is written in C for portability and because development tools are widely available. C does not directly support object-oriented constructs, such as dynamic binding of data types, polymorphic functions, or class inheritance. Therefore, the C-based implementation of objects in Windows NT borrows from, but does not depend on, esoteric features of particular object-oriented languages.

## Architecture Overview

Now that you understand the basic model of Windows NT, let's take a look at the key system components that comprise its architecture. A simplified version of this architecture is shown in Figure 2-3. Keep in mind that this diagram is basic—it doesn't show everything. The various components of Windows NT are covered in detail later in the chapter.

In Figure 2-3, first notice the line dividing the user-mode and kernel-mode parts of the Windows NT operating system. The boxes above the line represent user-mode processes, and the components below the line are kernel-mode operating system services. As mentioned in Chapter 1, user-mode threads execute in a protected process address space (although while they are executing in kernel mode, they have access to system space). Thus, system processes, server processes (services), the environment subsystems, and user applications each have their own private process address space.

![](images/page_58_image_1.webp)

Figure 2-3 Simplified Windows NT architecture

The four basic types of user processes are described in the following list:

■ Special system support processes, such as the logon process and the session manager, that are not Windows NT services (that is, not started by the service controller).

■ Server processes that are Windows NT services, such as the Event Log and Schedule services. Many add-on server applications, such as Microsoft SQL Server and Microsoft Exchange Server, also include components that run as Windows NT services.

■ Environment subsystems, which expose the native operating system services to user applications, thus providing an operating system environment, or personality. Windows NT ships with three environment subsystems: Win32, POSIX, and OS/2 1.2.

■ User applications, which can be one of five types: Win32, Windows 3.1, MS-DOS, POSIX, or OS/2 1.2.

In Figure 2-3, notice the “Subsystem DLLs” box below the “User applications” one. Under Windows NT, user applications do not call the native Windows NT operating system services directly; rather, they go through one or more subsystem dynamic-link libraries (DLLs). The role of the subsystem DLLs is to translate a documented function into the appropriate undocumented Windows NT system service calls. This translation might or might not involve sending a message to the environment subsystem process that is serving the user application.

The kernel mode of the operating system includes these components:

The Windows NT executive contains the base operating system services, such as memory management, process and thread management, security, I/O, and interprocess communication.

\- The Windows NT kernel performs low-level operating system functions, such as thread scheduling, interrupt and exception dispatching, and multiprocessor synchronization. It also provides a set of routines and basic objects that the rest of the executive uses to implement higher-level constructs.

The hardware abstraction layer (HAL) is a layer of code that isolates the kernel, device drivers, and the rest of the Windows NT executive from platform-specific hardware differences.

■ Device drivers include both file system and hardware device drivers that translate user I/O function calls into specific hardware device I/O requests.

The windowing and graphics system implements the graphical user interface (GUI) functions (better known as the Win32 USER and GDI functions), such as dealing with windows, controls, and drawing.

Each of these components is covered in greater detail both later in this chapter and in the chapters that follow.

Before we dig into the details of these system components, though, let's review two key attributes of the Windows NT architecture—portability and multiprocessing—and also examine the differences between Windows NT Workstation and Windows NT Server.

## Portability

Windows NT was designed to run on a variety of hardware architectures, including Intel-based CISC systems as well as RISC systems. The initial release of Windows NT supported the x86 and MIPS architecture. Support for the DEC Alpha AXP was added shortly thereafter. Support for a fourth processor architecture, the Motorola PowerPC, was added in Windows NT 3.51. Because of changing market demands, however, support for both the MIPS and PowerPC was dropped after the release of Windows NT 4.0. Windows NT 5.0 will run only on x86 and Alpha machines. Eventually, Windows NT will also run on the Merced chip, the first implementation of the new 64-bit architecture family being jointly developed by Intel and Hewlett-Packard, called IA64 (for Intel Architecture 64). As Microsoft has stated publicly, Windows NT will be enhanced to support a true 64-bit programming interface on both IA64 and Alpha systems.

Windows NT achieves portability across hardware architectures and platforms in two primary ways:

Windows NT has a layered design, with low-level portions of the system that are processor-architecture-specific or platform-specific isolated into separate modules so that upper layers of the system can be shielded from the differences among hardware platforms. The two key components that provide operating system portability are the HAL and the kernel. Functions that are architecture-specific (such as thread context switching) are implemented in the kernel. Functions that can differ from machine to machine within the same architecture are implemented in the HAL.

The majority of Windows NT is written in a portable language—the operating system executive, utilities, and device drivers are written in C, and portions of the graphics subsystem and user interface are written in C++. Assembly language is used only for those parts of the operating system that must communicate directly with system hardware (such as the interrupt trap handler) or that are extremely performance-sensitive (such as context switching). Assembly language code exists not only in the kernel and the HAL but also in a few places within the executive (such as the executive routines that implement interlocked instructions as well as one module in the local procedure call facility), in the kernel-mode part of the Win32 subsystem, and even in some user-mode libraries, such as the process startup code in NTDLL.DLL (explained later in this chapter).

## Symmetric Multiprocessing

Multitasking is the operating system technique for sharing a single processor among multiple threads of execution. When a computer has more than one processor, however, it can execute two threads simultaneously. Thus, whereas a multitasking operating system only appears to execute multiple threads at the same time, a multiprocessing operating system actually does it, executing one thread on each of its processors.

As mentioned at the beginning of the chapter, a key Windows NT design goal from the start of the project was to run well on multiprocessor computer systems. Windows NT supports symmetric multiprocessing (SMP). There is no master processor—the operating system as well as user threads can be scheduled to run on any processor. Also, all the processors share just one memory space. This model contrasts with asymmetric multiprocessing (ASMP), in which the operating system typically selects one processor to execute operating system code while other processors run only user code. The differences in the two multiprocessing models are illustrated in Figure 2-4.

![](images/page_61_image_2.webp)

I/O devices

Figure 2-4

Symmetric vs. asymmetric multiprocessing

Windows NT was architecturally designed to run on up to 32 processors. The number of licensed processors is stored in the registry at HKLM\System\CurrentControlSet\Control\Session Manager\LicensedProcessors. (Tampering with that data is a violation of the software license; and besides, modifying Windows NT to use more processors is more complicated than just changing this value.) The default value depends on the edition of Windows NT, as you can see in Table 2-1.

Table 2-1 Number of Licensed Processors for Various Editions of Windows NT

| Edition | Number of Licensed Processors |
| --- | --- |
| Windows NT Server, Enterprise Edition | 8 |
| Windows NT Server | 4 |
| Windows NT Workstation | 2 |

System manufacturers that sell Windows NT Server systems that support more than eight processors must ship their own remastered Windows NT CD-ROM with a registry set to enable a higher number of processors. They might also need to provide their own HAL.

One of the key issues with multiprocessor systems is scalability. To run correctly on an SMP system, operating system code must adhere to strict guidelines and rules to ensure correct operation. Resource contention and other performance issues are more complicated in multiprocessing systems than in ordinary operating systems and must be accounted for in the system's design. Windows NT incorporates several features that are crucial to its success as a multiprocessing operating system:

The ability to run operating system code on any available processor and on multiple processors at the same time. With the exception of its kernel component, which handles thread scheduling and interrupts, all operating system code can be preempted (forced to give up a processor) when a higher-priority thread needs attention.

■ Multiple threads of execution within a single process, each of which can potentially execute simultaneously on different processors.

■ Fine-grained synchronization within the kernel as well as within device drivers and server processes allow more components to run concurrently on multiple processors.

■ Server processes that use multiple threads to process requests from more than one client simultaneously.

\- Convenient mechanisms for sharing objects among processes and flexible interprocess communication capabilities, including shared memory and an optimized message-passing facility.

Chapter 4 describes how threads are scheduled in a multiprocessor system.

Are there two versions of Windows NT—one for uniprocessor systems and one for multiprocessor ones? Not really. Besides the HAL, which by its very nature is different for a uniprocessor system than for a multiprocessor system, of the more than 2000 files on the Windows NT CD-ROM, only one file is shipped in different uniprocessor and multiprocessor versions: the core operating system image that contains the executive and kernel, NTOSKRNL.EXE. The rest of the binary files that comprise Windows NT (including all utilities, libraries, and device drivers) are built to run properly on both uniprocessor and multiprocessor systems. For example, they handle multiprocessor synchronization issues correctly. You should use this approach on any software you build, whether it be a Win32 application or a device driver—build your code assuming it might run on a multiprocessor system so that if it does, it won't break.

The Windows NT CD-ROM includes two versions of NTOSKRNL:

\- NTOSKRNL.EXE is the executive and kernel for uniprocessor systems.

■ NTKRNLMP.EXE is the executive and kernel for multiprocessor systems.

These two images are built from the same source files. They are built using compile-time conditional code so that multiprocessor-specific support is not included in the uniprocessor version of NTOSKRNL and vice versa. Because of this, single processor systems don't have to pay for the overhead of multi-processor synchronization at the operating system level.

At installation time, the appropriate file is selected and copied to the local \winnt\system32 directory. In either case, however, the file is named NTOSKRNL.EXE on the local hard drive.

You'll notice that on the checked build CD-ROM (the special debug version of Windows NT, which is explained on page 22 in Chapter 1), both NTOSKRNL.EXE and NTKRNLMP.EXE are identical—they are both built for multiprocessor systems. In other words, there is no uniprocessor version of the checked build version of NTOSKRNL.

![](images/page_64_image_1.webp)

## EXPERIMENT: Checking Which Version of NTOSKRNL You're Running

You can tell which version of NTOSKRNL you're running by running WINMSD.EXE. (From the Start menu, choose Programs, and then select Administrative Tools, Windows NT Diagnostics.) If you click the Version tab, you'll see something like the following:

![](images/page_64_image_4.webp)

As you can see, the system is running the multiprocessor free build for x86 systems. (This screen shot was taken from the dual processor Pentium Pro workstation that Compaq so graciously loaned me for this book project.)

## Windows NT Workstation vs. Windows NT Server

Many people wonder what exactly the differences are between Windows NT Workstation, Windows NT Server, and Windows NT Server, Enterprise Edition. First, Windows NT Server behaves differently than Windows NT Workstation does—Windows NT Server is optimized to be a high-performance network server platform, whereas Windows NT Workstation, although it has server capabilities, is optimized for interactive desktop use.

Second, Windows NT Server, Enterprise Edition, is a superset of Windows NT Server, which in turn is a superset of Windows NT Workstation. For example, the following optionally installable networking and server components come with Windows NT Server but are not available for Windows NT Workstation:

■ Enterprise network management and directory services through the formation of domains (groups of Windows NT systems treated as a single security perimeter)

■ Disk fault-tolerance features (striping with parity and mirroring)

■ Services for Macintosh: file and printer sharing, user administration

■ Gateway Service for NetWare, which permits a number of Windows NT clients to access a NetWare server using the Windows NT Server as a gateway

■ TCP/IP server addressing management, such as a complete Domain Name System (DNS) and Dynamic Host Configuration Protocol (DHCP)

■ Remote boot server for diskless MS-DOS, Windows 3.1, and Windows 95 PCs

Windows NT Server, Enterprise Edition, contains additional components and features beyond those in Windows NT Server, such as Microsoft Cluster Server, Microsoft Message Queue Server, and Microsoft Transaction Server. (The Windows NT 4.0 Option Pack, which installs on both Windows NT Server and Windows NT Server, Enterprise Edition, includes the latter two components in addition to Microsoft Internet Information Server 4.0 and Internet Connection Services for Microsoft RAS.) Also, on x86 systems, Windows NT Server, Enterprise Edition, can allow certain applications to have a 3-GB user address space (as opposed to 2 GB on the other editions). This capability is explained in further detail in Chapter 5.

There are also licensing differences between Windows NT Workstation and Windows NT Server:

The Windows NT Workstation license permits only 10 unique IP connections in a 10-minute period (though the code doesn't enforce this connection limit). Windows NT Server has no such restriction.

Windows NT Server supports an unlimited number of clients (assuming that you have licenses for all of them) accessing the built-in file and print-sharing services, whereas Windows NT Workstation

permits only up to 10 simultaneous inbound connections to shared files or printers.

■ Windows NT Server, Enterprise Edition, supports eight processors, Windows NT Server four, and Windows NT Workstation only two.

Although Windows NT Server and Windows NT Server, Enterprise Edition, contain significant added functionality over Windows NT Workstation, the majority of the files in all three products are identical, including such core components as the executive, kernel, device drivers, utilities, and libraries. However, a number of these components operate differently depending on which edition is running.

How does Windows NT know which product is running? At boot time, the registry is queried and the result is stored in the system global variable MmProductType. One element of this information is in the registry key HKLM\System\CurrentControlSet\Control\ProductOptions. Changing this information is a violation of the software license. Table 2-2 shows the values for this key as they correspond to the different editions of Windows NT.

Table 2-2 Product Type Registry Values

| Edition of Windows NT | Value of ProductOptions* |
| --- | --- |
| Windows NT Workstation | WinNT |
| Windows NT Server (domain controller) | LanmanNT |
| Windows NT Server (server only) | ServerNT |

\* A different key, ProductSuite, distinguishes Windows NT Server, Enterprise Edition.

If user programs need to determine which Windows NT product is running, they can query for this information. (For sample code to do this, see the article Q124305 "Which Windows NT (Server or Workstation) Is Running?" in the MSDN Knowledge Base.) Device drivers running in kernel mode can call the internal executive routine used by Windows NT itself, MmIsThisAn-NtasSystem, documented in the Windows NT Device Driver Kit (DDK).

Based on the product type, several resource allocation decisions are made differently at system boot time, such as the size and number of operating system heaps (or pools), the number of internal system worker threads, and the size of the system data cache. Also, run-time policy decisions, such as the way the memory manager trades off system and process memory demands, differ

## Windows NT vs. Windows 95 and Windows 98

Windows NT and Windows 95 (and its follow-on release, Windows 98) are part of the “Windows family of operating systems,” sharing a common subset API (Win32 and COM), device driver model (WDM), and in some cases shared operating system code. Although Windows NT 4.0 doesn’t have some of the features that Windows 95 has today, Microsoft has always made it clear that Windows NT was to be the strategic operating system platform for the future—not just for servers and business desktops but eventually for consumers as well. Following are some of the architectural differences and advantages that Windows NT has over Windows 95. (These comparisons also apply to Windows 98.)

■ Windows NT supports multiprocessor systems—Windows 95 doesn't.

■ Windows NT runs on a variety of machine architectures—Windows 95 is limited to x86 systems.

\- Windows 95 doesn't have a file system that supports security (such as discretionary access control).

■ Windows NT is a fully 32-bit operating system—it contains no 16-bit code. Windows 95 contains a large amount of old 16-bit code from its predecessors, Windows 3.1 and MS-DOS.

■ Windows NT is fully reentrant—significant parts of Windows 95 are nonreentrant (mainly the older 16-bit code taken from Windows 3.1). This nonreentrant code includes the majority of the graphics and window management functions (USER and GDI). When a 32-bit application on Windows 95 attempts to call a system service implemented in nonreentrant 16-bit code, it must first obtain a systemwide lock (or mutex) to block other threads from entering the nonreentrant code base. And even worse, a 16-bit application holds this lock while running. Thus, although the core of Windows 95 contains a preemptive 32-bit multithreaded scheduler, because so much of the system is still implemented in nonreentrant code, applications many times run single threaded.

■ Windows NT provides an option to run 16-bit Windows applications in their own address space—Windows 95 always runs 16-bit Windows applications in a shared address space, in which they can corrupt (and hang) each other.

■ Shared memory on Windows NT is visible only to the processes that have the same shared memory section (called file mapping objects in the Win32 API) open. On Windows 95, all shared memory is visible and writable from all processes. Thus, any process can write to any file mapping object.

■ Windows 95 has some critical operating system pages that are writable from user mode, thus allowing a user application to crash the system.

What does Windows 95 have that Windows NT 4.0 doesn't? Full Plug and Play, power management, infrared support, and support for the FAT32 file system. However, all of these features will be a part of Windows NT 5.0, making it the first release of Windows NT to be a true superset of the Windows platform.

The one thing both Windows 95 and Windows 98 can do that Windows NT will never do is run all older MS-DOS and Windows 3.1 applications (notably ones that require direct hardware access) as well as 16-bit MS-DOS device drivers. Whereas 100 percent compatibility with MS-DOS and Windows 3.1 was a mandatory goal for Windows 95, the goal for Windows NT was to run most existing 16-bit applications.

between Windows NT Server and Windows NT Workstation. Even some thread-scheduling details are handled differently in the two editions. Where there are significant operational differences in the two products, these are highlighted in the pertinent chapters throughout the rest of the book. Thus, unless otherwise noted, everything in this book applies to both Windows NT Server and Windows NT Workstation.

## Key System Components

Now that we've looked at the high-level architecture of Windows NT, let's delve deeper into the internal structure and the role each of the key operating system components plays. Figure 2-5 is a more detailed and complete diagram of the Windows NT system architecture and components than was shown earlier in the chapter (in Figure 2-3).

![](images/page_69_image_3.webp)

Figure 2-5

Windows NT architecture

The following sections elaborate on each major element of this diagram. Chapter 3 explains the primary control mechanisms used by the system (such as the object manager, interrupts, and so forth). Then the remaining chapters of this book explore in even more detail the internal structure and operation of key areas such as processes and threads, memory management, security, the I/O system, the cache manager, and the Windows NT file system (NTFS).

Table 2-3 lists the filenames of the key components shown in Figure 2-5. (You'll need to know these filenames because I'll be referring to some system files by name.)

Table 2-3 Key Windows NT System Files

| Filename | Component(s) |
| --- | --- |
| SERVICES.EXE | Service controller process |
| WINLOGON.EXE | Logon process |
| SMSS.EXE | Session manager process |
| PSXSS.EXE | POSIX subsystem process |
| OS2SS.EXE | OS/2 subsystem process |
| CSRSS.EXE* | Win32 subsystem process |
| NTDLL.DLL | Internal support functions and system service dispatch stubs to executive functions |
| KERNEL32.DLL, USER32.DLL, GDI32.DLL. | Win32 subsystem DLLs |
| PSXDLL.DLL | POSIX subsystem DLL |
| NTOSKRNL.EXE** | Executive and kernel |
| HAL.DLL | Hardware abstraction layer |
| WIN32K.SYS | Win32 USER and GDI kernel-mode components |

\* CSRSS stands for "client/server run-time subsystem"—but all the subsystems are client/server run-time subsystems.

\*\* Remember that there are two versions of NTOSKRNL on the Windows NT CD-ROM: one for uniprocessors and one for multiprocessor systems. The correct one is copied to the local system at installation time. Also, the filename NTOSKRNL is a bit misleading because the kernel is only a small percentage of the total code in this file. (The majority of the code comprises the executive.)

## Environment Subsystems and Subsystem DLLs

As shown in Figure 2-5, Windows NT has three environment subsystems: POSIX, OS/2, and Win32. (OS/2 is available only for x86 systems.) As I'll explain shortly, of the three, the Win32 subsystem is special in that Windows NT can't run without it. In fact, the other two subsystems are configured to start on demand, whereas the Win32 subsystem must always be running.

The subsystem startup information is stored under the registry key HKLM\System\CurrentControlSet\Control\Session Manager\Subsystems. The screen shot from the Registry Editor in Figure 2-6 on the next page shows the values under this key.

![](images/page_71_image_1.webp)

Figure 2-6

Registry Editor showing Windows NT startup information

The Required value lists the subsystems that load when the system boots. The value has two strings: Windows and Debug. The Windows value contains the file specification of the Win32 subsystem: CSRSS.EXE. Debug is blank (it's used for internal testing) and therefore does nothing. The Optional value indicates that the OS/2 and POSIX subsystems will be started on demand. The registry value Kmode contains the filename of the kernel-mode portion of the Win32 subsystem, WIN32K.SYS (explained later in this chapter).

The role of an environment subsystem is to expose some subset of the base Windows NT executive system services to application programs. Each subsystem can provide access to different subsets of the native services in Windows NT. That means that some things can be done from an application built on one subsystem that can't be done by an application built on another subsystem. For example, a Win32 application can't use the POSIX fork function.

Each executable image (.EXE) is bound to one and only one subsystem. When an image is run, the process creation code examines the subsystem type code in the image header so that it can notify the proper subsystem of the new process. This type code is specified with the /SUBSYSTEM qualifier of the link command and can be viewed with the built-in quick viewer in Windows NT Explorer, the link /DUMP command, or the Exetype tool in the Windows NT Resource Kit.

Function calls can't be mixed between subsystems. In other words, a POSIX application can call only services exported by the POSIX subsystem, and a Win32 application can call only services exported by the Win32 subsystem. As I'll explain later, this restriction is the reason that the POSIX subsystem, which implements a very limited set of functions (only POSIX 1003.1), is not a useful environment for porting UNIX applications.

As mentioned earlier, user applications don't call Windows NT system services directly. Instead, they go through one or more subsystem DLLs. These libraries export the documented interface that the programs linked to that

![](images/page_72_image_1.webp)

## EXPERIMENT: Viewing the Image Subsystem Type

You can see the image subsystem type by using either the Exetype tool in the Windows NT Resource Kit or by dumping the image header with the built-in quick viewer for images in Windows NT Explorer. For example, notice the image types for two different Win32 images, NOTEPAD.EXE (the simple text editor) and CMD.EXE (the Windows NT command prompt):

```txt
C:\>exetype \winnt\system32\notepad.exe
File "\winnt\system32\notepad.exe" is of the following type:
    Windows NT
    32 bit machine
    Built for the Intel 80386 processor
    Runs under the Windows GUI subsystem

C:\>exetype \winnt\system32\cmd.exe
File "\winnt\system32\cmd.exe" is of the following type:
    Windows NT
    32 bit machine
    Built for the Intel 80386 processor
    Runs under the Windows character-based subsystem
```

In reality, there is just one Windows subsystem, not separate ones for graphical images and for character-based, or console, images. Also, Windows NT is not supported on the Intel 386 processor—the text output by the Exetype program hasn't been updated.

You can glean the same information from the output of the quick viewer for images. The following example of a POSIX image was generated by running Windows NT Explorer, selecting the file \NTRESKIT\POSIX\LS.EXE (one of the POSIX utilities in the Windows NT Resource Kit), doing a right mouse click, and selecting Quick View. Note that the subsystem type is POSIX.

![](images/page_72_image_7.webp)

subsystem can call. For example, the Win32 subsystem DLLs (such as KERNEL32.DLL, USER32.DLL, and GDI32.DLL) implement the Win32 API functions. The POSIX subsystem DLL implements the POSIX 1003.1 API.

When an application calls a function in a subsystem DLL, one of three things can occur:

The function is entirely implemented in user mode inside the subsystem DLL. In other words, no message is sent to the environment subsystem process, and no Windows NT executive system services are called. The function is performed in user mode, and the results are returned to the caller. Examples of such functions include PtInRect and IsRectEmpty.

The function requires one or more calls to the Windows NT executive. For example, the Win32 ReadFile and WriteFile functions involve calling the underlying internal (and undocumented) Windows NT I/O system services NtReadFile and NtWriteFile, respectively.

The function requires some work to be done in the environment subsystem process. (The environment subsystem processes, running in user mode, are responsible for maintaining the state of the client applications running under their control.) In this case, a client/server request is made to the environment subsystem in that a message is sent to the subsystem to perform some operation, perhaps using the Windows NT executive's local procedure call (LPC) facility (described in more detail on page 60). The subsystem DLL then waits for a reply before returning to the caller.

Some functions can be a combination of the second and third items above, such as the Win32 CreateProcess and CreateThread functions.

Although Windows NT was designed to support multiple, independent environment subsystems, from a practical perspective, having each subsystem implement all the code to handle windowing and display I/O would result in a large amount of duplication of system functions that, ultimately, would have negatively affected both system size and performance. Because Win32 was the primary subsystem, the Windows NT designers decided to locate these basic functions there and have the other subsystems call on the Win32 subsystem to perform display I/O. Thus, the POSIX and OS/2 subsystems will call services in the Win32 subsystem to perform display I/O (specifically, console or character cell I/O).

Let's take a closer look at each of the environment subsystems.

## Win32 Subsystem

The Win32 subsystem consists of the following major components:

■ The environment subsystem process (CSRSS.EXE), which contains support for:

☐ Console (text) windows

□ Creating and deleting processes and threads

☐ Portions of the support for 16-bit virtual DOS machine (VDM) processes

☐ Other miscellaneous functions, such as GetTempFile, DefineDos-Device, ExitWindowsEx, and several natural language support functions

■ The kernel-mode device driver (WIN32K.SYS), which contains the following:

☐ The window manager controls window displays; manages screen output; collects input from keyboard, mouse, and other devices; and passes user messages to applications.

☐ The Graphical Device Interface (GDI) is a library of functions for graphics output devices. It includes functions for line, text, and figure drawing and for graphics manipulation.

Subsystem DLLs (such as USER32.DLL, ADVAPI32.DLL, GDI32.DLL, and KERNEL32.DLL), which translate documented Win32 API functions into the appropriate undocumented kernel-mode system service calls to NTOSKRNL.EXE and WIN32K.SYS.

■ Graphics device drivers, which are hardware-dependent graphics display drivers, printer drivers, and video miniport drivers.

Applications call the standard USER functions to create windows and buttons on the display. The window manager communicates these requests to the GDI, which passes them to the graphics device drivers, where they are formatted for the display device. A display driver is paired with a video miniport driver to complete video display support. Each video miniport driver provides hardware-level support for its associated display driver.

The GDI provides a set of standard functions that let applications communicate with graphics devices, including displays and printers, without knowing anything about the devices. GDI functions mediate between applications and graphics devices such as display drivers and printer drivers. The GDI interprets application requests for graphic output and sends them to graphics display drivers. It also provides a standard interface for applications to use varying graphics output devices. This interface enables application code to be independent of the hardware devices and their drivers. The GDI tailors its messages to the capabilities of the device, often dividing the request into manageable parts. For example, some devices can understand directions to draw an ellipse; others require the GDI to interpret the command as a series of pixels placed at certain coordinates. For more information about the graphics and video driver architecture, see the book Graphics Drivers Design Guide in the Windows NT DDK.

Prior to Windows NT 4.0, the window manager and graphics services were part of the user-mode Win32 subsystem process. In Windows NT 4.0, the bulk of the windowing and graphics code was moved from running in the context of the Win32 subsystem process to a set of callable services running in kernel mode (in the file WIN32K.SYS). The primary reason for this shift was to improve overall system performance. Having a separate server process that contains the Win32 graphics subsystem required multiple thread and process context switches, which consumed considerable CPU cycles and memory resources even though the original design was highly optimized.

For example, for each thread on the client side there was a dedicated, paired server thread in the Win32 subsystem process waiting on the client thread for requests. A special interprocess communication facility called fast LPC was used to send messages between these threads. Unlike normal thread context switches, transitions between paired threads via fast LPC don't cause a rescheduling event in the kernel, thereby enabling the server thread to run for the remaining time slice of the client thread before having to take its turn in the kernel's preemptive thread scheduler. Moreover, shared memory buffers were used to allow fast passing of large data structures, such as bitmaps, and clients had direct but read-only access to key server data structures to minimize the need for thread/process transitions between clients and the Win32 server. Also, GDI operations were (and still are) batched. Batching means that a series of graphics calls by a Win32 application aren't "pushed" over to the server and drawn on the output device until a GDI batching queue is filled. You can set the size of the queue by using the Win32 GdiSetBatchLimit function, and you can flush the queue at any time with GdiFlush. Conversely, read-only properties and data structures of GDI, once they were obtained from the Win32 subsystem process, were cached on the client side for fast subsequent access.

Despite these optimizations, however, the overall system performance was still not adequate for graphics-intensive applications. The obvious solution was to eliminate the need for the additional threads and resulting context switches by moving the window and graphics system into kernel mode. Also, once applications have called into the window manager and the GDI, those subsystems can access other Windows NT executive components directly without the cost of user-mode or kernel-mode transitions. This direct access is especially important in the case of the GDI calling through video drivers, a process that involves interaction with video hardware at high frequencies and high bandwidths.

## Is Windows NT Less Stable with Win32 USER and GDI in Kernel Mode?

Some developers wondered whether moving this much code into kernel mode would substantially affect system stability. The answer is that it hasn't. The reason the impact on system stability has been minimal is that prior to Windows NT 4.0 (and this is still true today), a bug (such as an access violation) in the user-mode Win32 subsystem process (CSRSS) resulted in a system crash. This crash occurs because the parent process of CSRSS (the session manager, SMSS, which is described on page 75) does a wait operation on the process handle to CSRSS, and if the wait ever returns, SMSS crashes the system—because the Win32 subsystem process was (and still is) a vital process to the running of the system. Because it was the process that contained the data structures that described the windows on the display, the death of that process would kill the user interface. However, even a Windows NT system operating as a server, with no interactive processes, couldn't run without this process, since server processes might be making use of window messaging to drive the internal state of the application. With Windows NT 4.0, an access violation in the same code now running in kernel mode simply crashes the system more quickly, since exceptions in kernel mode result in a system crash.

There is, however, one additional theoretical danger that didn't exist prior to moving the windowing and graphics system into kernel mode. Because this body of code is now running in kernel mode, a bug (such as the use of a bad pointer) could result in corrupting kernel-mode protected data structures. Prior to Windows NT 4.0, such references would have caused an access violation, since kernel-mode pages are not writable from user mode. But a system crash would have then resulted, as described earlier. With the code now running in kernel mode, a bad pointer reference that caused a write operation to some

## Is Windows NT Less Stable with Win32 USER and GDI in Kernel Mode? continued

kernel-mode page might not immediately cause a system crash, but if it corrupted some data structure, a crash would likely result soon after. There is a small chance, however, that such a reference could corrupt a memory buffer (rather than a data structure), possibly resulting in returning corrupt data to a user program or writing bad data to the disk.

Another area of possible impact can come from the move of the graphics drivers into kernel mode. Previously, some portions of a graphics driver ran within CSRSS, and others ran in kernel mode. Now, the entire driver runs in kernel mode. Although Microsoft doesn't develop all the graphics device drivers supported in Windows NT, it does work directly with hardware manufacturers to help ensure that they are able to produce reliable and efficient drivers. All drivers shipped with the system are submitted to the same rigorous testing as other executive components.

Finally, it's important to understand that this design (running the windowing and graphics subsystem in kernel mode) is not fundamentally risky. It is identical to the approaches many other device drivers use (for example, network card drivers and hard disk drivers). All of these drivers have been operating in kernel mode since the inception of Windows NT with a high degree of reliability.

Some people have speculated that the move of the window manager and the GDI into kernel mode will hurt the preemptive multitasking capability of Windows NT. The theory is that with all the additional Win32 processing time spent in kernel mode, other threads will have less opportunity to be run preemptively. This view is based on a misunderstanding of the Windows NT architecture. It is true that in many other nominally preemptive operating systems, executing in kernel mode is never preempted by the operating system scheduler—or is preempted only at a certain limited number of predefined points of kernel reentrancy. In Windows NT, however, threads running anywhere in the executive are preempted and scheduled alongside threads running in user mode, and all code within the executive is fully reentrant. Among other reasons, this capability is necessary to achieve a high degree of system scalability on SMP hardware.

Another line of speculation is that SMP scaling will be hurt by this change. This theory goes like this: previously, an interaction between an application and the window manager or the GDI involved two threads, one in the application and one in CSRSS.EXE. Therefore, on an SMP system, the two threads could run in parallel, thus improving throughput. This analysis shows a misunderstanding of how Windows NT worked prior to version 4.0. In most cases, calls from a client application to the Win32 subsystem process run synchronously; that is, the client thread entirely blocks waiting on the server thread and begins to run again only when the server thread has completed the call. Therefore, no parallelism on SMP hardware can ever be achieved. This phenomenon is easily observable with a busy graphics application using Performance Monitor on an SMP system. The observer will discover that on a two-processor system each processor is approximately 50 percent loaded, and it's relatively easy to find the single CSRSS thread that is paired off with the busy application thread. Indeed, because the two threads are fairly intimate with each other and sharing state, the processors' caches must be flushed constantly to maintain coherency. This constant flushing is the reason that with Windows NT 3.51 a single-threaded graphics application typically runs slightly slower on an SMP machine than on a single processor system.

As a result, the changes in Windows NT 4.0 have increased SMP throughput of applications that make heavy use of the window manager and the GDI, especially when more than one application thread is busy. When two application threads are busy on a two-processor Windows NT 3.51-based machine, a total of four threads (two in the application plus two in CSRSS) are battling for time on the two processors. Although only two are typically ready to run at any given time, the lack of a consistent pattern in which threads run results in a loss of locality of reference and cache coherency. This loss occurs because the busy threads are likely to get shuffled from one processor to another. In the Windows NT 4.0 design, each of the two application threads essentially has its own processor, and the automatic thread affinity of Windows NT tends to run the same thread on the same processor indefinitely, thus maximizing locality of reference and minimizing the need to synchronize the private per-processor memory caches.

As you can see, moving the window manager and the GDI from user mode to kernel mode has provided improved performance without decreasing system stability.

So, what remains in the user-mode process part of the Win32 subsystem? All the drawing and updating for console or text windows are handled by it, since console applications have no notion of repainting a window. It's easy to see this activity—simply open a command prompt and drag another window over it, and you'll see the Win32 subsystem process running like crazy as it repaints the console window. But other than console window support, only a few Win32 functions result in sending a message to the Win32 subsystem process anymore: process and thread creation and termination, network drive letter mapping, and creation of temporary files. In general, a running Win32 application won't be causing many, if any, context switches to the Win32 subsystem process.

## POSIX Subsystem

POSIX, an acronym loosely defined as “a portable operating system interface based on UNIX,” refers to a collection of international standards for UNIX-style operating system interfaces. The POSIX standards encourage vendors implementing UNIX-style interfaces to make them compatible so that programmers can move their applications easily from one system to another.

Windows NT implements only one of the many POSIX standards, POSIX.1, formally known as ISO/IEC 9945-1:1990 or IEEE POSIX standard 1003.1-1990. This standard was included primarily to meet U.S. government procurement requirements set in the mid-to-late 1980s that mandated POSIX.1 compliance as specified in Federal Information Processing Standard (FIPS) 151-2, developed by the National Institute of Standards and Technology. Windows NT 3.5, 3.51, and 4.0 have been formally tested and certified according to FIPS 151-2. The required POSIX Conformance Document is shipped in the \HELP directory in the Platform SDK.

Because POSIX.1 compliance was a mandatory goal for Windows NT, the operating system was designed to ensure that the required base system support was present to allow for the implementation of a POSIX.1 subsystem (such as the fork service, which is implemented in the Windows NT executive, and the support for hard file links in the Windows NT file system). However, because POSIX.1 defines a limited set of services (such as process control, interprocess communication, simple character cell I/O, and so on), the POSIX subsystem alone is not a complete programming environment. And because applications can't mix calls between subsystems on Windows NT, POSIX applications are limited to the strict set of services defined in POSIX.1. This restriction means that a POSIX executable on Windows NT can't create a thread or a window or use remote procedure calls (RPCs) or sockets. You can, however, do all these

![](images/page_80_image_1.webp)

## EXPERIMENT: Watching the POSIX Subsystem Start

The Windows NT Resource Kit includes an optional set of POSIX utilities that are installed in a \POSIX subdirectory underneath your Resource Kit directory. If you have this directory installed, follow these steps:

1. Start a command prompt.

2. Type tlist /t, and check that the POSIX subsystem isn't already running (that is, that there's no PSXSS.EXE process underneath SMSS.EXE).

3. Run one of the POSIX utilities in the Windows NT Resource Kit (such as \NTRESKIT\POSIX\LS.EXE).

4. You'll notice a slight pause while the POSIX subsystem starts and the LS command displays the directory contents.

5. Run tlist /t again. This time, notice the existence of PSXSS.EXE as a child of SMSS.EXE.

6. Rerun LS.EXE a second time; you'll notice a quicker response (now that the POSIX subsystem is already started).

7. Rerun LS.EXE, but pause the output by pressing Ctrl-S; issue a tlist /t from another command prompt, and notice that the POSIX support image (POSIX.EXE) was the process created from the first command prompt and that it in turn created the LS.EXE process. You should see something similar to the following annotated output:

```txt
System (2)
    smss.exe (23)_______________________________ Session manager
      csrss.exe (31)_______________________________ Win32 subsystem
.
.
.
    psxss.exe (187)_______________________________ POSIX subsystem
explorer.exe (69) Program Manager
CMD.EXE (93) Command Prompt - ls
    posix.exe (178)_______________________________ POSIX support process
      ls.exe (97)_______________________________ POSIX application
being run
```

things in a Win32 application, the preferred subsystem environment for Windows NT, which is why several companies—such as DataFocus (www.datafocus.com) and ConsenSys (www.consensys.com) provide third-party UNIX-to-Win32 porting libraries. With this approach, a UNIX application can be recompiled and relinked as a Win32 executable and can slowly start to integrate calls to native Win32 functions. For companies that want to port UNIX applications to Windows NT with as few changes as necessary, the product OpenNT from OpenWay (www.openway.com) includes a replacement (enhanced) POSIX subsystem with a complete UNIX system service and utilities environment.

To compile and link a POSIX application on Windows NT requires the POSIX headers and libraries from the Platform SDK. POSIX executables are linked against the POSIX subsystem library, PSXDLL.DLL. Because by default Windows NT is configured to start the POSIX subsystem on demand, the first time you run a POSIX application, the POSIX subsystem process (PSXSS.EXE) must be started. It remains running until the system reboots. (If you kill the POSIX subsystem process, you won't be able to run more POSIX applications until you reboot.) The POSIX image itself is not run directly—instead, a special support image called POSIX.EXE is launched, which in turn creates a child process to run the POSIX application.

For more information on the POSIX subsystem, see Chapter 29 in the Windows NT Workstation Resource Guide. For more information on porting UNIX applications to Windows NT, see the articles in MSDN Library. (Do a search for POSIX.)

## OS/2 Subsystem

The OS/2 environment subsystem, like the POSIX subsystem, is fairly limited in usefulness:

\- It supports only OS/2 1.2 16-bit character-based or video I/O (VIO) applications.

\- It is supported only on x86 systems.

Microsoft does sell an add-on OS/2 1.2 Presentation Manager subsystem for Windows NT, but even with this addition, you can't run OS/2 2.x (or later) applications.

Also, because Windows NT doesn't allow direct hardware access by user applications, OS/2 programs that contain I/O privilege segments that attempt to perform IN/OUT instructions (to access some hardware device) as well as advanced video I/O (AVIO) aren't supported. Applications that use the CLI/STI instructions are supported—but all the other OS/2 applications in the system and all the other threads in the OS/2 process issuing the CLI instructions are suspended until an STI instruction is executed. Also worth noting is the special support for calling 32-bit DLLs from OS/2 16-bit applications on Windows NT, which can be useful in porting programs. (See the section “Win32 Thunking Mechanism” in Chapter 28 of the Windows NT Workstation Resource Guide.)

The 16-MB memory limitation on native OS/2 1.2 doesn't apply to Windows NT—the OS/2 subsystem uses the 32-bit virtual address space of Windows NT to provide up to 512 MB of memory to OS/2 1.2 applications, as illustrated in Figure 2-7.

The tiled area is 512 MB of virtual address space that is reserved up front and then committed or decommitted when 16-bit applications need segments. The OS/2 subsystem maintains a local descriptor table (LDT) for each process, with shared memory segments at the same LDT slot for all OS/2 processes.

![](images/page_82_image_4.webp)

Figure 2-7

OS/2 subsystem virtual memory layout

As we'll discuss in detail in Chapter 4, threads are the element of a program that execute, and as such they must be scheduled for processor time. Although Windows NT priority levels range from 0 through 31, the 64 OS/2 priority levels (0 through 63) are mapped to Windows NT dynamic priorities 1 through 15. OS/2 threads never receive Windows NT real-time priorities 16 through 31.

As with the POSIX subsystem, the OS/2 subsystem starts automatically the first time you activate a compatible OS/2 image. It remains running until the system is rebooted.

For more information on how Windows NT handles running POSIX and OS/2 applications, see the section “Flow of CreateProcess” on page 156 in Chapter 4 of this book. For further information about the OS/2 subsystem on Windows NT, see Chapter 28 in the Windows NT Workstation Resource Guide. For a list of the OS/2 APIs supported, unsupported, and partially supported under Windows NT, refer to the file OS2API.TXT in the Windows NT Resource Kit.

## NTDLL.DLL

NTDLL.DLL is a special system support library primarily for the use of subsystem DLLs. It contains two types of functions:

■ System service dispatch stubs to Windows NT executive system services

■ Internal support functions used by subsystems, subsystem DLLs, and other native images

The first group of functions provides the interface to the Windows NT executive system services that can be called from user mode. There are more than 200 such functions, such as NtCreateFile, NtSetEvent, and so on. As noted earlier, most of the capabilities of these functions are accessible through the Win32 API. (A number are not, however, and are for Microsoft internal use only.)

For each of these functions, NTDLL contains an entry point with the same name. The code inside the function contains the architecture-specific instruction that causes a transition into kernel mode to invoke the system service dispatcher (explained in more detail later in the chapter), which after making some verifications, calls the actual kernel-mode system service that contains the real code inside NTOSKRNL.EXE.

NTDLL also contains many support functions, such as the image loader (functions that start with Ldr), the heap manager, and Win32 subsystem process communication functions (functions that start with Csr), as well as general run-time library routines (functions that start with Rtl). It also contains the user-mode asynchronous procedure call (APC) dispatcher and exception dispatcher. (APCs and exceptions are explained in Chapter 3.)

## Executive

The Windows NT executive is the upper layer of NTOSKRNL.EXE. (The kernel is the lower layer.) The executive includes five types of functions:

■ Functions that are exported and callable from user mode. (The interface to these functions exists in NTDLL.DLL, and the functions are accessible through the Win32 API or some other environment subsystem.)

Functions that are exported and callable from user mode but are not currently available through any documented subsystem function. (Examples include LPCs and various query functions such as NtQueryInformationxxx, specialized functions such as NtCreatePagingFile, and so on.)

■ Functions that can be called only from kernel mode that are exported and documented in the Windows NT DDK.

■ Functions that are meant to be called between kernel-mode components but that are not documented (for example, internal support routines used within the executive).

■ Functions that are internal to a component.

The executive contains the following major components, each of which is covered in detail in a subsequent chapter of this book:

The process and thread manager (explained in Chapter 4) creates and terminates processes and threads. The underlying support for processes and threads is implemented in the Windows NT kernel; the executive adds additional semantics and functions to these lower-level objects.

The virtual memory manager (explained in Chapter 5) implements virtual memory, a memory management scheme that provides a large, private address space for each process and protects each process's address space from other processes. The memory manager also provides the underlying support for the cache manager.

The security reference monitor (described in Chapter 6) enforces security policies on the local computer. It guards operating system resources, performing run-time object protection and auditing.

The I/O system (explained in Chapter 7) implements device-independent input/output and is responsible for dispatching to the appropriate device drivers for further processing.

The cache manager (explained in Chapter 8) improves the performance of file-based I/O by causing recently referenced disk data to reside in main memory for quick access (and by deferring disk writes by holding the updates in memory for a short time before sending them to the disk). As you'll see, it does this using the memory manager's support for mapped files.

In addition, the executive contains four main groups of support functions that are used by the executive components just listed. About a third of these support functions are documented in the DDK, since they are also used by device drivers. The four categories of support functions include:

The object manager, which creates, manages, and deletes Windows NT executive objects and abstract data types that are used to represent operating system resources such as processes, threads, and the various synchronization objects. The object manager is explained later in this chapter.

The LPC facility passes messages between a client process and a server process on the same computer. LPC is a flexible, optimized version of remote procedure call (RPC), an industry-standard communication facility for client and server processes across a network.

A broad set of common run-time library functions, such as string processing, arithmetic operations, data type conversion, and security structure processing.

■ Executive support routines, such as system memory allocation (paged and nonpaged pool), interlocked memory access, as well as two special types of synchronization objects: resources and fast mutexes.

## Kernel

The kernel performs the most fundamental operations in Windows NT, determining how the operating system uses the processor or processors and ensuring that they are used prudently. It is the lowest layer in NTOSKRNL.EXE.

These are the primary functions the kernel provides:

■ Thread scheduling and dispatching

\- Trap handling and exception dispatching

■ Interrupt handling and dispatching

■ Multiprocessor synchronization

■ Providing the base kernel objects that are used (and in some cases exported to user mode) by the executive

The kernel is different from the rest of the executive in several ways. Unlike other parts of the executive, the bulk of the kernel is never paged out of memory. Similarly, although the kernel can be interrupted to execute an interrupt service routine (see Chapter 3), its execution is never preempted by another running thread. The kernel always runs in kernel mode and is designed to be small, compact, and as portable as performance and differences in processor architectures allow. For example, it does not probe accessibility of parameters, since it assumes that its callers know what they are doing. The kernel code is written primarily in C, with assembly code reserved for those tasks that require the fastest possible code or that rely heavily on the capabilities of the processor.

Like the various executive support functions mentioned in the preceding section, a number of functions in the kernel are documented in the DDK (search for functions beginning with Ke), since they are needed to implement device drivers.

## Kernel Objects

One goal for the kernel was to provide a low-level base of well-defined, predictable operating system primitives and mechanisms that would allow higher-level components of the executive to do what they need to do. The kernel separates itself from the rest of the executive by implementing operating system mechanisms and avoiding policy making. It leaves nearly all policy decisions to the executive, with the exception of thread scheduling and dispatching, which the kernel implements.

Outside the kernel, the executive represents threads and other shareable resources as objects. These objects require some policy overhead, such as object handles to manipulate them, security checks to protect them, and resource quotas to be deducted when they are created. This overhead is eliminated in the kernel, which implements a set of simpler objects, called kernel objects, that help the kernel control central processing and support the creation of executive objects. Most executive-level objects encapsulate one or more kernel objects, incorporating their kernel-defined attributes.

One set of kernel objects, called control objects, establishes semantics for controlling various operating system functions. This set includes the kernel process object, the APC object, the deferred procedure call (DPC) object, and several objects used by the I/O system, such as the interrupt object.

Another set of kernel objects, known as dispatcher objects, incorporates synchronization capabilities and alters or affects thread scheduling. The dispatcher objects include the kernel thread, mutex (called mutant internally), event, kernel event pair, semaphore, timer, and waitable timer. The executive uses kernel functions to create instances of kernel objects, to manipulate them, and to construct the more complex objects it provides to user mode. Objects are explained in more detail later in this chapter, and process and thread objects are described in Chapter 4.

## Hardware Support

The other major job of the kernel is to abstract or isolate the executive and device drivers from variations between the hardware architectures supported by Windows NT. This job includes handling variations in functions such as interrupt handling, exception dispatching, and multiprocessor synchronization.

Even for these hardware-related functions, the design of the kernel attempts to maximize the amount of common code. The kernel supports a set of interfaces that are portable across architectures and that are semantically identical across architectures. Most of the code that implements this portable interface is also identical across architectures.

Some of these interfaces are implemented differently on different architectures, however, or some of the interfaces are partially implemented with architecture-specific code. These architecturally independent interfaces can be called on any machine, and the semantics of the interface will be the same whether or not the code varies by architecture. Some kernel interfaces (such as spinlock routines, which are described in Chapter 3) are actually implemented in the HAL (described in the next section) because their implementation can vary for systems within the same architecture family.

The kernel also contains a small amount of code with x86-specific interfaces needed to support old MS-DOS programs. These x86 interfaces are not portable in the sense that they can't be called on a machine based on any other architecture; they won't be present. This x86-specific code, for example, supports calls to manipulate global descriptor tables (GDTs) and LDTs, hardware features of the x86.

Other examples of architecture-specific code in the kernel include the interface to provide translation buffer and CPU cache support. This support requires different code for the different architectures because of the way caches are implemented.

Another example is context switching. Although at a high level the same algorithm is used for thread selection and context switching (the context of the previous thread is saved, the context of the new thread is loaded, and the new thread is started), there are architectural differences among the implementations on different processors. Because the context is described by the processor state (registers and so on), what is saved and loaded varies depending on the architecture.

## Hardware Abstraction Layer (HAL)

As mentioned at the beginning of the chapter, one of the crucial elements of the Windows NT design was its portability across a variety of hardware platforms. The HAL is a key part of making this portability possible. The HAL is a loadable kernel-mode module (HAL.DLL) that provides the low-level interface to the hardware platform on which Windows NT is running. It hides hardware-dependent details such as I/O interfaces, interrupt controllers, and multiprocessor communication mechanisms—any functions that are architecture-specific and machine-dependent.

So rather than access hardware directly, Windows NT internal components as well as user-written device drivers maintain portability by calling the HAL routines when they need platform-dependent information. For this reason, the HAL routines are documented in the Windows NT DDK. To find out more about the HAL and its use by device drivers, refer to the DDK.

Although there are many HALs on the Windows NT distribution media (look for HAL\*.DLL), only one is chosen at installation time and copied to the system disk with the filename HAL.DLL. (Other operating systems, such as VMS, select the equivalent of the HAL at system boot time.) For HALs needed to support newer platforms that were not included on the Windows NT CD-ROM, the manufacturer can supply the HAL with the system.

![](images/page_89_image_1.webp)

## EXPERIMENT: List the HALs on Your Windows NT CD-ROM

To see the list of HALs and their corresponding machine type, run the Uniprocessor to Multiprocessor Upgrade utility in the Windows NT Resource Kit (UPTOMP.EXE). This utility will copy the multiprocessor version of the operating system image (NTKRNLMP.EXE) to the \winnt\system32 directory, replacing the uniprocessor version (NTOSKRNL.EXE). (Note that the file is still called NTOSKRNL.EXE on the system disk.) It will also copy the appropriate HAL for the hardware platform.

To run the utility, set your default directory to the Resource Kit and type cputomp. The utility looks for the Windows NT Workstation or Windows NT Server CD-ROM in the location you installed from (in this case, a local CD-ROM). If your distribution media is accessible, you should see a dialog box like this:

![](images/page_89_image_5.webp)

To see the list of HALs, click the HAL To Install drop-down list box.

## Device Drivers

Although device drivers are explained in detail in Chapter 6, this section provides a brief overview of the types of drivers and explains how to list the drivers installed and loaded on your system.

Device drivers are loadable kernel-mode modules (typically ending in .SYS) that interface between the I/O system and the relevant hardware. As stated in the preceding section, device drivers on Windows NT don't manipulate hardware directly, but rather they call parts of the HAL to interface with the hardware. Drivers are typically written in C (sometimes C++) and therefore, with proper use of HAL routines, can be source code portable across the CPU architectures supported by Windows NT and binary portable within an architecture family.

There are several types of device drivers:

■ Hardware device drivers manipulate hardware (using the HAL) to write output to or retrieve input from a physical device or network.

\- File system drivers are Windows NT drivers that accept file-oriented I/O requests and translate them into I/O requests bound for a particular device.

Filter drivers, such as those that perform disk mirroring and encryption, intercept I/Os and perform some added-value processing before passing the I/O to the next layer.

■ Network redirectors and servers are file system drivers that transmit remote I/O requests to a machine on the network and receive such requests, respectively.

Because installing a device driver is the only way to add user-written kernel-mode code to the system, some programmers have written device drivers simply as a way to access internal operating system functions or data structures that are not accessible from user mode. For example, many of the utilities on www.ntinternals.com combine a Win32 GUI image and a device driver that is used to gather internal system state not accessible from the Win32 API.

You can list the installed drivers by going to Control Panel and clicking the Devices icon. This displays the list of device drivers defined in the registry. Device drivers and Win32 service processes are both defined in the same place: HKLM\System\CurrentControlSet\Services. However, they are distinguished by a type code—type 1 is a kernel-mode device driver, and type 2 is a file system driver. For further details on the information stored in the registry for device drivers, see the Registry Entries help file (REGENCY.HLP) in the Windows NT Resource Kit under the main chapter heading “CurrentControlSet\Services Subkeys.”

You can also list the currently loaded device drivers with the Drivers utility (DRIVERS.EXE in the Windows NT Resource Kit) or the Pstat utility (shipped in the Windows NT Resource Kit as well as in the \support\debug directory on a Windows NT CD-ROM). The output at the top of the next page comes from the Drivers utility.

<table><tr><td colspan="10">C:\&gt;drivers</td></tr><tr><td>ModuleName</td><td>Code</td><td>Data</td><td>Bss</td><td>Paged</td><td>Init</td><td></td><td>LinkDate</td><td></td><td></td></tr><tr><td>ntoskrnl.exe</td><td>282816</td><td>42112</td><td>0</td><td>435392</td><td>84352</td><td>Sun</td><td>May 11</td><td>00:11:27</td><td>1997</td></tr><tr><td>hal.dll</td><td>24992</td><td>4224</td><td>0</td><td>9920</td><td>21120</td><td>Mon</td><td>Mar 10</td><td>16:40:06</td><td>1997</td></tr><tr><td>atapi.sys</td><td>20736</td><td>1088</td><td>0</td><td>0</td><td>768</td><td>Thu</td><td>Apr 10</td><td>15:06:59</td><td>1997</td></tr><tr><td>SCSIPORT.SYS</td><td>9824</td><td>32</td><td>0</td><td>15552</td><td>2208</td><td>Mon</td><td>Mar 10</td><td>16:42:27</td><td>1997</td></tr><tr><td>cpq32fs2.sys</td><td>62080</td><td>288</td><td>0</td><td>0</td><td>640</td><td>Tue</td><td>Aug 13</td><td>02:19:00</td><td>1996</td></tr><tr><td>Disk.sys</td><td>3328</td><td>0</td><td>0</td><td>7072</td><td>1600</td><td>Thu</td><td>Apr 24</td><td>22:27:46</td><td>1997</td></tr><tr><td>CLASS2.SYS</td><td>7040</td><td>0</td><td>0</td><td>1632</td><td>1152</td><td>Thu</td><td>Apr 24</td><td>22:23:43</td><td>1997</td></tr><tr><td>Ntfs.sys</td><td>68160</td><td>5408</td><td>0</td><td>269632</td><td>8704</td><td>Thu</td><td>Apr 17</td><td>22:02:31</td><td>1997</td></tr><tr><td>Floppy.SYS</td><td>1088</td><td>672</td><td>0</td><td>7968</td><td>6112</td><td>Wed</td><td>Jul 17</td><td>00:31:09</td><td>1996</td></tr><tr><td>Cdrom.SYS</td><td>12608</td><td>32</td><td>0</td><td>3072</td><td>3104</td><td>Wed</td><td>Jul 17</td><td>00:31:29</td><td>1996</td></tr><tr><td>Null.SYS</td><td>0</td><td>0</td><td>0</td><td>288</td><td>416</td><td>Wed</td><td>Jul 17</td><td>00:31:21</td><td>1996</td></tr><tr><td>KSecDD.SYS</td><td>1280</td><td>224</td><td>0</td><td>3456</td><td>1024</td><td>Wed</td><td>Jul 17</td><td>20:34:19</td><td>1996</td></tr><tr><td>Beep.SYS</td><td>1184</td><td>0</td><td>0</td><td>0</td><td>704</td><td>Wed</td><td>Apr 23</td><td>15:19:43</td><td>1997</td></tr><tr><td>auddrive.SYS</td><td>15296</td><td>320</td><td>0</td><td>17632</td><td>11008</td><td>Wed</td><td>Sep 04</td><td>17:09:02</td><td>1996</td></tr><tr><td>:</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr></table>

Total 2540928 219552 0 1689184 320736

Each loaded kernel-mode component (NTOSKRNL, the HAL, as well as device drivers) is shown, along with the sizes of the sections in each image. (The meaning of these sizes is explained in Chapter 5 in the experiment “Accounting for Physical Memory” on page 288.)

The Pstat utility also shows the loaded driver list, but only after it first displays the process list and the threads in each process. Pstat includes one important piece of information that the Drivers utility doesn't: the load address of the module in system space. As I'll explain later, this address is crucial to mapping running system threads to the device driver in which they exist.

Device drivers run in one of three contexts:

In the context of the user thread that initiated an I/O function

In the context of a kernel-mode system thread

■ As a result of an interrupt (called arbitrary thread context)

Interrupt processing is explained in Chapter 3. Further details about the I/O system, including the flow of control of an I/O request, are included in Chapter 7.

## Peering into Undocumented Interfaces

Just examining the names of the exported or global symbols in key system images (such as NTOSKRNL.EXE, HAL.DLL, or NTDLL.DLL) can be very enlightening—you can get an idea of the kinds of things Windows NT can do versus what happens to be documented and supported today. Of course, just because you know the names of these functions doesn't mean that you can or should call them—the interfaces are undocumented and are subject to change. I suggest that you look at these functions purely to gain more insight into the kinds of internal functions Windows NT performs, not to bypass supported interfaces.

For example, looking at the list of functions in NTDLL.DLL gives you the list of all the system services that Windows NT provides to user-mode subsystem DLLs vs. the subset that each subsystem exposes. Although many of these functions map clearly to documented and supported Win32 functions, several are not exposed via the Win32 API. Conversely, it's also interesting to examine the imports of Win32 subsystem DLLs (such as KERNEL32.DLL or ADVAPI32.DLL) and which functions they call in NTDLL. Table 2-4 lists most of the commonly used function name prefixes in alphabetical order.

Table 2-4 Commonly Used Prefixes

| Prefix | Component |
| --- | --- |
| Cc | Cache manager |
| Ex | Executive support routines |
| FsRtl | File system driver run-time library |
| Hal | Hardware abstraction layer |
| Io | I/O system |
| Ke | Kernel |
| Lsa | Local security authentication |
| Mm | Memory manager |
| Nt | Windows NT system services (most of which are exported as Win32 functions) |
| Ob | Object manager |
| Ps | Process support |
| Rtl | Run-time library |
| Se | Security |
| Zw | Mirror entry point for functions beginning with Nt that assume the previous caller was in kernel mode |

Another interesting image to dump is NTOSKRNL.EXE—although many of the exported routines used by kernel-mode device drivers are documented in the Windows NT DDK, quite a few are not. You might also find it interesting

![](images/page_93_image_1.webp)

## EXPERIMENT: Listing Undocumented Functions

You can dump the export and import tables of an image in several ways. The easiest way is to use the built-in quick viewer for images in Windows NT Explorer. Just select the image, right mouse click, and select Quick View from the pop-up menu.

The following output is an excerpt from doing a quick view on the Windows NT 4.0 Service Pack 3 version of NTOSKRNL.EXE. As indicated here, there are 0x3F6 (1014) exported functions:

![](images/page_93_image_5.webp)

Another tool to examine the exports and imports of images is the Dependency Walker (DEPENDS.EXE), which is contained in the Windows NT Server Resource Kit (Supplement 2 or later) and the Platform SDK. To use the Dependency Walker to examine an image, select the file in Windows NT Explorer, right mouse click, and select View Dependencies in the pop-up menu. Or you can run it directly by running DEPENDS.EXE in the Windows NT Resource Kit directory; or if you have the Platform SDK installed, from the Start menu, choose Programs and then select Platform SDK, Tools, Depends.

Here is a sample of output you can see by viewing the dependencies of NTOSKRNL using this tool:

![](images/page_94_image_2.webp)

For more information on how to use this tool, see the Dependency Walker help file (DEPENDS.HLP).

to take a look at the import table for NTOSKRNL and the HAL; this table shows the list of functions in the HAL that NTOSKRNL uses and vice versa.

You can decipher the names of these exported functions more easily if you understand the naming convention for Windows NT system routines. The general format is:

## &lt;Prefix&gt;&lt;Operation&gt;&lt;Object&gt;

In this format, Prefix is the internal component that exports the routine, Operation tells what is being done to the object or resource, and Object identifies what is being operated on.

For example, ExAllocatePoolWithTag is the executive support routine to allocate from paged or nonpaged pool. KeInitializeThread is the routine that allocates and sets up a kernel thread object.

## System Processes

The following system processes appear on every Windows NT system. (Two of these—Idle and System—don't have a user-mode address space.)

\- Idle process (contains one thread per CPU to account for idle CPU time)

■ System process (contains the kernel-mode system threads)

■ Session manager (SMSS.EXE)

■ Win32 subsystem (CSRSS.EXE)

■ Logon process (WINLOGIN.EXE)

■ Local security authentication server (LSASS.EXE)

■ Service controller (SERVICES.EXE) and its associated service processes

To help you understand the relationship of these processes, use the Windows NT Resource Kit tlist /t command to display the process “tree,” that is, the parent/child relationship between processes. Here is some annotated output from tlist /t:

C:\>tlist /t

System Process (0)\_\_\_\_ Idle process

System (2)\_\_\_\_ Home for kernel-mode system threads

smss.exe (20)—— Session manager

csrss.exe (30)—— Win32 subsystem

WINLOGON.EXE (34)——Logon process

SERVICES.EXE (40) — Service controller

SP00LSS.EXE (65)—— Spooler service

RPCSS.EXE (80)—— RPC services

NETDDE.EXE (194)——— Network DDE service

LSASS.EXE (43) Local security authentication server

EXPLORER.EXE (87)—— Shell (parent of user process tree)

CMD.EXE (156)\_\_\_\_ Process from which tlist was launched

TLIST.EXE (174)—— Process running tlist producing this output

The next sections explain the key system processes shown in this output.

## Idle Process

Despite the name shown, the first process listed in the preceding sample tlist /t output (process ID 0) is actually the System Idle process. As explained in Chapter 4, processes are identified by their image name. However, this process (as well as process ID 2, named System) is not running real user-mode images. Hence, the names shown by the various system display utilities are hard-coded text values that differ from utility to utility. Although most utilities call process ID 2 System, not all do. Table 2-5 lists several of the names given to the Idle process. (The Idle process is explained in detail in Chapter 4.)

Table 2-5 Names for Process ID 0 in Various Utilities

| Utility | Name for Process ID 0 |
| --- | --- |
| Task Manager | System Idle process |
| Process Viewer (PVIEWER.EXE) | Idle process |
| Process Status (PSTAT.EXE) | Idle process |
| Process Exploder (PVIEW.EXE) | System process |
| Task List (TLIST.EXE) | System process |
| Quick Slice (QSLICE.EXE) | System process |

Now let's look at system threads and the purpose of each of the system processes that are running real images.

## System Process and System Threads

The System process (always process ID 2) is the home for a special kind of thread that runs only in kernel mode: a system thread. System threads have all the attributes and contexts of regular user-mode threads (such as a hardware context, priority, and so on) but are different in that they run only in kernel-mode executing code loaded in system space, whether that be in NTOS-KRNL.EXE or in any other loaded device driver. In addition, system threads don't have a user process address space and hence must allocate any dynamic storage from operating system memory heaps, such as paged or nonpaged pool.

System threads are created by the PsCreateSystemThread function (documented in the DDK), which can be called only from kernel mode. Windows NT as well as various device drivers create system threads during system initialization to perform operations that require thread context, such as issuing and waiting for I/Os or other objects or polling a device.

![](images/page_97_image_1.webp)

## EXPERIMENT: Examining the System Process

You can see that the threads inside the System process must be kernel-mode system threads because the start address for each thread is greater than the start address of system space (which on most Windows NT systems begins at 0x80000000). Also, if you look at the CPU time for these threads, you'll see that those that have any CPU time have run only in kernel mode.

For example, the memory manager uses system threads to implement such functions as writing dirty pages to the page file or mapped files, swapping processes in and out of memory, and so forth. The kernel creates a system thread called the balance set manager that wakes up once per second to check and possibly initiate various scheduling and memory management-related events. The cache manager also uses system threads to implement both read-ahead and write-behind I/Os. The file server device driver (SRV.SYS) uses system threads to respond to network I/O requests for file data. Even the floppy driver has a system thread to poll the floppy device. Further information on specific system threads is included in the chapters in which the component is described.

When you're troubleshooting or going through a system analysis, it's useful to be able to map the execution of individual system threads back to the driver or even to the subroutine that contains the code. For example, on a heavily loaded file server, the System process will likely be consuming considerable CPU time. But the knowledge that when the System process is running "some system thread" is running isn't enough to determine which device driver or operating system component is running.

So if the System process is running, look at the execution of the threads within that process (for example, with Performance Monitor). Once you find the thread (or threads) that is running, get the start address of the thread (for example, with Process Viewer, Pstat, or Tlist utility). Then, using the system memory map displayed at the end of the output from the Pstat utility, you can determine which system component contains the system thread that is running. The detailed steps in the following experiment describe exactly how you can map a system thread to a device driver.

![](images/page_98_image_1.webp)

## EXPERIMENT: Mapping a System Thread to a Device Driver

In this experiment, we'll find the Raw Mouse Input thread, a system thread in the Win32 subsystem that determines which threads should be notified of mouse movements and events. To cause this system thread to run, simply move the mouse back and forth rapidly while monitoring process CPU time (using Task Manager, Performance Monitor, or the Windows NT Resource Kit Qslice utility), and notice that the System process runs for a short period. As mentioned earlier, however, this indicates that some system thread is running but not the specific driver that the system thread resides in. The following steps show how to go down to the thread granularity to find out which driver contains the thread that is running.

1. Run Performance Monitor, click Add Counter (or type Ctrl-I), select the thread object, and then select the % Processor Time counter (or % Privileged Time—the value would be identical).

2. Go to the Instance box, and select all the threads in the System process. Do this by scrolling down in the Instance box to the process named System, selecting the first thread (thread 0), and while holding the mouse down, scroll down until the process name changes. You should see something like this:

![](images/page_98_image_6.webp)

(continued)

## EXPERIMENT: Mapping a System Thread to a Device Driver continued

3. Click Add, and then move the mouse rapidly back and forth until you see one or two of the system threads running in Performance Monitor's display.

4. Type Ctrl-H to turn on highlighting mode. (This highlights the currently selected counter in white.)

5. Scroll through the counters to identify a thread that was running when you moved the mouse.

6. Notice the relative thread number in the instance column on the bottom of Performance Monitor's graph window.

7. Now run Process Viewer (PVIEWER.EXE in the Windows NT Resource Kit or PVIEW.EXE in the Platform SDK or in Visual C++), and select the System process (process ID 2).

8. Scroll through the list of threads until you find the thread with the same relative thread number you obtained in step 5. Select this thread by clicking on it with the mouse, as shown here:

![](images/page_99_image_8.webp)

9. Notice that the start address for thread 19 is 0xa00acefe.

10. Run Pstat, and find the driver that has the start and end address containing the start address of the thread in question. In the following partial output, notice that WIN32K.SYS starts at 0xa0000000 and continues for 1,162,624 bytes (0x11bd80).

| ModuleName | Load Addr | Code | Data | Paged |  |  | LinkDate |  |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ntoskrnl.exe | 80100000 | 282816 | 42112 | 435392 | Sat | May 10 | 21:11:27 | 1997 |
| hal.dll | 80001000 | 24992 | 4224 | 9920 | Mon | Mar 10 | 13:40:06 | 1997 |
| atapi.sys | 80012000 | 20736 | 1088 | 0 | Thu | Apr 10 | 12:06:59 | 1997 |
| : |  |  |  |  |  |  |  |  |
| win32k.sys | a0000000 | 1162624 | 40064 | 0 | Fri | Apr 25 | 18:17:32 | 1997 |

Therefore, the ending address would be 0xa011bd80, and the thread in question clearly falls within this range.

If the address falls within NTOSKRNL.EXE, you can determine the name of the specific subroutine by looking it up in the list of global symbols contained in the associated symbol table file NTOSKRNL.DBG. The easiest way to generate the list of global symbols in NTOSKRNL is to start the kernel debugger (either by connecting to a live system or by opening a crash dump file) and typing the $x^{*}$ command in the kernel debugger with just NTOSKRNL.DBG loaded. Before typing $x^{*}$, use the !logopen command to create a log file of your kernel-debugging session. That way, you can save the output in a file and then search for the addresses in question. You can also use the Visual C++ Dumpbin utility (type dumpbin /symbols ntoskrnl.dbg), but you then have to search for the address minus the base address of NTOSKRNL, since only the offsets are listed.

## Session Manager (SMSS)

The session manager (SMSS.EXE) is the first user-mode process created in the system. A kernel-mode system thread running the routine ExInitializeSystem creates the actual SMSS process. Besides performing a number of key system initialization steps, the session manager acts as a switch and monitor between applications and debuggers.

Much of the configuration information in the registry that drives the initialization steps of SMSS can be found under \System...\Control\Session Manager. You'll find it interesting to examine the kinds of data stored there. (For a description of the keys and values, see the Registry Entries help file, REGENTRY.HLP, in the Windows NT Resource Kit.)

The following is a list of the initialization steps performed by the main thread of SMSS:

1. Creates an LPC port object (\SmApiPort) and two threads to wait for client requests (such as to load a new subsystem or create a session).

2. Creates system environment variables.

3. Defines the symbolic links for MS-DOS device names (such as COM1 and LPT1).

4. Creates additional paging files.

5. Opens known DLLs (so that the pages can be reused even if no user processes are active).

6. Loads the kernel-mode part of the Win32 subsystem (WIN32K.SYS).

7. Starts the subsystem processes. (As noted earlier, the POSIX and OS/2 subsystems are defined to start on demand.)

8. Starts the logon process (WINLOGON).

9. Creates LPC ports for debug event messages (DbgSsApiPort and DbgUiApiPort) and threads to listen on those ports.

After performing these initialization steps, the main thread in SMSS waits forever on the process handles to CSRSS and WINLOGON. If either of these processes terminates unexpectedly, SMSS crashes the system, since Windows NT relies on their existence.

Of course, the other threads inside SMSS are responding to messages sent to the LPC ports listed above, such as requests to load subsystems, new subsystems starting up, and debug events.

## Logon (WINLOGON)

The Windows NT logon process, WINLOGON, handles interactive user logons and logoffs. WINLOGON is notified of a user logon request when the secure attention sequence (SAS) keystroke combination is entered. The default SAS on Windows NT is the combination Ctrl-Alt-Delete. The reason for the SAS is to protect users from password-capture programs that simulate the logon process. Once the username and password have been captured, they are sent to the local security authentication server process (described in the next section) to be validated. If they match, a process named USERINIT.EXE is created. This process then looks in the registry and creates the system-defined shell (by default, EXPLORER.EXE). Then USERINIT exits. This is the reason EXPLORER is shown with no parent—its parent has died, and as explained earlier, Tlist left-justifies processes whose parent is not running. (In reality, EXPLORER is the grandchild of WINLOGON.)

The identification and authentication aspects of the logon process are implemented in a replaceable DLL named GINA (Graphical Identification and Authentication). The standard Windows NT GINA DLL, MSGINA.DLL, implements the default Windows NT logon interface. However, developers can provide their own GINA DLL to implement other identification and authentication mechanisms in place of the standard Windows NT username/password method. In addition, WINLOGON can load additional network provider DLLs that need to perform secondary authentication. This capability allows multiple network providers to gather identification and authentication information all at one time during normal logon.

WINLOGON is active not only during user logon and logoff but also whenever it intercepts the SAS from the keyboard. For example, when you press Ctrl-Alt-Delete while logged in, the Windows NT Security dialog box comes up, providing the options to log off, start the Task Manager, lock the workstation, shut down the system, and so forth. WINLOGON is the process that handles this interaction.

## Local Security Authentication Server (LSASS)

The local security authentication server process receives authentication requests from WINLOGON and calls the appropriate authentication package (implemented as a DLL) to perform the actual verification, such as checking whether a password matches what is stored in the SAM (the part of the registry that contains the definition of the users and groups).

Upon a successful authentication, LSASS generates an access token object that contains the user's security profile. WINLOGON then uses this access token to create the initial shell process. Processes launched from the shell then by default inherit this access token.

For more details about security authentication and authentication packages, check out the DDK help file LSAAUTH.HLP.

## Service Controller (SERVICES)

Recall from earlier in the chapter that “services” on Windows NT can refer either to a server process or to a device driver. This section deals with services that are user-mode processes. Services are like UNIX “daemon processes” or VMS “detached processes” in that they can be configured to start automatically at system boot time without requiring an interactive logon. They can also be started manually (such as by the Control Panel Services applet or by calling the Win32 StartService function).

Service programs are really just Win32 images that call special Win32 functions to interact with the service controller, such as registering their successful startup, responding to status requests, or pausing or shutting down the service. For information on building services, see the technical articles as well as the sample code in MSDN Library.

A number of Windows NT components are implemented as services, such as the spooler, event log, support for RPCs, and various other networking components. You can list the installed services by running Control Panel and clicking the Services icon or by using the Windows NT Resource Kit Netsvc utility. Services are defined in the registry under HKLM\System\CurrentControlSet\Services. The Resource Kit registry Entries help file (REGENTRY.HLP) documents the subkeys and values for services.

Services are started and stopped by the service controller, a special system process running the image SERVICES.EXE that is responsible for starting, stopping, and interacting with service processes. As mentioned earlier, using the tlist /t command makes it easy to see which of the processes are service processes. As shown in the following code, the processes underneath SERVICES.EXE are service processes:

WINLOGON.EXE (34) ——— Logon process

SERVICES.EXE (40) — Service controller

SP00LSS.EXE (65) — Spooler service

RPCSS.EXE (80) —— RPC services

NETDDE.EXE (194)—— Network DDE service

Keep in mind that services have three names: the process name you see running on the system, the internal name in the registry, and the display name shown in Control Panel and in other utilities. (Not all services have a display name—if a service doesn’t have a display name, the internal name is shown.) So, to map a service process you see running back to the actual service that is started, search the registry for the image name and you’ll find the service that is defined to run that image.

There isn't always one-to-one mapping between service process and running services, however, because some services share a process with other services. In the registry, the type code indicates whether the service runs in its own process or shares a process with other services in the image. But at least you can get some idea of the services that might be running inside that process.

## Conclusion

In this chapter, we've taken a broad look at the overall system architecture of Windows NT. We've examined the key components of Windows NT and seen how they interrelate. In the next chapter, we'll look in more detail at the core system mechanisms that these components are built on, such as the object manager and various synchronization objects.