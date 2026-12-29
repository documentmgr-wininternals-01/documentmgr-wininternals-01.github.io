# Concepts and Tools

In this chapter, I'll introduce the key Microsoft Windows NT concepts and terms I'll be using throughout the book, such as the Microsoft Win32 API, processes, threads, virtual memory, kernel mode and user mode, objects, handles, security, and the registry. I'll also introduce the tools that you can use to explore Windows NT internals, such as Performance Monitor, the kernel debugger, and the various tools in the Windows NT Resource Kit and the Platform Software Development Kit (SDK). In addition, I'll explain how you can use the Windows NT Device Driver Kit (DDK) as a resource for finding further information on Windows NT internals.

Be sure that you understand everything in this chapter—the remainder of the book is written assuming that you do.

## Foundation Concepts and Terms

In the course of this book, I'll be referring to some structures and concepts that might be unfamiliar to some readers. In this section, I'll define the terms I'll be using throughout the book. You should become familiar with them before proceeding to subsequent chapters.

## Win32 API

The Win32 application programming interface (API) is the primary programming interface to the Microsoft Windows operating system family, including Windows NT, Microsoft Windows 9x (including both Windows 95 and Windows 98), and Microsoft Windows CE. Although this book does not describe the Win32 API, it explains the internal behavior and implementation of key Win32 API functions. For a comprehensive guide to programming the Win32 API, see Jeffrey Richter's book Advanced Windows (third edition, Microsoft Press, 1997).

Each operating system implements a different subset of Win32. For the most part, Windows NT is a superset of all Win32 implementations. (A few functions that exist in Windows 95 are not in Windows NT 4.0, but these will be added in Windows NT 5.0.) The specifics of which services are implemented on which platforms are included in the reference documentation for the Win32 API (available for free online at www.microsoft.com/msdn or on the MSDN Library CD-ROMs). This information is also detailed in the file \mssql\lib\win32api.csv (a comma-delimited text file) installed as part of the Platform SDK that comes with MSDN Professional.

NOTE MSDN stands for Microsoft Developer Network, Microsoft's support program for developers. MSDN offers four CD-ROM subscription programs: MSDN Library, Professional, Enterprise, and Universal. The content of MSDN Library is also available online at the MSDN Web site. For more information, see www.microsoft.com/msdn.

What used to be a separate entity called the Win32 SDK has been incorporated into the Platform SDK. The Platform SDK includes the functions that were formerly grouped separately as Win32, Microsoft BackOffice, and Microsoft ActiveX. The Platform SDK header files, libraries, and documentation are part of MSDN Professional. (The reference documentation is on MSDN Library or online as noted earlier.)

For the purposes of this book, the Win32 API refers to the core set of functions that cover areas such as processes, threads, memory management, I/O, windowing, and graphics. The internals of the other major categories in the Platform SDK, such as transactions, database, messaging, multimedia, and networking services, are not covered in this book.

NOTE Although less interesting today, a small subset of Win32 (called Win32s) is available for Windows 3.1, thus allowing some 32-bit Windows applications to run unchanged on Windows 3.1. Also, as part of the cross-platform support for the Microsoft Foundation Classes (MFC), object linking and embedding (OLE), and Component Object Model (COM), a subset of Win32 has been implemented on UNIX and OpenVMS. For more information on cross-platform support, see www.mainsoft.com or www.bristol.com.

Although Windows NT was designed to support multiple programming interfaces, Win32 is the primary, or preferred, interface to the operating system. Win32 has this position because, of the three environment subsystems (Win32, POSIX, and OS/2), it provides the greatest access to the underlying Windows NT system services. As explained in Chapter 2, application programs on Windows NT don't call native Windows NT system services directly—rather, they must go through one of the provided environment subsystem libraries.

Interestingly, Win32 wasn't slated to be the original programming interface to Windows NT. Because the Windows NT project started as a replacement for OS/2 version 2, the primary programming interface was the 32-bit OS/2 Presentation Manager API. A year into the project, however, Microsoft Windows 3.0 hit the market and took off. As a result, Microsoft changed direction and made Windows NT the future replacement for the Windows family of products as opposed to the replacement for OS/2. It was at this juncture that the need to specify the Win32 API arose—prior to this point, the Windows API existed only as a 16-bit interface.

Although the Win32 API would introduce many new functions that had not been available on Windows 3.1, Microsoft decided to make the new API compatible with the 16-bit Windows API in function names, semantics, and use of data types whenever possible to ease the burden of porting existing 16-bit Windows applications to Windows NT. So those of you who are looking at the Win32 API for the first time and wondering why many function names and interfaces seem inconsistent should keep in mind that the reason for the inconsistency is to ensure that the Win32 API is compatible with the old 16-bit Windows API.

## Services, Functions, and Routines

Several terms in the Windows NT user and programming documentation have different meanings in different contexts. For example, the word service can refer to a callable routine in the operating system, a device driver, or a server process. The following list describes what certain terms mean in this book:

■ Win32 API functions Documented, callable subroutines in the Win32 API. Examples include CreateProcess, CreateFile, GetMessage, and so on.

## ■ Windows NT system services (or executive system services)

Undocumented functions callable from user mode. For example, NtCreateProcess is the internal system service the Win32 CreateProcess function calls to create a new process.

Windows NT internal routines Subroutines inside the Windows NT executive, kernel, or hardware abstraction layer (HAL) callable only from kernel mode (such as from device drivers or other Windows NT operating system components). For example, ExAllocatePool is the routine device drivers call to allocate memory from the Windows NT system heaps.

Windows NT services Processes started by the Windows NT service control manager. (Although the registry defines Windows NT device drivers as “services,” I don’t refer to them as such in this book.) For example, the Schedule service is a user-mode process that supports the at command (which is equivalent to the UNIX command cron).

\- DLL (dynamic-link library) A set of callable subroutines linked as a binary image that can be dynamically loaded by applications that use them. Examples include MSVCRT.DLL (the Microsoft Visual C++ run-time library) and KERNEL32.DLL (one of the Win32 API subsystem libraries).

## Processes and Threads

Although programs and processes appear similar on the surface, they are fundamentally different. A program is a static sequence of instructions, whereas a process is a set of resources reserved for the thread(s) that execute the program. At the highest level of abstraction, a Windows NT process comprises the following:

An executable program, which defines initial code and data

A private virtual address space, which is a set of virtual memory addresses that the process can use

System resources, such as semaphores, communication ports, and files, that the operating system allocates to the process when threads open them during the program's execution

A unique identifier called a process ID (internally called a client ID)

\- At least one thread of execution

A thread is the entity within a process that Windows NT schedules for execution. Without it, the process's program can't run. A thread includes the following essential components:

The contents of a set of volatile registers representing the state of the processor

■ Two stacks, one for the thread to use while executing in kernel mode and one for executing in user mode

A private storage area for use by subsystems, run-time libraries, and DLLs

A unique identifier called a thread ID (also internally called a client ID—process IDs and thread IDs are generated out of the same namespace, so they never overlap)

The volatile registers, the stacks, and the private storage area are called the thread's context. Because this information is different for each machine architecture that Windows NT runs on, this structure, by necessity, is architecture-specific. In fact, the CONTEXT structure returned by the Win32 GetThreadContext function is the only public data structure in the Win32 API that is machine-dependent.

Although threads have their own execution context, every thread within a process shares the process's virtual address space (in addition to the rest of the resources belonging to the process), meaning that all the threads in a process can write to and read from each other's memory. Threads can't reference the address space of another process, however, unless the other process makes available part of its private address space as a shared memory section (called a file mapping object in the Win32 API).

## NOTE Windows NT 5.0 introduces a job object. A job is a collection of processes that share a set of quotas, limits, and/or security restrictions. For more information on this new object, see Chapter 10.

Because in writing about multithreaded processes it's often easier to state "a process executes" rather than "a thread within a process executes," in this text I'll occasionally refer to a process as requesting memory or generating an exception. You should understand, however, that in Windows NT, the actual agent of execution is always a thread within the process.

In addition to a private address space and one or more threads, each process has a security identification and a list of open handles to objects such as files, shared memory sections, or one of the synchronization objects such as mutexes, events, or semaphores, as illustrated in Figure 1-1.

The process access token contains the security identification and credentials for the process. By default, threads don't have their own access token, but they can obtain one, thus allowing individual threads to impersonate remote clients without affecting other threads in the process. (See Chapter 6 for more details on process and thread security.)

![](images/page_31_image_1.webp)

## Figure 1-1 A process and its resources

The virtual address space descriptors (VADs) keep track of the virtual addresses the process is using. The process can't read or alter these structures directly; the virtual memory manager creates and modifies them indirectly as the program allocates memory. These data structures are described in more depth in Chapter 5.

You'll find out much more about the internal structure of processes and threads, the mechanics of process and thread creation, and the thread scheduling algorithms in Chapter 4, which is devoted to these topics.

## Virtual Memory

Windows NT implements a virtual memory system based on a flat (linear) 32-bit address space. Thirty-two bits of address space translates into 4 GB of virtual memory. On most systems, Windows NT gives half of this address space (2 GB) to processes for their unique private storage and uses the other half for its own protected operating system memory utilization. However, Windows NT Server, Enterprise Edition, has a boot-time option on x86 systems (the /3GB qualifier in boot.ini) that gives processes a 3-GB private address space (leaving 1 GB for the operating system). This option (the base support was added in Windows NT 4.0 Service Pack 3) allows applications such as database servers to keep larger portions of a database in the process address space, thus reducing the need to map subset views of the database. Figure 1-2 shows the two virtual address space layouts supported by Windows NT.

![](images/page_32_image_1.webp)

Figure 1-2

Address space layouts supported by Windows NT

Recall that a process's virtual address space is the set of addresses available for the process's threads to use. Virtual memory provides a logical view of memory that might not correspond to its physical layout. At run time, the memory manager, with assistance from hardware, translates, or maps, the virtual addresses into physical addresses, where the data is actually stored. By controlling the protection and mapping, the operating system can ensure that individual processes don't bump into one another or overwrite operating system data. Figure 1-3 on the following page illustrates three virtually contiguous pages mapped to three discontinuous pages in physical memory.

Because most systems have much less physical memory than the total virtual memory provided to the running processes (2 GB or 3 GB for each process), when physical memory becomes full, the memory manager transfers, or pages, some of the memory contents to disk. Paging data to disk frees physical memory so that it can be used for other processes or for the operating system itself. When a thread accesses a virtual address that has been paged to disk, the virtual memory manager loads the information back into memory from disk.

Details of the implementation of the memory manager, including how address translation works and how Windows NT manages physical memory, are described in detail in Chapter 5.

![](images/page_33_image_1.webp)

Figure 1-3

Mapping virtual memory to physical memory

## Kernel Mode vs. User Mode

To protect user applications from accessing and/or modifying critical operating system data, Windows NT uses two processor access modes (even if the processor on which Windows NT is running supports more than two): user mode and kernel mode. User application code runs in user mode, whereas operating system code (such as system services and device drivers) runs in kernel mode. Kernel mode refers to a mode of execution in a processor that grants access to all system memory and all CPU instructions. By providing the operating system software with a higher privilege level than application software has, the processor provides a necessary foundation for operating system designers to ensure that a misbehaving application can't disrupt the stability of the system as a whole.

NOTE The architecture of the x86 processor defines four privilege levels, or rings, to protect system code and data from being overwritten either inadvertently or maliciously by code of lesser privilege. Windows NT uses privilege level 0 (or ring 0) for kernel mode and privilege level 3 (or ring 3) for user mode. The reason Windows NT uses only two levels is to maintain source code portability across the RISC-based architectures supported by Windows NT, since all mainstream RISC-based processors have only two privilege levels.

For example, although each Win32 process has its own private memory space, the operating system shares a single virtual address space. Each page in virtual memory is tagged as to what access mode the processor must be in to read and/or write the page. Pages in system space (the upper half of the 4-GB virtual address space, from x80000000 through xFFFFFFF) can be accessed only from kernel mode, whereas all pages in the user address space (the lower half, addresses x00000000 through x7FFFFFFF) are accessible from user mode. Read-only pages (such as those that contain executable code) are not writable from any mode.

Windows NT doesn't provide any protection for components running in kernel mode. In other words, once in kernel mode, system code has complete access to system space memory and can bypass Windows NT security to access objects. Because the bulk of the Windows NT operating system code runs in kernel mode, it is vital that it be carefully designed and tested to ensure that it doesn't violate system security. This lack of protection also emphasizes the need to take care when loading a third-party device driver since once in kernel mode, the software has complete access to all operating system data.

As you'll see in Chapter 2, user applications switch from user mode to kernel mode when they make a system service call. For example, a Win32 ReadFile function eventually needs to call the internal Windows NT executive routine that actually handles reading data from a file. That routine, because it accesses internal system data structures, must run in kernel mode. The transition from user mode to kernel mode is accomplished by the use of a special instruction that causes the processor to change into kernel mode. The operating system traps this instruction, notices that a system service is being requested, validates the arguments the thread passed to the system function, and then executes the service. Before returning control to the user thread, the processor mode is switched back to user mode. In this way, the operating system protects itself and its data from perusal and modification by user processes.

NOTE A transition from user mode to kernel mode (and back) does not affect thread scheduling in itself—a mode transition is not a context switch. Further details on system service dispatching are included in Chapter 3.

Thus, it's normal that a user thread spends part of its time executing in user mode and part in kernel mode. In fact, because the bulk of the graphics and windowing system also runs in kernel mode, graphics-intensive applications will spend more of their time in kernel mode than in user mode. An easy way to test this is to run a graphics-intensive application such as Microsoft Paint or Microsoft Pinball and watch the time split between user mode and kernel mode using one of the performance counters listed in Table 1-1 on the next page.

Table 1-1 Mode-Related Performance Counters

| Object: Counter | Function |
| --- | --- |
| System: % Total Privileged Time | Percentage of time that the entire system has run in kernel mode during a specified interval |
| System: % Total User Time | Percentage of time that the entire system has run in user mode during a specified interval |
| Processor: % Privileged Time | Percentage of time that an individual CPU has run in kernel mode during a specified interval |
| Processor: % User Time | Percentage of time that an individual CPU has run in user mode during a specified interval |
| Process: % Privileged Time | Percentage of time that the threads in a process have run in kernel mode during a specified interval |
| Process: % User Time | Percentage of time that the threads in a process have run in user mode during a specified interval |
| Thread: % Privileged Time | Percentage of time that a thread has run in kernel mode during a specified interval |
| Thread: % User Time | Percentage of time that a thread has run in user mode during a specified interval |

![](images/page_35_image_3.webp)

## EXPERIMENT: Kernel Mode vs. User Mode

You can use Performance Monitor to see how much time your system spends executing in kernel mode versus in user mode. Add the system counters % Total User Time and % Total Privileged Time to a new chart, and then move the mouse rapidly back and forth. You should notice the % Total Privileged Time line spiking, reflecting both the mouse interrupts and the graphics updating required by PerfMon itself. (See Figure 1-4.)

To see how Performance Monitor uses kernel time and user time, rerun the experiment with the addition of the process counters % User Time and % Privileged Time for every process in the system:

1. Select the Process object.

2. Select all processes in the Instance box (except the \_Total process).

3. Click Add, and then click Done.

4. Move the mouse rapidly back and forth.

![](images/page_36_image_1.webp)

Figure 1-4

## Performance Monitor showing time split between kernel mode and user mode

5. Type Ctrl-H to turn on highlighting mode. This highlights the currently selected counter in white.

6. Scroll through the counters to identify the processes that were running when you moved the mouse, and note whether they were running in user mode or kernel mode.

You should see Performance Monitor's kernel-mode and user-mode time go up when you move the mouse, since it is executing application code in user mode and calling Win32 functions that run in kernel mode. You'll also notice a process named System running in kernel mode. This process is the home for kernel-mode system threads—parts of the operating system or device drivers that are running as independent threads. (See Chapter 3 for more information about these threads.) What you're seeing is the Win32 subsystem's Raw Input Thread handling the mouse input. Finally, the process named Idle that you see spending nearly 100 percent of its time in kernel mode is not really a process—it's a fake process to account for idle CPU cycles. As you can observe from the mode in which the Idle process runs, when Windows NT has nothing to do, it does it in kernel mode.

## Objects and Handles

In the Windows NT executive, an object is a single, run-time instance of a statically defined object type. An object type (sometimes called an object class) comprises a system-defined data type, services that operate on instances of the data type, and a set of object attributes. If you write Win32 applications, you encounter process, thread, file, and event objects, to name just a few examples. These objects are based on lower-level objects that are created and managed by the Windows NT executive. In Windows NT, a process is an instance of the process object type, a file is an instance of the file object type, and so on.

An object attribute is a field of data in an object that partially defines the object's state. An object of type stack, for example, would have a stack pointer as one of its most important attributes. Object services, the means for manipulating objects, usually read or change the object attributes. For example, the push service for a stack object would change the value of the stack pointer.

NOTE Although there is a parameter named ObjectAttributes that a caller supplies when creating an object using either the Win32 API or native object services, that parameter should not be confused with the more general meaning of the term as used in this book.

The most fundamental difference between an object and an ordinary data structure is that the internal structure of an object is hidden from view. You must call an object service to get data out of an object or to put data into it. You can't directly read or change data inside an object. This difference separates the underlying implementation of the object from code that merely uses it, a technique that allows object implementations to be changed easily over time.

Objects provide a centralized means for accomplishing three important operating system tasks:

■ Providing human-readable names for system resources

■ Sharing resources and data among processes

■ Protecting resources from unauthorized access

Not all data structures in the Windows NT executive are objects. Only data that needs to be shared, protected, named, or made visible to user-mode programs (via system services) is placed in objects. Structures used by only one component of the executive to implement internal functions, for example, are not objects. Objects and handles (references to an open instance of an object) are discussed in more detail in Chapter 3.

## Security

Windows NT supports C2-level security as defined by the U.S. Department of Defense Trusted Computer System Evaluation Criteria (DoD 5200.28–STD, December 1985). This standard includes discretionary (need-to-know) protection for all shareable system objects (such as files, directories, processes, threads, and so forth), security auditing (for accountability of subjects and the actions they initiate), password authentication at logon, and the prevention of one user from accessing uninitialized resources that were deallocated by another user (such as free memory or disk space).

Windows NT 3.51 was formally evaluated at the C2 level and is on the U.S. government Evaluated Products List. (Windows NT 4.0 is still in the evaluation process.) Also, Windows NT has met the European organization ITSEC (IT Security Evaluation Criteria) at the FC2/E3 (functional level C2 and assurance level E3, something normally associated only with B-level systems) security level. Achieving a government-approved security rating allows an operating system to compete in that arena. Of course, many of these required capabilities are advantageous features for any multiuser system.

Windows NT has two forms of access control over objects. The first form—discretionary access control—is the protection mechanism that most people think of when they think of protection under Windows NT. It's the method by which owners of objects (such as files or printers) grant or deny access to others.

Privileged access control is necessary for those times when discretionary control isn't enough. It's a method of ensuring that someone can get to protected objects if the owner isn't available. For example, if the owner of an important file grants read-only access to a select group of people on Friday and then ends up in the hospital from a car crash on Saturday, on Monday you're going to need access to that protected object, just in case you need to change the access privileges. In that case, under Windows NT, you (as an administrator) can take ownership of the file so that you can manage its rights as necessary.

Security pervades the interface of the Win32 API. Its security features are user-mode extensions to the security capabilities originally designed into the Windows NT executive's object architecture. The Win32 subsystem implements object-based security in the same way the Windows NT executive does; the Win32 subsystem protects shared Windows objects from unauthorized access by placing Windows NT security descriptors on them. As in the Windows NT executive, the first time an application tries to access a shared object, the Win32 subsystem verifies the application's right to do so. If the security check succeeds, the Win32 subsystem allows the application to proceed.

![](images/page_39_image_1.webp)

## EXPERIMENT: C2 Compliance

C2CONFIG, a tool in the Windows NT Resource Kit, can help you determine how secure your system is and what elements are lacking for full security. Keep in mind that some security measures reduce the usefulness of Windows NT. For example, while I can live without the POSIX subsystem (whose existence is a security violation, since only the Win32 subsystem is permitted), removing networking capability seems a little harsh for a network operating system. Figure 1-5 shows the C2CONFIG utility in action.

![](images/page_39_image_4.webp)

Figure 1-5

The C2CONFIG utility from the Windows NT Resource Kit

Closed red padlocks indicate that the security feature is C2-compliant. As you can see in Figure 1-5, the system on which this snapshot was taken fails miserably. But also notice that not all security measures on this list are required for compliance.

The Win32 subsystem implements object security on a number of shared objects, some of which were built on top of native Windows NT objects. The Win32 objects include desktop objects, window objects, menu objects, and—as in the Windows NT executive—files, processes, threads, and several synchronization objects. Security internals will be discussed in more detail in Chapter 6.

## Registry

If you've worked at all with Windows 95 or Windows NT, you've probably heard about or looked at the registry. You can't talk much about Windows NT internals without referring to the registry, because it contains the information required to boot and configure the system, systemwide software settings that control the operation of Windows NT, the security database, and per-user profile settings.

In addition, the registry is a window into in-memory volatile data, such as the current hardware state of the system (what devices are loaded, the resources they are using, and so on) as well as the Windows NT performance counters. The performance counters, which aren't actually "in the registry," are accessed through the registry functions. (See the Win32 API documentation for more information about accessing performance counter information.)

Although many Windows NT users and administrators will never need to look directly into the registry (since you can view or change most of the configuration settings with standard administrative utilities), it is still a useful source of Windows NT internals information because it contains the bulk of the information needed to boot, configure, and operate the system. You'll find references to individual registry keys throughout this book as they pertain to the component being described. Since most registry keys referred to in this book are under HKEY\_LOCAL\_MACHINE, the abbreviations shown in Table 1-2 are used throughout the book.

Table 1-2 Registry Abbreviations

| Registry Path | Abbreviation |
| --- | --- |
| HKEY_LOCAL_MACHINE\\System\\CurrentControlSet\\Control | \\System...\\Control |
| HKEY_LOCAL_MACHINE\\System\\CurrentControlSet\\Services | \\System...\\Services |
| HKEY_LOCAL_MACHINE\\Software | \\Software |

For further information on the registry and its structure, see the Windows NT Server Concepts and Planning manual as well as the Windows NT Workstation Resource Guide. Also, the Windows NT Resource Kit has a help file named regentry.hlp that describes most of the individual registry keys and values. This file is the best place to go if you find a registry key and aren't sure what it is.

## Networking

The increasing availability of personal computers in the 1980s irrevocably altered the nature of computing. Whereas once a single, large mainframe computer might serve an entire company, smaller and cheaper microcomputers proliferated and are now standard issue for rank-and-file employees. Enhanced networking capabilities allow the smaller computers to communicate with one another, often sharing hardware resources such as disk space or processing power (in the form of file servers, print servers, or application servers). To accommodate this change, the Windows NT system has networking capabilities built directly into the operating system and provides the means for applications to distribute their work across multiple computer systems.

Windows NT also interoperates well with other operating systems, even non-Microsoft ones. Thus, Windows NT is capable of communicating with Macintosh, UNIX, OpenVMS, NetWare, OS/2, and OS/400 as well as Windows 95, Windows 3.1, and MS-DOS. It supports the following network transport protocols. (The first three protocols come with both Windows NT Workstation and Windows NT Server—the latter two only with Windows NT Server.)

■ NetBEUI (local Microsoft networks, not routable unless tunneled in TCP/IP)

■ TCP/IP (fully routable, used on the Internet)

■ IPX/SPX (NetWare, or high-speed routing)

■ DLC (mainframes and printers connected directly to the network)

■ AppleTalk (Macintosh networks)

Windows NT 5.0 NOTE Windows NT 5.0 will contain significant networking enhancements, most notably a distributed global directory service named the Active Directory. Besides storing objects such as computers, users, groups, and printers, the Active Directory is programmatically extensible. For a brief description of this and other extensions to Windows NT networking, see Chapter 10.

As mentioned in the Introduction to this book, networking isn't covered in this edition of Inside Windows NT. This topic should be treated some day in detail in a separate Windows NT networking internals book.

## Unicode

Windows NT differs from most other operating systems in that most internal text strings are stored and processed as 16-bit-wide Unicode strings. Unicode is an international character set standard that defines unique 16-bit values for most of the world's known character sets. (For more information about Unicode, see www.unicode.org as well as the programming documentation in the MSDN Library.)

Because most existing applications deal with 8-bit (single-byte) strings, Win32 functions that accept string parameters have two entry points: a Unicode (wide) and an ANSI (narrow) version. If you call the narrow version, input string parameters are converted to Unicode before being processed by the system and output parameters are converted from Unicode to ANSI before being returned to the application. Thus, if you have an older service or piece of code that you need to run on Windows NT but this code is written in 8-bit text strings, Windows NT will convert the 8-bit strings into Unicode for its own use. However, Windows NT never converts the data inside files—it's up to the application to decide whether to store data as Unicode or as ANSI.

## Windows NT 5.0

NOTE Windows NT 5.0 reaps the fruits of years of groundwork laid by basing all text processing on Unicode. This version will have a single worldwide binary for the operating system (instead of the separate language versions that currently exist) that allows for the separation of the language of the user, application, and input method. Applications can also take advantage of new Win32 functions that allow single worldwide application binaries that can support multiple languages. For more information on the use of Unicode under Windows NT 5.0, see Chapter 10.

## Tools for Digging into Windows NT Internals

Although much of the information in this book is based on the Windows NT source code, you don't have to take everything on faith. Many details about the internals of Windows NT can be learned, exposed, and demonstrated using existing tools that come with Windows NT, the Windows NT Resource Kit, the Platform SDK, and the Windows NT DDK. These packages are briefly described later in this section.

Throughout the book are “Experiment” sidebars that describe steps you can take to examine a particular aspect of Windows NT internal behavior. I encourage you to try out these experiments so that you can see in action many of the internals topics described in this book.

Table 1-3 shows a complete list of all the tools used in this book and where they come from. Although the capabilities of many of these tools overlap quite a bit in terms of the information that they can display, each of them shows at least one unique piece of information not available in any other utility.

In addition, you'll find several utilities at www.ntinternals.com that are also useful for displaying (and even changing) internal Windows NT system information. Because many of these tools rely on undocumented interfaces, however, you run them at your own risk: neither I nor Microsoft Corporation endorse or guarantee these utilities. Also, since many of these utilities involve the installation and execution of kernel-mode device drivers (which require administrator access), you're adding trusted code to the system that can bypass system security, crash the system, or render the system unbootable. That said, many of these utilities are useful for digging into the internals of Windows NT.

Table 1-3 Tools for Viewing Windows NT Internals

| Tool | Image Name | Origin |
| --- | --- | --- |
| Performance Monitor | PERFMON | Windows NT |
| Task Manager | TASKMAN | Windows NT |
| Kernel debugger | I386KD and ALPHAKD | Windows NT CD-ROM\\support\\debug directory |
| Windows debugger (another kernel debugger) | WINDBG | Platform SDK |
| Dependency Walker | DEPENDS | Resource Kit, Platform SDK |
| API Monitor | APIMON | Windows NT CD-ROM\\support\\debug directory or Resource Kit |
| Quick Slice | QSLICE | Resource Kit |
| Process Viewer | PVIEWER (in the Resource Kit) or PVIEW (in the Platform SDK) | Resource Kit or Platform SDK |
| Process Explode | PVIEW | Resource Kit |
| Process Statistics SDK | PSTAT | Resource Kit or Platform |
| Task List | TLIST | Resource Kit |
| Object Viewer | WINOBJ | Platform SDK |
| Global Flags | GFLAGS | Resource Kit* |
| Open Handles | OH | Resource Kit* |
| Process Walker | PWALK | Platform SDK |
| Page Fault Monitor | PFMON | Resource Kit or Platform SDK |

\* Supplement 2 or later.

## Windows NT Resource Kits

The Windows NT Resource Kits are essential packages for power users, administrators, and even developers. Besides including many tools useful for displaying internal system state, they contain a significant amount of “internals” documentation in the Windows NT Workstation Resource Guide. This guide covers such topics as system architecture, registry structure, file system structure, performance monitoring, crash dumps, and how to use the Windows NT kernel debugger. (The title of this guide is not representative of its contents, since most of the material found in the book also applies to Windows NT Server—think of the Windows NT Workstation Resource Guide simply as more advanced Windows NT technical documentation that isn't included in the base product documentation set.)

NOTE Only a small subset of the Windows NT Resource Kit tools have shortcuts in the Start menu folder, because many are command-line-based. To see a complete list of the tools, open the Windows NT Resource Kit Tools help file (rktools.hlp).

There are two editions of the Resource Kits: the Windows NT Workstation Resource Kit and the Windows NT Server Resource Kit. The latter kit is a superset of the former and can be installed on a Windows NT Workstation system. In fact, only the Windows NT Server Resource Kit is shipped to MSDN and TechNet subscribers. (For information on MSDN, go to www.microsoft.com/msdn. For TechNet information, see www.microsoft.com/technet.)

The license for the Windows NT Resource Kit tools permits multiple installations at a single site. Updates to the kits' tools are available on ftp.microsoft.com/bussys/winnt/winnt-public/reskit/nt40.

## Platform SDK and Windows NT DDK

The Platform SDK and Windows NT DDK are part of the MSDN Development Platform. They are available through MSDN Professional, a quarterly CD-ROM subscription.

Items of interest in the Platform SDK from an internals perspective include the Win32 API header files (\mssdk\include) as well as several utilities (pviewer.exe, pwalk.exe, pfmon.exe, winobj.exe). Some of the Platform SDK tools are also shipped as example source code in both the Platform SDK and the MSDN Library.

The Windows NT DDK is an abundant source of internals information. It documents many of the internal system routines and data structures used by device drivers. Besides the design and reference documentation, the actual DDK kit itself contains header files that define key internal data structures and constants as well as interfaces to many internal system routines. (See the \ddk\inc directory—in particular, ntddk.h.) Also, the file \ddk\hlp\lsaauth.hlp describes interfaces related to the security authentication system.

## Key Windows NT Base Tools

Two tools that come with Windows NT bear special mention, since they provide access to the majority of the accessible internal Windows NT system information: Performance Monitor and the kernel debugger.

## Performance Monitor

I'll refer to Performance Monitor, in the Administrative Tools folder, throughout this book—it can provide more information about how your system is operating than can any other single utility. It includes hundreds of counters for various objects. For each major topic described in this book, a table of the relevant Windows NT performance counters is included.

Performance Monitor contains a brief description for each counter. To see the descriptions, click the Explain button while selecting a counter. For information on how to interpret these counters to perform bottleneck detection or capacity planning, see the several chapters on performance monitoring in the Windows NT Workstation Resource Guide, which, as mentioned earlier in the chapter, is part of the Windows NT Resource Kit. These chapters are “must reading” for anyone seriously interested in understanding Windows NT performance.

NOTE All the Windows NT performance counters are accessible programmatically—see the documentation on the Win32 performance counter APIs in the MSDN Library. Also, the complete source code for the Windows NT Performance Monitor utility as well as the sources for other tools that use performance counters (such as PVIEWER) are included as sample code with the Platform SDK and MSDN Library.

## Kernel Debuggers

Microsoft provides two kinds of kernel debuggers: the command-line versions (I386KD.EXE for x86 systems and ALPHAKD for Alpha systems) that ship with Windows NT and a GUI version (WINDBG.EXE) that ships with the Platform SDK. You can use either kernel debugger, although some commands work better in the command-line version (and vice versa). To debug a live system, the Microsoft kernel debuggers require two computers: one to run the kernel debugger and one to be the debugging target. There is also a kernel debugger named SoftICE for Windows NT that doesn't require two machines for live kernel debugging. It is available for purchase from NuMega Corporation. (See www.numega.com for details.) SoftICE runs only on x86 systems.

Although the main purpose of a kernel debugger is for crash dump analysis or device driver debugging, it is also a useful tool for investigating Windows NT internals because it can display internal Windows NT system information not visible through any standard utility. For example, it can dump internal data structures such as thread blocks, process blocks, page tables, I/O, and pool structures. Throughout the book, the relevant kernel debugger commands and output are included as they apply to each topic under discussion.

The command-line kernel debuggers are documented in the Windows NT Workstation Resource Guide in the chapter “Windows NT Debugger.” Additional details aimed at device driver writers are included in the Windows NT DDK (which is also where the GUI version is described). Also, there are several useful Knowledge Base articles on the kernel debugger. Search for “debugref” in the Windows NT Knowledge Base on www.microsoft.com (or look on the TechNet CD-ROM, if you receive it). However, there is no complete list of the full set of kernel debugger extension commands that dump internal Windows NT structures. To get a brief list, type !? from the kernel debugger prompt.

The kernel debugger has two modes of operation:

Open a crash dump file created as a result of a Windows NT system crash. For additional information, see the Knowledge Base article Q148658, "How to Load Windows NT MEMORY.DMP File Using I386KD.EXE." (Knowledge Base articles are available online at www.microsoft.com/support, as well as through TechNet and MSDN.)

\- Connect to a live system and examine the system state (or set breakpoints, if you're debugging system code). This operation requires two computers—a target and a host. The target system can be either local (connecting the computer being debugged to a host running the debugger via a null modem cable) or remote (connecting the target via a modem). The target system must be booted with the /DEBUG qualifier (in the boot selection entry in c:\boot.ini or in firmware settings for RISC systems).

The kernel debuggers and related files are not installed when you install Windows NT. They reside underneath the \support\debug directory of the Windows NT Workstation or Server distribution CD-ROM. As for the main directory tree that contains the Windows NT binaries, there is a subdirectory for each hardware architecture. For example, the \support\debug\i386 directory contains the kernel debugger and tools for the Intel platform. Also, in each directory is a kernel debugger for each hardware architecture so that you can, for example, open an Intel crash dump from an Alpha AXP system or vice versa.

NOTE Even though Windows NT no longer runs on the 386 chip, for historical reasons, the x86 directories on the Windows NT distribution media are still called i386. Thus, the x86 kernel debugger is called i386kd.exe.

In addition to the kernel debugger and related tools, the Windows NT CD-ROM includes the debug symbol table files for all the Windows NT executable images, libraries, and drivers. These are in the \support\debug\&lt;platform&gt;\symbols tree. The file of most interest for this book is ntoskrnl.dbg (or ntkrnlmp.dbg for multiprocessor systems), the symbol table file for the base operating system image (NTOSKRNL.EXE) and the appropriate HAL .dbg file. Later in the book, you'll see how you can use these symbol table files to display the names of internal Windows NT system routines and global variables.

NOTE Symbol table files must match the version of the image they were taken from. For example, if you install a Windows NT service pack, you must obtain the matching, updated DBG files for any of the images that have changed, or you will get a checksum error when trying to load them with the kernel debugger. These updated DBG files are not included or installed when you download and install a Service Pack from www.microsoft.com—they must be downloaded separately. (If you receive MSDN Professional or TechNet, they're included on the Service Pack CD-ROMs in the \support directory.) Then they must be installed on top of a copy of the base DBG files off the Windows NT CD-ROM. For more information, see Knowledge Base article Q148659, "How to Set Up Windows NT Debug Symbols."

The experiment on pages 24–25 will show you how to generate a crash dump you can use with the kernel debugger.

## Free Builds and Checked Builds

There are two versions of Windows NT: the free build and the checked build. The free build is the normal version of the system that you can purchase as a retail product. It is built with full compiler optimizations turned on and has internal symbol table information stripped out from the images. (These symbol table files, or .DBG files, are shipped separately on the Windows NT CD-ROM in the \support\debug\xxx\symbols subdirectory.)

The checked build is a special debug version of Windows NT Workstation (no checked build is available for Windows NT Server) that is available only as part of the MSDN Professional (or higher) subscription. The checked build is created by compiling the Windows NT sources with the compile-time flag DEBUG set to TRUE. Much of the additional code in the checked-build binaries is a result of using the ASSERT macro defined in the DDK header file NTDDK.H. This macro tests some condition (such as the validity of a data structure or parameter), and if the expression evaluates to FALSE, sends a message to the kernel debugger and causes a breakpoint. (If the system was not booted with the kernel debugger, failure of an ASSERT test will crash the system.)

![](images/page_48_image_1.webp)

## EXPERIMENT: Generating a Crash Dump to Use with the Kernel Debugger

For the purposes of experimentation, the easiest thing to do is to look at a static crash dump file, since that doesn't require two systems. How can you reliably generate a Windows NT crash dump? Just kill the Win32 subsystem process (csrss.exe) or the Windows NT logon process (winlogon.exe) with the Windows NT Resource Kit tool kill.exe. (You must have administrator privileges to do this.) But first be sure that you've enabled your Windows NT system to take a crash dump. To do this, open the System applet in the Control Panel, click the Startup-/Shutdown tab, and ensure that you've checked Write Debugging Information To. The default name of the debugging file is MEMORY.DMP, and it will be located in the system root directory. If you didn't have crash dumps enabled, you'll be instructed to reboot the system. When you've got the settings done properly, the dialog box should look like the one in Figure 1-6.

![](images/page_48_image_4.webp)

Figure 1-6

Settings for creating a dump file

(continued)

## EXPERIMENT: Generating a Crash Dump to Use with the Kernel Debugger continued

To create a memory dump file, you'll need a paging file that's at least the size of the physical memory on your system plus free space on your system partition to store the dump file. (Dump files are written first to the paging file and then copied out after the system boots.) For example, if your system has 64 MB of RAM, you'll need at least a 64-MB page file and an additional 64 MB of free space to copy the crash dump to. If you want to create a smaller dump file, reboot your system after adding the /MEMUSAGE qualifier in boot.ini to tell Windows NT to use less physical memory than is actually present in the machine.

When you're ready to crash the system, make sure to save anything you're working on, open a command prompt, and type kill csrss.exe. (This operation requires the Windows NT Resource Kit to be installed.) This will terminate the Win32 subsystem process, which then results in the session manager (smss.exe) waking up and crashing the system. The process security descriptor for this process doesn't allow administrators to kill it. (Try killing it with Task Manager—you'll get an "access denied" error.) The Kill utility in the Windows NT Resource Kit, however, enables a user right that allows bypassing object security.

After the system reboots, open the crash dump file, following these steps:

1. Open a command prompt window.

2. Type set \_NT\_SYMBOL\_PATH=d:\support\debug\i386\symbols (or the address where your copy of the DBG files resides—as noted earlier, you need to make sure you have the updated versions if you have a Windows NT service pack installed).

3. Type i386kd -z c:\winnt\memory.dmp (or whatever the file specification of your crash dump file is).

Once you're in the kernel debugger, try the ? and !? commands to see the online help. For example, type !process 0 8 for a list of the processes that were running at the time of the crash. Note that you can log your kernel debugger session to a file using the .logopen and .logclose commands. Specific experiments with the kernel debugger are spread throughout the remainder of this book, so keep this crash dump around for later use.

The checked build is useful for device driver developers because stricter argument validation is performed by key kernel-mode system support routines. For example, if a driver (or some other piece of kernel-mode code) makes an invalid call to a system function that is checking parameters with ASSERT statements (such as acquiring a spinlock and the wrong interrupt level), the system will stop execution when the problem is detected rather than allowing some data structure to be corrupted and the system to crash at a later time. There are more than 15,000 ASSERT tests just in the core operating system components of Windows NT!

## Examining Internal Data Structures and Variables

This book describes the key internal Windows NT data structures through diagrams that show the connection between structures as well as through tables that list the important elements of these structures. Although the general layout and content of these structures is shown, detailed field-level descriptions (such as size and data types) are not. However, a number of these data structures (such as object dispatcher headers, wait blocks, events, mutants, semaphores, and so on) are defined in the Windows NT DDK C header files (see \ddk\inc\*.h) and described in the DDK documentation.

This book also describes a number of internal system global variables. These variables can contain, for example, numeric values of interest that might not be accessible through any of the Windows NT performance counters (such as the system maximum working set size, which is computed each time the system boots). Or they can contain addresses or list heads of key system data structures (such as the process or thread list).

Most of these internal structures and variables exist in the system address space as static global data or are allocated from one of the Windows NT system heaps (paged and nonpaged pool, which are examined in more detail in Chapter 5). Since data in the system address space can be accessed only while in kernel mode, if you want to access this data yourself, you must either write your own device driver or use one of the system kernel-mode debuggers described earlier. Of course, the location and content of these variables can change from release to release, since they are not documented or supported for user access.

## Conclusion

In this chapter, you've been introduced to the key Windows NT technical concepts and terms that will be used throughout the book. You've also gotten a glimpse of the many useful tools available for digging into Windows NT internals. Now we're ready to begin our exploration of the internal design of the system, beginning with an overall view of the system architecture and its key components.
